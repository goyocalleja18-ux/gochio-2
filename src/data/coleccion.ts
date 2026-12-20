// Fuente: «GOCHIO: briefing para la nueva web» (Claude Doc). Nada de aquí se inventa:
// lo pendiente va entre corchetes y se muestra como marcador visible.

export type FamilyId = 'air' | 'cumbre' | 'marea';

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
    name: 'Air',
    lens: 'Transparente, sin tinte ni espejo',
    lensShort: 'Transparente',
    category: 'Cat. 0',
    price: 49,
    light: 'Poca luz',
    line: 'Para cuando no hay sol.',
    hour: '06:30',
    hourLabel: 'Amanecer',
    problem: 'Aún no hay sol.',
    explanation:
      'Con una lente oscura no ves las raíces ni los baches. Necesitas ver todo y que no te entre nada en los ojos.',
    yes: ['Amanecer y noche', 'Niebla, lluvia y días grises', 'Invierno y bosque cerrado', 'Protege del viento, el polvo, la lluvia y los insectos'],
    careful: ['No es una gafa de sol: no protege del deslumbramiento.'],
    tint: '#D9DEE3',
    onTint: '#15171A',
    filter: 'none',
    sim: 'No quita luz: solo protege.',
  },
  {
    id: 'cumbre',
    name: 'Cumbre',
    lens: 'Fotocromática',
    lensShort: 'Fotocromática',
    category: 'Cat. 1–3',
    price: 69,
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
      'Para un día entero de sol fuerte en el agua, mejor Marea.',
    ],
    tint: '#B9CEDD',
    onTint: '#15171A',
    filter: 'brightness(.82) contrast(1.06) saturate(1.05) sepia(.08) hue-rotate(-8deg)',
    sim: 'Oscurece de forma moderada y se adapta a la luz.',
  },
  {
    id: 'marea',
    name: 'Marea',
    lens: 'Polarizada',
    lensShort: 'Polarizada',
    category: 'Cat. 3',
    price: 59,
    light: 'Sol fuerte',
    line: 'Para el sol fuerte y los reflejos.',
    hour: '15:00',
    hourLabel: 'Mar',
    problem: 'El agua te ciega.',
    explanation:
      'El sol rebota en el agua y en el asfalto. Oscurecer no basta: hay que cortar el reflejo.',
    yes: ['Agua, playa y barco', 'Carretera y running', 'Nieve con sol', 'Conducir de día (pendiente del informe de ensayo)'],
    careful: [
      'Las pantallas de GPS, ciclocomputador o móvil pueden verse oscuras o con manchas.',
      'No es la mejor para MTB técnico: cuesta más leer el barro y la roca mojada.',
      'En la nieve también apaga el brillo de las placas de hielo.',
      'A algunas personas la polarización les marea al principio: mejor probarla en tienda.',
    ],
    tint: '#1E2A36',
    onTint: '#EEF1F4',
    filter: 'brightness(.62) contrast(1.22) saturate(1.3) hue-rotate(-6deg)',
    sim: 'Oscurece, quita reflejos y sube contraste y color.',
  },
];

export interface Product {
  slug: string;
  family: FamilyId;
  name: string;
  color: string;
  sku: string;
  frame: string;
  lensColor: string;
  story: string;
  swatchFrame: string;
  swatchLens: string;
}

export const products: Product[] = [
  { slug: 'air-black', family: 'air', name: 'Air Black', color: 'Black', sku: 'GOC-AIR-BLK', frame: 'Negro mate', lensColor: 'Transparente', story: 'La más discreta: para salir de noche, con niebla o en invierno.', swatchFrame: '#1b1c1e', swatchLens: '#e9edf0' },
  { slug: 'air-white', family: 'air', name: 'Air White', color: 'White', sku: 'GOC-AIR-WHT', frame: 'Blanco mate', lensColor: 'Transparente', story: 'Blanca: con poca luz se te ve de lejos.', swatchFrame: '#f4f4f2', swatchLens: '#e9edf0' },
  { slug: 'cumbre-ice', family: 'cumbre', name: 'Cumbre Ice', color: 'Ice', sku: 'GOC-CUM-ICE', frame: 'Azul marino (Pantone propio)', lensColor: 'Azul hielo, espejo', story: 'Azul marino, el color de nuestra corona, con lente azul hielo. Solo existe en GOCHIO.', swatchFrame: '#1f2c57', swatchLens: '#b5cde0' },
  { slug: 'cumbre-militar', family: 'cumbre', name: 'Cumbre Militar', color: 'Militar', sku: 'GOC-CUM-MIL', frame: 'Verde militar, camuflaje (Pantone propio)', lensColor: 'Cobre, espejo', story: 'Verde militar con lente cobre. El cobre da contraste a la tierra y al bosque.', swatchFrame: '#4c5a39', swatchLens: '#b4652e' },
  { slug: 'marea-full-black', family: 'marea', name: 'Marea Full Black', color: 'Full Black', sku: 'GOC-MAR-FBK', frame: 'Negro mate', lensColor: 'Negra, lisa', story: 'Toda negra. La que va con todo, del paseo marítimo a la carretera.', swatchFrame: '#18191b', swatchLens: '#2a2d31' },
  { slug: 'marea-full-white', family: 'marea', name: 'Marea Full White', color: 'Full White', sku: 'GOC-MAR-FWH', frame: 'Blanco mate', lensColor: 'Plateada, espejo', story: 'Toda blanca, con lente plateada. Se ve de lejos y combina con cualquier ropa.', swatchFrame: '#f4f4f2', swatchLens: '#c4cbd4' },
  { slug: 'marea-ocean', family: 'marea', name: 'Marea Ocean', color: 'Ocean', sku: 'GOC-MAR-OCN', frame: 'Negro mate', lensColor: 'Azul, espejo', story: 'Negra con lente azul. Hecha para el mar.', swatchFrame: '#18191b', swatchLens: '#169fdc' },
  { slug: 'marea-sunset', family: 'marea', name: 'Marea Sunset', color: 'Sunset', sku: 'GOC-MAR-SUN', frame: 'Blanco mate', lensColor: 'Lila, espejo', story: 'Blanca con lente lila. Para las tardes de playa y la hora dorada.', swatchFrame: '#f4f4f2', swatchLens: '#c7a3e3' },
];

