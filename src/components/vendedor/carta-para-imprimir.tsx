"use client";

import type { EstiloDeImagen } from "@prisma/client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";

import type { EstadoDeLaCarta, EstadoDisenoDeCarta } from "@/actions/carta";
import { Alerta } from "@/components/ui/alerta";
import { estilosBoton } from "@/components/ui/boton";
import { BORDE_NORMAL, ESTILO_CONTROL, Seleccion } from "@/components/ui/campo";
import {
  IconoChevronAbajo,
  IconoChevronArriba,
  IconoMas,
  IconoTacho,
} from "@/components/ui/iconos";
import { BotonDeMover } from "@/components/vendedor/ordenar-catalogo";
import {
  useVisorDePdf,
  VistaPreviaPdf,
} from "@/components/vendedor/vista-previa-pdf";
import {
  agregarGrupo,
  armadoInicial as armadoComoElStand,
  DIAS_DEL_PERIODO_DE_DISENO,
  DISENOS_POR_PERIODO,
  FUERA,
  LARGO_DEL_NOMBRE_DE_GRUPO,
  MAXIMO_DE_GRUPOS,
  moverEnElGrupo,
  moverGrupo,
  platosNuevos,
  ponerPlato,
  precioDeCarta,
  quitarGrupo,
  renombrarGrupo,
  type ArmadoDeCarta,
  type PaletaDeCarta,
} from "@/lib/carta-impresa";
import { cn } from "@/lib/cn";
import { ESTILOS_DE_IMAGEN } from "@/lib/estilos-de-imagen";
import { cuandoPuedeOtra } from "@/lib/publicidad";

export interface PlatoParaArmar {
  id: string;
  nombre: string;
  /** `null` sin precio, o si la carta va sin precios. */
  precio: number | null;
  /** La sección del stand: sirve para volver a armarla como el stand. */
  seccion: string | null;
}

type Guardado =
  | { estado: "quieto" }
  | { estado: "pendiente" }
  | { estado: "guardando" }
  | { estado: "guardado" }
  | { estado: "error"; mensaje: string };

/** Cuánto espera después del último cambio para guardar. */
const ESPERA_PARA_GUARDAR_MS = 700;

/**
 * La carta para imprimir de los gastronómicos: una hoja A4 por los dos lados
 * que, doblada al medio, queda como la carta de un bar.
 *
 * Acá el feriante elige qué platos van y los agrupa como quiera, aparte de
 * las secciones del stand (las reglas, en `carta-impresa.ts`), y con IA el
 * diseño y la ilustración de la tapa. Lo que arma se guarda solo, un momento
 * después de cada cambio: el PDF (`/mi-stand/compartir/carta`) sale de lo
 * guardado. Mientras guarda, o si no entra en las dos caras de adentro, no se
 * deja descargar.
 *
 * Para ordenar, flechas y no arrastrar, como en «Ordenar catálogo»: arrastrar
 * en el celular pelea con el scroll, y con el teclado no anda.
 */
