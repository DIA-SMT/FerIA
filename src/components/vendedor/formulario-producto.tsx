"use client";

import type { Rubro, TipoDeOferta } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { flushSync } from "react-dom";
import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { guardarBorrador } from "@/actions/borradores";
import type { Variante } from "@/lib/fotos-producto";
import { AvisoDelEnvio } from "@/components/ui/aviso-flotante";
import { estilosBoton } from "@/components/ui/boton";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { AreaTexto, Campo, Casilla, Entrada } from "@/components/ui/campo";
import { AsistenteDeDescripcion } from "@/components/vendedor/asistente-de-descripcion";
import { CampoVariantes } from "@/components/vendedor/campo-variantes";
import { SelectorDeFoto } from "@/components/vendedor/selector-de-foto";
import { IconoCerrar } from "@/components/ui/iconos";
import { Tarjeta, TarjetaCuerpo, TarjetaPie } from "@/components/ui/tarjeta";
import { MAXIMO_FOTOS, PARAMETRO_BORRADOR } from "@/lib/borradores";
import { SECCIONES_SUGERIDAS } from "@/lib/catalogo";
import { cn } from "@/lib/cn";
import { ESTADO_INICIAL, type EstadoFormulario } from "@/lib/form";
import { urlPublica } from "@/lib/media";
import {
  sugerenciasDeVariantes,
  type VarianteDelProducto,
} from "@/lib/variantes-del-producto";

export interface ValoresProducto {
  id: string;
  tipo: TipoDeOferta;
  nombre: string;
  descripcion: string | null;
  imagenes: string[];
  disponible: boolean;
  destacado: boolean;
  /** Ya convertido a `number`: un `Decimal` de Prisma no cruza al cliente. */
  precio: number | null;
  stock: number | null;
  seccion: string | null;
  variantes: VarianteDelProducto[];
}

interface PropsFormularioProducto {
  accion: (
    estado: EstadoFormulario,
    datos: FormData,
  ) => Promise<EstadoFormulario>;
  producto?: ValoresProducto;
  /** El rubro del stand: de él salen las variantes que se le sugieren. */
  rubro: Rubro;
  /**
   * Si la plataforma tiene la IA configurada. Viaja de parada en parada desde
   * la página hasta `SelectorDeFoto`, que es quien ofrece mejorar la foto:
   * `hayIAConfigurada()` lee `process.env` del servidor y esto es un componente
   * de cliente, así que no puede consultarlo por su cuenta.
   */
  hayIA?: boolean;
  /**
   * Si el marketplace está habilitado. Viaja igual que `hayIA` y por el mismo
   * motivo: `hayPreciosPublicos()` lee el entorno del servidor.
   */
  conPrecios?: boolean;
  /** Cuántas fotos puede mejorar con IA hoy; viaja igual que `hayIA`. */
  restantesIA?: number;
  /**
   * Se guarda solo como borrador mientras se arma: el alta de un producto, o
   * un borrador que se está completando. El botón lo manda a revisión.
   */
  autoguardado?: boolean;
  /**
   * Si es para la carta de un gastronómico: un plato o una bebida, con su
   * sección y su precio, y sin la elección entre producto y servicio. Ver
   * `esCarta` en `src/lib/catalogo.ts`.
   */
  carta?: {
    /** Si ya muestra precios: cambia lo que dice la ayuda del precio. */
    conPrecios: boolean;
  };
}

/** Los textos del formulario cuando es para la carta. */
const PARA_LA_CARTA = {
  nombre: "Nombre del plato o la bebida",
  ejemplo: "Ej. Empanadas de carne cortada a cuchillo",
  descripcion:
    "Ingredientes, tamaño de la porción y si es apto para celíacos o vegetariano.",
};

/**
 * Lo que cambia según sea un producto o un servicio. El servicio no lleva
 * cantidad: no se cuenta como unidades en una mesa, y «Marcar no disponible»
 * alcanza para pausarlo.
 */
const SEGUN_TIPO: Record<
  TipoDeOferta,
  {
    titulo: string;
    ayuda: string;
    nombre: string;
    ejemplo: string;
    descripcion: string;
  }
