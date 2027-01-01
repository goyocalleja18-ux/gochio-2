# GOCHIO · web y tienda

Páginas estáticas (Astro 5) + servidor propio (Cloudflare Workers y D1) con pagos de Stripe. Sin Shopify.

```bash
npm install
npm run dev            # solo páginas, en http://localhost:4321
npm run tienda         # páginas + servidor en local (claves en .dev.vars, que no se sube)
npm run pruebas        # construye y prueba la tienda entera con Stripe y Resend simulados
npm run build:preview  # vista previa completa, sin cuentas ni internet, en preview/
npm run publicar       # publica en Cloudflare (pedir permiso antes)
```

## Dónde está cada cosa

- `src/data/coleccion.ts`: nombres y PVP de partida. El PVP se cambia después en `/gestion` y manda el del servidor (`worker/productos.ts`), nunca el del navegador.
- `src/data/envio.ts`: zonas y precios de envío de partida, editables en `/gestion`. Los precios están pendientes de confirmar; Canarias, Ceuta y Melilla, pendientes de la gestoría.
- `src/data/legal.ts`: titular, plazos, zona de envío y fabricante. `null` = pendiente. Mientras falte algo no se puede abrir la venta con claves reales, y sin los datos del titular la web lleva `noindex`. El nombre, el NIF y la dirección no van en el código: se ponen en `/gestion` → Ajustes y, al pulsar «Publicar», `worker/web.ts` los escribe en los textos legales y abre la web a Google.
- `src/data/buscadores.ts`: lo que lee Google (nombre, logo, redes y páginas del mapa). Los iconos y la imagen para compartir se dibujan con `node scripts/iconos.mjs`. Las direcciones de la tienda antigua se desvían en `public/_redirects`.
- `src/data/ficha.ts`: peso, medidas, CE, redes… Con `null` la web no enseña esa fila y la gestión la recuerda en Ajustes.
- `worker/pedidos.ts`: cesta → reserva de stock (31 min) → Stripe Checkout → aviso de Stripe → pedido pagado y emails.
- `worker/formularios.ts`: contacto, distribuidores, empresas, novedades y desistimiento con acuse.
- `worker/gestion.ts` y `/gestion`: pedidos web y pedidos de tienda por separado, stock y precios, tiendas, mensajes y ajustes (envío, abrir y cerrar la venta).
- `worker/tiendas.ts` y `/profesionales`: cada tienda entra con su email y su contraseña, que crea con un enlace de invitación de un solo uso (`src/scripts/clave.ts`). Hay dos tipos: en depósito (stock, ventas, revisión cada 15 días) y de compra directa (pedidos y facturas). El albarán se hace solo al enviar. Las facturas de GOCHIO se emiten desde la gestión (serie `GO-año-número`, correlativa y con los datos congelados en `facturas_emitidas`; no se pueden cambiar ni borrar, y una rectificativa hay que hacerla fuera). Las de la otra empresa las hace ella y aquí se apunta su número. Los PDF (`src/scripts/pdf.ts`) se hacen en el navegador. Los sistemas de facturación tienen que cumplir el Reglamento (RD 1007/2023) antes del 6/10/2028: esto todavía no lo cumple.
- `worker/lista.ts` y `/lista`: particulares y tiendas que quieren que les avisemos. El aviso lo lanza GOCHIO desde la gestión («Emails»), con enlace de baja en cada email. Salen 60 al día como mucho (`LISTA_AL_DIA`): el plan gratis de Resend da 100 y los comparten la web y la app.
- `worker/correo.ts`: diseño común de los emails. La cabecera se dibuja con `node scripts/cabecera-correo.mjs`.
- La base de datos se crea sola. Una tarea cada 10 minutos suelta reservas olvidadas y reintenta emails.

## Ajustes en Cloudflare (Settings → Variables and Secrets)

Secretos: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `GESTION_CLAVE` (12 caracteres o más).
Variables: `CORREO_DE` (`GOCHIO <hola@dominio>`), `CORREO_AVISOS` (email donde llegan los avisos).

Aviso de Stripe (webhook): `https://DOMINIO/api/stripe` con `checkout.session.completed`, `checkout.session.expired`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded` y `charge.dispute.created`.
Los medios de pago se activan en Stripe; `mediosDePago` en `legal.ts` tiene que decir lo mismo.

## Vista previa

`build:preview` ejecuta el mismo servidor (`worker/`) dentro del navegador (`src/previa/`), con base de datos en memoria, pago y emails simulados y datos de ejemplo. Nada de `src/previa/` ni las tiendas de ejemplo entra en `npm run build`.
