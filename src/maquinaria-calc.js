// =====================================================================
// GeoMachinery — horómetro y mantenimiento por HORAS (3-dic-2026, Gerson:
// "como la flota de GeoLogistics pero para las máquinas de Fernando; los
// operadores le reportan todos los días el horómetro y así ve cuándo le toca
// el mantenimiento"). Lógica PURA (sin React ni store): tests/maquinaria-calc.test.mjs.
//
// Lecturas (`mq-horometro`): [{id, machineId, fecha "YYYY-MM-DD", horas,
//   operador, estado "bien"|"detalle", nota, fotoId?, por, porNombre, at,
//   anulado?, anuladoPor?, anuladoAt?, motivoAnulacion?}]
// Mantenimientos (`mq-mantenimientos`): [{id, machineId, fecha, tipo
//   "preventivo"|"correctivo"|"emergencia", horas, descripcion, taller, costo,
//   proxServicioHoras?, por, porNombre, at}]
// Campos ADITIVOS en `mq-machines`: horometro, horometroFecha,
//   mantIntervaloHoras, ultimoServicioHoras, ultimoServicioFecha,
//   proxServicioHoras, estado, marca, modelo, serie, anio, operador,
//   proyecto, notas, fotoFile {fileId}.
// =====================================================================

export const INTERVALO_HORAS_DEFAULT = 250;
export const PRONTO_PCT = 0.15;          // "pronto" = falta el 15 % del intervalo o menos
export const MAX_HORAS_DIA = 24;

const num = (v) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const r1 = (n) => Math.round(n * 10) / 10;
const aUTC = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };
export const diasEntre = (a, b) => Math.round((aUTC(b) - aUTC(a)) / 86400000);

export const intervaloHorasDe = (m) => num(m?.mantIntervaloHoras) > 0 ? num(m.mantIntervaloHoras) : INTERVALO_HORAS_DEFAULT;

/** Lecturas vigentes de una máquina, de la más vieja a la más nueva. */
export const lecturasDe = (lecturas, machineId) => (lecturas || [])
  .filter(l => l && l.machineId === machineId && !l.anulado && num(l.horas) > 0)
  .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.at || "").localeCompare(String(b.at || "")));

/** La última lectura (o null). */
export const ultimaLectura = (lecturas, machineId) => { const l = lecturasDe(lecturas, machineId); return l.length ? l[l.length - 1] : null; };

/** Horómetro actual: la última lectura, o lo que diga la ficha si es más alto (carga inicial). */
export const horometroActual = (m, lecturas) => {
  const u = ultimaLectura(lecturas, m?.id);
  return Math.max(num(u?.horas), num(m?.horometro)) || null;
};

/**
 * Próximo servicio por horas.
 * → {urgencia "vencido"|"pronto"|"ok"|"sin_plan", prox, falta, pct, intervalo}
 *   prox = proxServicioHoras de la ficha, o último servicio + intervalo.
 *   pct  = avance desde el último servicio (0..1+), null sin último servicio.
 */
export const estadoServicio = (m, actual) => {
  const intervalo = intervaloHorasDe(m);
  const ult = num(m?.ultimoServicioHoras) > 0 ? num(m.ultimoServicioHoras) : null;
  const prox = num(m?.proxServicioHoras) > 0 ? num(m.proxServicioHoras) : ult != null ? ult + intervalo : null;
  if (prox == null || !(num(actual) > 0)) return { urgencia: "sin_plan", prox, falta: null, pct: null, intervalo };
  const falta = r1(prox - num(actual));
  const base = ult != null ? ult : prox - intervalo;
  const pct = Math.max(0, (num(actual) - base) / (prox - base || intervalo));
  const urgencia = falta < 0 ? "vencido" : falta <= intervalo * PRONTO_PCT ? "pronto" : "ok";
  return { urgencia, prox, falta, pct, intervalo };
};
export const ORDEN_URGENCIA = { vencido: 0, pronto: 1, ok: 2, sin_plan: 3 };

