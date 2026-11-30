"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  marcarRecorridoVisto,
  noMostrarMasRecorridos,
  volverAMostrarRecorridos,
} from "@/actions/recorridos";
import { Boton } from "@/components/ui/boton";
import { Dialogo } from "@/components/ui/dialogo";
import { IconoAyuda, IconoTilde } from "@/components/ui/iconos";
import {
  pasosEnPantalla,
  RecorridoGuiado,
  type FinDelRecorrido,
} from "@/components/ui/recorrido-guiado";
import { cn } from "@/lib/cn";
import {
  coincideLaRuta,
  NO_MOSTRAR_MAS,
  recorridoQueArranca,
  type PasoDeRecorrido,
  type Recorrido,
} from "@/lib/recorridos";

/*
  Los recorridos guiados de un panel (ver `src/lib/recorridos.ts`).

  El proveedor va en el layout del panel: mira en qué página se está, arranca
  solo el recorrido de esa página la primera vez y guarda en la cuenta lo que
  ya se vio. «Ayuda» los lista todos para volver a verlos.

  Para abrir uno de otra página, «Ayuda» navega a esa página con
  `?recorrido=<id>`, y al llegar arranca ese aunque ya se haya visto.
*/

/** Lo que tarda en arrancar solo: que la página termine de acomodarse. */
const ESPERA_AL_LLEGAR = 700;

interface ValorRecorridos {
  recorridos: readonly Recorrido[];
  vistos: readonly string[];
  /** Abre uno desde «Ayuda»: acá mismo o en su página. */
  ver: (recorrido: Recorrido) => void;
  volverAMostrar: () => void;
}

const ContextoRecorridos = createContext<ValorRecorridos | null>(null);

interface Abierto {
  recorrido: Recorrido;
  pasos: PasoDeRecorrido[];
}

export function ProveedorRecorridos({
  recorridos,
  vistos: vistosIniciales,
  children,
}: {
  /** Los de esta cuenta, de `recorridosPara`. */
  recorridos: readonly Recorrido[];
  vistos: readonly string[];
  children: ReactNode;
}) {
  const ruta = usePathname();
  const router = useRouter();
  const [vistos, setVistos] = useState<readonly string[]>(vistosIniciales);
  const [abierto, setAbierto] = useState<Abierto | null>(null);

  // Para leerlos al llegar a una página sin volver a arrancar el efecto cada
  // vez que se marca uno: si no, al saltear la bienvenida arrancaría solo el
  // de la sección, en la misma pantalla y sin que nadie lo pida. Lo mismo con
  // la lista: el layout la vuelve a mandar cada vez que una acción refresca
  // la página, y eso no es llegar a una página.
  const vistosRef = useRef(vistos);
  const recorridosRef = useRef(recorridos);
  useEffect(() => {
    vistosRef.current = vistos;
    recorridosRef.current = recorridos;
  }, [vistos, recorridos]);

  const marcar = useCallback((marca: string) => {
    setVistos((actuales) =>
      actuales.includes(marca) ? actuales : [...actuales, marca],
    );
    // Si no se guarda, la próxima vez vuelve a aparecer y se saltea de nuevo:
    // no vale la pena interrumpir a nadie por eso.
    const guardar =
      marca === NO_MOSTRAR_MAS
        ? noMostrarMasRecorridos()
        : marcarRecorridoVisto(marca);
    guardar.catch(() => undefined);
  }, []);

  /** Lo abre si en esta pantalla hay algo para mostrar. */
  const abrir = useCallback((recorrido: Recorrido): boolean => {
    if (document.querySelector("dialog[open]")) return false;
    const pasos = pasosEnPantalla(recorrido);
    if (pasos.length === 0) return false;
    setAbierto({ recorrido, pasos });
    return true;
  }, []);

  // Al llegar a una página: el que se pidió desde «Ayuda», o el que toca.
  useEffect(() => {
    setAbierto(null);

    const pedido = new URLSearchParams(window.location.search).get("recorrido");
    if (pedido) {
      const url = new URL(window.location.href);
      url.searchParams.delete("recorrido");
      window.history.replaceState(window.history.state, "", url);
    }

    const lista = recorridosRef.current;
    const elegido = pedido
      ? lista.find(
          (recorrido) =>
            recorrido.id === pedido && coincideLaRuta(recorrido.ruta, ruta),
        )
      : recorridoQueArranca(lista, ruta, vistosRef.current);
    if (!elegido) return;

    const espera = window.setTimeout(() => abrir(elegido), ESPERA_AL_LLEGAR);
    return () => window.clearTimeout(espera);
  }, [ruta, abrir]);

  const terminar = useCallback(
    (fin: FinDelRecorrido) => {
      const actual = abierto?.recorrido;
      setAbierto(null);
      if (!actual) return;

      marcar(actual.id);
      if (fin.tipo === "no-mostrar-mas") marcar(NO_MOSTRAR_MAS);

      if (fin.tipo === "siguiente") {
        const siguiente = recorridos.find((r) => r.id === fin.id);
        // Un cuadro después, para que el globo nuevo arranque de cero.
        if (siguiente) requestAnimationFrame(() => abrir(siguiente));
      } else if (fin.tipo === "ir") {
        router.push(fin.href);
      }
    },
    [abierto, marcar, recorridos, abrir, router],
  );

  const ver = useCallback(
    (recorrido: Recorrido) => {
      if (coincideLaRuta(recorrido.ruta, ruta)) {
        // Después de que se cierre «Ayuda», que es un `<dialog>`.
        window.setTimeout(() => abrir(recorrido), 150);
      } else if (!recorrido.ruta.includes("*")) {
        router.push(`${recorrido.ruta}?recorrido=${recorrido.id}`);
      }
    },
    [ruta, abrir, router],
  );

  const volverAMostrar = useCallback(() => {
    setVistos((actuales) =>
      actuales.filter((marca) => marca !== NO_MOSTRAR_MAS),
    );
    volverAMostrarRecorridos().catch(() => undefined);
  }, []);

  return (
    <ContextoRecorridos.Provider
      value={{ recorridos, vistos, ver, volverAMostrar }}
    >
      {children}
      {abierto && (
        <RecorridoGuiado
          key={abierto.recorrido.id}
          recorrido={abierto.recorrido}
          pasos={abierto.pasos}
          onTerminar={terminar}
        />
      )}
    </ContextoRecorridos.Provider>
  );
}

