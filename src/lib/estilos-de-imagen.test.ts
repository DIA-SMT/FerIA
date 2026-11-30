import { describe, expect, it, vi } from "vitest";

/*
  Los estilos de las imágenes con IA: que el de siempre deje los dos prompts
  como estaban, que los otros sumen su matiz sin tocar las reglas de calidad,
  y que en «Mejorar imagen con IA» el matiz sea sólo de fondo y de luz.

  Nada llama al modelo: se prueban los textos que se le mandarían.
*/

// Por las dudas: si algo intentara armar el cliente de IA, que falle acá y
// no salga a la red con la clave del `.env`.
vi.mock("@/lib/ai", () => ({
  obtenerClienteIA: () => {
    throw new Error("Las pruebas no llaman al modelo.");
  },
  hayIAConfigurada: () => false,
}));

import {
  bloqueDeEstiloParaFoto,
  bloqueDeEstiloParaPublicidad,
  ESTILO_POR_DEFECTO,
  ESTILOS_DE_IMAGEN,
  esEstiloDeImagen,
  estiloONormal,
  ORDEN_DE_LOS_ESTILOS,
} from "@/lib/estilos-de-imagen";
import { promptDeMejora } from "@/lib/ia-imagenes";
import { promptDePublicidad } from "@/lib/ia-publicidad";

const CON_ESTILO = ORDEN_DE_LOS_ESTILOS.filter(
  (estilo) => estilo !== ESTILO_POR_DEFECTO,
);

const UN_PRODUCTO = {
  productos: ["Alfajor de maicena"],
  rubro: "Gastronomía",
  ocasion: null,
};
const VARIOS = {
  productos: ["Mate", "Bombilla", "Yerbera"],
  rubro: "Artesanías",
  ocasion: "Navidad",
};
const FOTO = {
  nombre: "Poncho",
  categoria: "Textil",
  descripcion: "Lana de oveja",
};

