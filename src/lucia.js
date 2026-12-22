// LUCÍA · RECEPCIÓN — nivel 2 (22-dic-2026, Gerson: "arrancá con Lucía, solo yo
// apruebo; quiero que se comporten como humanos, que tengan criterio, que no
// sean bobos y que me propongan ideas").
// Lógica PURA: lee GeoSupply, las cotizaciones, el inventario y lo que Gerson
// ya decidió antes, y PROPONE qué hacer con cada línea que espera el visto
// bueno del Coordinador. No escribe nada: la oficina aplica la propuesta solo
// cuando Gerson la aprueba (con `aplicarPropuestaEnSolicitud`, la misma
// transición `aprobar_coord` / `rechazar` de GeoSupply).
// Pruebas: tests/lucia.test.mjs

import { mismoMaterial, palabras } from "./oficina-calc.js";
import { aplicarAccionLinea, estadoCabecera, LINEA_TERMINAL } from "./geosupply-calc.js";

const n = (v) => Number(v) || 0;
const dia = (iso) => String(iso || "").slice(0, 10);
const dias = (a, b) => { const x = Date.parse(dia(a) + "T12:00:00Z"), y = Date.parse(dia(b) + "T12:00:00Z"); return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 86400000) : 0; };
const fc = (iso) => { const d = dia(iso); return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : ""; };
const L = (v) => `L ${Math.round(v).toLocaleString("es-HN")}`;
const cant = (l) => `${n(l.cantidad).toLocaleString("es-HN")} ${l.unidad || ""}`.trim();
const nombreCorto = (u) => String(u || "").split(".")[0].replace(/^\w/, c => c.toUpperCase());
const VIVA = (s) => s && !["borrador", "cancelada"].includes(s.estado);
/** Lo barato no se frena: por debajo de esto, sin receta o sin justificar, igual se aprueba. */
export const BARATO = 6000;

/** Lo que ya pasó con cada material: aprobaciones y rechazos del Coordinador, por proyecto. */
export const historialCoordinador = (solicitudes = []) => {
  const out = [];
  solicitudes.forEach(s => {
    const porId = new Map((s.lineas || []).map(l => [l.id, l]));
    (s.audit || []).forEach(a => {
      if (!["aprobar_coord", "rechazar"].includes(a.action) || !a.lineaId) return;
      const l = porId.get(a.lineaId); if (!l) return;
      out.push({ accion: a.action === "aprobar_coord" ? "aprobada" : "rechazada", proyecto: s.projectCode, folio: s.folio, solId: s.id, descripcion: l.descripcion, unidad: l.unidad, at: a.at, nota: a.note || "", sinReceta: !!l.sinReceta, fuera: !!l.fueraPresupuesto });
    });
  });
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
};

/** Último precio conocido de un material (cotizaciones aprobadas de GeoSupply). */
export const ultimoPrecio = (desc, unidad, cotizaciones = []) => {
  let mejor = null;
  cotizaciones.filter(c => c.estado === "aprobada").forEach(c => (c.lineas || []).forEach(m => {
    const pu = n(m.puLps); if (!pu || !mismoMaterial(m.descripcion, desc)) return;
    if (unidad && m.unidad && String(m.unidad).toLowerCase() !== String(unidad).toLowerCase()) return;
    const at = c.aprobadoAt || c.enviadaAt || c.createdAt;
    if (!mejor || String(at) > String(mejor.at)) mejor = { pu, proveedor: c.provider, at, folio: c.folio };
  }));
  return mejor;
};

const enAlmacen = (desc, items = []) => (items || []).filter(i => i && !i.eliminado && i.ubicacionId === "almacen" && mismoMaterial(i.nombre, desc));

