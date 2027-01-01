// Stock y precios, con el mismo reparto que usa Shopify:
// disponible (se puede vender) + reservado (pedido y sin enviar) = en tu almacén.
import type { Env } from './entorno';
import { Aviso, ahora } from './entorno';
import { ajuste } from './base';
import { families, familyById, products, type FamilyId } from '../src/data/coleccion';
import { titular } from '../src/data/legal';
import { olvidar, publicada, revisar } from './web';
import { enviosBase, ZONAS, type Envios } from '../src/data/envio';

/** Por línea y en céntimos. `pvp` y `antes` con IVA; `coste` sin IVA y solo para la gestión. */
export interface Precio { pvp: number; antes: number | null; coste: number | null }
export type Precios = Record<FamilyId, Precio>;
export async function leerPrecios(env: Env): Promise<Precios> {
  const g = JSON.parse((await ajuste(env, 'precios')) ?? '{}');
  return Object.fromEntries(families.map((f) => [f.id, { pvp: f.price * 100, antes: null, coste: null, ...g[f.id] }])) as Precios;
}

/** Otra empresa que hace los albaranes y facturas de algunos productos privados. Sus datos viven solo en la base de datos. */
export interface Emisor { nombre: string; nif: string; direccion: string }
const IMAGEN = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
const LOGO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
export const leerOtra = async (env: Env): Promise<Emisor & { codes: string[]; logo: string }> => ({ nombre: '', nif: '', direccion: '', codes: [], logo: '', ...JSON.parse((await ajuste(env, 'otra')) ?? '{}') });
export async function guardarOtra(env: Env, c: Record<string, unknown>) {
  const t = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
  const codes = (await catalogo(env)).filter((p) => p.privado && Array.isArray(c.codes) && c.codes.includes(p.code)).map((p) => p.code);
  // Sin `logo` se queda el que hubiera; vacío, se quita.
  const logo = c.logo === undefined ? (await leerOtra(env)).logo : String(c.logo);
  if (logo && (!LOGO.test(logo) || logo.length > 90_000)) throw new Aviso(400, 'Ese logo no vale. Prueba con otro en JPG o PNG.');
  const o = { nombre: t(c.nombre), nif: t(c.nif), direccion: t(c.direccion), codes, logo };
  if (codes.length && !(o.nombre && o.nif && o.direccion)) throw new Aviso(400, 'Pon el nombre, el NIF y la dirección de esa empresa.');
  await guardarAjuste(env, 'otra', o).run();
}
/** Tus datos en albaranes y facturas. Los escribe el titular en Ajustes; lo que falte sale de los datos legales de la web. */
export interface Casa extends Emisor { iban: string; email: string; telefono: string }
export const leerCasa = async (env: Env): Promise<Casa> => {
  const g = JSON.parse((await ajuste(env, 'casa')) ?? '{}');
  return { nombre: g.nombre || titular.nombre || '', nif: g.nif || titular.nif || '', direccion: g.direccion || titular.direccion || '', iban: g.iban || '', email: titular.email ?? '', telefono: titular.telefono ?? '' };
};
export async function guardarCasa(env: Env, c: Record<string, unknown>) {
  const t = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
  const iban = t(c.iban).replace(/\s/g, '').toUpperCase();
  if (iban && !ibanValido(iban)) throw new Aviso(400, 'Revisa el IBAN: algún número no cuadra.');
  const casa = { nombre: t(c.nombre), nif: t(c.nif).toUpperCase(), direccion: t(c.direccion), iban };
  if (await publicada(env)) revisar(casa); // ya se ven en la web: no dejarlos a medias
  await guardarAjuste(env, 'casa', casa).run();
  olvidar();
}
/** Dígitos de control del IBAN: detecta un número mal copiado. */
const ibanValido = (v: string) => /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v) && [...(v.slice(4) + v.slice(0, 4))].reduce((r, x) => Number(`${r}${parseInt(x, 36)}`) % 97, 0) === 1;
const leerSiempre = async (env: Env): Promise<string[]> => JSON.parse((await ajuste(env, 'siempre')) ?? '[]');
async function ponerSiempre(env: Env, code: string, si: unknown) {
  if (si === undefined) return;
  const l = (await leerSiempre(env)).filter((x) => x !== code);
  await guardarAjuste(env, 'siempre', si === true ? [...l, code] : l).run();
}
/** Todo lo que se puede mover: las gafas de la web y los productos añadidos en la gestión (`privado`). */
export interface Articulo { code: string; name: string; linea: FamilyId | null; /** Tipo de lente: «Transparente», «Polarizada», «Fotocromática». */ lente: string; pvp: number; coste: number | null; privado: boolean; activo: boolean; tiendas: string[]; foto: string; emisor: Emisor | null; /** Va en depósito aunque la tienda ya compre lo demás. */ siempre: boolean }
export type Catalogo = Articulo[];
export async function catalogo(env: Env): Promise<Catalogo> {
  const [precios, otra, siempre, extras] = await Promise.all([
    leerPrecios(env),
    leerOtra(env),
    leerSiempre(env),
    env.DB.prepare('SELECT * FROM extras ORDER BY creado, code').all<{ code: string; activo: number; nombre: string; pvp: number; coste: number | null; tiendas: string; foto: string }>(),
  ]);
  return [
    ...products.map((p) => ({ code: p.code, name: p.name, linea: p.family, lente: familyById(p.family).lensShort, pvp: precios[p.family].pvp, coste: precios[p.family].coste, privado: false, activo: true, tiendas: [], foto: '', emisor: null, siempre: false })),
    ...extras.results.map((x) => ({ code: x.code, name: x.nombre, linea: null, lente: '', pvp: x.pvp, coste: x.coste, privado: true, activo: !!x.activo, tiendas: JSON.parse(x.tiendas) as string[], foto: x.foto, emisor: otra.codes.includes(x.code) ? { nombre: otra.nombre, nif: otra.nif, direccion: otra.direccion } : null, siempre: siempre.includes(x.code) })),
  ];
}
export const articulo = (cat: Catalogo, code: string) => cat.find((p) => p.code === code)!;
/** Lo que una tienda puede pedir: la gama y los productos que GOCHIO le haya abierto a ella. */
export const paraTienda = (cat: Catalogo, tienda: string) => cat.filter((p) => !p.privado || (p.activo && p.tiendas.includes(tienda)));

