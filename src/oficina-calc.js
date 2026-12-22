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
export const palabras = (t) => nrm(t).replace(/no\.\s*/g, "no").replace(/\bn\.\s*(?=\d)/g, "no").replace(/(?:#|\bnum(?:ero)?\.?|\bno\s+)\s*(?=\d)/g, "no").replace(/[^a-z0-9/ ]+/g, " ").split(/\s+/).filter(w => w.length > 1 && !VACIAS.has(w));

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
      detalle: [dias >= 1 ? `${dias} ${dias === 1 ? "día" : "días"} por cotizar` : "", vencida ? `la obra lo necesitaba el ${s.fechaRequeridaObra.slice(8, 10)}/${s.fechaRequeridaObra.slice(5, 7)}` : ""].filter(Boolean).join(" · "),
    });
  }));

  // 2 · El mismo material pedido dos veces para el mismo proyecto (lo del cemento de VSM).
  const abiertas = vivas.flatMap(s => (s.lineas || []).filter(l => ABIERTA.includes(l.estado)).map(l => ({ s, l })));
  const visto = new Set();
  abiertas.forEach((x, i) => abiertas.slice(i + 1).forEach(y => {
    if (x.s.id === y.s.id || x.s.projectCode !== y.s.projectCode || !mismoMaterial(x.l.descripcion, y.l.descripcion)) return;
    const k = [x.l.id, y.l.id].sort().join("|"); if (visto.has(k)) return; visto.add(k);
    // 22-dic (Gerson): "pueden ser 2 solicitudes distintas". Solo parece repetido con la MISMA cantidad y pocos días de diferencia; si no, es un aviso suave.
    const separados = diasEntre(x.s.fechaEnvio || x.s.createdAt, y.s.fechaEnvio || y.s.createdAt) || diasEntre(y.s.fechaEnvio || y.s.createdAt, x.s.fechaEnvio || x.s.createdAt);
    const repetido = Number(x.l.cantidad) === Number(y.l.cantidad) && separados <= 3;
    out.push({
      id: `dup-${k}`, tipo: "duplicado", nivel: repetido ? "ambar" : "info", folio: `${x.s.folio} · ${y.s.folio}`, modulo: "geosupply",
      titulo: repetido ? `Parece repetido: ${x.l.descripcion}` : `También en otra solicitud: ${x.l.descripcion}`,
      detalle: repetido ? `${x.s.projectCode}: la misma cantidad (${x.l.cantidad}) en ${x.s.folio} y ${y.s.folio}, ${separados === 0 ? "el mismo día" : `con ${separados} ${separados === 1 ? "día" : "días"} de diferencia`}`
        : `${x.s.projectCode}: ${x.l.cantidad} en ${x.s.folio} y ${y.l.cantidad} en ${y.s.folio} — probablemente adicional`,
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

// ════════════════════════════════════════════════════════════════════════
// LA OFICINA COMPLETA (22-dic-2026, Gerson: "una oficina grande vista de
// arriba, interactiva, que se mueva como videojuego, estilo Apple"). Un agente
// por OFICIO, agrupados por zona. Cada uno devuelve sus hallazgos con el mismo
// formato de hallazgosCompras. Todo puro y de solo lectura.
// ════════════════════════════════════════════════════════════════════════
import { estadoPreventivo } from "./logistica-calc.js";
import { estadoServicio } from "./maquinaria-calc.js";
import { corteDe, traslapesDelCorte } from "./jornales-calc.js";
import { enviosPendientes } from "./suministro-calc.js";

const isoDia = (d) => new Date(d).toISOString().slice(0, 10);
const sumarDiasISO = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diasISO = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / DIA);
const fechaCorta = (iso) => { const [, m, d] = String(iso || "").split("-"); return d ? `${Number(d)}/${Number(m)}` : "—"; };
const H = (id, nivel, titulo, detalle, folio, modulo) => ({ id, nivel, titulo, detalle, folio: folio || "", modulo });

/** Las zonas del piso, en el orden en que se dibujan. */
export const ZONAS = [
  { id: "compras", nombre: "Compras" },
  { id: "logistica", nombre: "Logística" },
  { id: "rrhh", nombre: "Recursos Humanos" },
  { id: "direccion", nombre: "Coordinación de Operaciones" },
  { id: "almacen", nombre: "Almacén" },
];

const agPorPagar = ({ purchases = [], cxp = [] }, hoy) => {
  const out = [];
  purchases.filter(p => p.status === "borrador" && p.origenSupply).forEach(p => {
    const d = diasEntre(p.createdAt, hoy + "T23:00:00Z"); if (d < 2) return;
    out.push(H(`bor-${p.id}`, d >= 7 ? "rojo" : "ambar", `${p.codigo || "Borrador"} · ${p.provider || "—"}`, `${p.projectCode || ""} · ${d} días en borrador sin aprobar`, p.codigo, "compras-operaciones"));
  });
  purchases.filter(p => p.status === "validado" && p.treasuryStatus !== "pagada").forEach(p => {
    const d = diasISO(isoDia(p.createdAt), hoy); if (d < 14) return;
    out.push(H(`ven-${p.id}`, "rojo", `${p.codigo || "Solicitud"} · ${p.provider || "—"} sin pagar`, `${p.projectCode || ""} · cargada hace ${d} días`, p.codigo, "compras-operaciones"));
  });
  const porId = new Map(purchases.map(p => [p.id, p]));
  cxp.forEach(x => {
    const p = porId.get(x.purchaseId); if (!p || p.status === "finalizado" || !x.fecha || x.fecha >= hoy) return;
    out.push(H(`cxp-${x.id}`, "rojo", `Pago programado vencido · ${p.provider || "—"}`, `${p.codigo || ""} · tocaba el ${fechaCorta(x.fecha)}`, p.codigo, "compras-operaciones"));
  });
  return out;
};

const agCierre = ({ purchases = [] }, hoy) => {
  const limite = sumarDiasISO(hoy, -30);
  const sin = purchases.filter(p => p.status === "finalizado" && p.paidAt && String(p.paidAt).slice(0, 10) < limite && !(p.conta?.fileId || p.conta?.facturaFile || p.conta?.legacy));
  if (!sin.length) return [];
  const porProy = {}; sin.forEach(p => { porProy[p.projectCode || "Sin proyecto"] = (porProy[p.projectCode || "Sin proyecto"] || 0) + 1; });
  return Object.entries(porProy).sort((a, b) => b[1] - a[1]).map(([proy, n]) => H(`cierre-${proy}`, "ambar", proy, `${n} ${n === 1 ? "compra pagada" : "compras pagadas"} hace más de 30 días sin cerrar con conta`, "", "compras-operaciones"));
};

const agMaterial = ({ progs = [], cierres = [] }, hoy) => {
  const vig = {}; progs.filter(p => p && !p.anulada).forEach(p => { if (!vig[p.projectCode] || Number(p.numero) > Number(vig[p.projectCode].numero)) vig[p.projectCode] = p; });
  return Object.keys(vig).flatMap(short => {
    const ult = cierres.filter(c => c.projectCode === short).map(c => c.fecha).sort().pop();
    const d = ult ? diasISO(ult, hoy) : null;
    if (d !== null && d < 2) return [];
    return [H(`mat-${short}`, d === null || d >= 4 ? "rojo" : "ambar", short, ult ? `Sin registro del día desde el ${fechaCorta(ult)} (${d} días)` : "Nunca se ha registrado el día", "", "geosupply")];
  });
};

const agJornales = ({ jornaleros = [], corteActual = null }) => {
  const out = [];
  (traslapesDelCorte(corteActual?.proyectos || {})).forEach(t => {
    const j = jornaleros.find(x => x.id === t.id);
    out.push(H(`tras-${t.id}-${t.fecha}-${t.tipo}`, "rojo", `${j?.fullName || "Jornal"} · se pagaría doble`, `${t.tipo === "he" ? "Horas extra" : "Día"} del ${fechaCorta(t.fecha)} en ${t.proyectos.join(" y ")}`, "", "rrhh"));
  });
  jornaleros.filter(j => j.status !== "inactive" && !j.dniFrente).forEach(j => out.push(H(`dni-${j.id}`, "ambar", j.fullName || "Jornal", `Falta escanear la identidad${j.proyecto ? ` · ${j.proyecto}` : ""}`, "", "rrhh")));
  return out;
};

const agContratos = ({ emps = [], contratos = [] }, hoy) => {
  const activos = new Map(emps.filter(e => e.status === "active").map(e => [e.id, e]));
  const out = [];
  contratos.filter(c => c.status === "active" && c.endDate && activos.has(c.employeeId)).forEach(c => {
    const d = diasISO(hoy, String(c.endDate).slice(0, 10)), e = activos.get(c.employeeId);
    if (d > 30) return;
    out.push(H(`ct-${c.id}`, d <= 7 ? "rojo" : "ambar", e.fullName, d < 0 ? `Contrato vencido hace ${-d} días` : d === 0 ? "El contrato vence hoy" : `El contrato vence el ${fechaCorta(c.endDate)} (en ${d} días)`, "", "rrhh"));
  });
  return out;
};

const agSolicitudesRRHH = ({ solRRHH = [] }, hoy) => solRRHH.filter(s => ["pendiente", "en_revision"].includes(s.estado)).map(s => {
  const d = diasISO(isoDia(s.createdAt), hoy);
  return H(`rh-${s.id}`, d >= 3 ? "rojo" : "ambar", `${s.folio || ""} · ${s.tipo} de ${s.empNombre || "—"}`, `${s.estado === "en_revision" ? "En revisión" : "Por decidir"} · hace ${d} ${d === 1 ? "día" : "días"}`, s.folio, "rrhh");
});

const agEvaluaciones = ({ evalConfig = null, evaluaciones = [] }, hoy) => {
  const ciclo = (evalConfig?.ciclos || []).find(c => c.estado === "abierto"); if (!ciclo) return [];
  const vence = ciclo.fechaLimite || "";
  return (evalConfig.equipos || []).filter(e => e.habilitado).flatMap(e => {
    const total = (e.miembros || []).length, env = evaluaciones.filter(v => v.cicloId === ciclo.id && v.equipoId === e.id && v.estado === "enviada").length;
    if (!total || env >= total) return [];
    return [H(`ev-${e.id}`, vence && vence <= hoy ? "rojo" : "ambar", `${e.evaluadorNombre || e.evaluador} · ${e.nombre}`, `${env} de ${total} enviadas${vence ? ` · vence el ${fechaCorta(vence)}` : ""}`, "", "rrhh")];
  });
};

const agEnvios = ({ progs = [], items = [], cierres = [] }, hoy) => enviosPendientes({ progs, items, cierres, hoy }).map(e =>
  H(`env-${e.key}`, e.fecha <= hoy ? "rojo" : "ambar", `Mandar ${e.cantidad} ${e.material}`, `${e.short} · para ${e.fecha <= hoy ? "hoy" : "mañana"}`, "", "geosupply"));

const agFlota = ({ vehiculos = [] }, hoy) => {
  const out = [];
  vehiculos.filter(v => v.estado !== "fuera_servicio").forEach(v => {
    const p = estadoPreventivo(v, hoy);
    if (p.urgencia === "vencido") out.push(H(`pre-${v.id}`, "rojo", `${v.plate} · servicio vencido`, p.kmFalta !== null && p.kmFalta < 0 ? `Se pasó ${Math.round(-p.kmFalta).toLocaleString("es-HN")} km` : "Se pasó la fecha del servicio", v.plate, "logistica"));
    else if (p.urgencia === "pronto") out.push(H(`pre-${v.id}`, "ambar", `${v.plate} · servicio pronto`, p.kmFalta !== null ? `Faltan ${Math.round(p.kmFalta).toLocaleString("es-HN")} km` : `Faltan ${p.diasFalta} días`, v.plate, "logistica"));
    [["seguroVence", "Seguro"], ["revisionVence", "Revisión"]].forEach(([k, t]) => {
      if (!v[k]) return; const d = diasISO(hoy, String(v[k]).slice(0, 10)); if (d > 15) return;
      out.push(H(`${k}-${v.id}`, d < 0 ? "rojo" : "ambar", `${v.plate} · ${t}`, d < 0 ? `Vencido desde el ${fechaCorta(v[k])}` : `Vence el ${fechaCorta(v[k])}`, v.plate, "logistica"));
    });
  });
  return out;
};

const agMaquinas = ({ maquinas = [] }) => {
  const out = []; let sinPlan = 0;
  maquinas.forEach(m => {
    const s = estadoServicio(m, m.horometro);
    if (s.urgencia === "sin_plan") { sinPlan++; return; }
    if (s.urgencia === "vencido") out.push(H(`mq-${m.id}`, "rojo", `${m.nombre} · servicio vencido`, `Se pasó ${Math.round(-s.falta)} horas`, "", "maquinas"));
    else if (s.urgencia === "pronto") out.push(H(`mq-${m.id}`, "ambar", `${m.nombre} · servicio pronto`, `Faltan ${Math.round(s.falta)} horas`, "", "maquinas"));
  });
  if (sinPlan) out.push(H("mq-sinplan", "info", `${sinPlan} ${sinPlan === 1 ? "máquina" : "máquinas"} sin plan de mantenimiento`, "Falta cargar el intervalo y el último servicio en GeoMachinery", "", "maquinas"));
  return out;
};

const agTransporte = ({ solLog = [] }, hoy) => solLog.filter(s => s.estado === "pendiente").map(s =>
  H(`lg-${s.id}`, !s.fecha || s.fecha <= hoy ? "rojo" : "ambar", `${s.folio || ""} · ${String(s.tipo || "").replace(/_/g, " ")}`, `${s.proyecto || s.destino || ""}${s.fecha ? ` · para el ${fechaCorta(s.fecha)}` : ""} · sin atender`, s.folio, "logistica"));

// ── Recepción: lo que pidieron los ingenieros y espera al coordinador ──
// ⚠ Solo solicitudes VIVAS: una cancelada por el ingeniero deja sus líneas en
// pendiente_coord para siempre (22-dic: 3 de los 4 avisos de Lucía eran canceladas).
const vivasDe = (d) => (d.solicitudes || []).filter(s => !["borrador", "cancelada"].includes(s.estado));
const agRecepcion = (d, hoy) => {
  const out = hallazgosCompras({ ...d, ahora: hoy + "T18:00:00Z" }).filter(x => x.tipo === "duplicado");
  vivasDe(d).forEach(s => {
    const ls = (s.lineas || []).filter(l => l.estado === "pendiente_coord"); if (!ls.length) return;
    const dias = diasISO(isoDia(s.fechaEnvio || s.createdAt), hoy);
    const fuera = ls.filter(l => l.fueraPresupuesto || l.sinReceta).length, excede = ls.filter(l => l.excedeSaldo).length;
    const sinJust = ls.filter(l => (l.fueraPresupuesto || l.sinReceta || l.excedeSaldo) && !String(l.justificacion || "").trim()).length;
    const notas = [fuera ? `${fuera} fuera del presupuesto` : "", excede ? `${excede} ${excede === 1 ? "pasa" : "pasan"} el saldo` : "", sinJust ? `${sinJust} sin justificación` : ""].filter(Boolean);
    out.push(H(`rec-${s.id}`, dias >= 2 || sinJust ? "rojo" : "ambar", `${s.folio} · ${s.projectCode}`,
      `${ls.length} ${ls.length === 1 ? "línea espera" : "líneas esperan"} tu visto bueno · ${dias === 0 ? "llegó hoy" : `hace ${dias} ${dias === 1 ? "día" : "días"}`} · ${s.residente || ""}${notas.length ? ` · ${notas.join(", ")}` : ""}`, s.folio, "geosupply"));
  });
  return out;
};

// ── Auditor: que lo que se va a pagar sea el mejor precio ──────────────
const provIgual = (a, b) => palabras(a).join(" ") === palabras(b).join(" ");
const agAuditor = (d, hoy) => {
  const cots = d.cotizaciones || [], out = [];
  const todas = hallazgosCompras({ ...d, ahora: hoy + "T18:00:00Z" });
  out.push(...todas.filter(x => x.tipo === "aprobar"));
  const hace = (c) => diasISO(isoDia(c.aprobadoAt || c.enviadaAt || c.createdAt), hoy);
  const base = cots.filter(c => c.estado === "aprobada" && hace(c) <= 120);
  const borradores = new Map((d.purchases || []).filter(p => p.status === "borrador" && p.origenSupply).map(p => [p.origenSupply?.cotizacionId || p.origenSupply?.quoteId || p.id, p]));
  // Se auditan las que todavía se pueden frenar: por aprobar, o aprobadas cuyo pago sigue en borrador.
  const enJuego = cots.filter(c => c.estado === "enviada" || (c.estado === "aprobada" && hace(c) <= 10));
  enJuego.forEach(c => {
    (c.lineas || []).forEach((l, i) => {
      const pu = Number(l.puLps) || 0; if (!pu || !l.descripcion) return;
      let mejor = null;
      base.forEach(o => {
        if (o.id === c.id || provIgual(o.provider, c.provider)) return;
        (o.lineas || []).forEach(m => {
          const pm = Number(m.puLps) || 0;
          if (!pm || m.unidad !== l.unidad || !mismoMaterial(m.descripcion, l.descripcion)) return;
          if (pm < pu * .9 && (!mejor || pm < mejor.pu)) mejor = { pu: pm, prov: o.provider, folio: o.folio, fecha: isoDia(o.aprobadoAt || o.createdAt) };
        });
      });
      if (mejor) out.push(H(`aud-${c.id}-${i}`, c.estado === "enviada" ? "rojo" : "ambar", `${l.descripcion} · ${c.provider}`,
        `L ${pu.toLocaleString("es-HN")} por ${l.unidad} · ${mejor.prov} lo dio a L ${mejor.pu.toLocaleString("es-HN")} el ${fechaCorta(mejor.fecha)} (${Math.round((1 - mejor.pu / pu) * 100)} % menos)`, c.folio, "geosupply"));
    });
    const ev = c.evaluacion;
    if (c.estado === "enviada" && ev?.peor === "rojo") out.push(H(`aud-rojo-${c.id}`, "rojo", `${c.folio} · ${c.provider}`, "Viene más cara que el presupuesto del proyecto", c.folio, "geosupply"));
  });
  const vistos = new Set(); return out.filter(h => !vistos.has(h.id) && vistos.add(h.id));
};

// ── Almacén: pedidos del campo que esperan revisión o despacho ─────────
const agPedidos = (d, hoy) => {
  const out = [];
  vivasDe(d).forEach(s => {
    const rev = (s.lineas || []).filter(l => l.estado === "revision_almacen"), pen = (s.lineas || []).filter(l => l.estado === "plantel_pendiente");
    const dias = diasISO(isoDia(s.fechaEnvio || s.createdAt), hoy), vence = s.fechaRequeridaObra && s.fechaRequeridaObra <= hoy;
    const lista = (ls) => ls.slice(0, 3).map(l => `${l.cantidad} ${l.unidad || ""} ${l.descripcion}`.replace(/\s+/g, " ")).join(" · ") + (ls.length > 3 ? ` · y ${ls.length - 3} más` : "");
    if (rev.length) out.push(H(`ped-rev-${s.id}`, vence || dias >= 2 ? "rojo" : "ambar", `${s.folio} · ${s.projectCode} · revisar si hay`, lista(rev), s.folio, "geosupply"));
    if (pen.length) out.push(H(`ped-pen-${s.id}`, vence || dias >= 2 ? "rojo" : "ambar", `${s.folio} · ${s.projectCode} · mandar del plantel`, lista(pen), s.folio, "geosupply"));
  });
  return out;
};

/** Las TAREAS (reglas) que hacen los agentes. Un agente puede tener varias. */
// Lo que Ana todavía tiene que cotizar, con lo que haría una compradora: a quién pedírselo y qué pasa si lleva demasiado.
const agFaltaCotizar = (d, hoy) => {
  const saber = saberCompras(d), out = [];
  vivasDe(d).forEach(s => (s.lineas || []).forEach(l => {
    if (l.estado !== "por_cotizar") return;
    const dias = diasEntre(desdeEstado(s, l), hoy + "T18:00:00Z");
    const vencida = s.fechaRequeridaObra && s.fechaRequeridaObra < hoy;
    // ¿Ya se había cotizado y volvió? (cotización rechazada, Finanzas la devolvió…): eso cambia lo que hay que hacer.
    const hist = (s.audit || []).filter(x => x.lineaId === l.id);
    const ultima = hist[hist.length - 1];
    const volvio = ultima && ["devolver_cot", "devuelta_finanzas"].includes(ultima.action) ? ultima : null;
    const total = diasEntre(s.fechaEnvio || s.createdAt, hoy + "T18:00:00Z");
    if (dias < 2 && !vencida && !volvio) return;
    const lista = dondeCotizar(l.descripcion, saber, d.providers || []), bar = masBarato(lista);
    const lps = (v) => `L ${Number(v).toLocaleString("es-HN", { maximumFractionDigits: v < 100 ? 2 : 0 })}`;
    const porqueVolvio = volvio ? (String(volvio.note || "").match(/\(([^)]+)\)\s*$/)?.[1] || "") : "";
    const sugerencia = volvio && /caja/i.test(porqueVolvio) ? "Finanzas dijo que se compra desde caja: confirmalo con Ana y, si ya se pagó así, que se cierre en GeoSupply."
      : volvio && volvio.action === "devolver_cot" ? (() => {
        const folio = (String(volvio.note || "").match(/CTZ-\d{4}-\d+/) || [""])[0];
        const prov = String((d.cotizaciones || []).find(x => x.folio === folio)?.provider || "").trim();
        const otros = lista.filter(r => provClave(r.proveedor) !== provClave(prov)).slice(0, 2).map(r => r.proveedor);
        return `Se rechazó la ${folio}${prov ? ` de ${prov}` : ""}: hay que pedir otra cotización${otros.length ? ` (${otros.join(" o ")})` : prov ? " a otro proveedor" : ""}.`;
      })()
      : dias > 30 ? "Lleva más de un mes: o se compró por fuera o ya no se necesita. Preguntale al ingeniero y, si ya no va, que la cancele."
      : !lista.length ? (/manten|servicio|repar/i.test(l.descripcion) ? "Es un servicio: hay que pedirlo al taller o al proveedor de siempre de ese equipo." : "Nunca lo hemos comprado: hay que buscar proveedor.")
      : `Pedíselo a ${lista[0].proveedor}${bar && bar.proveedor !== lista[0].proveedor ? ` y a ${bar.proveedor} (el más barato, ${lps(bar.puUltimo)}/${bar.unidad})` : lista[0].puUltimo >= 1 ? ` (último ${lps(lista[0].puUltimo)}/${lista[0].unidad})` : ""}.`;
    out.push({
      id: `espera-${l.id}`, tipo: "espera", nivel: vencida || dias >= 7 ? "rojo" : "ambar", folio: s.folio, modulo: "geosupply",
      titulo: `${l.descripcion}`,
      detalle: `${s.projectCode} · ${s.folio} · ${Number(l.cantidad).toLocaleString("es-HN")} ${l.unidad || ""} · ${volvio ? `pedido hace ${total} días; volvió a cotizarse ${dias === 0 ? "hoy" : `hace ${dias} ${dias === 1 ? "día" : "días"}`}` : `${dias} ${dias === 1 ? "día" : "días"} sin cotizar`}${vencida ? ` · la obra lo quería el ${s.fechaRequeridaObra.slice(8, 10)}/${s.fechaRequeridaObra.slice(5, 7)}` : ""}`,
      sugerencia, dias: volvio ? total : dias,
    });
  }));
  return out.sort((a, b) => b.dias - a.dias);
};

export const TAREAS = {
  recepcion: { nombre: "Recepción", fn: agRecepcion },
  cotizaciones: { nombre: "Falta cotizar", fn: (d, hoy) => [...agFaltaCotizar(d, hoy), ...hallazgosCompras({ ...d, ahora: hoy + "T18:00:00Z" }).filter(x => x.tipo === "texto")] },
  auditor: { nombre: "Auditoría", fn: agAuditor },
  porpagar: { nombre: "Por pagar", fn: agPorPagar },
  cierre: { nombre: "Cierre contable", fn: agCierre },
  flota: { nombre: "Flota", fn: agFlota },
  transporte: { nombre: "Transporte", fn: agTransporte },
  maquinas: { nombre: "Maquinaria", fn: agMaquinas },
  asistencia: { nombre: "Asistencia", proximamente: true },
  horasextra: { nombre: "Horas extra", proximamente: true },
  jornales: { nombre: "Jornales", fn: agJornales },
  contratos: { nombre: "Contratos", fn: agContratos },
  evaluaciones: { nombre: "Evaluaciones", fn: agEvaluaciones },
  solrrhh: { nombre: "Solicitudes", fn: agSolicitudesRRHH },
  pedidos: { nombre: "Pedidos del campo", fn: agPedidos },
  envios: { nombre: "Envíos", fn: agEnvios },
  material: { nombre: "Material en obra", fn: agMaterial },
};

/** Los agentes (22-dic, Gerson: "no me sale tener tantos empleados; uno que haga lo de varios"):
 * 8 personas, cada una con sus tareas. En Compras, el que compra no es el que controla. */
export const DEF_AGENTES = [
  { id: "lucia", persona: "Lucía", zona: "compras", nombre: "Compras", color: "#E8762D", tareas: ["recepcion", "cotizaciones"],
    oficio: "Recibe lo que piden los ingenieros, lo cotiza y coordina con el proveedor. Te propone qué aprobar y qué devolver." },
  { id: "andres", persona: "Andrés", zona: "compras", nombre: "Control y pagos", color: "#1D1D1F", tareas: ["auditor", "porpagar", "cierre"],
    oficio: "Audita que se compre al mejor precio, cuida lo que hay que cargarle a la Lic. Carolina y que todo se cierre con conta." },
  { id: "elena", persona: "Elena", zona: "rrhh", nombre: "Asistencia y jornales", color: "#D9A13B", tareas: ["jornales", "asistencia", "horasextra"],
    oficio: "Jornales (que nadie se pague doble y que tengan su identidad). Pronto: la hoja de asistencia con GeoClock y las horas extra que valida Ana." },
  { id: "isabel", persona: "Isabel", zona: "rrhh", nombre: "Contratos y evaluaciones", color: "#5E8FD8", tareas: ["contratos", "evaluaciones"],
    oficio: "Contratos vencidos o por vencer, y qué jefe no ha enviado las evaluaciones de su equipo." },
  { id: "daniela", persona: "Daniela", zona: "rrhh", nombre: "Solicitudes", color: "#E86B8A", tareas: ["solrrhh"],
    oficio: "Vacaciones, permisos, constancias y reportes que esperan decisión." },
  { id: "diego", persona: "Diego", zona: "logistica", nombre: "Logística", color: "#5E8FD8", tareas: ["flota", "transporte", "maquinas"],
    oficio: "La flota (servicios, seguros y revisiones), las solicitudes de transporte y el mantenimiento de las máquinas." },
  { id: "marcos", persona: "Marcos", zona: "almacen", nombre: "Pedidos e inventario", color: "#E8762D", tareas: ["pedidos"],
    oficio: "Lo que pide el campo: revisar si hay en el almacén o mandarlo del plantel." },
  { id: "julia", persona: "Julia", zona: "almacen", nombre: "Envíos y obra", color: "#34A37A", tareas: ["envios", "material"],
    oficio: "Lo que hay que mandar según la planificación, y que cada proyecto registre lo que llegó y lo que quedó." },
];

/** Los vehículos para dibujarlos en el patio: forma, color y si algo está vencido. */
export const flotaPatio = (vehiculos = [], hoy = isoDia(new Date())) => vehiculos.map(v => {
  const t = `${v.type || ""} ${v.brand || ""} ${v.model || ""}`.toUpperCase();
  const forma = /MOTO/.test(t) ? "moto" : /LOWBOY/.test(t) ? "lowboy" : /MIXER/.test(t) ? "mixer"
    : /H100|K2700/.test(t) && !/DOBLE/.test(t) ? "camioncito" : /CAMION(?!ETA)|KENWORTH/.test(t) ? "camion"
    : /PATHFINDER|TUCSON|WRANGLER|BRONCO/.test(t) ? "suv" : "pickup";
  const c = String(v.color || "").toUpperCase();
  const color = /ROJO/.test(c) ? "#D9483B" : /VERDE/.test(c) ? "#4E9A6B" : /ANARANJ|NARANJ/.test(c) ? "#E8762D" : /NEGRO/.test(c) ? "#3A3A3C"
    : /AZUL GRIS/.test(c) ? "#8FA3B8" : /AZUL/.test(c) ? "#2F4E7E" : /GRIS/.test(c) ? "#A7A7AD" : "#F7F7F9";
  let urgencia = "ok"; try { urgencia = estadoPreventivo(v, hoy).urgencia; } catch { /* sin plan */ }
  return { id: v.id, plate: v.plate || "", nombre: [v.brand, v.model].filter(Boolean).join(" ").trim(), forma, color, estado: v.estado || "operativo", urgencia };
});

export const estadoAgente = (hallazgos, proximamente) => proximamente ? "proximamente" : hallazgos.some(h => h.nivel === "rojo") ? "te_necesita" : hallazgos.length ? "atento" : "al_dia";

/** Corre todos los agentes (cada uno, sus tareas). Una tarea que falle no tumba a las demás. */
export const correrAgentes = (datos = {}, hoy = isoDia(new Date())) => DEF_AGENTES.map(a => {
  const peso = { rojo: 0, ambar: 1, info: 2 };
  let hallazgos = []; const errores = [], tareas = [];
  a.tareas.forEach(tid => {
    const t = TAREAS[tid]; let hs = [];
    if (!t.proximamente) { try { hs = (t.fn(datos, hoy) || []).map(h => ({ ...h, tarea: tid, tareaNombre: t.nombre })); } catch (e) { errores.push(`${t.nombre}: ${e?.message || e}`); } }
    tareas.push({ id: tid, nombre: t.nombre, proximamente: !!t.proximamente, n: hs.length, rojos: hs.filter(h => h.nivel === "rojo").length });
    hallazgos.push(...hs);
  });
  const vistos = new Set(); hallazgos = hallazgos.filter(h => !vistos.has(h.id) && vistos.add(h.id)).sort((x, y) => peso[x.nivel] - peso[y.nivel]);
  const todasProx = a.tareas.every(tid => TAREAS[tid].proximamente);
  const error = errores.length ? errores.join(" · ") : null;
  return { id: a.id, persona: a.persona, zona: a.zona, nombre: a.nombre, oficio: a.oficio, color: a.color, tareas, hallazgos, error, estado: error && !hallazgos.length ? "atento" : estadoAgente(hallazgos, todasProx) };
});

/** Las keys que necesita la oficina (la del corte de jornales cambia cada 14 días). */
export const keysOficina = (hoy) => ({
  solicitudes: "sp-solicitudes", cotizaciones: "sp-cotizaciones", purchases: "cp-purchases", cxp: "cp-cxp",
  progs: "sp-programaciones", cierres: "sp-cierres", items: "inv-items",
  jornaleros: "hr-jornaleros", corteActual: `hr-jornal-${corteDe(hoy).id}`,
  emps: "hr-emps5", contratos: "hr-contracts", solRRHH: "hr-solicitudes", evalConfig: "hr-eval-config", evaluaciones: "hr-evaluaciones",
  vehiculos: "lg-vehicles", solLog: "lg-solicitudes", maquinas: "mq-machines",
  decisiones: "of-decisiones", providers: "cp-providers",
});

const CAT_INV = { materiales: "Materiales", mobiliario: "Mobiliario", otros: "Otros", computo: "Cómputo", insumos_perforacion: "Insumos de perforación", herramientas: "Herramientas", epp: "EPP" };
/** Lo que se ve al tocar los racks: el inventario resumido y lo que hay en el Almacén Central. */
export const inventarioOficina = (items = []) => {
  const vivos = (items || []).filter(i => i && !i.eliminado);
  const porCat = {}; vivos.forEach(i => { porCat[i.categoria || "otros"] = (porCat[i.categoria || "otros"] || 0) + 1; });
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([k, n]) => H(`inv-cat-${k}`, "info", CAT_INV[k] || k, `${n} ${n === 1 ? "artículo" : "artículos"} en todas las ubicaciones`, "", "geoinventory"));
  const alm = vivos.filter(i => i.ubicacionId === "almacen").sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"))
    .map(i => H(`inv-${i.id}`, "info", i.nombre || "Sin nombre", ["Almacén Central", i.cantidad != null && i.cantidad !== "" ? `${i.cantidad} ${i.unidad || ""}`.trim() : "", i.marca].filter(Boolean).join(" · "), i.codigo, "geoinventory"));
  return { id: "inventario", zona: "almacen", titulo: "Inventario", nombre: "Inventario", sinPuesto: true, color: "#C9A477", estado: "al_dia", error: null,
    oficio: `${vivos.length} artículos en GeoInventory. Abajo, el resumen por categoría y lo que está en el Almacén Central. Tocá cualquiera para abrir GeoInventory.`, hallazgos: [...cats, ...alm] };
};

// ── El chat con cada agente (sin IA todavía: entiende preguntas sencillas sobre lo que encontró) ──
const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const lista = (hs, n = 5) => hs.slice(0, n).map(h => `• ${h.titulo}${h.detalle ? ` — ${h.detalle}` : ""}`).join("\n") + (hs.length > n ? `\n…y ${hs.length - n} más.` : "");
export const responderAgente = (a, pregunta) => {
  const q = norm(pregunta).trim(), yo = a.persona || "tu agente", hs = a.hallazgos || [];
  const rojos = hs.filter(h => h.nivel === "rojo"), ambar = hs.filter(h => h.nivel === "ambar");
  if (a.estado === "proximamente") return { texto: `Hola, soy ${yo}. Todavía no empiezo a trabajar: ${a.oficio.charAt(0).toLowerCase() + a.oficio.slice(1)}` };
  if (!q) return { texto: "" };
  if (/^(hola|buen|que tal|hey|saludos)/.test(q)) return { texto: hs.length ? `Hola, soy ${yo} (${a.nombre}). Tengo ${hs.length} ${hs.length === 1 ? "cosa" : "cosas"} para vos${rojos.length ? `, ${rojos.length} urgentes` : ""}. Preguntame "qué es lo más urgente", "resumen" o el nombre de un proyecto.` : `Hola, soy ${yo} (${a.nombre}). Hoy todo está en orden por acá.` };
  if (/(que haces|quien sos|quien eres|tu trabajo|de que te encargas|ayuda|que podes|que puedes)/.test(q)) return { texto: `Soy ${yo}. ${a.oficio}\nPodés preguntarme: "resumen", "lo más urgente", "lo más viejo", el nombre de un proyecto o proveedor, o "abrí el módulo".` };
  if (a.manual) { const m = a.manual(pregunta); if (m) return m; }
  if (a.saber && /(donde|quien|proveedor|cotiz|vende|venden|compramos|compro|precio|cuanto cuesta|cuanto vale)/.test(q)) {
    const PARAR = new Set("donde quien quienes proveedor proveedores cotizo cotizamos cotizar cotiza se lo la los las le vende venden compramos compro comprar precio precios cuanto cuesta vale el de del un una me dame decime sabes hay que para por con a en y o es esta mejor barato".split(" "));
    const mat = q.split(/[^a-z0-9#/."-]+/).filter(w => w && !PARAR.has(w)).join(" ");
    if (!mat) return { texto: `Decime qué material, por ejemplo: "¿dónde cotizo varilla #5?"` };
    const lista = dondeCotizar(mat, a.saber, a.proveedores, true);
    if (!lista.length) return { texto: `No tengo registro de "${mat}": nunca lo hemos cotizado ni comprado en el sistema. Sería un proveedor nuevo.` };
    return { texto: `${lista[0].material}:\n${lista.map((r, i) => `${i ? "•" : "★"} ${r.proveedor} — ${r.compras ? `${r.compras} ${r.compras === 1 ? "compra" : "compras"}` : "solo cotizó"}${r.puUltimo ? `, último ${Lps(r.puUltimo)}${r.unidad ? `/${r.unidad}` : ""} (${String(r.ultimaAt).slice(8, 10)}/${String(r.ultimaAt).slice(5, 7)})` : ""}${r.puMin && r.puMin < r.puUltimo * .97 ? `, el más bajo ${Lps(r.puMin)}` : ""}${r.telefono ? ` · ${r.telefono}` : ""}`).join("\n")}` };
  }
  if (/(propon|propuesta|que hago|recomend|que harias|decid)/.test(q)) { const ps = a.propuestas || []; return { texto: ps.length ? `Te tengo ${ps.length} ${ps.length === 1 ? "propuesta" : "propuestas"}:\n${ps.slice(0, 5).map(p => `• ${p.folio} · ${p.titulo} (confianza ${p.confianza})`).join("\n")}\nLas ves en la pestaña Propuestas: un toque y queda.` : "Por ahora no tengo nada que proponerte." }; }
  if (/(idea|mejorar|mejora|que cambiarias|sugerencia)/.test(q)) { const is = a.ideas || []; return { texto: is.length ? is.map(i => `• ${i.titulo}: ${i.detalle}`).join("\n") : "Todavía no veo nada que cambiaría. Te aviso cuando note algo que se repite." }; }
  if (/(abri|abre|abrir|llevame|ir al modulo|ver en el sistema)/.test(q)) { const m = hs[0]?.modulo; return m ? { texto: "Te llevo.", abrir: m } : { texto: "No tengo nada abierto para llevarte." }; }
  if (/(urgent|rojo|importante|primero|prioridad|necesita)/.test(q)) return { texto: rojos.length ? `Lo urgente (${rojos.length}):\n${lista(rojos)}` : "No hay nada urgente. " + (ambar.length ? `Hay ${ambar.length} para estar atento.` : "") };
  if (/(viej|antig|mas tiempo|lleva mas)/.test(q)) {
    const dias = (h) => Number((String(h.detalle).match(/(\d+)\s*d[ií]as?/) || [])[1] || 0);
    const orden = [...hs].sort((x, y) => dias(y) - dias(x)).filter(h => dias(h) > 0);
    return { texto: orden.length ? `Lo que más lleva esperando:\n${lista(orden, 3)}` : "No tengo fechas para ordenarlas por antigüedad." };
  }
  if (/(resumen|cuant|como vamos|como esta|estado|todo|lista)/.test(q)) return { texto: hs.length ? `Tengo ${hs.length}: ${rojos.length} urgentes, ${ambar.length} para estar atento${hs.length - rojos.length - ambar.length ? ` y ${hs.length - rojos.length - ambar.length} informativas` : ""}.\n${lista(hs, 4)}` : "Todo en orden, no encontré nada." };
  if (/(gracias|ok|listo|perfecto|dale)/.test(q)) return { texto: "Con gusto. Sigo pendiente." };
  // Buscar por palabra: proyecto, proveedor, placa, persona, folio…
  const pal = q.split(/[^a-z0-9#\-]+/).filter(w => w.length >= 3 && !["que","los","las","del","con","hay","tiene","sobre","para","por","como","esta","de"].includes(w));
  const enc = pal.length ? hs.filter(h => pal.every(w => norm(`${h.titulo} ${h.detalle} ${h.folio}`).includes(w))) : [];
  if (enc.length) return { texto: `Encontré ${enc.length}:\n${lista(enc)}` };
  return { texto: pal.length ? `No tengo nada sobre "${pregunta.trim()}". Preguntame "resumen" o "lo más urgente".` : `Preguntame "resumen", "lo más urgente" o el nombre de un proyecto.` };
};

// ── Hablarle a todo el equipo a la vez: cada agente contesta lo suyo, solo los que tienen algo que decir ──
export const responderTodos = (agentes = [], pregunta) => {
  const q = norm(pregunta).trim();
  const vivos = (agentes || []).filter(a => a && !a.sinPuesto && a.estado !== "proximamente");
  const quien = (a) => ({ id: a.id, persona: a.persona || a.nombre, nombre: a.nombre });
  if (!q) return { texto: "", partes: [] };
  const rojosDe = (a) => (a.hallazgos || []).filter(h => h.nivel === "rojo");
  if (/^(hola|buen|que tal|hey|saludos|como estan|equipo)/.test(q) || /(resumen|como vamos|como esta|estado|reporte)/.test(q)) {
    const conAlgo = vivos.filter(a => (a.hallazgos || []).length).sort((x, y) => rojosDe(y).length - rojosDe(x).length || y.hallazgos.length - x.hallazgos.length);
    const alDia = vivos.filter(a => !(a.hallazgos || []).length).map(a => a.persona || a.nombre);
    return { texto: `${/^(hola|buen|que tal|hey|saludos)/.test(q) ? "¡Hola! " : ""}${conAlgo.length} ${conAlgo.length === 1 ? "tiene" : "tienen"} algo para vos${alDia.length ? `; ${alDia.join(", ")} ${alDia.length === 1 ? "está" : "están"} al día` : ""}.`,
      partes: conAlgo.map(a => { const r = rojosDe(a).length, n = a.hallazgos.length; return { ...quien(a), texto: `${n} ${n === 1 ? "cosa" : "cosas"}${r ? `, ${r} urgente${r === 1 ? "" : "s"}` : ""}. ${a.hallazgos[0].titulo}${n > 1 ? "…" : ""}` }; }) };
  }
  if (/(idea|mejorar|mejora|cambiar|sugerencia)/.test(q)) {
    const con = vivos.filter(a => (a.ideas || []).length);
    return { texto: con.length ? "Esto es lo que cambiaríamos:" : "Por ahora nadie ve algo que cambiar.", partes: con.map(a => ({ ...quien(a), texto: a.ideas.map(i => `• ${i.titulo}`).join("\n") })) };
  }
  if (/(propon|propuesta|que hago|recomend|decid)/.test(q)) {
    const con = vivos.filter(a => (a.propuestas || []).length);
    return { texto: con.length ? "Esto te proponemos:" : "Nadie tiene propuestas ahorita.", partes: con.map(a => ({ ...quien(a), texto: a.propuestas.slice(0, 4).map(p => `• ${p.folio} · ${p.titulo}`).join("\n") })) };
  }
  if (/(urgent|rojo|importante|prioridad|necesita|primero)/.test(q)) {
    const con = vivos.filter(a => rojosDe(a).length).sort((x, y) => rojosDe(y).length - rojosDe(x).length);
    return { texto: con.length ? `${con.length} ${con.length === 1 ? "tiene" : "tienen"} algo urgente:` : "Nadie tiene nada urgente ahorita.",
      partes: con.map(a => ({ ...quien(a), texto: lista(rojosDe(a), 2) })) };
  }
  if (/(gracias|ok|listo|perfecto|dale)/.test(q)) return { texto: "Con gusto. Seguimos pendientes.", partes: [] };
  if (/(quien|quienes|que hacen|ayuda|equipo)/.test(q)) return { texto: `Somos ${vivos.length} trabajando. Preguntanos "resumen", "lo urgente" o el nombre de un proyecto, proveedor, placa o persona y cada quien te dice lo suyo.`, partes: [] };
  const pal = q.split(/[^a-z0-9#\-]+/).filter(w => w.length >= 3 && !["que","los","las","del","con","hay","tiene","tienen","sobre","para","por","como","esta","de","algo","alguien","todos","saben"].includes(w));
  if (!pal.length) return { texto: `Preguntanos "resumen", "lo urgente" o el nombre de un proyecto.`, partes: [] };
  const partes = vivos.map(a => { const enc = (a.hallazgos || []).filter(h => pal.every(w => norm(`${h.titulo} ${h.detalle} ${h.folio}`).includes(w))); return enc.length ? { ...quien(a), texto: lista(enc, 3), n: enc.length } : null; }).filter(Boolean).sort((x, y) => y.n - x.n);
  return { texto: partes.length ? `${partes.length} ${partes.length === 1 ? "sabe" : "saben"} algo de "${pregunta.trim()}":` : `Nadie tiene nada sobre "${pregunta.trim()}".`, partes };
};

// ── Lo que sabe Lucía de compras: dónde se cotiza cada material ─────────
// Para decir DÓNDE se compra hay que ser más estricto: las medidas tienen que coincidir (tubo 2" ≠ tubo 6")
// y la primera palabra también (cemento ≠ concreto).
const medidas = (t) => [...new Set((String(t || "").match(/\d+(?:[.,/]\d+)?/g) || []).map(x => x.replace(",", ".")))];
const pesoNum = (t) => (String(t || "").match(/\d[\d,]{2,}\s*(psi|lbs?|kg)/gi) || []).length;
export const mismoParaComprar = (a, b, consulta = false) => {
  const pa = palabras(a), pb = palabras(b);
  if (!pa[0] || pa[0] !== pb[0] || !mismoMaterial(a, b)) return false;
  const ma = medidas(a), mb = medidas(b);
  // Una pregunta ("varilla 5") solo pide que sus números estén en el material; dos materiales, que traigan los mismos.
  return consulta ? ma.every(x => mb.includes(x)) : ma.length === mb.length && ma.every(x => mb.includes(x)) || (pesoNum(a) && pesoNum(b) && ma.filter(x => mb.includes(x)).length >= Math.min(ma.length, mb.length));
};
const provClave = (t) => palabras(t).filter(w => !["s", "a", "de", "rl", "cv", "sa", "cia"].includes(w)).join(" ");
/** Todo lo cotizado y comprado: [{material, unidad, proveedor, pu, at, gano}]. */
export const saberCompras = ({ cotizaciones = [], purchases = [] } = {}) => {
  const out = [];
  (cotizaciones || []).forEach(c => { if (!c?.provider) return; (c.lineas || []).forEach(l => { const pu = Number(l.puLps) || 0; if (l.descripcion) out.push({ material: l.descripcion, unidad: l.unidad || "", proveedor: String(c.provider).trim(), pu, at: c.aprobadoAt || c.enviadaAt || c.createdAt || "", gano: c.estado === "aprobada", fuente: "cotización" }); }); });
  (purchases || []).forEach(p => { if (!p?.provider || ["borrador", "rechazada", "anulada"].includes(p.status)) return; (p.lineas || []).forEach(l => { const q = Number(l.cantidad) || 0, m = Number(l.monto) || 0, nom = l.cot || l.sustituto?.nombre || l.nombre; if (nom) out.push({ material: nom, unidad: l.unidad || "", proveedor: String(p.provider).trim(), pu: q ? m / q : 0, at: p.paidAt || p.createdAt || "", gano: true, fuente: "compra" }); }); });
  return out;
};
/** Dónde cotizar un material: proveedores que lo han dado, del que más se le compra al que menos. */
export const dondeCotizar = (desc, saber = [], providers = [], consulta = false) => {
  const g = new Map();
  saber.filter(e => consulta ? mismoParaComprar(desc, e.material, true) : mismoParaComprar(e.material, desc)).forEach(e => {
    const k = provClave(e.proveedor); if (!k) return;
    const r = g.get(k) || { proveedor: e.proveedor, veces: 0, compras: 0, ultimaAt: "", puUltimo: 0, unidad: "", puMin: 0, material: e.material };
    r.veces++; if (e.gano) r.compras++;
    if (e.pu && (!r.puMin || e.pu < r.puMin)) r.puMin = e.pu;
    if (String(e.at) >= r.ultimaAt) { r.ultimaAt = String(e.at); if (e.pu) { r.puUltimo = e.pu; r.unidad = e.unidad; } r.material = e.material; }
    g.set(k, r);
  });
  return [...g.values()].map(r => {
    const pv = (providers || []).find(p => provClave(p.name) === provClave(r.proveedor));
    return { ...r, telefono: pv ? [].concat(pv.phones || []).filter(Boolean)[0] || "" : "", contacto: pv?.contactName || "" };
  }).sort((a, b) => b.compras - a.compras || String(b.ultimaAt).localeCompare(String(a.ultimaAt))).slice(0, 5);
};
const Lps = (v) => `L ${Number(v).toLocaleString("es-HN", { maximumFractionDigits: v < 100 ? 2 : 0 })}`;
/** El más barato, comparando SOLO en la unidad del que más se le compra (rollo con rollo, no rollo con libra). */
export const masBarato = (lista = []) => {
  const u = String(lista[0]?.unidad || "").toLowerCase().replace(/s$/, "");
  const misma = lista.filter(r => r.puUltimo > 0 && String(r.unidad || "").toLowerCase().replace(/s$/, "") === u);
  return misma.length ? misma.reduce((m, r) => r.puUltimo < m.puUltimo ? r : m) : null;
};
/** Una línea corta: "Lazarus & Lazarus (3 compras, L 2,244 el 18/12) · también DISMACO". */
export const dondeTexto = (lista = []) => !lista.length ? "" : `${lista[0].proveedor} (${lista[0].compras ? `${lista[0].compras} ${lista[0].compras === 1 ? "compra" : "compras"}` : "cotizó"}${lista[0].puUltimo ? `, ${Lps(lista[0].puUltimo)}${lista[0].unidad ? `/${lista[0].unidad}` : ""} el ${String(lista[0].ultimaAt).slice(8, 10)}/${String(lista[0].ultimaAt).slice(5, 7)}` : ""})${lista.length > 1 ? ` · también ${lista.slice(1, 3).map(r => r.proveedor).join(", ")}` : ""}`;

/** La guía de compras de Lucía: cada material que hemos comprado o cotizado y con quién, del más comprado al menos. */
export const guiaCompras = (saber = [], providers = []) => {
  const grupos = [];
  saber.forEach(e => { const g = grupos.find(x => mismoParaComprar(x.material, e.material)); if (g) g.n++; else grupos.push({ material: e.material, n: 1 }); });
  return grupos.map(g => { const proveedores = dondeCotizar(g.material, saber, providers).slice(0, 3); return { material: g.material, veces: g.n, proveedores, barato: masBarato(proveedores)?.proveedor || "" }; })
    .filter(g => g.proveedores.length).sort((a, b) => b.veces - a.veces);
};
