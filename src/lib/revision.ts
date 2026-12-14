import type {
  CambioDelStand,
  ModalidadSelloPropio,
  Prisma,
  Rubro,
  SeccionDelStand,
  TipoDeOferta,
} from "@prisma/client";

import { prisma } from "@/lib/db";
import { pedirRevisionDeMigue } from "@/lib/revision-con-migue";
import { generarSlugUnico } from "@/lib/slug";
import { almacenamiento } from "@/lib/storage";
import type { TipoDeCambio } from "@/lib/tipos-de-cambio";
import {
  variantesDelCambio,
  type VarianteDelProducto,
} from "@/lib/variantes-del-producto";

/*
  Revisión de los cambios del stand.

  Todo lo que el feriante cambia en su stand se revisa antes de publicarse: la
  portada, el logo, el nombre y el rubro, la descripción, el contacto y cada
  producto. Mientras tanto el vecino ve la última versión aprobada y el
  feriante ve la suya con el cartel «En revisión».

  Primero lo mira Migue (`revision-con-migue.ts`, pedido del 2/12/2026): lo
  que tiene que ver con el emprendimiento lo aprueba él, y la Dirección lo ve
  en «Publicados por Migue», donde lo puede bajar (`bajarCambio`). Lo demás
  espera a una persona, con lo que Migue vio.

  Lo propuesto vive en `CambioDelStand.datos` y recién al aprobarse se copia a
  `Vendedor` o a `Producto`. Un producto nuevo es la excepción: nace como fila
  de `Producto` con `publicado = false`, y aprobarlo es prenderle esa marca.
  Las propuestas de «Modo Feria» (`PropuestaSelloPropio`, sección
  `SELLO_PROPIO`) funcionan igual que los productos: la nueva nace con
  `publicada = false`, y los cambios a una publicada esperan en `datos`.

  Dos cosas no pasan por acá, a propósito: marcar un producto sin stock y
  eliminarlo. Sólo sacan algo de la vista, no publican nada nuevo.

  Las fotos son la parte delicada. Una foto propuesta ya está subida, pero no
  se ve; una publicada se ve aunque haya una propuesta que la saque. Así que:
    · al aprobar, se borran las publicadas que la propuesta dejó afuera;
    · al rechazar o descartar, se borran las propuestas que no están publicadas;
    · al reemplazar una propuesta por otra, se borran las de la vieja que la
      nueva ya no usa (y que tampoco están publicadas).
*/

export interface DatosContacto {
  whatsapp: string;
  telefono: string | null;
  email: string | null;
  instagram: string | null;
  facebook: string | null;
  sitioWeb: string | null;
  direccion: string | null;
}

/** Lo que el feriante propone para un producto que ya está publicado. */
export interface DatosProducto {
  /**
   * Opcional porque los cambios guardados antes de que existiera no lo
   * tienen: al aprobar uno de esos, el tipo queda como estaba.
   */
  tipo?: TipoDeOferta;
  nombre: string;
  descripcion: string | null;
  imagenes: string[];
  /**
   * Sólo en los cambios guardados antes del 30/11/2026: desde entonces el
   * precio se aplica en el momento, como la cantidad (ver
   * `actualizarProducto`).
   */
  precio?: number | null;
  stock: number | null;
  destacado: boolean;
  /**
   * Lo que el vecino elige (ver `src/lib/variantes-del-producto.ts`). Se lee
   * con `variantesDelCambio`: opcional por lo mismo que `tipo`, y los cambios
   * guardados entre el 2 y el 3/12/2026 traen en su lugar `opciones`, la
   * lista suelta de antes.
   */
  variantes?: VarianteDelProducto[];
  /** La lista suelta de antes del 3/12/2026; ver `variantes`. */
  opciones?: string[];
}

/** Lo que el feriante propone para una propuesta de «Modo Feria» publicada. */
export interface DatosPropuesta {
  modalidad: ModalidadSelloPropio;
  titulo: string;
  descripcion: string;
  imagen: string | null;
  precio: number | null;
  precioUnidad: string | null;
  minimo: string | null;
  capacidad: string | null;
  anticipacion: string | null;
}

