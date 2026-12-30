// SOLO VISTA PREVIA. Datos inventados y marcados como ejemplo. Se crean usando el servidor de verdad.
import type { Database } from 'sql.js';
type Llamar = (ruta: string, datos?: unknown) => Promise<Response>;

export async function sembrar(llamar: Llamar, db: Database, pagar: (id: string) => void) {
  const ok = async (ruta: string, datos: unknown) => {
    const r = await llamar(`/api/${ruta}`, datos);
    const d = await r.json();
    if (!r.ok) throw new Error(`${ruta}: ${d.error}`);
    return d;
  };
  const DIA = 86400;
  const stock: Record<string, number> = { 'GC-001': 60, 'GC-002': 40, 'GC-003': 90, 'GC-004': 50, 'GC-005': 45, 'GC-006': 55, 'GC-007': 70, 'GC-008': 65 };
  for (const [code, unidades] of Object.entries(stock)) await ok('gestion/stock', { code, unidades, antes: 0 });
  await ok('gestion/tienda', { abrir: true });

  const tienda = async (n: number, o: Record<string, unknown>) =>
    (await ok('gestion/tienda-guardar', { razon: `Razón social de ejemplo ${n}`, nif: 'NIF de ejemplo', direccion: 'Calle de ejemplo 1', cp: '00000', contacto: 'Persona de ejemplo', email: `tienda${n}@ejemplo.invalid`, telefono: '000 000 000', horario: 'Lunes a sábado (ejemplo)', plazo: '', ...o })).id as string;
  const t1 = await tienda(1, { nombre: 'Ejemplo · Tienda de bicis', ciudad: 'Girona', recargo: false, notas: 'Nota interna de ejemplo: solo la ves tú.' });
  const t2 = await tienda(2, { nombre: 'Ejemplo · Óptica', ciudad: 'Madrid', recargo: true });
  const t3 = await tienda(3, { nombre: 'Ejemplo · Surf shop', ciudad: 'San Sebastián', recargo: false });

  await ok('gestion/entregar', { tienda: t1, lineas: { 'GC-001': 4, 'GC-003': 6, 'GC-007': 4, 'GC-008': 4 } });
  await ok('gestion/entregar', { tienda: t2, lineas: { 'GC-002': 3, 'GC-003': 5, 'GC-005': 4 } });
  await ok('gestion/contar', { tienda: t1, quedan: { 'GC-001': 3, 'GC-003': 2, 'GC-007': 2, 'GC-008': 3 } });
  // Las fechas se atrasan para que el ejemplo tenga recorrido.
  const ahora = Math.floor(Date.now() / 1000);
  db.run('UPDATE albaranes SET creado = ?, confirmado = ? WHERE tienda = ?', [ahora - 36 * DIA, ahora - 35 * DIA, t1]);
  db.run('UPDATE albaranes SET creado = ?, confirmado = ? WHERE tienda = ?', [ahora - 17 * DIA, ahora - 17 * DIA, t2]);
  db.run('UPDATE recuentos SET creado = ? WHERE tienda = ?', [ahora - 20 * DIA, t1]);
  await ok('gestion/entregar', { tienda: t1, lineas: { 'GC-003': 4, 'GC-007': 2 }, nota: 'Reposición (ejemplo)' });
  await ok('gestion/entregar', { tienda: t3, lineas: { 'GC-004': 4, 'GC-005': 3, 'GC-006': 5 } });

  // Compras de ejemplo en la web
  const cliente = { email: 'cliente@ejemplo.invalid', name: 'Cliente', last: 'de Ejemplo', address: 'Calle de ejemplo 2', zip: '28001', city: 'Madrid', phone: '000000000', terms: true };
  const compras = [[{ slug: 'gc-007', qty: 1 }], [{ slug: 'gc-003', qty: 1 }, { slug: 'gc-001', qty: 1 }]];
  for (const [i, lineas] of compras.entries()) {
    const { sesion } = await ok('pedido', { ...cliente, lineas });
    pagar(sesion);
    const p = await (await llamar(`/api/pedido?s=${sesion}`)).json();
    if (i === 0) {
      await ok('gestion/enviado', { id: p.id, seguimiento: 'Seguimiento de ejemplo' });
      db.run('UPDATE pedidos SET creado = ?, pagado = ?, enviado = ? WHERE id = ?', [ahora - 4 * DIA, ahora - 4 * DIA, ahora - 3 * DIA, p.id]);
    }
  }
  await ok('formulario', { _tipo: 'distribuidor', tienda: 'Tienda interesada (ejemplo)', contacto: 'Persona de ejemplo', telefono: '000 000 000', email: 'interesada@ejemplo.invalid', privacidad: 'aceptada' });
  await ok('formulario', { _tipo: 'novedades', email: 'seguidor@ejemplo.invalid', consentimiento: 'si' });
}
