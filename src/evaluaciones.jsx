// =====================================================================
// EVALUACIONES POR EQUIPO — pantallas (9-dic-2026, Gerson)
// Cada jefe evalúa a SU equipo desde GeoTeam (Mi RRHH → Evaluar a mi equipo),
// con los criterios de ese equipo. Coordinación (admin / tesorería) arma los
// equipos, ajusta los criterios y ve el avance. Nadie ve su propia evaluación.
// Lógica pura y forma de los datos: evaluaciones-calc.js.
// Todo componente vive a NIVEL DE MÓDULO (definidos adentro se remontan y
// pierden lo escrito).
// =====================================================================
import { useState, useEffect, useMemo, useCallback } from "react";
import { store } from "./supabase.js";
import { hoyISO } from "./fechas.js";
import { USERS } from "./users.js";
import { Input, Textarea, Select, Btn, Chip, Modal, useIsMobile, uid, CHARCOAL, ORANGE, ORANGE_DARK, C_GRIS, C_VERDE, C_AZUL, C_AMARILLO, C_NARANJA } from "./geocost-ui.jsx";
import { KEY_EVAL_CONFIG, KEY_EVALUACIONES, ESCALA, PLANTILLAS_BASE, configEfectiva, cicloActivo, plantillaDeMiembro, equiposDe, notaDe, pctDe, etiquetaNota,
  validarEnvio, faltanPorCalificar, evaluacionDe, nuevaEvaluacion, puedeVer, puedeEditar, esSobreMi, esAdminEval, avanceEquipo, resumenCiclo, validarEquipo, validarPlantilla, calificacionesPorPersona, fechaLarga, diasParaLimite, textoLimite } from "./evaluaciones-calc.js";

const C_ROJO = { color: "#B03024", bg: "rgba(192,57,43,.09)" };
const TONO = { verde: C_VERDE, azul: C_AZUL, gris: C_GRIS, arena: C_AMARILLO, rojo: C_ROJO, naranja: C_NARANJA };
const TONO_NOTA = { 1: C_ROJO, 2: C_AMARILLO, 3: C_AZUL, 4: C_VERDE, 5: C_VERDE };
const fechaHora = (iso) => iso ? new Date(iso).toLocaleString("es-HN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Tegucigalpa" }) : "";
const sinAcentos = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ── Datos: lectura y guardado (siempre sobre la nube fresca + verify) ──
export function useEvaluaciones() {
  const [cfg, setCfg] = useState(null);
  const [evals, setEvals] = useState([]);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");
  const cargar = useCallback(async () => {
    try {
      const [c, e] = await Promise.all([store.getCloud(KEY_EVAL_CONFIG), store.getCloud(KEY_EVALUACIONES)]);
      setCfg(c && typeof c === "object" && !Array.isArray(c) ? c : null); setEvals(Array.isArray(e) ? e : []); setError("");
    } catch { setError("No se pudieron leer las evaluaciones. Revisá la conexión."); }
    setListo(true);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  /** Guarda UNA evaluación sobre la lista fresca. Devuelve {ok, error}. */
  const guardarEval = useCallback(async (ev, user) => {
    let nube; try { nube = await store.getCloud(KEY_EVALUACIONES); } catch { return { ok: false, error: "La nube no responde. No se guardó; probá de nuevo." }; }
    const lista = Array.isArray(nube) ? nube : [];
    const i = lista.findIndex(x => x && (x.id === ev.id || (x.cicloId === ev.cicloId && x.equipoId === ev.equipoId && x.miembroId === ev.miembroId)));
    const actual = i >= 0 ? lista[i] : null;
    if (actual && actual.estado === "enviada" && !esAdminEval(user.rol)) { setEvals(lista); return { ok: false, error: "Esta evaluación ya fue enviada. Si hay que corregirla, pedile a Coordinación que la reabra." }; }
    const fila = { ...ev, id: actual ? actual.id : ev.id, createdAt: actual ? actual.createdAt : ev.createdAt };
    const next = actual ? lista.map((x, k) => k === i ? fila : x) : [...lista, fila];
    const ok = await store.set(KEY_EVALUACIONES, next);
    if (!ok) return { ok: false, error: "No se pudo guardar en la nube. Lo que escribiste sigue aquí; probá de nuevo." };
    try { const v = await store.getCloud(KEY_EVALUACIONES); if (!Array.isArray(v) || !v.some(x => x && x.id === fila.id && x.updatedAt === fila.updatedAt)) return { ok: false, error: "Se envió pero no pude confirmar que quedó guardado. Probá de nuevo." }; setEvals(v); }
    catch { setEvals(next); }
    return { ok: true, ev: fila };
  }, []);

  /** Cambia la configuración (equipos, criterios, ciclos) sobre la nube fresca. */
  const guardarConfig = useCallback(async (fn, user) => {
    let nube; try { nube = await store.getCloud(KEY_EVAL_CONFIG); } catch { return { ok: false, error: "La nube no responde. No se guardó; probá de nuevo." }; }
    const base = nube && typeof nube === "object" && !Array.isArray(nube) ? nube : {};
    const next = { ...fn(base), updatedAt: new Date().toISOString(), updatedBy: user?.nombre || user?.username || "" };
    const ok = await store.set(KEY_EVAL_CONFIG, next);
    if (!ok) return { ok: false, error: "No se pudo guardar en la nube. Probá de nuevo." };
    try { const v = await store.getCloud(KEY_EVAL_CONFIG); if (!v || v.updatedAt !== next.updatedAt) return { ok: false, error: "Se envió pero no pude confirmar que quedó guardado. Probá de nuevo." }; setCfg(v); }
    catch { setCfg(next); }
    return { ok: true };
  }, []);

  return { cfg, evals, listo, error, cargar, guardarEval, guardarConfig };
}

// ── Piezas chicas ──
const Avatar = ({ nombre, dataUrl, size = 42 }) => {
  const ini = String(nombre || "?").replace(/\b(Lic|Ing|Dr|Dra|Abog|Don)\.?\s/g, "").split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return <div style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), flexShrink: 0, overflow: "hidden", background: dataUrl ? "#EEE" : "rgba(44,42,40,.07)", display: "flex", alignItems: "center", justifyContent: "center", color: "#6E6862", font: `800 ${Math.round(size * 0.36)}px/1 var(--display)` }}>
    {dataUrl ? <img src={dataUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : ini}
  </div>;
};
const Barra = ({ pct, color = ORANGE }) => <div style={{ height: 6, borderRadius: 999, background: "rgba(44,42,40,.08)", overflow: "hidden" }}><div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", background: color, borderRadius: 999, transition: "width .6s cubic-bezier(.22,1,.36,1)" }} /></div>;
const Cifra = ({ n, label, tono }) => <div className="gt-vidrio" style={{ padding: "12px 16px", minWidth: 0 }}>
  <div style={{ font: "800 24px/1 var(--display)", color: tono ? tono.color : CHARCOAL, letterSpacing: "-.02em" }}>{n}</div>
  <div style={{ fontSize: 11.5, color: "#6E6862", marginTop: 5 }}>{label}</div>
