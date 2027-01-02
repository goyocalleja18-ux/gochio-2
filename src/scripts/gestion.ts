import { PREVIA, enviar, ir, leer } from './api';
import { $, enBase64, pdfAlbaran, pdfFactura, cuentaPdf, ponerMarca, verFactura, albaran, albaranTexto, boton, campo, casilla, chapa, contador, cuando, cuenta, dia, documento, el, eur, foto, hoja, icono, lineas, pasos, pendiente, ponerFotos, resumido, tabla, uds, type D, type Hijo } from './ui';
import { ZONAS, enEuros as enTexto } from '../data/envio';

let d: D = {};
let t: D[] = [];
let vista = 'inicio';
let ficha: string | null = null; // tienda o modelo abierto; 'nueva' para crear una tienda
let hechos = false; // en pedidos: por enviar / enviados
const NAV: [string, string, string][] = [['inicio', 'Inicio', 'home'], ['web', 'Pedidos web', 'bag'], ['ptienda', 'Pedidos tienda', 'truck'], ['albaranes', 'Albaranes', 'doc'], ['stock', 'Stock y precios', 'tag'], ['tiendas', 'Tiendas', 'store'], ['facturas', 'Facturas', 'card'], ['mensajes', 'Mensajes', 'chat'], ['emails', 'Emails', 'mail'], ['ajustes', 'Ajustes', 'gear']];

let reloj = 0;
const msg = (x: string, mal = false) => {
  const m = $('[data-msg]');
  clearTimeout(reloj);
  m.replaceChildren(...(x ? [el('span', '', x)] : []));
  m.dataset.state = mal ? 'error' : 'ok';
  if (x) reloj = window.setTimeout(() => m.replaceChildren(), mal ? 9000 : 5000);
};
const entrar = (si: boolean) => { $('[data-login]').hidden = si; $('[data-panel]').hidden = !si; };
async function cargar() {
  const [a, b] = await Promise.all([leer('gestion/datos'), leer('gestion/tiendas')]);
  if (a.ok && b.ok) { d = a.data; t = b.data.tiendas; ponerMarca(d.casa, d.otra.logo); ponerFotos(Object.fromEntries(d.stock.filter((s: D) => s.privado).map((s: D) => [s.code, s.foto]))); entrar(true); pintar(); return; }
  if (a.status === 401) { entrar(false); return; }
  entrar(!!d.stock);
  const e = a.data.error ?? b.data.error;
  if (d.stock) msg(e, true); else $('[data-login-msg]').textContent = e;
}
let ocupado = false;
/** Manda un cambio y vuelve a pintar con lo que diga el servidor. Un toque doble no lo manda dos veces. */
async function hacer(ruta: string, datos: D, bien: string | ((r: D) => string)): Promise<D | null> {
  if (ocupado) return null;
  ocupado = true;
  try {
    const r = await enviar(`gestion/${ruta}`, datos);
    if (r.status === 401) { entrar(false); return null; }
    if (!r.ok) { if (r.status === 409 && ruta === 'stock') await cargar(); msg(r.data.error, true); return null; }
    if (ruta === 'tienda-guardar') ficha = r.data.id;
    if (ruta === 'producto') ficha = r.data.code;
    await cargar();
    msg(typeof bien === 'string' ? bien : bien(r.data));
    return r.data;
  } finally { ocupado = false; }
}
function ve(v: string, f: string | null = null) { vista = v; ficha = f; hechos = false; msg(''); pintar(); scrollTo({ top: 0 }); }
const h1 = (x: string) => el('h1', 'pp-h', x);
const h2 = (x: string) => el('h2', 'title', x);
const nada = (x: string) => el('p', 'p-nada', x);
const plegable = (titulo: string, ...h: Hijo[]) => el('details', 'p-pleg', el('summary', '', titulo), el('div', '', ...h));
const val = (n: HTMLElement) => $<HTMLInputElement>('input', n).value;
const descarga = (ruta: string, x: string) => {
  if (PREVIA) return el('p', 'p-ayuda', `En la web publicada, aquí descargas ${x} en Excel.`);
  const a = el('a', 'link', `Descargar ${x} (Excel)`) as HTMLAnchorElement;
  a.href = `/api/gestion/${ruta}`;
  return a;
};
/** «49», «49,90» → céntimos. Vacío → null. Lo que no se entiende → NaN, y el servidor lo rechaza. */
const centimos = (x: string) => { const s = x.trim(); return s === '' ? null : /^\d+([.,]\d{1,2})?$/.test(s) ? Math.round(Number(s.replace(',', '.')) * 100) : NaN; };
const enEuros = (c: number | null) => (c == null ? '' : c % 100 ? (c / 100).toFixed(2).replace('.', ',') : String(c / 100));
const precioCampo = (e: string, n: string, c: number | null, ayuda = '') => { const x = campo(e, n, enEuros(c), { ayuda }); $<HTMLInputElement>('input', x).inputMode = 'decimal'; return x; };

const conTienda = (f: (p: D) => boolean) => t.flatMap((x) => x.pedidos.filter(f).map((p: D) => ({ ...p, t: x })) as D[]).sort((a, b) => b.creado - a.creado);
const porEnviarT = () => conTienda((p) => p.clase === 'pedido' && p.estado === 'nuevo');
/** Lo facturable: pedidos de compra ya enviados y revisiones cerradas con ventas. */
const facturables = () => [
  ...conTienda((p) => p.tipo === 'compra' && p.clase === 'pedido' && (p.estado === 'enviado' || p.estado === 'recibido')).map((p): D => ({ ...p, de: `Pedido ${p.id}` })),
  ...t.flatMap((x) => x.revisiones.filter((r: D) => r.estado === 'ok' && r.uds).map((r: D) => ({ ...r, t: x, de: `Vendidas hasta el ${dia(r.creado)}` })) as D[]),
].sort((a, b) => b.creado - a.creado) as D[];
const dudas = () => t.flatMap((x) => x.revisiones.filter((r: D) => r.estado === 'dudas').map((r: D) => ({ ...r, t: x })) as D[]);
/** Le toca revisar y no lo ha hecho. Si está esperando a que tú decidas, no cuenta. */
const tarde = (x: D) => x.activa && x.revisar && x.revisar * 1000 <= Date.now() && !x.revisiones.some((r: D) => r.estado === 'dudas');
const pendientes = () => [
  { va: 'web', n: d.pedidos.filter((p: D) => p.estado === 'pagado').length, x: 'Pedidos web por enviar' },
  { va: 'ptienda', n: porEnviarT().length, x: 'Pedidos de tiendas por enviar' },
  { va: 'facturas', n: dudas().length, x: 'Tiendas con gafas que faltan y no se han vendido: decide tú' },
  { va: 'tiendas', n: t.filter(tarde).length, x: 'Tiendas que no han hecho su revisión' },
  { va: 'facturas', n: facturables().filter((x) => !x.factura).length, x: 'Facturas de tiendas por hacer' },
  { va: 'mensajes', n: d.desistimientos.filter((x: D) => !x.hecho).length, x: 'Clientes que quieren devolver' },
  { va: 'mensajes', n: d.mensajes.filter((x: D) => !x.hecho).length, x: 'Mensajes sin contestar' },
  // Solo cuando de verdad pueden comprar: venta abierta y gafas en el almacén.
  { va: 'emails', n: d.abierta && deLaWeb().some((s: D) => s.unidades) ? d.lista.filter((x: D) => !x.avisado).length : 0, x: 'Personas esperando gafas: ya las puedes avisar', suave: true },
  { va: 'stock', n: d.stock.filter((s: D) => s.activo && s.unidades <= 5).length, x: 'Modelos casi agotados', suave: true },
];

const PINTAR: Record<string, () => Hijo[]> = { inicio, web, ptienda, albaranes, stock: () => (ficha === 'nuevo' ? productoNuevo() : ficha ? modelo() : stock()), tiendas: () => (ficha ? unaTienda() : tiendas()), facturas, mensajes, emails, ajustes };
function pintar() {
  const pend = pendientes().filter((p) => !p.suave);
  $('[data-nav]').dataset.n = String(NAV.length);
  $('[data-nav]').replaceChildren(...NAV.map(([id, nombre, ico]) => {
    const n = pend.filter((p) => p.va === id).reduce((s, p) => s + p.n, 0);
    const b = boton(nombre, () => ve(id), '', ico);
    if (n) b.append(el('span', 'pp-count num', String(n), el('span', 'sr-only', ' por hacer')));
    if (id === vista) b.setAttribute('aria-current', 'page');
    return b;
  }));
  $('[data-vista]').replaceChildren(...PINTAR[vista]().filter((x): x is Node => !!x));
}

