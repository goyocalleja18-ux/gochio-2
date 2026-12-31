// La lista: particulares y tiendas que quieren que les avisemos cuando haya gafas.
import type { Env } from './entorno';
import { Aviso, ahora, codigo } from './entorno';
import { apuntar, correoListo, enviarPendientes } from './correo';
import { texto } from './pedidos';
import { products } from '../src/data/coleccion';

export const ESQUEMA_LISTA = [
  // `llave` es la del enlace para darse de baja. Darse de baja borra la fila.
  `CREATE TABLE IF NOT EXISTS lista (email TEXT PRIMARY KEY, creado INTEGER NOT NULL, clase TEXT NOT NULL, nombre TEXT NOT NULL DEFAULT '', ciudad TEXT NOT NULL DEFAULT '', modelo TEXT NOT NULL DEFAULT '', llave TEXT NOT NULL UNIQUE, avisado INTEGER)`,
  // Los que se apuntaron cuando la lista vivía en «mensajes».
  `INSERT OR IGNORE INTO lista (email, creado, clase, modelo, llave) SELECT email, MIN(creado), 'particular', replace(COALESCE(group_concat(DISTINCT NULLIF(json_extract(datos, '$.modelo'), '')), ''), 'AIR Black', 'GC-001'), lower(hex(randomblob(16))) FROM mensajes WHERE tipo = 'novedades' GROUP BY email`,
  `DELETE FROM mensajes WHERE tipo = 'novedades'`,
];
export interface Apuntado { email: string; creado: number; clase: 'particular' | 'tienda'; nombre: string; ciudad: string; modelo: string; llave: string; avisado: number | null }

const PIE = 'Te escribimos porque te apuntaste a la lista de GOCHIO. Si ya no quieres estar, date de baja:';
const pie = (origen: string, llave: string) => `${PIE} ${origen}/lista/baja?k=${llave}`;

export const nombres = (modelo: string) => modelo.split(',').map((x) => products.find((p) => p.code === x)?.name ?? x).filter(Boolean).join(', ');