</div>;
const Pista = ({ opciones, valor, onChange }) => <div style={{ display: "inline-flex", padding: 3, borderRadius: 999, background: "rgba(44,42,40,.06)", gap: 2, maxWidth: "100%", overflowX: "auto" }}>
  {opciones.map(o => <button key={o.k} type="button" onClick={() => onChange(o.k)} aria-pressed={valor === o.k} style={{ padding: "8px 15px", borderRadius: 999, border: "none", cursor: "pointer", whiteSpace: "nowrap", font: "700 12.5px/1 var(--sans)", background: valor === o.k ? "#fff" : "transparent", color: valor === o.k ? CHARCOAL : "#6E6862", boxShadow: valor === o.k ? "0 1px 4px rgba(44,42,40,.14)" : "none" }}>{o.label}</button>)}
</div>;
const Aviso = ({ children, tono = "arena" }) => <div style={{ background: tono === "rojo" ? "rgba(192,57,43,.07)" : "#FAF5EE", border: `1px solid ${tono === "rojo" ? "rgba(192,57,43,.2)" : "#DCC9B0"}`, color: tono === "rojo" ? "#B03024" : "#7A5230", borderRadius: 14, padding: "10px 14px", fontSize: 12.5, lineHeight: 1.45 }}>{children}</div>;
const BotonX = ({ label, onClick }) => <button type="button" aria-label={label} title={label} onClick={onClick} style={{ width: 32, height: 32, borderRadius: "50%", border: "1px solid rgba(44,42,40,.12)", background: "#fff", color: "#6E6862", cursor: "pointer", flexShrink: 0 }}>✕</button>;

