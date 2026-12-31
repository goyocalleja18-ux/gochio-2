// El albarán en texto: lo usan el email que manda el servidor y el botón de copiar de la gestión.
interface Envio { id: string; albaran: string | null; enviado: number | null; clase: string; tipo: string; nota: string; emisor?: { nombre: string; nif: string; direccion: string } | null; uds: number; lineas: { code: string; nombre: string; lente?: string; qty: number }[] }
interface Destino { nombre: string; razon: string; nif: string; direccion: string; cp: string; ciudad: string }
export function textoAlbaran(o: Envio, t: Destino, casa: { nombre: string; nif: string }) {
  const fecha = o.enviado ? new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'Europe/Madrid' }).format(new Date(o.enviado * 1000)) : '';
  return [
    `${o.clase === 'devolucion' ? 'Albarán de recogida' : 'Albarán'} ${o.albaran} · ${fecha}\nPedido ${o.id}`,
    `De: ${o.emisor ? `${o.emisor.nombre} · NIF ${o.emisor.nif}\n${o.emisor.direccion}` : `${casa.nombre ? `${casa.nombre} (GOCHIO)` : 'GOCHIO'}${casa.nif ? ` · DNI/NIF ${casa.nif}` : ''}`}\nPara: ${t.razon || t.nombre}${t.nif ? ` · DNI/NIF ${t.nif}` : ''}\n${[t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')}`.trim(),
    `${o.lineas.map((l) => `${l.qty} × ${l.nombre}${l.lente ? `, lente ${l.lente.toLowerCase()}` : ''} (${l.code})`).join('\n')}\nTotal: ${o.uds}`,
    o.nota && `Nota: ${o.nota}`,
    `${o.clase === 'devolucion' ? `Gafas que vuelven a ${o.emisor?.nombre ?? 'GOCHIO'}.` : o.tipo === 'deposito' ? `Gafas en depósito: siguen siendo de ${o.emisor?.nombre ?? 'GOCHIO'} hasta que se venden.` : 'Gafas compradas por la tienda.'} Este documento no es una factura.`,
  ].filter(Boolean).join('\n\n');
}