/** La forma de `CambioDelStand.datos` según la sección. */
export interface DatosPorSeccion {
  PORTADA: { imagenPortada: string };
  LOGO: { logo: string };
  IDENTIDAD: { emprendimiento: string; rubro: Rubro };
  DESCRIPCION: { descripcion: string | null };
  CONTACTO: DatosContacto;
  /** `nuevo`: el alta de un producto, cuyos datos están en su propia fila. */
  PRODUCTO: { nuevo: true } | DatosProducto;
  /** `nueva`: el alta de una propuesta, igual que un producto nuevo. */
  SELLO_PROPIO: { nueva: true } | DatosPropuesta;
}

export function leerDatos<S extends SeccionDelStand>(
  _seccion: S,
  datos: unknown,
): DatosPorSeccion[S] {
  return datos as unknown as DatosPorSeccion[S];
}

export function esProductoNuevo(
  datos: DatosPorSeccion["PRODUCTO"],
): datos is { nuevo: true } {
  return "nuevo" in datos;
}

export function esPropuestaNueva(
  datos: DatosPorSeccion["SELLO_PROPIO"],
): datos is { nueva: true } {
  return "nueva" in datos;
}

/** Las fotos que nombra un cambio. */
export function imagenesDelCambio(
  seccion: SeccionDelStand,
  datos: unknown,
): string[] {
  if (seccion === "PORTADA") return [leerDatos("PORTADA", datos).imagenPortada];
  if (seccion === "LOGO") return [leerDatos("LOGO", datos).logo];
  if (seccion === "PRODUCTO") {
    const producto = leerDatos("PRODUCTO", datos);
    return esProductoNuevo(producto) ? [] : producto.imagenes;
  }
  if (seccion === "SELLO_PROPIO") {
    const propuesta = leerDatos("SELLO_PROPIO", datos);
    return esPropuestaNueva(propuesta) || !propuesta.imagen
      ? []
      : [propuesta.imagen];
  }
  return [];
}

async function borrar(rutas: string[], salvo: Iterable<string> = []) {
  const quedan = new Set(salvo);
  await Promise.all(
    rutas
      .filter((ruta) => ruta && !quedan.has(ruta))
      .map((ruta) => almacenamiento.eliminar(ruta)),
  );
}

function mismasFotos(antes: string[], despues: string[]): boolean {
  return (
    antes.length === despues.length &&
    antes.every((ruta, i) => ruta === despues[i])
  );
}

/** Las fotos publicadas que un cambio de esta sección podría estar usando. */
async function imagenesPublicadas(
  cambio: Pick<
    CambioDelStand,
    "seccion" | "vendedorId" | "productoId" | "propuestaId"
  >,
): Promise<string[]> {
  if (cambio.seccion === "SELLO_PROPIO" && cambio.propuestaId) {
    const propuesta = await prisma.propuestaSelloPropio.findUnique({
      where: { id: cambio.propuestaId },
      select: { imagen: true },
    });
    return propuesta?.imagen ? [propuesta.imagen] : [];
  }
  if (cambio.seccion === "PRODUCTO" && cambio.productoId) {
    const producto = await prisma.producto.findUnique({
      where: { id: cambio.productoId },
      select: { imagenes: true },
    });
    return producto?.imagenes ?? [];
  }
  if (cambio.seccion === "PORTADA" || cambio.seccion === "LOGO") {
    const vendedor = await prisma.vendedor.findUnique({
      where: { id: cambio.vendedorId },
      select: { imagenPortada: true, logo: true },
    });
    return [vendedor?.imagenPortada, vendedor?.logo].filter(
      (ruta): ruta is string => Boolean(ruta),
    );
  }
  return [];
}

// ---------------------------------------------------------------------------
// Tipos de cambio, para filtrar la bandeja de la administración
// ---------------------------------------------------------------------------

export function tipoDelCambio(
  seccion: SeccionDelStand,
  datos: unknown,
): TipoDeCambio {
  switch (seccion) {
    case "PORTADA":
      return "portada";
    case "LOGO":
      return "logo";
    case "IDENTIDAD":
      return "identidad";
    case "DESCRIPCION":
      return "descripcion";
    case "CONTACTO":
      return "contacto";
    case "PRODUCTO":
      return esProductoNuevo(leerDatos("PRODUCTO", datos))
        ? "producto-nuevo"
        : "producto";
    case "SELLO_PROPIO":
      return esPropuestaNueva(leerDatos("SELLO_PROPIO", datos))
        ? "propuesta-nueva"
        : "propuesta";
  }
}

