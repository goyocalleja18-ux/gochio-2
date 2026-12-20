# GOCHIO · web

Web estática multipágina (Astro 5) de GOCHIO, gafas de sol deportivas. «Una lente para cada luz».

## Uso

```bash
npm install
npm run dev            # desarrollo en http://localhost:4321
npm run build          # web final en dist/ (rutas absolutas, para el hosting definitivo)
npm run build:preview  # copia con rutas relativas en preview/ (enlaces de prueba)
```

## Formularios

Por defecto los formularios **no envían nada** (modo vista previa). Para activarlos en producción,
crea un `.env` a partir de `.env.example` y pon `PUBLIC_FORMSPREE_ENDPOINT`. No subas `.env` al repositorio.

## Notas

- `noindex` y `robots.txt` bloquean buscadores hasta tener los datos legales.
- Los datos pendientes se muestran como marcas visibles «Pendiente»: no inventar datos.
- Fuente de verdad del contenido: `src/data/coleccion.ts`. Contexto de producto: `PRODUCT.md`.