// ---------- Inicio ----------
function inicio(): Hijo[] {
  const p = pendientes().filter((x) => x.n);
  const mes = d.pedidos.filter((x: D) => x.pagado * 1000 > Date.now() - 30 * 86400e3);
  const cobrar = facturables().filter((x) => x.factura && !x.cobrado);
  return [
    h1(p.length ? 'Por hacer' : 'Todo al día'),
    p.length ? el('ul', 'hacer', ...p.map((x) => { const b = boton('', () => ve(x.va)); b.className = ''; b.append(el('span', 'num', String(x.n)), el('span', '', x.x), icono('arrow')); return el('li', '', b); })) : el('p', '', 'No tienes nada pendiente.'),
    h2('Cómo vas'),
    el('div', 'kpis',
      el('div', 'kpi', el('strong', 'num', String(deLaWeb().reduce((n: number, s: D) => n + s.unidades, 0))), 'gafas para vender'),
      el('div', 'kpi', el('strong', 'num', eur(mes.reduce((n: number, x: D) => n + x.total - x.devuelto, 0))), 'vendido en la web en 30 días'),
      el('div', 'kpi', el('strong', 'num', eur(cobrar.reduce((n, x) => n + (x.total ?? 0), 0))), 'por cobrar a tiendas')),
    !d.abierta && el('div', 'card', el('div', 'card-h', el('h2', '', 'La venta está cerrada')), el('p', '', 'La gente ve la web, pero en vez de comprar sale «Avísame».'), boton('Ir a Ajustes', () => ve('ajustes'))),
  ];
}

// ---------- Pedidos ----------
const pestañas = (n: number, si: string) => el('div', 'pest', ...[[`Por enviar (${n})`, false], [si, true]].map(([x, v]) => { const b = boton(x as string, () => { hechos = v as boolean; pintar(); }, ''); b.setAttribute('aria-pressed', String(hechos === v)); return b; }));
async function copiar(x: string) {
  let ok = false;
  try { await navigator.clipboard.writeText(x); ok = true; } catch {
    const a = document.createElement('textarea');
    a.value = x;
    document.body.append(a);
    a.select();
    try { ok = document.execCommand('copy'); } catch { /* no deja */ }
    a.remove();
  }
  msg(ok ? 'Copiado.' : 'Este navegador no deja copiar. Mantén pulsado el texto para copiarlo.', !ok);
}
const direccion = (x: string) => el('div', 'o-dir', el('address', '', x), boton('Copiar dirección', () => copiar(x)));
const enviarBoton = (ruta: string, id: string) => {
  const i = campo('Número de seguimiento (opcional)', 'seg');
  return el('div', 'p-fila', i, boton('Marcar como enviado', () => hacer(ruta, { id, seguimiento: val(i) }, 'Enviado. Le hemos avisado por email.'), 'btn', 'truck'));
};
const ESTADO: Record<string, [string, string]> = { pagado: ['Por enviar', 'warn'], enviado: ['Enviado', 'ok'], devuelto: ['Devuelto', ''] };
function web(): Hijo[] {
  const nuevos = d.pedidos.filter((p: D) => p.estado === 'pagado');
  const ls = hechos ? d.pedidos.filter((p: D) => p.estado !== 'pagado') : nuevos;
  return [h1('Pedidos web'), pestañas(nuevos.length, 'Enviados'),
    ...(ls.length ? ls.map((p: D) => {
      const a = el('a', 'link', 'Ver el pago en Stripe') as HTMLAnchorElement;
      a.href = `https://dashboard.stripe.com/${p.prueba ? 'test/' : ''}payments/${p.pago}`;
      a.target = '_blank'; a.rel = 'noopener';
      return el('article', 'card',
        el('div', 'card-h', el('h2', '', p.nombre), chapa(...ESTADO[p.estado]), !!p.prueba && chapa('Prueba'), el('span', 'der num', eur(p.total))),
        lineas(p.lineas), direccion(`${p.nombre}\n${p.direccion}\n${p.cp} ${p.ciudad}\nTel. ${p.telefono}`),
        p.estado === 'pagado' && enviarBoton('enviado', p.id),
        el('p', 'p-ayuda', `${p.id} · Pagado el ${cuando(p.pagado)}, ${eur(p.envio)} son de envío · ${p.email}${p.enviado ? ` · Enviado el ${dia(p.enviado)}${p.seguimiento ? ` (${p.seguimiento})` : ''}` : ''}${p.devuelto && p.estado !== 'devuelto' ? ` · Devueltos ${eur(p.devuelto)}` : ''}`),
        /^pi_\w+$/.test(p.pago ?? '') && a);
    }) : [nada(hechos ? 'Todavía no has enviado ninguno.' : 'No hay nada por enviar.')]),
    hechos && descarga('pedidos.csv', 'los pedidos para la gestoría'),
    hechos && el('p', 'p-ayuda', 'Para devolver el dinero a un cliente, abre el pago en Stripe y pulsa «Reembolsar». Cuando te lleguen las gafas, súmalas en «Stock y precios».')];
}
const TIPO: Record<string, string> = { deposito: 'Depósito', compra: 'Compra' };
function ptienda(): Hijo[] {
  const nuevos = porEnviarT();
  const ls = hechos ? conTienda((p) => p.estado !== 'nuevo') : nuevos;
  return [h1('Pedidos tienda'), pestañas(nuevos.length, 'Enviados'),
    ...(ls.length ? ls.map((p) => pedidoT(p)) : [nada(hechos ? 'Todavía no has enviado ninguno.' : 'No hay nada por enviar.')]),
    !hechos && el('p', 'p-ayuda', '¿Quieres mandar gafas a una tienda sin que las haya pedido? Entra en «Tiendas», elige la tienda y pulsa «Enviar gafas».')];
}
function pedidoT(p: D) {
  const x = p.t as D;
  const vuelve = p.clase === 'devolucion';
  const previo = !p.enviado && p.estado === 'recibido';
  const anular = boton('Anular pedido', () => { anular.replaceWith(el('div', 'p-fila', el('span', '', '¿Seguro? Las gafas vuelven a tu stock.'), boton('Sí, anular', () => hacer('tienda-anular', { id: p.id }, 'Pedido anulado. Las gafas han vuelto a tu stock.')))); }, 'p-volver');
  return el('article', 'card',
    el('div', 'card-h', el('h2', '', x.nombre), vuelve ? chapa('Recogida') : chapa(TIPO[p.tipo], 'info'), p.estado === 'anulado' && chapa('Anulado'), !vuelve && p.tipo === 'compra' && p.total != null && el('span', 'der num', eur(p.total))),
    !vuelve && p.estado !== 'anulado' && !previo && pasos(p), lineas(p.lineas), p.nota && el('p', '', el('strong', '', 'Nota: '), p.nota),
    p.estado === 'nuevo' && direccion([x.nombre, x.contacto, x.direccion, `${x.cp} ${x.ciudad}`, x.telefono && `Tel. ${x.telefono}`].filter((y) => y?.trim()).join('\n')),
    p.estado === 'nuevo' && x.horario && el('p', 'p-ayuda', `Horario: ${x.horario}`),
    p.estado === 'nuevo' && enviarBoton('tienda-enviar', p.id),
    el('p', 'p-ayuda', `${p.id} · ${dia(p.creado)}${p.albaran ? ` · Albarán ${p.albaran}` : previo ? ' · Ya las tenía de antes: sin albarán nuevo' : ' · El albarán se hace solo al enviarlo'}${p.seguimiento ? ` · Seguimiento: ${p.seguimiento}` : ''}`),
    el('div', 'p-fila', p.albaran && boton('Ver albarán', () => albaran(p, x, !PREVIA), 'btn btn-ghost', 'doc'), p.albaran && boton('Enviar albarán', () => ve('albaranes')), p.estado === 'enviado' && boton('Me dicen que ha llegado', () => hacer('tienda-recibido', { id: p.id }, 'Marcado como recibido.')), p.estado === 'nuevo' && anular));
}

