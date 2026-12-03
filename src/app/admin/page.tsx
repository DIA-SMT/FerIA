import Link from "next/link";

import { EncabezadoPagina } from "@/components/admin/encabezado-pagina";
import {
  BarraOcupacion,
  GraficoBarras,
  TarjetaMetrica,
} from "@/components/admin/graficos";
import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import {
  IconoBandeja,
  IconoCalendario,
  IconoChat,
  IconoTienda,
  IconoUsuarios,
} from "@/components/ui/iconos";
import {
  Tarjeta,
  TarjetaCuerpo,
  TarjetaEncabezado,
} from "@/components/ui/tarjeta";
import { DIAS_DE_INTERES, obtenerEstadisticas } from "@/lib/estadisticas";
import { contar, situacionDeFecha } from "@/lib/fechas-de-feria";
import { formatearMoneda, formatearRangoFechas } from "@/lib/format";

export const metadata = { title: "Estadísticas" };

const ENLACE =
  "font-medium text-municipal-600 transition-colors hover:text-municipal-700";

/**
 * El tablero del panel.
 *
 * Cada número lleva a la lista que cuenta (pedido del 3/12/2026): uno que no
 * se puede tocar obliga a buscar a mano lo que ya se sabía dónde estaba.
 */
export default async function PaginaAdmin() {
  const datos = await obtenerEstadisticas();
  const { feriantes, pendientes, interes } = datos;
  const totalPendientes =
    pendientes.solicitudes +
    pendientes.pedidosDeFeria +
    pendientes.cambiosEnRevision;
  const porcentajeQueEntro =
    feriantes.aprobados > 0
      ? Math.round((feriantes.activos / feriantes.aprobados) * 100)
      : 0;

  return (
    <>
      <EncabezadoPagina
        titulo="Estadísticas"
        descripcion="Cómo viene la plataforma y qué queda por hacer. Tocá cualquier número para ver el detalle."
      />

      {datos.canon && datos.canon.feriantesEnMora > 0 && (
        <Alerta
          tipo="error"
          titulo={
            datos.canon.feriantesEnMora === 1
              ? "1 feriante con el canon vencido"
              : `${datos.canon.feriantesEnMora} feriantes con el canon vencido`
          }
          className="mb-6"
        >
          Adeudan {formatearMoneda(datos.canon.montoAdeudado)} en total.{" "}
          <Link
            href="/admin/canon?estado=VENCIDO"
            className="font-medium underline underline-offset-2"
          >
            Ver el detalle
          </Link>
        </Alerta>
      )}

      {/* ----------------------------- Métricas ---------------------------- */}
      <section
        aria-label="Métricas principales"
        data-recorrido="admin-metricas"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <TarjetaMetrica
          etiqueta="Feriantes activos"
          valor={feriantes.activos}
          href="/admin/feriantes?estado=APROBADO"
          icono={IconoUsuarios}
          tono="azul"
          detalle={
            feriantes.activosSinProductos > 0 ? (
              <Link
                href="/admin/feriantes?estado=SIN_PRODUCTOS"
                className={ENLACE}
              >
                {contar(
                  feriantes.activosSinProductos,
                  "sin productos publicados",
                  "sin productos publicados",
                )}
              </Link>
            ) : (
              "Todos tienen productos publicados"
            )
          }
        />
        <TarjetaMetrica
          etiqueta="Padrón sin reclamar"
          valor={feriantes.padronSinReclamar}
          href="/admin/feriantes?estado=PADRON"
          icono={IconoTienda}
          detalle={`${feriantes.activos} de ${feriantes.aprobados} aprobados ya entraron (${porcentajeQueEntro} %)`}
        />
        <TarjetaMetrica
          etiqueta="Pendientes"
          valor={totalPendientes}
          icono={IconoBandeja}
          tono={totalPendientes > 0 ? "amarillo" : "verde"}
          detalle={
            totalPendientes === 0 ? (
              "Nada por revisar"
            ) : (
              <ul className="space-y-0.5">
                {[
                  {
                    href: "/admin/postulaciones",
                    texto: contar(
                      pendientes.solicitudes,
                      "solicitud de alta",
                      "solicitudes de alta",
                    ),
                    cantidad: pendientes.solicitudes,
                  },
                  {
                    href: "/admin/postulaciones",
                    texto: contar(
                      pendientes.pedidosDeFeria,
                      "pedido para sumarse a una feria",
                      "pedidos para sumarse a una feria",
                    ),
                    cantidad: pendientes.pedidosDeFeria,
                  },
                  {
                    href: "/admin/revisiones",
                    texto: contar(
                      pendientes.cambiosEnRevision,
                      "cambio en revisión",
                      "cambios en revisión",
                    ),
                    cantidad: pendientes.cambiosEnRevision,
                  },
                ]
                  .filter((fila) => fila.cantidad > 0)
                  .map((fila) => (
                    <li key={fila.texto}>
                      <Link href={fila.href} className={ENLACE}>
                        {fila.texto}
                      </Link>
                    </li>
                  ))}
              </ul>
            )
          }
        />
        <TarjetaMetrica
          etiqueta="Interés de los vecinos"
          valor={interes.aperturas}
          href="#mas-mirados"
          icono={IconoChat}
          detalle={
            <>
              veces que abrieron un stand en {DIAS_DE_INTERES} días ·{" "}
              {contar(
                interes.consultas,
                "consulta por WhatsApp",
                "consultas por WhatsApp",
              )}
              {interes.entradasConQr > 0 &&
                ` · ${contar(interes.entradasConQr, "entrada", "entradas")} con el QR`}
            </>
          }
        />
      </section>

      {/* ------------------------ Fechas e interés ------------------------- */}
      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <Tarjeta className="lg:col-span-2" recorrido="admin-graficos">
          <TarjetaEncabezado
            titulo="Próximas fechas"
            descripcion="Los stands asignados en cada fecha que viene."
            accion={
              <Link href="/admin/ferias" className={`text-sm ${ENLACE}`}>
                Ver ferias
              </Link>
            }
          />
          <TarjetaCuerpo>
            {datos.proximasFechas.length === 0 ? (
              <EstadoVacio
                icono={IconoCalendario}
                titulo="Sin fechas próximas"
                descripcion="Mientras no haya fechas, ninguna feria aparece en el inicio del sitio."
                accion={
                  <BotonLink href="/admin/ferias" tamanio="sm">
                    Cargar una fecha
                  </BotonLink>
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {datos.proximasFechas.map((fecha) => {
                  const situacion = situacionDeFecha(fecha.etapa, fecha.estado);
                  return (
                    <li
                      key={fecha.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/admin/ferias/${fecha.feria.id}`}
                            className="font-medium text-slate-900 hover:text-municipal-700"
                          >
                            {fecha.feria.nombre}
                          </Link>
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
                        <p className="text-sm text-slate-600">
                          {[
                            fecha.nombre,
                            formatearRangoFechas(
                              fecha.fechaInicio,
                              fecha.fechaFin,
                            ),
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                          <span className="flex items-center gap-2">
                            <BarraOcupacion
                              ocupados={fecha.asignados}
                              total={fecha.total}
                            />
                            asignados
                          </span>
                          {fecha.anotados > 0 && (
                            <span
                              className={
                                fecha.sinStand > 0
                                  ? "font-medium text-acento-800"
                                  : undefined
                              }
                            >
                              {contar(fecha.anotados, "anotado", "anotados")}
                              {fecha.sinStand > 0 &&
                                `, ${fecha.sinStand} sin stand`}
                            </span>
                          )}
                        </div>
                      </div>
                      <BotonLink
                        href={`/admin/ediciones/${fecha.id}`}
                        variante={fecha.sinStand > 0 ? "primario" : "contorno"}
                        tamanio="sm"
                      >
                        Asignar stands
                      </BotonLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </TarjetaCuerpo>
        </Tarjeta>

        <section id="mas-mirados" className="scroll-mt-6">
          <Tarjeta recorrido="admin-mas-mirados">
            <TarjetaEncabezado
              titulo="Los stands más mirados"
              descripcion={`Últimos ${DIAS_DE_INTERES} días. Cuenta veces, no personas.`}
            />
            <TarjetaCuerpo>
              {datos.masMirados.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Ningún vecino abrió un stand en los últimos {DIAS_DE_INTERES}{" "}
                  días.
                </p>
              ) : (
                <ol className="space-y-3">
                  {datos.masMirados.map((stand, indice) => (
                    <li key={stand.id} className="flex gap-3">
                      <span className="w-4 shrink-0 text-sm font-semibold text-slate-400 tabular-nums">
                        {indice + 1}
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`/admin/feriantes/${stand.id}`}
                          className="font-medium text-slate-900 hover:text-municipal-700"
                        >
                          {stand.emprendimiento}
                        </Link>
                        <p className="text-sm text-slate-500">
                          {contar(
                            stand.aperturas,
                            "vez abierto",
                            "veces abierto",
                          )}
                          {stand.consultas > 0 &&
                            ` · ${contar(stand.consultas, "consulta", "consultas")}`}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </TarjetaCuerpo>
          </Tarjeta>
        </section>
      </section>

      {/* ------------------------ Rubros y recaudación --------------------- */}
      <section
        className={`mt-6 grid gap-4 ${datos.canon ? "lg:grid-cols-2" : ""}`}
      >
        <Tarjeta>
          <TarjetaEncabezado
            titulo="Feriantes activos por rubro"
            descripcion="Los que ya entraron con su cuenta. Tocá un rubro para verlos."
          />
          <TarjetaCuerpo>
            <GraficoBarras
              datos={datos.activosPorRubro.map((fila) => ({
                etiqueta: fila.etiqueta,
                valor: fila.valor,
                href: `/admin/feriantes?estado=APROBADO&rubro=${fila.rubro}`,
              }))}
              color="municipal"
              vacio="Todavía no entró ningún feriante aprobado."
            />
          </TarjetaCuerpo>
        </Tarjeta>

        {datos.canon && (
          <Tarjeta>
            <TarjetaEncabezado
              titulo="Recaudación por fecha"
              descripcion={`Canon cobrado, histórico: ${formatearMoneda(datos.canon.recaudacionAcumulada)}`}
              accion={
                <Link href="/admin/canon" className={`text-sm ${ENLACE}`}>
                  Ver canon
                </Link>
              }
            />
            <TarjetaCuerpo>
              <GraficoBarras
                datos={datos.canon.recaudacionPorEdicion.map((fila) => ({
                  etiqueta: fila.etiqueta,
                  valor: fila.valor,
                  valorTexto: formatearMoneda(fila.valor),
                }))}
                color="celeste"
                vacio="Todavía no se registraron pagos de canon."
              />
            </TarjetaCuerpo>
          </Tarjeta>
        )}
      </section>
    </>
  );
}
