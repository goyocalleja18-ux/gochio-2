import { rmSync } from 'node:fs';
import { defineConfig } from 'astro/config';

// Páginas estáticas en dist/. El servidor de la tienda (pagos, pedidos, emails) está en worker/
// y todo se publica junto en Cloudflare (wrangler.jsonc).
const previa = process.env.PUBLIC_VISTA_PREVIA === '1';
export default defineConfig({
  site: 'https://gochio.com',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto', assets: 'assets' },
  compressHTML: true,
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  integrations: [
    {
      name: 'separar-vista-previa',
      hooks: {
        'astro:build:done': ({ dir }) => {
          // El portal de tiendas es una maqueta con datos inventados: nunca sale en la web publicada.
          // La gestión necesita servidor: no pinta nada en la vista previa.
          for (const p of previa ? ['gestion', 'pedido', '_headers', '_redirects'] : ['profesionales']) rmSync(new URL(p, dir), { recursive: true, force: true });
        },
      },
    },
  ],
});
