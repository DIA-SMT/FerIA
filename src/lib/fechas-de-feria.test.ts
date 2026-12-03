import { describe, expect, it } from "vitest";

import {
  estadoSegunVisibilidad,
  fechaVisible,
  nombreDeFecha,
  situacionDeFecha,
} from "@/lib/fechas-de-feria";

describe("¿se ve en el sitio?", () => {
  it("las publicadas y las marcadas en curso, sí", () => {
    expect(fechaVisible("PUBLICADA")).toBe(true);
    expect(fechaVisible("EN_CURSO")).toBe(true);
  });

  it("los borradores y las finalizadas, no", () => {
    expect(fechaVisible("BORRADOR")).toBe(false);
    expect(fechaVisible("FINALIZADA")).toBe(false);
  });
});

describe("qué estado se guarda", () => {
  it("una fecha nueva: Sí es publicada y No es borrador", () => {
    expect(estadoSegunVisibilidad(true)).toBe("PUBLICADA");
    expect(estadoSegunVisibilidad(false)).toBe("BORRADOR");
  });

  it("si la respuesta no cambia, queda el estado que tenía", () => {
    expect(estadoSegunVisibilidad(true, "EN_CURSO")).toBe("EN_CURSO");
    expect(estadoSegunVisibilidad(true, "PUBLICADA")).toBe("PUBLICADA");
    expect(estadoSegunVisibilidad(false, "FINALIZADA")).toBe("FINALIZADA");
    expect(estadoSegunVisibilidad(false, "BORRADOR")).toBe("BORRADOR");
  });

  it("si cambia, pasa a publicada o a borrador", () => {
    expect(estadoSegunVisibilidad(false, "EN_CURSO")).toBe("BORRADOR");
    expect(estadoSegunVisibilidad(true, "FINALIZADA")).toBe("PUBLICADA");
  });
});

describe("el cartelito de cada fecha", () => {
  it("una fecha pasada terminó, se viera o no", () => {
    expect(situacionDeFecha("FINALIZADA", "PUBLICADA").texto).toBe("Terminó");
    expect(situacionDeFecha("FINALIZADA", "BORRADOR").texto).toBe("Terminó");
  });

  it("una que viene o que está pasando, oculta, avisa", () => {
    expect(situacionDeFecha("PROXIMA", "BORRADOR").texto).toBe(
      "No se ve en el sitio",
    );
    expect(situacionDeFecha("EN_CURSO", "FINALIZADA").texto).toBe(
      "No se ve en el sitio",
    );
  });

  it("visible: «Se ve en el sitio» o «Pasando ahora» según las fechas", () => {
    expect(situacionDeFecha("PROXIMA", "PUBLICADA").texto).toBe(
      "Se ve en el sitio",
    );
    // Lo guardado como «En curso» no alcanza: manda el calendario.
    expect(situacionDeFecha("PROXIMA", "EN_CURSO").texto).toBe(
      "Se ve en el sitio",
    );
    expect(situacionDeFecha("EN_CURSO", "PUBLICADA")).toEqual({
      texto: "Pasando ahora",
      tono: "verde",
      conPunto: true,
    });
  });
});

describe("el nombre de una fecha", () => {
  const dia = (d: string) => new Date(`${d}T00:00:00Z`);

  it("usa el nombre si lo tiene", () => {
    expect(
      nombreDeFecha({
        nombre: "Edición Aniversario",
        fechaInicio: dia("2026-12-05"),
        fechaFin: dia("2026-12-07"),
      }),
    ).toBe("Edición Aniversario");
  });

  it("si no, los días, con mayúscula", () => {
    const nombre = nombreDeFecha({
      nombre: null,
      fechaInicio: dia("2026-12-05"),
      fechaFin: dia("2026-12-07"),
    });
    expect(nombre).toMatch(/^Del 5 al 7 de diciembre/);
  });
});
