// DATOS DE LA FICHA que tiene que confirmar GOCHIO o la fábrica. Es el único sitio donde se escriben.
// `null` = sin confirmar: la web no enseña esa fila y la gestión la recuerda en «Ajustes». No inventar nada.
import { fabricante, faltaTitular } from './legal';
import type { FamilyId } from './coleccion';

export const ficha = {
  peso: null as string | null,
  uv: null as string | null,
  /** Hace falta un informe EN ISO 12312-1 de cada lente. Mientras sea null, la web solo dice para qué NO valen. */
  conducir: null as string | null,
  /** Con la declaración UE de conformidad a nombre de GOCHIO: ver `fabricante.declaracion` en legal.ts. */
  ce: null as string | null,
  anchoFrontal: null as string | null,
  altoLente: null as string | null,
  puente: null as string | null,
  varilla: null as string | null,
};

/** Materiales, advertencias y contenido de la caja de cada línea, según los datos que mandó el titular el 31/12/2026. */
const MONTURA = 'TR90, con terminales de las patillas y almohadillas de la nariz de goma blanda';
const COMUNES = ['No mires directamente al sol ni a luces artificiales intensas.', 'No protegen contra impactos.'];
export const NOCHE = 'No son aptas para conducir de noche ni con poca luz.';
const CAJA = ['Las gafas', 'Funda dura', 'Funda blanda', 'Paño de microfibra', 'Hoja de instrucciones con tu código de acceso', 'Caja de cartón'];
export const porLinea: Record<FamilyId, { montura: string; lente: string; advertencias: string[]; caja: string[] }> = {
  air: { montura: MONTURA, lente: 'Policarbonato (PC)', advertencias: ['No son unas gafas de sol: no protegen del sol.', ...COMUNES], caja: ['Las gafas', 'Funda blanda', 'Tarjeta de información con tu código de acceso', 'Caja transparente de PVC'] },
  // Sin decir cuánto tardan: no hay ensayo del tiempo de cambio.
  alba: { montura: MONTURA, lente: 'Policarbonato (PC)', advertencias: [NOCHE, 'No se aclaran al instante: al entrar en un túnel o en un interior siguen oscuras un tiempo.', ...COMUNES], caja: CAJA },
  zenit: { montura: MONTURA, lente: 'TAC', advertencias: [NOCHE, ...COMUNES], caja: CAJA },
};
export const CUIDADOS = 'Límpialas con agua y un paño de microfibra, sin alcohol ni productos abrasivos. Guárdalas en un estuche o una funda, lejos del calor.';
/** Enlaces a las redes: [nombre, dirección]. */
export const redes: [string, string][] = [
  ['Instagram', 'https://www.instagram.com/gochio.es/'],
  ['TikTok', 'https://www.tiktok.com/@gochio.es'],
];

const NOMBRES: Record<keyof typeof ficha, string> = {
  peso: 'peso', uv: 'protección UV', conducir: 'si valen para conducir de día (informe de cada lente)', ce: 'marcado CE, con la declaración a nombre de GOCHIO',
  anchoFrontal: 'ancho frontal', altoLente: 'alto de la lente', puente: 'puente', varilla: 'varilla',
};
/** Lo que la web tiene escondido por no estar confirmado. No impide abrir la venta. */
export const faltaFicha = [
  ...faltaTitular.map((x) => `${x === 'NIF' ? 'DNI o NIF' : x} del titular (obligatorio por ley para vender)`),
  ...(Object.keys(NOMBRES) as (keyof typeof ficha)[]).filter((k) => !ficha[k]).map((k) => NOMBRES[k]),
  ...(fabricante.datos ? [] : ['datos del fabricante (salen de tu nombre y dirección)']),
  ...(redes.length ? [] : ['redes sociales']),
  'nombres definitivos de ZENIT Sunset y ZENIT Ocean',
];
