// Prueba la tienda de principio a fin en local, sin internet: Stripe y Resend son dobles.
// Uso: npm run pruebas
import { spawn } from 'node:child_process';
import { createHmac, pbkdf2Sync } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';

const WEB = 'http://localhost:8797';
const FIRMA = 'whsec_prueba';
const CLAVE = 'clave-de-prueba-larga';
const dir = mkdtempSync(join(tmpdir(), 'gochio-'));

// --- Dobles de Stripe y Resend
const sesiones = new Map();
const correos = [];
let stripeRoto = false;
let correoRoto = false;
const doble = createServer(async (req, res) => {
  let b = '';
  for await (const c of req) b += c;
  const fin = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/emails') {
    if (correoRoto) return fin({ message: 'caído' }, 500);
    const k = req.headers['idempotency-key'];
    if (!correos.some((c) => c.k === k)) correos.push({ k, ...JSON.parse(b) });
    return fin({ id: 'x' });
  }
  if (req.url.startsWith('/pagar/')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(`<h1>Stripe de mentira</h1>`); }
  const m = /^\/v1\/checkout\/sessions(?:\/(\w+))?(\/expire)?$/.exec(req.url);
  if (!m || stripeRoto) return fin({ error: { message: 'roto' } }, 500);
  if (!m[1]) {
    const d = Object.fromEntries(new URLSearchParams(b));
    const id = `cs_test_${String(sesiones.size).padStart(12, 'a')}`;
    const s = { id, object: 'checkout.session', status: 'open', payment_status: 'unpaid', payment_intent: null, client_reference_id: d.client_reference_id, url: `http://localhost:8798/pagar/${id}`, d };
    sesiones.set(id, s);
    return fin(s);
  }
  const s = sesiones.get(m[1]);
  if (!s) return fin({ error: { message: 'no' } }, 404);
  if (m[2]) { if (s.status !== 'open') return fin({ error: { code: 'x', message: 'no abierta' } }, 400); s.status = 'expired'; }
  return fin(s);
}).listen(8798);

const dev = spawn('npx', ['wrangler', 'dev', '--port', '8797', '--persist-to', dir, '--test-scheduled', '--show-interactive-dev-session=false',
  ...Object.entries({ STRIPE_SECRET_KEY: process.env.PRUEBA_CLAVE_STRIPE ?? 'sk_test_x', STRIPE_WEBHOOK_SECRET: FIRMA, RESEND_API_KEY: 're_x', GESTION_CLAVE: CLAVE, CORREO_DE: 'GOCHIO <hola@prueba.test>', CORREO_AVISOS: 'jefe@prueba.test', STRIPE_API: 'http://localhost:8798', RESEND_API: 'http://localhost:8798' }).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
  { env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, detached: true });
let log = '';
dev.stdout.on('data', (d) => (log += d));
dev.stderr.on('data', (d) => (log += d));
export const cerrar = () => { try { process.kill(-dev.pid); } catch { /* ya cerrado */ } doble.close(); rmSync(dir, { recursive: true, force: true }); };

let ip = 1;
// Lo que hace la cesta: suma lo que ve el cliente, con el envío, y lo manda para que el servidor lo compare.
const PVP = { 'gc-001': 4900, 'gc-002': 4900, 'gc-003': 6900, 'gc-004': 6900, 'gc-005': 6900, 'gc-006': 6900, 'gc-007': 7900, 'gc-008': 7900 };
const visto = (d) => (d.lineas ?? []).reduce((n, l) => n + (PVP[l.slug] ?? 0) * l.qty, 0) + ({ '07': 795, 35: 1495, 38: 1495, 51: 1495, 52: 1495 }[d.zip.slice(0, 2)] ?? 495);
const post = (ruta, datos, h = {}) => mandar(ruta, ruta === 'pedido' && datos.zip && !('total' in datos) ? { ...datos, total: visto(datos) } : datos, h);
const mandar = (ruta, datos, h = {}) => fetch(`${WEB}/api/${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: WEB, 'cf-connecting-ip': `10.0.0.${ip}`, ...h }, body: JSON.stringify(datos) }).then(async (r) => ({ s: r.status, h: r.headers, d: await r.json() }));
const get = (ruta, h = {}) => fetch(`${WEB}/api/${ruta}`, { headers: h }).then(async (r) => ({ s: r.status, t: r.headers.get('content-type'), d: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text() }));
const avisar = (type, object, { firma = FIRMA, t = Math.floor(Date.now() / 1000) } = {}) => {
  const raw = JSON.stringify({ id: 'evt', type, data: { object } });
  return fetch(`${WEB}/api/stripe`, { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${createHmac('sha256', firma).update(`${t}.${raw}`).digest('hex')}` }, body: raw }).then((r) => r.status);
};
const pagar = (id, pi) => { const s = sesiones.get(id); Object.assign(s, { status: 'complete', payment_status: 'paid', payment_intent: pi }); return s; };
const base = () => {
  const busca = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? busca(join(d, e.name)) : /^[0-9a-f]{40,}\.sqlite$/.test(e.name) && d.includes('D1') ? [join(d, e.name)] : []));
  return new DatabaseSync(busca(dir)[0]);
};
const cron = () => fetch(`${WEB}/cdn-cgi/handler/scheduled`).then((r) => assert.equal(r.status, 200));
const cliente = { email: 'Ana@Prueba.test', name: 'Ana', last: 'López', address: 'Calle Mayor 1, 2º', zip: '08230', city: 'Matadepera', phone: '600000000', terms: true };
const quedan = async (slug) => (await get('estado')).d.stock[slug];

let ok = 0;
const prueba = async (nombre, f) => { ip++; try { await f(); ok++; console.log(`✓ ${nombre}`); } catch (e) { console.error(`✗ ${nombre}`); throw e; } };

