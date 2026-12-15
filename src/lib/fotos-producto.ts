/**
 * Tipos y rutas de las variantes de una foto de producto.
 *
 * Está separado de `@/actions/fotos-producto` porque ese módulo es `"use server"`
 * y sólo puede exportar funciones async: los tipos, la constante y los dos
 * helpers de ruta viven acá. Los usan tanto la acción que genera las variantes
 * como la que guarda el producto.
 */

/**
 * Las versiones que se le ofrecen al feriante.
 *
 * `automatica` es el «antes» de la comparación: su foto encuadrada, con la luz
 * levantada y el fondo emparejado. No hay una variante sin retocar porque esos
 * arreglos no inventan nada —acomodan lo que ya estaba— y no ofrecerlos como
 * opción evitaba publicar fotos de celular torcidas o a contraluz. La foto sin
 * retoque sigue existiendo del lado del servidor, pero sólo como entrada de la
 * IA, que devuelve la proporción de lo que recibe.
 */
export type ClaveVariante = "automatica" | "ia";

export interface Variante {
  clave: ClaveVariante;
  titulo: string;
  /** Qué se le hizo, para mostrarlo debajo de la miniatura. */
  detalle: string;
  /** Ruta en Storage, ej. `productos/vendedores/<id>/<uuid>.webp`. */
  ruta: string;
  /** URL pública, para la miniatura. */
  url: string;
}

export interface EstadoVariantes {
  ok?: boolean;
  mensaje?: string;
  variantes?: Variante[];
  /** Error propio de la IA: las otras dos variantes siguen sirviendo. */
  errorIA?: string;
  /** Cuántas mejoras con IA le quedan hoy, si se pidió una. */
  restantesIA?: number;
  /**
   * Si Migue vio textos agregados encima de la foto (precios, @usuario, un
   * flyer), qué vio. La foto se guarda igual, pero no se mejora con IA.
   */
  fotoConTexto?: string;
}

/** La advertencia que ve el feriante cuando la foto tiene textos encima. */
export const AVISO_FOTO_CON_TEXTO =
  "Esta foto tiene textos o datos escritos encima. Para el catálogo usá una foto sólo del producto: los precios y los datos van en la descripción.";

export const ESTADO_VARIANTES_INICIAL: EstadoVariantes = {};

/**
 * Cuántas fotos puede mejorar con IA cada feriante por día (el de Tucumán):
 * cada una es una llamada paga al modelo de imagen (~US$ 0,04). Sólo cuentan
 * las que salieron bien. Era 15 y se bajó a 5 el 25/11/2026: las fotos son
 * más de la mitad del gasto de IA, y con 15 un feriante podía gastar hasta
 * US$ 18 por mes sólo en esto.
 *
 * Se subió a 10 el 3/12/2026: con 5, quien cargaba el catálogo de una vez se
 * quedaba a mitad de camino. En las dos semanas anteriores hubo 32 mejoras
 * entre 11 feriantes (unos US$ 1,30), y 3 llegaron al tope. El techo por
 * feriante queda en US$ 0,40 por día; el uso real es una tanda al cargar el
 * catálogo y después alguna suelta.
 *
 * El 15/12/2026 se pidió sacar el límite. Queda un techo alto sólo contra un
 * uso desbocado (un script, un botón trabado); en el uso normal no se ve.
 */
export const FOTOS_IA_POR_DIA = 200;

/**
 * Carpeta donde van las fotos de un feriante.
 *
 * Prefijar con el id no es cosmético: las rutas de las variantes viajan al
 * cliente y vuelven en el formulario, así que al guardar hay que verificar que
 * cada ruta recibida esté dentro de la carpeta de quien la manda. Sin eso, un
 * feriante podría mandar la ruta de la foto de otro y hacérnosla borrar.
 */
export function carpetaDelVendedor(vendedorId: string): string {
  return `vendedores/${vendedorId}`;
}

/**
 * ¿Esta ruta pertenece a la carpeta de este feriante?
 *
 * Mirar el comienzo no alcanza: el almacenamiento en disco resuelve los `..`,
 * y `productos/vendedores/<mío>/../<otro>/foto.webp` empieza como una ruta
 * propia pero abre —o borra— la foto de otro. Por eso, además, cada tramo
 * después de la carpeta tiene que ser un nombre común: ni vacío, ni `.`, ni
 * `..`, ni con barras invertidas, que en Windows también separan carpetas.
 */
export function rutaEsDelVendedor(ruta: string, vendedorId: string): boolean {
  const carpeta = `productos/${carpetaDelVendedor(vendedorId)}/`;
  if (typeof ruta !== "string" || !vendedorId || !ruta.startsWith(carpeta)) {
    return false;
  }
  return ruta
    .slice(carpeta.length)
    .split("/")
    .every(
      (tramo) =>
        tramo !== "" && tramo !== "." && tramo !== ".." && !tramo.includes("\\"),
    );
}