/** Crea o cambia un producto privado. Devuelve su código. */
export async function guardarProducto(env: Env, c: Record<string, unknown>) {
  const nombre = typeof c.nombre === 'string' ? c.nombre.trim().slice(0, 80) : '';
  if (!nombre) throw new Aviso(400, 'Pon el nombre del producto.');
  const pvp = importe(c.pvp, false)!;
  if (pvp < 100) throw new Aviso(400, 'El PVP tiene que ser de 1 € o más.');
  const coste = importe(c.coste ?? null, true);
  const { results: ts } = await env.DB.prepare('SELECT id FROM tiendas').all<{ id: string }>();
  const tiendas = JSON.stringify(Array.isArray(c.tiendas) ? ts.map((t) => t.id).filter((id) => (c.tiendas as unknown[]).includes(id)) : []);
  // Sin `foto` se queda la que hubiera; vacía, se quita.
  const foto = c.foto === undefined ? null : String(c.foto);
  if (foto && (!IMAGEN.test(foto) || foto.length > 90_000)) throw new Aviso(400, 'Esa foto no vale. Prueba con otra en JPG o PNG.');
  if (c.code) {
    const r = await env.DB.prepare('UPDATE extras SET nombre = ?, pvp = ?, coste = ?, tiendas = ?, foto = COALESCE(?, foto), activo = ? WHERE code = ?').bind(nombre, pvp, coste, tiendas, foto, c.activo === false ? 0 : 1, String(c.code)).run();
    if (!r.meta.changes) throw new Aviso(404, 'No encontramos ese producto.');
    await ponerSiempre(env, String(c.code), c.siempre);
    return String(c.code);
  }
  const n = (c.cantidad ?? 0) as number;
  if (!Number.isInteger(n) || n < 0 || n > 99999) throw new Aviso(400, 'Pon un número entero, 0 o más.');
  const { n: van } = (await env.DB.prepare('SELECT count(*) AS n FROM extras').first<{ n: number }>())!;
  const code = `P-${String(van + 1).padStart(3, '0')}`;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO extras (code, creado, nombre, pvp, coste, tiendas, foto) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(code, ahora(), nombre, pvp, coste, tiendas, foto ?? ''),
    ...(n ? mover(env, code, n, 'Producto nuevo') : []),
  ]);
  await ponerSiempre(env, code, c.siempre);
  return code;
}
export const leerEnvios = async (env: Env): Promise<Envios> => ({ ...enviosBase, ...JSON.parse((await ajuste(env, 'envios')) ?? '{}') });
export const guardarAjuste = (env: Env, clave: string, valor: unknown) =>
  env.DB.prepare('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor').bind(clave, typeof valor === 'string' ? valor : JSON.stringify(valor));