/** El botón «Ayuda» del encabezado, con la lista de recorridos. */
export function BotonAyuda({ className }: { className?: string }) {
  const contexto = useContext(ContextoRecorridos);
  const ruta = usePathname();
  const [listaAbierta, setListaAbierta] = useState(false);

  if (!contexto) return null;
  const { recorridos, vistos, ver, volverAMostrar } = contexto;

  const deEstaPagina = recorridos.filter((recorrido) =>
    coincideLaRuta(recorrido.ruta, ruta),
  );
  const otros = recorridos.filter(
    (recorrido) =>
      !coincideLaRuta(recorrido.ruta, ruta) && !recorrido.ruta.includes("*"),
  );
  const apagados = vistos.includes(NO_MOSTRAR_MAS);

  function elegir(recorrido: Recorrido): void {
    setListaAbierta(false);
    ver(recorrido);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setListaAbierta(true)}
        data-recorrido="ayuda"
        aria-label="Ayuda: recorridos guiados"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900",
          className,
        )}
      >
        <IconoAyuda className="size-4" />
        {/* En el celular, sólo el ícono, como «Salir»: con el texto el
            encabezado no entra y el nombre del municipio se pisa con el tema. */}
        <span className="hidden sm:inline">Ayuda</span>
      </button>

      <Dialogo
        abierto={listaAbierta}
        onCerrar={() => setListaAbierta(false)}
        titulo="Ayuda"
        descripcion="Recorridas cortas con Migue por cada parte del panel. Elegí una para verla."
      >
        <div className="space-y-6">
          {deEstaPagina.length > 0 && (
            <ListaDeRecorridos
              titulo="En esta pantalla"
              recorridos={deEstaPagina}
              vistos={vistos}
              onElegir={elegir}
            />
          )}
          {otros.length > 0 && (
            <ListaDeRecorridos
              titulo={deEstaPagina.length > 0 ? "Otras secciones" : undefined}
              recorridos={otros}
              vistos={vistos}
              onElegir={elegir}
            />
          )}

          {apagados && (
            <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600 ring-1 ring-slate-200">
              Elegiste que no aparezcan solos.{" "}
              <button
                type="button"
                onClick={volverAMostrar}
                className="font-medium text-municipal-600 underline underline-offset-2 hover:text-municipal-700"
              >
                Que vuelvan a aparecer
              </button>
            </p>
          )}
        </div>
      </Dialogo>
    </>
  );
}

function ListaDeRecorridos({
  titulo,
  recorridos,
  vistos,
  onElegir,
}: {
  titulo?: string;
  recorridos: readonly Recorrido[];
  vistos: readonly string[];
  onElegir: (recorrido: Recorrido) => void;
}) {
  return (
    <section>
      {titulo && (
        <h3 className="mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          {titulo}
        </h3>
      )}
      <ul className="divide-y divide-slate-100">
        {recorridos.map((recorrido) => (
          <li key={recorrido.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 font-medium text-slate-900">
                {recorrido.titulo}
                {vistos.includes(recorrido.id) && (
                  <span className="inline-flex items-center gap-1 text-xs font-normal text-emerald-700">
                    <IconoTilde className="size-3.5" />
                    Vista
                  </span>
                )}
              </p>
              <p className="text-sm text-slate-500">{recorrido.descripcion}</p>
            </div>
            <Boton
              variante="contorno"
              tamanio="sm"
              onClick={() => onElegir(recorrido)}
            >
              Ver
            </Boton>
          </li>
        ))}
      </ul>
    </section>
  );
}
