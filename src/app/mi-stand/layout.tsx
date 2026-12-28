import Link from "next/link";
import type { ReactNode } from "react";

import { cerrarSesion } from "@/actions/auth";
import { AsistenteBurbuja } from "@/components/public/asistente-burbuja";
import { ProveedorAsistente } from "@/components/public/estado-asistente";
import {
  NavegacionFeriante,
  type PestaniaFeriante,
} from "@/components/vendedor/navegacion-feriante";
import { Badge } from "@/components/ui/badge";
import { IconoEnlaceExterno, IconoSalir } from "@/components/ui/iconos";
import { LogoMunicipal } from "@/components/ui/logo-municipal";
import { BotonAyuda, ProveedorRecorridos } from "@/components/ui/recorridos";
import { SelectorTema } from "@/components/ui/selector-tema";
import { TransicionDePagina } from "@/components/ui/transicion-de-pagina";
import { hayIAConfigurada } from "@/lib/ai";
import { prisma } from "@/lib/db";
import { pedirRondaDeCorreos } from "@/lib/correos-a-feriantes";
import { pedirRondaDeFotos } from "@/lib/fotos-con-texto";
import { ESTADOS_VENDEDOR, TONO_ESTADO_VENDEDOR } from "@/lib/labels";
import { hayPedidos } from "@/lib/marketplace";
import { hayCanon } from "@/lib/modulo-canon";
import { nombreDePila } from "@/lib/nombre-de-pila";
import { recorridosPara } from "@/lib/recorridos";
import { obtenerVendedorActual } from "@/lib/session";

export const metadata = {
  title: {
    default: "Mi stand",
    template: "%s · Mi stand",
  },
  robots: { index: false, follow: false },
};

export default async function LayoutMiStand({
  children,
}: {
  children: ReactNode;
}) {
  const { sesion, vendedor } = await obtenerVendedorActual();
  // Migue mira las fotos con texto encima, a lo sumo cada media hora y
  // después de responder (`fotos-con-texto.ts`).
  pedirRondaDeFotos();
  // El aviso por correo a los nuevos que no cargaron nada, a lo sumo cada
  // media hora (`correos-a-feriantes.ts`).
  pedirRondaDeCorreos();
  const aprobado = vendedor.estado === "APROBADO";

  // Las secciones de vidriera sólo tienen sentido una vez aprobada la solicitud.
  const pestanias: PestaniaFeriante[] = [
    { href: "/mi-stand", texto: "Mi stand", recorrido: "pestania-mi-stand" },
    ...(aprobado
      ? [
          // La imagen del catálogo para WhatsApp e Instagram, y Migue para
          // saber qué y cuándo publicar.
          {
            href: "/mi-stand/compartir",
            texto: "Compartir",
            recorrido: "pestania-compartir",
          },
          {
            href: "/mi-stand/ferias",
            texto: "Mis ferias",
            recorrido: "pestania-ferias",
          },
          // Regalos y servicios con sello propio, para empresas.
          {
            href: "/mi-stand/modo-feria",
            texto: "Modo Feria",
            recorrido: "pestania-modo-feria",
          },
          // La pestaña aparece sólo con los pedidos habilitados: si no, lleva
          // a una lista que nunca va a tener nada.
          ...(hayPedidos()
            ? [{ href: "/mi-stand/pedidos", texto: "Pedidos" }]
            : []),
          // Mientras el canon no se cobre, mandarlo a una pantalla que le
          // habla de plata que no debe sólo lo asusta.
          ...(hayCanon() ? [{ href: "/mi-stand/canon", texto: "Canon" }] : []),
          // Sus ventas, su stock y sus proveedores: privado, sólo lo ve él.
          // Al lado de «Precios y costos», que es la otra cuenta del negocio.
          { href: "/mi-stand/libros", texto: "Mis libros" },
        ]
      : []),
    // Sin esperar la aprobación: la cuenta de cuánto cobrar sirve antes de
    // vender acá, y es lo único del panel que no depende de la Dirección.
    {
      href: "/mi-stand/costos",
      texto: "Precios y costos",
      recorrido: "pestania-costos",
    },
  ];

  // Los recorridos guiados: lo que ya vio va con la cuenta, no con el teléfono.
  const cuenta = await prisma.usuario.findUnique({
    where: { id: sesion.id },
    select: { recorridosVistos: true },
  });
  const recorridos = recorridosPara({
    rol: "feriante",
    conAlta: aprobado,
    nombre: nombreDePila(sesion.nombre),
  });

  // Con el proveedor afuera, los atajos de «Compartir» le pueden pasar una
  // pregunta a Migue y abrirlo.
  return (
    <ProveedorAsistente>
      <ProveedorRecorridos
        recorridos={recorridos}
        vistos={cuenta?.recorridosVistos ?? []}
      >
        <div className="min-h-dvh bg-slate-50">
          <header className="border-b border-slate-200 bg-superficie">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <LogoMunicipal tamanio="sm" />
                <span
                  data-recorrido="estado-alta"
                  className="hidden sm:inline-flex"
                >
                  <Badge
                    tono={TONO_ESTADO_VENDEDOR[vendedor.estado]}
                    tamanio="sm"
                  >
                    {ESTADOS_VENDEDOR[vendedor.estado]}
                  </Badge>
                </span>
              </div>

              {/* En el celular, los botones más juntos: así entra el nombre
                  del municipio entero al lado. */}
              <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
                <SelectorTema />
                <BotonAyuda className="px-2.5 sm:px-3" />
                {aprobado && (
                  <Link
                    href={`/stands/${vendedor.slug}`}
                    target="_blank"
                    data-recorrido="ver-mi-stand"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:px-3"
                  >
                    {/* En el celular, sólo el ícono, como «Salir». */}
                    <span className="sr-only sm:not-sr-only">Ver mi stand</span>
                    <IconoEnlaceExterno className="size-4" />
                  </Link>
                )}

                <form action={cerrarSesion}>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:px-3"
                  >
                    <IconoSalir className="size-4" />
                    <span className="hidden sm:inline">Salir</span>
                  </button>
                </form>
              </div>
            </div>

            <div className="mx-auto max-w-6xl border-t border-slate-100 px-4 sm:px-6 lg:px-8">
              <NavegacionFeriante pestanias={pestanias} />
            </div>
          </header>

          {/* El `pb-24` deja lugar para la burbuja de Migue al final de la página,
          donde suelen estar los botones de guardar. */}
          <main className="mx-auto max-w-6xl px-4 pt-6 pb-24 sm:px-6 lg:px-8">
            <TransicionDePagina>{children}</TransicionDePagina>
          </main>

          {hayIAConfigurada() && (
            <AsistenteBurbuja
              area="feriante"
              nombre={nombreDePila(sesion.nombre)}
            />
          )}
        </div>
      </ProveedorRecorridos>
    </ProveedorAsistente>
  );
}
