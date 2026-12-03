"use client";

import { useId, useRef, useState } from "react";

import { BORDE_NORMAL, ESTILO_CONTROL } from "@/components/ui/campo";
import { IconoCerrar, IconoMas, IconoTacho } from "@/components/ui/iconos";
import { cn } from "@/lib/cn";
import {
  ejemploDeVariantes,
  LARGO_DE_NOMBRE,
  LARGO_DE_VALOR,
  leerVariantes,
  MAXIMO_VALORES,
  MAXIMO_VARIANTES,
  sumarValores,
  type SugerenciaDeVariante,
  type VarianteDelProducto,
} from "@/lib/variantes-del-producto";

/** Una variante mientras se arma, con lo que está a medio escribir. */
interface Grupo {
  /** Para React y para el foco: el nombre se puede cambiar. */
  clave: number;
  nombre: string;
  valores: string[];
  escrito: string;
}

let ultimaClave = 0;
function grupoNuevo(nombre: string, valores: string[] = []): Grupo {
  ultimaClave += 1;
  return { clave: ultimaClave, nombre, valores, escrito: "" };
}

/** Para comparar nombres sin importar mayúsculas. */
function mismoNombre(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase("es") === b.trim().toLocaleLowerCase("es");
}

/**
 * Las variantes del producto: talle, color, sabor… (ver
 * `src/lib/variantes-del-producto.ts`, pedido del 3/12/2026).
 *
 * Arranca cerrado, con «Agregar variantes» y una ayuda según el rubro. Al
 * abrirlo ofrece las variantes que se suelen usar en su rubro («Talle»,
 * «Color»…) y «Otra», para ponerle el nombre que quiera. Cada variante tiene
 * sus valores: se escriben de a uno o varios juntos, separados por coma —como
 * el feriante los tiene anotados—, y las sugeridas traen algunos para sumar
 * con un toque (S, M, L…).
 *
 * Viaja al servidor en un campo oculto, en JSON, con lo que esté a medio
 * escribir: si toca «Enviar» sin «Agregar», no se pierde. El formulario
 * recibe cada cambio por `onCambiar`, porque cambiar una variante con un
 * botón no dispara su `onChange` y el borrador se tiene que guardar igual.
 */
