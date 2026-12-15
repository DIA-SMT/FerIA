import { obtenerClienteIA } from "@/lib/ai";
import {
  ErrorDeIA,
  imagenDeLaRespuesta,
  MODELO_IMAGEN_POR_DEFECTO,
  modalidadesDeImagen,
} from "@/lib/ia-imagenes";

/*
  Una propuesta de logo de «Crear mi logo con Migue». Va por el mismo camino
  que la mejora de fotos y la publicidad: el mismo modelo, el perfil `imagen`
  del cliente (sin reintentos, porque cada intento se factura) y el mismo
  `ErrorDeIA` con un mensaje que se le puede mostrar al emprendedor.

  El prompt lo arma `promptDelLogo`, que es puro y tiene sus pruebas.
*/

/** Siempre cuadrado: es lo que pide un logo y lo que muestra un avatar. */
const PROPORCION = "1:1";

/** Pide una propuesta y devuelve la imagen tal cual vino. */
export async function generarPropuestaDeLogo(prompt: string): Promise<Buffer> {
  const cliente = obtenerClienteIA("imagen");

  let respuesta;
  try {
    respuesta = await cliente.chat.completions.create({
      model: MODELO_IMAGEN_POR_DEFECTO,
      // Sin esto OpenRouter contesta sólo texto describiendo lo que haría.
      modalities: modalidadesDeImagen(MODELO_IMAGEN_POR_DEFECTO),
      image_config: { aspect_ratio: PROPORCION },
      messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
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
