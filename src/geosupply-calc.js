// ═══════════════════════════════════════════════════════════════════════════
// GeoSupply — lógica PURA (2-oct-2026)
// ═══════════════════════════════════════════════════════════════════════════
// Sin React, sin `store`. Solo importa fechas.js (Intl) y los helpers numéricos
// de geocost-calc, así Node puede testear este archivo directo
// (`npm test` → tests/geosupply-calc.test.mjs).
//
// Acá vive todo lo que tiene regla de negocio y se puede equivocar:
//   · el CORTE semanal (semana ISO, cierre del martes 12:00, hitos, llegada
//     estimada) — siempre en hora de Honduras;
//   · el SALDO en cantidad de una partida de la receta;
//   · el SEMÁFORO de precio contra el presupuesto y la validación del total;
//   · los ESTADOS de solicitud / línea / cotización y sus transiciones;
//   · el MAPEO de una cotización aprobada al borrador de GeoShopping.
//
// Modelo (ver CLAUDE.md → GeoSupply):
//   sp-solicitudes[]  {id, folio SUP-AAAA-NNNN, projectCode, residente,
//                      fechaRequeridaObra, corte{anio,semana}, urgente,
//                      justificacionUrgencia, estado, lineas[], audit[]}
//   sp-cotizaciones[] {id, folio CTZ-AAAA-NNNN, requestId, projectCode,
//                      providerId, provider, numeroProveedor, pdfFile,
//                      totalDeclarado, incluyeISV, condicionPago, lineas[],
//                      estado, aprobadoPor, aprobadoAt, comentario,
//                      tasaCambioUsada, purchaseId, audit[]}
//   sp-config         CONFIG_DEFAULT con lo que Gerson edite encima.
import { TZ_HN } from "./fechas.js";
import { esSV, MONEDA, IMPUESTO, FACTOR_IMP } from "./operacion.js";
import { num, hnlToUsd, textoVarilla } from "./geocost-calc.js";

const round2 = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
export { round2 };

// ── Configuración (todo editable desde la pestaña Configuración) ───────────
// `dia`: 1 = lunes … 7 = domingo (ISO). `hora`: "HH:MM" en hora de Honduras.
export const CONFIG_DEFAULT = {
  cortes: {
    cierreSolicitudes: { dia: 2, hora: "12:00" },  // martes 12:00 — después, al corte siguiente
    almacenHasta:      { dia: 2, hora: "15:00" },  // martes 15:00 — lo sin revisar pasa a Por cotizar
    aprobacionHasta:   { dia: 5, hora: "12:00" },  // viernes 12:00 — lo no aprobado queda "fuera de corte"
    llegadaDesde: 2,                               // martes…
    llegadaHasta: 4,                               // …jueves de la semana SIGUIENTE al corte
  },
  semaforo: { verde: 0.03, amarillo: 0.10 },       // ≤3 % verde · ≤10 % amarillo · >10 % rojo
  toleranciaTotalL: 1,                             // la suma de ítems vs el total de la cotización
  isv: IMPUESTO.pct,
  cierrePorProyecto: {},                           // { [projectCode]: "Nombre de quien cierra con conta" }
};

export const configEfectiva = (c) => ({
  ...CONFIG_DEFAULT,
  ...(c || {}),
  cortes: { ...CONFIG_DEFAULT.cortes, ...((c && c.cortes) || {}) },
  semaforo: { ...CONFIG_DEFAULT.semaforo, ...((c && c.semaforo) || {}) },
  cierrePorProyecto: { ...((c && c.cierrePorProyecto) || {}) },
});

export const DIAS_SEMANA = ["", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const DIAS_CORTOS = ["", "lun", "mar", "mié", "jue", "vie", "sáb", "dom"];

// ── Tiempo: SIEMPRE Honduras ────────────────────────────────────────────────
const DOW_EN = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Partes de un instante en hora de Honduras: ymd, hora "HH:MM", min del día, dow ISO. */
export const partesHN = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d)) return null;
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ_HN, hourCycle: "h23", weekday: "short",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  const p = {};
  f.formatToParts(d).forEach(x => { if (x.type !== "literal") p[x.type] = x.value; });
  const hh = p.hour === "24" ? "00" : p.hour;   // quirk de algunos ICU con h23
  const min = Number(hh) * 60 + Number(p.minute);
  return { ymd: `${p.year}-${p.month}-${p.day}`, hora: `${hh}:${p.minute}`, min, dow: DOW_EN[p.weekday] || dowDe(`${p.year}-${p.month}-${p.day}`) };
};

