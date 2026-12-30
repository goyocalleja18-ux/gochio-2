// Tiendas en depósito. Dejar gafas = albarán. Cada 15 días, recuento. Se factura solo lo vendido.
// Esta web calcula y ordena; la factura legal la emite el programa de facturación y aquí se apunta su número.
import type { Env } from './entorno';
import { Aviso, ahora, codigo, hmac, igual, json, sha } from './entorno';
import { ajuste, limitar } from './base';
import { apuntar, enviarPendientes } from './correo';
import { esEmail, texto } from './pedidos';
import { products, type FamilyId } from '../src/data/coleccion';

export const ESQUEMA_TIENDAS = [
  `CREATE TABLE IF NOT EXISTS tiendas (id TEXT PRIMARY KEY, creado INTEGER NOT NULL, activa INTEGER NOT NULL DEFAULT 1, nombre TEXT NOT NULL,
    razon TEXT NOT NULL DEFAULT '', nif TEXT NOT NULL DEFAULT '', recargo INTEGER NOT NULL DEFAULT 0, direccion TEXT NOT NULL DEFAULT '', cp TEXT NOT NULL DEFAULT '', ciudad TEXT NOT NULL DEFAULT '',
    contacto TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '', horario TEXT NOT NULL DEFAULT '', plazo INTEGER, notas TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS albaranes (id TEXT PRIMARY KEY, tienda TEXT NOT NULL, tipo TEXT NOT NULL, ano INTEGER NOT NULL, n INTEGER NOT NULL, creado INTEGER NOT NULL, confirmado INTEGER, nota TEXT NOT NULL DEFAULT '', UNIQUE (ano, n))`,
  `CREATE TABLE IF NOT EXISTS albaran_lineas (albaran TEXT NOT NULL, code TEXT NOT NULL, qty INTEGER NOT NULL, PRIMARY KEY (albaran, code))`,
  `CREATE TABLE IF NOT EXISTS recuentos (id TEXT PRIMARY KEY, tienda TEXT NOT NULL, creado INTEGER NOT NULL, por TEXT NOT NULL, estado TEXT NOT NULL, factura TEXT, facturado INTEGER, vence INTEGER, cobrado INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS recuento_abierto ON recuentos (tienda) WHERE estado = 'enviado'`,
  `CREATE TABLE IF NOT EXISTS recuento_lineas (recuento TEXT NOT NULL, code TEXT NOT NULL, habia INTEGER NOT NULL, quedan INTEGER NOT NULL, precio INTEGER, PRIMARY KEY (recuento, code))`,
  `CREATE TABLE IF NOT EXISTS accesos (tienda TEXT PRIMARY KEY, codigo TEXT NOT NULL, caduca INTEGER NOT NULL, intentos INTEGER NOT NULL DEFAULT 0)`,
];

export interface Tienda { id: string; creado: number; activa: number; nombre: string; razon: string; nif: string; recargo: number; direccion: string; cp: string; ciudad: string; contacto: string; email: string; telefono: string; horario: string; plazo: number | null; notas: string }
interface Albaran { id: string; tienda: string; tipo: 'entrega' | 'devolucion'; ano: number; n: number; creado: number; confirmado: number | null; nota: string }
interface Recuento { id: string; tienda: string; creado: number; por: string; estado: 'enviado' | 'aceptado' | 'anulado'; factura: string | null; facturado: number | null; vence: number | null; cobrado: number | null }
interface RLinea { recuento: string; code: string; habia: number; quedan: number; precio: number | null }
type Tarifas = Record<FamilyId, number | null>;

const FAMILIAS: FamilyId[] = ['air', 'alba', 'zenit'];
const anoDe = (s: number) => Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Madrid' }).format(new Date(s * 1000)));
const numero = (a: Albaran) => `ALB-${a.ano}-${String(a.n).padStart(4, '0')}`;
const producto = (code: string) => products.find((p) => p.code === code)!;

async function leerTarifas(env: Env): Promise<Tarifas> {
  return { air: null, alba: null, zenit: null, ...JSON.parse((await ajuste(env, 'tarifas')) ?? '{}') };
}

