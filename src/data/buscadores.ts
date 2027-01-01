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
      '@type': 'Organization', '@id': `${ORIGEN}/#marca`, name: 'GOCHIO', url: enlace('/'), logo: `${ORIGEN}/logo-gochio.png`,
      slogan: 'Eyes on your vibes', description: 'Marca de gafas deportivas diseñadas en España.', sameAs: redes.map(([, u]) => u),
    },
  ],
};

/** Páginas que van en el mapa para Google, de más a menos importante. Las privadas no se ponen nunca. */
export const PAGINAS = [
  '/', ...families.map((f) => `/${f.id}`), ...products.map((p) => `/gafas/${p.slug}`),
  '/elige', '/tiendas', '/app', '/lista', '/distribuidores', '/empresas', '/ayuda',
  '/legal/envios-y-devoluciones', '/legal/garantia', '/legal/condiciones', '/legal/aviso-legal', '/legal/privacidad', '/legal/cookies',
];
