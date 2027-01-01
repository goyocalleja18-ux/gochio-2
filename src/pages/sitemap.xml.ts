import { PAGINAS, enlace } from '../data/buscadores';
import { indexable } from '../data/legal';
export const GET = () =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${(indexable ? PAGINAS : []).map((p) => `<url><loc>${enlace(p)}</loc></url>`).join('\n')}\n</urlset>\n`, { headers: { 'content-type': 'application/xml' } });
