import type { MedioPago } from "@prisma/client";

import { borrarVenta } from "@/actions/libros";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { IconoTacho } from "@/components/ui/iconos";
import { aNumero, formatearFechaCorta, type ValorDecimal } from "@/lib/format";
import { importeDeVenta, MEDIOS_DE_PAGO_CORTOS, plata } from "@/lib/libros";

export interface VentaEnLista {
  id: string;
  fecha: Date;
  descripcion: string;
  cantidad: number;
  precioUnitario: ValorDecimal;
  medioPago: MedioPago;
  nota?: string | null;
}

/**
 * Una venta en una lista: qué, cuánto y cómo pagaron. Con `conBorrar`, el
 * tacho para deshacer una carga equivocada.
 */
export function FilaDeVenta({
  venta,
  conFecha = false,
  conBorrar = false,
}: {
  venta: VentaEnLista;
  conFecha?: boolean;
  conBorrar?: boolean;
}) {
  const precio = aNumero(venta.precioUnitario);
  const detalle = [
    `${venta.cantidad} × ${plata(precio)}`,
    MEDIOS_DE_PAGO_CORTOS[venta.medioPago],
    conFecha ? formatearFechaCorta(venta.fecha) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex items-start gap-3 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-slate-900">
          {venta.descripcion}
        </p>
        <p className="text-sm text-slate-500">{detalle}</p>
        {venta.nota && (
          <p className="mt-0.5 text-sm text-slate-600 italic">{venta.nota}</p>
        )}
      </div>
      <p className="shrink-0 pt-0.5 font-semibold text-slate-900 tabular-nums">
        {plata(importeDeVenta(venta))}
      </p>
      {conBorrar && (
        <BotonConfirmar
          accion={borrarVenta}
          campos={{ ventaId: venta.id }}
          confirmacion={`¿Borrar la venta de «${venta.descripcion}»? Si había descontado stock, se devuelve.`}
          variante="fantasma"
          className="-mr-2 shrink-0 px-2 text-red-600 hover:text-red-700"
        >
          <IconoTacho className="size-4" />
          <span className="sr-only">Borrar esta venta</span>
        </BotonConfirmar>
      )}
    </li>
  );
}