export async function todo() {
  for (let i = 0; i < 120 && !(await fetch(`${WEB}/api/estado`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  let galleta;
  const g = (ruta, datos) => post(`gestion/${ruta}`, datos, { cookie: galleta });

  await prueba('empieza cerrada y no deja comprar', async () => {
    const e = await get('estado');
    assert.equal(e.d.tienda, 'cerrada');
    assert.equal((await post('pedido', { ...cliente, lineas: [{ slug: 'gc-001', qty: 1 }] })).s, 409);
  });
  await prueba('la gestión exige contraseña y frena los intentos', async () => {
    assert.equal((await get('gestion/datos')).s, 401);
    assert.equal((await get('gestion/pedidos.csv')).s, 401);
    assert.equal((await get('gestion/datos', { cookie: `gestion=9999999999.${'0'.repeat(64)}` })).s, 401);
    assert.equal((await post('gestion/stock', { code: 'GC-001', motivo: 'llegan', cantidad: 5 })).s, 401);
    for (let i = 0; i < 8; i++) assert.equal((await post('gestion/entrar', { clave: 'mala' })).s, 401);
    assert.equal((await post('gestion/entrar', { clave: CLAVE })).s, 429);
    ip++;
    const r = await post('gestion/entrar', { clave: CLAVE });
    assert.equal(r.s, 200);
    assert.match(r.h.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
    galleta = r.h.get('set-cookie').split(';')[0];
  });
  await prueba('las direcciones de la tienda antigua llevan a la nueva', async () => {
    const va = async (r) => { const x = await fetch(WEB + r, { redirect: 'manual' }); return [x.status, x.headers.get('location')?.replace(WEB, '')]; };
    for (const [de, a] of [['/collections', '/#coleccion'], ['/collections/all', '/#coleccion'], ['/products/gochio-one?variant=1', /^\/(\?variant=1)?#coleccion$/], ['/password', '/'], ['/en/', '/'], ['/fr', '/'], ['/en/collections/all', '/'], ['/pages/contact', '/ayuda/'], ['/policies/privacy-policy', '/legal/privacidad/'], ['/cart', '/carrito/']]) {
      const [s, l] = await va(de);
      assert.equal(s, 301, de);
      a instanceof RegExp ? assert.match(l, a) : assert.equal(l, a, de);
    }
    assert.equal((await va('/no-existe'))[0], 404);
  });
  await prueba('no acepta peticiones de otras webs', async () => {
    assert.equal((await post('pedido', {}, { origin: 'https://otra.test' })).s, 403);
  });
  await prueba('stock y apertura desde la gestión', async () => {
    assert.equal((await g('stock', { code: 'GC-001', motivo: 'llegan', cantidad: 5 })).s, 200);
    assert.equal((await g('stock', { code: 'GC-001', motivo: 'rotas', cantidad: 6 })).s, 409); // no baja de 0
    assert.equal((await g('stock', { code: 'GC-001', motivo: 'rotas', cantidad: 1 })).s, 200);
    assert.equal((await g('stock', { code: 'GC-001', motivo: 'corregir', cantidad: 9, antes: 1 })).s, 409); // ha cambiado mientras tanto
    assert.equal((await g('stock', { code: 'GC-001', motivo: 'corregir', cantidad: 3, antes: 4 })).s, 200);
    for (const x of [{ cantidad: -1 }, { cantidad: 1.5 }, { cantidad: 2, motivo: 'inventado' }]) assert.equal((await g('stock', { code: 'GC-001', motivo: 'llegan', ...x })).s, 400);
    await g('stock', { code: 'GC-003', motivo: 'llegan', cantidad: 5 });
    const x = (await g('stock', { code: 'GC-007', motivo: 'llegan', cantidad: 1 })).d;
    assert.deepEqual(x.movimientos.filter((m) => m.code === 'GC-001').map((m) => m.cambio), [-1, -1, 5]);
    assert.equal((await g('tienda', { abrir: true })).d.abierta, true);
    const e = await get('estado');
    assert.deepEqual([e.d.tienda, e.d.prueba, e.d.stock['gc-001'], e.d.stock['gc-002']], ['abierta', true, 3, 0]);
  });

  let s1;
  await prueba('compra: el precio lo pone el servidor, aunque el navegador mienta', async () => {
    const lineas = [{ slug: 'gc-001', qty: 2, price: 0.01 }, { slug: 'gc-003', qty: 1, precio: 1 }];
    assert.equal((await post('pedido', { ...cliente, total: 1, lineas })).s, 409); // solo se cobra lo que de verdad cuesta
    assert.equal(await quedan('gc-001'), 3);
    const r = await post('pedido', { ...cliente, lineas });
    assert.equal(r.s, 200);
    s1 = r.d.sesion;
    const d = sesiones.get(s1).d;
    assert.equal(d['line_items[0][price_data][unit_amount]'], '4900');
    assert.equal(d['line_items[1][price_data][unit_amount]'], '6900');
    assert.equal(d['line_items[0][quantity]'], '2');
    assert.equal(d['shipping_options[0][shipping_rate_data][fixed_amount][amount]'], '495');
    assert.equal(d['payment_intent_data[shipping][address][postal_code]'], '08230');
    assert.ok(!Object.keys(d).some((k) => k.startsWith('payment_method_types')));
    assert.ok(Number(d.expires_at) - Date.now() / 1000 > 1800);
    assert.equal(await quedan('gc-001'), 1);
  });
  await prueba('datos incorrectos: mensaje claro y nada reservado', async () => {
    const con = (x) => post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 1 }], ...x });
    for (const [x, campo] of [[{ email: 'ana@' }, 'email'], [{ zip: '53001' }, 'zip'], [{ zip: '00100' }, 'zip'], [{ zip: '99999' }, 'zip'], [{ address: '' }, 'address'], [{ last: ' ' }, 'name'], [{ terms: false }, 'terms']]) {
      const r = await con(x);
      assert.deepEqual([r.s, r.d.campo], [400, campo]);
    }
    for (const lineas of [[], [{ slug: 'gc-003', qty: -1 }], [{ slug: 'gc-003', qty: 1.5 }], [{ slug: 'no', qty: 1 }], [{ slug: 'gc-003', qty: 11 }]]) assert.equal((await con({ lineas })).s, 400);
    assert.equal(await quedan('gc-003'), 4);
  });
  await prueba('envío: el precio sale del código postal y se cambia en la gestión', async () => {
    const envio = async (zip, qty) => {
      const r = await post('pedido', { ...cliente, zip, lineas: [{ slug: 'gc-003', qty }] });
      assert.equal(r.s, 200);
      const n = Number(sesiones.get(r.d.sesion).d['shipping_options[0][shipping_rate_data][fixed_amount][amount]']);
      const x = sesiones.get(r.d.sesion); x.status = 'expired'; await avisar('checkout.session.expired', x);
      return n;
    };
    for (const [zip, n] of [['28001', 495], ['07001', 795], ['35001', 1495], ['38001', 1495], ['51001', 1495], ['52001', 1495]]) assert.equal(await envio(zip, 1), n);
    const base = { peninsula: [495, 495], baleares: [795, 795], canarias: [1495, 1495], ceuta: [1495, 1495] };
    assert.equal((await g('envios', { ...base, ceuta: [1495] })).s, 400);
    assert.equal((await g('envios', { ...base, ceuta: [-5, 1] })).s, 400);
    await g('envios', { ...base, peninsula: [495, 700] });
    ip++;
    assert.equal((await post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 2 }] })).s, 409); // el cliente veía el precio viejo
    await g('envios', base);
  });
  await prueba('precios: valen en la web al momento, y tu coste no sale de la gestión', async () => {
    assert.equal((await g('precios', { linea: 'zenit', pvp: 6900, antes: 6000, coste: 1234 })).s, 400);
    assert.equal((await g('precios', { linea: 'zenit', pvp: null, antes: null, coste: null })).s, 400);
    assert.equal((await g('precios', { linea: 'zenit', pvp: 5900, antes: 6900, coste: 1234 })).s, 200);
    const e = (await get('estado')).d;
    assert.deepEqual(e.precios.zenit, { pvp: 5900, antes: 6900 });
    assert.ok(!JSON.stringify(e).includes('1234'));
    assert.equal((await post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 1 }] })).s, 409);
    await g('precios', { linea: 'zenit', pvp: 6900, antes: null, coste: null });
  });
  await prueba('sin stock: no vende y no reserva a medias', async () => {
    const r = await post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 1 }, { slug: 'gc-002', qty: 1 }] });
    assert.deepEqual([r.s, r.d.agotadas], [409, ['gc-002']]);
    assert.equal(await quedan('gc-003'), 4);
  });
  await prueba('dos personas a por la última: solo una la consigue', async () => {
    const rs = await Promise.all([1, 2, 3, 4].map((i) => post('pedido', { ...cliente, lineas: [{ slug: 'gc-007', qty: 1 }] }, { 'cf-connecting-ip': `10.1.0.${i}` })));
    assert.deepEqual(rs.map((r) => r.s).sort(), [200, 409, 409, 409]);
    const sesion = rs.find((r) => r.s === 200).d.sesion;
    assert.equal(await quedan('gc-007'), 0);
    // Vuelve atrás y lo intenta otra vez: su propia reserva no le bloquea.
    const r = await post('pedido', { ...cliente, lineas: [{ slug: 'gc-007', qty: 1 }], anterior: sesion });
    assert.equal(r.s, 200);
    assert.equal(sesiones.get(sesion).status, 'expired');
    // Caduca: el stock vuelve, y avisar dos veces no lo suma dos veces.
    const s = sesiones.get(r.d.sesion);
    s.status = 'expired';
    assert.equal(await avisar('checkout.session.expired', s), 200);
    await avisar('checkout.session.expired', s);
    assert.equal(await quedan('gc-007'), 1);
  });
  await prueba('avisos de Stripe falsos o viejos: rechazados', async () => {
    const s = { ...sesiones.get(s1), payment_status: 'paid' };
    assert.equal(await avisar('checkout.session.completed', s, { firma: 'otra' }), 400);
    assert.equal(await avisar('checkout.session.completed', s, { t: Math.floor(Date.now() / 1000) - 900 }), 400);
    assert.equal((await get(`pedido?s=${s1}`)).d.estado, 'pendiente');
  });
  let id;
  await prueba('pago correcto: pedido pagado y un solo email a cada uno', async () => {
    const s = pagar(s1, 'pi_1');
    assert.equal(await avisar('checkout.session.completed', s), 200);
    await avisar('checkout.session.completed', s);
    const p = (await get(`pedido?s=${s1}`)).d;
    id = p.id;
    assert.deepEqual([p.estado, p.total, p.email], ['pagado', 17195, 'a•••@prueba.test']);
    const suyos = correos.filter((c) => c.k.startsWith(id));
    assert.deepEqual(suyos.map((c) => c.to[0]).sort(), ['ana@prueba.test', 'jefe@prueba.test']);
    assert.match(suyos[0].text, /Envío: 4,95[\s\S]*171,95/);
    assert.equal(await quedan('gc-001'), 1);
    assert.equal(await avisar('checkout.session.expired', s), 200); // tarde y fuera de orden: no cambia nada
    assert.equal(await quedan('gc-001'), 1);
  });
  await prueba('volver a pagar un pedido ya pagado: lleva a la confirmación', async () => {
    const r = await post('pedido', { ...cliente, lineas: [{ slug: 'gc-001', qty: 1 }], anterior: s1 });
    assert.equal(r.d.url, `/pedido/gracias?s=${s1}`);
  });
  await prueba('si el aviso de Stripe no llega, la página de gracias lo comprueba sola', async () => {
    const r = await post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 1 }] });
    pagar(r.d.sesion, 'pi_2');
    assert.equal((await get(`pedido?s=${r.d.sesion}`)).d.estado, 'pagado');
  });
  await prueba('pago que se confirma más tarde', async () => {
    const r = await post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 1 }] });
    const s = sesiones.get(r.d.sesion);
    s.status = 'complete';
    await avisar('checkout.session.completed', s);
    assert.equal((await get(`pedido?s=${s.id}`)).d.estado, 'pendiente');
    await avisar('checkout.session.async_payment_succeeded', pagar(s.id, 'pi_3'));
    assert.equal((await get(`pedido?s=${s.id}`)).d.estado, 'pagado');
    assert.equal(await quedan('gc-003'), 2);
  });
  await prueba('Stripe caído: avisa y devuelve el stock', async () => {
    stripeRoto = true;
    assert.equal((await post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 2 }] })).s, 502);
    stripeRoto = false;
    assert.equal(await quedan('gc-003'), 2);
  });
  await prueba('envío: avisa al cliente una sola vez', async () => {
    assert.equal((await g('enviado', { id, seguimiento: 'https://envios.test/1' })).s, 200);
    assert.equal((await g('enviado', { id, seguimiento: 'otro' })).s, 409);
    assert.match(correos.find((c) => c.k === `${id}:enviado`).html, /href="https:\/\/envios.test\/1"/);
  });
  await prueba('desistimiento: acuse con fecha, aunque el pedido no cuadre', async () => {
    const r = await post('desistimiento', { nombre: 'Ana López', pedido: id.toLowerCase(), email: 'ana@prueba.test' });
    assert.equal(r.s, 200);
    const acuse = correos.find((c) => c.k === r.d.referencia);
    assert.equal(acuse.to[0], 'ana@prueba.test');
    assert.ok(acuse.text.includes(r.d.fecha));
    assert.equal((await post('desistimiento', { nombre: '<b>X</b>', pedido: 'GO-NOEXISTE', email: 'x@prueba.test' })).s, 200);
    assert.ok(!correos.at(-2).html.includes('<b>X'));
    const ds = (await get('gestion/datos', { cookie: galleta })).d.desistimientos;
    assert.deepEqual(ds.map((d) => d.coincide).sort(), [0, 1]);
  });
  await prueba('reembolso hecho en Stripe: se refleja en el pedido', async () => {
    await avisar('charge.refunded', { payment_intent: 'pi_1', amount_refunded: 4900 });
    const p = async () => (await get('gestion/datos', { cookie: galleta })).d.pedidos.find((x) => x.id === id);
    assert.deepEqual([(await p()).estado, (await p()).devuelto], ['enviado', 4900]);
    await avisar('charge.refunded', { payment_intent: 'pi_1', amount_refunded: 17195 });
    assert.equal((await p()).estado, 'devuelto');
  });
  await prueba('formularios: se guardan, avisan y paran robots', async () => {
    assert.equal((await post('formulario', { _tipo: 'contacto', nombre: 'Leo', email: 'leo@prueba.test', mensaje: '=HOLA()\nadiós', privacidad: 'aceptada' })).s, 200);
    assert.equal(correos.at(-1).reply_to, 'leo@prueba.test');
    assert.equal((await post('formulario', { _tipo: 'contacto', email: 'leo@prueba.test' })).s, 400);
    const n = correos.length;
    assert.equal((await post('formulario', { _tipo: 'contacto', _gotcha: 'x', email: 'r@prueba.test', privacidad: 'si' })).s, 200);
    assert.equal(correos.length, n);
    assert.equal((await get('gestion/datos', { cookie: galleta })).d.mensajes.length, 1);
  });
  await prueba('lista: particulares y tiendas, sin duplicar, con bienvenida y baja', async () => {
    const alta = (o) => post('formulario', { _tipo: 'novedades', consentimiento: 'si', ...o });
    const gente = async () => (await get('gestion/datos', { cookie: galleta })).d.lista;
    const para = (e) => correos.filter((c) => [c.to].flat().includes(e));
    for (const modelo of ['AIR Black', 'ZENIT Ocean', 'AIR Black']) assert.equal((await alta({ email: 'eva@prueba.test', modelo })).s, 200);
    assert.equal((await alta({ email: 'surf@prueba.test', clase: 'tienda' })).s, 400);
    assert.equal((await alta({ email: 'surf@prueba.test', clase: 'tienda', tienda: '=SURF()', ciudad: 'Tarifa', modelo: 'inventado' })).s, 200);
    assert.equal((await post('formulario', { _tipo: 'novedades', email: 'no@prueba.test' })).s, 400);
    const l = await gente();
    assert.deepEqual(l.map((x) => [x.email, x.clase, x.modelo]).sort(), [['eva@prueba.test', 'particular', 'GC-001,GC-006'], ['surf@prueba.test', 'tienda', '']]);
    assert.ok(!('llave' in l[0]));
    assert.equal(para('eva@prueba.test').length, 1);
    assert.ok(correos.some((c) => c.subject === 'Una tienda se ha apuntado: =SURF()' && c.reply_to === 'surf@prueba.test'));
    assert.ok((await get('gestion/lista.csv', { cookie: galleta })).d.includes(`"'=SURF()"`));
    assert.notEqual((await get('gestion/lista.csv')).s, 200);

    // Aviso: solo a quien toca, una vez, y con el número que se ha visto.
    const aviso = { clase: '', modelo: 'GC-002', nuevos: true, asunto: 'Ya hay <b>AIR</b>', texto: 'Hola:\n\nYa hay.', envio: 'envio-uno' };
    assert.equal((await g('avisar-lista', { ...aviso, n: 2 })).s, 409);
    assert.equal((await g('avisar-lista', { ...aviso, prueba: true })).d.para, 'jefe@prueba.test');
    assert.equal((await gente()).filter((x) => x.avisado).length, 0);
    assert.equal((await g('avisar-lista', { ...aviso, n: 1 })).d.avisados, 1);
    assert.equal(para('eva@prueba.test').length, 1);
    const c = para('surf@prueba.test').at(-1);
    assert.ok(c.html.includes('Ya hay &lt;b&gt;AIR') && c.html.includes('/distribuidores"') && c.reply_to === 'jefe@prueba.test');
    assert.equal((await g('avisar-lista', { ...aviso, n: 1 })).s, 409);
    assert.equal((await g('avisar-lista', { ...aviso, modelo: '', envio: 'envio-dos', n: 1 })).s, 200);
    assert.match(para('eva@prueba.test').at(-1).html, /\/elige"/);

    // Tope diario: la lista espera a mañana, lo demás sigue saliendo.
    const bd = base();
    bd.exec(`WITH RECURSIVE x(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM x WHERE i < 60) INSERT INTO correos (clave, para, asunto, texto, creado, enviado) SELECT 'lista:tope:' || i, 'x', 'x', 'x', unixepoch(), unixepoch() FROM x`);
    await alta({ email: 'tope@prueba.test' });
    assert.equal(para('tope@prueba.test').length, 0);
    assert.equal((await g('correo-prueba', {})).s, 200);
    bd.exec(`DELETE FROM correos WHERE clave LIKE 'lista:tope:%'`);
    await cron();
    assert.equal(para('tope@prueba.test').length, 1);
    await g('lista-quitar', { email: 'tope@prueba.test' });

    // Baja desde el email y desde el botón del programa de correo.
    const k = /baja\?k=([0-9a-f]{32})/.exec(c.text)[1];
    assert.match(c.headers['List-Unsubscribe'], new RegExp(k));
    assert.equal((await fetch(`${WEB}/api/baja?k=${k}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).status, 200);
    assert.deepEqual((await gente()).map((x) => x.email), ['eva@prueba.test']);
    assert.equal((await g('lista-quitar', { email: 'eva@prueba.test' })).d.lista.length, 0);
  });
  await prueba('email caído: no se pierde, sale en el siguiente repaso', async () => {
    correoRoto = true;
    assert.equal((await post('formulario', { _tipo: 'empresa', nombre: 'Club', email: 'club@prueba.test', privacidad: 'si' })).s, 200);
    correoRoto = false;
    assert.ok(!correos.some((c) => c.reply_to === 'club@prueba.test'));
    await cron();
    assert.ok(correos.some((c) => c.reply_to === 'club@prueba.test'));
  });
  await prueba('email de prueba: dice la verdad, salga o no', async () => {
    const r = await g('correo-prueba', {});
    assert.deepEqual([r.s, correos.at(-1).subject], [200, 'Los emails de GOCHIO funcionan']);
    await g('correo-prueba', { tipo: 'revision' });
    assert.deepEqual([correos.at(-1).subject, correos.at(-1).to], ['[Prueba] Toca revisar tus gafas GOCHIO', ['jefe@prueba.test']]);
  });
  await prueba('repaso automático: suelta reservas olvidadas y borra datos viejos', async () => {
    const r = await post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 2 }] });
    assert.equal(await quedan('gc-003'), 0);
    const db = base();
    db.exec(`UPDATE pedidos SET creado = creado - 9 * 86400 WHERE sesion = '${r.d.sesion}'`);
    await cron();
    assert.equal(sesiones.get(r.d.sesion).status, 'expired');
    assert.equal(await quedan('gc-003'), 2);
    assert.deepEqual({ ...db.prepare('SELECT estado, email, direccion FROM pedidos WHERE sesion = ?').get(r.d.sesion) }, { estado: 'caducado', email: '', direccion: '' });
    db.close();
  });
  await prueba('descarga para la gestoría: solo ventas reales', async () => {
    const r = await get('gestion/pedidos.csv', { cookie: galleta });
    assert.match(r.t, /csv/);
    assert.equal(r.d.trim().split('\r\n').length, 1); // aquí todo son pruebas
  });
  await prueba('demasiados pedidos seguidos: freno', async () => {
    const rs = [];
    for (let i = 0; i < 14; i++) rs.push((await post('pedido', { ...cliente, lineas: [] })).s);
    assert.ok(rs.includes(429));
  });
  // --- Tiendas
  let t1, t2, llave, llave2;
  const alm = async () => Object.fromEntries((await get('gestion/datos', { cookie: galleta })).d.stock.map((x) => [x.code, x.unidades]));
  const pon = async (code, n) => g('stock', { code, motivo: 'corregir', cantidad: n, antes: (await alm())[code] });
  const de = (r, id) => r.d.tiendas.find((t) => t.id === id);
  const s = (ruta, datos, c = llave) => post(`tiendas/${ruta}`, datos, c ? { cookie: c } : {});
  const yo = async (c = llave) => (await get('tiendas/datos', { cookie: c })).d.tienda;
  const hay = (t, code) => t.deposito.find((l) => l.code === code)?.qty ?? 0;
  const derivar = (email, clave) => pbkdf2Sync(clave, `gochio:${email}`, 600000, 32, 'sha256').toString('hex');
  const llaveDe = (r) => new URL(r.d.enlace).searchParams.get('llave');
  await prueba('fichas de tienda: solo con contraseña, y un email no sirve para dos', async () => {
    assert.equal((await get('gestion/tiendas')).s, 401);
    assert.equal((await post('gestion/tienda-guardar', { nombre: 'X', tipo: 'compra' })).s, 401);
    for (const x of [{ nombre: '', tipo: 'compra' }, { nombre: 'X' }, { nombre: 'X', tipo: 'compra', descuentoCompra: '100' }]) assert.equal((await g('tienda-guardar', x)).s, 400);
    t1 = (await g('tienda-guardar', { nombre: 'Uno', tipo: 'deposito', email: 'Uno@prueba.test', recargo: true, plazo: '30', notas: 'secreto' })).d.id;
    t2 = (await g('tienda-guardar', { nombre: 'Dos', tipo: 'compra', descuentoCompra: '50', email: 'dos@prueba.test' })).d.id;
    assert.equal((await g('tienda-guardar', { nombre: 'Tres', tipo: 'compra', email: 'uno@prueba.test' })).s, 409);
  });
  await prueba('acceso: la tienda pone su contraseña con un enlace de un solo uso', async () => {
    const clave = derivar('uno@prueba.test', 'una frase mía');
    assert.equal((await s('entrar', { email: 'uno@prueba.test', clave }, null)).s, 401); // aún no tiene
    const viejo = llaveDe(await g('acceso', { tienda: t1 }));
    const l = llaveDe(await g('acceso', { tienda: t1 }));
    assert.equal((await s('invitacion', { llave: viejo }, null)).s, 404); // el último enlace anula el anterior
    assert.equal((await s('invitacion', { llave: l }, null)).d.email, 'uno@prueba.test');
    assert.equal((await s('poner-clave', { llave: l, clave: 'corta' }, null)).s, 400);
    const r = await s('poner-clave', { llave: l, clave }, null);
    assert.match(r.h.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
    llave = r.h.get('set-cookie').split(';')[0];
    assert.equal((await s('poner-clave', { llave: l, clave }, null)).s, 404);
    const db = base();
    assert.ok(!JSON.stringify(db.prepare('SELECT * FROM tiendas').all()).includes(clave)); // no se guarda tal cual
    db.close();
    assert.equal((await s('entrar', { email: 'UNO@prueba.test ', clave }, null)).s, 200);
    assert.equal((await s('entrar', { email: 'uno@prueba.test', clave: derivar('uno@prueba.test', 'otra') }, null)).s, 401);
    // Con y sin cuenta, la misma respuesta: no dice qué emails son de tiendas.
    const [no, si] = [await s('olvidada', { email: 'nadie@prueba.test' }, null), await s('olvidada', { email: 'dos@prueba.test' }, null)];
    assert.deepEqual([no.s, no.d], [si.s, si.d]);
    // Sin contraseña todavía: le llega el enlace para crearla.
    assert.match(correos.findLast((x) => [x.to].flat().includes('dos@prueba.test')).html, /Crear mi contraseña<\/a>/);
    const dos = await s('poner-clave', { llave: llaveDe(await g('acceso', { tienda: t2 })), clave: derivar('dos@prueba.test', 'clave de dos') }, null);
    llave2 = dos.h.get('set-cookie').split(';')[0];
  });
  await prueba('entrar con el enlace y poner la contraseña después', async () => {
    const t0 = (await g('tienda-guardar', { nombre: 'Luego', tipo: 'deposito', email: 'luego@prueba.test' })).d.id;
    const viejo = llaveDe(await g('acceso', { tienda: t0 }));
    const l = llaveDe(await g('acceso', { tienda: t0 }));
    ip++;
    assert.equal((await s('entrar-enlace', { llave: viejo }, null)).s, 404); // al sacar otro, el anterior no vale
    assert.equal((await s('invitacion', { llave: l }, null)).d.conClave, false); // mirarlo no lo gasta
    const c = (await s('entrar-enlace', { llave: l }, null)).h.get('set-cookie').split(';')[0];
    assert.equal((await s('entrar-enlace', { llave: l }, null)).s, 404); // un solo uso
    assert.equal((await get('tiendas/datos', { cookie: c })).d.tienda.conClave, false);
    assert.equal((await s('mi-clave', { clave: derivar('luego@prueba.test', 'mi clave nueva') }, null)).s, 401);
    const c2 = (await s('mi-clave', { clave: derivar('luego@prueba.test', 'mi clave nueva') }, c)).h.get('set-cookie').split(';')[0];
    assert.equal((await get('tiendas/datos', { cookie: c })).s, 401); // la sesión del enlace se cierra
    assert.equal((await get('tiendas/datos', { cookie: c2 })).d.tienda.conClave, true);
    assert.equal((await s('mi-clave', { clave: '0'.repeat(64) }, c2)).s, 409); // cambiarla exige el email
    assert.equal((await s('entrar', { email: 'luego@prueba.test', clave: derivar('luego@prueba.test', 'mi clave nueva') }, null)).s, 200);
    // Con contraseña puesta, un enlace ya no sirve para saltársela.
    assert.equal((await s('entrar-enlace', { llave: llaveDe(await g('acceso', { tienda: t0 })) }, null)).s, 409);
    await g('tienda-guardar', { id: t0, nombre: 'Luego', tipo: 'deposito', email: 'luego@prueba.test', activa: false });
  });
  await prueba('cambiar la contraseña cierra las sesiones abiertas, y adivinarla se frena', async () => {
    const vieja = llave;
    await s('olvidada', { email: 'uno@prueba.test' }, null);
    const c = correos.findLast((x) => [x.to].flat().includes('uno@prueba.test'));
    const l = /llave=(\w+)/.exec(c.text)[1];
    llave = (await s('poner-clave', { llave: l, clave: derivar('uno@prueba.test', 'nueva clave') }, null)).h.get('set-cookie').split(';')[0];
    assert.equal((await get('tiendas/datos', { cookie: vieja })).s, 401);
    assert.equal((await get('tiendas/datos', { cookie: llave })).s, 200);
    const rs = [];
    for (let i = 0; i < 12; i++) { ip++; rs.push((await s('entrar', { email: 'uno@prueba.test', clave: '0'.repeat(64) }, null)).s); }
    assert.ok(rs.includes(429)); // aunque cambie de conexión
  });
  await prueba('la tienda ve solo lo suyo, nunca tus notas ni la gestión', async () => {
    const r = await get('tiendas/datos', { cookie: llave });
    assert.equal(r.d.tienda.nombre, 'Uno');
    assert.ok(!/secreto|Dos|clave"/.test(JSON.stringify(r.d)));
    assert.equal((await get('gestion/datos', { cookie: llave })).s, 401);
    assert.equal((await get('tiendas/datos', { cookie: llave.replace(t1, t2) })).s, 401);
  });
  await prueba('depósito: pide, sale con albarán, y cuenta cuando la tienda lo recibe', async () => {
    await pon('GC-007', 10); await pon('GC-003', 5);
    assert.equal((await s('pedir', { lineas: {} })).s, 400);
    assert.equal((await s('pedir', { lineas: { 'GC-007': 1.5 } })).s, 400);
    assert.equal((await s('pedir', { lineas: { 'GC-007': 1, 'GC-003': 6 } })).s, 409);
    assert.equal((await alm())['GC-007'], 10); // no se queda a medias
    const { pedido } = (await s('pedir', { lineas: { 'GC-007': 6, 'GC-003': 5 }, nota: 'pronto' })).d;
    assert.match(correos.find((c) => c.k === `${pedido}:recibido`).text, /6 × [\s\S]*Nota: pronto/);
    assert.equal(correos.find((c) => c.k === `${pedido}:nuevo`).to[0], 'jefe@prueba.test');
    const a = (await get('gestion/datos', { cookie: galleta })).d.stock;
    assert.deepEqual(a.filter((x) => ['GC-003', 'GC-007'].includes(x.code)).map((x) => [x.unidades, x.reservadas >= 5]), [[4, true], [0, true]]); // en el orden del catálogo: ALBA antes que ZENIT
    assert.equal(await quedan('gc-003'), 0); // la web ya no las vende
    assert.equal((await s('recibido', { id: pedido })).s, 409); // aún no ha salido
    const p = de(await g('tienda-enviar', { id: pedido, seguimiento: 'X1' }), t1).pedidos[0];
    assert.match(p.albaran, /^ALB-\d{4}-0001$/);
    assert.equal((await g('tienda-enviar', { id: pedido })).s, 409);
    assert.equal(hay(await yo(), 'GC-007'), 0);
    assert.equal((await s('recibido', { id: pedido }, llave2)).s, 409); // otra tienda no puede
    await s('recibido', { id: pedido });
    assert.equal(hay(await yo(), 'GC-007'), 6);
    assert.equal((await g('tienda-anular', { id: pedido })).s, 409);
    const otro = (await s('pedir', { lineas: { 'GC-007': 2 } })).d.pedido;
    await g('tienda-anular', { id: otro });
    assert.equal((await alm())['GC-007'], 4);
    assert.equal((await g('tienda-recoger', { tienda: t1, lineas: { 'GC-007': 7 } })).s, 409);
    await g('tienda-recoger', { tienda: t1, lineas: { 'GC-007': 1 } });
    assert.deepEqual([hay(await yo(), 'GC-007'), (await alm())['GC-007']], [5, 5]);
  });
  await prueba('«He vendido 1»: resta, se deshace y nunca baja de cero', async () => {
    const v = (await s('vendida', { code: 'GC-007' })).d;
    assert.deepEqual([hay(v.tienda, 'GC-007'), v.tienda.vendidas.uds], [4, 1]);
    assert.equal((await s('deshacer', { id: v.venta }, llave2)).s, 409);
    assert.equal(hay((await s('deshacer', { id: v.venta })).d.tienda, 'GC-007'), 5);
    assert.equal((await s('vendida', { code: 'GC-001' })).s, 409);
    const rs = await Promise.all(Array.from({ length: 7 }, () => s('vendida', { code: 'GC-003' })));
    assert.equal(rs.filter((r) => r.s === 200).length, 5);
    for (const r of rs.filter((x) => x.s === 200).slice(1)) await s('deshacer', { id: r.d.venta });
    assert.equal(hay(await yo(), 'GC-003'), 4);
    assert.equal((await alm())['GC-007'], 5); // vender en la tienda no toca tu almacén
  });
  await prueba('revisión: compara lo que debería haber con lo que hay, y las dudas las decides tú', async () => {
    const debe = { 'GC-003': 4, 'GC-007': 5 };
    assert.equal((await s('revisar', { debe, hay: { 'GC-003': 4 }, aparte: {} })).s, 400); // falta contar una
    assert.equal((await s('revisar', { debe: { ...debe, 'GC-007': 9 }, hay: debe })).s, 409); // miraba números viejos
    assert.equal((await s('revisar', { debe, hay: debe })).s, 409); // una página vieja no factura sin avisar
    assert.equal((await s('revisar', { debe, hay: { 'GC-003': 4, 'GC-007': 3 }, aparte: { 'GC-007': { n: 1 } } })).s, 400); // no dice qué pasó
    assert.equal((await s('revisar', { debe, hay: { 'GC-003': 4, 'GC-007': 3 }, aparte: { 'GC-007': { n: 3, motivo: 'rota' } } })).s, 400); // más de las que faltan
    assert.equal((await s('revisar', { debe, hay: { 'GC-003': 6, 'GC-007': 5 }, aparte: {} })).s, 409); // hay más de las posibles
    const r = await s('revisar', { debe, hay: { 'GC-003': 3, 'GC-007': 2 }, aparte: { 'GC-007': { n: 1, motivo: 'devuelta' } } });
    // Lo que falta es venta (1 ZENIT más la ya apuntada, y 2 ALBA); la devuelta queda aparte.
    assert.deepEqual([r.s, r.d.dudas, r.d.tienda.revisiones[0].uds, r.d.tienda.revisiones[0].detalle.motivos], [200, true, 4, { 'GC-007': 'devuelta' }]);
    const id = r.d.tienda.revisiones[0].id;
    assert.equal((await g('facturar', { id, numero: 'F-1' })).s, 409); // antes, decidir
    assert.equal((await g('dudas', { id, decide: {} })).s, 400);
    const antes = (await alm())['GC-007'];
    const x = de(await g('dudas', { id, decide: { 'GC-007': 'stock' } }), t1);
    assert.equal((await alm())['GC-007'], antes + 1); // vuelve a tu almacén y no se cobra
    assert.deepEqual([hay(x, 'GC-007'), x.revisiones[0].uds, x.revisiones[0].total], [2, 4, null]); // sin descuento no se inventa
    assert.equal((await g('dudas', { id, decide: { 'GC-007': 'cobrar' } })).s, 409);
    assert.equal((await g('facturar', { id, numero: 'F-1' })).s, 409);
    const ficha = { id: t1, nombre: 'Uno', tipo: 'deposito', email: 'uno@prueba.test', recargo: true, plazo: '30' };
    const y = de(await g('tienda-guardar', { ...ficha, descuento: '40' }), t1).revisiones[0];
    // ZENIT 69 € → 57,02 sin IVA → 34,21. ALBA 79 € → 65,29 → 39,17. Dos de cada.
    assert.deepEqual([y.base, y.iva, y.re, y.total], [14676, 3082, 763, 18521]);
    const PDF = Buffer.from('%PDF-1.4 prueba').toString('base64');
    assert.equal((await g('facturar', { id, numero: 'F-1', pdf: 'PHNjcmlwdD4=' })).s, 400);
    const f = de(await g('facturar', { id, numero: 'F-1', pdf: PDF }), t1).revisiones[0];
    assert.equal(f.vence - f.facturado, 30 * 86400);
    assert.equal((await g('facturar', { id, numero: 'F-2' })).s, 409);
    await g('tienda-guardar', { ...ficha, descuento: '10' });
    const z = await yo();
    assert.equal(z.revisiones[0].total, 18521); // lo facturado no cambia
    assert.deepEqual([(await get(`tiendas/factura?ref=${id}`, { cookie: llave })).t, (await get(`tiendas/factura?ref=${id}`, { cookie: llave2 })).s, (await get(`gestion/factura?ref=${id}`, { cookie: galleta })).t], ['application/pdf', 404, 'application/pdf']);
    assert.ok(de(await g('cobrado', { id }), t1).revisiones[0].cobrado);
  });
  await prueba('todo cuadra: sin ventas no hay factura; y el aviso de los 15 días sale una vez', async () => {
    const debe = { 'GC-003': 3, 'GC-007': 2 };
    const r = await s('revisar', { debe, hay: debe, aparte: {} });
    assert.equal(r.d.tienda.revisiones[0].uds, 0);
    assert.equal((await g('facturar', { id: r.d.tienda.revisiones[0].id, numero: 'F-9' })).s, 409);
    const db = base();
    db.exec(`UPDATE revisiones SET creado = creado - 16 * 86400`);
    db.close();
    await cron(); await cron();
    const toca = () => correos.filter((c) => /revisar tus gafas GOCHIO/.test(c.subject) && [c.to].flat().includes('uno@prueba.test'));
    assert.equal(toca().length, 1);
    assert.ok(/ir=revisar/.test(toca()[0].text) && />Contar mis gafas<\/a>/.test(toca()[0].html) && !toca()[0].text.includes('[Contar'));
    // A los 3 días, un segundo aviso y ninguno más.
    const db2 = base();
    db2.exec(`UPDATE revisiones SET creado = creado - 3 * 86400`);
    const nueva = db2.prepare(`SELECT creado + 15 * 86400 AS r FROM revisiones WHERE tienda = '${t1}' ORDER BY creado DESC, rowid DESC LIMIT 1`).get().r;
    db2.exec(`UPDATE correos SET clave = 'revisa:${t1}:${nueva}', enviado = enviado - 3 * 86400 WHERE clave LIKE 'revisa:${t1}:%'`);
    db2.close();
    await cron(); await cron();
    assert.deepEqual(toca().map((c) => c.subject), ['Toca revisar tus gafas GOCHIO', 'Te falta revisar tus gafas GOCHIO']);
  });
  await prueba('compra directa: pide, se factura el pedido, sin stock ni revisiones', async () => {
    const r = await s('pedir', { lineas: { 'GC-007': 2 } }, llave2);
    const p = r.d.tienda.pedidos[0];
    assert.deepEqual([p.lineas[0].precio, p.base, p.re], [3264, 6528, 0]); // 79 / 1,21 a la mitad
    assert.equal((await alm())['GC-007'], 4);
    await g('tienda-enviar', { id: p.id });
    const x = (await s('recibido', { id: p.id }, llave2)).d.tienda;
    assert.deepEqual([x.deposito, x.revisar, x.pedidos[0].albaran.endsWith('-0003')], [[], null, true]);
    assert.equal((await s('vendida', { code: 'GC-007' }, llave2)).s, 409);
    assert.equal((await s('revisar', { debe: {}, hay: {} }, llave2)).s, 409);
    await g('tienda-guardar', { id: t2, nombre: 'Dos', tipo: 'compra', descuentoCompra: '20', email: 'dos@prueba.test' });
    assert.equal((await yo(llave2)).pedidos[0].base, 6528); // el precio quedó fijado al pedir
    assert.equal((await g('facturar', { id: p.id, numero: 'F-1' })).s, 409); // número repetido
    assert.equal(de(await g('facturar', { id: p.id, numero: 'F-2' }), t2).pedidos[0].factura, 'F-2');
    assert.equal((await g('tienda-guardar', { id: t1, nombre: 'Uno', tipo: 'compra', email: 'uno@prueba.test' })).s, 200); // aunque tenga depósito: el próximo pedido será compra
  });
  await prueba('productos añadidos: solo en la gestión y en la tienda elegida, nunca en la web', async () => {
    const foto = 'data:image/jpeg;base64,AAAA';
    for (const x of [{ pvp: 5000 }, { nombre: 'X' }, { nombre: 'X', pvp: 50 }, { nombre: 'X', pvp: 5000, foto: 'data:image/svg+xml;base64,AAAA' }, { nombre: 'X', pvp: 5000, cantidad: 1.5 }]) assert.equal((await g('producto', x)).s, 400);
    assert.equal((await post('gestion/producto', { nombre: 'X', pvp: 5000 })).s, 401);
    const r = await g('producto', { nombre: 'Del año pasado', pvp: 5000, coste: 1234, foto, tiendas: [t2, 'T-NOEXIS'], cantidad: 8 });
    assert.equal(r.s, 200);
    const code = r.d.code;
    assert.deepEqual([r.d.stock.at(-1).nombre, r.d.stock.at(-1).unidades, r.d.stock.at(-1).tiendas], ['Del año pasado', 8, [t2]]);
    // En la web: ni aparece ni se puede comprar.
    assert.ok(!JSON.stringify((await get('estado')).d).toLowerCase().includes(code.toLowerCase()));
    ip++;
    assert.equal((await post('pedido', { ...cliente, total: 5495, lineas: [{ slug: code.toLowerCase(), qty: 1 }] })).s, 400);
    // La tienda elegida lo ve, sin tu coste. La otra no lo ve ni lo puede pedir.
    const dos = (await get('tiendas/datos', { cookie: llave2 })).d;
    assert.ok(dos.productos.some((p) => p.code === code && p.pvp === 5000) && dos.fotos[code] === foto && !JSON.stringify(dos).includes('1234'));
    assert.ok(!JSON.stringify((await get('tiendas/datos', { cookie: llave })).d).includes(code));
    ip++;
    assert.equal((await s('pedir', { lineas: { [code]: 1 } })).s, 400);
    // Autónomo en depósito que se queda el 25 %: de 50 € paga 30,99 + IVA = 37,50.
    const t3 = (await g('tienda-guardar', { nombre: 'Bicis', razon: 'Nombre Apellido', nif: '00000000T', tipo: 'deposito', descuento: '25', email: 'bicis@prueba.test' })).d.id;
    await g('tienda-pedido', { tienda: t3, lineas: { [code]: 3 }, entregado: true });
    assert.equal((await alm())[code], 5);
    const rev = de(await g('tienda-revisar', { tienda: t3, debe: { [code]: 3 }, hay: { [code]: 1 }, aparte: {} }), t3).revisiones[0];
    assert.deepEqual([rev.lineas[0].precio, rev.base, rev.total], [3099, 6198, 7500]);
    // El albarán se manda por email con los datos del autónomo.
    const p = de(await get('gestion/tiendas', { cookie: galleta }), t3).pedidos[0];
    assert.equal((await g('albaran-email', { id: p.id })).s, 200);
    const c = correos.findLast((x) => [x.to].flat().includes('bicis@prueba.test'));
    assert.ok(c.subject.includes(p.albaran) && c.text.includes('Nombre Apellido · DNI/NIF 00000000T') && c.text.includes('3 × Del año pasado'));
    // Ver lo que ve la tienda, aunque aún no tenga contraseña. Solo desde la gestión.
    assert.equal((await post('gestion/ver-como', { tienda: t3 })).s, 401);
    const como = (await g('ver-como', { tienda: t3 })).h.get('set-cookie').split(';')[0];
    assert.equal((await yo(como)).nombre, 'Bicis');
    assert.equal((await get('gestion/datos', { cookie: como })).s, 401);
    // Retirado: ya no se puede pedir, pero lo que queda en depósito sigue contando.
    await g('producto', { code, nombre: 'Del año pasado', pvp: 6000, tiendas: [t2, t3], activo: false });
    const x = (await get('tiendas/datos', { cookie: como })).d;
    assert.ok(!x.productos.some((y) => y.code === code) && hay(x.tienda, code) === 1 && x.fotos[code] === foto);
  });
  await prueba('otra empresa factura algunos productos: gafas de antes, albarán y cuentas sin mezclar', async () => {
    const nueva = async (nombre) => (await g('producto', { nombre, pvp: 5000, cantidad: 9 })).d.code;
    const [a, b] = [await nueva('Vieja A'), await nueva('Vieja B')];
    assert.equal((await g('otra', { nombre: 'Otra SL', codes: [a] })).s, 400); // faltan datos
    const o = (await g('otra', { nombre: 'Otra SL', nif: 'B00000000', direccion: 'Calle 1', codes: [a, b, 'GC-003'] })).d.otra;
    assert.deepEqual(o.codes, [a, b]); // lo de la web siempre es de GOCHIO
    const t4 = (await g('tienda-guardar', { nombre: 'Cuatro', tipo: 'deposito', descuento: '25', email: 'cuatro@prueba.test' })).d.id;
    const antes = correos.length;
    const x = de(await g('tienda-pedido', { tienda: t4, lineas: { [a]: 2, [b]: 1 }, previo: true, nota: 'Albarán viejo' }), t4);
    assert.deepEqual([hay(x, a), hay(x, b), x.pedidos[0].albaran, x.pedidos[0].estado, (await alm())[a], correos.length], [2, 1, null, 'recibido', 9, antes]);
    await pon('GC-003', 5);
    const y = de(await g('tienda-pedido', { tienda: t4, lineas: { [a]: 1, 'GC-003': 2 }, entregado: true }), t4);
    const alb = y.pedidos.filter((p) => p.albaran);
    assert.deepEqual([alb.length, new Set(alb.map((p) => p.albaran)).size, alb.map((p) => p.emisor?.nombre ?? '').sort()], [2, 2, ['', 'Otra SL']]);
    const p = alb.find((q) => q.emisor);
    await g('albaran-email', { id: p.id });
    const c = correos.findLast((m) => [m.to].flat().includes('cuatro@prueba.test')).text;
    assert.ok(c.includes('De: Otra SL · NIF B00000000') && c.includes('siguen siendo de Otra SL'));
    // Una revisión con gafas de las dos y dudas en las dos: dos cuentas, cada una con lo suyo.
    const debe = { 'GC-003': 2, [a]: 3, [b]: 1 };
    const r = de(await g('tienda-revisar', { tienda: t4, debe, hay: { 'GC-003': 0, [a]: 1, [b]: 0 }, aparte: { 'GC-003': { n: 1, motivo: 'rota' }, [a]: { n: 1, motivo: 'nose' } } }), t4);
    const rs = r.revisiones;
    assert.deepEqual(rs.map((q) => [q.emisor?.nombre ?? '', q.uds, q.estado]).sort(), [['', 1, 'dudas'], ['Otra SL', 2, 'dudas']]);
    assert.deepEqual(rs.find((q) => q.emisor).lineas.map((l) => [l.code, l.qty]), [[a, 1], [b, 1]]);
    assert.equal(r.vendidas.uds, 0);
  });
  await prueba('facturas de GOCHIO: con todos los datos, correlativas, congeladas y con su PDF por email', async () => {
    const PDF = Buffer.from('%PDF-1.4 prueba').toString('base64');
    await pon('GC-005', 9);
    const f = { nombre: 'Seis', razon: 'Ana', nif: '00000000T', direccion: 'Calle 1', cp: '08230', ciudad: 'Matadepera', tipo: 'compra', plazo: '30', email: 'seis@prueba.test' };
    const t6 = (await g('tienda-guardar', f)).d.id;
    const compra = async () => (await g('tienda-pedido', { tienda: t6, lineas: { 'GC-005': 2 }, entregado: true })).d.pedido;
    const [p1, p2] = [await compra(), await compra()];
    const emitir = (id) => g('facturar', { id, emitir: true });
    assert.match((await emitir(p1)).d.error, /Ajustes/); // faltan los datos de quien factura
    assert.equal((await g('casa', { iban: 'ES9121000418450200051333' })).s, 400);
    const casa = (await g('casa', { nombre: 'Nombre De Prueba', nif: '00000000t', direccion: 'Calle 2, Terrassa', iban: 'ES91 2100 0418 4502 0005 1332' })).d.casa;
    assert.deepEqual([casa.nif, casa.iban], ['00000000T', 'ES9121000418450200051332']);
    assert.match((await emitir(p1)).d.error, /apellidos/);
    await g('tienda-guardar', { ...f, id: t6, razon: 'Ana López' });
    assert.equal((await g('facturar', { id: p1, numero: 'go-2020-0001' })).s, 400); // esa serie es solo de aquí
    // Las dos a la vez: números seguidos, sin repetir.
    const [r1, r2] = await Promise.all([emitir(p1), emitir(p2)]);
    assert.deepEqual([r1.s, r2.s, (await emitir(p1)).s], [200, 200, 409]);
    const facturas = de(await get('gestion/tiendas', { cookie: galleta }), t6).pedidos.map((p) => p.emitida);
    assert.deepEqual(facturas.map((x) => x.numero.slice(-4)).sort(), ['0001', '0002']);
    // Cambiar después la tienda o tus datos no toca lo emitido.
    await g('tienda-guardar', { ...f, id: t6, razon: 'Otra Persona', descuentoCompra: '10' });
    await g('casa', { nombre: 'Otro Nombre', nif: '1', direccion: 'X' });
    const e = de(await get('gestion/tiendas', { cookie: galleta }), t6).pedidos.find((p) => p.id === p1);
    // ZENIT 69 € → 57,02 sin IVA → 35 % → 37,07.
    assert.deepEqual([e.factura, e.emitida.cliente.razon, e.emitida.emisor.nombre, e.emitida.base, e.emitida.iva, e.emitida.total, e.total, e.emitida.lineas[0].lente], [e.emitida.numero, 'Ana López', 'Nombre De Prueba', 7414, 1557, 8971, 8971, 'Polarizada']);
    // Email con el PDF dentro. Solo de facturas hechas aquí.
    assert.equal((await g('factura-email', { id: p1 })).s, 409);
    assert.equal((await g('factura-email', { id: p1, pdf: PDF })).s, 200);
    const c = correos.findLast((x) => [x.to].flat().includes('seis@prueba.test'));
    assert.deepEqual([c.subject, c.attachments], [`Factura ${e.factura} de GOCHIO`, [{ filename: `Factura-${e.factura}.pdf`, content: PDF }]]);
    await g('albaran-email', { id: p1, pdf: PDF });
    const alb = correos.at(-1);
    assert.deepEqual([[alb.to].flat(), alb.attachments[0].filename], [['seis@prueba.test'], `${e.albaran}.pdf`]);
    // Con el PDF, el email es corto: tabla de gafas y sin DNI. La prueba va a tu buzón y no a la tienda.
    assert.ok(/<table width[^]*Lente polarizada · GC-00\d/.test(alb.html) && !alb.text.includes('DNI/NIF'));
    const pr = (await g('albaran-email', { id: p1, pdf: PDF, prueba: true })).d;
    const cp = correos.at(-1);
    assert.deepEqual([pr.para, pr.enviado, [cp.to].flat(), cp.subject, cp.text === alb.text], ['jefe@prueba.test', true, ['jefe@prueba.test'], `[Prueba] ${alb.subject}`, true]);
    // La tienda ve su factura y el tipo de lente, pero no tu IBAN suelto.
    const como = (await g('ver-como', { tienda: t6 })).h.get('set-cookie').split(';')[0];
    const d = (await get('tiendas/datos', { cookie: como })).d;
    assert.deepEqual([d.tienda.pedidos.filter((p) => p.emitida).length, 'iban' in d.casa, d.productos.filter((p) => p.lente === 'Fotocromática').length], [2, false, 2]);
    // Las de la otra empresa no se emiten aquí.
    const otra = de(await get('gestion/tiendas', { cookie: galleta }), t6) && (await g('producto', { nombre: 'Suya', pvp: 5000, cantidad: 5 })).d.code;
    const LOGO = 'data:image/jpeg;base64,/9j/4AAQ';
    const codes = (await get('gestion/datos', { cookie: galleta })).d.otra.codes;
    assert.equal((await g('otra', { nombre: 'Otra SL', nif: 'B00000000', direccion: 'Calle 1', codes: [...codes, otra], logo: 'data:image/svg+xml;base64,PHN2Zz4=' })).s, 400);
    await g('otra', { nombre: 'Otra SL', nif: 'B00000000', direccion: 'Calle 1', codes: [...codes, otra], logo: LOGO });
    assert.equal((await g('otra', { nombre: 'Otra SL', nif: 'B00000000', direccion: 'Calle 1', codes: [...codes, otra] })).d.otra.logo, LOGO); // sin tocarlo, se queda
    const po = (await g('tienda-pedido', { tienda: t6, lineas: { [otra]: 1 }, entregado: true, tipo: 'compra' })).d.pedido;
    assert.match((await emitir(po)).d.error, /otra empresa/);
  });
  await prueba('primera tanda en depósito y después compra; lo de «siempre en depósito» no la gasta', async () => {
    await pon('GC-001', 20);
    const f = { nombre: 'Cinco', tipo: 'deposito', descuento: '25', email: 'cinco@prueba.test' };
    assert.equal((await g('tienda-guardar', { ...f, descuento: '70' })).s, 400);
    assert.equal((await g('tienda-guardar', { ...f, descuentoCompra: '51' })).s, 400);
    const t5 = (await g('tienda-guardar', f)).d.id;
    const code = (await g('producto', { nombre: 'Fija', pvp: 5000, cantidad: 9, siempre: true, tiendas: [t5] })).d.code;
    const c5 = (await g('ver-como', { tienda: t5 })).h.get('set-cookie').split(';')[0];
    ip++;
    assert.equal((await s('pedir', { lineas: { [code]: 1 } }, c5)).d.tienda.tipo, 'deposito'); // no gasta la tanda
    const uno = (await s('pedir', { lineas: { 'GC-001': 2 } }, c5)).d;
    assert.deepEqual([uno.tienda.pedidos[0].tipo, uno.tienda.tipo], ['deposito', 'compra']);
    assert.equal(de(await g('tienda-anular', { id: uno.pedido }), t5).tipo, 'deposito'); // anulada: la recupera
    await s('pedir', { lineas: { 'GC-001': 2 } }, c5);
    // El siguiente se parte solo: lo fijo en depósito, lo demás comprado al 35 %.
    const x = (await s('pedir', { lineas: { [code]: 1, 'GC-001': 3 } }, c5)).d.tienda;
    const compra = x.pedidos.find((p) => p.tipo === 'compra');
    assert.deepEqual([x.pedidos.slice(0, 2).map((p) => p.tipo).sort(), compra.uds, compra.base], [['compra', 'deposito'], 3, 3 * 2632]); // 49 / 1,21 × 0,65
    assert.deepEqual([x.precios['GC-001'], x.preciosDep['GC-001'], x.modos[code]], [2632, 3037, 'deposito']);
    // Tú puedes darle otra tanda a mano sin cambiar lo que toca después.
    const y = de(await g('tienda-pedido', { tienda: t5, tipo: 'deposito', lineas: { 'GC-001': 1 }, entregado: true }), t5);
    assert.deepEqual([y.pedidos[0].tipo, y.tipo, hay(y, 'GC-001')], ['deposito', 'compra', 1]);
    assert.ok(y.revisar); // aunque ya compre, lo que tiene en depósito se revisa
  });
  await prueba('cambiar el email o dar de baja la tienda le cierra la puerta', async () => {
    await g('tienda-guardar', { id: t2, nombre: 'Dos', tipo: 'compra', descuentoCompra: '20', email: 'otro@prueba.test' });
    assert.equal((await get('tiendas/datos', { cookie: llave2 })).s, 401);
    await g('tienda-guardar', { id: t1, nombre: 'Uno', tipo: 'deposito', email: 'uno@prueba.test', activa: false });
    assert.equal((await get('tiendas/datos', { cookie: llave })).s, 401);
  });
  await prueba('publicar los datos del titular abre la web a Google; quitarlos la cierra', async () => {
    const ver = (r, h = {}) => fetch(WEB + r, { headers: h }).then(async (x) => ({ s: x.status, h: x.headers, t: await x.text() }));
    const antes = await ver('/legal/aviso-legal/');
    assert.ok(antes.t.includes('noindex') && antes.h.get('x-frame-options') === 'DENY');
    assert.ok((await ver('/robots.txt')).t.includes('Disallow: /\n'));
    await g('casa', { nombre: 'Ana <b>& Co', nif: '12345678A', direccion: 'Calle 2, Terrassa', iban: 'ES91 2100 0418 4502 0005 1332' });
    assert.ok(!(await ver('/legal/aviso-legal/')).t.includes('Calle 2')); // guardarlos no los publica
    assert.equal((await g('publicar', { si: true })).s, 400); // letra equivocada
    await g('casa', { nombre: 'Ana <b>& Co', nif: '12345678Z', direccion: 'Calle 2, Terrassa', iban: 'ES91 2100 0418 4502 0005 1332' });
    assert.equal((await post('gestion/publicar', { si: true })).s, 401); // solo el titular
    const d = (await g('publicar', { si: true })).d;
    assert.ok(d.publica && !d.faltaFicha.some((x) => x.includes('del titular')));
    for (const r of ['aviso-legal', 'condiciones', 'privacidad']) {
      const x = await ver(`/legal/${r}/`, antes.h.get('etag') ? { 'if-none-match': antes.h.get('etag') } : {});
      assert.equal(x.s, 200);
      assert.ok(x.t.includes('Ana &lt;b&gt;&amp; Co') && x.t.includes('12345678Z') && x.t.includes('Calle 2, Terrassa'), r);
      assert.ok(!/noindex|%nombre%|data-legal|ES91/.test(x.t), r);
      assert.equal(x.h.get('x-frame-options'), 'DENY');
    }
    assert.ok((await ver('/robots.txt')).t.includes('Sitemap: https://gochio.com/sitemap.xml'));
    const mapa = (await ver('/sitemap.xml')).t.match(/<loc>https:\/\/gochio.com(.*?)<\/loc>/g).map((x) => x.slice(23, -6));
    assert.ok(mapa.length > 20 && !mapa.some((x) => /gestion|profesionales|carrito|pedido|baja/.test(x)));
    for (const r of mapa) { const x = await ver(r); assert.ok(x.s === 200 && !x.t.includes('noindex'), r); }
    for (const r of ['/gestion/', '/profesionales/', '/carrito/', '/pedido/gracias/', '/lista/baja/']) assert.ok((await ver(r)).t.includes('noindex'), r);
    const no = await ver('/no-existe');
    assert.ok(no.s === 404 && no.t.includes('noindex'));
    assert.equal((await g('casa', { nombre: '', nif: '12345678Z', direccion: 'X' })).s, 400); // publicados no se dejan a medias
    await g('publicar', { si: false });
    const fin = await ver('/legal/aviso-legal/');
    assert.ok(fin.t.includes('noindex') && !fin.t.includes('12345678Z'));
  });
  await prueba('cerrar la venta', async () => {
    assert.equal((await g('tienda', { abrir: false })).d.abierta, false);
    assert.equal((await get('estado')).d.tienda, 'cerrada');
  });
  console.log(`\n${ok} pruebas correctas`);
}
export { WEB, CLAVE, sesiones, pagar, avisar, post, get, correos };
if (process.argv[1] === import.meta.filename) {
  try { await todo(); } catch (e) { console.error(e, '\n', log.slice(-3000)); process.exitCode = 1; } finally { cerrar(); }
}
