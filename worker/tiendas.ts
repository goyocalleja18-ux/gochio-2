// Tiendas. Dos formas de trabajar, una por pedido. `tiendas.tipo` dice cómo va el próximo: la primera tanda en depósito y después, compra.
// Los productos marcados «siempre en depósito» no gastan la tanda.
//  · depósito: las gafas siguen siendo de GOCHIO; la tienda apunta lo que vende y cada 15 días se revisa y se factura.
//  · compra: la tienda compra en firme; se factura el pedido y ya no se sigue su stock.
// Las facturas de GOCHIO se pueden emitir aquí (serie propia, correlativa, y con los datos congelados). Las de la otra empresa las hace ella
// con su programa y aquí se apunta su número y se sube el PDF.
import type { Env } from './entorno';
import { Aviso, ahora, codigo, hmac, igual, json, sha } from './entorno';
import { limitar } from './base';
import { adjuntar, apuntar, correoListo, enviarPendientes } from './correo';
import { esEmail, texto } from './pedidos';
import { articulo, catalogo, leerCasa, leerOtra, mover, paraTienda, type Articulo, type Catalogo } from './productos';
import { emailAlbaran, textoAlbaran } from '../src/data/albaran';

export const ESQUEMA_TIENDAS = [
  `CREATE TABLE IF NOT EXISTS tiendas (id TEXT PRIMARY KEY, creado INTEGER NOT NULL, activa INTEGER NOT NULL DEFAULT 1, tipo TEXT NOT NULL, descuento INTEGER, nombre TEXT NOT NULL,
    razon TEXT NOT NULL, nif TEXT NOT NULL, recargo INTEGER NOT NULL, direccion TEXT NOT NULL, cp TEXT NOT NULL, ciudad TEXT NOT NULL,
    contacto TEXT NOT NULL, email TEXT NOT NULL, telefono TEXT NOT NULL, horario TEXT NOT NULL, plazo INTEGER, notas TEXT NOT NULL, clave TEXT)`,
  // Un pedido de tienda. Al enviarlo recibe número de albarán. Las gafas que se recogen son otro, de clase «devolucion».
  `CREATE TABLE IF NOT EXISTS pedidos_tienda (id TEXT PRIMARY KEY, tienda TEXT NOT NULL, clase TEXT NOT NULL, tipo TEXT NOT NULL, estado TEXT NOT NULL, por TEXT NOT NULL, creado INTEGER NOT NULL, enviado INTEGER, recibido INTEGER,
    seguimiento TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '', ano INTEGER, n INTEGER, factura TEXT, facturado INTEGER, vence INTEGER, cobrado INTEGER, UNIQUE (ano, n))`,
  `CREATE TABLE IF NOT EXISTS pt_lineas (pedido TEXT NOT NULL, code TEXT NOT NULL, qty INTEGER NOT NULL, precio INTEGER, PRIMARY KEY (pedido, code))`,
  // Salidas del depósito: lo vendido (se factura) y las bajas (no se facturan).
  `CREATE TABLE IF NOT EXISTS ventas (id TEXT PRIMARY KEY, tienda TEXT NOT NULL, creado INTEGER NOT NULL, code TEXT NOT NULL, qty INTEGER NOT NULL, clase TEXT NOT NULL DEFAULT 'venta', revision TEXT)`,
  `CREATE INDEX IF NOT EXISTS ventas_tienda ON ventas (tienda, revision)`,
  `CREATE TABLE IF NOT EXISTS revisiones (id TEXT PRIMARY KEY, tienda TEXT NOT NULL, creado INTEGER NOT NULL, por TEXT NOT NULL, estado TEXT NOT NULL, detalle TEXT NOT NULL, precios TEXT, factura TEXT, facturado INTEGER, vence INTEGER, cobrado INTEGER)`,
  // Una revisión con dudas por tienda y por empresa que factura.
  `DROP INDEX IF EXISTS revision_dudas`,
  `CREATE UNIQUE INDEX IF NOT EXISTS revision_dudas_emisor ON revisiones (tienda, COALESCE(json_extract(detalle, '$.emisor'), 0)) WHERE estado = 'dudas'`,
  // Porcentaje de la tienda en compra directa. El de depósito está en `tiendas.descuento`.
  `CREATE TABLE IF NOT EXISTS condiciones (tienda TEXT PRIMARY KEY, compra INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS facturas_pdf (ref TEXT PRIMARY KEY, pdf TEXT NOT NULL)`,
  // Facturas emitidas aquí. Nunca se borran ni se cambian: `datos` guarda la factura tal como salió.
  `CREATE TABLE IF NOT EXISTS facturas_emitidas (ref TEXT PRIMARY KEY, ano INTEGER NOT NULL, n INTEGER NOT NULL, creado INTEGER NOT NULL, datos TEXT NOT NULL, UNIQUE (ano, n))`,
  `CREATE TABLE IF NOT EXISTS invitaciones (tienda TEXT PRIMARY KEY, llave TEXT NOT NULL, caduca INTEGER NOT NULL)`,
];

export interface Tienda { id: string; creado: number; activa: number; tipo: 'deposito' | 'compra'; descuento: number | null; compra: number; nombre: string; razon: string; nif: string; recargo: number; direccion: string; cp: string; ciudad: string; contacto: string; email: string; telefono: string; horario: string; plazo: number | null; notas: string; clave: string | null }
interface Factura { factura: string | null; facturado: number | null; vence: number | null; cobrado: number | null }
interface PedidoT extends Factura { id: string; tienda: string; clase: 'pedido' | 'devolucion'; tipo: Tienda['tipo']; estado: 'nuevo' | 'enviado' | 'recibido' | 'anulado'; por: string; creado: number; enviado: number | null; recibido: number | null; seguimiento: string; nota: string; ano: number | null; n: number | null }
interface Revision extends Factura { id: string; tienda: string; creado: number; por: string; estado: 'dudas' | 'ok'; detalle: string; precios: string | null }
type Cants = Record<string, number>;
type Quien = 'tienda' | 'gochio';

const DIA = 86400;
export const CADA = 15 * DIA;
/** Lo que se queda la tienda en compra directa si no se pone otra cosa (35 %). */
const COMPRA = 3500;
const TIENDA = `SELECT t.*, COALESCE(c.compra, ${COMPRA}) AS compra FROM tiendas t LEFT JOIN condiciones c ON c.tienda = t.id`;
const anoDe = (s: number) => Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Madrid' }).format(new Date(s * 1000)));
const lista = (cat: Catalogo, c: Cants) => Object.entries(c).map(([k, q]) => `${q} × ${articulo(cat, k).name} (${k})`).join('\n');

type Tipo = Tienda['tipo'];
const modo = (t: Pick<Tienda, 'tipo'>, p: Articulo): Tipo => (p.siempre ? 'deposito' : t.tipo);
/** Separa por empresa que factura (y por lo que se pida): un albarán o una cuenta nunca mezcla las dos. */
function porEmisor<T>(cat: Catalogo, c: Record<string, T>, y: (p: Articulo) => string = () => ''): Record<string, T>[] {
  const g: Record<string, Record<string, T>> = {};
  for (const [k, v] of Object.entries(c)) { const p = articulo(cat, k); (g[`${p.emisor ? 1 : 0}${y(p)}`] ??= {})[k] = v; }
  return Object.values(g);
}

/** Cantidades enteras por código GC, en el orden del catálogo. */
function cantidades(cat: Catalogo, v: unknown, ceros = false): Cants {
  const r: Cants = {};
  for (const p of cat) {
    const q = (v as Record<string, unknown> | null)?.[p.code];
    if (q === undefined || q === null) continue;
    if (!Number.isInteger(q) || (q as number) < 0 || (q as number) > 9999) throw new Aviso(400, 'Pon números enteros, 0 o más.');
    if (q || ceros) r[p.code] = q as number;
  }
  return r;
}

