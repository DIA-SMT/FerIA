"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import {
  elegirPropuestaDeLogo,
  generarPropuestasDeLogo,
} from "@/actions/logo-con-migue";
import { Alerta } from "@/components/ui/alerta";
import { Boton, BotonLink } from "@/components/ui/boton";
import { BORDE_NORMAL, ESTILO_CONTROL } from "@/components/ui/campo";
import { IconoLapiz, IconoTildeCirculo } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import {
  COLORES_DE_MUESTRA,
  DIAS_DEL_PERIODO_DE_LOGOS,
  FORMAS,
  inicialesDe,
  MAXIMO_COLORES,
  MAXIMO_SENSACIONES,
  PROPUESTAS_POR_TANDA,
  SENSACIONES,
  SIMBOLOS,
  TANDAS_DE_LOGOS_POR_PERIODO,
  TIPOGRAFIAS,
  type FormaDelLogo,
  type RespuestasDelLogo,
  type SimboloDelLogo,
  type TipografiaDelLogo,
} from "@/lib/logo-con-migue";
import { urlPublica } from "@/lib/media";
import { cuandoPuedeOtra } from "@/lib/publicidad";

/*
  «Crear mi logo con Migue», paso a paso.

  Las preguntas las escribe la pantalla y no el modelo, como la primera de
  «Calcular con Migue»: son siempre las mismas, así que aparecen al instante y
  no se pagan. Lo único que va a la IA es el pedido final, y ahí sí se paga
  cada propuesta.

  Cada respuesta queda como un globo del emprendedor, con «Cambiar» para
  volver a esa pregunta sin perder las demás.
*/

/** Las respuestas mientras las va completando: lo que falta, en `null`. */
interface Borrador {
  representa: string;
  sensaciones: string[];
  colores: string[];
  coloresLibre: string;
  tipografia: TipografiaDelLogo | null;
  simbolo: SimboloDelLogo | null;
  simboloDetalle: string;
  forma: FormaDelLogo | null;
}

const VACIO: Borrador = {
  representa: "",
  sensaciones: [],
  colores: [],
  coloresLibre: "",
  tipografia: null,
  simbolo: null,
  simboloDetalle: "",
  forma: null,
};

/** Las cinco preguntas; la sexta posición es «listo para pedir». */
const CANTIDAD_DE_PREGUNTAS = 5;
const LISTO = CANTIDAD_DE_PREGUNTAS;

function completo(borrador: Borrador): RespuestasDelLogo | null {
  const { tipografia, simbolo, forma } = borrador;
  if (borrador.representa.trim().length < 3 || !tipografia || !simbolo || !forma) {
    return null;
  }
  return {
    ...borrador,
    sensaciones: borrador.sensaciones as RespuestasDelLogo["sensaciones"],
    tipografia,
    simbolo,
    forma,
  };
}

// ---------------------------------------------------------------------------
// Los globos
// ---------------------------------------------------------------------------

function CaraDeMigue() {
  return (
    <span className="paleta-original size-10 shrink-0 overflow-hidden rounded-full bg-municipal-500">
      <Image
        src="/migue-cara.webp"
        alt=""
        width={320}
        height={320}
        className="size-full object-cover"
      />
    </span>
  );
}

function DiceMigue({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <CaraDeMigue />
      <div className="min-w-0 rounded-2xl rounded-tl-sm bg-slate-100 px-4 py-3 text-sm whitespace-pre-line text-slate-800">
        {children}
      </div>
    </div>
  );
}

function Responde({
  children,
  onCambiar,
  deshabilitado,
}: {
  children: ReactNode;
  onCambiar: () => void;
  deshabilitado?: boolean;
}) {
  return (
    <div className="ml-12 flex flex-col items-end gap-1">
      <div className="max-w-full rounded-2xl rounded-tr-sm bg-municipal-500 px-4 py-2.5 text-sm text-white">
        {children}
      </div>
      <button
        type="button"
        onClick={onCambiar}
        disabled={deshabilitado}
        className="inline-flex items-center gap-1 text-xs font-medium text-municipal-700 hover:text-municipal-800 disabled:opacity-50"
      >
        <IconoLapiz className="size-3" />
        Cambiar
      </button>
    </div>
  );
}

