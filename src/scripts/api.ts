// Conexión con el servidor de la tienda (worker/). En la vista previa no hay servidor.
export const PREVIA = import.meta.env.PUBLIC_VISTA_PREVIA === '1';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Datos = Record<string, any>;
const SIN_RED = 'No hay conexión con la tienda. Prueba otra vez en un momento.';

export async function enviar(ruta: string, datos: Datos): Promise<{ ok: boolean; status: number; data: Datos }> {
  try {
    const r = await fetch(`/api/${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data: r.ok ? data : { error: SIN_RED, ...data } };
  } catch {
    return { ok: false, status: 0, data: { error: SIN_RED } };
  }
}

export interface Estado { tienda: 'abierta' | 'cerrada'; prueba: boolean; stock: Record<string, number> }
/** Si el servidor no contesta, la tienda se trata como cerrada: nunca se ofrece algo que no se puede comprar. */
export async function estadoTienda(): Promise<Estado> {
  try {
    const r = await fetch('/api/estado');
    if (r.ok) return await r.json();
  } catch { /* sin conexión */ }
  return { tienda: 'cerrada', prueba: false, stock: {} };
}
