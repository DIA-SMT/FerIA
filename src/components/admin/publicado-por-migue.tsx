import type { SeccionDelStand } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";

import { BajarCambio } from "@/components/admin/bajar-cambio";
import { NotaDeMigue } from "@/components/admin/revision-de-cambio";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { IconoEnlaceExterno } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { formatearFechaHora } from "@/lib/format";
import { urlPublica } from "@/lib/media";
import type { LoQueHayQueMirar } from "@/lib/revision-con-migue";

/** Cuántas fotos se ven de cada cambio; el resto, «+N». */
const FOTOS_A_LA_VISTA = 4;

/** Lo que se muestra de algo que publicó Migue. */
export interface CambioPublicadoPorMigue {
  id: string;
  seccion: SeccionDelStand;
  /** «Producto nuevo: Alfajores», «Portada»… */
  titulo: string;
  revisadoEn: Date | null;
  motivoMigue: string | null;
  /** Si lo que publicó es lo que se ve hoy: si no, no hay nada que bajar. */
  aLaVista: boolean;
  vendedor: { slug: string; emprendimiento: string; logo: string | null };
  /** Lo que miró Migue: las fotos y los textos que se publicaron. */
  contenido: LoQueHayQueMirar | null;
}

/** Sin mayúsculas, tildes ni signos, para comparar dos textos. */
function comparable(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Una tarjeta de «Publicados por Migue»: quién, qué se publicó, lo que vio
 * Migue y el botón para bajarlo.
 */
export function PublicadoPorMigue({
  cambio,
}: {
  cambio: CambioPublicadoPorMigue;
}) {
  const fotos = cambio.contenido?.imagenes ?? [];
  // El nombre y el título ya están arriba, en el título del cambio.
  const textos = (cambio.contenido?.textos ?? []).filter(
    (texto) =>
      texto.valor.trim() &&
      !["Tipo", "Nombre", "Título"].includes(texto.etiqueta),
  );
  const portada = cambio.seccion === "PORTADA";
  // Si Migue sólo repite el nombre («Remeras estampadas»), no suma nada.
  const motivo =
    cambio.motivoMigue &&
    !comparable(cambio.titulo).includes(comparable(cambio.motivoMigue))
      ? cambio.motivoMigue
      : null;

  return (
    <article className="space-y-3 rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            nombre={cambio.vendedor.emprendimiento}
            imagen={cambio.vendedor.logo}
            tamanio="sm"
          />
          <div className="min-w-0">
            <h2 className="font-semibold text-slate-900">{cambio.titulo}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-slate-500">
              <Link
                href={`/stands/${cambio.vendedor.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1 font-medium text-municipal-600 hover:text-municipal-700"
              >
                {cambio.vendedor.emprendimiento}
                <IconoEnlaceExterno className="size-3.5" />
              </Link>
              <span>{formatearFechaHora(cambio.revisadoEn)}</span>
            </p>
          </div>
        </div>
        {!cambio.aLaVista && (
          <Badge tono="neutro" tamanio="sm">
            Ya no se ve así
          </Badge>
        )}
      </header>

      {fotos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {fotos.slice(0, FOTOS_A_LA_VISTA).map((ruta) => {
            const url = urlPublica(ruta);
            return url ? (
              <div
                key={ruta}
                className={cn(
                  "relative overflow-hidden rounded-lg ring-1 ring-slate-200",
                  portada ? "aspect-[16/7] w-full max-w-md" : "size-24",
                )}
              >
                <Image
                  src={url}
                  alt=""
                  fill
                  sizes={portada ? "448px" : "96px"}
                  className={
                    cambio.seccion === "LOGO"
                      ? "object-contain"
                      : "object-cover"
                  }
                />
              </div>
            ) : null;
          })}
          {fotos.length > FOTOS_A_LA_VISTA && (
            <div className="flex size-24 items-center justify-center rounded-lg bg-slate-100 text-sm font-medium text-slate-600">
              +{fotos.length - FOTOS_A_LA_VISTA}
            </div>
          )}
        </div>
      )}

      {textos.length > 0 && (
        <dl className="space-y-1 text-sm">
          {textos.map((texto) => (
            <div key={texto.etiqueta} className="flex gap-2">
              <dt className="shrink-0 text-slate-500">{texto.etiqueta}:</dt>
              <dd className="line-clamp-3 whitespace-pre-line text-slate-800">
                {texto.valor}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {motivo && <NotaDeMigue veredicto="BIEN" motivo={motivo} />}

      {cambio.aLaVista ? (
        <div className="border-t border-slate-100 pt-3">
          <BajarCambio
            cambioId={cambio.id}
            emprendimiento={cambio.vendedor.emprendimiento}
          />
        </div>
      ) : (
        <p className="border-t border-slate-100 pt-3 text-sm text-slate-500">
          El feriante lo cambió después: lo nuevo está en Revisiones o más
          arriba en esta lista.
        </p>
      )}
    </article>
  );
}
