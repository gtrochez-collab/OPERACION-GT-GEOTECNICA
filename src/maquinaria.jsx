// =====================================================================
// GeoMachinery — MÁQUINAS como la Flota de GeoLogistics (3-dic-2026, Gerson:
// "a Fernando algo como la flota, igualito, con el mismo movimiento; cada
// máquina con su carnet y su foto; los operadores le reportan todos los días el
// horómetro y así ve cuándo le toca el mantenimiento; un 'Mi máquina' como 'Mi
// carro' y una tablita de mantenimientos").
//
// · MaquinasVista: carnets de vidrio por máquina → FICHA (vuela igual que la
//   flota, carnet-vuelo.jsx) con horómetro, próximo servicio, ritmo de horas
//   por día, repuestos pagados y pestañas Horómetro · Mantenimientos · Repuestos.
// · MiMaquina: el reporte diario del horómetro (Fernando lo carga con lo que le
//   mandan los operadores): una fila por máquina, las que faltan hoy arriba.
// · MantenimientosMaq: programa preventivo por HORAS + historial.
//
// Storage: mq-machines (campos aditivos, ver maquinaria-calc.js) ·
// mq-horometro · mq-mantenimientos · cp-file-<id> (fotos).
// TODA escritura: getCloud → cambio sobre lo fresco → set → verify.
// =====================================================================
import { useState, useEffect, useRef, useLayoutEffect, useCallback } from "react";
import { store } from "./supabase.js";
import { hoyISO } from "./fechas.js";
import { CURVAS_FRANJA, VUELO_CSS, VueloCarnet, prefiereQuieto } from "./carnet-vuelo.jsx";
import { Input, Select, Textarea, Btn, Chip, Modal, C_GRIS, C_VERDE, C_AZUL, C_AMARILLO, C_NARANJA, ORANGE, ORANGE_DARK, CHARCOAL, fmtFecha } from "./geocost-ui.jsx";
import { MONEDA } from "./operacion.js";
import {
  INTERVALO_HORAS_DEFAULT, intervaloHorasDe, lecturasDe, ultimaLectura, horometroActual, estadoServicio, ORDEN_URGENCIA,
  horasPorDia, diasParaServicio, validarLectura, faltanReporte, alertasMaquina, proximoServicioSugerido,
} from "./maquinaria-calc.js";

export const KEY_HOROMETRO = "mq-horometro";
export const KEY_MANT_MAQ = "mq-mantenimientos";

