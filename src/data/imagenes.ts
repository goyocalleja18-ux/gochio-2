import type { ImageMetadata } from 'astro';
import airBlack from '../assets/gafas/air-black.png';
import airWhite from '../assets/gafas/air-white.png';
import cumbreIce from '../assets/gafas/cumbre-ice.png';
import cumbreMilitar from '../assets/gafas/cumbre-militar.png';
import mareaFullBlack from '../assets/gafas/marea-full-black.png';
import mareaFullWhite from '../assets/gafas/marea-full-white.png';
import mareaOcean from '../assets/gafas/marea-ocean.png';
import mareaSunset from '../assets/gafas/marea-sunset.png';

export const gafas: Record<string, ImageMetadata> = {
  'air-black': airBlack,
  'air-white': airWhite,
  'cumbre-ice': cumbreIce,
  'cumbre-militar': cumbreMilitar,
  'marea-full-black': mareaFullBlack,
  'marea-full-white': mareaFullWhite,
  'marea-ocean': mareaOcean,
  'marea-sunset': mareaSunset,
};

/** Imagen principal de cada familia */
export const familyHero: Record<string, string> = { air: 'air-black', cumbre: 'cumbre-ice', marea: 'marea-ocean' };

/** Gafas blancas con lente transparente: se ven mejor sobre un fondo gris medio. */
export const midStage = new Set(['air-white']);
