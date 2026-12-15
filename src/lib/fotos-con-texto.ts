import { createHash } from "node:crypto";

import { after } from "next/server";
import sharp from "sharp";

import { hayIAConfigurada, obtenerClienteIA } from "@/lib/ai";
import { prisma } from "@/lib/db";
import { refrescarLoRevisado } from "@/lib/refrescar-revision";
import {
  fotosParaMirar,
  MODELO_DE_REVISION,
  modoDeRevision,
} from "@/lib/revision-con-migue";
import { bajarProductoPorFoto } from "@/lib/revision";

/*
  Fotos con texto encima (pedido del 14/12/2026).

  Las fotos del catálogo tienen que mostrar el producto solo: los textos van en
  la descripción. Llegaban historias de Instagram con títulos, @usuario y
  emojis, y flyers con precios. Migue hace todo:

  1. Mira las fotos de cada producto publicado que todavía no miró
     (`fotosMiradasEn` en null: los de siempre, los nuevos y los que cambiaron
     de fotos al aprobarse).
  2. Si alguna tiene texto encima, deja el aviso (`avisoFoto`) con un plazo de
     `DIAS_DE_PLAZO` (`avisoFotoHasta`). El feriante lo ve en su panel y en el
     producto. Si cambia la foto y se aprueba, Migue la vuelve a mirar y, si
     está limpia, el aviso se va.
  3. Vencido el plazo, el producto se da de baja (`bajarProductoPorFoto`):
     queda como un alta rechazada con el motivo, y vuelve cuando el feriante
     manda una foto limpia. Si vuelve con la misma, se baja de nuevo sin plazo.

  No hay cron: la ronda se larga sola, a lo sumo cada `CADA_CUANTO`, cuando
  alguien entra al panel o a la administración (`pedirRondaDeFotos`). Va con
  el mismo modelo que la revisión con Migue, a unos 0,1 centavos de dólar por
  foto. Se apaga junto con la revisión con Migue o sin la clave de OpenRouter.
*/

export const DIAS_DE_PLAZO = 7;
/** Cuántas fotos de cada producto mira. La primera es la de la tarjeta. */
const FOTOS_POR_PRODUCTO = 6;
/** Cuántos productos mira por ronda, para no hacer una ronda eterna. */
const PRODUCTOS_POR_RONDA = 40;
const CADA_CUANTO = 30 * 60 * 1000;

export function promptFotosConTexto(nombre: string): string {
  return [
    `Estas son las fotos de un producto del catálogo de las ferias municipales: «${nombre.replace(/[«»<>]/g, "")}».`,
    "Las fotos del catálogo tienen que mostrar el producto solo. Decí si ALGUNA tiene elementos superpuestos a la fotografía, agregados con una aplicación de edición:",
    "- títulos, frases o textos escritos encima de la foto;",
    "- precios, promociones, teléfonos, nombres de usuario (@…) o direcciones de redes;",
    "- emojis, stickers, flechas o recuadros de color con texto;",
    "- una historia de Instagram o un estado de WhatsApp, un flyer, una placa publicitaria o un collage.",
    "NO cuenta:",
    "- el texto impreso o grabado en el producto, su etiqueta, su envase o su caja;",
    "- un cartel o una pizarra que está físicamente en la escena (en el puesto, en la pared);",
    "- una marca de agua chica en una esquina: el logo del emprendimiento o el de la aplicación con que se editó (Photoroom, Dola AI, CapCut, Canva);",
    "- adornos del fondo sin letras (copos de nieve, luces, brillos);",
    "- una imagen que es entera un dibujo o una ilustración, no una fotografía (por ejemplo la etiqueta dibujada de un kit), aunque tenga el nombre del producto o del emprendimiento, siempre que no tenga precios, promociones, teléfonos, @usuario ni redes;",
    "- la insignia municipal (un isotipo azul y celeste en una esquina): la pone el sitio.",
    "Si dudás, contestá que está limpia.",
    "",
    "Respondé sólo con este JSON, sin nada antes ni después:",
    '{"limpia": true o false, "motivo": "una frase corta"}',
    "Con false, el motivo dice qué tiene y en qué foto, para el feriante: «La primera foto tiene el título y el @usuario escritos encima». Con true, «Sin textos encima».",
  ].join("\n");
}

export interface VeredictoFotos {
  limpia: boolean;
  motivo: string;
}

/**
 * Lo que contestó el modelo. Sólo un `false` claro es «tiene texto»:
 * cualquier otra cosa —un JSON roto, nada— cuenta como limpia, porque el
 * error de avisar de más le costaría la baja a un feriante.
 */
