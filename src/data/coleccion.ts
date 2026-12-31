// Fuente: «GOCHIO: briefing para la nueva web» (Claude Doc) + cambios de gama 2027 del titular
// (22/12/2026: MAREA pasa a ZENIT, CUMBRE pasa a ALBA, precios nuevos). Nada de aquí se inventa:
// lo que falta por confirmar está en src/data/ficha.ts y no se enseña.
//
// Cada nombre vive en un solo sitio: el de la línea en `families`, el de la variante en `products`
// (campo `color`). Las direcciones de las fichas usan el código GC (/gafas/gc-004/), así que
// renombrar una variante es cambiar una palabra aquí.

import { NOCHE, ficha } from './ficha';

export type FamilyId = 'air' | 'alba' | 'zenit';

export interface Family {
  id: FamilyId;
  name: string;
  lens: string;
  lensShort: string;
  category: string;
  price: number;
  light: string;
  line: string;
  hour: string;
  hourLabel: string;
  problem: string;
  explanation: string;
  yes: string[];
  careful: string[];
  /** Color de campo cuando la familia está en escena (tono de su lente). */
  tint: string;
  /** Color de texto legible sobre `tint`. */
  onTint: string;
  /** Cómo se ve el paisaje a través de la lente (simulación orientativa, CSS filter). */
  filter: string;
  sim: string;
}

export const families: Family[] = [
  {
    id: 'air',
    name: 'AIR',
    lens: 'Transparente, sin tinte ni espejo',
    lensShort: 'Transparente',
    category: 'Cat. 0',
    price: 49,
    light: 'Poca luz',
    line: 'Para cuando hay poca luz.',
    hour: '06:30',
    hourLabel: 'Amanecer, nubes, niebla',
    problem: 'Hay poca luz.',
    explanation:
      'Al amanecer, en un día nublado, con niebla o dentro del bosque, una lente oscura te quita lo poco que hay y no ves las raíces ni los baches. AIR no oscurece: lo ves todo y no te entra nada en los ojos.',
    yes: ['Amanecer y noche', 'Niebla, lluvia y días grises', 'Invierno y bosque cerrado', 'Protege del viento, el polvo, la lluvia y los insectos'],
    careful: ['No es una gafa de sol: no protege del deslumbramiento.'],
    tint: '#D9DEE3',
    onTint: '#15171A',
    filter: 'none',
    sim: 'No quita luz: solo protege.',
  },
  {
    id: 'alba',
    name: 'ALBA',
    lens: 'Fotocromática',
    lensShort: 'Fotocromática',
    category: 'Cat. 1–3',
    price: 79,
    light: 'Luz que cambia',
    line: 'Para la montaña, donde la luz cambia a cada rato.',
    hour: '11:00',
    hourLabel: 'Montaña',
    problem: 'Sol, sombra, sol.',
    explanation:
      'En la montaña la luz cambia cada pocos minutos. Una lente fija siempre se queda corta o se pasa.',
    yes: ['MTB y bici de montaña', 'Trail y senderismo', 'Rutas largas de sol a sombra', 'Bosque y alta montaña'],
    careful: [
      'No es instantánea: tarda en oscurecerse y algo más en aclararse.',
      'Con calor se oscurece menos.',
      'En el coche o tras un cristal casi no cambia (el cristal frena el ultravioleta).',
      'Para un día entero de sol fuerte en el agua, mejor ZENIT.',
      NOCHE,
    ],
    tint: '#B9CEDD',
    onTint: '#15171A',
    filter: 'brightness(.82) contrast(1.06) saturate(1.05) sepia(.08) hue-rotate(-8deg)',
    sim: 'Oscurece de forma moderada y se adapta a la luz.',
  },
  {
    id: 'zenit',
    name: 'ZENIT',
    lens: 'Polarizada',
    lensShort: 'Polarizada',
    category: 'Cat. 3',
    price: 69,
    light: 'Sol fuerte',
    line: 'Para el sol fuerte y los reflejos.',
    hour: '15:00',
    hourLabel: 'Mar',
    problem: 'El agua te ciega.',
    explanation:
      'El sol rebota en el agua y en el asfalto. Oscurecer no basta: hay que cortar el reflejo.',
    yes: ['Agua, playa y barco', 'Carretera y running', 'Nieve con sol', ...(ficha.conducir ? ['Conducir de día'] : [])],
    careful: [
      'Las pantallas de GPS, ciclocomputador o móvil pueden verse oscuras o con manchas.',
      'No es la mejor para MTB técnico: cuesta más leer el barro y la roca mojada.',
      'En la nieve también apaga el brillo de las placas de hielo.',
      'A algunas personas la polarización les resulta rara al principio: mejor probarla en tienda.',
      NOCHE,
    ],
    tint: '#1E2A36',
    onTint: '#EEF1F4',
    filter: 'brightness(.62) contrast(1.22) saturate(1.3) hue-rotate(-6deg)',
    sim: 'Oscurece, quita reflejos y sube contraste y color.',
  },
];

