// DATOS DE LA FICHA que tiene que confirmar GOCHIO o la fábrica. Es el único sitio donde se escriben.
// `null` = sin confirmar: la web no enseña esa fila y la gestión la recuerda en «Ajustes». No inventar nada.
import { fabricante, faltaTitular, titular } from './legal';

export const ficha = {
  peso: null as string | null,
  material: null as string | null,
  uv: null as string | null,
  /** Según el informe EN ISO 12312-1. Mientras sea null, la web no dice nada de conducir. */
  conducir: null as string | null,
  /** Con la declaración UE de conformidad en la mano. */
  ce: null as string | null,
  anchoFrontal: null as string | null,
  altoLente: null as string | null,
  puente: null as string | null,
  varilla: null as string | null,
  caja: null as string | null,
  cuidados: null as string | null,
};
/** Enlaces a las redes: [nombre, dirección]. */
export const redes: [string, string][] = [];

const NOMBRES: Record<keyof typeof ficha, string> = {
  peso: 'peso', material: 'material de la montura', uv: 'protección UV', conducir: 'si valen para conducir', ce: 'declaración de conformidad CE',
  anchoFrontal: 'ancho frontal', altoLente: 'alto de la lente', puente: 'puente', varilla: 'varilla', caja: 'qué viene en la caja', cuidados: 'instrucciones de cuidado',
};
/** Lo que la web tiene escondido por no estar confirmado. No impide abrir la venta. */
export const faltaFicha = [
  ...faltaTitular.map((x) => `${x === 'NIF' ? 'DNI o NIF' : x} del titular (obligatorio por ley para vender)`),
  ...(Object.keys(NOMBRES) as (keyof typeof ficha)[]).filter((k) => !ficha[k]).map((k) => NOMBRES[k]),
  ...(titular.nombre && fabricante.advertencias ? [] : ['fabricante y advertencias']),
  ...(redes.length ? [] : ['redes sociales']),
  'nombres definitivos de ZENIT Sunset y ZENIT Ocean',
];