/** Cantidades enteras por código GC; ignora las vacías. */
function cantidades(v: unknown, ceros = false) {
  const m = new Map<string, number>();
  for (const [code, q] of Object.entries((v ?? {}) as Record<string, unknown>)) {
    if (!products.some((p) => p.code === code)) continue;
    if (!Number.isInteger(q) || (q as number) < 0 || (q as number) > 9999) throw new Aviso(400, 'Pon números enteros, 0 o más.');
    if (q || ceros) m.set(code, q as number);
  }
  return m;
}

/** Gafas que tiene ahora cada tienda: entregado − devuelto − vendido en recuentos aceptados. */
async function depositos(env: Env, tienda?: string) {
  const { results } = await env.DB.prepare(
    `SELECT tienda, code, SUM(q) AS q FROM (
      SELECT a.tienda, l.code, CASE a.tipo WHEN 'entrega' THEN l.qty ELSE -l.qty END AS q FROM albaran_lineas l JOIN albaranes a ON a.id = l.albaran
      UNION ALL SELECT r.tienda, l.code, l.quedan - l.habia FROM recuento_lineas l JOIN recuentos r ON r.id = l.recuento WHERE r.estado = 'aceptado')
     WHERE ?1 IS NULL OR tienda = ?1 GROUP BY tienda, code`,
  ).bind(tienda ?? null).all<{ tienda: string; code: string; q: number }>();
  const d: Record<string, Record<string, number>> = {};
  for (const r of results) if (r.q) (d[r.tienda] ??= {})[r.code] = r.q;
  return d;
}

/** Lo que hay que facturar. Sin tarifa puesta, el importe es `null`: no se inventa. */
function cuenta(ls: RLinea[], tarifas: Tarifas, recargo: boolean) {
  const lineas = ls.filter((l) => l.habia > l.quedan).map((l) => ({ code: l.code, nombre: producto(l.code).name, vendidas: l.habia - l.quedan, precio: l.precio ?? tarifas[producto(l.code).family] }));
  const vendidas = lineas.reduce((n, l) => n + l.vendidas, 0);
  if (lineas.some((l) => l.precio === null)) return { lineas, vendidas, base: null, iva: null, re: null, total: null };
  const base = lineas.reduce((n, l) => n + l.vendidas * l.precio!, 0);
  const iva = Math.round(base * 0.21);
  const re = recargo ? Math.round(base * 0.052) : 0;
  return { lineas, vendidas, base, iva, re, total: base + iva + re };
}

async function resumen(env: Env, solo?: string) {
  const q = <T>(sql: string) => env.DB.prepare(sql).bind(solo ?? null).all<T>().then((r) => r.results);
  const [tiendas, alb, albL, rec, recL, dep, tarifas] = await Promise.all([
    q<Tienda>('SELECT * FROM tiendas WHERE ?1 IS NULL OR id = ?1 ORDER BY activa DESC, nombre'),
    q<Albaran>('SELECT * FROM albaranes WHERE ?1 IS NULL OR tienda = ?1 ORDER BY ano DESC, n DESC LIMIT 500'),
    q<{ albaran: string; code: string; qty: number }>('SELECT * FROM albaran_lineas WHERE albaran IN (SELECT id FROM albaranes WHERE ?1 IS NULL OR tienda = ?1)'),
    q<Recuento>(`SELECT * FROM recuentos WHERE estado <> 'anulado' AND (?1 IS NULL OR tienda = ?1) ORDER BY creado DESC LIMIT 500`),
    q<RLinea>('SELECT * FROM recuento_lineas WHERE recuento IN (SELECT id FROM recuentos WHERE ?1 IS NULL OR tienda = ?1)'),
    depositos(env, solo),
    leerTarifas(env),
  ]);
  return {
    tarifas,
    tiendas: tiendas.map((t) => ({
      ...t,
      deposito: products.filter((p) => dep[t.id]?.[p.code]).map((p) => ({ code: p.code, nombre: p.name, qty: dep[t.id][p.code] })),
      albaranes: alb.filter((a) => a.tienda === t.id).map((a) => ({ ...a, numero: numero(a), lineas: albL.filter((l) => l.albaran === a.id).map((l) => ({ ...l, nombre: producto(l.code).name })) })),
      recuentos: rec.filter((r) => r.tienda === t.id).map((r) => ({ ...r, ...cuenta(recL.filter((l) => l.recuento === r.id), tarifas, !!t.recargo) })),
    })),
  };
}

