import type { EstadoEdicion, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { barajarConSemilla, semillaDeHoy } from "@/lib/descubri";
import { hoyEnZona } from "@/lib/format";
import { lugarDeEdicion } from "@/lib/horarios";
import { paginar } from "@/lib/paginacion";

/**
 * Consultas compartidas entre el market público y los paneles.
 *
 * Criterio general del market: sólo se muestran los feriantes que ya entraron
 * al sitio (`FERIANTES_VISIBLES`) y las ediciones que el municipio publicó.
 *
 * Sobre la edición hay DOS preguntas distintas, y antes las dos se contestaban
 * con la misma columna:
 *
 * · ¿Se publica? Es una decisión municipal, la toma alguien y por eso se
 *   guarda: `EdicionFeria.estado`.
 * · ¿Está en curso, es próxima o ya terminó? Eso lo contestan las fechas. No se
 *   guarda, se deriva —igual que el estado del permiso de canon, ver
 *   `src/lib/canon.ts`— porque a `estado` no lo transiciona ningún proceso: el
 *   único lugar que lo escribe es el select del formulario de admin. Una
 *   edición cargada como EN_CURSO mostraba el cartel verde semanas antes de
 *   empezar, y la que de verdad arrancaba hoy se quedaba en PUBLICADA hasta que
 *   alguien se acordara de entrar al panel a cambiarla.
 */

/**
 * Ediciones visibles para los vecinos.
 *
 * `EN_CURSO` sigue en la lista porque hay filas cargadas con ese valor y, como
 * decisión de publicación, dice lo mismo que `PUBLICADA`: esta edición se
 * muestra. Si además está pasando hoy ya no se lee de acá: sale de las fechas.
 */
export const EDICIONES_PUBLICAS: Prisma.EdicionFeriaWhereInput = {
  estado: { in: ["PUBLICADA", "EN_CURSO"] },
};

/**
 * Ediciones vigentes: publicadas y que todavía no terminaron.
 *
 * `hoy` es opcional para que quien ya lo calculó use el mismo valor al filtrar
 * y al derivar la etapa, y no queden en distinto día si la consulta cae justo
 * en la medianoche de Tucumán.
 */
export function edicionesVigentes(
  hoy: Date = hoyEnZona(),
): Prisma.EdicionFeriaWhereInput {
  return {
    ...EDICIONES_PUBLICAS,
    fechaFin: { gte: hoy },
  };
}

/** En qué momento de su vida está una edición. Se deriva, no se guarda. */
export type EtapaEdicion = "PROXIMA" | "EN_CURSO" | "FINALIZADA";

/**
 * Etapa de una edición, según las fechas.
 *
 * El criterio es el mismo que comprueba `prisma/refrescar-fechas.ts` al cerrar
 * («abarca hoy»): `fechaInicio <= hoy && fechaFin >= hoy`. Son columnas `DATE`,
 * así que el día de inicio y el de fin cuentan enteros, y `hoy` tiene que venir
 * de `hoyEnZona()` —el día en Tucumán— y no del reloj UTC del servidor.
 */
export function etapaDeEdicion(
  edicion: { fechaInicio: Date; fechaFin: Date },
  hoy: Date = hoyEnZona(),
): EtapaEdicion {
  if (edicion.fechaFin < hoy) return "FINALIZADA";
  if (edicion.fechaInicio > hoy) return "PROXIMA";
  return "EN_CURSO";
}

/**
 * La etapa derivada, dicha con los valores del enum.
 *
 * El resumen de feria lo consumen `TarjetaFeria` y el listado de `/ferias`, que
 * lo tipan como `EstadoEdicion` y preguntan por `EN_CURSO`. Traducir acá hace
 * que esos dos lean la etapa real —la de las fechas— sin cambiarles la forma.
 * Ahí dentro `PUBLICADA` se lee «publicada y todavía no empezó».
 */
const ESTADO_POR_ETAPA: Record<EtapaEdicion, EstadoEdicion> = {
  PROXIMA: "PUBLICADA",
  EN_CURSO: "EN_CURSO",
  FINALIZADA: "FINALIZADA",
};

/**
 * Ferias activas con su próxima edición vigente.
 *
 * Se traen todas las ediciones vigentes de cada feria y se toma la primera:
 * Prisma no permite ordenar la feria por un campo de la relación.
 */
export async function feriasConProximaEdicion(filtros?: {
  categoria?: Prisma.EnumCategoriaFeriaFilter;
  soloConEdiciones?: boolean;
}) {
  const hoy = hoyEnZona();
  const vigentes = edicionesVigentes(hoy);

  const ferias = await prisma.feria.findMany({
    where: {
      activa: true,
      ...(filtros?.categoria ? { categoria: filtros.categoria } : {}),
      ...(filtros?.soloConEdiciones ? { ediciones: { some: vigentes } } : {}),
    },
    select: {
      id: true,
      slug: true,
      nombre: true,
      descripcion: true,
      categoria: true,
      direccion: true,
      imagen: true,
      ediciones: {
        where: vigentes,
        orderBy: { fechaInicio: "asc" },
        take: 1,
        select: {
          id: true,
          fechaInicio: true,
          fechaFin: true,
          lugar: true,
          _count: {
            select: { stands: { where: { vendedorId: { not: null } } } },
          },
        },
      },
    },
    orderBy: { nombre: "asc" },
  });

  return ferias.map((feria) => {
    const edicion = feria.ediciones[0];
    return {
      id: feria.id,
      slug: feria.slug,
      nombre: feria.nombre,
      descripcion: feria.descripcion,
      categoria: feria.categoria,
      // Si la próxima edición es en otro lado, la tarjeta dice ése.
      direccion: edicion ? lugarDeEdicion(edicion, feria) : feria.direccion,
      imagen: feria.imagen,
      proximaEdicion: edicion
        ? {
            fechaInicio: edicion.fechaInicio,
            fechaFin: edicion.fechaFin,
            // Ya no es la columna: es la etapa de las fechas, traducida al enum
            // para no cambiarle la forma a quien consume este resumen. El
            // `where` descarta las terminadas, así que sólo puede dar
            // «en curso» o «todavía no empezó».
            estado: ESTADO_POR_ETAPA[etapaDeEdicion(edicion, hoy)],
            standsOcupados: edicion._count.stands,
          }
        : null,
    };
  });
}

/**
 * Ordena las ferias dejando primero las que tienen una edición en curso,
 * después las que tienen fecha próxima y al final las que no tienen ninguna.
 *
 * El `estado` que mira acá es el del resumen de `feriasConProximaEdicion`, que
 * ya viene derivado de las fechas: una feria sube al principio porque está
 * pasando hoy, no porque alguien se acordó de marcarla.
 */
export function ordenarPorRelevancia<
  T extends {
    proximaEdicion: { fechaInicio: Date; estado: string } | null;
  },
>(ferias: T[]): T[] {
  return [...ferias].sort((a, b) => {
    const enCursoA = a.proximaEdicion?.estado === "EN_CURSO" ? 0 : 1;
    const enCursoB = b.proximaEdicion?.estado === "EN_CURSO" ? 0 : 1;
    if (enCursoA !== enCursoB) return enCursoA - enCursoB;

    if (!a.proximaEdicion && !b.proximaEdicion) return 0;
    if (!a.proximaEdicion) return 1;
    if (!b.proximaEdicion) return -1;

    return (
      a.proximaEdicion.fechaInicio.getTime() -
      b.proximaEdicion.fechaInicio.getTime()
    );
  });
}

/**
 * Los feriantes que se ven en el sitio público: aprobados y con la ficha ya
 * enganchada a una cuenta, o sea, que entraron al menos una vez.
 *
 * Hasta el 1/12/2026 alcanzaba con estar aprobado, y el catálogo mostraba las
 * 990 fichas del padrón de Feria Digital. De ésas, sólo 11 habían entrado
 * alguna vez: el vecino recorría páginas enteras de tarjetas sin foto que
 * decían «Catálogo en preparación». Lucas pidió mostrar sólo a quienes
 * entraron. La ficha aparece sola el día que su dueño entra por primera vez
 * (ver `vincularFeriante`), sin que nadie la vuelva a aprobar.
 *
 * Vale para todo lo público —catálogo, página de cada feria, portada, Migue,
 * Modo Feria y pedidos— para que todos cuenten lo mismo. El panel sigue viendo
 * todas las fichas.
 *
 * Sin `OR` ni `AND` a propósito: quien lo usa los suma después sin pisarlo.
 */
export const FERIANTES_VISIBLES = {
  estado: "APROBADO",
  usuarioId: { not: null },
} satisfies Prisma.VendedorWhereInput;

/** Lo mismo que `FERIANTES_VISIBLES`, para una ficha ya leída. */
export function seVeEnElSitio(vendedor: {
  estado: string;
  usuarioId: string | null;
}): boolean {
  return vendedor.estado === "APROBADO" && vendedor.usuarioId !== null;
}

/**
 * Feriantes que son parte de una feria.
 *
 * Por cualquiera de dos vías, que son dos cosas distintas: la **postulación
 * aceptada** dice que alguien es feriante de esa feria, y el **stand** dice
 * dónde está en una edición concreta. Hasta el 11/11/2026 sólo se miraba el
 * stand, y las 989 fichas del padrón de Feria Digital —aceptadas en su feria,
 * pero sin stand todavía— no aparecían en ninguna.
 *
 * Lo usan el filtro y el buscador del directorio y la página de la feria, para
 * que «Ver en el directorio» lleve exactamente a los mismos feriantes.
 */
export function deLaFeria(
  feria: Prisma.FeriaWhereInput,
): Prisma.VendedorWhereInput {
  return {
    OR: [
      { postulaciones: { some: { estado: "ACEPTADA", feria } } },
      { stands: { some: { edicion: { ...EDICIONES_PUBLICAS, feria } } } },
    ],
  };
}

/**
 * Cuántas tarjetas entran en una página del directorio.
 *
 * 24 llena filas completas con 2, 3 y 4 columnas, que son las que tiene la
 * grilla según el ancho de la pantalla.
 */
export const STANDS_POR_PAGINA = 24;

/** Los filtros del directorio, tal como llegan de la URL de `/stands`. */
export interface FiltrosDirectorio {
  busqueda?: string;
  rubro?: string;
  feriaSlug?: string;
}

function whereDelDirectorio(
  filtros?: FiltrosDirectorio,
): Prisma.VendedorWhereInput {
  const where: Prisma.VendedorWhereInput = { ...FERIANTES_VISIBLES };

  if (filtros?.busqueda) {
    where.OR = [
      { emprendimiento: { contains: filtros.busqueda, mode: "insensitive" } },
      { descripcion: { contains: filtros.busqueda, mode: "insensitive" } },
      {
        productos: {
          some: {
            publicado: true,
            nombre: { contains: filtros.busqueda, mode: "insensitive" },
          },
        },
      },
      // También por el nombre de la feria de la que es parte. El buscador de
      // la portada invita a escribir «Feria Parque Avellaneda», y sin esto esa
      // búsqueda no devolvía nada: el nombre de la feria no está en ninguna
      // columna del vendedor. Lo que se espera al buscar una feria es ver
      // quiénes están en ella, que es justo lo que devuelve.
      deLaFeria({
        nombre: { contains: filtros.busqueda, mode: "insensitive" },
      }),
    ];
  }

  if (filtros?.rubro) {
    where.rubro = filtros.rubro as Prisma.VendedorWhereInput["rubro"];
  }

  // Es parte de esa feria. Va en `AND` y no suelto porque `deLaFeria` es un
  // `OR`, y el buscador de arriba ya ocupa el `OR` de este mismo `where`.
  if (filtros?.feriaSlug) {
    where.AND = [deLaFeria({ slug: filtros.feriaSlug })];
  }

  return where;
}

/**
 * El orden del directorio: todos los que pasan los filtros, en el orden del
 * día (pedido del 23/12/2026).
 *
 * Hasta ese día iba por orden alfabético y la primera pantalla mostraba
 * siempre a los mismos. Ahora se mezcla con el día como semilla
 * (`barajarConSemilla`): cambia cada día, y durante el día es el mismo, así
 * que pasar de página no repite a nadie ni deja a nadie afuera. Primero van
 * los que tienen productos y después los que tienen el catálogo en
 * preparación, cada grupo mezclado: si no, algún día la primera pantalla
 * saldría llena de tarjetas sin fotos.
 *
 * Trae sólo ids y la cuenta de productos de todos los que pasan el filtro
 * (son unos cientos como mucho); los datos de cada tarjeta se piden después,
 * sólo para la página que se muestra. Lo usan el directorio y las flechas de
 * la ficha del stand, que siguen este mismo orden.
 */
async function ordenDelDirectorio(
  filtros: FiltrosDirectorio | undefined,
  semilla: string,
): Promise<{ id: string; slug: string; emprendimiento: string }[]> {
  const todos = await prisma.vendedor.findMany({
    where: whereDelDirectorio(filtros),
    select: {
      id: true,
      slug: true,
      emprendimiento: true,
      _count: {
        select: { productos: { where: { disponible: true, publicado: true } } },
      },
    },
  });
  const idDe = (vendedor: { id: string }) => vendedor.id;
  const conCatalogo = todos.filter((vendedor) => vendedor._count.productos > 0);
  const sinCatalogo = todos.filter(
    (vendedor) => vendedor._count.productos === 0,
  );
  return [
    ...barajarConSemilla(conCatalogo, idDe, semilla),
    ...barajarConSemilla(sinCatalogo, idDe, semilla),
  ].map(({ id, slug, emprendimiento }) => ({ id, slug, emprendimiento }));
}

/**
 * Feriantes del directorio público (`FERIANTES_VISIBLES`), de a una página,
 * en el orden del día (`ordenDelDirectorio`).
 *
 * Pagina desde que entró el padrón de Feria Digital: con las 989 fichas en una
 * sola página, `/stands` pesaba 3,9 MB.
 */
export async function vendedoresAprobados(
  filtros?: FiltrosDirectorio & { pagina?: number },
  semilla: string = semillaDeHoy(),
) {
  const orden = await ordenDelDirectorio(filtros, semilla);
  const total = orden.length;
  const paginado = paginar(total, filtros?.pagina ?? 1, STANDS_POR_PAGINA);
  const ids = orden
    .slice(paginado.salto, paginado.salto + paginado.porPagina)
    .map((vendedor) => vendedor.id);

  const vendedores = await prisma.vendedor.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      slug: true,
      emprendimiento: true,
      rubro: true,
      descripcion: true,
      imagenPortada: true,
      logo: true,
      _count: {
        select: { productos: { where: { disponible: true, publicado: true } } },
      },
    },
  });
  const lugar = new Map(ids.map((id, indice) => [id, indice]));
  vendedores.sort((a, b) => lugar.get(a.id)! - lugar.get(b.id)!);

  return {
    ...paginado,
    total,
    stands: vendedores.map((vendedor) => ({
      slug: vendedor.slug,
      emprendimiento: vendedor.emprendimiento,
      rubro: vendedor.rubro,
      descripcion: vendedor.descripcion,
      imagenPortada: vendedor.imagenPortada,
      logo: vendedor.logo,
      cantidadProductos: vendedor._count.productos,
    })),
  };
}