// ---------------------------------------------------------------------------
// Del lado del feriante
// ---------------------------------------------------------------------------

/**
 * Deja un cambio esperando revisión. Si esa parte ya tenía uno pendiente o
 * rechazado, lo reemplaza: hay a lo sumo uno por sección (y por producto).
 */
export async function proponerCambio<S extends SeccionDelStand>({
  vendedorId,
  seccion,
  productoId = null,
  propuestaId = null,
  datos,
}: {
  vendedorId: string;
  seccion: S;
  productoId?: string | null;
  propuestaId?: string | null;
  datos: DatosPorSeccion[S];
}): Promise<void> {
  const json = datos as unknown as Prisma.InputJsonValue;
  const anterior = await prisma.cambioDelStand.findFirst({
    where: {
      vendedorId,
      seccion,
      productoId,
      propuestaId,
      estado: { in: ["PENDIENTE", "RECHAZADO"] },
    },
    orderBy: { creadoEn: "desc" },
  });

  if (!anterior) {
    const nuevo = await prisma.cambioDelStand.create({
      data: { vendedorId, seccion, productoId, propuestaId, datos: json },
    });
    pedirRevisionDeMigue(nuevo.id);
    return;
  }

  // Es otra versión: lo que Migue dijo de la anterior ya no vale.
  await prisma.cambioDelStand.update({
    where: { id: anterior.id },
    data: {
      datos: json,
      estado: "PENDIENTE",
      motivoRechazo: null,
      revisadoEn: null,
      revisadoPorId: null,
      veredictoMigue: null,
      motivoMigue: null,
      revisadoPorMigueEn: null,
      aprobadoPorMigue: false,
    },
  });

  // Las fotos de la propuesta vieja que la nueva ya no usa, y que tampoco
  // están publicadas, no las va a ver nadie nunca.
  await borrar(imagenesDelCambio(seccion, anterior.datos), [
    ...imagenesDelCambio(seccion, json),
    ...(await imagenesPublicadas(anterior)),
  ]);
  pedirRevisionDeMigue(anterior.id);
}

/**
 * El feriante retira un cambio pendiente, o da por visto uno rechazado. Un
 * producto nuevo no se descarta: se elimina, que es lo mismo y más claro.
 */
export async function descartarCambio(
  cambioId: string,
  vendedorId: string,
): Promise<boolean> {
  const cambio = await prisma.cambioDelStand.findUnique({
    where: { id: cambioId },
  });
  if (
    !cambio ||
    cambio.vendedorId !== vendedorId ||
    cambio.estado === "APROBADO"
  ) {
    return false;
  }
  if (
    cambio.seccion === "PRODUCTO" &&
    esProductoNuevo(leerDatos("PRODUCTO", cambio.datos))
  ) {
    return false;
  }
  // Lo mismo con una propuesta nueva: descartarla es eliminarla.
  if (
    cambio.seccion === "SELLO_PROPIO" &&
    esPropuestaNueva(leerDatos("SELLO_PROPIO", cambio.datos))
  ) {
    return false;
  }

  await prisma.cambioDelStand.delete({ where: { id: cambio.id } });
  await borrar(
    imagenesDelCambio(cambio.seccion, cambio.datos),
    await imagenesPublicadas(cambio),
  );
  return true;
}

// ---------------------------------------------------------------------------
// Del lado de la administración
// ---------------------------------------------------------------------------

export type ResultadoRevision =
  { ok: true; slugs: string[] } | { ok: false; mensaje: string };

/**
 * Prisma no encontró la fila que tenía que actualizar (P2025): con las
 * condiciones de `where`, alguien la cambió antes.
 */
function noEncontrada(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2025"
  );
}

