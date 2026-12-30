import { PREVIA, enviar, leer } from './api';
import { $, albaran, boton, campo, cantidades, casilla, chapa, cuando, cuenta, dia, documento, el, eur, pendiente, tabla, uds, type D } from './ui';

let d: D = {};
let t: D = { tiendas: [], tarifas: {} };
let vista = 'resumen';
let ficha: string | null = null; // id de la tienda abierta, o 'nueva'
const VISTAS: [string, string][] = [['resumen', 'Resumen'], ['pedidos', 'Pedidos web'], ['stock', 'Stock'], ['tiendas', 'Tiendas'], ['precios', 'Precios'], ['mensajes', 'Mensajes'], ['emails', 'Emails']];

const msg = (txt: string, mal = false) => {
  const m = $('[data-msg]');
  m.textContent = txt;
  m.dataset.state = mal ? 'error' : 'ok';
  m.classList.toggle('on', !!txt);
};
const entrar = (si: boolean) => { $('[data-login]').hidden = si; $('[data-panel]').hidden = !si; };

async function cargar() {
  const [a, b] = await Promise.all([leer('gestion/datos'), leer('gestion/tiendas')]);
  if (a.ok && b.ok) { d = a.data; t = b.data; entrar(true); pintar(); return; }
  if (a.status === 401) { entrar(false); return; }
  entrar(!!d.stock);
  (d.stock ? msg : (x: string) => { $('[data-login-msg]').textContent = x; })(a.data.error ?? b.data.error, true);
}
async function hacer(ruta: string, datos: D, bien: string | ((r: D) => string)) {
  const r = await enviar(`gestion/${ruta}`, datos);
  if (r.status === 401) { entrar(false); return false; }
  if (!r.ok) { msg(r.data.error, true); if (r.status === 409 && ruta === 'stock') await cargar(); return false; }
  if (ruta === 'tienda-guardar') ficha = r.data.id;
  if (r.data.tiendas) t = r.data; else d = r.data;
  if (ruta === 'entregar') { const x = await leer('gestion/datos'); if (x.ok) d = x.data; } // cambia el almacén
  pintar();
  msg(typeof bien === 'string' ? bien : bien(r.data));
  return true;
}
function ve(v: string, f: string | null = null) {
  vista = v; ficha = f; msg(''); pintar();
  scrollTo({ top: 0 });
}
const sec = (titulo: string, ...h: (Node | string | false | null)[]) => el('section', 'p-sec', el('h2', 'title', titulo), ...h);
const nada = (x: string) => el('p', 'p-nada', x);
const plegable = (titulo: string, ...h: Node[]) => el('details', 'p-pleg', el('summary', '', titulo), el('div', '', ...h));
const modelos = () => d.stock as D[];
const descarga = (ruta: string, x: string) => {
  if (PREVIA) return el('p', 'p-ayuda', `En la web publicada, aquí descargas ${x} en Excel.`);
  const a = el('a', 'link', `Descargar ${x} (Excel)`) as HTMLAnchorElement;
  a.href = `/api/gestion/${ruta}`;
  return a;
};

const PINTAR: Record<string, () => (Node | false | null)[]> = { resumen, pedidos, stock, tiendas: () => (ficha ? unaTienda() : tiendas()), precios, mensajes, emails };
function pintar() {
  const nav = $('[data-nav]');
  const pend = pendientes();
  nav.replaceChildren(...VISTAS.map(([id, nombre]) => {
    const n = pend.filter((p) => p.va === id).reduce((s, p) => s + p.n, 0);
    const b = boton(nombre, () => ve(id), 'p-tab');
    if (n) b.append(el('span', 'p-num num', String(n), el('span', 'sr-only', ' por hacer')));
    if (id === vista) b.setAttribute('aria-current', 'page');
    return b;
  }));
  const act = nav.querySelector<HTMLElement>('[aria-current]');
  if (act) nav.scrollLeft = act.offsetLeft - 60;
  $('[data-vista]').replaceChildren(...PINTAR[vista]().filter((x): x is Node => !!x));
}

