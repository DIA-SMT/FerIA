import Link from "next/link";

import { borrarProveedor } from "@/actions/libros";
import { AvisoDeLlegada } from "@/components/ui/aviso-flotante";
import { BotonLink, estilosBoton } from "@/components/ui/boton";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import {
  IconoCamion,
  IconoCorreo,
  IconoLapiz,
  IconoMas,
  IconoTacho,
  IconoTelefono,
  IconoWhatsapp,
} from "@/components/ui/iconos";
import { Tarjeta, TarjetaCuerpo } from "@/components/ui/tarjeta";
import { prisma } from "@/lib/db";
import { RUTAS_LIBROS } from "@/lib/libros";
import { requerirVendedorAprobado } from "@/lib/session";
import {
  formatearWhatsapp,
  linkWhatsapp,
  normalizarWhatsapp,
} from "@/lib/whatsapp";

export const metadata = { title: "Proveedores" };

/** La agenda de proveedores del emprendimiento. */
export default async function PaginaProveedores({
  searchParams,
}: {
  searchParams: Promise<{ guardado?: string }>;
}) {
  const { vendedor } = await requerirVendedorAprobado();
  const { guardado } = await searchParams;

  const proveedores = await prisma.proveedor.findMany({
    where: { vendedorId: vendedor.id },
    orderBy: { nombre: "asc" },
    select: {
      id: true,
      nombre: true,
      provee: true,
      telefono: true,
      email: true,
      notas: true,
    },
  });

  return (
    <div className="space-y-5">
      {guardado && (
        <AvisoDeLlegada
          mensaje="Listo: proveedor guardado."
          parametro="guardado"
        />
      )}

      <BotonLink href={`${RUTAS_LIBROS.proveedores}/nuevo`} ancho>
        <IconoMas className="size-4" />
        Nuevo proveedor
      </BotonLink>

      {proveedores.length === 0 ? (
        <EstadoVacio
          icono={IconoCamion}
          titulo="Todavía no cargaste proveedores"
          descripcion="Anotá a quién le comprás, qué te trae y cómo ubicarlo. Después los podés elegir al cargar lo que entró al stock."
        />
      ) : (
        <ul className="space-y-3">
          {proveedores.map((proveedor) => {
            // Si el número es un celular argentino, se ofrece WhatsApp; si no,
            // se puede llamar igual.
            const whatsapp = proveedor.telefono
              ? normalizarWhatsapp(proveedor.telefono)
              : null;

            return (
              <li key={proveedor.id}>
                <Tarjeta>
                  <TarjetaCuerpo className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {proveedor.nombre}
                        </p>
                        {proveedor.provee && (
                          <p className="text-sm text-slate-600">
                            {proveedor.provee}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Link
                          href={`${RUTAS_LIBROS.proveedores}/${proveedor.id}`}
                          className={estilosBoton("fantasma", "sm")}
                        >
                          <IconoLapiz className="size-4" />
                          <span className="sr-only">
                            Editar a {proveedor.nombre}
                          </span>
                        </Link>
                        <BotonConfirmar
                          accion={borrarProveedor}
                          campos={{ proveedorId: proveedor.id }}
                          confirmacion={`¿Borrar a «${proveedor.nombre}» de tu agenda? Las entradas de stock que tenía cargadas quedan, sin proveedor.`}
                          variante="fantasma"
                          className="text-red-600 hover:text-red-700"
                        >
                          <IconoTacho className="size-4" />
                          <span className="sr-only">
                            Borrar a {proveedor.nombre}
                          </span>
                        </BotonConfirmar>
                      </div>
                    </div>

                    {(proveedor.telefono || proveedor.email) && (
                      <div className="flex flex-wrap gap-2">
                        {whatsapp && (
                          <BotonLink
                            href={linkWhatsapp(
                              whatsapp,
                              `¡Hola ${proveedor.nombre}! Te escribo de ${vendedor.emprendimiento}.`,
                            )}
                            externo
                            variante="secundario"
                            tamanio="sm"
                          >
                            <IconoWhatsapp className="size-4" />
                            {formatearWhatsapp(whatsapp)}
                          </BotonLink>
                        )}
                        {proveedor.telefono && !whatsapp && (
                          <a
                            href={`tel:${proveedor.telefono.replace(/[^\d+]/g, "")}`}
                            className={estilosBoton("contorno", "sm")}
                          >
                            <IconoTelefono className="size-4" />
                            {proveedor.telefono}
                          </a>
                        )}
                        {proveedor.email && (
                          <a
                            href={`mailto:${proveedor.email}`}
                            className={estilosBoton("contorno", "sm")}
                          >
                            <IconoCorreo className="size-4" />
                            <span className="max-w-48 truncate">
                              {proveedor.email}
                            </span>
                          </a>
                        )}
                      </div>
                    )}

                    {proveedor.notas && (
                      <p className="text-sm whitespace-pre-line text-slate-600">
                        {proveedor.notas}
                      </p>
                    )}
                  </TarjetaCuerpo>
                </Tarjeta>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