describe("la lista de estilos", () => {
  it("son cinco y el primero es el de siempre", () => {
    expect(ORDEN_DE_LOS_ESTILOS).toHaveLength(5);
    expect(ORDEN_DE_LOS_ESTILOS[0]).toBe("CALIDO");
    expect(ESTILO_POR_DEFECTO).toBe("CALIDO");
  });

  it("cada uno tiene nombre, descripción, muestra y clima", () => {
    for (const estilo of ORDEN_DE_LOS_ESTILOS) {
      const datos = ESTILOS_DE_IMAGEN[estilo];
      expect(datos.nombre.length).toBeGreaterThan(3);
      expect(datos.descripcion.length).toBeGreaterThan(10);
      expect(datos.climaDeLaEscena.length).toBeGreaterThan(10);
      for (const color of datos.muestra) {
        expect(color).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
  });

  it("los nombres no se repiten", () => {
    const nombres = ORDEN_DE_LOS_ESTILOS.map(
      (estilo) => ESTILOS_DE_IMAGEN[estilo].nombre,
    );
    expect(new Set(nombres).size).toBe(nombres.length);
  });
});

describe("lo que llega del navegador", () => {
  it("acepta sólo los estilos, tal cual", () => {
    for (const estilo of ORDEN_DE_LOS_ESTILOS) {
      expect(esEstiloDeImagen(estilo)).toBe(true);
    }
    for (const otro of [
      "calido",
      "",
      " CALIDO",
      null,
      undefined,
      3,
      {},
      "__proto__",
      "constructor",
      "toString",
      "hasOwnProperty",
    ]) {
      expect(esEstiloDeImagen(otro)).toBe(false);
    }
  });

  it("si no es uno válido, va el de siempre", () => {
    expect(estiloONormal("FESTIVO")).toBe("FESTIVO");
    expect(estiloONormal("cualquiera")).toBe("CALIDO");
    expect(estiloONormal(null)).toBe("CALIDO");
  });
});

describe("el de siempre no cambia nada", () => {
  it("no suma bloques", () => {
    expect(bloqueDeEstiloParaPublicidad("CALIDO")).toBe("");
    expect(bloqueDeEstiloParaFoto("CALIDO")).toBe("");
  });

  it("la publicidad queda igual con CALIDO que sin estilo", () => {
    for (const contexto of [UN_PRODUCTO, VARIOS]) {
      const sinEstilo = promptDePublicidad(contexto);
      expect(promptDePublicidad({ ...contexto, estilo: "CALIDO" })).toBe(
        sinEstilo,
      );
      expect(sinEstilo).toContain(
        "como la foto de campaña de una marca: iluminación cálida de estudio, colores vivos pero naturales, profundidad de campo,",
      );
      expect(sinEstilo).not.toContain("ESTILO DEL EMPRENDIMIENTO");
      // Una sola línea en blanco antes de la salida, como antes.
      expect(sinEstilo).toMatch(/banco de imágenes\.\n\nSALIDA:/);
    }
  });

  it("la mejora de fotos queda igual con CALIDO que sin estilo", () => {
    const sinEstilo = promptDeMejora(FOTO);
    expect(promptDeMejora({ ...FOTO, estilo: "CALIDO" })).toBe(sinEstilo);
    expect(sinEstilo).not.toContain("CLIMA DEL FONDO");
    expect(sinEstilo).toMatch(/objeto principal\.\n\nSALIDA:/);
  });
});

describe("los otros estilos en la publicidad", () => {
  it.each(CON_ESTILO)("%s pone su clima y su bloque antes de la salida", (estilo) => {
    const datos = ESTILOS_DE_IMAGEN[estilo];
    for (const contexto of [UN_PRODUCTO, VARIOS]) {
      const prompt = promptDePublicidad({ ...contexto, estilo });

      // Las prohibiciones siguen primero y la regla 1 no se toca.
      expect(prompt.startsWith("PROHIBICIONES ABSOLUTAS")).toBe(true);
      expect(prompt).toContain("que verse IGUAL a la foto");
      expect(prompt).toContain("Dejá libre, sin elementos importantes, el cuarto superior");

      // El clima va en la regla 2, en lugar del de siempre.
      expect(prompt).toContain(
        `como la foto de campaña de una marca: ${datos.climaDeLaEscena}, profundidad de campo`,
      );
      expect(prompt).not.toContain("iluminación cálida de estudio");

      // El bloque, entre las reglas y la salida, y cerrando con lo que no se toca.
      const bloque = bloqueDeEstiloParaPublicidad(estilo);
      expect(bloque).toContain(datos.publicidad);
      expect(bloque).toContain("mandan esas reglas");
      const dondeBloque = prompt.indexOf("ESTILO DEL EMPRENDIMIENTO");
      expect(dondeBloque).toBeGreaterThan(prompt.indexOf("REGLAS:"));
      expect(dondeBloque).toBeLessThan(prompt.indexOf("SALIDA:"));
      expect(prompt.endsWith("SALIDA: una sola imagen, sin texto, sin bordes y sin marcos.")).toBe(true);
    }
  });

  it("cada estilo arma un pedido distinto", () => {
    const prompts = ORDEN_DE_LOS_ESTILOS.map((estilo) =>
      promptDePublicidad({ ...UN_PRODUCTO, estilo }),
    );
    expect(new Set(prompts).size).toBe(ORDEN_DE_LOS_ESTILOS.length);
  });

  it("ningún estilo pide texto, personas ni logos", () => {
    for (const estilo of CON_ESTILO) {
      const datos = ESTILOS_DE_IMAGEN[estilo];
      const todo = `${datos.publicidad} ${datos.foto} ${datos.climaDeLaEscena}`;
      // «Hecho a mano» sí: es lo que transmite, no una mano en la foto.
      expect(todo).not.toMatch(/\b(personas?|caras?|logos?|escudos?)\b/i);
      expect(todo).not.toMatch(/escrib/i);
    }
  });
});

describe("los otros estilos en «Mejorar imagen con IA»", () => {
  it.each(CON_ESTILO)("%s sólo toca el fondo y la luz", (estilo) => {
    const datos = ESTILOS_DE_IMAGEN[estilo];
    const prompt = promptDeMejora({ ...FOTO, estilo });
    const bloque = bloqueDeEstiloParaFoto(estilo);

    expect(prompt.startsWith("PROHIBICIONES ABSOLUTAS")).toBe(true);
    expect(bloque).toContain("CLIMA DEL FONDO Y DE LA LUZ");
    expect(bloque).toContain("matiz sutil");
    expect(bloque).toContain(datos.foto);
    expect(bloque).toContain("El producto no se toca");
    expect(bloque).toContain("las reglas 2, 3 y 4 mandan sobre esto");

    // Va después de la regla 13 y antes de la salida.
    const dondeBloque = prompt.indexOf("CLIMA DEL FONDO");
    expect(dondeBloque).toBeGreaterThan(prompt.indexOf("13. No recortes"));
    expect(dondeBloque).toBeLessThan(prompt.indexOf("SALIDA:"));

    // Las reglas de fidelidad siguen ahí, sin cambios.
    expect(prompt).toContain(
      "conservá EXACTAMENTE la temperatura del color",
    );
    expect(prompt).toContain("No rediseñes el producto.");

    // Es el matiz suave, no la escena de la publicidad.
    expect(prompt).not.toContain(datos.publicidad);
    expect(prompt).not.toContain("ESTILO DEL EMPRENDIMIENTO");
  });

  it("es corto: un matiz, no otra estética", () => {
    for (const estilo of CON_ESTILO) {
      expect(ESTILOS_DE_IMAGEN[estilo].foto.length).toBeLessThan(300);
    }
  });

  it("el fondo sigue claro: ningún estilo pide uno oscuro o saturado", () => {
    for (const estilo of CON_ESTILO) {
      const foto = ESTILOS_DE_IMAGEN[estilo].foto.toLowerCase();
      expect(foto).not.toMatch(/fondo (oscuro|negro|saturado)/);
      expect(foto).not.toMatch(/colores? (fuertes?|saturados?|vivos?)/);
    }
  });
});
