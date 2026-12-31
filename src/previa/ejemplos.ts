// SOLO VISTA PREVIA. Datos inventados y marcados como ejemplo. Se crean usando el servidor de verdad.
import type { Database } from 'sql.js';
import { derivar } from '../scripts/clave';
import { enviosBase, costeEnvio } from '../data/envio';
import { familyById, products } from '../data/coleccion';
type Llamar = (ruta: string, datos?: unknown) => Promise<Response>;

export async function sembrar(llamar: Llamar, db: Database, pagar: (id: string) => void, CLAVE_EJEMPLO: string) {
  const ok = async (ruta: string, datos: unknown) => {
    const r = await llamar(`/api/${ruta}`, datos);
    const d = await r.json();
    if (!r.ok) throw new Error(`${ruta}: ${d.error}`);
    return d;
  };
  const DIA = 86400;
  const ahora = Math.floor(Date.now() / 1000);
  // Las fechas se atrasan para que el ejemplo tenga recorrido.
  const atrasar = (id: string, dias: number) => db.run('UPDATE pedidos_tienda SET creado = ?1 - 86400, enviado = ?1, recibido = CASE WHEN recibido IS NULL THEN NULL ELSE ?1 END WHERE id = ?2', [ahora - dias * DIA, id]);
  const stock: Record<string, number> = { 'GC-001': 100, 'GC-002': 80, 'GC-003': 110, 'GC-004': 70, 'GC-005': 75, 'GC-006': 55, 'GC-007': 90, 'GC-008': 80 };
  for (const [code, cantidad] of Object.entries(stock)) await ok('gestion/stock', { code, cantidad, motivo: 'llegan' });
  await ok('gestion/tienda', { abrir: true });

  const tienda = async (n: number, o: Record<string, unknown>) => {
    const email = `tienda${n}@ejemplo.invalid`;
    const { id } = await ok('gestion/tienda-guardar', { razon: `Razón social de ejemplo ${n}`, nif: 'NIF de ejemplo', direccion: 'Calle de ejemplo 1', cp: '00000', contacto: 'Persona de ejemplo', email, telefono: '000 000 000', horario: 'Lunes a sábado (ejemplo)', plazo: '30', ...o });
    if (n < 3) {
      const { enlace } = await ok('gestion/acceso', { tienda: id });
      await ok('tiendas/poner-clave', { llave: new URL(enlace).searchParams.get('llave'), clave: await derivar(email, CLAVE_EJEMPLO) });
    }
    return id as string;
  };
  await ok('gestion/casa', { nombre: 'Nombre y apellidos de ejemplo', nif: 'DNI de ejemplo', direccion: 'Dirección de ejemplo, 08000 Barcelona' });
  const t1 = await tienda(1, { nombre: 'Ejemplo · Tienda de bicis', ciudad: 'Girona', tipo: 'deposito', descuento: '25', recargo: false, notas: 'Nota de ejemplo: solo la ves tú.' });
  const t2 = await tienda(2, { nombre: 'Ejemplo · Óptica', ciudad: 'Madrid', tipo: 'compra', descuentoCompra: '40', recargo: true });
  await tienda(3, { nombre: 'Ejemplo · Surf shop', ciudad: 'San Sebastián', tipo: 'deposito', descuento: '', recargo: false });

  // Depósito: recibió 18, a los 15 días revisó y ahora le vuelve a tocar.
  const a = (await ok('gestion/tienda-pedido', { tienda: t1, entregado: true, lineas: { 'GC-001': 4, 'GC-003': 6, 'GC-007': 4, 'GC-008': 4 } })).pedido;
  atrasar(a, 32);
  const debe = { 'GC-001': 4, 'GC-003': 6, 'GC-007': 4, 'GC-008': 4 };
  const { tiendas } = await ok('gestion/tienda-revisar', { tienda: t1, debe, hay: { 'GC-001': 3, 'GC-003': 3, 'GC-007': 2, 'GC-008': 4 }, aparte: {} });
  db.run('UPDATE revisiones SET creado = ? WHERE id = ?', [ahora - 16 * DIA, tiendas.find((t: { id: string }) => t.id === t1).revisiones[0].id]);
  const b = (await ok('gestion/tienda-pedido', { tienda: t1, tipo: 'deposito', lineas: { 'GC-003': 4, 'GC-006': 3 }, nota: 'Reposición (ejemplo)' })).pedido;
  await ok('gestion/tienda-enviar', { id: b, seguimiento: 'Seguimiento de ejemplo' });
  atrasar(b, 1);

  // Compra directa: un pedido entregado y facturado, y otro por enviar.
  const c = (await ok('gestion/tienda-pedido', { tienda: t2, entregado: true, lineas: { 'GC-002': 5, 'GC-005': 5, 'GC-007': 5 } })).pedido;
  atrasar(c, 12);
  await ok('gestion/facturar', { id: c, numero: 'EJEMPLO-1', pdf: null });
  await ok('gestion/tienda-pedido', { tienda: t2, lineas: { 'GC-003': 6, 'GC-008': 4 }, nota: 'Mejor por la mañana (ejemplo)' });

  // Compras de ejemplo en la web
  const cliente = { email: 'cliente@ejemplo.invalid', name: 'Cliente', last: 'de Ejemplo', address: 'Calle de ejemplo 2', zip: '28001', city: 'Madrid', phone: '000000000', terms: true };
  const compras = [[{ slug: 'gc-007', qty: 1 }], [{ slug: 'gc-003', qty: 1 }, { slug: 'gc-001', qty: 1 }]];
  for (const [i, lineas] of compras.entries()) {
    const total = lineas.reduce((n, l) => n + l.qty * familyById(products.find((p) => p.slug === l.slug)!.family).price * 100, costeEnvio(enviosBase, 'peninsula', lineas.length));
    const { sesion } = await ok('pedido', { ...cliente, lineas, total });
    pagar(sesion);
    const p = await (await llamar(`/api/pedido?s=${sesion}`)).json();
    if (i === 0) {
      await ok('gestion/enviado', { id: p.id, seguimiento: 'Seguimiento de ejemplo' });
      db.run('UPDATE pedidos SET creado = ?, pagado = ?, enviado = ? WHERE id = ?', [ahora - 4 * DIA, ahora - 4 * DIA, ahora - 3 * DIA, p.id]);
    }
  }
  await ok('formulario', { _tipo: 'distribuidor', tienda: 'Tienda interesada (ejemplo)', contacto: 'Persona de ejemplo', telefono: '000 000 000', email: 'interesada@ejemplo.invalid', privacidad: 'aceptada' });
  await ok('formulario', { _tipo: 'novedades', email: 'seguidor@ejemplo.invalid', modelo: 'ALBA Arctic Ice', consentimiento: 'si' });
  await ok('formulario', { _tipo: 'novedades', email: 'otra-tienda@ejemplo.invalid', clase: 'tienda', tienda: 'Ejemplo · Tienda de montaña', ciudad: 'Vielha', consentimiento: 'si' });
}