/**
 * Aprueba un cambio: lo copia a lo publicado y lo marca como aprobado. Devuelve
 * las direcciones de stand que hay que refrescar (dos si cambió el nombre).
 *
 * Lo aprueba una persona (`revisadoPorId`) o Migue (`porMigue`, sin persona).
 * Migue pasa `version`, el `actualizadoEn` de lo que miró: si el feriante lo
 * cambió mientras tanto, no se aprueba nada y se vuelve a mirar.
 */
export async function aprobarCambio(
  cambioId: string,
  revisadoPorId: string | null,
  { porMigue = false, version }: { porMigue?: boolean; version?: Date } = {},
): Promise<ResultadoRevision> {
  const cambio = await prisma.cambioDelStand.findUnique({
    where: { id: cambioId },
    include: { vendedor: true, producto: true, propuesta: true },
  });
  if (!cambio || cambio.estado !== "PENDIENTE") {
    return { ok: false, mensaje: "Ese cambio ya fue revisado o no existe." };
  }

  // Con la condición de que siga pendiente (y en la versión que se miró), dos
  // aprobaciones a la vez no se pisan: la segunda no encuentra la fila.
  const marca = prisma.cambioDelStand.update({
    where: {
      id: cambio.id,
      estado: "PENDIENTE",
      ...(version ? { actualizadoEn: version } : {}),
    },
    data: {
      estado: "APROBADO",
      revisadoEn: new Date(),
      revisadoPorId,
      motivoRechazo: null,
      aprobadoPorMigue: porMigue,
    },
  });

  try {
    return await aplicar(cambio, marca);
  } catch (error) {
    if (noEncontrada(error)) {
      return {
        ok: false,
        mensaje: "Ese cambio cambió mientras se revisaba. Volvé a mirarlo.",
      };
    }
    throw error;
  }
}