// ---------- Albaranes ----------
function albaranes(): Hijo[] {
  const ls = conTienda((p) => p.albaran).sort((a, b) => b.enviado - a.enviado);
  return [h1('Albaranes'), el('p', '', 'Se hacen solos cada vez que mandas o recoges gafas. La tienda también los ve en su zona, en «Pedidos».'),
    ...(ls.length ? ls.map((p) => {
      const x = p.t as D;
      const envia = (prueba: boolean) => async () => hacer('albaran-email', { id: p.id, prueba, pdf: await pdfAlbaran(p, x) }, (r) => (r.enviado === false ? 'El email está en cola: sale solo en unos minutos.' : prueba ? `Prueba enviada a ${r.para ?? 'tu email'}. A la tienda no le ha llegado nada.` : `Albarán ${p.albaran} enviado a ${x.email}.`));
      const mandar = boton(x.email ? `Enviar a ${x.email}` : 'Enviar por email', envia(false), 'btn', 'mail') as HTMLButtonElement;
      const probar = boton('Enviarme una prueba', envia(true)) as HTMLButtonElement;
      probar.disabled = !d.correo;
      mandar.disabled = !x.email || !d.correo;
      return el('article', 'card', el('div', 'card-h', el('h2', '', x.nombre), p.clase === 'devolucion' && chapa('Recogida'), p.recibido ? chapa('Recibido', 'ok') : chapa('En camino', 'info'), el('span', 'der num', p.albaran)),
        el('p', '', `${dia(p.enviado)} · ${resumido(p.lineas)}`),
        el('div', 'p-fila', mandar, probar, boton('Copiar para WhatsApp', () => copiar(albaranTexto(p, x))), boton('Ver y descargar PDF', () => albaran(p, x, !PREVIA), 'btn btn-ghost', 'doc')),
        !d.correo ? el('p', 'p-ayuda', 'El envío por email funcionará cuando conectemos los emails. Mientras, descárgalo en PDF y mándaselo tú.') : !x.email && el('p', 'p-ayuda', 'Para mandarlo por email, pon antes el de la tienda en su ficha.'));
    }) : [nada('Todavía no hay ninguno. Para hacer el primero, entra en «Tiendas», elige una y pulsa «Enviar gafas».')])];
}

// ---------- Stock y precios ----------
const deLaWeb = () => d.stock.filter((s: D) => !s.privado) as D[];
const tarjeta = (s: D) => {
  const b = boton('', () => ve('stock', s.code), `s-card${s.activo && s.unidades <= 5 ? ' pocas' : ''}`);
  b.append(foto(s.code), el('div', 's-nombre', s.nombre), el('div', '', el('div', 's-n num', String(s.unidades)), el('small', '', s.unidades ? 'para vender' : 'agotada')), el('small', '', `PVP ${enTexto(s.pvp)}`));
  return b;
};
function stock(): Hijo[] {
  const total = deLaWeb().reduce((n, s) => n + s.unidades, 0);
  const mios = d.stock.filter((s: D) => s.privado && s.activo) as D[];
  const quitados = d.stock.filter((s: D) => !s.activo) as D[];
  return [h1('Stock y precios'),
    el('div', 'kpis', el('div', 'kpi xl', el('strong', 'num', String(total)), 'gafas para vender, en la web y a tiendas')),
    el('p', '', 'Cada venta, en la web o a una tienda, resta sola. Toca un modelo para cambiar su stock o su precio.'),
    boton('Añadir un producto', () => ve('stock', 'nuevo'), 'btn btn-xl', 'plus'),
    h2('Gafas de la web'), el('div', 'stock', ...deLaWeb().map(tarjeta)),
    h2('Solo para tiendas'), el('p', '', 'Los productos que añades tú. No salen nunca en la web.'),
    mios.length ? el('div', 'stock', ...mios.map(tarjeta)) : nada('Todavía no has añadido ninguno.'),
    quitados.length > 0 && plegable(`Retirados (${quitados.length})`, el('div', 'stock', ...quitados.map(tarjeta)))];
}
/** Reduce la foto en el navegador: así pesa poco y carga al momento. */
async function fotoPequeña(f: File): Promise<string> {
  const b = await createImageBitmap(f);
  const k = Math.min(1, 480 / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(b, 0, 0, c.width, c.height);
  for (const q of [0.8, 0.6, 0.4]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 85_000) return u; }
  throw new Error('grande');
}
/** Ficha de un producto que solo ven las tiendas. Sirve para crearlo y para cambiarlo. */
function datosProducto(s: D | null) {
  const img = campo('Foto (opcional)', 'foto', '', { tipo: 'file' });
  $<HTMLInputElement>('input', img).accept = 'image/*';
  const elige = t.filter((x) => x.activa || s?.tiendas.includes(x.id)).map((x) => ({ id: x.id, nodo: casilla(x.nombre, `t-${x.id}`, !!s?.tiendas.includes(x.id)) }));
  const nombre = campo('Nombre', 'nombre', s?.nombre, { ayuda: 'Como quieres que lo vea la tienda.' });
  const pvp = precioCampo('PVP, con IVA (€)', 'pvp', s?.pvp ?? null, 'Lo que paga el cliente en la tienda.');
  const coste = precioCampo('Lo que te cuesta a ti, sin IVA (€)', 'coste', s?.coste ?? null, 'Opcional. Solo lo ves tú.');
  const siempre = casilla('Siempre en depósito, aunque la tienda ya compre lo demás.', 'siempre', !!s?.siempre);
  const n = s ? null : contador('unidades', 0);
  const guardar = async (activo: boolean, bien: string) => {
    const f = $<HTMLInputElement>('input', img).files?.[0];
    let foto: string | undefined;
    if (f) try { foto = await fotoPequeña(f); } catch { msg('No se puede leer esa foto. Prueba con otra en JPG o PNG.', true); return; }
    await hacer('producto', { ...(s ? { code: s.code } : { cantidad: n!.leer() }), nombre: val(nombre), pvp: centimos(val(pvp)), coste: centimos(val(coste)), foto, activo, siempre: $<HTMLInputElement>('input', siempre).checked, tiendas: elige.filter((x) => $<HTMLInputElement>('input', x.nodo).checked).map((x) => x.id) }, bien);
  };
  return el('div', 'card', el('div', 'p-form', nombre, pvp, coste, img),
    n && el('div', 'field', el('strong', '', '¿Cuántas tienes?'), n.nodo),
    siempre,
    el('div', 'field', el('strong', '', '¿Qué tiendas pueden pedirlo?'), ...(elige.length ? elige.map((x) => x.nodo) : [el('p', 'p-ayuda', 'Todavía no hay tiendas. Cuando crees una, vuelve aquí y márcala.')]), el('p', 'p-ayuda', 'Si no marcas ninguna, solo lo ves tú, y puedes mandárselo igualmente desde su ficha.')),
    el('div', 'p-fila', boton(s ? 'Guardar cambios' : 'Añadir', () => guardar(s ? s.activo : true, s ? 'Guardado.' : 'Producto añadido. No sale en la web.'), 'btn', 'check'),
      s && boton(s.activo ? 'Retirar' : 'Volver a usarlo', () => guardar(!s.activo, s.activo ? 'Retirado. Las tiendas ya no pueden pedirlo.' : 'Vuelve a estar disponible.'))));
}
const productoNuevo = (): Hijo[] => [boton('← Todos los modelos', () => ve('stock'), 'p-volver'), h1('Producto nuevo'), el('p', '', 'Para gafas que vendes a tiendas y no quieres en la web, como las del año pasado.'), datosProducto(null)];
function modelo(): Hijo[] {
  const s = d.stock.find((x: D) => x.code === ficha) as D;
  const pr = s.privado ? s : d.precios[s.linea];
  const hermanas = d.stock.filter((x: D) => x.linea && x.linea === s.linea).map((x: D) => x.nombre);
  // Stock
  const sel = document.createElement('select');
  sel.className = 'select'; sel.id = 'motivo';
  for (const [v, x] of [['llegan', 'Me han llegado gafas nuevas (+)'], ['devuelta', 'Un cliente ha devuelto (+)'], ['rotas', 'Rotas o perdidas (−)'], ['regalo', 'Regalo o promoción (−)'], ['corregir', 'Poner el número exacto']]) sel.append(new Option(x, v));
  const l = el('label', '', '¿Qué ha pasado?') as HTMLLabelElement; l.htmlFor = 'motivo';
  const queda = el('p', '');
  const mira = () => { const n = c.leer(); const r = { llegan: s.unidades + n, devuelta: s.unidades + n, corregir: n }[sel.value] ?? s.unidades - n; queda.replaceChildren('Quedarán ', el('strong', 'num', String(r)), ' para vender.'); };
  const c = contador('gafas', 0, () => mira());
  sel.addEventListener('change', mira);
  mira();
  // Precio
  const f = el('div', 'p-form',
    precioCampo('PVP, con IVA (€)', 'pvp', pr.pvp, 'Lo que paga el cliente en la web.'),
    precioCampo('Precio anterior (€), si hay rebaja', 'antes', pr.antes, 'Sale tachado en la web. Por ley tiene que ser el más bajo de los últimos 30 días.'),
    precioCampo('Lo que te cuesta a ti, sin IVA (€)', 'coste', pr.coste, 'Solo lo ves tú. Sirve para saber cuánto ganas.'));
  const gana = el('p', '');
  const calcula = () => {
    const [pvp, , coste] = [...f.querySelectorAll('input')].map((i) => centimos(i.value));
    if (!pvp || coste == null || Number.isNaN(coste)) { gana.textContent = 'Pon lo que te cuesta y verás lo que ganas con cada una.'; return; }
    const neto = pvp / 1.21;
    gana.replaceChildren('En la web ganas ', el('strong', 'num', eur(Math.round(neto - coste))), ` por gafa (${Math.round(((neto - coste) / neto) * 100)} % de margen), antes de comisiones de pago.`);
  };
  f.addEventListener('input', calcula);
  calcula();
  const h = d.movimientos.filter((m: D) => m.code === s.code).slice(0, 30);
  return [boton('← Todos los modelos', () => ve('stock'), 'p-volver'), h1(s.nombre), s.privado && el('div', 'card-h', chapa('Solo para tiendas', 'info'), !s.activo && chapa('Retirado')),
    el('div', 'kpis', el('div', 'kpi xl', el('strong', 'num', String(s.unidades)), 'para vender'),
      el('div', 'kpi', el('strong', 'num', String(s.reservadas)), 'vendidas y sin enviar'), el('div', 'kpi', el('strong', 'num', String(s.unidades + s.reservadas)), 'en tu almacén ahora')),
    h2('Cambiar el stock'), el('div', 'card', el('div', 'field', l, sel), c.nodo, queda, boton('Guardar stock', () => hacer('stock', { code: s.code, motivo: sel.value, cantidad: c.leer(), antes: s.unidades }, 'Stock guardado.'), 'btn', 'check')),
    s.privado && h2('Datos y precio'), s.privado && datosProducto(s),
    !s.privado && h2('Precio'), !s.privado && el('div', 'card', el('p', 'p-ayuda', `Vale para toda la línea: ${hermanas.join(', ')}.`), f, gana,
      boton('Guardar precio', () => { const [pvp, antes, coste] = [...f.querySelectorAll('input')].map((i) => centimos(i.value)); hacer('precios', { linea: s.linea, pvp, antes, coste }, 'Precio guardado. La web y las tiendas ya lo usan.'); }, 'btn', 'check')),
    h.length > 0 && plegable('Historial de stock', tabla(['Qué ha pasado', 'Gafas'], h.map((m: D) => [el('span', '', m.motivo, el('br'), el('span', 'p-ayuda', cuando(m.creado))), `${m.cambio > 0 ? '+' : ''}${m.cambio}`])))];
}