/**
 * Las propuestas de Lucía. Cada una agrupa las líneas de UNA solicitud que llevan la misma acción:
 * {id, solId, folio, proyecto, residente, accion "aprobar"|"devolver", lineas [{id, descripcion, cantidad, unidad}],
 *  porque [frases], confianza "alta"|"media"|"baja", motivo (lo que verá el ingeniero si se devuelve), estimado}
 * `decisiones` = of-decisiones (lo que Gerson ya aprobó o descartó de Lucía): no repite lo que le dijo que no.
 */
export const propuestasLucia = ({ solicitudes = [], cotizaciones = [], items = [], decisiones = [] } = {}, hoy) => {
  const vivas = solicitudes.filter(VIVA);
  const hist = historialCoordinador(solicitudes);
  const descartes = (decisiones || []).filter(d => (d.agente === "lucia" || d.agente === "recepcion") && d.decision === "descartada");
  const porLinea = [];
  vivas.forEach(s => (s.lineas || []).filter(l => l.estado === "pendiente_coord").forEach(l => {
    const r = { s, l, porque: [], puntos: 0, accion: "aprobar", motivo: "", estimado: 0 };
    const yo = (t) => r.porque.push(t);
    // 1) ¿Ya está pedido? Otra solicitud viva del MISMO proyecto con ese material todavía en camino.
    const otro = vivas.find(o => o.id !== s.id && o.projectCode === s.projectCode && (o.lineas || []).some(x => !LINEA_TERMINAL.includes(x.estado) && mismoMaterial(x.descripcion, l.descripcion)) && String(o.fechaEnvio || o.createdAt) <= String(s.fechaEnvio || s.createdAt));
    if (otro) {
      const x = otro.lineas.find(y => !LINEA_TERMINAL.includes(y.estado) && mismoMaterial(y.descripcion, l.descripcion));
      r.accion = "devolver"; r.puntos += 3;
      r.motivo = `Ya está pedido en la ${otro.folio} (${cant(x)} de ${x.descripcion}). Para no comprarlo dos veces, si hace falta más, sumalo allá.`;
      yo(`Esto ya lo pidieron en la ${otro.folio} (${cant(x)}) y sigue en camino. Si lo aprobamos, se compraría doble.`);
    }
    // 2) Lo que vos ya decidiste antes con ese material en ese proyecto.
    const previo = hist.find(h => h.proyecto === s.projectCode && h.solId !== s.id && mismoMaterial(h.descripcion, l.descripcion));
    const delProyecto = hist.filter(h => h.proyecto === s.projectCode);
    if (!otro && previo) {
      if (previo.accion === "aprobada") { r.puntos += 2; yo(`Ya le aprobaste ${previo.descripcion} a este proyecto en la ${previo.folio} el ${fc(previo.at)}.`); }
      else { r.puntos -= 1; yo(`La última vez que lo pidieron (${previo.folio}, ${fc(previo.at)}) lo rechazaste: "${previo.nota.split("·").pop().trim()}". Fijate si cambió algo.`); }
    }
    // 3) Presupuesto: sin receta, fuera de la receta o pasando el saldo.
    const just = String(l.justificacion || "").trim();
    const precio = ultimoPrecio(l.descripcion, l.unidad, cotizaciones);
    if (precio) { r.estimado = precio.pu * n(l.cantidad); }
    const barato = precio ? r.estimado < BARATO : null;
    if (l.sinReceta) {
      const sinRec = delProyecto.filter(h => h.sinReceta), apr = sinRec.filter(h => h.accion === "aprobada").length;
      if (sinRec.length >= 3 && apr / sinRec.length >= .8) { r.puntos += 1; yo(`${s.projectCode} no tiene receta en GeoCost; de sus ${sinRec.length} pedidos sin receta aprobaste ${apr}.`); }
      else yo(`${s.projectCode} no tiene receta en GeoCost, así que no hay contra qué compararlo.`);
    } else if (l.fueraPresupuesto) {
      if (just) { r.puntos += 1; yo(`No está en la receta, pero lo justificó: "${just}".`); }
      else if (barato) { yo(`No está en la receta y no lo justificó, pero es poco (≈ ${L(r.estimado)}): no vale la pena frenar la obra por eso.`); }
      else if (!otro) {
        r.accion = "devolver"; r.puntos += 1;
        r.motivo = `No está en la receta del proyecto y no viene justificado. Mandalo de nuevo diciendo para qué es y por qué no estaba previsto.`;
        yo(`No está en la receta y no dijo para qué es${precio ? ` (≈ ${L(r.estimado)})` : ""}. Antes de gastar en algo no previsto, que lo justifique.`);
      }
    }
    if (l.excedeSaldo) {
      if (just) yo(`Pasa el saldo de su partida; la justificación: "${just}".`);
      else if (!otro && r.accion === "aprobar" && !barato) { r.puntos -= 1; yo(`Pasa lo que queda en el saldo de su partida y no lo justificó. Te lo dejo a vos: puede ser que la receta se quedó corta.`); }
      else yo(`Pasa el saldo de su partida${barato ? `, pero es poco (≈ ${L(r.estimado)})` : ""}.`);
    }
    // 4) Precio, almacén y fecha de la obra: contexto que ayuda a decidir.
    if (precio) yo(`Último precio: ${L(precio.pu)} por ${l.unidad || "unidad"} con ${precio.proveedor} (${fc(precio.at)}) → ≈ ${L(r.estimado)} en total.`);
    const hay = enAlmacen(l.descripcion, items);
    if (hay.length && r.accion === "aprobar") yo(`En el Almacén Central hay ${hay[0].nombre}${hay[0].cantidad ? ` (${hay[0].cantidad} ${hay[0].unidad || ""})`.trimEnd() : ""}: al aprobarlo pasa a Óscar y puede salir de ahí sin comprar.`);
    if (s.fechaRequeridaObra) {
      const f = dias(hoy, s.fechaRequeridaObra);
      if (f < 0) { yo(`La obra lo necesitaba el ${fc(s.fechaRequeridaObra)}: ya va ${-f} ${f === -1 ? "día" : "días"} tarde.`); if (r.accion === "aprobar") r.puntos += 1; }
      else if (f <= 3) yo(`La obra lo necesita el ${fc(s.fechaRequeridaObra)} (${f === 0 ? "hoy" : `en ${f} ${f === 1 ? "día" : "días"}`}).`);
    }
    if (s.urgente && s.justificacionUrgencia) yo(`Viene urgente: "${s.justificacionUrgencia}".`);
    // 5) Lo que ya me dijiste que no.
    const yaNo = descartes.find(d => d.proyecto === s.projectCode && d.accion === r.accion && mismoMaterial(d.material, l.descripcion));
    if (yaNo) { r.yaNo = yaNo; r.puntos -= 2; r.porque.unshift(`La otra vez me dijiste que no a ${r.accion === "aprobar" ? "aprobar" : "devolver"} esto${yaNo.motivo ? ` ("${yaNo.motivo}")` : ""}. Te lo pongo igual, pero no estoy segura.`); }
    porLinea.push(r);
  }));
  // Agrupar por solicitud + acción.
  const grupos = new Map();
  porLinea.forEach(r => { const k = `${r.s.id}|${r.accion}`; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(r); });
  const props = [...grupos.values()].map(rs => {
    const { s, accion } = rs[0];
    const pts = Math.min(...rs.map(r => r.puntos));
    const confianza = rs.some(r => r.yaNo) ? "baja" : pts >= 2 ? "alta" : pts >= 0 ? "media" : "baja";
    const espera = dias(s.fechaEnvio || s.createdAt, hoy);
    const porque = [];
    rs.forEach(r => r.porque.forEach(t => { if (!porque.includes(t)) porque.push(t); }));
    const estimado = rs.reduce((a, r) => a + r.estimado, 0);
    const conPrecio = rs.filter(r => r.estimado > 0).length;
    return {
      id: `luc-${s.id}-${accion}-${rs.map(r => r.l.id).sort().join(".")}`,
      solId: s.id, folio: s.folio, proyecto: s.projectCode, residente: s.residente, accion, confianza, espera,
      lineas: rs.map(r => ({ id: r.l.id, descripcion: r.l.descripcion, cantidad: r.l.cantidad, unidad: r.l.unidad, motivo: r.motivo })),
      porque, estimado, conPrecio,
      motivo: accion === "devolver" ? (rs.length === 1 ? rs[0].motivo : [...new Set(rs.map(r => r.motivo))].join(" ")) : "",
      titulo: accion === "aprobar" ? `Aprobar ${rs.length === 1 ? rs[0].l.descripcion : `${rs.length} ítems`} → pasa a Almacén` : `Devolverle ${rs.length === 1 ? rs[0].l.descripcion : `${rs.length} ítems`} a ${nombreCorto(s.residente)}`,
    };
  });
  const orden = { alta: 0, media: 1, baja: 2 };
  // Lo que ya descartaste no vuelve (se queda en GeoSupply para que lo decidás allá).
  const yaDescartadas = new Set(descartes.map(d => d.propuesta).filter(Boolean));
  return props.filter(p => !yaDescartadas.has(p.id)).sort((a, b) => b.espera - a.espera || orden[a.confianza] - orden[b.confianza]);
};

