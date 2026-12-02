"use client";

import { estilosBoton } from "@/components/ui/boton";
import {
  useVisorDePdf,
  VistaPreviaPdf,
} from "@/components/vendedor/vista-previa-pdf";
import { cn } from "@/lib/cn";

/**
 * «Mi QR»: el QR que lleva a su stand, para el puesto. Se baja como cartel
 * (una hoja A4 con el logo, el nombre y el QR grande, en PDF) o solo, en una
 * imagen grande para imprimirlo del tamaño que quiera. Abajo, cuánta gente
 * entró con él.
 *
 * Los dos los arma el servidor: `/mi-stand/compartir/qr/cartel` e `/imagen`.
 */
export function MiQr({
  qr,
  escaneos,
  colores,
  rutaDelCartel = "/mi-stand/compartir/qr/cartel",
  rutaDeLaImagen = "/mi-stand/compartir/qr/imagen",
}: {
  /** El QR chico, para mostrarlo (una URL `data:`). */
  qr: string;
  /** El texto de `textoDeEscaneos`. */
  escaneos: string;
  /** De dónde salen los colores del cartel, para decírselo. */
  colores: "carta" | "logo" | "estilo";
  rutaDelCartel?: string;
  rutaDeLaImagen?: string;
}) {
  const conVisor = useVisorDePdf();

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        <section className="rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
          <h2 className="font-semibold text-slate-900">El QR de tu stand</h2>
          <p className="mt-1 text-sm text-slate-600">
            Ponelo en tu puesto: quien lo escanea con el celular entra a tu
            stand, ve todo lo que tenés y te escribe por WhatsApp. Aunque
            cambies el nombre de tu emprendimiento, sigue andando.
          </p>

          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            {/* eslint-disable-next-line @next/next/no-img-element -- una URL data: chica, armada en el servidor */}
            <img
              src={qr}
              alt="El QR de tu stand"
              width={160}
              height={160}
              className="size-40 shrink-0 rounded-lg bg-white ring-1 ring-slate-200"
            />
            <div className="w-full space-y-4">
              <div>
                <a
                  href={`${rutaDelCartel}?descargar=1`}
                  download
                  className={cn(estilosBoton("primario"), "w-full sm:w-auto")}
                >
                  Descargar cartel (PDF)
                </a>
                <p className="mt-1.5 text-xs text-slate-500">
                  Una hoja A4 con tu logo, tu nombre y el QR grande, con los
                  colores{" "}
                  {colores === "carta"
                    ? "de tu carta impresa"
                    : colores === "logo"
                      ? "de tu logo"
                      : "del estilo de tus imágenes"}
                  .
                </p>
              </div>
              <div>
                <a
                  href={rutaDeLaImagen}
                  download
                  className={cn(estilosBoton("contorno"), "w-full sm:w-auto")}
                >
                  Descargar QR (imagen)
                </a>
                <p className="mt-1.5 text-xs text-slate-500">
                  El QR solo, en alta calidad: para imprimirlo del tamaño que
                  quieras (no más chico que 3 cm) o sumarlo a tus diseños.
                </p>
              </div>
              {!conVisor && (
                <a
                  href={rutaDelCartel}
                  target="_blank"
                  rel="noopener"
                  className="inline-block text-sm font-medium text-municipal-700 underline underline-offset-2"
                >
                  Ver el cartel
                </a>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
          <h2 className="font-semibold text-slate-900">Visitas con tu QR</h2>
          <p className="mt-1 text-sm text-slate-700">{escaneos}</p>
        </section>
      </div>

      <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
        {conVisor && (
          <VistaPreviaPdf
            src={rutaDelCartel}
            titulo="Vista previa del cartel"
            className="aspect-[210/297] w-full"
          />
        )}
        <section className="rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
          <h2 className="font-semibold text-slate-900">Para que dure</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>Imprimilo en A4, a color si podés.</li>
            <li>
              Al aire libre, metelo en un folio o plastificalo: con el sol y la
              humedad el papel se arruga.
            </li>
            <li>Pegalo a la altura de los ojos, donde la gente se para.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
