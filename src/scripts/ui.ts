// Piezas comunes de las páginas privadas. Todo texto entra con textContent: nunca como HTML.
import { iconos } from '../data/iconos';
import { textoAlbaran } from '../data/albaran';
import type { Documento, Parte } from './pdf';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type D = Record<string, any>;
export type Hijo = Node | string | null | undefined | false;
export const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
export function el(t: string, cls = '', ...h: Hijo[]) {
  const e = document.createElement(t);
  if (cls) e.className = cls;
  e.append(...h.filter((x): x is Node | string => !!x));
  return e;
}
/** Dibujo fijo del catálogo de iconos. Es lo único que entra como HTML y nunca lleva datos. */
export function icono(n: string) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  s.innerHTML = iconos[n];
  return s;
}
export const boton = (t: string, f: () => void, cls = 'btn btn-ghost', ico = '') => {
  const b = el('button', cls, ico && icono(ico), t) as HTMLButtonElement;
  b.type = 'button';
  b.addEventListener('click', f);
  return b;
};
export const eur = (c: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(c / 100);
export const dia = (s: number) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(new Date(s * 1000));
export const cuando = (s: number) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s * 1000));
export const pendiente = (t: string) => el('span', 'pending', `[${t}]`);
/** Etiqueta de estado: '' neutra, 'ok', 'warn' (te toca) o 'info' (en marcha). */
export const chapa = (t: string, tono = '') => el('span', `tag ${tono && `tag-${tono}`}`, t);
export const uds = (n: number) => `${n} ${n === 1 ? 'gafa' : 'gafas'}`;

let serie = 0;
export function campo(etiqueta: string, nombre: string, valor: string | number | null = '', o: { tipo?: string; ayuda?: string; lineas?: boolean } = {}) {
  const i = document.createElement(o.lineas ? 'textarea' : 'input') as HTMLInputElement;
  i.className = o.lineas ? 'textarea' : 'input';
  i.name = nombre;
  i.id = `c${++serie}-${nombre}`;
  if (!o.lineas) i.type = o.tipo ?? 'text';
  i.value = valor == null ? '' : String(valor);
  const l = el('label', '', etiqueta) as HTMLLabelElement;
  l.htmlFor = i.id;
  return el('div', 'field', l, i, o.ayuda && el('p', 'p-ayuda', o.ayuda));
}
export function casilla(etiqueta: string, nombre: string, marcada: boolean) {
  const i = document.createElement('input');
  i.type = 'checkbox';
  i.name = nombre;
  i.checked = marcada;
  return el('label', 'check', i, el('span', '', etiqueta));
}


const fotos: Record<string, string> = Object.fromEntries((JSON.parse(document.getElementById('fotos')?.textContent ?? '[]') as { code: string; thumb: string }[]).map((f) => [f.code, f.thumb]));
/** Fotos de los productos añadidos en la gestión: llegan con los datos, no con la página. */
export const ponerFotos = (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) fotos[k] = v; };
const SIN_FOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60" fill="none" stroke="#8a9199" stroke-width="3"><path d="M12 24q24-8 42 0 2 20-18 20-20 0-24-20zM66 24q18-8 42 0-4 20-24 20-20 0-18-20zM54 25q6-4 12 0"/></svg>')}`;
export function foto(code: string) {
  const i = document.createElement('img');
  Object.assign(i, { src: fotos[code] || SIN_FOTO, alt: '', width: 200, height: 100, loading: 'lazy' });
  return i;
}

