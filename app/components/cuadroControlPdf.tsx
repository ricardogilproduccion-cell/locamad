// PDF interno del Centro de Mando de Producción (A4 apaisado): resumen económico, cuadro de costes por localización
// (estimado frente a comprometido) y calendario de vencimientos. Es un documento INTERNO de producción: lleva importes y
// plazos de permisos, así que solo lo genera el equipo de gestión. Se carga con import() dinámico.
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { etiquetaEstadoFianza } from "@/lib/cierre-localizacion";
import { ETIQUETA_TIPO_EVENTO, etiquetaEstadoLocalizacion, type EventoCalendario, type ResumenMando } from "@/lib/centro-mando";
import { ETIQUETA_ESTADO_PLAZO } from "@/lib/plazos-tramitacion";
import { textoParaPdf } from "@/lib/pdf-texto";

const BOSQUE = "#1B3B2B";
const TINTA = "#111111";
const SUAVE = "#5f625c";
const LINEA = "#c9c6bd";
const ALERTA = "#9A3B2C";
const OK = "#2C6B44";

const estilos = StyleSheet.create({
  hoja: { backgroundColor: "#FFFFFF", color: TINTA, fontFamily: "Helvetica", fontSize: 8.5, lineHeight: 1.35, paddingTop: 32, paddingBottom: 44, paddingHorizontal: 36 },
  kicker: { fontSize: 7, letterSpacing: 1.6, textTransform: "uppercase", color: SUAVE },
  titulo: { fontFamily: "Times-Bold", fontSize: 18, color: BOSQUE, marginTop: 4, paddingBottom: 6, borderBottom: `1.5pt solid ${BOSQUE}` },
  kpis: { flexDirection: "row", gap: 8, marginTop: 10 },
  kpi: { flexGrow: 1, flexBasis: 0, border: `0.75pt solid ${LINEA}`, padding: 6 },
  kpiRotulo: { fontSize: 6.5, letterSpacing: 1, textTransform: "uppercase", color: SUAVE },
  kpiValor: { fontFamily: "Helvetica-Bold", fontSize: 12, color: BOSQUE, marginTop: 2 },
  kpiNota: { fontSize: 7, color: SUAVE, marginTop: 1 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 9.5, textTransform: "uppercase", color: BOSQUE, marginTop: 14, marginBottom: 4 },
  fila: { flexDirection: "row", borderBottom: `0.5pt solid ${LINEA}`, paddingVertical: 3 },
  cabecera: { flexDirection: "row", borderBottom: `1pt solid ${BOSQUE}`, paddingVertical: 3, backgroundColor: "#f1efe9" },
  th: { fontFamily: "Helvetica-Bold", fontSize: 7, textTransform: "uppercase", color: BOSQUE },
  total: { flexDirection: "row", borderTop: `1pt solid ${BOSQUE}`, paddingVertical: 4, backgroundColor: "#f1efe9" },
  num: { textAlign: "right" },
  sub: { fontSize: 6.8, color: SUAVE },
  nota: { marginTop: 8, fontSize: 7, color: SUAVE },
  pie: { position: "absolute", left: 36, right: 36, bottom: 20, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: SUAVE },
});

// Anchos de columna (suman 100 %).
const COL = { nombre: "20%", estado: "9%", rodaje: "9%", estimado: "14%", comprometido: "17%", fianza: "9%", desviacion: "12%", acumulado: "10%" } as const;

const fechaCorta = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

export interface DatosCuadroPdf {
  proyecto: string;
  fecha: string;
  resumen: ResumenMando;
  eventos: readonly EventoCalendario[];
  euros: (valor: number) => string;
}

