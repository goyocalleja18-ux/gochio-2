// Albaranes y facturas en PDF (A4). Se hacen en el navegador: se cargan solo cuando alguien pide uno.
import { PDFDocument, PDFOperator, PDFOperatorNames as Op, closePath, lineTo, moveTo, popGraphicsState, pushGraphicsState, rgb, setFillingRgbColor, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import textoTtf from '../assets/fuentes/archivo-texto.ttf?inline';
import negritaTtf from '../assets/fuentes/archivo-negrita.ttf?inline';
import titularTtf from '../assets/fuentes/archivo-titular.ttf?inline';
import marca from '../assets/logo/wordmark.svg?raw';
import corona from '../assets/logo/crown.svg?raw';

export interface Parte { rotulo: string; nombre: string; lineas: string[] }
export interface Documento {
  tipo: string; numero: string; archivo: string;
  /** Logo de otra empresa (JPEG en data URL). `null`: el de GOCHIO. Vacío: solo su nombre. */
  logo: string | null;
  de: Parte; para: Parte; datos: [string, string][];
  filas: { ref: string; nombre: string; detalle: string; uds: number; precio?: string; importe?: string }[];
  uds: number; totales: [string, string][];
  notas: [string, string][];
  /** Recuadros para firmar. Con texto en el segundo si la entrega ya está confirmada. */
  firmas: { entrega: string; recibe: string } | null;
  pie: string;
}
const TINTA = rgb(0.082, 0.09, 0.102), GRIS = rgb(0.36, 0.39, 0.42), RAYA = rgb(0.82, 0.84, 0.86), FONDO = rgb(0.953, 0.957, 0.961);
const [ANCHO, ALTO, M] = [595.28, 841.89, 48];
const X2 = ANCHO - M;

/** Dibuja un logo de la web. Sus trazos son solo rectas. `alto` en puntos; devuelve el ancho. */
function trazo(p: PDFPage, svg: string, x: number, y: number, alto: number) {
  const [, , w, h] = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number);
  const k = alto / h;
  const ops: PDFOperator[] = [];
  for (const parte of / d="([^"]+)"/.exec(svg)![1].split('M').slice(1)) {
    const n = parte.match(/-?[\d.]+/g)!.map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) ops.push((i ? lineTo : moveTo)(x + n[i] * k, y + alto - n[i + 1] * k));
    ops.push(closePath());
  }
  p.pushOperators(pushGraphicsState(), setFillingRgbColor(TINTA.red, TINTA.green, TINTA.blue), ...ops, PDFOperator.of(Op.FillEvenOdd), popGraphicsState());
  return w * k;
}

