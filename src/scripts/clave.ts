/** La contraseña no sale del navegador: se manda este resultado, caro de calcular a propósito, y el servidor guarda otro resumen de él. */
export async function derivar(email: string, clave: string) {
  const e = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', e.encode(clave.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(`gochio:${email.trim().toLowerCase()}`), iterations: 600000 }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
