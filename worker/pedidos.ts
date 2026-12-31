import type Stripe from 'stripe';
import type { Env } from './entorno';
import { Aviso, ahora, codigo, euros, fecha, json } from './entorno';
import { ajuste, limitar } from './base';
import { apuntar, correoListo, enviarPendientes } from './correo';
import { ErrorStripe, caducarSesion, crearSesion, esPrueba, leerAviso, leerSesion, type Sesion } from './stripe';
import { familyById, products } from '../src/data/coleccion';
import { dato, faltaTitular, faltaVenta, titular, venta } from '../src/data/legal';
import { costeEnvio, zonaDe } from '../src/data/envio';
import { leerEnvios, leerPrecios } from './productos';

export interface Pedido {
  id: string; creado: number; estado: 'pendiente' | 'pagado' | 'enviado' | 'caducado' | 'devuelto'; total: number; envio: number; prueba: number;
  email: string; nombre: string; direccion: string; cp: string; ciudad: string; telefono: string;
  sesion: string | null; pago: string | null; pagado: number | null; enviado: number | null; seguimiento: string | null; devuelto: number;
}
export interface Linea { pedido: string; code: string; nombre: string; qty: number; precio: number }

const MAX = 10; // gafas por pedido
const RESERVA = 31 * 60; // Stripe exige 30 minutos como mínimo

/** Qué falta para vender. Con claves de prueba no se exigen los datos legales. */
export function faltaParaVender(env: Env) {
  const f: string[] = [];
  if (!env.STRIPE_SECRET_KEY) f.push('Clave de Stripe (STRIPE_SECRET_KEY)');
  if (!env.STRIPE_WEBHOOK_SECRET) f.push('Clave de avisos de Stripe (STRIPE_WEBHOOK_SECRET)');
  if (env.STRIPE_SECRET_KEY && !esPrueba(env)) {
    if (!correoListo(env)) f.push('Emails: RESEND_API_KEY, CORREO_DE y CORREO_AVISOS');
    for (const d of [...faltaTitular, ...faltaVenta]) f.push(`Dato legal: ${d}`);
  }
  return f;
}
export const abierta = async (env: Env) => faltaParaVender(env).length === 0 && (await ajuste(env, 'tienda')) === 'abierta';

