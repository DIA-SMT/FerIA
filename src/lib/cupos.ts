/**
 * ¿Hay cupos libres en las ferias presenciales?
 *
 * Desde el 2/12/2026, no. La Dirección de Relaciones Institucionales pidió
 * avisarlo en el alta con un cartel que se vea, para que nadie la pida
 * esperando un lugar en una plaza: el alta da el stand virtual, y los lugares
 * en las ferias los asigna la Dirección según los cupos. Por eso el alta ya no
 * pregunta a qué feria quiere ir la persona.
 *
 * Es una constante y no un dato de la base porque cambia pocas veces y lo
 * decide la Dirección: el día que haya cupos se pasa a `true` y se despliega.
 * La leen el alta (`/encuesta`) y Migue.
 */
export const HAY_CUPOS_PRESENCIALES = false;
