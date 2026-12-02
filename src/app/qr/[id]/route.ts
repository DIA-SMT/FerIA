import type { NextRequest } from "next/server";

import { atributosCookie } from "@/lib/cookies";
import { FERIANTES_VISIBLES } from "@/lib/consultas";
import { prisma } from "@/lib/db";
import { origenDelQr } from "@/lib/qr";
import { anotarEscaneo } from "@/lib/qr-del-feriante";
import { redireccionRelativa } from "@/lib/redireccion";
import { esVisitaDeUnaPersona } from "@/lib/visitas";

/**
 * Lo que abre el QR del feriante: lleva a su stand con el nombre de hoy (ver
 * `src/lib/qr.ts`) y anota que alguien entró así.
 *
 *   /qr/<id del feriante>            el cartel o la imagen
 *   /qr/<id del feriante>?de=carta   la carta impresa
 *
 * No cuenta los robots ni las vistas previas de los mensajeros, y la misma
 * persona escaneando de nuevo en unas horas cuenta una sola vez (una cookie
 * que sólo viaja a esta dirección y no dice nada de quién es). Si el stand ya
 * no está, lleva al catálogo de emprendedores en vez de a un error.
 */
export async function GET(
  peticion: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const vendedor =
    id.length <= 40
      ? await prisma.vendedor.findFirst({
          where: { id, ...FERIANTES_VISIBLES },
          select: { id: true, slug: true },
        })
      : null;
  if (!vendedor) return redireccionRelativa("/stands");

  const respuesta = redireccionRelativa(
    `/stands/${encodeURIComponent(vendedor.slug)}`,
  );
  const yaContado = peticion.cookies.has(COOKIE);
  if (!yaContado && esVisitaDeUnaPersona(peticion.headers)) {
    await anotarEscaneo(
      vendedor.id,
      origenDelQr(peticion.nextUrl.searchParams.get("de")),
    );
    respuesta.cookies.set(COOKIE, "1", {
      ...atributosCookie(),
      path: `/qr/${vendedor.id}`,
      maxAge: SEIS_HORAS,
    });
  }
  return respuesta;
}

/** Sin `__Host-`: ese prefijo exige `Path=/`, y ésta va sólo a su QR. */
const COOKIE = "feria_qr";
const SEIS_HORAS = 6 * 60 * 60;
