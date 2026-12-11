import type { DiaSemana } from "@prisma/client";

/**
 * Días y horas de apertura de una edición.
 *
 * Todo acá trabaja en UTC a propósito. Las columnas de fecha son `DATE` y se
 * guardan como medianoche UTC —ver `hoyEnZona` en `format.ts`—, así que leer
 * el día con `getDay()` en vez de `getUTCDay()` correría la semana entera un
 * día al oeste de Greenwich, que es justo donde estamos.
 *
 * Las horas son texto "HH:MM" y no instantes: una feria abre a las ocho de la
 * mañana de Tucumán, no en un momento absoluto. Por eso no se convierten.
 */

/** Lunes primero, que es como se lee una semana acá. */
export const DIAS_EN_ORDEN: DiaSemana[] = [
  "LUNES",
  "MARTES",
  "MIERCOLES",
  "JUEVES",
  "VIERNES",
  "SABADO",
  "DOMINGO",
];

const UN_DIA = 24 * 60 * 60 * 1000;

/** El día de la semana de una fecha, leída en UTC. */
export function diaDeFecha(fecha: Date): DiaSemana {
  // getUTCDay() da 0 para domingo; acá la semana arranca el lunes.
  const indice = (fecha.getUTCDay() + 6) % 7;
  return DIAS_EN_ORDEN[indice] as DiaSemana;
}

/** Los siete días de la semana que contiene a `fecha`, de lunes a domingo. */
export function semanaDe(fecha: Date): Date[] {
  const lunes = new Date(
    fecha.getTime() - ((fecha.getUTCDay() + 6) % 7) * UN_DIA,
  );
  return Array.from(
    { length: 7 },
    (_, i) => new Date(lunes.getTime() + i * UN_DIA),
  );
}

/** Lo que el cálculo necesita saber de una edición. */
export interface EdicionConHorario {
  fechaInicio: Date;
  fechaFin: Date;
  diasSemana: DiaSemana[];
  horaApertura: string | null;
  horaCierre: string | null;
  horario: string | null;
}

/**
 * Si la edición abre ese día.
 *
 * Sin días cargados se asume que abre todos los del rango. Es el
 * comportamiento que tenía el sistema antes de que existieran estos campos, y
 * mantenerlo es lo que permite que la Dirección los complete de a poco: una
 * edición vieja sigue mostrándose como siempre en vez de desaparecer de la
 * portada por no tener un dato que ayer no existía.
 */
export function abreEnFecha(edicion: EdicionConHorario, fecha: Date): boolean {
  const dia = fecha.getTime();
  if (dia < edicion.fechaInicio.getTime()) return false;
  if (dia > edicion.fechaFin.getTime()) return false;
  if (edicion.diasSemana.length === 0) return true;
  return edicion.diasSemana.includes(diaDeFecha(fecha));
}

/** Hasta cuántos días hacia adelante busca la portada las próximas fechas. */
export const DIAS_DE_AGENDA = 60;

/** Una tarjeta de la agenda de la portada. */
export interface TarjetaDeAgenda<E> {
  edicion: E;
  /** El próximo día que abre, de hoy en adelante. */
  desde: Date;
  /**
   * El último día del evento, si es corto: el mismo `desde` en una edición de
   * un solo día y en las largas, que siguen abriendo semana tras semana.
   */
  hasta: Date;
}

/** El primer día que abre la edición, de `hoy` en adelante, o `null`. */
function proximaFecha(
  edicion: EdicionConHorario,
  hoy: Date,
  dias: number,
): Date | null {
  for (let i = 0; i <= dias; i++) {
    const fecha = new Date(hoy.getTime() + i * UN_DIA);
    if (abreEnFecha(edicion, fecha)) return fecha;
  }
  return null;
}

/**
 * El último día que abre un evento corto, el que termina dentro de la semana
 * que arranca en `desde`: un fin de semana, un fin de semana largo, unos días
 * seguidos. En una edición larga es `desde`, porque un rango hasta la semana
 * que viene daría a entender que ahí termina.
 */
