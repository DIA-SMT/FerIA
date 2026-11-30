import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  coincideLaRuta,
  esMarcaDeRecorrido,
  NO_MOSTRAR_MAS,
  objetivosDelPaso,
  RECORRIDOS,
  recorridoQueArranca,
  recorridosPara,
  tramosDelTexto,
} from "@/lib/recorridos";

/** Todo el código de `src`, menos este archivo y el de los recorridos. */
function codigoFuente(): string {
  const raiz = join(process.cwd(), "src");
  const partes: string[] = [];
  const recorrer = (carpeta: string) => {
    for (const nombre of readdirSync(carpeta)) {
      const ruta = join(carpeta, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (
        /\.tsx?$/.test(nombre) &&
        !/\.test\.tsx?$/.test(nombre) &&
        !ruta.endsWith(join("lib", "recorridos.ts"))
      ) {
        partes.push(readFileSync(ruta, "utf8"));
      }
    }
  };
  recorrer(raiz);
  return partes.join("\n");
}

describe("RECORRIDOS", () => {
  it("cada objetivo está marcado en algún componente", () => {
    // Si alguien renombra o saca un `data-recorrido`, el paso se saltearía
    // en silencio: mejor que falle acá.
    const codigo = codigoFuente();
    const faltan = RECORRIDOS.flatMap((recorrido) =>
      recorrido.pasos.flatMap((paso) =>
        objetivosDelPaso(paso)
          .filter((clave) => !codigo.includes(`"${clave}"`))
          .map((clave) => `${recorrido.id}: ${clave}`),
      ),
    );
    expect(faltan).toEqual([]);
  });

  it("no repite nombres y lo que encadena existe", () => {
    const ids = RECORRIDOS.map((recorrido) => recorrido.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(NO_MOSTRAR_MAS);

    for (const recorrido of RECORRIDOS) {
      expect(recorrido.ruta.startsWith("/")).toBe(true);
      expect(recorrido.pasos.length).toBeGreaterThan(0);
      if (recorrido.siguiente) {
        const siguiente = RECORRIDOS.find(
          (otro) => otro.id === recorrido.siguiente?.id,
        );
        // Encadena con uno de la misma pantalla y del mismo rol.
        expect(siguiente?.ruta).toBe(recorrido.ruta);
        expect(siguiente?.rol).toBe(recorrido.rol);
      }
    }
  });

  it("la negrita de cada texto está bien cerrada", () => {
    for (const recorrido of RECORRIDOS) {
      for (const paso of recorrido.pasos) {
        expect(paso.texto.split("**").length % 2).toBe(1);
      }
    }
  });
});

describe("recorridosPara", () => {
  it("sin el alta, deja afuera lo que todavía no existe para el feriante", () => {
    const sinAlta = recorridosPara({ rol: "feriante", conAlta: false });
    const ids = sinAlta.map((recorrido) => recorrido.id);
    expect(ids).toContain("bienvenida");
    expect(ids).toContain("costos");
    expect(ids).not.toContain("mi-stand");
    expect(ids).not.toContain("compartir");

    const bienvenida = sinAlta.find((r) => r.id === "bienvenida");
    // Sin «Mi stand» para seguir, la bienvenida termina ahí.
    expect(bienvenida?.siguiente).toBeUndefined();
    expect(bienvenida?.pasos.some((paso) => paso.alta === "con")).toBe(false);
  });

  it("con el alta, ofrece seguir con el stand y saca los pasos de antes", () => {
    const conAlta = recorridosPara({ rol: "feriante", conAlta: true });
    const bienvenida = conAlta.find((r) => r.id === "bienvenida");
    expect(bienvenida?.siguiente?.id).toBe("mi-stand");
    expect(bienvenida?.pasos.some((paso) => paso.alta === "sin")).toBe(false);
    expect(conAlta.every((recorrido) => recorrido.rol === "feriante")).toBe(
      true,
    );
  });

  it("saluda por el nombre cuando lo sabe", () => {
    const [conNombre] = recorridosPara({
      rol: "feriante",
      conAlta: true,
      nombre: "Ana",
    });
    expect(conNombre?.pasos[0]?.titulo).toBe("¡Hola, Ana! Soy Migue");

    const [sinNombre] = recorridosPara({ rol: "feriante", conAlta: true });
    expect(sinNombre?.pasos[0]?.titulo).toBe("¡Hola! Soy Migue");
  });

  it("la administración ve sólo los suyos", () => {
    const admin = recorridosPara({ rol: "admin", conAlta: true });
    expect(admin.length).toBeGreaterThan(0);
    expect(admin.every((recorrido) => recorrido.rol === "admin")).toBe(true);
  });
});

describe("recorridoQueArranca", () => {
  const feriante = recorridosPara({ rol: "feriante", conAlta: true });

  it("en Mi stand arranca primero la bienvenida y después el del stand", () => {
    expect(recorridoQueArranca(feriante, "/mi-stand", [])?.id).toBe(
      "bienvenida",
    );
    expect(recorridoQueArranca(feriante, "/mi-stand", ["bienvenida"])?.id).toBe(
      "mi-stand",
    );
    expect(
      recorridoQueArranca(feriante, "/mi-stand", ["bienvenida", "mi-stand"]),
    ).toBeNull();
  });

  it("cada sección arranca el suyo, y ninguno con «No mostrar más»", () => {
    expect(recorridoQueArranca(feriante, "/mi-stand/compartir", [])?.id).toBe(
      "compartir",
    );
    expect(
      recorridoQueArranca(feriante, "/mi-stand/compartir", [NO_MOSTRAR_MAS]),
    ).toBeNull();
    expect(recorridoQueArranca(feriante, "/mi-stand/perfil", [])).toBeNull();
  });

  it("las rutas con `*` valen para cualquier edición", () => {
    const admin = recorridosPara({ rol: "admin", conAlta: true });
    expect(recorridoQueArranca(admin, "/admin/ediciones/abc123", [])?.id).toBe(
      "admin-edicion",
    );
    expect(
      recorridoQueArranca(admin, "/admin/ediciones/abc123/editar", []),
    ).toBeNull();
  });
});

describe("coincideLaRuta", () => {
  it("compara tramo por tramo", () => {
    expect(coincideLaRuta("/mi-stand", "/mi-stand")).toBe(true);
    expect(coincideLaRuta("/mi-stand", "/mi-stand/")).toBe(true);
    expect(coincideLaRuta("/mi-stand", "/mi-stand/compartir")).toBe(false);
    expect(coincideLaRuta("/admin/ediciones/*", "/admin/ediciones/x")).toBe(
      true,
    );
    expect(coincideLaRuta("/admin/ediciones/*", "/admin/ferias/x")).toBe(false);
  });
});

describe("tramosDelTexto", () => {
  it("separa lo que va en negrita", () => {
    expect(tramosDelTexto("Tocá **Ayuda** y listo.")).toEqual([
      { texto: "Tocá ", negrita: false },
      { texto: "Ayuda", negrita: true },
      { texto: " y listo.", negrita: false },
    ]);
    expect(tramosDelTexto("**Todo**")).toEqual([
      { texto: "Todo", negrita: true },
    ]);
  });
});

describe("esMarcaDeRecorrido", () => {
  it("acepta sólo recorridos que existen y la de «No mostrar más»", () => {
    expect(esMarcaDeRecorrido("bienvenida")).toBe(true);
    expect(esMarcaDeRecorrido(NO_MOSTRAR_MAS)).toBe(true);
    expect(esMarcaDeRecorrido("cualquier-cosa")).toBe(false);
    expect(esMarcaDeRecorrido("")).toBe(false);
  });
});