/** Gafas en depósito: las recibidas, menos las recogidas, menos las vendidas. */
const DEPOSITO = `SELECT o.tienda AS tienda, l.code AS code, CASE o.clase WHEN 'devolucion' THEN -l.qty ELSE l.qty END AS q
    FROM pt_lineas l JOIN pedidos_tienda o ON o.id = l.pedido WHERE o.tipo = 'deposito' AND o.estado = 'recibido'
  UNION ALL SELECT tienda, code, -qty FROM ventas`;
async function deposito(env: Env, cat: Catalogo, tienda: string): Promise<Cants> {
  const { results } = await env.DB.prepare(`SELECT code, SUM(q) AS q FROM (${DEPOSITO}) WHERE tienda = ? GROUP BY code`).bind(tienda).all<{ code: string; q: number }>();
  const d: Cants = {};
  for (const p of cat) { const q = results.find((r) => r.code === p.code)?.q; if (q) d[p.code] = q; }
  return d;
}

/** Precio para la tienda, sin IVA: el PVP sin IVA menos su descuento. Sin descuento puesto no se inventa. */
export const precioTienda = (p: Articulo, descuento: number | null) =>
  descuento === null ? null : Math.round((p.pvp / 1.21) * (1 - descuento / 10000));
function cuenta(cat: Catalogo, c: Cants, precioDe: (code: string) => number | null, recargo: boolean) {
  const lineas = Object.entries(c).filter(([, q]) => q > 0).map(([code, qty]) => ({ code, nombre: articulo(cat, code).name, lente: articulo(cat, code).lente, qty, precio: precioDe(code) }));
  const uds = lineas.reduce((n, l) => n + l.qty, 0);
  const emisor = lineas.length ? articulo(cat, lineas[0].code).emisor : null;
  if (lineas.some((l) => l.precio === null)) return { lineas, uds, emisor, base: null, iva: null, re: null, total: null };
  const base = lineas.reduce((n, l) => n + l.qty * l.precio!, 0);
  const iva = Math.round(base * 0.21);
  const re = recargo ? Math.round(base * 0.052) : 0;
  return { lineas, uds, emisor, base, iva, re, total: base + iva + re };
}

async function resumen(env: Env, cat: Catalogo, solo?: string) {
  const q = <T>(sql: string) => env.DB.prepare(sql).bind(solo ?? null).all<T>().then((r) => r.results);
  const [ts, ps, ls, vs, rs, dep, pdfs, emitidas] = await Promise.all([
    q<Tienda>(`${TIENDA} WHERE ?1 IS NULL OR t.id = ?1 ORDER BY activa DESC, nombre`),
    q<PedidoT>('SELECT * FROM pedidos_tienda WHERE ?1 IS NULL OR tienda = ?1 ORDER BY creado DESC, rowid DESC LIMIT 600'),
    q<{ pedido: string; code: string; qty: number; precio: number | null }>('SELECT * FROM pt_lineas WHERE pedido IN (SELECT id FROM pedidos_tienda WHERE ?1 IS NULL OR tienda = ?1)'),
    q<{ tienda: string; code: string; qty: number; clase: string; revision: string | null }>('SELECT tienda, code, SUM(qty) AS qty, clase, revision FROM ventas WHERE ?1 IS NULL OR tienda = ?1 GROUP BY tienda, code, clase, revision'),
    q<Revision>('SELECT * FROM revisiones WHERE ?1 IS NULL OR tienda = ?1 ORDER BY creado DESC, rowid DESC LIMIT 600'),
    q<{ tienda: string; code: string; q: number }>(`SELECT tienda, code, SUM(q) AS q FROM (${DEPOSITO}) WHERE ?1 IS NULL OR tienda = ?1 GROUP BY tienda, code`),
    q<{ ref: string }>('SELECT ref FROM facturas_pdf WHERE ?1 IS ?1'),
    q<{ ref: string; datos: string }>('SELECT ref, datos FROM facturas_emitidas WHERE ref IN (SELECT id FROM pedidos_tienda WHERE ?1 IS NULL OR tienda = ?1 UNION ALL SELECT id FROM revisiones WHERE ?1 IS NULL OR tienda = ?1)'),
  ]);
  const emitida = (id: string) => { const e = emitidas.find((x) => x.ref === id); return e ? JSON.parse(e.datos) : null; };
  return ts.map(({ clave, ...t }) => {
    const de = (code: string) => precioTienda(articulo(cat, code), t.descuento);
    const compra = (code: string) => precioTienda(articulo(cat, code), t.compra);
    const suma = (rev: string | null) => {
      const c: Cants = {};
      for (const v of vs) if (v.tienda === t.id && v.revision === rev && v.clase === 'venta') c[v.code] = (c[v.code] ?? 0) + v.qty;
      return c;
    };
    const pedidos = ps.filter((p) => p.tienda === t.id).map((p) => {
      const mias = ls.filter((l) => l.pedido === p.id);
      return {
        ...p, albaran: p.n ? `ALB-${p.ano}-${String(p.n).padStart(4, '0')}` : null, pdf: pdfs.some((x) => x.ref === p.id), emitida: emitida(p.id),
        ...cuenta(cat, Object.fromEntries(mias.map((l) => [l.code, l.qty])), (c) => mias.find((l) => l.code === c)!.precio ?? (p.tipo === 'compra' ? compra(c) : de(c)), !!t.recargo),
      };
    });
    const revisiones = rs.filter((r) => r.tienda === t.id).map(({ precios: fijos, ...r }) => {
      const f = fijos ? (JSON.parse(fijos) as Cants) : null;
      return { ...r, detalle: JSON.parse(r.detalle), pdf: pdfs.some((x) => x.ref === r.id), emitida: emitida(r.id), ...cuenta(cat, suma(r.id), (c) => (f ? f[c] : de(c)), !!t.recargo) };
    });
    // La cuenta de 15 días empieza cuando la tienda recibe las primeras gafas.
    const desde = revisiones[0]?.creado ?? pedidos.filter((p) => p.recibido && p.tipo === 'deposito').at(-1)?.recibido ?? null;
    const dp = cat.map((p) => ({ code: p.code, nombre: p.name, lente: p.lente, qty: dep.find((d) => d.tienda === t.id && d.code === p.code)?.q ?? 0 })).filter((d) => d.qty);
    const vendidas = cuenta(cat, suma(null), de, !!t.recargo);
    return {
      ...t, conClave: !!clave, pedidos, revisiones, deposito: dp, vendidas,
      revisar: desde && (dp.length || vendidas.uds) ? desde + CADA : null,
      // Precio y forma de cada modelo en su próximo pedido, y el precio de lo que tiene en depósito.
      modos: Object.fromEntries(cat.map((p) => [p.code, modo(t, p)])),
      precios: Object.fromEntries(cat.map((p) => [p.code, modo(t, p) === 'compra' ? compra(p.code) : de(p.code)])),
      preciosDep: Object.fromEntries(cat.map((p) => [p.code, de(p.code)])),
      preciosCompra: Object.fromEntries(cat.map((p) => [p.code, compra(p.code)])),
    };
  });
}

const leerTienda = async (env: Env, id: unknown) => {
  const t = await env.DB.prepare(`${TIENDA} WHERE t.id = ?`).bind(String(id)).first<Tienda>();
  if (!t) throw new Aviso(404, 'No encontramos esa tienda.');
  return t;
};

/** Crea un pedido (uno por empresa que factura) y reserva las gafas. Con `entregado` sale ya con albarán y recibido (entrega en mano).
 *  Con `previo` apunta gafas que la tienda ya tenía de antes: ni albarán nuevo ni cambio en el almacén. */