export async function estado(env: Env) {
  const abre = await abierta(env);
  const { results } = await env.DB.prepare('SELECT code, unidades FROM stock').all<{ code: string; unidades: number }>();
  const u = new Map(results.map((r) => [r.code, r.unidades]));
  const [precios, envios] = await Promise.all([leerPrecios(env), leerEnvios(env)]);
  // Al público solo le decimos hasta 10: el stock exacto no se enseña.
  return json({
    tienda: abre ? 'abierta' : 'cerrada',
    prueba: abre && esPrueba(env),
    stock: Object.fromEntries(products.map((p) => [p.slug, Math.min(MAX, u.get(p.code) ?? 0)])),
    precios: Object.fromEntries(Object.entries(precios).map(([k, { pvp, antes }]) => [k, { pvp, antes }])), // el coste no sale de la gestión
    envios,
  });
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
export const esEmail = (e: string) => e.length <= 254 && /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[a-z0-9-]{2,}$/i.test(e);

export async function crear(env: Env, req: Request, cuerpo: Record<string, unknown>, origen: string) {
  await limitar(env, req, 'pedido', 12, 600);
  if (!(await abierta(env))) throw new Aviso(409, 'La venta online todavía no está abierta.', { cerrada: true });

  // Solo aceptamos código y cantidad. El nombre y el precio salen siempre del catálogo del servidor.
  const cant = new Map<string, number>();
  for (const l of Array.isArray(cuerpo.lineas) ? cuerpo.lineas.slice(0, 20) : []) {
    const p = products.find((x) => x.slug === l?.slug);
    if (!p || !Number.isInteger(l.qty) || l.qty < 1) throw new Aviso(400, 'Hay algo en la cesta que no reconocemos. Vacíala y vuelve a añadir tus gafas.');
    cant.set(p.code, (cant.get(p.code) ?? 0) + l.qty);
  }
  const uds = [...cant.values()].reduce((a, b) => a + b, 0);
  if (!uds) throw new Aviso(400, 'Tu cesta está vacía.');
  if (uds > MAX) throw new Aviso(400, `Como mucho ${MAX} gafas por pedido. Para más, escríbenos desde «Empresas y clubes».`);

  const c = {
    email: texto(cuerpo.email, 254).toLowerCase(),
    nombre: `${texto(cuerpo.name, 80)} ${texto(cuerpo.last, 120)}`.trim(),
    direccion: texto(cuerpo.address, 200),
    cp: texto(cuerpo.zip, 5),
    ciudad: texto(cuerpo.city, 100),
    telefono: texto(cuerpo.phone, 30),
  };
  if (!esEmail(c.email)) throw new Aviso(400, 'Revisa el email: parece que le falta algo.', { campo: 'email' });
  if (!texto(cuerpo.name, 80) || !texto(cuerpo.last, 120)) throw new Aviso(400, 'Falta el nombre o los apellidos.', { campo: 'name' });
  if (c.direccion.length < 5) throw new Aviso(400, 'Falta la dirección completa.', { campo: 'address' });
  if (!c.ciudad) throw new Aviso(400, 'Falta la población.', { campo: 'city' });
  if (!/^\d{5}$/.test(c.cp)) throw new Aviso(400, 'El código postal tiene que tener 5 números.', { campo: 'zip' });
  const zona = zonaDe(c.cp);
  if (!zona) throw new Aviso(400, 'Ese código postal no existe. Solo enviamos dentro de España.', { campo: 'zip' });
  // Canarias, Ceuta y Melilla no llevan IVA y tienen aduana: sin el visto bueno de la gestoría no se vende allí de verdad.
  if ((zona === 'canarias' || zona === 'ceuta') && !venta.fueraIvaRevisado && !esPrueba(env)) throw new Aviso(400, 'Todavía no enviamos a Canarias, Ceuta ni Melilla.', { campo: 'zip' });
  if (cuerpo.terms !== true) throw new Aviso(400, 'Falta aceptar las condiciones de venta.', { campo: 'terms' });

  // Si vuelve atrás desde el pago, se suelta su reserva anterior antes de hacer otra.
  if (typeof cuerpo.anterior === 'string' && /^cs_[\w]{10,200}$/.test(cuerpo.anterior)) {
    const previo = await porSesion(env, cuerpo.anterior);
    if (previo && (await cerrarSesion(env, previo)) === 'pagado') return json({ url: `/pedido/gracias?s=${cuerpo.anterior}` });
  }

  const [precios, envios] = await Promise.all([leerPrecios(env), leerEnvios(env)]);
  const lineas = [...cant].map(([code, qty]) => {
    const p = products.find((x) => x.code === code)!;
    return { p, code, qty, precio: precios[p.family].pvp };
  });
  const envio = costeEnvio(envios, zona, uds);
  const total = lineas.reduce((n, l) => n + l.precio * l.qty, 0) + envio;
  // Se cobra lo que el cliente ha visto: si el precio ha cambiado mientras tanto, se le enseña el nuevo.
  if (cuerpo.total !== total) throw new Aviso(409, `El precio ha cambiado: ahora son ${euros(total)}, envío incluido. Revísalo y vuelve a pulsar.`, { precio: true });
  const id = `GO-${codigo(8)}`;
  const t = ahora();
  try {
    // Todo o nada: si una gafa no tiene stock, no se guarda nada.
    await env.DB.batch([
      env.DB.prepare('INSERT INTO pedidos (id, creado, estado, total, envio, prueba, email, nombre, direccion, cp, ciudad, telefono) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(
        id, t, 'pendiente', total, envio, esPrueba(env) ? 1 : 0, c.email, c.nombre, c.direccion, c.cp, c.ciudad, c.telefono,
      ),
      ...lineas.flatMap((l) => [
        env.DB.prepare('INSERT INTO lineas (pedido, code, nombre, qty, precio) VALUES (?, ?, ?, ?, ?)').bind(id, l.code, l.p.name, l.qty, l.precio),
        // Si no hay bastantes, bajaría de 0: salta el CHECK de la tabla y se deshace todo.
        env.DB.prepare('INSERT OR IGNORE INTO stock (code, unidades) VALUES (?, 0)').bind(l.code),
        env.DB.prepare('UPDATE stock SET unidades = unidades - ? WHERE code = ?').bind(l.qty, l.code),
      ]),
    ]);
  } catch (e) {
    if (!/CHECK/i.test(String(e))) throw e;
    const { results } = await env.DB.prepare('SELECT code, unidades FROM stock').all<{ code: string; unidades: number }>();
    const sin = lineas.filter((l) => (results.find((r) => r.code === l.code)?.unidades ?? 0) < l.qty);
    throw new Aviso(409, `No quedan suficientes ${sin.map((l) => l.p.name).join(' ni ') || 'gafas'}. Cambia la cantidad o elige otro color.`, { agotadas: sin.map((l) => l.p.slug) });
  }

  try {
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      locale: 'es',
      client_reference_id: id,
      customer_email: c.email,
      expires_at: t + RESERVA,
      adaptive_pricing: { enabled: false },
      line_items: lineas.map((l) => ({
        quantity: l.qty,
        price_data: { currency: 'eur', unit_amount: l.precio, product_data: { name: l.p.name, description: `${familyById(l.p.family).lensShort} · ${l.p.code}` } },
      })),
      ...(envio ? { shipping_options: [{ shipping_rate_data: { type: 'fixed_amount' as const, display_name: 'Envío a domicilio', fixed_amount: { amount: envio, currency: 'eur' } } }] } : {}),
      metadata: { pedido: id },
      payment_intent_data: {
        description: `Pedido ${id}`,
        metadata: { pedido: id },
        shipping: { name: c.nombre, phone: c.telefono || undefined, address: { line1: c.direccion, city: c.ciudad, postal_code: c.cp, country: 'ES' } },
      },
      success_url: `${origen}/pedido/gracias?s={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origen}/carrito?pago=cancelado`,
      // Sin lista de medios de pago: Stripe enseña los que estén activados en su panel.
    };
    const s = await crearSesion(env, params, id);
    await env.DB.prepare('UPDATE pedidos SET sesion = ? WHERE id = ?').bind(s.id, id).run();
    return json({ url: s.url, sesion: s.id });
  } catch (e) {
    console.error('stripe', e instanceof ErrorStripe ? `${e.status} ${e.code} ${e.message}` : e);
    await soltar(env, id);
    throw new Aviso(502, 'No hemos podido abrir el pago. No se ha cobrado nada. Prueba otra vez en un momento.');
  }
}

