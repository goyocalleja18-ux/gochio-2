// DATOS LEGALES Y DE VENTA. Es el único sitio donde se escriben.
// `null` = pendiente: la web lo enseña como marcador visible y NO deja abrir la venta real.
// No inventar nada: rellenar solo con lo que confirme el titular.

export const titular = {
  nombre: null as string | null, // nombre y apellidos, o empresa
  nif: null as string | null,
  direccion: null as string | null, // calle, código postal y población
  email: null as string | null,
  telefono: null as string | null,
};

export const venta = {
  /** Confirmado por el titular el 30/12/2026: a toda España. El precio sale del código postal (src/data/envio.ts). */
  zona: 'toda España' as string | null,
  /** Canarias, Ceuta y Melilla están fuera del IVA: precio y aduana, por revisar con la gestoría. Sin `true` no se vende allí de verdad. */
  fueraIvaRevisado: false,
  preparacion: null as string | null, // «24–48 h laborables»
  entrega: null as string | null, // «2–4 días laborables»
  /** Quién paga la devolución: «el cliente» o «GOCHIO». */
  costeDevolucion: null as string | null,
};

/** Fabricante o responsable en la UE: hay que enseñarlo en cada ficha. */
export const fabricante = {
  datos: null as string | null, // nombre, dirección postal y email
  advertencias: null as string | null,
};

/** Se enseñan en la web. Tienen que coincidir con los activados en el panel de Stripe. */
export const mediosDePago = ['Tarjeta', 'Apple Pay', 'Google Pay', 'Bizum', 'PayPal'];

/** Valor real o marcador entre corchetes. */
export const dato = (v: string | null, marca: string) => v ?? `[${marca}]`;

const faltan = (o: Record<string, string | boolean | null>, nombres: Record<string, string>) =>
  Object.entries(nombres).filter(([k]) => !String(o[k] ?? '').trim()).map(([, n]) => n);

export const faltaTitular = faltan(titular, {
  nombre: 'nombre o empresa', nif: 'NIF', direccion: 'dirección', email: 'email de contacto', telefono: 'teléfono',
});
export const faltaVenta = [
  ...faltan(venta, { zona: 'zona de envío', preparacion: 'plazo de preparación', entrega: 'plazo de entrega', costeDevolucion: 'quién paga la devolución' }),
  ...faltan(fabricante, { datos: 'datos del fabricante', advertencias: 'advertencias del fabricante' }),
];

/** Con los datos del titular completos, la web se puede indexar en buscadores. */
export const indexable = faltaTitular.length === 0;

