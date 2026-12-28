"use client";

import { useEffect, useState, useTransition } from "react";

import {
  consultarEnvioCargarProductos,
  enviarCargarProductosATodos,
  enviarPruebaCargarProductos,
} from "@/actions/correos";
import { Alerta } from "@/components/ui/alerta";
import { estilosBoton } from "@/components/ui/boton";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { IconoCorreo, IconoEnviar } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { formatearNumero } from "@/lib/format";
import type { EstadoEnvio } from "@/lib/correos-a-feriantes";

/**
 * «Avisarles por correo», arriba de la lista de activos sin productos
 * (pedido del 28/12/2026): les manda «ya podés cargar tus productos» desde la
 * casilla de la Dirección.
 *
 * Primero se puede ver el correo y mandarse una prueba; el envío a todos pide
 * confirmación y después muestra cómo va, preguntándole al servidor cada dos
 * segundos (los correos salen de a uno, ver `empezarEnvioCargarProductos`).
 */
export function AvisoPorCorreo({
  pendientes: pendientesIniciales,
  enviados: enviadosIniciales,
  configurado,
  casilla,
  correoPropio,
  vistaPrevia,
  estadoInicial,
  diasAntesDelAviso,
}: {
  pendientes: number;
  enviados: number;
  configurado: boolean;
  casilla: string | null;
  correoPropio: string;
  /** El HTML del correo, para verlo antes de mandarlo. */
  vistaPrevia: string;
  estadoInicial: EstadoEnvio;
  /** A los cuántos días de entrar les llega solo a los nuevos. */
  diasAntesDelAviso: number;
}) {
  const [pendientes, setPendientes] = useState(pendientesIniciales);
  const [enviados, setEnviados] = useState(enviadosIniciales);
  const [estado, setEstado] = useState(estadoInicial);
  const [verCorreo, setVerCorreo] = useState(false);
  const [prueba, setPrueba] = useState(correoPropio);
  const [mensaje, setMensaje] = useState<{
    tipo: "exito" | "error";
    texto: string;
  } | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, empezar] = useTransition();
  const [huboEnvio, setHuboEnvio] = useState(estadoInicial.enCurso);

  // Mientras sale, pregunta cómo va.
  useEffect(() => {
    if (!estado.enCurso) return;
    const reloj = window.setInterval(async () => {
      const datos = await consultarEnvioCargarProductos();
      setEstado(datos.estado);
      setPendientes(datos.pendientes);
      setEnviados(datos.enviados);
    }, 2000);
    return () => window.clearInterval(reloj);
  }, [estado.enCurso]);

  function mandarPrueba() {
    setMensaje(null);
    empezar(async () => {
      const resultado = await enviarPruebaCargarProductos(prueba);
      setMensaje(
        resultado.ok
          ? { tipo: "exito", texto: `Listo, mandamos la prueba a ${prueba}.` }
          : { tipo: "error", texto: resultado.error },
      );
    });
  }

  function mandarATodos() {
    setConfirmando(false);
    setMensaje(null);
    empezar(async () => {
      const resultado = await enviarCargarProductosATodos();
      if (resultado.ok) {
        setEstado(resultado.estado);
        setHuboEnvio(true);
      } else {
        setMensaje({ tipo: "error", texto: resultado.error });
      }
    });
  }

  const hechos = estado.enviados + estado.fallidos;
  const avance =
    estado.total > 0 ? Math.round((hechos / estado.total) * 100) : 0;

  return (
    <section
      aria-label="Avisarles por correo"
      className="mb-6 overflow-hidden rounded-2xl border border-municipal-200 bg-gradient-to-br from-municipal-50 to-superficie"
    >
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="flex gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-municipal-600 text-white shadow-sm">
            <IconoCorreo className="size-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Avisarles por correo
            </h2>
            <p className="mt-1 max-w-xl text-sm text-slate-600">
              Les mandamos un correo diciendo que ya fueron aceptados y que
              pueden empezar a cargar sus productos
              {casilla ? (
                <>
                  . Sale desde{" "}
                  <span className="font-medium text-slate-800">{casilla}</span>
                </>
              ) : null}
              .
            </p>
            <p className="mt-2 text-sm text-slate-500">
              {pendientes === 0
                ? "No queda nadie por avisar."
                : `${formatearNumero(pendientes)} por avisar`}
              {enviados > 0 &&
                ` · ${formatearNumero(enviados)} ya lo recibieron`}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Los nuevos lo reciben solos si a los {diasAntesDelAviso} días de
              entrar todavía no publicaron nada.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setVerCorreo((valor) => !valor)}
          aria-expanded={verCorreo}
          className={cn(estilosBoton("contorno", "sm"), "shrink-0")}
        >
          {verCorreo ? "Ocultar el correo" : "Ver el correo"}
        </button>
      </div>

      {verCorreo && (
        <div className="border-t border-municipal-100 bg-[#eef3fb] p-3 sm:p-4">
          <iframe
            title="Cómo se ve el correo"
            srcDoc={vistaPrevia}
            sandbox=""
            className="h-[640px] w-full rounded-xl border-0 bg-white"
          />
        </div>
      )}

      <div className="space-y-4 border-t border-municipal-100 p-5 sm:p-6">
        {!configurado && (
          <Alerta tipo="advertencia" titulo="Falta configurar la casilla">
            Hasta que se cargue la contraseña de aplicación de Gmail en el
            servidor no se puede mandar nada.
          </Alerta>
        )}

        {mensaje && (
          <Alerta tipo={mensaje.tipo === "exito" ? "exito" : "error"}>
            {mensaje.texto}
          </Alerta>
        )}

        {(estado.enCurso || huboEnvio) && estado.total > 0 && (
          <div aria-live="polite">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium text-slate-800">
                {estado.enCurso ? "Enviando…" : "Envío terminado"}
              </span>
              <span className="text-slate-500">
                {formatearNumero(estado.enviados)} de{" "}
                {formatearNumero(estado.total)}
                {estado.fallidos > 0 &&
                  ` · ${formatearNumero(estado.fallidos)} no salieron`}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-municipal-600 transition-[width] duration-700 ease-aparecer"
                style={{ width: `${avance}%` }}
              />
            </div>
            {!estado.enCurso && estado.fallidos > 0 && (
              <p className="mt-2 text-sm text-slate-500">
                Los que no salieron siguen en «por avisar»: volvé a tocar
                «Enviar» para reintentarlos.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(evento) => {
              evento.preventDefault();
              mandarPrueba();
            }}
          >
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">
                Mandarme una prueba a
              </span>
              <input
                type="email"
                required
                value={prueba}
                onChange={(evento) => setPrueba(evento.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-superficie px-3 text-sm text-slate-900 focus:border-municipal-500 focus:ring-2 focus:ring-municipal-500/30 focus:outline-none sm:w-72"
              />
            </label>
            <button
              type="submit"
              disabled={!configurado || ocupado || estado.enCurso}
              className={estilosBoton("secundario", "sm")}
            >
              Mandar prueba
            </button>
          </form>

          <button
            type="button"
            onClick={() => setConfirmando(true)}
            disabled={
              !configurado || ocupado || estado.enCurso || pendientes === 0
            }
            className={estilosBoton("primario", "md")}
          >
            <IconoEnviar className="size-4" />
            {pendientes > 0
              ? `Enviar a ${formatearNumero(pendientes)} ${pendientes === 1 ? "feriante" : "feriantes"}`
              : "Enviar"}
          </button>
        </div>
      </div>

      <DialogoConfirmar
        abierto={confirmando}
        texto={`¿Enviar el correo a ${formatearNumero(pendientes)} ${pendientes === 1 ? "feriante" : "feriantes"}? Sale ahora desde ${casilla ?? "la casilla de la Dirección"}, de a uno. Un correo enviado no se puede deshacer.`}
        onSi={mandarATodos}
        onNo={() => setConfirmando(false)}
      />
    </section>
  );
}
