// =====================================================================
// PDF de una SOLICITUD del hub de RRHH (8-dic-2026, Gerson: "que el reporte
// que hace el ingeniero, o quien sea, se pueda descargar en PDF para fines
// legales"). Sirve para los 4 tipos (reporte, vacaciones, permiso,
// constancia): datos de la persona, lo que se pidió o reportó TAL CUAL, quién
// lo cargó y cuándo (fecha y hora de Honduras), la decisión de RRHH, el
// historial completo y los ADJUNTOS (fotos en su hoja; los PDF se unen al
// final con pdf-lib). Carta vertical, estilo único de reportes.
// =====================================================================
import { safeDynamicImport } from "./lazyLoad.js";
import { store } from "./supabase.js";
import { PDF_TEMA, pdfCabecera, pdfPie, latin1, fechaGenerado } from "./reporte-estilo.js";
import { TIPOS, ESTADOS, detalleSolicitud, categoriaReporteLabel, ETIQUETA_PERMISO } from "./rrhh-solicitudes.js";

const T = PDF_TEMA;
const fechaHora = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso); if (isNaN(d)) return String(iso);
  return d.toLocaleString("es-HN", { timeZone: "America/Tegucigalpa", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });
};
const empresaTxt = (c) => c === "subterra" ? "Subterra" : c === "geotecnica" ? "Geotecnica Soluciones" : (c || "-");
const ACCION = { creada: "Cargada" };

const cargarImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const aJpeg = async (dataUrl) => {
  try {
    const im = await cargarImg(dataUrl);
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
    const cv = document.createElement("canvas"); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
    const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
    return { dataUrl: cv.toDataURL("image/jpeg", 0.85), w: cv.width, h: cv.height };
  } catch { return null; }
};

