import { readFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

/**
 * Mejora de las fotos de producto del catálogo.
 *
 * El objetivo es que un feriante con la cámara del celular y luz de cocina
 * consiga una foto presentable, sin que la plataforma invente nada: todo lo que
 * pasa acá es determinista y conserva los píxeles del producto.
 *
 * Por qué no usamos un modelo de IA:
 *
 * · Un modelo generativo **redibuja** la imagen. Cambiaría la trama de un
 *   tejido, correría un color y —lo más grave— inventaría el texto de una
 *   etiqueta. Publicar en el sitio municipal un producto que no es el que el
 *   vecino va a recibir es el mismo problema que nos hizo sacar los precios.
 * · Un modelo local de segmentación no entra en el deploy: `onnxruntime-node`
 *   pesa 258 MB desempaquetada y el tope de una función serverless de Vercel es
 *   250 MB, sin contar Next.js, Prisma ni los pesos del modelo.
 *
 * Lo que sí hacemos, con `sharp` (Apache-2.0, ya presente por Next.js):
 * corregir orientación, encuadrar cuadrado, levantar la exposición sólo si hace
 * falta, y —cuando el fondo es parejo y claro— blanquearlo desde los bordes.
 */

/** Lado del cuadrado de salida. La tarjeta pública usa `aspect-square`. */
const LADO = 1200;

/** Calidad WebP. 82 mantiene detalle de textura sin inflar el bucket. */
const CALIDAD = 82;

export interface FotoProcesada {
  /** La imagen lista para subir. */
  contenido: Buffer;
  /** Qué se le hizo, para poder contárselo al feriante. */
  ajustes: {
    /** Se corrigió la rotación que traía el EXIF del celular. */
    rotacion: boolean;
    /** Se levantó exposición/contraste porque la foto estaba oscura o plana. */
    exposicion: boolean;
    /** Se blanqueó el fondo (sólo si era parejo). */
    fondoBlanco: boolean;
  };
}

/**
 * Distancia de color entre dos píxeles, en el cubo RGB.
 * Sin corrección perceptual a propósito: acá alcanza y es predecible.
 */
function distancia(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

/**
 * Cuánto hay que levantar la exposición, como ganancia multiplicativa.
 * Devuelve `1` si la foto ya está bien y no hay que tocarla.
 *
 * Se usa una ganancia igual para los tres canales, a propósito. `normalise()`
 * de sharp estira cada canal por separado, lo que corre el tono: en las pruebas
 * convirtió una taza terracota en roja oscura y aplastó la sombra a negro
 * sólido. Una ganancia común aclara sin tocar el color.
 */
async function gananciaDeExposicion(imagen: sharp.Sharp): Promise<number> {
  const { channels } = await imagen.clone().stats();

  const medias = channels.slice(0, 3).map((c) => c.mean);
  const media = medias.reduce((a, b) => a + b, 0) / medias.length;
  const maximo = Math.max(...channels.slice(0, 3).map((c) => c.max));

  // Ya está bien expuesta.
  if (media >= 115) return 1;

  // Oscura, pero con altas luces: es una escena que **es** oscura (una feria de
  // noche, un puesto con lámparas), no una foto mal expuesta. Aclararla la
  // arruina — en las pruebas convirtió la taza en un manchón amarillo pálido.
  // El máximo alto es la firma de un brillo especular; ahí no tocamos nada.
  if (maximo > 205) return 1;

  // Subexpuesta de verdad: nada brillante y media baja. Aclarado moderado, con
  // techo de 1,6x. Deliberadamente conservador: preferimos una foto un poco
  // oscura antes que una quemada, porque el feriante puede elegir el original.
  return Math.min(1.6, 135 / Math.max(media, 1));
}

/**
 * Qué tan claro tiene que ser el fondo para blanquearlo (luminancia 0–255).
 *
 * Blanquear tiene sentido sobre una mesa o una tela clara: el blanco es «lo
 * mismo, más limpio». Sobre un fondo oscuro —madera con luz de cocina, una
 * pared en sombra— ya no es limpiar sino reemplazar media foto, y sale mal: la
 * mediana de los bordes lo da por «parejo», la inundación pinta lo oscuro que
 * toca el borde y donde el grano o una sombra cruzan la tolerancia quedan
 * manchones blancos sueltos, con el producto flotando entre ellos.
 */
const LUZ_MINIMA_FONDO = 150;

/**
 * Cuánto borde puede tener la zona blanqueada en proporción a su tamaño.
 *
 * Un fondo liso se blanquea en una sola pieza, y su borde es el contorno del
 * producto: en una foto de celular, menos del 1 % de los píxeles pintados. Si
 * la zona está llena de agujeros —textura, grano, una tela con dibujo—, el
 * borde se dispara y el resultado sería blanco salteado: ahí no se toca.
 */
const FRAGMENTACION_MAXIMA = 0.04;

/**
 * Blanquea el fondo cuando es parejo y claro, avanzando desde los bordes hacia
 * adentro.
 *
 * Es una inundación por color, no una segmentación: si el producto está sobre
 * una mesa o una tela lisa y clara funciona; si el fondo es un patio con
 * plantas, oscuro o con textura, no encuentra región pareja y **no toca nada**.
 * Falla dejando la foto como estaba, nunca comiéndose el producto ni
 * manchándola — que es el modo de falla que importa.
 *
 * Devuelve `null` si no se pudo hacer con confianza.
 */
async function blanquearFondo(imagen: sharp.Sharp): Promise<Buffer | null> {
  const { data, info } = await imagen
    .clone()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const canales = info.channels;
  const ancho = info.width;
  const alto = info.height;
  const total = ancho * alto;

  // Color del fondo: la mediana de los cuatro bordes. La mediana y no el
  // promedio para que un objeto que toca un borde no corra la referencia.
  const muestras: Array<[number, number, number]> = [];
  const paso = Math.max(1, Math.floor(ancho / 60));

  for (let x = 0; x < ancho; x += paso) {
    for (const y of [0, alto - 1]) {
      const i = (y * ancho + x) * canales;
      muestras.push([data[i]!, data[i + 1]!, data[i + 2]!]);
    }
  }
  for (let y = 0; y < alto; y += paso) {
    for (const x of [0, ancho - 1]) {
      const i = (y * ancho + x) * canales;
      muestras.push([data[i]!, data[i + 1]!, data[i + 2]!]);
    }
  }

  const mediana = (valores: number[]) =>
    valores.sort((a, b) => a - b)[Math.floor(valores.length / 2)]!;

  const fondo: [number, number, number] = [
    mediana(muestras.map((m) => m[0])),
    mediana(muestras.map((m) => m[1])),
    mediana(muestras.map((m) => m[2])),
  ];

  // Sólo fondos claros: ver `LUZ_MINIMA_FONDO`.
  const luz = 0.299 * fondo[0] + 0.587 * fondo[1] + 0.114 * fondo[2];
  if (luz < LUZ_MINIMA_FONDO) return null;

  // ¿Es parejo? Si más de un quinto de los bordes se aleja del color de
  // referencia, el fondo no es liso y no seguimos.
  const TOLERANCIA = 42;
  const dispersos = muestras.filter(
    (m) => distancia(m[0], m[1], m[2], fondo[0], fondo[1], fondo[2]) > TOLERANCIA,
  ).length;

  if (dispersos / muestras.length > 0.2) return null;

  // Inundación desde los bordes (BFS sobre 4-vecinos). Sólo se blanquea lo
  // conectado al borde: una zona del mismo color rodeada por el producto —el
  // hueco del asa de una taza, por ejemplo— queda intacta.
  const visitado = new Uint8Array(total);
  const cola = new Int32Array(total);
  let cabeza = 0;
  let cola_ = 0;

  const encolarSiCorresponde = (idx: number) => {
    if (visitado[idx]) return;
    const i = idx * canales;
    if (
      distancia(data[i]!, data[i + 1]!, data[i + 2]!, fondo[0], fondo[1], fondo[2]) >
      TOLERANCIA
    ) {
      return;
    }
    visitado[idx] = 1;
    cola[cola_++] = idx;
  };

  for (let x = 0; x < ancho; x++) {
    encolarSiCorresponde(x);
    encolarSiCorresponde((alto - 1) * ancho + x);
  }
  for (let y = 0; y < alto; y++) {
    encolarSiCorresponde(y * ancho);
    encolarSiCorresponde(y * ancho + ancho - 1);
  }

  while (cabeza < cola_) {
    const idx = cola[cabeza++]!;
    const x = idx % ancho;
    const y = (idx - x) / ancho;

    if (x > 0) encolarSiCorresponde(idx - 1);
    if (x < ancho - 1) encolarSiCorresponde(idx + 1);
    if (y > 0) encolarSiCorresponde(idx - ancho);
    if (y < alto - 1) encolarSiCorresponde(idx + ancho);
  }

  // Si el fondo detectado se comió casi todo, algo salió mal: abortamos.
  // Y si cubrió muy poco, no vale la pena tocar la foto.
  // De paso se cuenta el borde de la zona pintada: los píxeles pintados con
  // algún vecino sin pintar (ver `FRAGMENTACION_MAXIMA`).
  let pintados = 0;
  let borde = 0;
  for (let idx = 0; idx < total; idx++) {
    if (!visitado[idx]) continue;
    pintados++;
    const x = idx % ancho;
    const y = (idx - x) / ancho;
    if (
      (x > 0 && !visitado[idx - 1]) ||
      (x < ancho - 1 && !visitado[idx + 1]) ||
      (y > 0 && !visitado[idx - ancho]) ||
      (y < alto - 1 && !visitado[idx + ancho])
    ) {
      borde++;
    }
  }

  const proporcion = pintados / total;
  if (proporcion > 0.85 || proporcion < 0.05) return null;
  if (borde / pintados > FRAGMENTACION_MAXIMA) return null;

  const salida = Buffer.from(data);
  for (let idx = 0; idx < total; idx++) {
    if (!visitado[idx]) continue;
    const i = idx * canales;
    salida[i] = 255;
    salida[i + 1] = 255;
    salida[i + 2] = 255;
  }

  // Los píxeles que quedaron justo en el límite de la tolerancia forman un
  // anillo de color intermedio alrededor del producto: el halo que se veía en
  // la primera prueba. Se difuminan mezclándolos hacia el blanco según cuánto
  // se parezcan al fondo, en lugar de blanquearlos de golpe — así el borde del
  // producto no se come, sólo se limpia.
  const HALO = TOLERANCIA * 1.9;

  for (let idx = 0; idx < total; idx++) {
    if (visitado[idx]) continue;

    const x = idx % ancho;
    const y = (idx - x) / ancho;

    const pegadoAlFondo =
      (x > 0 && visitado[idx - 1]) ||
      (x < ancho - 1 && visitado[idx + 1]) ||
      (y > 0 && visitado[idx - ancho]) ||
      (y < alto - 1 && visitado[idx + ancho]);

    if (!pegadoAlFondo) continue;

    const i = idx * canales;
    const d = distancia(
      data[i]!,
      data[i + 1]!,
      data[i + 2]!,
      fondo[0],
      fondo[1],
      fondo[2],
    );
    if (d > HALO) continue;

    // `mezcla` = 1 cuando el píxel es idéntico al fondo, 0 cuando ya está lejos.
    const mezcla = 1 - d / HALO;
    for (let c = 0; c < 3; c++) {
      const valor = data[i + c]!;
      salida[i + c] = Math.round(valor + (255 - valor) * mezcla);
    }
  }

  return sharp(salida, { raw: { width: ancho, height: alto, channels: canales } })
    .webp({ quality: CALIDAD })
    .toBuffer();
}

// ---------------------------------------------------------------------------
// Marcos y encuadre sin franjas (pedido del 14/12/2026)
// ---------------------------------------------------------------------------

/** Lado de la copia chica en la que se buscan los marcos. */
const LADO_DE_MEDICION = 400;
/** Cuánto puede alejarse un píxel del color del marco y seguir siendo marco. */
const TOLERANCIA_MARCO = 30;
/** Una línea es marco si casi todos sus píxeles son del color del marco. */
const PARTE_MARCO = 0.97;
/**
 * La línea siguiente al marco tiene que cortar de golpe, casi entera: menos
 * de esta parte del color del marco. Así un fondo blanco de estudio, que se va llenando de
 * producto de a poco, no se toma por un marco y no se recorta.
 */
const PARTE_BORDE_NETO = 0.15;
/** Ningún marco se come más que esto de cada lado. */
const MARCO_MAXIMO = 0.3;
/** Hasta esta proporción la foto se recorta a cuadrado en vez de rellenar. */
const CASI_CUADRADA = 1.12;

type Lado = "arriba" | "abajo" | "izquierda" | "derecha";

/**
 * Cuántas líneas de marco liso hay en un costado de la imagen (en la copia
 * chica), o 0 si no hay un marco con borde neto.
 */
function lineasDeMarco(
  datos: Buffer,
  ancho: number,
  alto: number,
  canales: number,
  lado: Lado,
): number {
  const horizontal = lado === "arriba" || lado === "abajo";
  const largo = horizontal ? ancho : alto;
  const profundidad = horizontal ? alto : ancho;
  const pixel = (linea: number, i: number) => {
    const fila = horizontal ? (lado === "arriba" ? linea : alto - 1 - linea) : i;
    const columna = horizontal
      ? i
      : lado === "izquierda"
        ? linea
        : ancho - 1 - linea;
    return (fila * ancho + columna) * canales;
  };

  // Se mira el tramo del medio de cada línea: en las esquinas puede estar la
  // insignia municipal de una foto ya publicada, encima del marco.
  const desde = Math.floor(largo * 0.15);
  const hasta = Math.ceil(largo * 0.85);

  // El color del marco: el promedio del medio de la primera línea.
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = desde; i < hasta; i++) {
    const p = pixel(0, i);
    r += datos[p]!;
    g += datos[p + 1]!;
    b += datos[p + 2]!;
  }
  r /= hasta - desde;
  g /= hasta - desde;
  b /= hasta - desde;

  // Sólo blanco o negro casi puros: los marcos de Instagram y las franjas de
  // las capturas son así. Un fondo claro de estudio (crema, gris perla) no.
  const blanco = Math.min(r, g, b) >= 238;
  const negro = Math.max(r, g, b) <= 22;
  if (!blanco && !negro) return 0;

  const parteDelColor = (linea: number) => {
    let iguales = 0;
    for (let i = desde; i < hasta; i++) {
      const p = pixel(linea, i);
      if (
        distancia(datos[p]!, datos[p + 1]!, datos[p + 2]!, r, g, b) <=
        TOLERANCIA_MARCO
      ) {
        iguales++;
      }
    }
    return iguales / (hasta - desde);
  };

  const tope = Math.floor(profundidad * MARCO_MAXIMO);
  let lineas = 0;
  while (lineas < tope && parteDelColor(lineas) >= PARTE_MARCO) lineas++;
  if (lineas < 2 || lineas >= tope) return 0;
  return parteDelColor(lineas) < PARTE_BORDE_NETO ? lineas : 0;
}

/**
 * Saca los marcos lisos que traen algunas fotos: el blanco de una foto
 * reenviada por Instagram, las franjas de una captura, el relleno de una
 * versión anterior del sitio. Sólo corta si el marco termina en un borde neto
 * (ver `PARTE_BORDE_NETO`); si no encuentra ninguno devuelve la misma imagen.
 * La entrada tiene que venir ya rotada según el EXIF.
 */
export async function quitarMarco(entrada: Buffer): Promise<Buffer> {
  const meta = await sharp(entrada, { failOn: "none" }).metadata();
  const ancho = meta.width ?? 0;
  const alto = meta.height ?? 0;
  if (!ancho || !alto) return entrada;

  const { data, info } = await sharp(entrada, { failOn: "none" })
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .resize(LADO_DE_MEDICION, LADO_DE_MEDICION, { fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const medir = (lado: Lado) =>
    lineasDeMarco(data, info.width, info.height, info.channels, lado);
  const escalaX = ancho / info.width;
  const escalaY = alto / info.height;
  // Una línea chica de más, para no dejar el filo antialiasado del marco.
  const enGrande = (lineas: number, escala: number) =>
    lineas ? Math.ceil((lineas + 1) * escala) : 0;

  const izquierda = enGrande(medir("izquierda"), escalaX);
  const derecha = enGrande(medir("derecha"), escalaX);
  const arriba = enGrande(medir("arriba"), escalaY);
  const abajo = enGrande(medir("abajo"), escalaY);
  if (!izquierda && !derecha && !arriba && !abajo) return entrada;

  const nuevoAncho = ancho - izquierda - derecha;
  const nuevoAlto = alto - arriba - abajo;
  if (nuevoAncho < ancho * 0.4 || nuevoAlto < alto * 0.4) return entrada;

  return sharp(entrada, { failOn: "none" })
    .extract({ left: izquierda, top: arriba, width: nuevoAncho, height: nuevoAlto })
    .toBuffer();
}

/**
 * ¿Los dos costados donde iría el relleno son blancos? Entonces el relleno
 * blanco se continúa sin costura con la foto y no se ve como franja.
 */
async function costadosBlancos(entrada: Buffer): Promise<boolean> {
  const { data, info } = await sharp(entrada, { failOn: "none" })
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .resize(LADO_DE_MEDICION, LADO_DE_MEDICION, { fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const vertical = info.height > info.width;
  const largo = vertical ? info.height : info.width;
  let blancos = 0;
  for (let i = 0; i < largo; i++) {
    for (const extremo of [0, (vertical ? info.width : info.height) - 1]) {
      const fila = vertical ? i : extremo;
      const columna = vertical ? extremo : i;
      const p = (fila * info.width + columna) * info.channels;
      if (distancia(data[p]!, data[p + 1]!, data[p + 2]!, 255, 255, 255) <= 24) {
        blancos++;
      }
    }
  }
  return blancos / (largo * 2) >= 0.95;
}

/**
 * Lleva la foto al cuadrado del catálogo sin dejar franjas:
 * · casi cuadrada → se recorta lo poco que sobra, al centro;
 * · con los costados blancos → relleno blanco, que no se nota;
 * · si no → la foto entera, sobre una copia de ella misma agrandada y
 *   desenfocada. Antes el relleno era siempre blanco y una foto vertical con
 *   fondo de color quedaba con dos franjas blancas a los costados.
 */
export async function cuadrarSinFranjas(entrada: Buffer): Promise<sharp.Sharp> {
  const meta = await sharp(entrada, { failOn: "none" }).metadata();
  const ancho = meta.width ?? LADO;
  const alto = meta.height ?? LADO;
  const proporcion = Math.max(ancho, alto) / Math.min(ancho, alto);

  if (proporcion <= CASI_CUADRADA) {
    return sharp(entrada, { failOn: "none" }).resize(LADO, LADO, {
      fit: "cover",
      position: "centre",
    });
  }

  if (await costadosBlancos(entrada)) {
    return sharp(entrada, { failOn: "none" }).resize(LADO, LADO, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255 },
    });
  }

  const [fondo, frente] = await Promise.all([
    sharp(entrada, { failOn: "none" })
      .resize(LADO, LADO, { fit: "cover", position: "centre" })
      .blur(40)
      .modulate({ brightness: 0.92 })
      .toBuffer(),
    sharp(entrada, { failOn: "none" })
      .resize(LADO, LADO, { fit: "inside" })
      .toBuffer(),
  ]);
  return sharp(fondo).composite([{ input: frente, gravity: "centre" }]);
}

/**
 * Procesa una foto de producto: la deja cuadrada, bien expuesta y —si se puede—
 * con el fondo blanco.
 *
 * No lanza si algo del pipeline no aplica: devuelve la foto con los ajustes que
 * sí se pudieron hacer, e informa cuáles fueron.
 */
export async function procesarFotoProducto(
  entrada: Buffer,
): Promise<FotoProcesada> {
  const original = sharp(entrada, { failOn: "none" });
  const meta = await original.metadata();

  // `rotate()` sin argumentos aplica la orientación del EXIF. Sin esto, las
  // fotos verticales de celular entran acostadas.
  const rotacion = Boolean(meta.orientation && meta.orientation !== 1);

  // El orden importa y no es intercambiable: el fondo se detecta muestreando
  // los bordes, así que hay que blanquearlo ANTES de encuadrar en cuadrado. Si
  // se rellena primero, los bordes que se muestrean son el propio relleno
  // blanco y la detección nunca encuentra la mesa.
  // El marco se saca antes que nada: si quedara, el blanqueo lo tomaría por
  // fondo y la exposición se mediría con él.
  const sinMarco = await quitarMarco(
    await original
      .rotate()
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .toBuffer(),
  );
  let cadena = sharp(sinMarco, { failOn: "none" });

  const ganancia = await gananciaDeExposicion(cadena);
  const exposicion = ganancia > 1;
  if (exposicion) {
    // `linear(ganancia, 0)` multiplica los tres canales por igual: aclara sin
    // correr el tono. Sin retoque de saturación: sumado al aclarado empujaba
    // los terracota a naranja.
    cadena = cadena.linear(ganancia, 0);
  }

  // Un poco de nitidez: compensa la falta de foco de un celular.
  cadena = cadena.sharpen({ sigma: 0.8 });

  const conFondo = await blanquearFondo(cadena);
  const fondoBlanco = conFondo !== null;

  // Recién ahora el encuadre cuadrado. Con el fondo blanqueado, el relleno
  // blanco se continúa sin costura; si no, `cuadrarSinFranjas` evita las
  // franjas blancas a los costados.
  const contenido = await (
    conFondo
      ? sharp(conFondo).resize(LADO, LADO, {
          fit: "contain",
          background: { r: 255, g: 255, b: 255 },
        })
      : await cuadrarSinFranjas(await cadena.toBuffer())
  )
    .webp({ quality: CALIDAD })
    .toBuffer();

  return { contenido, ajustes: { rotacion, exposicion, fondoBlanco } };
}

/**
 * Encuadra la foto sin retocarla: rotación EXIF, cuadrado sobre blanco y WebP.
 *
 * Es la opción "dejá mi foto como está" del selector. No es exactamente el
 * original —el catálogo necesita cuadrado y WebP para que la grilla funcione—
 * pero no toca el fondo, ni la exposición, ni la nitidez. Existe porque el
 * blanqueo de fondo es conservador pero no infalible, y el feriante tiene que
 * poder decir "no me lo toques".
 */
export async function encuadrarSinRetocar(entrada: Buffer): Promise<Buffer> {
  const rotada = await sharp(entrada, { failOn: "none" })
    .rotate()
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .toBuffer();
  // Sin marco y sin franjas blancas: el modelo las copiaba tal cual y la foto
  // mejorada salía con dos bandas blancas a los costados.
  return (await cuadrarSinFranjas(await quitarMarco(rotada)))
    .webp({ quality: CALIDAD })
    .toBuffer();
}

/**
 * Lleva al cuadrado del catálogo la imagen que devuelve el modelo de IA.
 *
 * **El modelo devuelve la proporción de lo que recibe**, no el 1:1 que le pide el
 * prompt: con un frasco horizontal devolvió 1152x896 y con un poncho vertical
 * 864x1184. Por eso quien llama tiene que mandarle la foto **ya encuadrada en
 * cuadrado**: así lo que vuelve también es cuadrado —medido: 1200x1200 a la
 * entrada devolvió 1024x1024— y este `cover` termina siendo un puro escalado.
 *
 * Que reciba un cuadrado no es un detalle de prolijidad, es el arreglo de un bug
 * real. Antes se le mandaba la foto cruda y el `cover` recortaba al centro. Con
 * una salida vertical de 864x1184 eso se llevaba 160 px arriba y 160 abajo, el
 * 13,5 % de cada lado, y en un poncho colgado arriba están la percha y el
 * capucho: el feriante veía su producto cortado.
 *
 * El comentario que estaba acá justificaba el recorte diciendo que sólo se
 * llevaba adorno de los costados. Eso vale para una salida horizontal, no para
 * una vertical, donde recorta arriba y abajo. Rellenar en lugar de recortar
 * tampoco servía: se probaron tres formas —color promediado del borde, fondo
 * propio desenfocado con borde duro, y con borde difuminado— y las tres dejaban
 * barras o costuras visibles, porque el fondo que compone el modelo es un
 * degradé. La salida es cuadrada de origen, así que el problema desaparece.
 *
 * Se deja el `cover` para absorber una desviación chica de proporción; si algún
 * día el modelo devolviera algo muy distinto del cuadrado, volvería a recortar.
 *
 * Las otras dos diferencias con `procesarFotoProducto` son deliberadas: no
 * blanquea el fondo (la escena es intencional, inundarla se la comería) y no
 * toca la exposición (ya viene iluminada como estudio).
 */
export async function normalizarSalidaIA(entrada: Buffer): Promise<Buffer> {
  // Si a pesar del prompt el modelo dejó un marco liso, se saca acá; el `cover`
  // de abajo recorta lo poco que eso le quite al cuadrado.
  return sharp(await quitarMarco(entrada), { failOn: "none" })
    .resize(LADO, LADO, { fit: "cover", position: "centre" })
    .webp({ quality: CALIDAD })
    .toBuffer();
}

// ---------------------------------------------------------------------------
// Insignia municipal
// ---------------------------------------------------------------------------

/** Lado de la insignia, como fracción del lado de la imagen. */
const INSIGNIA_LADO = 0.1;

/** Margen entre la insignia y el borde, como fracción del lado. */
const INSIGNIA_MARGEN = 0.035;

/** Región que se mide para decidir qué esquina está más despejada. */
const INSIGNIA_SONDEO = 0.22;

export type EsquinaInsignia =
  | "arriba-izquierda"
  | "arriba-derecha"
  | "abajo-izquierda"
  | "abajo-derecha";

/**
 * El logo se lee del disco una sola vez por proceso.
 *
 * `public/` no está garantizado en el sistema de archivos de una función
 * serverless, así que `next.config.ts` lo declara en `outputFileTracingIncludes`
 * para que viaje con el bundle.
 */
let logoCache: Promise<Buffer> | null = null;

function leerLogo(): Promise<Buffer> {
  logoCache ??= readFile(path.join(process.cwd(), "public", "logo.png"));
  return logoCache;
}

/**
 * Compone la insignia municipal en la esquina más despejada.
 *
 * "Más despejada" se decide midiendo: se sondea un cuadrado en cada esquina y se
 * queda con la de menor desvío estándar de luminancia. Un fondo liso tiene
 * desvío bajo; una esquina con un ovillo, un borde de sombra o una veta de
 * madera lo tiene alto. Así la insignia nunca cae encima de algo, sin necesidad
 * de que el modelo respete la instrucción de dejar las esquinas libres —que en
 * las pruebas cumplió sólo la mitad de las veces.
 */
export async function aplicarInsigniaMunicipal(
  cuadrada: Buffer,
): Promise<{ contenido: Buffer; esquina: EsquinaInsignia }> {
  const imagen = sharp(cuadrada, { failOn: "none" });
  const meta = await imagen.metadata();
  const lado = Math.min(meta.width ?? LADO, meta.height ?? LADO);

  const sondeo = Math.round(lado * INSIGNIA_SONDEO);

  const esquinas: Array<{ nombre: EsquinaInsignia; left: number; top: number }> = [
    { nombre: "arriba-izquierda", left: 0, top: 0 },
    { nombre: "arriba-derecha", left: lado - sondeo, top: 0 },
    { nombre: "abajo-izquierda", left: 0, top: lado - sondeo },
    { nombre: "abajo-derecha", left: lado - sondeo, top: lado - sondeo },
  ];

  const medidas = await Promise.all(
    esquinas.map(async (esquina) => {
      // El recorte se materializa a buffer ANTES de medirlo. `stats()` de sharp
      // opera sobre la imagen de entrada e ignora las operaciones del pipeline,
      // así que medir sobre `.extract().stats()` devuelve las estadísticas de la
      // imagen entera: las cuatro esquinas daban el mismo número y la elección
      // era siempre la primera.
      const recorte = await imagen
        .clone()
        .extract({
          left: esquina.left,
          top: esquina.top,
          width: sondeo,
          height: sondeo,
        })
        .toBuffer();

      const { channels } = await sharp(recorte).stats();

      // Promedio del desvío de los tres canales: cuánto "pasa" en esa esquina.
      const desvios = channels.slice(0, 3).map((c) => c.stdev);
      return {
        esquina,
        ruido: desvios.reduce((a, b) => a + b, 0) / desvios.length,
      };
    }),
  );

  const elegida = medidas.reduce((mejor, actual) =>
    actual.ruido < mejor.ruido ? actual : mejor,
  );

  const tamanio = Math.round(lado * INSIGNIA_LADO);
  const margen = Math.round(lado * INSIGNIA_MARGEN);

  const logo = await sharp(await leerLogo())
    .resize(tamanio, tamanio, { fit: "inside" })
    .toBuffer();

  const esAbajo = elegida.esquina.nombre.startsWith("abajo");
  const esDerecha = elegida.esquina.nombre.endsWith("derecha");

  const contenido = await imagen
    .composite([
      {
        input: logo,
        left: esDerecha ? lado - tamanio - margen : margen,
        top: esAbajo ? lado - tamanio - margen : margen,
      },
    ])
    .webp({ quality: CALIDAD })
    .toBuffer();

  return { contenido, esquina: elegida.esquina.nombre };
}

/** Texto para contarle al feriante qué se le hizo a la foto. */
export function describirAjustes(ajustes: FotoProcesada["ajustes"]): string[] {
  const partes: string[] = ["Encuadrada en cuadrado sobre fondo blanco"];
  if (ajustes.rotacion) partes.push("orientación corregida");
  if (ajustes.exposicion) partes.push("iluminación levantada");
  if (ajustes.fondoBlanco) partes.push("fondo blanqueado");
  return partes;
}

// ---------------------------------------------------------------------------
// Imágenes de vidriera: portadas, logos y fotos de feria
// ---------------------------------------------------------------------------

/**
 * Lado máximo de una portada o la foto de una feria.
 *
 * 1600 porque son las únicas que se muestran a ancho completo, en el encabezado
 * del stand y de la feria. Más que eso no se ve en ninguna pantalla y sólo sirve
 * para que el vecino descargue píxeles que nadie mira.
 */
export const LADO_PORTADA = 1600;

/**
 * Lado máximo de un logo.
 *
 * Se muestra a 128 px en el panel y más chico todavía en las tarjetas del
 * directorio, así que 512 ya da de sobra para una pantalla retina.
 */
export const LADO_LOGO = 512;

/**
 * Deja una imagen de vidriera en WebP y con un tamaño razonable.
 *
 * Estas imágenes —portada, logo, foto de feria— se subían **tal cual venían**,
 * sin pasar por `sharp`: sólo las fotos de producto se procesaban. Medido en el
 * bucket: el promedio de `vendedores` era 169 KB contra 37 KB de `productos`, y
 * había un PNG de 2,9 MB que bajaba entero a cada visita del stand.
 *
 * A diferencia de `procesarFotoProducto`, acá no se retoca nada: no se levanta
 * la exposición ni se blanquea el fondo. Una portada es una escena y un logo es
 * una marca; meterles mano sería estropearlos. Lo único que se hace es:
 *
 * - `rotate()`, que aplica la orientación del EXIF. Sin esto una foto vertical
 *   de celular se publica acostada.
 * - `inside` con `withoutEnlargement`, que **no recorta**: topea el lado mayor y
 *   respeta la proporción. Una imagen que ya es chica sale igual que entró.
 * - WebP, que es donde está la mayor parte de la diferencia frente a un PNG.
 *
 * No se aplana el fondo: un logo con transparencia tiene que seguir teniéndola.
 */
export async function comprimirImagen(
  entrada: Buffer,
  ladoMaximo: number,
): Promise<Buffer> {
  return sharp(entrada, { failOn: "none" })
    .rotate()
    .resize(ladoMaximo, ladoMaximo, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: CALIDAD })
    .toBuffer();
}
