import Link from "next/link";

import { estilosBoton } from "@/components/ui/boton";
import { IconoEtiqueta } from "@/components/ui/iconos";
import { borradorCompleto, DIAS_DE_BORRADOR } from "@/lib/borradores";
import { cn } from "@/lib/cn";

/** Cuántas fotos se ven: entran en una fila del celular con el «+N». */
const MINIATURAS = 5;

export interface BorradorEnBloque {
  id: string;
  nombre: string;
  /** La URL de la primera foto, si tiene. */
  foto: string | null;
}

/** Cuántos tienen nombre y foto, que es lo que falta para mandarlos. */
function nombres(total: number, sinNombre: number): string {
  if (total === 1) {
    return sinNombre === 0
      ? "Ya tiene nombre y foto: lo podés mandar a revisión."
      : "Le falta el nombre o la foto.";
  }
  if (sinNombre === 0) {
    return "Todos tienen nombre y foto: ya los podés mandar a revisión.";
  }
  if (sinNombre === total) return "Les falta el nombre o la foto.";
  return sinNombre === 1
    ? "A 1 le falta el nombre o la foto."
    : `A ${sinNombre} les falta el nombre o la foto.`;
}

function vencimiento(total: number): string {
  return total === 1
    ? `Si no lo tocás en ${DIAS_DE_BORRADOR} días, se borra solo.`
    : `Si no los tocás en ${DIAS_DE_BORRADOR} días, se borran solos.`;
}

/**
 * Los borradores en «Mi stand», todos en un recuadro arriba del catálogo
 * (pedido del 2/12/2026): uno por fila, cada uno con su cartel, hacían la
 * página larguísima después de subir una tanda de fotos. Se completan en
 * «Borradores», que está hecha para eso: nombre y descripción de corrido y
 * todos a revisión juntos.
 */
export function BloqueDeBorradores({
  borradores,
}: {
  borradores: readonly BorradorEnBloque[];
}) {
  if (borradores.length === 0) return null;

  const total = borradores.length;
  const sinNombre = borradores.filter(
    (borrador) => !borradorCompleto(borrador.nombre, borrador.foto ? 1 : 0),
  ).length;
  const resto = total - MINIATURAS;

  return (
    <Link
      href="/mi-stand/productos/borradores"
      className="group mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 transition-colors hover:border-municipal-300 hover:bg-municipal-50/60 sm:flex-row sm:items-center sm:gap-4"
    >
      <span className="flex shrink-0 gap-1.5" aria-hidden="true">
        {borradores.slice(0, MINIATURAS).map((borrador) => (
          <span
            key={borrador.id}
            className="size-11 overflow-hidden rounded-lg border border-slate-200 bg-superficie"
          >
            {borrador.foto ? (
              // Miniatura chica del almacenamiento: no vale la pena pasarla
              // por el optimizador de Next.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={borrador.foto}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            ) : (
              <span className="flex size-full items-center justify-center text-slate-400">
                <IconoEtiqueta className="size-5" />
              </span>
            )}
          </span>
        ))}
        {resto > 0 && (
          <span className="flex size-11 items-center justify-center rounded-lg border border-slate-200 bg-superficie text-sm font-semibold text-slate-600 tabular-nums">
            +{resto}
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-slate-900">
          {total === 1 ? "1 borrador" : `${total} borradores`}
          <span className="font-normal text-slate-500">
            {" "}
            · {total === 1 ? "lo ves" : "los ves"} sólo vos
          </span>
        </span>
        <span className="mt-0.5 block text-sm text-slate-600">
          {nombres(total, sinNombre)} {vencimiento(total)}
        </span>
      </span>

      <span
        className={cn(
          estilosBoton("primario"),
          "shrink-0 self-start sm:self-auto",
        )}
      >
        {sinNombre === 0
          ? `${total === 1 ? "Mandarlo" : "Mandarlos"} a revisión`
          : total === 1
            ? "Completarlo"
            : "Completarlos"}
      </span>
    </Link>
  );
}
