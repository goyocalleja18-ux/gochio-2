// Lo que Google y las redes leen de la marca. Nada de esto se ve en la página.
import { families, products } from './coleccion';
import { redes } from './ficha';

export const ORIGEN = 'https://gochio.com';
/** Dirección definitiva de una página: con barra final, que es como la sirve Cloudflare. */
export const enlace = (path: string) => `${ORIGEN}${path.replace(/\/$/, '')}/`;

export const MARCA = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${ORIGEN}/#web`, name: 'GOCHIO', alternateName: ['Gochio', 'gochio.com'], url: enlace('/'), inLanguage: 'es', publisher: { '@id': `${ORIGEN}/#marca` } },
    {
      // La foto que proponemos a Google para la página de inicio. La última palabra la tiene Google.
      '@type': 'WebPage', '@id': `${ORIGEN}/#inicio`, url: enlace('/'), name: 'GOCHIO', isPartOf: { '@id': `${ORIGEN}/#web` }, about: { '@id': `${ORIGEN}/#marca` },
      primaryImageOfPage: { '@type': 'ImageObject', url: `${ORIGEN}/gafas-gochio.jpg`, contentUrl: `${ORIGEN}/gafas-gochio.jpg`, width: 1200, height: 1200, caption: 'Gafas deportivas GOCHIO con lente azul polarizada' },
    },
    {
      '@type': 'Organization', '@id': `${ORIGEN}/#marca`, name: 'GOCHIO', url: enlace('/'), logo: `${ORIGEN}/logo-gochio.png`,
      slogan: 'Eyes on your vibes', description: 'Marca de gafas deportivas diseñadas en España.', sameAs: redes.map(([, u]) => u),
    },
  ],
};

// Las páginas privadas llevan `noindex`. No bloquearlas en robots.txt: si Google no puede leerlas, no ve el `noindex`
// y las enseña como «No hay información disponible sobre esta página».
export const robots = (abierta: boolean) =>
  abierta ? `User-agent: *\nDisallow: /api/\n\nSitemap: ${ORIGEN}/sitemap.xml\n` : '# Web en preparación: no indexar hasta tener los datos legales.\nUser-agent: *\nDisallow: /\n';
export const mapa = (abierta: boolean) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${(abierta ? PAGINAS : []).map((p) => `<url><loc>${enlace(p)}</loc></url>`).join('\n')}\n</urlset>\n`;

/** Páginas que van en el mapa para Google, de más a menos importante. Las privadas no se ponen nunca. */
export const PAGINAS = [
  '/', ...families.map((f) => `/${f.id}`), ...products.map((p) => `/gafas/${p.slug}`),
  '/elige', '/tiendas', '/app', '/lista', '/distribuidores', '/empresas', '/ayuda',
  '/legal/envios-y-devoluciones', '/legal/garantia', '/legal/condiciones', '/legal/aviso-legal', '/legal/privacidad', '/legal/cookies',
];
