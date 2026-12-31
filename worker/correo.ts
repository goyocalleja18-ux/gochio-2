import type { Env } from './entorno';
import { ahora } from './entorno';

export interface Correo { clave: string; para: string; asunto: string; texto: string; responder?: string }

/** Deja el email apuntado en la base de datos. La clave evita que se mande dos veces. */
export const apuntar = (env: Env, c: Correo) =>
  env.DB.prepare('INSERT OR IGNORE INTO correos (clave, para, asunto, texto, responder, creado) VALUES (?, ?, ?, ?, ?, ?)').bind(
    c.clave, c.para, c.asunto.replace(/[\r\n]+/g, ' ').slice(0, 180), c.texto, c.responder ?? null, ahora(),
  );

/** PDF (en base64) para el email que lleva esa misma clave. */
export const adjuntar = (env: Env, clave: string, nombre: string, pdf: string) => env.DB.prepare('INSERT OR IGNORE INTO adjuntos (clave, nombre, pdf) VALUES (?, ?, ?)').bind(clave, nombre, pdf);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Un párrafo «[Texto] https://…» es un botón. */
const BOTON = /^\[([^\]\n]+)\] (https?:\/\/\S+)$/;
const plano = (t: string) => t.split(/\n{2,}/).map((p) => p.replace(BOTON, '$1:\n$2')).join('\n\n');
const bloque = (p: string) => {
  const b = BOTON.exec(p);
  if (b) return `<p style="margin:0 0 24px"><a href="${esc(b[2])}" style="display:inline-block;background:#15171a;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:8px">${esc(b[1])}</a></p>`;
  return `<p style="margin:0 0 16px">${esc(p).replace(/https?:\/\/[^\s<]+[^\s<.,)]/g, '<a href="$&" style="color:#15171a">$&</a>').replace(/\n/g, '<br>')}</p>`;
};
/** Del texto sale el HTML: párrafos, saltos, botones y enlaces. Todo escapado. */
const html = (t: string) =>
  `<!doctype html><html lang="es"><body style="margin:0;background:#f3f4f5"><div style="max-width:560px;margin:0 auto;padding:32px 24px;font:16px/1.55 Arial,Helvetica,sans-serif;color:#15171a"><p style="font-weight:800;font-size:22px;letter-spacing:.04em;margin:0 0 24px">GOCHIO</p>${t
    .split(/\n{2,}/)
    .map(bloque)
    .join('')}</div></body></html>`;

export const correoListo = (env: Env) => Boolean(env.RESEND_API_KEY && env.CORREO_DE && env.CORREO_AVISOS);

/** Manda lo que esté pendiente. Si algo falla se queda apuntado y se reintenta cada 10 minutos. */
export async function enviarPendientes(env: Env) {
  if (!correoListo(env)) return;
  const { results } = await env.DB.prepare('SELECT * FROM correos WHERE enviado IS NULL AND intentos < 300 ORDER BY creado LIMIT 10').all<Correo>();
  for (const c of results) {
    let error = '';
    const a = await env.DB.prepare('SELECT nombre, pdf FROM adjuntos WHERE clave = ?').bind(c.clave).first<{ nombre: string; pdf: string }>();
    try {
      const r = await fetch(`${env.RESEND_API ?? 'https://api.resend.com'}/emails`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': c.clave },
        body: JSON.stringify({ from: env.CORREO_DE, to: [c.para], subject: c.asunto, text: plano(c.texto), html: html(c.texto), reply_to: c.responder ?? env.CORREO_AVISOS, ...(a && { attachments: [{ filename: a.nombre, content: a.pdf }] }) }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) error = `${r.status} ${(await r.text()).slice(0, 200)}`;
    } catch (e) {
      error = String(e).slice(0, 200);
    }
    if (error) console.error('correo', c.clave, error);
    await env.DB.prepare(error ? 'UPDATE correos SET intentos = intentos + 1, error = ? WHERE clave = ?' : 'UPDATE correos SET enviado = ?, error = NULL WHERE clave = ?')
      .bind(error || ahora(), c.clave)
      .run();
    if (a && !error) await env.DB.prepare('DELETE FROM adjuntos WHERE clave = ?').bind(c.clave).run();
  }
}
