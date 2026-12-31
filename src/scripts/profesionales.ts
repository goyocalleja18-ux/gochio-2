import { PREVIA, enviar, leer, parametros } from './api';
import { derivar } from './clave';
import { enEuros } from '../data/envio';
import { $, albaran, ponerFotos, boton, chapa, contador, cuenta, dia, documento, el, eur, foto, hoja, icono, lineas, pasos, pendiente, resumido, tabla, uds, campo, type D, type Hijo } from './ui';

let d: D = {};
let vista = '';
const NAV: Record<string, [string, string, string][]> = {
  deposito: [['stock', 'Mi stock', 'box'], ['pedir', 'Pedir', 'bag'], ['pedidos', 'Pedidos', 'truck'], ['facturas', 'Facturas', 'doc'], ['cuenta', 'Mi cuenta', 'user']],
  // Quien compra las gafas ya es su dueño: solo pide y ve sus facturas.
  compra: [['pedir', 'Pedir', 'bag'], ['pedidos', 'Pedidos', 'truck'], ['facturas', 'Facturas', 'doc'], ['cuenta', 'Mi cuenta', 'user']],
};
let reloj = 0;
function msg(x: string, mal = false, accion?: HTMLButtonElement) {
  const m = $('[data-msg]');
  clearTimeout(reloj);
  m.replaceChildren(...(x ? [el('span', '', x), ...(accion ? [accion] : [])] : []));
  m.dataset.state = mal ? 'error' : 'ok';
  if (x) reloj = window.setTimeout(() => m.replaceChildren(), accion ? 12000 : 6000);
}
const lmsg = (x: string, mal = false) => { const m = $('[data-login-msg]'); m.textContent = x; m.dataset.state = mal ? 'error' : 'ok'; };
const dentro = (si: boolean) => { $('[data-fuera]').hidden = si; $('[data-dentro]').hidden = !si; };
const forma = (cual: string) => { document.querySelectorAll<HTMLElement>('[data-ver]').forEach((x) => (x.hidden = x.dataset.ver !== cual)); lmsg(''); };
const h1 = (t: string) => el('h1', 'pp-h', t);
const h2 = (t: string) => el('h2', 'title', t);
const nada = (t: string) => el('p', 'p-nada', t);

async function cargar() {
  const r = await leer('tiendas/datos');
  if (r.ok) { d = r.data; ponerFotos(d.fotos); ve(NAV[d.tienda.tipo][0][0]); } else if (r.status !== 401) lmsg(r.data.error, true);
  dentro(r.ok);
  return r.ok;
}
async function hacer(ruta: string, datos: D): Promise<D | null> {
  const r = await enviar(`tiendas/${ruta}`, datos);
  if (r.status === 401) { dentro(false); lmsg(r.data.error, true); return null; }
  if (!r.ok) { msg(r.data.error, true); return null; }
  d = r.data;
  if (d.fotos) ponerFotos(d.fotos);
  return d;
}
function ve(v: string) { vista = v; msg(''); pintar(); scrollTo({ top: 0 }); }

function pintar() {
  const t = d.tienda as D;
  const caminos = t.pedidos.filter((p: D) => p.estado === 'enviado').length;
  $('[data-nombre]').textContent = t.nombre;
  $('[data-tipo]').textContent = t.tipo === 'deposito' ? 'Gafas en depósito' : 'Compra directa';
  const nav = $('[data-nav]');
  nav.dataset.n = String(NAV[t.tipo].length);
  nav.replaceChildren(...NAV[t.tipo].map(([id, nombre, ico]) => {
    const b = boton(nombre, () => ve(id), '', ico);
    if (id === vista || (id === 'stock' && vista === 'revisar')) b.setAttribute('aria-current', 'page');
    if (id === 'pedidos' && caminos) b.append(el('span', 'pp-count num', String(caminos)));
    return b;
  }));
  const V: Record<string, () => Hijo[]> = { stock, revisar, pedir, pedidos, facturas, cuenta: miCuenta };
  $('[data-zona]').replaceChildren(...V[vista]().filter((x): x is HTMLElement => !!x));
}

