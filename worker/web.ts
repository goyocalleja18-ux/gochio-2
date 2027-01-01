// Las páginas son estáticas. Cuando el titular pone sus datos en la gestión y pulsa «Publicar», este archivo
// los escribe en los textos legales al servirlos y quita el «no salir en Google». Así no están nunca en el código.
import type { Env } from './entorno';
import { Aviso, ahora } from './entorno';
import { ajuste } from './base';
import { guardarAjuste, leerCasa } from './productos';
import { indexable } from '../src/data/legal';
import { mapa, robots } from '../src/data/buscadores';

interface Publico { nombre: string; nif: string; direccion: string }

/** Detecta una letra del DNI o del NIE mal copiada. Lo que no tiene esa forma no se comprueba. */
const letraMal = (nif: string) => {
  const m = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(nif);
  return !!m && (m[1] + m[2]).length === 8 && 'TRWAGMYFPDXBNJZSQVHLCKE'[Number('XYZ'.indexOf(m[1] || 'X') + m[2]) % 23] !== m[3];
};
export const publicada = async (env: Env) => (await ajuste(env, 'publica')) === '1';

/** Comprueba los datos antes de enseñarlos a todo el mundo. */
export function revisar(c: Publico) {
  if (!(c.nombre && c.nif && c.direccion)) throw new Aviso(400, 'Para publicarlos hacen falta tu nombre, tu DNI o NIF y tu dirección.');
  if (letraMal(c.nif.replace(/[\s.-]/g, ''))) throw new Aviso(400, 'Revisa el DNI o NIF: la letra no cuadra con los números.');
}
export async function publicar(env: Env, si: boolean) {
  if (si) revisar(await leerCasa(env));
  await guardarAjuste(env, 'publica', si ? 1 : 0).run();
  memoria = null;
}

let memoria: { hasta: number; datos: Publico | null } | null = null;
/** Los datos publicados, o null si todavía no. Se recuerdan un minuto para no preguntar a la base en cada visita. */
async function datosPublicos(env: Env) {
  if (memoria && memoria.hasta > ahora()) return memoria.datos;
  const datos = (await publicada(env)) ? await leerCasa(env) : null;
  memoria = { hasta: ahora() + 60, datos };
  return datos;
}
export const olvidar = () => { memoria = null; };

const texto = (s: string, tipo: string) => new Response(s, { headers: { 'content-type': `${tipo}; charset=utf-8`, 'cache-control': 'public, max-age=300' } });

export async function pagina(req: Request, env: Env) {
  const ruta = new URL(req.url).pathname;
  // Si la base de datos falla, la web sigue: se sirve la página tal como está construida.
  const datos = await datosPublicos(env).catch((e) => { console.error(e); return memoria?.datos ?? null; });
  if (!datos) return env.ASSETS.fetch(req);
  if (ruta === '/robots.txt') return texto(robots(true), 'text/plain');
  if (ruta === '/sitemap.xml') return texto(mapa(true), 'application/xml');
  // Sin esto, quien ya tuviera la página guardada (Google incluido) recibiría «no ha cambiado».
  const pide = new Request(req);
  pide.headers.delete('if-none-match');
  pide.headers.delete('if-modified-since');
  const r = await env.ASSETS.fetch(pide);
  if (!r.headers.get('content-type')?.startsWith('text/html')) return r;
  const sale = new Response(r.body, r);
  sale.headers.delete('etag');
  return new HTMLRewriter()
    .on('meta[data-abrir]', { element(e) { if (!indexable) e.setAttribute('content', 'max-image-preview:large'); e.removeAttribute('data-abrir'); } })
    .on('p[data-legal]', {
      element(e) {
        const t = e.getAttribute('data-legal')!;
        e.setInnerContent(t.replace(/%(nombre|nif|direccion)%/g, (_, k: keyof Publico) => datos[k]));
        e.removeAttribute('data-legal');
      },
    })
    .transform(sale);
}
