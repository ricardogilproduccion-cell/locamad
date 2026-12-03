/* eslint-disable jsx-a11y/alt-text -- <Image> de @react-pdf/renderer escribe en un PDF: no es <img> y no admite alt */
// Dossier de presentación en PDF real (A4 apaisado), generado en el navegador con @react-pdf/renderer para el Pack de producción.
// SOLO recibe fichas de la lista blanca de cliente (LocalizacionPresentacion): nunca tarifas, fianzas, permisos, expedientes,
// contactos ni notas internas. Este módulo se carga con import() dinámico para no engordar el resto de la aplicación.
import { Document, Image, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { LocalizacionPresentacion } from "@/lib/presentacion-cliente";
import { pieDe } from "@/lib/pies-foto";

const CREMA = "#F5F3EE";
const BOSQUE = "#1B3B2B";
const TINTA = "#1d231f";
const SUAVE = "#6B6962";
const LINEA = "#D6D3D1";

const estilos = StyleSheet.create({
  hoja: { backgroundColor: CREMA, color: TINTA, fontFamily: "Helvetica", padding: 0 },
  portada: { flexDirection: "row", height: "100%" },
  portadaPanel: { width: "46%", backgroundColor: BOSQUE, padding: 44, justifyContent: "space-between" },
  marca: { color: "#d9c9a3", fontSize: 9, letterSpacing: 3, textTransform: "uppercase" },
  titulo: { color: CREMA, fontFamily: "Times-Bold", fontSize: 34, lineHeight: 1.1 },
  subtitulo: { color: "#cfd8d1", fontSize: 11, marginTop: 10 },
  meta: { color: "#cfd8d1", fontSize: 9, lineHeight: 1.6 },
  portadaFoto: { width: "54%", height: "100%", objectFit: "cover" },
  portadaVacia: { width: "54%", height: "100%", backgroundColor: "#e7e3d9" },
  ficha: { flexDirection: "row", height: "100%" },
  fotoPrincipal: { width: "56%", height: "100%", objectFit: "cover" },
  fotoVacia: { width: "56%", height: "100%", backgroundColor: "#e7e3d9", alignItems: "center", justifyContent: "center" },
  vacioTexto: { color: SUAVE, fontSize: 10 },
  cuerpo: { width: "44%", padding: "34 36 28 32", justifyContent: "space-between" },
  kicker: { color: "#A0784A", fontSize: 8.5, letterSpacing: 2, textTransform: "uppercase" },
  nombre: { fontFamily: "Times-Bold", fontSize: 26, lineHeight: 1.1, color: BOSQUE, marginTop: 6 },
  zona: { fontSize: 10.5, color: SUAVE, marginTop: 6 },
  leyenda: { fontFamily: "Times-Italic", fontSize: 10, color: SUAVE, marginTop: 8 },
  datos: { marginTop: 16, borderTop: `0.75pt solid ${LINEA}` },
  fila: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottom: `0.75pt solid ${LINEA}` },
  clave: { fontSize: 8.5, color: SUAVE, textTransform: "uppercase", letterSpacing: 1 },
  valor: { fontSize: 10, color: TINTA, maxWidth: "62%", textAlign: "right" },
  nota: { marginTop: 14, borderLeft: `2pt solid ${BOSQUE}`, paddingLeft: 10 },
  notaTitulo: { fontSize: 8, letterSpacing: 1.5, color: "#A0784A", textTransform: "uppercase", marginBottom: 3 },
  notaTexto: { fontSize: 10, lineHeight: 1.45 },
  tira: { flexDirection: "row", gap: 6, marginTop: 14 },
  miniatura: { width: "32%", height: 70, objectFit: "cover" },
  pie: { position: "absolute", left: 32, bottom: 14, right: 36, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: SUAVE },
});

const ETIQUETA_EPOCA: Record<string, string> = { limpio: "Limpia", leve: "Intervención leve", dificil: "Difícil" };

const zonaDe = (l: LocalizacionPresentacion) => [...new Set([l.distrito, l.municipio].filter(Boolean))].join(" · ");

function datosDe(l: LocalizacionPresentacion): Array<[string, string]> {
  const filas: Array<[string, string | null]> = [
    ["Ámbito", l.ambito],
    ["Época", l.epoca ? ETIQUETA_EPOCA[l.epoca] : null],
    ["Estilo", l.estilo],
    ["Luz", [l.orientacion ? `Fachada ${l.orientacion}` : null, l.luz].filter(Boolean).join(" · ") || null],
    ["Potencia", l.potenciaKw !== null ? `${l.potenciaKw} kW` : null],
    ["Zona regulada", l.zbedep ? `ZBEDEP ${l.zbedep}` : l.ser ? "Aparcamiento SER" : null],
    ["Parque / patrimonio", l.parque],
  ];
  return filas.filter((f): f is [string, string] => Boolean(f[1]));
}

