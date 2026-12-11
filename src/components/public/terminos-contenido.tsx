import type { ReactNode } from "react";

/**
 * El texto de los términos y condiciones, sin envoltorio.
 *
 * Vive separado del diálogo que lo muestra por dos motivos: el diálogo es un
 * componente de cliente y este texto no necesita serlo —viaja ya renderizado
 * como children—, y así queda un solo lugar que editar cuando Legales lo
 * revise.
 *
 * ⚠️ Este texto lo redactó el equipo de desarrollo y **tiene que pasar por el
 * área de Legales del municipio antes de publicarse**. La sección de reclamos
 * está sin canal de contacto a propósito: hay que completarla con el correo o
 * la oficina oficial en lugar de inventar uno.
 */

/** Fecha de la última revisión del texto. Actualizar al editarlo. */
export const ULTIMA_ACTUALIZACION_TERMINOS = "11 de diciembre de 2026";

function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-7">
      {/* h3 y no h2: el título del diálogo que envuelve esto es el h2. */}
      <h3 className="text-base font-bold tracking-tight text-slate-900">
        {titulo}
      </h3>
      <div className="mt-2 space-y-2.5 text-sm leading-relaxed text-slate-700">
        {children}
      </div>
    </section>
  );
}

export function TerminosContenido() {
  return (
    <div>
      <p className="text-xs text-slate-500">
        Municipalidad de San Miguel de Tucumán · Última actualización:{" "}
        {ULTIMA_ACTUALIZACION_TERMINOS}
      </p>

      <Seccion titulo="1. Alcance de la plataforma">
        <p>
          Esta plataforma es un servicio de la Municipalidad de San Miguel de
          Tucumán que difunde las ferias organizadas por el municipio y publica
          el catálogo de las personas emprendedoras que participan en ellas.
        </p>
        <p>
          Su función es informativa y de contacto. No es una tienda en línea: no
          se realizan operaciones de compra, no se procesan pagos y no se
          gestionan envíos a través de este sitio.
        </p>
      </Seccion>

      <Seccion titulo="2. Uso de inteligencia artificial">
        <p>
          La plataforma pone a disposición de las personas feriantes
          herramientas de inteligencia artificial para preparar sus
          publicaciones. Su uso es opcional y la decisión de aplicarlas es de
          cada feriante.
        </p>
        <p>
          <strong className="font-semibold text-slate-900">
            Las fotografías de los productos pueden haber sido editadas o
            recompuestas mediante inteligencia artificial.
          </strong>{" "}
          La edición está pensada para cambiar el fondo, la iluminación, el
          encuadre o el escenario, no el producto; aun así, el resultado puede
          no reflejar con exactitud sus colores, medidas o terminaciones. Por
          eso la imagen debe entenderse como ilustrativa, y antes de concretar
          una compra se recomienda consultar al feriante por las características
          concretas del producto.
        </p>
        <p>
          Las descripciones de los emprendimientos pueden haber sido redactadas
          con asistencia de inteligencia artificial. En todos los casos el texto
          final es revisado y aceptado por la persona feriante, que es
          responsable de su contenido.
        </p>
        <p>
          Las fotos de los productos pueden llevar el isologo municipal, que
          identifica a esta plataforma como el medio de publicación.{" "}
          <strong className="font-semibold text-slate-900">
            No constituye certificación, control de calidad ni aval del
            municipio sobre el producto exhibido.
          </strong>
        </p>
        <p>
          El sitio ofrece además un asistente virtual que responde consultas
          mediante inteligencia artificial, a partir de la información publicada
          en la plataforma. Sus respuestas son orientativas y pueden contener
          errores u omisiones: la información válida es la que figura en las
          páginas de cada feria y de cada stand.
        </p>
      </Seccion>

      <Seccion titulo="3. Responsabilidad comercial">
        <p>
          Las operaciones se acuerdan y se concretan de forma directa entre la
          persona interesada y la persona feriante. La Municipalidad de San
          Miguel de Tucumán no interviene como parte, intermediaria ni garante en
          la venta, el precio, el pago, la entrega ni la posventa.
        </p>
        <p>
          El municipio no garantiza la disponibilidad, el stock, la calidad, la
          aptitud para un fin determinado ni la exactitud de las características
          publicadas de los productos.{" "}
          <strong className="font-semibold text-slate-900">
            Que un emprendimiento aparezca en esta plataforma oficial no implica
            certificación, control de calidad ni aval del municipio sobre sus
            productos.
          </strong>
        </p>
        <p>
          Por regla general, la plataforma no publica precios. Algunos puestos
          gastronómicos eligen mostrarlos en la carta de su página: esos precios
          los carga la persona feriante, que es responsable de ellos, y el
          municipio no los fija ni los verifica. Lo mismo vale para el total que
          muestra «Tu lista» cuando todos sus productos tienen precio. Antes de
          comprar, se recomienda confirmar el precio con el feriante. Cualquier
          otro valor se acuerda directamente entre las partes por los canales de
          contacto que cada feriante informa.
        </p>
      </Seccion>

      <Seccion titulo="4. Contenido publicado por las personas feriantes">
        <p>
          Los nombres de emprendimiento, descripciones, fotografías, datos de
          contacto y demás contenidos de cada stand son provistos por la persona
          feriante, que declara contar con los derechos necesarios para
          publicarlos y es responsable de su veracidad, licitud y actualización.
        </p>
        <p>
          Antes de publicarse, cada cambio de un stand pasa por una revisión que
          verifica que tenga relación con el emprendimiento. La puede hacer un
          sistema de inteligencia artificial o una persona del municipio. El
          sistema sólo puede aprobar: si tiene dudas, decide una persona, y
          rechazar o dar de baja un contenido lo decide siempre una persona. El
          nombre, el rubro y los datos de contacto del stand los revisa siempre
          una persona.{" "}
          <strong className="font-semibold text-slate-900">
            Esta revisión no es un control de calidad, de veracidad, de derechos
            ni de habilitaciones.
          </strong>
        </p>
        <p>
          El municipio administra la plataforma y puede no publicar, despublicar
          o dar de baja contenidos que incumplan estas condiciones, la normativa
          vigente o las reglas de las ferias municipales.
        </p>
      </Seccion>

      <Seccion titulo="5. Datos personales">
        <p>
          Los datos de contacto que aparecen en cada stand —teléfono, WhatsApp,
          correo electrónico y redes sociales— son informados por la propia
          persona feriante con la finalidad de recibir consultas del público.
        </p>
        <p>
          Las conversaciones iniciadas desde los botones de contacto continúan en
          servicios de terceros, ajenos a esta plataforma y sujetos a sus propias
          políticas. El municipio no accede al contenido de esas conversaciones.
        </p>
        <p>
          Los datos que el municipio recaba para la gestión de las ferias se
          tratan conforme a la Ley N.º 25.326 de Protección de los Datos
          Personales y sus normas complementarias. La persona titular puede
          ejercer los derechos de acceso, rectificación y supresión que esa ley
          reconoce, presentándose ante la Dirección de Relaciones Institucionales.
        </p>
        <p>
          Las consultas escritas al asistente virtual se almacenan de manera
          anónima —sin ningún dato que identifique a quien consulta ni permita
          vincular una consulta con otra— con la única finalidad de conocer qué
          buscan los vecinos y mejorar la oferta de las ferias. Se conservan por
          un plazo máximo de doce meses.
        </p>
      </Seccion>

      <Seccion titulo="6. Consultas y reclamos">
        <p>
          Las consultas sobre el funcionamiento de la plataforma, los reclamos
          por contenidos publicados y los pedidos vinculados a datos personales
          se reciben en la Dirección de Relaciones Institucionales de la Municipalidad de
          San Miguel de Tucumán.
        </p>
        <p>
          Los reclamos por una operación concreta —producto, precio, entrega o
          posventa— deben dirigirse a la persona feriante, que es quien la
          realiza.
        </p>
      </Seccion>

      <Seccion titulo="7. Modificaciones">
        <p>
          Estas condiciones pueden actualizarse para reflejar cambios en el
          servicio o en la normativa aplicable. La fecha de la última revisión se
          indica al comienzo de este texto.
        </p>
      </Seccion>
    </div>
  );
}
