// Servidor de la tienda GOCHIO. Atiende /api/* y las páginas, que son estáticas (worker/web.ts).
import type { Env } from './entorno';
import { Aviso, json } from './entorno';
import { ajuste, preparar } from './base';
import { aviso, consultar, crear, estado, mantenimiento } from './pedidos';
import { desistir, formulario } from './formularios';
import { baja } from './lista';
import { gestion } from './gestion';
import { pagina } from './web';
import { pdfTienda, recordar, zonaTiendas } from './tiendas';

async function atender(req: Request, env: Env) {
  const url = new URL(req.url);
  const ruta = url.pathname.replace(/^\/api\//, '');
  await preparar(env);
  if (ruta === 'stripe' && req.method === 'POST') return aviso(env, req, url.origin);

  // Botón «Cancelar suscripción» del propio programa de correo (RFC 8058): llega sin origen y no lleva sesión.
  if (ruta === 'baja' && req.method === 'POST') {
    await baja(env, url.searchParams.get('k') ?? '');
    return json({ ok: true });
  }

  if (req.method === 'GET') {
    if (ruta === 'estado') return estado(env);
    if (ruta === 'pedido') return consultar(env, url.searchParams.get('s') ?? '', url.origin);
    if (ruta.startsWith('gestion/')) return gestion(env, req, ruta.slice(8), Object.fromEntries(url.searchParams), url.origin);
    if (ruta === 'tiendas/datos') return zonaTiendas(env, req, 'datos', {}, url.origin);
    if (ruta === 'tiendas/factura') return pdfTienda(env, req, url.searchParams.get('ref') ?? '');
  }
  if (req.method === 'POST') {
    // Solo peticiones hechas desde nuestra propia web.
    if (req.headers.get('origin') !== url.origin) throw new Aviso(403, 'Petición no permitida.');
    if (Number(req.headers.get('content-length') ?? 0) > (['gestion/facturar', 'gestion/albaran-email', 'gestion/factura-email'].includes(ruta) ? 2_000_000 : ruta === 'gestion/producto' || ruta === 'gestion/otra' ? 100_000 : 20000)) throw new Aviso(413, 'El mensaje es demasiado largo.');
    const cuerpo = await req.json<Record<string, unknown>>().catch(() => null);
    if (!cuerpo || typeof cuerpo !== 'object') throw new Aviso(400, 'No hemos entendido la petición.');
    if (ruta === 'pedido') {
      // La dirección de la web se guarda para los emails que salen sin visita (tarea automática).
      await env.DB.prepare(`INSERT INTO ajustes (clave, valor) VALUES ('origen', ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor WHERE valor <> excluded.valor`).bind(url.origin).run();
      return crear(env, req, cuerpo, url.origin);
    }
    if (ruta === 'formulario') return formulario(env, req, cuerpo, url.origin);
    if (ruta === 'desistimiento') return desistir(env, req, cuerpo);
    if (ruta.startsWith('gestion/')) return gestion(env, req, ruta.slice(8), cuerpo, url.origin);
    if (ruta.startsWith('tiendas/')) return zonaTiendas(env, req, ruta.slice(8), cuerpo, url.origin);
  }
  throw new Aviso(404, 'No existe.');
}

export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return pagina(req, env);
    try {
      return await atender(req, env);
    } catch (e) {
      if (e instanceof Aviso) return json({ error: e.message, ...e.extra }, e.status);
      console.error(e);
      return json({ error: 'Algo ha fallado por nuestra parte. Prueba otra vez en un momento.' }, 500);
    }
  },
  async scheduled(_c, env) {
    await preparar(env);
    const origen = (await ajuste(env, 'origen')) ?? 'https://gochio.com';
    await recordar(env, origen);
    await mantenimiento(env, origen);
  },
} satisfies ExportedHandler<Env>;