/** Horas por día de trabajo con las lecturas de los últimos `dias` días (null si no alcanza). */
export const horasPorDia = (lecturas, machineId, hoy, dias = 30) => {
  const l = lecturasDe(lecturas, machineId).filter(x => diasEntre(x.fecha, hoy) <= dias);
  if (l.length < 2) return null;
  const a = l[0], b = l[l.length - 1];
  const d = diasEntre(a.fecha, b.fecha);
  if (d <= 0) return null;
  return r1((num(b.horas) - num(a.horas)) / d);
};

/** En cuántos días le toca el servicio a ese ritmo (null si no se sabe). */
export const diasParaServicio = (est, ritmo) => est && est.falta != null && ritmo > 0 ? Math.max(0, Math.ceil(est.falta / ritmo)) : null;

/**
 * Valida una lectura nueva contra las que ya hay.
 * → {error} | {ok: true, aviso?, salto}
 *   · horas > 0; no puede ser MENOR que una lectura de una fecha anterior ni
 *     mayor que una de una fecha posterior (el horómetro solo sube).
 *   · aviso si sube más de 24 h por día desde la lectura anterior.
 */
export const validarLectura = (lecturas, machineId, { fecha, horas }, idIgnorar = null) => {
  const h = num(horas);
  if (!(h > 0)) return { error: "Escribí cuántas horas marca el horómetro." };
  if (!fecha) return { error: "Elegí la fecha." };
  const ls = lecturasDe(lecturas, machineId).filter(x => x.id !== idIgnorar);
  const antes = ls.filter(x => x.fecha <= fecha).pop() || null;
  const despues = ls.find(x => x.fecha > fecha) || null;
  if (antes && h < num(antes.horas)) return { error: `El horómetro no baja: el ${antes.fecha} marcaba ${num(antes.horas).toLocaleString("es-HN")} h.` };
  if (despues && h > num(despues.horas)) return { error: `El ${despues.fecha} marcaba ${num(despues.horas).toLocaleString("es-HN")} h: esta lectura no puede ser mayor.` };
  const salto = antes ? r1(h - num(antes.horas)) : 0;
  const d = antes ? Math.max(1, diasEntre(antes.fecha, fecha)) : 1;
  const aviso = antes && salto > MAX_HORAS_DIA * d ? `Subió ${salto.toLocaleString("es-HN")} h en ${d} día${d === 1 ? "" : "s"}: ¿está bien escrito?` : "";
  return { ok: true, salto, aviso, antes };
};

/** Máquinas activas que no tienen lectura de HOY (el reporte del día). */
export const faltanReporte = (machines, lecturas, hoy) => (machines || [])
  .filter(m => m && m.estado !== "fuera_servicio")
  .filter(m => ultimaLectura(lecturas, m.id)?.fecha !== hoy);

/** Avisos de la ficha: servicio atrasado / próximo y "no reportan horómetro desde…". */
export const alertasMaquina = (m, lecturas, hoy) => {
  const out = [];
  const est = estadoServicio(m, horometroActual(m, lecturas));
  if (est.urgencia === "vencido") out.push({ nivel: "vencido", txt: `Servicio atrasado ${Math.abs(est.falta).toLocaleString("es-HN")} h` });
  else if (est.urgencia === "pronto") out.push({ nivel: "pronto", txt: `Servicio en ${est.falta.toLocaleString("es-HN")} h` });
  const u = ultimaLectura(lecturas, m.id);
  if (u && m.estado !== "fuera_servicio" && diasEntre(u.fecha, hoy) >= 3) out.push({ nivel: "pronto", txt: `Sin horómetro desde hace ${diasEntre(u.fecha, hoy)} días` });
  return out;
};

/** Al registrar un PREVENTIVO: el próximo sugerido = horas al hacerlo + intervalo. */
export const proximoServicioSugerido = (m, horas) => num(horas) > 0 ? num(horas) + intervaloHorasDe(m) : null;
