import type Stripe from 'stripe'; // solo tipos: no se incluye en la web
import type { Env } from './entorno';
import { ahora, hmac, igual } from './entorno';

const VERSION = '2026-05-27.dahlia'; // primera versión con Bizum

/** Pasa un objeto al formato de formularios de Stripe: a[b][0]=c */
function formulario(o: unknown, prefijo = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (v === undefined || v === null) continue;
    const clave = prefijo ? `${prefijo}[${k}]` : k;
    if (typeof v === 'object') formulario(v, clave, out);
    else out.append(clave, String(v));
  }
  return out;
}

export class ErrorStripe extends Error {
  constructor(public status: number, public code: string | undefined, message: string) {
    super(message);
  }
}

async function llamar<T>(env: Env, metodo: 'GET' | 'POST', ruta: string, datos?: unknown, idem?: string): Promise<T> {
  const r = await fetch(`${env.STRIPE_API ?? 'https://api.stripe.com'}/v1/${ruta}`, {
    method: metodo,
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'stripe-version': VERSION,
      ...(datos ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
      ...(idem ? { 'idempotency-key': idem } : {}),
    },
    body: datos ? formulario(datos).toString() : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const cuerpo = (await r.json()) as T & { error?: { code?: string; message?: string } };
  if (!r.ok) throw new ErrorStripe(r.status, cuerpo.error?.code, cuerpo.error?.message ?? `Stripe ${r.status}`);
  return cuerpo;
}

export type Sesion = Stripe.Checkout.Session;
export const crearSesion = (env: Env, p: Stripe.Checkout.SessionCreateParams, idem: string) =>
  llamar<Sesion>(env, 'POST', 'checkout/sessions', p, idem);
export const leerSesion = (env: Env, id: string) => llamar<Sesion>(env, 'GET', `checkout/sessions/${encodeURIComponent(id)}`);
export const caducarSesion = (env: Env, id: string) => llamar<Sesion>(env, 'POST', `checkout/sessions/${encodeURIComponent(id)}/expire`, {});

export const esPrueba = (env: Env) => !/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? '');

/** Comprueba que el aviso viene de verdad de Stripe (firma y antigüedad máxima de 5 minutos). */
export async function leerAviso(env: Env, req: Request): Promise<Stripe.Event | null> {
  const crudo = await req.text();
  const partes = (req.headers.get('stripe-signature') ?? '').split(',').map((p) => p.trim().split('='));
  const t = partes.find(([k]) => k === 't')?.[1];
  if (!t || !env.STRIPE_WEBHOOK_SECRET || Math.abs(ahora() - Number(t)) > 300) return null;
  const bueno = await hmac(env.STRIPE_WEBHOOK_SECRET, `${t}.${crudo}`);
  if (!partes.some(([k, v]) => k === 'v1' && igual(v ?? '', bueno))) return null;
  return JSON.parse(crudo) as Stripe.Event;
}
