/*
  Copiar los stands de otra fecha de la misma feria (pedido del 3/12/2026,
  para Artesanos: los mismos artesanos van el sábado, el domingo y el lunes,
  cada día en otro lugar, y había que asignar la grilla tres veces).

  Copiar es sumar, nunca pisar: cada feriante va al mismo número de stand
  sólo si ese stand está libre en esta fecha. Lo que ya está asignado acá no
  se toca, así que copiar dos veces no cambia nada y copiar después de haber
  asignado algunos a mano respeta esos.

  Lo que no se puede copiar se cuenta con su motivo, para que la Dirección lo
  resuelva a mano en la grilla.
*/

export interface StandDeOrigen {
  numero: number;
  vendedorId: string;
  emprendimiento: string;
  /**
   * Si todavía se le puede dar lugar: aprobado en el sitio y sin haberse ido
   * de la feria (ni rechazado ni retirado). Se decide en el servidor.
   */
  habilitado: boolean;
}

export interface StandDeDestino {
  id: string;
  numero: number;
  /** Quién lo ocupa, si alguien. */
  vendedorId: string | null;
  emprendimiento: string | null;
}

export interface Omitido {
  numero: number;
  emprendimiento: string;
  /** Por qué no se copió, para leer después de «Stand 4 · Nombre: ». */
  motivo: string;
}

export interface PlanDeCopia {
  asignar: Array<{ standId: string; vendedorId: string; numero: number }>;
  /** Los que ya estaban en el mismo stand en esta fecha. */
  yaEstaban: number;
  omitidos: Omitido[];
}

export function planDeCopia(
  origen: StandDeOrigen[],
  destino: StandDeDestino[],
): PlanDeCopia {
  const porNumero = new Map(destino.map((stand) => [stand.numero, stand]));
  const numeroDe = new Map(
    destino.flatMap((stand) =>
      stand.vendedorId ? [[stand.vendedorId, stand.numero] as const] : [],
    ),
  );
  const ultimo = destino.reduce((max, stand) => Math.max(max, stand.numero), 0);

  const plan: PlanDeCopia = { asignar: [], yaEstaban: 0, omitidos: [] };
  const omitir = (stand: StandDeOrigen, motivo: string) =>
    plan.omitidos.push({
      numero: stand.numero,
      emprendimiento: stand.emprendimiento,
      motivo,
    });

  for (const stand of [...origen].sort((a, b) => a.numero - b.numero)) {
    const suyo = numeroDe.get(stand.vendedorId);
    if (suyo === stand.numero) {
      plan.yaEstaban += 1;
      continue;
    }
    if (suyo !== undefined) {
      omitir(stand, `ya tiene el stand ${suyo} en esta fecha.`);
      continue;
    }
    if (!stand.habilitado) {
      omitir(stand, "ya no está habilitado en la feria.");
      continue;
    }

    const lugar = porNumero.get(stand.numero);
    if (!lugar) {
      omitir(
        stand,
        ultimo === 0
          ? "esta fecha no tiene stands."
          : `esta fecha tiene ${ultimo === 1 ? "1 stand" : `${ultimo} stands`}.`,
      );
      continue;
    }
    if (lugar.vendedorId) {
      omitir(
        stand,
        `el stand ya es de ${lugar.emprendimiento ?? "otro feriante"}.`,
      );
      continue;
    }

    plan.asignar.push({
      standId: lugar.id,
      vendedorId: stand.vendedorId,
      numero: stand.numero,
    });
    // Ocupado desde ahora, para el resto de la vuelta.
    numeroDe.set(stand.vendedorId, stand.numero);
    porNumero.set(stand.numero, {
      ...lugar,
      vendedorId: stand.vendedorId,
      emprendimiento: stand.emprendimiento,
    });
  }

  return plan;
}

/** «Se copiaron 18 stands. 2 ya estaban.» */
export function resumenDeCopia(plan: PlanDeCopia, desde: string): string {
  const copiados = plan.asignar.length;
  const partes: string[] = [];

  if (copiados > 0) {
    partes.push(
      `${copiados === 1 ? "Se copió 1 stand" : `Se copiaron ${copiados} stands`} de ${desde}.`,
    );
  } else if (plan.omitidos.length === 0) {
    partes.push(
      plan.yaEstaban > 0
        ? "Ya estaban todos copiados: no había nada para cambiar."
        : "No había stands para copiar.",
    );
  } else {
    partes.push("No se copió ningún stand.");
  }

  if (plan.yaEstaban > 0 && (copiados > 0 || plan.omitidos.length > 0)) {
    partes.push(
      plan.yaEstaban === 1 ? "1 ya estaba." : `${plan.yaEstaban} ya estaban.`,
    );
  }
  if (plan.omitidos.length > 0) {
    partes.push(
      plan.omitidos.length === 1
        ? "Este quedó afuera, asignalo a mano en la grilla:"
        : `Estos ${plan.omitidos.length} quedaron afuera, asignalos a mano en la grilla:`,
    );
  }

  return partes.join(" ");
}
