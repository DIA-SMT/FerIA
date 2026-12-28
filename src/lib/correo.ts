import nodemailer, { type Transporter } from "nodemailer";

/**
 * El envío de correos del sitio, por la casilla de Gmail de la Dirección
 * (pedido del 28/12/2026).
 *
 * Se configura con dos variables del servidor, que no van al repositorio:
 *
 *   CORREO_USUARIO  la casilla, ej. la de la Dirección en smt.gob.ar
 *   CORREO_CLAVE    una «contraseña de aplicación» de esa cuenta de Google
 *                   (no la contraseña de siempre: Google no deja entrar con
 *                   esa desde un programa)
 *
 * Sin las dos, `hayCorreo()` da `false` y el panel avisa que falta configurar
 * en vez de fallar al mandar.
 */
export function hayCorreo(): boolean {
  return Boolean(process.env.CORREO_USUARIO && process.env.CORREO_CLAVE);
}

/** La casilla desde la que sale, para mostrarla en el panel. */
export function casillaDeEnvio(): string | null {
  return process.env.CORREO_USUARIO ?? null;
}

let transporte: Transporter | null = null;

/**
 * Una sola conexión, reutilizada, y de a un correo cada dos segundos: Gmail
 * mira con malos ojos las ráfagas, y un envío a cien feriantes en un minuto se
 * parece demasiado a spam.
 */
function conexion(): Transporter {
  transporte ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    pool: true,
    maxConnections: 1,
    rateDelta: 2000,
    rateLimit: 1,
    auth: {
      user: process.env.CORREO_USUARIO,
      pass: process.env.CORREO_CLAVE,
    },
  });
  return transporte;
}

export interface Correo {
  para: string;
  asunto: string;
  html: string;
  texto: string;
}

/** Manda un correo. Tira error si Gmail no lo acepta. */
export async function enviarCorreo(correo: Correo): Promise<void> {
  if (!hayCorreo()) throw new Error("Falta configurar la casilla de envío.");
  const casilla = process.env.CORREO_USUARIO!;
  await conexion().sendMail({
    from: { name: "Ferias Municipales SMT", address: casilla },
    replyTo: casilla,
    to: correo.para,
    subject: correo.asunto,
    html: correo.html,
    text: correo.texto,
  });
}