> = {
  PRODUCTO: {
    titulo: "Producto",
    ayuda: "Algo que hacés y se lleva.",
    nombre: "Nombre del producto",
    ejemplo: "Ej. Poncho de lana de oveja",
    descripcion:
      "Materiales, medidas y tiempo de elaboración. Los talles, colores o modelos van abajo, en las variantes.",
  },
  SERVICIO: {
    titulo: "Servicio",
    ayuda: "Algo que hacés para alguien: clases, talleres, arreglos, catering.",
    nombre: "Nombre del servicio",
    ejemplo: "Ej. Taller de telar para principiantes",
    descripcion:
      "Qué incluye, cuánto dura, dónde se hace y con cuánta anticipación hay que pedirlo.",
  },
};

/** Cuánto espera después del último cambio para guardar el borrador. */
const ESPERA_AUTOGUARDADO_MS = 1200;

type EstadoDelBorrador =
  | { estado: "guardando" }
  | { estado: "guardado" }
  | { estado: "error"; mensaje: string };

export function FormularioProducto({
  accion,
  producto: productoDeLaPagina,
  rubro,
  hayIA = true,
  conPrecios = false,
  restantesIA,
  autoguardado = false,
  carta,
}: PropsFormularioProducto) {
  const [estado, enviar] = useActionState(accion, ESTADO_INICIAL);
  const errores = estado.errores;

  // El producto con el que arrancó el formulario. Cada autoguardado vuelve a
  // dibujar la página (la acción revalida) y puede traer el borrador recién
  // creado: si el formulario lo tomara a mitad de la carga, cambiaría lo que
  // muestra (por ejemplo, el campo de la cantidad) mientras el feriante escribe.
  const [producto] = useState(productoDeLaPagina);

  // Fotos ya guardadas que el feriante decide conservar. Se envían al servidor
  // en un único campo separado por comas; las que se quitan se borran del disco.
  const [conservadas, setConservadas] = useState<string[]>(
    producto?.imagenes ?? [],
  );

  // Fotos nuevas que ya pasaron por el selector. Las variantes están subidas a
  // Storage, así que acá sólo viajan sus rutas.
  const [nuevas, setNuevas] = useState<Variante[]>([]);

  // Rutas de variantes que quedaron sin elegir. Al guardar se borran: es lo que
  // evita que cada foto deje dos o tres huérfanas en el bucket.
  const [descartadas, setDescartadas] = useState<string[]>([]);

  // El nombre y la descripción alimentan el prompt de la IA, así que el selector
  // necesita leerlos en vivo mientras el feriante los escribe.
  const [nombre, setNombre] = useState(producto?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(producto?.descripcion ?? "");
  const [tipo, setTipo] = useState<TipoDeOferta>(producto?.tipo ?? "PRODUCTO");
  // Las del producto, no las de una foto (ésas son `nuevas`, arriba).
  const [variantes, setVariantes] = useState<VarianteDelProducto[]>(
    producto?.variantes ?? [],
  );
  const textos = carta ? PARA_LA_CARTA : SEGUN_TIPO[tipo];
  const pidePrecio = conPrecios || carta !== undefined;

  const espacioLibre = MAXIMO_FOTOS - conservadas.length - nuevas.length;

  // Estable (`useCallback`) porque el selector lo tiene entre las dependencias
  // del efecto que procesa cada foto que vuelve del servidor.
  const alConfirmarFoto = useCallback(
    (elegida: Variante | null, sinElegir: string[], reemplaza?: string) => {
      if (elegida) {
        setNuevas((actuales) =>
          reemplaza && actuales.some((v) => v.ruta === reemplaza)
            ? actuales.map((v) => (v.ruta === reemplaza ? elegida : v))
            : [...actuales, elegida],
        );
      }
      setDescartadas((actuales) => [...actuales, ...sinElegir]);
    },
    [],
  );

  /** Quitar una foto nueva: su ruta pasa a la lista de descartadas. */
  function quitarNueva(ruta: string): void {
    setNuevas((actuales) => actuales.filter((v) => v.ruta !== ruta));
    setDescartadas((actuales) => [...actuales, ruta]);
  }

  /*
    El borrador se guarda solo (ver `src/lib/borradores.ts`): un rato después
    del último cambio, y de a un guardado por vez. El id vive en una ref además
    del estado porque el guardado que sigue puede salir antes de que React
    vuelva a dibujar, y sin el id crearía un segundo borrador.
  */
  const formularioRef = useRef<HTMLFormElement>(null);
  const idDelBorrador = useRef<string | null>(producto?.id ?? null);
  const [idEnPantalla, setIdEnPantalla] = useState<string | null>(
    producto?.id ?? null,
  );
  const [borrador, setBorrador] = useState<EstadoDelBorrador | null>(null);
  const guardando = useRef(false);
  const guardarOtraVez = useRef(false);
  const enviarAlTerminar = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guardarRef = useRef<() => Promise<void>>(async () => {});

  const guardarAhora = useCallback(async () => {
    const formulario = formularioRef.current;
    if (!autoguardado || !formulario) return;
    if (guardando.current) {
      guardarOtraVez.current = true;
      return;
    }

    const datos = new FormData(formulario);
    datos.set("formularioCompleto", "1");
    if (idDelBorrador.current) datos.set("productoId", idDelBorrador.current);
    // Hasta que tenga nombre o una foto no hay nada que guardar.
    const hayAlgo =
      idDelBorrador.current !== null ||
      String(datos.get("nombre") ?? "").trim().length >= 2 ||
      String(datos.get("imagenesNuevas") ?? "") !== "";
    if (!hayAlgo) return;

    guardando.current = true;
    setBorrador({ estado: "guardando" });
    const resultado = await guardarBorrador(datos).catch(() => ({
      ok: false as const,
      mensaje: "No se pudo guardar el borrador.",
    }));
    guardando.current = false;

    if (resultado.ok) {
      if (!idDelBorrador.current) {
        idDelBorrador.current = resultado.productoId;
        // Ya, no en el próximo dibujo: si el feriante tocó «Enviar a revisión»
        // mientras se guardaba, el envío sale apenas termina esto, y el campo
        // oculto con el id tiene que estar en el formulario. Si no, el envío
        // creaba un segundo producto (visto en la revisión del 14/12/2026).
        flushSync(() => setIdEnPantalla(resultado.productoId));
        // Si recarga, sigue con este borrador y no con un alta vacía. Va como
        // parámetro y no como otra ruta: cambiar la ruta vuelve a montar la
        // página (`TransicionDePagina`), y el formulario quedaba en blanco y
        // sin el id, así que lo que el feriante volvía a cargar se guardaba
        // como un segundo producto (visto el 11/12/2026).
        const url = new URL(window.location.href);
        url.searchParams.set(PARAMETRO_BORRADOR, resultado.productoId);
        window.history.replaceState(null, "", url);
      }
      setBorrador({ estado: "guardado" });
    } else {
      setBorrador({ estado: "error", mensaje: resultado.mensaje });
    }

    if (enviarAlTerminar.current) {
      enviarAlTerminar.current = false;
      guardarOtraVez.current = false;
      formulario.requestSubmit();
    } else if (guardarOtraVez.current) {
      guardarOtraVez.current = false;
      void guardarRef.current();
    }
  }, [autoguardado]);

  useEffect(() => {
    guardarRef.current = guardarAhora;
  }, [guardarAhora]);

  const programarGuardado = useCallback(() => {
    if (!autoguardado) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => {
      temporizador.current = null;
      void guardarRef.current();
    }, ESPERA_AUTOGUARDADO_MS);
  }, [autoguardado]);

  // Lo que cambia sin pasar por un campo: las fotos, las variantes y el
  // texto de la IA.
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    programarGuardado();
  }, [nombre, descripcion, nuevas, conservadas, variantes, programarGuardado]);

  // Si se va con un guardado esperando, sale igual.
  useEffect(
    () => () => {
      if (temporizador.current) {
        clearTimeout(temporizador.current);
        void guardarRef.current();
      }
    },
    [],
  );

  return (
    <form
      ref={formularioRef}
      action={enviar}
      onChange={autoguardado ? programarGuardado : undefined}
      onKeyDown={(evento) => {
        // Enter en un campo de una línea mandaba el producto a revisión: el
        // único botón del formulario es «Enviar a revisión», y en el celular
        // la tecla «Ir» del teclado hace lo mismo. Así se publicaron
        // productos con sólo el nombre. Las áreas de texto siguen igual.
        const campo = evento.target as HTMLElement;
        if (evento.key === "Enter" && campo.tagName === "INPUT") {
          evento.preventDefault();
        }
      }}
      onSubmit={(evento) => {
        if (temporizador.current) {
          clearTimeout(temporizador.current);
          temporizador.current = null;
        }
        // Mandarlo mientras se guarda podía crear el producto dos veces.
        if (guardando.current) {
          evento.preventDefault();
          enviarAlTerminar.current = true;
        }
      }}
      className="space-y-5"
      noValidate
    >
      {idEnPantalla && (
        <input type="hidden" name="productoId" value={idEnPantalla} />
      )}
      <input
        type="hidden"
        name="imagenesActuales"
        value={conservadas.join(",")}
      />
      <input
        type="hidden"
        name="imagenesNuevas"
        value={nuevas.map((v) => v.ruta).join(",")}
      />
      <input
        type="hidden"
        name="imagenesDescartadas"
        value={descartadas.join(",")}
      />

      <AvisoDelEnvio estado={estado} />

      {/*
        Un solo recorrido, en el orden en que el feriante piensa un producto:
        cómo se llama, cómo se ve, qué es y cuántos tiene. Antes eran dos
        tarjetas —datos arriba, fotos abajo— con dos casillas en el medio, y la
        foto, que es lo que más pesa en una vidriera, quedaba al final.

        «Disponible» ya no está acá: es el botón «Marcar sin stock» de la
        tarjeta del producto, en el stand. El valor viaja oculto para que
        guardar no lo cambie.
      */}
      {(producto?.disponible ?? true) && (
        <input type="hidden" name="disponible" value="on" />
      )}

      <Tarjeta>
        <TarjetaCuerpo className="space-y-7">
          <Paso numero={1} recorrido="producto-nombre">
            {/* Va primero porque cambia lo que se pide abajo. Se filtra por
                esto en la vidriera, así que no es un detalle. En la carta no
                se pregunta: todo es un plato o una bebida, y el tipo viaja
                oculto para que guardar no lo cambie. */}
            {carta ? (
              <input type="hidden" name="tipo" value={tipo} />
            ) : (
              <fieldset>
                <legend className="text-sm font-medium text-slate-700">
                  ¿Qué es?
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(Object.keys(SEGUN_TIPO) as TipoDeOferta[]).map((valor) => (
                    <label
                      key={valor}
                      className={cn(
                        "flex cursor-pointer flex-col gap-0.5 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-municipal-600",
                        tipo === valor
                          ? "border-municipal-500 bg-municipal-50 ring-1 ring-municipal-500"
                          : "border-slate-300 bg-superficie hover:border-slate-400",
                      )}
                    >
                      <input
                        type="radio"
                        name="tipo"
                        value={valor}
                        checked={tipo === valor}
                        onChange={() => setTipo(valor)}
                        className="sr-only"
                      />
                      <span className="text-sm font-semibold text-slate-900">
                        {SEGUN_TIPO[valor].titulo}
                      </span>
                      <span className="text-xs text-slate-500">
                        {SEGUN_TIPO[valor].ayuda}
                      </span>
                    </label>
                  ))}
                </div>
                {errores?.tipo && (
                  <p className="mt-1.5 text-sm text-red-700">
                    {errores.tipo[0]}
                  </p>
                )}
              </fieldset>
            )}

            <div className={carta ? undefined : "mt-5"}>
              <Campo
                htmlFor="nombre"
                etiqueta={textos.nombre}
                errores={errores?.nombre}
                requerido
              >
                <Entrada
                  name="nombre"
                  value={nombre}
                  onChange={(evento) => setNombre(evento.target.value)}
                  placeholder={textos.ejemplo}
                  errores={errores?.nombre}
                  required
                />
              </Campo>
            </div>

            {carta && (
              <div className="mt-5">
                <Campo
                  htmlFor="seccion"
                  etiqueta="Sección de la carta"
                  ayuda="Elegí una o escribí la tuya. La carta se arma agrupada por sección."
                  errores={errores?.seccion}
                >
                  <Entrada
                    name="seccion"
                    list="secciones-de-la-carta"
                    defaultValue={producto?.seccion ?? ""}
                    placeholder="Ej. Empanadas"
                    maxLength={60}
                    autoComplete="off"
                    errores={errores?.seccion}
                  />
                </Campo>
                <datalist id="secciones-de-la-carta">
                  {SECCIONES_SUGERIDAS.map((seccion) => (
                    <option key={seccion} value={seccion} />
                  ))}
                </datalist>
              </div>
            )}
          </Paso>

          <Paso numero={2} recorrido="producto-fotos">
            <p className="text-sm font-medium text-slate-700">Fotos</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Hasta {MAXIMO_FOTOS}. La primera es la portada.
            </p>

            <div className="mt-3 space-y-4">
              {conservadas.length > 0 && (
                <ul className="flex flex-wrap gap-3">
                  {conservadas.map((ruta, indice) => (
                    <li key={ruta} className="relative">
                      <Image
                        src={urlPublica(ruta) ?? ""}
                        alt={`Foto ${indice + 1}`}
                        width={112}
                        height={112}
                        className="size-28 rounded-lg border border-slate-200 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setConservadas((actuales) =>
                            actuales.filter((item) => item !== ruta),
                          )
                        }
                        aria-label={`Quitar la foto ${indice + 1}`}
                        className="paleta-original absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-red-600 text-white shadow-sm transition-colors hover:bg-red-700"
                      >
                        <IconoCerrar className="size-3.5" />
                      </button>
                      {indice === 0 && (
                        <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          Portada
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {nuevas.length > 0 && (
                <ul className="flex flex-wrap gap-3">
                  {nuevas.map((variante, indice) => (
                    <li key={variante.ruta} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={variante.url}
                        alt={variante.titulo}
                        className="size-28 rounded-lg border border-municipal-200 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => quitarNueva(variante.ruta)}
                        aria-label={`Quitar ${variante.titulo}`}
                        className="paleta-original absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-red-600 text-white shadow-sm transition-colors hover:bg-red-700"
                      >
                        <IconoCerrar className="size-3.5" />
                      </button>
                      <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        {conservadas.length === 0 && indice === 0
                          ? "Portada"
                          : variante.titulo}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <SelectorDeFoto
                nombreProducto={nombre}
                descripcionProducto={descripcion}
                onConfirmar={alConfirmarFoto}
                disponibles={espacioLibre}
                fotosNuevas={nuevas.map((v) => v.ruta)}
                hayIA={hayIA}
                restantesIA={restantesIA}
              />
            </div>
          </Paso>

          <Paso numero={3} recorrido="producto-descripcion">
            <div className="space-y-3">
              <Campo
                htmlFor="descripcion"
                etiqueta="Descripción"
                ayuda={textos.descripcion}
                errores={errores?.descripcion}
              >
                <AreaTexto
                  name="descripcion"
                  rows={4}
                  value={descripcion}
                  onChange={(evento) => setDescripcion(evento.target.value)}
                  errores={errores?.descripcion}
                />
              </Campo>

              {/* El texto que vende: con lo que escribió, o con tres preguntas
                  si escribió poco. Pasa por la revisión igual que el resto. */}
              {hayIA && (
                <AsistenteDeDescripcion
                  valor={descripcion}
                  nombreEmprendimiento=""
                  rubro=""
                  objeto="producto"
                  titulo={nombre}
                  onAplicar={setDescripcion}
                />
              )}

              <div className="pt-2">
                <CampoVariantes
                  variantes={producto?.variantes ?? []}
                  sugerencias={sugerenciasDeVariantes(
                    rubro,
                    carta ? "PRODUCTO" : tipo,
                  )}
                  onCambiar={setVariantes}
                  errores={errores?.variantes}
                />
              </div>
            </div>
          </Paso>

          {(tipo === "PRODUCTO" || pidePrecio) && (
            <Paso numero={4} recorrido="producto-cantidad">
              <div className="grid gap-4 sm:grid-cols-2">
                {tipo === "PRODUCTO" && (
                  <Campo
                    htmlFor="stock"
                    etiqueta="Cantidad disponible (opcional)"
                    ayuda="Dejalo vacío si es a pedido o no llevás la cuenta. Con 0 se muestra «sin stock», y con 5 o menos, cuántos quedan."
                    errores={errores?.stock}
                  >
                    {/* Cuánto había al abrir: si no lo cambia, guardar no
                        pisa una venta de «Mis libros» hecha en el medio. */}
                    {producto && (
                      <input
                        type="hidden"
                        name="stockAlAbrir"
                        value={producto.stock ?? ""}
                      />
                    )}
                    <Entrada
                      name="stock"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step="1"
                      defaultValue={producto?.stock ?? ""}
                      placeholder="Sin control de stock"
                      errores={errores?.stock}
                    />
                  </Campo>
                )}

                {/* El precio existe con el marketplace habilitado o en la carta
                  de un gastronómico, que elige si lo muestra. Fuera de eso la
                  vidriera sigue siendo una vidriera y el valor se acuerda por
                  WhatsApp. */}
                {pidePrecio && (
                  <Campo
                    htmlFor="precio"
                    etiqueta="Precio (opcional)"
                    ayuda={`${
                      carta
                        ? carta.conPrecios
                          ? "Se muestra en tu carta. Si lo cambiás, se ve enseguida."
                          : "Se guarda, pero no se muestra hasta que actives «Mostrar precios» en tu carta."
                        : "Dejalo vacío si preferís acordarlo por WhatsApp."
                    }${
                      // Sin precio por variante (pedido del 3/12/2026).
                      variantes.length > 0
                        ? " Si cambia según la variante, poné el más bajo."
                        : ""
                    }`}
                    errores={errores?.precio}
                  >
                    <Entrada
                      name="precio"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      defaultValue={producto?.precio ?? ""}
                      placeholder="0,00"
                      errores={errores?.precio}
                    />
                  </Campo>
                )}
              </div>
            </Paso>
          )}

          <div className="border-t border-slate-100 pt-5">
            <Casilla
              name="destacado"
              etiqueta="Destacado"
              ayuda={`Lleva la etiqueta «Destacado» en tu stand y Migue lo tiene en cuenta para tus publicaciones. El lugar lo elegís con «Ordenar ${carta ? "carta" : "catálogo"}».`}
              defaultChecked={producto?.destacado ?? false}
            />
          </div>
        </TarjetaCuerpo>

        <TarjetaPie recorrido="producto-enviar">
          {autoguardado ? (
            <>
              <p
                role="status"
                className={
                  borrador?.estado === "error"
                    ? "mr-auto text-sm text-red-700"
                    : "mr-auto text-sm text-slate-500"
                }
              >
                {borrador?.estado === "guardando"
                  ? "Guardando…"
                  : borrador?.estado === "error"
                    ? borrador.mensaje
                    : idEnPantalla
                      ? "Borrador guardado: sólo lo ves vos."
                      : "Se guarda solo como borrador mientras lo armás."}
              </p>
              <Link
                href="/mi-stand#catalogo"
                className={estilosBoton("contorno")}
              >
                Volver a mi stand
              </Link>
              <BotonEnvio>Enviar a revisión</BotonEnvio>
            </>
          ) : (
            <>
              <Link
                href="/mi-stand#catalogo"
                className={estilosBoton("contorno")}
              >
                Cancelar
              </Link>
              <BotonEnvio>
                {producto ? "Guardar cambios" : "Agregar al catálogo"}
              </BotonEnvio>
            </>
          )}
        </TarjetaPie>
      </Tarjeta>
    </form>
  );
}

/** Un paso del recorrido, con su número a la izquierda. */
function Paso({
  numero,
  recorrido,
  children,
}: {
  numero: number;
  /** Lo que lo señala en el recorrido de «Cargar un producto». */
  recorrido: string;
  children: ReactNode;
}) {
  return (
    <section className="flex gap-3" data-recorrido={recorrido}>
      <span
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-municipal-500 text-xs font-semibold text-white"
        aria-hidden="true"
      >
        {numero}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}
