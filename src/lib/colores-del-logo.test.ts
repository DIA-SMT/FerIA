import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { coloresDelLogo } from "@/lib/colores-del-logo";

/** Un logo de prueba: un SVG pasado a PNG. */
function logo(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe("los colores de un logo", () => {
  it("devuelve los colores de la marca, del más usado al menos usado", async () => {
    const colores = await coloresDelLogo(
      await logo(
        `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
          <rect width="200" height="200" fill="#1B5E20"/>
          <rect x="120" y="0" width="80" height="80" fill="#F9A825"/>
        </svg>`,
      ),
    );
    expect(colores).toEqual(["#1B5E20", "#F9A825"]);
  });

  it("no cuenta el fondo transparente ni el blanco", async () => {
    const colores = await coloresDelLogo(
      await logo(
        `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
          <rect x="0" y="0" width="100" height="200" fill="#FFFFFF"/>
          <circle cx="150" cy="100" r="40" fill="#C62828"/>
        </svg>`,
      ),
    );
    expect(colores).toEqual(["#C62828"]);
  });

  it("junta los tonos parecidos en uno", async () => {
    const colores = await coloresDelLogo(
      await logo(
        `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
          <rect width="100" height="200" fill="#C62828"/>
          <rect x="100" width="100" height="200" fill="#B71C1C"/>
        </svg>`,
      ),
    );
    expect(colores).toHaveLength(1);
  });

  it("un logo todo blanco no tiene colores", async () => {
    const colores = await coloresDelLogo(
      await logo(
        `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50" fill="#FFFFFF"/></svg>`,
      ),
    );
    expect(colores).toEqual([]);
  });
});