/** Un stand vecino en el orden del directorio, para las flechas. */
export interface StandVecino {
  slug: string;
  emprendimiento: string;
}

/**
 * El anterior y el siguiente de un stand en el orden del directorio de hoy,
 * para las flechas de su ficha (pedido del 23/12/2026). Dan la vuelta: el
 * siguiente del último es el primero.
 *
 * Con filtros —se llegó desde «Gastronomía», por ejemplo— se recorre esa
 * lista. Si el stand no está en ella (un link viejo con otros filtros), se
 * recorre el directorio entero. Con uno solo no hay adónde ir: `null`.
 */
export async function vecinosEnElDirectorio(
  slug: string,
  filtros?: FiltrosDirectorio,
  semilla: string = semillaDeHoy(),
): Promise<{ anterior: StandVecino; siguiente: StandVecino } | null> {
  let orden = await ordenDelDirectorio(filtros, semilla);
  let lugar = orden.findIndex((vendedor) => vendedor.slug === slug);
  if (lugar === -1 && filtros && Object.values(filtros).some(Boolean)) {
    orden = await ordenDelDirectorio(undefined, semilla);
    lugar = orden.findIndex((vendedor) => vendedor.slug === slug);
  }
  if (lugar === -1 || orden.length < 2) return null;
  const vecino = (indice: number): StandVecino => {
    const { slug: suyo, emprendimiento } =
      orden[(indice + orden.length) % orden.length]!;
    return { slug: suyo, emprendimiento };
  };
  return { anterior: vecino(lugar - 1), siguiente: vecino(lugar + 1) };
}
