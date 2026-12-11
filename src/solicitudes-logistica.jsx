// =====================================================================
// GeoLogistics — SOLICITUDES DE LOGÍSTICA (10-dic-2026)
// Pantallas: bandeja de logística (programar con carro y motorista) y
// "Mis solicitudes" para quien pide. Lógica en solicitudes-logistica-calc.js.
// =====================================================================
import { useState, useMemo } from "react";
import { store } from "./supabase.js";
import { hoyISO } from "./fechas.js";
import { Input, Select, Textarea, Btn, Chip, Modal, C_GRIS, C_VERDE, C_AZUL, C_AMARILLO, C_NARANJA, ORANGE_DARK, CHARCOAL, useIsMobile } from "./geocost-ui.jsx";
import {
  KEY_SOL_LOG, TIPOS_SOL_LOG, tipoSolLog, ESTADOS_SOL_LOG, ABIERTAS, atiendeLog, validarSolLog, siguienteFolioLog,
  choques, accionSolLog, ordenarSolLog, resumenSolLog,
} from "./solicitudes-logistica-calc.js";

const C_ROJO = { color: "#B03024", bg: "rgba(192,57,43,.10)" };
const COLOR_ESTADO = { pendiente: C_AMARILLO, programada: C_AZUL, completada: C_VERDE, rechazada: C_ROJO, cancelada: C_GRIS };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const masDias = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const fechaBonita = (iso, hoy) => {
  if (!iso) return "—";
  if (iso === hoy) return "Hoy"; if (iso === masDias(hoy, 1)) return "Mañana"; if (iso === masDias(hoy, -1)) return "Ayer";
  const [y, m, d] = iso.split("-").map(Number); return `${DIA[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MES[m - 1]}`;
};
const hora12 = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(h || "")); if (!m) return h || "—"; const H = +m[1]; return `${((H + 11) % 12) + 1}:${m[2]} ${H < 12 ? "a. m." : "p. m."}`; };
const vehTexto = (v) => v ? [v.plate || "Sin placa", [v.brand, v.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ") : "";
const VIDRIO = { padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8 };

// ── Guardado: lee la lista FRESCA, aplica el cambio, guarda y verifica ──
async function guardarSol(setSols, fn) {
  let nube;
  try { nube = await store.getCloud(KEY_SOL_LOG); }
  catch { return { error: "No hay conexión con la nube. No se guardó nada; intentá de nuevo en un momento." }; }
  const base = Array.isArray(nube) ? nube : [];
  const r = fn(base);
  if (r.error) return r;
  const ok = await store.set(KEY_SOL_LOG, r.lista);
  if (!ok) return { error: "No se pudo guardar en la nube. Intentá de nuevo." };
  try { const ver = await store.getCloud(KEY_SOL_LOG); if (Array.isArray(ver)) { setSols(ver); if (r.id && !ver.some(s => s.id === r.id)) return { error: "Se guardó, pero la nube no lo confirma. Recargá la página y revisá." }; return { ok: true }; } } catch { /* el set ya confirmó */ }
  setSols(r.lista); return { ok: true };
}

// ═════════════════════ FORMULARIO: NUEVA SOLICITUD ═════════════════════
export function NuevaSolLogImpl({ user, proyectos, sols, setSols, onCerrar }) {
  const hoy = hoyISO();
  const [f, setF] = useState({ tipo: "", motivo: "", proyecto: "", fecha: hoy, hora: "", horaRegreso: "", conMotorista: true, origen: "Plantel", destino: "", pasajeros: "", carga: "", notas: "", urgente: false });
  const [error, setError] = useState(""); const [guardando, setGuardando] = useState(false);
  const u = (k, v) => setF(x => ({ ...x, [k]: v }));
  const elegirTipo = (t) => setF(x => ({ ...x, tipo: t.id, conMotorista: t.conMotorista }));
  const enviar = async () => {
    const e = validarSolLog(f, hoy); if (e) { setError(e); return; }
    setGuardando(true); setError("");
    const id = uid(), ahora = new Date().toISOString();
    const r = await guardarSol(setSols, (base) => ({ id, lista: [...base, {
      ...f, id, folio: siguienteFolioLog(base, Number(hoy.slice(0, 4))), motivo: f.motivo.trim(), destino: f.destino.trim(), origen: f.origen.trim(),
      pasajeros: f.tipo === "personal" ? Number(f.pasajeros) : "", carga: ["material", "maquina"].includes(f.tipo) ? f.carga.trim() : "",
      solicitante: { username: user.username, nombre: user.nombre, rol: user.rol }, estado: "pendiente", asignacion: null, resultado: null,
      historial: [{ accion: "Solicitada", por: user.nombre, at: ahora, nota: "" }], createdAt: ahora, updatedAt: ahora,
    }] }));
    setGuardando(false);
    if (r.error) { setError(r.error); return; }
    onCerrar();
  };
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div>
      <div style={{ font: "700 12px/1 var(--sans)", color: "#6E6862", marginBottom: 8 }}>¿Qué necesitás? *</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 8 }}>
        {TIPOS_SOL_LOG.map(t => { const on = f.tipo === t.id; return <button key={t.id} type="button" onClick={() => elegirTipo(t)} style={{ padding: "12px 12px", borderRadius: 14, textAlign: "left", cursor: "pointer", border: on ? "1.5px solid #E8762D" : "1px solid rgba(44,42,40,.12)", background: on ? "rgba(232,118,45,.08)" : "#fff", font: "700 13.5px/1.25 var(--sans)", color: on ? ORANGE_DARK : CHARCOAL }}>{t.label}</button>; })}
      </div>
    </div>
    {f.tipo && <>
      <Textarea label="Motivo · ¿para qué es? *" value={f.motivo} onChange={e => u("motivo", e.target.value)} placeholder={f.tipo === "combustible" ? "Ej. Comprar diésel para la BG20 en Villa San Miguel" : f.tipo === "material" ? "Ej. Llevar aceite hidráulico y filtros a la perforadora" : "Contá brevemente para qué es"} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <Input label="Fecha *" type="date" value={f.fecha} min={hoy} onChange={e => u("fecha", e.target.value)} />
        <Input label="Hora *" type="time" value={f.hora} onChange={e => u("hora", e.target.value)} />
        <Input label="Regreso" hint="opcional" type="time" value={f.horaRegreso} onChange={e => u("horaRegreso", e.target.value)} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
        <Input label="Sale de" value={f.origen} onChange={e => u("origen", e.target.value)} placeholder="Plantel" />
        <Input label="Va a *" value={f.destino} onChange={e => u("destino", e.target.value)} placeholder={f.tipo === "maquina" ? "Proyecto al que va" : "Ej. Proyecto Torre Adobe, Gasolinera Puma…"} />
      </div>
      {f.tipo === "personal" && <Input label="¿Cuántas personas? *" type="number" min="1" value={f.pasajeros} onChange={e => u("pasajeros", e.target.value)} />}
      {f.tipo === "maquina" && <Input label="¿Qué máquina o equipo? *" value={f.carga} onChange={e => u("carga", e.target.value)} placeholder="Ej. Compresor Sullair 185, perforadora BG20" />}
      {f.tipo === "material" && <Textarea label="¿Qué hay que llevar? *" value={f.carga} onChange={e => u("carga", e.target.value)} placeholder="Ej. 2 cubetas de aceite 15W40, filtro de aire" />}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10, alignItems: "end" }}>
        <Select label="Proyecto" emptyLabel="Ninguno / plantel" options={(proyectos || []).map(p => ({ value: p.short, label: p.short }))} value={f.proyecto} onChange={e => u("proyecto", e.target.value)} />
        <div>
          <div style={{ font: "700 12px/1 var(--sans)", color: "#6E6862", marginBottom: 6 }}>¿Necesitás motorista?</div>
          <div style={{ display: "flex", gap: 6 }}>
            {[[true, "Sí, con motorista"], [false, "No, yo manejo"]].map(([v, l]) => <button key={l} type="button" onClick={() => u("conMotorista", v)} style={{ flex: 1, padding: "10px 8px", borderRadius: 12, cursor: "pointer", border: f.conMotorista === v ? "1.5px solid #E8762D" : "1px solid rgba(44,42,40,.12)", background: f.conMotorista === v ? "rgba(232,118,45,.08)" : "#fff", font: "700 12.5px/1 var(--sans)", color: f.conMotorista === v ? ORANGE_DARK : "#5C5853" }}>{l}</button>)}
          </div>
        </div>
      </div>
      <Textarea label="Notas" value={f.notas} onChange={e => u("notas", e.target.value)} placeholder="Algo más que logística deba saber (opcional)" style={{ minHeight: 52 }} />
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: CHARCOAL, cursor: "pointer" }}><input type="checkbox" checked={f.urgente} onChange={e => u("urgente", e.target.checked)} /> Es urgente</label>
    </>}
    {error && <div style={{ background: C_ROJO.bg, color: C_ROJO.color, borderRadius: 12, padding: "9px 12px", fontSize: 13 }}>{error}</div>}
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
      <Btn variant="ghost" onClick={onCerrar}>Cancelar</Btn>
      <Btn onClick={enviar} disabled={guardando || !f.tipo}>{guardando ? "Enviando…" : "Enviar solicitud"}</Btn>
    </div>
  </div>;
}

