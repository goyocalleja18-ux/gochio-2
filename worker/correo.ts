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
/** Un párrafo con solo «3 × Modelo, lente tal (GC-001)» y «Total: 3» es una tabla de gafas. */
const GAFAS = /^(\d+) × (.+?)(?:, (lente [^(]+?))? \(([^()]+)\)$/;
const TOTAL = /^Total: (\d+)$/;
const tabla = (ls: string[]) => {
  const fila = (a: string, n: string, raya: string, t = 16) => `<tr><td style="padding:12px 0;${raya}">${a}</td><td align="right" valign="top" style="padding:12px 0 12px 16px;font-size:${t}px;font-weight:800;${raya}">${n}</td></tr>`;
  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;border-top:2px solid #15171a;font-size:16px;line-height:22px">${ls.map((l) => {
    const t = TOTAL.exec(l);
    if (t) return fila('<strong>Total</strong>', t[1], '', 20);
    const [, n, nombre, lente, ref] = GAFAS.exec(l)!;
    return fila(`<strong>${esc(nombre)}</strong><br><span style="font-size:13px;line-height:20px;color:#5b626b">${lente ? `${esc(lente[0].toUpperCase() + lente.slice(1))} · ` : ''}${esc(ref)}</span>`, n, 'border-bottom:1px solid #d1d6db');
  }).join('')}</table>`;
};
const bloque = (p: string) => {
  const ls = p.split('\n');
  if (GAFAS.test(ls[0]) && ls.every((l, i) => GAFAS.test(l) || (i === ls.length - 1 && TOTAL.test(l)))) return tabla(ls);
  const b = BOTON.exec(p);
  if (b) return `<p style="margin:0 0 24px"><a href="${esc(b[2])}" style="display:inline-block;background:#15171a;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:8px">${esc(b[1])}</a></p>`;
  return `<p style="margin:0 0 16px">${esc(p).replace(/https?:\/\/[^\s<]+[^\s<.,)]/g, '<a href="$&" style="color:#15171a">$&</a>').replace(/\n/g, '<br>')}</p>`;
};
const WEB = 'https://gochio.com';
/** Un párrafo con el enlace de baja va en pequeño, al pie. */
const BAJA = /https?:\/\/\S+\/lista\/baja\?k=([0-9a-f]{32})/;
/** Del asunto y el texto sale el HTML, con la cabecera de GOCHIO. Todo escapado. */
const html = (c: Correo) => {
  const ps = c.texto.split(/\n{2,}/);
  const pie = ps.filter((p) => BAJA.test(p));
  const cuerpo = ps.filter((p) => !BAJA.test(p));
  const pequeño = 'margin:0 0 8px;font-size:13px;line-height:20px;color:#5b626b';
  // Lo que se lee en la bandeja al lado del asunto.
  const resumen = (cuerpo.find((p) => p.length > 40 && !BOTON.test(p)) ?? '').replace(/\s+/g, ' ').slice(0, 110);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.asunto)}</title></head><body style="margin:0;padding:0;background:#f3f4f5"><div style="display:none;max-height:0;overflow:hidden">${esc(resumen)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f4f5"><tr><td align="center" style="padding:20px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;font-family:Archivo,'Helvetica Neue',Helvetica,Arial,sans-serif;color:#15171a"><tr><td bgcolor="#23262b"><a href="${WEB}"><img src="${WEB}/correo/cabecera.jpg" width="560" alt="GOCHIO" style="display:block;width:100%;height:auto;border:0;font-size:26px;line-height:60px;font-weight:800;text-align:center;color:#ffffff"></a></td></tr><tr><td style="padding:32px 28px 12px;font-size:16px;line-height:25px"><h1 style="margin:0 0 20px;font-size:25px;line-height:31px;font-weight:800">${esc(c.asunto.replace(/^\[prueba\] /i, ''))}</h1>${cuerpo.map(bloque).join('')}</td></tr></table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:Archivo,'Helvetica Neue',Helvetica,Arial,sans-serif"><tr><td align="center" style="padding:20px 28px"><p style="${pequeño}"><strong>Eyes on your vibes</strong> · <a href="${WEB}" style="color:#5b626b">gochio.com</a></p>${c.responder ? '' : `<p style="${pequeño}">¿Dudas? Responde a este email.</p>`}${pie.map((p) => `<p style="${pequeño}">${esc(p).replace(/date de baja: (https?:\/\/\S+)/, '<a href="$1" style="color:#5b626b">date de baja</a>.')}</p>`).join('')}</td></tr></table></td></tr></table></body></html>`;
};

export const correoListo = (env: Env) => Boolean(env.RESEND_API_KEY && env.CORREO_DE && env.CORREO_AVISOS);

/** Emails de la lista («lista:…») que salen al día como mucho. El plan gratis de Resend da 100, y los comparten la web y los códigos de la app: el resto queda libre para pedidos y accesos. */
export const LISTA_AL_DIA = 60;
/** Manda lo que esté pendiente, los de la lista al final. Si algo falla se queda apuntado y se reintenta cada 10 minutos. */
export async function enviarPendientes(env: Env) {
  if (!correoListo(env)) return;
  // Resend cuenta los días en hora UTC.
  const hoy = (await env.DB.prepare(`SELECT count(*) AS n FROM correos WHERE clave LIKE 'lista:%' AND enviado >= ?`).bind(ahora() - (ahora() % 86400)).first<{ n: number }>())!.n;
  const { results } = await env.DB.prepare(`SELECT * FROM (SELECT * FROM correos WHERE enviado IS NULL AND intentos < 300 AND clave NOT LIKE 'lista:%' ORDER BY creado LIMIT 10) UNION ALL SELECT * FROM (SELECT * FROM correos WHERE enviado IS NULL AND intentos < 300 AND clave LIKE 'lista:%' ORDER BY creado LIMIT ?) LIMIT 10`).bind(Math.max(0, Math.min(10, LISTA_AL_DIA - hoy))).all<Correo>();
  for (const c of results) {
    let error = '';
    const k = BAJA.exec(c.texto)?.[1];
    const a = await env.DB.prepare('SELECT nombre, pdf FROM adjuntos WHERE clave = ?').bind(c.clave).first<{ nombre: string; pdf: string }>();
    try {
      const r = await fetch(`${env.RESEND_API ?? 'https://api.resend.com'}/emails`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': c.clave },
        body: JSON.stringify({ from: env.CORREO_DE, to: [c.para], subject: c.asunto, text: plano(c.texto), html: html(c), reply_to: c.responder ?? env.CORREO_AVISOS, ...(k && { headers: { 'List-Unsubscribe': `<${WEB}/api/baja?k=${k}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }), ...(a && { attachments: [{ filename: a.nombre, content: a.pdf }] }) }),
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