function pendientes() {
  const rs = t.tiendas.flatMap((x: D) => x.recuentos) as D[];
  const cuantos = (f: (r: D) => boolean) => rs.filter(f).length;
  return [
    { va: 'pedidos', n: d.pedidos.filter((p: D) => p.estado === 'pagado').length, t: 'Pedidos de la web por enviar' },
    { va: 'tiendas', n: cuantos((r) => r.estado === 'enviado'), t: 'Recuentos de tiendas por revisar' },
    { va: 'tiendas', n: cuantos((r) => r.estado === 'aceptado' && !r.factura && r.vendidas > 0), t: 'Periodos por facturar a tiendas' },
    { va: 'tiendas', n: cuantos((r) => r.factura && !r.cobrado), t: 'Facturas de tiendas sin cobrar' },
    { va: 'mensajes', n: d.desistimientos.filter((x: D) => !x.hecho).length, t: 'Devoluciones pedidas por clientes' },
    { va: 'mensajes', n: d.mensajes.filter((x: D) => !x.hecho).length, t: 'Mensajes sin contestar' },
  ];
}

function resumen() {
  const b = boton(d.abierta ? 'Cerrar la venta' : 'Abrir la venta', () => hacer('tienda', { abrir: !d.abierta }, d.abierta ? 'Venta cerrada.' : 'Venta abierta.'), d.abierta ? 'btn btn-ghost' : 'btn') as HTMLButtonElement;
  b.disabled = !d.abierta && d.falta.length > 0;
  return [
    sec('Por hacer', el('ul', 'p-hacer', ...pendientes().map((p) => {
      const x = boton('', () => ve(p.va), p.n ? 'on' : '');
      x.append(el('span', 'num', String(p.n)), el('span', '', p.t));
      return el('li', '', x);
    }))),
    sec(d.abierta ? (d.prueba ? 'Venta abierta en pruebas' : 'Venta abierta') : 'Venta cerrada',
      el('p', '', d.abierta ? (d.prueba ? 'Se puede comprar en modo de prueba. No se cobra nada.' : 'La gente puede comprar y pagar de verdad.') : 'La web se ve, pero en vez de comprar sale «Avísame».'),
      d.falta.length > 0 && el('ul', '', ...d.falta.map((f: string) => el('li', '', `Falta: ${f}`))), b,
      el('p', 'p-ayuda', !d.correo ? 'Los emails no están conectados todavía. Los mensajes se guardan aquí igualmente.' : d.correosPendientes ? `${d.correosPendientes} emails sin salir. Se reintenta cada 10 minutos.` : 'Emails al día.')),
  ];
}

const ESTADO: Record<string, string> = { pagado: 'Por enviar', enviado: 'Enviado', devuelto: 'Devuelto' };
function pedidos() {
  return [sec('Pedidos de la web',
    el('p', 'p-ayuda', 'Para devolver el dinero, abre el pago en Stripe y pulsa «Reembolsar». Suma tú las gafas al stock cuando te lleguen.'),
    ...(d.pedidos.length ? d.pedidos.map((p: D) => {
      const i = campo('Enlace o número de seguimiento', 'seg');
      const a = el('a', 'link', 'Ver el pago en Stripe') as HTMLAnchorElement;
      a.href = `https://dashboard.stripe.com/${p.prueba ? 'test/' : ''}payments/${p.pago}`;
      a.target = '_blank'; a.rel = 'noopener';
      return el('article', 'p-card',
        el('header', '', el('h3', '', p.id), chapa(ESTADO[p.estado] ?? p.estado, p.estado === 'pagado' ? 'on' : ''), p.prueba && chapa('Prueba'), el('strong', 'num', eur(p.total))),
        el('p', '', p.lineas.map((l: D) => `${l.qty} × ${l.nombre} (${l.code})`).join(', ')),
        el('p', '', `${p.nombre}, ${p.direccion}, ${p.cp} ${p.ciudad}`),
        el('p', 'p-ayuda', `${p.telefono} · ${p.email}`),
        el('p', 'p-ayuda', `Pagado: ${cuando(p.pagado)}${p.enviado ? ` · Enviado: ${cuando(p.enviado)}${p.seguimiento ? ` (${p.seguimiento})` : ''}` : ''}${p.devuelto && p.estado !== 'devuelto' ? ` · Devueltos ${eur(p.devuelto)}` : ''}`),
        p.estado === 'pagado' && el('div', 'p-fila', i, boton('Marcar enviado y avisar', () => hacer('enviado', { id: p.id, seguimiento: $<HTMLInputElement>('input', i).value }, `${p.id} marcado como enviado. El cliente recibe un email.`), 'btn')),
        /^pi_\w+$/.test(p.pago ?? '') && a);
    }) : [nada('Todavía no hay pedidos.')]), descarga('pedidos.csv', 'los pedidos para la gestoría'))];
}

