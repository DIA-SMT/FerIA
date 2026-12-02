import { NextResponse, type NextRequest } from "next/server";

import { datosDeLaCarta } from "@/lib/carta-del-feriante";
import { pdfDeLaCarta } from "@/lib/carta-pdf";
import { esCarta } from "@/lib/catalogo";
import { ferianteDeLaSesion } from "@/lib/imagen-del-feriante";

/** react-pdf y pdf-lib necesitan Node: no corren en el borde. */
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * La carta para imprimir del gastronómico de la sesión, en PDF: una hoja A4
 * apaisada por los dos lados, para doblar al medio. Con `?descargar=1`, para
 * bajarla en vez de verla.
 *
 * Sale como la armó el feriante (lo guarda la pantalla al cambiar algo), con
 * los nombres y los precios de ahora: un precio cambiado recién ya sale en la
 * próxima. Si no entra en las dos caras de adentro, contesta 409 y la
 * pantalla le avisa.
 */
export async function GET(peticion: NextRequest): Promise<Response> {
  const feriante = await ferianteDeLaSesion();
  if (!feriante || !esCarta(feriante.rubro)) {
    return new NextResponse(null, { status: 404 });
  }

  const datos = await datosDeLaCarta(feriante);
  const pdf = datos.secciones.length > 0 ? await pdfDeLaCarta(datos) : null;
  if (!pdf) {
    return new NextResponse(
      datos.secciones.length === 0
        ? "Tu carta no tiene platos. Poné alguno y probá de nuevo."
        : "Así la carta no entra en la hoja. Sacá algún plato y probá de nuevo.",
      { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }

  const modo =
    peticion.nextUrl.searchParams.get("descargar") === "1"
      ? "attachment"
      : "inline";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${modo}; filename="carta-${feriante.slug}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