const llegadas = () => (d.tienda.pedidos as D[]).filter((p) => p.estado === 'enviado').map((p) => el('div', 'card toca',
  el('div', 'card-h', el('h2', '', '¿Te ha llegado este envío?')), el('p', '', resumido(p.lineas)),
  boton('Ya lo he recibido', async () => { if (await hacer('recibido', { id: p.id })) { pintar(); msg(d.tienda.tipo === 'deposito' ? `Listo. ${uds(p.uds)} más en tu stock.` : 'Listo. Pedido recibido.'); } }, 'btn btn-xl', 'check')));

// ---------- Mi stock ----------
const espera = () => (d.tienda.revisiones as D[]).some((r) => r.estado === 'dudas');
const toca = () => d.tienda.revisar && d.tienda.revisar * 1000 <= Date.now();
function stock(): Hijo[] {
  const t = d.tienda as D;
  const total = t.deposito.reduce((n: number, l: D) => n + l.qty, 0);
  const revisable = t.revisar && !espera();
  return [
    h1('Mi stock'), ...llegadas(),
    toca() && revisable && el('div', 'card toca', el('div', 'card-h', el('h2', '', 'Toca revisar tus gafas')), el('p', '', 'Han pasado 15 días. Mira si tienes las que pone aquí. Es un minuto.'), boton('Revisar ahora', () => ve('revisar'), 'btn btn-xl', 'check')),
    el('div', 'kpis',
      el('div', 'kpi xl', el('strong', 'num', String(total)), total === 1 ? 'gafa en tu tienda' : 'gafas en tu tienda'),
      el('div', 'kpi', el('strong', 'num', String(t.vendidas.uds)), 'vendidas desde la última revisión'),
      t.revisar && !toca() ? el('div', 'kpi', el('strong', '', new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(t.revisar * 1000)), 'próxima revisión') : null),
    espera() && el('p', 'p-ayuda', 'Estamos mirando las gafas que faltaban en tu última revisión.'),
    t.deposito.length ? el('p', '', 'Cuando vendas una, púlsalo aquí:') : nada('Ahora no tienes gafas. Pide las que quieras en «Pedir».'),
    el('div', 'stock', ...t.deposito.map((l: D) => el('article', 's-card', foto(l.code), el('div', 's-nombre', l.nombre), el('div', 's-n num', String(l.qty)), boton('He vendido 1', () => vendida(l), 'btn')))),
    !toca() && revisable && boton('Hacer la revisión antes de tiempo', () => ve('revisar'), 'p-volver'),
  ];
}
let vendiendo = false;
async function vendida(l: D) {
  if (vendiendo) return;
  vendiendo = true;
  const r = await hacer('vendida', { code: l.code });
  vendiendo = false;
  if (!r) return;
  pintar();
  msg(`Apuntada: 1 ${l.nombre}.`, false, boton('Deshacer', async () => { if (await hacer('deshacer', { id: r.venta })) { pintar(); msg('Hecho, no cuenta como vendida.'); } }, ''));
}

