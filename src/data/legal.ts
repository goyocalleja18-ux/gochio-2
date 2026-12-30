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
  /** Zona de envío. El servidor la aplica por código postal (ver `cpServido`). Por confirmar. */
  zona: null as string | null,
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

const faltan = (o: Record<string, string | null>, nombres: Record<string, string>) =>
  Object.entries(nombres).filter(([k]) => !o[k]?.trim()).map(([, n]) => n);

export const faltaTitular = faltan(titular, {
  nombre: 'nombre o empresa', nif: 'NIF', direccion: 'dirección', email: 'email de contacto', telefono: 'teléfono',
});
export const faltaVenta = [
  ...faltan(venta, { zona: 'zona de envío', preparacion: 'plazo de preparación', entrega: 'plazo de entrega', costeDevolucion: 'quién paga la devolución' }),
  ...faltan(fabricante, { datos: 'datos del fabricante', advertencias: 'advertencias del fabricante' }),
];

/** Con los datos del titular completos, la web se puede indexar en buscadores. */
export const indexable = faltaTitular.length === 0;

/** Península y Baleares: fuera Las Palmas (35), Tenerife (38), Ceuta (51) y Melilla (52). */
export const cpServido = (cp: string) => /^(0[1-9]|[1-4]\d|50)\d{3}$/.test(cp) && !/^(35|38)/.test(cp);
