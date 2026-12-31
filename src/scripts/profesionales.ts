import { PREVIA, enviar, leer, parametros } from './api';
import { derivar } from './clave';
import { enEuros } from '../data/envio';
import { $, albaran, cuentaPdf, ponerFotos, ponerMarca, verFactura, boton, chapa, contador, cuenta, dia, documento, el, eur, foto, hoja, icono, lineas, pasos, pendiente, resumido, tabla, uds, campo, type D, type Hijo } from './ui';

let d: D = {};
let vista = '';
const NAV: Record<string, [string, string, string][]> = {
  deposito: [['stock', 'Mi stock', 'box'], ['pedir', 'Pedir', 'bag'], ['pedidos', 'Pedidos', 'truck'], ['facturas', 'Facturas', 'doc'], ['cuenta', 'Mi cuenta', 'user']],
  // Quien compra las gafas ya es su dueño: solo pide y ve sus facturas.
  compra: [['pedir', 'Pedir', 'bag'], ['pedidos', 'Pedidos', 'truck'], ['facturas', 'Facturas', 'doc'], ['cuenta', 'Mi cuenta', 'user']],
};
/** Tiene o puede tener gafas en depósito: ve su stock y la revisión. Si no, solo pide y paga. */
const conDep = () => { const t = d.tienda as D; return t.tipo === 'deposito' || t.deposito.length > 0 || t.vendidas.uds > 0 || t.pedidos.some((p: D) => p.tipo === 'deposito' && p.estado === 'enviado') || d.productos.some((p: D) => t.modos[p.code] === 'deposito'); };
const nav = () => NAV[conDep() ? 'deposito' : 'compra'];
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
let quiereRevisar = false; // viene del email de los 15 días
const h1 = (t: string) => el('h1', 'pp-h', t);
const h2 = (t: string) => el('h2', 'title', t);
const nada = (t: string) => el('p', 'p-nada', t);

async function cargar() {
  const r = await leer('tiendas/datos');
  if (r.ok) { d = r.data; ponerFotos(d.fotos); ponerMarca(d.casa, d.logoOtra); ve(quiereRevisar && (d.tienda.deposito.length || d.tienda.vendidas.uds) ? 'revisar' : nav()[0][0]); quiereRevisar = false; } else if (r.status !== 401) lmsg(r.data.error, true);
  dentro(r.ok);
  return r.ok;
}
async function hacer(ruta: string, datos: D): Promise<D | null> {
  const r = await enviar(`tiendas/${ruta}`, datos);
  if (r.status === 401) { dentro(false); lmsg(r.data.error, true); return null; }
  if (!r.ok) { msg(r.data.error, true); return null; }
  d = r.data;
  if (d.fotos) { ponerFotos(d.fotos); ponerMarca(d.casa, d.logoOtra); }
  return d;
}
function ve(v: string) { vista = v; msg(''); pintar(); scrollTo({ top: 0 }); }

function pintar() {
  const t = d.tienda as D;
  const caminos = t.pedidos.filter((p: D) => p.estado === 'enviado').length;
  $('[data-nombre]').textContent = t.nombre;
  $('[data-tipo]').textContent = t.tipo === 'deposito' ? 'Gafas en depósito' : conDep() ? 'Depósito y compra' : 'Compra directa';
  const barra = $('[data-nav]');
  barra.dataset.n = String(nav().length);
  barra.replaceChildren(...nav().map(([id, nombre, ico]) => {
    const b = boton(nombre, () => ve(id), '', ico);
    if (id === vista || (id === 'stock' && vista === 'revisar')) b.setAttribute('aria-current', 'page');
    if (id === 'pedidos' && caminos) b.append(el('span', 'pp-count num', String(caminos)));
    return b;
  }));
  const V: Record<string, () => Hijo[]> = { stock, revisar, pedir, pedidos, facturas, cuenta: miCuenta, clave: ponerClave };
  $('[data-zona]').replaceChildren(...[!t.conClave && vista !== 'clave' && sinClave(), ...V[vista]()].filter((x): x is HTMLElement => !!x));
}

