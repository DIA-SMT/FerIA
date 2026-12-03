"use client";

import { useActionState, useState } from "react";

import { bajarCambioDeMigue } from "@/actions/revisiones";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { ESTADO_INICIAL } from "@/lib/form";

/**
 * Bajar algo que Migue publicó solo. Como rechazar: pide el motivo, que es lo
 * que va a leer el feriante para corregirlo.
 */
export function BajarCambio({
  cambioId,
  emprendimiento,
}: {
  cambioId: string;
  emprendimiento: string;
}) {
  const [estado, bajar] = useActionState(bajarCambioDeMigue, ESTADO_INICIAL);
  const [abierto, setAbierto] = useState(false);

  if (estado.ok && estado.mensaje) {
    return <Alerta tipo="exito">{estado.mensaje}</Alerta>;
  }

  const error = (!estado.ok && !estado.errores && estado.mensaje) || null;

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 ring-1 ring-slate-200 transition-colors ring-inset hover:bg-red-50 hover:text-red-700 hover:ring-red-200"
      >
        Bajar
      </button>
    );
  }

  return (
    <form action={bajar} className="space-y-3">
      <input type="hidden" name="cambioId" value={cambioId} />
      {error && <Alerta tipo="error">{error}</Alerta>}
      <Campo
        htmlFor={`bajar-${cambioId}`}
        etiqueta={`¿Por qué se baja? Lo va a leer ${emprendimiento}.`}
        errores={estado.errores?.motivoRechazo}
      >
        <AreaTexto
          id={`bajar-${cambioId}`}
          name="motivoRechazo"
          rows={2}
          maxLength={300}
          placeholder="Ej. La foto no muestra tu producto; subí una donde se vea lo que vendés."
          errores={estado.errores?.motivoRechazo}
        />
      </Campo>
      <div className="flex flex-wrap gap-2">
        <BotonEnvio variante="peligro" tamanio="sm" textoEnviando="Bajando…">
          Confirmar: bajar
        </BotonEnvio>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100"
        >
          Volver
        </button>
      </div>
    </form>
  );
}