export interface OpcionesDossierPdf {
  titulo: string;
  cliente?: string;
  /** dd/mm/aaaa */
  fecha: string;
  /** Imagen por URL original, ya como data URL JPG o PNG (react-pdf no admite WebP). */
  imagenes: ReadonlyMap<string, string>;
}

function DossierPdf({ localizaciones, opciones }: { localizaciones: readonly LocalizacionPresentacion[]; opciones: OpcionesDossierPdf }) {
  const imagenDe = (url: string | undefined) => (url ? opciones.imagenes.get(url) : undefined);
  const portada = localizaciones.map((l) => imagenDe(l.fotos[0])).find(Boolean);
  return (
    <Document author="LocaMAD" language="es" title={`Dossier de localizaciones · ${opciones.titulo}`}>
      <Page orientation="landscape" size="A4" style={estilos.hoja}>
        <View style={estilos.portada}>
          <View style={estilos.portadaPanel}>
            <Text style={estilos.marca}>LocaMAD · Madrid</Text>
            <View>
              <Text style={estilos.titulo}>{opciones.titulo || "Localizaciones"}</Text>
              <Text style={estilos.subtitulo}>Dossier de localizaciones</Text>
            </View>
            <View>
              {opciones.cliente ? <Text style={estilos.meta}>Para: {opciones.cliente}</Text> : null}
              <Text style={estilos.meta}>{localizaciones.length} {localizaciones.length === 1 ? "localización" : "localizaciones"}</Text>
              <Text style={estilos.meta}>{opciones.fecha}</Text>
            </View>
          </View>
          {portada ? <Image src={portada} style={estilos.portadaFoto} /> : <View style={estilos.portadaVacia} />}
        </View>
      </Page>

      {localizaciones.map((l, indice) => {
        const principal = imagenDe(l.fotos[0]);
        const secundarias = l.fotos.slice(1, 4).flatMap((foto) => (imagenDe(foto) ? [{ foto, src: imagenDe(foto) as string }] : []));
        const datos = datosDe(l);
        const leyenda = pieDe(l.pies, l.fotos[0] ?? "");
        return (
          <Page key={l.id} orientation="landscape" size="A4" style={estilos.hoja}>
            <View style={estilos.ficha}>
              {principal ? (
                <Image src={principal} style={estilos.fotoPrincipal} />
              ) : (
                <View style={estilos.fotoVacia}>
                  <Text style={estilos.vacioTexto}>Pendiente de foto</Text>
                </View>
              )}
              <View style={estilos.cuerpo}>
                <View>
                  <Text style={estilos.kicker}>{l.categoria || "Localización"}</Text>
                  <Text style={estilos.nombre}>{l.nombre}</Text>
                  <Text style={estilos.zona}>{zonaDe(l)}</Text>
                  {leyenda ? <Text style={estilos.leyenda}>{leyenda}</Text> : null}
                  {datos.length > 0 && (
                    <View style={estilos.datos}>
                      {datos.map(([clave, valor]) => (
                        <View key={clave} style={estilos.fila}>
                          <Text style={estilos.clave}>{clave}</Text>
                          <Text style={estilos.valor}>{valor}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                  {l.nota ? (
                    <View style={estilos.nota}>
                      <Text style={estilos.notaTitulo}>Para dirección y arte</Text>
                      <Text style={estilos.notaTexto}>{l.nota}</Text>
                    </View>
                  ) : null}
                </View>
                {secundarias.length > 0 && (
                  <View style={estilos.tira}>
                    {secundarias.map((s) => (
                      <Image key={s.foto} src={s.src} style={estilos.miniatura} />
                    ))}
                  </View>
                )}
              </View>
            </View>
            <View fixed style={estilos.pie}>
              <Text>LocaMAD · {opciones.titulo}</Text>
              <Text>
                {String(indice + 1).padStart(2, "0")} / {String(localizaciones.length).padStart(2, "0")}
              </Text>
            </View>
          </Page>
        );
      })}
    </Document>
  );
}

/** PDF del dossier limpio (bytes). */
export async function generarDossierPdf(localizaciones: readonly LocalizacionPresentacion[], opciones: OpcionesDossierPdf): Promise<Uint8Array> {
  const blob = await pdf(<DossierPdf localizaciones={localizaciones} opciones={opciones} />).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}
