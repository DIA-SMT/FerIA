import Link from "next/link";
import { notFound } from "next/navigation";

import { eliminarEdicion } from "@/actions/ediciones";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { CopiarStands } from "@/components/admin/copiar-stands";
import { EncabezadoPagina } from "@/components/admin/encabezado-pagina";
import { GraficoDona, TarjetaMetrica } from "@/components/admin/graficos";
import { GrillaStands } from "@/components/admin/grilla-stands";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import {
  IconoCalendario,
  IconoDinero,
  IconoLapiz,
  IconoMas,
  IconoReloj,
  IconoTacho,
  IconoUbicacion,
} from "@/components/ui/iconos";
import {
  Tarjeta,
  TarjetaCuerpo,
  TarjetaEncabezado,
} from "@/components/ui/tarjeta";
import {
  Tabla,
  TablaCabecera,
  TablaCuerpo,
  TablaFila,
  Td,
  Th,
} from "@/components/ui/tabla";
import {
  calcularPermisos,
  detalleVencimiento,
  ESTADOS_PERMISO,
  generaObligacionCanon,
  TONO_ESTADO_PERMISO,
} from "@/lib/canon";
import { prisma } from "@/lib/db";
import { aCentavos, sumarImportes } from "@/lib/dinero";
import {
  formatearFecha,
  formatearMoneda,
  formatearRangoFechas,
  hoyEnZona,
} from "@/lib/format";
import { resumenHorario } from "@/lib/horarios";
import { hayCanon } from "@/lib/modulo-canon";
import { etapaDeEdicion } from "@/lib/consultas";
import { nombreDeFecha, situacionDeFecha } from "@/lib/fechas-de-feria";
import { RUBROS } from "@/lib/labels";

export const metadata = { title: "Stands de la fecha" };

