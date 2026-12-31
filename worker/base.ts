import type { Env } from './entorno';
import { Aviso, ahora, sha } from './entorno';
import { ESQUEMA_LISTA } from './lista';
import { ESQUEMA_TIENDAS } from './tiendas';

// La base de datos se prepara sola la primera vez: no hay que ejecutar nada a mano.
const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS pedidos (
    id TEXT PRIMARY KEY, creado INTEGER NOT NULL, estado TEXT NOT NULL, total INTEGER NOT NULL, envio INTEGER NOT NULL DEFAULT 0, prueba INTEGER NOT NULL,
    email TEXT, nombre TEXT, direccion TEXT, cp TEXT, ciudad TEXT, telefono TEXT,
    sesion TEXT UNIQUE, pago TEXT, pagado INTEGER, enviado INTEGER, seguimiento TEXT, devuelto INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS pedidos_estado ON pedidos (estado, creado)`,
  `CREATE INDEX IF NOT EXISTS pedidos_pago ON pedidos (pago)`,
  `CREATE TABLE IF NOT EXISTS lineas (pedido TEXT NOT NULL, code TEXT NOT NULL, nombre TEXT NOT NULL, qty INTEGER NOT NULL, precio INTEGER NOT NULL, PRIMARY KEY (pedido, code))`,
  `CREATE TABLE IF NOT EXISTS stock (code TEXT PRIMARY KEY, unidades INTEGER NOT NULL CHECK (unidades >= 0))`,
  // Productos que añade GOCHIO en la gestión. Solo existen ahí y en la zona de las tiendas elegidas: la web pública no los conoce.
  `CREATE TABLE IF NOT EXISTS extras (code TEXT PRIMARY KEY, creado INTEGER NOT NULL, activo INTEGER NOT NULL DEFAULT 1, nombre TEXT NOT NULL, pvp INTEGER NOT NULL, coste INTEGER, tiendas TEXT NOT NULL DEFAULT '[]', foto TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS movimientos (id INTEGER PRIMARY KEY, creado INTEGER NOT NULL, code TEXT NOT NULL, cambio INTEGER NOT NULL, motivo TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS correos (clave TEXT PRIMARY KEY, para TEXT NOT NULL, asunto TEXT NOT NULL, texto TEXT NOT NULL, responder TEXT, creado INTEGER NOT NULL, enviado INTEGER, intentos INTEGER NOT NULL DEFAULT 0, error TEXT)`,
  // PDF que acompaña a un email. Se borra al salir.
  `CREATE TABLE IF NOT EXISTS adjuntos (clave TEXT PRIMARY KEY, nombre TEXT NOT NULL, pdf TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS correos_pend ON correos (enviado, intentos)`,
  `CREATE TABLE IF NOT EXISTS desistimientos (id TEXT PRIMARY KEY, creado INTEGER NOT NULL, nombre TEXT NOT NULL, pedido TEXT NOT NULL, email TEXT NOT NULL, coincide INTEGER NOT NULL, hecho INTEGER)`,
  `CREATE TABLE IF NOT EXISTS mensajes (id TEXT PRIMARY KEY, creado INTEGER NOT NULL, tipo TEXT NOT NULL, email TEXT NOT NULL, datos TEXT NOT NULL, hecho INTEGER)`,
  `CREATE TABLE IF NOT EXISTS limites (clave TEXT PRIMARY KEY, n INTEGER NOT NULL, caduca INTEGER NOT NULL)`,
];
let lista: Promise<unknown> | null = null;
export function preparar(env: Env) {
  lista ??= env.DB.batch([...ESQUEMA, ...ESQUEMA_TIENDAS, ...ESQUEMA_LISTA].map((s) => env.DB.prepare(s))).catch((e) => {
    lista = null;
    throw e;
  });
  return lista;
}

export async function ajuste(env: Env, clave: string) {
  return (await env.DB.prepare('SELECT valor FROM ajustes WHERE clave = ?').bind(clave).first<{ valor: string }>())?.valor ?? null;
}

/** Freno a abusos: como mucho `max` intentos por visitante y ventana. La IP se guarda solo resumida y caduca. */
export async function limitar(env: Env, req: Request, que: string, max: number, segundos: number, quien?: string) {
  const t = ahora();
  const ventana = Math.floor(t / segundos);
  const ip = quien ?? req.headers.get('cf-connecting-ip') ?? 'local';
  const clave = `${que}:${(await sha(`${ip}|${ventana}|${que}`)).slice(0, 32)}`;
  const r = await env.DB.prepare('INSERT INTO limites (clave, n, caduca) VALUES (?, 1, ?) ON CONFLICT (clave) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(clave, (ventana + 1) * segundos)
    .first<{ n: number }>();
  if ((r?.n ?? 0) > max) throw new Aviso(429, 'Demasiados intentos seguidos. Espera unos minutos y prueba otra vez.');
}