/** Cambia el disponible y lo deja en el historial. Si bajara de 0 salta el CHECK y se deshace todo el lote. */
export const mover = (env: Env, code: string, cambio: number, motivo: string) => [
  env.DB.prepare('INSERT OR IGNORE INTO stock (code, unidades) VALUES (?, 0)').bind(code),
  env.DB.prepare('UPDATE stock SET unidades = unidades + ? WHERE code = ?').bind(cambio, code),
  env.DB.prepare('INSERT INTO movimientos (creado, code, cambio, motivo) VALUES (?, ?, ?, ?)').bind(ahora(), code, cambio, motivo),
];

/** Motivos del ajuste a mano. El signo lo pone el motivo: así no hay que escribir números negativos. */
const MOTIVOS: Record<string, [signo: 1 | -1, texto: string]> = {
  llegan: [1, 'Han llegado gafas nuevas'],
  devuelta: [1, 'Un cliente ha devuelto'],
  rotas: [-1, 'Rotas o perdidas'],
  regalo: [-1, 'Regalo o promoción'],
};
export async function ajustarStock(env: Env, c: Record<string, unknown>) {
  const p = (await catalogo(env)).find((x) => x.code === c.code);
  const n = c.cantidad as number;
  if (!p || !Number.isInteger(n) || n < 0 || n > 99999) throw new Aviso(400, 'Pon un número entero, 0 o más.');
  if (c.motivo === 'corregir') {
    // Se fija el número. Si se vendió alguna mientras escribías, no se pisa: se avisa.
    const antes = Number(c.antes);
    await env.DB.prepare('INSERT OR IGNORE INTO stock (code, unidades) VALUES (?, 0)').bind(p.code).run();
    const r = await env.DB.prepare('UPDATE stock SET unidades = ? WHERE code = ? AND unidades = ?').bind(n, p.code, antes).run();
    if (!r.meta.changes) throw new Aviso(409, `El stock de ${p.name} ha cambiado mientras lo editabas. Mira el número nuevo y vuelve a ponerlo.`);
    if (n !== antes) await env.DB.prepare('INSERT INTO movimientos (creado, code, cambio, motivo) VALUES (?, ?, ?, ?)').bind(ahora(), p.code, n - antes, 'Corregido a mano').run();
    return;
  }
  const m = Object.hasOwn(MOTIVOS, String(c.motivo)) ? MOTIVOS[String(c.motivo)] : null;
  if (!m || !n) throw new Aviso(400, 'Elige qué ha pasado y cuántas gafas son.');
  try {
    await env.DB.batch(mover(env, p.code, m[0] * n, m[1]));
  } catch (e) {
    if (/CHECK/i.test(String(e))) throw new Aviso(409, `No puedes quitar ${n}: no quedan tantas ${p.name}.`);
    throw e;
  }
}

const importe = (v: unknown, vacio: boolean) => {
  if (v === null && vacio) return null;
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 200000) throw new Aviso(400, 'Revisa los precios: tienen que ser números, por ejemplo 49 o 49,90.');
  return v as number;
};
export async function guardarPrecio(env: Env, c: Record<string, unknown>) {
  const f = families.find((x) => x.id === c.linea);
  if (!f) throw new Aviso(400, 'No encontramos esa línea.');
  const p = { pvp: importe(c.pvp, false)!, antes: importe(c.antes, true), coste: importe(c.coste, true) };
  if (p.pvp < 100) throw new Aviso(400, 'El PVP tiene que ser de 1 € o más.');
  if (p.antes !== null && p.antes <= p.pvp) throw new Aviso(400, 'El precio anterior tiene que ser más alto que el PVP. Si no hay rebaja, déjalo vacío.');
  await guardarAjuste(env, 'precios', { ...(await leerPrecios(env)), [f.id]: p }).run();
}
export async function guardarEnvios(env: Env, c: Record<string, unknown>) {
  const e = Object.fromEntries(ZONAS.map(({ id }) => {
    const v = c[id];
    if (!Array.isArray(v) || v.length !== 2) throw new Aviso(400, 'Falta algún precio de envío.');
    return [id, v.map((x) => importe(x, false))];
  }));
  await guardarAjuste(env, 'envios', e).run();
}
