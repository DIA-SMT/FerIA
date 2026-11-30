"use client";

import Link from "next/link";

import { guardarProveedor } from "@/actions/libros";
import { AvisoDelEnvio } from "@/components/ui/aviso-flotante";
import { estilosBoton } from "@/components/ui/boton";
import { AreaTexto, Campo, Entrada } from "@/components/ui/campo";
import { Tarjeta, TarjetaCuerpo, TarjetaPie } from "@/components/ui/tarjeta";
import { BotonGuardar, useEnvio } from "@/components/vendedor/libros/envio";
import { RUTAS_LIBROS } from "@/lib/libros";
import { formatearWhatsapp, normalizarWhatsapp } from "@/lib/whatsapp";

export interface ValoresProveedor {
  id: string;
  nombre: string;
  provee: string | null;
  telefono: string | null;
  email: string | null;
  notas: string | null;
}

/** Alta o edición de un proveedor de la agenda. Al guardar vuelve a la lista. */
export function FormularioProveedor({
  proveedor,
}: {
  proveedor?: ValoresProveedor;
}) {
  const { estado, enviando, alEnviar } = useEnvio(guardarProveedor);
  const errores = estado.errores;

  // El celular se guarda como lo pide `wa.me` (549…); para editarlo se
  // muestra como lo escribe la gente.
  const telefono = proveedor?.telefono
    ? normalizarWhatsapp(proveedor.telefono) === proveedor.telefono
      ? formatearWhatsapp(proveedor.telefono)
      : proveedor.telefono
    : "";

  return (
    <form onSubmit={alEnviar} noValidate>
      <AvisoDelEnvio estado={estado} soloErrores />
      {proveedor && (
        <input type="hidden" name="proveedorId" value={proveedor.id} />
      )}

      <Tarjeta>
        <TarjetaCuerpo className="space-y-4">
          <Campo
            htmlFor="nombre"
            etiqueta="Nombre"
            errores={errores?.nombre}
            requerido
          >
            <Entrada
              name="nombre"
              maxLength={120}
              defaultValue={proveedor?.nombre ?? ""}
              placeholder="Ej. Distribuidora El Molino"
              errores={errores?.nombre}
              autoComplete="off"
            />
          </Campo>

          <Campo
            htmlFor="provee"
            etiqueta="¿Qué te provee?"
            errores={errores?.provee}
          >
            <Entrada
              name="provee"
              maxLength={200}
              defaultValue={proveedor?.provee ?? ""}
              placeholder="Ej. Harina, levadura y grasa"
              errores={errores?.provee}
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              htmlFor="telefono"
              etiqueta="Teléfono o WhatsApp"
              ayuda="Si es un celular, vas a poder escribirle por WhatsApp desde la lista."
              errores={errores?.telefono}
            >
              <Entrada
                name="telefono"
                type="tel"
                inputMode="tel"
                maxLength={40}
                defaultValue={telefono}
                placeholder="Ej. 381 512-3456"
                errores={errores?.telefono}
              />
            </Campo>

            <Campo
              htmlFor="email"
              etiqueta="Correo electrónico"
              errores={errores?.email}
            >
              <Entrada
                name="email"
                type="email"
                inputMode="email"
                maxLength={160}
                defaultValue={proveedor?.email ?? ""}
                errores={errores?.email}
              />
            </Campo>
          </div>

          <Campo htmlFor="notas" etiqueta="Notas" errores={errores?.notas}>
            <AreaTexto
              name="notas"
              rows={3}
              maxLength={1000}
              defaultValue={proveedor?.notas ?? ""}
              placeholder="Ej. Entrega los martes. Pedido mínimo, 10 bolsas."
              errores={errores?.notas}
            />
          </Campo>
        </TarjetaCuerpo>

        <TarjetaPie>
          <Link
            href={RUTAS_LIBROS.proveedores}
            className={estilosBoton("contorno")}
          >
            Cancelar
          </Link>
          <BotonGuardar enviando={enviando}>
            {proveedor ? "Guardar cambios" : "Guardar proveedor"}
          </BotonGuardar>
        </TarjetaPie>
      </Tarjeta>
    </form>
  );
}