function stock() {
  const en = (code: string) => t.tiendas.reduce((n: number, x: D) => n + (x.deposito.find((l: D) => l.code === code)?.qty ?? 0), 0);
  return [sec('Stock',
    el('p', '', 'Las gafas de tu almacén se comparten: baja el número cuando vendes en la web y cuando dejas gafas en una tienda.'),
    ...modelos().map((s) => {
      const i = campo('En tu almacén', 'u', s.unidades, { tipo: 'number' });
      const n = $<HTMLInputElement>('input', i);
      n.min = '0'; n.setAttribute('aria-label', `${s.nombre}, en tu almacén`);
      return el('div', 'p-stock', el('div', '', el('strong', '', s.nombre), el('p', 'p-ayuda', `${s.code} · en tiendas: ${en(s.code)} · total: ${s.unidades + en(s.code)}`)), i,
        boton('Guardar', () => hacer('stock', { code: s.code, unidades: n.valueAsNumber, antes: s.unidades }, `Stock de ${s.nombre} guardado.`)));
    }))];
}

const suma = (ls: D[]) => ls.reduce((n, l) => n + l.qty, 0);
function tiendas() {
  return [sec('Tiendas',
    el('p', '', 'Dejas gafas en depósito, la tienda cuenta cada 15 días y facturas solo lo vendido.'),
    boton('Añadir una tienda', () => ve('tiendas', 'nueva'), 'btn'),
    ...(t.tiendas.length ? t.tiendas.map((x: D) => {
      const rev = x.recuentos.some((r: D) => r.estado === 'enviado');
      const fac = x.recuentos.some((r: D) => r.estado === 'aceptado' && !r.factura && r.vendidas);
      const ult = x.recuentos.find((r: D) => r.estado === 'aceptado');
      const b = boton('', () => ve('tiendas', x.id), 'p-card p-tienda');
      b.append(el('span', 'p-n', x.nombre), el('span', 'p-ayuda', x.ciudad), el('span', '', `${uds(suma(x.deposito))} en depósito`),
        el('span', 'p-ayuda', ult ? `Último recuento: ${dia(ult.creado)}` : 'Sin recuentos todavía'),
        el('span', 'p-chapas', !x.activa && chapa('Inactiva'), rev && chapa('Recuento por revisar', 'on'), fac && chapa('Por facturar', 'on')));
      return b;
    }) : [nada('Todavía no hay tiendas.')]))];
}

