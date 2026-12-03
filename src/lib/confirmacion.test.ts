import { describe, expect, it } from "vitest";

import { partesDeConfirmacion } from "@/lib/confirmacion";

/*
  La ventana de confirmación del sitio: pregunta de título, explicación
  abajo y un «Sí» que dice qué hace.
*/

describe("partir el texto de una confirmación", () => {
  it("la pregunta de título y lo demás abajo", () => {
    expect(
      partesDeConfirmacion(
        "¿Mostrar los precios en tu carta? Los vecinos van a ver el precio de cada plato.",
      ),
    ).toEqual({
      pregunta: "¿Mostrar los precios en tu carta?",
      detalle: "Los vecinos van a ver el precio de cada plato.",
      textoSi: "Sí, mostrar",
      peligro: false,
    });
  });

  it("sin explicación, sólo la pregunta", () => {
    const partes = partesDeConfirmacion(
      "¿Cancelar tu inscripción a Artesanos?",
    );
    expect(partes.pregunta).toBe("¿Cancelar tu inscripción a Artesanos?");
    expect(partes.detalle).toBeNull();
  });

  it("el botón sale del verbo, y lo que borra va en rojo", () => {
    expect(
      partesDeConfirmacion(
        '¿Eliminar "Remera" del catálogo? Esta acción no se puede deshacer.',
      ),
    ).toMatchObject({ textoSi: "Sí, eliminar", peligro: true });
    expect(
      partesDeConfirmacion("¿Cancelar tu inscripción a Artesanos?"),
    ).toMatchObject({ textoSi: "Sí, cancelar", peligro: true });
    expect(
      partesDeConfirmacion("¿Reabrir el alta? Vuelve a quedar esperando."),
    ).toMatchObject({ textoSi: "Sí, reabrir", peligro: false });
  });

  it("«¿Bajarte…?» se contesta «Sí, bajarme»", () => {
    expect(
      partesDeConfirmacion("¿Bajarte de Artesanos? Podés volver a pedirla.")
        .textoSi,
    ).toBe("Sí, bajarme");
  });

  it("lo que no se puede deshacer va en rojo aunque el verbo no borre", () => {
    expect(
      partesDeConfirmacion("¿Marcar como pagado? Esto no se puede deshacer.")
        .peligro,
    ).toBe(true);
  });

  it("un texto que no es pregunta va entero de título, con un «Sí» a secas", () => {
    expect(partesDeConfirmacion("  Se va a borrar todo.  ")).toEqual({
      pregunta: "Se va a borrar todo.",
      detalle: null,
      textoSi: "Sí",
      peligro: false,
    });
  });
});
