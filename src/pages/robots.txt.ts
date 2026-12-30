import { indexable } from '../data/legal';
export const GET = () =>
  new Response(indexable ? 'User-agent: *\nDisallow: /api/\nDisallow: /gestion\nDisallow: /carrito\nDisallow: /pedido/\n' : '# Web en preparación: no indexar hasta tener los datos legales.\nUser-agent: *\nDisallow: /\n');
