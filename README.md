# GOCHIO · web y tienda

Páginas estáticas (Astro 5) + servidor propio (Cloudflare Workers y D1) con pagos de Stripe. Sin Shopify.

```bash
npm install
npm run dev            # solo páginas, en http://localhost:4321
npm run tienda         # páginas + servidor en local (claves en .dev.vars, que no se sube)
npm run pruebas        # construye y prueba la tienda entera con Stripe y Resend simulados
npm run build:preview  # copia de vista previa sin servidor, en preview/
npm run publicar       # publica en Cloudflare (pedir permiso antes)
```

## Dónde está cada cosa

- `src/data/coleccion.ts`: nombres y precios. El servidor cobra con estos precios, nunca con los del navegador.
- `src/data/legal.ts`: titular, plazos, zona de envío y fabricante. `null` = pendiente. Mientras falte algo no se puede abrir la venta con claves reales, y sin los datos del titular la web lleva `noindex`.
- `worker/pedidos.ts`: cesta → reserva de stock (31 min) → Stripe Checkout → aviso de Stripe → pedido pagado y emails.
- `worker/formularios.ts`: contacto, distribuidores, empresas, novedades y desistimiento con acuse.
- `worker/gestion.ts` y `/gestion`: pedidos, stock, mensajes, abrir y cerrar la venta.
- La base de datos se crea sola. Una tarea cada 10 minutos suelta reservas olvidadas y reintenta emails.

## Ajustes en Cloudflare (Settings → Variables and Secrets)

Secretos: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `GESTION_CLAVE` (12 caracteres o más).
Variables: `CORREO_DE` (`GOCHIO <hola@dominio>`), `CORREO_AVISOS` (email donde llegan los avisos).

Aviso de Stripe (webhook): `https://DOMINIO/api/stripe` con `checkout.session.completed`, `checkout.session.expired`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded` y `charge.dispute.created`.
Los medios de pago se activan en Stripe; `mediosDePago` en `legal.ts` tiene que decir lo mismo.

## Vista previa

Las tiendas de ejemplo y el portal `/profesionales` (datos inventados) solo existen en `build:preview`.