async function pedir(env: Env, cat: Catalogo, t: Tienda, c: Cants, nota: string, por: Quien, { entregado = false, previo = false, tipo }: { entregado?: boolean; previo?: boolean; tipo?: Tipo } = {}) {
  if (!Object.keys(c).length) throw new Aviso(400, 'Pon cuántas gafas de cada una.');
  const como = (p: Articulo): Tipo => (previo ? 'deposito' : tipo ?? modo(t, p));
  const grupos = porEmisor(cat, c, como).map((g) => ({ id: `PT-${codigo(6)}`, g, tipo: como(articulo(cat, Object.keys(g)[0])) }));
  // La tanda de prueba es una: al pedirla, los siguientes pedidos ya son de compra.
  const gasta = !previo && t.tipo === 'deposito' && Object.keys(c).some((k) => !articulo(cat, k).siempre && como(articulo(cat, k)) === 'deposito');
  try {
    await env.DB.batch([...(gasta ? [env.DB.prepare(`UPDATE tiendas SET tipo = 'compra' WHERE id = ?`).bind(t.id)] : []), ...grupos.flatMap(({ id, g, tipo }) => [
      env.DB.prepare(`INSERT INTO pedidos_tienda (id, tienda, clase, tipo, estado, por, creado, nota) VALUES (?, ?, 'pedido', ?, 'nuevo', ?, ?, ?)`).bind(id, t.id, tipo, por, ahora(), nota),
      ...Object.entries(g).flatMap(([k, q]) => [
        // En compra directa el precio queda fijado al pedir. En depósito, al facturar.
        env.DB.prepare('INSERT INTO pt_lineas (pedido, code, qty, precio) VALUES (?, ?, ?, ?)').bind(id, k, q, tipo === 'compra' ? precioTienda(articulo(cat, k), t.compra) : null),
        ...(previo ? [] : mover(env, k, -q, `Pedido de ${t.nombre}`)),
      ]),
      ...(previo ? [env.DB.prepare(`UPDATE pedidos_tienda SET estado = 'recibido', recibido = ? WHERE id = ?`).bind(ahora(), id)] : entregado ? salir(env, id, '', true) : []),
    ])]);
  } catch (e) {
    if (!/CHECK/i.test(String(e))) throw e;
    const { results } = await env.DB.prepare('SELECT code, unidades FROM stock').all<{ code: string; unidades: number }>();
    const mal = Object.entries(c).map(([k, q]) => [k, q, results.find((r) => r.code === k)?.unidades ?? 0] as const).filter(([, q, hay]) => hay < q);
    throw new Aviso(409, `No hay tantas: ${mal.map(([k, , hay]) => (hay ? `solo quedan ${hay} ${articulo(cat, k).name}` : `${articulo(cat, k).name} está agotada`)).join(', ')}.`);
  }
  return grupos.map((x) => x.id).join(' y ');
}
/** Marca la salida y le da número de albarán. */
function salir(env: Env, id: string, seguimiento: string, recibido = false) {
  const t = ahora();
  return [env.DB.prepare(`UPDATE pedidos_tienda SET estado = ?1, enviado = ?2, recibido = ?3, seguimiento = ?4, ano = ?5, n = (SELECT COALESCE(MAX(n), 0) + 1 FROM pedidos_tienda WHERE ano = ?5) WHERE id = ?6 AND estado = 'nuevo'`)
    .bind(recibido ? 'recibido' : 'enviado', t, recibido ? t : null, seguimiento, anoDe(t), id)];
}

const MOTIVOS = ['rota', 'perdida', 'devuelta', 'nose'];
/** Revisión de 15 días: la tienda cuenta lo que le queda y lo que falta se da por vendido.
 *  Lo que diga en `aparte` ({ código: { n, motivo } }) no cuenta como venta hasta que lo decida GOCHIO. */
async function revisar(env: Env, cat: Catalogo, t: Tienda, c: Record<string, unknown>, por: Quien) {
  if (await env.DB.prepare(`SELECT 1 FROM pedidos_tienda WHERE tienda = ? AND estado = 'enviado' AND tipo = 'deposito'`).bind(t.id).first()) throw new Aviso(409, 'Hay un envío en camino. Confirma antes si ha llegado.');
  const debe = await deposito(env, cat, t.id);
  const visto = cantidades(cat, c.debe, true);
  const hay = cantidades(cat, c.hay, true);
  if (!Object.keys(debe).length && !(await env.DB.prepare('SELECT 1 FROM ventas WHERE tienda = ? AND revision IS NULL').bind(t.id).first())) throw new Aviso(409, 'No hay gafas en depósito que revisar.');
  for (const p of cat) if ((debe[p.code] ?? 0) !== (visto[p.code] ?? 0)) throw new Aviso(409, 'El stock ha cambiado mientras revisabas. Míralo otra vez.', { recargar: true });
  // Una página abierta de antes no sabe que lo que falta se factura: que la recargue.
  if (!c.aparte || typeof c.aparte !== 'object') throw new Aviso(409, 'Hemos mejorado la revisión. Recarga la página y cuenta otra vez.');
  const aparte = c.aparte as Record<string, { n?: unknown; motivo?: unknown } | undefined>;
  const vendidas: Cants = {};
  const dudas: Cants = {};
  const motivos: Record<string, string> = {};
  const { results: sin } = await env.DB.prepare(`SELECT code, SUM(qty) AS q FROM ventas WHERE tienda = ? AND revision IS NULL AND clase = 'venta' GROUP BY code`).bind(t.id).all<{ code: string; q: number }>();
  for (const [k, d] of Object.entries(debe)) {
    if (hay[k] === undefined) throw new Aviso(400, `Falta contar ${articulo(cat, k).name}. Si no queda ninguna, pon 0.`);
    const falta = d - hay[k];
    if (falta > 0) {
      const n = aparte[k]?.n ?? 0;
      if (!Number.isInteger(n) || (n as number) < 0 || (n as number) > falta) throw new Aviso(400, `De ${articulo(cat, k).name} faltan ${falta}: no puede haber más sin vender.`);
      if (n) {
        if (!MOTIVOS.includes(String(aparte[k]!.motivo))) throw new Aviso(400, `Di qué ha pasado con las ${articulo(cat, k).name} que no se han vendido.`);
        dudas[k] = n as number;
        motivos[k] = String(aparte[k]!.motivo);
      }
      if (falta > (n as number)) vendidas[k] = falta - (n as number);
    } else if (falta < 0) {
      // Hay de más: solo cuadra si se apuntó como vendida alguna que sigue en la tienda.
      if (-falta > (sin.find((s) => s.code === k)?.q ?? 0)) throw new Aviso(409, `Hay ${-falta} ${articulo(cat, k).name} de más de las que constan. Cuéntalas otra vez y, si es así, escribe a GOCHIO.`);
      vendidas[k] = falta;
    }
  }
  const s = ahora();
  const todos = Object.fromEntries([...Object.keys(debe), ...sin.map((x) => x.code)].map((k) => [k, true]));
  const grupos = porEmisor(cat, todos).map((g) => {
    const solo = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => k in g));
    return { id: `R-${codigo(8)}`, codes: Object.keys(g), dudas: solo(dudas), detalle: { debe: solo(debe), hay: solo(hay), dudas: solo(dudas), motivos: solo(motivos), ...(articulo(cat, Object.keys(g)[0]).emisor ? { emisor: 1 } : {}) } };
  });
  await env.DB.batch([
    ...grupos.map((g) => env.DB.prepare('INSERT INTO revisiones (id, tienda, creado, por, estado, detalle) VALUES (?, ?, ?, ?, ?, ?)').bind(g.id, t.id, s, por, Object.keys(g.dudas).length ? 'dudas' : 'ok', JSON.stringify(g.detalle))),
    ...Object.entries(vendidas).map(([k, q]) => env.DB.prepare('INSERT INTO ventas (id, tienda, creado, code, qty) VALUES (?, ?, ?, ?, ?)').bind(`V-${codigo(10)}`, t.id, s, k, q)),
    ...grupos.map((g) => env.DB.prepare('UPDATE ventas SET revision = ? WHERE tienda = ? AND revision IS NULL AND code IN (SELECT value FROM json_each(?))').bind(g.id, t.id, JSON.stringify(g.codes))),
  ]).catch((e) => { throw /UNIQUE/i.test(String(e)) ? new Aviso(409, 'La revisión anterior está pendiente: GOCHIO tiene que mirar unas gafas que faltaban.') : e; });
  return Object.keys(dudas).length > 0;
}

