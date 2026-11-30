import sharp from "sharp";

import type { LogoEnLaPublicidad } from "@/lib/publicidad";

/*
  El logo del emprendedor sobre una imagen ya armada.

  Lo pone el código y no el modelo de imagen: pedirle que lo dibuje es
  pedirle que lo copie, y lo deforma, le cambia las letras y le inventa
  detalles. Acá va el archivo real, entero y sin estirar.

  Puro sharp, sin red: se puede probar con imágenes armadas en la prueba.
*/

/**
 * Compone `logo` sobre `imagen` en el lugar que dice `lugar`, dentro de un
 * recuadro blanco redondeado con una sombra suave: el blanco lo separa de
 * cualquier escena, y la sombra lo despega cuando la escena también es clara.
 *
 * El logo entra entero (`contain`), con transparencia si la tiene, y con las
 * esquinas redondeadas: un logo que es una foto cuadrada no asoma en punta
 * por las esquinas del recuadro. Devuelve PNG, como el resto de la imagen.
 */
export async function ponerLogoEnLaImagen(
  imagen: Buffer,
  logo: Buffer,
  lugar: LogoEnLaPublicidad,
): Promise<Buffer> {
  const { lado, radio, relleno } = lugar;
  const interior = lado - 2 * relleno;
  const radioInterior = Math.max(0, radio - relleno);
  // Lo que se agranda el lienzo del recuadro para que entre la sombra.
  const sombra = Math.round(lado * 0.12);
  const lienzo = lado + 2 * sombra;

  const mascara = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${interior}" height="${interior}"><rect width="${interior}" height="${interior}" rx="${radioInterior}" fill="#ffffff"/></svg>`,
  );
  const logoListo = await sharp(
    await sharp(logo, { failOn: "none" })
      .rotate()
      .resize(interior, interior, {
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .ensureAlpha()
      .png()
      .toBuffer(),
  )
    .composite([{ input: mascara, blend: "dest-in" }])
    .png()
    .toBuffer();

  const recuadro = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lienzo}" height="${lienzo}">
  <defs>
    <filter id="sombra" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="${(sombra / 3).toFixed(1)}"/>
    </filter>
  </defs>
  <rect x="${sombra}" y="${sombra + Math.round(sombra / 4)}" width="${lado}" height="${lado}" rx="${radio}" fill="#081B45" fill-opacity="0.32" filter="url(#sombra)"/>
  <rect x="${sombra}" y="${sombra}" width="${lado}" height="${lado}" rx="${radio}" fill="#ffffff"/>
</svg>`,
  );

  return sharp(imagen, { failOn: "none" })
    .composite([
      { input: recuadro, left: lugar.x - sombra, top: lugar.y - sombra },
      { input: logoListo, left: lugar.x + relleno, top: lugar.y + relleno },
    ])
    .png()
    .toBuffer();
}
