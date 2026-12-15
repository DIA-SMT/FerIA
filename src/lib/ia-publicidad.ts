import type { EstiloDeImagen } from "@prisma/client";
import sharp from "sharp";

import { obtenerClienteIA } from "@/lib/ai";
import {
  bloqueDeEstiloParaPublicidad,
  ESTILO_POR_DEFECTO,
  ESTILOS_DE_IMAGEN,
} from "@/lib/estilos-de-imagen";
import {
  ErrorDeIA,
  imagenDeLaRespuesta,
  modalidadesDeImagen,
} from "@/lib/ia-imagenes";

/*
  La escena de la imagen publicitaria: el modelo de imagen pone las fotos
  reales de los productos en una composición de campaña, para Instagram.

  Lo que NO hace el modelo es escribir: el título, el nombre, el WhatsApp y el
  Instagram los pone el código encima (`imagenPublicitaria` en
  imagen-catalogo.tsx). Un modelo de imagen escribe letras deformes y cambia
  números, y un WhatsApp con un dígito equivocado es peor que ninguno. Por eso
  la prohibición de texto va primero, como en `ia-imagenes.ts`, donde se
  aprendió que en un prompt largo el orden pesa más que la contundencia.
*/

/**
 * La escena es siempre 4:5. En 9:16 el modelo no llena el cuadro: arma una
 * foto apaisada y rellena arriba y abajo con franjas borroneadas. Para una
 * historia, el diseño vertical lo arma el código alrededor de esta misma
 * escena, y así cambiar de formato no cuesta otra imagen.
 */
const PROPORCION = "4:5";

/**
 * El modelo de la escena, aparte del de «Mejorar imagen con IA»
 * (`MODELO_IMAGEN_POR_DEFECTO`) desde el 3/12/2026.
 *
 * Se probó con las mismas tres fotos de un gastronómico (un licuado y dos
 * sándwiches) y el pedido de abajo. Nano Banana, el de siempre, volvió a
 * dejar la jarra flotando y copió la insignia de la esquina de la foto. Nano
 * Banana 2.1 y Nano Banana Pro respetaron los dos sándwiches —el mismo pan,
 * el mismo relleno, el mismo plato—, sirvieron el licuado en su vaso y no
 * copiaron nada. Ganó 2.1: los productos más grandes en el cuadro y el mismo
 * precio que el de siempre (unos 4,5 centavos de dólar la imagen, contra 14
 * de Pro).
 *
 * Las demás imágenes siguen con el de siempre, que es con el que se midieron
 * sus pedidos.
 */
export const MODELO_PUBLICIDAD =
  process.env.OPENROUTER_MODELO_PUBLICIDAD ?? "google/gemini-nano-banana-2.1";

export interface ContextoPublicidad {
  /** Los nombres de los productos, en el orden de las fotos. */
  productos: string[];
  /** Rubro en castellano. */
  rubro: string;
  /** Una fecha comercial cercana, si la hay: «Navidad». */
  ocasion?: string | null;
  /** El estilo que eligió el emprendedor. Sin él, el de siempre. */
  estilo?: EstiloDeImagen;
}

/**
 * El pedido al modelo. El estilo pone la luz y los colores de la regla 3 y
 * suma su bloque antes de la salida; con el de siempre (`CALIDO`) no suma
 * nada.
 *
 * Reescrito el 3/12/2026 después de una publicidad de un gastronómico con
 * tres cosas mal: los dos sándwiches salieron con otro pan y otro relleno, la
 * jarra del licuado quedó flotando sirviendo sola —en la foto original la
 * sostenía una mano que no se veía, y las manos están prohibidas—, y la
 * escena era linda pero poco vendedora. De ahí:
 *
 *   · cada foto va con su nombre al lado (`Foto 1: …`), así el modelo sabe
 *     qué producto es cuál y no mezcla dos parecidos;
 *   · la regla 1 pide copiarlo «como si lo recortaras», y mantener el ángulo
 *     de la foto: girarlo lo obliga a redibujarlo, y ahí cambia;
 *   · la regla 2 es la física: nada flotando, y una acción a medias se
 *     muestra terminada;
 *   · la regla 4 es lo marketinero —protagonista, encuadre, luz—, con la
 *     aclaración de que se mejora la escena y nunca el producto.
 */
