// Zona de clientes para tiendas (vista previa con datos de ejemplo, guardados en este navegador).
// Flujo real previsto:
//   pedido de la tienda → albarán (sale con el envío) → la tienda confirma la recepción → stock
//   factura → la emite el programa de facturación certificado (Verifactu) y aquí solo se consulta.

interface Item { slug: string; sku: string; name: string; family: string; pvp: number; thumb: string }
interface Line { slug: string; qty: number; price: number }
type OrderState = 'recibido' | 'preparando' | 'enviado' | 'entregado';
interface Order { id: string; date: string; lines: Line[]; state: OrderState; alb: string; fac: string; note?: string }
interface Fac { id: string; order: string; date: string; due: string; base: number; paid: boolean; issued: boolean }
interface Data { orders: Order[]; facs: Fac[]; sold: Record<string, number>; soldMonth: number; seq: { o: number; a: number; f: number } }

const KEY = 'gochio-b2b-demo-v1';
const VAT = 0.21;
const items: Item[] = JSON.parse(document.getElementById('b2b-items')?.textContent || '[]');
const byslug = Object.fromEntries(items.map((i) => [i.slug, i]));
// Precio profesional DE EJEMPLO (50 % del PVP sin IVA). La tarifa real está pendiente.
const tradePrice = (slug: string) => Math.round(((byslug[slug].pvp / (1 + VAT)) * 0.5) * 100) / 100;

const eur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const pad = (n: number) => String(n).padStart(4, '0');

function seed(): Data {
  const L = (slug: string, qty: number): Line => ({ slug, qty, price: tradePrice(slug) });
  const o1: Order = { id: 'P-0001', date: daysAgo(48), lines: [L('marea-full-black', 4), L('marea-ocean', 3), L('cumbre-ice', 2), L('air-black', 2)], state: 'entregado', alb: 'ALB-0001', fac: 'F-0001' };
  const o2: Order = { id: 'P-0002', date: daysAgo(19), lines: [L('marea-sunset', 2), L('marea-full-white', 2), L('cumbre-militar', 2)], state: 'entregado', alb: 'ALB-0002', fac: 'F-0002' };
  const o3: Order = { id: 'P-0003', date: daysAgo(2), lines: [L('marea-full-black', 3), L('air-white', 2)], state: 'enviado', alb: 'ALB-0003', fac: 'F-0003' };
  const base = (o: Order) => o.lines.reduce((n, l) => n + l.qty * l.price, 0);
  return {
    orders: [o3, o2, o1],
    facs: [
      { id: 'F-0003', order: 'P-0003', date: o3.date, due: daysAgo(-28), base: base(o3), paid: false, issued: true },
      { id: 'F-0002', order: 'P-0002', date: o2.date, due: daysAgo(-11), base: base(o2), paid: false, issued: true },
      { id: 'F-0001', order: 'P-0001', date: o1.date, due: daysAgo(18), base: base(o1), paid: true, issued: true },
    ],
    sold: { 'marea-full-black': 3, 'marea-ocean': 2, 'cumbre-ice': 1, 'air-black': 1, 'marea-sunset': 1 },
    soldMonth: 5,
    seq: { o: 3, a: 3, f: 3 },
  };
}
function load(): Data {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && d.orders) return d;
  } catch { /* nada */ }
  return seed();
}
let data = load();
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* modo privado */ }
};

const received = () => {
  const r: Record<string, number> = {};
  for (const o of data.orders) if (o.state === 'entregado') for (const l of o.lines) r[l.slug] = (r[l.slug] || 0) + l.qty;
  return r;
};
const inStore = (slug: string) => (received()[slug] || 0) - (data.sold[slug] || 0);
const orderBase = (o: Order) => o.lines.reduce((n, l) => n + l.qty * l.price, 0);
const units = (o: Order) => o.lines.reduce((n, l) => n + l.qty, 0);
const STATES: OrderState[] = ['recibido', 'preparando', 'enviado', 'entregado'];
const stateLabel: Record<OrderState, string> = { recibido: 'Recibido', preparando: 'Preparando', enviado: 'En camino', entregado: 'Entregado' };
const stateTag: Record<OrderState, string> = { recibido: 'tag-info', preparando: 'tag-warn', enviado: 'tag-info', entregado: 'tag-ok' };

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const ICON = {
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h6"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/></svg>',
};

