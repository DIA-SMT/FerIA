import sharp from "sharp";
import { describe, expect, it } from "vitest";

/*
  El logo del emprendedor en la imagen publicitaria: dónde va en cada formato
  —sin pisar el título, la tarjeta ni la escena— y que sharp lo componga
  entero, sobre un recuadro blanco, sin tocar el resto de la imagen.
*/

import { ponerLogoEnLaImagen } from "@/lib/logo-en-la-imagen";
import { logoEnLaPublicidad, type FormatoPublicidad } from "@/lib/publicidad";

const ANCHO = 1080;
const ALTO: Record<FormatoPublicidad, number> = {
  publicacion: 1350,
  historia: 1920,
};
/** Lo que se agranda el recuadro para la sombra (ver `ponerLogoEnLaImagen`). */
const sombra = (lado: number) => Math.round(lado * 0.12);

async function lienzo(ancho: number, alto: number, color: string) {
  return sharp({
    create: { width: ancho, height: alto, channels: 3, background: color },
  })
    .png()
    .toBuffer();
}

async function pixel(imagen: Buffer, x: number, y: number) {
  const { data, info } = await sharp(imagen)
    .extract({ left: x, top: y, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return Array.from(data.subarray(0, Math.min(3, info.channels)));
}

describe("dónde va el logo", () => {
  it.each(["publicacion", "historia"] as const)(
    "en %s entra entero, con su sombra, arriba a la derecha",
    (formato) => {
      const lugar = logoEnLaPublicidad(formato, ANCHO);
      const margen = sombra(lugar.lado);
      expect(lugar.x - margen).toBeGreaterThanOrEqual(0);
      expect(lugar.y - margen).toBeGreaterThanOrEqual(0);
      expect(lugar.x + lugar.lado + margen).toBeLessThanOrEqual(ANCHO);
      // A la derecha de la mitad y en el tercio de arriba.
      expect(lugar.x).toBeGreaterThan(ANCHO / 2);
      expect(lugar.y + lugar.lado).toBeLessThan(ALTO[formato] / 3);
    },
  );

  it.each(["publicacion", "historia"] as const)(
    "en %s no pisa el título: el título se aparta lo que ocupa el logo",
    (formato) => {
      const lugar = logoEnLaPublicidad(formato, ANCHO);
      // El título queda centrado entre `apartarTitulo` y `ANCHO - apartarTitulo`.
      const bordeDerechoDelTitulo = ANCHO - lugar.apartarTitulo;
      expect(lugar.x - bordeDerechoDelTitulo).toBeGreaterThanOrEqual(16);
      // Y le queda lugar para escribir: más de la mitad del ancho.
      expect(ANCHO - 2 * lugar.apartarTitulo).toBeGreaterThan(ANCHO / 2);
    },
  );

  it("en la publicación queda lejos de la tarjeta de abajo", () => {
    const lugar = logoEnLaPublicidad("publicacion", ANCHO);
    // La tarjeta arranca pasando los 1100: el logo termina mucho antes.
    expect(lugar.y + lugar.lado + sombra(lugar.lado)).toBeLessThan(400);
  });

  it("en la historia baja de la franja de la cuenta y no llega a la escena", () => {
    const lugar = logoEnLaPublicidad("historia", ANCHO);
    // Arriba de todo, Instagram y WhatsApp ponen la cuenta, los puntos y la cruz.
    expect(lugar.y).toBeGreaterThanOrEqual(140);
    // La escena de la historia empieza pasando los 340 aun con el nombre en dos líneas.
    expect(lugar.y + lugar.lado + sombra(lugar.lado)).toBeLessThanOrEqual(340);
  });

  it("es proporcional al formato: más grande en la historia", () => {
    const publicacion = logoEnLaPublicidad("publicacion", ANCHO);
    const historia = logoEnLaPublicidad("historia", ANCHO);
    expect(historia.lado).toBeGreaterThan(publicacion.lado);
    for (const lugar of [publicacion, historia]) {
      expect(lugar.lado / ANCHO).toBeGreaterThan(0.1);
      expect(lugar.lado / ANCHO).toBeLessThan(0.2);
      expect(lugar.relleno).toBeGreaterThan(0);
      expect(lugar.radio).toBeLessThan(lugar.lado / 2);
    }
  });
});

describe("el logo compuesto con sharp", () => {
  it("va sobre un recuadro blanco, entero y sin tocar el resto", async () => {
    const lugar = logoEnLaPublicidad("publicacion", ANCHO);
    const imagen = await lienzo(ANCHO, ALTO.publicacion, "#102040");
    // Un logo apaisado y con transparencia alrededor: rojo en el medio.
    const logo = await sharp({
      create: {
        width: 300,
        height: 150,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: await lienzo(200, 100, "#ff0000"),
          left: 50,
          top: 25,
        },
      ])
      .png()
      .toBuffer();

    const final = await ponerLogoEnLaImagen(imagen, logo, lugar);
    const meta = await sharp(final).metadata();
    expect(meta.width).toBe(ANCHO);
    expect(meta.height).toBe(ALTO.publicacion);

    const centro = {
      x: lugar.x + Math.round(lugar.lado / 2),
      y: lugar.y + Math.round(lugar.lado / 2),
    };
    // En el medio, el logo.
    const [r, g, b] = await pixel(final, centro.x, centro.y);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(60);
    expect(b).toBeLessThan(60);

    // Dentro del recuadro, donde el logo es transparente o no llega: blanco.
    for (const [x, y] of [
      [lugar.x + 4, centro.y],
      [centro.x, lugar.y + lugar.relleno + 2],
      [lugar.x + lugar.lado - 4, centro.y],
    ] as const) {
      expect(await pixel(final, x, y)).toEqual([255, 255, 255]);
    }

    // Lejos del logo, la imagen sigue igual.
    expect(await pixel(final, 100, 100)).toEqual([0x10, 0x20, 0x40]);
    expect(await pixel(final, 540, 1300)).toEqual([0x10, 0x20, 0x40]);
  });

  it("si el logo no es una imagen, falla y quien llama sigue sin él", async () => {
    const imagen = await lienzo(ANCHO, ALTO.historia, "#102040");
    await expect(
      ponerLogoEnLaImagen(
        imagen,
        Buffer.from("no es una imagen"),
        logoEnLaPublicidad("historia", ANCHO),
      ),
    ).rejects.toThrow();
  });
});
