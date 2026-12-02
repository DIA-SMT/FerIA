import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { emitirToken, leerToken } from "@/lib/auth/token";
import { firmarPendiente, leerPendiente } from "@/lib/cidituc-pendiente";

/**
 * El acceso desde el botón de CiDiTuc deja a la persona firmada en una cookie
 * hasta que confirma. Cada caso es una forma de entrar a un stand ajeno.
 */

const SECRETO = "un-secreto-de-prueba-bien-largo-para-hs256";
const ENTORNO = { ...process.env };

// Persona inventada: el CUIL no es de nadie.
const PERSONA = {
  id: "77",
  documento: "20123456781",
  nombre: "JUAN PEREZ",
  email: "juan@example.com",
};

beforeEach(() => {
  process.env.SESION_SECRETO = SECRETO;
});

afterEach(() => {
  process.env = { ...ENTORNO };
  vi.useRealTimers();
});

describe("acceso pendiente desde CiDiTuc", () => {
  it("lo que se firma es lo que se lee", async () => {
    const firmado = await firmarPendiente(PERSONA);
    expect(await leerPendiente(firmado)).toEqual(PERSONA);
  });

  it("los datos que CiDiTuc no trajo vuelven nulos", async () => {
    const firmado = await firmarPendiente({
      id: null,
      documento: "12345678",
      nombre: null,
      email: null,
    });
    expect(await leerPendiente(firmado)).toEqual({
      id: null,
      documento: "12345678",
      nombre: null,
      email: null,
    });
  });

  it("sin cookie no hay nadie", async () => {
    expect(await leerPendiente(undefined)).toBeNull();
    expect(await leerPendiente(null)).toBeNull();
    expect(await leerPendiente("")).toBeNull();
  });

  it("rechaza uno manipulado: con el documento cambiado no entra a otro stand", async () => {
    const firmado = await firmarPendiente(PERSONA);
    const [cabecera, , firma] = firmado.split(".");
    const otro = Buffer.from(
      JSON.stringify({ doc: "27999999993", aud: "feria:cidituc-boton" }),
    ).toString("base64url");

    expect(await leerPendiente(`${cabecera}.${otro}.${firma}`)).toBeNull();
  });

  it("rechaza uno firmado con otro secreto", async () => {
    const firmado = await firmarPendiente(PERSONA);
    process.env.SESION_SECRETO = "otro-secreto-igual-de-largo-pero-distinto";
    expect(await leerPendiente(firmado)).toBeNull();
  });

  it("vence a los diez minutos", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T10:00:00-03:00"));
    const firmado = await firmarPendiente(PERSONA);

    vi.setSystemTime(new Date("2026-12-02T10:09:00-03:00"));
    expect(await leerPendiente(firmado)).not.toBeNull();

    vi.setSystemTime(new Date("2026-12-02T10:11:00-03:00"));
    expect(await leerPendiente(firmado)).toBeNull();
  });

  it("rechaza uno sin documento válido aunque la firma sea buena", async () => {
    const firmado = await new SignJWT({ doc: "abc" })
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("feria:cidituc-boton")
      .setExpirationTime("10m")
      .sign(new TextEncoder().encode(SECRETO));

    expect(await leerPendiente(firmado)).toBeNull();
  });
});

describe("no se confunde con la sesión", () => {
  it("un token de sesión no sirve como acceso pendiente", async () => {
    const sesion = await emitirToken(
      "11111111-1111-1111-1111-111111111111",
      "ADMIN",
    );
    expect(await leerPendiente(sesion)).toBeNull();
  });

  it("un acceso pendiente no sirve como sesión", async () => {
    const firmado = await firmarPendiente(PERSONA);
    expect(await leerToken(firmado)).toBeNull();
  });
});
