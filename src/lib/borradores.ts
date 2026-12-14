import { ZONA } from "@/lib/format";
import { rutaEsDelVendedor } from "@/lib/fotos-producto";

/*
  Los borradores de productos (pedido de la Dirección, 26/11/2026).

  Un producto en borrador lo ve sólo el feriante mientras lo arma: no está
  publicado ni le llega a la Dirección. Así puede subir varias fotos de una
  vez —cada una se vuelve un producto—, ponerles nombre y descripción después,
  ver cómo quedan en su stand y mandar a revisión sólo lo terminado.

  Se guarda solo: en el alta, apenas sube la primera foto o escribe el nombre.
  Si pasa 7 días sin cambios, se borra con sus fotos (`poda-de-borradores.ts`).

  Este archivo no toca la base: lo usan también las pantallas.
*/

/** Días sin cambios después de los cuales un borrador se borra solo. */
export const DIAS_DE_BORRADOR = 7;

/** Cuántos borradores puede tener un feriante a la vez. */
export const MAXIMO_BORRADORES = 30;

/**
 * El parámetro con el que el alta (`/mi-stand/productos/nuevo`) recuerda el
 * borrador que se está armando: si recarga, sigue con ése.
 */
export const PARAMETRO_BORRADOR = "borrador";

/**
 * Las fotos de un producto, en el alta, la edición y los borradores. Eran 4;
 * pasaron a 10 a pedido de una feriante con colecciones de 7 u 8 modelos
 * (2/12/2026). Para elegir entre muchos colores están las variantes (ver
 * `src/lib/variantes-del-producto.ts`).
 */
export const MAXIMO_FOTOS = 10;

const UN_DIA = 24 * 60 * 60 * 1000;

/** El largo máximo del nombre de un producto. */
const LARGO_DEL_NOMBRE = 140;

/**
 * Los nombres que pone el teléfono, la cámara o la aplicación y no dicen qué
 * es: «IMG 20261130 WA0012», «WhatsApp Image…», «Captura de pantalla…»,
 * «image (3)». Se mira ya limpio, con espacios. «Foto» o «imagen» solas no
 * dicen nada, pero «Imagen de la Virgen tallada» puede ser el producto.
 */
const NOMBRE_AUTOMATICO =
  /^(?:(?:img|dsc[nf]?|dcim|pxl|mvimg|vid|wa|cam)\s?\d|(?:whatsapp|screenshot|captura de pantalla|received|signal|snapchat|picsart|untitled|sin t[ií]tulo)(?:\s|$)|(?:photo|foto|image|imagen|descarga|download)$)/i;

/**
 * El nombre del archivo de una foto, como nombre del producto para empezar
 * (pedido del 2/12/2026): quien guardó «cafe-con-leche.jpg» no tiene que
 * volver a escribirlo, y lo puede cambiar. Vacío si el nombre es de los que
 * pone el teléfono o tiene más números que letras.
 */
export function nombreDelArchivo(archivo: string): string {
  const limpio = archivo
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_.+-]+/g, " ")
    // «(1)», «copia»: las copias del mismo archivo.
    .replace(/\s*\(\d+\)$/, "")
    .replace(/\s+(?:copia|copy)(?:\s+\d+)?$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  const letras = limpio.match(/\p{L}/gu)?.length ?? 0;
  const numeros = limpio.match(/\d/g)?.length ?? 0;
  if (letras < 2 || numeros > letras || NOMBRE_AUTOMATICO.test(limpio)) {
    return "";
  }
  // Un identificador sin espacios («3f9a8c7e1b2d…»): tampoco dice nada.
  if (!limpio.includes(" ") && limpio.length > 15 && numeros >= 4) return "";

  // TODO EN MAYÚSCULAS pasa a «Todo en mayúsculas»; lo demás queda como lo
  // escribió, con la primera en mayúscula.
  const base = limpio === limpio.toUpperCase() ? limpio.toLowerCase() : limpio;
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(
    0,
    LARGO_DEL_NOMBRE,
  );
}

/**
 * Para mandarlo a revisión necesita el nombre y al menos una foto; lo demás es
 * opcional. La foto se exige desde el 14/12/2026: se publicaban productos con
 * sólo el nombre, que en el catálogo se ven como una tarjeta vacía.
 */
export function borradorCompleto(nombre: string, fotos: number): boolean {
  return nombre.trim().length >= 2 && fotos > 0;
}

/** El aviso para el producto que no se puede mandar sin foto. */
export const FALTA_LA_FOTO =
  "Agregá al menos una foto del producto para mandarlo a revisión.";

/** El momento en que se borra un borrador que no se vuelva a tocar. */
export function seBorraEl(actualizadoEn: Date): Date {
  return new Date(actualizadoEn.getTime() + DIAS_DE_BORRADOR * UN_DIA);
}

/** «el jueves 3 de diciembre», en la hora de Tucumán. */
export function cuandoSeBorra(actualizadoEn: Date): string {
  const fecha = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: ZONA,
  }).format(seBorraEl(actualizadoEn));
  return `el ${fecha.replace(",", "")}`;
}

/**
 * Las fotos con que queda el producto: las que ya tenía y el feriante dejó, y
 * las nuevas que eligió.
 *
 * Las rutas vienen del navegador, así que no se creen: las que ya tenía tienen
 * que estar de verdad en el producto, y las nuevas, en la carpeta del
 * feriante. Sin eso podría colgarse la foto de otro, o hacérnosla borrar.
 */
export function fotosDelProducto({
  enElProducto,
  conservadas,
  nuevas,
  vendedorId,
}: {
  enElProducto: string[];
  conservadas: string[];
  nuevas: string[];
  vendedorId: string;
}): string[] {
  const quedan = conservadas.filter((ruta) => enElProducto.includes(ruta));
  const agregadas = nuevas.filter(
    (ruta) => rutaEsDelVendedor(ruta, vendedorId) && !quedan.includes(ruta),
  );
  return [...new Set([...quedan, ...agregadas])].slice(0, MAXIMO_FOTOS);
}

/**
 * Las fotos que hay que borrar del disco después de guardar: las que tenía el
 * producto y ya no, y las variantes que el feriante descartó. Nunca una que
 * siga en uso, ni una que no sea de su carpeta.
 */
export function fotosQueSobran({
  antes,
  descartadas,
  ahora,
  vendedorId,
}: {
  antes: string[];
  descartadas: string[];
  ahora: string[];
  vendedorId: string;
}): string[] {
  return [
    ...new Set([
      ...antes,
      ...descartadas.filter((ruta) => rutaEsDelVendedor(ruta, vendedorId)),
    ]),
  ].filter((ruta) => !ahora.includes(ruta));
}
