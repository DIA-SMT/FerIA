"use client";

import type { MedioPago } from "@prisma/client";
import { useState } from "react";

import { registrarVenta } from "@/actions/libros";
import { AvisoDelEnvio } from "@/components/ui/aviso-flotante";
import { AreaTexto, Campo, Entrada } from "@/components/ui/campo";
import { IconoMas, IconoMenos } from "@/components/ui/iconos";
import { Tarjeta, TarjetaCuerpo } from "@/components/ui/tarjeta";
import {
  BotonGuardar,
  OpcionesEnBotones,
  useEnvio,
} from "@/components/vendedor/libros/envio";
import { cn } from "@/lib/cn";
import type { EstadoFormulario } from "@/lib/form";
import {
  importeDeVenta,
  importeParaCampo,
  leerImporte,
  MEDIOS_DE_PAGO_CORTOS,
  plata,
} from "@/lib/libros";

/**
 * Registrar una venta, pensado para hacerlo parado en la feria: un toque para
 * el producto (y su precio sale solo), más y menos para la cantidad, un toque
 * para el medio de pago y listo. Al registrarla, el formulario queda vacío
 * para la próxima, salvo la fecha: quien carga a la noche las ventas del
 * sábado las carga todas con la misma.
 */

export interface ProductoParaVender {
  id: string;
  nombre: string;
  precio: number | null;
  /** `null`: no lleva control de stock. */
  stock: number | null;
}

/** «Otra cosa»: lo que no está en el catálogo se escribe. */
const OTRA = "otra";

/** Con más que esto, aparece el buscador arriba de los productos. */
const PRODUCTOS_SIN_BUSCADOR = 8;

const MEDIOS = (Object.keys(MEDIOS_DE_PAGO_CORTOS) as MedioPago[]).map(
  (valor) => ({ valor, etiqueta: MEDIOS_DE_PAGO_CORTOS[valor] }),
);

export function FormularioVenta({
  productos,
  hoy,
}: {
  productos: ProductoParaVender[];
  /** Hoy en Tucumán, `AAAA-MM-DD`, calculado en el servidor. */
  hoy: string;
}) {
  const { estado, enviando, alEnviar, vuelta } = useEnvio(registrarVenta);
  const [fecha, setFecha] = useState(hoy);

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-4">
      <AvisoDelEnvio estado={estado} />

      <Tarjeta>
        <TarjetaCuerpo className="space-y-6">
          {/* La `key` es la que vacía los campos después de cada venta. */}
          <CamposDeVenta key={vuelta} productos={productos} estado={estado} />

          <Campo
            htmlFor="fecha"
            etiqueta="Fecha"
            ayuda={fecha !== hoy ? "Ojo: no es la de hoy." : undefined}
            errores={estado.errores?.fecha}
          >
            <Entrada
              name="fecha"
              type="date"
              max={hoy}
              value={fecha}
              onChange={(evento) => setFecha(evento.target.value)}
              errores={estado.errores?.fecha}
              className="h-12 sm:max-w-56"
            />
          </Campo>
        </TarjetaCuerpo>
      </Tarjeta>

      <BotonGuardar
        enviando={enviando}
        textoEnviando="Registrando…"
        tamanio="lg"
        ancho
      >
        Registrar venta
      </BotonGuardar>

      {/* El aviso flotante se va a los pocos segundos; si la venta tocó el
          stock, el emprendedor tiene que poder leerlo después. */}
      {estado.ok && estado.mensaje && (
        <p className="text-center text-sm text-slate-600">
          Última: {estado.mensaje}
        </p>
      )}
    </form>
  );
}

