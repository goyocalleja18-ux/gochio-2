// Adapta los botones de compra a la realidad: tienda cerrada, agotada o a la venta.
import { PREVIA, estadoTienda } from './api';

export async function initTienda() {
  if (PREVIA) return;
  const raiz = document.documentElement;
  const hayCompra = document.querySelector('[data-add], [data-si-cerrada]');
  if (!hayCompra) return;
  const e = await estadoTienda();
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
