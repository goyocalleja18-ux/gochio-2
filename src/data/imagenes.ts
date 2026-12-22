import type { ImageMetadata } from 'astro';
import gc001 from '../assets/gafas/gc-001.png';
import gc002 from '../assets/gafas/gc-002.png';
import gc003 from '../assets/gafas/gc-003.png';
import gc004 from '../assets/gafas/gc-004.png';
import gc005 from '../assets/gafas/gc-005.png';
import gc006 from '../assets/gafas/gc-006.png';
import gc007 from '../assets/gafas/gc-007.png';
import gc008 from '../assets/gafas/gc-008.png';

/** Recorte de cada variante, por su código GC (el código no cambia aunque cambie el nombre). */
export const gafas: Record<string, ImageMetadata> = {
  'gc-001': gc001,
  'gc-002': gc002,
  'gc-003': gc003,
  'gc-004': gc004,
  'gc-005': gc005,
  'gc-006': gc006,
  'gc-007': gc007,
  'gc-008': gc008,
};

/** Imagen principal de cada línea */
export const familyHero: Record<string, string> = { air: 'gc-001', alba: 'gc-007', zenit: 'gc-006' };

/** Gafas blancas con lente transparente: se ven mejor sobre un fondo gris medio. */
export const midStage = new Set(['gc-002']);