/** Enlace para que la tienda ponga su contraseña. Sirve 7 días y una sola vez. */
async function invitar(env: Env, t: Tienda, origen: string, motivo: 'alta' | 'olvido') {
  if (!t.email) throw new Aviso(400, 'Pon antes el email de la tienda en su ficha.');
  const llave = codigo(32);
  const enlace = `${origen}/profesionales?llave=${llave}`;
  const nueva = motivo === 'alta' || !t.clave;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO invitaciones (tienda, llave, caduca) VALUES (?1, ?2, ?3) ON CONFLICT (tienda) DO UPDATE SET llave = ?2, caduca = ?3').bind(t.id, await sha(llave), ahora() + 7 * DIA),
    // Solo sirve el último enlace: los que no llegaron a salir ya no salen.
    env.DB.prepare('DELETE FROM correos WHERE enviado IS NULL AND substr(clave, 1, ?1) = ?2').bind(`acceso:${t.id}:`.length, `acceso:${t.id}:`),
    apuntar(env, { clave: `acceso:${t.id}:${codigo(8)}`, para: t.email, asunto: nueva ? 'Tu acceso de tienda GOCHIO' : 'Pon una contraseña nueva en GOCHIO', texto: `Hola, ${t.contacto || t.nombre}:\n\n${nueva ? 'Ya tienes tu zona de tienda en GOCHIO.' : 'Has pedido cambiar tu contraseña.'} Entra y pon la contraseña que quieras.\n\n[${nueva ? 'Crear mi contraseña' : 'Cambiar mi contraseña'}] ${enlace}\n\nEl enlace sirve durante 7 días. Después entrarás siempre con este email y tu contraseña.${motivo === 'olvido' ? '\n\nSi no lo has pedido tú, no hagas nada.' : ''}` }),
  ]);
  await enviarPendientes(env);
  return enlace;
}