function CamposDeVenta({
  productos,
  estado,
}: {
  productos: ProductoParaVender[];
  estado: EstadoFormulario;
}) {
  const errores = estado.errores;

  const [eleccion, setEleccion] = useState(productos.length > 0 ? "" : OTRA);
  const [busqueda, setBusqueda] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [precio, setPrecio] = useState("");
  const [medio, setMedio] = useState<MedioPago>("EFECTIVO");

  function elegir(valor: string): void {
    setEleccion(valor);
    // El precio del catálogo sale precargado. Sin precio, o con «Otra cosa»,
    // el campo se vacía: si no, quedaba el del producto anterior y se cobraba
    // lo de otro sin que nadie lo note.
    const producto = productos.find((item) => item.id === valor);
    setPrecio(
      producto?.precio != null ? importeParaCampo(producto.precio) : "",
    );
  }

  function sumar(paso: number): void {
    const actual = Number.parseInt(cantidad, 10);
    const base = Number.isFinite(actual) ? actual : 0;
    setCantidad(String(Math.max(1, base + paso)));
  }

  const filtro = normalizar(busqueda);
  const visibles = productos.filter(
    (producto) =>
      producto.id === eleccion || normalizar(producto.nombre).includes(filtro),
  );

  const precioLeido = leerImporte(precio);
  const unidades = Number.parseInt(cantidad, 10);
  const total =
    precioLeido !== null && Number.isFinite(unidades) && unidades > 0
      ? importeDeVenta({ cantidad: unidades, precioUnitario: precioLeido })
      : null;

  const errorDeQue = errores?.descripcion ?? errores?.productoId;

  return (
    <>
      <input
        type="hidden"
        name="productoId"
        value={eleccion === OTRA ? "" : eleccion}
      />

      <div className="space-y-3">
        {productos.length > PRODUCTOS_SIN_BUSCADOR && (
          <Entrada
            name="buscar"
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar en tu catálogo"
            aria-label="Buscar en tu catálogo"
          />
        )}
        <OpcionesEnBotones
          name="eleccion"
          leyenda="¿Qué vendiste?"
          valor={eleccion}
          alCambiar={elegir}
          errores={eleccion === OTRA ? undefined : errorDeQue}
          opciones={[
            ...visibles.map((producto) => ({
              valor: producto.id,
              etiqueta: producto.nombre,
              detalle: detalleDelProducto(producto),
            })),
            { valor: OTRA, etiqueta: "Otra cosa", detalle: "La escribís vos" },
          ]}
        />
        {productos.length === 0 ? (
          <p className="text-xs text-slate-500">
            Todavía no tenés productos en tu catálogo, así que escribí qué
            vendiste. Cuando los cargues, acá los vas a elegir con un toque.
          </p>
        ) : (
          filtro !== "" &&
          visibles.length === 0 && (
            <p className="text-xs text-slate-500">
              Ningún producto de tu catálogo se llama así. Probá con otra
              palabra o elegí «Otra cosa».
            </p>
          )
        )}
      </div>

      {eleccion === OTRA && (
        <Campo
          htmlFor="descripcion"
          etiqueta="¿Qué fue?"
          errores={errorDeQue}
          requerido
        >
          <Entrada
            name="descripcion"
            maxLength={140}
            placeholder="Ej. Docena de empanadas"
            errores={errorDeQue}
            autoComplete="off"
            className="h-12"
          />
        </Campo>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          htmlFor="cantidad"
          etiqueta="Cantidad"
          errores={errores?.cantidad}
        >
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => sumar(-1)}
              aria-label="Uno menos"
              className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-superficie text-slate-700 hover:bg-slate-50"
            >
              <IconoMenos className="size-5" />
            </button>
            <Entrada
              name="cantidad"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={cantidad}
              onChange={(evento) => setCantidad(evento.target.value)}
              errores={errores?.cantidad}
              className="h-12 text-center text-lg font-semibold"
            />
            <button
              type="button"
              onClick={() => sumar(1)}
              aria-label="Uno más"
              className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-superficie text-slate-700 hover:bg-slate-50"
            >
              <IconoMas className="size-5" />
            </button>
          </div>
        </Campo>

        <Campo
          htmlFor="precioUnitario"
          etiqueta="Precio por unidad"
          errores={errores?.precioUnitario}
          requerido
        >
          <div className="relative">
            <span
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500"
              aria-hidden="true"
            >
              $
            </span>
            <Entrada
              name="precioUnitario"
              inputMode="decimal"
              autoComplete="off"
              value={precio}
              onChange={(evento) => setPrecio(evento.target.value)}
              placeholder="0"
              errores={errores?.precioUnitario}
              className="h-12 pl-7 text-lg font-semibold"
            />
          </div>
        </Campo>
      </div>

      <div className="flex items-baseline justify-between rounded-lg bg-slate-50 px-4 py-3">
        <span className="text-sm font-medium text-slate-600">Total</span>
        <span
          className={cn(
            "text-2xl font-bold tracking-tight tabular-nums",
            total === null ? "text-slate-400" : "text-slate-900",
          )}
        >
          {total === null ? "—" : plata(total)}
        </span>
      </div>

      <OpcionesEnBotones
        name="medioPago"
        leyenda="¿Cómo te pagaron?"
        valor={medio}
        alCambiar={setMedio}
        errores={errores?.medioPago}
        // De a dos en el celular: de a tres, «Transferencia» no entraba en
        // el botón. De a cinco recién con el ancho de una compu.
        columnas="grid-cols-2 sm:grid-cols-3 md:grid-cols-5"
        opciones={MEDIOS}
      />

      <details open={errores?.nota ? true : undefined} className="group">
        <summary className="cursor-pointer text-sm font-medium text-municipal-700 hover:text-municipal-800">
          Agregar una nota
        </summary>
        <div className="mt-2">
          <Campo htmlFor="nota" etiqueta="Nota" errores={errores?.nota}>
            <AreaTexto
              name="nota"
              rows={2}
              maxLength={500}
              placeholder="Ej. Me paga la mitad el sábado."
              errores={errores?.nota}
            />
          </Campo>
        </div>
      </details>
    </>
  );
}

function detalleDelProducto(producto: ProductoParaVender): string | undefined {
  const partes: string[] = [];
  if (producto.precio !== null) partes.push(plata(producto.precio));
  if (producto.stock === 0) partes.push("Sin stock");
  else if (producto.stock !== null) partes.push(`Quedan ${producto.stock}`);
  return partes.length > 0 ? partes.join(" · ") : undefined;
}

/** Para buscar sin que importen mayúsculas ni tildes. */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
