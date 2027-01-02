// El albarán en texto: lo usan el email que manda el servidor y el botón de copiar de la gestión.
interface Envio { id: string; albaran: string | null; enviado: number | null; clase: string; tipo: string; nota: string; emisor?: { nombre: string; nif: string; direccion: string } | null; uds: number; lineas: { code: string; nombre: string; lente?: string; qty: number }[] }
interface Destino { nombre: string; razon: string; nif: string; direccion: string; cp: string; ciudad: string }
const lineasDe = (o: Envio) => `${o.lineas.map((l) => `${l.qty} × ${l.nombre}${l.lente ? `, lente ${l.lente.toLowerCase()}` : ''} (${l.code})`).join('\n')}\nTotal: ${o.uds}`;
const fechaDe = (o: Envio, dateStyle: 'medium' | 'long') => (o.enviado ? new Intl.DateTimeFormat('es-ES', { dateStyle, timeZone: 'Europe/Madrid' }).format(new Date(o.enviado * 1000)) : '');
/** El email que acompaña al PDF. Corto: los datos fiscales ya van dentro del PDF. */
export function emailAlbaran(o: Envio & { recibido?: number | null }) {
  const vuelve = o.clase === 'devolucion';
  const de = o.emisor?.nombre ?? 'GOCHIO';
  return [
    `${vuelve ? 'Este es el albarán de las gafas que hemos recogido' : 'Este es el albarán de las gafas que te hemos enviado'} el ${fechaDe(o, 'long')}. Lo tienes adjunto en PDF.`,
    lineasDe(o),
    vuelve ? `Estas gafas vuelven a ${de} y ya no cuentan en tu depósito.` : o.tipo === 'deposito' ? `Van en depósito: siguen siendo de ${de} hasta que las vendas, y solo pagas las que vendes.` : 'Son gafas que has comprado. La factura va aparte.',
    o.nota && `Nota: ${o.nota}`,
    !vuelve && !o.recibido && 'Cuando te lleguen, cuéntalas y pulsa «Ya lo he recibido» en tu zona.',
  ].filter(Boolean).join('\n\n');
}
export function textoAlbaran(o: Envio, t: Destino, casa: { nombre: string; nif: string }) {
  const fecha = fechaDe(o, 'medium');
  return [
    `${o.clase === 'devolucion' ? 'Albarán de recogida' : 'Albarán'} ${o.albaran} · ${fecha}\nPedido ${o.id}`,
    `De: ${o.emisor ? `${o.emisor.nombre} · NIF ${o.emisor.nif}\n${o.emisor.direccion}` : `${casa.nombre ? `${casa.nombre} (GOCHIO)` : 'GOCHIO'}${casa.nif ? ` · DNI/NIF ${casa.nif}` : ''}`}\nPara: ${t.razon || t.nombre}${t.nif ? ` · DNI/NIF ${t.nif}` : ''}\n${[t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')}`.trim(),
    lineasDe(o),
    o.nota && `Nota: ${o.nota}`,
    `${o.clase === 'devolucion' ? `Gafas que vuelven a ${o.emisor?.nombre ?? 'GOCHIO'}.` : o.tipo === 'deposito' ? `Gafas en depósito: siguen siendo de ${o.emisor?.nombre ?? 'GOCHIO'} hasta que se venden.` : 'Gafas compradas por la tienda.'} Este documento no es una factura.`,
  ].filter(Boolean).join('\n\n');
}