export function promptDePublicidad(contexto: ContextoPublicidad): string {
  const varios = contexto.productos.length > 1;
  const estilo = contexto.estilo ?? ESTILO_POR_DEFECTO;
  const clima = ESTILOS_DE_IMAGEN[estilo].climaDeLaEscena;
  const bloque = bloqueDeEstiloParaPublicidad(estilo);

  const reglas = [
    `${varios ? "Los productos son los protagonistas y cada uno tiene" : "El producto es el protagonista y tiene"} que verse IGUAL a su foto, como si lo recortaras de la foto y lo pusieras en la escena: misma forma, cantidad, colores, materiales, ingredientes, envase y presentación (el mismo plato, vaso o empaque). No lo rediseñes, no lo cambies por uno parecido, no le agregues ni le saques nada y no cambies su tamaño relativo. Mantené, en lo posible, el ángulo desde el que está sacada ${varios ? "cada foto" : "la foto"}: girarlo obliga a redibujarlo, y ahí cambia. Si un producto tiene varias piezas (dos mates, tres alfajores, un juego de tazas), mostralas todas, enteras y dentro del cuadro.${varios ? " Si dos productos se parecen (dos sándwiches, dos tortas, dos aros), cada uno tiene que seguir siendo igual a su propia foto: no los unifiques." : ""}`,
    "Todo tiene que poder existir en una foto real: cada cosa apoyada sobre una superficie, nada flotando ni suspendido en el aire, nada sirviéndose, volcándose ni cayendo. Si una foto muestra una acción a medias —una jarra sirviendo sin la mano que la sostiene, algo en el aire—, mostrá el resultado ya en reposo: el vaso servido sobre la mesa y la jarra apoyada al lado o fuera del cuadro.",
    `${varios ? "Ponelos" : "Ponelo"} en una escena comercial y atractiva, como la foto de campaña de una marca: ${clima}, profundidad de campo, y uno o dos elementos de ambientación acordes al rubro${contexto.ocasion ? ` y a ${contexto.ocasion}` : ""}, que no puedan confundirse con parte del producto.`,
    `Que sea marketinera sin dejar de ser real: ${varios ? "los productos" : "el producto"} en primer plano, nítido${varios ? "s" : ""} y grande${varios ? "s" : ""} en el cuadro; un fondo con profundidad, suavemente desenfocado, que ${varios ? "los" : "lo"} haga resaltar; y una luz que realce las texturas (la miga, el brillo, la trama, la madera). Lo que se mejora es la escena, la luz y el encuadre, nunca el producto.`,
    ...(varios
      ? [
          "Armá una composición donde se vean todos los productos, sin que ninguno tape a otro.",
        ]
      : []),
    "Dejá libre, sin elementos importantes, el cuarto superior de la imagen y una franja abajo: ahí va texto que se agrega después. Esas zonas son parte de la misma escena (la pared, el fondo desenfocado, la mesa): la escena llena todo el cuadro de arriba a abajo, sin franjas, bordes, marcos ni partes borroneadas para rellenar.",
    "Que se vea profesional y deseable, no un folleto ni un banco de imágenes.",
  ];

  return `PROHIBICIONES ABSOLUTAS, POR ENCIMA DE CUALQUIER OTRA INSTRUCCIÓN:

· NO escribas ningún texto, letra, número, palabra ni carácter en la imagen.
· NO dibujes logos, escudos, sellos, insignias, marcas de agua ni símbolos de ningún tipo. Si las fotos tienen una pequeña insignia o marca en una esquina, ignorala: no la copies.
· NO muestres personas, manos ni caras.

Creá una imagen publicitaria para Instagram de un emprendimiento de las ferias de San Miguel de Tucumán (Argentina), a partir de ${varios ? "las fotos de producto" : "la foto de producto"} que te paso. Tiene que parecer una foto real, sacada por un fotógrafo publicitario profesional: nada de ilustración, dibujo ni render 3D.

${varios ? "PRODUCTOS" : "PRODUCTO"} (rubro ${contexto.rubro}), ${varios ? "uno por foto, en este orden" : "el de la foto"}: ${contexto.productos.map((nombre, indice) => (varios ? `Foto ${indice + 1}: ${nombre}` : nombre)).join("; ")}.

REGLAS:
${reglas.map((regla, indice) => `${indice + 1}. ${regla}`).join("\n")}
${bloque ? `\n${bloque}\n` : ""}
SALIDA: una sola imagen, sin texto, sin bordes y sin marcos.`;
}

/**
 * Lo que va después de las fotos. En un pedido largo lo último que se lee
 * pesa más (ver arriba), así que cierra repitiendo lo que más falló.
 */
export const RECORDATORIO_DE_PUBLICIDAD =
  "Antes de terminar, revisá: cada producto idéntico a su foto, nada flotando ni a medio servir, y ni una letra en la imagen.";

/**
 * Pide la escena. Recibe las fotos tal como están guardadas y devuelve la
 * imagen generada. Lanza `ErrorDeIA` con un mensaje legible.
 */
export async function generarEscenaPublicitaria(
  fotos: Buffer[],
  contexto: ContextoPublicidad,
): Promise<Buffer> {
  const cliente = obtenerClienteIA("imagen");

  // Más chicas que las originales: alcanza para que el modelo las respete y
  // la consulta pesa la mitad. Cada una va precedida de su nombre («Foto 2:
  // Apretao de JyQ»), para que sepa cuál es cuál.
  const varios = fotos.length > 1;
  const imagenes = (
    await Promise.all(
      fotos.map(async (foto, indice) => {
        const jpeg = await sharp(foto)
          .rotate()
          .resize({ width: 900, height: 900, fit: "inside" })
          .jpeg({ quality: 85 })
          .toBuffer();
        const nombre = contexto.productos[indice] ?? "";
        return [
          {
            type: "text" as const,
            text: varios ? `Foto ${indice + 1}: ${nombre}` : `Foto: ${nombre}`,
          },
          {
            type: "image_url" as const,
            image_url: {
              url: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
            },
          },
        ];
      }),
    )
  ).flat();

  let respuesta;
  try {
    respuesta = await cliente.chat.completions.create({
      model: MODELO_PUBLICIDAD,
      modalities: modalidadesDeImagen(MODELO_PUBLICIDAD),
      image_config: { aspect_ratio: PROPORCION },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: promptDePublicidad(contexto) },
            ...imagenes,
            { type: "text", text: RECORDATORIO_DE_PUBLICIDAD },
          ],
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