const C_ROJO = { color: "#B03024", bg: "rgba(192,57,43,.10)" };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = (v) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const nf0 = (n) => Math.round(num(n)).toLocaleString("es-HN");
const nf1 = (n) => num(n).toLocaleString("es-HN", { maximumFractionDigits: 1 });
const fmtM = (n) => `${MONEDA} ${num(n).toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtCorto = (n) => { const v = num(n); return v >= 1e6 ? `${MONEDA} ${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${MONEDA} ${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}k` : `${MONEDA} ${nf0(v)}`; };
const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaCorta = (iso) => { if (!iso) return "—"; const [, m, d] = String(iso).slice(0, 10).split("-").map(Number); return `${d} ${MES_CORTO[m - 1] || ""}`; };
const mesLabel = (ym) => { const [y, m] = String(ym).split("-").map(Number); return `${MES_CORTO[m - 1] || ""} ${String(y).slice(2)}`; };
const DIAS_C = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaTxt = (iso) => { const [y, m, d] = String(iso).split("-").map(Number); return `${DIAS_C[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MES_CORTO[m - 1]}`; };
const masDias = (iso, n) => { const [y, m, d] = String(iso).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

// ── Estados de la máquina ──
export const ESTADOS_MAQ = [
  { value: "operando", label: "En operación", c: C_AZUL, dot: "#1D5FAF" },
  { value: "disponible", label: "Disponible", c: C_VERDE, dot: "#3E8E5A" },
  { value: "mantenimiento", label: "En mantenimiento", c: C_AMARILLO, dot: "#C99A06" },
  { value: "reparacion", label: "En reparación", c: C_NARANJA, dot: ORANGE },
  { value: "fuera_servicio", label: "Fuera de servicio", c: C_ROJO, dot: "#B03024" },
];
const estadoCfg = (v) => ESTADOS_MAQ.find(s => s.value === v) || ESTADOS_MAQ[1];
const enTaller = (m) => m.estado === "mantenimiento" || m.estado === "reparacion" || m.estado === "fuera_servicio";
const TIPOS_MANT = [
  { value: "preventivo", label: "Preventivo", c: C_VERDE },
  { value: "correctivo", label: "Correctivo", c: C_AMARILLO },
  { value: "emergencia", label: "Emergencia", c: C_ROJO },
];
const tipoMantCfg = (v) => TIPOS_MANT.find(t => t.value === v) || TIPOS_MANT[1];
const URG_P = { vencido: { c: C_ROJO, bar: "#C0392B" }, pronto: { c: C_NARANJA, bar: ORANGE }, ok: { c: C_VERDE, bar: "#3E8E5A" }, sin_plan: { c: C_GRIS, bar: "#B8B1A8" } };
const tipoCorto = (m) => m.tipo === "compresor" ? "Compresor" : "Máquina";

// ── Íconos ──
const ICO = {
  mas: "M12 5v14M5 12h14",
  flecha: "M9 6l6 6-6 6",
  camara: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  lapiz: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  llave: "M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z",
  check: "M5 12l5 5L20 7",
};
const Ico = ({ d, size = 18, color = "currentColor", sw = 1.8 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flexShrink: 0 }}><path d={d} /></svg>;

// Silueta cuando la máquina no tiene foto: perforadora (mástil) o compresor.
const SiluetaMaq = ({ tipo = "", size = 96, color = "#8C857D" }) => {
  const sw = 3;
  if (tipo === "compresor") return <svg width={size} height={size * 0.62} viewBox="0 0 160 100" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M18 30h110v40H18zM128 46h16M144 40v12M30 30V22h40v8" /><path d="M34 42h22M34 52h22M34 62h22M72 42h44M72 56h44" /><circle cx="36" cy="78" r="8" /><circle cx="110" cy="78" r="8" /></svg>;
  return <svg width={size} height={size * 0.62} viewBox="0 0 160 100" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14 74h96v-16H14zM24 58V46h40l10 12" /><path d="M96 74V8M110 74V8M96 8h14M96 24h14M96 40h14M96 56h14" /><path d="M103 74v20" /><circle cx="30" cy="82" r="8" /><circle cx="80" cy="82" r="8" /><path d="M118 62h22l6 12h-28" /></svg>;
};

// ── Fotos (cp-file-<id>, o la vieja que vive dentro de la máquina) ──
const FOTOS = new Map();
const FotoMaq = ({ m, w, h, size }) => {
  const fileId = m?.foto?.fileId || null;
  const inline = m?.foto?.dataUrl || null;
  const [src, setSrc] = useState(inline || (fileId ? FOTOS.get(fileId) || null : null));
  useEffect(() => {
    let vivo = true;
    if (inline) { setSrc(inline); return; }
    if (!fileId) { setSrc(null); return; }
    if (FOTOS.has(fileId)) { setSrc(FOTOS.get(fileId)); return; }
    (async () => { try { const f = await store.get(`cp-file-${fileId}`); if (f?.dataUrl) { FOTOS.set(fileId, f.dataUrl); if (vivo) setSrc(f.dataUrl); } } catch { /* sin foto */ } })();
    return () => { vivo = false; };
  }, [fileId, inline]);
  if (!src) return <SiluetaMaq tipo={m?.tipo} size={size} />;
  return <img src={src} alt={m?.nombre || ""} style={{ display: "block", objectFit: "cover", width: w, height: h }} />;
};
const comprimirImagen = (file, maxPx = 900) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onerror = () => reject(new Error("No se pudo leer la foto"));
  r.onload = () => {
    const img = new Image();
    img.onerror = () => reject(new Error("La foto no se pudo abrir"));
    img.onload = () => {
      const k = Math.min(1, maxPx / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.78));
    };
    img.src = r.result;
  };
  r.readAsDataURL(file);
});
const subirFoto = async (file, nombre) => {
  const dataUrl = await comprimirImagen(file);
  const fileId = uid();
  const ok = await store.set(`cp-file-${fileId}`, { name: nombre || file.name, type: "image/jpeg", size: Math.round(dataUrl.length * 0.75), dataUrl });
  if (!ok) throw new Error("La nube no aceptó la foto.");
  FOTOS.set(fileId, dataUrl);
  return { fileId, name: nombre || file.name, type: "image/jpeg" };
};

// ── Datos: lecturas y mantenimientos (getCloud) ──
// Lo llama PurchasesModule SIEMPRE (regla de hooks) con activo = esMaq.
export function useMaquinaria(activo, setMachines) {
  const [lecturas, setLecturas] = useState([]);
  const [mants, setMants] = useState([]);
  const [cargado, setCargado] = useState(false);
  const [fichaId, setFichaId] = useState(null);       // ficha abierta en Máquinas (la abren también Mi máquina y Mantenimientos)
  const [fichaTab, setFichaTab] = useState("horo");
  const cargar = useCallback(async () => {
    if (!activo) return;
    try {
      const [l, m] = await Promise.all([store.getCloud(KEY_HOROMETRO).catch(() => []), store.getCloud(KEY_MANT_MAQ).catch(() => [])]);
      setLecturas(Array.isArray(l) ? l : []); setMants(Array.isArray(m) ? m : []); setCargado(true);
    } catch { setCargado(true); }
  }, [activo]);
  useEffect(() => { cargar(); }, [cargar]);
  /** getCloud → fn(lista fresca) → set → verify (por ids). Devuelve la lista nueva o null. */
  const guardarLista = async (key, setter, fn) => {
    let nube;
    try { nube = await store.getCloud(key); } catch { alert("No hay conexión con la nube. No se guardó nada; intentá de nuevo."); return null; }
    const next = fn(Array.isArray(nube) ? nube : []);
    if (!next) return null;
    if (!(await store.set(key, next))) { alert("La nube no aceptó el guardado. Intentá de nuevo."); return null; }
    try {
      const ver = await store.getCloud(key);
      if (Array.isArray(ver)) {
        const ids = new Set(ver.map(x => x?.id));
        if (next.some(x => x?.id && !ids.has(x.id))) alert("Se guardó, pero la nube no lo confirma todavía. Recargá y revisá.");
        setter(ver); return ver;
      }
    } catch { /* sin verificar */ }
    setter(next); return next;
  };
  const patchMaquina = async (id, patch) => !!(await guardarLista("mq-machines", setMachines, (base) => {
    if (!base.some(x => x.id === id)) { alert("Esa máquina ya no existe en la nube."); return null; }
    return base.map(x => x.id === id ? { ...x, ...(typeof patch === "function" ? patch(x) : patch), updatedAt: new Date().toISOString() } : x);
  }));
  /** Lectura del horómetro (nueva). Sube el horómetro de la ficha si es la más alta. */
  const registrarLectura = async (m, d, user) => {
    const at = new Date().toISOString();
    let fotoId = null;
    if (d.foto) { try { fotoId = (await subirFoto(d.foto, `horometro-${m.nombre}.jpg`)).fileId; } catch (e) { alert(`No se pudo subir la foto (${e?.message || e}). No se registró nada.`); return false; } }
    let error = "";
    const rec = { id: uid(), machineId: m.id, maquina: m.nombre, fecha: d.fecha, horas: num(d.horas), operador: String(d.operador || "").trim(), estado: d.estado || "bien", nota: String(d.nota || "").trim(), ...(fotoId ? { fotoId } : {}), por: user.username, porNombre: user.nombre, at };
    const ok = await guardarLista(KEY_HOROMETRO, setLecturas, (base) => {
      const v = validarLectura(base, m.id, d);
      if (v.error) { error = v.error; return null; }
      return [...base, rec];
    });
    if (error) { alert(error); return false; }
    if (!ok) return false;
    const actual = horometroActual(m, ok);
    await patchMaquina(m.id, (x) => ({ horometro: actual, horometroFecha: d.fecha, ...(rec.operador ? { operador: rec.operador } : {}) }));
    return true;
  };
  const anularLectura = async (l, user, motivo) => guardarLista(KEY_HOROMETRO, setLecturas, (base) => base.map(x => x.id === l.id ? { ...x, anulado: true, anuladoPor: user.nombre, anuladoAt: new Date().toISOString(), motivoAnulacion: motivo } : x));
  /** Mantenimiento: si es PREVENTIVO, la ficha guarda el último servicio y el próximo. */
  const registrarMant = async (d, m, user) => {
    const at = new Date().toISOString();
    const rec = { id: d.id || uid(), machineId: m.id, maquina: m.nombre, fecha: d.fecha, tipo: d.tipo, horas: num(d.horas) || null, descripcion: String(d.descripcion || "").trim(), taller: String(d.taller || "").trim(), costo: num(d.costo) || 0, proxServicioHoras: num(d.proxServicioHoras) || null, por: user.username, porNombre: user.nombre, at };
    const ok = await guardarLista(KEY_MANT_MAQ, setMants, (base) => [...base.filter(x => x.id !== rec.id), rec]);
    if (!ok) return false;
    if (d.tipo === "preventivo" && rec.horas) await patchMaquina(m.id, { ultimoServicioHoras: rec.horas, ultimoServicioFecha: rec.fecha, proxServicioHoras: rec.proxServicioHoras || proximoServicioSugerido(m, rec.horas) });
    return true;
  };
  const borrarMant = async (id) => guardarLista(KEY_MANT_MAQ, setMants, (base) => base.filter(x => x.id !== id));
  return { lecturas, mants, cargado, cargar, fichaId, setFichaId, fichaTab, setFichaTab, patchMaquina, registrarLectura, anularLectura, registrarMant, borrarMant };
}

// ── Piezas de UI compartidas ──
const tile = (v, l, c, onClick, isMobile) => <div key={l} className={`gt-vidrio${onClick ? " gt-vidrio-hover" : ""}`} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} onClick={onClick} style={{ padding: isMobile ? "12px 14px" : "14px 18px", cursor: onClick ? "pointer" : "default", minWidth: 0 }}>
  <div style={{ font: `800 ${isMobile ? 22 : 26}px/1 var(--display)`, color: c || CHARCOAL, letterSpacing: "-.02em" }}>{v}</div>
  <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 7, fontSize: 9.5 }}>{l}</div>
</div>;
const tiles = (items, isMobile) => <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0,1fr))" : `repeat(${items.length}, minmax(0,1fr))`, gap: isMobile ? 10 : 12 }}>{items.map(([v, l, c, fn]) => tile(v, l, c, fn, isMobile))}</div>;
const pills = (opts, val, set) => <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{opts.map(([k, l, n]) => { const on = k === val; return <button key={k} type="button" onClick={() => set(k)} aria-pressed={on} style={{ padding: "7px 14px", borderRadius: 999, border: on ? "1px solid transparent" : "1px solid rgba(44,42,40,.1)", background: on ? ORANGE_DARK : "rgba(255,255,255,.8)", color: on ? "#fff" : "var(--text-2)", font: "700 12.5px/1 var(--sans)", cursor: "pointer", whiteSpace: "nowrap", display: "inline-flex", gap: 7, alignItems: "center" }}>{l}{n != null && <span style={{ opacity: on ? .85 : .55, fontSize: 11 }}>{n}</span>}</button>; })}</div>;
const buscador = (val, set, ph) => <div style={{ position: "relative", flex: "1 1 220px", minWidth: 0 }}>
  <input value={val} onChange={e => set(e.target.value)} placeholder={ph} style={{ width: "100%", boxSizing: "border-box", height: 40, padding: "0 14px 0 36px", borderRadius: 12, border: "1px solid rgba(44,42,40,.1)", background: "rgba(255,255,255,.85)", fontSize: 14, fontFamily: "inherit", outline: "none", color: CHARCOAL }} />
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8C857D" strokeWidth="2" strokeLinecap="round" style={{ position: "absolute", left: 12, top: 12 }} aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
</div>;
const selChico = (val, set, opts, vacio) => <select value={val} onChange={e => set(e.target.value)} style={{ height: 40, padding: "0 12px", borderRadius: 12, border: "1px solid rgba(44,42,40,.1)", background: "rgba(255,255,255,.85)", fontSize: 13.5, fontFamily: "inherit", color: CHARCOAL, maxWidth: 260 }}>
  <option value="">{vacio}</option>{opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
</select>;
const vacio = (txt) => <div className="gt-vidrio" style={{ padding: "34px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>{txt}</div>;
const linkBtn = (txt, fn, color) => <button type="button" onClick={(e) => { e.stopPropagation(); fn(); }} style={{ background: "none", border: "none", padding: "4px 0", color: color || "var(--text-3)", font: "700 12px/1 var(--sans)", cursor: "pointer" }}>{txt}</button>;
const textoServicio = (e) => e.urgencia === "sin_plan" ? "Sin plan" : e.falta < 0 ? `Atrasado ${nf0(-e.falta)} h` : `Faltan ${nf0(e.falta)} h`;
const Seg = ({ opciones, valor, onChange }) => <div style={{ display: "inline-flex", alignSelf: "flex-start", flexWrap: "wrap", gap: 2, padding: 3, borderRadius: 12, background: "rgba(44,42,40,.07)" }}>
  {opciones.map(o => { const on = o.value === valor; return <button key={o.value} type="button" onClick={() => onChange(o.value)} style={{ padding: "7px 13px", borderRadius: 9, border: "none", background: on ? "#fff" : "transparent", boxShadow: on ? "0 1px 3px rgba(44,42,40,.14)" : "none", color: on ? CHARCOAL : "#6E6862", font: `${on ? 800 : 600} 12.5px/1 var(--sans)`, cursor: "pointer", whiteSpace: "nowrap" }}>{o.label}</button>; })}
</div>;
const Pie = ({ onCancel, onSave, txt, guardando, listo = true }) => <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, paddingTop: 14, borderTop: "1px solid rgba(44,42,40,.08)", marginTop: 4 }}>
  <Btn variant="ghost" onClick={onCancel}>Cancelar</Btn>
  <Btn onClick={onSave} disabled={guardando || !listo}>{guardando ? "Guardando…" : txt}</Btn>
</div>;

// ═════════════════════════ FORMULARIOS (nivel de módulo) ═════════════════════════
/** Datos de la máquina (lo que la Flota llama "Editar"). */
function MaqDatosForm({ m, onCancel, onSave }) {
  const [f, setF] = useState({ nombre: m.nombre || "", tipo: m.tipo || "maquina", estado: m.estado || "disponible", diametroTipo: m.diametroTipo || "", diametroNotas: m.diametroNotas || "", marca: m.marca || "", modelo: m.modelo || "", serie: m.serie || "", anio: m.anio || "", operador: m.operador || "", proyecto: m.proyecto || "", mantIntervaloHoras: m.mantIntervaloHoras || "", ultimoServicioHoras: m.ultimoServicioHoras || "", ultimoServicioFecha: m.ultimoServicioFecha || "", proxServicioHoras: m.proxServicioHoras || "", notas: m.notas || "" });
  const [g, setG] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const g2 = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 };
  const sug = num(f.ultimoServicioHoras) > 0 ? num(f.ultimoServicioHoras) + (num(f.mantIntervaloHoras) || INTERVALO_HORAS_DEFAULT) : null;
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={g2}>
      <Input label="Nombre *" value={f.nombre} onChange={e => u("nombre", e.target.value)} />
      <Select label="Tipo" options={[{ value: "maquina", label: "Máquina" }, { value: "compresor", label: "Compresor" }]} value={f.tipo} onChange={e => u("tipo", e.target.value)} />
      <Select label="Estado" options={ESTADOS_MAQ.map(s => ({ value: s.value, label: s.label }))} value={f.estado} onChange={e => u("estado", e.target.value)} />
    </div>
    <div style={g2}>
      <Input label="Marca" value={f.marca} onChange={e => u("marca", e.target.value)} placeholder="Ej. Atlas Copco" />
      <Input label="Modelo" value={f.modelo} onChange={e => u("modelo", e.target.value)} />
      <Input label="Serie" value={f.serie} onChange={e => u("serie", e.target.value)} />
      <Input label="Año" value={f.anio} onChange={e => u("anio", e.target.value.replace(/[^0-9]/g, ""))} />
    </div>
    {f.tipo === "maquina" && <div style={g2}>
      <Select label="Diámetro" options={[{ value: "pequeño", label: "Pequeño" }, { value: "grande", label: "Grande" }]} value={f.diametroTipo} onChange={e => u("diametroTipo", e.target.value)} />
      <Input label="Notas del diámetro" value={f.diametroNotas} onChange={e => u("diametroNotas", e.target.value)} placeholder="Ej. 76mm HQ, 96mm PQ" />
    </div>}
    <div style={g2}>
      <Input label="Operador" value={f.operador} onChange={e => u("operador", e.target.value)} />
      <Input label="Proyecto donde está" value={f.proyecto} onChange={e => u("proyecto", e.target.value)} />
    </div>
    <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 4 }}>Mantenimiento por horas</div>
    <div style={g2}>
      <Input label="Servicio cada (horas)" value={f.mantIntervaloHoras} onChange={e => u("mantIntervaloHoras", e.target.value.replace(/[^0-9.]/g, ""))} placeholder={`${INTERVALO_HORAS_DEFAULT}`} />
      <Input label="Último servicio (horas)" value={f.ultimoServicioHoras} onChange={e => u("ultimoServicioHoras", e.target.value.replace(/[^0-9.]/g, ""))} />
      <Input label="Fecha del último servicio" type="date" value={f.ultimoServicioFecha} onChange={e => u("ultimoServicioFecha", e.target.value)} />
      <Input label="Próximo servicio (horas)" value={f.proxServicioHoras} onChange={e => u("proxServicioHoras", e.target.value.replace(/[^0-9.]/g, ""))} placeholder={sug ? `${nf0(sug)} (sugerido)` : "último + intervalo"} />
    </div>
    <Textarea label="Notas" value={f.notas} onChange={e => u("notas", e.target.value)} rows={2} />
    <Pie onCancel={onCancel} txt="Guardar" guardando={g} listo={!!f.nombre.trim()} onSave={async () => {
      setG(true);
      try { await onSave({ ...f, nombre: f.nombre.trim(), mantIntervaloHoras: num(f.mantIntervaloHoras) || null, ultimoServicioHoras: num(f.ultimoServicioHoras) || null, proxServicioHoras: num(f.proxServicioHoras) || null }); }
      finally { setG(false); }
    }} />
  </div>;
}

/** Reporte del horómetro (una lectura). Pensado para el teléfono: números grandes. */
function LecturaForm({ m, lecturas, hoy, onCancel, onGuardar }) {
  const ult = ultimaLectura(lecturas, m.id);
  const [fecha, setFecha] = useState(hoy);
  const [horas, setHoras] = useState("");
  const [operador, setOperador] = useState(m.operador || "");
  const [estado, setEstado] = useState("bien");
  const [nota, setNota] = useState("");
  const [foto, setFoto] = useState(null);
  const [g, setG] = useState(false);
  const fotoRef = useRef(null);
  const v = horas ? validarLectura(lecturas, m.id, { fecha, horas }) : null;
  const listo = v && v.ok && (estado === "bien" || nota.trim().length >= 3);
  const lbl = { fontSize: 12.5, fontWeight: 700, color: "#6E6862", marginBottom: 6, display: "block" };
  return <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <div>
      <span style={lbl}>¿Cuánto marca el horómetro?</span>
      <input autoFocus inputMode="decimal" value={horas} onChange={e => setHoras(e.target.value.replace(/[^0-9.,]/g, ""))} placeholder={ult ? `último: ${nf1(ult.horas)} h (${fechaCorta(ult.fecha)})` : "ej. 1250.5"} style={{ width: "100%", boxSizing: "border-box", padding: "14px 16px", borderRadius: 14, border: "1px solid rgba(44,42,40,.15)", font: "800 26px/1 var(--mono)", textAlign: "center", color: CHARCOAL, background: "#fff" }} />
      {v?.error && <div style={{ marginTop: 6, fontSize: 12.5, color: C_ROJO.color, fontWeight: 600 }}>{v.error}</div>}
      {v?.ok && v.antes && <div style={{ marginTop: 6, fontSize: 13, color: "#177243", fontWeight: 700 }}>Trabajó {nf1(v.salto)} h desde el {fechaCorta(v.antes.fecha)}</div>}
      {v?.ok && v.aviso && <div style={{ marginTop: 4, fontSize: 12.5, color: ORANGE_DARK, fontWeight: 600 }}>{v.aviso}</div>}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
      <label style={{ display: "flex", flexDirection: "column" }}><span style={lbl}>Fecha</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {[[hoy, "Hoy"], [masDias(hoy, -1), "Ayer"]].map(([f, l]) => <button key={f} type="button" onClick={() => setFecha(f)} style={{ padding: "9px 14px", borderRadius: 10, border: fecha === f ? "none" : "1px solid rgba(44,42,40,.12)", background: fecha === f ? CHARCOAL : "#fff", color: fecha === f ? "#fff" : CHARCOAL, font: "800 13px/1 var(--sans)", cursor: "pointer" }}>{l}</button>)}
          <input type="date" value={fecha} max={hoy} onChange={e => e.target.value && setFecha(e.target.value)} style={{ height: 36, padding: "0 8px", borderRadius: 10, border: "1px solid rgba(44,42,40,.12)", fontFamily: "inherit", fontSize: 13 }} />
        </div>
      </label>
      <label style={{ display: "flex", flexDirection: "column" }}><span style={lbl}>Operador que reporta</span>
        <input value={operador} onChange={e => setOperador(e.target.value)} placeholder="Nombre del operador" style={{ height: 40, padding: "0 12px", borderRadius: 10, border: "1px solid rgba(44,42,40,.15)", fontSize: 15, fontFamily: "inherit" }} />
      </label>
    </div>
    <div>
      <span style={lbl}>¿Cómo está la máquina?</span>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {[["bien", "Bien"], ["detalle", "Tiene algo"]].map(([k, l]) => <button key={k} type="button" onClick={() => setEstado(k)} style={{ padding: "13px 0", borderRadius: 12, border: estado === k ? "none" : "1px solid rgba(44,42,40,.12)", background: estado === k ? (k === "bien" ? "#177243" : ORANGE_DARK) : "#fff", color: estado === k ? "#fff" : CHARCOAL, font: "800 14px/1 var(--sans)", cursor: "pointer" }}>{l}</button>)}
      </div>
      {(estado === "detalle" || nota) && <textarea value={nota} onChange={e => setNota(e.target.value)} rows={3} placeholder={estado === "detalle" ? "¿Qué tiene? (fuga de aceite, ruido, manguera…)" : "Nota (opcional)"} style={{ marginTop: 8, width: "100%", boxSizing: "border-box", padding: "11px 13px", borderRadius: 12, border: "1px solid rgba(44,42,40,.15)", font: "500 15px/1.4 var(--sans)", resize: "vertical" }} />}
      {estado === "bien" && !nota && <button type="button" onClick={() => setNota(" ")} style={{ marginTop: 6, border: "none", background: "none", color: "#8A847D", font: "600 12.5px/1 var(--sans)", cursor: "pointer", padding: 0 }}>+ Agregar una nota</button>}
    </div>
    <div>
      <input ref={fotoRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) setFoto(f); e.target.value = ""; }} />
      <button type="button" onClick={() => fotoRef.current?.click()} style={{ border: "1px dashed rgba(44,42,40,.25)", background: foto ? "rgba(5,150,105,.06)" : "rgba(44,42,40,.03)", borderRadius: 12, padding: "10px 14px", font: "700 13px/1.3 var(--sans)", color: foto ? "#177243" : "#6E6862", cursor: "pointer", width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 8 }}><Ico d={foto ? ICO.check : ICO.camara} size={16} />{foto ? `Foto lista · ${foto.name}` : "Foto del horómetro (opcional)"}</button>
    </div>
    <div style={{ display: "flex", gap: 10 }}>
      <Btn variant="ghost" onClick={onCancel} disabled={g}>Cancelar</Btn>
      <button type="button" disabled={!listo || g} onClick={async () => { setG(true); try { await onGuardar({ fecha, horas, operador, estado, nota, foto }); } finally { setG(false); } }} style={{ flex: 1, padding: "16px 0", borderRadius: 16, border: "none", background: listo ? ORANGE : "rgba(44,42,40,.12)", color: listo ? "#fff" : "#8A847D", font: "800 16px/1 var(--sans)", cursor: listo ? "pointer" : "default" }}>{g ? "Guardando…" : "Registrar horómetro"}</button>
    </div>
  </div>;
}

/** Registrar un mantenimiento. */
function MantMaqForm({ machines, machineId, lecturas, prefill, hoy, onCancel, onSave }) {
  const [f, setF] = useState({ machineId: machineId || "", fecha: hoy, tipo: prefill?.tipo || "preventivo", horas: "", descripcion: prefill?.descripcion || "", taller: "", costo: "", proxServicioHoras: "" });
  const [g, setG] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const m = machines.find(x => x.id === f.machineId) || null;
  const actual = m ? horometroActual(m, lecturas) : null;
  useEffect(() => { if (m && !f.horas && actual) setF(p => ({ ...p, horas: String(actual) })); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [f.machineId]);
  const sug = m && f.tipo === "preventivo" ? proximoServicioSugerido(m, f.horas) : null;
  const g2 = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 };
  const listo = m && f.fecha && f.descripcion.trim().length >= 3;
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {!machineId && <Select label="Máquina *" options={machines.slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es")).map(x => ({ value: x.id, label: x.nombre }))} value={f.machineId} onChange={e => u("machineId", e.target.value)} />}
    <Seg opciones={TIPOS_MANT} valor={f.tipo} onChange={(v) => u("tipo", v)} />
    <div style={g2}>
      <Input label="Fecha *" type="date" value={f.fecha} max={hoy} onChange={e => u("fecha", e.target.value)} />
      <Input label="Horómetro al hacerlo" value={f.horas} onChange={e => u("horas", e.target.value.replace(/[^0-9.]/g, ""))} placeholder={actual ? `${nf1(actual)}` : "horas"} />
      <Input label={`Costo (${MONEDA})`} value={f.costo} onChange={e => u("costo", e.target.value.replace(/[^0-9.]/g, ""))} />
      <Input label="Taller / quién lo hizo" value={f.taller} onChange={e => u("taller", e.target.value)} />
    </div>
    <Textarea label="Qué se hizo *" value={f.descripcion} onChange={e => u("descripcion", e.target.value)} rows={3} placeholder="Cambio de aceite y filtros, revisión de mangueras…" />
    {f.tipo === "preventivo" && <Input label="Próximo servicio a las (horas)" value={f.proxServicioHoras} onChange={e => u("proxServicioHoras", e.target.value.replace(/[^0-9.]/g, ""))} placeholder={sug ? `${nf0(sug)} (cada ${nf0(intervaloHorasDe(m))} h)` : ""} />}
    <Pie onCancel={onCancel} txt="Registrar" guardando={g} listo={!!listo} onSave={async () => { setG(true); try { await onSave({ ...f, proxServicioHoras: num(f.proxServicioHoras) || sug }, m); } finally { setG(false); } }} />
  </div>;
}

// ═════════════════════════ MÁQUINAS (carnets + ficha) ═════════════════════════
export function MaquinasVista({ machines, MQ, compras = [], canEdit, isAdmin, isMobile, user, onNueva, onEliminar }) {
  const hoy = hoyISO();
  const [f, setF] = useState({ q: "", estado: "", tipo: "" });
  const tab = MQ.fichaTab, setTab = MQ.setFichaTab;
  const [modal, setModal] = useState(null);
  const [vuelo, setVuelo] = useState(null);
  const fichaId = MQ.fichaId, setFichaId = MQ.setFichaId;
  const fotoDe = (sel) => { const el = document.querySelector(sel); return el ? el.outerHTML.replace(/visibility: ?hidden/g, "visibility: visible") : ""; };
  const rectDe = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  useLayoutEffect(() => {
    if (!vuelo || (vuelo.desde && vuelo.hasta)) return;
    if (vuelo.fase === "abrir") {
      const h = rectDe(`[data-maq-carnet="${vuelo.id}"]`);
      if (!h) { setVuelo(null); return; }
      setVuelo(x => x && { ...x, hasta: h, dorso: fotoDe(`[data-maq-carnet="${vuelo.id}"]`) });
    } else {
      const el = document.querySelector(`[data-maq="${vuelo.id}"]`);
      if (!el) { setVuelo(null); return; }
      el.scrollIntoView({ block: "nearest" });
      setVuelo(x => x && { ...x, desde: rectDe(`[data-maq="${vuelo.id}"]`), frente: fotoDe(`[data-maq="${vuelo.id}"]`) });
    }
  }, [vuelo, fichaId]);
  const volver = () => {
    const id = fichaId, h = rectDe(`[data-maq-carnet="${id}"]`);
    if (id && h && !prefiereQuieto()) setVuelo({ id, fase: "cerrar", hasta: h, dorso: fotoDe(`[data-maq-carnet="${id}"]`) });
    setFichaId(null);
  };
  const datosDe = (m) => { const actual = horometroActual(m, MQ.lecturas); const est = estadoServicio(m, actual); return { actual, est, al: alertasMaquina(m, MQ.lecturas, hoy), ritmo: horasPorDia(MQ.lecturas, m.id, hoy) }; };
  const pagadoDe = (id) => compras.filter(x => x.machineId === id && (x.status === "pagado" || x.status === "finalizado"));

  const carnet = (m) => {
    const e = estadoCfg(m.estado);
    const { actual, al } = datosDe(m);
    const abrir = (ev) => { const r = ev.currentTarget.getBoundingClientRect(); if (!prefiereQuieto()) setVuelo({ id: m.id, fase: "abrir", desde: { left: r.left, top: r.top, width: r.width, height: r.height }, frente: ev.currentTarget.outerHTML }); setTab("horo"); setFichaId(m.id); };
    const W = isMobile ? 122 : 150, H = isMobile ? 72 : 88;
    return <div key={m.id} data-maq={m.id} className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} onClick={abrir} onKeyDown={ev => { if (ev.key === "Enter") abrir(ev); }} style={{ padding: 0, overflow: "hidden", cursor: "pointer", display: "flex", flexDirection: "column", visibility: vuelo && vuelo.id === m.id && vuelo.fase === "cerrar" ? "hidden" : "visible" }}>
      <div style={{ position: "relative", height: 58, background: "linear-gradient(135deg,#2C2A28 0%,#3A3633 100%)", padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        {CURVAS_FRANJA}
        <span style={{ position: "relative", font: "700 9px/1 var(--mono)", letterSpacing: ".16em", color: "rgba(255,255,255,.85)", textTransform: "uppercase", maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.proyecto || "GeoMachinery"}</span>
        <span style={{ position: "relative", font: "700 10px/1 var(--sans)", padding: "4px 9px", borderRadius: 999, background: "rgba(255,255,255,.14)", color: "#fff" }}>{tipoCorto(m)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: -30, position: "relative" }}>
        <div style={{ width: W, height: H, borderRadius: 18, background: "#fff", boxShadow: "0 6px 18px rgba(44,42,40,.16)", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", border: "3px solid #fff" }}>
          <FotoMaq m={m} w={W} h={H} size={isMobile ? 76 : 92} />
        </div>
      </div>
      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, flex: 1 }}>
        <div style={{ font: "800 15px/1.2 var(--display)", color: CHARCOAL, textAlign: "center" }}>{m.nombre}</div>
        <div style={{ fontSize: 11.5, color: "var(--text-3)", textAlign: "center", minHeight: 14 }}>{[m.marca, m.modelo].filter(Boolean).join(" ") || (m.diametroTipo ? `Diámetro ${m.diametroTipo}` : "")}</div>
        <div style={{ fontSize: 11.5, color: "var(--text-3)", textAlign: "center", minHeight: 14 }}>{m.operador || ""}</div>
        <div style={{ flex: 1 }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", paddingTop: 9, borderTop: "1px solid rgba(44,42,40,.07)", gap: 8 }}>
          <span style={{ font: "700 11px/1 var(--mono)", color: "var(--text-2)" }}>{actual ? `${nf0(actual)} h` : "— h"}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, font: "600 11px/1 var(--sans)", color: "var(--text-2)" }}>
            {al.some(x => x.nivel === "vencido") && <span title={al.map(x => x.txt).join(" · ")} style={{ width: 16, height: 16, borderRadius: "50%", background: "#C0392B", color: "#fff", font: "900 10px/16px var(--display)", textAlign: "center" }}>!</span>}
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: e.dot }} />{e.label}
          </span>
        </div>
      </div>
    </div>;
  };

  const ficha = (m) => {
    const e = estadoCfg(m.estado);
    const { actual, est, ritmo } = datosDe(m);
    const dias = diasParaServicio(est, ritmo);
    const lects = lecturasDe(MQ.lecturas, m.id).slice().reverse();
    const anuladas = (MQ.lecturas || []).filter(l => l.machineId === m.id && l.anulado);
    const mants = (MQ.mants || []).filter(x => x.machineId === m.id).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const reps = compras.filter(x => x.machineId === m.id).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const anio = hoy.slice(0, 4);
    const gastoAnio = pagadoDe(m.id).filter(x => String(x.paymentDate || x.paidAt || x.createdAt || "").startsWith(anio)).reduce((s, x) => s + num(x.amount), 0) + mants.filter(x => String(x.fecha).startsWith(anio)).reduce((s, x) => s + num(x.costo), 0);
    const dato = (l, val) => <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid rgba(44,42,40,.06)", fontSize: 13 }}><span style={{ color: "var(--text-3)" }}>{l}</span><span style={{ color: CHARCOAL, fontWeight: 600, textAlign: "right" }}>{val || "—"}</span></div>;
    const kpi = (l, val, sub, c) => <div className="gt-vidrio" style={{ padding: "14px 16px", minWidth: 0 }}>
      <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9.5 }}>{l}</div>
      <div style={{ font: "800 22px/1.1 var(--display)", color: c || CHARCOAL, marginTop: 8, letterSpacing: "-.02em" }}>{val}</div>
      {sub && <div style={{ fontSize: 11.5, color: "var(--text-3)", marginTop: 5 }}>{sub}</div>}
    </div>;
    const fila = (children, key, extra = {}) => <div key={key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 14, background: "rgba(255,255,255,.65)", border: "1px solid rgba(44,42,40,.06)", ...extra }}>{children}</div>;
    const fechaCol = (iso) => <div style={{ width: 54, textAlign: "center", flexShrink: 0 }}><div style={{ font: "800 15px/1 var(--display)", color: CHARCOAL }}>{fechaCorta(iso).split(" ")[0]}</div><div style={{ fontSize: 10.5, color: "var(--text-3)", marginTop: 3 }}>{fechaCorta(iso).split(" ")[1]} {String(iso).slice(2, 4)}</div></div>;
    const TABS = [["horo", "Horómetro", lects.length], ["mant", "Mantenimientos", mants.length], ["rep", "Repuestos", reps.length]];
    let cuerpo;
    if (tab === "horo") cuerpo = <>
      {canEdit && <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn small onClick={() => setModal({ t: "lectura", m })}><Ico d={ICO.reloj} size={14} />Reportar horómetro</Btn></div>}
      {lects.length === 0 ? <div style={{ fontSize: 13, color: "var(--text-3)", padding: 10 }}>Sin lecturas todavía. Fernando las carga en Mi máquina con lo que reportan los operadores.</div>
        : lects.slice(0, 60).map((l, i) => { const prev = lects[i + 1]; const trab = prev ? num(l.horas) - num(prev.horas) : null; return fila(<>
          {fechaCol(l.fecha)}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ font: "800 15px/1.2 var(--mono)", color: CHARCOAL }}>{nf1(l.horas)} h{trab != null && <span style={{ font: "600 12px/1 var(--sans)", color: "#177243", marginLeft: 8 }}>+{nf1(trab)} h</span>}</div>
            <div style={{ fontSize: 11.5, color: "var(--text-3)", marginTop: 3 }}>{[l.operador, l.porNombre ? `cargó ${l.porNombre}` : ""].filter(Boolean).join(" · ")}</div>
            {(l.estado === "detalle" || l.nota) && <div style={{ marginTop: 5 }}><Chip c={l.estado === "detalle" ? C_AMARILLO : C_GRIS} style={{ fontSize: 10.5, padding: "3px 8px", whiteSpace: "normal" }}>{l.estado === "detalle" ? "Tiene algo: " : ""}{l.nota || ""}</Chip></div>}
          </div>
          <div style={{ textAlign: "right", flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
            {l.fotoId && linkBtn("Foto", async () => { const f = FOTOS.has(l.fotoId) ? { dataUrl: FOTOS.get(l.fotoId) } : await store.get(`cp-file-${l.fotoId}`); if (f?.dataUrl) setModal({ t: "foto", src: f.dataUrl }); else alert("No se encontró la foto."); })}
            {canEdit && linkBtn("Anular", async () => { const mo = prompt("¿Por qué se anula esta lectura?"); if (!mo || mo.trim().length < 3) return; await MQ.anularLectura(l, user, mo.trim()); }, "#B03024")}
          </div>
        </>, l.id); })}
      {anuladas.length > 0 && <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>{anuladas.length} lectura{anuladas.length === 1 ? "" : "s"} anulada{anuladas.length === 1 ? "" : "s"}</div>}
    </>;
    else if (tab === "mant") cuerpo = <>
      {canEdit && <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn small onClick={() => setModal({ t: "mant", m })}><Ico d={ICO.mas} size={14} />Registrar</Btn></div>}
      {mants.length === 0 ? <div style={{ fontSize: 13, color: "var(--text-3)", padding: 10 }}>Sin mantenimientos registrados.</div> : mants.map(x => { const t = tipoMantCfg(x.tipo); return fila(<>
        {fechaCol(x.fecha)}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 4 }}><Chip c={t.c} style={{ fontSize: 10.5, padding: "3px 8px" }}>{t.label}</Chip>{x.horas ? <span style={{ font: "600 11px/1 var(--mono)", color: "var(--text-3)" }}>{nf0(x.horas)} h</span> : null}{x.taller && <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>· {x.taller}</span>}</div>
          <div style={{ fontSize: 13.5, color: CHARCOAL, whiteSpace: "pre-line" }}>{x.descripcion}</div>
          {x.proxServicioHoras ? <div style={{ fontSize: 11.5, color: "var(--text-3)", marginTop: 3 }}>Próximo a las {nf0(x.proxServicioHoras)} h</div> : null}
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}><div style={{ font: "800 13.5px/1 var(--sans)", color: CHARCOAL }}>{x.costo ? fmtM(x.costo) : "—"}</div>{isAdmin && <div style={{ marginTop: 6 }}>{linkBtn("Borrar", () => { if (confirm("¿Borrar este mantenimiento?")) MQ.borrarMant(x.id); }, "#B03024")}</div>}</div>
      </>, x.id); })}
    </>;
    else cuerpo = reps.length === 0 ? <div style={{ fontSize: 13, color: "var(--text-3)", padding: 10 }}>Ninguna solicitud de GeoMachinery está vinculada a esta máquina.</div> : reps.slice(0, 60).map(x => fila(<>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, color: CHARCOAL, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><b style={{ fontFamily: "var(--mono)", fontSize: 12 }}>{x.codigo || ""}</b> {x.provider}</div>
        <div style={{ fontSize: 11.5, color: "var(--text-3)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{String(x.description || "").split("\n")[0]}</div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}><div style={{ font: "800 13.5px/1 var(--sans)", color: CHARCOAL }}>{fmtM(x.amount)}</div><div style={{ fontSize: 11, color: x.status === "pagado" || x.status === "finalizado" ? "#177243" : "var(--text-3)", marginTop: 4 }}>{x.status === "pagado" || x.status === "finalizado" ? "Pagada" : x.status === "validado" ? "En Tesorería" : "Borrador"}</div></div>
    </>, x.id));

    return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button type="button" className="gt-circulo" onClick={volver} aria-label="Volver a las máquinas" style={{ width: 36, height: 36, fontSize: 15 }}>←</button>
        <span style={{ font: "700 13px/1 var(--sans)", color: "var(--text-3)" }}>Máquinas</span><Ico d={ICO.flecha} size={13} color="rgba(44,42,40,.35)" /><span style={{ font: "800 13px/1 var(--sans)", color: CHARCOAL }}>{m.nombre}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "330px minmax(0,1fr)", gap: 14, alignItems: "start" }}>
        <div className="gt-vidrio" data-maq-carnet={m.id} style={{ padding: 0, overflow: "hidden", visibility: vuelo && vuelo.id === m.id && vuelo.fase === "abrir" ? "hidden" : "visible" }}>
          <div style={{ position: "relative", height: 74, background: "linear-gradient(135deg,#2C2A28 0%,#3A3633 100%)", padding: "12px 16px", display: "flex", justifyContent: "space-between" }}>
            {CURVAS_FRANJA}
            <span style={{ position: "relative", font: "700 9.5px/1 var(--mono)", letterSpacing: ".16em", color: "rgba(255,255,255,.85)", textTransform: "uppercase" }}>{m.proyecto || "GeoMachinery"}</span>
            <span style={{ position: "relative", alignSelf: "flex-start", font: "700 10.5px/1 var(--sans)", padding: "5px 10px", borderRadius: 999, background: "rgba(255,255,255,.14)", color: "#fff" }}>{tipoCorto(m)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "center", marginTop: -40, position: "relative" }}>
            <label style={{ position: "relative", width: 250, height: 150, borderRadius: 22, background: "#fff", boxShadow: "0 8px 22px rgba(44,42,40,.18)", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", border: "4px solid #fff", cursor: canEdit ? "pointer" : "default" }} title={canEdit ? "Cambiar foto" : ""}>
              <FotoMaq m={m} w={250} h={150} size={150} />
              {canEdit && <span style={{ position: "absolute", right: 8, bottom: 8, width: 32, height: 32, borderRadius: "50%", background: "rgba(44,42,40,.72)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}><Ico d={ICO.camara} size={16} /></span>}
              {canEdit && <input type="file" accept="image/*" style={{ display: "none" }} onChange={async (ev) => { const fl = ev.target.files?.[0]; ev.target.value = ""; if (!fl) return; try { const foto = await subirFoto(fl, `${m.nombre}.jpg`); await MQ.patchMaquina(m.id, { foto }); } catch (er) { alert(er?.message || "No se pudo subir la foto."); } }} />}
            </label>
          </div>
          <div style={{ padding: "14px 18px 18px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <div style={{ font: "800 19px/1.2 var(--display)", color: CHARCOAL, textAlign: "center" }}>{m.nombre}</div>
            <div style={{ fontSize: 13, color: "var(--text-3)", textAlign: "center" }}>{[m.marca, m.modelo, m.anio].filter(Boolean).join(" · ")}</div>
            <Chip c={e.c}>{e.label}</Chip>
            <div style={{ width: "100%", marginTop: 6 }}>
              {dato("Operador", m.operador)}
              {dato("Proyecto", m.proyecto)}
              {m.tipo !== "compresor" && dato("Diámetro", [m.diametroTipo, m.diametroNotas].filter(Boolean).join(" — "))}
              {dato("Serie", m.serie)}
              {dato("Servicio cada", `${nf0(intervaloHorasDe(m))} h`)}
              {dato("Último servicio", m.ultimoServicioHoras ? `${nf0(m.ultimoServicioHoras)} h${m.ultimoServicioFecha ? ` · ${fmtFecha(m.ultimoServicioFecha)}` : ""}` : "")}
              {m.notas && <div style={{ fontSize: 12.5, color: "var(--text-2)", padding: "10px 0 0", borderTop: "1px solid rgba(44,42,40,.06)", whiteSpace: "pre-line" }}>{m.notas}</div>}
            </div>
            {canEdit && <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <Btn small variant="ghost" onClick={() => setModal({ t: "datos", m })}><Ico d={ICO.lapiz} size={14} />Editar</Btn>
              {isAdmin && onEliminar && <Btn small variant="danger" onClick={async () => { if (!confirm(`¿Eliminar la máquina "${m.nombre}"? No se puede deshacer.`)) return; if ((await onEliminar(m.id)) !== false) setFichaId(null); }}>Eliminar</Btn>}
            </div>}
          </div>
        </div>
        <div className={vuelo && vuelo.id === m.id && vuelo.fase === "abrir" ? "lg-ficha-entra" : ""} style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))", gap: 12 }}>
            {kpi("Horómetro", actual ? `${nf1(actual)} h` : "—", canEdit ? <button type="button" onClick={() => setModal({ t: "lectura", m })} style={{ background: "none", border: "none", padding: 0, color: "var(--naranja-texto-chico)", font: "700 11.5px/1 var(--sans)", cursor: "pointer" }}>Reportar</button> : (m.horometroFecha ? fechaCorta(m.horometroFecha) : "horas"))}
            <div className="gt-vidrio" style={{ padding: "14px 16px", minWidth: 0 }}>
              <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9.5 }}>Próximo servicio</div>
              <div style={{ font: "800 20px/1.1 var(--display)", color: URG_P[est.urgencia].c.color, marginTop: 8 }}>{est.urgencia === "sin_plan" ? "Sin plan" : est.falta < 0 ? `+${nf0(-est.falta)} h` : `${nf0(est.falta)} h`}</div>
              {est.pct !== null && <div style={{ height: 6, borderRadius: 99, background: "rgba(44,42,40,.07)", marginTop: 8, overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.min(100, est.pct * 100)}%`, background: URG_P[est.urgencia].bar, borderRadius: 99 }} /></div>}
              <div style={{ fontSize: 11.5, color: "var(--text-3)", marginTop: 5 }}>{est.urgencia === "sin_plan" ? "poné el último servicio en Editar" : est.urgencia === "vencido" ? "atrasado" : `a las ${nf0(est.prox)} h${dias != null ? ` · ~${dias} d` : ""}`}</div>
            </div>
            {kpi("Ritmo", ritmo != null ? `${nf1(ritmo)} h` : "—", "por día (30 días)")}
            {kpi(`Gasto ${anio}`, fmtCorto(gastoAnio), "repuestos + taller")}
          </div>
          <div className="gt-vidrio" style={{ padding: isMobile ? 14 : 18, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
            {pills(TABS, tab, setTab)}
            {cuerpo}
          </div>
        </div>
      </div>
    </div>;
  };

  const fichaM = fichaId ? machines.find(x => x.id === fichaId) : null;
  let contenido;
  if (fichaM) contenido = ficha(fichaM);
  else {
    const q = f.q.trim().toLowerCase();
    const lista = machines.filter(m => {
      if (f.estado === "taller" ? !enTaller(m) : f.estado === "servicio" ? !["vencido", "pronto"].includes(datosDe(m).est.urgencia) : f.estado && (m.estado || "disponible") !== f.estado) return false;
      if (f.tipo && (m.tipo || "maquina") !== f.tipo) return false;
      if (q && ![m.nombre, m.marca, m.modelo, m.serie, m.operador, m.proyecto, m.diametroNotas].filter(Boolean).join(" ").toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es", { numeric: true }));
    const nServ = machines.filter(m => ["vencido", "pronto"].includes(datosDe(m).est.urgencia)).length;
    const nFalta = faltanReporte(machines, MQ.lecturas, hoy).length;
    contenido = <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {tiles([[machines.length, "máquinas"], [machines.filter(m => m.estado === "operando").length, "en operación"], [machines.filter(enTaller).length, "en taller / fuera", machines.filter(enTaller).length ? ORANGE_DARK : undefined, () => setF(x => ({ ...x, estado: "taller" }))], [nServ, "servicio pronto o atrasado", nServ ? "#B03024" : undefined, () => setF(x => ({ ...x, estado: "servicio" }))], [nFalta, "sin horómetro hoy", nFalta ? ORANGE_DARK : undefined]], isMobile)}
      <div className="gt-vidrio" style={{ padding: "12px 14px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {buscador(f.q, (x) => setF(p => ({ ...p, q: x })), "Nombre, marca, operador, proyecto…")}
        {pills([["", "Todas", machines.length], ["operando", "En operación"], ["disponible", "Disponibles"], ["taller", "Taller / fuera"], ["servicio", "Servicio"]], f.estado, (x) => setF(p => ({ ...p, estado: x })))}
        {selChico(f.tipo, (x) => setF(p => ({ ...p, tipo: x })), [{ value: "maquina", label: "Máquinas" }, { value: "compresor", label: "Compresores" }], "Todo tipo")}
        {canEdit && onNueva && <div style={{ marginLeft: "auto" }}><Btn onClick={onNueva}><Ico d={ICO.mas} size={15} />Máquina</Btn></div>}
      </div>
      {lista.length === 0 ? vacio(machines.length ? "Ninguna máquina con esos filtros." : "Aún no hay máquinas registradas.") :
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0,1fr))" : "repeat(auto-fill, minmax(232px, 1fr))", gap: isMobile ? 10 : 14 }}>{lista.map(carnet)}</div>}
    </div>;
  }
  return <>
    <style>{VUELO_CSS}</style>
    {contenido}
    {vuelo && vuelo.desde && vuelo.hasta && <VueloCarnet key={vuelo.id + vuelo.fase} desde={vuelo.desde} hasta={vuelo.hasta} alReves={vuelo.fase === "cerrar"}
      frente={<div dangerouslySetInnerHTML={{ __html: vuelo.frente || "" }} />} dorso={<div dangerouslySetInnerHTML={{ __html: vuelo.dorso || "" }} />} onFin={() => setVuelo(null)} />}
    {modal?.t === "datos" && <Modal title={`Editar · ${modal.m.nombre}`} onClose={() => setModal(null)} wide>
      <MaqDatosForm m={modal.m} onCancel={() => setModal(null)} onSave={async (d) => { if (await MQ.patchMaquina(modal.m.id, d)) setModal(null); }} />
    </Modal>}
    {modal?.t === "lectura" && <Modal title={`Horómetro · ${modal.m.nombre}`} onClose={() => setModal(null)}>
      <LecturaForm m={modal.m} lecturas={MQ.lecturas} hoy={hoy} onCancel={() => setModal(null)} onGuardar={async (d) => { if (await MQ.registrarLectura(modal.m, d, user)) setModal(null); }} />
    </Modal>}
    {modal?.t === "mant" && <Modal title={`Mantenimiento · ${modal.m.nombre}`} onClose={() => setModal(null)} wide>
      <MantMaqForm machines={machines} machineId={modal.m.id} lecturas={MQ.lecturas} hoy={hoy} onCancel={() => setModal(null)} onSave={async (d, m) => { if (await MQ.registrarMant(d, m, user)) setModal(null); }} />
    </Modal>}
    {modal?.t === "foto" && <Modal title="Foto del horómetro" onClose={() => setModal(null)}><img src={modal.src} alt="Horómetro" style={{ width: "100%", borderRadius: 12 }} /></Modal>}
  </>;
}

// ═════════════════════════ MI MÁQUINA — reporte diario del horómetro ═════════════════════════
export function MiMaquina({ machines, MQ, user, isMobile, onVerFicha }) {
  const hoy = hoyISO();
  const [elegida, setElegida] = useState(null);
  const [hecho, setHecho] = useState(null);
  const activas = machines.filter(m => m.estado !== "fuera_servicio").sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es", { numeric: true }));
  const faltan = new Set(faltanReporte(activas, MQ.lecturas, hoy).map(m => m.id));
  const pend = activas.filter(m => faltan.has(m.id)), listas = activas.filter(m => !faltan.has(m.id));
  const recientes = (MQ.lecturas || []).filter(l => !l.anulado).sort((a, b) => String(b.at || "").localeCompare(String(a.at || ""))).slice(0, 10);
  const caja = { padding: 18, display: "flex", flexDirection: "column", gap: 14 };
  if (hecho) return <div className="gt-vidrio" style={{ ...caja, alignItems: "center", textAlign: "center", padding: "36px 20px", maxWidth: 560, margin: "0 auto", width: "100%", boxSizing: "border-box" }}>
    <div style={{ width: 72, height: 72, borderRadius: "50%", background: "#177243", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 34, fontWeight: 900 }}>✓</div>
    <div style={{ font: "800 21px/1.25 var(--display)", color: CHARCOAL }}>Horómetro registrado</div>
    <div style={{ fontSize: 14, color: "#6E6862" }}>{hecho.nombre} · {nf1(hecho.horas)} h · {diaTxt(hecho.fecha)}</div>
    <div style={{ display: "flex", gap: 8 }}><Btn variant="ghost" onClick={() => { setHecho(null); onVerFicha && onVerFicha(hecho.id); }}>Ver la máquina</Btn><Btn onClick={() => setHecho(null)}>{pend.length ? `Siguiente (${pend.length} faltan)` : "Listo"}</Btn></div>
  </div>;
  const filaMaq = (m, falta) => {
    const u = ultimaLectura(MQ.lecturas, m.id);
    const est = estadoServicio(m, horometroActual(m, MQ.lecturas));
    return <button key={m.id} type="button" onClick={() => setElegida(m)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 14, border: falta ? "1px solid rgba(232,118,45,.35)" : "1px solid rgba(44,42,40,.1)", background: falta ? "rgba(232,118,45,.06)" : "#fff", cursor: "pointer", textAlign: "left", fontFamily: "inherit", width: "100%" }}>
      <div style={{ width: 56, height: 42, borderRadius: 10, overflow: "hidden", background: "rgba(44,42,40,.06)", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><FotoMaq m={m} w={56} h={42} size={44} /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ font: "800 15px/1.2 var(--display)", color: CHARCOAL }}>{m.nombre}</div>
        <div style={{ fontSize: 12, color: "#8A847D", marginTop: 2 }}>{u ? `${nf1(u.horas)} h · ${u.fecha === hoy ? "hoy" : fechaCorta(u.fecha)}` : "sin lecturas todavía"}{m.operador ? ` · ${m.operador}` : ""}</div>
        {est.urgencia === "vencido" || est.urgencia === "pronto" ? <div style={{ fontSize: 11.5, fontWeight: 700, color: URG_P[est.urgencia].c.color, marginTop: 3 }}>Servicio: {textoServicio(est).toLowerCase()}</div> : null}
      </div>
      <span style={{ color: falta ? ORANGE_DARK : "#177243", font: "800 12px/1 var(--sans)", whiteSpace: "nowrap" }}>{falta ? "Reportar ›" : "✓ hoy"}</span>
    </button>;
  };
  return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 640, margin: "0 auto", width: "100%" }}>
    {elegida ? <div className="gt-vidrio" style={caja}>
      <div className="gt-label" style={{ color: ORANGE_DARK }}>Reporte del horómetro</div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 64, height: 48, borderRadius: 12, overflow: "hidden", background: "rgba(44,42,40,.06)", display: "flex", alignItems: "center", justifyContent: "center" }}><FotoMaq m={elegida} w={64} h={48} size={50} /></div>
        <div><div style={{ font: "800 18px/1.2 var(--display)", color: CHARCOAL }}>{elegida.nombre}</div><div style={{ fontSize: 12.5, color: "#8A847D" }}>{[elegida.marca, elegida.modelo].filter(Boolean).join(" ")}</div></div>
      </div>
      <LecturaForm m={elegida} lecturas={MQ.lecturas} hoy={hoy} onCancel={() => setElegida(null)} onGuardar={async (d) => { if (await MQ.registrarLectura(elegida, d, user)) { setHecho({ id: elegida.id, nombre: elegida.nombre, horas: num(d.horas), fecha: d.fecha }); setElegida(null); } }} />
    </div>
    : <div className="gt-vidrio" style={caja}>
      <div>
        <div style={{ font: "800 19px/1.2 var(--display)", color: CHARCOAL }}>Horómetro del día</div>
        <div style={{ fontSize: 13, color: "#6E6862", marginTop: 4 }}>{diaTxt(hoy)} · {pend.length ? <b style={{ color: ORANGE_DARK }}>{pend.length} máquina{pend.length === 1 ? "" : "s"} sin reportar</b> : <b style={{ color: "#177243" }}>todas reportadas</b>}</div>
      </div>
      {activas.length === 0 && <div style={{ fontSize: 13.5, color: "#8A847D" }}>Todavía no hay máquinas registradas. Se agregan en la pestaña Máquinas.</div>}
      {pend.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 8 }}><div className="gt-label" style={{ color: "var(--text-3)" }}>Faltan hoy</div>{pend.map(m => filaMaq(m, true))}</div>}
      {listas.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 8 }}><div className="gt-label" style={{ color: "var(--text-3)" }}>Ya reportadas</div>{listas.map(m => filaMaq(m, false))}</div>}
    </div>}
    {!elegida && recientes.length > 0 && <div className="gt-vidrio" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="gt-label" style={{ color: "var(--text-3)" }}>Últimos registros</div>
      {recientes.map(l => <div key={l.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, borderTop: "1px solid rgba(44,42,40,.06)", paddingTop: 8 }}>
        <span><b>{l.maquina || machines.find(m => m.id === l.machineId)?.nombre || "—"}</b> · {fechaCorta(l.fecha)}{l.operador ? ` · ${l.operador}` : ""}</span>
        <span style={{ fontFamily: "var(--mono)", fontWeight: 800, color: CHARCOAL }}>{nf1(l.horas)} h</span>
      </div>)}
    </div>}
  </div>;
}

