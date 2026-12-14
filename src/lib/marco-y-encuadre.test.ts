import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { cuadrarSinFranjas, quitarMarco } from "@/lib/imagenes";

/** Una foto «de verdad»: ruido de colores, nada liso. */
async function fotoConRuido(ancho: number, alto: number): Promise<Buffer> {
  const datos = Buffer.alloc(ancho * alto * 3);
  let s = 7;
  for (let i = 0; i < datos.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    datos[i] = 60 + (s % 140);
  }
  return sharp(datos, { raw: { width: ancho, height: alto, channels: 3 } })
    .png()
    .toBuffer();
}

async function tamanio(imagen: Buffer) {
  const meta = await sharp(imagen).metadata();
  return { ancho: meta.width, alto: meta.height };
}

/** El color del píxel (x, y) de una imagen de 1200x1200. */
async function color(
  imagen: Buffer,
  x: number,
  y: number,
): Promise<[number, number, number]> {
  const { data, info } = await sharp(imagen)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const p = (y * info.width + x) * info.channels;
  return [data[p]!, data[p + 1]!, data[p + 2]!];
}

describe("quitarMarco", () => {
  it("saca un marco blanco a los costados, como el de una foto de Instagram", async () => {
    const conMarco = await sharp(await fotoConRuido(600, 800))
      .extend({ left: 60, right: 140, background: "#ffffff" })
      .png()
      .toBuffer();
    const { ancho, alto } = await tamanio(await quitarMarco(conMarco));
    expect(alto).toBe(800);
    expect(ancho).toBeGreaterThan(590);
    expect(ancho).toBeLessThanOrEqual(600);
  });

  it("no toca un fondo blanco de estudio que se llena de producto de a poco", async () => {
    // Un producto oscuro en el centro sobre blanco: el blanco no termina en un
    // borde neto en toda la altura, así que no es un marco.
    const producto = await sharp({
      create: { width: 200, height: 300, channels: 3, background: "#503020" },
    })
      .png()
      .toBuffer();
    const estudio = await sharp({
      create: { width: 800, height: 800, channels: 3, background: "#ffffff" },
    })
      .composite([{ input: producto, gravity: "centre" }])
      .png()
      .toBuffer();
    expect(await tamanio(await quitarMarco(estudio))).toEqual({
      ancho: 800,
      alto: 800,
    });
  });

  it("deja igual una foto sin marco", async () => {
    const foto = await fotoConRuido(500, 700);
    expect(await tamanio(await quitarMarco(foto))).toEqual({
      ancho: 500,
      alto: 700,
    });
  });
});

describe("cuadrarSinFranjas", () => {
  it("una foto vertical de color no queda con franjas blancas", async () => {
    const vertical = await sharp({
      create: { width: 600, height: 1200, channels: 3, background: "#4a7a3a" },
    })
      .png()
      .toBuffer();
    const cuadrada = await (await cuadrarSinFranjas(vertical)).png().toBuffer();
    expect(await tamanio(cuadrada)).toEqual({ ancho: 1200, alto: 1200 });
    const [r, g, b] = await color(cuadrada, 10, 600);
    // El costado es la misma foto desenfocada, no blanco.
    expect(r + g + b).toBeLessThan(600);
  });

  it("si los costados son blancos, rellena con blanco", async () => {
    const blanca = await sharp({
      create: { width: 600, height: 1200, channels: 3, background: "#ffffff" },
    })
      .png()
      .toBuffer();
    const cuadrada = await (await cuadrarSinFranjas(blanca)).png().toBuffer();
    expect(await color(cuadrada, 10, 600)).toEqual([255, 255, 255]);
  });
});
