import { publicada, publicar } from './web';
import type { Env } from './entorno';
import { Aviso, ahora, codigo, hmac, igual, json } from './entorno';
import { ajuste, limitar } from './base';
import { faltaFicha } from '../src/data/ficha';
import { LISTA_AL_DIA, apuntar, correoListo, enviarPendientes } from './correo';
import { avisarLista, nombres, quitar, type Apuntado } from './lista';
import { faltaParaVender, texto, type Linea, type Pedido } from './pedidos';
import { esPrueba } from './stripe';
import { ajustarStock, catalogo, guardarEnvios, guardarProducto, guardarPrecio, leerEnvios, leerPrecios, guardarOtra, guardarCasa, leerCasa, leerOtra } from './productos';
import { textoRevision, tiendasGestion, verPdf } from './tiendas';

const DIAS = 7 * 86400;
const claveBuena = (env: Env) => (env.GESTION_CLAVE ?? '').length >= 12;

const galleta = (valor: string, dura: number) => `gestion=${valor}; Path=/api/gestion; HttpOnly; Secure; SameSite=Strict; Max-Age=${dura}`;
async function dentro(env: Env, req: Request) {
  const v = /(?:^|;\s*)gestion=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') ?? '');
  if (!v || !claveBuena(env) || Number(v[1]) < ahora()) return false;
  return igual(v[2], await hmac(env.GESTION_CLAVE!, `sesion:${v[1]}`));
}

