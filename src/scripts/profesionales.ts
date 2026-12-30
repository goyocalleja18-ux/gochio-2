import { PREVIA, enviar, leer } from './api';
import { $, albaran, boton, campo, cantidades, chapa, cuenta, dia, documento, el, eur, pendiente, tabla, uds, type D } from './ui';

let d: D = {};
const msg = (x: string, mal = false) => { const m = $('[data-msg]'); m.textContent = x; m.dataset.state = mal ? 'error' : 'ok'; m.classList.toggle('on', !!x); };
const lmsg = (x: string, mal = false) => { const m = $('[data-login-msg]'); m.textContent = x; m.dataset.state = mal ? 'error' : 'ok'; };
const entrar = (si: boolean) => { $('[data-fuera]').hidden = si; $('[data-dentro]').hidden = !si; };
const sec = (titulo: string, ...h: (Node | string | false | null)[]) => el('section', 'p-sec', el('h2', 'title', titulo), ...h);
const suma = (ls: D[]) => ls.reduce((n, l) => n + l.qty, 0);

async function cargar() {
  const r = await leer('tiendas/datos');
  if (r.ok) { d = r.data; pintar(); } else if (r.status !== 401) lmsg(r.data.error, true);
  entrar(r.ok);
}
async function hacer(ruta: string, datos: D, bien: string) {
  const r = await enviar(`tiendas/${ruta}`, datos);
  if (r.status === 401) { entrar(false); return; }
  if (!r.ok) { msg(r.data.error, true); return; }
  d = r.data; pintar(); msg(bien);
}

