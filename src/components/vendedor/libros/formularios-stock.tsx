"use client";

import Link from "next/link";
import { useState } from "react";

import {
  empezarControlDeStock,
  registrarAjuste,
  registrarEntrada,
} from "@/actions/libros";
import { AvisoDelEnvio } from "@/components/ui/aviso-flotante";
import { AreaTexto, Campo, Entrada, Seleccion } from "@/components/ui/campo";
import {
  BotonGuardar,
  OpcionesEnBotones,
  useEnvio,
} from "@/components/vendedor/libros/envio";
import { cn } from "@/lib/cn";
import type { EstadoFormulario } from "@/lib/form";
import { RUTAS_LIBROS } from "@/lib/libros";

/**
 * Los formularios de la pantalla de stock de un producto: empezar a
 * controlarlo, cargar una entrada y corregir el número.
 */

/** Para un producto sin control de stock (`stock` en null). */
export function FormularioEmpezarControl({
  productoId,
}: {
  productoId: string;
}) {
  const { estado, enviando, alEnviar } = useEnvio(empezarControlDeStock);

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-4">
      <AvisoDelEnvio estado={estado} soloErrores />
      <input type="hidden" name="productoId" value={productoId} />
      <Campo
        htmlFor="stock"
        etiqueta="¿Cuántas tenés ahora?"
        ayuda="Si ponés 0, tu vidriera lo va a mostrar «Sin stock»."
        errores={estado.errores?.stock}
        requerido
      >
        <Entrada
          name="stock"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          errores={estado.errores?.stock}
          className="h-12 text-lg font-semibold sm:max-w-40"
        />
      </Campo>
      <BotonGuardar enviando={enviando} tamanio="lg">
        Empezar a controlar el stock
      </BotonGuardar>
    </form>
  );
}

type Modo = "entrada" | "ajuste";

/** Para un producto con control de stock: entrada o ajuste. */
export function MovimientoDeStock({
  productoId,
  stock,
  proveedores,
}: {
  productoId: string;
  stock: number;
  proveedores: Array<{ id: string; nombre: string }>;
}) {
  const [modo, setModo] = useState<Modo>("entrada");

  return (
    <div className="space-y-5">
      <div
        role="group"
        aria-label="Qué querés cargar"
        className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
      >
        {(
          [
            ["entrada", "Entró mercadería"],
            ["ajuste", "Corregir el número"],
          ] as const
        ).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={modo === valor}
            onClick={() => setModo(valor)}
            className={cn(
              "min-h-10 rounded-lg px-2 text-sm font-semibold transition-colors",
              modo === valor
                ? "bg-superficie text-municipal-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            {texto}
          </button>
        ))}
      </div>

      {modo === "entrada" ? (
        <FormularioEntrada productoId={productoId} proveedores={proveedores} />
      ) : (
        <FormularioAjuste productoId={productoId} stock={stock} />
      )}
    </div>
  );
}

function FormularioEntrada({
  productoId,
  proveedores,
}: {
  productoId: string;
  proveedores: Array<{ id: string; nombre: string }>;
}) {
  const { estado, enviando, alEnviar, vuelta } = useEnvio(registrarEntrada);

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-5">
      <AvisoDelEnvio estado={estado} />
      <input type="hidden" name="productoId" value={productoId} />
      <CamposDeEntrada key={vuelta} estado={estado} proveedores={proveedores} />
      <BotonGuardar enviando={enviando} tamanio="lg" ancho>
        Sumar al stock
      </BotonGuardar>
    </form>
  );
}

