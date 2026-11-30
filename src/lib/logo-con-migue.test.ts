import { describe, expect, it } from "vitest";

/*
  «Crear mi logo con Migue», la parte pura: las iniciales, la validación de
  las respuestas, el pedido al modelo, el tope y qué propuestas se podan.
*/

import {
  cupoDeLogos,
  inicialesDe,
  PERIODO_DE_LOGOS_MS,
  promptDelLogo,
  PROPUESTAS_POR_TANDA,
  propuestasVigentes,
  respuestasDelLogoSchema,
  TANDAS_DE_LOGOS_POR_PERIODO,
  tandasParaPodar,
  VARIANTES_DE_PROPUESTA,
  type RespuestasDelLogo,
} from "@/lib/logo-con-migue";

const UN_DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date("2026-11-30T15:00:00.000Z");
const haceDias = (dias: number) => new Date(AHORA.getTime() - dias * UN_DIA);

const DATOS = { emprendimiento: "Dulces de Tita", rubro: "Gastronomía" };

function respuestas(cambios: Partial<RespuestasDelLogo> = {}): RespuestasDelLogo {
  return respuestasDelLogoSchema.parse({
    representa: "Alfajores caseros con la receta de mi abuela",
    tipografia: "MANUSCRITA",
    simbolo: "NOMBRE",
    forma: "CIRCULAR",
    ...cambios,
  });
}

describe("las iniciales", () => {
  it("saltea los conectores", () => {
    expect(inicialesDe("Dulces de Tita")).toBe("DT");
    expect(inicialesDe("La Casa del Mate")).toBe("CM");
    expect(inicialesDe("Pan y Miel")).toBe("PM");
  });

  it("hasta tres, en mayúscula y con tildes", () => {
    expect(inicialesDe("árbol verde azul rojo")).toBe("ÁVA");
    expect(inicialesDe("  ñoquis   de la nona ")).toBe("ÑN");
  });

  it("si todo son conectores, usa lo que hay", () => {
    expect(inicialesDe("La")).toBe("L");
    expect(inicialesDe("")).toBe("");
  });

  it("no cuenta signos ni emojis", () => {
    expect(inicialesDe("Tejidos «Doña Rosa» 🧶")).toBe("TDR");
  });
});

