// Prueba la tienda de principio a fin en local, sin internet: Stripe y Resend son dobles.
// Uso: npm run pruebas
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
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
const post = (ruta, datos, h = {}) => fetch(`${WEB}/api/${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: WEB, 'cf-connecting-ip': `10.0.0.${ip}`, ...h }, body: JSON.stringify(datos) }).then(async (r) => ({ s: r.status, h: r.headers, d: await r.json() }));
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
    assert.equal((await post('gestion/stock', { code: 'GC-001', unidades: 5, antes: 0 })).s, 401);
    for (let i = 0; i < 8; i++) assert.equal((await post('gestion/entrar', { clave: 'mala' })).s, 401);
    assert.equal((await post('gestion/entrar', { clave: CLAVE })).s, 429);
    ip++;
    const r = await post('gestion/entrar', { clave: CLAVE });
    assert.equal(r.s, 200);
    assert.match(r.h.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
    galleta = r.h.get('set-cookie').split(';')[0];
  });
  await prueba('no acepta peticiones de otras webs', async () => {
    assert.equal((await post('pedido', {}, { origin: 'https://otra.test' })).s, 403);
  });
  await prueba('stock y apertura desde la gestión', async () => {
    assert.equal((await g('stock', { code: 'GC-001', unidades: 3, antes: 0 })).s, 200);
    assert.equal((await g('stock', { code: 'GC-001', unidades: 9, antes: 1 })).s, 409);
    assert.equal((await g('stock', { code: 'GC-001', unidades: -1, antes: 3 })).s, 400);
    await g('stock', { code: 'GC-003', unidades: 5, antes: 0 });
    await g('stock', { code: 'GC-007', unidades: 1, antes: 0 });
    assert.equal((await g('tienda', { abrir: true })).d.abierta, true);
    const e = await get('estado');
    assert.deepEqual([e.d.tienda, e.d.prueba, e.d.stock['gc-001'], e.d.stock['gc-002']], ['abierta', true, 3, 0]);
  });

  let s1;
  await prueba('compra: el precio lo pone el servidor, aunque el navegador mienta', async () => {
    const r = await post('pedido', { ...cliente, total: 1, lineas: [{ slug: 'gc-001', qty: 2, price: 0.01 }, { slug: 'gc-003', qty: 1, precio: 1 }] });
    assert.equal(r.s, 200);
    s1 = r.d.sesion;
    const d = sesiones.get(s1).d;
    assert.equal(d['line_items[0][price_data][unit_amount]'], '4900');
    assert.equal(d['line_items[1][price_data][unit_amount]'], '6900');
    assert.equal(d['line_items[0][quantity]'], '2');
    assert.equal(d['payment_intent_data[shipping][address][postal_code]'], '08230');
    assert.ok(!Object.keys(d).some((k) => k.startsWith('payment_method_types')));
    assert.ok(Number(d.expires_at) - Date.now() / 1000 > 1800);
    assert.equal(await quedan('gc-001'), 1);
  });
  await prueba('datos incorrectos: mensaje claro y nada reservado', async () => {
    const con = (x) => post('pedido', { ...cliente, lineas: [{ slug: 'gc-003', qty: 1 }], ...x });
    for (const [x, campo] of [[{ email: 'ana@' }, 'email'], [{ zip: '35001' }, 'zip'], [{ zip: '99999' }, 'zip'], [{ address: '' }, 'address'], [{ last: ' ' }, 'name'], [{ terms: false }, 'terms']]) {
      const r = await con(x);
      assert.deepEqual([r.s, r.d.campo], [400, campo]);
    }
    for (const lineas of [[], [{ slug: 'gc-003', qty: -1 }], [{ slug: 'gc-003', qty: 1.5 }], [{ slug: 'no', qty: 1 }], [{ slug: 'gc-003', qty: 11 }]]) assert.equal((await con({ lineas })).s, 400);
    assert.equal(await quedan('gc-003'), 4);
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
    assert.deepEqual([p.estado, p.total, p.email], ['pagado', 16700, 'a•••@prueba.test']);
    const suyos = correos.filter((c) => c.k.startsWith(id));
    assert.deepEqual(suyos.map((c) => c.to[0]).sort(), ['ana@prueba.test', 'jefe@prueba.test']);
    assert.match(suyos[0].text, /167,00/);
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
    await avisar('charge.refunded', { payment_intent: 'pi_1', amount_refunded: 16700 });
    assert.equal((await p()).estado, 'devuelto');
  });
  await prueba('formularios: se guardan, avisan y paran robots', async () => {
    assert.equal((await post('formulario', { _tipo: 'contacto', nombre: 'Leo', email: 'leo@prueba.test', mensaje: '=HOLA()\nadiós', privacidad: 'aceptada' })).s, 200);
    assert.equal(correos.at(-1).reply_to, 'leo@prueba.test');
    assert.equal((await post('formulario', { _tipo: 'contacto', email: 'leo@prueba.test' })).s, 400);
    const n = correos.length;
    assert.equal((await post('formulario', { _tipo: 'contacto', _gotcha: 'x', email: 'r@prueba.test', privacidad: 'si' })).s, 200);
    assert.equal(correos.length, n);
    for (let i = 0; i < 2; i++) assert.equal((await post('formulario', { _tipo: 'novedades', email: 'leo@prueba.test', modelo: '=AIR Black', consentimiento: 'si' })).s, 200);
    const d = (await get('gestion/datos', { cookie: galleta })).d;
    assert.deepEqual([d.novedades, d.mensajes.length], [1, 1]);
    const csv = (await get('gestion/novedades.csv', { cookie: galleta })).d;
    assert.ok(csv.includes(`"'=AIR Black"`));
  });
  await prueba('email caído: no se pierde, sale en el siguiente repaso', async () => {
    correoRoto = true;
    assert.equal((await post('formulario', { _tipo: 'empresa', nombre: 'Club', email: 'club@prueba.test', privacidad: 'si' })).s, 200);
    correoRoto = false;
    assert.ok(!correos.some((c) => c.reply_to === 'club@prueba.test'));
    await cron();
    assert.ok(correos.some((c) => c.reply_to === 'club@prueba.test'));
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