/** Parte de la gestión (solo GOCHIO, ya con la contraseña comprobada en gestion.ts). */
export async function tiendasGestion(env: Env, ruta: string, c: Record<string, unknown>, origen: string) {
  const extra: Record<string, unknown> = {};
  const cat = await catalogo(env);
  const avisarTienda = async (t: Tienda, clave: string, asunto: string, cuerpo: string) => {
    if (!t.email || !t.activa) return;
    await apuntar(env, { clave, para: t.email, asunto, texto: `Hola, ${t.contacto || t.nombre}:\n\n${cuerpo}\n\n[Entrar en mi zona] ${origen}/profesionales` }).run();
    await enviarPendientes(env);
  };
  if (ruta === 'tienda-guardar') extra.id = await guardarTienda(env, cat, c);
  else if (ruta === 'acceso') {
    extra.enlace = await invitar(env, await leerTienda(env, c.tienda), origen, 'alta');
    extra.enviado = correoListo(env) && !(await env.DB.prepare('SELECT 1 FROM correos WHERE enviado IS NULL AND substr(clave, 1, ?1) = ?2').bind(`acceso:${String(c.tienda)}:`.length, `acceso:${String(c.tienda)}:`).first());
  } else if (ruta === 'tienda-pedido') {
    const t = await leerTienda(env, c.tienda);
    const qs = cantidades(cat, c.lineas);
    extra.pedido = await pedir(env, cat, t, qs, texto(c.nota, 300), 'gochio', { entregado: c.entregado === true, previo: c.previo === true, tipo: c.tipo === 'deposito' || c.tipo === 'compra' ? c.tipo : undefined });
    if (c.entregado === true && c.previo !== true) await avisarTienda(t, `${extra.pedido}:entrega`, 'Gafas GOCHIO entregadas', `Te hemos entregado:\n${lista(cat, qs)}`);
  } else if (ruta === 'tienda-enviar') {
    const p = await env.DB.prepare(`SELECT * FROM pedidos_tienda WHERE id = ? AND estado = 'nuevo'`).bind(String(c.id)).first<PedidoT>();
    if (!p) throw new Aviso(409, 'Ese pedido no está pendiente de enviar.');
    const seg = texto(c.seguimiento, 300);
    await env.DB.batch(salir(env, p.id, seg));
    await avisarTienda(await leerTienda(env, p.tienda), `${p.id}:enviado`, `Tu pedido ${p.id} va en camino`, `Tu pedido ${p.id} ha salido.${seg ? `\nSeguimiento: ${seg}` : ''}\n\nTienes el albarán en tu zona, en «Pedidos».\n\nCuando te llegue, pulsa «Ya lo he recibido».`);
  } else if (ruta === 'albaran-email') {
    if (!correoListo(env)) throw new Aviso(409, 'Los emails todavía no están conectados. Usa «Copiar para WhatsApp» o «Imprimir o guardar en PDF».');
    const fila = await env.DB.prepare('SELECT tienda FROM pedidos_tienda WHERE id = ? AND n IS NOT NULL').bind(String(c.id)).first<{ tienda: string }>();
    if (!fila) throw new Aviso(409, 'Ese envío todavía no tiene albarán: se hace al marcarlo como enviado.');
    const [x] = await resumen(env, cat, fila.tienda);
    // La prueba es el mismo email, pero a tu buzón. La tienda no se entera.
    const para = c.prueba === true ? env.CORREO_AVISOS! : x.email;
    if (!para) throw new Aviso(400, 'Pon antes el email de la tienda en su ficha.');
    const p = x.pedidos.find((y) => y.id === c.id)!;
    const clave = `${p.id}:albaran:${codigo(6)}`;
    const pdf = leerPdf(c.pdf);
    if (pdf) await adjuntar(env, clave, `${p.albaran}.pdf`, pdf).run();
    await apuntar(env, { clave, para, asunto: `${c.prueba === true ? '[Prueba] ' : ''}Albarán ${p.albaran} de GOCHIO`, texto: `Hola, ${x.contacto || x.nombre}:\n\n${pdf ? emailAlbaran(p) : textoAlbaran(p, x, await leerCasa(env))}\n\nTambién lo tienes en tu zona, en «Pedidos».\n\n[Entrar en mi zona] ${origen}/profesionales` }).run();
    await enviarPendientes(env);
    extra.para = para;
    extra.enviado = !!(await env.DB.prepare('SELECT 1 FROM correos WHERE clave = ? AND enviado IS NOT NULL').bind(clave).first());
  } else if (ruta === 'factura-email') {
    if (!correoListo(env)) throw new Aviso(409, 'Los emails todavía no están conectados. Descarga el PDF y mándaselo tú.');
    const pdf = leerPdf(c.pdf);
    const fila = await env.DB.prepare('SELECT tienda FROM pedidos_tienda WHERE id = ?1 UNION SELECT tienda FROM revisiones WHERE id = ?1').bind(String(c.id)).first<{ tienda: string }>();
    const [x] = fila ? await resumen(env, cat, fila.tienda) : [];
    const f = x && [...x.pedidos, ...x.revisiones].find((y) => y.id === c.id);
    if (!f?.emitida || !pdf) throw new Aviso(409, 'Esa factura no está hecha aquí.');
    if (!x.email) throw new Aviso(400, 'Pon antes el email de la tienda en su ficha.');
    const clave = `${f.id}:factura:${codigo(6)}`;
    await adjuntar(env, clave, `Factura-${f.factura}.pdf`, pdf).run();
    await apuntar(env, { clave, para: x.email, asunto: `Factura ${f.factura} de GOCHIO`, texto: `Hola, ${x.contacto || x.nombre}:\n\nTe mandamos la factura ${f.factura} en PDF.\n\nLa tienes también en tu zona, en «Facturas».\n\n[Entrar en mi zona] ${origen}/profesionales` }).run();
    await enviarPendientes(env);
  } else if (ruta === 'ver-como') {
    // Abre la zona de la tienda en este navegador, una hora, sin saber ni tocar su contraseña.
    const t = await leerTienda(env, c.tienda);
    if (!t.activa) throw new Aviso(409, 'Esta tienda está inactiva.');
    return json({ ok: true, id: t.id }, 200, { 'set-cookie': galleta(await firmaTienda(env, t, ahora() + 3600), 3600) });
  } else if (ruta === 'tienda-anular') {
    const p = await env.DB.prepare('SELECT * FROM pedidos_tienda WHERE id = ?').bind(String(c.id)).first<PedidoT>();
    const { results } = await env.DB.prepare('SELECT code, qty FROM pt_lineas WHERE pedido = ?').bind(String(c.id)).all<{ code: string; qty: number }>();
    const r = await env.DB.prepare(`UPDATE pedidos_tienda SET estado = 'anulado' WHERE id = ? AND estado = 'nuevo'`).bind(String(c.id)).run();
    if (!p || !r.meta.changes) throw new Aviso(409, 'Ese pedido ya ha salido o ya estaba anulado.');
    await env.DB.batch([
      ...results.flatMap((l) => mover(env, l.code, l.qty, `Pedido ${p.id} anulado`)),
      // Si era su tanda en depósito, la recupera.
      ...(p.tipo === 'deposito' && results.some((l) => !articulo(cat, l.code).siempre) ? [env.DB.prepare(`UPDATE tiendas SET tipo = 'deposito' WHERE id = ?`).bind(p.tienda)] : []),
    ]);
    await avisarTienda(await leerTienda(env, p.tienda), `${p.id}:anulado`, `Pedido ${p.id} anulado`, `Hemos anulado tu pedido ${p.id}. Si tienes dudas, responde a este email.`);
  } else if (ruta === 'tienda-recibido') await recibir(env, String(c.id));
  else if (ruta === 'tienda-recoger') {
    const t = await leerTienda(env, c.tienda);
    const qs = cantidades(cat, c.lineas);
    if (!Object.keys(qs).length) throw new Aviso(400, 'Pon cuántas gafas recoges.');
    const dep = await deposito(env, cat, t.id);
    for (const [k, q] of Object.entries(qs)) if (q > (dep[k] ?? 0)) throw new Aviso(409, `La tienda solo tiene ${dep[k] ?? 0} ${articulo(cat, k).name}.`);
    const grupos = porEmisor(cat, qs).map((g) => ({ id: `PT-${codigo(6)}`, g }));
    await env.DB.batch(grupos.flatMap(({ id, g }) => [
      env.DB.prepare(`INSERT INTO pedidos_tienda (id, tienda, clase, tipo, estado, por, creado) VALUES (?, ?, 'devolucion', 'deposito', 'nuevo', 'gochio', ?)`).bind(id, t.id, ahora()),
      ...Object.entries(g).flatMap(([k, q]) => [env.DB.prepare('INSERT INTO pt_lineas (pedido, code, qty) VALUES (?, ?, ?)').bind(id, k, q), ...mover(env, k, q, `Recogidas en ${t.nombre}`)]),
      ...salir(env, id, '', true),
    ]));
    await avisarTienda(t, `${grupos[0].id}:recogida`, 'Hemos recogido gafas GOCHIO', `Nos hemos llevado:\n${lista(cat, qs)}\n\nYa no cuentan en tu stock.`);
  } else if (ruta === 'tienda-revisar') await revisar(env, cat, await leerTienda(env, c.tienda), c, 'gochio');
  else if (ruta === 'dudas') {
    const r = await env.DB.prepare(`SELECT * FROM revisiones WHERE id = ? AND estado = 'dudas'`).bind(String(c.id)).first<Revision>();
    if (!r) throw new Aviso(409, 'Eso ya estaba decidido.');
    const { dudas } = JSON.parse(r.detalle) as { dudas: Cants };
    // Por modelo: se cobra, no se cobra, o ha vuelto a GOCHIO y se suma a su stock.
    const que = (c.decide ?? {}) as Record<string, unknown>;
    if (Object.keys(dudas).some((k) => !['cobrar', 'baja', 'stock'].includes(String(que[k])))) throw new Aviso(400, 'Elige qué haces con cada gafa.');
    const de = await leerTienda(env, r.tienda);
    await env.DB.batch([
      ...Object.entries(dudas).flatMap(([k, q]) => [
        env.DB.prepare('INSERT INTO ventas (id, tienda, creado, code, qty, clase, revision) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(`${r.id}:${k}`, r.tienda, ahora(), k, q, que[k] === 'cobrar' ? 'venta' : 'baja', r.id),
        ...(que[k] === 'stock' ? mover(env, k, q, `Devueltas por ${de.nombre}`) : []),
      ]),
      env.DB.prepare(`UPDATE revisiones SET estado = 'ok' WHERE id = ?`).bind(r.id),
    ]);
  } else if (ruta === 'facturar') await facturar(env, cat, c, avisarTienda);
  else if (ruta === 'cobrado') {
    const tabla = String(c.id).startsWith('PT-') ? 'pedidos_tienda' : 'revisiones';
    await env.DB.prepare(`UPDATE ${tabla} SET cobrado = CASE WHEN cobrado IS NULL THEN ? ELSE NULL END WHERE id = ? AND factura IS NOT NULL`).bind(ahora(), String(c.id)).run();
  } else if (ruta !== 'tiendas') throw new Aviso(404, 'No existe.');
  return json({ tiendas: await resumen(env, cat), ...extra });
}

async function recibir(env: Env, id: string, tienda?: string) {
  const r = await env.DB.prepare(`UPDATE pedidos_tienda SET estado = 'recibido', recibido = ?1 WHERE id = ?2 AND estado = 'enviado' AND (?3 IS NULL OR tienda = ?3)`).bind(ahora(), id, tienda ?? null).run();
  if (!r.meta.changes) throw new Aviso(409, 'Ese envío ya estaba confirmado.');
}

async function guardarTienda(env: Env, cat: Catalogo, c: Record<string, unknown>) {
  const v = Object.fromEntries((['nombre', 'razon', 'nif', 'direccion', 'cp', 'ciudad', 'contacto', 'telefono', 'horario'] as const).map((k) => [k, texto(c[k], 200)]));
  const email = texto(c.email, 254).toLowerCase();
  const notas = typeof c.notas === 'string' ? c.notas.trim().slice(0, 2000) : '';
  const tipo = c.tipo;
  if (!v.nombre) throw new Aviso(400, 'Pon al menos el nombre de la tienda.');
  if (tipo !== 'deposito' && tipo !== 'compra') throw new Aviso(400, 'Elige si trabaja en depósito o te compra las gafas.');
  if (email && !esEmail(email)) throw new Aviso(400, 'Revisa el email: parece que le falta algo.');
  const num = (x: unknown) => (x === '' || x == null ? null : Number(String(x).replace(',', '.')));
  const plazo = num(c.plazo);
  if (plazo !== null && (!Number.isInteger(plazo) || plazo < 0 || plazo > 365)) throw new Aviso(400, 'Los días para pagar tienen que ser un número entero.');
  const d = num(c.descuento);
  const dc = num(c.descuentoCompra) ?? COMPRA / 100;
  if ([d ?? 0, dc].some((x) => !(x >= 0 && x <= 50))) throw new Aviso(400, 'Lo que se queda la tienda va de 0 a 50 %. Por ejemplo, 25 en depósito y 35 si compra.');
  const previa = c.id ? await leerTienda(env, c.id) : null;
  const id = previa?.id ?? `T-${codigo(6)}`;
  // El email es la llave de entrada: no puede servir para dos tiendas.
  if (email && (await env.DB.prepare('SELECT 1 FROM tiendas WHERE email = ? AND id <> ?').bind(email, id).first())) throw new Aviso(409, 'Ese email ya lo usa otra tienda.');
  const campos = 'nombre, razon, nif, direccion, cp, ciudad, contacto, telefono, horario, email, notas, plazo, recargo, activa, tipo, descuento, clave'.split(', ');
  // La contraseña va unida al email: si cambia, la tienda pone otra.
  const vals = [v.nombre, v.razon, v.nif, v.direccion, v.cp, v.ciudad, v.contacto, v.telefono, v.horario, email, notas, plazo, c.recargo ? 1 : 0, c.activa === false ? 0 : 1, tipo, d === null ? null : Math.round(d * 100), previa?.email === email ? previa.clave : null];
  if (previa) await env.DB.prepare(`UPDATE tiendas SET ${campos.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...vals, id).run();
  else await env.DB.prepare(`INSERT INTO tiendas (${campos.join(', ')}, id, creado) VALUES (${campos.map(() => '?').join(', ')}, ?, ?)`).bind(...vals, id, ahora()).run();
  await env.DB.prepare('INSERT INTO condiciones (tienda, compra) VALUES (?1, ?2) ON CONFLICT (tienda) DO UPDATE SET compra = ?2').bind(id, Math.round(dc * 100)).run();
  return id;
}

/** PDF en base64, o null si no viene. */
function leerPdf(v: unknown) {
  if (v == null) return null;
  if (typeof v !== 'string' || !/^JVBER[A-Za-z0-9+/]*={0,2}$/.test(v) || v.length > 1_900_000) throw new Aviso(400, 'El archivo tiene que ser un PDF de menos de 1,4 MB.');
  return v;
}
/** Serie de las facturas que emite GOCHIO aquí: GO-2027-0001, correlativa y sin huecos. */
const SERIE = 'GO';
/** Todo lo que pide el artículo 6 del Reglamento de facturación (RD 1619/2012). Si falta algo, no hay factura. */
async function datosFactura(env: Env, t: Tienda, doc: Omit<ReturnType<typeof cuenta>, 'emisor'> & { emisor: unknown }, operacion: number | null, fecha: number, vence: number | null, compra: boolean) {
  if (doc.emisor) throw new Aviso(409, 'Esa factura la hace la otra empresa con su programa. Apunta aquí su número.');
  if (compra && !operacion) throw new Aviso(409, 'Envía antes el pedido: la factura se hace al salir las gafas.');
  const casa = await leerCasa(env);
  if (!(casa.nombre && casa.nif && casa.direccion)) throw new Aviso(409, 'Pon antes tu nombre, tu DNI/NIF y tu dirección en «Ajustes».');
  const falta = ([['razon', 'el nombre y apellidos o la razón social'], ['nif', 'el DNI/NIF'], ['direccion', 'la dirección'], ['cp', 'el código postal'], ['ciudad', 'la población']] as const).filter(([k]) => !t[k].trim()).map(([, x]) => x);
  if (falta.length) throw new Aviso(409, `Falta en la ficha de la tienda: ${falta.join(', ')}.`);
  if (!/\S\s+\S/.test(t.razon.trim())) throw new Aviso(409, `En la factura no basta con «${t.razon.trim()}»: pon en la ficha de la tienda el nombre con apellidos, o la razón social completa.`);
  return {
    numero: '', fecha, operacion, vence, tipo: compra ? 'compra' : 'deposito', emisor: casa,
    cliente: { nombre: t.nombre, razon: t.razon, nif: t.nif, direccion: t.direccion, cp: t.cp, ciudad: t.ciudad },
    lineas: doc.lineas, uds: doc.uds, base: doc.base, iva: doc.iva, re: doc.re, total: doc.total,
  };
}
/** Con `emitir` hace la factura (número y datos congelados). Sin él, apunta el número de la factura hecha fuera, fija los precios y guarda el PDF si lo hay. */
async function facturar(env: Env, cat: Catalogo, c: Record<string, unknown>, avisar: (t: Tienda, clave: string, asunto: string, cuerpo: string) => Promise<void>) {
  const id = String(c.id);
  const emitir = c.emitir === true;
  const num = emitir ? '' : texto(c.numero, 40);
  if (!emitir && !num) throw new Aviso(400, 'Pon el número de la factura.');
  if (new RegExp(`^${SERIE}-`, 'i').test(num)) throw new Aviso(400, `Los números que empiezan por ${SERIE}- los pone la gestión.`);
  const pdf = emitir ? null : leerPdf(c.pdf);
  const compra = id.startsWith('PT-');
  const fila = await env.DB.prepare(`SELECT tienda FROM ${compra ? 'pedidos_tienda' : 'revisiones'} WHERE id = ?`).bind(id).first<{ tienda: string }>();
  if (!fila) throw new Aviso(404, 'No encontramos eso.');
  const t = await leerTienda(env, fila.tienda);
  const [x] = await resumen(env, cat, t.id);
  const doc = compra ? x.pedidos.find((p) => p.id === id && p.tipo === 'compra' && p.clase === 'pedido' && p.estado !== 'anulado') : x.revisiones.find((r) => r.id === id && r.estado === 'ok');
  if (!doc) throw new Aviso(409, 'Todavía no se puede facturar.');
  if (doc.factura) throw new Aviso(409, 'Ya tiene factura.');
  if (!doc.uds) throw new Aviso(409, 'No se vendió nada: no hay factura.');
  if (doc.total === null) throw new Aviso(409, 'Pon antes el porcentaje de esta tienda en su ficha.');
  if (await env.DB.prepare('SELECT 1 FROM pedidos_tienda WHERE factura = ?1 UNION SELECT 1 FROM revisiones WHERE factura = ?1').bind(num).first()) throw new Aviso(409, 'Ese número de factura ya está usado.');
  const s = ahora();
  const vence = t.plazo === null ? null : s + t.plazo * DIA;
  const tabla = compra ? 'pedidos_tienda' : 'revisiones';
  const operacion = compra ? (doc as { enviado: number | null }).enviado : doc.creado;
  // El número sale en la misma operación que guarda la factura: ni huecos ni repetidos.
  await env.DB.batch([
    ...(emitir
      ? [env.DB.prepare(`INSERT INTO facturas_emitidas (ref, ano, n, creado, datos)
          SELECT ?1, ?2, COALESCE(MAX(n), 0) + 1, ?3, json_set(?4, '$.numero', printf('${SERIE}-%d-%04d', ?2, COALESCE(MAX(n), 0) + 1)) FROM facturas_emitidas WHERE ano = ?2 HAVING (SELECT factura FROM ${tabla} WHERE id = ?1) IS NULL`)
          .bind(id, anoDe(s), s, JSON.stringify(await datosFactura(env, t, doc, operacion, s, vence, compra))),
        env.DB.prepare(`UPDATE ${tabla} SET factura = (SELECT json_extract(datos, '$.numero') FROM facturas_emitidas WHERE ref = ?1), facturado = ?2, vence = ?3 WHERE id = ?1 AND factura IS NULL`).bind(id, s, vence)]
      : [env.DB.prepare(`UPDATE ${tabla} SET factura = ?, facturado = ?, vence = ? WHERE id = ? AND factura IS NULL`).bind(num, s, vence, id)]),
    // Los precios quedan fijados: cambiar después el PVP o el descuento no toca lo ya facturado.
    ...(compra
      ? doc.lineas.map((l) => env.DB.prepare('UPDATE pt_lineas SET precio = ? WHERE pedido = ? AND code = ?').bind(l.precio, id, l.code))
      : [env.DB.prepare('UPDATE revisiones SET precios = ? WHERE id = ? AND precios IS NULL').bind(JSON.stringify(Object.fromEntries(doc.lineas.map((l) => [l.code, l.precio]))), id)]),
    ...(pdf ? [env.DB.prepare('INSERT OR REPLACE INTO facturas_pdf (ref, pdf) VALUES (?, ?)').bind(id, pdf)] : []),
    ...(pdf && t.email ? [adjuntar(env, `${id}:factura`, 'factura.pdf', pdf)] : []),
  ]);
  if (emitir) return; // sale con su PDF desde `factura-email`
  await avisar(t, `${id}:factura`, `Factura ${num} de GOCHIO`, `Ya tienes la factura ${num}${pdf ? ' en tu zona, en «Facturas»' : ''}.`);
}
export async function verPdf(env: Env, ref: string, tienda?: string) {
  const f = await env.DB.prepare(`SELECT pdf FROM facturas_pdf WHERE ref = ?1 AND (?2 IS NULL OR EXISTS (SELECT 1 FROM pedidos_tienda WHERE id = ?1 AND tienda = ?2) OR EXISTS (SELECT 1 FROM revisiones WHERE id = ?1 AND tienda = ?2))`).bind(ref, tienda ?? null).first<{ pdf: string }>();
  if (!f) throw new Aviso(404, 'No encontramos esa factura.');
  return new Response(Uint8Array.from(atob(f.pdf), (x) => x.charCodeAt(0)), { headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="factura-gochio.pdf"', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

// ---------- Lo que ve cada tienda ----------
const DURA = 30 * DIA;
const galleta = (v: string, dura: number) => `tienda=${v}; Path=/api/tiendas; HttpOnly; Secure; SameSite=Strict; Max-Age=${dura}`;
const resumenClave = (env: Env, id: string, clave: string) => hmac(env.GESTION_CLAVE!, `clave:${id}:${clave}`);
/** La firma lleva dentro la contraseña: al cambiarla se cierran las sesiones abiertas en otros sitios. */
export const firmaTienda = async (env: Env, t: Pick<Tienda, 'id' | 'clave'>, hasta: number) => `${t.id}.${hasta}.${await hmac(env.GESTION_CLAVE!, `tienda:${t.id}:${hasta}:${t.clave}`)}`;
async function abrirSesion(env: Env, t: Pick<Tienda, 'id' | 'clave'>) {
  return json({ ok: true, id: t.id }, 200, { 'set-cookie': galleta(await firmaTienda(env, t, ahora() + DURA), DURA) });
}
async function quien(env: Env, req: Request) {
  const v = /(?:^|;\s*)tienda=(T-\w+)\.(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') ?? '');
  if (!v || (env.GESTION_CLAVE ?? '').length < 12 || Number(v[2]) < ahora()) return null;
  const t = await env.DB.prepare('SELECT * FROM tiendas WHERE id = ? AND activa = 1').bind(v[1]).first<Tienda>();
  return t && igual(`${v[1]}.${v[2]}.${v[3]}`, await firmaTienda(env, t, Number(v[2]))) ? t : null;
}
const porEmail = (env: Env, v: unknown) => env.DB.prepare(`SELECT * FROM tiendas WHERE email = ? AND email <> '' AND activa = 1`).bind(texto(v, 254).toLowerCase()).first<Tienda>();
const esClave = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

export async function zonaTiendas(env: Env, req: Request, ruta: string, c: Record<string, unknown>, origen: string) {
  if ((env.GESTION_CLAVE ?? '').length < 12) throw new Aviso(503, 'La zona de tiendas todavía no está abierta.');
  if (ruta === 'entrar') {
    await limitar(env, req, 'entrar-tienda', 15, 900);
    await limitar(env, req, 'entrar-email', 10, 900, texto(c.email, 254).toLowerCase());
    const t = await porEmail(env, c.email);
    if (!t?.clave || !esClave(c.clave) || !igual(t.clave, await resumenClave(env, t.id, c.clave))) throw new Aviso(401, 'El email o la contraseña no son correctos.');
    return abrirSesion(env, t);
  }
  if (ruta === 'olvidada') {
    await limitar(env, req, 'olvidada', 4, 900);
    // Igual para cualquier email: no se promete un enlace que no puede salir.
    if (!correoListo(env)) throw new Aviso(503, 'Ahora mismo no podemos mandarte el enlace por email. Pídeselo a GOCHIO y te lo manda por otro lado.');
    const t = await porEmail(env, c.email);
    if (t) await invitar(env, t, origen, 'olvido');
    return json({ ok: true }); // no decimos si el email existe
  }
  if (ruta === 'invitacion' || ruta === 'poner-clave' || ruta === 'entrar-enlace') {
    await limitar(env, req, 'invitacion', 20, 900);
    const resumenLlave = await sha(String(c.llave ?? ''));
    const t = await env.DB.prepare('SELECT t.* FROM invitaciones i JOIN tiendas t ON t.id = i.tienda WHERE i.llave = ? AND i.caduca > ? AND t.activa = 1').bind(resumenLlave, ahora()).first<Tienda>();
    if (!t) throw new Aviso(404, 'Este enlace ya no sirve. Pide otro en «He olvidado mi contraseña».');
    if (ruta === 'invitacion') return json({ nombre: t.nombre, email: t.email, conClave: !!t.clave });
    // La primera vez puede entrar con el enlace y poner la contraseña después.
    const luego = ruta === 'entrar-enlace';
    if (luego && t.clave) throw new Aviso(409, 'Tu tienda ya tiene contraseña. Pon una nueva para entrar.');
    if (!luego && !esClave(c.clave)) throw new Aviso(400, 'La contraseña no ha llegado bien. Prueba otra vez.');
    const clave = luego ? null : await resumenClave(env, t.id, c.clave as string);
    const r = await env.DB.prepare('DELETE FROM invitaciones WHERE llave = ?').bind(resumenLlave).run();
    if (!r.meta.changes) throw new Aviso(404, 'Este enlace ya se ha usado.');
    if (!luego) await env.DB.prepare('UPDATE tiendas SET clave = ? WHERE id = ?').bind(clave, t.id).run();
    return abrirSesion(env, { id: t.id, clave });
  }
  const t = await quien(env, req);
  if (!t) throw new Aviso(401, 'Entra con tu email y tu contraseña.');
  const avisarJefe = async (clave: string, asunto: string, cuerpo: string) => {
    if (!env.CORREO_AVISOS) return;
    await apuntar(env, { clave, para: env.CORREO_AVISOS, responder: t.email, asunto, texto: `${cuerpo}\n\n[Ver en mi gestión] ${origen}/gestion` }).run();
    await enviarPendientes(env);
  };
  if (ruta === 'mi-clave') {
    // Solo la primera. Para cambiarla hace falta el enlace que llega a su email.
    if (!esClave(c.clave)) throw new Aviso(400, 'La contraseña no ha llegado bien. Prueba otra vez.');
    const clave = await resumenClave(env, t.id, c.clave);
    const r = await env.DB.prepare('UPDATE tiendas SET clave = ? WHERE id = ? AND clave IS NULL').bind(clave, t.id).run();
    if (!r.meta.changes) throw new Aviso(409, 'Ya tienes contraseña. Para cambiarla, ve a «Mi cuenta».');
    await env.DB.prepare('DELETE FROM invitaciones WHERE tienda = ?').bind(t.id).run();
    return abrirSesion(env, { id: t.id, clave });
  }
  const extra: Record<string, unknown> = {};
  const cat = await catalogo(env);
  if (ruta === 'salir') return json({ ok: true }, 200, { 'set-cookie': galleta('', 0) });
  if (ruta === 'recibido') await recibir(env, String(c.id), t.id);
  else if (ruta === 'vendida') {
    if (!cat.some((p) => p.code === c.code)) throw new Aviso(400, 'No encontramos esa gafa.');
    const id = `V-${codigo(10)}`;
    // Se comprueba y se apunta de una vez: dos toques seguidos no pueden dejarlo en negativo.
    const r = await env.DB.prepare(`INSERT INTO ventas (id, tienda, creado, code, qty) SELECT ?1, ?2, ?3, ?4, 1 WHERE (SELECT COALESCE(SUM(q), 0) FROM (${DEPOSITO}) WHERE tienda = ?2 AND code = ?4) > 0`).bind(id, t.id, ahora(), c.code).run();
    if (!r.meta.changes) throw new Aviso(409, 'No te constan más de ese modelo.');
    extra.venta = id;
  } else if (ruta === 'deshacer') {
    const r = await env.DB.prepare(`DELETE FROM ventas WHERE id = ? AND tienda = ? AND revision IS NULL AND id LIKE 'V-%'`).bind(String(c.id), t.id).run();
    if (!r.meta.changes) throw new Aviso(409, 'Esa venta ya no se puede deshacer.');
  } else if (ruta === 'revisar') {
    const dudas = await revisar(env, cat, t, c, 'tienda');
    extra.dudas = dudas;
    await avisarJefe(`revision:${codigo(10)}`, `Revisión de ${t.nombre}`, `${t.nombre} ha hecho su revisión de 15 días.${dudas ? ' Hay gafas que faltan y no se han vendido: decide qué haces con ellas en «Facturas».' : ''}`);
  } else if (ruta === 'pedir') {
    await limitar(env, req, 'pedir', 10, 3600);
    const qs = cantidades(paraTienda(cat, t.id), c.lineas);
    const nota = texto(c.nota, 300);
    extra.pedido = await pedir(env, cat, await leerTienda(env, t.id), qs, nota, 'tienda');
    // A la tienda le queda por escrito lo que ha pedido. Sin precios: van en la factura.
    await apuntar(env, { clave: `${extra.pedido}:recibido`, para: t.email, asunto: `Hemos recibido tu pedido ${extra.pedido}`, texto: `Hola, ${t.contacto || t.nombre}:\n\nYa tenemos tu pedido. Te escribimos cuando salga.\n\n${lista(cat, qs)}${nota ? `\nNota: ${nota}` : ''}\n\nLo enviamos a:\n${t.nombre}\n${t.direccion}\n${t.cp} ${t.ciudad}\n\n¿Hay algo mal? Responde a este email antes de que salga.\n\n[Ver mis pedidos] ${origen}/profesionales` }).run();
    await avisarJefe(`${extra.pedido}:nuevo`, `Pedido de ${t.nombre}`, `${lista(cat, qs)}${nota ? `\nNota: ${nota}` : ''}\n\nEnviar a:\n${t.nombre}\n${t.direccion}\n${t.cp} ${t.ciudad}`);
  } else if (ruta !== 'datos') throw new Aviso(404, 'No existe.');
  const [[r], { results: stock }] = await Promise.all([resumen(env, cat, t.id), env.DB.prepare('SELECT code, unidades FROM stock').all<{ code: string; unidades: number }>()]);
  const { notas: _n, ...mia } = r; // las notas internas no salen de la gestión
  // De los productos privados solo sale lo suyo: lo que puede pedir y lo que ya ha tenido.
  const pide = paraTienda(cat, t.id);
  const suyos = new Set([...pide.map((p) => p.code), ...r.deposito.map((l) => l.code), ...[...r.pedidos, ...r.revisiones, r.vendidas].flatMap((x) => x.lineas.map((l) => l.code))]);
  const solo = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => suyos.has(k)));
  Object.assign(mia, { precios: solo(r.precios), preciosDep: solo(r.preciosDep), preciosCompra: solo(r.preciosCompra), modos: solo(r.modos) });
  const { iban: _i, ...casa } = await leerCasa(env);
  const conOtra = [...r.pedidos, ...r.revisiones].some((x) => x.emisor);
  return json({
    tienda: mia, casa, logoOtra: conOtra ? (await leerOtra(env)).logo : '',
    fotos: Object.fromEntries(cat.filter((p) => p.foto && suyos.has(p.code)).map((p) => [p.code, p.foto])),
    // A la tienda solo le decimos hasta 20: el stock exacto no se enseña.
    productos: pide.map((p) => ({ code: p.code, nombre: p.name, lente: p.lente, pvp: p.pvp, hay: Math.min(20, stock.find((s) => s.code === p.code)?.unidades ?? 0) })),
    ...extra,
  });
}
export async function pdfTienda(env: Env, req: Request, ref: string) {
  const t = await quien(env, req);
  if (!t) throw new Aviso(401, 'Entra con tu email y tu contraseña.');
  return verPdf(env, ref, t.id);
}

export const textoRevision = (nombre: string, origen: string, segundo: boolean, conClave: boolean) => ({
  asunto: segundo ? 'Te falta revisar tus gafas GOCHIO' : 'Toca revisar tus gafas GOCHIO',
  texto: `Hola, ${nombre}:\n\n${segundo ? 'Todavía no nos consta tu revisión de estos 15 días.' : 'Han pasado 15 días.'} Cuenta las gafas GOCHIO que te quedan: las que falten se apuntan solas como vendidas. Se tarda un minuto.\n\n[Contar mis gafas] ${origen}/profesionales?ir=revisar${conClave ? '' : `\n\n¿Todavía no has puesto tu contraseña? Pulsa «He olvidado mi contraseña» y te mandamos un enlace a este email.`}`,
});
/** Recordatorio de la revisión: un email el día que toca, otro a los 3 días si no la ha hecho, y nada más hasta la siguiente. */
const INSISTE = 3 * DIA;
export async function recordar(env: Env, origen: string) {
  const s = ahora();
  const avisos = (await resumen(env, await catalogo(env))).filter((t) => t.activa && t.email && t.revisar && t.revisar <= s && !t.revisiones.some((r) => r.estado === 'dudas'));
  for (const t of avisos) {
    const segundo = s >= t.revisar! + INSISTE;
    const clave = `revisa:${t.id}:${t.revisar}`;
    // Si el primero salió tarde (emails sin conectar), el segundo espera también sus 3 días.
    const primero = await env.DB.prepare('SELECT enviado FROM correos WHERE clave = ?').bind(clave).first<{ enviado: number | null }>();
    if (primero && !(segundo && primero.enviado && s >= primero.enviado + INSISTE)) continue;
    await apuntar(env, {
      clave: primero ? `${clave}:2` : clave, para: t.email, ...textoRevision(t.contacto || t.nombre, origen, !!primero, !!t.conClave),
    }).run();
  }
}
