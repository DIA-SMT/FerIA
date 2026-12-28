import Link from "next/link";
import type { ReactNode } from "react";

import { cerrarSesion } from "@/actions/auth";
import { AsistenteBurbuja } from "@/components/public/asistente-burbuja";
import {
  BarraLateralAdmin,
  MenuAdminMovil,
  type EntradaMenu,
} from "@/components/admin/navegacion-admin";
import { IconoEnlaceExterno, IconoSalir } from "@/components/ui/iconos";
import { LogoMunicipal } from "@/components/ui/logo-municipal";
import { BotonAyuda, ProveedorRecorridos } from "@/components/ui/recorridos";
import { SelectorTema } from "@/components/ui/selector-tema";
import { TransicionDePagina } from "@/components/ui/transicion-de-pagina";
import { hayIAConfigurada } from "@/lib/ai";
import { prisma } from "@/lib/db";
import { pedirRondaDeCorreos } from "@/lib/correos-a-feriantes";
import { pedirRondaDeFotos } from "@/lib/fotos-con-texto";
import { SOLICITUD_PENDIENTE } from "@/lib/feriantes";
import { hayCanon } from "@/lib/modulo-canon";
import { recorridosPara } from "@/lib/recorridos";
import { requerirAdmin } from "@/lib/session";

export const metadata = {
  title: {
    default: "Panel municipal",
    template: "%s · Panel municipal",
  },
  robots: { index: false, follow: false },
};

export default async function LayoutAdmin({
  children,
}: {
  children: ReactNode;
}) {
  // Doble barrera: el middleware ya filtró, pero las páginas no confían en él.
  const sesion = await requerirAdmin();
  // Migue mira las fotos con texto encima, a lo sumo cada media hora y
  // después de responder (`fotos-con-texto.ts`).
  pedirRondaDeFotos();
  // El aviso por correo a los nuevos que no cargaron nada, a lo sumo cada
  // media hora (`correos-a-feriantes.ts`).
  pedirRondaDeCorreos();

  // Una sola bandeja, con los dos permisos adentro: el alta de la ficha y el
  // pedido de feria. El contador los suma porque es lo que hay para contestar.
  //
  // Las fichas del padrón importado quedan afuera —ver `SOLICITUD_PENDIENTE`—:
  // pueden estar pendientes pero nadie las presentó, así que un contador que
  // las incluyera diría casi mil para siempre. Y los pedidos de feria se cuentan
  // sólo si la ficha ya está aprobada, que es cuando se pueden contestar.
  const [altas, pedidos, cambios, cuenta] = await Promise.all([
    prisma.vendedor.count({ where: SOLICITUD_PENDIENTE }),
    prisma.postulacion.count({
      where: { estado: "PENDIENTE", vendedor: { estado: "APROBADO" } },
    }),
    // Lo que los feriantes cambiaron en su stand y espera aprobación.
    prisma.cambioDelStand.count({ where: { estado: "PENDIENTE" } }),
    // Los recorridos guiados que esta cuenta ya vio.
    prisma.usuario.findUnique({
      where: { id: sesion.id },
      select: { recorridosVistos: true },
    }),
  ]);

  // El canon no se cobra, así que la sección no se ofrece. Se arma aparte y no
  // en línea para no perder el tipo de `icono`, que es una unión de literales.
  const canon: EntradaMenu[] = hayCanon()
    ? [{ href: "/admin/canon", texto: "Canon y permisos", icono: "canon" }]
    : [];

  const entradas: EntradaMenu[] = [
    { href: "/admin", texto: "Estadísticas", icono: "panel" },
    { href: "/admin/ferias", texto: "Ferias", icono: "ferias" },
    {
      href: "/admin/postulaciones",
      texto: "Postulaciones",
      icono: "postulaciones",
      contador: altas + pedidos,
    },
    {
      href: "/admin/revisiones",
      texto: "Revisiones",
      icono: "revisiones",
      contador: cambios,
    },
    { href: "/admin/feriantes", texto: "Feriantes", icono: "feriantes" },
    { href: "/admin/modo-feria", texto: "Modo Feria", icono: "sello" },
    ...canon,
  ];

  // Sin el nombre en el saludo: las cuentas de la administración suelen ser de
  // una oficina («Dirección de…»), y «¡Hola, Dirección!» no saluda a nadie.
  const recorridos = recorridosPara({ rol: "admin", conAlta: true });

  return (
    <ProveedorRecorridos
      recorridos={recorridos}
      vistos={cuenta?.recorridosVistos ?? []}
    >
      <div className="min-h-dvh bg-slate-50">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-superficie">
          <div className="relative flex h-16 items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <MenuAdminMovil entradas={entradas} />
              <LogoMunicipal comoEnlace={false} tamanio="sm" />
              <span className="hidden rounded-md bg-municipal-50 px-2 py-1 text-xs font-semibold text-municipal-700 sm:inline">
                Panel municipal
              </span>
            </div>

            <div className="flex items-center gap-2">
              <SelectorTema />
              <BotonAyuda />
              <Link
                href="/"
                target="_blank"
                data-recorrido="ver-market"
                className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:inline-flex"
              >
                Ver el market
                <IconoEnlaceExterno className="size-4" />
              </Link>

              <span className="hidden max-w-48 truncate text-sm text-slate-500 lg:inline">
                {sesion.nombre}
              </span>

              <form action={cerrarSesion}>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <IconoSalir className="size-4" />
                  <span className="hidden sm:inline">Salir</span>
                </button>
              </form>
            </div>
          </div>
        </header>

        <div className="mx-auto flex max-w-[100rem]">
          <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-slate-200 bg-superficie lg:block">
            <BarraLateralAdmin entradas={entradas} />
          </aside>

          {/* El `pb-24` deja lugar para la burbuja de Migue al final de la
            página, donde suelen estar los botones de guardar. */}
          <main className="min-w-0 flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8">
            <TransicionDePagina>{children}</TransicionDePagina>
          </main>
        </div>

        {hayIAConfigurada() && <AsistenteBurbuja area="administracion" />}
      </div>
    </ProveedorRecorridos>
  );
}
