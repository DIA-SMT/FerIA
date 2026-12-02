/*
  Lo que el vecino elige de un producto: colores, modelos, talles, sabores
  (pedido del 2/12/2026).

  Lo pidió una feriante de moños para nenas: la línea lisa viene en unos 20
  colores, y con cuatro fotos por producto no tenía cómo mostrarlos. Más fotos
  no alcanzaba —nadie pasa veinte fotos para ver si está el lila—, así que cada
  producto puede tener una lista de opciones. En la tarjeta van como botones; el
  vecino toca una y la consulta por WhatsApp sale con ella.

  Son textos y nada más: sin foto ni color propio por opción. Lo que importa es
  que la consulta llegue con la elección, y eso lo resuelve el nombre.

  Este archivo no toca la base: lo usan el formulario, la validación y las
  tarjetas.
*/

/** Cuántas opciones puede tener un producto. */
export const MAXIMO_OPCIONES = 30;

/** El largo máximo de cada una: «Hello Kitty rosa con brillos» entra. */
export const LARGO_DE_OPCION = 40;

/** Cuántas se ven en la tarjeta antes de «Ver las N». */
export const OPCIONES_A_LA_VISTA = 8;

/** Una opción limpia: sin espacios de más y cortada al largo máximo. */
function limpiar(opcion: string): string {
  return opcion.replace(/\s+/g, " ").trim().slice(0, LARGO_DE_OPCION).trim();
}

/**
 * Suma a la lista lo que escribió el feriante. Acepta varias de una vez,
 * separadas por coma o en renglones («Rosa, Fucsia, Lila»), que es como las
 * tiene anotadas. Las repetidas no se suman (sin importar mayúsculas), y la
 * lista no pasa del máximo.
 */
export function sumarOpciones(actuales: string[], escrito: string): string[] {
  const lista = [...actuales];
  const vistas = new Set(lista.map((opcion) => opcion.toLocaleLowerCase("es")));
  for (const parte of escrito.split(/[,\n]/)) {
    const opcion = limpiar(parte);
    const clave = opcion.toLocaleLowerCase("es");
    if (!opcion || vistas.has(clave)) continue;
    if (lista.length >= MAXIMO_OPCIONES) break;
    lista.push(opcion);
    vistas.add(clave);
  }
  return lista;
}

/**
 * Las opciones como llegan del formulario: un renglón cada una. Se vuelven a
 * limpiar del lado del servidor, porque el campo lo puede mandar cualquiera.
 * No corta en el máximo: eso lo avisa la validación.
 */
export function leerOpciones(campo: string): string[] {
  const lista: string[] = [];
  const vistas = new Set<string>();
  for (const renglon of campo.split("\n")) {
    const opcion = limpiar(renglon);
    const clave = opcion.toLocaleLowerCase("es");
    if (!opcion || vistas.has(clave)) continue;
    lista.push(opcion);
    vistas.add(clave);
  }
  return lista;
}

/** Cómo se nombra el producto con la opción elegida: «Moño liso (Lila)». */
export function conOpcion(nombre: string, opcion: string | null): string {
  return opcion ? `${nombre} (${opcion})` : nombre;
}
