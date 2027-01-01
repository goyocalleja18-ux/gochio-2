import { indexable } from '../data/legal';
import { ORIGEN } from '../data/buscadores';
// Las páginas privadas llevan `noindex`. No bloquearlas aquí: si Google no puede leerlas, no ve el `noindex`
// y las enseña como «No hay información disponible sobre esta página».
export const GET = () =>
  new Response(indexable ? `User-agent: *\nDisallow: /api/\n\nSitemap: ${ORIGEN}/sitemap.xml\n` : '# Web en preparación: no indexar hasta tener los datos legales.\nUser-agent: *\nDisallow: /\n');