// ═════════════════════════ MANTENIMIENTOS ═════════════════════════
export function MantenimientosMaq({ machines, MQ, canEdit, isAdmin, isMobile, user, onVerFicha }) {
  const hoy = hoyISO();
  const [sub, setSub] = useState("programa");
  const [fil, setFil] = useState({ machineId: "", tipo: "", mes: "" });
  const [modal, setModal] = useState(null);
  const prog = machines.map(m => { const actual = horometroActual(m, MQ.lecturas); const est = estadoServicio(m, actual); return { m, actual, est, ritmo: horasPorDia(MQ.lecturas, m.id, hoy) }; })
    .sort((a, b) => ORDEN_URGENCIA[a.est.urgencia] - ORDEN_URGENCIA[b.est.urgencia] || (a.est.falta ?? 1e9) - (b.est.falta ?? 1e9) || String(a.m.nombre).localeCompare(String(b.m.nombre), "es"));
  const mants = MQ.mants || [];
  const mes = hoy.slice(0, 7), anio = hoy.slice(0, 4);
  const gMes = mants.filter(x => String(x.fecha).startsWith(mes)).reduce((s, x) => s + num(x.costo), 0);
  const gAnio = mants.filter(x => String(x.fecha).startsWith(anio)).reduce((s, x) => s + num(x.costo), 0);
  const vencidos = prog.filter(x => x.est.urgencia === "vencido").length, pronto = prog.filter(x => x.est.urgencia === "pronto").length, sinPlan = prog.filter(x => x.est.urgencia === "sin_plan").length;
  let hist = mants.slice();
  if (fil.machineId) hist = hist.filter(x => x.machineId === fil.machineId);
  if (fil.tipo) hist = hist.filter(x => x.tipo === fil.tipo);
  if (fil.mes) hist = hist.filter(x => String(x.fecha).startsWith(fil.mes));
  hist.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const meses = [...new Set(mants.map(x => String(x.fecha).slice(0, 7)))].sort().reverse();
  const maqDe = (id) => machines.find(m => m.id === id);
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {tiles([[vencidos, "servicios atrasados", vencidos ? "#B03024" : undefined, () => setSub("programa")], [pronto, "servicios próximos", pronto ? ORANGE_DARK : undefined, () => setSub("programa")], [sinPlan, "sin plan de servicio"], [fmtCorto(gMes), "gasto del mes"], [fmtCorto(gAnio), `gasto ${anio}`]], isMobile)}
    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      {pills([["programa", "Programa preventivo", prog.filter(x => x.est.urgencia !== "sin_plan").length], ["hist", "Historial", mants.length]], sub, setSub)}
      {canEdit && <div style={{ marginLeft: "auto" }}><Btn onClick={() => setModal({ t: "mant" })}><Ico d={ICO.mas} size={15} />Registrar mantenimiento</Btn></div>}
    </div>
    {sub === "programa" && (prog.length === 0 ? vacio("Aún no hay máquinas registradas.") : <div className="gt-vidrio" style={{ padding: isMobile ? 8 : 10, display: "flex", flexDirection: "column", gap: 4 }}>
      {prog.map(({ m, actual, est, ritmo }) => { const dias = diasParaServicio(est, ritmo); return <div key={m.id} role="button" tabIndex={0} onClick={() => onVerFicha && onVerFicha(m.id)} style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) auto" : "minmax(0,1.3fr) minmax(0,1.4fr) 150px auto", gap: 14, alignItems: "center", padding: "11px 12px", borderRadius: 14, cursor: "pointer", background: est.urgencia === "vencido" ? "rgba(192,57,43,.05)" : "transparent" }}>
        <div style={{ minWidth: 0 }}><div style={{ font: "700 13.5px/1.2 var(--sans)", color: CHARCOAL }}>{m.nombre}</div><div style={{ fontSize: 11.5, color: "var(--text-3)", marginTop: 3 }}>{actual ? `${nf0(actual)} h` : "sin horómetro"} · cada {nf0(intervaloHorasDe(m))} h{ritmo != null ? ` · ${nf1(ritmo)} h/día` : ""}</div></div>
        {!isMobile && <div style={{ height: 8, borderRadius: 99, background: "rgba(44,42,40,.07)", overflow: "hidden" }}>{est.pct !== null && <div style={{ height: "100%", width: `${Math.min(100, est.pct * 100)}%`, background: URG_P[est.urgencia].bar, borderRadius: 99 }} />}</div>}
        <div style={{ textAlign: isMobile ? "right" : "left" }}><Chip c={URG_P[est.urgencia].c} style={{ fontSize: 11 }}>{textoServicio(est)}</Chip>{dias != null && est.urgencia !== "vencido" && <div style={{ fontSize: 10.5, color: "var(--text-3)", marginTop: 3 }}>~{dias} días a este ritmo</div>}</div>
        {!isMobile && <div onClick={e => e.stopPropagation()}>{canEdit && <Btn small variant={est.urgencia === "vencido" ? "primary" : "ghost"} onClick={() => setModal({ t: "mant", m, prefill: { tipo: "preventivo" } })}>Registrar servicio</Btn>}</div>}
      </div>; })}
    </div>)}
    {sub === "hist" && <>
      <div className="gt-vidrio" style={{ padding: "12px 14px", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        {selChico(fil.machineId, (x) => setFil(p => ({ ...p, machineId: x })), machines.map(m => ({ value: m.id, label: m.nombre })), "Todas las máquinas")}
        {selChico(fil.tipo, (x) => setFil(p => ({ ...p, tipo: x })), TIPOS_MANT.map(t => ({ value: t.value, label: t.label })), "Todo tipo")}
        {selChico(fil.mes, (x) => setFil(p => ({ ...p, mes: x })), meses.map(x => ({ value: x, label: mesLabel(x) })), "Todos los meses")}
        <span style={{ marginLeft: "auto", font: "800 14px/1 var(--sans)", color: CHARCOAL }}>{fmtM(hist.reduce((s, x) => s + num(x.costo), 0))}</span>
      </div>
      {hist.length === 0 ? vacio("Sin mantenimientos con esos filtros.") : <div className="gt-vidrio" style={{ padding: 8, display: "flex", flexDirection: "column", gap: 2 }}>
        {hist.map(x => { const m = maqDe(x.machineId); const t = tipoMantCfg(x.tipo); return <div key={x.id} role="button" tabIndex={0} onClick={() => m && onVerFicha && onVerFicha(m.id, "mant")} style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) auto" : "70px minmax(0,150px) 110px minmax(0,1fr) 130px", gap: 12, alignItems: "center", padding: "10px 12px", borderRadius: 12, cursor: "pointer" }}>
          {!isMobile && <span style={{ fontSize: 12.5, color: "var(--text-2)" }}>{fechaCorta(x.fecha)}</span>}
          {!isMobile && <span style={{ font: "800 12.5px/1.2 var(--sans)", color: CHARCOAL, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m?.nombre || x.maquina || "—"}</span>}
          {!isMobile && <Chip c={t.c} style={{ fontSize: 10.5, justifySelf: "start" }}>{t.label}</Chip>}
          <div style={{ minWidth: 0 }}>{isMobile && <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 3 }}>{fechaCorta(x.fecha)} · <b style={{ color: CHARCOAL }}>{m?.nombre || x.maquina}</b> · {t.label}</div>}<div style={{ fontSize: 13, color: CHARCOAL, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.descripcion}</div><div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 2 }}>{[x.horas ? `${nf0(x.horas)} h` : "", x.taller].filter(Boolean).join(" · ")}</div></div>
          <span style={{ font: "800 13px/1 var(--sans)", color: CHARCOAL, textAlign: "right" }}>{x.costo ? fmtM(x.costo) : "—"}</span>
        </div>; })}
      </div>}
    </>}
    {modal?.t === "mant" && <Modal title={modal.m ? `Mantenimiento · ${modal.m.nombre}` : "Registrar mantenimiento"} onClose={() => setModal(null)} wide>
      <MantMaqForm machines={machines} machineId={modal.m?.id} lecturas={MQ.lecturas} prefill={modal.prefill} hoy={hoy} onCancel={() => setModal(null)} onSave={async (d, m) => { if (await MQ.registrarMant(d, m, user)) setModal(null); }} />
    </Modal>}
  </div>;
}

// Para el panel o avisos: cuántas máquinas faltan de reportar hoy.
export const contarSinReporte = (machines, lecturas) => faltanReporte(machines, lecturas, hoyISO()).length;
