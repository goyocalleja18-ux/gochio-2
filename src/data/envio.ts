// Envío: el precio depende de la dirección y de si va una gafa o más. Con IVA, en céntimos.
// Son los precios de partida; los que valen se cambian en /gestion → Ajustes.
// Propuestos el 30/12/2026 y pendientes de que el titular los confirme.
export type Zona = 'peninsula' | 'baleares' | 'canarias' | 'ceuta';
export type Envios = Record<Zona, [una: number, varias: number]>;
export const ZONAS: { id: Zona; nombre: string }[] = [
  { id: 'peninsula', nombre: 'Península' },
  { id: 'baleares', nombre: 'Baleares' },
  { id: 'canarias', nombre: 'Canarias' },
  { id: 'ceuta', nombre: 'Ceuta y Melilla' },
];
export const enviosBase: Envios = { peninsula: [495, 495], baleares: [795, 795], canarias: [1495, 1495], ceuta: [1495, 1495] };

/** La zona sale del código postal: el cliente no la elige. */
export function zonaDe(cp: string): Zona | null {
  if (!/^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(cp)) return null;
  if (/^07/.test(cp)) return 'baleares';
  if (/^(35|38)/.test(cp)) return 'canarias';
  if (/^5[12]/.test(cp)) return 'ceuta';
  return 'peninsula';
}
/** «4,95 €»: el envío más barato, para los textos de la web. */
export const enEuros = (c: number) => `${(c / 100).toLocaleString('es-ES', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}\u00a0€`;
export const minimo = (e: Envios) => Math.min(...Object.values(e).flat());
export const envioDesde = enEuros(minimo(enviosBase));
export const costeEnvio = (e: Envios, z: Zona, gafas: number) => e[z][gafas > 1 ? 1 : 0];
