import type { EstiloDeImagen } from "@prisma/client";
import sharp from "sharp";
import { z } from "zod";

import { obtenerClienteIA } from "@/lib/ai";
import {
  ESTILOS_DE_CARTA,
  paletaLegible,
  PROPORCION_DE_LA_ILUSTRACION,
  type PaletaDeCarta,
} from "@/lib/carta-impresa";
import { ESTILOS_DE_IMAGEN } from "@/lib/estilos-de-imagen";
import {
  ErrorDeIA,
  imagenDeLaRespuesta,
  MODELO_IMAGEN_POR_DEFECTO,
  modalidadesDeImagen,
} from "@/lib/ia-imagenes";
import { MODELO_TEXTO_POR_DEFECTO } from "@/lib/ia-texto";

/*
  «Diseñar con IA» de la carta para imprimir. Dos pedidos:

  1. El modelo de texto mira el logo —y los colores que ya se midieron en él,
     para que no los adivine a ojo— y elige uno de los cinco estilos de carta
     y la paleta. Contesta sólo eso, en JSON. Sin logo no hay nada que mirar
     y este paso no se hace.
  2. El modelo de imagen dibuja la ilustración de la tapa con ese estilo y
     esos colores.

  La IA diseña y el sitio escribe: los nombres de los platos y los precios no
  pasan nunca por un modelo. Los pone el PDF (`carta-pdf.tsx`) tal como están
  en la carta del stand. Un modelo de imagen escribe letras deformes y cambia
  números, y un precio cambiado en una carta impresa es peor que ninguno.
*/

const ESTILOS = Object.keys(ESTILOS_DE_CARTA) as [
  EstiloDeImagen,
  ...EstiloDeImagen[],
];

export interface DisenoPropuesto {
  estilo: EstiloDeImagen;
  paleta: PaletaDeCarta;
}

export function promptDelDiseno(contexto: {
  emprendimiento: string;
  colores: readonly string[];
}): string {
  const estilos = ESTILOS.map(
    (estilo) =>
      `· ${estilo}: ${ESTILOS_DE_IMAGEN[estilo].nombre.toLowerCase()} — ${ESTILOS_DE_IMAGEN[estilo].descripcion}`,
  ).join("\n");

  return `Te paso el logo de «${contexto.emprendimiento}», un puesto de comida de las ferias de San Miguel de Tucumán. Con él se va a diseñar su carta impresa, de papel. Elegí el estilo y los colores de la carta para que combinen con el logo.

COLORES MEDIDOS EN EL LOGO, del más usado al menos usado: ${contexto.colores.length > 0 ? contexto.colores.join(", ") : "(no se pudieron medir)"}.

ESTILOS POSIBLES (elegí uno, el que más se parezca al logo):
${estilos}

PALETA, en hexadecimal:
· fondo: el color del papel. Muy claro, casi blanco, que combine con el logo.
· texto: casi negro, para leer los platos.
· titulos: el color principal del logo, o una versión más oscura si es muy claro.
· acento: otro color del logo, para filetes y adornos.

SALIDA: sólo este JSON, sin explicaciones:
{"estilo": "...", "paleta": {"fondo": "#......", "texto": "#......", "titulos": "#......", "acento": "#......"}}`;
}

const RESPUESTA = z.object({
  estilo: z.string(),
  paleta: z
    .object({
      fondo: z.unknown(),
      texto: z.unknown(),
      titulos: z.unknown(),
      acento: z.unknown(),
    })
    .partial()
    .optional(),
});

/**
 * Lo que contestó el modelo, ya corregido para que se lea impreso. Lo que no
 * se entiende se reemplaza por lo de `respaldo`: un estilo que no existe por el
 * del emprendedor, un color roto por el de la paleta del estilo.
 */
export function leerDiseno(
  bruto: string,
  respaldo: DisenoPropuesto,
): DisenoPropuesto {
  const desde = bruto.indexOf("{");
  const hasta = bruto.lastIndexOf("}");
  if (desde === -1 || hasta <= desde) return respaldo;

  let datos: z.infer<typeof RESPUESTA>;
  try {
    datos = RESPUESTA.parse(JSON.parse(bruto.slice(desde, hasta + 1)));
  } catch {
    return respaldo;
  }

  const estilo = (ESTILOS as string[]).includes(datos.estilo.toUpperCase())
    ? (datos.estilo.toUpperCase() as EstiloDeImagen)
    : respaldo.estilo;
  const base =
    estilo === respaldo.estilo
      ? respaldo.paleta
      : ESTILOS_DE_CARTA[estilo].paleta;
  return { estilo, paleta: paletaLegible(datos.paleta, base) };
}