export interface Product {
  /** Dirección de la ficha: el código GC en minúsculas. No depende del nombre. */
  slug: string;
  /** Código de la variante (GC-001…GC-008). No cambia nunca. */
  code: string;
  family: FamilyId;
  /** Nombre completo: línea + variante. Se calcula solo, no escribirlo a mano. */
  name: string;
  /** Nombre de la variante (Black, Full White, Arctic Ice…). */
  color: string;
  /** true = nombre de variante provisional, pendiente del definitivo. */
  provisional?: boolean;
  sku: string;
  frame: string;
  lensColor: string;
  story: string;
  swatchFrame: string;
  swatchLens: string;
}

type RawProduct = Omit<Product, 'slug' | 'name' | 'sku'>;

const rawProducts: RawProduct[] = [
  { code: 'GC-001', family: 'air', color: 'Black', frame: 'Negro mate', lensColor: 'Transparente', story: 'La más discreta: para salir de noche, con niebla o en invierno.', swatchFrame: '#1b1c1e', swatchLens: '#e9edf0' },
  { code: 'GC-002', family: 'air', color: 'White', frame: 'Blanco mate', lensColor: 'Transparente', story: 'Blanca: con poca luz se te ve de lejos.', swatchFrame: '#f4f4f2', swatchLens: '#e9edf0' },
  { code: 'GC-007', family: 'alba', color: 'Arctic Ice', frame: 'Azul marino (Pantone propio)', lensColor: 'Azul hielo, espejo', story: 'Azul marino, el color de nuestra corona, con lente azul hielo. Solo existe en GOCHIO.', swatchFrame: '#1f2c57', swatchLens: '#b5cde0' },
  { code: 'GC-008', family: 'alba', color: 'Military Olive', frame: 'Verde militar, camuflaje (Pantone propio)', lensColor: 'Cobre, espejo', story: 'Verde militar con lente cobre. El cobre da contraste a la tierra y al bosque.', swatchFrame: '#4c5a39', swatchLens: '#b4652e' },
  { code: 'GC-003', family: 'zenit', color: 'Full Black', frame: 'Negro mate', lensColor: 'Negra, lisa', story: 'Toda negra. La que va con todo, del paseo marítimo a la carretera.', swatchFrame: '#18191b', swatchLens: '#2a2d31' },
  // Nombre provisional (pendiente del definitivo): cambiar solo `color`.
  { code: 'GC-004', family: 'zenit', color: 'Sunset', provisional: true, frame: 'Blanco mate', lensColor: 'Lila, espejo', story: 'Blanca con lente lila. Para las tardes de playa y la hora dorada.', swatchFrame: '#f4f4f2', swatchLens: '#c7a3e3' },
  { code: 'GC-005', family: 'zenit', color: 'Full White', frame: 'Blanco mate', lensColor: 'Plateada, espejo', story: 'Toda blanca, con lente plateada. Se ve de lejos y combina con cualquier ropa.', swatchFrame: '#f4f4f2', swatchLens: '#c4cbd4' },
  // Nombre provisional (pendiente del definitivo): cambiar solo `color`.
  { code: 'GC-006', family: 'zenit', color: 'Ocean', provisional: true, frame: 'Negro mate', lensColor: 'Azul, espejo', story: 'Negra con lente azul. Hecha para el mar.', swatchFrame: '#18191b', swatchLens: '#169fdc' },
];

