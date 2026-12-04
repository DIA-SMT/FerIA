/**
 * «Tu lista»: los productos que el vecino junta de un feriante para
 * consultarlos todos juntos por WhatsApp (pedido del 4/12/2026).
 *
 * No es un carrito de compras ni un pedido: la plataforma no publica precios
 * (salvo la carta de algunos gastronómicos) ni toma pedidos (ver
 * `src/lib/marketplace.ts`), así que la lista termina en
 * el mismo lugar que el botón «Consultar» de cada producto —un WhatsApp al
 * feriante—, sólo que con varios productos en un mensaje. El carrito de
 * pedidos (`src/components/carrito/`) es otra cosa y sigue apagado.
 *
 * Hay una lista por feriante: cada consulta va a una persona distinta.
 *
 * Vive en el navegador de quien la arma y en ningún otro lado. Se borra sola
 * cuando pasan `VIGENCIA_MS` sin tocarla: el que se va del stand y vuelve al
 * rato la encuentra; el que vuelve al día siguiente no se topa con una lista
 * vieja que ya no recuerda.
 *
 * Acá está sólo la parte que no depende de React ni del navegador, para
 * poder probarla.
 */

/** Dos horas desde el último cambio, de cada lista por separado. */
export const VIGENCIA_MS = 2 * 60 * 60 * 1000;

/** Unidades de un mismo producto: las mismas que admite un pedido. */
export const MAXIMO_POR_LINEA = 99;

/**
 * Productos distintos por feriante. Más que esto ya no es una consulta, y el
 * mensaje de WhatsApp se haría larguísimo.
 */
export const MAXIMO_DE_LINEAS = 40;

/**
 * Productos que se revisan de una vez contra el servidor (ver
 * `revisarLista`, en `src/actions/lista.ts`): cinco feriantes con la lista
 * llena. Con más no se revisa y la lista queda como está.
 */
export const MAXIMO_A_REVISAR = 200;

export interface LineaDeLista {
  productoId: string;
  nombre: string;
  /** Lo que eligió de las variantes, ya en texto: «Talle M, Color Negro». */
  eleccion: string | null;
  cantidad: number;
  /** La ruta de la primera foto, tal como está guardada. */
  imagen: string | null;
  /** Sólo si el precio se ve en el stand (ver `EstadoMarketplace`). */
  precio: number | null;
  /** `false` si al revisarla el feriante lo marcó sin stock. */
  disponible: boolean;
}

export interface ListaDeStand {
  slug: string;
  emprendimiento: string;
  whatsapp: string;
  lineas: LineaDeLista[];
  /** Cuándo se tocó por última vez, en milisegundos. */
  actualizada: number;
  /** Cuándo se tocó «Consultar todo» por última vez, si ya se tocó. */
  consultadaEn: number | null;
}

/** Por slug del stand. */
export type Listas = Record<string, ListaDeStand>;

export interface StandDeLaLista {
  slug: string;
  emprendimiento: string;
  whatsapp: string;
}

export type LineaNueva = Omit<LineaDeLista, "cantidad" | "disponible">;

/** Una misma línea es el mismo producto con la misma elección. */
export function mismaLinea(
  linea: Pick<LineaDeLista, "productoId" | "eleccion">,
  otra: Pick<LineaDeLista, "productoId" | "eleccion">,
): boolean {
  return (
    linea.productoId === otra.productoId && linea.eleccion === otra.eleccion
  );
}

export function vencida(lista: ListaDeStand, ahora: number): boolean {
  return ahora - lista.actualizada >= VIGENCIA_MS;
}

/** Las que siguen vigentes. Devuelve el mismo objeto si no venció ninguna. */
export function sinVencidas(listas: Listas, ahora: number): Listas {
  const vigentes = Object.entries(listas).filter(
    ([, lista]) => !vencida(lista, ahora),
  );
  if (vigentes.length === Object.keys(listas).length) return listas;
  return Object.fromEntries(vigentes);
}

/**
 * Lo guardado en el navegador, validado campo por campo: lo pudo escribir una
 * versión vieja del sitio o cualquiera que abra las herramientas del
 * navegador. Lo que no cierra se descarta, y las listas vencidas también.
 */
export function leerListas(crudo: unknown, ahora: number): Listas {
  if (crudo === null || typeof crudo !== "object" || Array.isArray(crudo)) {
    return {};
  }
  const listas: Listas = {};
  for (const [slug, valor] of Object.entries(crudo)) {
    const lista = comoLista(slug, valor);
    if (lista && !vencida(lista, ahora)) listas[slug] = lista;
  }
  return listas;
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.length > 0 ? valor : null;
}

