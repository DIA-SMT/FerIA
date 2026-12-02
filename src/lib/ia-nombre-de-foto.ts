import sharp from "sharp";

import { obtenerClienteIA } from "@/lib/ai";
import { MODELO_ASISTENTE_POR_DEFECTO } from "@/lib/ia-asistente";

/*
  Migue mira la foto de un borrador y propone el nombre del producto
  (pedido del 2/12/2026). Sólo cuando el nombre del archivo no dice nada
  (`nombreDelArchivo` en `borradores.ts`): una foto sacada con el celular se
  llama «IMG_20261130_102233».

  Es una propuesta: queda en el campo para que el feriante la cambie, y el
  producto igual pasa por la revisión de la Dirección antes de publicarse.

  Va con el modelo de Migue (Gemini Flash): mira bien una foto y cuesta poco,
  alrededor de una décima de centavo de dólar por foto. Con la foto achicada a
  512 px alcanza para saber qué es, y pesa menos.
*/

/**
 * Cuántas fotos puede mirar Migue por feriante en 24 horas. Alcanza para dos
 * tandas enteras de borradores (30 cada una) y frena a quien sube y borra en
 * loop. Se lleva en memoria, como empezó la imagen publicitaria: cada mirada
 * cuesta menos de un décimo de centavo de dólar, y si se reinicia el servidor
 * lo peor que pasa es que alguien mire unas fotos de más.
 */
export const MIRADAS_POR_DIA = 60;
const UN_DIA_MS = 24 * 60 * 60 * 1000;
const miradas = new Map<string, number[]>();

/** Anota una mirada si le quedan; `false` si ya usó las del día. */
export function reservarUnaMirada(
  vendedorId: string,
  ahora = Date.now(),
): boolean {
  const recientes = (miradas.get(vendedorId) ?? []).filter(
    (momento) => ahora - momento < UN_DIA_MS,
  );
  if (recientes.length >= MIRADAS_POR_DIA) {
    miradas.set(vendedorId, recientes);
    return false;
  }
  miradas.set(vendedorId, [...recientes, ahora]);
  return true;
}

/** El pedido, con el rubro del feriante para orientar al modelo. */
export function promptDelNombre(rubro: string): string {
  return [
    `Un emprendedor de las ferias municipales de San Miguel de Tucumán, del rubro «${rubro}», subió esta foto de un producto para su catálogo. Proponé el nombre del producto como lo escribiría él en su catálogo.`,
    "",
    "Reglas:",
    "- De 1 a 5 palabras, en castellano de Argentina. Mayúscula sólo en la primera letra y en los nombres propios.",
    "- Decí qué es y nada más: sin marca, sin precio y sin adjetivos de venta (rico, delicioso, hermoso, especial, artesanal).",
    "- No inventes lo que no se ve. Si no se distingue el sabor, el relleno o el material, nombrá sólo lo que se ve: «Torta», no «Torta de frutilla».",
    "- Una cantidad, sólo si se ve clara: «Docena de empanadas».",
    "- Si hay varios productos, nombrá el principal.",
    "- Si la foto no muestra un producto o no se distingue qué es, respondé exactamente: NO SE",
    "",
    "Respondé sólo con el nombre, sin comillas ni punto final.",
  ].join("\n");
}

/**
 * Lo que contestó el modelo, como nombre: la primera línea, sin comillas,
 * emojis ni punto final. Vacío si no supo o si contestó otra cosa que un
 * nombre.
 */
export function nombrePropuesto(bruto: string | null | undefined): string {
  const linea =
    (bruto ?? "")
      .split("\n")
      .map((renglon) => renglon.trim())
      .find(Boolean) ?? "";
  const limpio = linea
    .replace(/^(?:nombre|producto)\s*:\s*/i, "")
    .replace(/[«»"“”`*_#]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\s.!¡¿?:;,]+$/u, "")
    .replace(/\s+/g, " ")
    .trim();

  const letras = limpio.match(/\p{L}/gu)?.length ?? 0;
  if (
    // Sin `\b`: después de la «é» no hay borde de palabra para JavaScript.
    /^no\s*s[eé](?!\p{L})/iu.test(limpio) ||
    letras < 2 ||
    limpio.length > 60 ||
    limpio.split(" ").length > 8
  ) {
    return "";
  }
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

/** El nombre que propone Migue para la foto. Vacío si no supo o si falló. */
export async function nombreMirandoLaFoto(
  foto: Buffer,
  rubro: string,
): Promise<string> {
  try {
    const jpeg = await sharp(foto)
      .rotate()
      .resize({ width: 512, height: 512, fit: "inside" })
      .jpeg({ quality: 80 })
      .toBuffer();
    const respuesta = await obtenerClienteIA("texto").chat.completions.create({
      model: MODELO_ASISTENTE_POR_DEFECTO,
      max_tokens: 400,
      temperature: 0.2,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: promptDelNombre(rubro) },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
              },
            },
          ],
        },
      ],
    });
    return nombrePropuesto(respuesta.choices?.[0]?.message?.content);
  } catch (error) {
    console.error("[nombre de la foto]", error);
    return "";
  }
}