function finDelEvento(edicion: EdicionConHorario, desde: Date): Date {
  if (edicion.fechaFin.getTime() > desde.getTime() + 6 * UN_DIA) return desde;
  let hasta = desde;
  for (
    let fecha = new Date(desde.getTime() + UN_DIA);
    fecha.getTime() <= edicion.fechaFin.getTime();
    fecha = new Date(fecha.getTime() + UN_DIA)
  ) {
    if (abreEnFecha(edicion, fecha)) hasta = fecha;
  }
  return hasta;
}

/**
 * Una tarjeta por edición que abre algún día entre `hoy` y `dias` días
 * después, ordenadas por el próximo día que abren. Las ediciones que no abren
 * en ese plazo quedan afuera.
 *
 * La usan la portada (`agendaDeLaPortada`) y «Mis ferias» del feriante.
 */
export function tarjetasDeAgenda<E extends EdicionConHorario>(
  hoy: Date,
  ediciones: E[],
  dias: number,
): TarjetaDeAgenda<E>[] {
  return (
    ediciones
      .flatMap((edicion) => {
        const desde = proximaFecha(edicion, hoy, dias);
        return desde
          ? [{ edicion, desde, hasta: finDelEvento(edicion, desde) }]
          : [];
      })
      // `sort` es estable: el mismo día quedan en el orden en que vinieron.
      .sort((a, b) => a.desde.getTime() - b.desde.getTime())
  );
}

/**
 * Las tarjetas de ferias de la portada: una por edición, ordenadas por el
 * próximo día que abren.
 *
 * Hasta el 30/11/2026 era una por edición y por día, y una feria de sábado y
 * domingo salía en dos tarjetas iguales salvo por la fecha. Ahora es una sola,
 * con los dos días en el taco.
 *
 * Primero, lo que arranca esta semana. Si esta semana ya no queda nada, las
 * próximas que haya, y `deEstaSemana` en false para que el título no diga «de
 * esta semana». Hasta el 26/11/2026 mostraba la semana entera desde el lunes:
 * un jueves aparecían las ferias del lunes, ya terminadas, y nada de lo que
 * venía.
 *
 * Es genérica para que la portada pueda traer de cada edición las columnas que
 * necesita mostrar —el nombre de la feria, su slug, su foto— sin que esto las
 * conozca. Acá sólo se decide qué días abre cada cual.
 */
export function agendaDeLaPortada<E extends EdicionConHorario>(
  hoy: Date,
  ediciones: E[],
  maximo: number,
): {
  deEstaSemana: boolean;
  tarjetas: TarjetaDeAgenda<E>[];
  /**
   * Todas las de esta semana, sin el tope de `maximo`: con ellas se llena la
   * franja de los siete días. Con las tarjetas solas, un fin de semana con más
   * de `maximo` ferias mostraba en la franja sólo las primeras (visto el
   * 11/12/2026: 10 fechas el sábado y el domingo, y la franja mostraba 2).
   */
  semana: TarjetaDeAgenda<E>[];
} {
  const domingo = (semanaDe(hoy)[6] as Date).getTime();
  const tarjetas = tarjetasDeAgenda(hoy, ediciones, DIAS_DE_AGENDA);

  const deEstaSemana = tarjetas.filter(
    (tarjeta) => tarjeta.desde.getTime() <= domingo,
  );
  return deEstaSemana.length > 0
    ? {
        deEstaSemana: true,
        tarjetas: deEstaSemana.slice(0, maximo),
        semana: deEstaSemana,
      }
    : { deEstaSemana: false, tarjetas: tarjetas.slice(0, maximo), semana: [] };
}

const MESES_CORTOS = [
  "ENE",
  "FEB",
  "MAR",
  "ABR",
  "MAY",
  "JUN",
  "JUL",
  "AGO",
  "SEP",
  "OCT",
  "NOV",
  "DIC",
];

/**
 * Las tres piezas del taco de fecha de las tarjetas: «LUN · 15 · ABR».
 *
 * Se arma con los campos UTC y con tablas propias en vez de `Intl`, por lo
 * mismo que el resto de este archivo: la fecha es una columna `DATE` guardada
 * a medianoche UTC, y cualquier formateador que la interprete en la zona local
 * del servidor va a imprimir el día anterior.
 */
