// Dibuja el logo para Google y las pestañas, y la imagen que sale al compartir la web. Uso: node scripts/iconos.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const TINTA = '#15171a';
const svg = (f, w) => sharp(Buffer.from(readFileSync(`src/assets/logo/${f}.svg`, 'utf8').replaceAll('currentColor', TINTA)), { density: 300 }).resize({ width: w }).png().toBuffer();
const icono = async (lado, parte = 0.62) =>
  sharp({ create: { width: lado, height: lado, channels: 3, background: '#ffffff' } })
    .composite([{ input: await svg('crown', Math.round(lado * parte)) }]).png({ compressionLevel: 9 }).toBuffer();

writeFileSync('public/favicon-192.png', await icono(192));
writeFileSync('public/apple-touch-icon.png', await icono(180));
writeFileSync('public/logo-gochio.png', await icono(512));
// ICO con un PNG de 48 px dentro.
const p = await icono(48, 0.7);
const cab = Buffer.alloc(22);
cab.writeUInt16LE(1, 2); cab.writeUInt16LE(1, 4); cab[6] = 48; cab[7] = 48;
cab.writeUInt16LE(1, 10); cab.writeUInt16LE(24, 12); cab.writeUInt32LE(p.length, 14); cab.writeUInt32LE(22, 18);
writeFileSync('public/favicon.ico', Buffer.concat([cab, p]));

// Imagen para compartir: la gafa de la portada con el logo.
const gafa = await sharp('src/assets/gafas/gc-007.png').resize({ width: 860 }).toBuffer();
const g = await sharp(gafa).metadata();
const corona = await svg('crown', 64);
const palabra = await svg('wordmark', 260);
const [c, w] = [await sharp(corona).metadata(), await sharp(palabra).metadata()];
const x = Math.round((1200 - c.width - 28 - w.width) / 2);
await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#f3f4f5' } })
  .composite([
    { input: corona, left: x, top: 72 },
    { input: palabra, left: x + c.width + 28, top: 72 + Math.round((c.height - w.height) / 2) },
    { input: gafa, left: Math.round((1200 - g.width) / 2), top: 170 + Math.max(0, Math.round((420 - g.height) / 2)) },
  ]).jpeg({ quality: 86, mozjpeg: true }).toFile('public/compartir.jpg');

// Foto para el resultado de Google: cuadrada y sin texto, para que llene la miniatura y se entienda en pequeño.
await sharp({ create: { width: 1200, height: 1200, channels: 3, background: '#f3f4f5' } })
  .composite([{ input: await sharp('src/assets/gafas/gc-006.png').resize({ width: 1110 }).toBuffer(), gravity: 'centre' }])
  .jpeg({ quality: 88, mozjpeg: true }).toFile('public/gafas-gochio.jpg');
