"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { DiaSemana, EstadoEdicion } from "@prisma/client";

import { AvisoDelEnvio } from "@/components/ui/aviso-flotante";
import { estilosBoton } from "@/components/ui/boton";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { Campo, Casilla, Entrada } from "@/components/ui/campo";
import { IconoChevronAbajo } from "@/components/ui/iconos";
import {
  Tarjeta,
  TarjetaCuerpo,
  TarjetaEncabezado,
} from "@/components/ui/tarjeta";
import { estadoSegunVisibilidad, fechaVisible } from "@/lib/fechas-de-feria";
import { ESTADO_INICIAL, type EstadoFormulario } from "@/lib/form";
import { DIAS_EN_ORDEN } from "@/lib/horarios";
import { DIAS_SEMANA } from "@/lib/labels";

export interface ValoresEdicion {
  id: string;
  nombre: string | null;
  fechaInicio: string;
  fechaFin: string;
  horario: string | null;
  lugar: string | null;
  diasSemana: DiaSemana[];
  horaApertura: string | null;
  horaCierre: string | null;
  estado: EstadoEdicion;
  cantidadStands: number;
  montoCanon: number;
  vencimientoCanon: string;
}

interface PropsFormularioEdicion {
  accion: (
    estado: EstadoFormulario,
    datos: FormData,
  ) => Promise<EstadoFormulario>;
  feriaId: string;
  /**
   * La dirección de siempre de la feria. Vacía en las que cambian de lugar
   * cada vez, como Artesanos: ahí el lugar de la fecha es «Dónde es» y va a la
   * vista, al lado de las fechas.
   */
  direccionFeria: string;
  edicion?: ValoresEdicion;
  /**
   * Lo decide `hayCanon()` en el servidor y llega por prop: este componente es
   * de cliente y ahí la variable de entorno no existe, así que preguntarlo acá
   * daría siempre «apagado».
   */
  mostrarCanon: boolean;
}

/**
 * Cargar o editar una fecha de una feria.
 *
 * Arriba lo de siempre —días, horario, stands y si se ve— y lo que se usa de
 * vez en cuando (un nombre, otro lugar, una aclaración) plegado en «Más
 * opciones», que se abre solo si ya tiene algo cargado o un error.
 *
 * En una feria sin dirección de siempre el lugar no es «de vez en cuando»: es
 * lo único que dice adónde ir. Ahí se llama «Dónde es» y va arriba, a la
 * vista (pedido del 3/12/2026: escondido en «Más opciones» como «Otro lugar»,
 * las fechas de Artesanos salían como «Lugar a confirmar»).
 */