function datosTienda(x: D | null) {
  const f = el('form', 'p-form',
    el('h3', '', 'La tienda'),
    campo('Nombre de la tienda', 'nombre', x?.nombre), campo('Dirección', 'direccion', x?.direccion), campo('Código postal', 'cp', x?.cp), campo('Ciudad', 'ciudad', x?.ciudad), campo('Horario', 'horario', x?.horario),
    el('h3', '', 'Contacto'),
    campo('Persona de contacto', 'contacto', x?.contacto), campo('Teléfono', 'telefono', x?.telefono, { tipo: 'tel' }), campo('Email', 'email', x?.email, { tipo: 'email', ayuda: 'Con este email entra la tienda en su zona privada.' }),
    el('h3', '', 'Para la factura'),
    campo('Razón social', 'razon', x?.razon), campo('NIF', 'nif', x?.nif), campo('Días para pagar', 'plazo', x?.plazo, { tipo: 'number', ayuda: 'Déjalo vacío si no lo has decidido.' }),
    casilla('Lleva recargo de equivalencia (5,2 %). Lo suelen llevar los autónomos con tienda, no las sociedades.', 'recargo', !!x?.recargo),
    el('h3', '', 'Solo para ti'),
    campo('Notas internas', 'notas', x?.notas, { lineas: true, ayuda: 'La tienda no las ve.' }),
    casilla('Tienda activa (puede entrar en su zona privada)', 'activa', x ? !!x.activa : true),
  ) as HTMLFormElement;
  const b = el('button', 'btn', x ? 'Guardar cambios' : 'Crear la tienda') as HTMLButtonElement;
  b.type = 'submit';
  f.append(b);
  f.noValidate = true;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const v: D = Object.fromEntries(new FormData(f));
    hacer('tienda-guardar', { ...v, recargo: 'recargo' in v, activa: 'activa' in v, ...(x ? { id: x.id } : {}) }, 'Datos guardados.');
  });
  return f;
}

function mover(x: D, tipo: 'entrega' | 'devolucion') {
  const vuelve = tipo === 'devolucion';
  const q = cantidades(vuelve ? x.deposito.map((l: D) => ({ ...l, ayuda: `Tiene ${l.qty}` })) : modelos().map((s) => ({ ...s, ayuda: `Tienes ${s.unidades} en tu almacén` })) as never);
  const nota = campo('Nota (opcional)', 'nota');
  return [q.nodo, nota, boton(vuelve ? 'Recoger y crear albarán' : 'Dejar gafas y crear albarán', () => hacer('entregar', { tienda: x.id, tipo, lineas: q.leer(), nota: $<HTMLInputElement>('input', nota).value }, (r) => `Albarán ${r.numero} creado.`), 'btn')];
}
const lineasCuenta = (r: D) => r.lineas.map((l: D) => `${l.vendidas} × ${l.nombre}`).join(', ') || 'No se vendió nada: no hay factura.';

function periodo(x: D, r: D) {
  const cab = (...c: (Node | false)[]) => el('header', '', el('h3', '', `Recuento del ${dia(r.creado)}`), ...c);
  if (r.estado === 'enviado') return el('article', 'p-card', cab(chapa('Por revisar', 'on')), el('p', '', `La tienda dice que ha vendido: ${lineasCuenta(r)}`),
    el('div', 'p-fila', boton('Aceptar', () => hacer('recuento-aceptar', { id: r.id }, 'Recuento aceptado.'), 'btn'), boton('Anular para que cuente otra vez', () => hacer('recuento-anular', { id: r.id }, 'Recuento anulado.'))));
  const n = campo('Número de la factura', 'n');
  return el('article', 'p-card',
    cab(!!r.factura && chapa(r.cobrado ? 'Cobrada' : 'Sin cobrar', r.cobrado ? '' : 'on'), !r.factura && !!r.vendidas && chapa('Por facturar', 'on')),
    el('p', '', lineasCuenta(r)),
    !!r.vendidas && el('p', '', 'Total: ', r.total == null ? pendiente('faltan tus precios para tiendas') : el('strong', 'num', eur(r.total))),
    !!r.factura && el('p', 'p-ayuda', `Factura ${r.factura} del ${dia(r.facturado)}${r.vence ? ` · vence el ${dia(r.vence)}` : ' · sin fecha de vencimiento'}${r.cobrado ? ` · cobrada el ${dia(r.cobrado)}` : ''}`),
    !!r.vendidas && el('div', 'p-fila',
      boton('Ver la cuenta', () => documento(`Cuenta de ${x.nombre}`, [el('p', '', `Recuento del ${dia(r.creado)}. ${x.razon} · ${x.nif}`), ...cuenta(r, !!x.recargo), el('p', 'p-ayuda', 'Esto es la cuenta para hacer la factura, no la factura.')], !PREVIA)),
      !!r.factura && boton(r.cobrado ? 'Marcar como no cobrada' : 'Marcar como cobrada', () => hacer('cobrado', { id: r.id }, 'Guardado.'))),
    !r.factura && !!r.vendidas && el('div', 'p-fila', n, boton('Guardar factura', () => hacer('facturado', { id: r.id, numero: $<HTMLInputElement>('input', n).value }, 'Factura apuntada. La tienda ya la ve.'), 'btn')));
}