/** Cantidad con − y +. También se puede escribir el número. */
export function contador(nombre: string, valor: number, cambia: () => void = () => {}, max = 9999) {
  const i = document.createElement('input');
  Object.assign(i, { type: 'number', min: '0', max: String(max), step: '1', inputMode: 'numeric', className: 'qty-n num', id: `q${++serie}`, value: String(valor) });
  i.setAttribute('aria-label', nombre);
  const leer = () => { const n = Math.round(i.valueAsNumber); return Number.isFinite(n) ? Math.max(0, n) : 0; };
  const paso = (n: number, t: string, etiqueta: string) => {
    const b = boton(t, () => { i.value = String(Math.min(max, Math.max(0, leer() + n))); cambia(); }, 'qty-b');
    b.setAttribute('aria-label', etiqueta);
    return b;
  };
  i.addEventListener('input', cambia);
  i.addEventListener('focus', () => i.select());
  return { nodo: el('div', 'qty', paso(-1, '−', `Una ${nombre} menos`), i, paso(1, '+', `Una ${nombre} más`)), leer };
}

/** Hoja de pedido: una fila por modelo con foto y cantidad, y el total al lado. La usan la tienda y la gestión. */
export function hoja(o: { productos: { code: string; nombre: string; ayuda: string; max?: number; precio?: number | null; lente?: string }[]; importes: boolean; recargo?: boolean; extra?: Hijo[]; botones: (() => HTMLButtonElement)[] }) {
  const pinta = () => {
    const l = leer();
    const n = Object.values(l).reduce((a, b) => a + b, 0);
    const base = o.productos.reduce((s, p) => s + (l[p.code] ?? 0) * (p.precio ?? 0), 0);
    const iva = Math.round(base * 0.21);
    const re = o.recargo ? Math.round(base * 0.052) : 0;
    const conPrecio = o.importes && o.productos.every((p) => p.precio != null);
    cuentas.replaceChildren(...([['Gafas', String(n)], ...(conPrecio ? [['Base', eur(base)], ['IVA 21 %', eur(iva)], ...(o.recargo ? [['Recargo 5,2 %', eur(re)]] : []), ['Total', eur(base + iva + re)]] : [])]).map(([a, b]) => el('div', '', el('dt', '', a), el('dd', 'num', b))));
    bs.forEach((b) => (b.disabled = !n));
  };
  const cs = o.productos.map((p) => ({ p, c: contador(p.nombre, 0, () => pinta(), p.max) }));
  const leer = () => Object.fromEntries(cs.map(({ p, c }) => [p.code, c.leer()]).filter(([, q]) => q)) as Record<string, number>;
  const cuentas = el('dl', 'p-total');
  const bs = o.botones.map((f) => f());
  const nodo = el('div', 'order',
    el('div', 'order-t', ...cs.map(({ p, c }) => el('div', 'ot-row', foto(p.code), el('div', 'ot-m', el('strong', '', p.nombre), p.lente && el('span', 'ot-lente', p.lente), el('small', '', p.ayuda)), c.nodo))),
    el('div', 'card order-sum', el('h2', 'title', 'Resumen'), cuentas, ...(o.extra ?? []), ...bs));
  pinta();
  return { nodo, leer };
}

/** Líneas de un pedido con foto: lo que hay que meter en la caja. */
export const lineas = (ls: D[]) => el('ul', 'o-lines', ...ls.map((l) => el('li', '', foto(l.code), el('strong', 'num', String(l.qty)), el('span', '', l.nombre))));
export const resumido = (ls: D[]) => ls.map((l) => `${l.qty} × ${l.nombre}`).join(', ');
export const pasos = (o: D) => {
  const hecho = [true, !!o.enviado, !!o.recibido];
  return el('ol', 'steps', ...['Pedido', 'Enviado', 'Recibido'].map((t, i) => el('li', hecho[i] ? 'done' : '', t)));
};

export function tabla(cab: string[], filas: Hijo[][], cls = '') {
  return el('div', 'p-scroll', el('table', `p-tabla ${cls}`,
    el('thead', '', el('tr', '', ...cab.map((c) => el('th', '', c)))),
    el('tbody', '', ...filas.map((f) => el('tr', '', ...f.map((c) => el('td', '', c)))))));
}