/**
 * Pide el estilo y la paleta mirando el logo. Si el modelo contesta algo que
 * no se entiende, vuelve `respaldo`; si no contesta, lanza `ErrorDeIA`.
 */
export async function disenoDesdeElLogo(
  logo: Buffer,
  contexto: { emprendimiento: string; colores: readonly string[] },
  respaldo: DisenoPropuesto,
): Promise<DisenoPropuesto> {
  const cliente = obtenerClienteIA("texto");
  const png = await sharp(logo)
    .rotate()
    .resize({ width: 512, height: 512, fit: "inside" })
    .png()
    .toBuffer();

  let respuesta;
  try {
    respuesta = await cliente.chat.completions.create({
      model: MODELO_TEXTO_POR_DEFECTO,
      max_tokens: 200,
      temperature: 0.3,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: promptDelDiseno(contexto) },
            {
              type: "image_url",
              image_url: {
                url: `data:image/png;base64,${png.toString("base64")}`,
              },
            },
          ],
        },
      ],
    });
  } catch (error) {
    throw new ErrorDeIA(
      `No se pudo contactar al servicio de diseño: ${
        error instanceof Error ? error.message : "error desconocido"
      }`,
    );
  }

  return leerDiseno(respuesta.choices?.[0]?.message?.content ?? "", respaldo);
}

/**
 * El pedido de la ilustración. Como en `ia-publicidad.ts`, las prohibiciones
 * van primero: en un prompt largo el orden pesa más que la contundencia.
 */
export function promptDeLaIlustracion(contexto: {
  estilo: EstiloDeImagen;
  paleta: PaletaDeCarta;
  /** Los nombres de los platos, en el orden de la carta. */
  platos: readonly string[];
}): string {
  const platos = contexto.platos
    .slice(0, 12)
    .map((plato) => plato.slice(0, 60))
    .join("; ");
  const { paleta } = contexto;

  return `PROHIBICIONES ABSOLUTAS, POR ENCIMA DE CUALQUIER OTRA INSTRUCCIÓN:

· NO escribas ningún texto, letra, número, palabra ni carácter en la imagen: ni carteles, ni pizarras, ni etiquetas, ni envoltorios con letras.
· NO dibujes logos, escudos, sellos, insignias, marcas de agua ni símbolos de ningún tipo.
· NO muestres personas, manos ni caras.

Dibujá la ilustración de la tapa de la carta de un puesto de comida de las ferias de San Miguel de Tucumán (Argentina).

LO QUE VENDE: ${platos}.

REGLAS:
1. Técnica: ${ESTILOS_DE_CARTA[contexto.estilo].ilustracion}. Es una ilustración, no una foto.
2. Mostrá entre dos y cuatro de esas comidas, reconocibles y apetitosas, en una composición armada, como la tapa de la carta de un bar. Si un nombre no se entiende como comida, dejalo afuera.
3. Colores: que dominen ${paleta.titulos} y ${paleta.acento}, sobre un fondo claro que combine con ${paleta.fondo}. Nada que choque con esos colores.
4. Dejá libre, sin elementos importantes, el centro de la franja de abajo (un quinto del alto): ahí se apoya el logo del puesto. La ilustración llena el cuadro entero.

SALIDA: una sola imagen, sin texto, sin bordes y sin marcos.`;
}

/** Pide la ilustración de la tapa. Lanza `ErrorDeIA`. */
export async function ilustracionDeTapa(
  contexto: Parameters<typeof promptDeLaIlustracion>[0],
): Promise<Buffer> {
  const cliente = obtenerClienteIA("imagen");

  let respuesta;
  try {
    respuesta = await cliente.chat.completions.create({
      model: MODELO_IMAGEN_POR_DEFECTO,
      // Sin esto OpenRouter contesta sólo texto describiendo lo que haría.
      modalities: modalidadesDeImagen(MODELO_IMAGEN_POR_DEFECTO),
      image_config: { aspect_ratio: PROPORCION_DE_LA_ILUSTRACION.texto },
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: promptDeLaIlustracion(contexto) }],
        },
      ],
    } as never);
  } catch (error) {
    throw new ErrorDeIA(
      `No se pudo contactar al servicio de imágenes: ${
        error instanceof Error ? error.message : "error desconocido"
      }`,
    );
  }

  return imagenDeLaRespuesta(respuesta);
}
