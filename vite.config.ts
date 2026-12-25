import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const nombre = env.VITE_NOMBRE_PENA || "Los Xeneizes de Paraná";
  return {
    // En GitHub Pages el sitio vive en /REPOSITORIO/. El workflow define BASE_PATH.
    base: process.env.BASE_PATH || "/",
    // Trae un archivo .wasm que el servidor de desarrollo tiene que servir tal cual.
    optimizeDeps: { exclude: ["@jsquash/webp"] },
    plugins: [
      react(),
      tailwindcss(),
      { name: "titulo", transformIndexHtml: (html) => html.replaceAll("%NOMBRE%", nombre.replace(/[<>&"]/g, "")) },
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["favicon.png", "icono-apple.png", "escudo.png"],
        manifest: {
          name: nombre,
          short_name: "Xeneizes",
          description: "La app de la peña",
          lang: "es-AR",
          start_url: ".",
          scope: ".",
          display: "standalone",
          background_color: "#22396b",
          theme_color: "#22396b",
          icons: [
            { src: "icono-192.png", sizes: "192x192", type: "image/png" },
            { src: "icono-512.png", sizes: "512x512", type: "image/png" },
            { src: "icono-adaptable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          // Solo se guardan los archivos de la app. Sin runtimeCaching a propósito:
          // cuotas, pagos y datos personales se piden siempre a la red.
          globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
          globIgnores: ["carrusel/**"],
        },
      }),
    ],
  };
});
