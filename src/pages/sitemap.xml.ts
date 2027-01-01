import { mapa } from '../data/buscadores';
import { indexable } from '../data/legal';
export const GET = () => new Response(mapa(indexable), { headers: { 'content-type': 'application/xml' } });