export interface Activity {
  id: string;
  label: string;
  family: FamilyId;
  why: string;
  careful: string;
}

export const activities: Activity[] = [
  { id: 'agua', label: 'Agua y playa', family: 'marea', why: 'El sol rebota en el agua y te obliga a entornar los ojos. La polarizada corta ese reflejo: ves las olas y el fondo con contraste.', careful: 'Si usas el móvil para fotos o mapas, la pantalla puede verse más oscura.' },
  { id: 'carretera', label: 'Carretera y running', family: 'marea', why: 'Con sol, el asfalto brilla y cansa la vista. La polarizada quita ese brillo y el camino se ve limpio.', careful: 'Si llevas GPS o ciclocomputador en el manillar, puede verse oscuro o con manchas.' },
  { id: 'nieve', label: 'Nieve con sol', family: 'marea', why: 'La nieve devuelve casi toda la luz del sol. Marea la corta para que puedas mirar sin deslumbrarte.', careful: 'También apaga el brillo de las placas de hielo. Atento a ellas.' },
  { id: 'conducir', label: 'Conducir de día', family: 'marea', why: 'Quita los reflejos del asfalto y del capó, que son los que más cansan al volante.', careful: 'Para conducir al anochecer o de noche no sirve ninguna gafa de sol. La aptitud para conducir está pendiente del informe de ensayo.' },
  { id: 'mtb', label: 'MTB y montaña', family: 'cumbre', why: 'Entras y sales del bosque sin parar. La fotocromática se oscurece al sol y se aclara en la sombra: no tienes que cambiar de gafa.', careful: 'No es instantánea, y con mucho calor se oscurece menos.' },
  { id: 'trail', label: 'Trail y rutas largas', family: 'cumbre', why: 'Sales con poca luz y vuelves a pleno sol. Una sola gafa para toda la ruta.', careful: 'Para un día entero a pleno sol de verano, Marea oscurece más.' },
  { id: 'amanecer', label: 'Amanecer y noche', family: 'air', why: 'Sin sol, una lente oscura te quita lo poco que hay. Air es transparente: ves todo y te protege del viento, el polvo y los insectos.', careful: 'No es una gafa de sol. Cuando salga el sol, mejor Cumbre.' },
  { id: 'niebla', label: 'Niebla, lluvia e invierno', family: 'air', why: 'En días grises cualquier tinte sobra. Air no quita luz y te protege del agua, el frío y el viento en los ojos.', careful: 'No te protege del deslumbramiento del sol.' },
];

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
// las tiendas reales. Se muestran marcadas como «Ejemplo». Borrar este bloque antes de publicar.
const demoHours = [['Horario', 'Ejemplo']];
export const demoShops: Shop[] = [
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
  { title: 'Envío gratis', detail: 'Siempre, sin importe mínimo.' },
  { title: '14 días', detail: 'Para devolverlas, sin dar explicaciones.' },
  { title: '3 años de garantía legal', detail: 'Contra defectos de fabricación.' },
];

export const LAUNCH = 'abril de 2027'; // ya no se muestra: la web se publica cuando las gafas estén a la venta

export const familyById = (id: FamilyId) => families.find((f) => f.id === id)!;
export const productsOf = (id: FamilyId) => products.filter((p) => p.family === id);
export const euro = (n: number) => `${n} €`;
