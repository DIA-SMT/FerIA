import type { Prisma } from "@prisma/client";

import { enviarCorreo, type Correo } from "@/lib/correo";
import { FERIANTES_VISIBLES } from "@/lib/consultas";
import { prisma } from "@/lib/db";

/**
 * «Ya podés cargar tus productos»: el correo para los feriantes activos que
 * todavía no publicaron nada (pedido del 28/12/2026).
 *
 * Son los mismos que el tablero cuenta como «sin productos publicados», menos
 * los que ya lo recibieron (`CorreoEnviado`) y las cuentas que no son de un
 * feriante: las de prueba (`@example.com`), las de respaldo de CiDiTuc, que no
 * llegan a ningún lado, y las de la Municipalidad.
 */
export const TIPO_CARGAR_PRODUCTOS = "CARGAR_PRODUCTOS";

const SITIO = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://feria.smt.gob.ar"
).replace(/\/$/, "");

function destinatarios(): Prisma.VendedorWhereInput {
  return {
    ...FERIANTES_VISIBLES,
    productos: { none: { publicado: true } },
    correosEnviados: { none: { tipo: TIPO_CARGAR_PRODUCTOS } },
    usuario: {
      AND: [
        { email: { not: { endsWith: "@example.com" } } },
        { email: { not: { endsWith: "smt.gob.ar" } } },
      ],
    },
  };
}

/** Cuántos van a recibirlo ahora, y cuántos ya lo recibieron. */
export async function resumenCargarProductos() {
  const [pendientes, enviados] = await Promise.all([
    prisma.vendedor.count({ where: destinatarios() }),
    prisma.correoEnviado.count({ where: { tipo: TIPO_CARGAR_PRODUCTOS } }),
  ]);
  return { pendientes, enviados };
}

/** «JUAN CARLOS PÉREZ» → «Juan». */
export function primerNombre(nombre: string): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? "";
  if (!primero || primero.includes("@")) return "";
  return (
    primero.charAt(0).toLocaleUpperCase("es") +
    primero.slice(1).toLocaleLowerCase("es")
  );
}

function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * El correo armado. En tablas y con los estilos en línea: es lo único que
 * Gmail, Outlook y el correo del celular dibujan igual.
 */
