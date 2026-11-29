// Configuración de Next.js. Es un archivo .mjs (y no .ts) a propósito: así `next start` en producción
// no necesita TypeScript instalado (la imagen de Docker solo lleva las dependencias de producción).

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
