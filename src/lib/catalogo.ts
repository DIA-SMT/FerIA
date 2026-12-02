import type { Prisma, Rubro, TipoDeOferta } from "@prisma/client";

/*
  El catálogo de un feriante: en qué orden se ve y cómo se filtra.

  El orden lo elige el feriante en «Ordenar catálogo» (`Producto.orden`) y es
  el mismo en «Mi stand» y en la vidriera pública, para que lo que ve él sea lo
  que ve el vecino. Lo único que se impone encima es que lo que no está
  disponible va al final: un vecino no tiene por qué recorrer lo agotado para
  llegar a lo que hay.

  Los filtros son de pantalla: no cambian la dirección ni vuelven a pedir la
  página. Si cambiaran la dirección, cada toque contaría como otra vez que se
  abrió la vidriera (ver `src/lib/visitas.ts`).

  Los gastronómicos no tienen catálogo sino carta (pedido del 30/11/2026): la
  misma lista de cosas, pero en filas como un menú, agrupadas por sección
  («Entradas», «Bebidas»…) y con precio si el emprendedor lo eligió. Las
  secciones van en el orden de su primer plato, así que ordenar la carta
  ordena también las secciones.

  Este archivo no toca la base: lo usan también los componentes del navegador.
*/

/** Si el emprendimiento muestra carta en vez de catálogo. */
export function esCarta(rubro: Rubro): boolean {
  return rubro === "GASTRONOMIA";
}

/** Las que se ofrecen al cargar un plato. Se puede escribir otra. */
export const SECCIONES_SUGERIDAS = [
  "Entradas",
  "Platos principales",
  "Minutas",
  "Pastas",
  "Pizzas",
  "Empanadas",
  "Sándwiches",
  "Postres",
  "Bebidas",
  "Promos",
] as const;

/** Donde van los platos sin sección, cuando otros sí la tienen. */
export const SIN_SECCION = "Otros";

/** Para comparar secciones: «bebidas » y «Bebidas» son la misma. */
export function claveDeSeccion(seccion: string | null | undefined): string {
  return (
    (seccion ?? "").trim().toLocaleLowerCase("es") || SIN_SECCION.toLowerCase()
  );
}

/**
 * Agrupa la carta por sección, respetando el orden en que llegan los platos:
 * cada sección aparece donde aparece su primer plato. El nombre que se muestra
 * es el primero que se escribió.
 *
 * Si ningún plato tiene sección, devuelve un solo grupo sin nombre: una carta
 * chica no necesita un «Otros» arriba de todo.
 */
export function agruparPorSeccion<T extends { seccion?: string | null }>(
  items: readonly T[],
): Array<{ seccion: string | null; items: T[] }> {
  if (items.every((item) => !item.seccion?.trim())) {
    return items.length > 0 ? [{ seccion: null, items: [...items] }] : [];
  }
  const grupos = new Map<string, { seccion: string; items: T[] }>();
  for (const item of items) {
    const clave = claveDeSeccion(item.seccion);
    const grupo = grupos.get(clave);
    if (grupo) grupo.items.push(item);
    else
      grupos.set(clave, {
        seccion: item.seccion?.trim() || SIN_SECCION,
        items: [item],
      });
  }
  return [...grupos.values()];
}

/**
 * El orden en pantalla, a partir del que eligió el emprendedor: lo que no
 * hay va al final. En la carta, al final de su sección, para que un plato
 * agotado no se vaya a otra parte de la carta ni mueva las secciones.
 */
export function ordenarParaMostrar<T extends { seccion?: string | null }>(
  items: readonly T[],
  { carta, hay }: { carta: boolean; hay: (item: T) => boolean },
): T[] {
  const primeroLosQueHay = (lista: readonly T[]) => [
    ...lista.filter(hay),
    ...lista.filter((item) => !hay(item)),
  ];
  return carta
    ? agruparPorSeccion(items).flatMap((grupo) => primeroLosQueHay(grupo.items))
    : primeroLosQueHay(items);
}

/** El filtro por sección, armado con las secciones que tiene esta carta. */
export function filtroDeSecciones(
  items: ReadonlyArray<{ seccion?: string | null }>,
): GrupoDeFiltro {
  return {
    clave: "seccion",
    nombre: "Secciones de la carta",
    opciones: agruparPorSeccion(items)
      .filter((grupo) => grupo.seccion !== null)
      .map((grupo) => ({
        valor: claveDeSeccion(grupo.seccion),
        etiqueta: grupo.seccion ?? SIN_SECCION,
      })),
  };
}

/** El orden del feriante; a igual lugar, el que se cargó primero. */
export const ORDEN_DEL_CATALOGO = [
  { orden: "asc" },
  { creadoEn: "asc" },
] satisfies Prisma.ProductoOrderByWithRelationInput[];

/** Devuelve una copia de la lista con el elemento de `desde` movido a `hasta`. */
export function mover<T>(
  lista: readonly T[],
  desde: number,
  hasta: number,
): T[] {
  const copia = [...lista];
  if (desde < 0 || desde >= copia.length) return copia;
  const destino = Math.max(0, Math.min(hasta, copia.length - 1));
  const [elemento] = copia.splice(desde, 1);
  copia.splice(destino, 0, elemento as T);
  return copia;
}

