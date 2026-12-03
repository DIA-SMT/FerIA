import { EncabezadoPagina } from "@/components/admin/encabezado-pagina";
import { PublicadoPorMigue } from "@/components/admin/publicado-por-migue";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoTildeCirculo } from "@/components/ui/iconos";
import { prisma } from "@/lib/db";
import {
  DIAS_CON_REVISION_POR_PERSONA,
  esProductoNuevo,
  esPropuestaNueva,
  leerDatos,
  sigueALaVista,
} from "@/lib/revision";
import { loQueHayQueMirar } from "@/lib/revision-con-migue";
import { requerirAdmin } from "@/lib/session";

export const metadata = { title: "Publicados por Migue" };

/** Cuántos días para atrás se listan. */
const DIAS = 7;

/** Qué parte del stand toca, para juntar los cambios de un mismo producto. */
function parteDelStand(cambio: {
  vendedorId: string;
  seccion: string;
  productoId: string | null;
  propuestaId: string | null;
}): string {
  return [
    cambio.vendedorId,
    cambio.seccion,
    cambio.productoId ?? "",
    cambio.propuestaId ?? "",
  ].join("|");
}

function tituloDelCambio(cambio: {
  seccion: string;
  datos: unknown;
  producto: { nombre: string } | null;
  propuesta: { titulo: string } | null;
}): string {
  switch (cambio.seccion) {
    case "PORTADA":
      return "Portada";
    case "LOGO":
      return "Logo";
    case "DESCRIPCION":
      return "Descripción";
    case "PRODUCTO": {
      const nuevo = esProductoNuevo(leerDatos("PRODUCTO", cambio.datos));
      const nombre = cambio.producto ? `: ${cambio.producto.nombre}` : "";
      return `${nuevo ? "Producto nuevo" : "Cambios en un producto"}${nombre}`;
    }
    case "SELLO_PROPIO": {
      const nueva = esPropuestaNueva(leerDatos("SELLO_PROPIO", cambio.datos));
      const titulo = cambio.propuesta ? `: ${cambio.propuesta.titulo}` : "";
      return `Modo Feria, ${nueva ? "propuesta nueva" : "cambios en una propuesta"}${titulo}`;
    }
    default:
      return "Cambio";
  }
}

/**
 * Lo que Migue publicó solo (ver `src/lib/revision-con-migue.ts`), del más
 * nuevo al más viejo, para que la Dirección le eche un ojo y baje lo que se
 * le escapó. Cada uno muestra lo que se publicó y lo que dijo Migue; si el
 * feriante ya lo cambió después, se avisa y no hay nada que bajar.
 */
export default async function PaginaPublicadosPorMigue() {
  await requerirAdmin();

  const desde = new Date(Date.now() - DIAS * 24 * 60 * 60 * 1000);
  // Todos los aprobados del período, de Migue o de una persona: hacen falta
  // para saber si después de lo de Migue se aprobó otra versión.
  const aprobados = await prisma.cambioDelStand.findMany({
    where: { estado: "APROBADO", revisadoEn: { gte: desde } },
    orderBy: { revisadoEn: "desc" },
    select: {
      id: true,
      vendedorId: true,
      seccion: true,
      productoId: true,
      propuestaId: true,
      datos: true,
      revisadoEn: true,
      aprobadoPorMigue: true,
      motivoMigue: true,
      vendedor: {
        select: {
          slug: true,
          emprendimiento: true,
          logo: true,
          imagenPortada: true,
          descripcion: true,
        },
      },
      producto: {
        select: {
          publicado: true,
          tipo: true,
          nombre: true,
          descripcion: true,
          imagenes: true,
          variantes: true,
        },
      },
      propuesta: {
        select: {
          publicada: true,
          modalidad: true,
          titulo: true,
          descripcion: true,
          imagen: true,
          minimo: true,
          capacidad: true,
          anticipacion: true,
        },
      },
    },
  });

  // Vienen del más nuevo al más viejo: el primero de cada parte es el último.
  const ultimoDeCadaParte = new Map<string, string>();
  for (const cambio of aprobados) {
    const parte = parteDelStand(cambio);
    if (!ultimoDeCadaParte.has(parte)) ultimoDeCadaParte.set(parte, cambio.id);
  }

  const deMigue = aprobados
    .filter((cambio) => cambio.aprobadoPorMigue)
    .map((cambio) => {
      const hayUnoPosterior =
        ultimoDeCadaParte.get(parteDelStand(cambio)) !== cambio.id;
      return {
        ...cambio,
        titulo: tituloDelCambio(cambio),
        contenido: loQueHayQueMirar(cambio),
        aLaVista: sigueALaVista(cambio, hayUnoPosterior),
      };
    });

  return (
    <>
      <EncabezadoPagina
        titulo="Publicados por Migue"
        migas={[
          { texto: "Revisiones", href: "/admin/revisiones" },
          { texto: "Publicados por Migue" },
        ]}
        descripcion={`Lo que Migue publicó solo en los últimos ${DIAS} días, porque tenía que ver con el emprendimiento. Si algo no tenía que salir, bajalo: deja de verse, el feriante ve el motivo y, por ${DIAS_CON_REVISION_POR_PERSONA} días, lo suyo lo aprueba una persona.`}
      />

      {deMigue.length === 0 ? (
        <EstadoVacio
          icono={IconoTildeCirculo}
          titulo="Migue no publicó nada en estos días"
          descripcion="Cuando un feriante mande algo que tenga que ver con su emprendimiento, Migue lo publica y aparece acá."
        />
      ) : (
        <ul className="space-y-4">
          {deMigue.map((cambio) => (
            <li key={cambio.id}>
              <PublicadoPorMigue cambio={cambio} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