// ═════════════════════ PROGRAMAR (logística) ═════════════════════
function ProgramarImpl({ sol, user, vehicles, motoristas, sols, setSols, onCerrar }) {
  const [f, setF] = useState({ vehicleId: sol.asignacion?.vehicleId || "", motoristaEmpId: sol.asignacion?.motoristaEmpId || "", hora: sol.asignacion?.hora || sol.hora, nota: "" });
  const [error, setError] = useState(""); const [guardando, setGuardando] = useState(false);
  const u = (k, v) => setF(x => ({ ...x, [k]: v }));
  const vehOps = (vehicles || []).filter(v => v.estado !== "fuera_servicio" || v.id === f.vehicleId).map(v => ({ value: v.id, label: vehTexto(v) + (v.estado && v.estado !== "operativo" ? ` (${v.estado === "asignado" ? "en proyecto" : v.estado.replace("_", " ")})` : "") }));
  const motOps = (motoristas || []).map(m => ({ value: m.emp.id, label: m.emp.fullName }));
  const choca = choques(sols, { id: sol.id, fecha: sol.fecha, hora: f.hora, horaRegreso: sol.horaRegreso, vehicleId: f.vehicleId, motoristaEmpId: f.motoristaEmpId });
  const guardar = async () => {
    const v = vehicles.find(x => x.id === f.vehicleId), m = motoristas.find(x => x.emp.id === f.motoristaEmpId);
    setGuardando(true); setError("");
    const r = await guardarSol(setSols, (base) => {
      const fresca = base.find(s => s.id === sol.id);
      const a = accionSolLog(fresca, "programar", { ...f, plate: v?.plate || "", vehiculo: vehTexto(v), motorista: m?.emp.fullName || "" }, user);
      return a.error ? a : { id: sol.id, lista: base.map(s => s.id === sol.id ? a.sol : s) };
    });
    setGuardando(false);
    if (r.error) { setError(r.error); return; }
    onCerrar();
  };
  return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
    <div style={{ fontSize: 13.5, color: "#5C5853" }}><b style={{ color: CHARCOAL }}>{tipoSolLog(sol.tipo).label}</b> · {fechaBonita(sol.fecha, hoyISO())} · pidió {sol.solicitante?.nombre} · {sol.conMotorista === false ? "maneja quien pidió" : "necesita motorista"}</div>
    <Select label="Vehículo" emptyLabel="Elegí el vehículo" options={vehOps} value={f.vehicleId} onChange={e => u("vehicleId", e.target.value)} />
    <Select label={sol.conMotorista === false ? "Motorista (opcional)" : "Motorista"} emptyLabel="Sin motorista" options={motOps} value={f.motoristaEmpId} onChange={e => u("motoristaEmpId", e.target.value)} />
    <Input label="Hora de salida" type="time" value={f.hora} onChange={e => u("hora", e.target.value)} />
    <Textarea label="Nota para quien pidió" value={f.nota} onChange={e => u("nota", e.target.value)} placeholder="Opcional · ej. El carro sale del plantel" style={{ minHeight: 52 }} />
    {choca.length > 0 && <div style={{ background: C_AMARILLO.bg, color: C_AMARILLO.color, borderRadius: 12, padding: "9px 12px", fontSize: 13 }}>Ojo: ese día y a esa hora ya {choca.length === 1 ? "hay otra solicitud programada" : `hay ${choca.length} programadas`} con el mismo {choca.some(c => c.asignacion?.vehicleId === f.vehicleId) ? "vehículo" : "motorista"}: {choca.map(c => `${c.folio} (${hora12(c.asignacion?.hora || c.hora)})`).join(", ")}.</div>}
    {error && <div style={{ background: C_ROJO.bg, color: C_ROJO.color, borderRadius: 12, padding: "9px 12px", fontSize: 13 }}>{error}</div>}
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
      <Btn variant="ghost" onClick={onCerrar}>Cancelar</Btn>
      <Btn onClick={guardar} disabled={guardando}>{guardando ? "Guardando…" : sol.estado === "programada" ? "Reprogramar" : "Programar"}</Btn>
    </div>
  </div>;
}