/** Copia el cambio a lo publicado, en la misma transacción que la marca. */
async function aplicar(
  cambio: CambioDelStand & {
    vendedor: Prisma.VendedorGetPayload<object>;
    producto: Prisma.ProductoGetPayload<object> | null;
    propuesta: Prisma.PropuestaSelloPropioGetPayload<object> | null;
  },
  marca: Prisma.PrismaPromise<unknown>,
): Promise<ResultadoRevision> {
  const vendedor = cambio.vendedor;
  let aBorrar: string[] = [];
  let slug = vendedor.slug;

  switch (cambio.seccion) {
    case "PORTADA": {
      const { imagenPortada } = leerDatos("PORTADA", cambio.datos);
      await prisma.$transaction([
        prisma.vendedor.update({
          where: { id: vendedor.id },
          data: { imagenPortada },
        }),
        marca,
      ]);
      if (vendedor.imagenPortada && vendedor.imagenPortada !== imagenPortada) {
        aBorrar = [vendedor.imagenPortada];
      }
      break;
    }
    case "LOGO": {
      const { logo } = leerDatos("LOGO", cambio.datos);
      await prisma.$transaction([
        prisma.vendedor.update({ where: { id: vendedor.id }, data: { logo } }),
        marca,
      ]);
      if (vendedor.logo && vendedor.logo !== logo) aBorrar = [vendedor.logo];
      break;
    }
    case "IDENTIDAD": {
      const { emprendimiento, rubro } = leerDatos("IDENTIDAD", cambio.datos);
      // El slug acompaña al nombre del emprendimiento: es la URL pública.
      if (emprendimiento !== vendedor.emprendimiento) {
        slug = await generarSlugUnico(
          emprendimiento,
          async (candidato) =>
            (await prisma.vendedor.count({
              where: { slug: candidato, id: { not: vendedor.id } },
            })) > 0,
        );
      }
      await prisma.$transaction([
        prisma.vendedor.update({
          where: { id: vendedor.id },
          data: { emprendimiento, rubro, slug },
        }),
        marca,
      ]);
      break;
    }
    case "DESCRIPCION": {
      const { descripcion } = leerDatos("DESCRIPCION", cambio.datos);
      await prisma.$transaction([
        prisma.vendedor.update({
          where: { id: vendedor.id },
          data: { descripcion },
        }),
        marca,
      ]);
      break;
    }
    case "CONTACTO": {
      const contacto = leerDatos("CONTACTO", cambio.datos);
      await prisma.$transaction([
        prisma.vendedor.update({
          where: { id: vendedor.id },
          data: contacto,
        }),
        marca,
      ]);
      break;
    }
    case "PRODUCTO": {
      const producto = cambio.producto;
      if (!producto) {
        return { ok: false, mensaje: "Ese producto ya no existe." };
      }
      const datos = leerDatos("PRODUCTO", cambio.datos);
      if (esProductoNuevo(datos)) {
        await prisma.$transaction([
          prisma.producto.update({
            where: { id: producto.id },
            // Migue vuelve a mirar las fotos (`fotos-con-texto.ts`).
            data: { publicado: true, fotosMiradasEn: null },
          }),
          marca,
        ]);
      } else {
        // La cantidad y el precio no se toman de la propuesta: se aplican en
        // el momento en que el feriante los cambia, y los de la propuesta
        // pueden estar viejos.
        const {
          stock: _cantidad,
          precio: _precio,
          variantes: _variantes,
          opciones: _lista,
          ...contenido
        } = datos;
        const variantes = variantesDelCambio(datos);
        await prisma.$transaction([
          prisma.producto.update({
            where: { id: producto.id },
            data: {
              ...contenido,
              ...(variantes === undefined ? {} : { variantes }),
              publicado: true,
              // Si cambiaron las fotos, Migue las vuelve a mirar.
              ...(mismasFotos(producto.imagenes, datos.imagenes)
                ? {}
                : { fotosMiradasEn: null }),
            },
          }),
          marca,
        ]);
        aBorrar = producto.imagenes.filter(
          (ruta) => !datos.imagenes.includes(ruta),
        );
      }
      break;
    }
    case "SELLO_PROPIO": {
      const propuesta = cambio.propuesta;
      if (!propuesta) {
        return { ok: false, mensaje: "Esa propuesta ya no existe." };
      }
      const datos = leerDatos("SELLO_PROPIO", cambio.datos);
      await prisma.$transaction([
        prisma.propuestaSelloPropio.update({
          where: { id: propuesta.id },
          data: esPropuestaNueva(datos)
            ? { publicada: true }
            : { ...datos, publicada: true },
        }),
        marca,
      ]);
      if (
        !esPropuestaNueva(datos) &&
        propuesta.imagen &&
        propuesta.imagen !== datos.imagen
      ) {
        aBorrar = [propuesta.imagen];
      }
      break;
    }
  }

  await borrar(aBorrar);
  return { ok: true, slugs: [...new Set([vendedor.slug, slug])] };
}

/**
 * Rechaza un cambio. Lo publicado queda como estaba, y el feriante ve el motivo
 * para corregirlo. Las fotos propuestas se borran, salvo las de un producto
 * nuevo: esas son las del producto, que sigue ahí para que lo arregle.
 */
export async function rechazarCambio(
  cambioId: string,
  revisadoPorId: string,
  motivoRechazo: string,
): Promise<ResultadoRevision> {
  const cambio = await prisma.cambioDelStand.findUnique({
    where: { id: cambioId },
    include: { vendedor: { select: { slug: true } } },
  });
  if (!cambio || cambio.estado !== "PENDIENTE") {
    return { ok: false, mensaje: "Ese cambio ya fue revisado o no existe." };
  }

  await prisma.cambioDelStand.update({
    where: { id: cambio.id },
    data: {
      estado: "RECHAZADO",
      motivoRechazo,
      revisadoEn: new Date(),
      revisadoPorId,
    },
  });

  await borrar(
    imagenesDelCambio(cambio.seccion, cambio.datos),
    await imagenesPublicadas(cambio),
  );
  return { ok: true, slugs: [cambio.vendedor.slug] };
}

/** Lo que hace falta de lo publicado para saber si un cambio sigue a la vista. */
export interface CambioConLoPublicado {
  seccion: SeccionDelStand;
  datos: unknown;
  vendedor: {
    imagenPortada: string | null;
    logo: string | null;
    descripcion: string | null;
  };
  producto: { publicado: boolean } | null;
  propuesta: { publicada: boolean } | null;
}