/* ---------- Vistas ---------- */
function renderKpis() {
  const total = items.reduce((n, i) => n + Math.max(0, inStore(i.slug)), 0);
  $('[data-kpi="stock"]').textContent = String(total);
  $('[data-kpi="open"]').textContent = String(data.orders.filter((o) => o.state !== 'entregado').length);
  $('[data-kpi="due"]').textContent = eur(data.facs.filter((f) => f.issued && !f.paid).reduce((n, f) => n + f.base * (1 + VAT), 0));
  $('[data-kpi="sold"]').textContent = String(data.soldMonth);
  const recent = [
    ...data.facs.filter((f) => f.issued).map((f) => ({ k: 'Factura', id: f.id, date: f.date, tag: f.paid ? ['Pagada', 'tag-ok'] : ['Pendiente', 'tag-warn'], open: () => openFac(f.id), ico: ICON.doc })),
    ...data.orders.map((o) => ({ k: 'Albarán', id: o.alb, date: o.date, tag: [stateLabel[o.state], stateTag[o.state]], open: () => openAlb(o.id), ico: ICON.box })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  const ul = $('[data-recent]');
  ul.replaceChildren();
  for (const r of recent) {
    const li = document.createElement('li');
    li.className = 'd-row';
    li.innerHTML = `${r.ico}<button type="button" class="link-btn"><strong>${r.k} ${esc(r.id)}</strong><small>${fmtDate(r.date)}</small></button><span class="tag ${r.tag[1]}">${r.tag[0]}</span>`;
    li.querySelector('button')!.addEventListener('click', r.open);
    ul.append(li);
  }
  const low = $('[data-low]');
  low.replaceChildren();
  const lows = items.filter((i) => inStore(i.slug) <= 1);
  if (!lows.length) low.innerHTML = '<li class="d-row"><span></span><span>Tienes de todo. 👌</span><span></span></li>';
  for (const i of lows) {
    const li = document.createElement('li');
    li.className = 'd-row';
    li.innerHTML = `<img src="${i.thumb}" alt="" width="56" height="28" style="width:3.5rem;height:1.75rem;object-fit:contain"><span><strong>${esc(i.name)}</strong></span><span class="tag ${inStore(i.slug) <= 0 ? 'tag-warn' : ''}">${Math.max(0, inStore(i.slug))} en tienda</span>`;
    low.append(li);
  }
}

const cart: Record<string, number> = {};
function renderOrderForm() {
  const rows = $('[data-order-rows]');
  rows.replaceChildren();
  for (const i of items) {
    const r = document.createElement('div');
    r.className = 'ot-row';
    r.setAttribute('role', 'row');
    r.innerHTML = `
      <span class="ot-m" role="cell"><img src="${i.thumb}" alt="" width="72" height="38"><span><strong>${esc(i.name)}</strong><small class="num">${esc(i.sku)}</small></span></span>
      <span role="cell" class="num">${eur(i.pvp)}</span>
      <span role="cell" class="num">${eur(tradePrice(i.slug))}</span>
      <span role="cell" class="num">${Math.max(0, inStore(i.slug))}</span>
      <span role="cell"><span class="qty" role="group" aria-label="Cantidad de ${esc(i.name)}"><button type="button" class="qty-b" data-d="-1" aria-label="Una menos">−</button><output class="qty-n num">${cart[i.slug] || 0}</output><button type="button" class="qty-b" data-d="1" aria-label="Una más">+</button></span></span>`;
    r.querySelectorAll<HTMLButtonElement>('[data-d]').forEach((b) =>
      b.addEventListener('click', () => {
        cart[i.slug] = Math.max(0, Math.min(99, (cart[i.slug] || 0) + Number(b.dataset.d)));
        r.querySelector('output')!.textContent = String(cart[i.slug]);
        renderOrderSum();
      }),
    );
    rows.append(r);
  }
  renderOrderSum();
}
function renderOrderSum() {
  const u = Object.values(cart).reduce((a, b) => a + b, 0);
  const base = Object.entries(cart).reduce((n, [s, q]) => n + q * tradePrice(s), 0);
  $('[data-o-units]').textContent = String(u);
  $('[data-o-base]').textContent = eur(base);
  $('[data-o-vat]').textContent = eur(base * VAT);
  $('[data-o-total]').textContent = eur(base * (1 + VAT));
  $<HTMLButtonElement>('[data-o-confirm]').disabled = u === 0;
}
function confirmOrder() {
  const lines = Object.entries(cart).filter(([, q]) => q > 0).map(([slug, qty]) => ({ slug, qty, price: tradePrice(slug) }));
  if (!lines.length) return;
  data.seq.o++; data.seq.a++; data.seq.f++;
  const o: Order = { id: `P-${pad(data.seq.o)}`, date: new Date().toISOString(), lines, state: 'recibido', alb: `ALB-${pad(data.seq.a)}`, fac: `F-${pad(data.seq.f)}`, note: $<HTMLTextAreaElement>('[data-o-note]').value.slice(0, 300) };
  data.orders.unshift(o);
  // La factura queda «pendiente de emitir» hasta que la emite el programa de facturación.
  data.facs.unshift({ id: o.fac, order: o.id, date: o.date, due: new Date(Date.now() + 30 * 864e5).toISOString(), base: orderBase(o), paid: false, issued: false });
  save();
  for (const k of Object.keys(cart)) delete cart[k];
  $<HTMLTextAreaElement>('[data-o-note]').value = '';
  const msg = $('[data-o-msg]');
  msg.dataset.state = 'ok';
  msg.textContent = `Pedido ${o.id} confirmado. Albarán ${o.alb} creado.`;
  renderAll();
  setTimeout(() => go('pedidos'), 900);
}

function renderOrders() {
  const ul = $('[data-orders]');
  ul.replaceChildren();
  for (const o of data.orders) {
    const k = STATES.indexOf(o.state);
    const li = document.createElement('li');
    li.className = 'o-card';
    li.innerHTML = `
      <div class="o-top"><strong>Pedido ${esc(o.id)}</strong><span class="muted">${fmtDate(o.date)} · ${units(o)} gafas · ${eur(orderBase(o) * (1 + VAT))}</span><span class="tag ${stateTag[o.state]}">${stateLabel[o.state]}</span></div>
      <ol class="steps">${STATES.map((s, i) => `<li class="${i <= k ? 'done' : ''}">${stateLabel[s]}</li>`).join('')}</ol>
      <p class="o-lines">${o.lines.map((l) => `${l.qty} × ${esc(byslug[l.slug].name)}`).join(' · ')}${o.note ? ` — «${esc(o.note)}»` : ''}</p>
      <div class="o-act">
        <button class="btn btn-ghost" type="button" data-a="alb">Albarán ${esc(o.alb)}</button>
        ${o.state === 'enviado' ? '<button class="btn" type="button" data-a="rec">Ya lo he recibido</button>' : ''}
        ${o.state === 'recibido' || o.state === 'preparando' ? '<button class="btn btn-ghost" type="button" data-a="sim">Simular envío (demo)</button>' : ''}
        <button class="btn btn-ghost" type="button" data-a="rep">Repetir pedido</button>
      </div>`;
    li.querySelector('[data-a="alb"]')!.addEventListener('click', () => openAlb(o.id));
    li.querySelector('[data-a="rec"]')?.addEventListener('click', () => receive(o.id));
    li.querySelector('[data-a="sim"]')?.addEventListener('click', () => {
      o.state = o.state === 'recibido' ? 'preparando' : 'enviado';
      const f = data.facs.find((x) => x.id === o.fac);
      if (f && o.state === 'enviado') f.issued = true;
      save();
      renderAll();
    });
    li.querySelector('[data-a="rep"]')!.addEventListener('click', () => {
      for (const l of o.lines) cart[l.slug] = l.qty;
      renderOrderForm();
      go('pedido');
    });
    ul.append(li);
  }
}
function receive(id: string) {
  const o = data.orders.find((x) => x.id === id);
  if (!o) return;
  o.state = 'entregado';
  save();
  renderAll();
}

function renderAlbs() {
  const rows = data.orders
    .map((o) => `<tr><td><strong>${esc(o.alb)}</strong></td><td>${fmtDate(o.date)}</td><td>${esc(o.id)}</td><td class="r num">${units(o)}</td><td><span class="tag ${stateTag[o.state]}">${stateLabel[o.state]}</span></td><td class="act"><button type="button" data-open="${esc(o.id)}">Ver</button>${o.state === 'enviado' ? `<button type="button" data-rec="${esc(o.id)}">Marcar recibido</button>` : ''}</td></tr>`)
    .join('');
  const box = $('[data-albs]');
  box.innerHTML = `<table><thead><tr><th>Albarán</th><th>Fecha</th><th>Pedido</th><th class="r">Gafas</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows}</tbody></table>`;
  box.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) => b.addEventListener('click', () => openAlb(b.dataset.open!)));
  box.querySelectorAll<HTMLButtonElement>('[data-rec]').forEach((b) => b.addEventListener('click', () => receive(b.dataset.rec!)));
}
function renderFacs() {
  const rows = data.facs
    .map((f) => {
      const tag = !f.issued ? ['Pendiente de emitir', ''] : f.paid ? ['Pagada', 'tag-ok'] : ['Pendiente de pago', 'tag-warn'];
      return `<tr><td><strong>${esc(f.id)}</strong></td><td>${fmtDate(f.date)}</td><td>${esc(f.order)}</td><td class="r num">${eur(f.base * (1 + VAT))}</td><td>${f.issued ? fmtDate(f.due) : '—'}</td><td><span class="tag ${tag[1]}">${tag[0]}</span></td><td class="act">${f.issued ? `<button type="button" data-open="${esc(f.id)}">Ver</button>` : ''}</td></tr>`;
    })
    .join('');
  const box = $('[data-facs]');
  box.innerHTML = `<table><thead><tr><th>Factura</th><th>Fecha</th><th>Pedido</th><th class="r">Total</th><th>Vence</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows}</tbody></table>`;
  box.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) => b.addEventListener('click', () => openFac(b.dataset.open!)));
}
function renderStock() {
  const box = $('[data-stock]');
  box.replaceChildren();
  const rec = received();
  for (const i of items) {
    const n = Math.max(0, inStore(i.slug));
    const d = document.createElement('div');
    d.className = 's-card';
    d.innerHTML = `<img src="${i.thumb}" alt="" width="200" height="80">
      <div class="s-top"><strong>${esc(i.name)}</strong><span class="s-n num">${n}</span></div>
      <p class="s-meta">Recibidas ${rec[i.slug] || 0} · Vendidas ${data.sold[i.slug] || 0} ${n <= 1 ? '· <span class="tag tag-warn">Quedan pocas</span>' : ''}</p>
      <div class="s-act"><button class="btn btn-ghost" type="button" data-sell ${n === 0 ? 'disabled' : ''}>He vendido 1</button><button class="btn btn-ghost" type="button" data-more>Pedir más</button></div>`;
    d.querySelector('[data-sell]')!.addEventListener('click', () => {
      if (inStore(i.slug) <= 0) return;
      data.sold[i.slug] = (data.sold[i.slug] || 0) + 1;
      data.soldMonth++;
      save();
      renderAll();
    });
    d.querySelector('[data-more]')!.addEventListener('click', () => {
      cart[i.slug] = (cart[i.slug] || 0) + 2;
      renderOrderForm();
      go('pedido');
    });
    box.append(d);
  }
}

