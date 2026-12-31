// Dibuja public/correo/cabecera.jpg: la cabecera de todos los emails de la web. Uso: node scripts/cabecera-correo.mjs
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
const logo = readFileSync('src/assets/logo/wordmark.svg', 'utf8').replace(/<\/?svg[^>]*>/g, '').replace(/currentColor/g, '#ffffff');
const W = 1200, H = 420;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
<linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2a44"/><stop offset=".4" stop-color="#5a5f86"/><stop offset=".68" stop-color="#d99a7c"/><stop offset=".86" stop-color="#f3c48c"/></linearGradient>
<radialGradient id="h"><stop offset="0" stop-color="#fff0cf" stop-opacity=".85"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient>
<linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9c6b80"/><stop offset="1" stop-color="#7a5068"/></linearGradient>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3a52"/><stop offset="1" stop-color="#23262b"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#c)"/>
<circle cx="600" cy="292" r="190" fill="url(#h)"/><circle cx="600" cy="292" r="34" fill="#fff3d9"/>
<path d="M0 338 90 306 170 322 280 284 370 318 470 330 560 314 650 332 760 304 850 316 960 270 1060 306 1130 290 1200 312V420H0z" fill="url(#a)"/>
<path d="M0 384 120 356 230 372 360 340 480 372 600 350 690 330 800 366 930 344 1040 370 1200 338V420H0z" fill="url(#b)"/>
<g transform="translate(373 92) scale(.565)">${logo}</g></svg>`;
await sharp(Buffer.from(svg)).jpeg({ quality: 84, mozjpeg: true }).toFile('public/correo/cabecera.jpg');