export function CartaParaImprimir({
  platos,
  armadoInicial,
  entraInicial,
  conPrecios,
  disenoInicial,
  logo,
  conIA,
  cupoInicial,
  guardar,
  disenar,
  ruta = "/mi-stand/compartir/carta",
}: {
  /** Los platos publicados, en el orden del stand. */
  platos: PlatoParaArmar[];
  /** Cómo la dejó la última vez; si nunca la armó, como el stand. */
  armadoInicial: ArmadoDeCarta;
  entraInicial: boolean;
  /** Si la carta del stand muestra los precios. */
  conPrecios: boolean;
  disenoInicial: {
    estilo: EstiloDeImagen;
    paleta: PaletaDeCarta;
    /** Si salió de «Diseñar con IA». */
    conIA: boolean;
  };
  /** La URL de su logo publicado. */
  logo: string | null;
  /** Si hay IA configurada: sin ella no se ofrece diseñar. */
  conIA: boolean;
  cupoInicial: { restantes: number; proxima: string | null };
  /** `guardarCarta`. */
  guardar: (armado: ArmadoDeCarta) => Promise<EstadoDeLaCarta>;
  /** `disenarCartaConIA`. */
  disenar: () => Promise<EstadoDisenoDeCarta>;
  /** Dónde se arma el PDF. Cambia sólo para probarla con datos de ejemplo. */
  ruta?: string;
}) {
  const [armado, setArmado] = useState(armadoInicial);
  const [entra, setEntra] = useState(entraInicial);
  const [guardado, setGuardado] = useState<Guardado>({ estado: "quieto" });
  const [anuncio, setAnuncio] = useState("");
  const [confirmandoVolver, setConfirmandoVolver] = useState(false);

  const ultimo = useRef(armadoInicial);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enCurso = useRef<Promise<void> | null>(null);
  const otraVez = useRef(false);
  const aEnfocar = useRef<{ id: string; boton: string } | null>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);

  const [diseno, setDiseno] = useState(disenoInicial);
  // Cambia con cada guardado y cada diseño, para que la vista previa no quede
  // vieja.
  const [version, setVersion] = useState(0);
  const [cupo, setCupo] = useState(cupoInicial);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [disenando, iniciarDiseno] = useTransition();

  const conVisor = useVisorDePdf();

  /**
   * Guarda lo último ya, sin esperar. De a un guardado por vez y siempre el
   * último armado: si cambia algo mientras guarda, vuelve a guardar al
   * terminar. La promesa termina cuando lo último quedó guardado.
   */
  function guardarYa(): Promise<void> {
    if (espera.current) {
      clearTimeout(espera.current);
      espera.current = null;
    }
    if (enCurso.current) {
      otraVez.current = true;
      return enCurso.current;
    }
    setGuardado({ estado: "guardando" });
    enCurso.current = (async () => {
      let resultado: EstadoDeLaCarta;
      do {
        otraVez.current = false;
        resultado = await guardar(ultimo.current).catch(() => ({
          ok: false,
          entra: false,
          mensaje:
            "No se pudo guardar la carta. Revisá la conexión y probá de nuevo.",
        }));
      } while (otraVez.current);
      enCurso.current = null;

      if (!resultado.ok) {
        setGuardado({
          estado: "error",
          mensaje: resultado.mensaje ?? "No se pudo guardar la carta.",
        });
        return;
      }
      setEntra(resultado.entra);
      setVersion((anterior) => anterior + 1);
      // Si tocó algo mientras guardaba, eso todavía espera su turno.
      setGuardado({ estado: espera.current ? "pendiente" : "guardado" });
    })();
    return enCurso.current;
  }

  function aplicar(nuevo: ArmadoDeCarta, aviso?: string): void {
    setArmado(nuevo);
    ultimo.current = nuevo;
    if (aviso) setAnuncio(aviso);
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => void guardarYa(), ESPERA_PARA_GUARDAR_MS);
    if (!enCurso.current) setGuardado({ estado: "pendiente" });
  }

  // Si se va con algo sin guardar (otra pestaña del sitio), lo guarda igual.
  useEffect(
    () => () => {
      if (espera.current) {
        clearTimeout(espera.current);
        void guardar(ultimo.current).catch(() => undefined);
      }
    },
    [guardar],
  );

  // El foco sigue al que se movió, como en «Ordenar catálogo». Si su flecha
  // quedó deshabilitada, va a otro botón de la misma fila.
  useEffect(() => {
    const objetivo = aEnfocar.current;
    if (!objetivo) return;
    aEnfocar.current = null;
    const fila = contenedorRef.current?.querySelector(
      `[data-id="${CSS.escape(objetivo.id)}"]`,
    );
    const control =
      fila?.querySelector<HTMLElement>(`${objetivo.boton}:not(:disabled)`) ??
      fila?.querySelector<HTMLElement>("button:not(:disabled), select");
    control?.focus();
  }, [armado]);

  const porId = new Map(platos.map((plato) => [plato.id, plato]));
  const nuevos = platosNuevos(
    armado,
    platos.map((plato) => plato.id),
  );
  const enLaCarta = armado.grupos.reduce(
    (suma, grupo) => suma + grupo.platos.length,
    0,
  );
  const nombreDelGrupo = (indice: number) =>
    armado.grupos[indice]?.nombre.trim() || `Grupo ${indice + 1}`;
  const destinos = [
    ...armado.grupos.map((grupo, indice) => ({
      valor: grupo.id,
      etiqueta: nombreDelGrupo(indice),
    })),
    { valor: FUERA, etiqueta: "No va" },
  ];

  function llevarPlato(id: string, destino: string): void {
    const plato = porId.get(id);
    const indice = armado.grupos.findIndex((grupo) => grupo.id === destino);
    aEnfocar.current = { id, boton: "select" };
    aplicar(
      ponerPlato(armado, id, destino),
      plato &&
        (indice >= 0
          ? `«${plato.nombre}» pasó a ${nombreDelGrupo(indice)}.`
          : `«${plato.nombre}» no va en la carta.`),
    );
  }

  function moverPlato(
    grupo: string,
    desde: number,
    hasta: number,
    accion: "subir" | "bajar",
  ): void {
    const id = armado.grupos.find((otro) => otro.id === grupo)?.platos[desde];
    if (!id) return;
    aEnfocar.current = { id, boton: `[data-accion="${accion}"]` };
    aplicar(moverEnElGrupo(armado, grupo, desde, hasta));
  }

  function moverElGrupo(
    desde: number,
    hasta: number,
    accion: "subir" | "bajar",
  ): void {
    const grupo = armado.grupos[desde];
    if (!grupo) return;
    aEnfocar.current = { id: grupo.id, boton: `[data-accion="${accion}"]` };
    aplicar(
      moverGrupo(armado, desde, hasta),
      `${nombreDelGrupo(desde)} quedó en el lugar ${hasta + 1} de ${armado.grupos.length}.`,
    );
  }

  function nuevoGrupo(): void {
    const { armado: nuevo, id } = agregarGrupo(armado);
    aEnfocar.current = { id, boton: "input" };
    aplicar(nuevo);
  }

  function sacarGrupo(indice: number): void {
    const grupo = armado.grupos[indice];
    if (!grupo) return;
    aplicar(
      quitarGrupo(armado, grupo.id),
      grupo.platos.length > 0
        ? `Se quitó ${nombreDelGrupo(indice)}. Sus platos pasaron a «No van».`
        : `Se quitó ${nombreDelGrupo(indice)}.`,
    );
  }

  function volverComoElStand(): void {
    setConfirmandoVolver(false);
    aplicar(
      armadoComoElStand(platos),
      "La carta quedó como tu stand, con todos los platos.",
    );
  }

  function pedirDiseno() {
    setMensaje(null);
    iniciarDiseno(async () => {
      // La ilustración mira los platos de la carta: primero, lo último.
      if (espera.current || enCurso.current) await guardarYa();
      const estado = await disenar();
      if (estado.restantes !== undefined) {
        setCupo({
          restantes: estado.restantes,
          proxima: estado.proxima ?? null,
        });
      }
      if (!estado.ok || !estado.estilo || !estado.paleta) {
        setMensaje(estado.mensaje ?? "No se pudo diseñar la carta.");
        return;
      }
      setDiseno({ estilo: estado.estilo, paleta: estado.paleta, conIA: true });
      setVersion((anterior) => anterior + 1);
    });
  }

  const listo = guardado.estado === "quieto" || guardado.estado === "guardado";
  const sePuede = listo && entra && enLaCarta > 0;
  const url = version > 0 ? `${ruta}?v=${version}` : ruta;
  const urlDeDescarga = `${url}${url.includes("?") ? "&" : "?"}descargar=1`;

  /** La fila de un plato: nombre, precio, flechas (si está en un grupo) y adónde va. */
  function filaDePlato(
    id: string,
    donde: string,
    posicion?: { indice: number; grupo: string; total: number },
  ) {
    const plato = porId.get(id);
    if (!plato) return null;
    const precio = precioDeCarta(plato.precio);
    return (
      <li
        key={id}
        data-id={id}
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-slate-200 bg-superficie px-3 py-2"
      >
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-sm font-medium text-slate-900">
            {plato.nombre.trim() || "(sin nombre)"}
          </p>
          {precio ? (
            <p className="text-xs text-slate-500">{precio}</p>
          ) : (
            conPrecios && <p className="text-xs text-acento-800">Sin precio</p>
          )}
        </div>
        <div className="flex items-center gap-1">
          {posicion && (
            <>
              <BotonDeMover
                accion="subir"
                etiqueta={`Subir «${plato.nombre}»`}
                deshabilitado={posicion.indice === 0}
                alTocar={() =>
                  moverPlato(
                    posicion.grupo,
                    posicion.indice,
                    posicion.indice - 1,
                    "subir",
                  )
                }
              >
                <IconoChevronArriba className="size-5" />
              </BotonDeMover>
              <BotonDeMover
                accion="bajar"
                etiqueta={`Bajar «${plato.nombre}»`}
                deshabilitado={posicion.indice === posicion.total - 1}
                alTocar={() =>
                  moverPlato(
                    posicion.grupo,
                    posicion.indice,
                    posicion.indice + 1,
                    "bajar",
                  )
                }
              >
                <IconoChevronAbajo className="size-5" />
              </BotonDeMover>
            </>
          )}
          <Seleccion
            name={`donde-${id}`}
            aria-label={`Dónde va «${plato.nombre}»`}
            opciones={destinos}
            placeholder={donde === "" ? "Elegí dónde va…" : undefined}
            value={donde}
            onChange={(evento) => {
              if (evento.target.value) llevarPlato(id, evento.target.value);
            }}
            className="w-44 py-1.5"
          />
        </div>
      </li>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="space-y-6">
        <section
          ref={contenedorRef}
          className="rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5"
        >
          <p className="sr-only" role="status">
            {anuncio}
          </p>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-slate-900">Qué va en la carta</h2>
            <p
              className={cn(
                "text-xs",
                guardado.estado === "error" ? "text-red-700" : "text-slate-500",
              )}
              aria-live="polite"
            >
              {guardado.estado === "guardando" ||
              guardado.estado === "pendiente"
                ? "Guardando…"
                : guardado.estado === "guardado"
                  ? "Guardado"
                  : ""}
            </p>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Elegí qué platos van y agrupalos como quieras. Es sólo para la carta
            impresa: tu stand queda como está.
            {!conPrecios && (
              <>
                {" "}
                Sale sin precios, como tu carta del stand; para que salgan, tocá
                «Mostrar precios» en{" "}
                <Link
                  href="/mi-stand"
                  className="font-medium text-municipal-700 underline underline-offset-2"
                >
                  Mi stand
                </Link>
                .
              </>
            )}
          </p>

          {guardado.estado === "error" && (
            <Alerta tipo="error" className="mt-4">
              {guardado.mensaje}{" "}
              <button
                type="button"
                onClick={() => void guardarYa()}
                className="font-semibold underline underline-offset-2"
              >
                Probar de nuevo
              </button>
            </Alerta>
          )}

          {platos.length === 0 ? (
            <Alerta tipo="info" className="mt-4">
              Todavía no tenés platos publicados. Cargalos en{" "}
              <Link
                href="/mi-stand"
                className="font-medium underline underline-offset-2"
              >
                Mi stand
              </Link>{" "}
              y acá vas a poder armar la carta.
            </Alerta>
          ) : (
            <>
              {nuevos.length > 0 && (
                <div className="mt-4 rounded-xl border border-municipal-200 bg-municipal-50 p-3 sm:p-4">
                  <h3 className="text-sm font-semibold text-municipal-900">
                    {nuevos.length === 1
                      ? "Tenés 1 plato nuevo sin poner en la carta"
                      : `Tenés ${nuevos.length} platos nuevos sin poner en la carta`}
                  </h3>
                  <p className="mt-0.5 text-xs text-municipal-900">
                    Los cargaste después de armarla. Elegí dónde va cada uno.
                  </p>
                  <ul className="mt-3 space-y-2">
                    {nuevos.map((id) => filaDePlato(id, ""))}
                  </ul>
                </div>
              )}

              <div className="mt-4 space-y-4">
                {armado.grupos.map((grupo, indice) => (
                  <section
                    key={grupo.id}
                    data-id={grupo.id}
                    aria-label={nombreDelGrupo(indice)}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="flex items-center gap-1">
                      <label htmlFor={`grupo-${grupo.id}`} className="sr-only">
                        Nombre del grupo {indice + 1}
                      </label>
                      <input
                        id={`grupo-${grupo.id}`}
                        value={grupo.nombre}
                        maxLength={LARGO_DEL_NOMBRE_DE_GRUPO}
                        placeholder="Nombre (ej.: Entradas)"
                        onChange={(evento) =>
                          aplicar(
                            renombrarGrupo(
                              armado,
                              grupo.id,
                              evento.target.value,
                            ),
                          )
                        }
                        className={cn(
                          ESTILO_CONTROL,
                          BORDE_NORMAL,
                          "mr-1 min-w-0 flex-1 font-semibold",
                        )}
                      />
                      <BotonDeMover
                        accion="subir"
                        etiqueta={`Subir ${nombreDelGrupo(indice)}`}
                        deshabilitado={indice === 0}
                        alTocar={() =>
                          moverElGrupo(indice, indice - 1, "subir")
                        }
                      >
                        <IconoChevronArriba className="size-5" />
                      </BotonDeMover>
                      <BotonDeMover
                        accion="bajar"
                        etiqueta={`Bajar ${nombreDelGrupo(indice)}`}
                        deshabilitado={indice === armado.grupos.length - 1}
                        alTocar={() =>
                          moverElGrupo(indice, indice + 1, "bajar")
                        }
                      >
                        <IconoChevronAbajo className="size-5" />
                      </BotonDeMover>
                      <button
                        type="button"
                        onClick={() => sacarGrupo(indice)}
                        aria-label={`Quitar ${nombreDelGrupo(indice)}`}
                        title="Quitar el grupo: sus platos pasan a «No van»"
                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600"
                      >
                        <IconoTacho className="size-5" />
                      </button>
                    </div>
                    {grupo.platos.length === 0 ? (
                      <p className="mt-2 px-1 text-sm text-slate-500">
                        Sin platos. Para poner uno acá, elegí «
                        {nombreDelGrupo(indice)}» en el plato.
                      </p>
                    ) : (
                      <>
                        {!grupo.nombre.trim() && (
                          <p className="mt-1 px-1 text-xs text-slate-500">
                            Sin nombre, sus platos van sin título.
                          </p>
                        )}
                        <ol className="mt-2 space-y-2">
                          {grupo.platos.map((id, enElGrupo) =>
                            filaDePlato(id, grupo.id, {
                              indice: enElGrupo,
                              grupo: grupo.id,
                              total: grupo.platos.length,
                            }),
                          )}
                        </ol>
                      </>
                    )}
                  </section>
                ))}
              </div>

              <button
                type="button"
                onClick={nuevoGrupo}
                disabled={armado.grupos.length >= MAXIMO_DE_GRUPOS}
                className={cn(estilosBoton("contorno"), "mt-4")}
              >
                <IconoMas className="size-4" />
                Agregar grupo
              </button>

              {armado.fuera.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-sm font-semibold text-slate-900">
                    No van en la carta ({armado.fuera.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    En tu stand siguen estando.
                  </p>
                  <ul className="mt-2 space-y-2">
                    {armado.fuera.map((id) => filaDePlato(id, FUERA))}
                  </ul>
                </div>
              )}

              <div className="mt-6 border-t border-slate-200 pt-4 text-sm">
                {confirmandoVolver ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-slate-700">
                      ¿Volver a armarla como tu stand, con todos los platos? Se
                      pierden los grupos que armaste.
                    </p>
                    <button
                      type="button"
                      onClick={volverComoElStand}
                      className={estilosBoton("secundario", "sm")}
                    >
                      Sí, volver
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmandoVolver(false)}
                      className={estilosBoton("fantasma", "sm")}
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmandoVolver(true)}
                    className="font-medium text-municipal-700 underline underline-offset-2"
                  >
                    Volver a armarla como mi stand
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
          <h2 className="font-semibold text-slate-900">Diseño</h2>
          <div className="mt-3 flex items-center gap-3">
            <span className="flex -space-x-1.5" aria-hidden>
              {[
                diseno.paleta.titulos,
                diseno.paleta.acento,
                diseno.paleta.texto,
                diseno.paleta.fondo,
              ].map((color, indice) => (
                <span
                  key={indice}
                  className="size-7 rounded-full ring-2 ring-white"
                  style={{ backgroundColor: color }}
                />
              ))}
            </span>
            <p className="text-sm text-slate-700">
              <span className="font-semibold">
                {ESTILOS_DE_IMAGEN[diseno.estilo].nombre}
              </span>
              {diseno.conIA
                ? ", con la tapa ilustrada por la IA"
                : logo
                  ? ", con los colores de tu logo"
                  : ""}
            </p>
          </div>

          {conIA && (
            <>
              <button
                type="button"
                onClick={pedirDiseno}
                disabled={disenando || cupo.restantes === 0 || enLaCarta === 0}
                className={cn(
                  estilosBoton("primario"),
                  "mt-4 w-full sm:w-auto",
                )}
              >
                {disenando
                  ? "Diseñando tu carta…"
                  : diseno.conIA
                    ? "Diseñar otra vez ✨"
                    : "Diseñar con IA ✨"}
              </button>
              <p className="mt-2 text-xs text-slate-500">
                Tarda unos 20 segundos.{" "}
                {logo
                  ? "La IA elige el estilo y los colores mirando tu logo, y dibuja la tapa."
                  : "La IA dibuja la tapa con el estilo de tus imágenes."}{" "}
                Los platos y los precios los escribimos nosotros, tal cual están
                en tu carta.
              </p>
              {!logo && (
                <p className="mt-2 text-xs text-slate-500">
                  Con un logo, la carta toma sus colores.{" "}
                  <Link
                    href="/mi-stand/logo"
                    className="font-medium text-municipal-700 underline underline-offset-2"
                  >
                    Crear mi logo con Migue
                  </Link>
                </p>
              )}
              <p
                className={cn(
                  "mt-2 text-xs font-medium",
                  cupo.restantes === 0 ? "text-acento-900" : "text-slate-600",
                )}
              >
                {cupo.restantes === 0
                  ? `Ya usaste los ${DISENOS_POR_PERIODO} diseños de los últimos ${DIAS_DEL_PERIODO_DE_DISENO} días. Vas a poder diseñar otra ${cupo.proxima ? cuandoPuedeOtra(new Date(cupo.proxima)) : "en unos días"}. Mientras tanto, la carta se descarga con el último.`
                  : `Te ${cupo.restantes === 1 ? "queda 1" : `quedan ${cupo.restantes}`} de ${DISENOS_POR_PERIODO} por mes. Cada diseño vuelve a estar disponible ${DIAS_DEL_PERIODO_DE_DISENO} días después de hacerlo.`}
              </p>
              {mensaje && (
                <Alerta tipo="error" className="mt-3">
                  {mensaje}
                </Alerta>
              )}
            </>
          )}
        </section>
      </div>

      <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
        {conVisor && sePuede && (
          <VistaPreviaPdf
            src={url}
            titulo="Vista previa de la carta"
            className="aspect-[297/210] w-full"
          />
        )}
        {platos.length > 0 &&
          listo &&
          (enLaCarta === 0 ? (
            <Alerta tipo="advertencia">
              Poné al menos un plato en la carta.
            </Alerta>
          ) : (
            !entra && (
              <Alerta tipo="advertencia" titulo="Tu carta no entra en la hoja">
                Pasá algún plato a «No va» hasta que entre. En tu stand siguen
                estando.
              </Alerta>
            )
          ))}
        {sePuede ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <a
              href={urlDeDescarga}
              download
              className={cn(estilosBoton("primario"), "flex-1")}
            >
              Descargar PDF
            </a>
            {!conVisor && (
              <a
                href={url}
                target="_blank"
                rel="noopener"
                className={cn(estilosBoton("secundario"), "flex-1")}
              >
                Ver la carta
              </a>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled
            className={cn(estilosBoton("primario"), "w-full")}
          >
            {guardado.estado === "pendiente" || guardado.estado === "guardando"
              ? "Guardando la carta…"
              : "Descargar PDF"}
          </button>
        )}
        <section className="rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
          <h2 className="font-semibold text-slate-900">Cómo imprimirla</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>En una hoja A4, a doble faz.</li>
            <li>
              En las opciones de la impresora, «girar por el borde corto».
            </li>
            <li>Doblala al medio, con la tapa para afuera.</li>
          </ol>
          <p className="mt-2 text-xs text-slate-500">
            Si el lado de adentro sale dado vuelta, probá con «borde largo».
          </p>
        </section>
      </div>
    </div>
  );
}