/**
 * Ideas: lo que Lucía ve que se repite y te conviene cambiar. Cada una {id, titulo, detalle}.
 */
export const ideasLucia = ({ solicitudes = [] } = {}, hoy) => {
  const ideas = [];
  const vivas = solicitudes.filter(VIVA);
  const recientes = vivas.filter(s => dias(s.fechaEnvio || s.createdAt, hoy) <= 60);
  // Proyectos que piden mucho sin receta: que se arme la receta en GeoCost.
  const sinRec = {};
  recientes.forEach(s => (s.lineas || []).forEach(l => { if (l.sinReceta) (sinRec[s.projectCode] ||= new Set()).add(palabras(l.descripcion).slice(0, 2).join(" ")); }));
  Object.entries(sinRec).filter(([, set]) => set.size >= 4).sort((a, b) => b[1].size - a[1].size).slice(0, 2).forEach(([p, set]) =>
    ideas.push({ id: `idea-receta-${p}`, titulo: `Armar la receta de ${p}`, detalle: `En 60 días pidieron ${set.size} materiales distintos sin receta (${[...set].slice(0, 4).join(", ")}…). Con la receta en GeoCost yo podría avisarte cuando algo se sale del presupuesto, y ellos no tendrían que justificar cada cosa.` }));
  // Lo mismo pedido en varios proyectos a la vez: comprarlo junto.
  const abiertas = [];
  vivas.forEach(s => (s.lineas || []).filter(l => ["pendiente_coord", "revision_almacen", "por_cotizar"].includes(l.estado)).forEach(l => abiertas.push({ s, l })));
  const usados = new Set();
  abiertas.forEach((a, i) => {
    if (usados.has(i)) return;
    const igual = abiertas.map((b, j) => ({ b, j })).filter(({ b, j }) => j !== i && !usados.has(j) && b.s.projectCode !== a.s.projectCode && mismoMaterial(b.l.descripcion, a.l.descripcion));
    const proys = new Set([a.s.projectCode, ...igual.map(({ b }) => b.s.projectCode)]);
    if (proys.size >= 2) { usados.add(i); igual.forEach(({ j }) => usados.add(j)); ideas.push({ id: `idea-junto-${palabras(a.l.descripcion).slice(0, 3).join("-")}`, titulo: `Cotizar junto: ${a.l.descripcion}`, detalle: `Lo están pidiendo ${proys.size} proyectos a la vez (${[...proys].join(", ")}). Si Mateo lo cotiza en una sola compra, se puede pedir mejor precio y un solo viaje.` }); }
  });
  // Ingenieros que mandan cosas fuera de presupuesto sin decir para qué.
  const sinJust = {};
  recientes.forEach(s => (s.lineas || []).forEach(l => { if (l.fueraPresupuesto && !l.sinReceta && !String(l.justificacion || "").trim()) sinJust[s.residente] = (sinJust[s.residente] || 0) + 1; }));
  Object.entries(sinJust).filter(([, k]) => k >= 3).forEach(([u, k]) => ideas.push({ id: `idea-just-${u}`, titulo: `Hablar con ${nombreCorto(u)} sobre las justificaciones`, detalle: `En 60 días mandó ${k} cosas fuera de la receta sin decir para qué. Un recordatorio corto ahorra idas y vueltas.` }));
  // Cuánto se tardan las aprobaciones.
  const tiempos = [];
  solicitudes.forEach(s => (s.audit || []).filter(a => a.action === "aprobar_coord" && dias(a.at, hoy) <= 60).forEach(a => tiempos.push(dias(s.fechaEnvio || s.createdAt, a.at))));
  if (tiempos.length >= 5) {
    const prom = tiempos.reduce((x, y) => x + y, 0) / tiempos.length;
    if (prom >= 1.5) ideas.push({ id: "idea-tiempo", titulo: "Que yo te traiga las propuestas cada mañana", detalle: `En 60 días, tus aprobaciones tardaron ${prom.toFixed(1)} días en promedio desde que el ingeniero mandó la solicitud. Si cada mañana revisás mis propuestas acá (son un toque cada una), Compras arranca el mismo día.` });
  }
  return ideas;
};

