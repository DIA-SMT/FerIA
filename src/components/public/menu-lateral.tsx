"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import {
  IconoCasa,
  IconoCerrar,
  IconoChevronDerecha,
  IconoDestellos,
  IconoMenu,
  IconoTienda,
  IconoUsuarios,
  type ComponenteIcono,
} from "@/components/ui/iconos";
import { LogoMunicipal } from "@/components/ui/logo-municipal";
import { SelectorTema } from "@/components/ui/selector-tema";
import { cn } from "@/lib/cn";

const SECCIONES: { href: string; texto: string; icono: ComponenteIcono }[] = [
  { href: "/", texto: "Inicio", icono: IconoCasa },
  { href: "/descubri", texto: "Descubrí", icono: IconoDestellos },
  { href: "/ferias", texto: "Ferias", icono: IconoTienda },
  { href: "/stands", texto: "Emprendedores", icono: IconoUsuarios },
];

export interface OpcionModoFeria {
  href: string;
  texto: string;
  /** Para quién es, en pocas palabras. */
  detalle: string;
  sello: string;
}

/**
 * El menú del sitio: una hamburguesa arriba a la izquierda que abre un panel
 * desde ese costado (pedido del 23/12/2026; antes las secciones iban en fila
 * en la barra y, en el celular, en un desplegable a la derecha). Es el mismo
 * en la compu y en el celular.
 *
 * El panel va en un portal al `<body>`: el encabezado tiene `backdrop-blur`, y
 * un `backdrop-filter` vuelve al encabezado la caja de referencia de lo que
 * tenga `position: fixed` adentro, así que el panel quedaba del alto de la
 * barra.
 *
 * Cerrado sigue montado, corrido afuera de la pantalla e `inert` (ni el
 * teclado ni un lector de pantalla llegan a él): así puede entrar y salir
 * deslizándose. Se cierra con la X, tocando afuera, con Escape o al ir a otra
 * página, y el foco vuelve a la hamburguesa.
 */