export async function gestion(env: Env, req: Request, ruta: string, cuerpo: Record<string, unknown>, origen: string) {
  if (ruta === 'entrar') {
    await limitar(env, req, 'entrar', 8, 900);
    if (!claveBuena(env)) throw new Aviso(503, 'Falta poner la contraseña en Cloudflare (GESTION_CLAVE, 12 caracteres o más).');
    const [a, b] = await Promise.all([hmac('x', String(cuerpo.clave ?? '')), hmac('x', env.GESTION_CLAVE!)]);
    if (!igual(a, b)) throw new Aviso(401, 'Contraseña incorrecta.');
    const hasta = ahora() + DIAS;
    return json({ ok: true }, 200, { 'set-cookie': galleta(`${hasta}.${await hmac(env.GESTION_CLAVE!, `sesion:${hasta}`)}`, DIAS) });
  }
  if (!(await dentro(env, req))) throw new Aviso(401, 'Entra con tu contraseña.');

  if (req.method === 'GET') {
    if (ruta === 'datos') return datos(env);
    if (ruta === 'tiendas') return tiendasGestion(env, ruta, {}, origen);
    if (ruta === 'factura') return verPdf(env, String(cuerpo.ref ?? ''));
    if (ruta === 'lista.csv') {
      const { results } = await env.DB.prepare('SELECT * FROM lista ORDER BY creado').all<Apuntado>();
      return csv('lista', [['email', 'fecha', 'tipo', 'tienda', 'ciudad', 'modelo', 'avisado'], ...results.map((r) => [r.email, dia(r.creado), r.clase, r.nombre, r.ciudad, nombres(r.modelo), r.avisado ? dia(r.avisado) : ''])]);
    }
    if (ruta === 'pedidos.csv') {
      const { results } = await env.DB.prepare(`SELECT p.*, (SELECT group_concat(qty || ' x ' || nombre, ' + ') FROM lineas WHERE pedido = p.id) AS gafas FROM pedidos p WHERE pagado IS NOT NULL AND prueba = 0 ORDER BY pagado`).all<Pedido & { gafas: string }>();
      return csv('pedidos', [
        ['pedido', 'fecha', 'cliente', 'email', 'direccion', 'cp', 'poblacion', 'gafas', 'envio', 'total', 'base', 'iva', 'devuelto', 'estado'],
        ...results.map((p) => { const base = Math.round(p.total / 1.21); return [p.id, dia(p.pagado!), p.nombre, p.email, p.direccion, p.cp, p.ciudad, p.gafas, num(p.envio), num(p.total), num(base), num(p.total - base), num(p.devuelto), p.estado]; }),
      ]);
    }
    throw new Aviso(404, 'No existe.');
  }

  if (ruta === 'salir') return json({ ok: true }, 200, { 'set-cookie': galleta('', 0) });

  if (ruta === 'tienda') {
    const abrir = cuerpo.abrir === true;
    const falta = faltaParaVender(env);
    if (abrir && falta.length) throw new Aviso(409, `Antes de abrir falta: ${falta.join('; ')}.`);
    await env.DB.prepare('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor').bind('tienda', abrir ? 'abierta' : 'cerrada').run();
    return datos(env);
  }
  if (ruta === 'stock' || ruta === 'precios' || ruta === 'envios' || ruta === 'otra' || ruta === 'casa') {
    await { stock: ajustarStock, precios: guardarPrecio, envios: guardarEnvios, otra: guardarOtra, casa: guardarCasa }[ruta](env, cuerpo);
    return datos(env);
  }
  if (ruta === 'publicar') {
    await publicar(env, cuerpo.si === true);
    return datos(env);
  }
  if (ruta === 'correo-prueba') {
    if (!correoListo(env)) throw new Aviso(409, 'Los emails todavía no están conectados: falta la clave de Resend en Cloudflare.');
    const clave = `prueba:${codigo(8)}`;
    await apuntar(env, { clave, para: env.CORREO_AVISOS!, ...(cuerpo.tipo === 'revision' ? { ...textoRevision('nombre de la tienda', origen, false, true), asunto: '[Prueba] Toca revisar tus gafas GOCHIO' } : { asunto: 'Los emails de GOCHIO funcionan', texto: 'Si lees esto, los emails de tu web ya salen bien.' }) }).run();
    await enviarPendientes(env);
    const r = await env.DB.prepare('SELECT enviado, error FROM correos WHERE clave = ?').bind(clave).first<{ enviado: number | null; error: string | null }>();
    if (!r?.enviado) { await env.DB.prepare('DELETE FROM correos WHERE clave = ?').bind(clave).run(); throw new Aviso(409, `Resend no lo ha aceptado: ${r?.error ?? 'hay otros emails delante, prueba en 10 minutos'}`); }
    return datos(env, { para: env.CORREO_AVISOS });
  }
  if (ruta === 'avisar-lista') return datos(env, await avisarLista(env, cuerpo, origen));
  if (ruta === 'lista-quitar') {
    await quitar(env, String(cuerpo.email));
    return datos(env);
  }
  if (ruta === 'producto') return datos(env, { code: await guardarProducto(env, cuerpo) });
  if (ruta === 'enviado') {
    const p = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?').bind(String(cuerpo.id)).first<Pedido>();
    if (!p || p.estado !== 'pagado') throw new Aviso(409, 'Ese pedido no está pendiente de enviar.');
    const seg = texto(cuerpo.seguimiento, 300);
    await env.DB.batch([
      env.DB.prepare(`UPDATE pedidos SET estado = 'enviado', enviado = ?, seguimiento = ? WHERE id = ? AND estado = 'pagado'`).bind(ahora(), seg, p.id),
      apuntar(env, {
        clave: `${p.id}:enviado`, para: p.email, asunto: `${p.prueba ? '[PRUEBA] ' : ''}Tu pedido ${p.id} va en camino`,
        texto: `Hola, ${p.nombre}:\n\nTus GOCHIO han salido hacia ${p.direccion}, ${p.cp} ${p.ciudad}.${seg ? `\n\nSeguimiento: ${seg}` : ''}\n\nSi no te convencen, tienes 14 días naturales desde que las recibes para devolverlas: ${origen}/desistimiento`,
      }),
    ]);
    await enviarPendientes(env);
    return datos(env);
  }
  if (ruta === 'hecho') {
    const tabla = cuerpo.tabla === 'desistimientos' ? 'desistimientos' : 'mensajes';
    await env.DB.prepare(`UPDATE ${tabla} SET hecho = CASE WHEN hecho IS NULL THEN ? ELSE NULL END WHERE id = ?`).bind(ahora(), String(cuerpo.id)).run();
    return datos(env);
  }
  return tiendasGestion(env, ruta, cuerpo, origen);
}