export async function apuntarse(env: Env, email: string, c: Record<string, string>, origen: string) {
  const clase = c.clase === 'tienda' ? 'tienda' : 'particular';
  const nombre = clase === 'tienda' ? texto(c.tienda, 120) : '';
  const ciudad = clase === 'tienda' ? texto(c.ciudad, 80) : '';
  if (clase === 'tienda' && !nombre) throw new Aviso(400, 'Falta el nombre de la tienda.');
  // Se guarda la referencia, que no cambia aunque cambie el nombre.
  const gafa = products.find((p) => p.name === c.modelo);
  const modelo = gafa?.code ?? '';
  const llave = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const nuevo = await env.DB.prepare('INSERT OR IGNORE INTO lista (email, creado, clase, nombre, ciudad, modelo, llave) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(email, ahora(), clase, nombre, ciudad, modelo, llave).run();
  if (!nuevo.meta.changes) {
    // Ya estaba: se suma el modelo, y si ahora dice que es una tienda, se apunta como tienda. Sin otro email.
    await env.DB.prepare(`UPDATE lista SET modelo = CASE WHEN ?2 = '' OR instr(',' || modelo || ',', ',' || ?2 || ',') > 0 THEN modelo WHEN modelo = '' THEN ?2 ELSE modelo || ',' || ?2 END,
      clase = CASE WHEN ?3 = 'tienda' THEN ?3 ELSE clase END, nombre = CASE WHEN ?4 <> '' THEN ?4 ELSE nombre END, ciudad = CASE WHEN ?5 <> '' THEN ?5 ELSE ciudad END WHERE email = ?1`).bind(email, modelo, clase, nombre, ciudad).run();
    return;
  }
  const que = gafa ? `las ${gafa.name}` : 'las GOCHIO';
  const lote = [apuntar(env, {
    clave: `lista:alta:${codigo(8)}:${email}`, para: email, asunto: 'Estás en la lista de GOCHIO',
    texto: `Hola:\n\n${clase === 'tienda' ? `Hemos apuntado a ${nombre}. Te escribiremos cuando haya gafas para tiendas. Si quieres hablar antes, responde a este email.` : `Te escribiremos cuando se puedan comprar ${que}. No tienes que hacer nada más.`}\n\n[Ver las gafas] ${origen}/elige\n\n${pie(origen, llave)}`,
  })];
  if (clase === 'tienda' && env.CORREO_AVISOS) lote.push(apuntar(env, { clave: `alta:${codigo(8)}`, para: env.CORREO_AVISOS, responder: email, asunto: `Una tienda se ha apuntado: ${nombre}`, texto: `${nombre}${ciudad ? `, ${ciudad}` : ''} quiere que le avises cuando haya gafas.\n${email}\n\nSi respondes a este email, le llega a la tienda.\n\n[Ver la lista] ${origen}/gestion` }));
  await env.DB.batch(lote);
  await enviarPendientes(env);
}

/** Darse de baja: borra la fila y lo que quedara por mandarle. Repetirlo no es un error. */
export async function baja(env: Env, llave: string) {
  const r = /^[0-9a-f]{32}$/.test(llave) ? await env.DB.prepare('DELETE FROM lista WHERE llave = ? RETURNING email').bind(llave).first<{ email: string }>() : null;
  if (r) await sinCola(env, r.email);
}
const sinCola = (env: Env, email: string) => env.DB.prepare(`DELETE FROM correos WHERE enviado IS NULL AND clave LIKE 'lista:%' AND para = ?`).bind(email).run();
export async function quitar(env: Env, email: string) {
  await env.DB.prepare('DELETE FROM lista WHERE email = ?').bind(email).run();
  await sinCola(env, email);
}

const BOTON = { particular: ['Ver las gafas', '/elige'], tienda: ['Vender GOCHIO en mi tienda', '/distribuidores'] } as const;
const QUIENES = `(?1 = '' OR clase = ?1) AND (?2 = '' OR modelo = '' OR instr(',' || modelo || ',', ',' || ?2 || ',') > 0) AND (?3 = 0 OR avisado IS NULL)`;
/** Aviso a la lista. Lo lanza GOCHIO a mano, sabiendo a cuántos llega. Con `prueba` solo le llega a GOCHIO. */
export async function avisarLista(env: Env, c: Record<string, unknown>, origen: string) {
  if (!correoListo(env)) throw new Aviso(409, 'Los emails todavía no están conectados.');
  const clase = c.clase === 'tienda' || c.clase === 'particular' ? c.clase : '';
  const modelo = products.some((p) => p.code === c.modelo) ? String(c.modelo) : '';
  const nuevos = c.nuevos === false ? 0 : 1;
  const asunto = texto(c.asunto, 120);
  const cuerpo = typeof c.texto === 'string' ? c.texto.trim().slice(0, 3000) : '';
  if (!asunto || !cuerpo) throw new Aviso(400, 'Escribe el asunto y el mensaje.');
  const base = (k: keyof typeof BOTON) => `${cuerpo}\n\n[${BOTON[k][0]}] ${origen}${BOTON[k][1]}\n\n${PIE} ${origen}/lista/baja?k=`;
  if (c.prueba) {
    // Clave inventada: el enlace de baja del ejemplo no da de baja a nadie.
    await apuntar(env, { clave: `prueba:${codigo(8)}`, para: env.CORREO_AVISOS!, asunto: `[Prueba] ${asunto}`, texto: base(clase || 'particular') + '0'.repeat(32) }).run();
    await enviarPendientes(env);
    return { para: env.CORREO_AVISOS };
  }
  const envio = texto(c.envio, 20);
  if (!/^[A-Za-z0-9-]{6,20}$/.test(envio) || envio === 'alta') throw new Aviso(400, 'Recarga la página y prueba otra vez.');
  const n = (await env.DB.prepare(`SELECT count(*) AS n FROM lista WHERE ${QUIENES}`).bind(clase, modelo, nuevos).first<{ n: number }>())!.n;
  if (!n) throw new Aviso(409, 'No hay nadie a quien avisar con lo que has elegido.');
  if (n !== c.n) throw new Aviso(409, `La lista ha cambiado: ahora serían ${n}. Revísalo y dale otra vez.`);
  const t = ahora();
  const mete = (k: keyof typeof BOTON) => env.DB.prepare(`INSERT OR IGNORE INTO correos (clave, para, asunto, texto, creado) SELECT 'lista:' || ?4 || ':' || email, email, ?5, ?6 || llave, ?7 FROM lista WHERE ${QUIENES} AND clase = ?8`).bind(clase, modelo, nuevos, envio, asunto, base(k), t, k);
  await env.DB.batch([mete('particular'), mete('tienda'), env.DB.prepare(`UPDATE lista SET avisado = ?1 WHERE email IN (SELECT para FROM correos WHERE substr(clave, 1, ?2) = ?3)`).bind(t, `lista:${envio}:`.length, `lista:${envio}:`)]);
  await enviarPendientes(env);
  return { avisados: n };
}
