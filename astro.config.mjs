import { defineConfig } from 'astro/config';

// Web estática: HTML/CSS/JS plano que se puede subir a cualquier hosting
// (Vercel, Netlify, Hostinger) o portar a un tema de Shopify en abril de 2027.
export default defineConfig({
  site: 'https://gochio.com',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto', assets: 'assets' },
  compressHTML: true,
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