/**
 * Aplica una propuesta aprobada sobre la solicitud FRESCA. Devuelve {ok, sol, error, hechas}.
 * Solo toca las líneas que SIGUEN esperando al Coordinador (si alguien ya las trabajó, no las pisa).
 */
export const aplicarPropuestaEnSolicitud = (sol, prop, { por = "", rol = "", at = "", motivo } = {}) => {
  if (!sol || sol.id !== prop.solId) return { ok: false, error: "La solicitud ya no está." };
  if (!VIVA(sol)) return { ok: false, error: `La ${sol.folio} ya está ${sol.estado}.` };
  const ids = new Set(prop.lineas.map(l => l.id));
  let lineas = sol.lineas || [], hechas = 0; const audit = [];
  const texto = String(motivo ?? prop.motivo ?? "").trim();
  if (prop.accion === "devolver" && texto.length < 3) return { ok: false, error: "Escribí el motivo que va a ver el ingeniero." };
  lineas.forEach(l => {
    if (!ids.has(l.id) || l.estado !== "pendiente_coord") return;
    const r = prop.accion === "aprobar"
      ? aplicarAccionLinea(l, "aprobar_coord", { sinAlmacen: !!sol.sinAlmacen })
      : aplicarAccionLinea(l, "rechazar", { motivo: texto });
    if (!r.ok) return;
    hechas++;
    lineas = lineas.map(x => x.id === l.id ? r.linea : x);
    audit.push({ action: prop.accion === "aprobar" ? "aprobar_coord" : "rechazar", by: por, role: rol, at,
      note: prop.accion === "aprobar" ? `${l.descripcion}: aprobado → ${sol.sinAlmacen ? "compras" : "almacén"} (propuesta de Lucía, Recepción)` : `${l.descripcion}: rechazada · ${texto} (propuesta de Lucía, Recepción)`,
      lineaId: l.id, de: l.estado, a: r.linea.estado, propuestaDe: "lucia" });
  });
  if (!hechas) return { ok: false, error: "Esas líneas ya no esperan tu visto bueno (alguien las trabajó)." };
  const s2 = { ...sol, lineas, audit: [...(sol.audit || []), ...audit] };
  return { ok: true, hechas, sol: { ...s2, estado: estadoCabecera(s2) } };
};
