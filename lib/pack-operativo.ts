// Pack Operativo de Producción: el resumen ejecutivo y el listado técnico de los sets confirmados y en gestión, en un HTML
// autónomo (para imprimir o guardar como PDF) y un CSV. SOLO equipo interno: lleva contactos, expedientes y, si se pide,
// importes. Lógica pura, sin navegador ni red.

import { generarCsv, type Celda } from "./csv";
import { contextoCover, type EntradaCover } from "./cover-sets";
import { evaluarExpediente, hayExpediente, ETIQUETA_SEMAFORO } from "./expediente-plazos";
import { formatoEuros } from "./gestion-localizacion";
import { ETAPAS_EMBUDO, SITUACIONES_PERMISO, REGLA_EMBUDO, tramiteSegunPermiso, type FilaSet, type Panel } from "./panel-ejecutivo";
import { emailPrincipal, telefonoPrincipal } from "./propiedad-permisos";
import { etiquetaEstadoTramite, etiquetaOrganismo, leerTramite } from "./tramite-permiso";
import { etiquetaValorCliente } from "./valoracion-cliente";

export interface DatosPack {
  proyecto: string;
  /** YYYY-MM-DD */
  hoy: string;
  panel: Panel;
  catalogoCover: readonly EntradaCover[];
  conEconomico: boolean;
}

export const AVISO_PACK = "Documento interno de producción: contiene contactos y datos de permisos. No lo reenvíes al cliente ni a terceros.";

const escapar = (texto: unknown) => String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const fecha = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const euros = (valor: number) => formatoEuros.format(valor);

/** Los sets que van al listado técnico: primero los confirmados y, dentro de cada grupo, por fecha de rodaje. */
export const setsDelPack = (panel: Panel): FilaSet[] =>
  panel.filas
    .filter((f) => f.etapa === "confirmada" || f.etapa === "gestion")
    .sort((a, b) => Number(b.etapa === "confirmada") - Number(a.etapa === "confirmada") || (a.set.gestion?.fechaRodaje || "9999").localeCompare(b.set.gestion?.fechaRodaje || "9999") || a.set.entrada.nombre.localeCompare(b.set.entrada.nombre, "es"));

const ubicado = (f: FilaSet) => f.set.latitud !== null && f.set.longitud !== null && Number.isFinite(f.set.latitud) && Number.isFinite(f.set.longitud) && !(f.set.latitud === 0 && f.set.longitud === 0);
export const enlaceMapa = (f: FilaSet) => (ubicado(f) ? `https://www.google.com/maps/search/?api=1&query=${f.set.latitud},${f.set.longitud}` : "");

/** Contactos operativos: el anotado en la gestión y los de la ficha, sin repetir. */
export function contactosDe(f: FilaSet): string[] {
  const g = f.set.gestion ?? {};
  const unir = (...partes: (string | undefined)[]) => partes.map((p) => p?.trim()).filter(Boolean).join(" · ");
  const propio = unir(g.contacto, g.contactoRol, telefonoPrincipal(g), emailPrincipal(g));
  const ficha = f.set.contactos.map((c) => unir(c.nombre, c.rol, c.telefono, c.email));
  return [...new Set([propio, ...ficha].filter(Boolean))];
}

export function accesosDe(f: FilaSet): Array<[string, string]> {
  const g = f.set.gestion ?? {};
  const pares: Array<[string, string | undefined]> = [
    ["Condiciones de acceso", g.condicionesAcceso],
    ["Carga y descarga", g.cargaDescarga],
    ["Acceso de carga", g.accesoCarga ? "Sí" : undefined],
    ["Vehículos técnicos", g.vehiculosTecnicos],
    ["Parking / base", g.parkingBase],
    ["Gálibo camiones", f.set.galiboM ? `${f.set.galiboM} m` : undefined],
    ["Potencia eléctrica", f.set.potenciaKw !== null ? `${f.set.potenciaKw} kW` : undefined],
    ["Toma de agua", f.set.tomaAgua ? "Sí" : undefined],
    ["Horario", g.horario],
  ];
  return pares.flatMap(([rotulo, valor]) => (valor?.trim() ? [[rotulo, valor.trim()] as [string, string]] : []));
}

export function permisoDe(f: FilaSet, hoy: string): Array<[string, string]> {
  const g = f.set.gestion ?? {};
  const tramite = leerTramite(g.tramite);
  const expediente = hayExpediente(g.tramite) || g.fechaRodaje ? evaluarExpediente(tramiteSegunPermiso(g), g.fechaRodaje, hoy) : null;
  const pares: Array<[string, string | undefined]> = [
    ["Situación", SITUACIONES_PERMISO.find((s) => s.id === f.permiso)?.etiqueta],
    ["Estado del trámite", etiquetaEstadoTramite(tramite.estado)],
    ["Organismo", [etiquetaOrganismo(tramite.organismo), tramite.ayuntamiento].filter(Boolean).join(" · ")],
    ["Expediente", tramite.expediente],
    ["Presentado", fecha(tramite.fechaPresentacion)],
    ["Fecha límite", fecha(tramite.fechaLimite)],
    ["Semáforo", expediente && expediente.semaforo !== "neutro" ? `${ETIQUETA_SEMAFORO[expediente.semaforo]}: ${expediente.texto}${expediente.fecha ? ` ${fecha(expediente.fecha)}` : ""}` : undefined],
    ["Nota de permiso", g.permisoNota],
  ];
  return pares.flatMap(([rotulo, valor]) => (valor?.trim() ? [[rotulo, valor.trim()] as [string, string]] : []));
}

