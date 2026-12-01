import { describe, expect, it, vi } from "vitest";

// `consultas.ts` importa el cliente de la base para sus consultas; estas
// piezas no lo usan.
vi.mock("@/lib/db", () => ({ prisma: {} }));

import { FERIANTES_VISIBLES, seVeEnElSitio } from "@/lib/consultas";

describe("quién se ve en el sitio", () => {
  it("una ficha aprobada que su dueño ya reclamó, sí", () => {
    expect(seVeEnElSitio({ estado: "APROBADO", usuarioId: "cuenta" })).toBe(
      true,
    );
  });

  it("una del padrón que nadie reclamó todavía, no", () => {
    expect(seVeEnElSitio({ estado: "APROBADO", usuarioId: null })).toBe(false);
  });

  it("una con cuenta pero sin aprobar, tampoco", () => {
    expect(seVeEnElSitio({ estado: "PENDIENTE", usuarioId: "cuenta" })).toBe(
      false,
    );
    expect(seVeEnElSitio({ estado: "RECHAZADO", usuarioId: "cuenta" })).toBe(
      false,
    );
  });

  it("el filtro de las consultas pide lo mismo", () => {
    expect(FERIANTES_VISIBLES).toEqual({
      estado: "APROBADO",
      usuarioId: { not: null },
    });
  });

  it("el filtro no trae OR ni AND, para que quien lo use los sume sin pisarlo", () => {
    expect(FERIANTES_VISIBLES).not.toHaveProperty("OR");
    expect(FERIANTES_VISIBLES).not.toHaveProperty("AND");
  });
});