/**
 * El orden que se guarda, a partir del que manda el navegador.
 *
 * Lo que llega del navegador no se cree: se queda sólo con los ids que son
 * del catálogo, una vez cada uno, y los que falten —uno que se agregó en otra
 * pestaña mientras ordenaba— van al final, en el orden en que estaban.
 */
export function ordenSaneado(
  pedido: readonly string[],
  existentes: readonly string[],
): string[] {
  const delCatalogo = new Set(existentes);
  const elegidos = new Set<string>();
  for (const id of pedido) {
    if (delCatalogo.has(id)) elegidos.add(id);
  }
  return [...elegidos, ...existentes.filter((id) => !elegidos.has(id))];
}

// ---------------------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------------------

export interface OpcionDeFiltro {
  valor: string;
  etiqueta: string;
}

export interface GrupoDeFiltro {
  clave: string;
  /** Para los lectores de pantalla: el grupo de botones se llama así. */
  nombre: string;
  opciones: OpcionDeFiltro[];
}

/** Qué valores tiene un ítem en cada grupo (puede tener varios en uno). */
export type ValoresDelItem = Readonly<Record<string, readonly string[]>>;

/** Lo elegido en cada grupo; sin clave es «todos». */
export type SeleccionDeFiltros = Readonly<Record<string, string | undefined>>;

export interface GrupoParaMostrar extends GrupoDeFiltro {
  opciones: Array<OpcionDeFiltro & { cuantos: number }>;
}

/** Si un ítem entra con lo elegido: tiene que cumplir todos los grupos. */
export function pasaElFiltro(
  valores: ValoresDelItem,
  seleccion: SeleccionDeFiltros,
): boolean {
  return Object.entries(seleccion).every(
    ([grupo, valor]) => !valor || (valores[grupo] ?? []).includes(valor),
  );
}

/**
 * Los grupos que vale la pena mostrar, con cuántos ítems tiene cada opción.
 *
 * Una opción sin ítems no se muestra, y un grupo tampoco si filtrar por él no
 * cambiaría nada: en un stand que sólo tiene productos, el botón «Productos»
 * mostraría lo mismo que ya está en pantalla.
 */
export function gruposParaMostrar(
  grupos: readonly GrupoDeFiltro[],
  items: readonly ValoresDelItem[],
): GrupoParaMostrar[] {
  return grupos
    .map((grupo) => ({
      ...grupo,
      opciones: grupo.opciones
        .map((opcion) => ({
          ...opcion,
          cuantos: items.filter((valores) =>
            (valores[grupo.clave] ?? []).includes(opcion.valor),
          ).length,
        }))
        .filter((opcion) => opcion.cuantos > 0),
    }))
    .filter((grupo) =>
      grupo.opciones.some((opcion) => opcion.cuantos < items.length),
    );
}

export const FILTRO_TIPO: GrupoDeFiltro = {
  clave: "tipo",
  nombre: "Productos o servicios",
  opciones: [
    { valor: "PRODUCTO", etiqueta: "Productos" },
    { valor: "SERVICIO", etiqueta: "Servicios" },
  ] satisfies Array<{ valor: TipoDeOferta; etiqueta: string }>,
};

export const FILTRO_DISPONIBLES: GrupoDeFiltro = {
  clave: "disponibilidad",
  nombre: "Disponibilidad",
  opciones: [{ valor: "disponible", etiqueta: "Sólo disponibles" }],
};

/** Los estados de un ítem en «Mi stand». Uno puede estar en varios a la vez. */
export const FILTRO_ESTADO: GrupoDeFiltro = {
  clave: "estado",
  nombre: "Estado",
  opciones: [
    { valor: "publicado", etiqueta: "Publicados" },
    { valor: "revision", etiqueta: "En revisión" },
    { valor: "rechazado", etiqueta: "No se aprobaron" },
    { valor: "borrador", etiqueta: "Borradores" },
    { valor: "sin-stock", etiqueta: "Sin stock" },
  ],
};

/** Lo que filtra el vecino en la vidriera. */
export function valoresPublicos(item: {
  tipo: TipoDeOferta;
  hayUnidades: boolean;
  seccion?: string | null;
}): ValoresDelItem {
  return {
    tipo: [item.tipo],
    disponibilidad: item.hayUnidades ? ["disponible"] : [],
    seccion: [claveDeSeccion(item.seccion)],
  };
}

/** Lo que filtra el feriante en «Mi stand». */
export function valoresDelDueno(item: {
  tipo: TipoDeOferta;
  borrador: boolean;
  publicado: boolean;
  disponible: boolean;
  revision: "PENDIENTE" | "RECHAZADO" | null;
  seccion?: string | null;
}): ValoresDelItem {
  const estado: string[] = [];
  if (item.borrador) {
    estado.push("borrador");
  } else {
    if (item.publicado) estado.push("publicado");
    if (item.revision === "PENDIENTE") estado.push("revision");
    if (item.revision === "RECHAZADO") estado.push("rechazado");
    if (!item.disponible) estado.push("sin-stock");
  }
  return {
    tipo: [item.tipo],
    estado,
    seccion: [claveDeSeccion(item.seccion)],
  };
}
