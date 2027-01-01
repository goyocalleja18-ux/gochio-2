// DATOS LEGALES Y DE VENTA. Es el único sitio donde se escriben.
// `null` = pendiente: la web lo enseña como marcador visible y NO deja abrir la venta real.
// No inventar nada: rellenar solo con lo que confirme el titular.

export const titular = {
  nombre: null as string | null, // nombre y apellidos como en el DNI: falta que lo confirme por escrito
  nif: null as string | null,
  direccion: null as string | null, // calle, código postal y población
  // 31/12/2026: email actual de la empresa, hasta que exista uno del dominio.
  email: 'gochio2025@gmail.com' as string | null,
  // Solo llamadas y SMS: este número no tiene WhatsApp. No enlazarlo a WhatsApp.
  telefono: '635 66 56 44' as string | null,
};

export const venta = {
  /** Confirmado por el titular el 30/12/2026: a toda España. El precio sale del código postal (src/data/envio.ts). */
  zona: 'toda España' as string | null,
  /** Canarias, Ceuta y Melilla están fuera del IVA: precio y aduana, por revisar con la gestoría. Sin `true` no se vende allí de verdad. */
  fueraIvaRevisado: false,
  preparacion: '1 o 2 días laborables' as string | null,
  entrega: '1 o 2 días laborables desde que sale' as string | null, // confirmado el 31/12/2026
  /** Quién paga la devolución. «El cliente» solo vale si se le avisa antes de comprar (art. 108.1 TRLGDCU): está en la cesta, la ficha y las condiciones. */
  costeDevolucion: 'el cliente' as string | null,
};

/**
 * Fabricante: hay que enseñarlo en cada ficha (art. 19 Reglamento UE 2023/988).
 * Quien vende gafas con su propia marca cuenta como fabricante (art. 12 Reglamento UE 2016/425), así que es el titular, no la fábrica.
 */
export const fabricante = {
  datos: (titular.nombre && titular.direccion && titular.email ? `${titular.nombre} (GOCHIO), ${titular.direccion}, ${titular.email}` : null) as string | null,
  /**
   * Declaración UE de conformidad y documentación técnica a nombre del titular (arts. 8.2, 12 y 15 del Reglamento UE 2016/425).
   * La de la fábrica sirve de apoyo, pero no la sustituye. Poner `true` solo cuando exista y cubra estos modelos.
   */
  declaracion: false,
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
  ...faltan(fabricante, { datos: 'datos del fabricante' }),
  ...(fabricante.declaracion ? [] : ['declaración de conformidad a nombre de GOCHIO']),
];

/**
 * Salir en Google. El titular lo abre desde la gestión («Ajustes») al publicar sus datos: no hace falta escribirlos aquí
 * (worker/web.ts). Poner `true` únicamente si decide abrirlo antes.
 */
const GOOGLE_SIN_DATOS = false;
export const indexable = GOOGLE_SIN_DATOS || faltaTitular.length === 0;

