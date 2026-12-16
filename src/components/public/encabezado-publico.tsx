import Link from "next/link";

import { cerrarSesion } from "@/actions/auth";
import { IndicadorCarrito } from "@/components/carrito/indicador-carrito";
import { IndicadorLista } from "@/components/lista/indicador-lista";
import { MenuModoFeria } from "@/components/public/menu-modo-feria";
import { MenuMovil } from "@/components/public/menu-movil";
import { estilosBoton } from "@/components/ui/boton";
import { LogoMunicipal } from "@/components/ui/logo-municipal";
import { SelectorTema } from "@/components/ui/selector-tema";
import { hayPedidos } from "@/lib/marketplace";
import { TIPOS_SELLO_PROPIO } from "@/lib/sello-propio";
import { obtenerSesion } from "@/lib/session";

const ENLACES = [
  { href: "/", texto: "Inicio" },
  { href: "/descubri", texto: "Descubrí" },
  { href: "/ferias", texto: "Ferias" },
  { href: "/stands", texto: "Emprendedores" },
];

/** Las dos páginas de «Modo Feria», que en el menú van juntas. */
const MODO_FERIA = (["REGALO", "SERVICIO"] as const).map((tipo) => ({
  href: TIPOS_SELLO_PROPIO[tipo].href,
  texto: TIPOS_SELLO_PROPIO[tipo].titulo,
  detalle: TIPOS_SELLO_PROPIO[tipo].detalle,
  sello: TIPOS_SELLO_PROPIO[tipo].sello,
}));

export async function EncabezadoPublico() {
  const sesion = await obtenerSesion();
  const rol = sesion?.rol;

  const acciones = sesion ? (
    <div className="flex items-center gap-2">
      <Link
        href={rol === "ADMIN" ? "/admin" : "/mi-stand"}
        className={estilosBoton("contorno", "sm")}
      >
        {rol === "ADMIN" ? "Panel municipal" : "Mi stand"}
      </Link>
      <form action={cerrarSesion}>
        <button type="submit" className={estilosBoton("fantasma", "sm")}>
          Salir
        </button>
      </form>
    </div>
  ) : (
    <div className="flex items-center gap-2">
      <Link href="/ingresar" className={estilosBoton("fantasma", "sm")}>
        Ingresar
      </Link>
      <Link href="/registro" className={estilosBoton("primario", "sm")}>
        Quiero ser feriante
      </Link>
    </div>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-superficie/95 backdrop-blur">
      {/* `gap-2` en el celular: con la bolsa de «Tu lista» a la derecha, el
          nombre del municipio no entraba entero. */}
      <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <LogoMunicipal />

        <nav className="hidden items-center gap-1 lg:flex">
          {ENLACES.map((enlace) => (
            <Link
              key={enlace.href}
              href={enlace.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-municipal-700"
            >
              {enlace.texto}
            </Link>
          ))}
          <MenuModoFeria opciones={MODO_FERIA} />
        </nav>

        {/* El carrito —o «Tu lista», sin pedidos— queda afuera del menú móvil
            y visible siempre que tenga algo: es el único control del
            encabezado que cambia solo, y esconderlo detrás de un menú hace que
            nadie se entere. */}
        <div className="flex items-center gap-1">
          <SelectorTema />
          {hayPedidos() ? <IndicadorCarrito /> : <IndicadorLista />}
          <div className="hidden lg:block">{acciones}</div>
          <MenuMovil
            enlaces={[
              ...ENLACES,
              {
                texto: "Modo Feria",
                hijos: [
                  { href: "/modo-feria", texto: "Qué es Modo Feria" },
                  ...MODO_FERIA.map(({ href, texto }) => ({ href, texto })),
                ],
              },
            ]}
            acciones={acciones}
          />
        </div>
      </div>
    </header>
  );
}