// ---------- Tiendas ----------
const enDeposito = (x: D) => x.deposito.reduce((n: number, l: D) => n + l.qty, 0);
const porCien = (n: number) => `${String(n / 100).replace('.', ',')} %`;
/** Lo que se queda la tienda. Nulo si falta el de depósito y le hace falta. */
const pct = (x: D) => (x.descuento == null ? (x.tipo === 'compra' && !x.deposito.length ? `${porCien(x.compra)} si compra` : null) : `${porCien(x.descuento)} en depósito y el ${porCien(x.compra)} si compra`);
function tiendas(): Hijo[] {
  return [h1('Tiendas'), boton('Añadir una tienda', () => ve('tiendas', 'nueva'), 'btn btn-xl', 'plus'),
    ...(t.length ? t.map((x) => {
      const b = boton('', () => ve('tiendas', x.id), 'card');
      b.style.cssText = 'text-align:left;font:inherit;color:inherit;cursor:pointer';
      b.append(el('span', 'card-h', el('strong', '', x.nombre), chapa(TIPO[x.tipo], 'info'), !x.activa && chapa('Inactiva')),
        el('span', 'p-ayuda', [x.ciudad, pct(x) ? `se queda el ${pct(x)}` : 'Falta su porcentaje', (x.tipo === 'deposito' || enDeposito(x) > 0) && `${uds(enDeposito(x))} en depósito`].filter(Boolean).join(' · ')));
      return b;
    }) : [nada('Todavía no hay tiendas.')])];
}
function datosTienda(x: D | null) {
  const opcion = (v: string, titulo: string, ayuda: string) => {
    const i = document.createElement('input');
    Object.assign(i, { type: 'radio', name: 'tipo', value: v, checked: x?.tipo === v });
    return el('label', '', i, el('span', '', titulo, el('small', '', ayuda)));
  };
  const desc = campo('Se queda en depósito (% del PVP)', 'descuento', !x ? '25' : x.descuento == null ? '' : String(x.descuento / 100).replace('.', ','), { ayuda: 'Lo normal es 25. Como mucho, 50.' });
  const descC = campo('Se queda si compra (% del PVP)', 'descuentoCompra', String((x?.compra ?? 3500) / 100).replace('.', ','), { ayuda: 'Lo normal es 35: paga antes y asume el riesgo.' });
  for (const c of [desc, descC]) $<HTMLInputElement>('input', c).inputMode = 'decimal';
  const ej = el('p', 'p-ayuda ancho');
  const f = el('form', 'p-form',
    el('h3', '', '¿Cómo va su próximo pedido?'),
    el('div', 'opc grande ancho', opcion('deposito', 'En depósito', 'Una tanda de prueba: le facturas lo que vende. Al pedirla, los siguientes pedidos pasan solos a compra.'), opcion('compra', 'Te compra las gafas', 'Pide, se las envías y le facturas el pedido. Vuelve a depósito cuando quieras darle otra tanda.')),
    desc, descC, campo('Días que tiene para pagar', 'plazo', x?.plazo, { tipo: 'number', ayuda: 'Vacío si no lo has decidido.' }), ej,
    el('h3', '', 'La tienda'),
    campo('Nombre de la tienda', 'nombre', x?.nombre), campo('Dirección', 'direccion', x?.direccion), campo('Código postal', 'cp', x?.cp), campo('Ciudad', 'ciudad', x?.ciudad), campo('Horario', 'horario', x?.horario),
    el('h3', '', 'Contacto'),
    campo('Email', 'email', x?.email, { tipo: 'email', ayuda: 'Con este email entra en su zona.' }), campo('Persona de contacto', 'contacto', x?.contacto), campo('Teléfono', 'telefono', x?.telefono, { tipo: 'tel' }),
    el('h3', '', 'Para la factura'),
    campo('Nombre del autónomo o razón social', 'razon', x?.razon, { ayuda: 'Si es autónomo, su nombre y apellidos como en el DNI.' }), campo('DNI o NIF', 'nif', x?.nif, { ayuda: 'Autónomo: su DNI con la letra. Sociedad: su NIF.' }),
    casilla('Lleva recargo de equivalencia (5,2 %). Lo suelen llevar los autónomos con tienda, no las sociedades.', 'recargo', !!x?.recargo),
    el('h3', '', 'Solo para ti'),
    campo('Notas', 'notas', x?.notas, { lineas: true, ayuda: 'La tienda no las ve.' }),
    casilla('Tienda activa (puede entrar en su zona)', 'activa', x ? !!x.activa : true)) as HTMLFormElement;
  const mira = () => {
    const [n, nc] = [desc, descC].map((c) => { const v = $<HTMLInputElement>('input', c).value.trim().replace(',', '.'); return v === '' ? NaN : Number(v); });
    const vale = (v: number) => v >= 0 && v <= 50;
    const re = $<HTMLInputElement>('[name=recargo]', f).checked;
    const una = (pvp: number, n: number) => { const base = Math.round((pvp / 1.21) * (1 - n / 100)); return base + Math.round(base * 0.21) + (re ? Math.round(base * 0.052) : 0); };
    const vistos = [...Object.entries(d.precios as D).map(([k, p]) => [k.toUpperCase(), p.pvp]), ...d.stock.filter((s: D) => s.privado && s.activo).slice(0, 4).map((s: D) => [s.nombre, s.pvp])] as [string, number][];
    if ([n, nc].some((v) => v > 50)) { ej.replaceChildren(el('strong', '', 'Ojo: es más del 50 %.'), ' Pon lo que se queda la tienda, no lo que te paga a ti.'); return; }
    ej.replaceChildren(...(vale(n) || vale(nc) ? [`Lo que te paga por cada gafa, con IVA${re ? ' y recargo' : ''}:`, el('br'), ...vistos.flatMap(([k, p]) => [`${k} (${eur(p)}): ${[vale(n) && `en depósito ${eur(una(p, n))}`, vale(nc) && `si compra ${eur(una(p, nc))}`].filter(Boolean).join(' · ')}`, el('br')])] : ['Pon el porcentaje y verás lo que te paga por cada gafa.']));
  };
  f.addEventListener('input', mira); mira();
  const b = el('button', 'btn', x ? 'Guardar cambios' : 'Crear la tienda') as HTMLButtonElement;
  b.type = 'submit';
  f.append(b);
  f.noValidate = true;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const v: D = Object.fromEntries(new FormData(f));
    hacer('tienda-guardar', { ...v, recargo: 'recargo' in v, activa: 'activa' in v, ...(x ? { id: x.id } : {}) }, x ? 'Datos guardados.' : 'Tienda creada. Ahora mándale su acceso.').then((r) => { if (r && !x) scrollTo({ top: 0 }); });
  });
  return f;
}
let enlace: { id: string; url: string; salio: boolean } | null = null;
function acceso(x: D): Node {
  const crear = boton(x.conClave ? 'Mandarle un enlace para cambiarla' : d.correo ? 'Enviarle su acceso' : 'Sacar su enlace de acceso', async () => {
    const r = await hacer('acceso', { tienda: x.id }, '');
    if (r) { enlace = { id: x.id, url: r.enlace, salio: r.enviado }; pintar(); }
  }, x.conClave ? 'btn btn-ghost' : 'btn', d.correo ? 'mail' : 'lock') as HTMLButtonElement;
  crear.disabled = !x.email;
  const e = enlace?.id === x.id ? enlace : null;
  const caja = campo('Enlace', 'enlace', e?.url);
  $<HTMLInputElement>('input', caja).readOnly = true;
  return el('div', 'card', el('div', 'card-h', el('h2', '', 'Su acceso'), chapa(x.conClave ? 'Ya tiene contraseña' : 'Todavía no ha entrado', x.conClave ? 'ok' : 'warn')),
    el('p', '', x.email ? x.conClave ? `Entra con ${x.email} y su contraseña.` : `Con el enlace entra directamente, y pone su contraseña en ese momento o más tarde.${d.correo ? ` Le llega a ${x.email} y también lo puedes copiar.` : ''}` : 'Pon antes su email en los datos de la tienda.'),
    !e && crear,
    e && el('p', '', PREVIA ? 'En la web publicada le llega por email. También puedes copiarlo y mandárselo por WhatsApp:' : e.salio ? 'Enviado por email. Si lo prefieres, cópialo y mándaselo por WhatsApp:' : d.correo ? 'El email no ha podido salir. Copia el enlace y mándaselo tú:' : 'Los emails todavía no están conectados. Copia el enlace y mándaselo tú, por ejemplo por WhatsApp:'),
    !PREVIA && x.activa && el('div', 'p-fila', boton('Ver lo que ve la tienda', async () => { const r = await enviar('gestion/ver-como', { tienda: x.id }); if (r.ok) ir('/profesionales'); else msg(r.data.error, true); }, 'btn btn-ghost', 'user')),
    !PREVIA && x.activa && el('p', 'p-ayuda', 'Entras en su zona durante una hora. Ojo: lo que apuntes o pidas allí cuenta de verdad.'),
    e && caja, e && el('p', 'p-ayuda', 'Sirve una vez y caduca en 7 días. Mándaselo solo a la tienda: quien lo abra entra. Si sacas otro, este deja de valer.'),
    e && el('div', 'p-fila', 'share' in navigator && boton('Compartir', () => { navigator.share({ text: `Hola, ${x.contacto || x.nombre}: esta es tu zona de tienda GOCHIO. Entra aquí, el enlace es solo para ti:\n${e.url}` }).catch(() => { /* lo ha cerrado */ }); }, 'btn', 'arrow'), boton('Copiar enlace', () => copiar(e.url), 'share' in navigator ? 'btn btn-ghost' : 'btn'), PREVIA && boton('Abrirlo como la tienda', () => ir(e.url.replace(/^https:\/\/[^/]+/, '')))));
}
function unaTienda(): Hijo[] {
  const x = t.find((y) => y.id === ficha);
  const volver = boton('← Todas las tiendas', () => ve('tiendas'), 'p-volver');
  if (!x) return [volver, h1('Tienda nueva'), el('p', '', 'Solo hacen falta el nombre y cómo trabaja contigo. Lo demás lo puedes poner después.'), el('div', 'card', datosTienda(null))];
  const dep = x.tipo === 'deposito' || enDeposito(x) > 0 || x.vendidas.uds > 0 || x.revisiones.length > 0;
  const forma = document.createElement('select');
  forma.className = 'select'; forma.id = 'forma';
  for (const [v, y] of [['', x.tipo === 'deposito' ? 'Como toca: esta tanda en depósito' : 'Como toca: compradas (y en depósito las que siempre van así)'], ['deposito', 'Todas en depósito'], ['compra', 'Todas compradas']]) forma.append(new Option(y, v));
  const formaL = el('label', '', '¿Cómo van?') as HTMLLabelElement; formaL.htmlFor = 'forma';
  const nota = campo('Nota (opcional)', 'nota');
  const manda = (entregado: boolean, h: () => D) => hacer('tienda-pedido', { tienda: x.id, lineas: h(), nota: val(nota), entregado, tipo: forma.value || undefined }, entregado ? 'Entregado. El albarán ya está hecho.' : 'Guardado en «Pedidos tienda», por enviar.');
  const notaAntes = campo('Nota (opcional)', 'nota-antes', '', { ayuda: 'Por ejemplo, el número del albarán antiguo.' });
  const antes = hoja({
    productos: d.stock.filter((s: D) => s.activo).sort((a: D, b: D) => Number(b.privado) - Number(a.privado)).map((s: D) => ({ ...s, ayuda: s.privado ? 'Solo para tiendas' : 'De la web' })), importes: false, extra: [notaAntes],
    botones: [() => boton('Apuntar que ya las tenía', () => hacer('tienda-pedido', { tienda: x.id, lineas: antes.leer(), nota: val(notaAntes), previo: true }, 'Apuntadas. No cambia tu stock ni hay albarán nuevo.'), 'btn btn-xl', 'check')],
  });
  const nuevo = hoja({
    // Primero lo que hay de verdad en el almacén.
    productos: d.stock.filter((s: D) => s.activo).sort((a: D, b: D) => Number(b.unidades > 0) - Number(a.unidades > 0)).map((s: D) => ({ ...s, max: s.unidades, ayuda: `Tienes ${s.unidades}${s.siempre ? ' · Siempre en depósito' : ''}` })),
    importes: false, extra: [el('div', 'field', formaL, forma), nota],
    botones: [() => boton('Guardar para enviar', () => manda(false, nuevo.leer), 'btn btn-xl', 'truck'), () => boton('Ya se las he dado en mano', () => manda(true, nuevo.leer), 'btn btn-ghost btn-xl')],
  });
  const recoge = hoja({ productos: x.deposito.map((l: D) => ({ ...l, max: l.qty, ayuda: `Tiene ${l.qty}` })), importes: false, botones: [() => boton('Recoger y sumar a mi stock', () => hacer('tienda-recoger', { tienda: x.id, lineas: recoge.leer() }, 'Recogidas. Ya están en tu stock.'), 'btn btn-xl')] });
  const ultimos = x.pedidos.slice(0, 3).map((p: D) => pedidoT({ ...p, t: x }));
  return [volver, h1(x.nombre), el('div', 'card-h', chapa(x.tipo === 'deposito' ? 'Próximo pedido: depósito' : 'Próximo pedido: compra', 'info'), pct(x) ? chapa(`Se queda el ${pct(x)}`) : chapa('Falta su porcentaje', 'warn'), !x.activa && chapa('Inactiva')),
    [x.contacto, x.telefono, x.email].some(Boolean) && el('p', 'p-ayuda', [x.contacto, x.telefono, x.email].filter(Boolean).join(' · ')),
    dep && el('div', 'card', el('div', 'card-h', el('h2', '', `Tiene ${uds(enDeposito(x))} tuyas`)), x.deposito.length > 0 && lineas(x.deposito),
      el('p', 'p-ayuda', `${x.vendidas.uds ? `Ha apuntado ${uds(x.vendidas.uds)} vendidas desde la última revisión. ` : ''}${x.revisar ? (x.revisar * 1000 <= Date.now() ? 'Le toca revisar ya.' : `Próxima revisión: ${dia(x.revisar)}.`) : 'La revisión empieza a contar cuando reciba las primeras.'}`)),
    plegable('Enviar gafas', nuevo.nodo),
    dep && plegable('Apuntar gafas que ya tenía de antes', antes.nodo),
    dep && x.deposito.length > 0 && plegable('Recoger gafas', recoge.nodo),
    acceso(x),
    ultimos.length > 0 && h2('Últimos pedidos'), ...ultimos,
    plegable('Datos, porcentaje y forma de trabajar', datosTienda(x))];
}

