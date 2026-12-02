// El <Image> de react-pdf no es un <img> de HTML: dibuja en el PDF y no
// tiene texto alternativo.
/* eslint-disable jsx-a11y/alt-text */
import path from "node:path";

import {
  Document,
  Font,
  Image,
  Page,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { PDFDocument, rgb } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";

import {
  A4_APAISADA,
  A5,
  CARAS_DE_LA_HOJA,
  colorApagado,
  corteParejo,
  descripcionCorta,
  ESTILOS_DE_CARTA,
  precioDeCarta,
  PROPORCION_DE_LA_ILUSTRACION,
  type EstiloDeCarta,
  type PaletaDeCarta,
  type SeccionDeCarta,
} from "@/lib/carta-impresa";
import type { EstiloDeImagen } from "@prisma/client";

/*
  El PDF de la carta para imprimir. Las reglas —estilos, colores, corte— están
  en `carta-impresa.ts`; acá se dibuja.

  Se arma en dos pasos. Primero las cuatro caras sueltas, cada una del tamaño
  de un A5, con react-pdf: es el que sabe cortar la carta en páginas, y así
  se sabe si entra. Después, con pdf-lib, se ponen de a dos en una hoja A4
  apaisada, en el orden en que tienen que quedar al doblarla
  (`CARAS_DE_LA_HOJA`).

  Las letras se dibujan con tipografías libres guardadas en `src/fuentes`, así
  el PDF sale igual en cualquier impresora: van adentro del archivo.
*/

const FUENTES = path.join(process.cwd(), "src", "fuentes");

let fuentesRegistradas = false;

/** Las registra una vez. Las usa también el cartel del QR (`cartel-qr.tsx`). */
export function registrarFuentes(): void {
  if (fuentesRegistradas) return;
  const carta = (archivo: string) => path.join(FUENTES, "carta", archivo);
  const imagenes = (archivo: string) => path.join(FUENTES, "imagenes", archivo);

  Font.register({
    family: "Lora",
    fonts: [
      { src: carta("lora-latin-400-normal.woff"), fontWeight: 400 },
      { src: carta("lora-latin-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({
    family: "Playfair",
    fonts: [
      { src: carta("playfair-display-latin-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({
    family: "Montserrat",
    fonts: [
      { src: carta("montserrat-latin-600-normal.woff"), fontWeight: 600 },
    ],
  });
  Font.register({
    family: "Inter",
    fonts: [
      { src: carta("inter-latin-400-normal.woff"), fontWeight: 400 },
      { src: carta("inter-latin-600-normal.woff"), fontWeight: 600 },
    ],
  });
  Font.register({
    family: "Bitter",
    fonts: [
      { src: carta("bitter-latin-400-normal.woff"), fontWeight: 400 },
      { src: carta("bitter-latin-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({
    family: "Baloo",
    fonts: [
      { src: imagenes("baloo-2-600.ttf"), fontWeight: 600 },
      { src: imagenes("baloo-2-800.ttf"), fontWeight: 800 },
    ],
  });
  // Sin esto corta las palabras con las reglas del inglés: «mila-nesa».
  Font.registerHyphenationCallback((palabra) => [palabra]);
  fuentesRegistradas = true;
}

export interface DatosDeLaCarta {
  emprendimiento: string;
  secciones: SeccionDeCarta[];
  estilo: EstiloDeImagen;
  paleta: PaletaDeCarta;
  /** PNG, ya achicado. */
  logo: Buffer | null;
  /** JPEG de la tapa. */
  ilustracion: Buffer | null;
  /** «381 555-1234», como se lo pasa a un vecino. */
  whatsapp: string | null;
  /** Sin la arroba. */
  instagram: string | null;
  /** La dirección completa del stand, para el QR. */
  enlace: string;
  /** La misma sin «https://», para leerla. */
  enlaceVisible: string;
}

// ---------------------------------------------------------------------------
// Las caras
// ---------------------------------------------------------------------------

const MARGEN = 38;

/**
 * Los tamaños de letra que se prueban, de mayor a menor: va el más grande con
 * el que la carta entra. Una carta corta en letra chica deja media cara vacía;
 * una larga en letra grande no entra.
 */
const ESCALAS = [1.3, 1.15, 1, 0.9, 0.82] as const;

/** Cómo se acomoda la carta adentro: dónde se corta y de qué tamaño va. */
interface Acomodo {
  /** La sección que empieza la segunda cara; `null` si corre sola. */
  corte: number | null;
  escala: number;
}

function Interior({
  datos,
  estilo,
  acomodo: { corte, escala: e },
}: {
  datos: DatosDeLaCarta;
  estilo: EstiloDeCarta;
  acomodo: Acomodo;
}) {
  const { paleta } = datos;
  const apagado = colorApagado(paleta);

  return (
    <Page
      size="A5"
      wrap
      style={{
        backgroundColor: paleta.fondo,
        paddingTop: 46,
        paddingBottom: 50,
        paddingHorizontal: MARGEN,
        fontFamily: estilo.texto.familia,
        color: paleta.texto,
      }}
    >
      <View
        fixed
        style={{
          position: "absolute",
          top: 24,
          left: MARGEN,
          right: MARGEN,
          height: 1.2,
          backgroundColor: paleta.acento,
        }}
      />
      <Text
        fixed
        style={{
          position: "absolute",
          bottom: 22,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 7,
          letterSpacing: 2,
          color: apagado,
        }}
      >
        {datos.emprendimiento.toUpperCase()}
      </Text>

      {datos.secciones.map((seccion, indice) => (
        <View
          key={seccion.clave}
          break={corte !== null && indice === corte}
          style={{ marginBottom: 14 * e }}
        >
          {seccion.nombre && (
            <View minPresenceAhead={56 * e} style={{ marginBottom: 9 * e }}>
              <Text
                style={{
                  fontFamily: estilo.titulos.familia,
                  fontWeight: estilo.titulos.peso,
                  fontSize: (estilo.titulos.mayusculas ? 13 : 17) * e,
                  letterSpacing: estilo.titulos.mayusculas ? 2.2 * e : 0,
                  color: paleta.titulos,
                }}
              >
                {estilo.titulos.mayusculas
                  ? seccion.nombre.toUpperCase()
                  : seccion.nombre}
              </Text>
              <View
                style={{
                  width: 26 * e,
                  height: 2,
                  marginTop: 4 * e,
                  backgroundColor: paleta.acento,
                }}
              />
            </View>
          )}

          {seccion.platos.map((plato, i) => {
            const precio = precioDeCarta(plato.precio);
            const descripcion = descripcionCorta(plato.descripcion);
            return (
              <View key={i} wrap={false} style={{ marginBottom: 7 * e }}>
                <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
                  <Text
                    style={{
                      flexShrink: 1,
                      fontFamily: estilo.plato.familia,
                      fontWeight: estilo.plato.peso,
                      fontSize: 10.5 * e,
                    }}
                  >
                    {plato.nombre}
                  </Text>
                  {precio && (
                    <>
                      <View
                        style={{
                          flexGrow: 1,
                          minWidth: 14,
                          marginHorizontal: 5 * e,
                          marginBottom: 3,
                          borderBottomWidth: 1,
                          borderBottomStyle: "dotted",
                          borderBottomColor: paleta.acento,
                        }}
                      />
                      <Text
                        style={{
                          fontFamily: estilo.plato.familia,
                          fontWeight: estilo.plato.peso,
                          fontSize: 10.5 * e,
                        }}
                      >
                        {precio}
                      </Text>
                    </>
                  )}
                </View>
                {descripcion && (
                  <Text
                    style={{
                      marginTop: 1.5 * e,
                      fontSize: 8.3 * e,
                      lineHeight: 1.35,
                      color: apagado,
                      paddingRight: precio ? 40 * e : 0,
                    }}
                  >
                    {descripcion}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </Page>
  );
}

function Tapa({
  datos,
  estilo,
}: {
  datos: DatosDeLaCarta;
  estilo: EstiloDeCarta;
}) {
  const { paleta } = datos;
  const nombre = estilo.titulos.mayusculas
    ? datos.emprendimiento.toUpperCase()
    : datos.emprendimiento;
  const largo = datos.emprendimiento.length;
  const tamanioNombre = largo > 28 ? 20 : largo > 18 ? 24 : 28;

  const rotulo = (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 12 }}>
      <View
        style={{ width: 22, height: 1.2, backgroundColor: paleta.acento }}
      />
      <Text
        style={{
          marginHorizontal: 8,
          fontSize: 9,
          letterSpacing: 3.5,
          color: paleta.texto,
          fontFamily: estilo.texto.familia,
        }}
      >
        CARTA
      </Text>
      <View
        style={{ width: 22, height: 1.2, backgroundColor: paleta.acento }}
      />
    </View>
  );

  const textoDelNombre = (
    <Text
      style={{
        marginTop: 14,
        paddingHorizontal: 34,
        textAlign: "center",
        fontFamily: estilo.titulos.familia,
        fontWeight: estilo.titulos.peso,
        fontSize: tamanioNombre,
        letterSpacing: estilo.titulos.mayusculas ? 2 : 0,
        lineHeight: 1.15,
        color: paleta.titulos,
      }}
    >
      {nombre}
    </Text>
  );

  // Con ilustración: arriba la imagen, abajo una franja con el logo, que
  // monta sobre el borde, y el nombre.
  if (datos.ilustracion) {
    const altoImagen = A5.ancho / PROPORCION_DE_LA_ILUSTRACION.valor;
    return (
      <Page size="A5" style={{ backgroundColor: paleta.fondo }}>
        <Image
          src={{ data: datos.ilustracion, format: "jpg" }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: A5.ancho,
            height: altoImagen,
            objectFit: "cover",
          }}
        />
        <View
          style={{
            position: "absolute",
            top: altoImagen - (datos.logo ? 48 : 0),
            bottom: 30,
            left: 0,
            right: 0,
            alignItems: "center",
          }}
        >
          {datos.logo && (
            <View
              style={{
                width: 96,
                height: 96,
                borderRadius: 48,
                backgroundColor: "#FFFFFF",
                borderWidth: 3,
                borderColor: paleta.fondo,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Image
                src={{ data: datos.logo, format: "png" }}
                style={{ width: 72, height: 72, objectFit: "contain" }}
              />
            </View>
          )}
          {/* El nombre, al medio de lo que queda abajo del logo. */}
          <View
            style={{
              flexGrow: 1,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {textoDelNombre}
            {rotulo}
          </View>
        </View>
      </Page>
    );
  }

  // Sin ilustración: el logo grande, en un marco fino.
  return (
    <Page
      size="A5"
      style={{
        backgroundColor: paleta.fondo,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 20,
          bottom: 20,
          left: 20,
          right: 20,
          borderWidth: 1.2,
          borderColor: paleta.acento,
        }}
      />
      {datos.logo && (
        <Image
          src={{ data: datos.logo, format: "png" }}
          style={{ width: 150, height: 150, objectFit: "contain" }}
        />
      )}
      {textoDelNombre}
      {rotulo}
    </Page>
  );
}

function Contratapa({
  datos,
  estilo,
  qr,
}: {
  datos: DatosDeLaCarta;
  estilo: EstiloDeCarta;
  qr: Buffer;
}) {
  const { paleta } = datos;
  const apagado = colorApagado(paleta);
  const rotulo = {
    fontSize: 7.5,
    letterSpacing: 2,
    color: apagado,
    fontFamily: estilo.texto.familia,
  };
  const dato = {
    marginTop: 3,
    fontSize: 15,
    color: paleta.texto,
    fontFamily: estilo.plato.familia,
    fontWeight: estilo.plato.peso,
  };

  return (
    <Page
      size="A5"
      style={{
        backgroundColor: paleta.fondo,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: MARGEN,
      }}
    >
      <View
        style={{
          padding: 10,
          borderRadius: 10,
          backgroundColor: "#FFFFFF",
          borderWidth: 1.5,
          borderColor: paleta.acento,
        }}
      >
        <Image
          src={{ data: qr, format: "png" }}
          style={{ width: 120, height: 120 }}
        />
      </View>
      <Text
        style={{
          marginTop: 14,
          fontFamily: estilo.titulos.familia,
          fontWeight: estilo.titulos.peso,
          fontSize: 14,
          color: paleta.titulos,
          textAlign: "center",
        }}
      >
        Mirá la carta en el celular
      </Text>
      <Text style={{ ...rotulo, marginTop: 4, letterSpacing: 0.3 }}>
        {datos.enlaceVisible}
      </Text>

      {datos.whatsapp && (
        <View style={{ marginTop: 28, alignItems: "center" }}>
          <Text style={rotulo}>PEDIDOS POR WHATSAPP</Text>
          <Text style={dato}>{datos.whatsapp}</Text>
        </View>
      )}
      {datos.instagram && (
        <View style={{ marginTop: 16, alignItems: "center" }}>
          <Text style={rotulo}>INSTAGRAM</Text>
          <Text style={dato}>@{datos.instagram}</Text>
        </View>
      )}

      {datos.logo && (
        <Image
          src={{ data: datos.logo, format: "png" }}
          style={{
            position: "absolute",
            bottom: 44,
            left: (A5.ancho - 40) / 2,
            width: 40,
            height: 40,
            objectFit: "contain",
          }}
        />
      )}
      <Text
        style={{
          position: "absolute",
          bottom: 22,
          left: 0,
          right: 0,
          textAlign: "center",
          ...rotulo,
          fontSize: 6.5,
          letterSpacing: 1,
        }}
      >
        Ferias municipales de San Miguel de Tucumán
      </Text>
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Armar y medir
// ---------------------------------------------------------------------------

async function paginasDe(pdf: Buffer): Promise<number> {
  return (await PDFDocument.load(pdf)).getPageCount();
}

/**
 * Cómo acomodar las secciones para que quepan en las dos caras de adentro.
 * Para cada tamaño de `ESCALAS`, de mayor a menor, prueba con el corte parejo
 * de `corteParejo` y, si así no entra, dejando que la carta corra sola.
 * `undefined` si no entra de ninguna manera.
 *
 * Se mide armando sólo las caras de adentro, sin imágenes: es lo que cambia
 * cada vez que el feriante saca o pone una sección.
 */
async function acomodoQueEntra(
  datos: DatosDeLaCarta,
): Promise<Acomodo | undefined> {
  registrarFuentes();
  const estilo = ESTILOS_DE_CARTA[datos.estilo];
  const parejo = corteParejo(datos.secciones);
  const cortes = parejo === null ? [null] : [parejo, null];

  for (const escala of ESCALAS) {
    for (const corte of cortes) {
      const acomodo = { corte, escala };
      const pdf = await renderToBuffer(
        <Document>
          <Interior datos={datos} estilo={estilo} acomodo={acomodo} />
        </Document>,
      );
      if ((await paginasDe(pdf)) <= 2) return acomodo;
    }
  }
  return undefined;
}

/** ¿Entran estas secciones en las dos caras de adentro? */
export async function entraLaCarta(datos: DatosDeLaCarta): Promise<boolean> {
  if (datos.secciones.length === 0) return false;
  return (await acomodoQueEntra(datos)) !== undefined;
}

/** Las caras sueltas, en A5: tapa, adentro (una o dos) y contratapa. */
async function carasSueltas(
  datos: DatosDeLaCarta,
  acomodo: Acomodo,
): Promise<Buffer> {
  const estilo = ESTILOS_DE_CARTA[datos.estilo];
  const qr = await QRCode.toBuffer(datos.enlace, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 0,
    width: 480,
    color: { dark: datos.paleta.texto, light: "#FFFFFF" },
  });

  return renderToBuffer(
    <Document
      title={`Carta de ${datos.emprendimiento}`}
      author={datos.emprendimiento}
      creator="Ferias municipales de San Miguel de Tucumán"
    >
      <Tapa datos={datos} estilo={estilo} />
      <Interior datos={datos} estilo={estilo} acomodo={acomodo} />
      <Contratapa datos={datos} estilo={estilo} qr={qr} />
    </Document>,
  );
}

/**
 * El papel de la ilustración nunca es justo el de la carta: la parte de abajo
 * se funde con el fondo, para que no quede el borde de un recorte. Se hace en
 * la imagen porque react-pdf no dibuja degradés con transparencia.
 */
async function fundirConElFondo(
  ilustracion: Buffer,
  fondo: string,
): Promise<Buffer> {
  const imagen = sharp(ilustracion);
  const { width = 1200, height = 960 } = await imagen.metadata();
  const desde = Math.round(height * 0.72);
  const degrade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs><linearGradient id="d" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${fondo}" stop-opacity="0"/>
        <stop offset="1" stop-color="${fondo}" stop-opacity="1"/>
      </linearGradient></defs>
      <rect x="0" y="${desde}" width="${width}" height="${height - desde}" fill="url(#d)"/>
    </svg>`,
  );
  return imagen
    .composite([{ input: degrade }])
    .jpeg({ quality: 88 })
    .toBuffer();
}

function colorPdf(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/**
 * Pone las caras de a dos en hojas A4 apaisadas, en el orden de
 * `CARAS_DE_LA_HOJA`. Si adentro hay una sola cara, la otra mitad queda con el
 * color del papel.
 */
export async function ponerEnLaHoja(
  sueltas: Buffer | Uint8Array,
  paleta: PaletaDeCarta,
  titulo: string,
): Promise<Uint8Array> {
  const origen = await PDFDocument.load(sueltas);
  const total = origen.getPageCount();
  // Las caras numeradas como en `CARAS_DE_LA_HOJA`: con una sola de adentro,
  // la 2 no existe y la contratapa es la última.
  const numero: Record<number, number | null> = {
    0: 0,
    1: 1,
    2: total >= 4 ? 2 : null,
    3: total - 1,
  };

  const hoja = await PDFDocument.create();
  hoja.setTitle(titulo);
  hoja.setCreator("Ferias municipales de San Miguel de Tucumán");
  const incrustadas = await hoja.embedPdf(
    origen,
    Array.from({ length: total }, (_, i) => i),
  );
  const mitad = A4_APAISADA.ancho / 2;

  for (const lado of CARAS_DE_LA_HOJA) {
    const pagina = hoja.addPage([A4_APAISADA.ancho, A4_APAISADA.alto]);
    // El papel entero del color del fondo: la A5 mide un pelo menos que media
    // A4, y sin esto queda una raya blanca en el doblez.
    pagina.drawRectangle({
      x: 0,
      y: 0,
      width: A4_APAISADA.ancho,
      height: A4_APAISADA.alto,
      color: colorPdf(paleta.fondo),
    });
    for (const [mitadDeLaHoja, cara] of [
      [0, lado.izquierda],
      [1, lado.derecha],
    ] as const) {
      const indice = numero[cara];
      if (indice === null || indice === undefined) continue;
      const incrustada = incrustadas[indice]!;
      pagina.drawPage(incrustada, {
        x: mitadDeLaHoja * mitad + (mitad - incrustada.width) / 2,
        y: (A4_APAISADA.alto - incrustada.height) / 2,
      });
    }
  }

  return hoja.save();
}

/**
 * El PDF para imprimir, o `null` si las secciones elegidas no entran en las
 * dos caras de adentro.
 */
export async function pdfDeLaCarta(
  datos: DatosDeLaCarta,
): Promise<Uint8Array | null> {
  if (datos.secciones.length === 0) return null;
  const acomodo = await acomodoQueEntra(datos);
  if (acomodo === undefined) return null;
  const ilustracion =
    datos.ilustracion &&
    (await fundirConElFondo(datos.ilustracion, datos.paleta.fondo).catch(
      () => datos.ilustracion,
    ));
  const sueltas = await carasSueltas({ ...datos, ilustracion }, acomodo);
  return ponerEnLaHoja(
    sueltas,
    datos.paleta,
    `Carta de ${datos.emprendimiento}`,
  );
}
