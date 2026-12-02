import { SignJWT, jwtVerify } from "jose";

import { secreto } from "@/lib/auth/token";
import type { PersonaCidituc } from "@/lib/cidituc";
import { nombreCookie } from "@/lib/cookies";

/**
 * Quien llega desde el botón de FerIA en CiDiTuc, entre que el servidor validó
 * su token y que la persona confirma que es ella.
 *
 * **Por qué hace falta confirmar.** El token llega en un enlace, y cualquiera
 * puede armar ese enlace con su propio token y mandárselo a otro. Si la sesión
 * se abriera sola, quien lo abre quedaría adentro de una cuenta ajena sin
 * darse cuenta, y lo que cargue —productos, fotos, su teléfono— iría a parar a
 * esa cuenta. En el ingreso por el botón de FerIA eso lo frena el `state`, pero
 * acá el viaje no empieza en FerIA y no hay dónde plantarlo. Lo reemplaza un
 * clic: la pantalla muestra el nombre de la cuenta antes de entrar.
 *
 * **Qué se guarda.** No el token de CiDiTuc, que se consume en la ruta y no
 * queda en ningún lado, sino la persona que ese token probó, firmada por
 * nosotros. Firmada y no sólo guardada: con una cookie sin firma cualquiera
 * escribiría el documento de otro y entraría a su stand.
 */

export const COOKIE_PENDIENTE = nombreCookie("feria_cidituc_pendiente");

/** Diez minutos, como el `state` del ingreso: alcanza para leer y tocar. */
export const DURACION_PENDIENTE = 600;

/**
 * Separa este token del de sesión, que se firma con el mismo secreto. Uno de
 * sesión no trae audiencia, así que `leerPendiente` lo rechaza.
 */
const AUDIENCIA = "feria:cidituc-boton";

export async function firmarPendiente(
  persona: PersonaCidituc,
): Promise<string> {
  return new SignJWT({
    doc: persona.documento,
    nom: persona.nombre,
    mail: persona.email,
    pid: persona.id,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCIA)
    .setIssuedAt()
    .setExpirationTime(`${DURACION_PENDIENTE}s`)
    .sign(secreto());
}

function textoONulo(valor: unknown): string | null {
  return typeof valor === "string" && valor !== "" ? valor : null;
}

/**
 * La persona del acceso pendiente, o `null` si no hay, venció o no la firmamos
 * nosotros. Como `leerToken`, todos los casos malos dan lo mismo.
 */
export async function leerPendiente(
  valor: string | undefined | null,
): Promise<PersonaCidituc | null> {
  if (!valor) return null;

  try {
    const { payload } = await jwtVerify(valor, secreto(), {
      algorithms: ["HS256"],
      audience: AUDIENCIA,
    });

    // La misma regla que `personaDeRespuesta`: sin documento no hay a quién
    // enganchar.
    const documento = payload["doc"];
    if (typeof documento !== "string" || !/^\d{6,11}$/.test(documento)) {
      return null;
    }

    return {
      documento,
      nombre: textoONulo(payload["nom"]),
      email: textoONulo(payload["mail"]),
      id: textoONulo(payload["pid"]),
    };
  } catch {
    return null;
  }
}
