"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { Boton } from "@/components/ui/boton";
import { Dialogo } from "@/components/ui/dialogo";
import {
  IconoAgregarAInicio,
  IconoCelular,
  IconoCompartirIos,
} from "@/components/ui/iconos";
import { cn } from "@/lib/cn";

/*
  «Agregar al inicio»: el sitio como ícono en la pantalla del celular (el
  manifiesto está en `src/app/manifest.ts`).

  Cada sistema lo hace distinto, y por eso el botón no hace siempre lo mismo:

  · Android con Chrome, Edge o Samsung Internet avisa con el evento
    `beforeinstallprompt` que se puede instalar, y el botón abre el cartel del
    sistema. El evento llega temprano, a veces antes de que React monte nada:
    lo atrapa el script del `<head>` del layout y lo deja en `window`.
  · El iPhone no deja que una página instale nada: sólo se puede desde
    Compartir → «Agregar a inicio». El botón muestra esos pasos.
  · Android sin el evento (Firefox, o Chrome antes de decidir que se puede)
    tiene la opción en el menú del navegador: también van los pasos.
  · Dentro de Instagram o Facebook no se puede de ninguna manera: hay que
    abrir la página en el navegador primero, y eso es lo que se explica.

  En la computadora no aparece, y tampoco cuando ya se abrió desde el ícono.
*/

type Situacion = "oculto" | "instalable" | "iphone" | "android" | "app-interna";

interface EventoDeInstalacion extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    /** Lo deja el script del `<head>`: ver `SCRIPT_INSTALAR` en el layout. */
    __fsInstalar?: EventoDeInstalacion | null;
  }
}

function situacionActual(): Situacion {
  const navegador = navigator as Navigator & { standalone?: boolean };
  const yaEsApp =
    window.matchMedia("(display-mode: standalone)").matches ||
    navegador.standalone === true;
  if (yaEsApp) return "oculto";

  const agente = navigator.userAgent;
  const esIphone =
    /iPhone|iPad|iPod/i.test(agente) ||
    // El iPad se anuncia como Mac; lo delata la pantalla táctil.
    (/Macintosh/i.test(agente) && navigator.maxTouchPoints > 1);
  const esAndroid = /Android/i.test(agente);
  if (!esIphone && !esAndroid) return "oculto";

  if (/Instagram|FBAN|FBAV|FB_IAB/i.test(agente)) return "app-interna";
  if (window.__fsInstalar) return "instalable";
  return esIphone ? "iphone" : "android";
}

/** Aviso entre los botones de una misma página de que ya se instaló. */
const INSTALADA = "fs-instalada";

function useAgregarAlInicio() {
  // Arranca oculto y se decide en el navegador: el servidor no sabe qué
  // teléfono es, y así no hay diferencia entre lo que dibuja uno y otro.
  const [situacion, setSituacion] = useState<Situacion>("oculto");
  const [pasosAbiertos, setPasosAbiertos] = useState(false);

  useEffect(() => {
    const evaluar = () => setSituacion(situacionActual());
    const instalada = () => setSituacion("oculto");
    evaluar();
    window.addEventListener("fs-instalable", evaluar);
    window.addEventListener("appinstalled", instalada);
    window.addEventListener(INSTALADA, instalada);
    return () => {
      window.removeEventListener("fs-instalable", evaluar);
      window.removeEventListener("appinstalled", instalada);
      window.removeEventListener(INSTALADA, instalada);
    };
  }, []);

  async function agregar(): Promise<void> {
    const evento = window.__fsInstalar;
    if (situacion === "instalable" && evento) {
      // El evento sirve una sola vez: si dice que no, la próxima van los pasos
      // del menú, que siguen funcionando.
      window.__fsInstalar = null;
      try {
        await evento.prompt();
        const { outcome } = await evento.userChoice;
        if (outcome === "accepted") {
          // Que se vayan todos los botones de la página, no sólo éste.
          window.dispatchEvent(new Event(INSTALADA));
        } else {
          setSituacion(situacionActual());
        }
      } catch {
        setSituacion(situacionActual());
        setPasosAbiertos(true);
      }
      return;
    }
    setPasosAbiertos(true);
  }

  return {
    situacion,
    agregar,
    // Directo en el `<body>`: el pie usa la paleta original, y adentro de él
    // el diálogo salía blanco en el tema oscuro. Oculto no se dibuja nada, y
    // así esto no corre nunca en el servidor, donde no hay `document`.
    pasos:
      situacion === "oculto"
        ? null
        : createPortal(
            <PasosParaAgregar
              situacion={situacion}
              abierto={pasosAbiertos}
              onCerrar={() => setPasosAbiertos(false)}
            />,
            document.body,
          ),
  };
}