// ---------- Facturas ----------
const PASO: Record<string, string> = { rota: 'Está rota', perdida: 'Perdida o robada', devuelta: 'Dice que te la ha devuelto', nose: 'No sabe qué ha pasado' };
/** Gafas que faltan en una tienda y no se han vendido: tú decides qué se hace con cada modelo. */
function sinVender(r: D) {
  const decide: Record<string, string> = {};
  const filas = Object.entries(r.detalle.dudas as Record<string, number>).map(([k, q]) => {
    const motivo = r.detalle.motivos?.[k] ?? 'nose';
    return el('div', 'ot-duda', el('strong', '', `${q} × ${d.stock.find((s: D) => s.code === k)?.nombre ?? k}`), el('span', 'p-ayuda', PASO[motivo]),
      el('div', 'opc', ...[['cobrar', 'Se la cobro'], ['baja', 'No se la cobro'], ...(motivo === 'devuelta' ? [['stock', 'La tengo yo: a mi stock']] : [])].map(([v, x]) => {
        const i = document.createElement('input');
        Object.assign(i, { type: 'radio', name: `d-${r.id}-${k}` });
        i.addEventListener('change', () => { decide[k] = v; });
        return el('label', '', i, x);
      })));
  });
  return el('article', 'card toca', el('div', 'card-h', el('h2', '', `${r.t.nombre}: gafas que no se han vendido`)), el('p', '', 'Faltan en la tienda, pero no son ventas. Decide y se cierra su cuenta.'), ...filas,
    boton('Guardar', () => hacer('dudas', { id: r.id, decide }, 'Guardado. Ya puedes hacer su factura.'), 'btn', 'check'));
}
function facturas(): Hijo[] {
  const fs = facturables();
  const cab = (x: D, ...h: Hijo[]) => el('div', 'card-h', el('h2', '', x.t.nombre), ...h, el('span', 'der num', x.total == null ? '' : eur(x.total)));
  const ver = (x: D) => x.emitida ? boton('Ver factura', () => verFactura(x.emitida, !PREVIA), 'btn btn-ghost', 'doc') : boton('Ver la cuenta', () => documento(`Cuenta de ${x.t.nombre}`, [el('p', '', `${x.de}. A nombre de ${x.t.razon || '(falta el nombre)'} · DNI/NIF ${x.t.nif || '(falta)'}`), ...cuenta(x), el('p', 'p-ayuda', 'Esto es la cuenta para hacer la factura, no la factura.')], cuentaPdf(x, x.t), !PREVIA, x.emisor));
  const mandar = (x: D, f: D) => pdfFactura(f).then((pdf) => hacer('factura-email', { id: x.id, pdf }, `Factura ${f.numero} enviada a ${x.t.email}.`));
  const misDatos = d.casa.nombre && d.casa.nif && d.casa.direccion;
  /** Las tuyas se hacen aquí. Pide confirmar porque una factura hecha ya no se puede cambiar ni borrar. */
  const hazla = (x: D): Node => {
    if (!misDatos) return el('div', 'p-fila', el('span', '', 'Para hacerla aquí faltan tu nombre, tu DNI y tu dirección.'), boton('Ponerlos', () => ve('ajustes'), 'btn'));
    const b = boton('Hacer la factura', () => b.replaceWith(el('div', 'p-fila', el('span', '', `¿Seguro? Una factura hecha no se puede cambiar ni borrar. Total: ${eur(x.total)}.`), boton('Sí, hacer la factura', async () => {
      const r = await hacer('facturar', { id: x.id, emitir: true }, 'Factura hecha. La tienda ya la ve en su zona.');
      const f = r && facturables().find((y) => y.id === x.id)?.emitida;
      if (f && d.correo && x.t.email) await mandar(x, f);
    }, 'btn', 'check'))), 'btn', 'doc');
    return b;
  };
  const porHacer = fs.filter((x) => !x.factura).map((x) => {
    const n = campo('Número de la factura', 'n');
    const pdf = campo('PDF de la factura (opcional)', 'pdf', '', { tipo: 'file' });
    $<HTMLInputElement>('input', pdf).accept = 'application/pdf';
    return el('article', 'card', cab(x), el('p', '', `${x.de}: ${resumido(x.lineas)}`),
      x.emisor && el('p', '', 'Esta factura la hace ', el('strong', '', x.emisor.nombre), '.'),
      el('p', 'p-ayuda', 'Factura a nombre de: ', x.t.razon || pendiente('falta el nombre'), ' · DNI/NIF ', x.t.nif || pendiente('falta'), ' · ', [x.t.direccion, x.t.cp, x.t.ciudad].filter(Boolean).join(', ') || pendiente('falta la dirección')),
      x.total == null ? el('div', 'p-fila', pendiente('falta el porcentaje de esta tienda'), boton('Ponerlo', () => ve('tiendas', x.t.id))) : ver(x),
      x.total != null && !x.emisor && hazla(x),
      x.total != null && (x.emisor ? (h: Node) => h : (h: Node) => plegable('Ya la he hecho con otro programa', h))(el('div', 'p-fila', n, pdf, boton('Guardar factura', async () => {
        const f = $<HTMLInputElement>('input', pdf).files?.[0];
        if (f && f.size > 1_400_000) { msg('El PDF pesa demasiado: como mucho 1,4 MB.', true); return; }
        hacer('facturar', { id: x.id, numero: val(n), pdf: f ? await enBase64(f) : null }, 'Guardada. La tienda ya la ve y le llega un email.');
      }, x.emisor ? 'btn' : 'btn btn-ghost', 'check'))));
  });
  const con = (si: boolean) => fs.filter((x) => x.factura && !!x.cobrado === si).map((x) => el('article', 'card',
    cab(x, chapa(si ? 'Cobrada' : 'Por cobrar', si ? 'ok' : 'warn')), el('p', '', `Factura ${x.factura} · ${dia(x.facturado)}${x.vence && !si ? ` · vence el ${dia(x.vence)}` : ''}`),
    el('div', 'p-fila', boton(si ? 'No está cobrada' : 'Ya me la han pagado', () => hacer('cobrado', { id: x.id }, 'Guardado.'), si ? 'btn btn-ghost' : 'btn'), ver(x), x.emitida && d.correo && x.t.email && boton('Enviar por email', () => mandar(x, x.emitida), 'btn btn-ghost', 'mail'))));
  const cobradas = con(true);
  return [h1('Facturas'), el('p', '', 'La cuenta ya está hecha. Las facturas de GOCHIO las haces aquí con un botón. Las de la otra empresa las hace ella con su programa: tú apuntas el número y subes el PDF.'),
    ...dudas().map(sinVender),
    h2('Por hacer'), ...(porHacer.length ? porHacer : [nada('Nada por facturar.')]),
    h2('Por cobrar'), ...(con(false).length ? con(false) : [nada('Nada por cobrar.')]),
    cobradas.length > 0 && plegable(`Cobradas (${cobradas.length})`, ...cobradas)];
}