describe("las respuestas", () => {
  it("completa lo opcional y recorta espacios", () => {
    const listas = respuestas({ representa: "   Hago mates  " });
    expect(listas.representa).toBe("Hago mates");
    expect(listas.sensaciones).toEqual([]);
    expect(listas.colores).toEqual([]);
    expect(listas.coloresLibre).toBe("");
    expect(listas.simboloDetalle).toBe("");
  });

  it("pide que cuente qué hace", () => {
    const resultado = respuestasDelLogoSchema.safeParse({
      representa: " a ",
      tipografia: "MANUSCRITA",
      simbolo: "NOMBRE",
      forma: "LIBRE",
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe(
      "Contanos qué hacés y qué querés transmitir.",
    );
  });

  it("no acepta opciones que no están en la lista, y lo dice en castellano", () => {
    const casos = [
      { tipografia: "COMIC" },
      { simbolo: "MASCOTA" },
      { forma: "TRIANGULAR" },
      { colores: ["Fucsia"] },
      { sensaciones: ["Poder"] },
    ];
    for (const cambio of casos) {
      const resultado = respuestasDelLogoSchema.safeParse({
        representa: "Hago mates",
        tipografia: "MANUSCRITA",
        simbolo: "NOMBRE",
        forma: "LIBRE",
        ...cambio,
      });
      expect(resultado.success).toBe(false);
      expect(resultado.error?.issues[0]?.message).toMatch(/^Elegí/);
    }
  });

  it("hasta tres colores y tres palabras", () => {
    expect(
      respuestasDelLogoSchema.safeParse({
        ...respuestas(),
        colores: ["Rojo", "Verde", "Azul", "Negro"],
      }).success,
    ).toBe(false);
    expect(
      respuestasDelLogoSchema.safeParse({
        ...respuestas(),
        sensaciones: ["Cercanía", "Calidad", "Tradición", "Alegría"],
      }).success,
    ).toBe(false);
  });
});

describe("el pedido al modelo", () => {
  it("empieza por las prohibiciones y pide el nombre exacto", () => {
    const prompt = promptDelLogo(respuestas(), DATOS, 0);
    expect(prompt.startsWith("PROHIBICIONES ABSOLUTAS")).toBe(true);
    expect(prompt).toContain(
      "NO escribas ningún texto que no sea el nombre «Dulces de Tita»",
    );
    expect(prompt).toContain(
      "El nombre «Dulces de Tita» tiene que leerse perfecto: escrito EXACTAMENTE así",
    );
    expect(prompt).toContain("EMPRENDIMIENTO: «Dulces de Tita» (rubro Gastronomía).");
  });

  it("es plano, cuadrado, sobre fondo liso y uno solo", () => {
    const prompt = promptDelLogo(respuestas(), DATOS, 0);
    expect(prompt).toContain("Estilo vectorial plano");
    expect(prompt).toContain("Fondo blanco liso");
    expect(prompt).toContain("una sola imagen cuadrada con un solo logo");
    expect(prompt).toContain("NO muestres el logo aplicado sobre nada");
    expect(prompt).toContain("NO muestres varias versiones");
    expect(prompt).toContain("NO dibujes escudos, sellos oficiales");
  });

  it("lleva lo que contestó: qué representa, letras y forma", () => {
    const prompt = promptDelLogo(
      respuestas({
        sensaciones: ["Cercanía", "Hecho a mano", "Tradición"],
        tipografia: "CON_SERIFA",
        forma: "CUADRADA",
      }),
      DATOS,
      0,
    );
    expect(prompt).toContain(
      "EN SUS PALABRAS: Alfajores caseros con la receta de mi abuela. Quiere transmitir: cercanía, hecho a mano y tradición.",
    );
    // Si ya cerró la frase, no se duplica el punto.
    expect(
      promptDelLogo(respuestas({ representa: "Hago mates. ¡Me encanta!" }), DATOS, 0),
    ).toContain("EN SUS PALABRAS: Hago mates. ¡Me encanta!\n");
    expect(prompt).toContain("LETRAS DEL NOMBRE: clásica con serifa");
    expect(prompt).toContain("FORMA: cuadrada:");
  });

  it("los colores van con nombre y código; si no eligió, los elige el modelo", () => {
    const conColores = promptDelLogo(
      respuestas({ colores: ["Verde", "Dorado"], coloresLibre: "crema" }),
      DATOS,
      0,
    );
    expect(conColores).toContain(
      "COLORES: verde (#3E9B4F) y dorado (#C9A227); además: crema. Usá esos colores",
    );

    const sinColores = promptDelLogo(respuestas(), DATOS, 0);
    expect(sinColores).toContain("COLORES: elegí vos dos o tres colores");
  });

  it("con iniciales, son el único otro texto permitido", () => {
    const prompt = promptDelLogo(respuestas({ simbolo: "INICIALES" }), DATOS, 0);
    expect(prompt).toContain(
      "que no sea el nombre «Dulces de Tita» y las iniciales «DT»",
    );
    expect(prompt).toContain("un monograma con las iniciales «DT» como elemento principal");

    const soloNombre = promptDelLogo(respuestas(), DATOS, 0);
    expect(soloNombre).not.toContain("«DT»");
    expect(soloNombre).toContain("sólo el nombre, sin ícono");
  });

  it("con un dibujo, el que pidió o uno que represente lo que hace", () => {
    expect(
      promptDelLogo(
        respuestas({ simbolo: "ICONO", simboloDetalle: " un alfajor " }),
        DATOS,
        0,
      ),
    ).toContain("ELEMENTO PRINCIPAL: un ícono simple y plano de un alfajor, acompañado del nombre.");
    expect(promptDelLogo(respuestas({ simbolo: "ICONO" }), DATOS, 0)).toContain(
      "de algo que represente lo que hace el emprendimiento",
    );
  });

  it("cada propuesta de la tanda pide un matiz distinto", () => {
    const prompts = Array.from({ length: PROPUESTAS_POR_TANDA }, (_, variante) =>
      promptDelLogo(respuestas(), DATOS, variante),
    );
    expect(new Set(prompts).size).toBe(PROPUESTAS_POR_TANDA);
    prompts.forEach((prompt, variante) => {
      expect(prompt).toContain(`4. ${VARIANTES_DE_PROPUESTA[variante]}`);
    });
    // Fuera de rango, vuelve a empezar en vez de romperse.
    expect(promptDelLogo(respuestas(), DATOS, PROPUESTAS_POR_TANDA)).toBe(prompts[0]);
  });

  it("sin texto de relleno ni el nombre del municipio en el logo", () => {
    const prompt = promptDelLogo(respuestas(), DATOS, 0);
    expect(prompt).toContain("nada de lemas, rubro, fechas, ciudades");
  });
});

describe("el tope de tandas", () => {
  it("sin tandas, tiene todas", () => {
    expect(cupoDeLogos([], AHORA)).toEqual({
      restantes: TANDAS_DE_LOGOS_POR_PERIODO,
      proxima: null,
    });
  });

  it("cuentan las de la última semana", () => {
    expect(cupoDeLogos([haceDias(1), haceDias(6.9)], AHORA).restantes).toBe(1);
    expect(cupoDeLogos([haceDias(7), haceDias(10)], AHORA).restantes).toBe(
      TANDAS_DE_LOGOS_POR_PERIODO,
    );
  });

  it("lleno, la próxima se libera cuando vence la más vieja", () => {
    const cupo = cupoDeLogos([haceDias(1), haceDias(5), haceDias(3)], AHORA);
    expect(cupo.restantes).toBe(0);
    expect(cupo.proxima).toEqual(new Date(haceDias(5).getTime() + PERIODO_DE_LOGOS_MS));
  });

  it("con más de las permitidas, espera a bajar del tope", () => {
    const cupo = cupoDeLogos(
      [haceDias(6), haceDias(5), haceDias(2), haceDias(1)],
      AHORA,
    );
    expect(cupo.restantes).toBe(0);
    // Hace falta que venzan dos: la de hace 6 días y la de hace 5.
    expect(cupo.proxima).toEqual(new Date(haceDias(5).getTime() + PERIODO_DE_LOGOS_MS));
  });

  it("una tanda apenas en el futuro también cuenta (relojes desparejos)", () => {
    const enUnSegundo = new Date(AHORA.getTime() + 1000);
    expect(
      cupoDeLogos([haceDias(1), haceDias(2), enUnSegundo], AHORA).restantes,
    ).toBe(0);
  });
});

describe("las propuestas guardadas", () => {
  const tandas = [
    { id: "vieja", creadoEn: haceDias(8), propuestas: ["p/v1", "p/v2"] },
    { id: "justo", creadoEn: haceDias(7), propuestas: ["p/j1"] },
    { id: "media", creadoEn: haceDias(3), propuestas: ["p/m1", "p/m2"] },
    { id: "nueva", creadoEn: haceDias(0.1), propuestas: ["p/n1", "p/n2", "p/n3"] },
    { id: "vacia", creadoEn: haceDias(9), propuestas: [] },
  ];

  it("se podan las de una semana o más que todavía tienen archivos", () => {
    expect(tandasParaPodar(tandas, AHORA).map((tanda) => tanda.id)).toEqual([
      "vieja",
      "justo",
    ]);
  });

  it("puede elegir las vigentes, de la tanda más nueva a la más vieja", () => {
    expect(propuestasVigentes(tandas, AHORA)).toEqual([
      "p/n1",
      "p/n2",
      "p/n3",
      "p/m1",
      "p/m2",
    ]);
  });

  it("sin tandas, nada", () => {
    expect(tandasParaPodar([], AHORA)).toEqual([]);
    expect(propuestasVigentes([], AHORA)).toEqual([]);
  });
});