/** Revisión: viene rellena con lo que debería haber. Si todo está bien, es un solo toque. */
function revisar(): Hijo[] {
  const t = d.tienda as D;
  const motivos: Record<string, string> = {};
  const filas = t.deposito.map((l: D) => {
    const falta = el('div', 'ot-falta');
    falta.hidden = true;
    const mira = () => {
      const n = l.qty - c.leer();
      falta.hidden = n === 0;
      if (n > 0) {
        falta.replaceChildren(el('strong', '', n === 1 ? 'Falta 1. ¿Qué ha pasado?' : `Faltan ${n}. ¿Qué ha pasado?`), el('div', 'opc', ...[['vendidas', n === 1 ? 'La he vendido' : 'Las he vendido'], ['nose', 'No lo sé']].map(([v, x]) => {
          const i = document.createElement('input');
          Object.assign(i, { type: 'radio', name: `m-${l.code}`, checked: motivos[l.code] === v });
          i.addEventListener('change', () => { motivos[l.code] = v; });
          return el('label', '', i, x);
        })));
      } else if (n < 0) falta.replaceChildren(el('span', '', `Tienes ${-n} de más. Si apuntaste alguna venta que al final no fue, se corrige sola.`));
      b.lastChild!.textContent = filas.some((f: { l: D; c: { leer: () => number } }) => f.c.leer() !== f.l.qty) ? 'Enviar revisión' : 'Todo cuadra, enviar';
    };
    const c = contador(l.nombre, l.qty, () => mira());
    return { l, c, nodo: el('div', 'ot-row', foto(l.code), el('div', 'ot-m', el('strong', '', l.nombre), el('small', '', `Deberías tener ${l.qty}`)), c.nodo, falta) };
  });
  const b = boton('Todo cuadra, enviar', async () => {
    const antes = t.vendidas.uds;
    const num = (f: (x: { l: D; c: { leer: () => number } }) => number) => Object.fromEntries(filas.map((x: { l: D; c: { leer: () => number } }) => [x.l.code, f(x)]));
    b.disabled = true;
    const r = await hacer('revisar', { debe: num((x) => x.l.qty), hay: num((x) => x.c.leer()), motivos });
    b.disabled = false;
    if (!r) return;
    const u = r.tienda.revisiones[0];
    vista = 'stock';
    pintar();
    $('[data-zona]').prepend(el('div', 'card toca', el('div', 'card-h', el('h2', '', 'Revisión enviada')), el('p', '', r.dudas ? 'Hemos avisado a GOCHIO de las gafas que faltan. Te diremos algo.' : u.uds ? `Has vendido ${uds(u.uds)} en este periodo${antes === u.uds ? '' : ' en total'}. Te llegará la factura.` : 'No has vendido ninguna en este periodo: no hay factura.')));
    scrollTo({ top: 0 });
  }, 'btn btn-xl', 'check');
  return [boton('← Volver a mi stock', () => ve('stock'), 'p-volver'), h1('Revisión'), el('p', '', 'Cuenta tus gafas. Si coinciden con estos números, envíalo. Si no, cambia el número.'),
    filas.length > 0 && el('div', 'order-t', ...filas.map((f: { nodo: Node }) => f.nodo)), !filas.length && el('p', '', `Has vendido todas: ${resumido(t.vendidas.lineas)}.`),
    !!t.vendidas.uds && filas.length > 0 && el('p', 'p-ayuda', `Ya están descontadas las que apuntaste como vendidas: ${resumido(t.vendidas.lineas)}.`), b];
}

