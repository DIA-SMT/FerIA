import type {
  Rubro,
  SeccionDelStand,
  TipoDeOferta,
  VeredictoMigue,
} from "@prisma/client";
import Image from "next/image";
import type { ReactNode } from "react";

import { AccionesRevision } from "@/components/admin/acciones-revision";
import { FotoAmpliable } from "@/components/admin/foto-ampliable";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { formatearFechaHora } from "@/lib/format";
import { RUBROS, TIPOS_DE_OFERTA } from "@/lib/labels";
import { urlPublica } from "@/lib/media";
import {
  esProductoNuevo,
  esPropuestaNueva,
  leerDatos,
  type DatosContacto,
  type DatosPropuesta,
} from "@/lib/revision";
import { MODALIDADES_SELLO_PROPIO, precioOrientativo } from "@/lib/sello-propio";
import {
  leerVariantes,
  variantesDelCambio,
  variantesEnTexto,
} from "@/lib/variantes-del-producto";

/** Lo publicado del feriante, para comparar. */
export interface StandPublicado extends DatosContacto {
  emprendimiento: string;
  rubro: Rubro;
  descripcion: string | null;
  imagenPortada: string | null;
  logo: string | null;
}

/** Lo publicado del producto, para comparar. `null` si ya no existe. */
export interface ProductoPublicado {
  tipo: TipoDeOferta;
  nombre: string;
  descripcion: string | null;
  imagenes: string[];
  destacado: boolean;
  /**
   * Talle, color, sabor… para elegir, tal como vienen de la base: se leen con
   * `leerVariantes` (ver `src/lib/variantes-del-producto.ts`).
   */
  variantes: unknown;
}

/** Lo publicado de una propuesta de «Modo Feria», para comparar. */
export type PropuestaPublicada = DatosPropuesta;

export interface CambioParaRevisar {
  id: string;
  seccion: SeccionDelStand;
  datos: unknown;
  actualizadoEn: Date;
  /** Lo que dijo Migue, si ya lo miró (ver `src/lib/revision-con-migue.ts`). */
  veredictoMigue?: VeredictoMigue | null;
  motivoMigue?: string | null;
}

const TITULOS: Record<SeccionDelStand, string> = {
  PORTADA: "Portada",
  LOGO: "Logo",
  IDENTIDAD: "Nombre y rubro",
  DESCRIPCION: "Descripción",
  CONTACTO: "Contacto y redes",
  PRODUCTO: "Producto",
  SELLO_PROPIO: "Modo Feria",
};

/** Lo que se compara de una propuesta, una fila por dato. */
function filasDePropuesta(propuesta: DatosPropuesta) {
  return [
    { etiqueta: "Qué es", valor: MODALIDADES_SELLO_PROPIO[propuesta.modalidad] },
    { etiqueta: "Título", valor: propuesta.titulo },
    { etiqueta: "Descripción", valor: propuesta.descripcion },
    { etiqueta: "Precio orientativo", valor: precioOrientativo(propuesta.precio, propuesta.precioUnidad) },
    { etiqueta: "Mínimo", valor: propuesta.minimo },
    { etiqueta: "Capacidad", valor: propuesta.capacidad },
    { etiqueta: "Anticipación", valor: propuesta.anticipacion },
  ];
}

function Foto({
  ruta,
  forma,
  alt,
}: {
  ruta: string | null;
  forma: "apaisada" | "cuadrada";
  alt: string;
}) {
  const url = urlPublica(ruta);
  const marco = forma === "apaisada" ? "aspect-[16/7] w-full" : "size-28";
  if (!url) {
    return (
      <div
        className={cn(
          marco,
          "flex items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400",
        )}
      >
        Sin foto
      </div>
    );
  }
  // Se toca y se ve entera, en grande (`FotoAmpliable`).
  return (
    <FotoAmpliable rutas={[ruta!]} alt={alt} className={marco}>
      <Image src={url} alt={alt} fill sizes="320px" className="object-cover" />
    </FotoAmpliable>
  );
}

