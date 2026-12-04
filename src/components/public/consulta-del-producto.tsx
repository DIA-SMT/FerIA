"use client";

import { useState } from "react";

import { BotonAgregar } from "@/components/carrito/boton-agregar";
import { BotonAgregarALista } from "@/components/lista/boton-agregar-a-lista";
import { useLista } from "@/components/lista/estado-lista";
import { EnlaceConsulta } from "@/components/public/enlace-consulta";
import { IconoWhatsapp } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import { hayUnidades, sePuedePedir } from "@/lib/pedidos";
import {
  eleccionEnTexto,
  VALORES_A_LA_VISTA,
  type VarianteDelProducto,
} from "@/lib/variantes-del-producto";
import { linkWhatsapp, mensajeConsultaProducto } from "@/lib/whatsapp";

/** Lo que hace falta del producto; sale tal cual de `ProductoPublico`. */
interface ProductoDeLaConsulta {
  id: string;
  nombre: string;
  imagenes: string[];
  disponible: boolean;
  precio: number | null;
  stock: number | null;
  variantes?: VarianteDelProducto[];
}

/**
 * Cuándo el botón dice sólo «Consultar» (ver `compacta`). En la ficha, sólo
 * con la bolsa al lado, que le quita lugar. Van escritas enteras para que
 * Tailwind las vea.
 */
const ACORTAR = {
  tarjeta: { corto: "@min-[17rem]:hidden", largo: "@max-[17rem]:hidden" },
  fichaConLista: {
    corto: "@min-[22rem]:hidden",
    largo: "@max-[22rem]:hidden",
  },
} as const;

/**
 * El pie de la tarjeta de un producto: lo que se puede elegir, si hay algo, y
 * el botón de consultar por WhatsApp («Agregar al pedido» si hay pedidos).
 *
 * Las variantes (talle, color, sabor: ver `src/lib/variantes-del-producto.ts`)
 * son una fila de botones cada una. El vecino toca uno de cada una y la
 * consulta sale con lo elegido («…quería consultar por "Remera (Talle M, Color
 * Negro)"»); tocarlo de nuevo lo suelta. No hace falta elegir en todas: se
 * consulta igual, con lo que haya. Si una tiene muchos valores se ven los
 * primeros y «+N más» abre el resto, para que veinte colores no estiren la
 * tarjeta.
 *
 * Con un producto que tiene variantes se consulta aunque haya pedidos: el
 * carrito todavía no lleva la elección, y un pedido sin el talle sería un
 * pedido incompleto. Hoy los pedidos están apagados, así que no se nota.
 *
 * Sin pedidos, al lado de «Consultar» va la bolsa de «Tu lista» (ver
 * `src/lib/lista.ts`), para juntar varios y consultarlos en un solo mensaje.
 * En la tarjeta del catálogo va sobre la foto: en el celular, de a dos, al
 * lado no entraba ni «Consultar».
 */
