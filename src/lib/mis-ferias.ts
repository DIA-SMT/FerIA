import { edicionesVigentes, EDICIONES_PUBLICAS } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { formatearFecha, hoyEnZona } from "@/lib/format";
import { tarjetasDeAgenda } from "@/lib/horarios";

/**
 * Las ferias del feriante y las que le quedan por pedir.
 *
 * Lo usan dos pantallas: «Mis ferias», con el alta aprobada, y «Mi stand»
 * mientras el alta está pendiente o rechazada, que muestran lo mismo —a qué
 * ferias pertenece— aunque no dejen pedir otra.
 */
export async function feriasDelFeriante(vendedorId: string) {
  const postulaciones = await prisma.postulacion.findMany({
    where: { vendedorId },
    orderBy: { creadoEn: "desc" },
    select: {
      id: true,
      estado: true,
      motivoRechazo: true,
      creadoEn: true,
      revisadoEn: true,
      feria: { select: { nombre: true, slug: true } },
    },
  });

  // Sólo las que todavía no pidió: volver a postularse a la misma feria lo
  // resuelve la acción reabriendo la postulación, pero ofrecerlo en la lista
  // haría pensar que son dos pedidos distintos.
  const yaPedidas = postulaciones.map((postulacion) => postulacion.feria.slug);
  const hoy = hoyEnZona();

  const ferias = await prisma.feria.findMany({
    where: { activa: true, slug: { notIn: yaPedidas } },
    select: {
      id: true,
      nombre: true,
      // La próxima edición publicada, que es lo que ordena la lista.
      ediciones: {
        where: edicionesVigentes(hoy),
        orderBy: { fechaInicio: "asc" },
        take: 1,
        select: { fechaInicio: true },
      },
    },
  });

  /*
    Ordenadas por fecha y no alfabéticamente.

    La lista alfabética daba lo mismo mirarla que no mirarla: decidir a qué
    feria pedir depende de cuándo es la próxima, no de con qué letra empieza.
    Una feria sin edición publicada igual se ofrece —estar habilitado en una
    feria no depende de que haya fecha cargada— pero va al final, porque pedirla
    no tiene un horizonte concreto. Entre esas se vuelve al orden alfabético,
    que es lo único que queda para desempatar.

    El orden se arma acá y no con `orderBy` porque es por un campo de la
    relación: Prisma no ordena por el mínimo de una lista anidada, y con pocas
    ferias traerlas y acomodarlas sale más barato que inventar una consulta.
  */
  const disponibles = ferias
    .map((feria) => ({
      id: feria.id,
      nombre: feria.nombre,
      proxima: feria.ediciones[0]?.fechaInicio ?? null,
    }))
    .sort((a, b) => {
      if (a.proxima && b.proxima) {
        return a.proxima.getTime() - b.proxima.getTime();
      }
      if (a.proxima) return -1;
      if (b.proxima) return 1;
      return a.nombre.localeCompare(b.nombre, "es");
    })
    .map((feria) => ({
      id: feria.id,
      nombre: feria.nombre,
      proxima: feria.proxima ? formatearFecha(feria.proxima) : null,
    }));

  return { postulaciones, disponibles };
}

/** Los stands que le asignaron en ediciones publicadas que todavía no terminaron. */
export async function proximasAsignaciones(vendedorId: string) {
  return prisma.stand.findMany({
    where: {
      vendedorId,
      edicion: { ...EDICIONES_PUBLICAS, fechaFin: { gte: hoyEnZona() } },
    },
    orderBy: { edicion: { fechaInicio: "asc" } },
    include: {
      edicion: {
        include: {
          feria: { select: { nombre: true, slug: true, direccion: true } },
        },
      },
    },
  });
}

/** Hasta cuántos días hacia adelante «Mis ferias» ofrece fechas para anotarse. */
const DIAS_PARA_ANOTARSE = 120;

/**
 * Las próximas fechas de feria para «Mis ferias», cada una con lo que el
 * feriante tiene en ella: si se anotó y qué stand le dieron.
 *
 * Son todas las ediciones publicadas que todavía no terminaron, de cualquier
 * feria: desde el 30/11/2026 no hace falta estar habilitado para anotarse.
 * También entran las más lejanas si ya está anotado o tiene stand, para que
 * nunca desaparezca algo suyo.
 */
export async function fechasDeFeria(vendedorId: string) {
  const hoy = hoyEnZona();
  const hasta = new Date(
    hoy.getTime() + DIAS_PARA_ANOTARSE * 24 * 60 * 60 * 1000,
  );

  const ediciones = await prisma.edicionFeria.findMany({
    where: {
      ...edicionesVigentes(hoy),
      feria: { activa: true },
      OR: [
        { fechaInicio: { lte: hasta } },
        { inscripciones: { some: { vendedorId } } },
        { stands: { some: { vendedorId } } },
      ],
    },
    orderBy: { fechaInicio: "asc" },
    select: {
      id: true,
      fechaInicio: true,
      fechaFin: true,
      diasSemana: true,
      horaApertura: true,
      horaCierre: true,
      horario: true,
      lugar: true,
      feria: {
        select: {
          nombre: true,
          slug: true,
          direccion: true,
          categoria: true,
          imagen: true,
        },
      },
      inscripciones: { where: { vendedorId }, select: { id: true } },
      stands: { where: { vendedorId }, select: { numero: true } },
    },
  });

  // El plazo de búsqueda llega hasta la última fecha que haya: si quedara
  // corto, una edición suya muy lejana desaparecería de la lista.
  const ultima = Math.max(
    hasta.getTime(),
    ...ediciones.map((edicion) => edicion.fechaFin.getTime()),
  );
  const dias = Math.ceil((ultima - hoy.getTime()) / (24 * 60 * 60 * 1000));

  return {
    hoy,
    tarjetas: tarjetasDeAgenda(hoy, ediciones, dias).map((tarjeta) => ({
      ...tarjeta,
      anotado: tarjeta.edicion.inscripciones.length > 0,
      stand: tarjeta.edicion.stands[0]?.numero ?? null,
    })),
  };
}
