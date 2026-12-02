import { redirect } from "next/navigation";

import { MarcoAuth } from "@/components/auth/marco-auth";
import { Alerta } from "@/components/ui/alerta";
import { FormularioEncuesta } from "@/components/vendedor/formulario-encuesta";
import { hayIAConfigurada } from "@/lib/ai";
import { HAY_CUPOS_PRESENCIALES } from "@/lib/cupos";
import { prisma } from "@/lib/db";
import { documentoVerificado, obtenerSesion } from "@/lib/session";

export const metadata = { title: "Pedir el alta" };

/**
 * La encuesta, para alguien que ya entró y todavía no tiene ficha.
 *
 * Vive en el grupo `(auth)` y no bajo `/mi-stand`: el layout de `/mi-stand`
 * exige ficha de feriante, y quien llega acá justamente no la tiene todavía —la
 * pantalla no se habría dibujado nunca—. Igual pide sesión: es el paso
 * siguiente al ingreso por CiDiTuc, no una alternativa al ingreso.
 *
 * Quien ya tiene ficha no la necesita y se lo manda al resumen, donde puede
 * postularse a otra feria sin volver a cargar sus datos.
 */
export default async function PaginaEncuesta() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/ingresar?volverA=/encuesta");

  const vendedor = await prisma.vendedor.findUnique({
    where: { usuarioId: sesion.id },
    select: { id: true },
  });
  if (vendedor) redirect("/mi-stand");

  /*
    El documento se muestra, no se pide. Se muestra porque la ley 25.326 (art.
    6) obliga a decir qué datos se guardan y para qué, y porque alguien que ve
    su propio DNI en pantalla entiende de un vistazo por qué no se le pidió:
    ya vino verificado de CiDiTuc.
  */
  const documento = await documentoVerificado();

  return (
    <MarcoAuth>
      <div className="max-w-3xl">
        <header className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Pedí el alta como feriante
          </h1>
          <p className="mt-1 text-slate-600">
            Contanos de tu emprendimiento. La Dirección de Relaciones
            Institucionales revisa cada pedido y te da el alta.
          </p>
        </header>

        {/* Arriba de todo y en amarillo, a pedido de la Dirección: que nadie
            pida el alta creyendo que con eso consigue un lugar en una plaza.
            Ver `cupos.ts`. */}
        {!HAY_CUPOS_PRESENCIALES && (
          <Alerta
            tipo="advertencia"
            titulo="Por ahora no hay cupos en las ferias presenciales"
            className="mb-6"
          >
            Pero con el alta tenés tu stand virtual, con tus productos a la
            vista en el sitio. Los lugares en las ferias los asigna la Dirección
            según los cupos.
          </Alerta>
        )}

        <FormularioEncuesta
          persona={{
            nombre: sesion.nombre,
            email: sesion.email,
            documento: typeof documento === "string" ? documento : null,
          }}
          hayIA={hayIAConfigurada()}
        />
      </div>
    </MarcoAuth>
  );
}
