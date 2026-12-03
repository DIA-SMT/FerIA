/*
  El texto de una confirmación, partido para la ventana del sitio (pedido del
  3/12/2026: el cartel nativo del navegador parecía de otra página).

  Los textos siguen siendo una sola frase, como cuando iban a
  `window.confirm`: «¿Eliminar "Remera"? Esta acción no se puede deshacer.».
  Acá se separan la pregunta, que va de título, y la explicación, que va
  abajo; y del verbo de la pregunta sale el botón: «Sí, eliminar». Un
  «Aceptar» no dice qué hace, y en «¿Cancelar tu inscripción?» un botón
  «Cancelar» al lado de otro «Aceptar» se presta a confusión.
*/

export interface PartesDeConfirmacion {
  /** «¿Eliminar "Remera" del catálogo?» */
  pregunta: string;
  /** «Esta acción no se puede deshacer.» `null` si no hay nada más. */
  detalle: string | null;
  /** «Sí, eliminar». «Sí» a secas si la pregunta no arranca con un verbo. */
  textoSi: string;
  /** Si lo que se confirma borra o da de baja algo: el botón va en rojo. */
  peligro: boolean;
}

/** Los verbos que borran o dan de baja: su «Sí» va en rojo. */
const QUE_BORRAN =
  /^(eliminar|borrar|descartar|cancelar|bajar|quitar|liberar|rechazar)/;

export function partesDeConfirmacion(texto: string): PartesDeConfirmacion {
  const limpio = texto.trim();

  // La pregunta termina en el primer «?» después del «¿» del principio. Un
  // nombre con «?» adentro la corta antes, pero el texto se lee igual entero.
  const cierre = limpio.startsWith("¿") ? limpio.indexOf("?") : -1;
  const pregunta = cierre > 0 ? limpio.slice(0, cierre + 1) : limpio;
  const detalle = cierre > 0 ? limpio.slice(cierre + 1).trim() || null : null;

  const verbo = /^¿\s*([a-záéíóúñü]+)/i
    .exec(pregunta)?.[1]
    ?.toLocaleLowerCase("es")
    // «¿Bajarte de la feria?» se contesta «Sí, bajarme».
    .replace(/rte$/, "rme");

  return {
    pregunta,
    detalle,
    textoSi: verbo ? `Sí, ${verbo}` : "Sí",
    peligro:
      (verbo !== undefined && QUE_BORRAN.test(verbo)) ||
      /no se puede deshacer/i.test(limpio),
  };
}
