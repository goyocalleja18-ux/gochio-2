// El albarán en texto: lo usan el email que manda el servidor y el botón de copiar de la gestión.
import { titular } from './legal';
interface Envio { id: string; albaran: string | null; enviado: number | null; clase: string; tipo: string; nota: string; uds: number; lineas: { code: string; nombre: string; qty: number }[] }
interface Destino { nombre: string; razon: string; nif: string; direccion: string; cp: string; ciudad: string }
export function textoAlbaran(o: Envio, t: Destino) {
  const fecha = o.enviado ? new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'Europe/Madrid' }).format(new Date(o.enviado * 1000)) : '';
  return [
    `${o.clase === 'devolucion' ? 'Albarán de recogida' : 'Albarán'} ${o.albaran} · ${fecha}\nPedido ${o.id}`,
    `De: ${titular.nombre ? `${titular.nombre} (GOCHIO)` : 'GOCHIO'}${titular.nif ? ` · DNI/NIF ${titular.nif}` : ''}\nPara: ${t.razon || t.nombre}${t.nif ? ` · DNI/NIF ${t.nif}` : ''}\n${[t.direccion, t.cp, t.ciudad].filter(Boolean).join(', ')}`.trim(),
    `${o.lineas.map((l) => `${l.qty} × ${l.nombre} (${l.code})`).join('\n')}\nTotal: ${o.uds}`,
    o.nota && `Nota: ${o.nota}`,
    `${o.clase === 'devolucion' ? 'Gafas que vuelven a GOCHIO.' : o.tipo === 'deposito' ? 'Gafas en depósito: siguen siendo de GOCHIO hasta que se venden.' : 'Gafas compradas por la tienda.'} Este documento no es una factura.`,
  ].filter(Boolean).join('\n\n');
}
