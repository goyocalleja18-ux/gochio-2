// Adapta los botones de compra a la realidad: tienda cerrada, agotada o a la venta.
import { PREVIA, estadoTienda, type Estado } from './api';
import { ponerPrecios } from './cart';
import { enEuros, minimo } from '../data/envio';

/** Precios y envío de la gestión, si no son los que ya trae la página. */
function precios(e: Estado) {
  if (!e.precios || !e.envios) return;
  for (const [linea, { pvp, antes }] of Object.entries(e.precios)) {
    document.querySelectorAll(`[data-pvp='${linea}']`).forEach((x) => (x.textContent = enEuros(pvp)));
    document.querySelectorAll<HTMLElement>(`[data-antes='${linea}']`).forEach((x) => { x.hidden = !antes; x.textContent = antes ? `Antes ${enEuros(antes)}` : ''; });
  }
  document.querySelectorAll('[data-envio-min]').forEach((x) => (x.textContent = enEuros(minimo(e.envios!))));
  ponerPrecios(e.precios);
}

export async function initTienda() {
  const raiz = document.documentElement;
  const hayCompra = document.querySelector('[data-add], [data-si-cerrada]');
  // En las páginas sin compra no corre prisa (y la vista previa tiene que cargar su servidor).
  if (!hayCompra && PREVIA) await new Promise((r) => setTimeout(r, 1500));
  const e = await estadoTienda();
  precios(e);
  const cerrada = e.tienda === 'cerrada';
  raiz.dataset.tienda = e.tienda;

  document.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((b) => {
    const nada = cerrada || !e.stock[b.dataset.add!];
    b.disabled = nada;
    if (nada) (b.querySelector('span') ?? b).textContent = cerrada ? 'Próximamente' : 'Agotada';
  });
  // Ficha de producto: en lugar de comprar, «Avísame».
  document.querySelectorAll<HTMLElement>('[data-compra]').forEach((c) => {
    const nada = cerrada || !e.stock[c.dataset.compra!];
    c.querySelectorAll<HTMLElement>('[data-si-venta]').forEach((x) => (x.hidden = nada));
    c.querySelectorAll<HTMLElement>('[data-si-cerrada]').forEach((x) => (x.hidden = !nada));
    const t = c.querySelector('[data-cerrada-t]');
    if (t) t.textContent = cerrada ? 'Todavía no están a la venta online.' : 'Agotada por ahora.';
  });
}
