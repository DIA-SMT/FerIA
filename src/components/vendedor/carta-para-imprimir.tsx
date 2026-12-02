"use client";

import type { EstiloDeImagen } from "@prisma/client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import type { EstadoDisenoDeCarta } from "@/actions/carta";
import { Alerta } from "@/components/ui/alerta";
import { estilosBoton } from "@/components/ui/boton";
import { Casilla } from "@/components/ui/campo";
import type { PaletaDeCarta } from "@/lib/carta-impresa";
import { cn } from "@/lib/cn";
import { ESTILOS_DE_IMAGEN } from "@/lib/estilos-de-imagen";
import {
  cuandoPuedeOtra,
  DIAS_DEL_PERIODO,
  PUBLICIDADES_POR_PERIODO,
} from "@/lib/publicidad";

export interface SeccionParaImprimir {
  clave: string;
  /** Nula cuando la carta no tiene secciones. */
  nombre: string | null;
  platos: number;
  /** Cuántos no tienen precio cargado. */
  sinPrecio: number;
}

/**
 * La carta para imprimir de los gastronómicos: una hoja A4 por los dos lados
 * que, doblada al medio, queda como la carta de un bar. Los platos y los
 * precios son los de la carta del stand; acá se elige qué secciones van y,
 * con IA, el diseño y la ilustración de la tapa.
 *
 * El PDF lo arma el servidor (`/mi-stand/compartir/carta`). Si las secciones
 * elegidas no entran en las dos caras de adentro, no se deja descargar: se le
 * avisa para que saque alguna.
 */