// ═════════════════════ DETALLE ═════════════════════
function DetalleImpl({ sol, user, sols, setSols, onProgramar, onCerrar }) {
  const hoy = hoyISO();
  const [nota, setNota] = useState(""); const [modo, setModo] = useState(""); const [error, setError] = useState(""); const [guardando, setGuardando] = useState(false);
  const atiende = atiendeLog(user.rol), esDueno = sol.solicitante?.username === user.username, abierta = ABIERTAS.includes(sol.estado);
  const hacer = async (accion) => {
    if (accion === "cancelar" && !window.confirm(`¿Cancelar la solicitud ${sol.folio}?`)) return;
    setGuardando(true); setError("");
    const r = await guardarSol(setSols, (base) => { const a = accionSolLog(base.find(s => s.id === sol.id), accion, { nota }, user); return a.error ? a : { id: sol.id, lista: base.map(s => s.id === sol.id ? a.sol : s) }; });
    setGuardando(false);
    if (r.error) { setError(r.error); return; }
    onCerrar();
  };
  const fila = (k, v) => v ? <div style={{ display: "flex", gap: 10, fontSize: 13.5, padding: "6px 0", borderBottom: "1px solid rgba(44,42,40,.06)" }}><span style={{ width: 130, flexShrink: 0, color: "#8A847D" }}>{k}</span><span style={{ color: CHARCOAL, fontWeight: 600, minWidth: 0, whiteSpace: "pre-line" }}>{v}</span></div> : null;
  return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <Chip c={COLOR_ESTADO[sol.estado]}>{ESTADOS_SOL_LOG[sol.estado]?.label}</Chip>
      <Chip>{tipoSolLog(sol.tipo).label}</Chip>
      {sol.urgente && <Chip c={C_ROJO}>Urgente</Chip>}
    </div>
    <div>
      {fila("Motivo", sol.motivo)}
      {fila("Cuándo", `${fechaBonita(sol.fecha, hoy)} · ${hora12(sol.hora)}${sol.horaRegreso ? ` → regreso ${hora12(sol.horaRegreso)}` : ""}`)}
      {fila("Ruta", `${sol.origen || "—"} → ${sol.destino}`)}
      {fila("Personas", sol.pasajeros ? String(sol.pasajeros) : "")}
      {fila(sol.tipo === "maquina" ? "Máquina" : "Lleva", sol.carga)}
      {fila("Proyecto", sol.proyecto)}
      {fila("Motorista", sol.conMotorista === false ? "No, maneja quien pidió" : "Sí")}
      {fila("Notas", sol.notas)}
      {fila("Pidió", `${sol.solicitante?.nombre || "—"}`)}
      {sol.asignacion && fila("Asignado", [sol.asignacion.vehiculo, sol.asignacion.motorista, `sale ${hora12(sol.asignacion.hora)}`].filter(Boolean).join(" · ") + (sol.asignacion.nota ? `\n${sol.asignacion.nota}` : ""))}
      {sol.resultado?.nota && fila(sol.estado === "rechazada" ? "Por qué no" : "Nota", sol.resultado.nota)}
    </div>
    <div style={{ fontSize: 12, color: "#8A847D" }}>{(sol.historial || []).map(h => `${h.accion} · ${h.por} · ${new Date(h.at).toLocaleString("es-HN", { timeZone: "America/Tegucigalpa", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`).join("  ·  ")}</div>
    {modo && <Textarea label={modo === "rechazar" ? "¿Por qué no se puede? *" : "Nota (opcional)"} value={nota} onChange={e => setNota(e.target.value)} style={{ minHeight: 52 }} />}
    {error && <div style={{ background: C_ROJO.bg, color: C_ROJO.color, borderRadius: 12, padding: "9px 12px", fontSize: 13 }}>{error}</div>}
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
      {modo ? <>
        <Btn variant="ghost" onClick={() => { setModo(""); setNota(""); }}>Volver</Btn>
        <Btn variant={modo === "rechazar" ? "danger" : "success"} disabled={guardando} onClick={() => hacer(modo)}>{modo === "rechazar" ? "Rechazar" : "Marcar completada"}</Btn>
      </> : <>
        {abierta && (esDueno || atiende) && <Btn variant="ghost" disabled={guardando} onClick={() => hacer("cancelar")}>Cancelar solicitud</Btn>}
        {atiende && abierta && <Btn variant="danger" onClick={() => setModo("rechazar")}>No se puede</Btn>}
        {atiende && !abierta && sol.estado !== "completada" && <Btn variant="ghost" disabled={guardando} onClick={() => hacer("reabrir")}>Reabrir</Btn>}
        {atiende && sol.estado === "programada" && <Btn variant="success" onClick={() => setModo("completar")}>Completada</Btn>}
        {atiende && abierta && <Btn onClick={onProgramar}>{sol.estado === "programada" ? "Reprogramar" : "Programar"}</Btn>}
      </>}
    </div>
  </div>;
}