const llegadas = () => (d.tienda.pedidos as D[]).filter((p) => p.estado === 'enviado').map((p) => el('div', 'card toca',
  el('div', 'card-h', el('h2', '', '¿Te ha llegado este envío?')), el('p', '', resumido(p.lineas)),
  boton('Ya lo he recibido', async () => { if (await hacer('recibido', { id: p.id })) { pintar(); msg(p.tipo === 'deposito' ? `Listo. ${uds(p.uds)} más en tu stock.` : 'Listo. Pedido recibido.'); } }, 'btn btn-xl', 'check')));

// ---------- Mi stock ----------
const espera = () => (d.tienda.revisiones as D[]).some((r) => r.estado === 'dudas');
const toca = () => d.tienda.revisar && d.tienda.revisar * 1000 <= Date.now();
function stock(): Hijo[] {
  const t = d.tienda as D;
  const total = t.deposito.reduce((n: number, l: D) => n + l.qty, 0);
  const revisable = t.revisar && !espera();
  return [
    h1('Mi stock'), ...llegadas(),
    toca() && revisable && el('div', 'card toca', el('div', 'card-h', el('h2', '', 'Toca revisar tus gafas')), el('p', '', 'Han pasado 15 días. Cuenta las que te quedan y lo vendido sale solo. Es un minuto.'), boton('Contar mis gafas', () => ve('revisar'), 'btn btn-xl', 'check')),
    el('div', 'kpis',
      el('div', 'kpi xl', el('strong', 'num', String(total)), total === 1 ? 'gafa en tu tienda' : 'gafas en tu tienda'),
      el('div', 'kpi', el('strong', 'num', String(t.vendidas.uds)), 'vendidas desde la última revisión'),
      t.revisar && !toca() ? el('div', 'kpi', el('strong', '', new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(t.revisar * 1000)), 'próxima revisión') : null),
    espera() && el('p', 'p-ayuda', 'Estamos mirando las gafas que faltaban en tu última revisión.'),
    t.deposito.length ? el('p', '', 'Si quieres, apunta cada venta al momento. Si no, sale sola cuando cuentes tus gafas.') : nada('Ahora no tienes gafas. Pide las que quieras en «Pedir».'),
    el('div', 'stock', ...t.deposito.map((l: D) => el('article', 's-card', foto(l.code), el('div', 's-nombre', l.nombre), el('div', 's-n num', String(l.qty)), boton('He vendido 1', () => vendida(l), 'btn')))),
    !toca() && revisable && boton('Contar mis gafas antes de tiempo', () => ve('revisar'), 'p-volver'),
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

/** Revisión: la tienda solo cuenta lo que le queda. Lo que falta se da por vendido, salvo lo que ponga aparte. */
const MOTIVOS: [string, string][] = [['rota', 'Está rota'], ['perdida', 'Perdida o robada'], ['devuelta', 'Devuelta a GOCHIO'], ['nose', 'No lo sé']];
interface Fila { l: D; c: { nodo: HTMLElement; leer: () => number }; aparte: { n: number; motivo: string }; nodo: HTMLElement }
function revisar(): Hijo[] {
  const t = d.tienda as D;
  const ya = (code: string): number => t.vendidas.lineas.find((v: D) => v.code === code)?.qty ?? 0;
  // Las compradas ya son suyas: aquí solo se cuentan las de depósito.
  const compradas = (code: string): number => t.pedidos.filter((p: D) => p.tipo === 'compra' && p.recibido).flatMap((p: D) => p.lineas).filter((x: D) => x.code === code).reduce((n: number, x: D) => n + x.qty, 0);
  const falta = (f: Fila) => f.l.qty - f.c.leer();
  const filas: Fila[] = t.deposito.map((l: D) => {
    const caja = el('div', 'ot-falta');
    caja.hidden = true;
    const f = { l, aparte: { n: 0, motivo: '' } } as Fila;
    const pinta = () => {
      const n = falta(f);
      f.aparte.n = Math.min(f.aparte.n, Math.max(0, n));
      caja.hidden = n === 0;
      const titulo = el('strong', '');
      const cuenta = () => { const v = n - f.aparte.n; titulo.textContent = [v > 0 && (v === 1 ? '1 vendida' : `${v} vendidas`), f.aparte.n > 0 && `${f.aparte.n} sin vender`].filter(Boolean).join(' · '); resumen(); };
      if (n < 0) { caja.replaceChildren(el('span', '', ya(l.code) >= -n ? `Tienes ${-n} de más: la${n === -1 ? '' : 's'} quitamos de las que apuntaste como vendidas.` : `Tienes ${-n} de más de las que constan. Cuéntalas otra vez y, si es así, escríbenos.`)); resumen(); return; }
      if (!f.aparte.n) caja.replaceChildren(titulo, boton(n === 1 ? 'No la he vendido' : 'Alguna no la he vendido', () => { f.aparte.n = 1; pinta(); }, 'ot-no'));
      else {
        const cuantas = contador(`${l.nombre} sin vender`, f.aparte.n, () => { f.aparte.n = Math.min(n, cuantas.leer()); if (f.aparte.n) cuenta(); else pinta(); }, n);
        caja.replaceChildren(titulo, ...(n > 1 ? [el('div', 'ot-cuantas', el('span', '', '¿Cuántas no se han vendido?'), cuantas.nodo)] : []),
          el('span', '', '¿Qué ha pasado?'), el('div', 'opc', ...MOTIVOS.map(([v, x]) => {
            const i = document.createElement('input');
            Object.assign(i, { type: 'radio', name: `m-${l.code}`, checked: f.aparte.motivo === v });
            i.addEventListener('change', () => { f.aparte.motivo = v; });
            return el('label', '', i, x);
          })), boton(n === 1 ? 'Al final sí la he vendido' : 'Al final las he vendido todas', () => { f.aparte = { n: 0, motivo: '' }; pinta(); }, 'ot-no'));
      }
      cuenta();
    };
    f.c = contador(l.nombre, l.qty, () => pinta());
    const apuntadas = ya(l.code);
    f.nodo = el('div', 'ot-row', foto(l.code), el('div', 'ot-m', el('strong', '', l.nombre), el('small', '', `Deberías tener ${l.qty}`), apuntadas > 0 && el('small', '', `Ya sin ${apuntadas === 1 ? 'la que apuntaste' : `las ${apuntadas} que apuntaste`}`)), compradas(l.code) > 0 && el('small', 'ot-aparte', `Sin contar las ${compradas(l.code)} que le has comprado a GOCHIO.`), f.c.nodo, caja);
    return f;
  });
  const cuentas = el('div', 'rev-sum');
  const b = boton('Confirmar', async () => {
    const mal = filas.find((f) => f.aparte.n && !f.aparte.motivo);
    if (mal) { msg(`Di qué ha pasado con ${mal.l.nombre}.`, true); mal.nodo.scrollIntoView({ block: 'center' }); return; }
    const num = (f: (x: Fila) => number) => Object.fromEntries(filas.map((x) => [x.l.code, f(x)]));
    b.disabled = true;
    const r = await hacer('revisar', { debe: num((x) => x.l.qty), hay: num((x) => x.c.leer()), aparte: Object.fromEntries(filas.filter((f) => f.aparte.n).map((f) => [f.l.code, f.aparte])) });
    b.disabled = false;
    if (!r) return;
    // Si hay gafas de dos empresas salen dos cuentas del mismo momento.
    const nuevas = (r.tienda.revisiones as D[]).filter((x) => x.creado === r.tienda.revisiones[0].creado);
    const u = { uds: nuevas.reduce((n, x) => n + x.uds, 0) };
    vista = 'stock';
    pintar();
    $('[data-zona]').prepend(el('div', 'card toca', el('div', 'card-h', el('h2', '', 'Revisión enviada')), el('p', '', `${u.uds ? `Has vendido ${uds(u.uds)}. Te llegará la factura.` : 'No has vendido ninguna: no hay factura.'}${r.dudas ? ' GOCHIO mirará las que no se han vendido y te dirá algo.' : ''}`)));
    scrollTo({ top: 0 });
  }, 'btn btn-xl', 'check');
  // Todo lo vendido en el periodo: lo que ya apuntó y lo que sale de contar. El importe definitivo lo calcula el servidor.
  function resumen() {
    const v: Record<string, D> = Object.fromEntries(t.vendidas.lineas.map((l: D) => [l.code, { ...l }]));
    for (const f of filas) { const n = falta(f) - f.aparte.n; if (n) v[f.l.code] = { code: f.l.code, nombre: f.l.nombre, qty: (v[f.l.code]?.qty ?? 0) + n }; }
    const ls = Object.values(v).filter((l) => l.qty > 0);
    const n = ls.reduce((s, l) => s + l.qty, 0);
    const aparte = filas.reduce((s, f) => s + f.aparte.n, 0);
    const base = ls.reduce((s, l) => s + l.qty * (t.preciosDep[l.code] ?? 0), 0);
    const total = ls.every((l) => t.preciosDep[l.code] != null) ? base + Math.round(base * 0.21) + (t.recargo ? Math.round(base * 0.052) : 0) : null;
    cuentas.replaceChildren(...[el('h2', 'title', n ? `Has vendido ${uds(n)}` : 'No has vendido ninguna'), n > 0 && el('p', '', resumido(ls)),
      n > 0 && total != null && el('p', 'rev-total', 'Pagarás ', el('strong', 'num', eur(total)), ' con IVA'),
      aparte > 0 && el('p', 'p-ayuda', `${uds(aparte)} sin vender: no se ${aparte === 1 ? 'cuenta' : 'cuentan'} como venta. GOCHIO lo mira contigo.`)].filter((x): x is HTMLElement => !!x));
    b.lastChild!.textContent = n ? `Confirmar: ${n} vendida${n === 1 ? '' : 's'}` : aparte ? 'Confirmar' : 'Confirmar: las tengo todas';
  }
  resumen();
  return [boton('← Volver a mi stock', () => ve('stock'), 'p-volver'), h1('Cuenta tus gafas'),
    filas.length > 0 && el('p', '', 'Pon cuántas te quedan de cada una. Las que faltan se apuntan solas como vendidas.'),
    filas.length > 0 && el('div', 'order-t', ...filas.map((f) => f.nodo)), el('div', 'card', cuentas, b)];
}

// ---------- Pedir ----------
function pedir(): Hijo[] {
  const t = d.tienda as D;
  const compro = (code: string) => t.modos[code] === 'compra';
  const compra = d.productos.some((p: D) => compro(p.code));
  const deja = d.productos.some((p: D) => !compro(p.code));
  const nota = campo('Nota para GOCHIO (opcional)', 'nota');
  const h = hoja({
    productos: d.productos.map((p: D) => ({ ...p, max: p.hay, precio: compro(p.code) ? t.precios[p.code] : 0, ayuda: `${compro(p.code) ? (t.precios[p.code] == null ? 'Tu precio: pendiente' : `${eur(t.precios[p.code])} + IVA`) : `En depósito · PVP ${enEuros(p.pvp)}`}${p.hay === 0 ? ' · Agotada' : p.hay < 10 ? ` · Quedan ${p.hay}` : ''}` })),
    importes: compra, recargo: !!t.recargo,
    extra: [compra ? el('p', 'p-ayuda', `Al confirmar compras estas gafas. Te enviamos la factura con ellas.${deja ? ' Las que ponen «En depósito» las pagas solo si las vendes, y no suman en el total.' : ''}`) : el('p', 'p-ayuda', 'Van en depósito: solo pagas las que vendas.'), el('p', 'p-ayuda', 'Se envían a: ', [t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ') || pendiente('tu dirección')), nota],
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
    el('div', 'card-h', el('h2', '', p.clase === 'devolucion' ? 'Recogidas por GOCHIO' : !p.enviado && p.estado === 'recibido' ? 'Gafas que ya tenías' : p.por === 'gochio' ? 'Envío de GOCHIO' : 'Pedido'), p.clase === 'pedido' && chapa(p.tipo === 'compra' ? 'Comprado' : 'En depósito', 'info'), p.estado === 'anulado' && chapa('Anulado'), el('span', 'p-ayuda', `${dia(p.creado)} · ${p.id}`)),
    p.clase === 'pedido' && p.estado !== 'anulado' && !(!p.enviado && p.recibido) && pasos(p), lineas(p.lineas),
    p.seguimiento && el('p', 'p-ayuda', `Seguimiento: ${p.seguimiento}`),
    p.albaran && boton('Ver albarán', () => albaran(p, t, !PREVIA), 'btn btn-ghost', 'doc'))) : [nada('Todavía no has hecho ningún pedido.')])];
}
function facturas(): Hijo[] {
  const t = d.tienda as D;
  const docs: D[] = [
    ...t.pedidos.filter((p: D) => p.tipo === 'compra' && p.clase === 'pedido' && p.estado !== 'anulado').map((p: D) => ({ ...p, de: `Pedido ${p.id}` })),
    ...t.revisiones.map((r: D) => ({ ...r, de: `Vendidas hasta el ${dia(r.creado)}` })),
  ].sort((a, b) => b.creado - a.creado);
  return [h1('Facturas'), conDep() && el('p', '', 'De las gafas en depósito solo pagas lo que vendes: después de cada revisión te hacemos una factura.'),
    ...(docs.length ? docs.map((x) => el('article', 'card',
      el('div', 'card-h', el('h2', '', x.factura ? `Factura ${x.factura}` : x.de), x.factura ? chapa(x.cobrado ? 'Pagada' : 'Por pagar', x.cobrado ? 'ok' : 'warn') : x.estado === 'dudas' ? chapa('En revisión', 'info') : x.uds ? chapa('Factura en camino', 'info') : chapa('Sin ventas'), !!x.total && el('span', 'der num', eur(x.total))),
      el('p', '', x.uds ? resumido(x.lineas) : 'No vendiste ninguna: no hay factura.'),
      x.factura && el('p', 'p-ayuda', `${x.de} · Factura del ${dia(x.facturado)}${x.vence && !x.cobrado ? ` · Páguala antes del ${dia(x.vence)}` : ''}`),
      !!x.uds && el('div', 'p-fila', x.pdf ? bajar(x.id) : null, x.emitida ? boton('Ver factura', () => verFactura(x.emitida, !PREVIA), 'btn', 'doc') : boton('Ver detalle', () => documento('Detalle', [el('p', '', `${t.nombre} · ${x.de}`), ...cuenta(x), el('p', 'p-ayuda', 'Este detalle no es una factura.')], cuentaPdf(x, t), !PREVIA, x.emisor))))) : [nada('Todavía no tienes facturas.')])];
}
function bajar(ref: string) {
  if (PREVIA) return el('span', 'p-ayuda', 'En la web publicada, aquí descarga su factura en PDF.');
  const a = el('a', 'btn', icono('download'), 'Descargar factura') as HTMLAnchorElement;
  a.href = `/api/tiendas/factura?ref=${ref}`;
  return a;
}
/** Entró con el enlace y todavía no tiene contraseña. */
const sinClave = () => el('div', 'card toca', el('div', 'card-h', el('h2', '', 'Te falta poner tu contraseña')), el('p', '', 'Sin ella solo puedes entrar en este navegador. Se tarda un minuto.'), boton('Crear mi contraseña', () => ve('clave'), 'btn', 'lock'));
function ponerClave(): Hijo[] {
  const t = d.tienda as D;
  const c = campo('Tu contraseña (10 caracteres o más)', 'clave', '', { tipo: 'password' });
  const i = $<HTMLInputElement>('input', c);
  i.autocomplete = 'new-password';
  const u = Object.assign(document.createElement('input'), { type: 'email', autocomplete: 'username', value: t.email, hidden: true });
  const f = el('form', 'p-form') as HTMLFormElement;
  const b = el('button', 'btn', 'Guardar contraseña') as HTMLButtonElement;
  b.type = 'submit';
  f.noValidate = true;
  f.append(u, c, b);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (b.disabled) return;
    if (i.value.length < 10) return msg('Tiene que tener 10 caracteres o más. Una frase corta sirve.', true);
    b.disabled = true;
    try {
      const r = await enviar('tiendas/mi-clave', { clave: await derivar(t.email, i.value) });
      if (!r.ok) return msg(r.data.error, true);
      i.value = '';
      if (await cargar()) msg('Guardada. La próxima vez entra con tu email y tu contraseña.');
    } catch { msg('Algo ha fallado en este navegador. Prueba otra vez.', true); } finally { b.disabled = false; }
  });
  return [h1('Tu contraseña'), el('p', '', 'Entrarás siempre con ella y con ', el('strong', '', t.email), '.'), el('div', 'card', f)];
}
function miCuenta(): Hijo[] {
  const t = d.tienda as D;
  const b = boton('Cambiar mi contraseña', async () => { b.disabled = true; const r = await enviar('tiendas/olvidada', { email: t.email }); b.disabled = false; msg(r.ok ? `Te hemos mandado un enlace a ${t.email}.` : r.data.error, !r.ok); }, 'btn btn-ghost', 'lock');
  return [h1('Mi cuenta'),
    el('div', 'card', el('div', 'card-h', el('h2', '', t.tipo === 'deposito' ? 'Tu próximo pedido va en depósito' : 'Tus pedidos son de compra')),
      el('p', '', t.tipo === 'deposito' ? 'Es una tanda de prueba: cada 15 días cuentas las que te quedan y pagas solo lo vendido. Los siguientes pedidos los compras, y te quedas más por cada gafa.' : 'Compras las gafas al hacer el pedido y te llega la factura.'),
      t.tipo === 'compra' && conDep() && el('p', '', 'Las que tienes en depósito las pagas solo cuando las vendes.')),
    h2('Lo que ganas con cada gafa'), el('div', 'card', el('p', 'p-ayuda', `Lo que cobras al cliente, lo que te quedas y lo que pagas a GOCHIO. Todo con IVA${t.recargo ? ' y recargo de equivalencia' : ''}.`), tabla(['Modelo', 'Cobras', 'Te quedas', 'Pagas'], d.productos.flatMap((p: D) => (t.modos[p.code] === 'compra' || t.descuento == null ? [['compra', t.preciosCompra]] : [['deposito', t.preciosDep], ...(t.tipo === 'deposito' ? [['compra', t.preciosCompra]] : [])]).map(([m, ps]) => ({ ...p, base: ps[p.code], nombre: t.tipo === 'deposito' || d.productos.some((y: D) => t.modos[y.code] === 'deposito') ? `${p.nombre} (${m === 'compra' ? 'compra' : 'depósito'})` : p.nombre }))).map((p: D) => { const base = p.base; if (base == null) return [p.nombre, eur(p.pvp), pendiente('por confirmar'), pendiente('por confirmar')]; const paga = base + Math.round(base * 0.21) + (t.recargo ? Math.round(base * 0.052) : 0); return [p.nombre, eur(p.pvp), eur(p.pvp - paga), eur(paga)]; }), 'precios')),
    h2('Tus datos'), el('div', 'card', el('dl', 'p-datos', ...([['Nombre o razón social', t.razon], ['DNI o NIF', t.nif], ['Dirección', [t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')], ['Contacto', t.contacto], ['Teléfono', t.telefono], ['Email para entrar', t.email]] as [string, string][]).map(([a, x]) => el('div', '', el('dt', '', a), el('dd', '', x || '—')))), el('p', 'p-ayuda', '¿Algo no está bien? Escríbenos y lo cambiamos.')), t.conClave && b];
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
document.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
  // Las dos piden lo mismo: así la pantalla no dice a nadie qué emails tienen cuenta.
  const nueva = b.dataset.a === 'nueva';
  if (b.dataset.a !== 'entrar') { $('[data-o-titulo]').textContent = nueva ? 'Crear mi contraseña' : 'Contraseña nueva'; $<HTMLInputElement>('#o-email').value = email.value; }
  forma(nueva ? 'olvidada' : b.dataset.a!);
}));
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
  const luego = $<HTMLButtonElement>('[data-luego]');
  luego.hidden = r.data.conClave;
  luego.addEventListener('click', async () => {
    luego.disabled = true;
    const x = await enviar('tiendas/entrar-enlace', { llave });
    luego.disabled = false;
    if (!x.ok) return lmsg(x.data.error, true);
    lmsg('');
    await cargar();
  });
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
quiereRevisar = parametros().get('ir') === 'revisar';
if (quiereRevisar && !PREVIA) history.replaceState(null, '', location.pathname);
// La llave no se queda en la barra de direcciones ni en el historial.
if (llave) { if (PREVIA) { try { sessionStorage.removeItem('previa-datos'); } catch { /* nada */ } } else history.replaceState(null, '', location.pathname); }
if (llave) invitacion(llave); else cargar();

if (import.meta.env.PUBLIC_VISTA_PREVIA === '1') import('../previa/servidor').then(async (m) => {
  const ts = await m.tiendasDeEjemplo();
  email.value = ts[0]?.email ?? '';
  clave.value = m.CLAVE_EJEMPLO;
  $('[data-ejemplos]').replaceChildren(...([['tienda1@', 'Tienda en depósito'], ['tienda2@', 'Tienda que compra']] as const).flatMap(([e, x]): Node[] => { const t = ts.find((y: { email: string }) => y.email.startsWith(e)); return t ? [boton(x, () => { email.value = t.email; clave.value = m.CLAVE_EJEMPLO; entrar(); })] : []; }));
});