function unaTienda() {
  const x = t.tiendas.find((y: D) => y.id === ficha) as D | undefined;
  const volver = boton('← Todas las tiendas', () => ve('tiendas'), 'p-volver');
  if (!x) return [volver, sec('Tienda nueva', el('p', 'p-ayuda', 'Solo el nombre es obligatorio. El resto lo puedes completar después.'), datosTienda(null))];
  const pend = x.recuentos.find((r: D) => r.estado === 'enviado');
  const q = cantidades(x.deposito.map((l: D) => ({ ...l, ayuda: `Debería haber ${l.qty} como mucho` })));
  return [volver,
    el('div', 'p-tit', el('h2', 'display', x.nombre), el('p', 'p-ayuda', [x.ciudad, x.contacto, x.telefono].filter(Boolean).join(' · '))),
    sec('Gafas en depósito', x.deposito.length ? tabla(['Modelo', 'Unidades'], x.deposito.map((l: D) => [`${l.nombre} (${l.code})`, String(l.qty)])) : nada('Ahora no tiene gafas tuyas.'),
      plegable('Dejar gafas', ...mover(x, 'entrega')),
      x.deposito.length > 0 && plegable('Recoger gafas', ...mover(x, 'devolucion')),
      x.deposito.length > 0 && !pend && plegable('Hacer el recuento tú', el('p', 'p-ayuda', 'Pon cuántas quedan de cada una. Las que faltan cuentan como vendidas.'), q.nodo, boton('Guardar recuento', () => hacer('contar', { tienda: x.id, quedan: q.leer() }, 'Recuento guardado.'), 'btn'))),
    sec('Recuentos y qué facturar', el('p', 'p-ayuda', 'La factura legal se hace en tu programa de facturación o la hace la gestoría. Aquí tienes la cuenta hecha y apuntas el número.'),
      ...(x.recuentos.length ? x.recuentos.map((r: D) => periodo(x, r)) : [nada('Todavía no hay recuentos.')])),
    sec('Albaranes', ...(x.albaranes.length ? x.albaranes.map((a: D) => el('article', 'p-card', el('header', '', el('h3', '', a.numero), chapa(a.tipo === 'entrega' ? 'Entrega' : 'Devolución'), chapa(a.confirmado ? 'Confirmado' : 'Sin confirmar', a.confirmado ? '' : 'on')), el('p', '', `${dia(a.creado)} · ${uds(suma(a.lineas))}`), boton('Ver albarán', () => albaran(a, x, !PREVIA)))) : [nada('Todavía no hay albaranes.')])),
    sec('Datos de la tienda', datosTienda(x)),
  ];
}

