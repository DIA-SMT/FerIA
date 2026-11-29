import type { MetadataRoute } from "next";

/**
 * El sitio como app en el inicio del celular.
 *
 * Con esto Android (Chrome, Samsung Internet, Edge) ofrece «Instalar» y el
 * iPhone deja «Agregar a inicio» desde Compartir; las dos abren el sitio a
 * pantalla completa, sin la barra del navegador. No es una app de tienda: es
 * el mismo sitio, así que no hay nada que actualizar aparte.
 *
 * Sin service worker a propósito: ninguno de los dos lo pide para agregar el
 * ícono, y uno que guarde páginas en el teléfono serviría versiones viejas
 * después de cada despliegue. El iPhone toma el ícono de `apple-icon.png`, que
 * tiene fondo blanco: con transparencia lo pinta de negro.
 *
 * Abre en la portada para todos. El feriante entra a su stand desde
 * «Ingresar»; la sesión le dura tres días.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Ferias Municipales SMT",
    // Lo que se lee debajo del ícono: más largo, el celular lo corta.
    short_name: "Ferias SMT",
    description:
      "Las ferias de San Miguel de Tucumán y los stands online de cada feriante.",
    lang: "es-AR",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0567F2",
    categories: ["shopping", "lifestyle"],
    icons: [
      {
        src: "/app/icono-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app/icono-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      // Con más margen: Android lo recorta en círculo o en gota y el logo
      // tiene que quedar entero adentro.
      {
        src: "/app/icono-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