// ---------- Mensajes ----------
const lista = (cual: string, filas: D[], cuerpo: (x: D) => Node[]) => (filas.length ? filas.map((x) => el('article', 'card', ...cuerpo(x), boton(x.hecho ? 'Volver a abrir' : 'Marcar como hecho', () => hacer('hecho', { tabla: cual, id: x.id }, 'Guardado.')))) : [nada('Ninguno.')]);
const DE: Record<string, string> = { distribuidor: 'Quiere vender GOCHIO', empresa: 'Empresa o club', contacto: 'Contacto' };
function mensajes(): Hijo[] {
  const mio = (x: D) => chapa(x.hecho ? 'Hecho' : 'Por contestar', x.hecho ? 'ok' : 'warn');
  return [h1('Mensajes'),
    h2('Quieren devolver'), ...lista('desistimientos', d.desistimientos, (x) => [el('div', 'card-h', el('h2', '', x.nombre), mio(x)), el('p', '', `Pedido ${x.pedido}`), el('p', 'p-ayuda', `${x.email} · ${cuando(x.creado)} · ${x.id}`), el('p', '', x.coincide ? 'El pedido y el email coinciden.' : 'Ojo: no coincide con ningún pedido pagado. Compruébalo.')]),
    h2('Mensajes de la web'), ...lista('mensajes', d.mensajes, (x) => [el('div', 'card-h', el('h2', '', DE[x.tipo] ?? x.tipo), mio(x)), el('p', 'p-ayuda', `${x.email} · ${cuando(x.creado)}`), el('p', 'p-pre', Object.entries(JSON.parse(x.datos)).filter(([k]) => k !== 'privacidad').map(([k, v]) => `${k}: ${v}`).join('\n'))])];
}

