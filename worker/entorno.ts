export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Secretos: se escriben en Cloudflare, nunca en el código ni en un chat. */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  RESEND_API_KEY?: string;
  GESTION_CLAVE?: string;
  /** «GOCHIO <hola@dominio>»: el dominio tiene que estar verificado en Resend. */
  CORREO_DE?: string;
  /** Dónde llegan los avisos de pedidos y mensajes. */
  CORREO_AVISOS?: string;
  /** Solo para las pruebas automáticas en local. */
  STRIPE_API?: string;
  RESEND_API?: string;
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });

/** Error que se puede enseñar al cliente tal cual. */
export class Aviso extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export const ahora = () => Math.floor(Date.now() / 1000);

export const euros = (cent: number) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(cent / 100);

export const fecha = (s: number) =>
  new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(s * 1000));

const enc = new TextEncoder();
export async function hmac(clave: string, texto: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
export async function sha(texto: string) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(texto)));
}
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Compara sin filtrar por tiempo. Las dos cadenas son resúmenes hexadecimales. */
export function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Código sin letras que se confunden (0/O, 1/I/L). */
export function codigo(n: number) {
  const abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  let s = '';
  while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 248 && s.length < n) s += abc[b % 31];
  return s;
}