/** Apunta un recuento. `quedan` tiene que traer todas las referencias que la tienda tiene en depósito. */
async function contar(env: Env, tienda: string, quedan: Map<string, number>, por: 'tienda' | 'gochio') {
  const dep = (await depositos(env, tienda))[tienda] ?? {};
  const codes = Object.keys(dep);
  if (!codes.length) throw new Aviso(409, 'Esta tienda no tiene gafas en depósito.');
  for (const c of codes) {
    if (!quedan.has(c)) throw new Aviso(400, `Falta contar ${producto(c).name}. Si no queda ninguna, pon 0.`);
    if (quedan.get(c)! > dep[c]) throw new Aviso(400, `Has contado ${quedan.get(c)} ${producto(c).name}, pero en depósito solo constan ${dep[c]}. Revisa el número o el último albarán.`);
  }
  const id = `R-${codigo(8)}`;
  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO recuentos (id, tienda, creado, por, estado) VALUES (?, ?, ?, ?, 'enviado')`).bind(id, tienda, ahora(), por),
      ...codes.map((c) => env.DB.prepare('INSERT INTO recuento_lineas (recuento, code, habia, quedan) VALUES (?, ?, ?, ?)').bind(id, c, dep[c], quedan.get(c)!)),
      ...(por === 'gochio' ? [env.DB.prepare(`UPDATE recuentos SET estado = 'aceptado' WHERE id = ?`).bind(id)] : []),
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) throw new Aviso(409, 'Ya hay un recuento pendiente de revisar en esta tienda.');
    throw e;
  }
  return id;
}

/** Parte de la gestión (solo GOCHIO, ya con contraseña comprobada en gestion.ts). */
export async function tiendasGestion(env: Env, ruta: string, c: Record<string, unknown>, origen: string) {
  const una = async () => {
    const t = await env.DB.prepare('SELECT * FROM tiendas WHERE id = ?').bind(String(c.tienda)).first<Tienda>();
    if (!t) throw new Aviso(404, 'No encontramos esa tienda.');
    return t;
  };
  if (ruta === 'tienda-guardar') {
    const v = Object.fromEntries((['nombre', 'razon', 'nif', 'direccion', 'cp', 'ciudad', 'contacto', 'telefono', 'horario'] as const).map((k) => [k, texto(c[k], 200)]));
    const email = texto(c.email, 254).toLowerCase();
    const notas = typeof c.notas === 'string' ? c.notas.trim().slice(0, 2000) : '';
    if (!v.nombre) throw new Aviso(400, 'Pon al menos el nombre de la tienda.');
    if (email && !esEmail(email)) throw new Aviso(400, 'Revisa el email: parece que le falta algo.');
    const plazo = c.plazo === '' || c.plazo == null ? null : Number(c.plazo);
    if (plazo !== null && (!Number.isInteger(plazo) || plazo < 0 || plazo > 365)) throw new Aviso(400, 'Los días para pagar tienen que ser un número entero.');
    const id = c.id ? String(c.id) : `T-${codigo(6)}`;
    // El email es la llave de entrada: no puede servir para dos tiendas.
    if (email && (await env.DB.prepare('SELECT 1 FROM tiendas WHERE email = ? AND id <> ?').bind(email, id).first())) throw new Aviso(409, 'Ese email ya lo usa otra tienda.');
    const vals = [v.nombre, v.razon, v.nif, v.direccion, v.cp, v.ciudad, v.contacto, v.telefono, v.horario, email, notas, plazo, c.recargo ? 1 : 0, c.activa === false ? 0 : 1];
    const campos = 'nombre, razon, nif, direccion, cp, ciudad, contacto, telefono, horario, email, notas, plazo, recargo, activa'.split(', ');
    if (c.id) await env.DB.prepare(`UPDATE tiendas SET ${campos.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...vals, id).run();
    else await env.DB.prepare(`INSERT INTO tiendas (${campos.join(', ')}, id, creado) VALUES (${campos.map(() => '?').join(', ')}, ?, ?)`).bind(...vals, id, ahora()).run();
    return json({ ...(await resumen(env)), id });
  }
  if (ruta === 'entregar') {
    const t = await una();
    const qs = cantidades(c.lineas);
    if (!qs.size) throw new Aviso(400, 'Pon cuántas gafas de cada una.');
    const vuelve = c.tipo === 'devolucion';
    if (vuelve) {
      if (await env.DB.prepare(`SELECT 1 FROM recuentos WHERE tienda = ? AND estado = 'enviado'`).bind(t.id).first()) throw new Aviso(409, 'Revisa antes el recuento pendiente de esta tienda.');
      const dep = (await depositos(env, t.id))[t.id] ?? {};
      for (const [k, q] of qs) if (q > (dep[k] ?? 0)) throw new Aviso(409, `La tienda solo tiene ${dep[k] ?? 0} ${producto(k).name}.`);
    }
    const id = `A-${codigo(8)}`;
    const t0 = ahora();
    const signo = vuelve ? 1 : -1;
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO albaranes (id, tienda, tipo, ano, n, creado, nota) SELECT ?1, ?2, ?3, ?4, COALESCE(MAX(n), 0) + 1, ?5, ?6 FROM albaranes WHERE ano = ?4').bind(id, t.id, vuelve ? 'devolucion' : 'entrega', anoDe(t0), t0, texto(c.nota, 300)),
        ...[...qs].flatMap(([k, q]) => [
          env.DB.prepare('INSERT INTO albaran_lineas (albaran, code, qty) VALUES (?, ?, ?)').bind(id, k, q),
          env.DB.prepare('INSERT OR IGNORE INTO stock (code, unidades) VALUES (?, 0)').bind(k),
          env.DB.prepare('UPDATE stock SET unidades = unidades + ? WHERE code = ?').bind(signo * q, k),
        ]),
      ]);
    } catch (e) {
      if (/CHECK/i.test(String(e))) throw new Aviso(409, 'No tienes tantas gafas en tu almacén. Mira la pestaña «Stock».');
      throw e;
    }
    const a = (await env.DB.prepare('SELECT * FROM albaranes WHERE id = ?').bind(id).first<Albaran>())!;
    if (t.email && t.activa) {
      await apuntar(env, { clave: `albaran:${id}`, para: t.email, asunto: `Albarán ${numero(a)} de GOCHIO`, texto: `Hola, ${t.contacto || t.nombre}:\n\n${vuelve ? 'Hemos recogido' : 'Te dejamos en depósito'}:\n${[...qs].map(([k, q]) => `${q} × ${producto(k).name} (${k})`).join('\n')}\n\n${vuelve ? 'Ya no cuentan en tu depósito.' : 'No tienes que pagar nada ahora: solo lo que vendas.'} Entra para confirmarlo: ${origen}/profesionales\n\nSi algo no cuadra, responde a este email.` }).run();
      await enviarPendientes(env);
    }
    return json({ ...(await resumen(env)), numero: numero(a) });
  }
  if (ruta === 'contar') await contar(env, (await una()).id, cantidades(c.quedan, true), 'gochio');
  else if (ruta === 'recuento-aceptar' || ruta === 'recuento-anular') {
    const r = await env.DB.prepare(`UPDATE recuentos SET estado = ? WHERE id = ? AND estado = 'enviado'`).bind(ruta === 'recuento-aceptar' ? 'aceptado' : 'anulado', String(c.id)).run();
    if (!r.meta.changes) throw new Aviso(409, 'Ese recuento ya estaba revisado.');
  } else if (ruta === 'facturado') {
    const num = texto(c.numero, 40);
    if (!num) throw new Aviso(400, 'Pon el número de la factura.');
    const r = await env.DB.prepare(`SELECT * FROM recuentos WHERE id = ? AND estado = 'aceptado' AND factura IS NULL`).bind(String(c.id)).first<Recuento>();
    if (!r) throw new Aviso(409, 'Ese periodo ya tiene factura.');
    const t = (await env.DB.prepare('SELECT * FROM tiendas WHERE id = ?').bind(r.tienda).first<Tienda>())!;
    const ls = (await env.DB.prepare('SELECT * FROM recuento_lineas WHERE recuento = ?').bind(r.id).all<RLinea>()).results;
    const tarifas = await leerTarifas(env);
    const k = cuenta(ls, tarifas, !!t.recargo);
    if (!k.vendidas) throw new Aviso(409, 'En este periodo no se vendió nada: no hay factura.');
    if (k.total === null) throw new Aviso(409, 'Pon antes tus precios para tiendas en la pestaña «Precios».');
    if (await env.DB.prepare('SELECT 1 FROM recuentos WHERE factura = ?').bind(num).first()) throw new Aviso(409, 'Ese número de factura ya está usado.');
    await env.DB.batch([
      env.DB.prepare('UPDATE recuentos SET factura = ?, facturado = ?, vence = ? WHERE id = ? AND factura IS NULL').bind(num, ahora(), t.plazo === null ? null : ahora() + t.plazo * 86400, r.id),
      // El precio queda fijado: cambiar la tarifa después no toca lo ya facturado.
      ...k.lineas.map((l) => env.DB.prepare('UPDATE recuento_lineas SET precio = ? WHERE recuento = ? AND code = ?').bind(l.precio, r.id, l.code)),
    ]);
  } else if (ruta === 'cobrado') {
    await env.DB.prepare('UPDATE recuentos SET cobrado = CASE WHEN cobrado IS NULL THEN ? ELSE NULL END WHERE id = ? AND factura IS NOT NULL').bind(ahora(), String(c.id)).run();
  } else if (ruta === 'precios') {
    const n: Record<string, number | null> = {};
    for (const f of FAMILIAS) {
      const v = c[f];
      if (v !== null && (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 100000)) throw new Aviso(400, 'Revisa los precios: tienen que ser mayores que 0.');
      n[f] = v as number | null;
    }
    await env.DB.prepare(`INSERT INTO ajustes (clave, valor) VALUES ('tarifas', ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor`).bind(JSON.stringify(n)).run();
  } else if (ruta !== 'tiendas') throw new Aviso(404, 'No existe.');
  return json(await resumen(env));
}

