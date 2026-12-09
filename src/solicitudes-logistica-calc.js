// =====================================================================
// GeoLogistics — SOLICITUDES DE LOGÍSTICA (10-dic-2026)
// =====================================================================
// Gerson: "que los ingenieros, Fernando, la Lic., Christian y Ana puedan
// entrar a GeoLogistics a hacer solicitudes: pedir un carro a una hora para
// comprar combustible, compras varias, ir a dejar personal, que le lleven
// aceites o piezas… hoy todo es por WhatsApp".
//
// Key `lg-solicitudes` (solo getCloud):
// [{ id, folio LOG-AAAA-NNNN, tipo, motivo, proyecto, fecha YYYY-MM-DD,
//    hora "HH:MM", horaRegreso "HH:MM"|"", conMotorista, origen, destino,
//    pasajeros, carga (qué llevar / qué máquina mover), notas, urgente,
//    solicitante {username, nombre, rol},
//    estado pendiente|programada|completada|rechazada|cancelada,
//    asignacion {vehicleId, plate, vehiculo, motoristaEmpId, motorista, hora, nota, por, at} | null,
//    resultado {nota, por, at} | null,     // rechazo, cancelación o cierre
//    historial [{accion, por, at, nota}], createdAt, updatedAt }]
// =====================================================================

export const KEY_SOL_LOG = "lg-solicitudes";

export const TIPOS_SOL_LOG = [
  { id: "combustible", label: "Comprar combustible", corto: "Combustible", conMotorista: false },
  { id: "compras", label: "Compras varias", corto: "Compras varias", conMotorista: false },
  { id: "personal", label: "Llevar o traer personal", corto: "Personal", conMotorista: true },
  { id: "material", label: "Llevar material, repuestos o piezas", corto: "Material", conMotorista: true },
  { id: "maquina", label: "Mover una máquina o equipo", corto: "Máquina", conMotorista: true },
  { id: "vehiculo", label: "Reservar un vehículo", corto: "Vehículo", conMotorista: false },
  { id: "otro", label: "Otra diligencia", corto: "Otro", conMotorista: true },
];
export const tipoSolLog = (id) => TIPOS_SOL_LOG.find(t => t.id === id) || TIPOS_SOL_LOG[TIPOS_SOL_LOG.length - 1];

export const ESTADOS_SOL_LOG = {
  pendiente: { label: "Por atender", orden: 0 },
  programada: { label: "Programada", orden: 1 },
  completada: { label: "Completada", orden: 2 },
  rechazada: { label: "Rechazada", orden: 3 },
  cancelada: { label: "Cancelada", orden: 4 },
};
export const ABIERTAS = ["pendiente", "programada"];

// Quién pide y quién atiende.
export const ROLES_PIDEN_LOG = ["admin", "logistica", "residente", "coordinador_maquinas", "tesoreria", "costos", "asistente_compras"];
export const ROLES_ATIENDEN_LOG = ["admin", "logistica"];
export const puedePedirLog = (rol) => ROLES_PIDEN_LOG.includes(rol);
export const atiendeLog = (rol) => ROLES_ATIENDEN_LOG.includes(rol);

const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const txt = (s) => String(s ?? "").trim();
export const minutos = (h) => { if (!HORA.test(txt(h))) return null; const [a, b] = txt(h).split(":").map(Number); return a * 60 + b; };

/** Revisa una solicitud antes de enviarla; "" si está bien. hoy = YYYY-MM-DD de Honduras. */
export function validarSolLog(s, hoy) {
  if (!TIPOS_SOL_LOG.some(t => t.id === s?.tipo)) return "Elegí qué necesitás.";
  if (txt(s.motivo).length < 5) return "Contá para qué es (motivo).";
  if (!FECHA.test(txt(s.fecha))) return "Poné la fecha.";
  if (hoy && s.fecha < hoy) return "La fecha ya pasó.";
  if (!HORA.test(txt(s.hora))) return "Poné la hora en que lo necesitás.";
  if (txt(s.horaRegreso)) {
    if (!HORA.test(txt(s.horaRegreso))) return "La hora de regreso no es válida.";
    if (minutos(s.horaRegreso) <= minutos(s.hora)) return "La hora de regreso tiene que ser después de la de salida.";
  }
  if (!txt(s.destino)) return "¿A dónde hay que ir?";
  if (s.tipo === "personal" && !(Number(s.pasajeros) > 0)) return "¿Cuántas personas van?";
  if (s.tipo === "material" && txt(s.carga).length < 3) return "¿Qué hay que llevar?";
  if (s.tipo === "maquina" && txt(s.carga).length < 3) return "¿Qué máquina o equipo hay que mover?";
  if (s.tipo === "maquina" && !txt(s.origen)) return "¿De dónde sale la máquina?";
  return "";
}

/** LOG-AAAA-NNNN correlativo del año. */
export function siguienteFolioLog(lista, anio) {
  const pre = `LOG-${anio}-`;
  const max = (lista || []).reduce((m, s) => { const f = String(s?.folio || ""); return f.startsWith(pre) ? Math.max(m, Number(f.slice(pre.length)) || 0) : m; }, 0);
  return pre + String(max + 1).padStart(4, "0");
}