export function MenuLateral({
  modoFeria,
  cuenta,
  principal,
}: {
  modoFeria: OpcionModoFeria[];
  /** «Ingresar» o «Salir», armado en el servidor. */
  cuenta: React.ReactNode;
  /**
   * El botón principal («Quiero ser feriante», «Mi stand» o «Panel
   * municipal»). En la compu ya está en la barra, así que en el panel se ve
   * sólo en el celular.
   */
  principal: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const [montado, setMontado] = useState(false);
  const ruta = usePathname();
  const hamburguesa = useRef<HTMLButtonElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const estuvoAbierto = useRef(false);

  useEffect(() => setMontado(true), []);

  // Al navegar, el panel se cierra solo.
  useEffect(() => {
    setAbierto(false);
  }, [ruta]);

  useEffect(() => {
    if (!abierto) {
      // El foco vuelve a la hamburguesa, pero sólo si el panel estuvo abierto:
      // al cargar la página no hay que robárselo a nadie.
      if (estuvoAbierto.current) hamburguesa.current?.focus();
      estuvoAbierto.current = false;
      return;
    }
    estuvoAbierto.current = true;
    cerrar.current?.focus();

    // Con el panel abierto, la página de atrás no se desplaza.
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function escape(evento: KeyboardEvent) {
      if (evento.key === "Escape") setAbierto(false);
    }
    document.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previo;
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);

  // Cada renglón entra un poquito después del anterior.
  const escalon = (indice: number): CSSProperties => ({
    transitionDelay: abierto ? `${80 + indice * 35}ms` : "0ms",
  });
  const renglon = cn(
    "transition-[opacity,translate] duration-500 ease-aparecer motion-reduce:transition-none",
    abierto ? "translate-x-0 opacity-100" : "-translate-x-3 opacity-0",
  );

  const panel = (
    <div
      className={cn(
        "fixed inset-0 z-50 transition-[visibility] duration-300",
        abierto ? "visible" : "invisible",
      )}
      inert={!abierto}
    >
      {/* El fondo: oscurece y desenfoca la página. Tocarlo cierra. */}
      <div
        aria-hidden="true"
        onClick={() => setAbierto(false)}
        className={cn(
          "absolute inset-0 bg-black/40 backdrop-blur-[3px] transition-opacity duration-300",
          abierto ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        id="menu-lateral"
        role="dialog"
        aria-modal="true"
        aria-label="Menú"
        className={cn(
          "absolute inset-y-0 left-0 flex w-[min(21rem,88vw)] flex-col overflow-hidden rounded-r-[28px] bg-superficie shadow-2xl transition-[translate] motion-reduce:transition-none",
          abierto
            ? "translate-x-0 duration-500 ease-aparecer"
            : "-translate-x-full duration-200 ease-irse",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5">
          <LogoMunicipal tamanio="sm" />
          <button
            ref={cerrar}
            type="button"
            onClick={() => setAbierto(false)}
            aria-label="Cerrar menú"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none"
          >
            <IconoCerrar className="size-5" />
          </button>
        </div>

        <nav
          aria-label="Secciones"
          className="flex-1 overflow-y-auto overscroll-contain px-3 pt-2 pb-4"
        >
          <ul className="space-y-1">
            {SECCIONES.map((seccion, indice) => {
              const activo =
                seccion.href === "/"
                  ? ruta === "/"
                  : ruta.startsWith(seccion.href);
              const Icono = seccion.icono;
              return (
                <li
                  key={seccion.href}
                  className={renglon}
                  style={escalon(indice)}
                >
                  <Link
                    href={seccion.href}
                    aria-current={activo ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-3 rounded-2xl px-2.5 py-2 text-[15px] font-medium transition-colors",
                      activo
                        ? "bg-municipal-50 text-municipal-700"
                        : "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
                        activo
                          ? "bg-municipal-600 text-white"
                          : "bg-slate-100 text-slate-500 group-hover:text-municipal-700",
                      )}
                    >
                      <Icono className="size-5" />
                    </span>
                    {seccion.texto}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div
            className={cn(renglon, "mt-6")}
            style={escalon(SECCIONES.length)}
          >
            <p className="px-3 pb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Modo Feria
            </p>
            <ul className="space-y-1">
              {modoFeria.map((opcion) => (
                <li key={opcion.href}>
                  <Link
                    href={opcion.href}
                    aria-current={ruta === opcion.href ? "page" : undefined}
                    className="flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors hover:bg-slate-50 aria-[current=page]:bg-municipal-50"
                  >
                    <Image
                      src={opcion.sello}
                      alt=""
                      width={36}
                      height={36}
                      // Sin carga diferida: el panel arranca cerrado y, al
                      // abrirlo, los sellos tardaban en aparecer.
                      loading="eager"
                      className="size-9 shrink-0 -rotate-6"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-900">
                        {opcion.texto}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {opcion.detalle}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/modo-feria"
                  aria-current={ruta === "/modo-feria" ? "page" : undefined}
                  className="flex items-center justify-between rounded-2xl px-3 py-2 text-sm font-medium text-municipal-700 transition-colors hover:bg-slate-50"
                >
                  Qué es Modo Feria y cómo funciona
                  <IconoChevronDerecha className="size-4" />
                </Link>
              </li>
            </ul>
          </div>
        </nav>

        <div
          className={cn(
            renglon,
            "shrink-0 space-y-3 border-t border-slate-200 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]",
          )}
          style={escalon(SECCIONES.length + 1)}
        >
          <div className="flex items-center justify-between rounded-2xl bg-slate-50 py-1 pr-1 pl-3">
            <span className="text-sm font-medium text-slate-600">Tema</span>
            <SelectorTema />
          </div>
          <div className="lg:hidden">{principal}</div>
          {cuenta}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={hamburguesa}
        type="button"
        onClick={() => setAbierto(true)}
        aria-expanded={abierto}
        aria-controls="menu-lateral"
        aria-label="Abrir menú"
        className="inline-flex h-10 items-center gap-2 rounded-full px-2.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:outline-none lg:pr-4"
      >
        <IconoMenu className="size-6" />
        <span className="hidden text-sm font-medium lg:inline">Menú</span>
      </button>
      {montado && createPortal(panel, document.body)}
    </>
  );
}
