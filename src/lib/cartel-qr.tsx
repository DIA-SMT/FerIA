// El <Image> de react-pdf no es un <img> de HTML: dibuja en el PDF y no
// tiene texto alternativo.
/* eslint-disable jsx-a11y/alt-text */
import type { EstiloDeImagen } from "@prisma/client";
import {
  Document,
  Image,
  Page,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

import {
  colorApagado,
  ESTILOS_DE_CARTA,
  type PaletaDeCarta,
} from "@/lib/carta-impresa";
import { registrarFuentes } from "@/lib/carta-pdf";

/*
  El cartel del QR para el puesto: una hoja A4 parada con el logo, el nombre,
  «Escaneá…» y el QR bien grande, para escanearlo desde un par de metros.
  Lleva el estilo y los colores de la carta impresa (`disenoDeLaCarta`), así
  los dos papeles del puesto combinan; sin carta, los de su logo.
*/

export interface DatosDelCartel {
  emprendimiento: string;
  /** «Escaneá y mirá …»: la carta o los productos, según el rubro. */
  invitacion: string;
  estilo: EstiloDeImagen;
  paleta: PaletaDeCarta;
  /** PNG, ya achicado. */
  logo: Buffer | null;
  /** PNG del QR, con su margen blanco. */
  qr: Buffer;
  /** El link del stand sin «https://», para leerlo. */
  enlaceVisible: string;
  whatsapp: string | null;
  /** Sin la arroba. */
  instagram: string | null;
}

/** Unos 10,5 cm de QR: se lee desde dos o tres metros. */
const LADO_DEL_QR = 300;

function Cartel({ datos }: { datos: DatosDelCartel }) {
  const { paleta } = datos;
  const estilo = ESTILOS_DE_CARTA[datos.estilo];
  const apagado = colorApagado(paleta);
  const nombre = estilo.titulos.mayusculas
    ? datos.emprendimiento.toUpperCase()
    : datos.emprendimiento;
  const largo = datos.emprendimiento.length;
  const tamanioNombre = largo > 32 ? 26 : largo > 20 ? 32 : 40;
  const rotulo = {
    fontSize: 9,
    letterSpacing: 2,
    color: apagado,
    fontFamily: estilo.texto.familia,
  };
  const dato = {
    marginTop: 3,
    fontSize: 17,
    color: paleta.texto,
    fontFamily: estilo.plato.familia,
    fontWeight: estilo.plato.peso,
  };

  return (
    <Page
      size="A4"
      style={{
        backgroundColor: paleta.fondo,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 56,
        paddingBottom: 30,
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 22,
          bottom: 22,
          left: 22,
          right: 22,
          borderWidth: 1.5,
          borderColor: paleta.acento,
        }}
      />

      {datos.logo && (
        <Image
          src={{ data: datos.logo, format: "png" }}
          style={{
            width: 104,
            height: 104,
            objectFit: "contain",
            marginBottom: 10,
          }}
        />
      )}
      <Text
        style={{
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
      <Text
        style={{
          marginTop: 14,
          textAlign: "center",
          fontFamily: estilo.plato.familia,
          fontWeight: estilo.plato.peso,
          fontSize: 21,
          color: paleta.texto,
        }}
      >
        {datos.invitacion}
      </Text>

      <View
        style={{
          marginTop: 18,
          padding: 8,
          borderRadius: 14,
          backgroundColor: "#FFFFFF",
          borderWidth: 2,
          borderColor: paleta.acento,
        }}
      >
        <Image
          src={{ data: datos.qr, format: "png" }}
          style={{ width: LADO_DEL_QR, height: LADO_DEL_QR }}
        />
      </View>
      <Text style={{ ...rotulo, marginTop: 10, letterSpacing: 0.3 }}>
        {datos.enlaceVisible}
      </Text>

      {(datos.whatsapp || datos.instagram) && (
        <View
          style={{
            marginTop: 24,
            flexDirection: "row",
            justifyContent: "center",
          }}
        >
          {datos.whatsapp && (
            <View style={{ alignItems: "center", marginHorizontal: 22 }}>
              <Text style={rotulo}>WHATSAPP</Text>
              <Text style={dato}>{datos.whatsapp}</Text>
            </View>
          )}
          {datos.instagram && (
            <View style={{ alignItems: "center", marginHorizontal: 22 }}>
              <Text style={rotulo}>INSTAGRAM</Text>
              <Text style={dato}>@{datos.instagram}</Text>
            </View>
          )}
        </View>
      )}

      <Text
        style={{
          position: "absolute",
          bottom: 36,
          left: 0,
          right: 0,
          textAlign: "center",
          ...rotulo,
          fontSize: 8,
          letterSpacing: 1,
        }}
      >
        Ferias municipales de San Miguel de Tucumán
      </Text>
    </Page>
  );
}

/** El cartel en PDF, una hoja A4. */
export async function pdfDelCartel(datos: DatosDelCartel): Promise<Buffer> {
  registrarFuentes();
  return renderToBuffer(
    <Document
      title={`QR de ${datos.emprendimiento}`}
      author={datos.emprendimiento}
      creator="Ferias municipales de San Miguel de Tucumán"
    >
      <Cartel datos={datos} />
    </Document>,
  );
}