/**
 * Si lo que aprobó este cambio es lo que se ve hoy. `hayUnoPosterior`: se
 * aprobó otro cambio del mismo producto o propuesta después de este, así que
 * lo que se ve ya es ese.
 */
export function sigueALaVista(
  cambio: CambioConLoPublicado,
  hayUnoPosterior: boolean,
): boolean {
  switch (cambio.seccion) {
    case "PORTADA":
      return (
        cambio.vendedor.imagenPortada ===
        leerDatos("PORTADA", cambio.datos).imagenPortada
      );
    case "LOGO":
      return cambio.vendedor.logo === leerDatos("LOGO", cambio.datos).logo;
    case "DESCRIPCION":
      return (
        cambio.vendedor.descripcion ===
        leerDatos("DESCRIPCION", cambio.datos).descripcion
      );
    case "PRODUCTO":
      return Boolean(cambio.producto?.publicado) && !hayUnoPosterior;
    case "SELLO_PROPIO":
      return Boolean(cambio.propuesta?.publicada) && !hayUnoPosterior;
    default:
      return false;
  }
}

/**
 * Cuántos días lo del feriante pasa por una persona después de que le bajan
 * algo que Migue había publicado.
 */
export const DIAS_CON_REVISION_POR_PERSONA = 30;

/**
 * Baja algo que Migue publicó solo y no tenía que salir.
 *
 * Lo de antes no vuelve —sus fotos se borraron al aprobar—, así que el
 * producto o la propuesta quedan sin publicar, como un alta rechazada que el
 * feriante corrige y vuelve a mandar; la portada, el logo o la descripción
 * quedan vacíos, y la foto bajada se borra. El feriante ve el motivo como el
 * de cualquier rechazo. Y por un tiempo lo suyo lo aprueba una persona aunque
 * Migue lo vea bien (`Vendedor.revisionPorPersonaHasta`): si no, volvería a
 * mandarlo igual y Migue lo volvería a publicar.
 */
export async function bajarCambio(
  cambioId: string,
  revisadoPorId: string,
  motivoRechazo: string,
  ahora = new Date(),
): Promise<ResultadoRevision> {
  const cambio = await prisma.cambioDelStand.findUnique({
    where: { id: cambioId },
    include: { vendedor: true, producto: true, propuesta: true },
  });
  if (!cambio || cambio.estado !== "APROBADO" || !cambio.aprobadoPorMigue) {
    return {
      ok: false,
      mensaje: "Eso ya no está entre lo que publicó Migue.",
    };
  }

  const hayUnoPosterior =
    (cambio.seccion === "PRODUCTO" || cambio.seccion === "SELLO_PROPIO") &&
    (await prisma.cambioDelStand.count({
      where: {
        seccion: cambio.seccion,
        productoId: cambio.productoId,
        propuestaId: cambio.propuestaId,
        estado: "APROBADO",
        revisadoEn: { gt: cambio.revisadoEn ?? ahora },
      },
    })) > 0;
  if (!sigueALaVista(cambio, hayUnoPosterior)) {
    return {
      ok: false,
      mensaje: "Eso ya no se ve: el feriante lo cambió después.",
    };
  }

  const vendedor = cambio.vendedor;
  const delVendedor: Prisma.VendedorUpdateInput = {
    revisionPorPersonaHasta: new Date(
      ahora.getTime() + DIAS_CON_REVISION_POR_PERSONA * 24 * 60 * 60 * 1000,
    ),
  };
  const operaciones: Prisma.PrismaPromise<unknown>[] = [];
  // Un producto o una propuesta bajados quedan como un alta: sin publicar,
  // con lo que tienen en su fila, para que el feriante lo corrija ahí.
  let datos: Prisma.InputJsonValue | undefined;
  let aBorrar: string[] = [];

  switch (cambio.seccion) {
    case "PORTADA":
      delVendedor.imagenPortada = null;
      aBorrar = [vendedor.imagenPortada ?? ""];
      break;
    case "LOGO":
      delVendedor.logo = null;
      aBorrar = [vendedor.logo ?? ""];
      break;
    case "DESCRIPCION":
      delVendedor.descripcion = null;
      break;
    case "PRODUCTO":
      operaciones.push(
        prisma.producto.update({
          where: { id: cambio.productoId ?? "" },
          data: { publicado: false },
        }),
      );
      datos = { nuevo: true };
      break;
    case "SELLO_PROPIO":
      operaciones.push(
        prisma.propuestaSelloPropio.update({
          where: { id: cambio.propuestaId ?? "" },
          data: { publicada: false },
        }),
      );
      datos = { nueva: true };
      break;
    default:
      return { ok: false, mensaje: "Eso no lo publica Migue." };
  }

  try {
    await prisma.$transaction([
      prisma.cambioDelStand.update({
        where: { id: cambio.id, estado: "APROBADO" },
        data: {
          estado: "RECHAZADO",
          motivoRechazo,
          revisadoEn: ahora,
          revisadoPorId,
          ...(datos ? { datos } : {}),
        },
      }),
      prisma.vendedor.update({ where: { id: vendedor.id }, data: delVendedor }),
      ...operaciones,
    ]);
  } catch (error) {
    if (noEncontrada(error)) {
      return { ok: false, mensaje: "Eso ya lo bajó otra persona." };
    }
    throw error;
  }

  await borrar(aBorrar);
  return { ok: true, slugs: [vendedor.slug] };
}

