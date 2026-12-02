import sharp from "sharp";

/**
 * Los colores de un logo, medidos: del más usado al menos usado.
 *
 * Los usa la carta para imprimir (`carta-impresa.ts`): sin IA, la paleta sale
 * de acá; con IA, se le pasan al modelo para que no adivine los colores a ojo.
 *
 * Se descarta lo transparente y lo casi blanco, que en un logo es el fondo y
 * no la marca. Los colores parecidos se juntan en uno: un logo con sombreado
 * tiene cien rojos, y lo que interesa es que es rojo.
 */
export async function coloresDelLogo(
  logo: Buffer,
  cuantos = 5,
): Promise<string[]> {
  const { data, info } = await sharp(logo)
    .rotate()
    .resize(64, 64, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Cubos de 16 niveles por canal: suficiente para separar marcas, y junta
  // los degradés del antialiasing.
  const cubos = new Map<
    number,
    { r: number; g: number; b: number; cantidad: number }
  >();
  let contados = 0;

  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const alfa = data[i + 3]!;
    if (alfa < 160) continue;
    if (r > 236 && g > 236 && b > 236) continue;
    contados++;
    const clave = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const cubo = cubos.get(clave);
    if (cubo) {
      cubo.r += r;
      cubo.g += g;
      cubo.b += b;
      cubo.cantidad++;
    } else {
      cubos.set(clave, { r, g, b, cantidad: 1 });
    }
  }

  if (contados === 0) return [];

  const ordenados = [...cubos.values()]
    // Lo que no llega al 2 % es borde o ruido.
    .filter((cubo) => cubo.cantidad / contados >= 0.02)
    .sort((uno, otro) => otro.cantidad - uno.cantidad)
    .map(
      (cubo) =>
        [
          cubo.r / cubo.cantidad,
          cubo.g / cubo.cantidad,
          cubo.b / cubo.cantidad,
        ] as const,
    );

  const elegidos: Array<readonly [number, number, number]> = [];
  for (const color of ordenados) {
    const distinto = elegidos.every(
      (otro) =>
        Math.hypot(color[0] - otro[0], color[1] - otro[1], color[2] - otro[2]) >
        56,
    );
    if (distinto) elegidos.push(color);
    if (elegidos.length === cuantos) break;
  }

  return elegidos.map((color) =>
    `#${color
      .map((canal) => Math.round(canal).toString(16).padStart(2, "0"))
      .join("")}`.toUpperCase(),
  );
}