export function ConsultaDelProducto({
  producto,
  stand,
  whatsapp,
  pedidos,
  precios = false,
  texto,
  ancho = false,
  compacta = false,
  enLaFicha = false,
  className,
}: {
  producto: ProductoDeLaConsulta;
  stand: { slug: string; emprendimiento: string };
  whatsapp: string;
  /** Si el marketplace tiene pedidos (ver `EstadoMarketplace`). */
  pedidos: boolean;
  /**
   * Si el precio se ve en este stand (`EstadoMarketplace`): sólo así viaja a
   * «Tu lista».
   */
  precios?: boolean;
  /** Lo que dice el botón sin nada elegido. */
  texto: string;
  /** El botón a todo el ancho, como en la tarjeta; en la carta va justo. */
  ancho?: boolean;
  /**
   * Para la tarjeta del catálogo, que es un `@container`. Si es angosta para
   * «Consultar por este producto» —en el celular, de a dos, y también en la
   * compu, de a tres al lado de los datos del stand—, el botón dice sólo
   * «Consultar»: antes el texto se cortaba con «…». En el celular, además, lo
   * que se puede elegir queda para la ficha.
   */
  compacta?: boolean;
  /**
   * En la ficha del producto, que tiene a la vista todo lo que se puede
   * elegir. Su pie es un `@container`.
   */
  enLaFicha?: boolean;
  className?: string;
}) {
  const lista = useLista();
  const variantes = producto.variantes ?? [];
  // Lo elegido y si se abrió «+N más», por variante y en su orden.
  const [elegidos, setElegidos] = useState<ReadonlyArray<string | null>>(() =>
    variantes.map(() => null),
  );
  const [abiertas, setAbiertas] = useState<ReadonlyArray<boolean>>(() =>
    variantes.map(() => false),
  );

  // Agotado no hay nada que consultar ni que elegir.
  if (!hayUnidades(producto)) return null;

  const eleccion = eleccionEnTexto(
    variantes.flatMap(({ nombre }, indice) => {
      const valor = elegidos[indice];
      return valor ? [{ nombre, valor }] : [];
    }),
  );

  const conLista = lista !== null;
  const acortar = compacta
    ? ACORTAR.tarjeta
    : enLaFicha && conLista
      ? ACORTAR.fichaConLista
      : null;
  // La bolsa va al lado de «Consultar», salvo en la tarjeta: ahí, sobre la
  // foto.
  const alLado = conLista && !compacta;

  const enlace = (
    <EnlaceConsulta
      href={linkWhatsapp(
        whatsapp,
        mensajeConsultaProducto(
          stand.emprendimiento,
          producto.nombre,
          eleccion,
        ),
      )}
      evento={{ producto: producto.id }}
      className={cn(
        "inline-flex max-w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100",
        ancho && (alLado ? "min-w-0 flex-1" : "w-full"),
      )}
    >
      <IconoWhatsapp className="size-4 shrink-0" />
      {acortar && !eleccion && (
        <span className={cn("truncate", acortar.corto)}>
          Consultar
          <span className="sr-only"> por {producto.nombre}</span>
        </span>
      )}
      <span className={cn("truncate", acortar && !eleccion && acortar.largo)}>
        {eleccion ? `Consultar por ${eleccion}` : texto}
      </span>
    </EnlaceConsulta>
  );

  const accion =
    pedidos && sePuedePedir(producto) && variantes.length === 0 ? (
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
    ) : conLista ? (
      // En la tarjeta la bolsa es `absolute` y no ocupa lugar en el renglón.
      <div
        className={cn(alLado && "flex gap-2", alLado && !ancho && "flex-wrap")}
      >
        {enlace}
        <BotonAgregarALista
          producto={{
            id: producto.id,
            nombre: producto.nombre,
            imagen: producto.imagenes[0] ?? null,
            precio: precios ? producto.precio : null,
          }}
          stand={{ ...stand, whatsapp }}
          eleccion={eleccion}
          // Fuera de la ficha, con algo para elegir y nada elegido, la bolsa
          // abre la ficha (ver `BotonAgregarALista`).
          elegirEnLaFicha={!enLaFicha && variantes.length > 0 && !eleccion}
          texto={compacta ? "nunca" : ancho ? "siempre" : "si-entra"}
          sobreLaFoto={compacta}
        />
      </div>
    ) : (
      enlace
    );

  if (variantes.length === 0) {
    return <div className={className}>{accion}</div>;
  }

  return (
    <div className={cn("space-y-3", className)}>
      {variantes.map(({ nombre, valores }, indice) => {
        const elegido = elegidos[indice] ?? null;
        const aLaVista = abiertas[indice]
          ? valores
          : valores.slice(0, VALORES_A_LA_VISTA);
        const ocultos = valores.length - aLaVista.length;
        return (
          <div
            key={nombre || indice}
            role="group"
            className={cn(compacta && "max-sm:hidden")}
            aria-label={
              nombre
                ? `Elegí ${nombre.toLocaleLowerCase("es")}`
                : "Elegí una opción"
            }
          >
            <p className="text-xs font-medium text-slate-500">
              {nombre || "Para elegir"}
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {aLaVista.map((valor) => {
                const activo = valor === elegido;
                return (
                  <li key={valor}>
                    <button
                      type="button"
                      aria-pressed={activo}
                      onClick={() =>
                        setElegidos((actuales) =>
                          actuales.map((anterior, posicion) =>
                            posicion === indice
                              ? activo
                                ? null
                                : valor
                              : anterior,
                          ),
                        )
                      }
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600",
                        activo
                          ? "border-municipal-500 bg-municipal-50 text-municipal-800 ring-1 ring-municipal-500"
                          : "border-slate-300 bg-superficie text-slate-700 hover:border-slate-400",
                      )}
                    >
                      {valor}
                    </button>
                  </li>
                );
              })}
              {ocultos > 0 && (
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      setAbiertas((actuales) =>
                        actuales.map((abierta, posicion) =>
                          posicion === indice ? true : abierta,
                        ),
                      )
                    }
                    className="rounded-full px-2 py-1 text-xs font-medium text-municipal-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-municipal-600"
                  >
                    +{ocultos} más
                  </button>
                </li>
              )}
            </ul>
          </div>
        );
      })}
      {accion}
    </div>
  );
}
