// Carrito propio de la web estática. Guarda las líneas en el navegador (localStorage).
// El navegador solo manda qué gafas y cuántas: el precio que se cobra lo pone el servidor.

export interface CatalogItem {
  slug: string;
  name: string;
  family: string;
  linea: string;
  lens: string;
  price: number;
  thumb: string;
  url: string;
}
export interface Line { slug: string; qty: number }

const KEY = 'gochio-cart-v2';
const MAX_QTY = 10;

let catalog: Record<string, CatalogItem> = {};
try {
  const raw = document.getElementById('catalog')?.textContent;
  if (raw) for (const it of JSON.parse(raw) as CatalogItem[]) catalog[it.slug] = it;
} catch {
  catalog = {};
}

export const item = (slug: string) => catalog[slug];

/** Precios de la gestión (en céntimos): si han cambiado, la cesta los usa. */
export function ponerPrecios(p: Record<string, { pvp: number }>) {
  for (const it of Object.values(catalog)) if (p[it.linea]) it.price = p[it.linea].pvp / 100;
  window.dispatchEvent(new CustomEvent('cart:change'));
}

export function read(): Line[] {
  try {
    const lines = JSON.parse(localStorage.getItem(KEY) || '[]') as Line[];
    return lines.filter((l) => catalog[l.slug] && l.qty > 0);
  } catch {
    return [];
  }
}
function write(lines: Line[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* modo privado: el carrito vive solo en esta página */
  }
  window.dispatchEvent(new CustomEvent('cart:change', { detail: lines }));
}
export function add(slug: string, qty = 1) {
  const lines = read();
  const l = lines.find((x) => x.slug === slug);
  if (l) l.qty = Math.min(MAX_QTY, l.qty + qty);
  else lines.push({ slug, qty: Math.min(MAX_QTY, qty) });
  write(lines);
}
export function setQty(slug: string, qty: number) {
  const lines = read()
    .map((l) => (l.slug === slug ? { ...l, qty: Math.max(0, Math.min(MAX_QTY, qty)) } : l))
    .filter((l) => l.qty > 0);
  write(lines);
}
export const remove = (slug: string) => setQty(slug, 0);
export const clear = () => write([]);
export const count = (lines = read()) => lines.reduce((n, l) => n + l.qty, 0);
export const total = (lines = read()) => lines.reduce((n, l) => n + l.qty * (catalog[l.slug]?.price ?? 0), 0);
export const eur = (n: number) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);

/** Pinta las líneas del carrito dentro de un contenedor (cajón o página). */
export function renderLines(root: HTMLElement, lines = read()) {
  root.replaceChildren();
  for (const l of lines) {
    const it = catalog[l.slug];
    const li = document.createElement('li');
    li.className = 'cl';
    const img = document.createElement('img');
    img.src = it.thumb;
    img.alt = '';
    img.width = 120;
    img.height = 60;
    img.loading = 'lazy';
    const info = document.createElement('div');
    info.className = 'cl-info';
    const a = document.createElement('a');
    a.href = it.url;
    a.className = 'cl-name';
    a.textContent = it.name;
    const meta = document.createElement('p');
    meta.className = 'cl-meta';
    meta.textContent = it.lens;
    const qty = document.createElement('div');
    qty.className = 'qty';
    qty.setAttribute('role', 'group');
    qty.setAttribute('aria-label', `Cantidad de ${it.name}`);
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'qty-b';
    minus.setAttribute('aria-label', `Quitar una ${it.name}`);
    minus.textContent = '−';
    minus.addEventListener('click', () => setQty(l.slug, l.qty - 1));
    const n = document.createElement('output');
    n.className = 'qty-n num';
    n.textContent = String(l.qty);
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'qty-b';
    plus.setAttribute('aria-label', `Añadir otra ${it.name}`);
    plus.textContent = '+';
    plus.disabled = l.qty >= MAX_QTY;
    plus.addEventListener('click', () => setQty(l.slug, l.qty + 1));
    qty.append(minus, n, plus);
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'cl-rm';
    rm.textContent = 'Quitar';
    rm.addEventListener('click', () => remove(l.slug));
    const row = document.createElement('div');
    row.className = 'cl-row';
    row.append(qty, rm);
    info.append(a, meta, row);
    const price = document.createElement('p');
    price.className = 'cl-price num';
    price.textContent = eur(it.price * l.qty);
    li.append(img, info, price);
    root.append(li);
  }
}

/** Cajón lateral, contador de la cabecera y botones «Añadir a la cesta». */
export function initCart() {
  const dlg = document.querySelector<HTMLDialogElement>('[data-cart]');
  const badges = document.querySelectorAll<HTMLElement>('[data-cart-count]');
  const live = document.querySelector<HTMLElement>('[data-cart-live]');

  const paint = () => {
    const lines = read();
    const c = count(lines);
    badges.forEach((b) => {
      b.textContent = String(c);
      b.hidden = c === 0;
    });
    document.querySelectorAll<HTMLElement>('[data-cart-label]').forEach((el) => {
      el.setAttribute('aria-label', c ? `Cesta, ${c} ${c === 1 ? 'gafa' : 'gafas'}` : 'Cesta vacía');
    });
    if (!dlg) return;
    const list = dlg.querySelector<HTMLElement>('[data-cart-lines]');
    const empty = dlg.querySelector<HTMLElement>('[data-cart-empty]');
    const foot = dlg.querySelector<HTMLElement>('[data-cart-foot]');
    if (list) renderLines(list, lines);
    if (empty) empty.hidden = lines.length > 0;
    if (foot) foot.hidden = lines.length === 0;
    dlg.querySelectorAll<HTMLElement>('[data-cart-total]').forEach((t) => (t.textContent = eur(total(lines))));
  };

  const open = () => {
    if (!dlg) return;
    paint();
    if (!dlg.open) dlg.showModal();
    document.documentElement.setAttribute('data-cart-open', '');
  };
  const close = () => {
    if (!dlg?.open) return;
    dlg.classList.add('closing');
    setTimeout(() => {
      dlg.classList.remove('closing');
      dlg.close();
      document.documentElement.removeAttribute('data-cart-open');
    }, 260);
  };

  document.querySelectorAll('[data-cart-open]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      open();
    }),
  );
  dlg?.querySelectorAll('[data-cart-close]').forEach((b) => b.addEventListener('click', close));
  dlg?.addEventListener('click', (e) => {
    if (e.target === dlg) close();
  });
  dlg?.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((b) =>
    b.addEventListener('click', () => {
      const scope = b.closest('[data-buy]') || document;
      const sel = scope.querySelector<HTMLInputElement>('[data-qty-input]');
      const q = sel ? Math.max(1, Number(sel.value) || 1) : 1;
      const slug = b.dataset.add!;
      add(slug, q);
      if (live) live.textContent = `${item(slug)?.name} añadida a la cesta.`;
      b.classList.add('added');
      setTimeout(() => b.classList.remove('added'), 1400);
      open();
    }),
  );

  // Selectores de cantidad de la ficha de producto
  document.querySelectorAll<HTMLElement>('[data-qty]').forEach((g) => {
    const input = g.querySelector<HTMLInputElement>('[data-qty-input]')!;
    g.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) =>
      b.addEventListener('click', () => {
        input.value = String(Math.max(1, Math.min(MAX_QTY, (Number(input.value) || 1) + Number(b.dataset.step))));
      }),
    );
  });

  window.addEventListener('cart:change', paint);
  window.addEventListener('storage', (e) => e.key === KEY && paint());
  paint();
}