// ---------- Pedir ----------
function pedir(): Hijo[] {
  const t = d.tienda as D;
  const compra = t.tipo === 'compra';
  const nota = campo('Nota para GOCHIO (opcional)', 'nota');
  const h = hoja({
    productos: d.productos.map((p: D) => ({ ...p, max: p.hay, precio: t.precios[p.code], ayuda: `${compra ? (t.precios[p.code] == null ? 'Tu precio: pendiente' : `${eur(t.precios[p.code])} + IVA`) : `PVP ${enEuros(p.pvp)}`}${p.hay === 0 ? ' · Agotada' : p.hay < 10 ? ` · Quedan ${p.hay}` : ''}` })),
    importes: compra, recargo: !!t.recargo,
    extra: [compra ? el('p', 'p-ayuda', 'Al confirmar compras estas gafas. Te enviamos la factura con ellas.') : el('p', 'p-ayuda', 'Van en depósito: solo pagas las que vendas.'), el('p', 'p-ayuda', 'Se envían a: ', [t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ') || pendiente('tu dirección')), nota],
    botones: [() => boton('Confirmar pedido', async () => {
      const b = h.nodo.querySelector<HTMLButtonElement>('.order-sum .btn')!;
      b.disabled = true;
      const r = await hacer('pedir', { lineas: h.leer(), nota: $<HTMLInputElement>('input', nota).value });
      b.disabled = false;
      if (r) { ve('pedidos'); msg('Pedido hecho. Te avisamos por email cuando salga.'); }
    }, 'btn btn-xl', 'check')],
  });
  return [h1('Pedir gafas'), el('p', '', 'Pon cuántas quieres de cada una y confirma.'), h.nodo];
}

// ---------- Pedidos, facturas y cuenta ----------
function pedidos(): Hijo[] {
  const t = d.tienda as D;
  return [h1('Pedidos'), ...llegadas(), ...(t.pedidos.length ? t.pedidos.map((p: D) => el('article', 'card',
    el('div', 'card-h', el('h2', '', p.clase === 'devolucion' ? 'Recogidas por GOCHIO' : p.por === 'gochio' ? 'Envío de GOCHIO' : 'Pedido'), p.estado === 'anulado' && chapa('Anulado'), el('span', 'p-ayuda', `${dia(p.creado)} · ${p.id}`)),
    p.clase === 'pedido' && p.estado !== 'anulado' && pasos(p), lineas(p.lineas),
    p.seguimiento && el('p', 'p-ayuda', `Seguimiento: ${p.seguimiento}`),
    p.albaran && boton('Ver albarán', () => albaran(p, t, !PREVIA), 'btn btn-ghost', 'doc'))) : [nada('Todavía no has hecho ningún pedido.')])];
}
function facturas(): Hijo[] {
  const t = d.tienda as D;
  const docs: D[] = [
    ...t.pedidos.filter((p: D) => p.tipo === 'compra' && p.clase === 'pedido' && p.estado !== 'anulado').map((p: D) => ({ ...p, de: `Pedido ${p.id}` })),
    ...t.revisiones.map((r: D) => ({ ...r, de: `Vendidas hasta el ${dia(r.creado)}` })),
  ].sort((a, b) => b.creado - a.creado);
  return [h1('Facturas'), t.tipo === 'deposito' && el('p', '', 'Solo pagas lo que vendes. Después de cada revisión te hacemos una factura.'),
    ...(docs.length ? docs.map((x) => el('article', 'card',
      el('div', 'card-h', el('h2', '', x.factura ? `Factura ${x.factura}` : x.de), x.factura ? chapa(x.cobrado ? 'Pagada' : 'Por pagar', x.cobrado ? 'ok' : 'warn') : x.estado === 'dudas' ? chapa('En revisión', 'info') : x.uds ? chapa('Factura en camino', 'info') : chapa('Sin ventas'), !!x.total && el('span', 'der num', eur(x.total))),
      el('p', '', x.uds ? resumido(x.lineas) : 'No vendiste ninguna: no hay factura.'),
      x.factura && el('p', 'p-ayuda', `${x.de} · Factura del ${dia(x.facturado)}${x.vence && !x.cobrado ? ` · Páguala antes del ${dia(x.vence)}` : ''}`),
      !!x.uds && el('div', 'p-fila', x.pdf ? bajar(x.id) : null, boton('Ver detalle', () => documento('Detalle', [el('p', '', `${t.nombre} · ${x.de}`), ...cuenta(x), el('p', 'p-ayuda', 'Este detalle no es una factura.')], !PREVIA))))) : [nada('Todavía no tienes facturas.')])];
}
function bajar(ref: string) {
  if (PREVIA) return el('span', 'p-ayuda', 'En la web publicada, aquí descarga su factura en PDF.');
  const a = el('a', 'btn', icono('download'), 'Descargar factura') as HTMLAnchorElement;
  a.href = `/api/tiendas/factura?ref=${ref}`;
  return a;
}
function miCuenta(): Hijo[] {
  const t = d.tienda as D;
  const b = boton('Cambiar mi contraseña', async () => { b.disabled = true; const r = await enviar('tiendas/olvidada', { email: t.email }); b.disabled = false; msg(r.ok ? `Te hemos mandado un enlace a ${t.email}.` : r.data.error, !r.ok); }, 'btn btn-ghost', 'lock');
  return [h1('Mi cuenta'),
    el('div', 'card', el('div', 'card-h', el('h2', '', t.tipo === 'deposito' ? 'Trabajas en depósito' : 'Compras directamente')), el('p', '', t.tipo === 'deposito' ? 'Las gafas son de GOCHIO hasta que las vendes. Cada 15 días revisas tu stock y pagas solo lo vendido.' : 'Compras las gafas al hacer el pedido y te llega la factura.')),
    h2('Tus precios'), el('div', 'card', tabla(['Modelo', 'PVP', 'Pagas, sin IVA'], d.productos.map((p: D) => [p.nombre, eur(p.pvp), t.precios[p.code] == null ? pendiente('por confirmar') : eur(t.precios[p.code])]))),
    h2('Tus datos'), el('div', 'card', el('dl', 'p-datos', ...([['Nombre o razón social', t.razon], ['DNI o NIF', t.nif], ['Dirección', [t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')], ['Contacto', t.contacto], ['Teléfono', t.telefono], ['Email para entrar', t.email]] as [string, string][]).map(([a, x]) => el('div', '', el('dt', '', a), el('dd', '', x || '—')))), el('p', 'p-ayuda', '¿Algo no está bien? Escríbenos y lo cambiamos.')), b];
}

// ---------- Entrar ----------
const email = $<HTMLInputElement>('#l-email');
const clave = $<HTMLInputElement>('#l-pass');
const conBoton = (sel: string, f: () => Promise<void>) => $<HTMLFormElement>(sel).addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $<HTMLButtonElement>(`${sel} [type=submit]`);
  if (b.disabled) return;
  b.disabled = true;
  try { await f(); } catch { lmsg('Algo ha fallado en este navegador. Prueba otra vez.', true); } finally { b.disabled = false; }
});
async function entrar() {
  if (!email.checkValidity() || !clave.value) return lmsg('Escribe tu email y tu contraseña.', true);
  lmsg('Entrando…');
  const r = await enviar('tiendas/entrar', { email: email.value, clave: await derivar(email.value, clave.value) });
  if (!r.ok) return lmsg(r.data.error, true);
  if (!PREVIA) clave.value = '';
  lmsg('');
  await cargar();
}
conBoton('[data-entrar]', entrar);
conBoton('[data-olvidada]', async () => {
  const i = $<HTMLInputElement>('#o-email');
  if (!i.checkValidity()) return lmsg('Revisa el email.', true);
  const r = await enviar('tiendas/olvidada', { email: i.value });
  lmsg(r.ok ? `Si ${i.value} es de una tienda GOCHIO, te llega un enlace en un minuto.${PREVIA ? ' (En esta vista previa no sale ningún email de verdad.)' : ''}` : r.data.error, !r.ok);
});
document.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', () => forma(b.dataset.a!)));
$('[data-mostrar]').addEventListener('change', (e) => { $<HTMLInputElement>('#n-pass').type = (e.target as HTMLInputElement).checked ? 'text' : 'password'; });
$('[data-salir]').addEventListener('click', async () => { await enviar('tiendas/salir', {}); d = {}; $('[data-zona]').replaceChildren(); msg(''); dentro(false); forma('entrar'); scrollTo({ top: 0 }); });

/** Viene del enlace de invitación: pone su contraseña y entra. */
async function invitacion(llave: string) {
  const r = await enviar('tiendas/invitacion', { llave });
  if (!r.ok) { forma('entrar'); return lmsg(r.data.error, true); }
  $('[data-inv-nombre]').textContent = r.data.nombre;
  $('[data-inv-email]').textContent = r.data.email;
  $<HTMLInputElement>('[data-inv-user]').value = r.data.email;
  forma('poner');
  conBoton('[data-poner]', async () => {
    const n = $<HTMLInputElement>('#n-pass');
    if (n.value.length < 10) return lmsg('Tiene que tener 10 caracteres o más. Una frase corta sirve.', true);
    lmsg('Guardando…');
    const x = await enviar('tiendas/poner-clave', { llave, clave: await derivar(r.data.email, n.value) });
    if (!x.ok) return lmsg(x.data.error, true);
    n.value = '';
    lmsg('');
    await cargar();
  });
}
const llave = parametros().get('llave');
// La llave no se queda en la barra de direcciones ni en el historial.
if (llave) { if (PREVIA) { try { sessionStorage.removeItem('previa-datos'); } catch { /* nada */ } } else history.replaceState(null, '', location.pathname); }
if (llave) invitacion(llave); else cargar();

if (import.meta.env.PUBLIC_VISTA_PREVIA === '1') import('../previa/servidor').then(async (m) => {
  const ts = await m.tiendasDeEjemplo();
  email.value = ts[0]?.email ?? '';
  clave.value = m.CLAVE_EJEMPLO;
  $('[data-ejemplos]').replaceChildren(...[ts.find((t) => t.tipo === 'deposito'), ts.find((t) => t.tipo === 'compra')].filter((t) => !!t).map((t): Node => boton(t!.tipo === 'deposito' ? 'Tienda en depósito' : 'Tienda que compra', () => { email.value = t!.email; clave.value = m.CLAVE_EJEMPLO; entrar(); })));
});