const porSesion = (env: Env, s: string) => env.DB.prepare('SELECT * FROM pedidos WHERE sesion = ?').bind(s).first<Pedido>();
export const lineasDe = async (env: Env, id: string) => (await env.DB.prepare('SELECT * FROM lineas WHERE pedido = ?').bind(id).all<Linea>()).results;

/** Devuelve al stock lo reservado. Repetirla no suma dos veces: solo actúa si sigue pendiente. */
export const soltar = (env: Env, id: string) =>
  env.DB.batch([
    env.DB.prepare(`UPDATE stock SET unidades = unidades + (SELECT qty FROM lineas WHERE pedido = ?1 AND code = stock.code)
      WHERE code IN (SELECT code FROM lineas WHERE pedido = ?1) AND EXISTS (SELECT 1 FROM pedidos WHERE id = ?1 AND estado = 'pendiente')`).bind(id),
    env.DB.prepare(`UPDATE pedidos SET estado = 'caducado' WHERE id = ? AND estado = 'pendiente'`).bind(id),
  ]);

const vendedor = () =>
  [dato(titular.nombre, 'titular'), `NIF ${dato(titular.nif, 'NIF')}`, dato(titular.direccion, 'dirección'), dato(titular.email, 'email'), dato(titular.telefono, 'teléfono')].join(' · ');

