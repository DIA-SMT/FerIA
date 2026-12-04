"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  destinoVisible,
  movimientoReducido,
  sacudir,
  volar,
} from "@/components/lista/vuelo";
import {
  agregar as agregarALista,
  cambiarCantidad as cambiarCantidadEnLista,
  conRevision,
  leerListas,
  marcarConsultada as marcarListaConsultada,
  MAXIMO_DE_LINEAS,
  quitar as quitarDeLista,
  sinVencidas,
  unidadesTotales,
  vaciar as vaciarLista,
  type LineaDeLista,
  type LineaNueva,
  type Listas,
  type ProductoRevisado,
  type StandDeLaLista,
} from "@/lib/lista";
import { conEleccion } from "@/lib/variantes-del-producto";

/**
 * El estado de «Tu lista» en el navegador (la lógica está en
 * `src/lib/lista.ts`).
 *
 * Se monta en el layout público sólo con los pedidos apagados: con pedidos,
 * el que junta productos es el carrito. Fuera del proveedor `useLista()`
 * devuelve `null` y no aparece ningún botón de la lista —en Mi stand, por
 * ejemplo—.
 *
 * Además del estado dibuja un anuncio para lectores de pantalla cada vez que
 * se agrega algo, porque la foto que vuela no la ve todo el mundo. El panel
 * (`PanelLista`) lo monta el layout, adentro de éste.
 */

type LineaElegida = Pick<LineaDeLista, "productoId" | "eleccion">;

interface ValorContexto {
  listas: Listas;
  /** `false` hasta que se leyó el navegador, para no parpadear. */
  listo: boolean;
  /**
   * Productos que van volando hacia la bolsa (ver `vuelo.ts`). El número de
   * la bolsa los suma recién cuando llegan.
   */
  enVuelo: number;
  /**
   * Suma uno. `origen` es el botón que se tocó: la foto de su producto es la
   * que vuela. `false` si la lista de ese feriante está llena.
   */
  agregar: (
    stand: StandDeLaLista,
    linea: LineaNueva,
    origen?: Element | null,
  ) => boolean;
  cambiarCantidad: (
    slug: string,
    linea: LineaElegida,
    cantidad: number,
  ) => void;
  quitar: (slug: string, linea: LineaElegida) => void;
  vaciar: (slug: string) => void;
  marcarConsultada: (slug: string) => void;
  /** Aplica lo que dijo el servidor; devuelve los nombres de lo que se sacó. */
  revisar: (
    enviados: readonly string[],
    revisados: readonly ProductoRevisado[],
  ) => string[];
  panelAbierto: boolean;
  abrirPanel: () => void;
  cerrarPanel: () => void;
}

const Contexto = createContext<ValorContexto | null>(null);

/**
 * Otra clave que la del carrito (`feria:carrito:v1`): son dos cosas y no se
 * tienen que pisar. La versión va en la clave por lo mismo que allá.
 */
const CLAVE = "feria:lista:v1";

/** Cada cuánto se miran los vencimientos con la página abierta. */
const CADA_CUANTO_SE_BARRE_MS = 60_000;

function leerDelNavegador(): Listas {
  // Puede tirar: modo privado, almacenamiento bloqueado, JSON roto.
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    return crudo ? leerListas(JSON.parse(crudo), Date.now()) : {};
  } catch {
    return {};
  }
}

function guardarEnNavegador(listas: Listas): void {
  try {
    if (Object.keys(listas).length === 0) {
      window.localStorage.removeItem(CLAVE);
      return;
    }
    const texto = JSON.stringify(listas);
    // Sin cambios no se escribe: escribir avisa a las otras pestañas, que
    // releen y volverían a escribir.
    if (window.localStorage.getItem(CLAVE) !== texto) {
      window.localStorage.setItem(CLAVE, texto);
    }
  } catch {
    // Sin almacenamiento la lista anda igual hasta que se recargue.
  }
}

function unidades(cantidad: number): string {
  return `${cantidad} ${cantidad === 1 ? "producto" : "productos"}`;
}

