/*
  Las fotos se achican en el celular antes de subirlas (pedido del 2/12/2026).

  Una foto de un celular de hoy pesa de 3 a 15 MB. Las Server Actions cortan
  los pedidos de más de 8 MB antes de que el código las vea, así que esas
  rompían la pantalla en lugar de avisar, y las de 5 a 8 MB llegaban sólo para
  que el servidor las rechace. Ninguna hace falta tan grande: el producto se
  guarda a 1200 px, la portada a 1600 y el logo a 512. Achicada a 2048 px de
  lado queda en alrededor de 1 MB, sube rápido con datos móviles y el
  servidor la procesa igual que antes.

  Las fotos chicas no se tocan, y si algo falla se manda la original: el
  servidor la valida como siempre.
*/

/**
 * El tope de una foto, el mismo que valida el servidor (`TAMANIO_MAXIMO_BYTES`
 * en `storage.ts`, que no se puede importar acá: es del servidor).
 */
export const MAXIMO_AL_SUBIR_BYTES = 5 * 1024 * 1024;

/** El lado más largo con que se sube una foto achicada. */
export const LADO_AL_SUBIR = 2048;

/** Desde este peso se achica. Las más livianas van tal cual. */
export const ACHICAR_DESDE_BYTES = 2 * 1024 * 1024;

/** Las medidas con que queda: el lado más largo, como mucho `ladoMaximo`. */
export function medidasAlAchicar(
  ancho: number,
  alto: number,
  ladoMaximo = LADO_AL_SUBIR,
): { ancho: number; alto: number } {
  const escala = Math.min(1, ladoMaximo / Math.max(ancho, alto));
  return {
    ancho: Math.max(1, Math.round(ancho * escala)),
    alto: Math.max(1, Math.round(alto * escala)),
  };
}

/**
 * El nombre del archivo achicado: el mismo, con la extensión del formato
 * nuevo. Se conserva porque «Borradores» toma de ahí el nombre del producto.
 */
export function nombreAchicado(nombre: string, tipo: string): string {
  const extension = tipo === "image/webp" ? ".webp" : ".jpg";
  const base = nombre.replace(/\.[a-z0-9]{2,5}$/i, "") || "foto";
  return `${base}${extension}`;
}

function aBlob(
  lienzo: HTMLCanvasElement,
  tipo: string,
  calidad: number,
): Promise<Blob | null> {
  return new Promise((resolver) => lienzo.toBlob(resolver, tipo, calidad));
}

/** Las calidades que se prueban, de mejor a peor, hasta entrar en el tope. */
const CALIDADES = [0.88, 0.75, 0.6] as const;

/**
 * El lienzo en ese formato, con la mejor calidad que entre en el tope. `null`
 * si el navegador no sabe hacer ese formato o ninguna entra. Con una foto de
 * verdad entra siempre la primera: las otras son para casos raros, como una
 * imagen de puro ruido.
 */
async function codificarHastaElTope(
  lienzo: HTMLCanvasElement,
  tipo: "image/webp" | "image/jpeg",
): Promise<Blob | null> {
  for (const calidad of CALIDADES) {
    const blob = await aBlob(lienzo, tipo, calidad);
    // Si no sabe hacer ese formato, devuelve un PNG.
    if (!blob || blob.type !== tipo) return null;
    if (blob.size <= MAXIMO_AL_SUBIR_BYTES) return blob;
  }
  return null;
}

async function abrirEnElNavegador(archivo: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = url;
    // El navegador ya la gira según la orientación que guardó la cámara.
    await imagen.decode();
    return imagen;
  } finally {
    // La imagen ya está decodificada: dibujarla no necesita la URL.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/**
 * La foto lista para subir: achicada si pesa más de 2 MB, o la misma si es
 * liviana o no se pudo achicar. Sólo en el navegador.
 */
export async function achicarFoto(archivo: File): Promise<File> {
  if (
    archivo.size <= ACHICAR_DESDE_BYTES ||
    !archivo.type.startsWith("image/") ||
    typeof document === "undefined"
  ) {
    return archivo;
  }
  try {
    const imagen = await abrirEnElNavegador(archivo);
    const { ancho, alto } = medidasAlAchicar(
      imagen.naturalWidth,
      imagen.naturalHeight,
    );
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho;
    lienzo.height = alto;
    const contexto = lienzo.getContext("2d");
    if (!contexto) return archivo;

    // Un PNG puede tener fondo transparente (un logo): va a WEBP, que lo
    // conserva. Si el navegador no sabe hacer WEBP, o es una foto, va a JPG
    // sobre blanco: en JPG lo transparente saldría negro.
    let blob: Blob | null = null;
    if (archivo.type === "image/png") {
      contexto.drawImage(imagen, 0, 0, ancho, alto);
      blob = await codificarHastaElTope(lienzo, "image/webp");
    }
    if (!blob) {
      contexto.fillStyle = "#ffffff";
      contexto.fillRect(0, 0, ancho, alto);
      contexto.drawImage(imagen, 0, 0, ancho, alto);
      blob = await codificarHastaElTope(lienzo, "image/jpeg");
    }
    if (!blob || blob.size >= archivo.size) return archivo;

    return new File([blob], nombreAchicado(archivo.name, blob.type), {
      type: blob.type,
      lastModified: archivo.lastModified,
    });
  } catch {
    return archivo;
  }
}