function comoLista(slug: string, valor: unknown): ListaDeStand | null {
  if (valor === null || typeof valor !== "object") return null;
  const objeto = valor as Record<string, unknown>;

  const emprendimiento = texto(objeto.emprendimiento);
  const whatsapp = texto(objeto.whatsapp);
  const actualizada = objeto.actualizada;
  if (!emprendimiento || !whatsapp) return null;
  if (typeof actualizada !== "number" || !Number.isFinite(actualizada)) {
    return null;
  }
  if (!Array.isArray(objeto.lineas)) return null;

  const lineas: LineaDeLista[] = [];
  for (const crudo of objeto.lineas) {
    const linea = comoLinea(crudo);
    if (!linea || lineas.some((otra) => mismaLinea(otra, linea))) continue;
    lineas.push(linea);
    if (lineas.length === MAXIMO_DE_LINEAS) break;
  }
  if (lineas.length === 0) return null;

  const consultadaEn =
    typeof objeto.consultadaEn === "number" &&
    Number.isFinite(objeto.consultadaEn)
      ? objeto.consultadaEn
      : null;

  return {
    slug,
    emprendimiento,
    whatsapp,
    lineas,
    actualizada,
    consultadaEn,
  };
}

function comoLinea(crudo: unknown): LineaDeLista | null {
  if (crudo === null || typeof crudo !== "object") return null;
  const objeto = crudo as Record<string, unknown>;

  const productoId = texto(objeto.productoId);
  const nombre = texto(objeto.nombre);
  const cantidad = objeto.cantidad;
  if (!productoId || !nombre) return null;
  if (typeof cantidad !== "number" || !Number.isInteger(cantidad)) return null;
  if (cantidad < 1) return null;

  const precio =
    typeof objeto.precio === "number" && Number.isFinite(objeto.precio)
      ? objeto.precio
      : null;

  return {
    productoId,
    nombre,
    eleccion: texto(objeto.eleccion),
    cantidad: Math.min(cantidad, MAXIMO_POR_LINEA),
    imagen: texto(objeto.imagen),
    precio,
    disponible: objeto.disponible !== false,
  };
}

/**
 * Suma una unidad de `linea` a la lista de `stand`. Si ya estaba, con la
 * misma elección, suma a esa línea. `null` si la lista ya tiene
 * `MAXIMO_DE_LINEAS` productos distintos y éste sería uno más.
 */
export function agregar(
  listas: Listas,
  stand: StandDeLaLista,
  linea: LineaNueva,
  ahora: number,
): Listas | null {
  const actual = listas[stand.slug];
  const lineas = actual ? [...actual.lineas] : [];
  const indice = lineas.findIndex((otra) => mismaLinea(otra, linea));

  if (indice >= 0) {
    const existente = lineas[indice]!;
    lineas[indice] = {
      ...existente,
      // Lo que trae la página es más nuevo que lo guardado.
      nombre: linea.nombre,
      imagen: linea.imagen,
      precio: linea.precio,
      disponible: true,
      cantidad: Math.min(existente.cantidad + 1, MAXIMO_POR_LINEA),
    };
  } else {
    if (lineas.length >= MAXIMO_DE_LINEAS) return null;
    lineas.push({ ...linea, cantidad: 1, disponible: true });
  }

  return {
    ...listas,
    [stand.slug]: {
      slug: stand.slug,
      emprendimiento: stand.emprendimiento,
      whatsapp: stand.whatsapp,
      lineas,
      actualizada: ahora,
      // Si ya la había consultado, lo nuevo todavía no se consultó.
      consultadaEn: null,
    },
  };
}

/** Cambia las unidades de una línea; con menos de una, la saca. */
export function cambiarCantidad(
  listas: Listas,
  slug: string,
  linea: Pick<LineaDeLista, "productoId" | "eleccion">,
  cantidad: number,
  ahora: number,
): Listas {
  if (cantidad < 1) return quitar(listas, slug, linea, ahora);
  const actual = listas[slug];
  if (!actual) return listas;
  return {
    ...listas,
    [slug]: {
      ...actual,
      lineas: actual.lineas.map((otra) =>
        mismaLinea(otra, linea)
          ? { ...otra, cantidad: Math.min(cantidad, MAXIMO_POR_LINEA) }
          : otra,
      ),
      actualizada: ahora,
      consultadaEn: null,
    },
  };
}