export const horaAMin = (hhmm) => {
  const [h, m] = String(hhmm || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

// Aritmética sobre fechas PURAS "YYYY-MM-DD" — en UTC a propósito (medianoche
// UTC no cruza de día al sumar/restar, hora local de Honduras sí).
const aUTC = (ymd) => { const [y, m, d] = String(ymd).slice(0, 10).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const deUTC = (dt) => dt.toISOString().slice(0, 10);
export const ymdSumar = (ymd, n) => { const dt = aUTC(ymd); dt.setUTCDate(dt.getUTCDate() + Number(n || 0)); return deUTC(dt); };
/** Día ISO (1 lunes … 7 domingo) de una fecha pura. */
export const dowDe = (ymd) => { const g = aUTC(ymd).getUTCDay(); return g === 0 ? 7 : g; };
export const lunesDe = (ymd) => ymdSumar(ymd, 1 - dowDe(ymd));

/** Semana ISO 8601 de una fecha pura. */
export const semanaISO = (ymd) => {
  const dt = aUTC(ymd);
  const dow = dowDe(ymd);
  dt.setUTCDate(dt.getUTCDate() + 4 - dow);        // al jueves de esa semana
  const anio = dt.getUTCFullYear();
  const ene1 = new Date(Date.UTC(anio, 0, 1));
  const semana = Math.ceil(((dt - ene1) / 86400000 + 1) / 7);
  return { anio, semana };
};
/** Lunes de una semana ISO (el 4 de enero siempre cae en la semana 1). */
export const lunesDeSemanaISO = (anio, semana) => ymdSumar(lunesDe(`${anio}-01-04`), (Number(semana) - 1) * 7);

export const fmtDiaCorto = (ymd) => {
  if (!ymd) return "";
  const dt = aUTC(ymd);
  const s = dt.toLocaleDateString("es-HN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
  return s.replace(/\.(\s|$)/g, "$1").replace(",", "");
};
export const fmtDiaLargo = (ymd) => {
  if (!ymd) return "";
  const dt = aUTC(ymd);
  const s = dt.toLocaleDateString("es-HN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// ── Corte semanal ──────────────────────────────────────────────────────────
/** La etiqueta con la que se nombra un corte: "Corte 40 · 2026 — lun 28 sep – vie 2 oct". */
// NUMERACIÓN PROPIA (26-oct-2026, Gerson): el primer corte real es el del
// martes 27-oct-2026 (semana ISO 44) y se llama "Corte 1"; de ahí corren
// seguidos (Corte 2, 3…), sin reiniciar por año. Lo anterior (pruebas y
// simulaciones) conserva el nombre por semana ISO. El `id` no cambia.
export const LUNES_PRIMER_CORTE = "2026-10-26";
export const numeroCorte = (corte) => {
  if (!corte?.anio || !corte?.semana) return null;
  const dias = Math.round((Date.parse(lunesDeSemanaISO(corte.anio, corte.semana) + "T00:00:00Z") - Date.parse(LUNES_PRIMER_CORTE + "T00:00:00Z")) / 86400000);
  return dias >= 0 ? Math.floor(dias / 7) + 1 : null;
};
export const etiquetaCorte = (corte) => {
  if (!corte || !corte.anio || !corte.semana) return { id: "", titulo: "Sin corte", sub: "", lunes: "", viernes: "", domingo: "" };
  const lunes = lunesDeSemanaISO(corte.anio, corte.semana);
  const viernes = ymdSumar(lunes, 4);
  const domingo = ymdSumar(lunes, 6);
  return {
    id: `C${String(corte.semana).padStart(2, "0")}-${corte.anio}`,
    titulo: numeroCorte(corte) ? `Corte ${numeroCorte(corte)}` : `Corte ${corte.semana} · ${corte.anio}`,
    sub: `${fmtDiaCorto(lunes)} – ${fmtDiaCorto(viernes)}`,
    lunes, viernes, domingo,
  };
};
export const mismoCorte = (a, b) => !!a && !!b && a.anio === b.anio && a.semana === b.semana;
export const corteSiguiente = (corte) => semanaISO(ymdSumar(lunesDeSemanaISO(corte.anio, corte.semana), 7));
export const corteAnterior = (corte) => semanaISO(ymdSumar(lunesDeSemanaISO(corte.anio, corte.semana), -7));

/**
 * El corte al que entra una solicitud según CUÁNDO se envía (hora Honduras).
 * Antes del cierre (martes 12:00 por defecto) → la semana en curso; después
 * → la semana siguiente. Una URGENTE se salta el corte: queda en el actual.
 */
export const corteDe = (envioISO, cfg, { urgente = false } = {}) => {
  const c = configEfectiva(cfg);
  const p = partesHN(envioISO || new Date());
  if (!p) return null;
  const actual = semanaISO(p.ymd);
  if (urgente) return actual;
  const cierre = c.cortes.cierreSolicitudes;
  const antes = p.dow < cierre.dia || (p.dow === cierre.dia && p.min < horaAMin(cierre.hora));
  return antes ? actual : semanaISO(ymdSumar(p.ymd, 7));
};

/** El corte "de hoy" para las bandejas: en qué semana estamos trabajando. */
export const corteActual = (ahora = new Date()) => semanaISO(partesHN(ahora).ymd);

/** Un hito del corte ("cierreSolicitudes" | "almacenHasta" | "aprobacionHasta") como {ymd, hora, min}. */
export const hitoDeCorte = (corte, nombre, cfg) => {
  const c = configEfectiva(cfg);
  const h = c.cortes[nombre];
  if (!corte || !h) return null;
  const lunes = lunesDeSemanaISO(corte.anio, corte.semana);
  return { ymd: ymdSumar(lunes, (Number(h.dia) || 1) - 1), hora: h.hora, min: horaAMin(h.hora), nombre };
};

/** ¿Ya pasó el hito? y cuánto falta (en minutos, negativo si ya pasó). */
export const estadoHito = (hito, ahora = new Date()) => {
  if (!hito) return { pasado: false, faltaMin: null };
  const p = partesHN(ahora);
  const diasDif = Math.round((aUTC(hito.ymd) - aUTC(p.ymd)) / 86400000);
  const faltaMin = diasDif * 1440 + (hito.min - p.min);
  // En el minuto exacto del hito ya se considera PASADO (igual que el cierre
  // del martes: a las 12:00 en punto la solicitud ya entra al corte siguiente).
  return { pasado: faltaMin <= 0, faltaMin };
};

/** "en 2 d 3 h" · "en 45 min" · "hace 1 h" — para las cuentas regresivas. */
export const fmtFalta = (faltaMin) => {
  if (faltaMin == null) return "";
  const abs = Math.abs(faltaMin);
  const d = Math.floor(abs / 1440), h = Math.floor((abs % 1440) / 60), m = abs % 60;
  const txt = d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`;
  return faltaMin < 0 ? `hace ${txt}` : `en ${txt}`;
};

/** Entre qué días llega el material de un corte (martes a jueves de la semana siguiente). */
export const llegadaEstimada = (corte, cfg) => {
  const c = configEfectiva(cfg);
  if (!corte) return null;
  const lunesSig = ymdSumar(lunesDeSemanaISO(corte.anio, corte.semana), 7);
  return { desde: ymdSumar(lunesSig, (Number(c.cortes.llegadaDesde) || 2) - 1), hasta: ymdSumar(lunesSig, (Number(c.cortes.llegadaHasta) || 4) - 1) };
};

/** ¿Se envió ANTES del cierre de su corte? (cumplimiento; una urgente enviada el miércoles cuenta como fuera). */
export const enviadaEnCorte = (sol, cfg) => {
  if (!sol?.fechaEnvio || !sol?.corte) return null;
  const h = hitoDeCorte(sol.corte, "cierreSolicitudes", cfg);
  return !estadoHito(h, sol.fechaEnvio).pasado;
};

// ── Estados ────────────────────────────────────────────────────────────────
export const ESTADOS_SOLICITUD = {
  borrador:    { label: "Borrador",     tono: "gris" },
  enviada:     { label: "Enviada",      tono: "azul" },
  en_proceso:  { label: "En proceso",   tono: "naranja" },
  completada:  { label: "Completada",   tono: "verde" },
  cancelada:   { label: "Cancelada",    tono: "gris" },
};

// Una línea nace en `pendiente_coord` (si trae alerta) o en `revision_almacen`.
export const ESTADOS_LINEA = {
  pendiente_coord:    { label: "Pendiente del Coordinador", corto: "Por aprobar",  tono: "naranja", paso: 1 },
  revision_almacen:   { label: "Revisión de almacén",       corto: "Almacén",      tono: "azul",    paso: 2 },
  despachada_almacen: { label: "Despachada desde almacén",  corto: "De almacén",   tono: "verde",   paso: 6 },
  por_cotizar:        { label: "Por cotizar",               corto: "Compras",      tono: "azul",    paso: 3 },
  cotizada:           { label: "Cotizada — en revisión",    corto: "Cotizada",     tono: "naranja", paso: 4 },
  comprada:           { label: "Aprobada — en compra",      corto: "En compra",    tono: "verde",   paso: 5 },
  rechazada:          { label: "Rechazada",                 corto: "Rechazada",    tono: "rojo",    paso: 0 },
  // PEDIDO AL PLANTEL / TALLER (26-oct-2026): insumos que ya hay o se
  // producen acá (placas de anclaje, varillas roscadas…). No es compra.
  plantel_pendiente:  { label: "Pedido al plantel",         corto: "Plantel",      tono: "azul",    paso: 2 },
  plantel_enviado:    { label: "Enviado desde el plantel",  corto: "Enviado",      tono: "verde",   paso: 6 },
  // RESUELTO SIN COMPRA (5-nov-2026, Gerson): la necesidad se cubrió por otra
  // vía (ej. la pintura de Melissa sale de la que se compró para Torre Adobe).
  // Se queda en su corte, con la nota de cómo se resolvió; sigue contando en
  // el saldo de la receta (el material sí se usó en la obra).
  resuelta:           { label: "Resuelto sin compra",       corto: "Resuelto",     tono: "verde",   paso: 6 },
};
export const LINEA_TERMINAL = ["despachada_almacen", "comprada", "rechazada", "plantel_enviado", "resuelta"];

/** Una solicitud "Pedir al plantel / taller": va directo a Almacén (Óscar), sin
 * receta, sin Coordinador y sin compra. Si no lo hay, se le devuelve al
 * ingeniero (que lo pide como compra si hace falta). */
export const esPedidoPlantel = (sol) => sol?.tipo === "plantel";
/** Lo que falta enviar de una línea del plantel. */
export const pendientePlantel = (l) => round2(Math.max(0, num(l?.cantidad) - num(l?.enviadoPlantel)));

export const ESTADOS_COTIZACION = {
  borrador:  { label: "Borrador",            tono: "gris" },
  enviada:   { label: "Por aprobar",         tono: "naranja" },
  devuelta:  { label: "Devuelta a Compras",  tono: "amarillo" },
  aprobada:  { label: "Aprobada",            tono: "verde" },
  rechazada: { label: "Rechazada",           tono: "rojo" },
};

export const ALERTAS = {
  fuera_presupuesto: "Fuera de presupuesto",
  sin_receta: "Sin receta",
  excede_saldo: "Excede el saldo",
  urgente: "Urgente",
  sin_cantidad: "Partida sin cantidad",
};

/** Qué alertas trae una línea (las que la mandan al Coordinador). */
export const alertasDeLinea = (l, sol) => {
  const a = [];
  if (esPedidoPlantel(sol)) return a;
  // Proyecto SIN receta (26-oct-2026, el plantel): todo se pide libre y lo
  // aprueba el Coordinador, sin justificar "por qué no está en la receta".
  if (l?.fueraPresupuesto) a.push(l.sinReceta ? "sin_receta" : "fuera_presupuesto");
  if (l?.excedeSaldo) a.push("excede_saldo");
  if (sol?.urgente) a.push("urgente");
  return a;
};
export const lineaConAlerta = (l, sol) => alertasDeLinea(l, sol).length > 0;

/** Estado con el que nace una línea al ENVIAR la solicitud. */
// `sol.sinAlmacen` (26-oct-2026): lo pide el propio Almacén (Óscar, para el
// plantel y el taller) — no tiene sentido que se revise a sí mismo: sin
// alerta va directo a cotizar, y con alerta, al aprobarla.
// 26-oct-2026 (Gerson): lo que Óscar pide para el plantel (sin receta) va
// DIRECTO a Compras; el Coordinador aprueba después, en la cotización. Si
// trae otra alerta (urgente, fuera de presupuesto de una receta) sí pasa antes.
export const estadoInicialLinea = (l, sol) => {
  if (esPedidoPlantel(sol)) return "plantel_pendiente";
  const al = alertasDeLinea(l, sol);
  if (sol?.sinAlmacen && al.every(a => a === "sin_receta")) return "por_cotizar";
  return al.length ? "pendiente_coord" : "revision_almacen";
};

/** Cantidad que todavía hay que comprar de una línea (lo que no despachó almacén ni se aprobó ya en cotización). */
export const pendienteDeCompra = (l) => {
  if (!l) return 0;
  const aComprar = l.aCotizar != null ? num(l.aCotizar) : Math.max(0, num(l.cantidad) - num(l.despachadoAlmacen));
  return round2(Math.max(0, aComprar - num(l.cantidadComprada)));
};

/**
 * Estado EFECTIVO de una línea: igual al guardado, salvo la regla del martes
 * 15:00 — una línea en revisión de almacén cuyo corte ya pasó esa hora se
 * TRATA como "por cotizar · sin revisión de almacén" (no hay servidor que la
 * mueva; el estado se escribe cuando Compras actúa).
 */
// ── Ítems pasados a otro corte (3-nov-2026, Gerson) ──
// Lo que le quedó a Compras sin cotizar y la obra ya no ocupa de momento se
// corre al corte siguiente ÍTEM POR ÍTEM: lo ya comprado de la misma
// solicitud se queda en su corte y el cumplimiento del residente (que sí
// envió a tiempo) no cambia. `linea.corte` manda sobre el de la solicitud.
export const corteDeLinea = (l, sol) => l?.corte || sol?.corte || null;
// 5-nov-2026 (Gerson): también se ADELANTAN ítems a un corte anterior (caso
// SUP-2026-0018: Johan pidió tarde, sin marcar urgente, cosas que sí urgían)
// y se pueden mover mientras esperan al Coordinador.
export const LINEA_POSTERGABLE = ["por_cotizar", "revision_almacen", "pendiente_coord"];
/** ¿La solicitud se envió DESPUÉS del cierre de `corte`? Un ítem que se mete
 * a ese corte entra fuera de tiempo (queda la constancia). */
export const entraFueraDeTiempo = (sol, corte, cfg) => {
  if (!sol?.fechaEnvio || !corte) return false;
  return estadoHito(hitoDeCorte(corte, "cierreSolicitudes", cfg), sol.fechaEnvio).pasado;
};
/** Pasa la línea a `corte` (debe seguir pendiente de compra). Devuelve la línea nueva o null.
 * Volver al corte de la propia solicitud deshace el movimiento (sin constancia). */
export const postergarLinea = (l, sol, corte, { por = "", at = "", motivo = "", cfg = null } = {}) => {
  if (!l || !corte || !LINEA_POSTERGABLE.includes(l.estado)) return null;
  const de = corteDeLinea(l, sol);
  if (mismoCorte(de, corte)) return null;
  if (mismoCorte(corte, sol?.corte)) {
    const { corte: _c, postergada: _p, ...resto } = l;
    return resto;
  }
  const tarde = entraFueraDeTiempo(sol, corte, cfg);
  return { ...l, corte: { anio: corte.anio, semana: corte.semana }, postergada: { de: l.postergada?.de || sol?.corteAjustado?.de || de, por, at, motivo, ...(tarde ? { fueraDeTiempo: true } : {}) } };
};
/**
 * Cómo quedó el corte de un ítem frente al que le tocaba al enviarse (5-nov-2026,
 * caso SUP-2026-0018: se movieron 3 ítems sueltos y después la solicitud entera —
 * los 8 restantes no traían marca propia y no salía la constancia).
 * Vale igual si se movió el ÍTEM (`postergada`) o TODA la solicitud
 * (`corteAjustado`). Devuelve null si el ítem está en su corte de origen.
 *   { actual, de, adelantado, fueraDeTiempo, por, at, motivo, nivel: "item"|"solicitud" }
 * `fueraDeTiempo`: su corte actual ya había cerrado cuando se envió la solicitud
 * (las urgentes no: esas se saltan el corte por regla).
 */
export const ajusteCorteLinea = (l, sol, cfg) => {
  const actual = corteDeLinea(l, sol);
  const de = l?.postergada?.de || sol?.corteAjustado?.de || null;
  if (!actual || !de || mismoCorte(actual, de)) return null;
  const quien = l?.postergada || sol?.corteAjustado || {};
  return {
    actual, de,
    adelantado: actual.anio < de.anio || (actual.anio === de.anio && actual.semana < de.semana),
    fueraDeTiempo: !sol?.urgente && entraFueraDeTiempo(sol, actual, cfg),
    por: quien.por || "", at: quien.at || "", motivo: quien.motivo || "",
    nivel: l?.postergada ? "item" : "solicitud",
  };
};

// PRIORIDAD (5-nov-2026, Gerson): el Coordinador marca con "!" lo que es vía
// crítica para que Compras lo cotice primero (a veces hay fondos y se adelanta).
export const marcarPrioridad = (l, on, { por = "", at = "" } = {}) => {
  if (!l) return l;
  if (on) return { ...l, prioridad: { por, at } };
  const { prioridad: _p, ...resto } = l;
  return resto;
};

// 11-nov-2026 (Gerson): "Ana debería aparecer hasta que Óscar confirme que no
// lo tiene". Antes, pasado el martes 15:00 una línea sin revisar se trataba
// como "por cotizar" y salía en Almacén Y en Compras a la vez. Ahora NO pasa
// sola: se queda en Almacén con `plazoAlmacenVencido` (chip) hasta que Óscar
// (o el Coordinador) diga Hay / Parcial / No hay.
export const estadoEfectivoLinea = (l, sol, cfg, ahora = new Date()) => {
  if (!l) return { estado: "", sinRevisionAlmacen: false, plazoAlmacenVencido: false };
  let vencido = false;
  const corteL = corteDeLinea(l, sol);
  if (l.estado === "revision_almacen" && corteL) vencido = estadoHito(hitoDeCorte(corteL, "almacenHasta", cfg), ahora).pasado;
  return { estado: l.estado, sinRevisionAlmacen: !!l.sinRevisionAlmacen, plazoAlmacenVencido: vencido };
};

/** Estado de la cabecera a partir de sus líneas. Borrador y cancelada mandan. */
export const estadoCabecera = (sol) => {
  if (!sol) return "borrador";
  if (sol.estado === "borrador" || sol.estado === "cancelada") return sol.estado;
  const ls = sol.lineas || [];
  if (!ls.length) return "enviada";
  if (ls.every(l => LINEA_TERMINAL.includes(l.estado))) return "completada";
  const iniciales = ["pendiente_coord", "revision_almacen", "plantel_pendiente"];
  if (ls.some(l => !iniciales.includes(l.estado) || num(l.enviadoPlantel) > 0)) return "en_proceso";
  return "enviada";
};

/** La solicitud se puede cancelar solo por el residente y antes de que almacén toque algo. */
export const puedeCancelar = (sol) => {
  if (!sol) return false;
  if (sol.estado === "borrador") return true;
  if (sol.estado !== "enviada") return false;
  return (sol.lineas || []).every(l => ["pendiente_coord", "revision_almacen", "rechazada"].includes(l.estado) || (l.estado === "plantel_pendiente" && !(num(l.enviadoPlantel) > 0)) || (sol.sinAlmacen && l.estado === "por_cotizar" && !(l.quoteIds || []).length));
};

// Transiciones de línea. Devuelve { ok, linea, error }. Acá NO se escribe
// bitácora: el módulo agrega la entrada de audit con quién y cuándo.
const DESDE = {
  aprobar_coord:   ["pendiente_coord"],
  rechazar:        ["pendiente_coord", "revision_almacen", "por_cotizar", "cotizada", "plantel_pendiente"],
  plantel_enviar:  ["plantel_pendiente"],
  plantel_no_hay:  ["plantel_pendiente"],
  almacen_hay:     ["revision_almacen"],
  almacen_parcial: ["revision_almacen"],
  almacen_no_hay:  ["revision_almacen"],
  cotizar:         ["por_cotizar"],
  quitar_cotizacion: ["cotizada"],
  aprobar_cot:     ["cotizada"],
  devolver_cot:    ["cotizada"],
  revertir_compra: ["comprada", "cotizada", "por_cotizar"],
  resolver:        ["pendiente_coord", "revision_almacen", "por_cotizar"],
};
export const aplicarAccionLinea = (l, accion, payload = {}) => {
  const desde = DESDE[accion];
  if (!desde) return { ok: false, error: `Acción desconocida: ${accion}` };
  if (!desde.includes(l?.estado)) return { ok: false, error: `No se puede "${accion}" desde "${l?.estado}"` };
  const cant = num(l.cantidad);
  switch (accion) {
    case "aprobar_coord":
      return { ok: true, linea: { ...l, estado: payload.sinAlmacen ? "por_cotizar" : "revision_almacen", aprobadaCoord: true } };
    case "rechazar": {
      const motivo = String(payload.motivo || "").trim();
      if (motivo.length < 3) return { ok: false, error: "El motivo del rechazo es obligatorio." };
      return { ok: true, linea: { ...l, estado: "rechazada", motivoRechazo: motivo } };
    }
    case "plantel_enviar": {
      // Se va enviando por partes, según se produce en soldadura y torno.
      const q = num(payload.cantidad), pend = pendientePlantel(l);
      if (!(q > 0) || q > pend + 0.0001) return { ok: false, error: `Lo enviado debe ser mayor que 0 y no más de lo que falta (${pend}).` };
      const enviado = round2(num(l.enviadoPlantel) + q);
      const envios = [...(l.enviosPlantel || []), { cantidad: q, at: payload.at || "", por: payload.por || "", nota: String(payload.nota || "").trim() }];
      return { ok: true, linea: { ...l, enviadoPlantel: enviado, enviosPlantel: envios, estado: enviado >= num(l.cantidad) - 0.0001 ? "plantel_enviado" : "plantel_pendiente" } };
    }
    case "plantel_no_hay": {
      const motivo = String(payload.motivo || "").trim();
      if (motivo.length < 3) return { ok: false, error: "Escribí por qué no se puede (el ingeniero lo va a ver)." };
      return { ok: true, linea: { ...l, estado: "rechazada", noHayPlantel: true, motivoRechazo: motivo } };
    }
    case "almacen_hay":
      return { ok: true, linea: { ...l, estado: "despachada_almacen", despachadoAlmacen: cant, aCotizar: 0 } };
    case "almacen_parcial": {
      const d = num(payload.despachado);
      if (!(d > 0) || d >= cant) return { ok: false, error: `Lo despachado debe ser mayor que 0 y menor que ${cant}.` };
      return { ok: true, linea: { ...l, estado: "por_cotizar", despachadoAlmacen: round2(d), aCotizar: round2(cant - d) } };
    }
    case "almacen_no_hay":
      return { ok: true, linea: { ...l, estado: "por_cotizar", despachadoAlmacen: 0, aCotizar: cant, sinRevisionAlmacen: !!payload.sinRevision } };
    case "cotizar":
      return { ok: true, linea: { ...l, estado: "cotizada", quoteIds: [...new Set([...(l.quoteIds || []), payload.quoteId].filter(Boolean))] } };
    case "quitar_cotizacion": {
      const quoteIds = (l.quoteIds || []).filter(q => q !== payload.quoteId);
      return { ok: true, linea: { ...l, estado: quoteIds.length ? "cotizada" : "por_cotizar", quoteIds } };
    }
    case "aprobar_cot": {
      const q = num(payload.cantidad);
      const pend = pendienteDeCompra(l);
      if (!(q > 0) || q > pend + 0.0001) return { ok: false, error: `La cantidad aprobada (${q}) supera lo pendiente (${pend}).` };
      const comprada = round2(num(l.cantidadComprada) + q);
      const quoteIds = (l.quoteIds || []).filter(x => x !== payload.quoteId);
      const quedaPendiente = round2(pend - q) > 0.0001;
      return { ok: true, linea: { ...l, cantidadComprada: comprada, quoteIds, estado: quedaPendiente ? (quoteIds.length ? "cotizada" : "por_cotizar") : "comprada" } };
    }
    case "devolver_cot": {
      const quoteIds = (l.quoteIds || []).filter(x => x !== payload.quoteId);
      return { ok: true, linea: { ...l, quoteIds, estado: quoteIds.length ? "cotizada" : "por_cotizar" } };
    }
    case "revertir_compra": {
      // Finanzas devolvió a Compras el borrador de una cotización ya aprobada:
      // lo que esa cotización había comprado vuelve a quedar por cotizar.
      const q = num(payload.cantidad);
      if (!(q > 0) || q > num(l.cantidadComprada) + 0.0001) return { ok: false, error: `No se puede devolver ${q}: solo hay ${num(l.cantidadComprada)} comprado.` };
      const quoteIds = (l.quoteIds || []).filter(x => x !== payload.quoteId);
      return { ok: true, linea: { ...l, cantidadComprada: round2(Math.max(0, num(l.cantidadComprada) - q)), quoteIds, estado: quoteIds.length ? "cotizada" : "por_cotizar" } };
    }
    case "resolver": {
      if ((l.quoteIds || []).length) return { ok: false, error: "Ese ítem ya está en una cotización: quitalo de la cotización primero." };
      const nota = String(payload.nota || "").trim();
      if (nota.length < 5) return { ok: false, error: "Escribí cómo se resolvió (el ingeniero lo va a ver)." };
      return { ok: true, linea: { ...l, estado: "resuelta", resolucion: { nota, por: payload.por || "", at: payload.at || "" } } };
    }
    default:
      return { ok: false, error: "Acción no implementada" };
  }
};

// ── Finanzas devuelve a Compras un borrador de GeoSupply (23-nov-2026) ──────
// Gerson: "que Christian pueda regresar los borradores con justificación hasta
// Ana, por ejemplo si identificó un proveedor más barato". Revierte, en UNA
// solicitud, lo que la cotización `cot` había comprado. IDEMPOTENTE: cada
// línea revertida deja en la bitácora una entrada `devuelta_finanzas` con su
// lineaId y el purchaseId del borrador; si ya está, no se vuelve a restar.
// `entrada(l, nueva)` arma la entrada de bitácora (quién/cuándo los pone el
// módulo). Devuelve la solicitud nueva o null si no había nada que revertir.
export const revertirCompraEnSolicitud = (sol, cot, { purchaseId, entrada }) => {
  if (!sol || !cot) return null;
  let lineas = sol.lineas || [];
  const aud = [];
  (cot.lineas || []).filter(cl => (cl.requestId || cot.requestId) === sol.id).forEach(cl => {
    const ya = (sol.audit || []).some(a => a && a.action === "devuelta_finanzas" && a.lineaId === cl.requestLineId && a.purchaseId === purchaseId);
    if (ya) return;
    const l = lineas.find(x => x.id === cl.requestLineId); if (!l) return;
    const r = aplicarAccionLinea(l, "revertir_compra", { cantidad: num(cl.cantidad), quoteId: cot.id });
    if (!r.ok) return;
    lineas = lineas.map(x => x.id === l.id ? r.linea : x);
    aud.push({ ...(entrada ? entrada(l, r.linea) : {}), action: "devuelta_finanzas", lineaId: l.id, purchaseId, de: l.estado, a: r.linea.estado });
  });
  if (!aud.length) return null;
  const s2 = { ...sol, lineas, audit: [...(sol.audit || []), ...aud] };
  return { ...s2, estado: estadoCabecera(s2) };
};
// Borradores de GeoShopping que Finanzas ya devolvió de esta cotización (no
// se reusan al volver a aprobarla: se crea uno nuevo con lo que cotice Compras).
export const borradoresDevueltos = (cot) => new Set((cot?.devolucionesFinanzas || []).map(d => d.purchaseId).filter(Boolean));

// ── Saldo en cantidad de una partida de la receta ──────────────────────────
// saldo = presupuestada − comprada (ítems de cp-purchases que consumen) −
//         en solicitudes activas (lo que aún no llegó a ser compra).
export const compraConsumeReceta = (p) => !!p && (p.status === "validado" || p.status === "pagado" || p.status === "finalizado" || (p.status === "borrador" && !!p.origenSupply));
export const solicitudActiva = (s) => !!s && s.estado !== "borrador" && s.estado !== "cancelada";

export const saldoDePartida = ({ partida, purchases = [], solicitudes = [], excluirSolicitudId = null }) => {
  if (!partida) return null;
  const presupuestada = num(partida.cantidad);
  let comprada = 0;
  (purchases || []).forEach(p => {
    if (!compraConsumeReceta(p)) return;
    // Un SUSTITUTO (cemento cargado a "Concreto premezclado") o una línea a
    // mano trae su cantidad en OTRA unidad: no resta de la receta.
    (p.lineas || []).forEach(l => { if (l && l.partidaId === partida.id && !l.sustituto && !l.manual) comprada += num(l.cantidad); });
  });
  let enSolicitudes = 0;
  (solicitudes || []).forEach(s => {
    if (!solicitudActiva(s) || s.id === excluirSolicitudId) return;
    (s.lineas || []).forEach(l => {
      if (!l || l.partidaId !== partida.id || l.estado === "rechazada") return;
      // Lo ya aprobado en cotización vive en cp-purchases (arriba): se resta.
      enSolicitudes += Math.max(0, num(l.cantidad) - num(l.cantidadComprada));
    });
  });
  return {
    presupuestada, comprada: round2(comprada), enSolicitudes: round2(enSolicitudes),
    saldo: round2(presupuestada - comprada - enSolicitudes),
    sinCantidad: presupuestada <= 0,
  };
};

/** Partidas de la receta que un residente puede pedir: compras + libre (no MO, no movilización). */
/**
 * Partida GENÉRICA de la receta (6-nov-2026, caso SUP-2026-0008: Johan pidió
 * "Bodega / Letrina / Atenciones / EPP / Etc." y nadie sabía que era un
 * microondas): la que no describe un material concreto — unidad Global o un
 * nombre tipo varios / imprevistos / herramienta menor / atenciones. Al
 * pedirla, el residente DEBE decir qué es exactamente (`linea.detalle`).
 */
export const esPartidaGenerica = (p) => {
  if (!p) return false;
  const u = String(p.unidad || "").trim().toLowerCase();
  const n = String(p.nombre || "").toLowerCase();
  return u === "global" || u === "" || /\b(varios|etc|imprevist|herramienta menor|bodega|atenciones|miscel|otros)\b/.test(n);
};
/** Lo que de verdad se pide: el detalle del residente o, si no hay, el nombre de la partida. */
export const queEs = (l) => String(l?.detalle || "").trim() || String(l?.descripcion || "");

export const partidasPedibles = (pres) => (pres?.partidas || []).filter(p => p && (p.modulo === "compras" || p.modulo === "libre" || !p.modulo) && (p.nombre || "").trim());

// ── Semáforo de precio ─────────────────────────────────────────────────────
export const puPresupuestoUSD = (partida) => {
  if (!partida) return 0;
  const pu = num(partida.pu);
  if (pu > 0) return pu;
  const c = num(partida.cantidad), m = num(partida.monto);
  return c > 0 && m > 0 ? round2(m / c) : 0;
};
export const semaforoVariacion = (pct, cfg) => {
  const c = configEfectiva(cfg);
  if (pct == null || !isFinite(pct)) return "sin_base";
  if (pct <= c.semaforo.verde) return "verde";
  if (pct <= c.semaforo.amarillo) return "amarillo";
  return "rojo";
};
const PESO_SEM = { sin_base: 0, verde: 1, amarillo: 2, rojo: 3 };
export const peorSemaforo = (lista) => lista.reduce((peor, s) => (PESO_SEM[s] > PESO_SEM[peor] ? s : peor), "verde");

export const MSG_ISV = `Si la cotización trae el ${IMPUESTO.nombre} solo al final, multiplicá cada precio unitario por ${FACTOR_IMP.toFixed(2)}.`;

/**
 * Evalúa una cotización completa: por línea (subtotal, P.U. en USD, variación
 * contra el P.U. del presupuesto, semáforo) y en conjunto (suma vs total,
 * errores que impiden enviarla a aprobación).
 *   partidaDe(partidaId) → partida de la receta
 *   lineaSolicitudDe(requestLineId) → la línea de la solicitud que cubre
 */
export const evaluarCotizacion = ({ cotizacion, tasa, cfg, partidaDe = () => null, lineaSolicitudDe = () => null }) => {
  const c = configEfectiva(cfg);
  const t = num(tasa) || 27;
  const errores = [];
  const ls = (cotizacion?.lineas || []).map(l => {
    const sol = lineaSolicitudDe(l.requestLineId);
    const partida = sol ? partidaDe(sol.partidaId) : null;
    const cantidad = num(l.cantidad), pu = num(l.puLps);
    const subtotal = round2(cantidad * pu);
    const puUSD = hnlToUsd(pu, t);
    const puPres = puPresupuestoUSD(partida);
    const variacionPct = puPres > 0 ? (puUSD - puPres) / puPres : null;
    const semaforo = sol?.fueraPresupuesto ? "sin_base" : semaforoVariacion(variacionPct, c);
    const pend = sol ? pendienteDeCompra(sol) : null;
    return { ...l, cantidad, puLps: pu, subtotal, puUSD: round2(puUSD * 100) / 100, puPresupuestoUSD: puPres, variacionPct, semaforo, pendiente: pend, descripcion: l.descripcion || queEs(sol) || "", unidad: l.unidad || sol?.unidad || "" };
  });
  if (!String(cotizacion?.provider || "").trim()) errores.push("Elegí el proveedor.");
  if (!ls.length) errores.push("La cotización no tiene ítems.");
  if (!cotizacion?.pdfFile) errores.push("Adjuntá el PDF de la cotización.");
  const total = num(cotizacion?.totalDeclarado);
  if (!(total > 0)) errores.push(`Ingresá el total de la cotización (con ${IMPUESTO.nombre}).`);
  ls.forEach((l, i) => {
    const n = l.descripcion || `ítem ${i + 1}`;
    if (!(l.cantidad > 0)) errores.push(`${n}: la cantidad debe ser mayor que 0.`);
    if (!(l.puLps > 0)) errores.push(`${n}: falta el precio unitario.`);
    if (l.pendiente != null) {
      if (l.cantidad > l.pendiente + 0.0001) errores.push(`${n}: cotizás ${l.cantidad} pero solo hay ${l.pendiente} por comprar.`);
      else if (l.cantidad < l.pendiente - 0.0001 && !l.parcial) errores.push(`${n}: cotizás menos de lo pendiente (${l.pendiente}). Marcala como parcial.`);
    }
    if (l.semaforo === "rojo" && String(l.justificacion || "").trim().length < 5) errores.push(`${n}: está en rojo — justificá la variación de precio.`);
  });
  // Flete (27-nov-2026, pedido de Ana): la cotización trae los mismos ítems
  // y además un cobro de flete. Va aparte de los ítems (no ensucia el P.U. ni
  // el semáforo) y se suma para cuadrar contra el total.
  const flete = cotizacion?.traeFlete ? round2(num(cotizacion.flete)) : 0;
  if (cotizacion?.traeFlete && !(flete > 0)) errores.push("Marcaste que trae flete: poné cuánto es.");
  const sumaItems = round2(ls.reduce((s, l) => s + l.subtotal, 0));
  const suma = round2(sumaItems + flete);
  const diferencia = round2(suma - total);
  const cuadra = total > 0 && Math.abs(diferencia) <= num(c.toleranciaTotalL);
  if (total > 0 && ls.length && !cuadra) errores.push(`La suma de los ítems${flete > 0 ? " + flete" : ""} (${MONEDA} ${suma.toLocaleString("es-HN", { minimumFractionDigits: 2 })}) no cuadra con el total (${MONEDA} ${total.toLocaleString("es-HN", { minimumFractionDigits: 2 })}). ${MSG_ISV}`);
  const peor = peorSemaforo(ls.map(l => l.semaforo));
  return { lineas: ls, sumaItems, flete, suma, total, diferencia, cuadra, errores, ok: errores.length === 0, peor, todasVerdes: ls.length > 0 && ls.every(l => l.semaforo === "verde" || l.semaforo === "sin_base") };
};

// ── Folios ─────────────────────────────────────────────────────────────────
export const siguienteFolio = (lista, prefijo, anio = new Date().getFullYear()) => {
  const re = new RegExp(`^${prefijo}-(\\d{4})-(\\d+)$`);
  let max = 0;
  (lista || []).forEach(x => {
    const m = re.exec(String(x?.folio || ""));
    if (m && Number(m[1]) === Number(anio)) max = Math.max(max, Number(m[2]));
  });
  return `${prefijo}-${anio}-${String(max + 1).padStart(4, "0")}`;
};

// ── Mapeo al borrador de GeoShopping ───────────────────────────────────────
/**
 * "Va a" sugerido para Finanzas: crédito → Cuentas por pagar; urgente o fecha
 * requerida en obra el lunes/martes próximo (o antes) → Prioridades; si no, Normal.
 */
export const destinoSugerido = ({ condicionPago, fechaRequeridaObra, urgente, hoy }) => {
  if (condicionPago === "credito") return "cxp";
  if (urgente) return "prioridad";
  if (fechaRequeridaObra && hoy) {
    const lunesProx = ymdSumar(lunesDe(hoy), 7);
    const martesProx = ymdSumar(lunesProx, 1);
    if (fechaRequeridaObra <= martesProx) return "prioridad";
  }
  return "normal";
};

/** La descripción que lee Tesorería: un renglón por ítem, tal cual la cotización. */
export const descripcionDeCotizacion = (lineasEval) => (lineasEval || [])
  .map(l => l.varilla ? textoVarilla(l.varilla, l.cantidad, l.unidadPartida || l.unidad) : `${num(l.cantidad).toLocaleString("es-HN")}${l.unidad ? " " + l.unidad : ""} × ${l.descripcion}`.trim())
  .join("\n");

/**
 * Arma el registro de cp-purchases a partir de una cotización APROBADA.
 * Usa el MISMO shape del form "Nueva solicitud de compra" de GeoShopping
 * (status "borrador" + marca `origenSupply`): todo lo que hoy excluye
 * borradores lo sigue excluyendo, y GeoCost lo cuenta como comprometido por
 * la marca. Devuelve { purchase, avisos }.
 */
export const borradorDesdeCotizacion = ({ cotizacion, evaluacion, solicitud, proveedor, proyecto, aprobadoPor, tasa, cfg, hoy, ahoraISO, id, codigo }) => {
  const c = configEfectiva(cfg);
  const avisos = [];
  const cuenta = (proveedor?.bankAccounts || [])[0] || null;
  if (!cuenta || !cuenta.number) avisos.push("Proveedor sin datos bancarios en el maestro");
  const condicionPago = cotizacion.condicionPago || proveedor?.condicionPagoDefault || "contado";
  const fechaPagoRequerida = solicitud?.fechaRequeridaObra ? ymdSumar(solicitud.fechaRequeridaObra, -2) : "";
  const destinoPago = destinoSugerido({ condicionPago, fechaRequeridaObra: solicitud?.fechaRequeridaObra, urgente: !!solicitud?.urgente, hoy });
  const lineasEval = (evaluacion?.lineas || []);
  // El flete no es un ítem: entra en el monto y GeoCost lo reparte entre las
  // partidas en proporción, igual que el ISV o un descuento.
  const fleteL = cotizacion?.traeFlete ? round2(num(cotizacion.flete)) : 0;
  const lineas = lineasEval.map(l => ({
    id: l.requestLineId || l.id,
    partidaId: l.partidaId || null,
    categoria: l.categoria || "",
    nombre: l.nombrePartida || l.descripcion || "",
    unidad: l.unidadPartida || l.unidad || "",
    cantidad: num(l.cantidad),
    monto: l.subtotal,
    ...(l.solucion ? { solucion: l.solucion } : {}),
    ...(l.fueraPresupuesto ? { fueraPresupuesto: true } : {}),
    ...(l.sinReceta ? { sinReceta: true } : {}),
    ...(l.varilla ? { varilla: { n: Number(l.varilla.n), largo: Number(l.varilla.largo), lances: num(l.varilla.lances) } } : {}),
    // Cómo lo escribió el proveedor (si Compras leyó el PDF): memoria del lector
    ...(l.leido?.nombre ? { cot: String(l.leido.nombre).slice(0, 160) } : {}),
  }));
  // La partida "principal" (la de más plata) para lo que aún lee una sola.
  const principal = lineas.filter(l => l.partidaId).sort((a, b) => b.monto - a.monto)[0] || null;
  const purchase = {
    id,
    codigo,
    company: esSV ? "subterra" : (proyecto?.company || "geotecnica"),
    projectCode: solicitud?.projectCode || cotizacion.projectCode,
    provider: cotizacion.provider || proveedor?.name || "",
    providerRTN: proveedor?.rtn || "",
    quoteNumber: cotizacion.numeroProveedor || "",
    quoteFile: cotizacion.pdfFile || null,
    amount: num(cotizacion.totalDeclarado),
    description: [descripcionDeCotizacion(lineasEval), fleteL > 0 ? `Flete: ${MONEDA} ${fleteL.toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ""].filter(Boolean).join("\n"),
    ...(fleteL > 0 ? { flete: fleteL } : {}),
    detalleExtra: "",
    tipoCompra: cotizacion.tipoCompra || "material",
    condicionPago,
    tipoCredito: condicionPago === "credito" ? (cotizacion.tipoCredito || "unico") : "",
    fechaPagoRequerida,
    destinoPago,
    opsResponsible: aprobadoPor || "",
    cierreResponsable: c.cierrePorProyecto[solicitud?.projectCode] || "",
    partidaId: principal?.partidaId || "",
    sobregiroJustificacion: "",
    lineas,
    opsNotes: `Desde GeoSupply · ${solicitud?.folio || ""} · ${cotizacion.folio || ""}`.trim(),
    bacAccount: cuenta?.number || "",
    providerBank: cuenta?.bank || "",
    providerAccountType: cuenta?.type || "",
    providerAccountHolder: cuenta?.holder || "",
    receiptFile: null,
    status: "borrador",
    treasuryStatus: null,
    createdAt: ahoraISO,
    audit: [{ action: "created", by: aprobadoPor || "GeoSupply", at: ahoraISO, note: `Creado desde GeoSupply (${solicitud?.folio || "?"} · ${cotizacion.folio || "?"}) al aprobar la cotización` }],
    origenSupply: {
      requestId: solicitud?.id || cotizacion.requestId,
      quoteId: cotizacion.id,
      folioSolicitud: solicitud?.folio || "",
      folioCotizacion: cotizacion.folio || "",
      residente: solicitud?.residente || "",
      urgente: !!solicitud?.urgente,
      justificacionUrgencia: solicitud?.urgente ? (solicitud.justificacionUrgencia || "") : "",
      fechaRequeridaObra: solicitud?.fechaRequeridaObra || "",
      corte: solicitud?.corte || null,
      aprobadoPor: aprobadoPor || "",
      aprobadoAt: ahoraISO,
      tasaCambioUsada: num(tasa) || 27,
      avisos,
    },
  };
  return { purchase, avisos };
};

/** Siguiente código de GeoShopping (MAT-AAAA-NNNN) sobre la lista de cp-purchases — espejo de `siguienteCodigo`. */
export const siguienteCodigoCompra = (lista, anio = new Date().getFullYear(), prefijo = "MAT") => {
  const re = new RegExp(`^${prefijo}-${anio}-(\\d+)$`);
  let max = 0;
  (lista || []).forEach(p => { const m = re.exec(String(p?.codigo || "")); if (m) max = Math.max(max, parseInt(m[1], 10)); });
  return `${prefijo}-${anio}-${String(max + 1).padStart(4, "0")}`;
};

/** ¿La solicitud quedó FUERA del corte? = su viernes 12:00 pasó y aún tiene líneas sin resolver. */
export const fueraDeCorte = (sol, cfg, ahora = new Date()) => {
  if (!sol?.corte || !solicitudActiva(sol) || esPedidoPlantel(sol)) return false;
  const h = hitoDeCorte(sol.corte, "aprobacionHasta", cfg);
  if (!estadoHito(h, ahora).pasado) return false;
  return (sol.lineas || []).some(l => !LINEA_TERMINAL.includes(l.estado));
};

/** Días (con decimales) entre dos timestamps ISO; null si falta alguno. */
export const diasEntre = (a, b) => {
  if (!a || !b) return null;
  const ta = new Date(a).getTime(), tb = new Date(b).getTime();
  if (isNaN(ta) || isNaN(tb)) return null;
  return Math.max(0, (tb - ta) / 86400000);
};
const prom = (xs) => { const v = xs.filter(x => x != null && isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

/**
 * Métricas del dashboard. `purchases` (cp-purchases) y `despachos`
 * (lg-despachos) son opcionales: con ellos se mide hasta Tesorería/pago/entrega.
 * Filtros: { projectCode, corteId, desde, hasta } (desde/hasta sobre fechaEnvio, YMD HN).
 */
export const metricasDashboard = ({ solicitudes = [], cotizaciones = [], purchases = [], despachos = [], cfg, ahora = new Date(), filtros = {} }) => {
  const c = configEfectiva(cfg);
  const enRango = (s) => {
    if (filtros.projectCode && s.projectCode !== filtros.projectCode) return false;
    if (filtros.corteId && (!s.corte || etiquetaCorte(s.corte).id !== filtros.corteId)) return false;
    const d = s.fechaEnvio ? partesHN(s.fechaEnvio)?.ymd : "";
    if (filtros.desde && (!d || d < filtros.desde)) return false;
    if (filtros.hasta && (!d || d > filtros.hasta)) return false;
    return true;
  };
  // Los pedidos al plantel no son compras: no entran a las métricas del proceso.
  const sols = solicitudes.filter(s => s.estado !== "borrador" && !esPedidoPlantel(s) && enRango(s));
  const idsSol = new Set(sols.map(s => s.id));
  const cots = cotizaciones.filter(q => idsSol.has(q.requestId));
  const porEstado = {};
  sols.forEach(s => { const e = estadoCabecera(s); porEstado[e] = (porEstado[e] || 0) + 1; });
  const agrupar = (key) => {
    const m = {};
    sols.forEach(s => {
      const k = key(s) || "—";
      m[k] = m[k] || { total: 0, urgentes: 0, enCorte: 0, conCorte: 0, lineas: 0, rechazadas: 0, ajustadas: 0 };
      // Un ítem ADELANTADO fuera de tiempo (5-nov-2026) deja la misma
      // constancia que pasar la solicitud entera: fuera de hora, perdonada.
      const itemTarde = (s.lineas || []).some(l => ajusteCorteLinea(l, s, c)?.fueraDeTiempo);
      if (s.corteAjustado || itemTarde) m[k].ajustadas++;
      m[k].total++; if (s.urgente) m[k].urgentes++;
      let ec = enviadaEnCorte(s, c); if (ec != null && itemTarde) ec = false;
      if (ec != null) { m[k].conCorte++; if (ec) m[k].enCorte++; }
      (s.lineas || []).forEach(l => { m[k].lineas++; if (l.estado === "rechazada") m[k].rechazadas++; });
    });
    return Object.entries(m).map(([k, v]) => ({ k, ...v, pctUrgentes: v.total ? v.urgentes / v.total : 0, pctEnCorte: v.conCorte ? v.enCorte / v.conCorte : null })).sort((a, b) => b.total - a.total);
  };
  const porProyecto = agrupar(s => s.projectCode);
  const porResidente = agrupar(s => s.residente);
  // Tiempos por etapa (días). Hitos: envío → decisión de almacén (audit de la
  // línea) → cotización enviada → aprobación → envío a Tesorería (validatedAt)
  // → pago (paidAt) → entrega (despacho entregado).
  const audAt = (aud, pred) => { const a = (aud || []).find(pred); return a?.at || null; };
  const tAlmacen = [], tCotizacion = [], tAprobacion = [], tTesoreria = [], tPago = [], tEntrega = [], leadAprob = [];
  sols.forEach(s => {
    const env = s.fechaEnvio;
    const alm = audAt(s.audit, a => /^almacen_/.test(a?.action || ""));
    if (env && alm) tAlmacen.push(diasEntre(env, alm));
    cots.filter(q => q.requestId === s.id).forEach(q => {
      const qEnv = audAt(q.audit, a => a?.action === "enviada") || q.enviadaAt;
      const base = alm || env;
      if (base && qEnv) tCotizacion.push(diasEntre(base, qEnv));
      if (qEnv && q.aprobadoAt) tAprobacion.push(diasEntre(qEnv, q.aprobadoAt));
      if (env && q.aprobadoAt) leadAprob.push(diasEntre(env, q.aprobadoAt));
      const pu = purchases.find(p => p.id === q.purchaseId || p.origenSupply?.quoteId === q.id);
      if (pu) {
        if (q.aprobadoAt && pu.validatedAt) tTesoreria.push(diasEntre(q.aprobadoAt, pu.validatedAt));
        const pagoAt = audAt(pu.audit, a => a?.action === "paid") || pu.paidAt;
        if (pu.validatedAt && pagoAt) tPago.push(diasEntre(pu.validatedAt, pagoAt));
        const d = despachos.filter(x => x.sourcePurchaseId === pu.id && x.estado !== "cancelado" && (x.estado === "entregado" || x.estado === "cerrado"))[0];
        const entregaAt = d?.entregadoAt || d?.fechaEntrega || d?.updatedAt || null;
        if (pagoAt && entregaAt) tEntrega.push(diasEntre(pagoAt, entregaAt));
      }
    });
  });
  // Semáforo de precio: de las evaluaciones guardadas al aprobar.
  const semaforo = { verde: 0, amarillo: 0, rojo: 0, sin_base: 0 };
  const variacionPorProyecto = {};
  cots.filter(q => q.estado === "aprobada").forEach(q => {
    (q.evaluacion?.lineas || []).forEach(l => {
      semaforo[l.semaforo] = (semaforo[l.semaforo] || 0) + 1;
      if (l.variacionPct != null && isFinite(l.variacionPct)) { (variacionPorProyecto[q.projectCode] = variacionPorProyecto[q.projectCode] || []).push(l.variacionPct); }
    });
  });
  const totalSem = semaforo.verde + semaforo.amarillo + semaforo.rojo;
  const urgentes = sols.filter(s => s.urgente).length;
  const conCorte = sols.filter(s => enviadaEnCorte(s, c) != null);
  const enCorte = conCorte.filter(s => enviadaEnCorte(s, c)).length;
  return {
    total: sols.length, urgentes, pctUrgentes: sols.length ? urgentes / sols.length : 0,
    enCorte, conCorte: conCorte.length, pctEnCorte: conCorte.length ? enCorte / conCorte.length : null,
    porEstado, porProyecto, porResidente,
    tiempos: { almacen: prom(tAlmacen), cotizacion: prom(tCotizacion), aprobacion: prom(tAprobacion), tesoreria: prom(tTesoreria), pago: prom(tPago), entrega: prom(tEntrega), leadAprobacion: prom(leadAprob) },
    semaforo: { ...semaforo, total: totalSem, pctVerde: totalSem ? semaforo.verde / totalSem : null, pctAmarillo: totalSem ? semaforo.amarillo / totalSem : null, pctRojo: totalSem ? semaforo.rojo / totalSem : null },
    variacionPorProyecto: Object.entries(variacionPorProyecto).map(([k, v]) => ({ k, promedio: prom(v), n: v.length })).sort((a, b) => (b.promedio || 0) - (a.promedio || 0)),
    fueraDeCorte: sols.filter(s => fueraDeCorte(s, c, ahora)).flatMap(s => (s.lineas || []).filter(l => !LINEA_TERMINAL.includes(l.estado)).map(l => ({ sol: s, linea: l }))),
    cotizaciones: { total: cots.length, aprobadas: cots.filter(q => q.estado === "aprobada").length, devueltas: cots.filter(q => (q.audit || []).some(a => a?.action === "devuelta")).length, rechazadas: cots.filter(q => q.estado === "rechazada").length },
  };
};

// ── Pendientes por rol (contadores del Panel y del menú) ───────────────────
export const contarPendientes = ({ solicitudes = [], cotizaciones = [], rol, username, proyectos = [], cfg, ahora = new Date() }) => {
  const activas = solicitudes.filter(solicitudActiva);
  const lineas = activas.flatMap(s => (s.lineas || []).map(l => ({ l, s, ef: estadoEfectivoLinea(l, s, cfg, ahora) })));
  const n = {
    alertas: lineas.filter(x => x.ef.estado === "pendiente_coord").length,
    almacen: lineas.filter(x => x.ef.estado === "revision_almacen" || x.ef.estado === "plantel_pendiente").length,
    porCotizar: lineas.filter(x => x.ef.estado === "por_cotizar").length,
    cotizacionesPorAprobar: cotizaciones.filter(q => q.estado === "enviada").length,
    devueltas: cotizaciones.filter(q => q.estado === "devuelta").length,
    misAbiertas: solicitudes.filter(s => s.residente === username && s.estado !== "completada" && s.estado !== "cancelada").length,
  };
  switch (rol) {
    case "admin":             return n.alertas + n.cotizacionesPorAprobar;
    case "logistica":         return n.almacen;
    case "asistente_compras":
    case "recepcion": return n.porCotizar + n.devueltas;
    case "residente":         return n.misAbiertas;
    default:                  return 0;
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// CÓMO SE GESTIONÓ una compra (27-nov-2026, Gerson: "si miro algo del corte 4
// sin enviar podría pensar que es problema de Christian… ocupo el historial
// para encontrar responsables"). Arma la línea de tiempo de un borrador de
// GeoShopping desde la solicitud del ingeniero hasta hoy: quién hizo cada
// paso, cuándo y cuánto ESPERÓ en cada etapa.
// ═══════════════════════════════════════════════════════════════════════════
const PASO_SOL = {
  aprobar_coord: ["coordinador", "El Coordinador aprobó los ítems"],
  almacen_no_hay: ["almacen", "Almacén revisó: no hay"],
  almacen_hay: ["almacen", "Almacén revisó: hay"],
  almacen_parcial: ["almacen", "Almacén revisó: hay una parte"],
  postergar: ["coordinador", "Se pasó a otro corte"],
  devuelta_finanzas: ["finanzas", "Finanzas devolvió la compra a Compras"],
};
const PASO_COT = {
  enviada: ["compras", "Compras envió la cotización"],
  reenviada: ["compras", "Compras corrigió y reenvió la cotización"],
  aprobada: ["coordinador", "El Coordinador aprobó la cotización"],
  devuelta: ["coordinador", "El Coordinador devolvió la cotización"],
  rechazada: ["coordinador", "El Coordinador rechazó la cotización"],
};
export const AREA_GESTION = { ingeniero: "Ingeniero", coordinador: "Coordinador", almacen: "Almacén", compras: "Compras", finanzas: "Finanzas" };
/** De quién era la pelota ANTES de cada paso (la espera se le anota a esa área). */
const ESPERA_DE = { ingeniero: "", coordinador: "coordinador", almacen: "almacen", compras: "compras", finanzas: "finanzas" };
export const duracionTexto = (ms) => {
  if (!(ms > 0)) return "";
  const h = ms / 3600000;
  if (h < 1) return "menos de 1 h";
  if (h < 24) return `${Math.round(h)} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "1 día" : `${d} días`;
};
export const historialGestion = ({ purchase, cot, sols = [], ahora = new Date().toISOString() }) => {
  const ev = [];
  const lineasCot = new Set((cot?.lineas || []).map(l => l.requestLineId).filter(Boolean));
  sols.forEach(s => {
    const aud = s.audit || [];
    const env = aud.find(a => a && a.action === "enviada");
    if (env) ev.push({ at: env.at, area: "ingeniero", principal: s.id === purchase?.origenSupply?.requestId, titulo: "El ingeniero envió la solicitud", quien: env.by, nota: `${s.folio || ""}${s.urgente ? " · urgente" : ""}`.trim() });
    // Los pasos por ítem (aprobación, almacén) se juntan: uno por acción, con la hora del último ítem.
    const porAccion = new Map();
    aud.forEach(a => { if (!a || !PASO_SOL[a.action] || (a.lineaId && lineasCot.size && !lineasCot.has(a.lineaId))) return; if (a.action === "devuelta_finanzas") return; const k = a.action + "|" + String(a.at).slice(0, 13); const p = porAccion.get(k); if (!p || a.at > p.at) porAccion.set(k, { ...a, n: (p?.n || 0) + 1 }); else p.n++; });
    porAccion.forEach(a => ev.push({ at: a.at, area: PASO_SOL[a.action][0], titulo: PASO_SOL[a.action][1], quien: a.by, nota: a.n > 1 ? `${a.n} ítems` : "" }));
  });
  let envios = 0;
  (cot?.audit || []).forEach(a => {
    if (!a || !PASO_COT[a.action]) return;
    let [area, titulo] = PASO_COT[a.action];
    if (a.action === "enviada" && envios++ > 0) titulo = PASO_COT.reenviada[1];
    ev.push({ at: a.at, area, titulo, quien: a.by, nota: a.action === "devuelta" || a.action === "rechazada" ? String(a.note || "").replace(/^Devuelta[^:]*:\s*/i, "") : "" });
  });
  (cot?.devolucionesFinanzas || []).forEach(d => ev.push({ at: d.at, area: "finanzas", titulo: "Finanzas devolvió la compra a Compras", quien: d.por, nota: d.motivo || "" }));
  ev.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  // Sin repetir el mismo paso pegado (aprobar la cotización escribe dos entradas).
  const pasos = ev.filter((e, i) => !(i && ev[i - 1].titulo === e.titulo && Math.abs(Date.parse(e.at) - Date.parse(ev[i - 1].at)) < 60000));
  // Una cotización puede juntar ítems de varias solicitudes: el envío de cada una arranca su propio reloj.
  pasos.forEach((e, i) => { e.esperaMs = i && e.area !== "ingeniero" ? Math.max(0, Date.parse(e.at) - Date.parse(pasos[i - 1].at)) : 0; e.espero = duracionTexto(e.esperaMs); e.esperaDe = i ? ESPERA_DE[e.area] : ""; });
  // Hoy: sigue en Finanzas desde que nació el borrador.
  const desde = purchase?.origenSupply?.aprobadoAt || purchase?.createdAt || (pasos[pasos.length - 1] || {}).at;
  const enFinanzasMs = desde ? Math.max(0, Date.parse(ahora) - Date.parse(desde)) : 0;
  const inicio = pasos.find(e => e.principal) || pasos[0];
  const totalMs = inicio ? Math.max(0, Date.parse(ahora) - Date.parse(inicio.at)) : 0;
  // Cuánto estuvo con cada área (lo que esperó antes de cada paso + lo que lleva en Finanzas).
  const porArea = {};
  pasos.forEach(e => { if (e.esperaDe) porArea[e.esperaDe] = (porArea[e.esperaDe] || 0) + e.esperaMs; });
  porArea.finanzas = (porArea.finanzas || 0) + enFinanzasMs;
  const areas = Object.entries(porArea).filter(([, ms]) => ms > 0).map(([area, ms]) => ({ area, ms, texto: duracionTexto(ms), pct: totalMs ? ms / totalMs : 0 })).sort((a, b) => b.ms - a.ms);
  return { pasos, enFinanzasMs, enFinanzas: duracionTexto(enFinanzasMs), totalMs, total: duracionTexto(totalMs), areas };
};