export function CartaParaImprimir({
  secciones,
  entraInicial,
  conPrecios,
  disenoInicial,
  logo,
  conIA,
  cupoInicial,
  medir,
  disenar,
  ruta = "/mi-stand/compartir/carta",
}: {
  secciones: SeccionParaImprimir[];
  /** Si entra con todas las secciones. */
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
  /** `medirCarta`. */
  medir: (excluidas: string[]) => Promise<{ entra: boolean }>;
  /** `disenarCartaConIA`. */
  disenar: () => Promise<EstadoDisenoDeCarta>;
  /** Dónde se arma el PDF. Cambia sólo para probarla con datos de ejemplo. */
  ruta?: string;
}) {
  const [excluidas, setExcluidas] = useState<string[]>([]);
  const [entra, setEntra] = useState(entraInicial);
  const [midiendo, iniciarMedicion] = useTransition();
  const ultimaMedicion = useRef(0);

  const [diseno, setDiseno] = useState(disenoInicial);
  // Cambia con cada diseño nuevo, para que la vista previa no quede vieja.
  const [version, setVersion] = useState(0);
  const [cupo, setCupo] = useState(cupoInicial);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [disenando, iniciarDiseno] = useTransition();

  // El visor de PDF del navegador, para la vista previa. Los celulares no lo
  // tienen: ahí la carta se abre aparte. Se mira después de montar, porque en
  // el servidor no hay navegador.
  const [conVisor, setConVisor] = useState(false);
  useEffect(() => {
    setConVisor(Boolean(navigator.pdfViewerEnabled));
  }, []);

  const conSecciones = secciones.some((seccion) => seccion.nombre !== null);
  const elegidas = secciones.filter(
    (seccion) => !excluidas.includes(seccion.clave),
  );
  const ninguna = elegidas.length === 0;
  const sePuede = entra && !ninguna && !midiendo;

  function alternar(clave: string) {
    const nuevas = excluidas.includes(clave)
      ? excluidas.filter((otra) => otra !== clave)
      : [...excluidas, clave];
    setExcluidas(nuevas);
    if (nuevas.length === secciones.length) return;
    const esta = ++ultimaMedicion.current;
    iniciarMedicion(async () => {
      const { entra: entraAhora } = await medir(nuevas);
      // Si tocó otra sección mientras tanto, vale la medición de esa.
      if (esta === ultimaMedicion.current) setEntra(entraAhora);
    });
  }

  function pedirDiseno() {
    setMensaje(null);
    iniciarDiseno(async () => {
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

  const url = useMemo(() => {
    const parametros = new URLSearchParams();
    for (const clave of excluidas) parametros.append("sin", clave);
    if (version > 0) parametros.set("v", String(version));
    const consulta = parametros.toString();
    return consulta ? `${ruta}?${consulta}` : ruta;
  }, [excluidas, version, ruta]);
  const urlDeDescarga = `${url}${url.includes("?") ? "&" : "?"}descargar=1`;

  const sinPrecio = secciones
    .filter((seccion) => !excluidas.includes(seccion.clave))
    .reduce((suma, seccion) => suma + seccion.sinPrecio, 0);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="space-y-6">
        <section className="rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
          <h2 className="font-semibold text-slate-900">
            {conSecciones ? "Qué secciones van" : "Tus platos"}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Van como están en tu carta: los mismos platos, en el mismo orden.
            {conSecciones &&
              " Si no entran todas en la hoja, sacá alguna: en tu stand siguen estando."}
          </p>

          {conSecciones ? (
            <ul className="mt-4 space-y-3">
              {secciones.map((seccion) => (
                <li key={seccion.clave}>
                  <Casilla
                    name={`seccion-${seccion.clave}`}
                    etiqueta={seccion.nombre}
                    checked={!excluidas.includes(seccion.clave)}
                    onChange={() => alternar(seccion.clave)}
                    ayuda={`${seccion.platos} ${seccion.platos === 1 ? "plato" : "platos"}`}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-700">
              {secciones[0]?.platos ?? 0}{" "}
              {secciones[0]?.platos === 1 ? "plato" : "platos"}.
            </p>
          )}

          {conPrecios && sinPrecio > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              {sinPrecio === 1
                ? "Un plato no tiene precio cargado: sale sin precio."
                : `${sinPrecio} platos no tienen precio cargado: salen sin precio.`}
            </p>
          )}
          {!conPrecios && (
            <p className="mt-4 text-xs text-slate-500">
              Sale sin precios, como tu carta del stand. Para que salgan, tocá
              «Mostrar precios» en{" "}
              <Link
                href="/mi-stand"
                className="font-medium text-municipal-700 underline underline-offset-2"
              >
                Mi stand
              </Link>
              .
            </p>
          )}

          {ninguna ? (
            <Alerta tipo="advertencia" className="mt-4">
              Elegí al menos una sección.
            </Alerta>
          ) : (
            !entra &&
            !midiendo && (
              <Alerta
                tipo="advertencia"
                titulo="Tu carta no entra en la hoja"
                className="mt-4"
              >
                {conSecciones
                  ? "Sacá alguna sección hasta que entre. Las que saques siguen en tu stand."
                  : "Tiene demasiados platos para las dos caras de adentro. Ordenalos en secciones (Entradas, Bebidas…) desde cada plato, y acá vas a poder elegir cuáles van."}
              </Alerta>
            )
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
                disabled={disenando || cupo.restantes === 0}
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
                  ? `Ya usaste los ${PUBLICIDADES_POR_PERIODO} diseños de estos ${DIAS_DEL_PERIODO} días. Vas a poder diseñar otra ${cupo.proxima ? cuandoPuedeOtra(new Date(cupo.proxima)) : "en unos días"}. Mientras tanto, la carta se descarga con el último.`
                  : `Te ${cupo.restantes === 1 ? "queda 1" : `quedan ${cupo.restantes}`} de ${PUBLICIDADES_POR_PERIODO}. Cada diseño vuelve a estar disponible ${DIAS_DEL_PERIODO} días después.`}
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
          <iframe
            key={url}
            src={`${url}#toolbar=0&navpanes=0&view=Fit`}
            title="Vista previa de la carta"
            className="aspect-[297/210] w-full rounded-xl bg-slate-100 shadow-sm ring-1 ring-slate-200"
          />
        )}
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
            {midiendo ? "Midiendo la carta…" : "Descargar PDF"}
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
