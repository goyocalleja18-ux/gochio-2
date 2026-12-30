// Piezas comunes de las páginas privadas. Todo texto entra con textContent: nunca como HTML.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type D = Record<string, any>;
type Hijo = Node | string | null | undefined | false;
export const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
export function el(t: string, cls = '', ...h: Hijo[]) {
  const e = document.createElement(t);
  if (cls) e.className = cls;
  e.append(...h.filter((x): x is Node | string => !!x));
  return e;
}
export const boton = (t: string, f: () => void, cls = 'btn btn-ghost') => {
  const b = el('button', cls, t) as HTMLButtonElement;
  b.type = 'button';
  b.addEventListener('click', f);
  return b;
};
export const eur = (c: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(c / 100);
export const dia = (s: number) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(new Date(s * 1000));
export const cuando = (s: number) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s * 1000));
export const pendiente = (t: string) => el('span', 'pending', `[${t}]`);
export const chapa = (t: string, tono = '') => el('span', `p-chapa ${tono}`, t);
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

export interface Fila { code: string; nombre: string; ayuda?: string; valor?: number | '' }
/** Lista de referencias con una casilla de cantidad cada una. `leer` devuelve solo lo escrito. */
export function cantidades(filas: Fila[]) {
  const nodo = el('div', 'p-cants', ...filas.map((f) => {
    const i = document.createElement('input');
    Object.assign(i, { type: 'number', min: '0', step: '1', inputMode: 'numeric', className: 'input num', id: `q${++serie}-${f.code}`, value: String(f.valor ?? '') });
    i.dataset.code = f.code;
    const l = el('label', '', el('span', 'p-n', f.nombre), el('span', 'p-ayuda', f.ayuda ?? f.code)) as HTMLLabelElement;
    l.htmlFor = i.id;
    return el('div', 'p-cant', l, i);
  }));
  const leer = () => Object.fromEntries([...nodo.querySelectorAll('input')].filter((i) => i.value !== '').map((i) => [i.dataset.code!, i.valueAsNumber]));
  return { nodo, leer };
}

export function tabla(cab: string[], filas: Hijo[][], cls = '') {
  return el('div', 'p-scroll', el('table', `p-tabla ${cls}`,
    el('thead', '', el('tr', '', ...cab.map((c) => el('th', '', c)))),
    el('tbody', '', ...filas.map((f) => el('tr', '', ...f.map((c) => el('td', '', c)))))));
}

/** Documento a pantalla completa (albarán o cuenta del periodo). */
export function documento(titulo: string, cuerpo: Node[], imprimible: boolean) {
  const d = document.createElement('dialog');
  d.className = 'p-doc';
  d.setAttribute('aria-label', titulo);
  const cerrar = () => { d.close(); d.remove(); };
  d.append(el('div', 'p-doc-in', el('div', 'p-doc-h', el('strong', 'p-marca', 'GOCHIO'), el('h2', 'title', titulo)), ...cuerpo),
    el('div', 'p-doc-b', imprimible ? boton('Imprimir o guardar en PDF', () => window.print(), 'btn') : el('p', 'p-ayuda', 'En la web publicada aquí se imprime o se guarda en PDF.'), boton('Cerrar', cerrar)));
  d.addEventListener('cancel', cerrar);
  document.body.append(d);
  d.showModal();
}

/** Lo que hay que facturar de un recuento, con sitio visible para lo que falte. */
export const cuenta = (r: D, recargo: boolean): Node[] => [
  tabla(['Modelo', 'Vendidas', 'Precio', 'Importe'], r.lineas.map((l: D) => [`${l.nombre} (${l.code})`, String(l.vendidas), l.precio == null ? pendiente('tu precio') : eur(l.precio), l.precio == null ? '—' : eur(l.precio * l.vendidas)])),
  r.total == null
    ? el('p', '', 'El total sale solo cuando estén puestos los precios para tiendas.')
    : el('dl', 'p-total', ...([['Base', r.base], ['IVA 21 %', r.iva], ...(recargo ? [['Recargo de equivalencia 5,2 %', r.re]] : []), ['Total', r.total]] as [string, number][]).map(([a, b]) => el('div', '', el('dt', '', a), el('dd', 'num', eur(b))))),
];
export const albaran = (a: D, t: D, imprimible: boolean) =>
  documento(`${a.tipo === 'entrega' ? 'Albarán' : 'Albarán de devolución'} ${a.numero}`, [
    el('p', '', dia(a.creado)),
    el('p', '', el('strong', '', t.razon || t.nombre), t.nif ? ` · NIF ${t.nif}` : '', el('br'), [t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')),
    tabla(['Modelo', 'Código', 'Unidades'], a.lineas.map((l: D) => [l.nombre, l.code, String(l.qty)])),
    el('p', '', `Total: ${uds(a.lineas.reduce((n: number, l: D) => n + l.qty, 0))}.`),
    a.nota && el('p', '', `Nota: ${a.nota}`),
    el('p', 'p-ayuda', a.tipo === 'entrega' ? 'Gafas en depósito: siguen siendo de GOCHIO hasta que se venden. Este documento no es una factura.' : 'Gafas que vuelven a GOCHIO. Este documento no es una factura.'),
    el('p', '', a.confirmado ? `Confirmado por la tienda el ${cuando(a.confirmado)}.` : 'Pendiente de confirmar por la tienda.'),
  ].filter((x): x is HTMLElement => !!x), imprimible);