function CamposDeEntrada({
  estado,
  proveedores,
}: {
  estado: EstadoFormulario;
  proveedores: Array<{ id: string; nombre: string }>;
}) {
  const errores = estado.errores;
  const [tipo, setTipo] = useState<"PRODUCCION" | "COMPRA">("PRODUCCION");

  return (
    <>
      <OpcionesEnBotones
        name="tipo"
        leyenda="¿De dónde salió?"
        valor={tipo}
        alCambiar={setTipo}
        errores={errores?.tipo}
        columnas="grid-cols-2"
        opciones={[
          {
            valor: "PRODUCCION",
            etiqueta: "Lo hice",
            detalle: "Producción propia",
          },
          { valor: "COMPRA", etiqueta: "Lo compré", detalle: "Para revender" },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          htmlFor="cantidad"
          etiqueta="¿Cuántas entraron?"
          errores={errores?.cantidad}
          requerido
        >
          <Entrada
            name="cantidad"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            errores={errores?.cantidad}
            className="h-12 text-lg font-semibold"
          />
        </Campo>

        <Campo
          htmlFor="costo"
          etiqueta="¿Cuánto te costó todo?"
          ayuda="Opcional. El total de esta tanda; el costo por unidad lo sacamos nosotros."
          errores={errores?.costo}
        >
          <div className="relative">
            <span
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500"
              aria-hidden="true"
            >
              $
            </span>
            <Entrada
              name="costo"
              inputMode="decimal"
              autoComplete="off"
              errores={errores?.costo}
              className="h-12 pl-7"
            />
          </div>
        </Campo>
      </div>

      <Campo
        htmlFor="proveedorId"
        etiqueta="Proveedor"
        ayuda={
          proveedores.length === 0 ? (
            <>
              Opcional. Todavía no cargaste ninguno:{" "}
              <Link
                href={`${RUTAS_LIBROS.proveedores}/nuevo`}
                className="font-medium text-municipal-700 hover:text-municipal-800"
              >
                sumá tus proveedores
              </Link>
              .
            </>
          ) : (
            "Opcional."
          )
        }
        errores={errores?.proveedorId}
      >
        <Seleccion
          name="proveedorId"
          defaultValue=""
          placeholder="Sin proveedor"
          disabled={proveedores.length === 0}
          opciones={proveedores.map((proveedor) => ({
            valor: proveedor.id,
            etiqueta: proveedor.nombre,
          }))}
          errores={errores?.proveedorId}
          className="h-12"
        />
      </Campo>

      <Campo htmlFor="nota" etiqueta="Nota" errores={errores?.nota}>
        <AreaTexto
          name="nota"
          rows={2}
          maxLength={300}
          placeholder="Opcional. Ej. Tanda para la feria del sábado."
          errores={errores?.nota}
        />
      </Campo>
    </>
  );
}

function FormularioAjuste({
  productoId,
  stock,
}: {
  productoId: string;
  stock: number;
}) {
  const { estado, enviando, alEnviar, vuelta } = useEnvio(registrarAjuste);
  const errores = estado.errores;

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-5">
      <AvisoDelEnvio estado={estado} />
      <input type="hidden" name="productoId" value={productoId} />
      {/* Con cada ajuste guardado se rearma, y arranca del número nuevo. */}
      <div key={`${vuelta}-${stock}`} className="space-y-5">
        <Campo
          htmlFor="stock"
          etiqueta="¿Cuántas tenés ahora?"
          ayuda={`Contá lo que tenés y ponelo acá: figura ${stock}. Se guarda la diferencia.`}
          errores={errores?.stock}
          requerido
        >
          <Entrada
            name="stock"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={stock}
            errores={errores?.stock}
            className="h-12 text-lg font-semibold sm:max-w-40"
          />
        </Campo>

        <Campo htmlFor="nota" etiqueta="Motivo" errores={errores?.nota}>
          <AreaTexto
            name="nota"
            rows={2}
            maxLength={300}
            placeholder="Opcional. Ej. Se rompieron dos, regalé uno."
            errores={errores?.nota}
          />
        </Campo>
      </div>
      <BotonGuardar enviando={enviando} tamanio="lg" ancho>
        Corregir el stock
      </BotonGuardar>
    </form>
  );
}
