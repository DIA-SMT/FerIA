import Link from "next/link";

import { cerrarSesion } from "@/actions/auth";
import { IndicadorCarrito } from "@/components/carrito/indicador-carrito";
import { IndicadorLista } from "@/components/lista/indicador-lista";
import { MenuLateral } from "@/components/public/menu-lateral";
import { estilosBoton } from "@/components/ui/boton";
import { IconoSalir, IconoUsuario } from "@/components/ui/iconos";
import { LogoMunicipal } from "@/components/ui/logo-municipal";
import { cn } from "@/lib/cn";
import { hayPedidos } from "@/lib/marketplace";
import { TIPOS_SELLO_PROPIO } from "@/lib/sello-propio";
import { obtenerSesion } from "@/lib/session";

/** Las dos páginas de «Modo Feria», que en el menú van juntas. */
const MODO_FERIA = (["REGALO", "SERVICIO"] as const).map((tipo) => ({
  href: TIPOS_SELLO_PROPIO[tipo].href,
  texto: TIPOS_SELLO_PROPIO[tipo].titulo,
  detalle: TIPOS_SELLO_PROPIO[tipo].detalle,
  sello: TIPOS_SELLO_PROPIO[tipo].sello,
}));

/**
 * La barra de arriba del sitio público (rediseñada el 23/12/2026): la
 * hamburguesa a la izquierda, el logo al centro y, a la derecha, sólo lo que
 * conviene tener siempre a mano. Las secciones, Modo Feria, el tema y la
 * cuenta están en el menú lateral (`MenuLateral`).
 */
export async function EncabezadoPublico() {
  const sesion = await obtenerSesion();
  const rol = sesion?.rol;

  // El botón principal: en la compu va en la barra; en el celular, en el menú.
  const principal = (ancho: boolean) =>
    sesion ? (
      <Link
        href={rol === "ADMIN" ? "/admin" : "/mi-stand"}
        className={cn(estilosBoton("contorno", "sm"), ancho && "w-full")}
      >
        {rol === "ADMIN" ? "Panel municipal" : "Mi stand"}
      </Link>
    ) : (
      <Link
        href="/registro"
        className={cn(estilosBoton("primario", "sm"), ancho && "w-full")}
      >
        Quiero ser feriante
      </Link>
    );

  const cuenta = sesion ? (
    <form action={cerrarSesion}>
      <button
        type="submit"
        className={cn(estilosBoton("fantasma", "sm"), "w-full")}
      >
        <IconoSalir className="size-4" />
        Salir
      </button>
    </form>
  ) : (
    <Link
      href="/ingresar"
      className={cn(estilosBoton("fantasma", "sm"), "w-full")}
    >
      <IconoUsuario className="size-4" />
      Ingresar
    </Link>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-superficie/95 backdrop-blur">
      {/* Tres columnas, las de los costados iguales: así el logo queda en el
          centro exacto aunque a un lado haya más cosas que al otro. */}
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-6 lg:px-8">
        <div className="flex justify-start">
          <MenuLateral
            modoFeria={MODO_FERIA}
            cuenta={cuenta}
            principal={principal(true)}
          />
        </div>

        <LogoMunicipal />

        {/* El carrito —o «Tu lista», sin pedidos— queda afuera del menú y
            visible siempre que tenga algo: es el único control del encabezado
            que cambia solo, y esconderlo detrás de un menú hace que nadie se
            entere. */}
        <div className="flex items-center justify-end gap-2">
          {hayPedidos() ? <IndicadorCarrito /> : <IndicadorLista />}
          <div className="hidden lg:block">{principal(false)}</div>
        </div>
      </div>
    </header>
  );
}