function pintar() {
  const t = d.tienda as D;
  $('[data-nombre]').textContent = t.nombre;
  const espera = t.recuentos.find((r: D) => r.estado === 'enviado');
  const sin = t.albaranes.filter((a: D) => !a.confirmado);
  const quedan = cantidades(t.deposito.map((l: D) => ({ ...l, ayuda: `Tenías ${l.qty}` })));
  const pide = cantidades(d.productos);
  const nota = campo('Nota (opcional)', 'nota');
  const precio = (f: string) => (d.tarifas[f] == null ? pendiente('por confirmar') : eur(d.tarifas[f]));
  $('[data-zona]').replaceChildren(...[
    sin.length > 0 && sec('Confirma lo que has recibido', ...sin.map((a: D) => el('article', 'p-card', el('header', '', el('h3', '', a.numero), chapa(a.tipo === 'entrega' ? 'Entrega' : 'Devolución')), el('p', '', a.lineas.map((l: D) => `${l.qty} × ${l.nombre}`).join(', ')),
      el('div', 'p-fila', boton('Está bien, confirmar', () => hacer('confirmar', { id: a.id }, `Albarán ${a.numero} confirmado.`), 'btn'), boton('Ver albarán', () => albaran(a, t, !PREVIA)))), el('p', 'p-ayuda', 'Si algo no cuadra, no lo confirmes y escríbenos.'))),
    sec('Tus gafas en depósito', el('p', 'p-ayuda', 'Son de GOCHIO hasta que las vendes. Solo pagas lo vendido.'), t.deposito.length ? tabla(['Modelo', 'Unidades'], [...t.deposito.map((l: D) => [`${l.nombre} (${l.code})`, String(l.qty)]), ['Total', String(suma(t.deposito))]]) : el('p', 'p-nada', 'Ahora no tienes gafas en depósito.')),
    t.deposito.length > 0 && sec('Hacer el recuento', ...(espera ? [el('p', '', `Mandaste el recuento el ${dia(espera.creado)}. Lo estamos revisando.`)] : [el('p', '', 'Cada 15 días, cuenta las gafas que te quedan. Las que faltan son las que has vendido.'), quedan.nodo, boton('Enviar recuento', () => hacer('contar', { quedan: quedan.leer() }, 'Recuento enviado. Te avisaremos con la factura.'), 'btn')])),
    sec('Pedir gafas', pide.nodo, nota, boton('Enviar pedido', () => hacer('pedir', { lineas: pide.leer(), nota: $<HTMLInputElement>('input', nota).value }, 'Pedido enviado. Te decimos cuándo te las llevamos.'), 'btn')),
    sec('Ventas y facturas', ...(t.recuentos.filter((r: D) => r.estado === 'aceptado').map((r: D) => el('article', 'p-card',
      el('header', '', el('h3', '', `Recuento del ${dia(r.creado)}`), r.factura ? chapa(r.cobrado ? 'Pagada' : 'Pendiente de pago', r.cobrado ? '' : 'on') : r.vendidas ? chapa('Factura en camino') : null),
      el('p', '', r.vendidas ? `${uds(r.vendidas)} vendidas. ` : 'No vendiste ninguna: no hay factura.', r.vendidas ? (r.total == null ? pendiente('importe por confirmar') : el('strong', 'num', eur(r.total))) : null),
      r.factura && el('p', 'p-ayuda', `Factura ${r.factura} del ${dia(r.facturado)}${r.vence ? ` · vence el ${dia(r.vence)}` : ''}. Te la mandamos por email.`),
      !!r.vendidas && boton('Ver el detalle', () => documento('Detalle de ventas', [el('p', '', `${t.nombre} · recuento del ${dia(r.creado)}`), ...cuenta(r, !!t.recargo), el('p', 'p-ayuda', 'Este detalle no es una factura.')], !PREVIA)))) as Node[]),
      !t.recuentos.some((r: D) => r.estado === 'aceptado') && el('p', 'p-nada', 'Aquí verás lo que has vendido en cada periodo.')),
    sec('Albaranes', ...(t.albaranes.length ? t.albaranes.map((a: D) => el('article', 'p-card', el('header', '', el('h3', '', a.numero), chapa(a.confirmado ? 'Confirmado' : 'Sin confirmar', a.confirmado ? '' : 'on')), el('p', '', `${dia(a.creado)} · ${uds(suma(a.lineas))}`), boton('Ver albarán', () => albaran(a, t, !PREVIA)))) : [el('p', 'p-nada', 'Todavía no hay albaranes.')])),
    sec('Tus precios, sin IVA', tabla(['Línea', 'Precio'], [['AIR', precio('air')], ['ZENIT', precio('zenit')], ['ALBA', precio('alba')]])),
    sec('Tus datos', el('dl', 'p-datos', ...([['Razón social', t.razon], ['NIF', t.nif], ['Dirección', [t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')], ['Contacto', t.contacto], ['Teléfono', t.telefono], ['Email', t.email], ['Horario', t.horario]] as [string, string][]).map(([a, b]) => el('div', '', el('dt', '', a), el('dd', '', b || '—')))), el('p', 'p-ayuda', '¿Hay algo mal? Escríbenos y lo cambiamos.')),
  ].filter((x): x is HTMLElement => !!x));
}

const fe = $<HTMLFormElement>('[data-pide-codigo]');
const fc = $<HTMLFormElement>('[data-pone-codigo]');
const email = $<HTMLInputElement>('#l-email');
const cod = $<HTMLInputElement>('#l-cod');
fe.addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await enviar('tiendas/codigo', { email: email.value });
  if (!r.ok) return lmsg(r.data.error, true);
  fe.hidden = true; fc.hidden = false; cod.focus();
  lmsg(`Si ${email.value} es de una tienda GOCHIO, te llega un código en un minuto.`);
  if (import.meta.env.PUBLIC_VISTA_PREVIA === '1') {
    const n = await (await import('../previa/servidor')).ultimoCodigo(email.value);
    lmsg(n ? `Vista previa: el email no sale de verdad. Tu código es ${n}.` : 'Vista previa: ese email no es de ninguna tienda guardada en tu gestión.');
  }
});
fc.addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await enviar('tiendas/entrar', { email: email.value, codigo: cod.value });
  if (!r.ok) return lmsg(r.data.error, true);
  lmsg(''); cod.value = ''; otro();
  await cargar();
});
const otro = () => { fe.hidden = false; fc.hidden = true; };
$('[data-otro]').addEventListener('click', () => { otro(); lmsg(''); });
$('[data-salir]').addEventListener('click', async () => { await enviar('tiendas/salir', {}); d = {}; $('[data-zona]').replaceChildren(); msg(''); entrar(false); });

if (import.meta.env.PUBLIC_VISTA_PREVIA === '1') import('../previa/servidor').then(async (m) => {
  $('[data-ejemplos]').replaceChildren(...(await m.tiendasDeEjemplo()).map((x) => boton(x.nombre, async () => { m.entrarComo(x.id); await cargar(); scrollTo({ top: 0 }); })));
});
cargar();
