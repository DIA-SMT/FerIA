import type { NextConfig } from "next";

/**
 * Las imágenes se sirven desde Supabase Storage. El host depende del proyecto,
 * así que se deriva de `NEXT_PUBLIC_SUPABASE_URL` en tiempo de compilación.
 */
const hostSupabase = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : null;

const FUENTES_DE_LA_CARTA = [
  "./src/fuentes/carta/*.woff",
  "./src/fuentes/imagenes/*.ttf",
];

const nextConfig: NextConfig = {
  experimental: {
    // Las fotos de productos y portadas se suben por Server Actions.
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
  /**
   * `src/lib/imagenes.ts` compone el isologo municipal sobre las fotos del
   * catálogo, leyéndolo del disco. Los archivos de `public/` se sirven como
   * estáticos pero no están garantizados en el sistema de archivos de una
   * función serverless, así que hay que declararlo para que viaje con el bundle.
   * Sin esto anda en desarrollo y falla en el deploy.
   */
  outputFileTracingIncludes: {
    "/**": ["./public/logo.png"],
    // Las tipografías de la imagen del catálogo, que se leen del disco.
    "/mi-stand/compartir/imagen": ["./src/fuentes/imagenes/*.ttf"],
    // Y las de la carta para imprimir, que además usa las Baloo: el PDF lo
    // arma su ruta, y la página lo mide para saber si entra. El cartel del QR
    // usa las mismas.
    "/mi-stand/compartir": FUENTES_DE_LA_CARTA,
    "/mi-stand/compartir/carta": FUENTES_DE_LA_CARTA,
    "/mi-stand/compartir/qr/cartel": FUENTES_DE_LA_CARTA,
  },
  /**
   * Direcciones de ferias que cambiaron de nombre, para que no se rompan los
   * links viejos —compartidos, guardados o los que dio Migue en una charla—.
   *
   * La Feria Centenario pasó a ser la Feria Parque 9 de Julio el 16/11/2026.
   */
  async redirects() {
    return [
      {
        source: "/ferias/v-centenario",
        destination: "/ferias/parque-9-de-julio",
        permanent: true,
      },
    ];
  },
  images: {
    // 75 es el de siempre; 90 lo usan las fotos grandes del hero, donde la
    // compresión se nota.
    qualities: [75, 90],
    remotePatterns: hostSupabase
      ? [
          {
            protocol: "https",
            hostname: hostSupabase,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
};

export default nextConfig;
