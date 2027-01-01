// Convierte la web construida (dist/) en una copia con rutas relativas, para poder
// verla desde cualquier carpeta o enlace de prueba (por ejemplo, un artifact privado).
// Uso: npm run build:preview  →  carpeta preview/
import { cpSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const SRC = 'dist';
const OUT = 'preview';
rmSync(OUT, { recursive: true, force: true });
cpSync(SRC, OUT, { recursive: true });

const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    statSync(p).isDirectory() ? walk(p) : files.push(p);
  }
})(OUT);
// Algunos alojamientos reservan los nombres que empiezan por "_": se renombran.
const renames = [];
for (let i = 0; i < files.length; i++) {
  const base = files[i].split(sep).pop();
  if (base.startsWith('_')) {
    const nuevo = 'p' + base.replace(/^_+/, '');
    const dest = join(dirname(files[i]), nuevo);
    renameSync(files[i], dest);
    renames.push([base, nuevo]);
    files[i] = dest;
  }
}
for (const f of files) {
  if (!renames.length || !/\.(html|css|js)$/.test(f)) continue;
  let s = readFileSync(f, 'utf8');
  for (const [a, b] of renames) s = s.split(a).join(b);
  writeFileSync(f, s);
}
const exists = new Set(files.map((f) => '/' + relative(OUT, f).split(sep).join('/')));

function toRel(fromFile, abs) {
  let [path, hash = ''] = abs.split('#');
  if (hash) hash = '#' + hash;
  if (path === '' ) return abs;
  // Páginas: /air → air/index.html
  if (!exists.has(path)) {
    const clean = path.replace(/\/$/, '');
    const idx = (clean === '' ? '' : clean) + '/index.html';
    if (exists.has(idx)) path = idx;
    else if (exists.has(clean + '.html')) path = clean + '.html';
  }
  let r = relative(dirname('/' + relative(OUT, fromFile).split(sep).join('/')), path).split(sep).join('/');
  if (!r.startsWith('.')) r = './' + r;
  return r + hash;
}

for (const f of files) {
  if (!/\.(html|css)$/.test(f)) continue;
  let s = readFileSync(f, 'utf8');
  s = s.replace(/(href|src|action|data-v-[a-z0-9]+)="(\/[^"/][^"]*|\/)"/g, (_, a, u) => `${a}="${toRel(f, u)}"`);
  s = s.replace(/srcset="([^"]+)"/g, (_, list) => `srcset="${list.replace(/(^|,\s*)(\/[^\s,]+)/g, (m, pre, u) => pre + toRel(f, u))}"`);
  s = s.replace(/"(thumb|url)":"(\/[^"]*)"/g, (_, k, u) => `"${k}":"${toRel(f, u)}"`);
  s = s.replace(/url\((['"]?)(\/[^)'"]+)\1\)/g, (_, q, u) => `url(${q}${toRel(f, u)}${q})`);
  // Cada página sabe a cuántas carpetas está de la portada (ver `ir` en src/scripts/api.ts).
  if (f.endsWith('.html')) s = s.replace('<html ', `<html data-raiz="${'../'.repeat(relative(OUT, f).split(sep).length - 1) || './'}" `);
  writeFileSync(f, s);
}
// Descripción para la vista previa privada en claude.ai
const home = join(OUT, 'index.html');
writeFileSync(home, readFileSync(home, 'utf8').replace('</title>', '</title><meta name="claude:search" content="Web de GOCHIO, marca española de gafas de sol deportivas: una lente para cada luz. Home con gafas en 3D que giran, simulador de lentes sobre paisajes, colección AIR, ALBA y ZENIT con cesta, mapa 3D de tiendas, app con compra simulada, página de gestión de la marca y zona de tiendas en depósito, con datos de ejemplo. Diseño claro y limpio con tipografía ancha.">'));
console.log(`preview/: ${files.length} archivos con rutas relativas`);