export function CampoVariantes({
  variantes,
  sugerencias,
  onCambiar,
  errores,
}: {
  /** Las que tenía al abrir el formulario. */
  variantes: VarianteDelProducto[];
  /** Las del rubro (ver `sugerenciasDeVariantes`). */
  sugerencias: SugerenciaDeVariante[];
  onCambiar: (variantes: VarianteDelProducto[]) => void;
  errores?: string[];
}) {
  const id = useId();
  const [grupos, setGrupos] = useState<Grupo[]>(() =>
    variantes.map((variante) => grupoNuevo(variante.nombre, variante.valores)),
  );
  const [abierto, setAbierto] = useState(variantes.length > 0);
  // El campo que toma el foco cuando aparece: el de los valores de una
  // variante recién agregada, o su nombre si es «Otra».
  const enfocar = useRef<string | null>(null);

  const conLoEscrito = grupos.map((grupo) => ({
    nombre: grupo.nombre,
    valores: sumarValores(grupo.valores, grupo.escrito),
  }));

  function cambiar(nuevos: Grupo[]): void {
    setGrupos(nuevos);
    onCambiar(
      leerVariantes(
        nuevos.map((grupo) => ({
          nombre: grupo.nombre,
          valores: grupo.valores,
        })),
      ),
    );
  }

  function cambiarGrupo(clave: number, cambio: Partial<Grupo>): void {
    cambiar(
      grupos.map((grupo) =>
        grupo.clave === clave ? { ...grupo, ...cambio } : grupo,
      ),
    );
  }

  function agregarGrupo(sugerencia: SugerenciaDeVariante | null): void {
    const grupo = grupoNuevo(sugerencia?.nombre ?? "");
    enfocar.current = `${grupo.clave}-${sugerencia ? "valor" : "nombre"}`;
    cambiar([...grupos, grupo]);
  }

  /** Un campo que toma el foco si es el que se acaba de agregar. */
  function alAparecer(campo: string) {
    return (elemento: HTMLInputElement | null) => {
      if (elemento && enfocar.current === campo) {
        enfocar.current = null;
        elemento.focus();
      }
    };
  }

  // Las del rubro que todavía no usa.
  const libres = sugerencias.filter(
    (sugerencia) =>
      !grupos.some((grupo) => mismoNombre(grupo.nombre, sugerencia.nombre)),
  );

  return (
    <div>
      <input
        type="hidden"
        name="variantes"
        value={JSON.stringify(conLoEscrito)}
      />

      {!abierto ? (
        <div>
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-municipal-300 bg-superficie px-3 py-2 text-sm font-medium text-municipal-700 transition-colors hover:bg-municipal-50"
          >
            <IconoMas className="size-4" />
            Agregar variantes
          </button>
          <p className="mt-1.5 text-xs text-slate-500">
            {ejemploDeVariantes(sugerencias)} Si viene en varios, el vecino
            elige y te llega en el mensaje de WhatsApp.
          </p>
        </div>
      ) : (
        <fieldset aria-describedby={`${id}-ayuda`}>
          <legend className="text-sm font-medium text-slate-700">
            Variantes (opcional)
          </legend>
          <p id={`${id}-ayuda`} className="mt-0.5 text-xs text-slate-500">
            El vecino elige y te llega en el mensaje de WhatsApp. No hace falta
            que elija en todas.
          </p>

          {grupos.map((grupo) => {
            const sugerida = sugerencias.find((sugerencia) =>
              mismoNombre(sugerencia.nombre, grupo.nombre),
            );
            const rapidos = (sugerida?.valores ?? []).filter(
              (valor) =>
                !grupo.valores.some((otro) => mismoNombre(otro, valor)),
            );
            const lleno = grupo.valores.length >= MAXIMO_VALORES;
            const titulo = grupo.nombre.trim() || "la variante sin nombre";

            const agregarEscrito = (): void => {
              if (!grupo.escrito.trim()) return;
              cambiarGrupo(grupo.clave, {
                valores: sumarValores(grupo.valores, grupo.escrito),
                escrito: "",
              });
            };

            return (
              <div
                key={grupo.clave}
                role="group"
                aria-label={grupo.nombre.trim() || "Variante sin nombre"}
                className="mt-3 rounded-lg border border-slate-200 p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    ref={alAparecer(`${grupo.clave}-nombre`)}
                    value={grupo.nombre}
                    onChange={(evento) =>
                      cambiarGrupo(grupo.clave, {
                        nombre: evento.target.value,
                      })
                    }
                    onKeyDown={(evento) => {
                      // Enter mandaba el formulario.
                      if (evento.key === "Enter") evento.preventDefault();
                    }}
                    aria-label="Nombre de la variante"
                    placeholder="Nombre, ej. Color"
                    maxLength={LARGO_DE_NOMBRE}
                    autoComplete="off"
                    className={cn(
                      ESTILO_CONTROL,
                      BORDE_NORMAL,
                      "min-w-0 flex-1 font-medium",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      cambiar(
                        grupos.filter((otro) => otro.clave !== grupo.clave),
                      )
                    }
                    aria-label={`Sacar ${titulo}`}
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                  >
                    <IconoTacho className="size-4" />
                  </button>
                </div>

                {grupo.valores.length > 0 && (
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {grupo.valores.map((valor) => (
                      <li
                        key={valor}
                        className="inline-flex items-center gap-1 rounded-full border border-municipal-200 bg-municipal-50 py-0.5 pr-1 pl-2.5 text-sm text-municipal-800"
                      >
                        {valor}
                        <button
                          type="button"
                          onClick={() =>
                            cambiarGrupo(grupo.clave, {
                              valores: grupo.valores.filter(
                                (otro) => otro !== valor,
                              ),
                            })
                          }
                          aria-label={`Sacar ${valor}`}
                          className="flex size-6 items-center justify-center rounded-full text-municipal-600 transition-colors hover:bg-municipal-100 hover:text-municipal-800"
                        >
                          <IconoCerrar className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {!lleno && rapidos.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-500">Sumar:</span>
                    {rapidos.map((valor) => (
                      <button
                        key={valor}
                        type="button"
                        onClick={() =>
                          cambiarGrupo(grupo.clave, {
                            valores: sumarValores(grupo.valores, valor),
                          })
                        }
                        aria-label={`Sumar ${valor}`}
                        className="rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-sm text-slate-600 transition-colors hover:border-municipal-400 hover:text-municipal-700"
                      >
                        + {valor}
                      </button>
                    ))}
                  </div>
                )}

                {lleno ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Llegaste a {MAXIMO_VALORES}, el máximo por variante.
                  </p>
                ) : (
                  <div className="mt-2.5 flex gap-2">
                    <input
                      ref={alAparecer(`${grupo.clave}-valor`)}
                      value={grupo.escrito}
                      onChange={(evento) =>
                        cambiarGrupo(grupo.clave, {
                          escrito: evento.target.value,
                        })
                      }
                      onKeyDown={(evento) => {
                        // Enter suma lo escrito; sin esto mandaba el
                        // formulario.
                        if (evento.key === "Enter") {
                          evento.preventDefault();
                          agregarEscrito();
                        }
                      }}
                      // Sin `name`: lo que se manda es el campo oculto.
                      aria-label={`Valores de ${titulo}`}
                      placeholder={
                        grupo.valores.length === 0
                          ? "Escribí uno o varios, separados por coma"
                          : "Otro más"
                      }
                      maxLength={LARGO_DE_VALOR * MAXIMO_VALORES}
                      autoComplete="off"
                      enterKeyHint="done"
                      className={cn(
                        ESTILO_CONTROL,
                        BORDE_NORMAL,
                        "min-w-0 flex-1",
                      )}
                    />
                    <button
                      type="button"
                      onClick={agregarEscrito}
                      disabled={!grupo.escrito.trim()}
                      className="shrink-0 rounded-lg border border-municipal-300 bg-superficie px-3 py-2 text-sm font-medium text-municipal-700 transition-colors hover:bg-municipal-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Agregar
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {grupos.length < MAXIMO_VARIANTES && (
            <div className="mt-3">
              <p className="text-xs font-medium text-slate-600">
                {grupos.length === 0
                  ? "¿Qué puede elegir el vecino?"
                  : "Agregar otra variante"}
              </p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {libres.map((sugerencia) => (
                  <li key={sugerencia.nombre}>
                    <button
                      type="button"
                      onClick={() => agregarGrupo(sugerencia)}
                      className="inline-flex items-center gap-1 rounded-full border border-municipal-300 bg-superficie px-3 py-1 text-sm font-medium text-municipal-700 transition-colors hover:bg-municipal-50"
                    >
                      <IconoMas className="size-3.5" />
                      {sugerencia.nombre}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => agregarGrupo(null)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1 text-sm font-medium text-slate-600 transition-colors hover:border-municipal-400 hover:text-municipal-700"
                  >
                    <IconoMas className="size-3.5" />
                    Otra
                  </button>
                </li>
              </ul>
            </div>
          )}

          {errores?.[0] && (
            <p className="mt-1.5 text-sm text-red-700">{errores[0]}</p>
          )}
        </fieldset>
      )}
    </div>
  );
}
