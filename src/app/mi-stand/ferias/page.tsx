import { Alerta } from "@/components/ui/alerta";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoCalendario } from "@/components/ui/iconos";
import { Tarjeta, TarjetaCuerpo } from "@/components/ui/tarjeta";
import { TarjetaFechaDeFeria } from "@/components/vendedor/tarjeta-fecha-de-feria";
import { HAY_CUPOS_PRESENCIALES } from "@/lib/cupos";
import { fechasDeFeria } from "@/lib/mis-ferias";
import { requerirVendedorAprobado } from "@/lib/session";

export const metadata = { title: "Mis ferias" };

/**
 * Las próximas fechas de feria, cada una con «Anotarme» cuando hay cupos.
 *
 * Hasta el 30/11/2026 esta pantalla tenía dos partes que no se tocaban: «Mis
 * ferias presenciales», donde el feriante pedía estar habilitado en una feria,
 * y «Mis próximas ferias», con los stands que le asignaban. Una fecha nueva no
 * aparecía en ninguna de las dos, así que nadie se enteraba de que podía ir.
 * Lucas pidió simplificarla: ahora están las fechas, cualquier feriante con el
 * alta se anota, y la tarjeta muestra después el stand que le dieron.
 *
 * La habilitación en la feria sigue existiendo, pero ya no se pide: la da la
 * Dirección al asignar el stand (ver `asignarStand`).
 */
export default async function PaginaMisFerias() {
  const { vendedor } = await requerirVendedorAprobado();
  const { hoy, tarjetas } = await fechasDeFeria(vendedor.id);

  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Mis ferias
        </h1>
        <p className="mt-1 text-slate-600">
          {HAY_CUPOS_PRESENCIALES
            ? "Anotate en las próximas ferias. Son opcionales: tu stand online funciona igual."
            : "Las próximas fechas de las ferias municipales."}
        </p>
      </header>

      {/* Sin cupos no hay «Anotarme» en las tarjetas: el porqué va una vez
          acá arriba y no repetido en cada fecha. Ver `cupos.ts`. */}
      {!HAY_CUPOS_PRESENCIALES && (
        <Alerta
          tipo="advertencia"
          titulo="Por ahora no hay cupos en las ferias presenciales"
          className="mb-6"
        >
          Los lugares los asigna la Dirección según los cupos. Si te dan uno,
          acá vas a ver tu número de stand.
        </Alerta>
      )}

      {tarjetas.length === 0 ? (
        <Tarjeta>
          <TarjetaCuerpo>
            <EstadoVacio
              icono={IconoCalendario}
              titulo="No hay ferias programadas por ahora"
              descripcion={
                HAY_CUPOS_PRESENCIALES
                  ? "Cuando la Dirección publique una fecha, la vas a ver acá para anotarte."
                  : "Cuando la Dirección publique una fecha, la vas a ver acá."
              }
            />
          </TarjetaCuerpo>
        </Tarjeta>
      ) : (
        <ul className="space-y-4" data-recorrido="ferias-proximas">
          {tarjetas.map((tarjeta, indice) => (
            <li key={tarjeta.edicion.id}>
              <TarjetaFechaDeFeria
                tarjeta={tarjeta}
                hoy={hoy}
                conRecorrido={indice === 0}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
