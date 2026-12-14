import Link from "next/link";
import { Suspense } from "react";

import { alternarPreciosEnLaCarta } from "@/actions/productos";
import { CatalogoFiltrable } from "@/components/public/catalogo-filtrable";
import { FichaDeProducto } from "@/components/public/ficha-de-producto";
import {
  VistaStand,
  type ParticipacionVistaStand,
} from "@/components/public/vista-stand";
import { TarjetaAgregarAlInicio } from "@/components/ui/agregar-al-inicio";
import { Alerta } from "@/components/ui/alerta";
import { AvisoDeLlegada } from "@/components/ui/aviso-flotante";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { IconoOrdenar } from "@/components/ui/iconos";
import {
  Tarjeta,
  TarjetaCuerpo,
  TarjetaEncabezado,
} from "@/components/ui/tarjeta";
import {
  EditarContacto,
  EditarDescripcion,
  EditarIdentidad,
  EditarLogo,
  EditarPortada,
} from "@/components/vendedor/editar-stand";
import { BloqueDeBorradores } from "@/components/vendedor/bloque-de-borradores";
import { EstadoDeRevision } from "@/components/vendedor/estado-de-revision";
import { LineaDeInteres } from "@/components/vendedor/interes-en-la-vidriera";
import { MisFerias } from "@/components/vendedor/mis-ferias";
import {
  FilaDeCartaPropia,
  TarjetaAgregarProducto,
  TarjetaProductoPropio,
} from "@/components/vendedor/tarjeta-producto-propio";
import { hayIAConfigurada } from "@/lib/ai";
import {
  esCarta,
  FILTRO_ESTADO,
  FILTRO_TIPO,
  filtroDeSecciones,
  ORDEN_DEL_CATALOGO,
  ordenarParaMostrar,
  valoresDelDueno,
} from "@/lib/catalogo";
import { HAY_CUPOS_PRESENCIALES } from "@/lib/cupos";
import { prisma } from "@/lib/db";
import { fechaDelPlazo } from "@/lib/fotos-con-texto";
import { aNumero, formatearFechaHora } from "@/lib/format";
import { obtenerInteresDelStand } from "@/lib/interes";
import { RUBROS } from "@/lib/labels";
import { urlPublica } from "@/lib/media";
import { feriasDelFeriante, proximasAsignaciones } from "@/lib/mis-ferias";
import { podarPropuestasSinFrenar } from "@/lib/logos-del-emprendedor";
import { hayPreciosPublicos } from "@/lib/marketplace";
import { podarSinFrenar } from "@/lib/poda-de-borradores";
import {
  cambiosAbiertos,
  productoDelDueno,
  standDelDueno,
} from "@/lib/revision";
import { obtenerVendedorActual } from "@/lib/session";
import { leerVariantes } from "@/lib/variantes-del-producto";

export const metadata = { title: "Mi stand" };

/** Para que el aviso de llegada diga lo que pasó (ver `actions/productos`). */
const AVISOS_DE_LLEGADA = {
  agregado: "Producto enviado a revisión: lo vas a ver publicado cuando lo aprueben.",
  actualizado: "Cambios enviados a revisión: los vecinos ven la versión anterior hasta que los aprueben.",
  enviados: "Productos enviados a revisión: los vas a ver publicados cuando los aprueben.",
} as const;