export function FormularioEdicion({
  accion,
  feriaId,
  direccionFeria,
  edicion,
  mostrarCanon,
}: PropsFormularioEdicion) {
  const [estado, enviar] = useActionState(accion, ESTADO_INICIAL);
  const errores = estado.errores;

  // Una fecha nueva se muestra: cargarla es casi siempre para eso.
  const seVe = edicion ? fechaVisible(edicion.estado) : true;
  const sinDireccion = !direccionFeria.trim();
  const masOpcionesAbierto = Boolean(
    edicion?.nombre ||
    (!sinDireccion && (edicion?.lugar || errores?.lugar)) ||
    edicion?.horario ||
    errores?.nombre ||
    errores?.horario ||
    errores?.montoCanon ||
    errores?.vencimientoCanon,
  );

  return (
    <form action={enviar} className="space-y-5" noValidate>
      <input type="hidden" name="feriaId" value={feriaId} />
      {edicion && <input type="hidden" name="edicionId" value={edicion.id} />}

      <AvisoDelEnvio estado={estado} />

      <Tarjeta>
        <TarjetaEncabezado
          titulo={sinDireccion ? "Cuándo y dónde es" : "Cuándo es"}
        />
        <TarjetaCuerpo className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              htmlFor="fechaInicio"
              etiqueta="Desde el"
              errores={errores?.fechaInicio}
              requerido
            >
              <Entrada
                name="fechaInicio"
                type="date"
                defaultValue={edicion?.fechaInicio}
                errores={errores?.fechaInicio}
                required
              />
            </Campo>

            <Campo
              htmlFor="fechaFin"
              etiqueta="Hasta el"
              ayuda="Si es un solo día, la misma fecha."
              errores={errores?.fechaFin}
              requerido
            >
              <Entrada
                name="fechaFin"
                type="date"
                defaultValue={edicion?.fechaFin}
                errores={errores?.fechaFin}
                required
              />
            </Campo>
          </div>

          {sinDireccion && (
            <CampoLugar
              etiqueta="Dónde es"
              ayuda="Esta feria no tiene una dirección fija. Escribí el lugar con la calle, así «Cómo llegar» lo encuentra en el mapa. Si todavía no se sabe, dejalo vacío: se ve «Lugar a confirmar»."
              valor={edicion?.lugar}
              errores={errores?.lugar}
            />
          )}

          {/* Días y horas son lo que la portada imprime en la tarjeta de cada
              feria de la semana («Sáb · 8:00 a 14:00»). Mientras estén vacíos
              la pantalla cae al texto libre de «Más opciones», así que se
              pueden completar de a poco sin que nada deje de mostrarse. */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              Días que abre
            </legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {DIAS_EN_ORDEN.map((dia) => (
                <Casilla
                  key={dia}
                  name="diasSemana"
                  value={dia}
                  etiqueta={DIAS_SEMANA[dia]}
                  defaultChecked={edicion?.diasSemana.includes(dia) ?? false}
                />
              ))}
            </div>
            {errores?.diasSemana && (
              <p className="text-xs font-medium text-red-600">
                {errores.diasSemana.join(" ")}
              </p>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              htmlFor="horaApertura"
              etiqueta="Abre a las"
              errores={errores?.horaApertura}
            >
              <Entrada
                name="horaApertura"
                type="time"
                defaultValue={edicion?.horaApertura ?? ""}
                errores={errores?.horaApertura}
              />
            </Campo>

            <Campo
              htmlFor="horaCierre"
              etiqueta="Cierra a las"
              ayuda="Si cierra a medianoche, poné 00:00."
              errores={errores?.horaCierre}
            >
              <Entrada
                name="horaCierre"
                type="time"
                defaultValue={edicion?.horaCierre ?? ""}
                errores={errores?.horaCierre}
              />
            </Campo>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              htmlFor="cantidadStands"
              etiqueta="Cantidad de stands"
              ayuda={
                edicion
                  ? "Si la bajás, sólo se borran los stands libres."
                  : "Se numeran del 1 en adelante."
              }
              errores={errores?.cantidadStands}
              requerido
            >
              <Entrada
                name="cantidadStands"
                type="number"
                min={0}
                max={500}
                step={1}
                inputMode="numeric"
                defaultValue={edicion?.cantidadStands ?? 20}
                errores={errores?.cantidadStands}
                required
              />
            </Campo>
          </div>

          {/* Sí y No se traducen al estado guardado acá mismo: si la
              respuesta no cambia, se manda el que ya tenía (ver
              `estadoSegunVisibilidad`). */}
          <fieldset>
            <legend className="text-sm font-medium text-slate-700">
              ¿Se ve en el sitio?
            </legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {[
                {
                  valor: true,
                  titulo: "Sí",
                  ayuda: "Aparece en el inicio y en la página de la feria.",
                },
                {
                  valor: false,
                  titulo: "No, todavía no",
                  ayuda: "Queda guardada acá. Sirve si falta confirmarla.",
                },
              ].map((opcion) => (
                <label
                  key={opcion.titulo}
                  className="flex cursor-pointer gap-2.5 rounded-lg border border-slate-300 bg-superficie px-3 py-2.5 transition-colors hover:border-slate-400 has-[:checked]:border-municipal-500 has-[:checked]:bg-municipal-50 has-[:checked]:ring-1 has-[:checked]:ring-municipal-500 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-municipal-600"
                >
                  <input
                    type="radio"
                    name="estado"
                    value={estadoSegunVisibilidad(
                      opcion.valor,
                      edicion?.estado,
                    )}
                    defaultChecked={seVe === opcion.valor}
                    className="mt-0.5 size-4 shrink-0 border-slate-300 text-municipal-500"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">
                      {opcion.titulo}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {opcion.ayuda}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {errores?.estado && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {errores.estado.join(" ")}
              </p>
            )}
          </fieldset>
        </TarjetaCuerpo>
      </Tarjeta>

      <details
        open={masOpcionesAbierto}
        className="group rounded-xl border border-slate-200 bg-superficie shadow-sm"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-sm font-semibold text-slate-900">
              Más opciones
            </span>
            <span className="block text-xs text-slate-500">
              {sinDireccion
                ? "Un nombre o una aclaración del horario"
                : "Un nombre, otro lugar, una aclaración del horario"}
              {mostrarCanon ? " o el canon" : ""}.
            </span>
          </span>
          <IconoChevronAbajo className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
        </summary>

        <div className="space-y-4 border-t border-slate-100 px-4 py-4 sm:px-5">
          <Campo
            htmlFor="nombre"
            etiqueta="Nombre de esta fecha"
            ayuda="Opcional. Si no tiene, se la nombra por sus días."
            errores={errores?.nombre}
          >
            <Entrada
              name="nombre"
              defaultValue={edicion?.nombre ?? ""}
              placeholder="Ej. Edición Aniversario"
              errores={errores?.nombre}
            />
          </Campo>

          {!sinDireccion && (
            <CampoLugar
              etiqueta="Otro lugar"
              ayuda={`Sólo si esta vez no es en la dirección de siempre: ${direccionFeria.trim()}.`}
              valor={edicion?.lugar}
              errores={errores?.lugar}
            />
          )}

          <Campo
            htmlFor="horario"
            etiqueta="Aclaración del horario"
            ayuda="Para lo que no entra arriba: «se suspende por lluvia», «el último domingo no abre»."
            errores={errores?.horario}
          >
            <Entrada
              name="horario"
              defaultValue={edicion?.horario ?? ""}
              placeholder="Ej. Se suspende por lluvia"
              errores={errores?.horario}
            />
          </Campo>

          {/* Sin campos ocultos a propósito: lo que no se manda no se
              escribe, y la fecha conserva el canon que tenga cargado. */}
          {mostrarCanon && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                htmlFor="montoCanon"
                etiqueta="Canon por feriante"
                ayuda="En pesos. Poné 0 si esta fecha no cobra canon."
                errores={errores?.montoCanon}
                requerido
              >
                <Entrada
                  name="montoCanon"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={edicion?.montoCanon ?? 0}
                  errores={errores?.montoCanon}
                  required
                />
              </Campo>

              <Campo
                htmlFor="vencimientoCanon"
                etiqueta="Vence el"
                ayuda="Pasada esta fecha, lo impago figura como vencido."
                errores={errores?.vencimientoCanon}
              >
                <Entrada
                  name="vencimientoCanon"
                  type="date"
                  defaultValue={edicion?.vencimientoCanon ?? ""}
                  errores={errores?.vencimientoCanon}
                />
              </Campo>
            </div>
          )}
        </div>
      </details>

      <div className="flex flex-wrap justify-end gap-2">
        <Link
          href={
            edicion
              ? `/admin/ediciones/${edicion.id}`
              : `/admin/ferias/${feriaId}`
          }
          className={estilosBoton("contorno")}
        >
          Cancelar
        </Link>
        <BotonEnvio>{edicion ? "Guardar cambios" : "Cargar fecha"}</BotonEnvio>
      </div>
    </form>
  );
}

/** El lugar de la fecha: arriba como «Dónde es» o en «Más opciones». */
function CampoLugar({
  etiqueta,
  ayuda,
  valor,
  errores,
}: {
  etiqueta: string;
  ayuda: string;
  valor?: string | null;
  errores?: string[];
}) {
  return (
    <Campo htmlFor="lugar" etiqueta={etiqueta} ayuda={ayuda} errores={errores}>
      <Entrada
        name="lugar"
        defaultValue={valor ?? ""}
        placeholder="Ej. Plaza Independencia, 24 de Septiembre al 400"
        errores={errores}
      />
    </Campo>
  );
}