export const products: Product[] = rawProducts.map((p) => ({
  ...p,
  slug: p.code.toLowerCase(),
  sku: p.code,
  name: `${families.find((f) => f.id === p.family)!.name} ${p.color}`,
}));

/** Busca una variante por su código o su dirección (GC-006 o gc-006). */
export const productByCode = (code: string) => products.find((p) => p.slug === code.toLowerCase())!;

export interface Activity {
  id: string;
  label: string;
  family: FamilyId;
  why: string;
  careful: string;
}

const todas: Activity[] = [
  { id: 'agua', label: 'Agua y playa', family: 'zenit', why: 'El sol rebota en el agua y te obliga a entornar los ojos. La polarizada corta ese reflejo: ves las olas y el fondo con contraste.', careful: 'Si usas el móvil para fotos o mapas, la pantalla puede verse más oscura.' },
  { id: 'carretera', label: 'Carretera y running', family: 'zenit', why: 'Con sol, el asfalto brilla y cansa la vista. La polarizada quita ese brillo y el camino se ve limpio.', careful: 'Si llevas GPS o ciclocomputador en el manillar, puede verse oscuro o con manchas.' },
  { id: 'nieve', label: 'Nieve con sol', family: 'zenit', why: 'La nieve devuelve casi toda la luz del sol. ZENIT la corta para que puedas mirar sin deslumbrarte.', careful: 'También apaga el brillo de las placas de hielo. Atento a ellas.' },
  { id: 'conducir', label: 'Conducir de día', family: 'zenit', why: 'Quita los reflejos del asfalto y del capó, que son los que más cansan al volante.', careful: 'Para conducir al anochecer o de noche no sirve ninguna gafa de sol.' },
  { id: 'mtb', label: 'MTB y montaña', family: 'alba', why: 'Entras y sales del bosque sin parar. La fotocromática se oscurece al sol y se aclara en la sombra: no tienes que cambiar de gafa.', careful: 'No es instantánea, y con mucho calor se oscurece menos.' },
  { id: 'trail', label: 'Trail y rutas largas', family: 'alba', why: 'Sales con poca luz y vuelves a pleno sol. Una sola gafa para toda la ruta.', careful: 'Para un día entero a pleno sol de verano, ZENIT oscurece más.' },
  { id: 'amanecer', label: 'Amanecer y noche', family: 'air', why: 'Sin sol, una lente oscura te quita lo poco que hay. AIR es transparente: ves todo y te protege del viento, el polvo y los insectos.', careful: 'No es una gafa de sol. Cuando salga el sol, mejor ALBA.' },
  { id: 'niebla', label: 'Niebla, lluvia e invierno', family: 'air', why: 'En días grises cualquier tinte sobra. AIR no quita luz y te protege del agua, el frío y el viento en los ojos.', careful: 'No te protege del deslumbramiento del sol.' },
];

// Conducir es un tema de seguridad: solo sale cuando el informe de ensayo lo confirme.
export const activities = todas.filter((a) => a.id !== 'conducir' || ficha.conducir);

export interface Shop {
  id: string;
  name: string;
  kind: string;
  street: string;
  city: string;
  phone?: string;
  phoneHref?: string;
  whatsapp?: string;
  whatsappHref?: string;
  hours: string[][];
  maps: string;
  lat: number;
  lon: number;
  /** true = tienda de ejemplo para la vista previa. Quitar antes de publicar. */
  demo?: boolean;
}

