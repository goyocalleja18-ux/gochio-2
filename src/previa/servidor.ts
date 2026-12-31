// SOLO VISTA PREVIA. Ejecuta el servidor de verdad (worker/) dentro del navegador,
// con una base de datos en memoria, un Stripe y un correo de mentira y datos de ejemplo.
// Ninguna petición sale de esta página.
import initSqlJs from 'sql.js/dist/sql-asm.js';
import type { Database, SqlValue } from 'sql.js';
import worker from '../../worker/index';
import type { Env } from '../../worker/entorno';
import { hmac } from '../../worker/entorno';
import { firmaTienda } from '../../worker/tiendas';
export const CLAVE_EJEMPLO = 'tienda-ejemplo';

const GUARDA = 'gochio-previa-5';
const ORIGEN = 'https://vista-previa.invalid';
const CLAVE = 'solo-vista-previa';
export const TIENDA_KEY = 'gochio-previa-tienda';

// --- Base de datos: la misma interfaz que D1
class Consulta {
  args: SqlValue[] = [];
  constructor(private db: Database, public sql: string) {}
  bind(...a: unknown[]) { const c = new Consulta(this.db, this.sql); c.args = a as SqlValue[]; return c; }
  hacer() {
    const st = this.db.prepare(this.sql);
    const results: Record<string, SqlValue>[] = [];
    try {
      st.bind(this.args.length ? this.args : null);
      while (st.step()) results.push(st.getAsObject());
    } finally { st.free(); }
    return { results, success: true, meta: { changes: this.db.getRowsModified() } };
  }
  async all() { return this.hacer(); }
  async run() { return this.hacer(); }
  async first() { return this.hacer().results[0] ?? null; }
}
const comoD1 = (db: Database) => ({
  prepare: (sql: string) => new Consulta(db, sql),
  async batch(cs: Consulta[]) {
    db.run('BEGIN');
    try { const r = cs.map((c) => c.hacer()); db.run('COMMIT'); return r; } catch (e) { db.run('ROLLBACK'); throw e; }
  },
});

// --- Stripe y correo de mentira: el servidor los llama con fetch, aquí se contestan
interface SesionFalsa { id: string; status: string; payment_status: string; payment_intent: string | null; client_reference_id: string; url: string; total: number }
let sesiones: Record<string, SesionFalsa> = {};
const deFuera = globalThis.fetch.bind(globalThis);
globalThis.fetch = (async (q: RequestInfo | URL, init?: RequestInit) => {
  const url = String(q instanceof Request ? q.url : q);
  const resp = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s });
  if (url.startsWith('https://correo.invalid/')) return resp({ id: 'ejemplo' });
  if (!url.startsWith('https://stripe.invalid/')) return deFuera(q, init);
  const [, id, caduca] = /sessions(?:\/(\w+))?(\/expire)?$/.exec(url)!;
  if (!id) {
    const d = new URLSearchParams(String(init?.body));
    let total = 0;
    for (let i = 0; d.has(`line_items[${i}][quantity]`); i++) total += Number(d.get(`line_items[${i}][quantity]`)) * Number(d.get(`line_items[${i}][price_data][unit_amount]`));
    total += Number(d.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]') ?? 0);
    const n = `cs_test_${crypto.randomUUID().replaceAll('-', '')}`;
    return resp((sesiones[n] = { id: n, status: 'open', payment_status: 'unpaid', payment_intent: null, client_reference_id: d.get('client_reference_id')!, url: `/pago-simulado?s=${n}`, total }));
  }
  const s = sesiones[id];
  if (!s) return resp({ error: { message: 'no existe' } }, 404);
  if (caduca) { if (s.status !== 'open') return resp({ error: { message: 'cerrada' } }, 400); s.status = 'expired'; }
  return resp(s);
}) as typeof fetch;
export async function sesionDePago(id: string) { await abrir(); return sesiones[id]; }
export async function pagarDeMentira(id: string) {
  const db = await abrir();
  Object.assign(sesiones[id], { status: 'complete', payment_status: 'paid', payment_intent: `ejemplo_${id.slice(8, 20)}` });
  guardar(db.db);
}