function CuadroControlPdf({ datos }: { datos: DatosCuadroPdf }) {
  const t = textoParaPdf;
  const { resumen, euros } = datos;
  const signo = (valor: number) => `${valor > 0 ? "+" : ""}${euros(valor)}`;
  const colorDesviacion = (valor: number | null) => (valor === null || valor === 0 ? TINTA : valor > 0 ? ALERTA : OK);
  const vencimientos = datos.eventos.filter((e) => e.tipo === "limite");

  return (
    <Document author="LocaMAD" title={t(`Centro de Mando de Producción · ${datos.proyecto}`)}>
      <Page orientation="landscape" size="A4" style={estilos.hoja} wrap>
        <Text style={estilos.kicker}>{t(`Documento interno de producción · ${datos.proyecto} · ${fechaCorta(datos.fecha)}`)}</Text>
        <Text style={estilos.titulo}>{t("Centro de Mando de Producción")}</Text>

        <View style={estilos.kpis}>
          {[
            ["Presupuesto estimado", euros(resumen.estimado.total), `${resumen.filas.length} localizaciones`],
            ["Coste cerrado / comprometido", euros(resumen.comprometido.total), `${resumen.cerradas} aprobadas o contratadas`],
            ["Pendiente de cerrar (est.)", euros(resumen.pendiente.total), `${resumen.abiertas} en gestión o propuestas`],
            ["Desviación de lo cerrado", signo(resumen.desviacion), resumen.desviacionPct === null ? "sin base de comparación" : `${resumen.desviacion > 0 ? "+" : ""}${resumen.desviacionPct.toFixed(1).replace(".", ",")} % sobre lo estimado`],
            ["Previsión total", euros(resumen.previsionTotal), resumen.objetivo === null ? "sin presupuesto previsto" : `${signo(resumen.desviacionObjetivo ?? 0)} frente a ${euros(resumen.objetivo)}`],
          ].map(([rotulo, valor, nota]) => (
            <View key={rotulo} style={estilos.kpi}>
              <Text style={estilos.kpiRotulo}>{t(rotulo)}</Text>
              <Text style={estilos.kpiValor}>{t(valor)}</Text>
              <Text style={estilos.kpiNota}>{t(nota)}</Text>
            </View>
          ))}
        </View>

        <Text style={estilos.h2}>{t("Costes por localización: estimado frente a comprometido")}</Text>
        <View style={estilos.cabecera} fixed>
          <Text style={[estilos.th, { width: COL.nombre }]}>{t("Localización")}</Text>
          <Text style={[estilos.th, { width: COL.estado }]}>{t("Estado")}</Text>
          <Text style={[estilos.th, { width: COL.rodaje }]}>{t("Rodaje")}</Text>
          <Text style={[estilos.th, estilos.num, { width: COL.estimado }]}>{t("Estimado")}</Text>
          <Text style={[estilos.th, estilos.num, { width: COL.comprometido }]}>{t("Comprometido")}</Text>
          <Text style={[estilos.th, estilos.num, { width: COL.fianza }]}>{t("Fianza")}</Text>
          <Text style={[estilos.th, estilos.num, { width: COL.desviacion }]}>{t("Desviación")}</Text>
          <Text style={[estilos.th, estilos.num, { width: COL.acumulado }]}>{t("Acumulado")}</Text>
        </View>
        {resumen.filas.map((f) => (
          <View key={f.id} style={estilos.fila} wrap={false}>
            <Text style={{ width: COL.nombre }}>{t(f.nombre)}</Text>
            <Text style={{ width: COL.estado }}>{t(etiquetaEstadoLocalizacion(f.estado))}</Text>
            <Text style={{ width: COL.rodaje }}>{fechaCorta(f.fechaRodaje)}</Text>
            <View style={{ width: COL.estimado }}>
              <Text style={estilos.num}>{t(euros(f.estimado.total))}</Text>
              <Text style={[estilos.sub, estilos.num]}>{t(`Alq. ${euros(f.estimado.alquiler)} · Tasas ${euros(f.estimado.tasas)} · Extras ${euros(f.estimado.extras)}`)}</Text>
            </View>
            <View style={{ width: COL.comprometido }}>
              {f.comprometido ? (
                <>
                  <Text style={estilos.num}>{t(euros(f.comprometido.total))}</Text>
                  <Text style={[estilos.sub, estilos.num]}>{t(`Alq. ${euros(f.comprometido.alquiler)} · Tasas ${euros(f.comprometido.tasas)}${f.tasasReales ? "" : " (est.)"} · Extras ${euros(f.comprometido.extras)}`)}</Text>
                </>
              ) : (
                <Text style={[estilos.num, { color: SUAVE }]}>{t("sin cerrar")}</Text>
              )}
            </View>
            <Text style={[estilos.num, { width: COL.fianza }]}>{t(euros(f.comprometido ? f.comprometido.fianza : f.estimado.fianza))}</Text>
            <Text style={[estilos.num, { width: COL.desviacion, color: colorDesviacion(f.desviacion) }]}>{f.desviacion === null ? "—" : t(signo(f.desviacion))}</Text>
            <Text style={[estilos.num, { width: COL.acumulado }]}>{f.cerrada ? t(euros(f.acumulado)) : "—"}</Text>
          </View>
        ))}
        <View style={estilos.total} wrap={false}>
          <Text style={[estilos.th, { width: `${parseInt(COL.nombre) + parseInt(COL.estado) + parseInt(COL.rodaje)}%` }]}>{t("Total del proyecto")}</Text>
          <Text style={[estilos.num, { width: COL.estimado, fontFamily: "Helvetica-Bold" }]}>{t(euros(resumen.estimado.total))}</Text>
          <Text style={[estilos.num, { width: COL.comprometido, fontFamily: "Helvetica-Bold" }]}>{t(euros(resumen.comprometido.total))}</Text>
          <Text style={[estilos.num, { width: COL.fianza, fontFamily: "Helvetica-Bold" }]}>{t(euros(resumen.comprometido.fianza + resumen.pendiente.fianza))}</Text>
          <Text style={[estilos.num, { width: COL.desviacion, fontFamily: "Helvetica-Bold", color: colorDesviacion(resumen.desviacion) }]}>{t(signo(resumen.desviacion))}</Text>
          <Text style={[estilos.num, { width: COL.acumulado, fontFamily: "Helvetica-Bold" }]}>{t(euros(resumen.comprometido.total))}</Text>
        </View>
        <Text style={estilos.nota}>
          {t("Estimado = alquiler (tarifa x jornadas) + tasas municipales estimadas + extras. Comprometido = lo mismo con las tasas reales cuando están introducidas, solo en localizaciones aprobadas o contratadas. La fianza se devuelve y no se suma al coste. Importes orientativos.")}
        </Text>

        {resumen.fianzas.filas.length > 0 ? (
          <View wrap={false}>
            <Text style={estilos.h2}>{t("Seguimiento de fianzas")}</Text>
            <View style={estilos.cabecera}>
              <Text style={[estilos.th, { width: "34%" }]}>{t("Localización")}</Text>
              <Text style={[estilos.th, estilos.num, { width: "16%" }]}>{t("Importe")}</Text>
              <Text style={[estilos.th, { width: "26%", paddingLeft: 10 }]}>{t("Estado")}</Text>
              <Text style={[estilos.th, { width: "24%" }]}>{t("Devolución / fin de rodaje")}</Text>
            </View>
            {resumen.fianzas.filas.map((f) => (
              <View key={f.id} style={estilos.fila} wrap={false}>
                <Text style={{ width: "34%" }}>{t(f.nombre)}</Text>
                <Text style={[estilos.num, { width: "16%" }]}>{t(euros(f.fianza.importe))}</Text>
                <Text style={{ width: "26%", paddingLeft: 10, color: f.fianza.nivel === "recuperar" ? ALERTA : TINTA, fontFamily: f.fianza.nivel === "recuperar" ? "Helvetica-Bold" : "Helvetica" }}>
                  {t(f.fianza.nivel === "sinRegistrar" ? "Sin registrar" : f.fianza.nivel === "recuperar" ? `${etiquetaEstadoFianza(f.fianza.estado)} · recuperar ya` : etiquetaEstadoFianza(f.fianza.estado))}
                </Text>
                <Text style={{ width: "24%", color: SUAVE }}>{f.fianza.estado === "devuelta" ? fechaCorta(f.fianza.fecha) : fechaCorta(f.fianza.finRodaje)}</Text>
              </View>
            ))}
            <Text style={estilos.nota}>{t(`Por recuperar: ${euros(resumen.fianzas.porRecuperar)}${resumen.fianzas.atrasadas > 0 ? ` · ${resumen.fianzas.atrasadas} con el rodaje ya terminado (${euros(resumen.fianzas.importeAtrasadas)})` : ""}`)}</Text>
          </View>
        ) : null}

        <Text break style={estilos.h2}>{t("Calendario: jornadas y plazos de permisos")}</Text>
        <View style={estilos.cabecera}>
          <Text style={[estilos.th, { width: "12%" }]}>{t("Fecha")}</Text>
          <Text style={[estilos.th, { width: "16%" }]}>{t("Tipo")}</Text>
          <Text style={[estilos.th, { width: "42%" }]}>{t("Concepto")}</Text>
          <Text style={[estilos.th, { width: "30%" }]}>{t("Detalle")}</Text>
        </View>
        {datos.eventos.length === 0 ? <Text style={{ marginTop: 6, color: SUAVE }}>{t("Sin jornadas ni plazos con fecha.")}</Text> : null}
        {datos.eventos.map((e, i) => (
          <View key={`${e.fecha}-${i}`} style={estilos.fila} wrap={false}>
            <Text style={{ width: "12%" }}>{fechaCorta(e.fecha)}</Text>
            <Text style={{ width: "16%" }}>{t(ETIQUETA_TIPO_EVENTO[e.tipo])}</Text>
            <Text style={{ width: "42%", color: e.nivel === "fuera" ? ALERTA : TINTA, fontFamily: e.nivel === "fuera" || e.nivel === "urgente" ? "Helvetica-Bold" : "Helvetica" }}>{t(e.titulo)}</Text>
            <Text style={{ width: "30%", color: SUAVE }}>{t(e.detalle || (e.nivel === "urgente" ? ETIQUETA_ESTADO_PLAZO.urgente : ""))}</Text>
          </View>
        ))}
        {vencimientos.length > 0 ? <Text style={estilos.nota}>{t("Los vencimientos en rojo ya han pasado y los destacados en negrita vencen en pocos días.")}</Text> : null}

        <View fixed style={estilos.pie}>
          <Text>{t("LocaMAD · Documento interno de producción: no compartir con clientes ni invitados")}</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** PDF del cuadro de control (Blob). */
export async function generarCuadroControlPdf(datos: DatosCuadroPdf): Promise<Blob> {
  return pdf(<CuadroControlPdf datos={datos} />).toBlob();
}