const jornadasDe = (f: FilaSet) => f.jornadas.map((j) => [j.titulo, fecha(j.fecha)].filter(Boolean).join(" · "));
const planBDe = (f: FilaSet, catalogo: readonly EntradaCover[]) => (f.planB ? (contextoCover(f.set.entrada.id, catalogo)?.planB?.frase ?? f.planB) : f.exterior ? "Exterior sin Plan B" : "");

const lista = (pares: Array<[string, string]>) => (pares.length ? `<dl>${pares.map(([rotulo, valor]) => `<div><dt>${escapar(rotulo)}</dt><dd>${escapar(valor)}</dd></div>`).join("")}</dl>` : '<p class="vacio">Sin datos.</p>');
const vinetas = (textos: readonly string[], vacio: string) => (textos.length ? `<ul>${textos.map((t) => `<li>${escapar(t)}</li>`).join("")}</ul>` : `<p class="vacio">${escapar(vacio)}</p>`);
const tabla = (cabecera: string[], filas: (string | number)[][]) => `<table><thead><tr>${cabecera.map((c) => `<th>${escapar(c)}</th>`).join("")}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${escapar(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

const ESTILOS = `
  @page { size: A4; margin: 14mm; }
  body { margin: 0 auto; max-width: 190mm; padding: 16px; background: #fff; color: #1c241f; font: 12px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  h1, h2, h3 { color: #1b3b2b; font-family: Georgia, "Times New Roman", serif; line-height: 1.2; }
  h1 { margin: 0 0 2px; font-size: 24px; }
  h2 { margin: 22px 0 8px; border-bottom: 2px solid #c5a45d; padding-bottom: 3px; font-size: 16px; }
  h3 { margin: 0 0 4px; font-size: 14px; }
  .aviso { border: 1px solid #c5a45d; background: #f5f3ee; padding: 6px 10px; font-weight: 600; }
  .meta, .vacio, .nota { color: #5d645b; }
  .nota { font-size: 10px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 1px solid #d6d3d1; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #5d645b; }
  section.set { break-inside: avoid; border: 1px solid #d6d3d1; border-top: 3px solid #1b3b2b; margin: 0 0 10px; padding: 10px 12px; }
  .bloques { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 18px; }
  h4 { margin: 8px 0 2px; color: #1b3b2b; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; }
  dl, ul, p { margin: 0; }
  ul { padding-left: 16px; }
  dl div { display: flex; gap: 6px; }
  dt { flex: 0 0 38%; color: #5d645b; }
  dd { margin: 0; overflow-wrap: anywhere; }
  a { color: #1b3b2b; }
`;

function resumenEjecutivo({ panel, conEconomico }: DatosPack): string {
  const { permisos, cobertura, finanzas, valoraciones } = panel;
  const bloques = [
    `<h2>Resumen ejecutivo</h2>`,
    tabla(["Etapa", "Localizaciones"], [...panel.embudo.map((e) => [e.etiqueta, e.cantidad]), ["Total", panel.total]]),
    `<p class="nota">${escapar(REGLA_EMBUDO)}</p>`,
    `<h4>Permisos (confirmadas y en gestión: ${permisos.base})</h4>`,
    `<p>Concedidos ${permisos.concedido} (${permisos.pctConcedido} %) · En trámite ${permisos.tramite} (${permisos.pctTramite} %) · Sin iniciar ${permisos.sinIniciar} · Denegados ${permisos.denegado}. ZBEDEP: ${panel.zbedep.total}, sin permiso concedido ${panel.zbedep.sinPermiso}.</p>`,
    `<h4>Alertas de plazo</h4>`,
    vinetas(panel.alertas.map((a) => `${a.nivel === "rojo" ? "ALERTA" : "Aviso"} · ${a.nombre}: ${a.texto}${a.fecha ? ` ${fecha(a.fecha)}` : ""}${a.zbedep ? " (ZBEDEP)" : ""}`), "Sin alertas de plazo."),
    `<h4>Jornadas y planes B</h4>`,
    `<p>Jornadas: ${cobertura.jornadas} (${cobertura.proximas} por rodar). Exteriores con Plan B: ${cobertura.cubiertos} de ${cobertura.exteriores}.</p>`,
    cobertura.descubiertos.length ? `<p>Sin Plan B: ${escapar(cobertura.descubiertos.join(", "))}.</p>` : "",
    cobertura.confirmadasSinJornada.length ? `<p>Confirmadas sin jornada: ${escapar(cobertura.confirmadasSinJornada.join(", "))}.</p>` : "",
  ];
  if (conEconomico) {
    bloques.push(
      `<h4>Resumen económico</h4>`,
      tabla(["Concepto", "Importe"], [
        ["Estimado", euros(finanzas.estimado.total)],
        ["Comprometido", euros(finanzas.comprometido.total)],
        ["Previsión total", euros(finanzas.previsionTotal)],
        ["Presupuesto previsto", finanzas.objetivo === null ? "Sin fijar" : euros(finanzas.objetivo)],
        ["Tasas municipales (estimadas)", euros(finanzas.estimado.tasas)],
        ["Fianzas por recuperar", euros(finanzas.fianzas.porRecuperar)],
      ]),
    );
  }
  bloques.push(
    `<h4>Valoraciones de cliente / dirección</h4>`,
    vinetas(valoraciones.recientes.map((v) => `${v.localizacion}: ${etiquetaValorCliente(v.valor) || "Comentario"} — ${v.nombre || "Cliente / dirección"} (${fecha(v.t)})${v.reacciones ? ` [${v.reacciones.join(" · ")}]` : ""}${v.nota ? ` «${v.nota}»` : ""}`), "Sin valoraciones todavía."),
  );
  return bloques.join("\n");
}

function fichaSet(f: FilaSet, datos: DatosPack): string {
  const { entrada, direccion, municipio, gestion } = f.set;
  const mapa = enlaceMapa(f);
  const planB = planBDe(f, datos.catalogoCover);
  return `<section class="set">
  <h3>${escapar(entrada.nombre)}</h3>
  <p class="meta">${escapar([f.etapa === "confirmada" ? "Confirmada" : "En gestión", entrada.tipoEspacio, entrada.esZbedepCentro ? "ZBEDEP Centro" : "", gestion?.fechaRodaje ? `Rodaje ${fecha(gestion.fechaRodaje)}` : "Rodaje sin fecha"].filter(Boolean).join(" · "))}</p>
  <p>${escapar([direccion, municipio].filter(Boolean).join(", ") || "Dirección sin registrar")}${mapa ? ` · <a href="${escapar(mapa)}">${escapar(`${f.set.latitud}, ${f.set.longitud}`)}</a>` : " · Sin ubicar"}</p>
  <div class="bloques">
    <div><h4>Accesos y logística</h4>${lista(accesosDe(f))}</div>
    <div><h4>Permisos</h4>${lista(permisoDe(f, datos.hoy))}</div>
    <div><h4>Contactos operativos</h4>${vinetas(contactosDe(f), "Sin contacto registrado.")}</div>
    <div><h4>Jornadas y Plan B</h4>${vinetas([...jornadasDe(f), ...(planB ? [planB] : [])], "Sin jornada asignada.")}</div>
  </div>
</section>`;
}

export function htmlPack(datos: DatosPack): string {
  const sets = setsDelPack(datos.panel);
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapar(`Pack de producción · ${datos.proyecto}`)}</title><style>${ESTILOS}</style></head>
<body>
<h1>${escapar(datos.proyecto)}</h1>
<p class="meta">Pack operativo de producción · ${escapar(fecha(datos.hoy))} · LocaMAD</p>
<p class="aviso">${escapar(AVISO_PACK)}</p>
${resumenEjecutivo(datos)}
<h2>Sets confirmados y en gestión (${sets.length})</h2>
${sets.length ? sets.map((f) => fichaSet(f, datos)).join("\n") : '<p class="vacio">Todavía no hay localizaciones confirmadas ni en gestión.</p>'}
</body></html>`;
}

export function csvSets({ panel, catalogoCover, hoy }: DatosPack): string {
  const etapa = (id: FilaSet["etapa"]) => ETAPAS_EMBUDO.find((e) => e.id === id)?.etiqueta ?? "";
  const unir = (pares: Array<[string, string]>) => pares.map(([rotulo, valor]) => `${rotulo}: ${valor}`).join(" | ");
  const filas: Celda[][] = [["Localización", "Etapa", "Fecha de rodaje", "Dirección", "Municipio", "Mapa", "ZBEDEP", "Accesos y logística", "Contactos operativos", "Permisos", "Jornadas", "Plan B"]];
  for (const f of setsDelPack(panel)) {
    filas.push([f.set.entrada.nombre, etapa(f.etapa), fecha(f.set.gestion?.fechaRodaje), f.set.direccion, f.set.municipio, enlaceMapa(f), f.set.entrada.esZbedepCentro ? "Sí" : "No", unir(accesosDe(f)), contactosDe(f).join(" | "), unir(permisoDe(f, hoy)), jornadasDe(f).join(" | "), planBDe(f, catalogoCover)]);
  }
  return generarCsv(filas);
}

export const leemePack = (datos: DatosPack) =>
  [
    `PACK DE PRODUCCIÓN · ${datos.proyecto} · ${fecha(datos.hoy)}`,
    "",
    "resumen-y-sets.html  Resumen ejecutivo y ficha operativa de cada set. Ábrelo en el navegador para imprimir o guardar como PDF.",
    "sets.csv             El mismo listado técnico para una hoja de cálculo.",
    "",
    AVISO_PACK,
    datos.conEconomico ? "Incluye el resumen económico del proyecto." : "No incluye importes.",
  ].join("\r\n");