export function leerVeredictoFotos(
  bruto: string | null | undefined,
): VeredictoFotos {
  const json = (bruto ?? "").match(/\{[\s\S]*\}/)?.[0];
  try {
    const leido = json ? (JSON.parse(json) as Record<string, unknown>) : {};
    if (leido.limpia === false) {
      const motivo =
        typeof leido.motivo === "string"
          ? leido.motivo.replace(/\s+/g, " ").trim()
          : "";
      return {
        limpia: false,
        motivo: (motivo || "Una foto tiene textos encima").slice(0, 200),
      };
    }
  } catch {
    // Cae a «limpia».
  }
  return { limpia: true, motivo: "Sin textos encima" };
}

/** El texto con el que se da de baja, a la vista del feriante. */
export function motivoDeBaja(aviso: string | null): string {
  return [
    `Dado de baja por la foto${aviso ? `: ${aviso.replace(/\.$/, "")}` : ""}.`,
    "Cambiala por una del producto solo, sin textos encima (los datos van en la descripción) y mandalo de nuevo a revisión.",
  ].join(" ");
}

async function preguntarle(
  nombre: string,
  fotos: string[],
): Promise<VeredictoFotos> {
  const respuesta = await obtenerClienteIA("texto").chat.completions.create({
    model: MODELO_DE_REVISION,
    max_tokens: 300,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: promptFotosConTexto(nombre) },
          ...fotos.map((url) => ({
            type: "image_url" as const,
            image_url: { url },
          })),
        ],
      },
    ],
  });
  return leerVeredictoFotos(respuesta.choices?.[0]?.message?.content);
}

/*
  La misma mirada, al subir la foto (pedido del 15/12/2026). Si tiene textos
  encima, el feriante ve una advertencia y la foto se guarda igual, pero no se
  manda al modelo de imágenes: pedirle que borre textos y marcas de agua es
  lo que probablemente hizo que Google bloqueara la cuenta ese mismo día.

  Se recuerda lo que se vio de cada foto (por su huella) un rato, para que al
  pedir «Mejorar imagen con IA» no haya que preguntar de nuevo.
*/

const VISTAS_MAXIMAS = 500;
const VISTAS_DURAN = 60 * 60 * 1000;
const fotosVistas = new Map<
  string,
  { veredicto: VeredictoFotos; en: number }
>();

function huella(foto: Buffer): string {
  return createHash("sha256").update(foto).digest("hex");
}

/**
 * Mira una foto recién subida. Devuelve `null` si no se pudo mirar (sin IA,
 * con la revisión apagada o si el modelo falla): en ese caso no se frena nada,
 * porque un error nuestro no le tiene que trabar la herramienta al feriante.
 */
export async function mirarFotoSubida(
  foto: Buffer,
  nombre: string,
  ahora = Date.now(),
): Promise<VeredictoFotos | null> {
  if (modoDeRevision() === "apagada" || !hayIAConfigurada()) return null;

  const clave = huella(foto);
  const vista = fotosVistas.get(clave);
  if (vista && ahora - vista.en < VISTAS_DURAN) return vista.veredicto;

  try {
    const jpeg = await sharp(foto)
      .rotate()
      .resize({ width: 512, height: 512, fit: "inside" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 75 })
      .toBuffer();
    const veredicto = await preguntarle(nombre || "Producto", [
      `data:image/jpeg;base64,${jpeg.toString("base64")}`,
    ]);
    if (fotosVistas.size >= VISTAS_MAXIMAS) {
      for (const [k, v] of fotosVistas) {
        if (ahora - v.en >= VISTAS_DURAN) fotosVistas.delete(k);
      }
      if (fotosVistas.size >= VISTAS_MAXIMAS) fotosVistas.clear();
    }
    fotosVistas.set(clave, { veredicto, en: ahora });
    return veredicto;
  } catch (error) {
    console.error("[fotos-con-texto] no se pudo mirar la foto subida", error);
    return null;
  }
}

/**
 * Mira las fotos de un producto y deja o saca el aviso. Devuelve el slug del
 * stand si lo dio de baja (para refrescarlo).
 */