/** Quién firma los documentos: los datos de GOCHIO y el logo de la otra empresa, si la hay. Llegan con los datos, no con la página. */
let marca: { casa: D; logo: string } = { casa: {}, logo: '' };
export const ponerMarca = (casa: D, logo = '') => { marca = { casa, logo }; };
const logoDe = (src: string, alt: string) => Object.assign(document.createElement('img'), { src, alt, className: 'p-logo' });
const parteCasa = (c: D): Parte => ({ rotulo: 'De', nombre: c.nombre || 'GOCHIO', lineas: [c.nombre && 'GOCHIO', c.nif && `DNI/NIF ${c.nif}`, c.direccion, c.email, c.telefono && `Tel. ${c.telefono}`] });
const parteOtra = (e: D): Parte => ({ rotulo: 'De', nombre: e.nombre, lineas: [`NIF ${e.nif}`, e.direccion] });
const parteTienda = (t: D): Parte => ({ rotulo: 'Para', nombre: t.razon || t.nombre, lineas: [t.razon && t.razon !== t.nombre && t.nombre, t.nif && `DNI/NIF ${t.nif}`, t.direccion, `${t.cp} ${t.ciudad}`.trim()] });
const pie = (e: D | null | undefined) => (e ? `${e.nombre} · NIF ${e.nif} · ${e.direccion}` : ['GOCHIO', 'gochio.com', marca.casa.email, marca.casa.telefono].filter(Boolean).join(' · '));
const filas = (ls: D[], precios: boolean) => ls.map((l) => ({ ref: l.code, nombre: l.nombre, detalle: l.lente ? `Lente ${l.lente.toLowerCase()}` : '', uds: l.qty, ...(precios && { precio: eur(l.precio), importe: eur(l.precio * l.qty) }) }));
const totales = (r: D) => ([['Base imponible', r.base], ['IVA 21 %', r.iva], ...(r.re ? [['Recargo de equivalencia 5,2 %', r.re]] : []), ['Total', r.total]] as [string, number][]).map(([a, b]): [string, string] => [a, eur(b)]);

