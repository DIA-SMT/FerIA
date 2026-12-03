import { calcularPermisos, EDICIONES_CON_OBLIGACION } from "@/lib/canon";
import {
  edicionesVigentes,
  etapaDeEdicion,
  FERIANTES_VISIBLES,
} from "@/lib/consultas";
import { sumarImportes } from "@/lib/dinero";
import { prisma } from "@/lib/db";
import { PADRON_SIN_RECLAMAR, SOLICITUD_PENDIENTE } from "@/lib/feriantes";
import { aNumero, hoyEnZona } from "@/lib/format";
import { RUBROS } from "@/lib/labels";
import { hayCanon } from "@/lib/modulo-canon";
import { DIAS_DE_ESCANEOS } from "@/lib/qr";

/** La ventana del interés de los vecinos: la misma que usa Migue. */
export const DIAS_DE_INTERES = 30;

/** Cuántos stands entran en «Los stands más mirados». */
const MAS_MIRADOS = 5;

/**
 * Métricas del panel municipal.
 *
 * Se resuelve todo en una función para que el dashboard sea una vista y no
 * tenga lógica de negocio adentro.
 *
 * Cada número cuenta lo mismo que la lista a la que lleva (pedido del
 * 3/12/2026): «Feriantes activos» es el filtro «Aprobados» de Feriantes, los
 * pendientes son los contadores del menú, y los rubros cuentan sólo a los
 * activos. Antes los rubros sumaban el padrón entero y contradecían al número
 * de arriba.
 */
export async function obtenerEstadisticas() {
  const hoy = hoyEnZona();
  const desde = new Date(hoy);
  desde.setUTCDate(desde.getUTCDate() - DIAS_DE_INTERES);

  const [
    activos,
    activosSinProductos,
    aprobados,
    padronSinReclamar,
    solicitudes,
    pedidosDeFeria,
    cambiosEnRevision,
    porRubro,
    fechas,
    interesDeStands,
    consultasDeProductos,
    escaneos,
  ] = await Promise.all([
    prisma.vendedor.count({ where: FERIANTES_VISIBLES }),
    prisma.vendedor.count({
      where: {
        ...FERIANTES_VISIBLES,
        productos: { none: { publicado: true } },
      },
    }),
    prisma.vendedor.count({ where: { estado: "APROBADO" } }),
    prisma.vendedor.count({ where: PADRON_SIN_RECLAMAR }),
    // Los mismos tres contadores del menú (ver `admin/layout.tsx`).
    prisma.vendedor.count({ where: SOLICITUD_PENDIENTE }),
    prisma.postulacion.count({
      where: { estado: "PENDIENTE", vendedor: { estado: "APROBADO" } },
    }),
    prisma.cambioDelStand.count({ where: { estado: "PENDIENTE" } }),
    prisma.vendedor.groupBy({
      by: ["rubro"],
      where: FERIANTES_VISIBLES,
      _count: true,
    }),
    prisma.edicionFeria.findMany({
      where: edicionesVigentes(hoy),
      orderBy: { fechaInicio: "asc" },
      select: {
        id: true,
        nombre: true,
        fechaInicio: true,
        fechaFin: true,
        estado: true,
        feria: { select: { id: true, nombre: true } },
        _count: { select: { stands: true } },
        stands: {
          where: { vendedorId: { not: null } },
          select: { vendedorId: true },
        },
        inscripciones: { select: { vendedorId: true } },
      },
    }),
    // Lo que miran y preguntan los vecinos (`src/lib/interes.ts`).
    prisma.interesStand.groupBy({
      by: ["vendedorId"],
      where: { fecha: { gte: desde } },
      _sum: { aperturas: true, consultas: true },
    }),
    prisma.interesProducto.findMany({
      where: { fecha: { gte: desde }, consultas: { gt: 0 } },
      select: { consultas: true, producto: { select: { vendedorId: true } } },
    }),
    // Quién entra a los stands con el QR del puesto (`src/lib/qr.ts`).
    prisma.escaneoDeQr.groupBy({
      by: ["vendedorId"],
      where: {
        creadoEn: {
          gt: new Date(Date.now() - DIAS_DE_ESCANEOS * 24 * 3600 * 1000),
        },
      },
      _count: { _all: true },
    }),
  ]);

  // ------------------------------ Próximas fechas ---------------------------
  const proximasFechas = fechas.map((fecha) => {
    const conStand = new Set(fecha.stands.map((stand) => stand.vendedorId));
    return {
      id: fecha.id,
      nombre: fecha.nombre,
      fechaInicio: fecha.fechaInicio,
      fechaFin: fecha.fechaFin,
      estado: fecha.estado,
      etapa: etapaDeEdicion(fecha, hoy),
      feria: fecha.feria,
      asignados: fecha.stands.length,
      total: fecha._count.stands,
      anotados: fecha.inscripciones.length,
      sinStand: fecha.inscripciones.filter(
        (inscripcion) => !conStand.has(inscripcion.vendedorId),
      ).length,
    };
  });

  // ------------------------------ Interés -----------------------------------
  // Las consultas por un producto y las del encabezado del stand se cuentan
  // aparte; para el vecino las dos son «le escribí por WhatsApp».
  const porStand = new Map<string, { aperturas: number; consultas: number }>();
  for (const fila of interesDeStands) {
    porStand.set(fila.vendedorId, {
      aperturas: fila._sum.aperturas ?? 0,
      consultas: fila._sum.consultas ?? 0,
    });
  }
  for (const fila of consultasDeProductos) {
    const id = fila.producto.vendedorId;
    const actual = porStand.get(id) ?? { aperturas: 0, consultas: 0 };
    actual.consultas += fila.consultas;
    porStand.set(id, actual);
  }
  const totales = [...porStand.values()].reduce(
    (suma, fila) => ({
      aperturas: suma.aperturas + fila.aperturas,
      consultas: suma.consultas + fila.consultas,
    }),
    { aperturas: 0, consultas: 0 },
  );

  const primeros = [...porStand.entries()]
    .filter(([, fila]) => fila.aperturas + fila.consultas > 0)
    .sort(
      ([, a], [, b]) => b.aperturas - a.aperturas || b.consultas - a.consultas,
    )
    .slice(0, MAS_MIRADOS);
  const nombres = new Map(
    (
      await prisma.vendedor.findMany({
        where: { id: { in: primeros.map(([id]) => id) } },
        select: { id: true, emprendimiento: true },
      })
    ).map((vendedor) => [vendedor.id, vendedor.emprendimiento]),
  );
  const masMirados = primeros.flatMap(([id, fila]) => {
    const emprendimiento = nombres.get(id);
    return emprendimiento ? [{ id, emprendimiento, ...fila }] : [];
  });

  const nombresEdicion = new Map(
    fechas.map((fecha) => [
      fecha.id,
      fecha.nombre
        ? `${fecha.feria.nombre} — ${fecha.nombre}`
        : fecha.feria.nombre,
    ]),
  );

  // `null` y no ceros: el tablero tiene que poder distinguir «no se cobra» de
  // «se cobra y nadie pagó», que dibujan pantallas distintas. De paso, con el
  // módulo apagado se ahorran tres consultas que nadie iba a mirar.
  const canon = hayCanon() ? await estadisticasDeCanon(nombresEdicion) : null;

  return {
    feriantes: { activos, activosSinProductos, aprobados, padronSinReclamar },
    pendientes: { solicitudes, pedidosDeFeria, cambiosEnRevision },
    interes: {
      ...totales,
      entradasConQr: escaneos.reduce(
        (suma, fila) => suma + fila._count._all,
        0,
      ),
    },
    masMirados,
    proximasFechas,
    activosPorRubro: porRubro
      .map((fila) => ({
        rubro: fila.rubro,
        etiqueta: RUBROS[fila.rubro],
        valor: fila._count,
      }))
      .sort((a, b) => b.valor - a.valor),
    canon,
  };
}