// ═════════════════════ VISTA PRINCIPAL ═════════════════════
export function SolicitudesLogistica({ user, sols, setSols, vehicles, motoristas, proyectos }) {
  const isMobile = useIsMobile();
  const hoy = hoyISO();
  const atiende = atiendeLog(user.rol);
  const [vista, setVista] = useState(atiende ? "atender" : "curso");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(null);
  const mias = (sols || []).filter(s => s.solicitante?.username === user.username);
  const res = resumenSolLog(sols, hoy);
  const visibles = useMemo(() => {
    let l = atiende && vista !== "mias" ? (sols || []) : mias;
    if (vista === "atender") l = l.filter(s => s.estado === "pendiente");
    else if (vista === "programadas") l = l.filter(s => s.estado === "programada");
    else if (vista === "curso" || vista === "mias") l = l.filter(s => ABIERTAS.includes(s.estado));
    else if (vista === "historial") l = l.filter(s => !ABIERTAS.includes(s.estado));
    const t = q.trim().toLowerCase();
    if (t) l = l.filter(s => [s.folio, s.motivo, s.destino, s.origen, s.proyecto, s.solicitante?.nombre, s.asignacion?.plate, s.asignacion?.motorista, s.carga].join(" ").toLowerCase().includes(t));
    return ordenarSolLog(l);
  }, [sols, vista, q, atiende, user.username]); // eslint-disable-line react-hooks/exhaustive-deps

  const grupos = useMemo(() => {
    if (vista === "historial") return [["", visibles.slice(0, 120)]];
    const m = new Map(); for (const s of visibles) { const k = s.fecha < hoy ? "__atras" : s.fecha; if (!m.has(k)) m.set(k, []); m.get(k).push(s); }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [visibles, vista, hoy]);

  const pills = atiende
    ? [["atender", `Por atender${res.pendientes ? ` · ${res.pendientes}` : ""}`], ["programadas", `Programadas${res.programadas ? ` · ${res.programadas}` : ""}`], ["historial", "Historial"], ["mias", "Mías"]]
    : [["curso", "En curso"], ["historial", "Historial"]];
  const tarjeta = (s) => {
    const t = tipoSolLog(s.tipo), a = s.asignacion;
    return <div key={s.id} className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} onClick={() => setModal({ t: "ver", id: s.id })} onKeyDown={e => { if (e.key === "Enter") setModal({ t: "ver", id: s.id }); }}
      style={{ ...VIDRIO, flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "stretch" : "center", gap: isMobile ? 8 : 16, cursor: "pointer", borderLeft: s.urgente && ABIERTAS.includes(s.estado) ? "3px solid #B03024" : undefined }}>
      <div style={{ minWidth: 92, display: "flex", flexDirection: isMobile ? "row" : "column", gap: isMobile ? 8 : 2, alignItems: isMobile ? "baseline" : "flex-start" }}>
        <span style={{ font: "800 18px/1 var(--display)", color: CHARCOAL }}>{hora12(a?.hora || s.hora)}</span>
        <span style={{ fontSize: 12, color: "#8A847D" }}>{fechaBonita(s.fecha, hoy)}{s.horaRegreso ? ` · vuelve ${hora12(s.horaRegreso)}` : ""}</span>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <Chip>{t.corto}</Chip>
          {s.urgente && ABIERTAS.includes(s.estado) && <Chip c={C_ROJO}>Urgente</Chip>}
          <span style={{ fontFamily: "var(--mono)", fontSize: 11.5, color: "#A39C92" }}>{s.folio}</span>
        </div>
        <div style={{ font: "700 14.5px/1.3 var(--sans)", color: CHARCOAL, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{s.motivo}</div>
        <div style={{ fontSize: 12.5, color: "#6E6862" }}>{s.origen ? `${s.origen} → ` : ""}{s.destino}{s.pasajeros ? ` · ${s.pasajeros} ${s.pasajeros === 1 ? "persona" : "personas"}` : ""}{s.carga ? ` · ${s.tipo === "maquina" ? "mover" : "lleva"} ${s.carga}` : ""}</div>
        <div style={{ fontSize: 12, color: "#8A847D" }}>Pidió {s.solicitante?.nombre}{s.proyecto ? ` · ${s.proyecto}` : ""}{s.conMotorista === false ? " · maneja quien pidió" : ""}</div>
        {a && <div style={{ fontSize: 12.5, color: C_AZUL.color, fontWeight: 700 }}>{[a.plate || a.vehiculo, a.motorista].filter(Boolean).join(" · ")}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: isMobile ? "space-between" : "flex-end" }}>
        <Chip c={COLOR_ESTADO[s.estado]}>{ESTADOS_SOL_LOG[s.estado]?.label}</Chip>
        {atiende && s.estado === "pendiente" && <Btn small onClick={(e) => { e.stopPropagation(); setModal({ t: "prog", id: s.id }); }}>Programar</Btn>}
      </div>
    </div>;
  };
  const solModal = modal?.id ? (sols || []).find(s => s.id === modal.id) : null;
  const tile = (n, l, c) => <div className="gt-vidrio" style={{ padding: "12px 16px", flex: "1 1 130px" }}><div style={{ font: "800 24px/1 var(--display)", color: c || CHARCOAL }}>{n}</div><div style={{ fontSize: 12, color: "#6E6862", marginTop: 4 }}>{l}</div></div>;
  return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
      <div>
        <div style={{ font: "800 20px/1.2 var(--display)", color: CHARCOAL }}>{atiende ? "Solicitudes de logística" : "Mis solicitudes de logística"}</div>
        <div style={{ fontSize: 12.5, color: "#6E6862", marginTop: 3 }}>{atiende ? "Programá cada una con vehículo, motorista y hora." : "Pedí un vehículo, un traslado o una diligencia; logística te confirma con carro, motorista y hora."}</div>
      </div>
      <Btn onClick={() => setModal({ t: "nueva" })}>+ Nueva solicitud</Btn>
    </div>
    {atiende && <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {tile(res.pendientes, "por atender", res.pendientes ? ORANGE_DARK : undefined)}
      {tile(res.hoy, "programadas para hoy")}
      {tile(res.programadas, "programadas en total")}
      {res.atrasadas > 0 && tile(res.atrasadas, "abiertas de días pasados", C_ROJO.color)}
    </div>}
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ display: "inline-flex", background: "rgba(44,42,40,.06)", borderRadius: 999, padding: 3, gap: 2, flexWrap: "wrap" }}>
        {pills.map(([k, l]) => <button key={k} type="button" onClick={() => setVista(k)} style={{ border: "none", cursor: "pointer", padding: "7px 14px", borderRadius: 999, font: "700 12.5px/1 var(--sans)", background: vista === k ? "#fff" : "transparent", color: vista === k ? CHARCOAL : "#6E6862", boxShadow: vista === k ? "0 1px 4px rgba(44,42,40,.12)" : "none" }}>{l}</button>)}
      </div>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar: folio, destino, placa, quién…" style={{ flex: "1 1 220px", padding: "9px 14px", borderRadius: 999, border: "1px solid rgba(44,42,40,.12)", background: "rgba(255,255,255,.7)", fontFamily: "inherit", fontSize: isMobile ? 16 : 13.5 }} />
    </div>
    {!visibles.length
      ? <div className="gt-vidrio" style={{ padding: 22, fontSize: 13.5, color: "#6E6862" }}>{vista === "atender" ? "No hay solicitudes por atender." : vista === "historial" ? "Todavía no hay solicitudes cerradas." : atiende && vista === "programadas" ? "No hay nada programado." : "No tenés solicitudes en curso. Tocá “+ Nueva solicitud” para pedir."}</div>
      : grupos.map(([k, arr]) => <div key={k || "h"} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {k && <div className="gt-label" style={{ color: k === "__atras" ? C_ROJO.color : "var(--text-3)", marginTop: 4 }}>{k === "__atras" ? "De días pasados (sin cerrar)" : fechaBonita(k, hoy)} · {arr.length}</div>}
          {arr.map(tarjeta)}
        </div>)}
    {modal?.t === "nueva" && <Modal title="Nueva solicitud de logística" onClose={() => setModal(null)} wide fondoCierra={false}><NuevaSolLogImpl user={user} proyectos={proyectos} sols={sols} setSols={setSols} onCerrar={() => setModal(null)} /></Modal>}
    {modal?.t === "ver" && solModal && <Modal title={solModal.folio} onClose={() => setModal(null)}><DetalleImpl sol={solModal} user={user} sols={sols} setSols={setSols} onProgramar={() => setModal({ t: "prog", id: solModal.id })} onCerrar={() => setModal(null)} /></Modal>}
    {modal?.t === "prog" && solModal && <Modal title={`${solModal.estado === "programada" ? "Reprogramar" : "Programar"} ${solModal.folio}`} onClose={() => setModal(null)} fondoCierra={false}><ProgramarImpl sol={solModal} user={user} vehicles={vehicles} motoristas={motoristas} sols={sols} setSols={setSols} onCerrar={() => setModal(null)} /></Modal>}
  </div>;
}