export function etiquetaDeFecha(fecha: Date): {
  dia: string;
  numero: number;
  mes: string;
} {
  return {
    dia: NOMBRES_CORTOS[diaDeFecha(fecha)].toUpperCase(),
    numero: fecha.getUTCDate(),
    mes: MESES_CORTOS[fecha.getUTCMonth()] as string,
  };
}

const MESES_LARGOS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/**
 * «Del 30 de noviembre al 6 de diciembre», o «Del 7 al 13 de diciembre»: la
 * semana de `fecha`, de lunes a domingo, sin el año.
 */
export function rangoDeLaSemana(fecha: Date): string {
  const semana = semanaDe(fecha);
  const lunes = semana[0] as Date;
  const domingo = semana[6] as Date;
  const mesFin = MESES_LARGOS[domingo.getUTCMonth()];
  if (lunes.getUTCMonth() === domingo.getUTCMonth()) {
    return `Del ${lunes.getUTCDate()} al ${domingo.getUTCDate()} de ${mesFin}`;
  }
  const mesInicio = MESES_LARGOS[lunes.getUTCMonth()];
  return `Del ${lunes.getUTCDate()} de ${mesInicio} al ${domingo.getUTCDate()} de ${mesFin}`;
}

/**
 * El taco de una tarjeta de la agenda: un día, «SÁB · 5 · DIC», o un evento de
 * varios, «5–6 · DIC» (o «30–1 · NOV–DIC»). En el de varios no van los
 * nombres de los días: ya los dice el horario de la tarjeta, «Sáb y Dom».
 */
export function etiquetaDeTarjeta(
  desde: Date,
  hasta: Date,
): { dia: string | null; numero: string; mes: string } {
  const inicio = etiquetaDeFecha(desde);
  if (hasta.getTime() === desde.getTime()) {
    return { ...inicio, numero: String(inicio.numero) };
  }
  const fin = etiquetaDeFecha(hasta);
  return {
    dia: null,
    numero: `${inicio.numero}–${fin.numero}`,
    mes: inicio.mes === fin.mes ? inicio.mes : `${inicio.mes}–${fin.mes}`,
  };
}

/**
 * "8:00" a partir de "08:00": el cero a la izquierda es ruido al leer. La
 * medianoche queda "00:00", que es como se la anuncia («de 18 a 00 hs»); "0:00"
 * parece un error.
 */
export function formatearHora(hora: string): string {
  return hora.startsWith("00:") ? hora : hora.replace(/^0/, "");
}

/** Hasta qué hora se acepta que una feria siga abierta después de la medianoche. */
const ULTIMO_CIERRE_DE_MADRUGADA = "06:00";

/**
 * ¿Tiene sentido este par de horas?
 *
 * Lo normal es cerrar después de abrir. Pero casi todas las ferias de la
 * ciudad cierran a las 00, que como texto es *menor* que "18:00": se acepta un
 * cierre más temprano que la apertura sólo si es de madrugada, es decir, del
 * día siguiente. Abrir y cerrar a la misma hora sigue siendo un error.
 */
export function horarioPosible(apertura: string, cierre: string): boolean {
  if (cierre > apertura) return true;
  return cierre < apertura && cierre <= ULTIMO_CIERRE_DE_MADRUGADA;
}

/**
 * Dónde se hace una edición: su lugar propio si lo tiene, si no el de la feria.
 * Ver `EdicionFeria.lugar`.
 */
export function lugarDeEdicion(
  edicion: { lugar?: string | null },
  feria: { direccion: string },
): string {
  return edicion.lugar?.trim() || feria.direccion;
}

/** "8:00 a 14:00", o `null` si falta alguna de las dos. */
export function formatearRangoHorario(
  apertura: string | null,
  cierre: string | null,
): string | null {
  if (!apertura || !cierre) return null;
  return `${formatearHora(apertura)} a ${formatearHora(cierre)}`;
}

