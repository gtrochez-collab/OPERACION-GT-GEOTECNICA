// OFICINA VIRTUAL (22-dic-2026, Gerson: "una oficinita por departamento, con
// el dibujo bonito; empecemos con la de Compras y las demás vacías").
// Lógica PURA del agente de Compras: lee GeoSupply (sp-solicitudes,
// sp-cotizaciones) y GeoShopping (cp-purchases) y devuelve lo que encontró.
// NO escribe nada: solo propone; las personas deciden en su módulo.
// Pruebas: tests/oficina-calc.test.mjs

const ABIERTA = ["pendiente_coord", "revision_almacen", "por_cotizar", "cotizada"];
const DIA = 86400000;

const nrm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const VACIAS = new Set(["de", "del", "la", "el", "y", "en", "para", "con", "por", "los", "las", "un", "una", "grado", "lance", "unidad", "bolsa", "rollo", "m3", "m", "9m"]);
/** Palabras que dicen QUÉ es el material ("cemento", "varilla", "no5"…). */
export const palabras = (t) => nrm(t).replace(/no\.\s*/g, "no").replace(/[^a-z0-9/ ]+/g, " ").split(/\s+/).filter(w => w.length > 1 && !VACIAS.has(w));

/** Días enteros entre dos instantes (hora de Honduras no importa: es un conteo grueso). */
export const diasEntre = (desde, ahora) => {
  const a = new Date(desde).getTime(), b = new Date(ahora).getTime();
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.floor((b - a) / DIA)) : 0;
};

/** Desde cuándo la línea está en su estado actual (la última entrada del audit que la llevó ahí). */
export const desdeEstado = (sol, linea) => {
  const hits = (sol.audit || []).filter(a => a.lineaId === linea.id && a.a === linea.estado);
  return (hits.length ? hits[hits.length - 1].at : null) || sol.fechaEnvio || sol.createdAt;
};

/** ¿Dos líneas piden lo mismo? La primera palabra (el material) igual y la mitad de las demás compartidas. */
export const mismoMaterial = (a, b) => {
  const pa = palabras(a), pb = palabras(b);
  if (!pa.length || !pb.length || pa[0] !== pb[0]) return false;
  // La primera medida manda: varilla No.5 y varilla No.3 son cosas distintas.
  const na = pa.filter(w => /\d/.test(w)), nb = pb.filter(w => /\d/.test(w));
  if (na.length && nb.length && na[0] !== nb[0]) return false;
  const sb = new Set(pb), comunes = pa.filter(w => sb.has(w)).length;
  return comunes / Math.min(pa.length, pb.length) >= 0.5;
};

/**
 * Lo que encontró el agente de Compras. Cada hallazgo:
 * {id, tipo, nivel "rojo"|"ambar"|"info", titulo, detalle, folio, modulo}
 */