/* ---------- Documentos ---------- */
const dlg = () => $<HTMLDialogElement>('[data-doc]');
const client = `<p><strong>Cliente</strong><br>Tienda de ejemplo, S.L.<br>NIF B00000000 (ejemplo)<br>Calle de ejemplo 1, 08000 Barcelona</p>`;
function openAlb(orderId: string) {
  const o = data.orders.find((x) => x.id === orderId);
  if (!o) return;
  $('[data-doc-content]').innerHTML = `
    <h2>Albarán <span class="num">${esc(o.alb)}</span><span class="wm">EJEMPLO</span></h2>
    <div class="meta-grid">${client}<p><strong>Fecha</strong><br>${fmtDate(o.date)}<br><strong>Pedido</strong><br>${esc(o.id)}</p><p><strong>Estado</strong><br>${stateLabel[o.state]}</p></div>
    <table><thead><tr><th>Referencia</th><th>Descripción</th><th class="r">Cantidad</th></tr></thead><tbody>
    ${o.lines.map((l) => `<tr><td class="num">${esc(byslug[l.slug].sku)}</td><td>${esc(byslug[l.slug].name)}</td><td class="r num">${l.qty}</td></tr>`).join('')}
    </tbody></table>
    <div class="totals"><div class="g"><span>Total gafas</span><span class="num">${units(o)}</span></div></div>
    <div class="sign"><div>Entregado por GOCHIO</div><div>Recibido por la tienda (firma y fecha)</div></div>`;
  dlg().showModal();
}
function openFac(id: string) {
  const f = data.facs.find((x) => x.id === id);
  const o = f && data.orders.find((x) => x.id === f.order);
  if (!f || !o) return;
  $('[data-doc-content]').innerHTML = `
    <h2>Factura <span class="num">${esc(f.id)}</span><span class="wm">EJEMPLO</span></h2>
    <div class="meta-grid">${client}<p><strong>Fecha</strong><br>${fmtDate(f.date)}<br><strong>Vencimiento</strong><br>${fmtDate(f.due)}</p><p><strong>Pedido</strong><br>${esc(o.id)} · Albarán ${esc(o.alb)}</p></div>
    <table><thead><tr><th>Referencia</th><th>Descripción</th><th class="r">Cant.</th><th class="r">Precio</th><th class="r">Importe</th></tr></thead><tbody>
    ${o.lines.map((l) => `<tr><td class="num">${esc(byslug[l.slug].sku)}</td><td>${esc(byslug[l.slug].name)}</td><td class="r num">${l.qty}</td><td class="r num">${eur(l.price)}</td><td class="r num">${eur(l.price * l.qty)}</td></tr>`).join('')}
    </tbody></table>
    <div class="totals"><div><span>Base imponible</span><span class="num">${eur(f.base)}</span></div><div><span>IVA 21 %</span><span class="num">${eur(f.base * VAT)}</span></div><div class="g"><span>Total</span><span class="num">${eur(f.base * (1 + VAT))}</span></div></div>
    <div class="vf"><div class="qr">QR<br>Verifactu</div><p>Factura de ejemplo. Las facturas reales las emite el programa de facturación certificado (VERI*FACTU) e incluyen su código QR de verificación de la AEAT.</p></div>`;
  dlg().showModal();
}