async function datos(env: Env, extra: Record<string, unknown> = {}) {
  const q = <T>(sql: string) => env.DB.prepare(sql).all<T>().then((r) => r.results);
  const [stock, pedidos, lineas, desistimientos, mensajes, lista, fallos, tienda, correos, movimientos, reservadas, precios, envios, cat, otra, casa] = await Promise.all([
    q<{ code: string; unidades: number }>('SELECT * FROM stock'),
    q<Pedido>(`SELECT * FROM pedidos WHERE pagado IS NOT NULL ORDER BY pagado DESC LIMIT 200`),
    q<Linea>(`SELECT * FROM lineas WHERE pedido IN (SELECT id FROM pedidos WHERE pagado IS NOT NULL ORDER BY pagado DESC LIMIT 200)`),
    q('SELECT * FROM desistimientos ORDER BY creado DESC LIMIT 100'),
    q(`SELECT * FROM mensajes ORDER BY creado DESC LIMIT 100`),
    q<Apuntado>('SELECT email, creado, clase, nombre, ciudad, modelo, avisado FROM lista ORDER BY creado DESC LIMIT 5000'),
    env.DB.prepare(`SELECT count(*) AS n, max(error) AS error, COALESCE(SUM(clave LIKE 'lista:%'), 0) AS lista FROM correos WHERE enviado IS NULL`).first<{ n: number; error: string | null; lista: number }>(),
    ajuste(env, 'tienda'),
    q(`SELECT para, asunto, CASE WHEN clave LIKE 'acceso:%' THEN '' ELSE texto END AS texto, creado, enviado, error FROM correos ORDER BY creado DESC, rowid DESC LIMIT 100`),
    q('SELECT creado, code, cambio, motivo FROM movimientos ORDER BY id DESC LIMIT 300'),
    // Reservado: pedido (o pagándose ahora mismo) y todavía en tu almacén.
    q<{ code: string; q: number }>(`SELECT code, SUM(qty) AS q FROM (
      SELECT code, qty FROM lineas WHERE pedido IN (SELECT id FROM pedidos WHERE estado IN ('pendiente', 'pagado'))
      UNION ALL SELECT code, qty FROM pt_lineas WHERE pedido IN (SELECT id FROM pedidos_tienda WHERE estado = 'nuevo')) GROUP BY code`),
    leerPrecios(env),
    leerEnvios(env),
    catalogo(env),
    leerOtra(env),
    leerCasa(env),
  ]);
  const falta = faltaParaVender(env);
  const publica = await publicada(env);
  return json({
    abierta: tienda === 'abierta' && !falta.length,
    prueba: esPrueba(env),
    falta, publica, faltaFicha: publica ? faltaFicha.filter((x) => !x.includes('del titular')) : faltaFicha,
    correo: correoListo(env),
    correosPendientes: fallos?.n ?? 0, listaPendientes: fallos?.lista ?? 0, listaAlDia: LISTA_AL_DIA, correoError: fallos?.error ?? null,
    precios, envios, otra, casa, movimientos,
    stock: cat.map(({ name, ...p }) => ({ ...p, nombre: name, reservadas: reservadas.find((r) => r.code === p.code)?.q ?? 0, unidades: stock.find((s) => s.code === p.code)?.unidades ?? 0 })),
    pedidos: pedidos.map((p) => ({ ...p, lineas: lineas.filter((l) => l.pedido === p.id) })),
    desistimientos, mensajes, correos, lista: lista.map((x) => ({ ...x, quiere: nombres(x.modelo) })), ...extra,
  });
}

const dia = (s: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date(s * 1000));
const num = (c: number) => (c / 100).toFixed(2).replace('.', ',');
/** CSV con «;» para que Excel en español lo abra bien. Neutraliza fórmulas escritas por clientes. */
function csv(nombre: string, filas: string[][]) {
  const celda = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  return new Response('\ufeff' + filas.map((f) => f.map((v) => celda(String(v))).join(';')).join('\r\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="gochio-${nombre}.csv"`, 'cache-control': 'no-store' },
  });
}
