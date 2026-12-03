"use client";

import { useActionState, useRef, useState, type FormEvent } from "react";

import { copiarStands, type EstadoCopiaStands } from "@/actions/stands";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Campo, Seleccion } from "@/components/ui/campo";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";

export interface FechaParaCopiar {
  id: string;
  /** «Sábado 5 de diciembre · Parque Provincial». */
  nombre: string;
  /** Cuántos stands tiene asignados. Nunca 0: ésas no se ofrecen. */
  asignados: number;
}

/**
 * «Copiar de otra fecha», en la página de stands de una fecha: los mismos
 * feriantes en los mismos números (ver `src/lib/copiar-stands.ts`).
 *
 * Pregunta antes, aunque no pisa nada: son muchos feriantes de una vez, y
 * deshacerlo es liberar los stands de a uno.
 */
export function CopiarStands({
  edicionId,
  fechas,
}: {
  edicionId: string;
  /** Las otras fechas de la feria con stands asignados, la más cercana primero. */
  fechas: FechaParaCopiar[];
}) {
  const [estado, enviar, copiando] = useActionState<
    EstadoCopiaStands,
    FormData
  >(copiarStands, {});
  const [elegida, setElegida] = useState(fechas[0]?.id ?? "");
  const [preguntando, setPreguntando] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  // El «Sí» vuelve a enviar el formulario; esto deja pasar ese envío.
  const confirmado = useRef(false);

  const fecha = fechas.find((opcion) => opcion.id === elegida);

  function alEnviar(evento: FormEvent<HTMLFormElement>): void {
    if (confirmado.current) {
      confirmado.current = false;
      return;
    }
    evento.preventDefault();
    setPreguntando(true);
  }

  const omitidos = estado.omitidos ?? [];

  return (
    <form
      ref={formulario}
      action={enviar}
      onSubmit={alEnviar}
      className="space-y-3"
    >
      <input type="hidden" name="edicionId" value={edicionId} />

      <Campo htmlFor="origenId" etiqueta="Copiar de">
        <Seleccion
          name="origenId"
          value={elegida}
          onChange={(evento) => setElegida(evento.target.value)}
          opciones={fechas.map((opcion) => ({
            valor: opcion.id,
            etiqueta: `${opcion.nombre} · ${opcion.asignados === 1 ? "1 asignado" : `${opcion.asignados} asignados`}`,
          }))}
        />
      </Campo>

      <Boton
        type="submit"
        variante="secundario"
        disabled={copiando || !fecha}
        ancho
      >
        {copiando ? "Copiando…" : "Copiar stands"}
      </Boton>

      {estado.mensaje && !copiando && (
        <Alerta
          tipo={
            !estado.ok ? "error" : omitidos.length > 0 ? "advertencia" : "exito"
          }
        >
          {estado.mensaje}
          {omitidos.length > 0 && (
            <ul className="mt-1.5 space-y-0.5">
              {omitidos.map((omitido) => (
                <li key={omitido}>{omitido}</li>
              ))}
            </ul>
          )}
        </Alerta>
      )}

      {fecha && (
        <DialogoConfirmar
          abierto={preguntando}
          texto={`¿Copiar ${fecha.asignados === 1 ? "el stand asignado" : `los ${fecha.asignados} stands asignados`} de «${fecha.nombre}»? Cada feriante va al mismo número de stand, y sólo si ese stand está libre en esta fecha: los que ya están asignados no se tocan.`}
          onSi={() => {
            setPreguntando(false);
            confirmado.current = true;
            formulario.current?.requestSubmit();
          }}
          onNo={() => setPreguntando(false)}
        />
      )}
    </form>
  );
}