// ── Un equipo con su gente y el estado de cada evaluación ──
function TarjetaEquipo({ equipo, cfg, evals, ciclo, user, emps, fotoDe, onAbrir, conEvaluador, isMobile }) {
  const av = avanceEquipo(equipo, evals, ciclo.id);
  const filas = av.filas.filter(f => !esSobreMi(f.miembro, user));
  const empDe = (m) => m.empId ? (emps || []).find(e => e.id === m.empId) : null;
  return <div className="gt-vidrio" style={{ padding: isMobile ? "14px 14px 8px" : "18px 20px 10px" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <div style={{ font: "800 17px/1.2 var(--display)", color: CHARCOAL }}>{equipo.nombre}</div>
        <div style={{ fontSize: 12.5, color: "#6E6862", marginTop: 3 }}>{conEvaluador ? `Evalúa ${equipo.evaluadorNombre || equipo.evaluador} · ` : ""}{av.enviadas} de {av.total} enviadas{av.borradores ? ` · ${av.borradores} en borrador` : ""}</div>
      </div>
      {av.promedio != null && <Chip c={TONO[etiquetaNota(av.promedio).tono]}>Promedio {av.promedio.toFixed(1)}</Chip>}
      <div style={{ flex: "0 0 120px" }}><Barra pct={av.total ? (av.enviadas / av.total) * 100 : 0} color={av.total && av.enviadas === av.total ? "#2F9E62" : ORANGE} /></div>
    </div>
    <div style={{ marginTop: 10 }}>
      {!filas.length && <div style={{ fontSize: 13, color: "#A39C92", padding: "10px 0 12px" }}>Este equipo todavía no tiene personas.</div>}
      {filas.map(({ miembro: m, ev, estado }) => {
        const pl = plantillaDeMiembro(cfg, equipo, m); const et = ev ? etiquetaNota(ev.nota) : null; const e = empDe(m);
        const abre = () => onAbrir(equipo, m);
        return <div key={m.id} role="button" tabIndex={0} onClick={abre} onKeyDown={k => { if (k.key === "Enter") abre(); }} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 2px", borderTop: "1px solid rgba(44,42,40,.07)", cursor: "pointer", flexWrap: isMobile ? "wrap" : "nowrap" }}>
          <Avatar nombre={m.nombre} dataUrl={e && fotoDe ? fotoDe(e) : null} />
          <div style={{ flex: "1 1 180px", minWidth: 0 }}>
            <div style={{ font: "700 14.5px/1.25 var(--sans)", color: CHARCOAL, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.nombre}</div>
            <div style={{ fontSize: 12, color: "#6E6862", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{[m.cargo, pl ? pl.nombre : "Sin criterios"].filter(Boolean).join(" · ")}</div>
          </div>
          {estado === "enviada" ? <><div style={{ textAlign: "right" }}><span style={{ font: "800 18px/1 var(--display)", color: TONO[et.tono].color }}>{ev.nota != null ? ev.nota.toFixed(1) : "—"}</span><span style={{ fontSize: 11.5, color: "#A39C92" }}> / 5</span></div><Chip c={TONO[et.tono]}>{et.texto}</Chip></>
            : estado === "borrador" ? <Chip c={C_AMARILLO}>Borrador · {ev.criterios.length - faltanPorCalificar(ev).length} de {ev.criterios.length}</Chip>
            : <Chip c={C_GRIS}>Sin evaluar</Chip>}
          <span style={{ font: "700 12.5px/1 var(--sans)", color: ORANGE_DARK, whiteSpace: "nowrap", minWidth: 68, textAlign: "right" }}>{estado === "enviada" ? "Ver" : estado === "borrador" ? "Continuar" : "Evaluar"} ›</span>
        </div>;
      })}
    </div>
  </div>;
}

// ── La evaluación de una persona ──
function EvalFormImpl({ inicial, nueva, editable, admin, user, foto, onGuardar, onClose }) {
  const isMobile = useIsMobile();
  const [ev, setEv] = useState(inicial);
  const [sucio, setSucio] = useState(false);
  const [guardada, setGuardada] = useState(!nueva);
  const [guardando, setGuardando] = useState("");
  const [error, setError] = useState("");
  const set = (patch) => { setEv(x => ({ ...x, ...patch })); setSucio(true); setError(""); };
  const setCrit = (id, patch) => { setEv(x => ({ ...x, criterios: x.criterios.map(k => k.id === id ? { ...k, ...patch } : k) })); setSucio(true); setError(""); };
  const nota = notaDe(ev.criterios), et = etiquetaNota(nota), faltan = faltanPorCalificar(ev).length;
  const enviada = ev.estado === "enviada";
  const lectura = !editable || (enviada && !admin);
  const cerrar = () => { if (sucio && !lectura && !window.confirm("Hay cambios sin guardar. ¿Cerrar y perderlos?")) return; onClose(); };
  const guardar = async (accion) => {
    if (accion === "enviar") { const err = validarEnvio(ev); if (err) { setError(err); return; } if (!window.confirm(`¿Enviar la evaluación de ${ev.nombre}? Queda con nota ${nota.toFixed(1)} de 5 y ya no la vas a poder cambiar.`)) return; }
    if (accion === "reabrir" && !window.confirm(`¿Reabrir la evaluación de ${ev.nombre}? Vuelve a borrador para corregirla.`)) return;
    const ahora = new Date().toISOString(), por = user.nombre || user.username;
    const next = { ...ev, nota: notaDe(ev.criterios), updatedAt: ahora, cargadaPor: { username: user.username, nombre: por },
      estado: accion === "enviar" ? "enviada" : accion === "reabrir" ? "borrador" : ev.estado,
      enviadaAt: accion === "enviar" ? ahora : accion === "reabrir" ? null : ev.enviadaAt || null,
      historial: [...(ev.historial || []), { accion: accion === "enviar" ? "Enviada" : accion === "reabrir" ? "Reabierta" : enviada ? "Corregida" : "Borrador guardado", por, at: ahora }].slice(-30) };
    setGuardando(accion);
    const r = await onGuardar(next);
    setGuardando("");
    if (!r.ok) { setError(r.error); return; }
    setEv(r.ev || next); setSucio(false); setGuardada(true);
    if (accion === "enviar") onClose();
  };
  return <Modal title="Evaluación de desempeño" onClose={cerrar} wide fondoCierra={false}>
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", background: "#F7F6F4", borderRadius: 16, padding: "14px 16px" }}>
        <Avatar nombre={ev.nombre} dataUrl={foto} size={54} />
        <div style={{ flex: "1 1 200px", minWidth: 0 }}>
          <div style={{ font: "800 18px/1.2 var(--display)", color: CHARCOAL }}>{ev.nombre}</div>
          <div style={{ fontSize: 12.5, color: "#6E6862", marginTop: 3 }}>{[ev.cargo, ev.equipoNombre].filter(Boolean).join(" · ")}</div>
          <div style={{ fontSize: 12, color: "#A39C92", marginTop: 3 }}>{ev.cicloNombre} · evalúa {ev.evaluador?.nombre || ev.evaluador?.username}{ev.plantillaNombre ? ` · criterios de ${ev.plantillaNombre}` : ""}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div><span style={{ font: "800 30px/1 var(--display)", color: TONO[et.tono].color, letterSpacing: "-.02em" }}>{nota != null ? nota.toFixed(1) : "—"}</span><span style={{ fontSize: 13, color: "#A39C92" }}> / 5</span></div>
          <div style={{ marginTop: 6 }}><Chip c={enviada ? TONO[et.tono] : C_GRIS}>{enviada ? et.texto : faltan ? `Faltan ${faltan} por calificar` : `${et.texto} · ${pctDe(nota)} %`}</Chip></div>
        </div>
      </div>
      {enviada && <Aviso>{admin ? "Ya fue enviada. Podés corregirla y guardar, o reabrirla para que su jefe la cambie." : `Enviada el ${fechaHora(ev.enviadaAt)}. Ya no se puede cambiar; si hay que corregirla, pedile a Coordinación que la reabra.`}</Aviso>}
      {!ev.criterios.length && <Aviso tono="rojo">Este equipo no tiene criterios cargados.</Aviso>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {ev.criterios.map((k, i) => { const baja = Number(k.nota) > 0 && Number(k.nota) <= 2; return <div key={k.id} style={{ border: "1px solid rgba(44,42,40,.09)", borderRadius: 16, padding: isMobile ? "12px 12px" : "13px 16px", display: "flex", flexDirection: "column", gap: 9 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: isMobile ? "wrap" : "nowrap" }}>
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <div style={{ font: "700 14.5px/1.3 var(--sans)", color: CHARCOAL }}><span style={{ color: "#A39C92", fontWeight: 600 }}>{i + 1}. </span>{k.nombre}</div>
              {k.ayuda && <div style={{ fontSize: 12.5, color: "#6E6862", marginTop: 3, lineHeight: 1.4 }}>{k.ayuda}</div>}
            </div>
            <div role="radiogroup" aria-label={k.nombre} style={{ display: "flex", gap: 5, flexShrink: 0, width: isMobile ? "100%" : "auto" }}>
              {ESCALA.map(o => { const on = Number(k.nota) === o.n, c = TONO_NOTA[o.n]; return <button key={o.n} type="button" role="radio" aria-checked={on} title={o.label} disabled={lectura} onClick={() => setCrit(k.id, { nota: on ? null : o.n })}
                style={{ flex: isMobile ? 1 : "0 0 auto", minWidth: isMobile ? 0 : 60, padding: "7px 4px 6px", borderRadius: 12, border: on ? `1.5px solid ${c.color}` : "1px solid rgba(44,42,40,.12)", background: on ? c.bg : "#fff", color: on ? c.color : "#6E6862", cursor: lectura ? "default" : "pointer", opacity: lectura && !on ? 0.45 : 1, fontFamily: "inherit" }}>
                <div style={{ font: "800 16px/1 var(--display)" }}>{o.n}</div><div style={{ fontSize: 9.5, fontWeight: 700, marginTop: 3, whiteSpace: "nowrap" }}>{o.corto}</div></button>; })}
            </div>
          </div>
          {(!lectura || k.comentario) && <input value={k.comentario || ""} disabled={lectura} onChange={e => setCrit(k.id, { comentario: e.target.value })} aria-label={`Comentario de ${k.nombre}`} placeholder={baja ? "¿Por qué? (obligatorio con 1 o 2)" : "Comentario (opcional)"}
            style={{ padding: "9px 12px", border: `1px solid ${baja && String(k.comentario || "").trim().length < 5 ? "#C9A77C" : "rgba(44,42,40,.10)"}`, borderRadius: 11, fontSize: 13.5, outline: "none", background: "#F7F6F4", color: CHARCOAL, fontFamily: "inherit", width: "100%", boxSizing: "border-box" }} />}
        </div>; })}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(3, minmax(0,1fr))", gap: 10 }}>
        <Textarea label="Fortalezas *" value={ev.fortalezas || ""} disabled={lectura} onChange={e => set({ fortalezas: e.target.value })} placeholder="Lo que hace bien" style={{ minHeight: 84 }} />
        <Textarea label="Tiene que mejorar *" value={ev.mejoras || ""} disabled={lectura} onChange={e => set({ mejoras: e.target.value })} placeholder="Lo que tiene que cambiar" style={{ minHeight: 84 }} />
        <Textarea label="Compromisos para 2027" value={ev.compromisos || ""} disabled={lectura} onChange={e => set({ compromisos: e.target.value })} placeholder="Metas, capacitación, acuerdos" style={{ minHeight: 84 }} />
      </div>
      {error && <Aviso tono="rojo">{error}</Aviso>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", alignItems: "center" }}>
        {guardada && ev.cargadaPor && <span style={{ fontSize: 11.5, color: "#A39C92", marginRight: "auto" }}>Último guardado: {fechaHora(ev.updatedAt)} · {ev.cargadaPor.nombre}</span>}
        <Btn variant="ghost" onClick={cerrar}>Cerrar</Btn>
        {editable && enviada && admin && <Btn variant="ghost" disabled={!!guardando} onClick={() => guardar("reabrir")}>{guardando === "reabrir" ? "Reabriendo…" : "Reabrir"}</Btn>}
        {!lectura && <Btn variant={enviada ? "primary" : "dark"} disabled={!!guardando || !sucio} onClick={() => guardar("guardar")}>{guardando === "guardar" ? "Guardando…" : enviada ? "Guardar corrección" : "Guardar borrador"}</Btn>}
        {!lectura && !enviada && <Btn disabled={!!guardando} onClick={() => guardar("enviar")}>{guardando === "enviar" ? "Enviando…" : "Enviar evaluación"}</Btn>}
      </div>
    </div>
  </Modal>;
}

// ── Equipo: quién evalúa, con qué criterios y a quiénes ──
const NO_EVALUAN = ["marcaje", "asistente", "almacenista", "almacen_visor"];
function EquipoFormImpl({ inicial, esNuevo, cfg, emps, tieneEvaluaciones, onGuardar, onEliminar, onClose }) {
  const [eq, setEq] = useState(inicial);
  const [q, setQ] = useState("");
  const [libre, setLibre] = useState(null);     // {nombre, cargo} | null
  const [usuarios, setUsuarios] = useState(() => USERS.filter(u => !NO_EVALUAN.includes(u.role) && !["gerencia", "gerson"].includes(u.username)).map(u => ({ username: u.username, label: u.label })));
  const [error, setError] = useState(""); const [guardando, setGuardando] = useState(false);
  const [jornales, setJornales] = useState([]);
  useEffect(() => { let vivo = true; store.getCloud("hr-jornaleros").then(l => { if (vivo && Array.isArray(l)) setJornales(l.filter(j => j && j.status !== "inactive")); }).catch(() => {}); return () => { vivo = false; }; }, []);
  useEffect(() => { let vivo = true; store.getCloud("gt-usuarios").then(l => { if (!vivo || !Array.isArray(l)) return; setUsuarios(prev => { const ya = new Set(prev.map(u => u.username)); return [...prev, ...l.filter(u => u && u.activo !== false && u.username && !ya.has(u.username)).map(u => ({ username: u.username, label: u.label || u.username }))]; }); }).catch(() => {}); return () => { vivo = false; }; }, []);
  const optsPl = configEfectiva(cfg).plantillas.map(p => ({ value: p.id, label: p.nombre }));
  const hallados = useMemo(() => { const t = sinAcentos(q).trim(); if (t.length < 2) return []; const dentro = new Set((eq.miembros || []).flatMap(m => [m.empId, m.jornalId]).filter(Boolean));
    const fichas = (emps || []).filter(e => e.status !== "inactive" && !dentro.has(e.id) && sinAcentos(`${e.fullName} ${e.position} ${e.department}`).includes(t)).map(e => ({ tipo: "emp", empId: e.id, nombre: e.fullName, cargo: e.position || "", sub: [e.position, e.department].filter(Boolean).join(" · ") }));
    const jors = jornales.filter(j => !dentro.has(j.id) && sinAcentos(`${j.fullName} ${j.position} ${(j.proyectos || []).join(" ")} ${j.proyecto}`).includes(t)).map(j => ({ tipo: "jornal", jornalId: j.id, empId: null, nombre: j.fullName, cargo: j.position || "Jornal", sub: `Jornal · ${[j.position, ...(Array.isArray(j.proyectos) && j.proyectos.length ? j.proyectos : [j.proyecto])].filter(Boolean).join(" · ")}` }));
    return [...fichas, ...jors].slice(0, 8); }, [q, emps, jornales, eq.miembros]);
  const agrega = (m) => { setEq(x => ({ ...x, miembros: [...(x.miembros || []), { id: uid(), plantillaId: "", ...m }] })); setError(""); };
  const agregaFicha = ({ sub, ...m }) => { agrega(m); setQ(""); };
  const cambia = (id, patch) => setEq(x => ({ ...x, miembros: x.miembros.map(m => m.id === id ? { ...m, ...patch } : m) }));
  const guardar = async () => {
    const u = usuarios.find(x => x.username === eq.evaluador);
    const limpio = { ...eq, nombre: String(eq.nombre || "").trim(), evaluadorNombre: u ? u.label : eq.evaluadorNombre || eq.evaluador, miembros: (eq.miembros || []).map(m => ({ ...m, nombre: String(m.nombre || "").trim(), cargo: String(m.cargo || "").trim() })) };
    const err = validarEquipo(limpio); if (err) { setError(err); return; }
    setGuardando(true); const r = await onGuardar(limpio); setGuardando(false);
    if (!r.ok) setError(r.error); else onClose();
  };
  return <Modal title={esNuevo ? "Nuevo equipo" : "Editar equipo"} onClose={onClose} wide fondoCierra={false}>
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
        <Input label="Nombre del equipo *" value={eq.nombre || ""} onChange={e => setEq({ ...eq, nombre: e.target.value })} placeholder="Ej. Servicio técnico" />
        <Select label="Quién los evalúa *" value={eq.evaluador || ""} onChange={e => setEq({ ...eq, evaluador: e.target.value })} emptyLabel="Elegí a la persona" options={usuarios.slice().sort((a, b) => a.label.localeCompare(b.label, "es")).map(u => ({ value: u.username, label: `${u.label} (${u.username})` }))} />
        <Select label="Criterios del equipo *" value={eq.plantillaId || ""} onChange={e => setEq({ ...eq, plantillaId: e.target.value })} emptyLabel="Elegí los criterios" options={optsPl} />
      </div>
      <div>
        <div style={{ font: "800 14px/1 var(--display)", color: CHARCOAL, marginBottom: 8 }}>Personas del equipo · {(eq.miembros || []).length}</div>
        {(eq.miembros || []).map(m => <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid rgba(44,42,40,.07)", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 200px", minWidth: 0 }}><div style={{ font: "700 13.5px/1.25 var(--sans)", color: CHARCOAL }}>{m.nombre}{m.tipo === "libre" && <span style={{ fontWeight: 500, color: "#A39C92" }}> · sin ficha</span>}{m.tipo === "jornal" && <span style={{ fontWeight: 500, color: "#A39C92" }}> · jornal</span>}</div><div style={{ fontSize: 12, color: "#6E6862", marginTop: 2 }}>{m.cargo || "—"}</div></div>
          <div style={{ flex: "0 1 260px" }}><Select value={m.plantillaId || ""} onChange={e => cambia(m.id, { plantillaId: e.target.value })} emptyLabel="Criterios del equipo" options={optsPl} aria-label={`Criterios de ${m.nombre}`} style={{ padding: "8px 10px", fontSize: 13 }} /></div>
          <BotonX label={`Quitar a ${m.nombre}`} onClick={() => setEq(x => ({ ...x, miembros: x.miembros.filter(z => z.id !== m.id) }))} />
        </div>)}
        <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 260px", position: "relative" }}>
            <Input label="Agregar a alguien de GeoTeam o un jornal" value={q} onChange={e => setQ(e.target.value)} placeholder="Escribí el nombre o el cargo" />
            {hallados.length > 0 && <div style={{ position: "absolute", left: 0, right: 0, top: "100%", marginTop: 4, background: "#fff", borderRadius: 14, boxShadow: "0 12px 34px rgba(44,42,40,.18)", border: "1px solid rgba(44,42,40,.08)", zIndex: 5, overflow: "hidden" }}>
              {hallados.map(e => <div key={e.empId || e.jornalId} role="button" tabIndex={0} onClick={() => agregaFicha(e)} onKeyDown={k => { if (k.key === "Enter") agregaFicha(e); }} style={{ padding: "9px 12px", cursor: "pointer", borderBottom: "1px solid rgba(44,42,40,.06)" }}>
                <div style={{ font: "700 13.5px/1.2 var(--sans)", color: CHARCOAL }}>{e.nombre}</div><div style={{ fontSize: 12, color: "#6E6862", marginTop: 2 }}>{e.sub}</div></div>)}
            </div>}
          </div>
          {!libre && <Btn variant="ghost" small onClick={() => setLibre({ nombre: "", cargo: "" })}>+ Alguien sin ficha</Btn>}
        </div>
        {libre && <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap", background: "#F7F6F4", borderRadius: 14, padding: 12 }}>
          <div style={{ flex: "1 1 200px" }}><Input label="Nombre" value={libre.nombre} onChange={e => setLibre({ ...libre, nombre: e.target.value })} placeholder="Ej. Ing. César Iglesias" /></div>
          <div style={{ flex: "1 1 200px" }}><Input label="Puesto" value={libre.cargo} onChange={e => setLibre({ ...libre, cargo: e.target.value })} placeholder="Ej. Director de Diseño" /></div>
          <Btn small variant="dark" disabled={libre.nombre.trim().length < 3} onClick={() => { agrega({ tipo: "libre", empId: null, nombre: libre.nombre.trim(), cargo: libre.cargo.trim() }); setLibre(null); }}>Agregar</Btn>
          <Btn small variant="ghost" onClick={() => setLibre(null)}>Cancelar</Btn>
        </div>}
      </div>
      {error && <Aviso tono="rojo">{error}</Aviso>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
        {onEliminar && <Btn variant="danger" style={{ marginRight: "auto" }} disabled={tieneEvaluaciones} title={tieneEvaluaciones ? "Ya tiene evaluaciones: no se puede eliminar" : ""} onClick={async () => { if (!window.confirm(`¿Eliminar el equipo "${inicial.nombre}"?`)) return; const r = await onEliminar(); if (!r.ok) setError(r.error); else onClose(); }}>Eliminar equipo</Btn>}
        <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
        <Btn disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar equipo"}</Btn>
      </div>
    </div>
  </Modal>;
}

// ── Criterios de un equipo ──
function PlantillaFormImpl({ inicial, esNueva, enUso, onGuardar, onClose }) {
  const [p, setP] = useState(() => ({ ...inicial, criterios: (inicial.criterios || []).map(k => ({ ...k })) }));
  const [error, setError] = useState(""); const [guardando, setGuardando] = useState(false);
  const cambia = (id, patch) => setP(x => ({ ...x, criterios: x.criterios.map(k => k.id === id ? { ...k, ...patch } : k) }));
  const pesoDe = (k) => Number(k.peso) > 0 ? Number(k.peso) : 0;
  const total = p.criterios.reduce((a, k) => a + pesoDe(k), 0);
  const guardar = async () => {
    const limpio = { ...p, nombre: String(p.nombre || "").trim(), criterios: p.criterios.filter(k => String(k.nombre || "").trim()).map(k => ({ id: k.id, nombre: k.nombre.trim(), ayuda: String(k.ayuda || "").trim(), peso: pesoDe(k) || 1 })) };
    const err = validarPlantilla(limpio); if (err) { setError(err); return; }
    setGuardando(true); const r = await onGuardar(limpio); setGuardando(false);
    if (!r.ok) setError(r.error); else onClose();
  };
  return <Modal title={esNueva ? "Nuevos criterios" : "Criterios del equipo"} onClose={onClose} wide fondoCierra={false}>
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Input label="Nombre *" value={p.nombre || ""} onChange={e => setP({ ...p, nombre: e.target.value })} placeholder="Ej. Servicio técnico (mecánicos)" />
      {enUso > 0 && <div style={{ fontSize: 12.5, color: "#6E6862" }}>Lo que ya se evaluó conserva los criterios con que se llenó; el cambio aplica a las evaluaciones que se empiecen después.</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {p.criterios.map((k, i) => <div key={k.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ width: 18, font: "700 12px/1 var(--mono)", color: "#A39C92" }}>{i + 1}</span>
          <div style={{ flex: "2 1 200px" }}><Input value={k.nombre} onChange={e => cambia(k.id, { nombre: e.target.value })} placeholder="Qué se evalúa" aria-label={`Criterio ${i + 1}`} /></div>
          <div style={{ flex: "3 1 240px" }}><Input value={k.ayuda || ""} onChange={e => cambia(k.id, { ayuda: e.target.value })} placeholder="Cómo se reconoce (ayuda para quien evalúa)" aria-label={`Ayuda del criterio ${i + 1}`} /></div>
          <div style={{ flex: "0 0 84px" }} title="Cuánto pesa en la nota"><Input type="number" min="1" step="1" value={k.peso} onChange={e => cambia(k.id, { peso: e.target.value })} aria-label={`Peso del criterio ${i + 1}`} /></div>
          <span style={{ width: 44, fontSize: 12, color: "#6E6862", textAlign: "right" }}>{total ? Math.round((pesoDe(k) / total) * 100) : 0} %</span>
          <BotonX label={`Quitar el criterio ${i + 1}`} onClick={() => setP(x => ({ ...x, criterios: x.criterios.filter(z => z.id !== k.id) }))} />
        </div>)}
      </div>
      <div><Btn variant="ghost" small onClick={() => setP(x => ({ ...x, criterios: [...x.criterios, { id: uid(), nombre: "", ayuda: "", peso: 1 }] }))}>+ Agregar criterio</Btn><span style={{ fontSize: 12, color: "#A39C92", marginLeft: 10 }}>El peso dice cuánto cuenta cada uno en la nota (todos en 1 = pesan igual).</span></div>
      {error && <Aviso tono="rojo">{error}</Aviso>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar criterios"}</Btn></div>
    </div>
  </Modal>;
}

// ── Pantalla ──
// admin = true → Coordinación: Las que me tocan · Avance · Equipos · Criterios.
// admin = false → solo los equipos que evalúa quien entra.
export function EvaluacionesVista({ datos, user, emps, fotoDe, admin = false, onVolver }) {
  const isMobile = useIsMobile();
  const { cfg, evals, listo, error, guardarEval, guardarConfig } = datos;
  const conf = configEfectiva(cfg), ciclo = cicloActivo(cfg);
  const esAdmin = admin && esAdminEval(user.rol);
  const mios = equiposDe(cfg, user.username);
  const [tabElegida, setTab] = useState("");
  const tab = !esAdmin ? "mias" : tabElegida || (mios.length ? "mias" : "avance");
  const [abierta, setAbierta] = useState(null);         // {equipoId, miembroId, id}
  const [equipoEdit, setEquipoEdit] = useState(null);
  const [plEdit, setPlEdit] = useState(null);
  const [aviso, setAviso] = useState("");
  const res = useMemo(() => resumenCiclo(cfg, evals, ciclo.id), [cfg, evals, ciclo.id]);
  const abrir = (equipo, miembro) => {
    if (esSobreMi(miembro, user)) return;
    if (!plantillaDeMiembro(cfg, equipo, miembro)) { setAviso(`${equipo.nombre} no tiene criterios. Cargalos en Equipos.`); return; }
    setAviso(""); setAbierta({ equipoId: equipo.id, miembroId: miembro.id, id: uid() });
  };

  // La evaluación abierta: la guardada o una en blanco con los criterios de su equipo.
  const form = (() => {
    if (!abierta) return null;
    const equipo = conf.equipos.find(e => e.id === abierta.equipoId), miembro = equipo?.miembros.find(m => m.id === abierta.miembroId);
    if (!equipo || !miembro) return null;
    const guardada = evaluacionDe(evals, ciclo.id, equipo.id, miembro.id);
    const ev = guardada || nuevaEvaluacion({ id: abierta.id, ciclo, equipo, miembro, plantilla: plantillaDeMiembro(cfg, equipo, miembro), evaluador: user, ahora: new Date().toISOString() });
    if (!puedeVer(ev, user, cfg)) return null;
    const emp = miembro.empId ? (emps || []).find(e => e.id === miembro.empId) : null;
    return <EvalFormImpl key={abierta.id} inicial={ev} nueva={!guardada} editable={puedeEditar(ev, user, cfg, ciclo)} admin={esAdminEval(user.rol)} user={user} foto={emp && fotoDe ? fotoDe(emp) : null}
      onGuardar={(next) => guardarEval(next, user)} onClose={() => setAbierta(null)} />;
  })();

  const guardarEquipo = (eq) => guardarConfig(base => { const l = Array.isArray(base.equipos) ? base.equipos : []; return { ...base, equipos: l.some(x => x.id === eq.id) ? l.map(x => x.id === eq.id ? eq : x) : [...l, eq] }; }, user);
  const eliminarEquipo = (id) => guardarConfig(base => ({ ...base, equipos: (base.equipos || []).filter(x => x.id !== id) }), user);
  // La primera vez que se toca un criterio se guarda TODA la lista (hasta entonces sale del código).
  const guardarPlantilla = (p) => guardarConfig(base => { const l = Array.isArray(base.plantillas) && base.plantillas.length ? base.plantillas : PLANTILLAS_BASE; return { ...base, plantillas: l.some(x => x.id === p.id) ? l.map(x => x.id === p.id ? p : x) : [...l, p] }; }, user);
  const cambiarCiclo = async (estado) => {
    if (!window.confirm(estado === "cerrado" ? `¿Cerrar "${ciclo.nombre}"? Nadie va a poder cargar ni corregir evaluaciones hasta que se reabra.` : `¿Reabrir "${ciclo.nombre}"?`)) return;
    const r = await guardarConfig(base => { const l = Array.isArray(base.ciclos) && base.ciclos.length ? base.ciclos : conf.ciclos; return { ...base, ciclos: l.map(c => c.id === ciclo.id ? { ...c, estado } : c) }; }, user);
    if (!r.ok) setAviso(r.error);
  };

  const cambiarLimite = async (fecha) => {
    if (!fecha) return;
    const r = await guardarConfig(base => { const l = Array.isArray(base.ciclos) && base.ciclos.length ? base.ciclos : conf.ciclos; return { ...base, ciclos: l.map(c => c.id === ciclo.id ? { ...c, fechaLimite: fecha } : c) }; }, user);
    if (!r.ok) setAviso(r.error);
  };
  const cabecera = <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
    {onVolver && <button type="button" className="gt-circulo" onClick={onVolver} aria-label="Atrás" style={{ width: 36, height: 36, fontSize: 15 }}>←</button>}
    <div style={{ flex: "1 1 200px", minWidth: 0 }}>
      <div style={{ font: "800 20px/1.2 var(--display)", color: CHARCOAL }}>{esAdmin ? "Evaluaciones" : "Evaluar a mi equipo"}</div>
      <div style={{ fontSize: 12.5, color: "#6E6862", marginTop: 3 }}>{ciclo.nombre}{ciclo.estado === "cerrado" ? " · cerrado" : ciclo.fechaLimite ? <> · fecha límite <b style={{ color: (diasParaLimite(ciclo, hoyISO()) ?? 9) <= 1 ? "#B03024" : CHARCOAL }}>{fechaLarga(ciclo.fechaLimite)}</b> ({textoLimite(ciclo, hoyISO())})</> : ""}</div>
    </div>
    {esAdmin && <Pista valor={tab} onChange={setTab} opciones={[...(mios.length ? [{ k: "mias", label: "Las que me tocan" }] : []), { k: "avance", label: "Avance" }, { k: "personas", label: "Calificaciones" }, { k: "equipos", label: "Equipos" }, { k: "criterios", label: "Criterios" }]} />}
  </div>;

  if (!listo) return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>{cabecera}<div className="gt-vidrio" style={{ padding: 22, color: "#6E6862", fontSize: 13.5 }}>Cargando evaluaciones…</div></div>;

  const escala = <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 12, color: "#6E6862" }}>
    <span style={{ fontWeight: 700 }}>Escala</span>{ESCALA.map(o => <span key={o.n} style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 9px", borderRadius: 999, background: TONO_NOTA[o.n].bg, color: TONO_NOTA[o.n].color, fontWeight: 700 }}>{o.n} · {o.label}</span>)}
  </div>;
  const tarjeta = (e, conEvaluador) => <TarjetaEquipo key={e.id} equipo={e} cfg={cfg} evals={evals} ciclo={ciclo} user={user} emps={emps} fotoDe={fotoDe} onAbrir={abrir} conEvaluador={conEvaluador} isMobile={isMobile} />;
  const vacio = (txt) => <div className="gt-vidrio" style={{ padding: 22, fontSize: 13.5, color: "#6E6862" }}>{txt}</div>;

  let cuerpo;
  if (tab === "mias") {
    const faltan = mios.reduce((a, e) => a + avanceEquipo(e, evals, ciclo.id).filas.filter(f => f.estado !== "enviada" && !esSobreMi(f.miembro, user)).length, 0);
    cuerpo = !mios.length ? vacio("No tenés un equipo asignado para evaluar. Si te toca evaluar a alguien, avisale a Coordinación de Operaciones.") : <>
      {ciclo.estado === "cerrado" ? <Aviso>Este ciclo ya se cerró: las evaluaciones se pueden ver, pero no cambiar.</Aviso>
        : faltan > 0 ? <Aviso>Te {faltan === 1 ? "falta 1 persona" : `faltan ${faltan} personas`} por evaluar{ciclo.fechaLimite ? <>, a más tardar el <b>{fechaLarga(ciclo.fechaLimite)}</b></> : ""}. Podés guardar un borrador y seguir después; al enviar, queda firme.</Aviso>
        : <div style={{ background: C_VERDE.bg, color: C_VERDE.color, borderRadius: 14, padding: "10px 14px", fontSize: 13, fontWeight: 700 }}>Ya evaluaste a todo tu equipo.</div>}
      {escala}
      {mios.map(e => tarjeta(e, false))}
    </>;
  } else if (tab === "avance") {
    cuerpo = <>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0,1fr))" : "repeat(5, minmax(0,1fr))", gap: 8 }}>
        <Cifra n={res.equipos.length} label="equipos" /><Cifra n={res.total} label="evaluaciones por hacer" /><Cifra n={res.enviadas} label="enviadas" tono={C_VERDE} /><Cifra n={res.pendientes} label="faltan" tono={res.pendientes ? C_NARANJA : null} /><Cifra n={res.promedio != null ? res.promedio.toFixed(1) : "—"} label="promedio general (de 5)" />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>{escala}<span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 8 }}><label style={{ fontSize: 12, color: "#6E6862", fontWeight: 700 }}>Fecha límite <input type="date" value={ciclo.fechaLimite || ""} onChange={e => cambiarLimite(e.target.value)} style={{ marginLeft: 6, padding: "6px 8px", borderRadius: 10, border: "1px solid rgba(44,42,40,.12)", fontFamily: "inherit", fontSize: 12.5 }} /></label><Btn variant="ghost" small onClick={() => cambiarCiclo(ciclo.estado === "cerrado" ? "abierto" : "cerrado")}>{ciclo.estado === "cerrado" ? "Reabrir el ciclo" : "Cerrar el ciclo"}</Btn></span></div>
      {!conf.equipos.length ? vacio("Todavía no hay equipos. Armalos en Equipos.") : conf.equipos.map(e => tarjeta(e, true))}
    </>;
  } else if (tab === "personas") {
    const gente = calificacionesPorPersona(cfg, evals, ciclo.id).filter(p => !esSobreMi(p, user));
    cuerpo = !gente.length ? vacio("Todavía no hay personas en los equipos.") : <div className="gt-vidrio" style={{ padding: isMobile ? "8px 14px" : "8px 20px" }}>
      {gente.map(p => { const et = etiquetaNota(p.nota); return <div key={p.llave} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderBottom: "1px solid rgba(44,42,40,.07)", flexWrap: isMobile ? "wrap" : "nowrap" }}>
        <Avatar nombre={p.nombre} dataUrl={p.empId && fotoDe ? fotoDe((emps || []).find(e => e.id === p.empId)) : null} size={38} />
        <div style={{ flex: "1 1 200px", minWidth: 0 }}>
          <div style={{ font: "700 14px/1.25 var(--sans)", color: CHARCOAL }}>{p.nombre}{p.jornal && <span style={{ fontWeight: 500, color: "#A39C92" }}> · jornal</span>}</div>
          <div style={{ fontSize: 12, color: "#6E6862", marginTop: 2 }}>{p.evaluaciones.map(x => `${x.evaluador}${x.estado === "enviada" ? ` · ${x.nota.toFixed(1)}` : x.estado === "borrador" ? " · en borrador" : " · sin evaluar"}`).join("  ·  ")}</div>
        </div>
        {p.nota != null && !p.completa && <Chip c={C_AMARILLO}>Falta una</Chip>}
        <div style={{ textAlign: "right", minWidth: 64 }}><span style={{ font: "800 19px/1 var(--display)", color: TONO[et.tono].color }}>{p.nota != null ? p.nota.toFixed(1) : "—"}</span><span style={{ fontSize: 11.5, color: "#A39C92" }}> / 5</span></div>
        <div style={{ minWidth: 150, textAlign: "right" }}><Chip c={TONO[et.tono]}>{p.nota != null ? `${et.texto} · ${p.pct} %` : et.texto}</Chip></div>
      </div>; })}
    </div>;
  } else if (tab === "equipos") {
    cuerpo = <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}><span style={{ fontSize: 13, color: "#6E6862", flex: "1 1 240px" }}>Quién evalúa a quién y con qué criterios. Una persona puede llevar criterios distintos a los de su equipo.</span><Btn small onClick={() => setEquipoEdit({ nuevo: true, eq: { id: uid(), nombre: "", evaluador: "", plantillaId: "", miembros: [] } })}>+ Nuevo equipo</Btn></div>
      {conf.equipos.map(e => { const pl = conf.plantillas.find(p => p.id === e.plantillaId); const propios = e.miembros.some(m => m.plantillaId && m.plantillaId !== e.plantillaId);
        return <div key={e.id} className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} onClick={() => setEquipoEdit({ eq: e })} onKeyDown={k => { if (k.key === "Enter") setEquipoEdit({ eq: e }); }} style={{ padding: "14px 18px", cursor: "pointer", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}><div style={{ font: "800 15.5px/1.2 var(--display)", color: CHARCOAL }}>{e.nombre}</div><div style={{ fontSize: 12.5, color: "#6E6862", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.miembros.map(m => m.nombre.split(" ").slice(0, 2).join(" ")).join(" · ") || "Sin personas"}</div></div>
          <div style={{ flex: "0 1 230px", fontSize: 12.5, color: "#6E6862" }}><div style={{ fontWeight: 700, color: CHARCOAL }}>Evalúa {e.evaluadorNombre || e.evaluador}</div><div style={{ marginTop: 2 }}>{propios ? "Criterios propios por persona" : pl ? pl.nombre : "Sin criterios"}</div></div>
          <Chip c={C_GRIS}>{e.miembros.length} {e.miembros.length === 1 ? "persona" : "personas"}</Chip>
        </div>; })}
      {!conf.equipos.length && vacio("Todavía no hay equipos.")}
    </>;
  } else {
    cuerpo = <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}><span style={{ fontSize: 13, color: "#6E6862", flex: "1 1 240px" }}>Lo que se califica en cada equipo, del 1 al 5. Tocá uno para ajustarlo.</span><Btn small onClick={() => setPlEdit({ nueva: true, p: { id: uid(), nombre: "", criterios: [1, 2, 3, 4, 5].map(() => ({ id: uid(), nombre: "", ayuda: "", peso: 1 })) } })}>+ Nuevos criterios</Btn></div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))", gap: 10 }}>
        {conf.plantillas.map(p => { const usan = conf.equipos.reduce((a, e) => a + e.miembros.filter(m => (m.plantillaId || e.plantillaId) === p.id).length, 0);
          return <div key={p.id} className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} onClick={() => setPlEdit({ p })} onKeyDown={k => { if (k.key === "Enter") setPlEdit({ p }); }} style={{ padding: "14px 18px", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}><div style={{ font: "800 15px/1.2 var(--display)", color: CHARCOAL, flex: 1 }}>{p.nombre}</div><Chip c={usan ? C_NARANJA : C_GRIS}>{usan ? `${usan} ${usan === 1 ? "persona" : "personas"}` : "Sin usar"}</Chip></div>
            <div style={{ fontSize: 12.5, color: "#6E6862", marginTop: 8, lineHeight: 1.55 }}>{p.criterios.map(k => k.nombre).join(" · ")}</div>
          </div>; })}
      </div>
    </>;
  }

  return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
    {cabecera}
    {error && <Aviso tono="rojo">{error}</Aviso>}
    {aviso && <Aviso tono="rojo">{aviso}</Aviso>}
    {cuerpo}
    {form}
    {equipoEdit && <EquipoFormImpl key={equipoEdit.eq.id} inicial={equipoEdit.eq} esNuevo={!!equipoEdit.nuevo} cfg={cfg} emps={emps} tieneEvaluaciones={evals.some(x => x && x.equipoId === equipoEdit.eq.id)}
      onGuardar={guardarEquipo} onEliminar={equipoEdit.nuevo ? null : () => eliminarEquipo(equipoEdit.eq.id)} onClose={() => setEquipoEdit(null)} />}
    {plEdit && <PlantillaFormImpl key={plEdit.p.id} inicial={plEdit.p} esNueva={!!plEdit.nueva} enUso={evals.filter(x => x && x.plantillaId === plEdit.p.id).length} onGuardar={guardarPlantilla} onClose={() => setPlEdit(null)} />}
  </div>;
}
