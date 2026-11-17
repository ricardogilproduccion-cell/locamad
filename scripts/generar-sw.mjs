/**
 * Genera public/sw.js: empaqueta scripts/sw-fuente.js con esbuild e inyecta la lista de precaché con
 * Workbox (workbox-build). Se ejecuta solo tras `next build` (script "postbuild").
 * public/sw.js es un artefacto de compilación y está en .gitignore.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { injectManifest } from "workbox-build";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const NEXT = join(RAIZ, ".next");
const PUBLIC = join(RAIZ, "public");

if (!existsSync(join(NEXT, "static"))) {
  console.error("No existe .next/static: ejecuta `next build` antes de generar el service worker.");
  process.exit(1);
}

const paqueteTemporal = join(NEXT, "sw-paquete.js");
await build({
  entryPoints: [join(RAIZ, "scripts", "sw-fuente.js")],
  outfile: paqueteTemporal,
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});

// Archivos de public/ que se precachean (con huella para invalidar al cambiar)
const huella = (ruta) => createHash("md5").update(readFileSync(join(PUBLIC, ruta))).digest("hex").slice(0, 12);
const deLaCarpetaPublic = ["offline.html", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"];

const { count, size, warnings } = await injectManifest({
  swSrc: paqueteTemporal,
  swDest: join(PUBLIC, "sw.js"),
  globDirectory: NEXT,
  globPatterns: ["static/**/*.{js,css,woff2,png,svg,webp}"],
  globIgnores: ["**/*.map"],
  // Los archivos de .next/static se sirven bajo /_next/static/
  modifyURLPrefix: { "static/": "/_next/static/" },
  // Sus nombres ya llevan huella de contenido: no hace falta versionarlos de nuevo.
  dontCacheBustURLsMatching: /^\/_next\/static\//,
  additionalManifestEntries: deLaCarpetaPublic.map((ruta) => ({ url: `/${ruta}`, revision: huella(ruta) })),
  maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
});

for (const aviso of warnings) console.warn(aviso);
console.log(`Service worker generado: ${count} archivos precacheados (${(size / 1024 / 1024).toFixed(2)} MB) -> public/sw.js`);