export async function mirarFotosDelProducto(
  productoId: string,
  ahora = new Date(),
): Promise<string | null> {
  const producto = await prisma.producto.findUnique({
    where: { id: productoId },
    select: {
      id: true,
      nombre: true,
      imagenes: true,
      publicado: true,
      avisoFoto: true,
      avisoFotoHasta: true,
      bajaPorFoto: true,
    },
  });
  if (!producto) return null;
  const marcar = (data: Parameters<typeof prisma.producto.update>[0]["data"]) =>
    prisma.producto.update({
      where: { id: producto.id },
      data: { fotosMiradasEn: ahora, ...data },
    });

  if (!producto.publicado || producto.imagenes.length === 0) {
    await marcar({});
    return null;
  }

  const fotos = await fotosParaMirar(
    producto.imagenes.slice(0, FOTOS_POR_PRODUCTO),
  );
  // Si falta una foto en el almacenamiento no se puede mirar: queda marcado
  // para no insistir en cada ronda.
  if (!fotos) {
    await marcar({});
    return null;
  }

  const veredicto = await preguntarle(producto.nombre, fotos);

  if (veredicto.limpia) {
    await marcar({ avisoFoto: null, avisoFotoHasta: null, bajaPorFoto: false });
    return null;
  }

  // Volvió con la misma clase de foto después de una baja: sin otro plazo.
  if (producto.bajaPorFoto) {
    await marcar({ avisoFoto: veredicto.motivo });
    return bajarProductoPorFoto(producto.id, motivoDeBaja(veredicto.motivo));
  }

  // El plazo es el primero que se le dio: cambiar el texto del producto sin
  // cambiar la foto no lo estira.
  await marcar({
    avisoFoto: veredicto.motivo,
    avisoFotoHasta:
      producto.avisoFotoHasta ??
      new Date(ahora.getTime() + DIAS_DE_PLAZO * 24 * 60 * 60 * 1000),
  });
  return null;
}

/** Da de baja los productos con el plazo vencido. Devuelve los slugs. */
export async function vencerAvisosDeFoto(
  ahora = new Date(),
): Promise<string[]> {
  const vencidos = await prisma.producto.findMany({
    where: {
      publicado: true,
      avisoFoto: { not: null },
      avisoFotoHasta: { lt: ahora },
    },
    select: { id: true, avisoFoto: true },
  });
  const slugs: string[] = [];
  for (const producto of vencidos) {
    const slug = await bajarProductoPorFoto(
      producto.id,
      motivoDeBaja(producto.avisoFoto),
    );
    if (slug) slugs.push(slug);
  }
  return slugs;
}

let corriendo = false;
let ultimaRonda = 0;

/** Una ronda: vencer los plazos y mirar los productos que faltan. */
export async function rondaDeFotos(ahora = new Date()): Promise<void> {
  if (corriendo) return;
  corriendo = true;
  try {
    const slugs = await vencerAvisosDeFoto(ahora);
    const sinMirar = await prisma.producto.findMany({
      where: {
        publicado: true,
        borrador: false,
        fotosMiradasEn: null,
        imagenes: { isEmpty: false },
      },
      select: { id: true },
      orderBy: { actualizadoEn: "desc" },
      take: PRODUCTOS_POR_RONDA,
    });
    for (const { id } of sinMirar) {
      try {
        const slug = await mirarFotosDelProducto(id, ahora);
        if (slug) slugs.push(slug);
      } catch (error) {
        // Uno que falla (la red, el modelo) no corta la ronda: queda sin
        // mirar y se reintenta en la próxima.
        console.error("[fotos-con-texto] no se pudo mirar un producto", error);
      }
    }
    if (slugs.length > 0) {
      try {
        refrescarLoRevisado([...new Set(slugs)]);
      } catch {
        // Fuera de un pedido no se puede refrescar: se ve en el próximo.
      }
    }
  } finally {
    corriendo = false;
  }
}

/**
 * Larga una ronda después de responder, si pasó `CADA_CUANTO` desde la
 * última. Lo llaman el panel del feriante y la administración.
 */
export function pedirRondaDeFotos(): void {
  if (modoDeRevision() === "apagada" || !hayIAConfigurada()) return;
  const ahora = Date.now();
  if (corriendo || ahora - ultimaRonda < CADA_CUANTO) return;
  ultimaRonda = ahora;
  const trabajo = () =>
    rondaDeFotos().catch((error) =>
      console.error("[fotos-con-texto] falló la ronda", error),
    );
  try {
    after(trabajo);
  } catch {
    void trabajo();
  }
}

const formateadorDelPlazo = new Intl.DateTimeFormat("es-AR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "America/Argentina/Tucuman",
});

/** Ej. «lunes 21 de diciembre», en la hora de Tucumán. */
export function fechaDelPlazo(fecha: Date): string {
  return formateadorDelPlazo.format(fecha).replace(",", "");
}