const NOMBRES_CORTOS: Record<DiaSemana, string> = {
  LUNES: "Lun",
  MARTES: "Mar",
  MIERCOLES: "Mié",
  JUEVES: "Jue",
  VIERNES: "Vie",
  SABADO: "Sáb",
  DOMINGO: "Dom",
};

/**
 * "Lun, Mié y Sáb". Los siete días se dicen con palabras, no con una lista.
 *
 * `desde` es el día en que arranca la cuenta (el lunes, si no se dice): un fin
 * de semana largo de sábado a lunes se lee "Sáb y Lun", no "Lun y Sáb".
 */
export function formatearDias(
  dias: DiaSemana[],
  desde: DiaSemana = "LUNES",
): string | null {
  if (dias.length === 0) return null;
  if (dias.length === 7) return "Todos los días";

  // Se ordenan por el orden de la semana y no por el que vino de la base: un
  // arreglo cargado como [DOMINGO, SABADO] tiene que leerse "Sáb y Dom".
  const inicio = DIAS_EN_ORDEN.indexOf(desde);
  const semana = [
    ...DIAS_EN_ORDEN.slice(inicio),
    ...DIAS_EN_ORDEN.slice(0, inicio),
  ];
  const enOrden = semana
    .filter((dia) => dias.includes(dia))
    .map((dia) => NOMBRES_CORTOS[dia]);

  if (enOrden.length === 1) return enOrden[0] as string;
  return `${enOrden.slice(0, -1).join(", ")} y ${enOrden.at(-1)}`;
}

/**
 * Una línea con el horario, para mostrar debajo del nombre de la feria.
 *
 * El orden de preferencia es lo que hace posible la carga gradual: si están
 * los campos nuevos se usan, y si no se cae al texto libre de siempre. Una
 * edición sin ninguno de los dos no inventa nada y devuelve `null`.
 */
export function resumenHorario(edicion: EdicionConHorario): string | null {
  // En una edición de menos de una semana los días se cuentan desde el
  // primero: del sábado 21 al lunes 23 es "Sáb y Lun". En las largas, la
  // semana de siempre.
  const corta =
    edicion.fechaFin.getTime() - edicion.fechaInicio.getTime() < 6 * UN_DIA;
  const dias = formatearDias(
    edicion.diasSemana,
    corta ? diaDeFecha(edicion.fechaInicio) : "LUNES",
  );
  const horas = formatearRangoHorario(edicion.horaApertura, edicion.horaCierre);

  if (dias && horas) return `${dias} · ${horas}`;
  if (horas) return horas;
  if (dias) return dias;
  return edicion.horario;
}

/**
 * El horario de una tarjeta de la agenda: el de `resumenHorario`, pero con
 * los días aunque la edición no los tenga cargados.
 *
 * Sin días cargados la edición abre todos los del rango (ver `abreEnFecha`),
 * así que se pueden decir: los de esta vez en un evento corto («Mié · 18 a
 * 00»), «Todos los días» en uno largo. En la agenda hace falta, porque la
 * tarjeta no lleva la fecha cuando la semana ya la muestra arriba. Sólo se
 * hace si hay horas: sin horas, `resumenHorario` cae al texto libre, y unos
 * días inventados lo taparían.
 */
export function horarioDeTarjeta(tarjeta: {
  edicion: EdicionConHorario;
  desde: Date;
  hasta: Date;
}): string | null {
  const { edicion, desde, hasta } = tarjeta;
  if (edicion.diasSemana.length > 0 || !edicion.horaApertura) {
    return resumenHorario(edicion);
  }
  const larga = edicion.fechaFin.getTime() > desde.getTime() + 6 * UN_DIA;
  const dias = larga
    ? DIAS_EN_ORDEN
    : Array.from(
        { length: (hasta.getTime() - desde.getTime()) / UN_DIA + 1 },
        (_, i) => diaDeFecha(new Date(desde.getTime() + i * UN_DIA)),
      );
  return resumenHorario({ ...edicion, diasSemana: dias });
}