/** Una opción para tocar: nombre, una línea y, si hace falta, una muestra. */
function Opcion({
  elegida,
  onClick,
  nombre,
  descripcion,
  muestra,
}: {
  elegida: boolean;
  onClick: () => void;
  nombre: string;
  descripcion: string;
  muestra?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ring-1 transition-colors",
        elegida
          ? "bg-municipal-50 ring-municipal-500"
          : "bg-superficie ring-slate-200 hover:bg-slate-50",
      )}
    >
      {muestra}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-900">
          {nombre}
        </span>
        <span className="block text-xs text-slate-500">{descripcion}</span>
      </span>
      {elegida && (
        <IconoTildeCirculo className="size-5 shrink-0 text-municipal-600" />
      )}
    </button>
  );
}

const FIGURA_DE_LA_FORMA: Record<FormaDelLogo, string> = {
  CIRCULAR: "rounded-full border-2 border-slate-500",
  CUADRADA: "rounded-md border-2 border-slate-500",
  LIBRE: "rounded-md border-2 border-dashed border-slate-300",
};

// ---------------------------------------------------------------------------
// La pantalla
// ---------------------------------------------------------------------------

export function CrearLogoConMigue({
  emprendimiento,
  propuestasIniciales,
  cupoInicial,
}: {
  emprendimiento: string;
  /** Las que generó antes y todavía puede elegir. */
  propuestasIniciales: string[];
  /** Cuántas tandas le quedan al entrar y, si no le quedan, desde cuándo (ISO). */
  cupoInicial: { restantes: number; proxima: string | null };
}) {
  const [borrador, setBorrador] = useState<Borrador>(VACIO);
  // `paso` es la pregunta abierta; `hasta`, la más lejana a la que llegó. Al
  // volver a cambiar una respuesta, «Seguir» lo devuelve a donde estaba.
  const [paso, setPaso] = useState(0);
  const [hasta, setHasta] = useState(0);

  const [propuestas, setPropuestas] = useState(propuestasIniciales);
  const [elegida, setElegida] = useState<string | null>(null);
  const [cupo, setCupo] = useState(cupoInicial);
  const [aviso, setAviso] = useState<{
    tipo: "error" | "advertencia";
    texto: string;
  } | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [generando, iniciarGeneracion] = useTransition();
  const [eligiendo, iniciarEleccion] = useTransition();

  const activa = useRef<HTMLDivElement>(null);
  const resultados = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activa.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [paso]);

  const iniciales = inicialesDe(emprendimiento);
  const respuestas = completo(borrador);

  function cambiar<C extends keyof Borrador>(campo: C, valor: Borrador[C]) {
    setBorrador((actual) => ({ ...actual, [campo]: valor }));
  }

  function alternar(campo: "sensaciones" | "colores", valor: string, maximo: number) {
    setBorrador((actual) => {
      const lista = actual[campo];
      return {
        ...actual,
        [campo]: lista.includes(valor)
          ? lista.filter((otro) => otro !== valor)
          : lista.length < maximo
            ? [...lista, valor]
            : lista,
      };
    });
  }

  function seguir() {
    const siguiente = paso < hasta ? hasta : paso + 1;
    setPaso(siguiente);
    setHasta(Math.max(hasta, siguiente));
  }

  function pedir() {
    if (!respuestas) return;
    setAviso(null);
    setElegida(null);
    iniciarGeneracion(async () => {
      const estado = await generarPropuestasDeLogo(respuestas);
      if (estado.restantes !== undefined) {
        setCupo({ restantes: estado.restantes, proxima: estado.proxima ?? null });
      }
      if (!estado.ok) {
        setAviso({
          tipo: "error",
          texto: estado.mensaje ?? "No se pudieron armar las propuestas.",
        });
        return;
      }
      setPropuestas(estado.propuestas ?? []);
      if (estado.mensaje) setAviso({ tipo: "advertencia", texto: estado.mensaje });
      resultados.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function usar(ruta: string) {
    setAviso(null);
    iniciarEleccion(async () => {
      const estado = await elegirPropuestaDeLogo(ruta);
      if (!estado.ok) {
        setAviso({
          tipo: "error",
          texto: estado.mensaje ?? "No se pudo guardar el logo. Probá de nuevo.",
        });
        return;
      }
      setPropuestas([]);
      setElegida(null);
      setListo(estado.mensaje ?? "¡Listo! Tu logo nuevo quedó en revisión.");
    });
  }

  const ocupado = generando || eligiendo;

  // --- Cada pregunta: lo que dice Migue, cómo se contesta y cómo se resume ---

  const preguntas: Array<{
    dice: string;
    controles: ReactNode;
    valida: boolean;
    resumen: ReactNode;
    textoSeguir?: string;
  }> = [
    {
      dice: `¡Hola! Soy Migue y te ayudo a armar el logo de ${emprendimiento}. Son cinco preguntas cortas y después te muestro ${PROPUESTAS_POR_TANDA} propuestas para que elijas la que más te guste.\n\nPrimero: ¿qué hacés y qué querés que sienta la gente cuando vea tu logo?`,
      valida: borrador.representa.trim().length >= 3,
      controles: (
        <div className="space-y-3">
          <textarea
            aria-label="Qué hacés y qué querés transmitir"
            value={borrador.representa}
            onChange={(evento) => cambiar("representa", evento.target.value)}
            maxLength={300}
            rows={3}
            placeholder="Ej. Hago alfajores caseros con la receta de mi abuela. Quiero que se sienta casero y de confianza."
            className={cn(ESTILO_CONTROL, BORDE_NORMAL)}
          />
          <div>
            <p className="text-xs font-medium text-slate-600">
              Si querés, tocá hasta {MAXIMO_SENSACIONES} palabras que lo digan:
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {SENSACIONES.map((sensacion) => {
                const tocada = borrador.sensaciones.includes(sensacion);
                return (
                  <button
                    key={sensacion}
                    type="button"
                    aria-pressed={tocada}
                    disabled={
                      !tocada && borrador.sensaciones.length >= MAXIMO_SENSACIONES
                    }
                    onClick={() =>
                      alternar("sensaciones", sensacion, MAXIMO_SENSACIONES)
                    }
                    className={cn(
                      "rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition-colors disabled:opacity-40",
                      tocada
                        ? "bg-municipal-500 text-white ring-municipal-500"
                        : "bg-municipal-50 text-municipal-700 ring-municipal-200 hover:bg-municipal-100",
                    )}
                  >
                    {sensacion}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ),
      resumen: (
        <>
          {borrador.representa.trim()}
          {borrador.sensaciones.length > 0 && (
            <span className="mt-1 block text-white/80">
              {borrador.sensaciones.join(" · ")}
            </span>
          )}
        </>
      ),
    },
    {
      dice: `¿Qué colores te gustan para tu marca? Tocá hasta ${MAXIMO_COLORES}. Si el tuyo no está, escribilo abajo. Y si no sabés, seguí: los elijo según tu rubro.`,
      valida: true,
      textoSeguir:
        borrador.colores.length === 0 && !borrador.coloresLibre.trim()
          ? "Que los elija Migue"
          : undefined,
      controles: (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {COLORES_DE_MUESTRA.map((color) => {
              const tocado = borrador.colores.includes(color.nombre);
              return (
                <button
                  key={color.nombre}
                  type="button"
                  aria-pressed={tocado}
                  disabled={!tocado && borrador.colores.length >= MAXIMO_COLORES}
                  onClick={() => alternar("colores", color.nombre, MAXIMO_COLORES)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-medium text-slate-800 ring-1 transition-colors disabled:opacity-40",
                    tocado
                      ? "bg-municipal-50 ring-2 ring-municipal-500"
                      : "bg-superficie ring-slate-200 hover:bg-slate-50",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-6 shrink-0 rounded-full ring-1 ring-slate-900/15"
                    style={{ backgroundColor: color.hex }}
                  />
                  {color.nombre}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            aria-label="Otro color o una combinación"
            value={borrador.coloresLibre}
            onChange={(evento) => cambiar("coloresLibre", evento.target.value)}
            maxLength={80}
            placeholder="Otro color o una combinación. Ej. verde oliva y crema"
            className={cn(ESTILO_CONTROL, BORDE_NORMAL)}
          />
        </div>
      ),
      resumen:
        [borrador.colores.join(", "), borrador.coloresLibre.trim()]
          .filter(Boolean)
          .join(" · ") || "Que los elija Migue",
    },
    {
      dice: "¿Cómo te imaginás las letras del nombre?",
      valida: borrador.tipografia !== null,
      controles: (
        <div role="radiogroup" aria-label="Letras del nombre" className="grid gap-2">
          {(Object.keys(TIPOGRAFIAS) as TipografiaDelLogo[]).map((clave) => (
            <Opcion
              key={clave}
              elegida={borrador.tipografia === clave}
              onClick={() => cambiar("tipografia", clave)}
              nombre={TIPOGRAFIAS[clave].nombre}
              descripcion={TIPOGRAFIAS[clave].descripcion}
              muestra={
                <span
                  aria-hidden="true"
                  className="w-32 shrink-0 truncate text-lg text-slate-800 sm:w-44"
                  style={{ fontFamily: TIPOGRAFIAS[clave].fuente }}
                >
                  {emprendimiento}
                </span>
              }
            />
          ))}
        </div>
      ),
      resumen: borrador.tipografia ? TIPOGRAFIAS[borrador.tipografia].nombre : "",
    },
    {
      dice: "¿Tu logo lleva un dibujo, va sólo con el nombre o con las iniciales?",
      valida: borrador.simbolo !== null,
      controles: (
        <div className="space-y-3">
          <div role="radiogroup" aria-label="Qué lleva el logo" className="grid gap-2">
            {(Object.keys(SIMBOLOS) as SimboloDelLogo[]).map((clave) => (
              <Opcion
                key={clave}
                elegida={borrador.simbolo === clave}
                onClick={() => cambiar("simbolo", clave)}
                nombre={SIMBOLOS[clave].nombre}
                descripcion={
                  clave === "INICIALES" && iniciales
                    ? `«${iniciales}» grande y el nombre más chico.`
                    : SIMBOLOS[clave].descripcion
                }
              />
            ))}
          </div>
          {borrador.simbolo === "ICONO" && (
            <input
              type="text"
              aria-label="Qué dibujo"
              value={borrador.simboloDetalle}
              onChange={(evento) => cambiar("simboloDetalle", evento.target.value)}
              maxLength={80}
              placeholder="¿Qué dibujo? Ej. una empanada, una hoja, un mate"
              className={cn(ESTILO_CONTROL, BORDE_NORMAL)}
            />
          )}
        </div>
      ),
      resumen: borrador.simbolo
        ? borrador.simbolo === "ICONO" && borrador.simboloDetalle.trim()
          ? `${SIMBOLOS.ICONO.nombre}: ${borrador.simboloDetalle.trim()}`
          : SIMBOLOS[borrador.simbolo].nombre
        : "",
    },
    {
      dice: "Por último, ¿qué forma te gusta?",
      valida: borrador.forma !== null,
      controles: (
        <div role="radiogroup" aria-label="Forma del logo" className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(FORMAS) as FormaDelLogo[]).map((clave) => (
            <Opcion
              key={clave}
              elegida={borrador.forma === clave}
              onClick={() => cambiar("forma", clave)}
              nombre={FORMAS[clave].nombre}
              descripcion={FORMAS[clave].descripcion}
              muestra={
                <span
                  aria-hidden="true"
                  className={cn("size-8 shrink-0", FIGURA_DE_LA_FORMA[clave])}
                />
              }
            />
          ))}
        </div>
      ),
      resumen: borrador.forma ? FORMAS[borrador.forma].nombre : "",
    },
  ];

  const cuandoOtra = cupo.proxima
    ? cuandoPuedeOtra(new Date(cupo.proxima))
    : "en unos días";

  return (
    <div className="space-y-5">
      {/* Sin tandas y sin propuestas para elegir: que lo sepa antes de
          contestar las cinco preguntas, no al final. */}
      {cupo.restantes === 0 && propuestas.length === 0 && !listo && (
        <Alerta tipo="advertencia">
          {`Ya pediste las ${TANDAS_DE_LOGOS_POR_PERIODO} tandas de propuestas de los últimos ${DIAS_DEL_PERIODO_DE_LOGOS} días. Vas a poder pedir otra ${cuandoOtra}. Mientras tanto, podés subir tu logo desde Mi stand.`}
        </Alerta>
      )}

      {preguntas.map((pregunta, indice) => {
        if (indice === paso) {
          return (
            <div key={indice} ref={activa} className="space-y-3" aria-live="polite">
              <DiceMigue>{pregunta.dice}</DiceMigue>
              <div className="ml-13 space-y-3">
                {pregunta.controles}
                <div className="flex flex-wrap gap-2">
                  <Boton
                    type="button"
                    onClick={seguir}
                    disabled={!pregunta.valida || ocupado}
                  >
                    {pregunta.textoSeguir ?? "Seguir"}
                  </Boton>
                  {indice > 0 && (
                    <Boton
                      type="button"
                      variante="fantasma"
                      onClick={() => setPaso(indice - 1)}
                      disabled={ocupado}
                    >
                      Atrás
                    </Boton>
                  )}
                </div>
              </div>
            </div>
          );
        }
        if (indice >= hasta) return null;
        return (
          <div key={indice} className="space-y-2">
            <DiceMigue>{pregunta.dice}</DiceMigue>
            <Responde onCambiar={() => setPaso(indice)} deshabilitado={ocupado}>
              {pregunta.resumen}
            </Responde>
          </div>
        );
      })}

      {paso === LISTO && (
        <div ref={activa} className="space-y-3" aria-live="polite">
          <DiceMigue>
            {`¡Listo! Con esto armo ${PROPUESTAS_POR_TANDA} propuestas distintas: una bien simple, una con un poco más de carácter y una más audaz. Tarda unos 20 segundos.`}
          </DiceMigue>
          <div className="ml-13 space-y-2">
            <Boton
              type="button"
              onClick={pedir}
              disabled={!respuestas || ocupado || cupo.restantes === 0}
            >
              {generando
                ? "Migue está dibujando…"
                : propuestas.length > 0
                  ? "Crear otras propuestas ✨"
                  : "Crear mis propuestas ✨"}
            </Boton>
            {/* El tope, siempre a la vista: que nadie se entere recién cuando
                ya no puede. */}
            <p
              className={cn(
                "text-xs font-medium",
                cupo.restantes === 0 ? "text-acento-900" : "text-slate-600",
              )}
            >
              {cupo.restantes === 0
                ? `Ya pediste las ${TANDAS_DE_LOGOS_POR_PERIODO} tandas de los últimos ${DIAS_DEL_PERIODO_DE_LOGOS} días. Vas a poder pedir otra ${cuandoOtra}.`
                : `Te ${cupo.restantes === 1 ? "queda 1 tanda" : `quedan ${cupo.restantes} tandas`} de ${TANDAS_DE_LOGOS_POR_PERIODO}, de ${PROPUESTAS_POR_TANDA} propuestas cada una. Cada tanda vuelve a estar disponible ${DIAS_DEL_PERIODO_DE_LOGOS} días después.`}
            </p>
          </div>
        </div>
      )}

      {aviso && (
        <Alerta tipo={aviso.tipo} className="ml-13">
          {aviso.texto}
        </Alerta>
      )}

      {listo && (
        <div className="space-y-3">
          <DiceMigue>{listo}</DiceMigue>
          <div className="ml-13 flex flex-wrap gap-2">
            <BotonLink href="/mi-stand">Ver mi stand</BotonLink>
            <BotonLink href="/mi-stand/compartir" variante="contorno">
              Armar una publicidad
            </BotonLink>
          </div>
        </div>
      )}

      <div ref={resultados} className="scroll-mt-6">
        {(generando || propuestas.length > 0) && (
          <div className="space-y-3">
            <DiceMigue>
              {generando
                ? "Estoy dibujando tus propuestas…"
                : "Acá están tus propuestas. Tocá la que más te guste. Si ninguna te convence, cambiá alguna respuesta y pedí otras."}
            </DiceMigue>
            <div className="ml-13 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {generando &&
                Array.from({ length: PROPUESTAS_POR_TANDA }, (_, indice) => (
                  <div
                    key={`cargando-${indice}`}
                    className="aspect-square animate-pulse rounded-xl bg-slate-100 ring-1 ring-slate-200"
                  />
                ))}
              {propuestas.map((ruta, indice) => {
                const url = urlPublica(ruta);
                const tocada = elegida === ruta;
                return (
                  <button
                    key={ruta}
                    type="button"
                    aria-pressed={tocada}
                    onClick={() => setElegida(tocada ? null : ruta)}
                    disabled={ocupado}
                    className={cn(
                      "relative overflow-hidden rounded-xl bg-white ring-2 transition",
                      tocada
                        ? "ring-municipal-500"
                        : "ring-slate-200 hover:ring-slate-300",
                    )}
                  >
                    {url && (
                      // Las propuestas son de un solo uso: no vale la pena
                      // pasarlas por el optimizador de Next.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt={`Propuesta de logo ${indice + 1}`}
                        className="aspect-square w-full object-contain"
                      />
                    )}
                    {tocada && (
                      <IconoTildeCirculo className="absolute top-2 right-2 size-6 rounded-full bg-white text-municipal-600" />
                    )}
                  </button>
                );
              })}
            </div>
            {elegida && (
              <div className="ml-13 space-y-2 rounded-xl border border-municipal-100 bg-municipal-50 p-4">
                <Boton type="button" onClick={() => usar(elegida)} disabled={ocupado}>
                  {eligiendo ? "Guardando…" : "Usar este logo"}
                </Boton>
                <p className="text-xs text-slate-600">
                  Pasa por la revisión de la Dirección, como cuando subís un
                  logo. Las otras propuestas se borran.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