export default async function PaginaMiStand({
  searchParams,
}: {
  searchParams: Promise<{
    agregado?: string;
    actualizado?: string;
    enviados?: string;
  }>;
}) {
  const { vendedor } = await obtenerVendedorActual();

  // Las dos ramas sin alta muestran a qué ferias pertenece, aunque no dejen
  // pedir otra. Con el alta aprobada eso vive en «Mis ferias».
  const { postulaciones, disponibles } =
    vendedor.estado === "APROBADO"
      ? { postulaciones: [], disponibles: [] }
      : await feriasDelFeriante(vendedor.id);


  // -------------------------- Pendiente de aprobación ------------------------
  if (vendedor.estado === "PENDIENTE") {
    return (
      <>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Tu alta está en revisión
        </h1>

        <Alerta
          tipo="advertencia"
          titulo="Pendiente de aprobación"
          className="mt-4"
        >
          La Dirección de Relaciones Institucionales está revisando el alta de{" "}
          <strong>{vendedor.emprendimiento}</strong>. Cuando te den el alta vas
          a tener tu stand online —vas a poder editar tu vidriera y cargar tu
          catálogo—
          {HAY_CUPOS_PRESENCIALES
            ? " y desde ahí vas a poder anotarte en las ferias presenciales que quieras."
            : ". Por ahora no hay cupos en las ferias presenciales: los lugares los asigna la Dirección según los cupos."}
        </Alerta>

        <div className="mt-6">
          <MisFerias
            postulaciones={postulaciones}
            feriasDisponibles={disponibles}
            puedePedir={false}
          />
        </div>

        <Tarjeta className="mt-6">
          <TarjetaEncabezado titulo="Datos que presentaste" />
          <TarjetaCuerpo>
            <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Emprendimiento</dt>
                <dd className="font-medium text-slate-900">
                  {vendedor.emprendimiento}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Rubro</dt>
                <dd className="font-medium text-slate-900">
                  {RUBROS[vendedor.rubro]}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">WhatsApp</dt>
                <dd className="font-medium text-slate-900">
                  {vendedor.whatsapp}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Solicitud enviada</dt>
                <dd className="font-medium text-slate-900">
                  {formatearFechaHora(vendedor.creadoEn)}
                </dd>
              </div>
              {vendedor.descripcion && (
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">Descripción</dt>
                  <dd className="whitespace-pre-line text-slate-800">
                    {vendedor.descripcion}
                  </dd>
                </div>
              )}
            </dl>
          </TarjetaCuerpo>
        </Tarjeta>

        <p className="mt-6 text-sm text-slate-500">
          Mientras tanto podés{" "}
          <Link
            href="/ferias"
            className="font-medium text-municipal-600 hover:text-municipal-700"
          >
            mirar las ferias publicadas
          </Link>{" "}
          para ver en cuáles te gustaría participar.
        </p>
      </>
    );
  }

  // ------------------------------- Rechazada --------------------------------
  if (vendedor.estado === "RECHAZADO") {
    return (
      <>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Tu solicitud fue rechazada
        </h1>

        <Alerta tipo="error" titulo="Solicitud rechazada" className="mt-4">
          {vendedor.motivoRechazo ??
            "No se registró un motivo. Comunicate con la Dirección de Relaciones Institucionales para más información."}
        </Alerta>

        <Tarjeta className="mt-6">
          <TarjetaEncabezado
            titulo="¿Qué podés hacer?"
            descripcion="La decisión no es definitiva."
          />
          <TarjetaCuerpo>
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-municipal-100 text-xs font-semibold text-municipal-700">
                  1
                </span>
                Revisá el motivo del rechazo y corregí lo observado.
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-municipal-100 text-xs font-semibold text-municipal-700">
                  2
                </span>
                Acercate a la Dirección de Relaciones Institucionales con la documentación
                del emprendimiento para pedir una nueva revisión.
              </li>
            </ol>
          </TarjetaCuerpo>
        </Tarjeta>

        {/*
          Los pedidos de feria quedan a la vista pero no se puede hacer uno
          nuevo: pedir una feria necesita el alta, y el alta está rechazada. La
          salida es que la Dirección la reabra desde el panel, no que el
          feriante pida una plaza. Antes sí alcanzaba —aceptar una postulación
          volvía a publicar la ficha de rebote— y era justamente el atajo que
          mezclaba los dos permisos.
        */}
        <div className="mt-6">
          <MisFerias
            postulaciones={postulaciones}
            feriasDisponibles={disponibles}
            puedePedir={false}
          />
        </div>
      </>
    );
  }

  // -------------------------------- Aprobada --------------------------------
  /*
    El stand tal como lo ve el vecino, con un lápiz en cada parte.

    Antes esta pantalla era un resumen —tres números, avisos y ferias— y el
    stand se editaba en otras dos pestañas, «Mi vidriera» y «Catálogo», sin ver
    cómo quedaba. Ahora el feriante entra y lo primero que ve es su stand, y lo
    cambia donde lo ve. Las ferias pasaron a la pestaña «Mis ferias».

    Lo que cambia pasa por la revisión de la administración (ver
    `src/lib/revision.ts`). Acá el feriante ve su versión, con lo pendiente ya
    aplicado y un cartel en cada parte que espera; el vecino sigue viendo la
    aprobada hasta que la Dirección la apruebe.
  */
  // Los borradores vencidos se borran antes de mostrar el catálogo, así no
  // aparece uno que ya no existe.
  // Y las propuestas de logo que nadie eligió en una semana: Mi stand es lo
  // que más se abre, así que es donde la limpieza corre seguro.
  await Promise.all([podarSinFrenar(), podarPropuestasSinFrenar()]);

  const [parametros, publicados, participaciones, interes, cambios] =
    await Promise.all([
      searchParams,
      prisma.producto.findMany({
        where: { vendedorId: vendedor.id },
        // El orden que eligió el feriante; lo que no tiene va al final, igual
        // que lo ve el vecino (`ordenarParaMostrar`, más abajo).
        orderBy: ORDEN_DEL_CATALOGO,
        select: {
          id: true,
          tipo: true,
          seccion: true,
          nombre: true,
          descripcion: true,
          imagenes: true,
          variantes: true,
          disponible: true,
          destacado: true,
          publicado: true,
          borrador: true,
          precio: true,
          stock: true,
          avisoFoto: true,
          avisoFotoHasta: true,
        },
      }),
      proximasAsignaciones(vendedor.id),
      obtenerInteresDelStand(vendedor.id),
      cambiosAbiertos(vendedor.id),
    ]);

  const { vendedor: stand, estados } = standDelDueno(vendedor, cambios);
  // Los borradores no van en el catálogo: van juntos en un recuadro arriba
  // (ver `BloqueDeBorradores`), y se completan en «Borradores».
  // Un gastronómico ve su carta: filas por sección, como la ve el vecino.
  // Sale del rubro como lo ve él, con un cambio pendiente ya aplicado.
  const carta = esCarta(stand.rubro);
  const borradores = publicados.filter((producto) => producto.borrador);
  // Fotos con texto encima que Migue encontró (`fotos-con-texto.ts`).
  const conAvisoDeFoto = publicados.filter(
    (producto) =>
      !producto.borrador &&
      producto.publicado &&
      producto.avisoFoto &&
      producto.avisoFotoHasta,
  );
  const plazoDeFotos = conAvisoDeFoto
    .map((producto) => producto.avisoFotoHasta!)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const productos = ordenarParaMostrar(
    publicados.filter((producto) => !producto.borrador),
    { carta, hay: (producto) => producto.disponible },
  ).map((producto) =>
    productoDelDueno(
      { ...producto, variantes: leerVariantes(producto.variantes) },
      cambios,
    ),
  );
  // El precio en la fila, sólo si el vecino también lo ve.
  const precioEnLaCarta = (precio: Parameters<typeof aNumero>[0]) =>
    stand.preciosEnLaCarta && precio !== null && precio !== undefined
      ? aNumero(precio)
      : null;

  // Los de Modo Feria tienen su propia pestaña, con su estado en cada
  // propuesta: contarlos acá mandaría a buscar el motivo «en esa parte del
  // stand», donde no están.
  const delStand = cambios.filter((c) => c.seccion !== "SELLO_PROPIO");
  const pendientes = delStand.filter((c) => c.estado === "PENDIENTE").length;
  const rechazados = delStand.length - pendientes;

  const sinStock = productos.filter(({ producto }) => !producto.disponible)
    .length;
  const enStock = productos.length - sinStock;
  const resumenCatalogo =
    productos.length === 0
      ? null
      : carta
        ? `${productos.length} en la carta${
            sinStock > 0
              ? ` · ${sinStock} ${sinStock === 1 ? "agotado" : "agotados"}`
              : ""
          }${stand.preciosEnLaCarta ? " · con precios" : ""}`
        : `${enStock} ${enStock === 1 ? "disponible" : "disponibles"}${
            sinStock > 0 ? ` · ${sinStock} sin stock` : ""
          }`;

  const llegada = (
    Object.keys(AVISOS_DE_LLEGADA) as Array<keyof typeof AVISOS_DE_LLEGADA>
  ).find((clave) => parametros[clave] !== undefined);

  const cartel = (
    parte: keyof typeof estados,
    que?: string,
  ) => {
    const revision = estados[parte];
    return revision ? <EstadoDeRevision revision={revision} que={que} /> : null;
  };

  return (
    <>
      {llegada && (
        <AvisoDeLlegada
          mensaje={AVISOS_DE_LLEGADA[llegada]}
          parametro={llegada}
        />
      )}

      {/* Sin un texto de presentación arriba (pedido del 3/12/2026): el lápiz
          y la cámara de cada parte se explican solos, y la recorrida lo
          cuenta. «Ver mi stand» está en el encabezado. */}
      <div className="mb-5 space-y-3">
        {(pendientes > 0 || rechazados > 0) && (
          <Alerta tipo={rechazados > 0 ? "advertencia" : "info"}>
            {pendientes > 0 &&
              `${pendientes === 1 ? "Tenés 1 cambio" : `Tenés ${pendientes} cambios`} esperando la revisión de la Dirección de Relaciones Institucionales. Hasta que lo${pendientes === 1 ? "" : "s"} aprueben, los vecinos ven la versión anterior. `}
            {rechazados > 0 &&
              `${rechazados === 1 ? "1 cambio no se aprobó" : `${rechazados} cambios no se aprobaron`}: fijate el motivo en esa parte del stand, corregilo y volvé a guardar.`}
          </Alerta>
        )}

        {plazoDeFotos && (
          <Alerta
            tipo="advertencia"
            titulo={
              conAvisoDeFoto.length === 1
                ? "Cambiá la foto de un producto"
                : `Cambiá las fotos de ${conAvisoDeFoto.length} productos`
            }
          >
            Las fotos del catálogo tienen que mostrar el producto solo, sin
            textos, precios, @usuario ni historias de Instagram encima: esos
            datos van en la descripción. Si no las cambiás antes del{" "}
            <strong>{fechaDelPlazo(plazoDeFotos)}</strong>,{" "}
            {conAvisoDeFoto.length === 1 ? "el producto se da" : "los productos se dan"}{" "}
            de baja. Con «Mejorar imagen con IA» se sacan los textos solos.
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {conAvisoDeFoto.map((producto) => (
                <li key={producto.id}>
                  <Link
                    href={`/mi-stand/productos/${producto.id}`}
                    className="font-medium underline underline-offset-2"
                  >
                    {producto.nombre}
                  </Link>
                  : {producto.avisoFoto}
                </li>
              ))}
            </ul>
          </Alerta>
        )}

        <div data-recorrido="interes">
          <LineaDeInteres resumen={interes} />
        </div>

        {/* Sólo en el celular, hasta que la agrega o dice «Ahora no». */}
        <TarjetaAgregarAlInicio />
      </div>

      <VistaStand
        vendedor={stand}
        participaciones={participaciones as ParticipacionVistaStand[]}
        resumenCatalogo={resumenCatalogo}
        tituloCatalogo={carta ? "Carta" : "Catálogo"}
        edicion={{
          portada: <EditarPortada actual={stand.imagenPortada} />,
          logo: (
            <EditarLogo actual={stand.logo} conMigue={hayIAConfigurada()} />
          ),
          identidad: (
            <EditarIdentidad
              emprendimiento={stand.emprendimiento}
              rubro={stand.rubro}
            />
          ),
          descripcion: (
            <EditarDescripcion
              descripcion={stand.descripcion}
              emprendimiento={stand.emprendimiento}
              rubro={stand.rubro}
              hayIA={hayIAConfigurada()}
            />
          ),
          contacto: (
            <EditarContacto
              contacto={{
                whatsapp: stand.whatsapp,
                telefono: stand.telefono,
                email: stand.email,
                direccion: stand.direccion,
                instagram: stand.instagram,
                facebook: stand.facebook,
                sitioWeb: stand.sitioWeb,
              }}
            />
          ),
          catalogo: (
            <>
              {productos.length >= 2 && (
                <Link
                  href="/mi-stand/productos/ordenar"
                  data-recorrido="ordenar-catalogo"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-municipal-600 transition-colors hover:bg-municipal-50 hover:text-municipal-700"
                >
                  <IconoOrdenar className="size-4" />
                  {carta ? "Ordenar carta" : "Ordenar catálogo"}
                </Link>
              )}
              {/* Los precios de la carta los muestra quien quiere (ver
                  `Vendedor.preciosEnLaCarta`). Prenderlos pide confirmar:
                  publica algo que el vecino no veía. */}
              {carta && (
                <BotonConfirmar
                  accion={alternarPreciosEnLaCarta}
                  campos={{}}
                  variante="fantasma"
                  className="text-municipal-600"
                  confirmacion={
                    stand.preciosEnLaCarta
                      ? undefined
                      : "¿Mostrar los precios en tu carta? Los vecinos van a ver el precio de cada plato que lo tenga cargado."
                  }
                >
                  {stand.preciosEnLaCarta ? "Ocultar precios" : "Mostrar precios"}
                </BotonConfirmar>
              )}
            </>
          ),
          revisiones: {
            portada: cartel("PORTADA", "Portada"),
            logo: cartel("LOGO", "Logo"),
            identidad: cartel("IDENTIDAD", "Nombre y rubro"),
            descripcion: cartel("DESCRIPCION", "Descripción"),
            contacto: cartel("CONTACTO"),
          },
        }}
        catalogo={
          <>
            <BloqueDeBorradores
              borradores={borradores.map((producto) => ({
                id: producto.id,
                nombre: producto.nombre,
                foto: producto.imagenes[0]
                  ? urlPublica(producto.imagenes[0])
                  : null,
              }))}
            />
            <CatalogoFiltrable
              disposicion={carta ? "carta" : "grilla"}
              grupos={
                carta
                  ? [
                      filtroDeSecciones(productos.map(({ producto }) => producto)),
                      FILTRO_ESTADO,
                    ]
                  : [FILTRO_TIPO, FILTRO_ESTADO]
              }
              primero={
                <li data-recorrido="agregar-producto">
                  <TarjetaAgregarProducto carta={carta} />
                </li>
              }
              items={productos.map(({ producto, revision, nuevo }) => ({
                id: producto.id,
                seccion: producto.seccion,
                valores: valoresDelDueno({
                  ...producto,
                  revision: revision?.estado ?? null,
                }),
                contenido: carta ? (
                  <FilaDeCartaPropia
                    producto={producto}
                    revision={revision}
                    nuevo={nuevo}
                    precio={precioEnLaCarta(producto.precio)}
                  />
                ) : (
                  <TarjetaProductoPropio
                    producto={producto}
                    revision={revision}
                    nuevo={nuevo}
                  />
                ),
              }))}
            />
            {/* La ficha que abre tocar la foto o el nombre: la del vecino,
                con «Editar» en lugar de consultar (pedido del 3/12/2026). Los
                precios, como los ve el vecino. */}
            <Suspense fallback={null}>
              <FichaDeProducto
                productos={productos.map(({ producto }) => ({
                  id: producto.id,
                  tipo: producto.tipo,
                  nombre: producto.nombre,
                  descripcion: producto.descripcion,
                  imagenes: producto.imagenes,
                  disponible: producto.disponible,
                  precio:
                    producto.precio === null || producto.precio === undefined
                      ? null
                      : aNumero(producto.precio),
                  stock: producto.stock,
                  seccion: producto.seccion,
                  variantes: producto.variantes,
                }))}
                stand={{
                  slug: vendedor.slug,
                  emprendimiento: stand.emprendimiento,
                }}
                whatsapp={stand.whatsapp}
                marketplace={{
                  precios:
                    hayPreciosPublicos() || (carta && stand.preciosEnLaCarta),
                  pedidos: false,
                }}
                dueno={{
                  compartibles: productos
                    .filter(({ producto, nuevo }) => producto.publicado && !nuevo)
                    .map(({ producto }) => producto.id),
                }}
              />
            </Suspense>
          </>
        }
      />
    </>
  );
}