function precios() {
  const F: [string, string, string][] = [['air', 'AIR', '49 €'], ['zenit', 'ZENIT', '69 €'], ['alba', 'ALBA', '79 €']];
  const f = el('form', 'p-form', ...F.map(([k, n, pvp]) => campo(`${n}, precio para tiendas sin IVA (€)`, k, t.tarifas[k] == null ? '' : (t.tarifas[k] / 100).toFixed(2).replace('.', ','), { ayuda: `Precio al público: ${pvp} con IVA` }))) as HTMLFormElement;
  f.querySelectorAll('input').forEach((i) => { i.inputMode = 'decimal'; });
  const b = el('button', 'btn', 'Guardar precios') as HTMLButtonElement;
  b.type = 'submit';
  f.append(b);
  f.noValidate = true;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => {
      const s = String(x).trim();
      return [k, s === '' ? null : /^\d+([.,]\d{1,2})?$/.test(s) ? Math.round(Number(s.replace(',', '.')) * 100) : NaN];
    }));
    if (Object.values(v).some((x) => Number.isNaN(x))) { msg('Escribe los precios así: 25 o 25,50.', true); return; }
    hacer('precios', v, 'Precios guardados. Los periodos sin factura se calculan con ellos.');
  });
  return [sec('Precios para tiendas', el('p', '', 'Lo que te paga la tienda por cada gafa vendida. Los periodos ya facturados no cambian.'), f)];
}

const lista = (cual: string, filas: D[], cuerpo: (x: D) => Node[]) => (filas.length ? filas.map((x) => el('article', `p-card${x.hecho ? ' hecho' : ''}`, ...cuerpo(x), boton(x.hecho ? 'Volver a abrir' : 'Marcar como hecho', () => hacer('hecho', { tabla: cual, id: x.id }, 'Guardado.')))) : [nada('Ninguno.')]);
const TIPO: Record<string, string> = { distribuidor: 'Quiere vender GOCHIO', reposicion: 'Una tienda pide gafas', empresa: 'Empresa o club', contacto: 'Contacto' };
function mensajes() {
  return [
    sec('Devoluciones pedidas (desistimiento)', ...lista('desistimientos', d.desistimientos, (x) => [el('header', '', el('h3', '', `Pedido ${x.pedido}`)), el('p', '', x.nombre), el('p', 'p-ayuda', `${x.email} · ${cuando(x.creado)} · ${x.id}`), el('p', '', x.coincide ? 'Pedido y email coinciden.' : 'Ojo: no coincide con ningún pedido pagado. Compruébalo.')])),
    sec('Mensajes', ...lista('mensajes', d.mensajes, (x) => [el('header', '', el('h3', '', TIPO[x.tipo] ?? x.tipo)), el('p', 'p-ayuda', `${x.email} · ${cuando(x.creado)}`), el('p', 'p-pre', Object.entries(JSON.parse(x.datos)).map(([k, v]) => `${k}: ${v}`).join('\n'))])),
    sec(`Lista de novedades: ${d.novedades}`, descarga('novedades.csv', 'la lista de emails')),
  ];
}
function emails() {
  return [sec('Emails que manda la web', el('p', 'p-ayuda', 'Los últimos 40, sin contar los códigos de entrada de las tiendas.'),
    ...(d.correos.length ? d.correos.map((c: D) => plegable(c.asunto, el('p', 'p-ayuda', `Para ${c.para} · ${cuando(c.creado)} · ${c.enviado ? (PREVIA ? 'simulado, no ha salido' : 'enviado') : 'pendiente'}`), el('p', 'p-pre', c.texto))) : [nada('Ninguno todavía.')]))];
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
$('[data-salir]').addEventListener('click', async () => { await enviar('gestion/salir', {}); d = {}; t = { tiendas: [], tarifas: {} }; $('[data-vista]').replaceChildren(); entrar(false); });
const re = document.querySelector('[data-reiniciar]');
if (import.meta.env.PUBLIC_VISTA_PREVIA === '1') re?.addEventListener('click', async () => { (await import('../previa/servidor')).reiniciar(); location.reload(); });
cargar();
