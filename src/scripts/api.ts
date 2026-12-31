// Conexión con el servidor de la tienda (worker/).
// En la vista previa el mismo servidor corre dentro del navegador, con datos de ejemplo.
export const PREVIA = import.meta.env.PUBLIC_VISTA_PREVIA === '1';
import type { D } from './ui';
import type { Envios } from '../data/envio';
const SIN_RED = 'No hay conexión con la tienda. Prueba otra vez en un momento.';

const pedir = async (ruta: string, init?: { method: string; body: string }): Promise<Response> =>
  import.meta.env.PUBLIC_VISTA_PREVIA === '1'
    ? (await import('../previa/servidor')).atender(ruta, init)
    : fetch(ruta, init && { ...init, headers: { 'content-type': 'application/json' } });

export async function enviar(ruta: string, datos: D): Promise<{ ok: boolean; status: number; data: D }> {
  try {
    const r = await pedir(`/api/${ruta}`, { method: 'POST', body: JSON.stringify(datos) });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data: r.ok ? data : { error: SIN_RED, ...data } };
  } catch (e) {
    if (PREVIA) console.error(e);
    return { ok: false, status: 0, data: { error: SIN_RED } };
  }
}
export async function leer(ruta: string): Promise<{ ok: boolean; status: number; data: D }> {
  try {
    const r = await pedir(`/api/${ruta}`);
    return { ok: r.ok, status: r.status, data: await r.json() };
  } catch (e) {
    if (PREVIA) console.error(e);
    return { ok: false, status: 0, data: { error: SIN_RED } };
  }
}

export interface Estado { tienda: 'abierta' | 'cerrada'; prueba: boolean; stock: Record<string, number>; precios?: Record<string, { pvp: number; antes: number | null }>; envios?: Envios }
/** Si el servidor no contesta, la tienda se trata como cerrada: nunca se ofrece algo que no se puede comprar. */
export async function estadoTienda(): Promise<Estado> {
  const r = await leer('estado');
  return r.ok ? (r.data as Estado) : { tienda: 'cerrada', prueba: false, stock: {} };
}

/** Cambia de página. La vista previa vive en una carpeta y no admite «?…»: los datos pasan por sessionStorage. */
export function ir(url: string) {
  if (!PREVIA) { location.href = url; return; }
  const u = new URL(url, 'https://gochio.com');
  try { sessionStorage.setItem('previa-datos', u.search); } catch { /* sin almacenamiento */ }
  location.href = `${document.documentElement.dataset.raiz ?? '/'}${u.pathname.replace(/^\/|\/$/g, '')}/index.html`;
}
export function parametros() {
  if (!PREVIA) return new URLSearchParams(location.search);
  let q = '';
  try { q = sessionStorage.getItem('previa-datos') ?? ''; } catch { /* sin almacenamiento */ }
  return new URLSearchParams(q);
}