/** Marca el pedido como pagado y deja apuntados los emails. Se puede repetir sin efectos dobles. */
async function cobrar(env: Env, p: Pedido, s: Sesion, origen: string) {
  const ls = await lineasDe(env, p.id);
  const pago = typeof s.payment_intent === 'string' ? s.payment_intent : (s.payment_intent?.id ?? null);
  const tarde = p.estado === 'caducado';
  const iva = Math.round(p.total - p.total / 1.21);
  const detalle = ls.map((l) => `${l.qty} × ${l.nombre} (${l.code}): ${euros(l.qty * l.precio)}`).join('\n');
  const envio = `${p.nombre}\n${p.direccion}\n${p.cp} ${p.ciudad}${p.telefono ? `\nTel. ${p.telefono}` : ''}`;
  const aviso = p.prueba ? '[PRUEBA] ' : '';
  await env.DB.batch([
    // Caso raro: se pagó cuando la reserva ya se había soltado. Se vuelve a descontar sin bajar de 0.
    env.DB.prepare(`UPDATE stock SET unidades = MAX(0, unidades - (SELECT qty FROM lineas WHERE pedido = ?1 AND code = stock.code))
      WHERE code IN (SELECT code FROM lineas WHERE pedido = ?1) AND EXISTS (SELECT 1 FROM pedidos WHERE id = ?1 AND estado = 'caducado')`).bind(p.id),
    env.DB.prepare(`UPDATE pedidos SET estado = 'pagado', pagado = ?, pago = ? WHERE id = ? AND estado IN ('pendiente', 'caducado')`).bind(ahora(), pago, p.id),
    // Historial de stock: solo la primera vez que se confirma el pago.
    env.DB.prepare(`INSERT INTO movimientos (creado, code, cambio, motivo) SELECT ?1, code, -qty, 'Venta web ' || pedido FROM lineas WHERE pedido = ?2 AND NOT EXISTS (SELECT 1 FROM movimientos WHERE motivo = 'Venta web ' || ?2)`).bind(ahora(), p.id),
    apuntar(env, {
      clave: `${p.id}:confirmacion`, para: p.email, asunto: `${aviso}Pedido ${p.id} confirmado`,
      texto: `${p.prueba ? 'Esto es una prueba: no se ha cobrado nada ni se enviará ninguna gafa.\n\n' : ''}Hola, ${p.nombre}:\n\nHemos recibido tu pago. Tu pedido es el ${p.id}. Guarda este email: es la confirmación de tu compra.\n\n${detalle}\nEnvío: ${euros(p.envio)}\nTotal: ${euros(p.total)} (IVA del 21 % incluido: ${euros(iva)})\n\nEnviamos a:\n${envio}\n\nPreparación: ${dato(venta.preparacion, 'plazo pendiente')}. Entrega: ${dato(venta.entrega, 'plazo pendiente')}. Te escribiremos cuando salga.\n\nTienes 14 días naturales desde que las recibes para desistir sin dar explicaciones. Hazlo aquí con tu número de pedido: ${origen}/desistimiento\n${venta.costeDevolucion === 'el cliente' ? 'El envío de vuelta lo pagas tú, salvo que las gafas tengan un defecto.' : `Coste de la devolución: ${dato(venta.costeDevolucion, 'pendiente')}.`} Tienes también los 3 años de garantía legal.\n\nCondiciones de venta: ${origen}/legal/condiciones\nVende: ${vendedor()}`,
    }),
    ...(env.CORREO_AVISOS
      ? [apuntar(env, {
          clave: `${p.id}:aviso`, para: env.CORREO_AVISOS, responder: p.email, asunto: `${aviso}Pedido nuevo ${p.id}: ${euros(p.total)}`,
          texto: `${tarde ? 'OJO: se pagó con la reserva ya caducada. Comprueba que quedan gafas antes de enviarlo.\n\n' : ''}${detalle}\nTotal: ${euros(p.total)}\n\nEnviar a:\n${envio}\n${p.email}\n\n[Ver el pedido] ${origen}/gestion`,
        })]
      : []),
  ]);
  await enviarPendientes(env);
}

/** Pregunta a Stripe cómo va un pedido pendiente y lo pone al día. */
async function sincronizar(env: Env, p: Pedido, origen: string) {
  if (!p.sesion) return;
  const s = await leerSesion(env, p.sesion);
  if (s.payment_status === 'paid') await cobrar(env, p, s, origen);
  else if (s.status === 'expired') await soltar(env, p.id);
  return s;
}

/** Cierra un pago a medias. Si resulta que ya estaba pagado, lo dice. */
async function cerrarSesion(env: Env, p: Pedido) {
  if (p.estado === 'pagado' || p.estado === 'enviado') return 'pagado';
  if (p.estado !== 'pendiente' || !p.sesion) return 'cerrado';
  try {
    await caducarSesion(env, p.sesion);
  } catch (e) {
    if (!(e instanceof ErrorStripe)) throw e;
    const s = await leerSesion(env, p.sesion);
    if (s.status === 'complete') return 'pagado'; // pagada o confirmándose: no se toca la reserva
    if (s.status !== 'expired') throw e;
  }
  await soltar(env, p.id);
  return 'cerrado';
}