function Paso({
  numero,
  icono,
  children,
}: {
  numero: number;
  icono?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-municipal-50 text-sm font-semibold text-municipal-700">
        {numero}
      </span>
      <span className="pt-0.5 text-sm leading-relaxed text-slate-700">
        {children}
        {icono && (
          <span className="ml-1.5 inline-flex translate-y-1 text-municipal-600">
            {icono}
          </span>
        )}
      </span>
    </li>
  );
}

function PasosParaAgregar({
  situacion,
  abierto,
  onCerrar,
}: {
  situacion: Situacion;
  abierto: boolean;
  onCerrar: () => void;
}) {
  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Agregar al inicio del celular"
      descripcion="Queda como un ícono más, y se abre como una app."
    >
      {situacion === "app-interna" ? (
        <ol className="space-y-4">
          <Paso numero={1}>
            Estás viendo la página dentro de Instagram o Facebook, y desde ahí
            no se puede. Tocá los tres puntitos de arriba a la derecha y elegí{" "}
            <strong>«Abrir en el navegador»</strong>.
          </Paso>
          <Paso numero={2}>
            Ya en el navegador, volvé a tocar{" "}
            <strong>«Agregar al inicio»</strong>.
          </Paso>
        </ol>
      ) : situacion === "iphone" ? (
        <ol className="space-y-4">
          <Paso numero={1} icono={<IconoCompartirIos className="size-5" />}>
            Tocá el botón <strong>Compartir</strong>: en Safari está abajo, en
            el medio; en Chrome, arriba a la derecha.
          </Paso>
          <Paso numero={2} icono={<IconoAgregarAInicio className="size-5" />}>
            Bajá un poco y elegí <strong>«Agregar a inicio»</strong> (en algunos
            iPhone dice «Agregar a pantalla de inicio»).
          </Paso>
          <Paso numero={3}>
            Tocá <strong>«Agregar»</strong>, arriba a la derecha. El ícono de
            Ferias SMT queda en tu pantalla de inicio.
          </Paso>
        </ol>
      ) : (
        <ol className="space-y-4">
          <Paso numero={1}>
            Tocá el menú del navegador: los <strong>tres puntitos</strong>,
            arriba a la derecha (en Samsung Internet son tres rayitas abajo).
          </Paso>
          <Paso numero={2}>
            Elegí <strong>«Agregar a pantalla principal»</strong> o{" "}
            <strong>«Instalar aplicación»</strong>.
          </Paso>
          <Paso numero={3}>
            Confirmá con <strong>«Agregar»</strong> o{" "}
            <strong>«Instalar»</strong>. El ícono de Ferias SMT queda en tu
            pantalla de inicio.
          </Paso>
        </ol>
      )}
      <div className="mt-6 flex justify-end">
        <Boton variante="contorno" tamanio="sm" onClick={onCerrar}>
          Entendido
        </Boton>
      </div>
    </Dialogo>
  );
}

/** Para el pie del sitio público: un enlace discreto, sobre fondo oscuro. */
export function EnlaceAgregarAlInicio({ className }: { className?: string }) {
  const { situacion, agregar, pasos } = useAgregarAlInicio();
  if (situacion === "oculto") return null;

  return (
    <>
      <button
        type="button"
        onClick={agregar}
        className={cn(
          "inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/20 transition-colors hover:bg-white/15",
          className,
        )}
      >
        <IconoCelular className="size-4" />
        Agregar al inicio del celular
      </button>
      {pasos}
    </>
  );
}

const CLAVE_DESCARTADA = "fs-inicio-descartado";

/**
 * Para Mi stand: el feriante es el que más vuelve, así que se le ofrece con
 * una tarjeta. Si dice «Ahora no», no vuelve a aparecer en ese teléfono.
 */
export function TarjetaAgregarAlInicio() {
  const { situacion, agregar, pasos } = useAgregarAlInicio();
  const [descartada, setDescartada] = useState(true);

  useEffect(() => {
    try {
      setDescartada(localStorage.getItem(CLAVE_DESCARTADA) === "1");
    } catch {
      // Sin almacenamiento (algunas navegaciones privadas): se ofrece igual.
      setDescartada(false);
    }
  }, []);

  if (situacion === "oculto" || descartada) return null;

  function descartar(): void {
    setDescartada(true);
    try {
      localStorage.setItem(CLAVE_DESCARTADA, "1");
    } catch {
      // Vale para esta visita y nada más.
    }
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-municipal-100 bg-municipal-50 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-superficie text-municipal-600 shadow-sm">
        <IconoCelular className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-slate-900">
          Tené tu stand en el celular
        </p>
        <p className="mt-0.5 text-sm text-slate-600">
          Agregá Ferias SMT al inicio y entrá con un toque, como a cualquier
          app.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Boton tamanio="sm" onClick={agregar}>
            Agregar al inicio
          </Boton>
          <Boton variante="fantasma" tamanio="sm" onClick={descartar}>
            Ahora no
          </Boton>
        </div>
      </div>
      {pasos}
    </div>
  );
}
