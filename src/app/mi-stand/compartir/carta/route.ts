import { NextResponse, type NextRequest } from "next/server";

import {
  datosDeLaCarta,
  excluidasDeLaDireccion,
} from "@/lib/carta-del-feriante";
import { pdfDeLaCarta } from "@/lib/carta-pdf";
import { esCarta } from "@/lib/catalogo";
import { ferianteDeLaSesion } from "@/lib/imagen-del-feriante";

/** react-pdf y pdf-lib necesitan Node: no corren en el borde. */
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * La carta para imprimir del gastronómico de la sesión, en PDF: una hoja A4
 * apaisada por los dos lados, para doblar al medio.
 *
 *   ?sin=<clave>     una sección que no va (se repite, una por sección)
 *   &descargar=1     para bajarla en vez de verla
 *
 * Se arma en cada pedido con lo que hay en la carta del stand: un precio
 * cambiado recién ya sale en la próxima. Si las secciones elegidas no entran
 * en las dos caras de adentro, contesta 409 y la pantalla le avisa.
 */
export async function GET(peticion: NextRequest): Promise<Response> {
  const feriante = await ferianteDeLaSesion();
  if (!feriante || !esCarta(feriante.rubro)) {
    return new NextResponse(null, { status: 404 });
  }

  const parametros = peticion.nextUrl.searchParams;
  const pdf = await pdfDeLaCarta(
    await datosDeLaCarta(feriante, excluidasDeLaDireccion(parametros)),
  );
  if (!pdf) {
    return new NextResponse(
      "Con esas secciones la carta no entra en la hoja. Sacá alguna y probá de nuevo.",
      { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }

  const modo = parametros.get("descargar") === "1" ? "attachment" : "inline";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${modo}; filename="carta-${feriante.slug}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
