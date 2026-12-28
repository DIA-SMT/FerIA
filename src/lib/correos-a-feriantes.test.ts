import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

import { correoCargarProductos, primerNombre } from "@/lib/correos-a-feriantes";

describe("primerNombre", () => {
  it("toma el primero y lo pone en minúsculas con mayúscula inicial", () => {
    expect(primerNombre("JUAN CARLOS PÉREZ")).toBe("Juan");
    expect(primerNombre("  ángela  ")).toBe("Ángela");
  });

  it("vacío si no hay nombre o es un correo", () => {
    expect(primerNombre("")).toBe("");
    expect(primerNombre("alguien@gmail.com")).toBe("");
  });
});

describe("correoCargarProductos", () => {
  const correo = correoCargarProductos({
    para: "feriante@gmail.com",
    nombre: "MARÍA LÓPEZ",
    emprendimiento: "Dulces <La Abuela> & Cía",
  });

  it("saluda por el nombre y nombra el emprendimiento", () => {
    expect(correo.para).toBe("feriante@gmail.com");
    expect(correo.asunto).toBe(
      "Dulces <La Abuela> & Cía: ya podés cargar tus productos",
    );
    expect(correo.html).toContain("¡Hola, María!");
    expect(correo.texto).toContain("¡Hola, María!");
  });

  it("escapa el nombre del emprendimiento en el HTML", () => {
    expect(correo.html).toContain("Dulces &lt;La Abuela&gt; &amp; Cía");
    expect(correo.html).not.toContain("<La Abuela>");
  });

  it("lleva a cargar un producto", () => {
    expect(correo.html).toContain("/mi-stand/productos/nuevo");
    expect(correo.texto).toContain("/mi-stand/productos/nuevo");
  });

  it("sin nombre, saluda igual", () => {
    const sinNombre = correoCargarProductos({
      para: "x@gmail.com",
      nombre: "",
      emprendimiento: "Algo",
    });
    expect(sinNombre.html).toContain("¡Hola!");
  });
});
