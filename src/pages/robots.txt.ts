import { indexable } from '../data/legal';
import { robots } from '../data/buscadores';
export const GET = () => new Response(robots(indexable));
