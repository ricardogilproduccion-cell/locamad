// PDF limpio (A4 vertical, fondo blanco) de memorias, solicitudes y contratos de rodaje, generado en el navegador con @react-pdf/renderer.
// Recibe el documento ya montado (y editado) por lib/documentos-rodaje.ts; es de uso INTERNO. Se carga con import() dinámico
// para no engordar el resto de la aplicación.
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { DocumentoRodaje } from "@/lib/documentos-rodaje";

const BOSQUE = "#1B3B2B";
const TINTA = "#111111";
const SUAVE = "#5f625c";
const LINEA = "#c9c6bd";

const estilos = StyleSheet.create({
  hoja: { backgroundColor: "#FFFFFF", color: TINTA, fontFamily: "Helvetica", fontSize: 9.5, lineHeight: 1.4, paddingTop: 44, paddingBottom: 56, paddingHorizontal: 48 },
  kicker: { fontSize: 7.5, letterSpacing: 1.6, textTransform: "uppercase", color: SUAVE },
  titulo: { fontFamily: "Times-Bold", fontSize: 18, lineHeight: 1.2, color: BOSQUE, marginTop: 6, paddingBottom: 8, borderBottom: `1.5pt solid ${BOSQUE}` },
  seccion: { marginTop: 14 },
  seccionTitulo: { fontFamily: "Helvetica-Bold", fontSize: 10, textTransform: "uppercase", color: BOSQUE, marginBottom: 4 },
  fila: { flexDirection: "row", paddingVertical: 3, borderBottom: `0.5pt solid ${LINEA}` },
  clave: { width: "36%", fontFamily: "Helvetica-Bold", paddingRight: 8 },
  valor: { width: "64%" },
  aviso: { marginTop: 5, paddingVertical: 3, paddingHorizontal: 7, borderLeft: `2.5pt solid ${BOSQUE}`, backgroundColor: "#f1efe9", fontFamily: "Helvetica-Bold" },
  parrafo: { marginTop: 4, textAlign: "justify" },
  cierre: { marginTop: 22 },
  firmas: { flexDirection: "row", justifyContent: "space-between", marginTop: 34, gap: 28 },
  firma: { flexGrow: 1, flexBasis: 0, borderTop: `0.75pt solid ${TINTA}`, paddingTop: 3, textAlign: "center", fontSize: 9 },
  pie: { position: "absolute", left: 48, right: 48, bottom: 24, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: SUAVE },
  nota: { marginTop: 16, fontFamily: "Helvetica-Oblique", fontSize: 8, color: SUAVE },
});

/** La fuente Helvetica del PDF solo cubre WinAnsi: se quitan símbolos ajenos (⚠, flechas…) para que no salgan cuadros. */
export function textoParaPdf(valor: string): string {
  return valor
    .replace(/⚠\s*/g, "")
    .replace(/[^\u0009\u000A -~ -ÿ–—‘’“”•…€]/g, "");
}

function DocumentoPdf({ documento, pieMarca }: { documento: DocumentoRodaje; pieMarca: string }) {
  const t = textoParaPdf;
  return (
    <Document author="LocaMAD" title={t(documento.titulo)}>
      <Page size="A4" style={estilos.hoja} wrap>
        <Text style={estilos.kicker}>{t(documento.destinatario)}</Text>
        <Text style={estilos.titulo}>{t(documento.titulo)}</Text>

        {documento.secciones.map((seccion) => (
          <View key={seccion.titulo} style={estilos.seccion}>
            <Text minPresenceAhead={50} style={estilos.seccionTitulo}>
              {t(seccion.titulo)}
            </Text>
            {seccion.filas?.map(([clave, valor]) => (
              <View key={clave} style={estilos.fila} wrap={false}>
                <Text style={estilos.clave}>{t(clave)}</Text>
                <Text style={estilos.valor}>{t(valor)}</Text>
              </View>
            ))}
            {seccion.avisos?.map((aviso) => (
              <Text key={aviso} style={estilos.aviso}>
                {t(aviso)}
              </Text>
            ))}
            {seccion.parrafos?.map((parrafo, indice) => (
              <Text key={indice} style={estilos.parrafo}>
                {t(parrafo)}
              </Text>
            ))}
          </View>
        ))}

        <View wrap={false}>
          {documento.lugar ? <Text style={estilos.cierre}>{t(documento.lugar)}</Text> : null}
          <View style={estilos.firmas}>
            {(documento.firmas?.length ? documento.firmas : [`Fdo.: ${documento.firma || "(responsable de localizaciones)"}`]).map((firma) => (
              <Text key={firma} style={estilos.firma}>
                {t(firma)}
              </Text>
            ))}
          </View>
        </View>
        {documento.pie ? <Text style={estilos.nota}>{t(documento.pie)}</Text> : null}

        <View fixed style={estilos.pie}>
          <Text>{t(pieMarca)}</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** PDF del documento (Blob). */
export async function generarDocumentoPdf(documento: DocumentoRodaje, pieMarca = "LocaMAD"): Promise<Blob> {
  return pdf(<DocumentoPdf documento={documento} pieMarca={pieMarca} />).toBlob();
}
