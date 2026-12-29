import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/cerroprieto/",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries([
      "/serial", "/lecturas", "/lecturas-ripener", "/reporte", "/reporte-ripener",
      "/flujo", "/comando", "/comandos",
      "/config", "/cola", "/usuarios", "/cuenta", "/sesion", "/salir",
      "/archivos", "/historial-comandos", "/analisis-comandos", "/comportamientos", "/intervencion", "/madurador", "/salud",
      "/cerroprieto/login", "/cerroprieto/serial", "/cerroprieto/lecturas",
      "/cerroprieto/lecturas-ripener", "/cerroprieto/reporte", "/cerroprieto/reporte-ripener",
      "/cerroprieto/flujo", "/cerroprieto/comando",
      "/cerroprieto/comandos", "/cerroprieto/config", "/cerroprieto/cola",
      "/cerroprieto/usuarios", "/cerroprieto/cuenta", "/cerroprieto/sesion",
      "/cerroprieto/salir", "/cerroprieto/archivos", "/cerroprieto/historial-comandos",
      "/cerroprieto/analisis-comandos", "/cerroprieto/comportamientos",
      "/cerroprieto/intervencion", "/cerroprieto/madurador",
    ].map(ruta => [ruta, "http://127.0.0.1:9986"])),
  },
});