const albaranPdf = (o: D, t: D): Documento => {
  const vuelve = o.clase === 'devolucion';
  const duenno = o.emisor?.nombre ?? 'GOCHIO';
  return {
    tipo: vuelve ? 'ALBARÁN DE RECOGIDA' : 'ALBARÁN', numero: o.albaran, archivo: o.albaran, logo: o.emisor ? marca.logo : null,
    de: o.emisor ? parteOtra(o.emisor) : parteCasa(marca.casa), para: parteTienda(t),
    datos: [['Fecha', dia(o.enviado)], ['Pedido', o.id], ['Modalidad', vuelve ? 'Recogida' : o.tipo === 'deposito' ? 'En depósito' : 'Compra']],
    filas: filas(o.lineas, false), uds: o.uds, totales: [],
    notas: [
      ['Condiciones', `${vuelve ? `Estas gafas vuelven a ${duenno} y dejan de contar en el depósito de la tienda.` : o.tipo === 'deposito' ? `Gafas entregadas en depósito: siguen siendo de ${duenno} hasta que se venden. La tienda paga solo las que vende.` : 'Gafas compradas por la tienda. Se facturan aparte.'} Este documento no es una factura.`],
      ...(o.nota ? [['Observaciones', o.nota] as [string, string]] : []),
    ],
    firmas: { entrega: '', recibe: o.recibido ? `Entrega registrada el ${cuando(o.recibido)}.` : '' }, pie: pie(o.emisor),
  };
};
/** Factura emitida aquí. Sale siempre de los datos guardados el día que se hizo, no de los de hoy. */
const facturaPdf = (f: D): Documento => ({
  tipo: 'FACTURA', numero: f.numero, archivo: `Factura-${f.numero}`, logo: null, de: parteCasa(f.emisor), para: parteTienda(f.cliente),
  datos: [['Fecha de expedición', dia(f.fecha)], [f.tipo === 'deposito' ? 'Ventas hasta' : 'Fecha de entrega', dia(f.operacion)], ...(f.vence ? [['Vencimiento', dia(f.vence)] as [string, string]] : [])],
  filas: filas(f.lineas, true), uds: f.uds, totales: totales(f),
  notas: [...(f.emisor.iban ? [['Forma de pago', `Transferencia a ${f.emisor.iban.replace(/(.{4})(?=.)/g, '$1 ')}. Pon en el concepto el número ${f.numero}.`] as [string, string]] : []), ...(f.tipo === 'deposito' ? [['Observaciones', `Gafas en depósito vendidas por la tienda hasta el ${dia(f.operacion)}.`] as [string, string]] : [])],
  firmas: null, pie: [`${f.emisor.nombre} · DNI/NIF ${f.emisor.nif}`, 'gochio.com', f.emisor.email].filter(Boolean).join(' · '),
});
export const cuentaPdf = (x: D, t: D): Documento => ({
  tipo: 'CUENTA', numero: 'No es una factura', archivo: `Cuenta-${t.nombre}-${x.id}`, logo: x.emisor ? marca.logo : null,
  de: x.emisor ? parteOtra(x.emisor) : parteCasa(marca.casa), para: parteTienda(t), datos: [['Fecha', dia(x.creado)], ['Concepto', x.id.startsWith('PT-') ? `Pedido ${x.id}` : 'Gafas vendidas en depósito']],
  filas: filas(x.lineas, x.total != null), uds: x.uds, totales: x.total == null ? [] : totales(x), notas: [['Aviso', 'Este detalle sirve para preparar la factura o comprobarla. No es una factura.']], firmas: null, pie: pie(x.emisor),
});
async function archivo(d: Documento) {
  const { crear } = await import('./pdf');
  return new File([(await crear(d)) as BlobPart], `${d.archivo.replace(/[^\p{L}\p{N}-]+/gu, '-')}.pdf`, { type: 'application/pdf' });
}
export async function descargarPdf(d: Documento) {
  const f = await archivo(d);
  const a = el('a') as HTMLAnchorElement;
  a.href = URL.createObjectURL(f); a.download = f.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const enBase64 = (f: Blob) => new Promise<string>((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = mal; r.readAsDataURL(f); });
export const pdfAlbaran = async (o: D, t: D) => enBase64(await archivo(albaranPdf(o, t)));
export const pdfFactura = async (f: D) => enBase64(await archivo(facturaPdf(f)));
function botonesPdf(d: Documento) {
  const con = (b: HTMLButtonElement, f: () => Promise<void>) => { b.disabled = true; f().catch((e) => { if (e?.name !== 'AbortError') { console.error(e); alerta.textContent = 'No se ha podido hacer el PDF. Recarga la página y prueba otra vez.'; } }).finally(() => { b.disabled = false; }); };
  const alerta = el('span', 'p-ayuda');
  alerta.setAttribute('role', 'alert');
  const baja = boton('Descargar PDF', () => con(baja, () => descargarPdf(d)), 'btn', 'download');
  // En el móvil se puede mandar directamente por WhatsApp o email.
  const prueba = new File([''], 'a.pdf', { type: 'application/pdf' });
  const manda = !!navigator.canShare?.({ files: [prueba] }) && boton('Compartir', () => con(manda as HTMLButtonElement, async () => navigator.share({ files: [await archivo(d)] })), 'btn btn-ghost', 'mail');
  return el('div', 'p-fila', baja, manda, alerta);
}

/** Documento a pantalla completa (albarán o cuenta del periodo). */
export function documento(titulo: string, cuerpo: Node[], enPdf: Documento, imprimible: boolean, emisor?: D | null) {
  const d = document.createElement('dialog');
  d.className = 'p-doc';
  d.setAttribute('aria-label', titulo);
  const cerrar = () => { d.close(); d.remove(); };
  d.append(el('div', 'p-doc-in', el('div', 'p-doc-h', emisor && marca.logo ? logoDe(marca.logo, emisor.nombre) : el('strong', 'p-marca', emisor?.nombre ?? 'GOCHIO'), el('h2', 'title', titulo), el('p', 'p-ayuda', emisor ? `${emisor.nombre} · NIF ${emisor.nif} · ${emisor.direccion}` : marca.casa.nombre ? `${marca.casa.nombre} (GOCHIO)${marca.casa.nif ? ` · DNI/NIF ${marca.casa.nif}` : ''}` : 'GOCHIO')), ...cuerpo),
    el('div', 'p-doc-b', imprimible ? botonesPdf(enPdf) : el('p', 'p-ayuda', 'En la web publicada aquí descargas el PDF.'), boton('Cerrar', cerrar)));
  d.addEventListener('cancel', cerrar);
  document.body.append(d);
  d.showModal();
}

/** La cuenta de lo que se factura. Sin descuento puesto no se inventa ningún importe. */
export const cuenta = (r: D): Node[] => [
  tabla(['Modelo', 'Gafas', 'Precio', 'Importe'], r.lineas.map((l: D) => [l.nombre, String(l.qty), l.precio == null ? pendiente('sin precio') : eur(l.precio), l.precio == null ? '—' : eur(l.precio * l.qty)])),
  r.total == null
    ? el('p', '', 'El total sale solo cuando la tienda tenga puesto su descuento.')
    : el('dl', 'p-total', ...([['Base', r.base], ['IVA 21 %', r.iva], ...(r.re ? [['Recargo de equivalencia 5,2 %', r.re]] : []), ['Total', r.total]] as [string, number][]).map(([a, b]) => el('div', '', el('dt', '', a), el('dd', 'num', eur(b))))),
];
/** Lo mismo que el albarán, en texto, para pegarlo en un WhatsApp o un email. */
export const albaranTexto = (o: D, t: D) => `Hola, ${t.contacto || t.nombre}:\n\n${textoAlbaran(o as never, t as never, marca.casa as never)}`;
export const albaran = (o: D, t: D, imprimible: boolean) => {
  const vuelve = o.clase === 'devolucion';
  documento(`${vuelve ? 'Albarán de recogida' : 'Albarán'} ${o.albaran}`, [
    el('p', '', `${dia(o.enviado)} · Pedido ${o.id}`),
    el('p', '', el('strong', '', t.razon || t.nombre), t.nif ? ` · DNI/NIF ${t.nif}` : '', el('br'), [t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')),
    tabla(['Modelo', 'Código', 'Gafas'], [...o.lineas.map((l: D) => [l.lente ? `${l.nombre} · Lente ${l.lente.toLowerCase()}` : l.nombre, l.code, String(l.qty)]), ['Total', '', String(o.uds)]]),
    o.nota && el('p', '', `Nota: ${o.nota}`),
    el('p', 'p-ayuda', `${vuelve ? `Gafas que vuelven a ${o.emisor?.nombre ?? 'GOCHIO'}.` : o.tipo === 'deposito' ? `Gafas en depósito: siguen siendo de ${o.emisor?.nombre ?? 'GOCHIO'} hasta que se venden.` : 'Gafas compradas por la tienda.'} Este documento no es una factura.`),
    el('p', '', o.recibido ? `Recibido el ${cuando(o.recibido)}.` : 'Pendiente de que la tienda confirme que ha llegado.'),
  ].filter((x): x is HTMLElement => !!x), albaranPdf(o, t), imprimible, o.emisor);
};
export const verFactura = (f: D, imprimible: boolean) => documento(`Factura ${f.numero}`, [
  el('p', '', `${dia(f.fecha)} · ${f.tipo === 'deposito' ? `Ventas hasta el ${dia(f.operacion)}` : `Entregadas el ${dia(f.operacion)}`}`),
  el('p', '', el('strong', '', f.cliente.razon), ` · DNI/NIF ${f.cliente.nif}`, el('br'), [f.cliente.direccion, f.cliente.cp, f.cliente.ciudad].join(', ')), ...cuenta(f)], facturaPdf(f), imprimible);