export default async function PaginaEdicion({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [edicion, vendedores, otrasFechas] = await Promise.all([
    prisma.edicionFeria.findUnique({
      where: { id },
      include: {
        feria: { select: { id: true, nombre: true } },
        stands: {
          orderBy: { numero: "asc" },
          include: {
            vendedor: {
              select: {
                id: true,
                emprendimiento: true,
                rubro: true,
                slug: true,
              },
            },
          },
        },
        pagos: {
          select: {
            vendedorId: true,
            monto: true,
            estado: true,
            fechaPago: true,
          },
        },
        // Los que se anotaron desde «Mis ferias», por orden de llegada.
        inscripciones: {
          orderBy: { creadoEn: "asc" },
          select: {
            creadoEn: true,
            vendedor: {
              select: { id: true, emprendimiento: true, rubro: true },
            },
          },
        },
      },
    }),
    prisma.vendedor.findMany({
      where: { estado: "APROBADO" },
      select: { id: true, emprendimiento: true, rubro: true },
      orderBy: { emprendimiento: "asc" },
    }),
    // Las demás fechas de la misma feria, para «Copiar de otra fecha».
    prisma.edicionFeria.findMany({
      where: { id: { not: id }, feria: { ediciones: { some: { id } } } },
      select: {
        id: true,
        nombre: true,
        fechaInicio: true,
        fechaFin: true,
        lugar: true,
        _count: {
          select: { stands: { where: { vendedorId: { not: null } } } },
        },
      },
    }),
  ]);

  if (!edicion) notFound();

  const ocupados = edicion.stands.filter((stand) => stand.vendedor !== null);
  const standDe = new Map(
    ocupados.map((stand) => [stand.vendedor?.id, stand.numero]),
  );
  const mostrarCanon = hayCanon();
  const generaCanon = generaObligacionCanon(edicion);

  // Canon esperado = canon × feriantes asignados. En centavos, para que la
  // comparación "recaudado ≥ esperado" no falle por un 1e-12 de punto flotante.
  const canonEsperado = (aCentavos(edicion.montoCanon) * ocupados.length) / 100;
  const canonRecaudado = sumarImportes(
    edicion.pagos
      .filter((pago) => pago.estado === "PAGADO")
      .map((pago) => pago.monto),
  );

  const filasCanon = calcularPermisos([edicion]).flatMap(
    ({ stand, vendedorId, resumen }) => {
      const vendedor = stand.vendedor;
      if (!vendedor) return [];

      const ultimoPago = edicion.pagos
        .filter(
          (pago) =>
            pago.vendedorId === vendedorId &&
            pago.estado === "PAGADO" &&
            pago.fechaPago,
        )
        .sort(
          (a, b) =>
            (b.fechaPago?.getTime() ?? 0) - (a.fechaPago?.getTime() ?? 0),
        )[0];

      return [
        {
          standNumero: stand.numero,
          vendedor,
          resumen,
          fechaUltimoPago: ultimoPago?.fechaPago ?? null,
        },
      ];
    },
  );

  // De dónde se pueden copiar los stands: las fechas que tienen alguno
  // asignado, la más cercana primero (a igual distancia, la anterior). Con el
  // lugar, porque en Artesanos lo que distingue al sábado del domingo es dónde.
  const cercania = (fecha: Date) =>
    Math.abs(fecha.getTime() - edicion.fechaInicio.getTime());
  const fechasParaCopiar = otrasFechas
    .filter((otra) => otra._count.stands > 0)
    .sort(
      (a, b) =>
        cercania(a.fechaInicio) - cercania(b.fechaInicio) ||
        a.fechaInicio.getTime() - b.fechaInicio.getTime(),
    )
    .slice(0, 12)
    .map((otra) => ({
      id: otra.id,
      nombre: [nombreDeFecha(otra), otra.lugar?.trim()]
        .filter(Boolean)
        .join(" · "),
      asignados: otra._count.stands,
    }));

  const titulo = nombreDeFecha(edicion);
  const situacion = situacionDeFecha(
    etapaDeEdicion(edicion, hoyEnZona()),
    edicion.estado,
  );

  return (
    <>
      <EncabezadoPagina
        titulo={titulo}
        descripcion={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {/* Sin nombre propio, el título ya son los días. */}
            {edicion.nombre && (
              <span className="inline-flex items-center gap-1.5">
                <IconoCalendario className="size-4 text-slate-400" />
                {formatearRangoFechas(edicion.fechaInicio, edicion.fechaFin)}
              </span>
            )}
            {resumenHorario(edicion) && (
              <span className="inline-flex items-center gap-1.5">
                <IconoReloj className="size-4 text-slate-400" />
                {resumenHorario(edicion)}
              </span>
            )}
            {edicion.lugar && (
              <span className="inline-flex items-center gap-1.5">
                <IconoUbicacion className="size-4 text-slate-400" />
                {edicion.lugar}
              </span>
            )}
            <Badge
              tono={situacion.tono}
              tamanio="sm"
              conPunto={situacion.conPunto}
            >
              {situacion.texto}
            </Badge>
          </span>
        }
        migas={[
          { href: "/admin/ferias", texto: "Ferias" },
          {
            href: `/admin/ferias/${edicion.feria.id}`,
            texto: edicion.feria.nombre,
          },
          { texto: titulo },
        ]}
        acciones={
          <>
            {mostrarCanon && (
              <BotonLink
                href={`/admin/canon/nuevo?edicion=${edicion.id}`}
                variante="contorno"
                tamanio="sm"
              >
                <IconoMas className="size-4" />
                Registrar pago
              </BotonLink>
            )}
            <BotonLink
              href={`/admin/ediciones/${edicion.id}/editar`}
              variante="secundario"
              tamanio="sm"
              data-recorrido="admin-editar-edicion"
            >
              <IconoLapiz className="size-4" />
              Editar fecha
            </BotonLink>
          </>
        }
      />

      {/* ------------------------------ Métricas ---------------------------- */}
      <div
        className={`grid gap-4 sm:grid-cols-2 ${
          mostrarCanon ? "xl:grid-cols-4" : ""
        }`}
      >
        <TarjetaMetrica
          etiqueta="Stands ocupados"
          valor={`${ocupados.length} / ${edicion.stands.length}`}
          detalle={`${edicion.stands.length - ocupados.length} libres`}
          tono="azul"
        />
        {mostrarCanon && (
          <>
            <TarjetaMetrica
              etiqueta="Canon por feriante"
              valor={formatearMoneda(edicion.montoCanon)}
              detalle={
                edicion.vencimientoCanon
                  ? `Vence el ${formatearFecha(edicion.vencimientoCanon)}`
                  : "Sin fecha de vencimiento"
              }
              icono={IconoDinero}
            />
            <TarjetaMetrica
              etiqueta="Canon esperado"
              valor={formatearMoneda(canonEsperado)}
              detalle={
                generaCanon
                  ? "Canon × feriantes asignados"
                  : "La fecha no se ve en el sitio: todavía no se cobra"
              }
            />
            <TarjetaMetrica
              etiqueta="Recaudado"
              valor={formatearMoneda(canonRecaudado)}
              detalle={
                canonEsperado > 0
                  ? `${Math.round((canonRecaudado / canonEsperado) * 100)}% del esperado`
                  : "Esta fecha no cobra canon"
              }
              tono={
                canonEsperado > 0 && canonRecaudado >= canonEsperado
                  ? "verde"
                  : "neutro"
              }
            />
          </>
        )}
      </div>

      {/* ------------------------------- Grilla ----------------------------- */}
      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Tarjeta className="lg:col-span-2" recorrido="admin-grilla-stands">
          <TarjetaEncabezado
            titulo="Grilla de stands"
            descripcion="Tocá un stand para asignarle un feriante o liberarlo."
          />
          <TarjetaCuerpo>
            <GrillaStands
              stands={edicion.stands.map((stand) => ({
                id: stand.id,
                numero: stand.numero,
                vendedor: stand.vendedor,
              }))}
              vendedores={vendedores}
              anotados={edicion.inscripciones.map(
                (inscripcion) => inscripcion.vendedor.id,
              )}
            />
          </TarjetaCuerpo>
        </Tarjeta>

        <div className="space-y-5">
          <Tarjeta recorrido="admin-ocupacion">
            <TarjetaEncabezado titulo="Ocupación" />
            <TarjetaCuerpo>
              <GraficoDona
                valor={ocupados.length}
                total={edicion.stands.length}
                etiqueta="Ocupados"
                etiquetaResto="Libres"
              />
            </TarjetaCuerpo>
          </Tarjeta>

          {fechasParaCopiar.length > 0 && edicion.stands.length > 0 && (
            <Tarjeta recorrido="admin-copiar-stands">
              <TarjetaEncabezado
                titulo="Copiar de otra fecha"
                descripcion="Los mismos feriantes en los mismos números de stand. Lo que ya está asignado acá no se toca."
              />
              <TarjetaCuerpo>
                <CopiarStands
                  edicionId={edicion.id}
                  fechas={fechasParaCopiar}
                />
              </TarjetaCuerpo>
            </Tarjeta>
          )}

          {/* Los que tocaron «Anotarme» en «Mis ferias». Al asignar un stand,
              la grilla los ofrece primero. */}
          <Tarjeta recorrido="admin-anotados">
            <TarjetaEncabezado
              titulo={`Anotados (${edicion.inscripciones.length})`}
              descripcion="Feriantes que pidieron venir a esta fecha, por orden de llegada."
            />
            <TarjetaCuerpo>
              {edicion.inscripciones.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Todavía no se anotó nadie.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {edicion.inscripciones.map(({ vendedor, creadoEn }) => {
                    const numero = standDe.get(vendedor.id);
                    return (
                      <li
                        key={vendedor.id}
                        className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/admin/feriantes/${vendedor.id}`}
                            className="font-medium text-slate-900 hover:text-municipal-700"
                          >
                            {vendedor.emprendimiento}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {RUBROS[vendedor.rubro]} ·{" "}
                            {formatearFecha(creadoEn)}
                          </p>
                        </div>
                        {numero !== undefined ? (
                          <Badge tono="amarillo">Stand {numero}</Badge>
                        ) : (
                          <Badge tono="neutro">Sin stand</Badge>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </TarjetaCuerpo>
          </Tarjeta>

          <Tarjeta className="border-red-200">
            <TarjetaEncabezado
              titulo="Eliminar fecha"
              descripcion={
                mostrarCanon
                  ? "Se borran sus stands y los pagos de canon asociados."
                  : "Se borran sus stands."
              }
              className="border-red-100"
            />
            <TarjetaCuerpo>
              <BotonConfirmar
                accion={eliminarEdicion}
                campos={{ edicionId: edicion.id }}
                confirmacion={`¿Eliminar la fecha "${titulo}"? Se van a borrar sus ${edicion.stands.length} stands${mostrarCanon ? " y los pagos de canon registrados" : ""}. Esta acción no se puede deshacer.`}
                tamanio="md"
              >
                <IconoTacho className="size-4" />
                Eliminar fecha
              </BotonConfirmar>
            </TarjetaCuerpo>
          </Tarjeta>
        </div>
      </div>

      {/* -------------------------- Canon de la fecha --------------------- */}
      {mostrarCanon && (
        <Tarjeta className="mt-6">
          <TarjetaEncabezado
            titulo="Canon de los feriantes asignados"
            descripcion="El estado del permiso se calcula con lo abonado y la fecha de vencimiento."
            accion={
              <Link
                href={`/admin/canon?edicion=${edicion.id}`}
                className="text-sm font-medium text-municipal-600 transition-colors hover:text-municipal-700"
              >
                Gestionar pagos
              </Link>
            }
          />

          {filasCanon.length === 0 ? (
            <TarjetaCuerpo>
              <p className="py-6 text-center text-sm text-slate-500">
                {!generaCanon && ocupados.length > 0
                  ? "La fecha no se ve en el sitio, así que todavía no genera permisos. Mostrala para empezar a controlar el canon."
                  : "Todavía no hay feriantes asignados a esta fecha."}
              </p>
            </TarjetaCuerpo>
          ) : (
            <Tabla>
              <TablaCabecera>
                <tr>
                  <Th>Stand</Th>
                  <Th>Feriante</Th>
                  <Th>Rubro</Th>
                  <Th>Abonado</Th>
                  <Th>Saldo</Th>
                  <Th>Permiso</Th>
                  <Th>Último pago</Th>
                </tr>
              </TablaCabecera>
              <TablaCuerpo>
                {filasCanon.map((fila) => (
                  <TablaFila key={fila.vendedor.id}>
                    <Td className="font-semibold text-slate-900">
                      {fila.standNumero}
                    </Td>
                    <Td>
                      <Link
                        href={`/stands/${fila.vendedor.slug}`}
                        target="_blank"
                        className="font-medium text-slate-900 transition-colors hover:text-municipal-700"
                      >
                        {fila.vendedor.emprendimiento}
                      </Link>
                    </Td>
                    <Td className="text-slate-500">
                      {RUBROS[fila.vendedor.rubro]}
                    </Td>
                    <Td className="tabular-nums">
                      {formatearMoneda(fila.resumen.totalPagado)}
                    </Td>
                    <Td className="tabular-nums">
                      {fila.resumen.saldo > 0 ? (
                        <span className="font-medium text-red-600">
                          {formatearMoneda(fila.resumen.saldo)}
                        </span>
                      ) : fila.resumen.aFavor > 0 ? (
                        <span
                          className="font-medium text-amber-600"
                          title="Cobrado de más. Revisá si el pago se cargó dos veces."
                        >
                          +{formatearMoneda(fila.resumen.aFavor)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </Td>
                    <Td>
                      <Badge
                        tono={TONO_ESTADO_PERMISO[fila.resumen.estado]}
                        tamanio="sm"
                        conPunto={fila.resumen.estado === "VENCIDO"}
                      >
                        {ESTADOS_PERMISO[fila.resumen.estado]}
                      </Badge>
                      {detalleVencimiento(fila.resumen) && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {detalleVencimiento(fila.resumen)}
                        </p>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-slate-500">
                      {formatearFecha(fila.fechaUltimoPago)}
                    </Td>
                  </TablaFila>
                ))}
              </TablaCuerpo>
            </Tabla>
          )}
        </Tarjeta>
      )}
    </>
  );
}