/** «Ahora» a la izquierda, «Propuesta» a la derecha. */
function Comparacion({ antes, despues }: { antes: ReactNode; despues: ReactNode }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Ahora
        </p>
        {antes}
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold tracking-wide text-municipal-700 uppercase">
          Propuesta
        </p>
        {despues}
      </div>
    </div>
  );
}

function Texto({ valor }: { valor: string | null }) {
  return valor ? (
    <p className="text-sm whitespace-pre-line text-slate-800">{valor}</p>
  ) : (
    <p className="text-sm text-slate-400 italic">Vacío</p>
  );
}

/** Sólo los campos que cambian, uno por fila. */
function Diferencias({
  filas,
}: {
  filas: Array<{ etiqueta: string; antes: string | null; despues: string | null }>;
}) {
  const cambian = filas.filter((fila) => (fila.antes ?? "") !== (fila.despues ?? ""));
  if (cambian.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        Guardó lo mismo que ya estaba publicado.
      </p>
    );
  }
  return (
    <dl className="divide-y divide-slate-100 text-sm">
      {cambian.map((fila) => (
        <div key={fila.etiqueta} className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr_1fr] sm:gap-3">
          <dt className="font-medium text-slate-500">{fila.etiqueta}</dt>
          <dd className="text-slate-500 line-through decoration-slate-300">
            {fila.antes || <span className="italic no-underline">vacío</span>}
          </dd>
          <dd className="font-medium text-slate-900">
            {fila.despues || <span className="font-normal text-slate-400 italic">vacío</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Fotos({ rutas, alt }: { rutas: string[]; alt: string }) {
  if (rutas.length === 0) {
    return <p className="text-sm text-slate-400 italic">Sin fotos</p>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {rutas.map((ruta, indice) => (
        <FotoAmpliable key={ruta} rutas={rutas} indice={indice} alt={alt} className="size-24">
          <Image src={urlPublica(ruta) ?? ""} alt={alt} fill sizes="96px" className="object-contain" />
        </FotoAmpliable>
      ))}
    </div>
  );
}

function Detalle({
  cambio,
  stand,
  producto,
  propuesta,
}: {
  cambio: CambioParaRevisar;
  stand: StandPublicado;
  producto: ProductoPublicado | null;
  propuesta: PropuestaPublicada | null;
}) {
  switch (cambio.seccion) {
    case "PORTADA":
      return (
        <Comparacion
          antes={<Foto ruta={stand.imagenPortada} forma="apaisada" alt="Portada actual" />}
          despues={
            <Foto
              ruta={leerDatos("PORTADA", cambio.datos).imagenPortada}
              forma="apaisada"
              alt="Portada propuesta"
            />
          }
        />
      );
    case "LOGO":
      return (
        <Comparacion
          antes={<Foto ruta={stand.logo} forma="cuadrada" alt="Logo actual" />}
          despues={
            <Foto ruta={leerDatos("LOGO", cambio.datos).logo} forma="cuadrada" alt="Logo propuesto" />
          }
        />
      );
    case "IDENTIDAD": {
      const datos = leerDatos("IDENTIDAD", cambio.datos);
      return (
        <Diferencias
          filas={[
            { etiqueta: "Nombre", antes: stand.emprendimiento, despues: datos.emprendimiento },
            { etiqueta: "Rubro", antes: RUBROS[stand.rubro], despues: RUBROS[datos.rubro] },
          ]}
        />
      );
    }
    case "DESCRIPCION":
      return (
        <Comparacion
          antes={<Texto valor={stand.descripcion} />}
          despues={<Texto valor={leerDatos("DESCRIPCION", cambio.datos).descripcion} />}
        />
      );
    case "CONTACTO": {
      const datos = leerDatos("CONTACTO", cambio.datos);
      return (
        <Diferencias
          filas={[
            { etiqueta: "WhatsApp", antes: stand.whatsapp, despues: datos.whatsapp },
            { etiqueta: "Teléfono", antes: stand.telefono, despues: datos.telefono },
            { etiqueta: "Correo", antes: stand.email, despues: datos.email },
            { etiqueta: "Instagram", antes: stand.instagram, despues: datos.instagram },
            { etiqueta: "Facebook", antes: stand.facebook, despues: datos.facebook },
            { etiqueta: "Sitio web", antes: stand.sitioWeb, despues: datos.sitioWeb },
            { etiqueta: "Dirección (no se publica)", antes: stand.direccion, despues: datos.direccion },
          ]}
        />
      );
    }
    case "PRODUCTO": {
      if (!producto) {
        return <p className="text-sm text-slate-500">El producto ya no existe.</p>;
      }
      const datos = leerDatos("PRODUCTO", cambio.datos);
      if (esProductoNuevo(datos)) {
        return (
          <div className="space-y-3">
            <Fotos rutas={producto.imagenes} alt={producto.nombre} />
            <div>
              {producto.tipo === "SERVICIO" && (
                <Badge tono="celeste" tamanio="sm" className="mb-1">
                  Servicio
                </Badge>
              )}
              <p className="font-semibold text-slate-900">{producto.nombre}</p>
              <Texto valor={producto.descripcion} />
              {variantesEnTexto(leerVariantes(producto.variantes)) && (
                <p className="mt-2 text-sm text-slate-700">
                  <span className="font-medium text-slate-500">Variantes: </span>
                  {variantesEnTexto(leerVariantes(producto.variantes))}
                </p>
              )}
            </div>
          </div>
        );
      }
      const fotosCambian =
        datos.imagenes.join("|") !== producto.imagenes.join("|");
      return (
        <div className="space-y-4">
          <Diferencias
            filas={[
              {
                etiqueta: "Qué es",
                antes: TIPOS_DE_OFERTA[producto.tipo],
                despues: TIPOS_DE_OFERTA[datos.tipo ?? producto.tipo],
              },
              { etiqueta: "Nombre", antes: producto.nombre, despues: datos.nombre },
              { etiqueta: "Descripción", antes: producto.descripcion, despues: datos.descripcion },
              {
                etiqueta: "Variantes",
                antes: variantesEnTexto(leerVariantes(producto.variantes)) || null,
                // Un cambio guardado antes de que existieran no las toca.
                despues:
                  variantesEnTexto(
                    variantesDelCambio(datos) ?? leerVariantes(producto.variantes),
                  ) || null,
              },
              {
                etiqueta: "Destacado",
                antes: producto.destacado ? "Sí" : "No",
                despues: datos.destacado ? "Sí" : "No",
              },
            ]}
          />
          {fotosCambian && (
            <Comparacion
              antes={<Fotos rutas={producto.imagenes} alt="Fotos actuales" />}
              despues={<Fotos rutas={datos.imagenes} alt="Fotos propuestas" />}
            />
          )}
        </div>
      );
    }
    case "SELLO_PROPIO": {
      if (!propuesta) {
        return <p className="text-sm text-slate-500">La propuesta ya no existe.</p>;
      }
      const datos = leerDatos("SELLO_PROPIO", cambio.datos);
      // Una nueva se muestra entera: es todo lo que se va a publicar.
      if (esPropuestaNueva(datos)) {
        return (
          <div className="grid gap-4 sm:grid-cols-[16rem_1fr]">
            <Foto ruta={propuesta.imagen} forma="apaisada" alt={propuesta.titulo} />
            <dl className="divide-y divide-slate-100 text-sm">
              {filasDePropuesta(propuesta)
                // El título ya está en el encabezado de la tarjeta.
                .filter((fila) => fila.valor && fila.etiqueta !== "Título")
                .map((fila) => (
                  <div key={fila.etiqueta} className="grid gap-1 py-1.5 sm:grid-cols-[9rem_1fr] sm:gap-3">
                    <dt className="font-medium text-slate-500">{fila.etiqueta}</dt>
                    <dd className="whitespace-pre-line text-slate-900">{fila.valor}</dd>
                  </div>
                ))}
            </dl>
          </div>
        );
      }
      const propuestas = filasDePropuesta(datos);
      return (
        <div className="space-y-4">
          <Diferencias
            filas={filasDePropuesta(propuesta).map((fila, indice) => ({
              etiqueta: fila.etiqueta,
              antes: fila.valor,
              despues: propuestas[indice]?.valor ?? null,
            }))}
          />
          {datos.imagen !== propuesta.imagen && (
            <Comparacion
              antes={<Foto ruta={propuesta.imagen} forma="apaisada" alt="Foto actual" />}
              despues={<Foto ruta={datos.imagen} forma="apaisada" alt="Foto propuesta" />}
            />
          )}
        </div>
      );
    }
  }
}

/**
 * Lo que dijo Migue de un cambio que quedó para una persona: por qué pide que
 * lo miren, o que lo ve bien (pasa cuando no publica solo: a ese feriante le
 * bajaron algo hace poco, o la revisión con Migue está en «marcar»). Sin
 * veredicto no dice nada: o no lo mira Migue, o todavía no lo miró.
 */
export function NotaDeMigue({
  veredicto,
  motivo,
}: {
  veredicto: VeredictoMigue;
  motivo: string | null;
}) {
  const bien = veredicto === "BIEN";
  return (
    <p
      className={cn(
        "flex items-start gap-2.5 rounded-lg px-3 py-2 text-sm",
        bien ? "bg-emerald-50 text-emerald-900" : "bg-acento-50 text-acento-900",
      )}
    >
      <Image
        src="/migue-cara.webp"
        alt=""
        width={24}
        height={24}
        className="mt-px size-6 shrink-0 rounded-full"
      />
      <span>
        <span className="font-semibold">
          {bien ? "Migue lo ve bien" : "Migue pide que lo mires"}
        </span>
        {motivo && <>: {motivo}</>}
      </span>
    </p>
  );
}

/** Un cambio pendiente, con lo que hay, lo propuesto y los botones. */
export function RevisionDeCambio({
  cambio,
  stand,
  producto,
  propuesta = null,
}: {
  cambio: CambioParaRevisar;
  stand: StandPublicado;
  producto: ProductoPublicado | null;
  propuesta?: PropuestaPublicada | null;
}) {
  const nuevo =
    (cambio.seccion === "PRODUCTO" &&
      esProductoNuevo(leerDatos("PRODUCTO", cambio.datos))) ||
    (cambio.seccion === "SELLO_PROPIO" &&
      esPropuestaNueva(leerDatos("SELLO_PROPIO", cambio.datos)));
  const titulo =
    cambio.seccion === "SELLO_PROPIO"
      ? `Modo Feria: ${nuevo ? "propuesta nueva" : "cambios en una propuesta"}${propuesta ? ` — ${propuesta.titulo}` : ""}`
      : cambio.seccion === "PRODUCTO"
      ? `${nuevo ? "Producto nuevo" : "Cambios en un producto"}${producto ? `: ${producto.nombre}` : ""}`
      : TITULOS[cambio.seccion];

  return (
    <article className="space-y-4 rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{titulo}</h3>
        <div className="flex items-center gap-2">
          {nuevo && (
            <Badge tono="celeste" tamanio="sm">
              Nuevo
            </Badge>
          )}
          <span className="text-xs text-slate-500">
            {formatearFechaHora(cambio.actualizadoEn)}
          </span>
        </div>
      </header>
      {cambio.veredictoMigue && (
        <NotaDeMigue veredicto={cambio.veredictoMigue} motivo={cambio.motivoMigue ?? null} />
      )}
      <Detalle cambio={cambio} stand={stand} producto={producto} propuesta={propuesta} />
      <div className="border-t border-slate-100 pt-3">
        <AccionesRevision cambioId={cambio.id} emprendimiento={stand.emprendimiento} />
      </div>
    </article>
  );
}
