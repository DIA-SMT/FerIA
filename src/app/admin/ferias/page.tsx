import Link from "next/link";

import { EncabezadoPagina } from "@/components/admin/encabezado-pagina";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import {
  IconoAlerta,
  IconoChevronDerecha,
  IconoMas,
  IconoTienda,
} from "@/components/ui/iconos";
import { Tarjeta } from "@/components/ui/tarjeta";
import { etapaDeEdicion } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { contar, fechaVisible, situacionDeFecha } from "@/lib/fechas-de-feria";
import { formatearRangoFechas, hoyEnZona } from "@/lib/format";

export const metadata = { title: "Ferias" };

/**
 * La lista de ferias del panel.
 *
 * Antes era una tabla por feria con todas sus fechas, pasadas incluidas, y
 * lo que había que hacer quedaba enterrado entre filas viejas. Ahora cada
 * feria es un renglón que dice cuándo es la próxima fecha, y arriba está lo
 * que espera a alguien: anotados sin stand y fechas que no se ven.
 */
export default async function PaginaAdminFerias() {
  const hoy = hoyEnZona();

  const ferias = await prisma.feria.findMany({
    orderBy: { nombre: "asc" },
    select: {
      id: true,
      nombre: true,
      activa: true,
      // Sólo las fechas que no terminaron: las pasadas están en la feria.
      ediciones: {
        where: { fechaFin: { gte: hoy } },
        orderBy: { fechaInicio: "asc" },
        select: {
          id: true,
          nombre: true,
          fechaInicio: true,
          fechaFin: true,
          estado: true,
          _count: { select: { stands: true } },
          stands: {
            where: { vendedorId: { not: null } },
            select: { vendedorId: true },
          },
          inscripciones: { select: { vendedorId: true } },
        },
      },
    },
  });

  const filas = ferias.map((feria) => {
    const fechas = feria.ediciones.map((edicion) => {
      const conStand = new Set(edicion.stands.map((s) => s.vendedorId));
      return {
        ...edicion,
        etapa: etapaDeEdicion(edicion, hoy),
        asignados: edicion.stands.length,
        sinStand: edicion.inscripciones.filter(
          (inscripcion) => !conStand.has(inscripcion.vendedorId),
        ).length,
      };
    });
    return { ...feria, fechas, proxima: fechas[0] ?? null };
  });

  // Primero las que tienen una fecha por delante, por cercanía; después las
  // que no, y las dadas de baja al final.
  filas.sort((a, b) => {
    if (a.activa !== b.activa) return a.activa ? -1 : 1;
    if (a.proxima && b.proxima)
      return a.proxima.fechaInicio.getTime() - b.proxima.fechaInicio.getTime();
    if (a.proxima || b.proxima) return a.proxima ? -1 : 1;
    return a.nombre.localeCompare(b.nombre, "es");
  });

  const pendientes = filas.flatMap((feria) =>
    feria.fechas.flatMap((fecha) => {
      const donde = `${feria.nombre} · ${formatearRangoFechas(fecha.fechaInicio, fecha.fechaFin)}`;
      const items = [];
      if (fecha.sinStand > 0)
        items.push({
          clave: `${fecha.id}-stands`,
          donde,
          que: `${contar(fecha.sinStand, "anotado", "anotados")} sin stand`,
          href: `/admin/ediciones/${fecha.id}`,
          accion: "Asignar stands",
        });
      if (!fechaVisible(fecha.estado))
        items.push({
          clave: `${fecha.id}-oculta`,
          donde,
          que: "No se ve en el sitio",
          href: `/admin/ediciones/${fecha.id}/editar`,
          accion: "Revisar",
        });
      return items;
    }),
  );

  return (
    <>
      <EncabezadoPagina
        titulo="Ferias"
        descripcion="Cargá las fechas de cada feria y asigná los stands."
        acciones={
          <BotonLink
            href="/admin/ferias/nueva"
            variante="contorno"
            data-recorrido="admin-nueva-feria"
          >
            <IconoMas className="size-4" />
            Nueva feria
          </BotonLink>
        }
      />

      {pendientes.length > 0 && (
        <section
          aria-labelledby="para-hacer"
          data-recorrido="admin-para-hacer"
          className="mb-6 rounded-xl border border-acento-300 bg-acento-50 p-4 sm:p-5"
        >
          <h2
            id="para-hacer"
            className="flex items-center gap-2 text-base font-semibold text-slate-900"
          >
            <IconoAlerta className="size-5 text-acento-700" />
            Para hacer
          </h2>
          <ul className="mt-3 divide-y divide-acento-200">
            {pendientes.map((item) => (
              <li
                key={item.clave}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 first:pt-0 last:pb-0"
              >
                <p className="min-w-0 text-sm">
                  <span className="font-medium text-slate-900">{item.que}</span>
                  <span className="text-slate-600"> en {item.donde}</span>
                </p>
                <BotonLink href={item.href} tamanio="sm">
                  {item.accion}
                </BotonLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {filas.length === 0 ? (
        <EstadoVacio
          icono={IconoTienda}
          titulo="Todavía no hay ferias cargadas"
          descripcion="Creá la primera feria y después cargale sus fechas."
          accion={<BotonLink href="/admin/ferias/nueva">Crear feria</BotonLink>}
        />
      ) : (
        <Tarjeta className="overflow-hidden">
          <ul className="divide-y divide-slate-100">
            {filas.map((feria, indice) => {
              // El recorrido señala la primera: con una alcanza para mostrar.
              const marca = (nombre: string) =>
                indice === 0 ? nombre : undefined;
              const proxima = feria.proxima;
              const situacion = proxima
                ? situacionDeFecha(proxima.etapa, proxima.estado)
                : null;
              const otras = feria.fechas.length - 1;

              return (
                <li
                  key={feria.id}
                  data-recorrido={marca("admin-feria")}
                  className="flex items-center gap-3 px-4 py-3.5 sm:px-5"
                >
                  <Link
                    href={`/admin/ferias/${feria.id}`}
                    className="group flex min-w-0 flex-1 items-center gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 group-hover:text-municipal-700">
                          {feria.nombre}
                        </span>
                        {!feria.activa && (
                          <Badge tono="neutro" tamanio="sm">
                            Inactiva
                          </Badge>
                        )}
                      </p>

                      {!feria.activa ? (
                        <p className="mt-0.5 text-sm text-slate-500">
                          No aparece en el sitio.
                        </p>
                      ) : proxima && situacion ? (
                        <>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-700">
                            <span>
                              {proxima.etapa === "EN_CURSO"
                                ? "Ahora"
                                : "Próxima"}
                              :{" "}
                              {[
                                proxima.nombre,
                                formatearRangoFechas(
                                  proxima.fechaInicio,
                                  proxima.fechaFin,
                                ),
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </span>
                            {/* «Se ve en el sitio» es lo normal: el cartel
                                aparece sólo cuando hay algo que contar. */}
                            {situacion.texto !== "Se ve en el sitio" && (
                              <Badge
                                tono={situacion.tono}
                                tamanio="sm"
                                conPunto={situacion.conPunto}
                              >
                                {situacion.texto}
                              </Badge>
                            )}
                          </p>
                          <p className="mt-0.5 text-sm text-slate-500">
                            {[
                              `${proxima.asignados} de ${proxima._count.stands} stands asignados`,
                              otras > 0 &&
                                contar(otras, "fecha más", "fechas más"),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </>
                      ) : (
                        <p className="mt-0.5 text-sm text-acento-800">
                          Sin fechas próximas: no aparece en el inicio.
                        </p>
                      )}
                    </div>
                    <IconoChevronDerecha className="size-4 shrink-0 text-slate-400 group-hover:text-municipal-600" />
                  </Link>

                  {feria.activa && (
                    <BotonLink
                      href={`/admin/ferias/${feria.id}/ediciones/nueva`}
                      variante="contorno"
                      tamanio="sm"
                      className="shrink-0"
                      data-recorrido={marca("admin-cargar-fecha")}
                    >
                      <IconoMas className="size-4" />
                      <span className="hidden sm:inline">Cargar fecha</span>
                      <span className="sm:hidden">Fecha</span>
                    </BotonLink>
                  )}
                </li>
              );
            })}
          </ul>
        </Tarjeta>
      )}
    </>
  );
}