/** Página de gracias: el identificador de la sesión de pago hace de llave. */
export async function consultar(env: Env, s: string, origen: string) {
  if (!/^cs_[\w]{10,200}$/.test(s)) throw new Aviso(404, 'No encontramos ese pedido.');
  let p = await porSesion(env, s);
  if (!p) throw new Aviso(404, 'No encontramos ese pedido.');
  if (p.estado === 'pendiente') {
    await sincronizar(env, p, origen).catch((e) => console.error('sincronizar', e));
    p = (await porSesion(env, s))!;
  }
  const ls = await lineasDe(env, p.id);
  return json({ id: p.id, estado: p.estado, prueba: !!p.prueba, total: p.total, envio: p.envio, email: p.email.replace(/^(.).*(@.*)$/, '$1•••$2'), lineas: ls.map((l) => ({ nombre: l.nombre, qty: l.qty, importe: l.qty * l.precio })) });
}

/** Avisos de Stripe. Si algo falla devolvemos error y Stripe lo repite. */
export async function aviso(env: Env, req: Request, origen: string) {
  const ev = await leerAviso(env, req);
  if (!ev) return json({ error: 'firma' }, 400);
  if (ev.type.startsWith('checkout.session.')) {
    const s = ev.data.object as Sesion;
    const p = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?').bind(s.client_reference_id ?? '').first<Pedido>();
    if (!p || (p.sesion && p.sesion !== s.id)) return json({ ok: true });
    if (!p.sesion) await env.DB.prepare('UPDATE pedidos SET sesion = ? WHERE id = ?').bind(s.id, p.id).run();
    if (ev.type === 'checkout.session.expired' || ev.type === 'checkout.session.async_payment_failed') await soltar(env, p.id);
    else if (s.payment_status === 'paid') await cobrar(env, p, s, origen);
  } else if (ev.type === 'charge.refunded') {
    const ch = ev.data.object as Stripe.Charge;
    const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
    await env.DB.prepare(`UPDATE pedidos SET devuelto = ?1, estado = CASE WHEN ?1 >= total THEN 'devuelto' ELSE estado END WHERE pago = ?2`).bind(ch.amount_refunded, pi ?? '').run();
  } else if (ev.type === 'charge.dispute.created' && env.CORREO_AVISOS) {
    const d = ev.data.object as Stripe.Dispute;
    await apuntar(env, { clave: `disputa:${d.id}`, para: env.CORREO_AVISOS, asunto: 'Un cliente ha reclamado un pago a su banco', texto: `Importe: ${euros(d.amount)}.\n\nHay un plazo para responder. Entra en Stripe: https://dashboard.stripe.com/disputes` }).run();
    await enviarPendientes(env);
  }
  return json({ ok: true });
}

/** Cada 10 minutos: suelta reservas olvidadas, reintenta emails y borra lo que ya no hace falta. */
export async function mantenimiento(env: Env, origen: string) {
  const t = ahora();
  const { results } = await env.DB.prepare(`SELECT * FROM pedidos WHERE estado = 'pendiente' AND creado < ? ORDER BY creado LIMIT 15`).bind(t - RESERVA - 300).all<Pedido>();
  for (const p of results) {
    try {
      if (!p.sesion) await soltar(env, p.id);
      else {
        const s = await sincronizar(env, p, origen);
        if (s?.status === 'open') await cerrarSesion(env, p);
      }
    } catch (e) {
      console.error('mantenimiento', p.id, e);
    }
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM limites WHERE caduca < ?').bind(t),
    // Datos personales de compras que no se llegaron a pagar: fuera a los 7 días.
    env.DB.prepare(`UPDATE pedidos SET email = '', nombre = '', direccion = '', cp = '', ciudad = '', telefono = '' WHERE estado = 'caducado' AND creado < ? AND email <> ''`).bind(t - 7 * 86400),
    env.DB.prepare('DELETE FROM correos WHERE enviado < ?').bind(t - 30 * 86400),
  ]);
  await enviarPendientes(env);
}
export { fecha, texto };