export function correoCargarProductos(datos: {
  para: string;
  nombre: string;
  emprendimiento: string;
}): Correo {
  const nombre = primerNombre(datos.nombre);
  const saludo = nombre ? `¡Hola, ${nombre}!` : "¡Hola!";
  const enlace = `${SITIO}/mi-stand/productos/nuevo`;
  const emprendimiento = datos.emprendimiento.trim();

  const consejos = [
    "Subí fotos claras, con buena luz y sin textos encima.",
    "Si una foto no te convence, la IA del sitio te ayuda a mejorarla y a escribir la descripción.",
    "Entrá con la misma cuenta con la que te registraste: CiDiTuc o tu correo.",
  ];

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>Ya podés cargar tus productos</title>
</head>
<body style="margin:0;padding:0;background:#eef3fb;font-family:'Plus Jakarta Sans',Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
<div style="display:none;max-height:0;overflow:hidden;">Tu emprendimiento ya está aceptado en el sitio de las Ferias Municipales. Cargá tus productos para que los vecinos los vean.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3fb;padding:32px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 8px 30px rgba(4,85,204,0.10);">
<tr><td style="background:#0455cc;padding:28px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;padding-right:12px;"><img src="${SITIO}/logo.png" width="44" height="44" alt="" style="display:block;border:0;"></td>
<td style="vertical-align:middle;color:#ffffff;">
<div style="font-size:16px;font-weight:700;line-height:1.2;">San Miguel de Tucumán</div>
<div style="font-size:13px;opacity:0.85;line-height:1.3;">Ferias Municipales</div>
</td></tr></table>
</td></tr>
<tr><td style="height:6px;background:#ffd100;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:36px 32px 8px;">
<p style="margin:0 0 6px;font-size:13px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#0455cc;">Ya estás adentro</p>
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;color:#0f172a;">${escapar(saludo)}</h1>
<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#334155;"><strong style="color:#0f172a;">${escapar(emprendimiento)}</strong> ya fue aceptado en el sitio de las Ferias Municipales de San Miguel de Tucumán.</p>
<p style="margin:0 0 28px;font-size:16px;line-height:1.6;color:#334155;">Ya podés empezar a cargar tus productos: así los vecinos los ven, los guardan en su lista y te escriben directo por WhatsApp.</p>
<div style="margin:0 0 22px;">
<a href="${enlace}" style="display:inline-block;margin:0 8px 10px 0;padding:14px 28px;font-size:16px;font-weight:700;color:#ffffff;background:#0455cc;border:2px solid #0455cc;text-decoration:none;border-radius:999px;">Cargar mis productos</a><a href="${SITIO}" style="display:inline-block;margin:0 0 10px 0;padding:14px 24px;font-size:16px;font-weight:700;color:#0455cc;background:#ffffff;border:2px solid #0455cc;text-decoration:none;border-radius:999px;">Ir al sitio</a>
</div>
</td></tr>
<tr><td style="padding:0 32px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f6fe;border-radius:18px;">
<tr><td style="padding:20px 22px 8px;font-size:14px;font-weight:700;color:#0f172a;">Para que tu stand luzca</td></tr>
${consejos
  .map(
    (consejo) =>
      `<tr><td style="padding:0 22px 12px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="vertical-align:top;padding:6px 10px 0 0;"><div style="width:8px;height:8px;border-radius:999px;background:#ffd100;"></div></td><td style="font-size:14px;line-height:1.55;color:#334155;">${escapar(consejo)}</td></tr></table></td></tr>`,
  )
  .join("\n")}
<tr><td style="height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
</table>
</td></tr>
<tr><td style="padding:0 32px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dbe6f7;border-radius:18px;">
<tr>
<td width="72" style="padding:18px 0 18px 18px;vertical-align:middle;"><img src="${SITIO}/correo/migue.png" width="64" height="64" alt="Migue" style="display:block;border:0;border-radius:999px;background:#e8f0fd;"></td>
<td style="padding:18px 18px 18px 14px;vertical-align:middle;">
<div style="font-size:15px;font-weight:700;color:#0f172a;line-height:1.3;">¿Dudas? Preguntale a Migue</div>
<div style="margin-top:4px;font-size:14px;line-height:1.5;color:#475569;">Es el asistente del sitio: te ayuda a cargar tus productos, mejorar las fotos y escribir las descripciones.</div>
<a href="${SITIO}/mi-stand" style="display:inline-block;margin-top:8px;font-size:14px;font-weight:700;color:#0455cc;text-decoration:none;">Hablar con Migue →</a>
</td>
</tr>
</table>
</td></tr>
<tr><td style="padding:22px 32px 28px;border-top:1px solid #e2e8f0;font-size:13px;line-height:1.6;color:#64748b;">
Este correo se envía automáticamente: por favor, no lo respondas.<br>
Dirección de Inteligencia Artificial · Municipalidad de San Miguel de Tucumán<br>
<a href="${SITIO}" style="color:#0455cc;text-decoration:none;">${SITIO.replace(/^https?:\/\//, "")}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const texto = [
    saludo,
    "",
    `${emprendimiento} ya fue aceptado en el sitio de las Ferias Municipales de San Miguel de Tucumán.`,
    "",
    "Ya podés empezar a cargar tus productos: así los vecinos los ven, los guardan en su lista y te escriben directo por WhatsApp.",
    "",
    `Cargar mis productos: ${enlace}`,
    `Ir al sitio: ${SITIO}`,
    "",
    "Para que tu stand luzca:",
    ...consejos.map((consejo) => `- ${consejo}`),
    "",
    "¿Dudas? Preguntale a Migue, el asistente del sitio: te ayuda a cargar tus productos, mejorar las fotos y escribir las descripciones.",
    `Hablar con Migue: ${SITIO}/mi-stand`,
    "",
    "Este correo se envía automáticamente: por favor, no lo respondas.",
    "Dirección de Inteligencia Artificial · Municipalidad de San Miguel de Tucumán",
  ].join("\n");

  return {
    para: datos.para,
    asunto: `${emprendimiento}: ya podés cargar tus productos`,
    html,
    texto,
  };
}

/** Cómo va el envío a todos. Vive en memoria: hay un solo proceso. */
export interface EstadoEnvio {
  enCurso: boolean;
  total: number;
  enviados: number;
  fallidos: number;
}

let estado: EstadoEnvio = {
  enCurso: false,
  total: 0,
  enviados: 0,
  fallidos: 0,
};

export function estadoDelEnvio(): EstadoEnvio {
  return { ...estado };
}

/**
 * Arranca el envío a todos los que faltan y vuelve enseguida: son unos cien
 * correos, de a uno cada dos segundos, y esperar a que terminen dejaría al
 * panel colgado (y nginx corta a los 60 s). El panel pregunta cómo va con
 * `estadoDelEnvio`.
 *
 * Cada correo aceptado por Gmail se anota en `CorreoEnviado`; uno que falla
 * no, así que volver a tocar el botón reintenta sólo esos. Si ya hay un envío
 * en curso, no arranca otro.
 */
export async function empezarEnvioCargarProductos(): Promise<EstadoEnvio> {
  if (estado.enCurso) return estadoDelEnvio();

  const lista = await prisma.vendedor.findMany({
    where: destinatarios(),
    select: {
      id: true,
      emprendimiento: true,
      usuario: { select: { email: true, nombre: true } },
    },
    orderBy: { id: "asc" },
  });

  estado = { enCurso: true, total: lista.length, enviados: 0, fallidos: 0 };

  void (async () => {
    for (const vendedor of lista) {
      const para = vendedor.usuario?.email;
      if (!para) {
        estado.fallidos++;
        continue;
      }
      try {
        // Puede haber publicado algo entre que se armó la lista y su turno.
        const yaPublico = await prisma.producto.count({
          where: { vendedorId: vendedor.id, publicado: true },
        });
        if (yaPublico > 0) {
          estado.total--;
          continue;
        }
        await enviarCorreo(
          correoCargarProductos({
            para,
            nombre: vendedor.usuario?.nombre ?? "",
            emprendimiento: vendedor.emprendimiento,
          }),
        );
        await prisma.correoEnviado.create({
          data: { vendedorId: vendedor.id, tipo: TIPO_CARGAR_PRODUCTOS, para },
        });
        estado.enviados++;
      } catch (error) {
        estado.fallidos++;
        console.error(
          "[correo] no salió «cargar productos» para el vendedor",
          vendedor.id,
          error instanceof Error ? error.message : error,
        );
      }
    }
    estado.enCurso = false;
  })();

  return estadoDelEnvio();
}