// ---------- Lo que ve cada tienda ----------
const DIAS = 30 * 86400;
const galleta = (v: string, dura: number) => `tienda=${v}; Path=/api/tiendas; HttpOnly; Secure; SameSite=Strict; Max-Age=${dura}`;
export const firmaTienda = async (env: Env, id: string, hasta: number) => `${id}.${hasta}.${await hmac(env.GESTION_CLAVE!, `tienda:${id}:${hasta}`)}`;

async function quien(env: Env, req: Request) {
  const v = /(?:^|;\s*)tienda=(T-\w+)\.(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') ?? '');
  if (!v || (env.GESTION_CLAVE ?? '').length < 12 || Number(v[2]) < ahora()) return null;
  if (!igual(`${v[1]}.${v[2]}.${v[3]}`, await firmaTienda(env, v[1], Number(v[2])))) return null;
  return env.DB.prepare('SELECT * FROM tiendas WHERE id = ? AND activa = 1').bind(v[1]).first<Tienda>();
}

export async function zonaTiendas(env: Env, req: Request, ruta: string, c: Record<string, unknown>) {
  if (ruta === 'codigo') {
    await limitar(env, req, 'codigo', 5, 900);
    const email = texto(c.email, 254).toLowerCase();
    if (!esEmail(email)) throw new Aviso(400, 'Revisa el email: parece que le falta algo.');
    const t = await env.DB.prepare('SELECT * FROM tiendas WHERE email = ? AND activa = 1').bind(email).first<Tienda>();
    if (t) {
      const n = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
      await env.DB.batch([
        env.DB.prepare('INSERT INTO accesos (tienda, codigo, caduca) VALUES (?1, ?2, ?3) ON CONFLICT (tienda) DO UPDATE SET codigo = ?2, caduca = ?3, intentos = 0').bind(t.id, await sha(`${t.id}:${n}`), ahora() + 600),
        apuntar(env, { clave: `codigo:${t.id}:${codigo(8)}`, para: email, asunto: `${n} es tu código para entrar en GOCHIO`, texto: `Tu código es ${n}. Sirve durante 10 minutos.\n\nSi no lo has pedido tú, no hagas nada.` }),
      ]);
      await enviarPendientes(env);
    }
    return json({ ok: true }); // no decimos si el email existe
  }
  if (ruta === 'entrar') {
    await limitar(env, req, 'entrar-tienda', 10, 900);
    const t = await env.DB.prepare('SELECT * FROM tiendas WHERE email = ? AND activa = 1').bind(texto(c.email, 254).toLowerCase()).first<Tienda>();
    // Se cuenta el intento antes de mirar el código: cinco fallos y hay que pedir otro.
    const a = t && (await env.DB.prepare('UPDATE accesos SET intentos = intentos + 1 WHERE tienda = ? AND caduca > ? AND intentos < 5 RETURNING codigo').bind(t.id, ahora()).first<{ codigo: string }>());
    if (!t || !a || !igual(a.codigo, await sha(`${t.id}:${texto(c.codigo, 10).replace(/\D/g, '')}`))) throw new Aviso(401, 'El código no es correcto o ha caducado. Pide otro.');
    await env.DB.prepare('DELETE FROM accesos WHERE tienda = ?').bind(t.id).run();
    return json({ ok: true }, 200, { 'set-cookie': galleta(await firmaTienda(env, t.id, ahora() + DIAS), DIAS) });
  }
  const t = await quien(env, req);
  if (!t) throw new Aviso(401, 'Entra con el email de tu tienda.');
  if (ruta === 'salir') return json({ ok: true }, 200, { 'set-cookie': galleta('', 0) });
  if (ruta === 'confirmar') await env.DB.prepare('UPDATE albaranes SET confirmado = ? WHERE id = ? AND tienda = ? AND confirmado IS NULL').bind(ahora(), String(c.id), t.id).run();
  else if (ruta === 'contar') {
    await contar(env, t.id, cantidades(c.quedan, true), 'tienda');
    if (env.CORREO_AVISOS) {
      await apuntar(env, { clave: `recuento:${codigo(10)}`, para: env.CORREO_AVISOS, asunto: `Recuento de ${t.nombre}`, texto: `${t.nombre} ha mandado su recuento. Revísalo y acéptalo en tu página de gestión.` }).run();
      await enviarPendientes(env);
    }
  } else if (ruta === 'pedir') {
    await limitar(env, req, 'pedir', 10, 3600);
    const qs = cantidades(c.lineas);
    if (!qs.size) throw new Aviso(400, 'Pon cuántas gafas quieres.');
    const detalle = [...qs].map(([k, q]) => `${q} × ${producto(k).name}`).join(', ');
    const datos = { tienda: t.nombre, pide: detalle, ...(texto(c.nota, 300) ? { nota: texto(c.nota, 300) } : {}) };
    const id = `M-${codigo(8)}`;
    await env.DB.prepare(`INSERT INTO mensajes (id, creado, tipo, email, datos) VALUES (?, ?, 'reposicion', ?, ?)`).bind(id, ahora(), t.email, JSON.stringify(datos)).run();
    if (env.CORREO_AVISOS) {
      await apuntar(env, { clave: id, para: env.CORREO_AVISOS, responder: t.email, asunto: `${t.nombre} pide gafas`, texto: `${detalle}\n${datos.nota ?? ''}` }).run();
      await enviarPendientes(env);
    }
  } else if (ruta !== 'datos') throw new Aviso(404, 'No existe.');
  const r = await resumen(env, t.id);
  const { notas: _n, ...mia } = r.tiendas[0]; // las notas internas no salen de la gestión
  return json({ tienda: mia, tarifas: r.tarifas, productos: products.map((p) => ({ code: p.code, nombre: p.name, slug: p.slug })) });
}