// ---------- Emails ----------
let quienes = '';
const AVISO = { asunto: 'Ya hay gafas GOCHIO', texto: 'Hola:\n\nNos pediste que te avisáramos: ya hay gafas GOCHIO.' };
const personas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`;
function elegir(etiqueta: string, ops: [string, string][], cambia: () => void) {
  const s = document.createElement('select');
  s.className = 'select';
  s.id = `s-${etiqueta.length}-${ops.length}`;
  s.append(...ops.map(([v, x]) => new Option(x, v)));
  s.addEventListener('change', cambia);
  const l = el('label', '', etiqueta) as HTMLLabelElement;
  l.htmlFor = s.id;
  return { nodo: el('div', 'field', l, s), s };
}
function avisar() {
  // El mismo envío no puede salir dos veces aunque falle la conexión y se repita.
  const envio = crypto.randomUUID().slice(0, 18);
  const pinta = () => {
    const n = d.lista.filter((x: D) => (!clase.s.value || x.clase === clase.s.value) && (!modelo.s.value || !x.modelo || x.modelo.split(',').includes(modelo.s.value)) && (!soloN.checked || !x.avisado)).length;
    const datos = () => ({ clase: clase.s.value, modelo: modelo.s.value, nuevos: soloN.checked, asunto: val(asunto), texto: $<HTMLTextAreaElement>('textarea', cuerpo).value });
    const manda = boton(n ? `Avisar a ${personas(n)}` : 'No hay nadie a quien avisar', () => {
      botones.replaceChildren(el('p', '', el('strong', '', `Les llegará un email a ${personas(n)}. No se puede deshacer.`)), el('div', 'p-fila',
        boton('Sí, enviar', () => hacer('avisar-lista', { ...datos(), n, envio }, (x) => `Aviso en marcha para ${personas(x.avisados)}.`), 'btn', 'mail'), boton('Cancelar', pinta)));
      $<HTMLButtonElement>('button', botones).focus();
    }, 'btn', 'mail');
    manda.disabled = !n || !d.correo;
    const prueba = boton('Mandarme antes una prueba', async () => {
      // Sin repintar: no se pierde lo que haya escrito.
      prueba.disabled = true;
      const x = await enviar('gestion/avisar-lista', { ...datos(), prueba: true });
      prueba.disabled = !d.correo;
      msg(x.ok ? `Enviado a ${x.data.para}.` : x.data.error, !x.ok);
    });
    prueba.disabled = !d.correo;
    const dias = Math.ceil(n / d.listaAlDia);
    botones.replaceChildren(...[dias > 1 && el('p', 'p-ayuda', `Salen ${d.listaAlDia} al día como mucho, para que siempre queden emails para pedidos y para los códigos de la app. Tardaría ${dias} días.`), el('div', 'p-fila', manda, prueba)].filter((x): x is HTMLElement => !!x));
  };
  const clase = elegir('A quién', [['', 'A todos'], ['particular', 'Solo particulares'], ['tienda', 'Solo tiendas']], () => pinta());
  const modelo = elegir('Qué gafas han llegado', [['', 'Todas'], ...deLaWeb().map((s: D): [string, string] => [s.code, s.nombre])], () => pinta());
  const solo = casilla('Solo a quien todavía no has avisado', 'nuevos', true);
  const soloN = $<HTMLInputElement>('input', solo);
  soloN.addEventListener('change', () => pinta());
  const asunto = campo('Asunto', 'asunto', AVISO.asunto);
  const cuerpo = campo('Mensaje', 'texto', AVISO.texto, { lineas: true, ayuda: 'Debajo sale solo un botón para ver las gafas, o para hablar de vender en su tienda, y el enlace para darse de baja.' });
  const botones = el('div', 'aviso-b');
  pinta();
  return el('div', 'card', !d.abierta && el('p', 'p-ayuda', 'Ojo: la venta de la web está cerrada. Si avisas ahora a los particulares, no podrán comprar.'), clase.nodo, modelo.nodo, solo, asunto, cuerpo, botones);
}
/** Dos toques: no se puede deshacer. */
function quita(email: string) {
  const b = boton('Quitar', () => {
    if (b.dataset.seguro) { hacer('lista-quitar', { email }, 'Quitado de la lista.'); return; }
    b.dataset.seguro = '1';
    b.textContent = '¿Seguro? Quitar';
  }, 'quita');
  return b;
}
function emails(): Hijo[] {
  const ls = (d.lista as D[]).filter((x) => !quienes || x.clase === quienes);
  const cuantos = (c: string) => (d.lista as D[]).filter((x) => !c || x.clase === c).length;
  const estado = (c: D) => (c.enviado ? chapa(PREVIA ? 'Simulado' : 'Enviado', 'ok') : c.error ? chapa('Ha fallado, se reintenta', 'warn') : chapa('En cola', 'info'));
  return [h1('Emails'),
    h2('Apuntados a la lista'),
    el('p', '', 'Se apuntan en gochio.com/lista y desde cada gafa.'),
    el('div', 'pest', ...[['', 'Todos'], ['particular', 'Particulares'], ['tienda', 'Tiendas']].map(([c, x]) => { const b = boton(`${x} (${cuantos(c)})`, () => { quienes = c; pintar(); }, ''); b.setAttribute('aria-pressed', String(quienes === c)); return b; })),
    ls.length ? el('ul', 'gente', ...ls.map((x) => el('li', '', el('div', '', el('strong', '', x.nombre ? `${x.nombre}${x.ciudad ? `, ${x.ciudad}` : ''}` : x.email), el('p', 'p-ayuda', [x.nombre && x.email, x.quiere && `Quiere ${x.quiere}`, `Desde el ${dia(x.creado)}`, x.avisado && `Avisado el ${dia(x.avisado)}`].filter(Boolean).join(' · '))),
      quita(x.email)))) : nada('Todavía no hay nadie.'),
    d.lista.length > 0 && descarga('lista.csv', 'la lista'),
    h2('Avisar de que ya hay gafas'), avisar(),
    h2('Emails enviados'),
    d.correos.length ? el('div', 'envios', ...d.correos.map((c: D) => el('details', '', el('summary', '', el('span', '', c.asunto), estado(c)), el('p', 'p-ayuda', `Para ${c.para} · ${cuando(c.enviado || c.creado)}`), c.error && !c.enviado && el('p', 'p-ayuda', `Lo que responde Resend: ${c.error}`), el('p', 'p-pre', c.texto || 'Lleva un enlace de acceso, por eso no se enseña.')))) : nada('Todavía no ha salido ninguno.'),
    el('p', 'p-ayuda', 'Se guardan 30 días. «Enviado» quiere decir que ha salido, no que lo hayan leído.'),
    h2('Conexión'),
    el('div', 'card', el('div', 'card-h', el('h2', '', d.correo ? 'Conectados' : 'Sin conectar'), d.correosPendientes > 0 && chapa(`${d.correosPendientes} sin salir`, 'warn')),
      el('p', '', !d.correo ? 'Falta la clave de Resend en Cloudflare. Hasta entonces no sale ningún email: a las tiendas mándales tú el enlace desde su ficha.' : d.correosPendientes ? `Se vuelven a intentar cada 10 minutos.${d.listaPendientes ? ` ${d.listaPendientes} son de la lista y salen poco a poco.` : ''}` : 'Todo ha salido.'),
      d.correo && d.correoError && el('p', 'p-ayuda', `Lo que responde Resend: ${d.correoError}`),
      d.correo && el('div', 'p-fila', boton('Mandarme un email de prueba', () => hacer('correo-prueba', {}, (r) => `Enviado a ${r.para}. Mira también en «Spam».`), 'btn', 'mail'),
        boton('Ver el recordatorio de las tiendas', () => hacer('correo-prueba', { tipo: 'revision' }, (r) => `Enviado a ${r.para}.`))))];
}

// ---------- Ajustes ----------
function ajustes(): Hijo[] {
  const b = boton(d.abierta ? 'Cerrar la venta' : 'Abrir la venta', () => hacer('tienda', { abrir: !d.abierta }, d.abierta ? 'Venta cerrada.' : 'Venta abierta.'), d.abierta ? 'btn btn-ghost' : 'btn') as HTMLButtonElement;
  b.disabled = !d.abierta && d.falta.length > 0;
  const zs = ZONAS.map((z) => ({ z, c: [precioCampo('1 gafa (€)', `${z.id}1`, d.envios[z.id][0]), precioCampo('2 o más (€)', `${z.id}2`, d.envios[z.id][1])] }));
  const privados = (d.stock as D[]).filter((s) => s.privado).map((s) => ({ s, nodo: casilla(s.nombre, `otra-${s.code}`, d.otra.codes.includes(s.code)) }));
  const o = { nombre: campo('Nombre de la empresa', 'otra-nombre', d.otra.nombre), nif: campo('NIF', 'otra-nif', d.otra.nif), direccion: campo('Dirección completa', 'otra-dir', d.otra.direccion) };
  const c = { nombre: campo('Nombre y apellidos', 'casa-nombre', d.casa.nombre), nif: campo('DNI o NIF', 'casa-nif', d.casa.nif), direccion: campo('Dirección completa', 'casa-dir', d.casa.direccion), iban: campo('IBAN para que te paguen (opcional)', 'casa-iban', d.casa.iban) };
  const misDatos = d.casa.nombre && d.casa.nif && d.casa.direccion;
  const abrir = boton(d.publica ? 'Quitar mis datos y cerrar a Google' : 'Publicar mis datos y abrir a Google', () => hacer('publicar', { si: !d.publica }, d.publica ? 'Tus datos ya no salen. La web puede tardar un minuto en cambiar.' : 'Publicado. La web puede tardar un minuto en cambiar.'), d.publica ? 'btn btn-ghost' : 'btn') as HTMLButtonElement;
  abrir.disabled = !d.publica && !misDatos;
  let logo: string | undefined;
  const logoC = campo('Logo de la empresa (JPG o PNG)', 'otra-logo', '', { tipo: 'file', ayuda: d.otra.logo ? 'Ya hay uno puesto. Elige otro para cambiarlo.' : 'Sale arriba en sus albaranes.' });
  const logoI = $<HTMLInputElement>('input', logoC);
  logoI.accept = 'image/*';
  logoI.addEventListener('change', async () => { const f = logoI.files?.[0]; if (f) try { logo = await fotoPequeña(f); } catch { logoI.value = ''; msg('Ese logo no vale. Prueba con otro en JPG o PNG.', true); } });
  return [h1('Ajustes'),
    h2('Tus datos en albaranes y facturas'),
    el('div', 'card', el('p', '', d.publica ? 'Como en tu DNI. Salen en los documentos que mandas a las tiendas y en los textos legales de la web.' : 'Como en tu DNI. Salen en los documentos que mandas a las tiendas. En la web no, hasta que los publiques aquí debajo.'), el('div', 'p-form', c.nombre, c.nif, c.direccion, c.iban),
      boton('Guardar mis datos', () => hacer('casa', { nombre: val(c.nombre), nif: val(c.nif), direccion: val(c.direccion), iban: val(c.iban) }, 'Guardado.'), 'btn', 'check')),
    h2('Salir en Google'),
    el('div', 'card', el('div', 'card-h', el('h2', '', d.publica ? 'Web abierta a Google' : 'Web cerrada a Google')),
      el('p', '', d.publica ? 'Tu nombre, tu DNI o NIF y tu dirección salen en el Aviso legal, las Condiciones y la Privacidad. Google puede tardar días o semanas en enseñar los cambios.'
        : 'Al publicar, tu nombre, tu DNI o NIF y tu dirección los podrá ver cualquiera en el Aviso legal, las Condiciones y la Privacidad. El IBAN no sale. Google empezará a leer la web.'),
      !d.publica && !misDatos && el('p', 'p-ayuda', 'Antes rellena y guarda tus datos aquí arriba.'),
      abrir),
    h2('Precio del envío en la web'),
    el('div', 'card', el('p', '', 'Lo que paga el cliente, con IVA. La web sabe la zona por el código postal.'), ...zs.map(({ z, c }) => el('div', '', el('strong', '', z.nombre), el('div', 'p-dos', ...c))),
      el('p', 'p-ayuda', 'Canarias, Ceuta y Melilla no llevan IVA y tienen aduana. Que tu gestoría revise esos precios antes de vender allí.'),
      boton('Guardar precios de envío', () => hacer('envios', Object.fromEntries(zs.map(({ z, c }) => [z.id, c.map((x) => centimos(val(x)))])), 'Precios de envío guardados.'), 'btn', 'check')),
    privados.length > 0 && h2('Otra empresa que factura'),
    privados.length > 0 && el('div', 'card', el('p', '', 'Si los albaranes y facturas de algunos productos los hace otra empresa, pon sus datos y marca cuáles son. Todo lo demás va a tu nombre.'),
      el('div', 'p-form', o.nombre, o.nif, o.direccion, logoC), d.otra.logo && Object.assign(document.createElement('img'), { src: d.otra.logo, alt: `Logo de ${d.otra.nombre}`, className: 'p-logo' }), ...privados.map((x) => x.nodo),
      boton('Guardar empresa', () => hacer('otra', { nombre: val(o.nombre), nif: val(o.nif), direccion: val(o.direccion), logo, codes: privados.filter((x) => $<HTMLInputElement>('input', x.nodo).checked).map((x) => x.s.code) }, 'Guardado. Sus albaranes y cuentas salen a nombre de esa empresa.'), 'btn', 'check')),
    h2('Venta en la web'),
    el('div', 'card', el('div', 'card-h', el('h2', '', d.abierta ? 'Venta abierta' : 'Venta cerrada'), d.abierta && d.prueba && chapa('En pruebas')),
      el('p', '', d.abierta ? (d.prueba ? 'Se puede comprar en modo de prueba. No se cobra nada.' : 'La gente puede comprar y pagar de verdad.') : 'La web se ve, pero en vez de comprar sale «Avísame».'),
      d.falta.length > 0 && el('ul', '', ...d.falta.map((f: string) => el('li', '', `Falta: ${f}`))), b),
    d.faltaFicha.length > 0 && el('div', 'card', el('div', 'card-h', el('h2', '', 'Datos que la web no enseña todavía')), el('p', '', 'Están escondidos hasta que los confirmes. Pásamelos por el chat y los pongo.'), el('ul', '', ...d.faltaFicha.map((f: string) => el('li', '', `· ${f[0].toUpperCase()}${f.slice(1)}`))))];
}

$('[data-login]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const i = $<HTMLInputElement>('#g-c');
  const r = await enviar('gestion/entrar', { clave: i.value });
  i.value = '';
  const m = $('[data-login-msg]');
  m.textContent = r.ok ? '' : r.data.error;
  m.dataset.state = 'error';
  if (r.ok) cargar();
});
$('[data-salir]').addEventListener('click', async () => { await enviar('gestion/salir', {}); d = {}; t = []; enlace = null; $('[data-vista]').replaceChildren(); entrar(false); });
const re = document.querySelector('[data-reiniciar]');
if (import.meta.env.PUBLIC_VISTA_PREVIA === '1') re?.addEventListener('click', async () => { (await import('../previa/servidor')).reiniciar(); location.reload(); });
cargar();