// --- Arranque y memoria (solo en este navegador)
const a64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
function guardar(db: Database) {
  try { localStorage.setItem(GUARDA, JSON.stringify({ db: a64(db.export()), sesiones })); } catch { /* sin almacenamiento: se reinicia al cambiar de página */ }
}
let lista: Promise<{ db: Database; env: Env }> | undefined;
const abrir = () => (lista ??= arrancar());
async function arrancar() {
  const SQL = await initSqlJs();
  let previo: { db: string; sesiones: typeof sesiones } | null = null;
  try { previo = JSON.parse(localStorage.getItem(GUARDA) ?? 'null'); } catch { /* dañado o sin almacenamiento */ }
  const db = new SQL.Database(previo && Uint8Array.from(atob(previo.db), (c) => c.charCodeAt(0)));
  sesiones = previo?.sesiones ?? {};
  const env = {
    DB: comoD1(db), STRIPE_SECRET_KEY: 'sk_test_ejemplo', STRIPE_WEBHOOK_SECRET: 'x', RESEND_API_KEY: 'x', GESTION_CLAVE: CLAVE,
    CORREO_DE: 'GOCHIO <ejemplo@gochio.invalid>', CORREO_AVISOS: 'jefe@ejemplo.invalid', STRIPE_API: 'https://stripe.invalid', RESEND_API: 'https://correo.invalid',
  } as unknown as Env;
  if (!previo) { await (await import('./ejemplos')).sembrar((r, d) => llamar(env, r, d), db, pagarSembrado, CLAVE_EJEMPLO); guardar(db); }
  return { db, env };
}
const pagarSembrado = (id: string) => Object.assign(sesiones[id], { status: 'complete', payment_status: 'paid', payment_intent: `ejemplo_${id.slice(8, 20)}` });

export const tiendaActual = () => { try { return sessionStorage.getItem(TIENDA_KEY) ?? dentro; } catch { return dentro; } };
async function llamar(env: Env, ruta: string, datos?: unknown, tienda?: string | null) {
  const hasta = Math.floor(Date.now() / 1000) + 3600;
  const headers = new Headers({ origin: ORIGEN, 'cf-connecting-ip': crypto.randomUUID() });
  const g = `gestion=${hasta}.${await hmac(CLAVE, `sesion:${hasta}`)}`;
  const quien = tienda ? await env.DB.prepare('SELECT id, clave FROM tiendas WHERE id = ?').bind(tienda).first<{ id: string; clave: string | null }>() : null;
  headers.set('cookie', quien ? `${g}; tienda=${await firmaTienda(env, quien, hasta)}` : g);
  const body = datos === undefined ? '' : JSON.stringify(datos);
  // Un objeto con lo justo de Request: el navegador no deja poner «origin» ni «cookie» en uno de verdad.
  const req = { url: ORIGEN + ruta, method: datos === undefined ? 'GET' : 'POST', headers, text: async () => body, json: async () => JSON.parse(body) };
  return worker.fetch!(req as never, env, {} as never) as unknown as Response;
}
export async function atender(ruta: string, init?: { method: string; body: string }) {
  const { db, env } = await abrir();
  const r = await llamar(env, ruta, init && JSON.parse(init.body), tiendaActual());
  if (r.ok && ruta === '/api/tiendas/salir') entrarComo(null);
  // El navegador no deja leer la cookie de la respuesta: se apunta aquí quién ha entrado.
  if (r.ok && (ruta === '/api/tiendas/entrar' || ruta === '/api/tiendas/poner-clave' || ruta === '/api/tiendas/entrar-enlace' || ruta === '/api/tiendas/mi-clave')) entrarComo((await r.clone().json()).id);
  if (init) guardar(db);
  return r;
}
let dentro: string | null = null;
export function entrarComo(id: string | null) { dentro = id; try { id ? sessionStorage.setItem(TIENDA_KEY, id) : sessionStorage.removeItem(TIENDA_KEY); } catch { /* sin almacenamiento */ } }
export async function tiendasDeEjemplo() {
  const { env } = await abrir();
  return (await env.DB.prepare('SELECT id, tipo, email FROM tiendas WHERE clave IS NOT NULL AND activa = 1 ORDER BY creado, rowid').all<{ id: string; tipo: string; email: string }>()).results;
}
export function reiniciar() { try { localStorage.removeItem(GUARDA); sessionStorage.removeItem(TIENDA_KEY); localStorage.removeItem('gochio-cart-v2'); } catch { /* nada */ } }
