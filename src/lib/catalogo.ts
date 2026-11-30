import type { Prisma, TipoDeOferta } from "@prisma/client";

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

  Este archivo no toca la base: lo usan también los componentes del navegador.
*/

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
}): ValoresDelItem {
  return {
    tipo: [item.tipo],
    disponibilidad: item.hayUnidades ? ["disponible"] : [],
  };
}

/** Lo que filtra el feriante en «Mi stand». */
export function valoresDelDueno(item: {
  tipo: TipoDeOferta;
  borrador: boolean;
  publicado: boolean;
  disponible: boolean;
  revision: "PENDIENTE" | "RECHAZADO" | null;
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
  return { tipo: [item.tipo], estado };
}