/**
 * Morosidad y recaudación.
 *
 * Aparte del resto porque es lo único que depende del canon, que hoy está
 * apagado: así el tablero no arrastra consultas de un módulo que no muestra.
 *
 * Recibe los nombres de las ediciones vigentes ya armados y los completa con
 * las que no lo están —una edición terminada también recaudó—, para no volver
 * a pedir a la base lo que la función de arriba ya trajo.
 */
async function estadisticasDeCanon(nombresEdicion: Map<string, string>) {
  const [edicionesConObligacion, recaudacionTotal, recaudacionPorEdicion] =
    await Promise.all([
      // La morosidad se mide sobre otro universo: una edición ya finalizada
      // con canon impago sigue siendo plata adeudada, aunque no esté vigente.
      prisma.edicionFeria.findMany({
        where: EDICIONES_CON_OBLIGACION,
        select: {
          estado: true,
          montoCanon: true,
          vencimientoCanon: true,
          stands: { select: { vendedorId: true } },
          pagos: { select: { vendedorId: true, monto: true, estado: true } },
        },
      }),
      prisma.pagoCanon.aggregate({
        where: { estado: "PAGADO" },
        _sum: { monto: true },
      }),
      prisma.pagoCanon.groupBy({
        by: ["edicionId"],
        where: { estado: "PAGADO" },
        _sum: { monto: true },
      }),
    ]);

  // ------------------------------- Morosidad -------------------------------
  // El mismo cálculo que usa /admin/canon, para que el cartel rojo del tablero
  // y la pantalla a la que linkea no puedan mostrar números distintos.
  const vencidos = calcularPermisos(edicionesConObligacion).filter(
    (permiso) => permiso.resumen.estado === "VENCIDO",
  );

  // Personas distintas, no permisos vencidos: el cartel del tablero dice «N
  // feriantes con el canon vencido», y un mismo feriante que arrastra deuda de
  // tres ediciones es una persona a la que llamar, no tres. El monto sí suma
  // todos los permisos, que es lo que se adeuda en total.
  const feriantesEnMora = new Set(vencidos.map((permiso) => permiso.vendedorId))
    .size;
  const montoAdeudado = sumarImportes(
    vencidos.map((permiso) => permiso.resumen.saldo),
  );

  // ------------------------------ Recaudación ------------------------------
  // Las ediciones ya finalizadas también recaudaron: buscamos sus nombres.
  const idsFaltantes = recaudacionPorEdicion
    .map((fila) => fila.edicionId)
    .filter((id) => !nombresEdicion.has(id));

  if (idsFaltantes.length > 0) {
    const otras = await prisma.edicionFeria.findMany({
      where: { id: { in: idsFaltantes } },
      select: { id: true, nombre: true, feria: { select: { nombre: true } } },
    });
    for (const edicion of otras) {
      nombresEdicion.set(
        edicion.id,
        edicion.nombre
          ? `${edicion.feria.nombre} — ${edicion.nombre}`
          : edicion.feria.nombre,
      );
    }
  }

  const recaudacion = recaudacionPorEdicion
    .map((fila) => ({
      etiqueta: nombresEdicion.get(fila.edicionId) ?? "Edición eliminada",
      valor: aNumero(fila._sum.monto),
    }))
    .sort((a, b) => b.valor - a.valor);

  return {
    recaudacionAcumulada: aNumero(recaudacionTotal._sum.monto),
    recaudacionPorEdicion: recaudacion,
    feriantesEnMora,
    montoAdeudado,
  };
}