// ---------------------------------------------------------------------------
// Lo que ve el feriante en «Mi stand»
// ---------------------------------------------------------------------------

export interface EstadoDeRevision {
  id: string;
  estado: "PENDIENTE" | "RECHAZADO";
  motivo: string | null;
}

type CambioAbierto = Pick<
  CambioDelStand,
  | "id"
  | "seccion"
  | "productoId"
  | "propuestaId"
  | "datos"
  | "estado"
  | "motivoRechazo"
>;

/** Las secciones que se aplican sobre la ficha del feriante. */
type SeccionDeLaFicha = Exclude<SeccionDelStand, "PRODUCTO" | "SELLO_PROPIO">;

function estadoDe(cambio: CambioAbierto): EstadoDeRevision {
  return {
    id: cambio.id,
    estado: cambio.estado === "RECHAZADO" ? "RECHAZADO" : "PENDIENTE",
    motivo: cambio.motivoRechazo,
  };
}

/**
 * El stand como lo ve su dueño: lo publicado con sus cambios pendientes
 * encima, y el estado de revisión de cada parte. Lo rechazado no se aplica:
 * se muestra lo publicado y, al lado, el motivo.
 */
export function standDelDueno<
  V extends {
    imagenPortada: string | null;
    logo: string | null;
    emprendimiento: string;
    rubro: Rubro;
    descripcion: string | null;
  } & DatosContacto,
>(vendedor: V, cambios: CambioAbierto[]) {
  const visto = { ...vendedor };
  const estados: Partial<Record<SeccionDeLaFicha, EstadoDeRevision>> = {};

  for (const cambio of cambios) {
    if (cambio.seccion === "PRODUCTO" || cambio.seccion === "SELLO_PROPIO") {
      continue;
    }
    estados[cambio.seccion] = estadoDe(cambio);
    if (cambio.estado !== "PENDIENTE") continue;
    Object.assign(visto, leerDatos(cambio.seccion, cambio.datos));
  }

  return { vendedor: visto, estados };
}

/**
 * Lo mismo, para una propuesta de «Modo Feria»: la que ve su dueño es la
 * propuesta con el cambio pendiente encima.
 */
export function propuestaDelDueno<P extends { id: string } & DatosPropuesta>(
  propuesta: P,
  cambios: CambioAbierto[],
) {
  const cambio = cambios.find(
    (c) => c.seccion === "SELLO_PROPIO" && c.propuestaId === propuesta.id,
  );
  if (!cambio) return { propuesta, revision: null, nueva: false };

  const datos = leerDatos("SELLO_PROPIO", cambio.datos);
  const nueva = esPropuestaNueva(datos);
  const vista =
    cambio.estado === "PENDIENTE" && !nueva
      ? { ...propuesta, ...datos }
      : propuesta;
  return { propuesta: vista, revision: estadoDe(cambio), nueva };
}

/**
 * Lo mismo, para un producto. Las variantes, si hacen falta, llegan ya
 * leídas (`leerVariantes`): en la base son JSON.
 */
