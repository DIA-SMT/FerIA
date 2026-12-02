"use client";

import { useState } from "react";

import { BotonAgregar } from "@/components/carrito/boton-agregar";
import { EnlaceConsulta } from "@/components/public/enlace-consulta";
import { IconoWhatsapp } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { OPCIONES_A_LA_VISTA } from "@/lib/opciones-producto";
import { hayUnidades, sePuedePedir } from "@/lib/pedidos";
import { linkWhatsapp, mensajeConsultaProducto } from "@/lib/whatsapp";

/** Lo que hace falta del producto; sale tal cual de `ProductoPublico`. */
interface ProductoDeLaConsulta {
  id: string;
  nombre: string;
  imagenes: string[];
  disponible: boolean;
  precio: number | null;
  stock: number | null;
  opciones?: string[];
}

/**
 * El pie de la tarjeta de un producto: lo que se puede elegir, si hay algo, y
 * el botón de consultar por WhatsApp («Agregar al pedido» si hay pedidos).
 *
 * Las opciones (colores, modelos, talles: ver `src/lib/opciones-producto.ts`)
 * son botones. El vecino toca una y la consulta sale con ella («…quería
 * consultar por "Moño liso (Lila)"»); tocarla de nuevo la suelta. Si son
 * muchas se ven las primeras y «+N más» abre el resto, para que veinte colores
 * no estiren la tarjeta.
 *
 * Con un producto que tiene opciones se consulta aunque haya pedidos: el
 * carrito todavía no lleva la elección, y un pedido sin el color sería un
 * pedido incompleto. Hoy los pedidos están apagados, así que no se nota.
 */
export function ConsultaDelProducto({
  producto,
  stand,
  whatsapp,
  pedidos,
  texto,
  ancho = false,
  className,
}: {
  producto: ProductoDeLaConsulta;
  stand: { slug: string; emprendimiento: string };
  whatsapp: string;
  /** Si el marketplace tiene pedidos (ver `EstadoMarketplace`). */
  pedidos: boolean;
  /** Lo que dice el botón sin nada elegido. */
  texto: string;
  /** El botón a todo el ancho, como en la tarjeta; en la carta va justo. */
  ancho?: boolean;
  className?: string;
}) {
  const [elegida, setElegida] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);

  // Agotado no hay nada que consultar ni que elegir.
  if (!hayUnidades(producto)) return null;

  const opciones = producto.opciones ?? [];
  const aLaVista = todas ? opciones : opciones.slice(0, OPCIONES_A_LA_VISTA);
  const ocultas = opciones.length - aLaVista.length;

  const accion =
    pedidos && sePuedePedir(producto) && opciones.length === 0 ? (
      <BotonAgregar
        stand={stand}
        producto={{
          id: producto.id,
          nombre: producto.nombre,
          // `sePuedePedir` ya garantizó que no es null.
          precio: producto.precio ?? 0,
          imagen: producto.imagenes[0] ?? null,
        }}
      />
    ) : (
      <EnlaceConsulta
        href={linkWhatsapp(
          whatsapp,
          mensajeConsultaProducto(
            stand.emprendimiento,
            producto.nombre,
            elegida,
          ),
        )}
        evento={{ producto: producto.id }}
        className={cn(
          "inline-flex max-w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100",
          ancho && "w-full",
        )}
      >
        <IconoWhatsapp className="size-4 shrink-0" />
        <span className="truncate">
          {elegida ? `Consultar por ${elegida}` : texto}
        </span>
      </EnlaceConsulta>
    );

  if (opciones.length === 0) {
    return <div className={className}>{accion}</div>;
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div role="group" aria-label="Elegí una opción">
        <p className="text-xs font-medium text-slate-500">Para elegir</p>
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {aLaVista.map((opcion) => {
            const activa = opcion === elegida;
            return (
              <li key={opcion}>
                <button
                  type="button"
                  aria-pressed={activa}
                  onClick={() => setElegida(activa ? null : opcion)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600",
                    activa
                      ? "border-municipal-500 bg-municipal-50 text-municipal-800 ring-1 ring-municipal-500"
                      : "border-slate-300 bg-superficie text-slate-700 hover:border-slate-400",
                  )}
                >
                  {opcion}
                </button>
              </li>
            );
          })}
          {ocultas > 0 && (
            <li>
              <button
                type="button"
                onClick={() => setTodas(true)}
                className="rounded-full px-2 py-1 text-xs font-medium text-municipal-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600"
              >
                +{ocultas} más
              </button>
            </li>
          )}
        </ul>
      </div>
      {accion}
    </div>
  );
}