export const shops: Shop[] = [
  {
    id: 'mt-bikes',
    name: 'MT Bikes',
    kind: 'Tienda de bicis y taller',
    street: 'Carrer de Sant Joan 79',
    city: '08230 Matadepera (Barcelona)',
    phone: '937 470 474',
    phoneHref: 'tel:+34937470474',
    whatsapp: '681 020 460',
    whatsappHref: 'https://wa.me/34681020460',
    hours: [
      ['Lunes a viernes', '10:00–13:00 y 17:00–20:30'],
      ['Sábado', '10:00–13:30'],
      ['Domingo', 'Cerrado'],
    ],
    maps: 'https://www.google.com/maps/search/?api=1&query=MT+Bikes+Carrer+de+Sant+Joan+79+Matadepera',
    lat: 41.6036,
    lon: 2.0247,
  },
];

// TIENDAS DE EJEMPLO (solo vista previa). El titular pidió verlas en el mapa mientras llegan
// las tiendas reales. Se muestran marcadas como «Ejemplo» y solo existen en la vista previa: la web publicada no las lleva.
const demoHours = [['Horario', 'Ejemplo']];
const previa = (import.meta as { env?: Record<string, string> }).env?.PUBLIC_VISTA_PREVIA === '1';
export const demoShops: Shop[] = !previa ? [] : [
  { id: 'demo-tgn', name: 'Tienda de ejemplo', kind: 'Óptica', street: 'Dirección de ejemplo', city: 'Tarragona', hours: demoHours, maps: '#', lat: 41.1189, lon: 1.2445, demo: true },
  { id: 'demo-gir', name: 'Tienda de ejemplo', kind: 'Tienda de bicis', street: 'Dirección de ejemplo', city: 'Girona', hours: demoHours, maps: '#', lat: 41.9794, lon: 2.8214, demo: true },
  { id: 'demo-mad', name: 'Tienda de ejemplo', kind: 'Tienda de running', street: 'Dirección de ejemplo', city: 'Madrid', hours: demoHours, maps: '#', lat: 40.4168, lon: -3.7038, demo: true },
  { id: 'demo-vlc', name: 'Tienda de ejemplo', kind: 'Tienda de deportes de agua', street: 'Dirección de ejemplo', city: 'Valencia', hours: demoHours, maps: '#', lat: 39.4699, lon: -0.3763, demo: true },
  { id: 'demo-gra', name: 'Tienda de ejemplo', kind: 'Tienda de montaña', street: 'Dirección de ejemplo', city: 'Granada', hours: demoHours, maps: '#', lat: 37.1773, lon: -3.5986, demo: true },
  { id: 'demo-ss', name: 'Tienda de ejemplo', kind: 'Surf shop', street: 'Dirección de ejemplo', city: 'San Sebastián', hours: demoHours, maps: '#', lat: 43.3183, lon: -1.9812, demo: true },
  { id: 'demo-pmi', name: 'Tienda de ejemplo', kind: 'Tienda de bicis', street: 'Dirección de ejemplo', city: 'Palma', hours: demoHours, maps: '#', lat: 39.5696, lon: 2.6502, demo: true },
  { id: 'demo-jaca', name: 'Tienda de ejemplo', kind: 'Tienda de montaña', street: 'Dirección de ejemplo', city: 'Jaca (Huesca)', hours: demoHours, maps: '#', lat: 42.5704, lon: -0.5494, demo: true },
];

export const promise = [
  { title: 'Envío a domicilio', detail: 'Ves el precio en la cesta, antes de pagar.' },
  { title: '14 días', detail: 'Para devolverlas, sin dar explicaciones.' },
  { title: '3 años de garantía legal', detail: 'Contra defectos de fabricación.' },
];

export const LAUNCH = 'abril de 2027'; // ya no se muestra: la web se publica cuando las gafas estén a la venta

export const familyById = (id: FamilyId) => families.find((f) => f.id === id)!;
export const productsOf = (id: FamilyId) => products.filter((p) => p.family === id);
export const euro = (n: number) => `${n} €`;
