// Stock y precios, con el mismo reparto que usa Shopify:
// disponible (se puede vender) + reservado (pedido y sin enviar) = en tu almacén.
import type { Env } from './entorno';
import { Aviso, ahora } from './entorno';
import { ajuste } from './base';
import { families, products, type FamilyId } from '../src/data/coleccion';
import { enviosBase, ZONAS, type Envios } from '../src/data/envio';

/** Por línea y en céntimos. `pvp` y `antes` con IVA; `coste` sin IVA y solo para la gestión. */
export interface Precio { pvp: number; antes: number | null; coste: number | null }
export type Precios = Record<FamilyId, Precio>;
export async function leerPrecios(env: Env): Promise<Precios> {
  const g = JSON.parse((await ajuste(env, 'precios')) ?? '{}');
  return Object.fromEntries(families.map((f) => [f.id, { pvp: f.price * 100, antes: null, coste: null, ...g[f.id] }])) as Precios;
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
  const p = products.find((x) => x.code === c.code);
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