/** Descarga el PDF de una solicitud. `por` = quien lo descarga (queda impreso). */
export async function descargarSolicitudPDF(sol, { por = "" } = {}) {
  const { jsPDF } = await safeDynamicImport(() => import("jspdf"), "jspdf");
  const doc = new jsPDF({ unit: "mm", format: "letter" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 16, CW = W - 2 * M, Y_MAX = H - 18;
  const f = (n, st = "normal") => { doc.setFontSize(n); doc.setFont("helvetica", st); };
  const tc = (c) => doc.setTextColor(...c);
  const tipo = TIPOS[sol.tipo]?.label || sol.tipo;
  let y = await pdfCabecera(doc, { titulo: tipo, subtitulo: `${sol.folio || ""} · ${ESTADOS[sol.estado]?.label || sol.estado}${sol.confidencial ? " · CONFIDENCIAL" : ""}`, empresa: sol.company === "subterra" ? "subterra" : "geotecnica", margen: M });
  const asegurar = (h) => { if (y + h > Y_MAX) { doc.addPage(); y = 20; } };

  const seccion = (titulo) => { asegurar(14); f(8, "bold"); tc(T.naranjaTexto); doc.text(latin1(titulo.toUpperCase()), M, y, { charSpace: 0.4 }); y += 2.5; doc.setDrawColor(...T.linea); doc.setLineWidth(0.25); doc.line(M, y, W - M, y); y += 5; };
  const fila = (lab, val) => {
    if (val === undefined || val === null || val === "") return;
    f(9.5); const lineas = doc.splitTextToSize(latin1(String(val)), CW - 52);
    asegurar(lineas.length * 4.6 + 2);
    f(8.5, "bold"); tc(T.texto2); doc.text(latin1(lab), M, y);
    f(9.5); tc(T.carbon); doc.text(lineas, M + 50, y);
    y += lineas.length * 4.6 + 2.2;
  };
  const texto = (val) => { f(10.5); tc(T.carbon); const lineas = doc.splitTextToSize(latin1(String(val || "-")), CW - 8); for (const l of lineas) { asegurar(6); doc.text(l, M + 4, y); y += 5.2; } y += 2; };

  // Persona
  seccion(sol.jornal ? "Jornal" : "Colaborador");
  fila("Nombre", sol.empNombre);
  if (sol.jornal) { fila("Tipo", "Jornal (personal por día)"); fila("Proyecto", sol.proyecto || "-"); }
  else { fila("Cargo", sol.cargo); fila("Empresa", empresaTxt(sol.company)); }

  // Lo que se pidió / reportó
  seccion(sol.tipo === "reporte" ? "El reporte" : "La solicitud");
  fila("Folio", sol.folio);
  fila("Tipo", tipo);
  if (sol.tipo === "reporte") {
    fila("Categoría", categoriaReporteLabel(sol.categoria));
    fila("Confidencial", sol.confidencial ? "Sí (solo lo ven Gerson Trochez y la Lic. Carolina)" : "No");
    y += 1; f(8.5, "bold"); tc(T.texto2); asegurar(8); doc.text(latin1("Qué pasó (tal cual se reportó)"), M, y); y += 5.5;
    texto(sol.descripcion);
  } else {
    fila("Detalle", detalleSolicitud(sol));
    if (sol.tipo === "permiso") { fila("Tipo de permiso", ETIQUETA_PERMISO[sol.tipoPermiso] || sol.tipoPermiso); fila("Motivo", sol.motivo); }
    if (sol.tipo === "constancia") { fila("Dirigida a", sol.dirigidaA); fila("Para qué", sol.motivo); }
  }
  fila("Nota", sol.nota);

  // Registro
  seccion("Registro");
  fila("Cargado por", `${sol.solicitadoPor?.nombre || "-"}${sol.solicitadoPor?.username ? ` (usuario ${sol.solicitadoPor.username})` : ""}`);
  fila("En nombre de", sol.enNombreDe ? `${sol.empNombre} (lo cargó otra persona)` : "Lo cargó la misma persona");
  fila("Fecha y hora", fechaHora(sol.createdAt));
  fila("Estado actual", ESTADOS[sol.estado]?.label || sol.estado);
  if (sol.decision?.por) {
    fila(sol.estado === "denegada" ? "Denegó" : sol.estado === "resuelta" ? "Resolvió" : "Decidió", `${sol.decision.por} · ${fechaHora(sol.decision.at)}`);
    if (sol.decision.motivo) fila(sol.estado === "denegada" ? "Motivo" : "Respuesta de RRHH", sol.decision.motivo);
  }

  // Historial
  const hist = Array.isArray(sol.historial) ? sol.historial : [];
  if (hist.length) {
    seccion(`Historial · ${hist.length} movimiento${hist.length === 1 ? "" : "s"}`);
    hist.forEach((h) => {
      f(9); const nota = h.nota ? doc.splitTextToSize(latin1(`"${h.nota}"`), CW - 62) : [];
      asegurar(6 + nota.length * 4.3);
      f(8.5); tc(T.texto2); doc.text(latin1(fechaHora(h.at)), M, y);
      f(9, "bold"); tc(T.carbon); doc.text(latin1(`${ACCION[h.accion] || h.accion}${h.por ? ` · ${h.por}` : ""}`), M + 58, y);
      y += 4.6;
      if (nota.length) { f(9); tc(T.texto2); doc.text(nota, M + 58, y); y += nota.length * 4.3; }
      y += 1.2;
    });
  }

  // Adjuntos: lista + cada foto en su hoja; los PDF van al final.
  const adj = Array.isArray(sol.adjuntos) ? sol.adjuntos : [];
  seccion(`Adjuntos · ${adj.length}`);
  if (!adj.length) { f(9.5); tc(T.texto3); doc.text("Sin adjuntos.", M, y); y += 6; }
  adj.forEach((a, i) => fila(`Adjunto ${i + 1}`, `${a.name || "archivo"}${String(a.type || "").includes("pdf") ? " (PDF, va al final)" : " (foto, en la hoja siguiente)"}`));

  asegurar(14); y += 4;
  f(8); tc(T.texto3);
  doc.text(doc.splitTextToSize(latin1(`Documento generado desde GeoCore el ${fechaGenerado()}${por ? ` por ${por}` : ""}. Copia fiel del registro ${sol.folio || ""} tal como está guardado en el sistema.`), CW), M, y);

  const pdfs = [];
  for (let i = 0; i < adj.length; i++) {
    const a = adj[i];
    let fl = null;
    try { fl = await store.getCloud(`cp-file-${a.fileId}`); } catch { /* sigue */ }
    const tipoA = String(fl?.type || a.type || (String(fl?.dataUrl || "").match(/^data:([^;,]+)/) || [])[1] || "");
    if (fl?.dataUrl && tipoA.includes("pdf")) { pdfs.push(fl.dataUrl); continue; }
    doc.addPage();
    f(10, "bold"); tc(T.carbon); doc.text(latin1(`Adjunto ${i + 1} de ${adj.length} · ${a.name || "foto"}`), M, 18);
    f(8); tc(T.texto3); doc.text(latin1(`${sol.folio || ""} · ${sol.empNombre || ""}`), M, 23);
    const im = fl?.dataUrl ? await aJpeg(fl.dataUrl) : null;
    if (!im) { f(9.5); tc(T.texto3); doc.text("No se pudo cargar el archivo.", M, 32); continue; }
    const mw = CW, mh = H - 28 - 20, e = Math.min(mw / im.w, mh / im.h);
    doc.addImage(im.dataUrl, "JPEG", M + (mw - im.w * e) / 2, 28, im.w * e, im.h * e);
  }
  pdfPie(doc, { margen: M });

  const nombre = `${sol.tipo === "reporte" ? "Reporte" : "Solicitud"}_${sol.folio || sol.id}.pdf`;
  if (!pdfs.length) { doc.save(nombre); return nombre; }
  const { PDFDocument } = await safeDynamicImport(() => import("pdf-lib"), "pdf-lib");
  const final = await PDFDocument.load(doc.output("arraybuffer"));
  for (const dataUrl of pdfs) {
    try {
      const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), ch => ch.charCodeAt(0));
      const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
      (await final.copyPages(src, src.getPageIndices())).forEach(p => final.addPage(p));
    } catch (e) { console.warn("[solicitud-pdf] no se pudo unir un PDF adjunto:", e?.message || e); }
  }
  const blob = new Blob([await final.save()], { type: "application/pdf" });
  const el = document.createElement("a"); el.href = URL.createObjectURL(blob); el.download = nombre; document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 60000);
  return nombre;
}