export function ProveedorLista({ children }: { children: ReactNode }) {
  const [listas, setListas] = useState<Listas>({});
  const [listo, setListo] = useState(false);
  const [enVuelo, setEnVuelo] = useState(0);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [anuncio, setAnuncio] = useState("");

  // Lo último que se escribió, para poder calcular sobre eso dentro de un
  // mismo toque (agregar tiene que saber en el acto si entró).
  const actuales = useRef<Listas>({});
  const cambiar = useCallback((nuevas: Listas) => {
    actuales.current = nuevas;
    setListas(nuevas);
  }, []);

  // En un efecto y no en el estado inicial: el servidor no tiene
  // localStorage, y el primer dibujo tiene que coincidir con el suyo.
  useEffect(() => {
    cambiar(leerDelNavegador());
    setListo(true);
  }, [cambiar]);

  useEffect(() => {
    if (listo) guardarEnNavegador(listas);
  }, [listas, listo]);

  // Lo que cambia en otra pestaña se ve en ésta.
  useEffect(() => {
    const alCambiar = (evento: StorageEvent) => {
      if (evento.key === CLAVE || evento.key === null) {
        cambiar(leerDelNavegador());
      }
    };
    window.addEventListener("storage", alCambiar);
    return () => window.removeEventListener("storage", alCambiar);
  }, [cambiar]);

  // Las que vencen mientras la página está abierta se van solas. También al
  // volver a la pestaña, que en el celular puede haber estado horas quieta.
  const barrer = useCallback(() => {
    const vigentes = sinVencidas(actuales.current, Date.now());
    if (vigentes !== actuales.current) cambiar(vigentes);
  }, [cambiar]);
  useEffect(() => {
    if (!listo) return;
    const intervalo = window.setInterval(barrer, CADA_CUANTO_SE_BARRE_MS);
    document.addEventListener("visibilitychange", barrer);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", barrer);
    };
  }, [listo, barrer]);

  // El anuncio se borra y se vuelve a poner: el mismo texto dos veces
  // seguidas no se volvería a leer.
  const anunciar = useCallback((texto: string) => {
    setAnuncio("");
    window.requestAnimationFrame(() => setAnuncio(texto));
  }, []);

  const agregar = useCallback<ValorContexto["agregar"]>(
    (stand, linea, origen) => {
      const previas = actuales.current;
      const nuevas = agregarALista(previas, stand, linea, Date.now());
      if (!nuevas) {
        anunciar(
          `Tu lista de ${stand.emprendimiento} ya tiene ${MAXIMO_DE_LINEAS} productos distintos: consultá por esos primero.`,
        );
        return false;
      }

      const total = unidadesTotales(nuevas);
      // En el tope de unidades no suma nada, y no hay nada que hacer volar.
      const vuela =
        total > unidadesTotales(previas) &&
        origen != null &&
        !movimientoReducido();
      if (vuela) setEnVuelo((cuantos) => cuantos + 1);
      cambiar(nuevas);
      anunciar(
        `Se agregó ${conEleccion(linea.nombre, linea.eleccion)} a tu lista (${unidades(total)}).`,
      );

      if (vuela && origen) {
        // Al cuadro siguiente: la primera vez la bolsa recién aparece con
        // este mismo cambio.
        window.requestAnimationFrame(() => {
          const aterrizar = () =>
            setEnVuelo((cuantos) => Math.max(cuantos - 1, 0));
          const destino = destinoVisible();
          const arranco =
            destino !== null &&
            volar(origen, destino, () => {
              aterrizar();
              sacudir(destino);
            });
          if (!arranco) aterrizar();
        });
      }
      return true;
    },
    [anunciar, cambiar],
  );

  const cambiarCantidad = useCallback<ValorContexto["cambiarCantidad"]>(
    (slug, linea, cantidad) =>
      cambiar(
        cambiarCantidadEnLista(
          actuales.current,
          slug,
          linea,
          cantidad,
          Date.now(),
        ),
      ),
    [cambiar],
  );

  const quitar = useCallback<ValorContexto["quitar"]>(
    (slug, linea) =>
      cambiar(quitarDeLista(actuales.current, slug, linea, Date.now())),
    [cambiar],
  );

  const vaciar = useCallback<ValorContexto["vaciar"]>(
    (slug) => cambiar(vaciarLista(actuales.current, slug)),
    [cambiar],
  );

  const marcarConsultada = useCallback<ValorContexto["marcarConsultada"]>(
    (slug) =>
      cambiar(marcarListaConsultada(actuales.current, slug, Date.now())),
    [cambiar],
  );

  const revisar = useCallback<ValorContexto["revisar"]>(
    (enviados, revisados) => {
      const resultado = conRevision(actuales.current, enviados, revisados);
      cambiar(resultado.listas);
      return resultado.quitados;
    },
    [cambiar],
  );

  const abrirPanel = useCallback(() => {
    barrer();
    setPanelAbierto(true);
  }, [barrer]);
  const cerrarPanel = useCallback(() => setPanelAbierto(false), []);

  const valor = useMemo<ValorContexto>(
    () => ({
      listas,
      listo,
      enVuelo,
      agregar,
      cambiarCantidad,
      quitar,
      vaciar,
      marcarConsultada,
      revisar,
      panelAbierto,
      abrirPanel,
      cerrarPanel,
    }),
    [
      listas,
      listo,
      enVuelo,
      agregar,
      cambiarCantidad,
      quitar,
      vaciar,
      marcarConsultada,
      revisar,
      panelAbierto,
      abrirPanel,
      cerrarPanel,
    ],
  );

  return (
    <Contexto.Provider value={valor}>
      {children}
      <p role="status" aria-live="polite" className="sr-only">
        {anuncio}
      </p>
    </Contexto.Provider>
  );
}

/** `null` fuera de `ProveedorLista`: ahí la lista no existe. */
export function useLista(): ValorContexto | null {
  return useContext(Contexto);
}

/** Cuántos productos hay en todas las listas; 0 mientras se leen. */
export function useUnidadesDeLaLista(): number {
  const lista = useLista();
  return lista?.listo ? unidadesTotales(lista.listas) : 0;
}
