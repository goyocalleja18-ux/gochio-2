import type { Env } from './entorno';
import { Aviso, ahora, codigo, fecha, json } from './entorno';
import { limitar } from './base';
import { apuntar, enviarPendientes } from './correo';
import { esEmail, texto } from './pedidos';
import { dato, titular, venta } from '../src/data/legal';

const TIPOS: Record<string, string> = {
  novedades: 'Lista de novedades',
  contacto: 'Consulta',
  distribuidor: 'Solicitud de distribuidor',
  empresa: 'Empresas y clubes',
};

export async function formulario(env: Env, req: Request, cuerpo: Record<string, unknown>) {
  await limitar(env, req, 'formulario', 8, 600);
  if (texto(cuerpo._gotcha, 50)) return json({ ok: true }); // robot: ni se guarda ni se le avisa
  const tipo = String(cuerpo._tipo);
  if (!Object.hasOwn(TIPOS, tipo)) throw new Aviso(400, 'Formulario desconocido.');
  const email = texto(cuerpo.email, 254).toLowerCase();
  if (!esEmail(email)) throw new Aviso(400, 'Revisa el email: parece que le falta algo.');
  if (!(tipo === 'novedades' ? cuerpo.consentimiento : cuerpo.privacidad)) throw new Aviso(400, 'Falta marcar la casilla obligatoria.');
  const datos: Record<string, string> = {};
  for (const [k, v] of Object.entries(cuerpo).slice(0, 20)) {
    if (k.startsWith('_') || k === 'email' || !/^[a-z]{2,20}$/.test(k)) continue;
    // Los mensajes conservan los saltos de línea.
    const t = k === 'mensaje' && typeof v === 'string' ? v.trim().slice(0, 4000) : texto(v, 300);
    if (t) datos[k] = t;
  }
  const t = ahora();
  if (tipo === 'novedades') {
    // Un email y modelo, una fila: apuntarse dos veces no lo duplica.
    await env.DB.prepare('INSERT INTO mensajes (id, creado, tipo, email, datos) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING').bind(`N-${email}|${datos.modelo ?? ''}`, t, tipo, email, JSON.stringify(datos)).run();
    return json({ ok: true });
  }
  const id = `M-${codigo(8)}`;
  const guardar = [env.DB.prepare('INSERT INTO mensajes (id, creado, tipo, email, datos) VALUES (?, ?, ?, ?, ?)').bind(id, t, tipo, email, JSON.stringify(datos))];
  if (env.CORREO_AVISOS)
    guardar.push(apuntar(env, { clave: id, para: env.CORREO_AVISOS, responder: email, asunto: `${TIPOS[tipo]} desde la web`, texto: `${email}\n\n${Object.entries(datos).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nSi respondes a este email, le llega a esa persona.` }));
  await env.DB.batch(guardar);
  await enviarPendientes(env);
  return json({ ok: true });
}

/** Desistimiento (art. 106 bis TRLGDCU): se registra siempre y se manda acuse con fecha y hora. */
export async function desistir(env: Env, req: Request, cuerpo: Record<string, unknown>) {
  await limitar(env, req, 'desistir', 6, 600);
  const nombre = texto(cuerpo.nombre, 160);
  const pedido = texto(cuerpo.pedido, 40);
  const email = texto(cuerpo.email, 254).toLowerCase();
  if (!nombre || !pedido) throw new Aviso(400, 'Falta tu nombre o el número de pedido.');
  if (!esEmail(email)) throw new Aviso(400, 'Revisa el email: parece que le falta algo.');
  const t = ahora();
  const id = `D-${codigo(8)}`;
  // Si no cuadra con ningún pedido no se rechaza: se registra igual y se revisa a mano.
  const p = await env.DB.prepare(`SELECT id FROM pedidos WHERE id = ? AND email = ? AND estado IN ('pagado', 'enviado', 'devuelto')`).bind(pedido.toUpperCase().replace(/\s/g, ''), email).first<{ id: string }>();
  const lote = [
    env.DB.prepare('INSERT INTO desistimientos (id, creado, nombre, pedido, email, coincide) VALUES (?, ?, ?, ?, ?, ?)').bind(id, t, nombre, p?.id ?? pedido, email, p ? 1 : 0),
    apuntar(env, {
      clave: id, para: email, asunto: `Acuse de recibo de tu desistimiento (${id})`,
      texto: `Hemos recibido tu desistimiento.\n\nNombre: ${nombre}\nPedido: ${pedido}\nEmail: ${email}\nFecha y hora: ${fecha(t)} (hora peninsular)\nReferencia: ${id}\nDeclaración: «Comunico que desisto de mi contrato de venta del pedido ${pedido}».\n\nEnvía las gafas, con su funda y su caja, en un máximo de 14 días a: ${dato(titular.direccion, 'dirección de devoluciones pendiente')}. ${venta.costeDevolucion === 'el cliente' ? 'El envío de vuelta lo pagas tú, salvo que las gafas tengan un defecto.' : `Coste de la devolución: ${dato(venta.costeDevolucion, 'pendiente')}.`}\n\nTe devolveremos el dinero por el mismo medio de pago en 14 días como máximo. Podemos esperar a recibir las gafas o la prueba de que las has enviado.\n\nGuarda este email: es tu justificante.`,
    }),
  ];
  if (env.CORREO_AVISOS)
    lote.push(apuntar(env, { clave: `${id}:aviso`, para: env.CORREO_AVISOS, responder: email, asunto: `Desistimiento del pedido ${pedido}`, texto: `${nombre} (${email}) desiste del pedido ${pedido}.\nFecha y hora: ${fecha(t)}\nReferencia: ${id}\n\n${p ? 'El pedido y el email coinciden.' : 'OJO: el número y el email no coinciden con ningún pedido pagado. Compruébalo con el cliente.'}\n\nHay 14 días para devolver el dinero.` }));
  await env.DB.batch(lote);
  await enviarPendientes(env);
  return json({ ok: true, referencia: id, fecha: fecha(t) });
}