export function productoDelDueno<
  P extends { id: string; publicado: boolean } & Omit<
    DatosProducto,
    "precio" | "variantes" | "opciones"
  > & {
      precio: unknown;
      variantes?: VarianteDelProducto[];
    },
>(producto: P, cambios: CambioAbierto[]) {
  const cambio = cambios.find(
    (c) => c.seccion === "PRODUCTO" && c.productoId === producto.id,
  );
  if (!cambio) return { producto, revision: null, nuevo: false };

  const datos = leerDatos("PRODUCTO", cambio.datos);
  const nuevo = esProductoNuevo(datos);
  if (cambio.estado !== "PENDIENTE" || nuevo) {
    return { producto, revision: estadoDe(cambio), nuevo };
  }
  const { variantes: _variantes, opciones: _lista, ...resto } = datos;
  const visto = {
    ...producto,
    ...resto,
    variantes: variantesDelCambio(datos) ?? producto.variantes,
  };
  return { producto: visto, revision: estadoDe(cambio), nuevo };
}

/** Los cambios abiertos de un feriante: pendientes y rechazados sin ver. */
export function cambiosAbiertos(vendedorId: string) {
  return prisma.cambioDelStand.findMany({
    where: { vendedorId, estado: { in: ["PENDIENTE", "RECHAZADO"] } },
    select: {
      id: true,
      seccion: true,
      productoId: true,
      propuestaId: true,
      datos: true,
      estado: true,
      motivoRechazo: true,
    },
  });
}

// ---------------------------------------------------------------------------
// Baja por fotos con texto (pedido del 14/12/2026, `fotos-con-texto.ts`)
// ---------------------------------------------------------------------------

/**
 * Da de baja un producto publicado porque venció el plazo para cambiar una
 * foto con texto encima. Queda como un alta rechazada, igual que cuando la
 * Dirección baja algo que publicó Migue (`bajarCambio`): sin publicar, con el
 * motivo a la vista del feriante, para que cambie la foto y lo vuelva a mandar.
 *
 * Si el feriante ya mandó un cambio y está esperando revisión, no se baja: lo
 * que mandó se mira primero. Devuelve el slug del stand para refrescarlo, o
 * `null` si no hizo nada.
 */
export async function bajarProductoPorFoto(
  productoId: string,
  motivoRechazo: string,
): Promise<string | null> {
  const producto = await prisma.producto.findUnique({
    where: { id: productoId },
    select: {
      id: true,
      publicado: true,
      imagenes: true,
      vendedorId: true,
      vendedor: { select: { slug: true } },
    },
  });
  if (!producto?.publicado) return null;

  const abierto = await prisma.cambioDelStand.findFirst({
    where: {
      productoId,
      seccion: "PRODUCTO",
      estado: { in: ["PENDIENTE", "RECHAZADO"] },
    },
    orderBy: { creadoEn: "desc" },
  });
  if (abierto?.estado === "PENDIENTE") return null;

  const datos = { nuevo: true } as Prisma.InputJsonValue;
  const ahora = new Date();
  await prisma.$transaction([
    prisma.producto.update({
      where: { id: producto.id, publicado: true },
      data: { publicado: false, bajaPorFoto: true, avisoFotoHasta: null },
    }),
    abierto
      ? prisma.cambioDelStand.update({
          where: { id: abierto.id },
          data: {
            datos,
            motivoRechazo,
            revisadoEn: ahora,
            revisadoPorId: null,
            aprobadoPorMigue: false,
          },
        })
      : prisma.cambioDelStand.create({
          data: {
            vendedorId: producto.vendedorId,
            seccion: "PRODUCTO",
            productoId: producto.id,
            datos,
            estado: "RECHAZADO",
            motivoRechazo,
            revisadoEn: ahora,
          },
        }),
  ]);

  // Las fotos que proponía el cambio rechazado viejo y no están publicadas
  // ya no las va a usar nadie.
  if (abierto) {
    await borrar(
      imagenesDelCambio("PRODUCTO", abierto.datos),
      producto.imagenes,
    );
  }
  return producto.vendedor.slug;
}