export const hallazgosCompras = ({ solicitudes = [], cotizaciones = [], purchases = [], ahora = new Date() } = {}) => {
  const out = [];
  const hoy = new Date(ahora).toISOString().slice(0, 10);
  const vivas = solicitudes.filter(s => !["borrador", "cancelada"].includes(s.estado));

  // 1 · Lo que lleva días esperando en Compras (por cotizar) o vencido en obra.
  vivas.forEach(s => (s.lineas || []).forEach(l => {
    if (l.estado !== "por_cotizar") return;
    const dias = diasEntre(desdeEstado(s, l), ahora);
    const vencida = s.fechaRequeridaObra && s.fechaRequeridaObra < hoy;
    if (dias < 3 && !vencida) return;
    out.push({
      id: `espera-${l.id}`, tipo: "espera", nivel: vencida || dias >= 7 ? "rojo" : "ambar", folio: s.folio, modulo: "geosupply",
      titulo: `${l.descripcion} · ${s.projectCode}`,
      detalle: `${dias} ${dias === 1 ? "día" : "días"} por cotizar${vencida ? ` · la obra lo necesitaba el ${s.fechaRequeridaObra}` : ""}`,
    });
  }));

  // 2 · El mismo material pedido dos veces para el mismo proyecto (lo del cemento de VSM).
  const abiertas = vivas.flatMap(s => (s.lineas || []).filter(l => ABIERTA.includes(l.estado)).map(l => ({ s, l })));
  const visto = new Set();
  abiertas.forEach((x, i) => abiertas.slice(i + 1).forEach(y => {
    if (x.s.id === y.s.id || x.s.projectCode !== y.s.projectCode || !mismoMaterial(x.l.descripcion, y.l.descripcion)) return;
    const k = [x.l.id, y.l.id].sort().join("|"); if (visto.has(k)) return; visto.add(k);
    out.push({
      id: `dup-${k}`, tipo: "duplicado", nivel: "rojo", folio: `${x.s.folio} · ${y.s.folio}`, modulo: "geosupply",
      titulo: `¿Pedido dos veces? ${x.l.descripcion}`,
      detalle: `${x.s.projectCode}: ${x.l.cantidad} en ${x.s.folio} y ${y.l.cantidad} en ${y.s.folio}`,
    });
  }));

  // 3 · Cotizaciones esperando aprobación.
  cotizaciones.filter(c => c.estado === "enviada").forEach(c => {
    const dias = diasEntre(c.enviadaAt || c.createdAt, ahora), rojo = c.evaluacion?.peor === "rojo";
    out.push({
      id: `cot-${c.id}`, tipo: "aprobar", nivel: rojo || dias >= 2 ? "rojo" : "ambar", folio: c.folio, modulo: "geosupply",
      titulo: `${c.folio} de ${c.provider || "—"} por aprobar`,
      detalle: `${c.projectCode || ""}${rojo ? " · precio en rojo" : ""} · ${dias === 0 ? "llegó hoy" : `espera hace ${dias} ${dias === 1 ? "día" : "días"}`}`,
    });
    // 4 · Renglones cuyo texto no es el material (lo de "Presupuesto corto").
    (c.lineas || []).forEach(l => {
      const ref = (c.evaluacion?.lineas || []).find(e => e.requestLineId === l.requestLineId)?.nombrePartida || "";
      if (!ref || !l.descripcion) return;
      const pr = new Set(palabras(ref));
      if (palabras(l.descripcion).some(w => pr.has(w))) return;
      out.push({
        id: `txt-${c.id}-${l.requestLineId}`, tipo: "texto", nivel: "ambar", folio: c.folio, modulo: "geosupply",
        titulo: `El renglón no dice qué material es`,
        detalle: `"${String(l.descripcion).slice(0, 60)}" en vez de ${ref}. Así pasaría a GeoShopping.`,
      });
    });
  });

  // 5 · Borradores que GeoSupply mandó a GeoShopping y nadie ha aprobado.
  purchases.filter(p => p.status === "borrador" && p.origenSupply).forEach(p => {
    const dias = diasEntre(p.createdAt, ahora);
    if (dias < 2) return;
    out.push({
      id: `bor-${p.id}`, tipo: "borrador", nivel: dias >= 7 ? "rojo" : "ambar", folio: p.codigo, modulo: "compras-operaciones",
      titulo: `${p.codigo || "Borrador"} · ${p.provider || "—"} sin aprobar`,
      detalle: `${p.projectCode || ""} · ${dias} días en borrador en GeoShopping`,
    });
  });

  const peso = { rojo: 0, ambar: 1, info: 2 };
  return out.sort((a, b) => peso[a.nivel] - peso[b.nivel]);
};

/** Cifras para la puerta de la oficina. */
export const resumenCompras = ({ solicitudes = [], cotizaciones = [], purchases = [] } = {}) => {
  const lineas = solicitudes.filter(s => !["borrador", "cancelada"].includes(s.estado)).flatMap(s => s.lineas || []);
  return {
    porCotizar: lineas.filter(l => l.estado === "por_cotizar").length,
    porAprobar: cotizaciones.filter(c => c.estado === "enviada").length,
    borradores: purchases.filter(p => p.status === "borrador" && p.origenSupply).length,
  };
};