export async function crear(d: Documento): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [texto, negrita, titular] = await Promise.all([textoTtf, negritaTtf, titularTtf].map((f) => pdf.embedFont(f, { subset: true })));
  const letras = new Set(texto.getCharacterSet());
  /** Un signo que la letra no tenga (un emoji en una nota) se quita en vez de salir como un cuadro. */
  const limpio = (s: string) => [...s.replace(/\s+/g, ' ')].filter((c) => letras.has(c.codePointAt(0)!)).join('').trim();
  const imagen = d.logo ? await pdf.embedJpg(d.logo) : null;
  pdf.setTitle(`${d.tipo} ${d.numero}`); pdf.setAuthor(d.de.nombre); pdf.setCreator('GOCHIO'); pdf.setLanguage('es-ES');

  let p!: PDFPage;
  let y = 0;
  const pon = (s: string, x: number, o: { f?: PDFFont; t?: number; c?: typeof TINTA; der?: boolean; en?: number } = {}) => {
    const { f = texto, t = 9.5, c = TINTA, der = false, en = y } = o;
    const v = limpio(s);
    p.drawText(v, { x: der ? x - f.widthOfTextAtSize(v, t) : x, y: en, size: t, font: f, color: c });
  };
  const parrafo = (s: string, ancho: number, f = texto, t = 9.5) => {
    const r: string[] = [];
    let l = '';
    for (let w of limpio(s).split(' ')) {
      if (l && f.widthOfTextAtSize(`${l} ${w}`, t) > ancho) { r.push(l); l = ''; }
      // Una palabra más larga que la columna se parte.
      while (f.widthOfTextAtSize(w, t) > ancho) { let i = w.length - 1; while (i > 1 && f.widthOfTextAtSize(w.slice(0, i), t) > ancho) i--; r.push(w.slice(0, i)); w = w.slice(i); }
      l = l ? `${l} ${w}` : w;
    }
    return l ? [...r, l] : r;
  };
  const raya = (en: number, g = 0.75, c = RAYA, x1 = M, x2 = X2) => p.drawLine({ start: { x: x1, y: en }, end: { x: x2, y: en }, thickness: g, color: c });
  const rotulo = (s: string, x: number, en = y, der = false) => pon(s, x, { t: 7.5, c: GRIS, f: negrita, en, der });

  const cabecera = (primera: boolean) => {
    p = pdf.addPage([ANCHO, ALTO]);
    if (!primera) { y = ALTO - M; pon(`${d.tipo} ${d.numero}`, M, { f: negrita }); pon(d.de.nombre, X2, { der: true, c: GRIS }); y -= 26; return; }
    const arriba = ALTO - 44;
    if (d.logo === null) { const w = trazo(p, corona, M, arriba - 27, 27); trazo(p, marca, M + w + 10, arriba - 24, 20); }
    else if (imagen) { const k = Math.min(150 / imagen.width, 62 / imagen.height); p.drawImage(imagen, { x: M, y: arriba - imagen.height * k + 4, width: imagen.width * k, height: imagen.height * k }); }
    else pon(d.de.nombre, M, { f: titular, t: 15, en: arriba - 20 });
    pon(d.tipo, X2, { f: titular, t: 21, der: true, en: arriba - 16 });
    pon(d.numero, X2, { f: negrita, t: 11.5, der: true, en: arriba - 34 });
    y = arriba - 82;
    raya(y, 1.6, TINTA);
    y -= 22;
    // Quién lo hace y para quién
    const mitad = (X2 - M - 32) / 2;
    const alto = [d.de, d.para].map((q, i) => {
      const x = M + i * (mitad + 32);
      let z = y;
      rotulo(q.rotulo, x, z); z -= 15;
      for (const l of parrafo(q.nombre, mitad, negrita, 11)) { pon(l, x, { f: negrita, t: 11, en: z }); z -= 14; }
      for (const s of q.lineas.filter(Boolean)) for (const l of parrafo(s, mitad)) { pon(l, x, { en: z }); z -= 13; }
      return z;
    });
    y = Math.min(...alto) - 12;
    const caja = 40;
    p.drawRectangle({ x: M, y: y - caja, width: X2 - M, height: caja, color: FONDO });
    const w = (X2 - M - 24) / d.datos.length;
    d.datos.forEach(([a, b], i) => { rotulo(a, M + 12 + i * w, y - 16); pon(b, M + 12 + i * w, { f: negrita, t: 10, en: y - 30 }); });
    y -= caja + 24;
  };
  const conPrecio = d.filas.some((f) => f.importe);
  const xs = { ref: M, nombre: M + 66, uds: conPrecio ? X2 - 172 : X2, precio: X2 - 82, importe: X2 };
  const titulos = () => {
    rotulo('Referencia', xs.ref); rotulo('Descripción', xs.nombre); rotulo('Unidades', xs.uds, y, true);
    if (conPrecio) { rotulo('Precio sin IVA', xs.precio, y, true); rotulo('Importe', xs.importe, y, true); }
    y -= 8; raya(y, 1, TINTA); y -= 17;
  };
  const cabe = (n: number, tabla = false) => { if (y - n < 74) { cabecera(false); if (tabla) titulos(); } };

  cabecera(true); titulos();
  for (const f of d.filas) {
    const ls = parrafo(f.nombre, xs.uds - xs.nombre - 60, negrita, 10);
    const alto = ls.length * 13 + (f.detalle ? 12 : 0) + 11;
    cabe(alto, true);
    pon(f.ref, xs.ref, { c: GRIS }); pon(String(f.uds), xs.uds, { f: negrita, t: 10, der: true });
    if (f.precio) pon(f.precio, xs.precio, { der: true });
    if (f.importe) pon(f.importe, xs.importe, { der: true });
    for (const l of ls) { pon(l, xs.nombre, { f: negrita, t: 10 }); y -= 13; }
    if (f.detalle) { pon(f.detalle, xs.nombre, { t: 8.5, c: GRIS }); y -= 12; }
    y += 5; raya(y); y -= 16;
  }
  cabe(d.totales.length * 17 + 40);
  y -= 2;
  if (d.totales.length) {
    pon(`${d.uds} ${d.uds === 1 ? 'unidad' : 'unidades'}`, M, { c: GRIS });
    d.totales.forEach(([a, b], i) => {
      const ultimo = i === d.totales.length - 1;
      if (ultimo) { raya(y + 9, 1.2, TINTA, X2 - 210); y -= 10; }
      pon(a, X2 - 210, { f: ultimo ? negrita : texto, t: ultimo ? 12 : 9.5, c: ultimo ? TINTA : GRIS });
      pon(b, X2, { der: true, f: ultimo ? titular : texto, t: ultimo ? 13 : 9.5 });
      y -= 17;
    });
  } else { pon('Total de unidades', xs.nombre, { f: negrita, t: 11 }); pon(String(d.uds), X2, { f: titular, t: 13, der: true }); y -= 17; }
  y -= 16;
  for (const [a, b] of d.notas) {
    const ls = parrafo(b, X2 - M, texto, 9);
    cabe(ls.length * 12 + 24);
    rotulo(a, M); y -= 13;
    for (const l of ls) { pon(l, M, { t: 9 }); y -= 12; }
    y -= 10;
  }
  if (d.firmas) {
    const alto = 84;
    cabe(alto + 10);
    // Al pie de la hoja, donde se firma siempre.
    y = Math.min(y, 74 + alto + 6);
    const w = (X2 - M - 16) / 2;
    ([['Entregado por', d.firmas.entrega], ['Recibido por: nombre, DNI y firma', d.firmas.recibe]] as const).forEach(([a, b], i) => {
      const x = M + i * (w + 16);
      p.drawRectangle({ x, y: y - alto, width: w, height: alto, borderColor: RAYA, borderWidth: 1 });
      rotulo(a, x + 10, y - 15);
      parrafo(b, w - 20, texto, 9).forEach((l, j) => pon(l, x + 10, { t: 9, en: y - 30 - j * 12 }));
    });
  }
  const hojas = pdf.getPages();
  hojas.forEach((h, i) => {
    p = h;
    raya(52);
    pon(parrafo(d.pie, X2 - M - 60, texto, 8)[0] ?? '', M, { t: 8, c: GRIS, en: 38 });
    pon(`${i + 1} / ${hojas.length}`, X2, { t: 8, c: GRIS, der: true, en: 38 });
  });
  return pdf.save();
}