/** Saca una línea y, si era la última, la lista entera de ese feriante. */
export function quitar(
  listas: Listas,
  slug: string,
  linea: Pick<LineaDeLista, "productoId" | "eleccion">,
  ahora: number,
): Listas {
  const actual = listas[slug];
  if (!actual) return listas;
  const lineas = actual.lineas.filter((otra) => !mismaLinea(otra, linea));
  if (lineas.length === 0) return vaciar(listas, slug);
  return {
    ...listas,
    [slug]: { ...actual, lineas, actualizada: ahora, consultadaEn: null },
  };
}

export function vaciar(listas: Listas, slug: string): Listas {
  if (!(slug in listas)) return listas;
  const { [slug]: _vaciada, ...resto } = listas;
  return resto;
}

/** Anota que la consultó. Cuenta como tocarla: le da dos horas más. */
export function marcarConsultada(
  listas: Listas,
  slug: string,
  ahora: number,
): Listas {
  const actual = listas[slug];
  if (!actual) return listas;
  return {
    ...listas,
    [slug]: { ...actual, actualizada: ahora, consultadaEn: ahora },
  };
}

/** Unidades en todas las listas juntas: es el número del ícono. */
export function unidadesTotales(listas: Listas): number {
  return Object.values(listas).reduce(
    (suma, lista) =>
      suma +
      lista.lineas.reduce((parcial, linea) => parcial + linea.cantidad, 0),
    0,
  );
}

/**
 * El total, sólo si se sabe: con un solo producto sin precio a la vista, o
 * sin stock, no hay total que mostrar.
 */
export function totalDeLaLista(lista: ListaDeStand): number | null {
  let total = 0;
  for (const linea of lista.lineas) {
    if (linea.precio === null || !linea.disponible) return null;
    total += linea.precio * linea.cantidad;
  }
  return total;
}

/** Las líneas que van en el mensaje: las que siguen disponibles. */
export function lineasParaConsultar(lista: ListaDeStand): LineaDeLista[] {
  return lista.lineas.filter((linea) => linea.disponible);
}

/** Lo que dice el servidor de cada producto al revisar la lista. */
export interface ProductoRevisado {
  id: string;
  nombre: string;
  imagen: string | null;
  precio: number | null;
  disponible: boolean;
  stand: StandDeLaLista;
}

/** Los productos de todas las listas, sin repetir: lo que se manda a revisar. */
export function productosDeLasListas(listas: Listas): string[] {
  return [
    ...new Set(
      Object.values(listas).flatMap((lista) =>
        lista.lineas.map((linea) => linea.productoId),
      ),
    ),
  ];
}

/**
 * Pone al día la lista con lo que dice el servidor: nombres, fotos, precios,
 * stock y el WhatsApp de cada feriante. Lo que se mandó a revisar y ya no
 * está publicado se va, y se devuelve el nombre de cada cosa que se fue para
 * avisarlo. Lo que no se mandó —lo sumó otra pestaña mientras tanto— queda
 * como estaba.
 *
 * No toca `actualizada`: revisar no es usarla, y no tiene que alargarle la
 * vida a una lista que nadie está mirando.
 */
export function conRevision(
  listas: Listas,
  enviados: readonly string[],
  revisados: readonly ProductoRevisado[],
): { listas: Listas; quitados: string[] } {
  const porId = new Map(revisados.map((producto) => [producto.id, producto]));
  const consultados = new Set(enviados);
  const quitados: string[] = [];
  const salida: Listas = {};

  for (const [slug, lista] of Object.entries(listas)) {
    const lineas: LineaDeLista[] = [];
    let stand: StandDeLaLista | null = null;
    for (const linea of lista.lineas) {
      if (!consultados.has(linea.productoId)) {
        lineas.push(linea);
        continue;
      }
      const producto = porId.get(linea.productoId);
      // Un producto que pasó a otro stand no puede pasar, pero si pasara no
      // va en la consulta a éste.
      if (!producto || producto.stand.slug !== slug) {
        quitados.push(linea.nombre);
        continue;
      }
      stand = producto.stand;
      lineas.push({
        ...linea,
        nombre: producto.nombre,
        imagen: producto.imagen,
        precio: producto.precio,
        disponible: producto.disponible,
      });
    }
    if (lineas.length === 0) continue;
    salida[slug] = {
      ...lista,
      emprendimiento: stand?.emprendimiento ?? lista.emprendimiento,
      whatsapp: stand?.whatsapp ?? lista.whatsapp,
      lineas,
    };
  }

  return { listas: salida, quitados };
}