/* ---------- Navegación ---------- */
function go(id: string, focus = true) {
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((v) => (v.hidden = v.dataset.view !== id));
  document.querySelectorAll<HTMLAnchorElement>('[data-tab]').forEach((a) => (a.dataset.tab === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (location.hash !== `#${id}`) history.replaceState(null, '', `#${id}`);
  if (focus) {
    $('#pp-main').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
function renderCounts() {
  const open = data.orders.filter((o) => o.state !== 'entregado').length;
  $('[data-count="pedidos"]').textContent = open ? String(open) : '';
  const due = data.facs.filter((f) => f.issued && !f.paid).length;
  $('[data-count="facturas"]').textContent = due ? String(due) : '';
}
function renderAll() {
  renderKpis();
  renderOrders();
  renderAlbs();
  renderFacs();
  renderStock();
  renderCounts();
  // Actualiza la columna «En tienda» del formulario sin perder lo elegido
  renderOrderForm();
}

export function initPortal() {
  document.querySelectorAll<HTMLAnchorElement>('[data-tab]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      go(a.dataset.tab!);
    }),
  );
  document.querySelectorAll<HTMLElement>('[data-goto]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      go(a.dataset.goto!);
    }),
  );
  $('[data-o-confirm]').addEventListener('click', confirmOrder);
  $('[data-doc-close]').addEventListener('click', () => dlg().close());
  dlg().addEventListener('click', (e) => e.target === dlg() && dlg().close());
  $('[data-print]').addEventListener('click', () => window.print());
  $('[data-reset-demo]').addEventListener('click', () => {
    data = seed();
    save();
    renderAll();
    go('resumen');
  });
  renderAll();
  const h = location.hash.slice(1);
  go(document.querySelector(`[data-view="${h}"]`) ? h : 'resumen', false);
}