/** Rango en minutos de un viaje programado (sin hora de regreso = 2 horas). */
export function rangoViaje(s) {
  const ini = minutos(s?.asignacion?.hora || s?.hora); if (ini == null) return null;
  const fin = minutos(s?.horaRegreso);
  return [ini, fin != null && fin > ini ? fin : ini + 120];
}

/** Otras solicitudes PROGRAMADAS que usan el mismo vehículo o motorista ese día y a la misma hora. */
export function choques(lista, { id, fecha, hora, horaRegreso, vehicleId, motoristaEmpId }) {
  const r = rangoViaje({ hora, horaRegreso }); if (!r || !fecha) return [];
  return (lista || []).filter(s => s && s.id !== id && s.estado === "programada" && s.fecha === fecha && s.asignacion
    && ((vehicleId && s.asignacion.vehicleId === vehicleId) || (motoristaEmpId && s.asignacion.motoristaEmpId === motoristaEmpId)))
    .filter(s => { const o = rangoViaje(s); return o && o[0] < r[1] && r[0] < o[1]; });
}

const PASOS = {
  programar: ["pendiente", "programada"],
  completar: ["programada"],
  rechazar: ["pendiente", "programada"],
  cancelar: ["pendiente", "programada"],
  reabrir: ["rechazada", "cancelada"],
};

/**
 * Aplica una acción sobre la solicitud FRESCA de la nube. Devuelve {sol} o {error}.
 * quien = {username, nombre, rol}.
 */
export function accionSolLog(sol, accion, datos = {}, quien = {}, ahora = new Date().toISOString()) {
  if (!sol) return { error: "No encontré la solicitud; recargá la página." };
  if (!PASOS[accion]) return { error: "Acción desconocida." };
  if (!PASOS[accion].includes(sol.estado)) return { error: `La solicitud ya está ${ESTADOS_SOL_LOG[sol.estado]?.label.toLowerCase() || sol.estado}; recargá la página.` };
  const atiende = atiendeLog(quien.rol), esDueno = sol.solicitante?.username === quien.username;
  if (accion === "cancelar" ? !(esDueno || atiende) : !atiende) return { error: "No tenés permiso para esto." };
  const nota = txt(datos.nota);
  const por = quien.nombre || quien.username || "";
  let s = { ...sol, updatedAt: ahora };
  if (accion === "programar") {
    if (!datos.vehicleId && sol.conMotorista !== false && !datos.motoristaEmpId) return { error: "Elegí el vehículo o el motorista." };
    if (!datos.vehicleId && sol.conMotorista === false) return { error: "Elegí el vehículo." };
    const hora = txt(datos.hora) || sol.hora;
    if (!HORA.test(hora)) return { error: "La hora no es válida." };
    s.estado = "programada";
    s.asignacion = { vehicleId: datos.vehicleId || "", plate: datos.plate || "", vehiculo: datos.vehiculo || "", motoristaEmpId: datos.motoristaEmpId || "", motorista: datos.motorista || "", hora, nota, por, at: ahora };
  } else if (accion === "rechazar") {
    if (nota.length < 5) return { error: "Explicá por qué no se puede." };
    s.estado = "rechazada"; s.resultado = { nota, por, at: ahora };
  } else if (accion === "cancelar") {
    s.estado = "cancelada"; s.resultado = { nota: nota || "Cancelada por quien la pidió", por, at: ahora };
  } else if (accion === "completar") {
    s.estado = "completada"; s.resultado = { nota, por, at: ahora };
  } else if (accion === "reabrir") {
    s.estado = "pendiente"; s.resultado = null; s.asignacion = null;
  }
  const etiqueta = { programar: sol.estado === "programada" ? "Reprogramada" : "Programada", completar: "Completada", rechazar: "Rechazada", cancelar: "Cancelada", reabrir: "Reabierta" }[accion];
  s.historial = [...(sol.historial || []), { accion: etiqueta, por, at: ahora, nota }];
  return { sol: s };
}

/** Orden de trabajo: abiertas por fecha y hora (urgentes primero el mismo día), cerradas al final, lo más nuevo arriba. */
export function ordenarSolLog(lista) {
  return (lista || []).slice().sort((a, b) => {
    const ab = ABIERTAS.includes(a.estado), bb = ABIERTAS.includes(b.estado);
    if (ab !== bb) return ab ? -1 : 1;
    if (ab) return `${a.fecha} ${a.urgente ? "0" : "1"} ${(a.asignacion?.hora || a.hora)}`.localeCompare(`${b.fecha} ${b.urgente ? "0" : "1"} ${(b.asignacion?.hora || b.hora)}`);
    return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
  });
}

/** Cifras para la cabecera. */
export function resumenSolLog(lista, hoy) {
  const l = lista || [];
  return {
    pendientes: l.filter(s => s.estado === "pendiente").length,
    hoy: l.filter(s => s.estado === "programada" && s.fecha === hoy).length,
    programadas: l.filter(s => s.estado === "programada").length,
    atrasadas: l.filter(s => ABIERTAS.includes(s.estado) && s.fecha < hoy).length,
  };
}
