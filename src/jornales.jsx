// =====================================================================
// JORNALES — personal por día (10-nov-2026, pedido de Gerson)
// =====================================================================
// 1) FICHAS: cada jornal tiene su ficha como un empleado (foto, identidad
//    escaneada frente/reverso, teléfono, cargo y CUÁNTO GANA AL DÍA), pero
//    SIN contrato y en su propia lista `hr-jornaleros` — nunca se mezclan con
//    hr-emps5 (ni planilla, ni cuadrillas, ni GeoClock, ni costos MO).
// 2) ASISTENCIA por proyecto y por CORTE (sábado → viernes, 2 semanas), la
//    lleva el ingeniero de campo desde Mi RRHH (y RRHH desde Asistencia):
//    `hr-jornal-<corteId>` = { corte, proyectos: { [short]: {jornaleros,
//    dias {id:{fecha:v}}, he {id:{fecha:h}}, tarifas, encargado,
//    observaciones, updatedAt, updatedBy, asistenciaPor} } }.
//    El INGENIERO solo marca días y horas extra (11-nov, Gerson: "no pueden
//    decidir si contratar a alguien"): fichas, quién trabaja en cada proyecto,
//    pago por día, "depositar a" y la solicitud de pago son de RRHH. La lista
//    de cada proyecto pasa sola al corte siguiente.
//    Se guarda con mezcla a TRES VÍAS (lo que cambié yo sobre lo que hay en
//    la nube, celda por celda) + verificación + segunda lectura, y el
//    borrador vive en localStorage hasta que se guarda (en el campo la señal
//    se cae).
// 3) SOLICITUD DE PAGO por proyecto: PDF apaisado (y Excel) con las
//    identidades en las hojas siguientes.
// La lógica pura vive en jornales-calc.js (con pruebas).
// =====================================================================
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { store } from "./supabase.js";
import { hoyISO } from "./fechas.js";
import { esSV, OPERACION, MONEDA } from "./operacion.js";
import { safeDynamicImport } from "./lazyLoad.js";
import { Modal, Chip, C_GRIS, C_VERDE, C_AMARILLO, C_NARANJA, ORANGE, ORANGE_DARK, CHARCOAL, uid, useIsMobile } from "./geocost-ui.jsx";
import { VisorArchivo } from "./visor-archivo.jsx";
import { CarnetVolteo, CURVAS_CUERPO, CURVAS_CARNET, curvasPath, curvasCuerpo, codigoColaborador } from "./carnet-colaborador.jsx";
import { descargarCarnets } from "./carnet-pdf.js";
import { LOGO_EMPRESA } from "./reporte-estilo.js";
import { aplicarCampos, formatoTelefono, CAMPOS_JORNAL_CAMPO } from "./ficha-campo-calc.js";
import { USERS, ROLE_LABEL, USUARIOS_DE_BAJA } from "./users.js";
import { admiteSolicitudes } from "./projects.js";
import { esFeriado, nombreFeriado } from "./holidays.js";
import {
  KEY_JORNALEROS, keyCorteJornal, KEY_RESPONSABLES, proyectosDeResponsable, corteDe, corteAnterior, corteSiguiente, diasDelCorte, diaCorto, fechaCorta, fechaLarga,
  nombreCorte, proyectoVacio, ponerCelda, mezclarProyecto, cambiosEntre, liquidarProyecto, validarJornalero, formatoDni,
  proyectosDeJornal, trabajaEnProyecto, textoProyectos,
  tieneIdentidad, valorHora, num, MAX_HE_DIA, traslapesDelCorte,
} from "./jornales-calc.js";

export const EMPRESA_JORNALES = esSV ? "subterra" : "geotecnica";
const LUGAR = esSV ? "San Salvador" : "Tegucigalpa, M.D.C.";
/** Quién maneja las fichas y ve todos los proyectos (RRHH). */
export const ROLES_RRHH_JORNAL = ["admin", "tesoreria", "asistente_compras"];
/** Quién lleva la asistencia de jornales desde Mi RRHH. */
export const ROLES_CAMPO_JORNAL = ["residente", ...ROLES_RRHH_JORNAL];
const ROLES_SOLO_VER = ["gerencia", "costos"];
/** Llevan SUS proyectos y además VEN (sin tocar ni ver montos) los demás: Óscar Paz (16-dic-2026, Gerson). */
const VEN_LOS_DEMAS = ["oscarpaz"];

const C_ROJO = { color: "#B03024", bg: "rgba(192,57,43,.07)" };
const fmtL = (n) => MONEDA + " " + (Number(n) || 0).toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtL0 = (n) => MONEDA + " " + (Number(n) || 0).toLocaleString("es-HN", { maximumFractionDigits: 0 });
const fmtN = (n) => { const v = Number(n) || 0; return v % 1 ? v.toLocaleString("es-HN", { maximumFractionDigits: 1 }) : String(v); };
const LBL = { fontSize: 11, fontWeight: 700, color: "#6E6862", letterSpacing: ".02em" };
const CTRL = { minHeight: 42, padding: "9px 12px", borderRadius: 12, border: "1px solid rgba(44,42,40,.12)", background: "rgba(255,255,255,.85)", fontSize: 14, fontFamily: "inherit", color: CHARCOAL, width: "100%", boxSizing: "border-box", outline: "none" };
const Ico = ({ d, size = 20, color = "currentColor" }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const I = {
  casco: <><path d="M2.5 17.5h19" /><path d="M4.5 17.5V15a7.5 7.5 0 0115 0v2.5" /><path d="M10 8V5.2h4V8" /><path d="M8.2 9.2l.8 4.3M15.8 9.2l-.8 4.3" /></>,
  contrato: <><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M9.5 13h5M9.5 16.5h5" /></>,
  flecha: <path d="M9 6l6 6-6 6" />,
  id: <><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><circle cx="8.5" cy="11" r="2" /><path d="M5.8 15.6c.5-1.3 1.5-2 2.7-2s2.2.7 2.7 2" /><path d="M14 10h4M14 13h3" /></>,
  camara: <><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.4" /></>,
};
const btn = (label, onClick, { c = CHARCOAL, lleno = false, chico = false, disabled = false, key, title, style } = {}) => <button key={key} type="button" title={title} onClick={onClick} disabled={disabled}
  style={{ minHeight: chico ? 36 : 44, padding: chico ? "7px 13px" : "10px 18px", borderRadius: 12, border: lleno ? "1px solid transparent" : `1px solid ${c === CHARCOAL ? "rgba(44,42,40,.14)" : c + "55"}`, background: lleno ? c : "rgba(255,255,255,.75)", color: lleno ? "#fff" : c, font: `700 ${chico ? 12.5 : 13.5}px/1 var(--sans)`, cursor: disabled ? "default" : "pointer", opacity: disabled ? .5 : 1, whiteSpace: "nowrap", ...style }}>{label}</button>;
const pill = (label, on, onClick, { key } = {}) => <button key={key} type="button" onClick={onClick} aria-pressed={on}
  style={{ padding: "7px 13px", borderRadius: 999, border: on ? "1px solid transparent" : "1px solid rgba(44,42,40,.12)", background: on ? ORANGE_DARK : "rgba(255,255,255,.7)", color: on ? "#fff" : CHARCOAL, font: "700 12.5px/1 var(--sans)", cursor: "pointer", whiteSpace: "nowrap" }}>{label}</button>;
// Proyectos donde puede trabajar un jornal (los activos que admiten solicitudes: el plantel es PLAN-TALLER).
const proyectosJornal = (proyectos) => (proyectos || []).filter(p => p.short && p.active !== false && !p.archived && !p.hidden && !p.deleted && admiteSolicitudes(p.short)).slice().sort((a, b) => String(a.short).localeCompare(String(b.short), "es", { sensitivity: "base", numeric: true }));
const tile = (v, l, c = CHARCOAL) => <div className="gt-vidrio" style={{ padding: "12px 14px", minWidth: 0 }}><div style={{ font: "800 22px/1 var(--display)", color: c, letterSpacing: "-.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{v}</div><div style={{ fontSize: 11.5, color: "#6E6862", marginTop: 5 }}>{l}</div></div>;
// "Ricardo: sáb 31 también en PLAN-TALLER" (traslapes del corte: no pagar doble).
const textoTraslape = (t, nombreDe, sinProyecto) => `${(nombreDe(t.id) || "").split(" ").slice(0, 2).join(" ")}: ${t.tipo === "he" ? "horas extra del " : ""}${diaCorto(t.fecha)} ${+t.fecha.slice(8)} ${sinProyecto ? "también en " + t.proyectos.filter(x => x !== sinProyecto).join(" y ") : "en " + t.proyectos.join(" y ")}`;
const aviso = (txt, c = C_AMARILLO) => <div style={{ background: c.bg, color: c.color, borderRadius: 14, padding: "10px 14px", fontSize: 12.5, lineHeight: 1.45 }}>{txt}</div>;

// ── Fotos (cp-file-<id>): cache en memoria y carga perezosa ──────────────
const cacheFotos = new Map();
const pidiendo = new Map();
const bajarFoto = (fileId) => {
  if (!fileId) return Promise.resolve(null);
  if (cacheFotos.has(fileId)) return Promise.resolve(cacheFotos.get(fileId));
  if (!pidiendo.has(fileId)) pidiendo.set(fileId, store.getCloud(`cp-file-${fileId}`).then(f => { const d = f?.dataUrl || null; cacheFotos.set(fileId, d); return d; }).catch(() => null).finally(() => pidiendo.delete(fileId)));
  return pidiendo.get(fileId);
};
function useFoto(fileId) {
  const [d, setD] = useState(() => cacheFotos.get(fileId) || null);
  useEffect(() => { let vivo = true; if (!fileId) { setD(null); return; } bajarFoto(fileId).then(x => { if (vivo) setD(x); }); return () => { vivo = false; }; }, [fileId]);
  return d;
}
const Avatar = ({ nombre, fileId, size = 40, radius = 12 }) => {
  const foto = useFoto(fileId);
  const ini = String(nombre || "?").split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return <div style={{ width: size, height: size, borderRadius: radius, flexShrink: 0, overflow: "hidden", background: foto ? "#EEE" : "rgba(44,42,40,.07)", display: "flex", alignItems: "center", justifyContent: "center", color: "#6E6862", font: `800 ${Math.round(size * 0.36)}px/1 var(--display)` }}>
    {foto ? <img src={foto} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : ini}
  </div>;
};
const leerDataUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
const cargarImg = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("No se pudo leer la imagen")); im.src = src; });
const aJpeg = (fuente, w, h, MAX, calidad) => { const sc = Math.min(1, MAX / Math.max(w, h)); const c = document.createElement("canvas"); c.width = Math.round(w * sc); c.height = Math.round(h * sc); const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(fuente, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", calidad); };
/** Un PDF escaneado → su primera hoja como imagen (para pegarla en el reporte). */
async function pdfAImagen(file) {
  const pdfjs = await safeDynamicImport(() => import("pdfjs-dist"), "lector de PDF");
  const worker = await safeDynamicImport(() => import("pdfjs-dist/build/pdf.worker.min.mjs?url"), "lector de PDF");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pag = await doc.getPage(1);
  const vp = pag.getViewport({ scale: 2 });
  const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
  await pag.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
  return aJpeg(c, c.width, c.height, 1600, 0.82);
}
/** Sube una foto (o un PDF escaneado, convertido a imagen) a cp-file-<id>. */
async function subirImagen(file, MAX) {
  let dataUrl;
  if (file.type === "application/pdf") dataUrl = await pdfAImagen(file);
  else if (/^image\//.test(file.type)) { const im = await cargarImg(await leerDataUrl(file)); dataUrl = aJpeg(im, im.naturalWidth, im.naturalHeight, MAX, 0.82); }
  else throw new Error("Solo fotos o PDF.");
  const fileId = uid();
  const rec = { name: (file.name || "foto").replace(/\.pdf$/i, ".jpg"), type: "image/jpeg", size: dataUrl.length, dataUrl };
  if (!(await store.set(`cp-file-${fileId}`, rec))) throw new Error("No se pudo subir a la nube. Revisá la señal y probá otra vez.");
  cacheFotos.set(fileId, dataUrl);
  return { fileId, name: rec.name, size: rec.size };
}

// ── Fichas: hook compartido (lee y guarda hr-jornaleros SOLO con getCloud) ──
export function useJornaleros() {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  const cargar = useCallback(async () => {
    try { const c = await store.getCloud(KEY_JORNALEROS); setLista(Array.isArray(c) ? c : []); setError(""); }
    catch (e) { setError("No se pudo leer la lista de jornales de la nube. Revisá la conexión y tocá ↻."); setLista(l => l || []); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  const guardar = useCallback(async (rec) => {
    let nube;
    try { nube = await store.getCloud(KEY_JORNALEROS); } catch { alert("No hay conexión con la nube: no se guardó. Probá otra vez."); return false; }
    const arr = Array.isArray(nube) ? nube : [];
    const next = arr.some(x => x.id === rec.id) ? arr.map(x => x.id === rec.id ? rec : x) : [...arr, rec];
    if (!(await store.set(KEY_JORNALEROS, next))) { alert("No se pudo guardar en la nube. Probá otra vez."); return false; }
    try {
      const v = await store.getCloud(KEY_JORNALEROS);
      if (!Array.isArray(v) || !v.some(x => x.id === rec.id && x.updatedAt === rec.updatedAt)) { alert("Se guardó, pero no pude confirmarlo en la nube. Tocá ↻ para revisar."); setLista(Array.isArray(v) ? v : next); return false; }
      setLista(v);
    } catch { setLista(next); }
    return true;
  }, []);
  // Guarda SOLO los campos que se completan en campo, sobre la ficha fresca.
  const guardarCampos = useCallback(async (id, campos, por) => {
    try {
      const next = aplicarCampos(await store.getCloud(KEY_JORNALEROS), id, campos, CAMPOS_JORNAL_CAMPO);
      if (!next) { alert("No encontré esa ficha en la nube: no se guardó. Tocá ↻."); return false; }
      const at = new Date().toISOString();
      const conFirma = next.map(x => x.id === id ? { ...x, updatedAt: at, updatedBy: por } : x);
      if (!(await store.set(KEY_JORNALEROS, conFirma))) { alert("No se pudo guardar en la nube. Probá otra vez."); return false; }
      setLista(conFirma);
      return true;
    } catch { alert("No hay señal: no se guardó. Probá otra vez."); return false; }
  }, []);
  return { lista, error, cargar, guardar, guardarCampos };
}

// ── Responsables por proyecto (quién lleva la asistencia de sus jornales) ──
export function useResponsables() {
  const [resp, setResp] = useState(null);
  const cargar = useCallback(async () => { try { const c = await store.getCloud(KEY_RESPONSABLES); setResp(c && typeof c === "object" ? c : {}); } catch { setResp(r => r || {}); } }, []);
  useEffect(() => { cargar(); }, [cargar]);
  const guardar = useCallback(async (short, usernames) => {
    let nube;
    try { nube = await store.getCloud(KEY_RESPONSABLES); } catch { alert("No hay conexión con la nube: no se guardó."); return false; }
    const next = { ...(nube && typeof nube === "object" ? nube : {}) };
    if (usernames.length) next[short] = usernames; else delete next[short];
    if (!(await store.set(KEY_RESPONSABLES, next))) { alert("No se pudo guardar en la nube."); return false; }
    try { const v = await store.getCloud(KEY_RESPONSABLES); setResp(v || next); if (JSON.stringify(v?.[short] || []) !== JSON.stringify(usernames)) { alert("Se guardó, pero no pude confirmarlo. Tocá ↻."); return false; } } catch { setResp(next); }
    return true;
  }, []);
  return { resp, cargar, guardar };
}
/** Usuarios que pueden ser responsables: los fijos + los accesos creados en GeoTeam. */
function useUsuarios() {
  const [extra, setExtra] = useState([]);
  useEffect(() => { let vivo = true; store.getCloud("gt-usuarios").then(c => { if (vivo) setExtra(Array.isArray(c) ? c.filter(u => u.activo !== false) : []); }).catch(() => {}); return () => { vivo = false; }; }, []);
  return useMemo(() => {
    const m = new Map();
    [...USERS, ...extra].forEach(u => { if (!u?.username || u.role === "marcaje" || (USUARIOS_DE_BAJA || []).includes?.(u.username) || m.has(u.username)) return; m.set(u.username, { username: u.username, label: u.label || u.username, role: u.role }); });
    return [...m.values()];
  }, [extra]);
}
const ORDEN_ROL = { residente: 0, logistica: 1, coordinador: 2 };
function ResponsablesModal({ short, nombre, actuales, usuarios, onGuardar, onClose }) {
  const [sel, setSel] = useState(actuales || []);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const qq = q.trim().toLowerCase();
  const lista = usuarios.filter(u => !qq || `${u.label} ${u.username}`.toLowerCase().includes(qq)).sort((a, b) => (ORDEN_ROL[a.role] ?? 9) - (ORDEN_ROL[b.role] ?? 9) || a.label.localeCompare(b.label, "es"));
  return <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
    <div style={{ fontSize: 12.5, color: "#6E6862" }}>Quién lleva la asistencia de los jornales de <b>{nombre}</b>. Puede ser más de uno (ej. el residente y quien lo cubre).</div>
    <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar persona" style={CTRL} />
    <div style={{ maxHeight: 360, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
      {lista.map(u => { const on = sel.includes(u.username); return <button key={u.username} type="button" onClick={() => setSel(s => on ? s.filter(x => x !== u.username) : [...s, u.username])}
        style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", padding: "8px 10px", borderRadius: 12, border: on ? `1.5px solid ${ORANGE}` : "1px solid rgba(44,42,40,.08)", background: on ? "rgba(232,118,45,.07)" : "rgba(255,255,255,.8)", cursor: "pointer", fontFamily: "inherit", minHeight: 46 }}>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 700, fontSize: 13.5, color: CHARCOAL }}>{u.label}</div><div style={{ fontSize: 11.5, color: "#6E6862" }}>{ROLE_LABEL[u.role] || u.role}</div></div>
        <span style={{ width: 22, height: 22, borderRadius: 7, border: on ? "none" : "1.5px solid rgba(44,42,40,.2)", background: on ? ORANGE : "transparent", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13 }}>{on ? "✓" : ""}</span>
      </button>; })}
    </div>
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>{btn("Cancelar", onClose, { disabled: saving })}{btn(saving ? "Guardando…" : "Guardar", async () => { setSaving(true); try { if (await onGuardar(short, sel)) onClose(); } finally { setSaving(false); } }, { c: ORANGE_DARK, lleno: true, disabled: saving })}</div>
  </div>;
}

// ── Ficha del jornal: formulario ─────────────────────────────────────────
// Gira una foto ya subida 90° (izquierda -90 · derecha 90) y la vuelve a guardar en
// el MISMO cp-file-<id>: la ficha no cambia y el PDF de la solicitud sale derecho
// (14-nov-2026, Gerson: "aseguremos siempre que la identidad venga recta").
async function girarFoto(fileId, dataUrl, grados) {
  const im = await cargarImg(dataUrl);
  const c = document.createElement("canvas"); c.width = im.naturalHeight; c.height = im.naturalWidth;
  const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(c.width / 2, c.height / 2); ctx.rotate(grados * Math.PI / 180); ctx.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight / 2);
  const nuevo = c.toDataURL("image/jpeg", 0.85);
  const prev = await store.getCloud(`cp-file-${fileId}`).catch(() => null);
  if (!(await store.set(`cp-file-${fileId}`, { ...(prev || { name: "identidad.jpg", type: "image/jpeg" }), type: "image/jpeg", size: nuevo.length, dataUrl: nuevo }))) throw new Error("No se pudo guardar la foto girada. Revisá la señal y probá otra vez.");
  cacheFotos.set(fileId, nuevo);
  return nuevo;
}
export function CampoFoto({ titulo, sub, valor, onCambio, MAX, accept = "image/*", capture, alto = 110, girable = false }) {
  const [subiendo, setSubiendo] = useState(false);
  const [girada, setGirada] = useState(null);       // la foto ya girada (mientras el cache se pone al día)
  const [deLado, setDeLado] = useState(false);
  const fotoNube = useFoto(valor?.fileId);
  const foto = girada && valor?.fileId && girada.id === valor.fileId ? girada.d : fotoNube;
  const ref = useRef(null);
  const girar = async (g) => {
    if (!foto || !valor?.fileId) return;
    setSubiendo(true);
    try { const d = await girarFoto(valor.fileId, foto, g); setGirada({ id: valor.fileId, d }); } catch (err) { alert(err?.message || String(err)); } finally { setSubiendo(false); }
  };
  const btnGiro = { border: "1px solid rgba(44,42,40,.14)", background: "rgba(255,255,255,.85)", borderRadius: 999, minWidth: 30, height: 28, cursor: "pointer", color: CHARCOAL, font: "700 14px/1 var(--sans)", padding: "0 9px" };
  return <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>
    <span style={LBL}>{titulo}</span>
    <button type="button" onClick={() => ref.current?.click()} disabled={subiendo}
      style={{ height: alto, borderRadius: 14, border: foto ? (girable && deLado ? "1.5px solid #E8A33D" : "1px solid rgba(44,42,40,.1)") : "1.5px dashed rgba(44,42,40,.22)", background: foto ? "#F4F2EF" : "rgba(255,255,255,.6)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", padding: 0, color: "#8A847D", fontFamily: "inherit" }}>
      {subiendo ? <span style={{ fontSize: 12.5 }}>{foto ? "Guardando…" : "Subiendo…"}</span> : foto ? <img src={foto} alt="" onLoad={(e) => setDeLado(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth * 1.08)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }} />
        : <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, fontSize: 12 }}><Ico d={I.camara} size={22} />{sub}</span>}
    </button>
    {foto && !subiendo && <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <button type="button" onClick={() => ref.current?.click()} style={{ border: "none", background: "none", color: ORANGE_DARK, font: "700 12px/1 var(--sans)", cursor: "pointer", padding: 2 }}>Cambiar</button>
      {girable && <><span style={{ flex: 1 }} />
        <button type="button" title="Girar a la izquierda" aria-label="Girar a la izquierda" onClick={() => girar(-90)} style={btnGiro}>⟲</button>
        <button type="button" title="Girar a la derecha" aria-label="Girar a la derecha" onClick={() => girar(90)} style={btnGiro}>⟳</button></>}
    </div>}
    {girable && foto && deLado && !subiendo && <span style={{ fontSize: 11.5, color: "#7A5230", fontWeight: 600, lineHeight: 1.3 }}>Parece que está de lado: girala con ⟲ ⟳ para que se lea derecha.</span>}
    <input ref={ref} type="file" accept={accept} capture={capture} style={{ display: "none" }} onChange={async (e) => {
      const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
      setSubiendo(true);
      try { setGirada(null); onCambio(await subirImagen(f, MAX)); } catch (err) { alert(err?.message || String(err)); } finally { setSubiendo(false); }
    }} />
  </div>;
}

export function JornalFormImpl({ inicial, todos, puedeTarifa, user, onGuardar, onClose, proyectos = [], proyectoDefault = "" }) {
  const nuevo = !inicial;
  const sugerida = useMemo(() => { const c = {}; (todos || []).forEach(j => { if (j.salarioDia) c[j.salarioDia] = (c[j.salarioDia] || 0) + 1; }); return Number(Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]) || ""; }, [todos]);
  const [f, setF] = useState(() => inicial ? { ...inicial, proyectos: proyectosDeJornal(inicial) } : { fullName: "", dni: "", phone: "", position: "Ayudante", salarioDia: sugerida, notas: "", status: "active", proyectos: proyectoDefault ? [proyectoDefault] : [] });
  const proys = f.proyectos || [];
  const ponProys = (l) => setF(p => ({ ...p, proyectos: l, proyecto: l[0] || "" }));
  const opcionesProy = proyectosJornal(proyectos);
  const [saving, setSaving] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const tarifaBloqueada = !nuevo && !puedeTarifa;
  const isMobile = useIsMobile();
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "120px minmax(0,1fr)", gap: 14 }}>
      <CampoFoto titulo="Foto" sub="Tomar foto" valor={f.photo} onCambio={(v) => u("photo", v)} MAX={600} capture="user" alto={isMobile ? 120 : 140} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 10, alignContent: "start" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 5, gridColumn: "1 / -1" }}><span style={LBL}>Nombre completo *</span><input value={f.fullName} onChange={e => u("fullName", e.target.value)} placeholder="Como aparece en la identidad" style={CTRL} /></label>
        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Identidad *</span><input value={f.dni} inputMode="numeric" onChange={e => u("dni", formatoDni(e.target.value))} placeholder="0801-1990-12345" style={{ ...CTRL, fontFamily: "var(--mono)" }} /></label>
        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Teléfono</span><input value={f.phone || ""} inputMode="tel" onChange={e => u("phone", e.target.value)} placeholder="9999-9999" style={CTRL} /></label>
        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Cargo</span><input value={f.position || ""} onChange={e => u("position", e.target.value)} list="jornal-cargos" style={CTRL} />
          <datalist id="jornal-cargos">{["Ayudante", "Ayudante de concreto", "Albañil", "Armador", "Carpintero", "Soldador", "Operador", "Vigilante"].map(x => <option key={x} value={x} />)}</datalist></label>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, gridColumn: "1 / -1" }}><span style={LBL}>{proys.length > 1 ? "Proyectos donde trabaja" : "Proyecto donde trabaja"}</span>
          {proys.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {proys.map(s => <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 8px 6px 12px", borderRadius: 999, background: "rgba(232,118,45,.10)", color: "#A94E16", font: "700 12.5px/1.2 var(--sans)" }}>{s}
              <button type="button" aria-label={`Quitar ${s}`} onClick={() => ponProys(proys.filter(x => x !== s))} style={{ width: 22, height: 22, borderRadius: 999, border: "none", background: "rgba(169,78,22,.14)", color: "#A94E16", cursor: "pointer", font: "700 12px/1 var(--sans)" }}>✕</button></span>)}
          </div>}
          <select value="" onChange={e => { const v = e.target.value; if (v && !proys.includes(v)) ponProys([...proys, v]); }} style={CTRL}>
            <option value="">{proys.length ? "+ Agregar otro proyecto…" : "Sin proyecto · elegí uno"}</option>
            {opcionesProy.filter(p => !proys.includes(p.short)).map(p => <option key={p.short} value={p.short}>{p.short}{p.name && p.name !== p.short ? ` · ${p.name}` : ""}</option>)}
          </select>
          <span style={{ fontSize: 11.5, color: "#8A847D" }}>{proys.length > 1 ? "Sale en la asistencia de los dos proyectos. Si en un mismo día lo marcan en ambos, el sistema avisa que se pagaría doble." : "Sale en la asistencia de ese proyecto. Si en el corte trabajó en dos, agregale el otro."}</span></div>
        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Pago por día ({MONEDA}) *</span><input value={f.salarioDia} inputMode="decimal" disabled={tarifaBloqueada} onChange={e => u("salarioDia", e.target.value.replace(/[^\d.]/g, ""))} style={{ ...CTRL, fontFamily: "var(--mono)", opacity: tarifaBloqueada ? .6 : 1 }} />
          <span style={{ fontSize: 11.5, color: "#8A847D" }}>{num(f.salarioDia) > 0 ? `Hora extra: ${fmtL(valorHora(f.salarioDia))} (el día ÷ 8)` : "La hora extra sale del día ÷ 8"}{tarifaBloqueada ? " · lo cambia RRHH" : ""}</span></label>
      </div>
    </div>
    <div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}><span style={{ font: "800 14px/1.2 var(--display)", color: CHARCOAL }}>Identidad escaneada</span><span style={{ fontSize: 12, color: "#8A847D" }}>va en cada solicitud de pago · foto o PDF</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <CampoFoto titulo="Frente *" sub="Foto o PDF" valor={f.dniFrente} onCambio={(v) => u("dniFrente", v)} MAX={1400} accept="image/*,application/pdf" capture="environment" girable />
        <CampoFoto titulo="Reverso" sub="Foto o PDF" valor={f.dniReverso} onCambio={(v) => u("dniReverso", v)} MAX={1400} accept="image/*,application/pdf" capture="environment" girable />
      </div>
    </div>
    <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Notas</span><textarea value={f.notas || ""} onChange={e => u("notas", e.target.value)} rows={2} style={{ ...CTRL, resize: "vertical" }} /></label>
    {!nuevo && <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}><span style={LBL}>Estado</span>{pill("Activo", f.status !== "inactive", () => u("status", "active"))}{pill("Ya no trabaja con nosotros", f.status === "inactive", () => u("status", "inactive"))}</div>}
    {!tieneIdentidad(f) && aviso("Sin la identidad escaneada se puede guardar, pero la solicitud de pago va a salir con «Falta escanear».")}
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
      {btn("Cancelar", onClose, { disabled: saving })}
      {btn(saving ? "Guardando…" : nuevo ? "Crear jornal" : "Guardar", async () => {
        const rec = { ...f, fullName: String(f.fullName || "").trim().replace(/\s+/g, " "), salarioDia: num(f.salarioDia), proyectos: proys, proyecto: proys[0] || "" };
        const err = validarJornalero(rec, todos); if (err) return alert(err);
        setSaving(true);
        try {
          const at = new Date().toISOString();
          const ok = await onGuardar({ ...rec, id: rec.id || uid(), company: rec.company || EMPRESA_JORNALES, status: rec.status || "active", updatedAt: at, updatedBy: user.nombre, ...(nuevo ? { createdAt: at, createdBy: user.nombre } : {}) });
          if (ok) onClose();
        } finally { setSaving(false); }
      }, { c: ORANGE_DARK, lleno: true, disabled: saving })}
    </div>
  </div>;
}

// Jorge en los proyectos: foto, identidad y teléfono. Sin pago ni proyecto.
function JornalCampoImpl({ j, todos, onGuardar, onClose }) {
  const isMobile = useIsMobile();
  const [f, setF] = useState(() => ({ photo: j.photo, dni: j.dni || "", phone: j.phone || "", dniFrente: j.dniFrente, dniReverso: j.dniReverso }));
  const [saving, setSaving] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const guardar = async () => {
    const campos = Object.fromEntries(CAMPOS_JORNAL_CAMPO.filter(k => JSON.stringify(f[k] || "") !== JSON.stringify(j[k] || "")).map(k => [k, f[k]]));
    if (!Object.keys(campos).length) return onClose();
    if ("dni" in campos) { const err = validarJornalero({ ...j, dni: f.dni }, todos); if (err) return alert(err); }
    if (campos.phone && campos.phone.replace(/\D/g, "").length < 8) return alert("El teléfono lleva al menos 8 dígitos.");
    setSaving(true);
    try { if (await onGuardar(j.id, campos)) onClose(); } finally { setSaving(false); }
  };
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ display: "grid", gridTemplateColumns: "120px minmax(0,1fr)", gap: 16, alignItems: "center" }}>
      <CampoFoto titulo="Foto" sub="Tomar o subir" valor={f.photo} onCambio={(v) => u("photo", v)} MAX={600} alto={130} />
      <div style={{ minWidth: 0 }}>
        <div style={{ font: "800 18px/1.25 var(--display)", color: CHARCOAL }}>{j.fullName}</div>
        <div style={{ fontSize: 13, color: "#6E6862", marginTop: 4 }}>{j.position || "Jornal"}</div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#A94E16", marginTop: 4 }}>{textoProyectos(j) || "Sin proyecto"}</div>
      </div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1fr)", gap: 10 }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Identidad</span><input value={f.dni} inputMode="numeric" onChange={e => u("dni", formatoDni(e.target.value))} placeholder="0801-1990-12345" style={{ ...CTRL, fontFamily: "var(--mono)" }} /></label>
      <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Teléfono</span><input value={f.phone} inputMode="tel" onChange={e => u("phone", formatoTelefono(e.target.value))} placeholder="9999-9999" style={CTRL} /></label>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 10 }}>
      <CampoFoto titulo="Identidad · frente" sub="Foto o PDF" valor={f.dniFrente} onCambio={(v) => u("dniFrente", v)} MAX={1400} accept="image/*,application/pdf" girable />
      <CampoFoto titulo="Identidad · reverso" sub="Foto o PDF" valor={f.dniReverso} onCambio={(v) => u("dniReverso", v)} MAX={1400} accept="image/*,application/pdf" girable />
    </div>
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>{btn("Cancelar", onClose, { disabled: saving })}{btn(saving ? "Guardando…" : "Guardar", guardar, { c: ORANGE_DARK, lleno: true, disabled: saving })}</div>
  </div>;
}

// ── Carnet del jornal (18-dic-2026, Gerson: "el mismo efecto y la misma ficha
// que los empleados"): mismo frente que el carnet de Empleados (franja carbón
// con curvas, foto, nombre, cargo, código abajo) y al tocarlo vuela al centro
// y se VOLTEA (`CarnetVolteo`) mostrando la ficha en el dorso.
// En el carnet NO dice "Jornal" (Gerson, 18-dic-2026: "que no se vea tan feo").
const ETIQUETA_CARNET = "Personal por día";
// Carnet para imprimir (CR80, mismo diseño que el de los empleados).
export const bajarCarnetsJornales = async (lista, titulo) => {
  const personas = [];
  for (const j of lista) {
    const foto = j.photo?.fileId ? await bajarFoto(j.photo.fileId).catch(() => null) : null;
    personas.push({
      nombre: j.fullName, cargo: j.position || "Ayudante", codigo: codigoColaborador(j.fullName, j.dni),
      docLabel: esSV ? "DUI" : "DNI", doc: formatoDni(j.dni) || j.dni,
      etiqueta3: "Empresa", valor3: EMPRESA_JORNALES === "subterra" ? "Subterra" : "Geotecnica", etiqueta4: "Modalidad", valor4: ETIQUETA_CARNET,
      foto, logo: `${import.meta.env.BASE_URL}${LOGO_EMPRESA[EMPRESA_JORNALES] || LOGO_EMPRESA.geotecnica}`, empresa: EMPRESA_JORNALES === "subterra" ? "Subterra" : "Geotecnica",
    });
  }
  return descargarCarnets(personas, { curvasBanda: curvasPath, curvasCuerpo, titulo });
};
const iniciales = (n) => String(n || "?").split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const FotoCarnet = ({ nombre, foto, size, radius, style }) => <div style={{ width: size, height: size, borderRadius: radius, flexShrink: 0, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: foto ? "#F1F5F9" : "#E9E5E0", color: "#6E6862", font: `800 ${Math.round(size * 0.34)}px/1 var(--display)`, ...(style || {}) }}>
  {foto ? <img src={foto} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : iniciales(nombre)}
</div>;
function CarnetJornalFrente({ j, foto, grande = false }) {
  const activo = j.status !== "inactive";
  const s = grande ? 1.45 : 1;
  const proy = textoProyectos(j);
  return <div style={{ display: "flex", flexDirection: "column", height: "100%", borderRadius: "inherit", overflow: "hidden", position: "relative" }}>
    {CURVAS_CUERPO}
    <div style={{ position: "relative", height: 62 * s, flexShrink: 0, background: "linear-gradient(135deg,#2C2A28 0%,#3A3633 100%)", padding: `${10 * s}px ${14 * s}px`, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
      {CURVAS_CARNET}
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 7 * s }}>
        <svg width={18 * s} height={18 * s} viewBox="0 0 56 56" aria-hidden><rect width="56" height="56" rx="14" fill="#E8762D" /><path d="M10 34c6-8 12-8 18-3s12 5 18-3" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" /></svg>
        <span style={{ font: `700 ${9 * s}px/1 var(--mono)`, letterSpacing: ".16em", color: "rgba(255,255,255,.85)", textTransform: "uppercase" }}>{EMPRESA_JORNALES === "subterra" ? "Subterra" : "Geotecnica"}</span>
      </div>
      <span style={{ position: "relative", font: `700 ${9.5 * s}px/1 var(--sans)`, padding: `${4 * s}px ${8 * s}px`, borderRadius: 999, background: "rgba(255,255,255,.14)", color: "#fff" }}>{ETIQUETA_CARNET}</span>
    </div>
    <div style={{ display: "flex", justifyContent: "center", marginTop: -34 * s, position: "relative" }}>
      <div style={{ padding: 3 * s, borderRadius: 22 * s, background: "rgba(255,255,255,.95)", boxShadow: "0 6px 18px rgba(44,42,40,.18)" }}>
        <FotoCarnet nombre={j.fullName} foto={foto} size={84 * s} radius={19 * s} />
      </div>
    </div>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: `${10 * s}px ${14 * s}px ${12 * s}px`, gap: 3 * s, position: "relative" }}>
      <div style={{ font: `800 ${14.5 * s}px/1.22 var(--display)`, color: CHARCOAL, letterSpacing: "-.01em", wordBreak: "break-word" }}>{j.fullName || "—"}</div>
      <div style={{ font: `500 ${12 * s}px/1.3 var(--sans)`, color: "#6E6862" }}>{j.position || "Ayudante"}</div>
      <div style={{ flex: 1 }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", marginTop: 10 * s, paddingTop: 9 * s, borderTop: "1px solid rgba(44,42,40,.07)", gap: 6 }}>
        <span style={{ font: `700 ${10.5 * s}px/1 var(--mono)`, color: tieneIdentidad(j) ? "var(--naranja-texto-chico, #A94E16)" : "#B03024", letterSpacing: ".02em", whiteSpace: "nowrap" }}>{tieneIdentidad(j) ? (formatoDni(j.dni) || j.dni) : "Falta ID"}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, font: `600 ${11 * s}px/1.2 var(--sans)`, color: "#6E6862", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", flexShrink: 0, background: activo ? "#3E8E5A" : "#B8B1A8" }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{activo ? (proy || "Sin proyecto") : "Ya no trabaja"}</span>
        </span>
      </div>
    </div>
  </div>;
}
function TarjetaJornal({ j, onAbrir, i, oculto }) {
  const foto = useFoto(j.photo?.fileId);
  const abrir = (ev) => { const r = ev.currentTarget.getBoundingClientRect(); onAbrir({ left: r.left, top: r.top, width: r.width, height: r.height }); };
  return <div role="button" tabIndex={0} className="gt-vidrio gt-vidrio-hover gt-sube" aria-label={`Ver la ficha de ${j.fullName}`}
    onClick={abrir} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); abrir(ev); } }}
    style={{ height: 268, borderRadius: 22, cursor: "pointer", overflow: "hidden", opacity: j.status === "inactive" ? .62 : 1, visibility: oculto ? "hidden" : "visible", animationDelay: `${Math.min(i, 12) * 25}ms` }}>
    <CarnetJornalFrente j={j} foto={foto} />
  </div>;
}
function CarnetJornalVolteo({ j, origen, onCerrado, puedeEditar, verPago, onEditar }) {
  const foto = useFoto(j.photo?.fileId), frente = useFoto(j.dniFrente?.fileId), reverso = useFoto(j.dniReverso?.fileId);
  const [visor, setVisor] = useState(null);
  const [bajando, setBajando] = useState(false);
  const fila = (l, v) => v ? <div key={l} style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "8px 0", borderBottom: "1px solid rgba(44,42,40,.06)" }}>
    <span style={{ font: "500 12.5px/1.3 var(--sans)", color: "#6E6862", flexShrink: 0 }}>{l}</span>
    <span style={{ font: "600 13px/1.3 var(--sans)", color: CHARCOAL, textAlign: "right", minWidth: 0, wordBreak: "break-word" }}>{v}</span>
  </div> : null;
  const bloque = (t, filas) => (Array.isArray(filas) ? filas.some(Boolean) : !!filas) && <div style={{ marginTop: 16 }}>
    <div className="gt-label" style={{ color: ORANGE_DARK, fontSize: 9, marginBottom: 4 }}>{t}</div>
    {filas}
  </div>;
  const marco = (img, t) => <button type="button" onClick={() => img && setVisor({ name: `${t} ${j.fullName}.jpg`, type: "image/jpeg", dataUrl: img })} style={{ height: 104, borderRadius: 12, background: "#F4F2EF", border: "1px solid rgba(44,42,40,.07)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", cursor: img ? "zoom-in" : "default", padding: 0 }}>
    {img ? <img src={img} alt={t} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /> : <span style={{ fontSize: 12, color: t === "Frente" ? "#B03024" : "#A39C92", fontWeight: 700 }}>{t === "Frente" ? "Falta escanear" : "Sin reverso"}</span>}
  </button>;
  return <>
    <CarnetVolteo origen={origen} onCerrado={onCerrado}
      frente={<CarnetJornalFrente j={j} foto={foto} grande />}
      dorso={(cerrar) => <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <div style={{ position: "relative", flexShrink: 0, background: "linear-gradient(135deg,#2C2A28 0%,#3A3633 100%)", padding: "16px 18px", display: "flex", alignItems: "center", gap: 12 }}>
          {CURVAS_CARNET}
          <FotoCarnet nombre={j.fullName} foto={foto} size={52} radius={14} style={{ position: "relative", border: "2px solid rgba(255,255,255,.9)" }} />
          <div style={{ position: "relative", minWidth: 0, flex: 1 }}>
            <div style={{ font: "800 16px/1.2 var(--display)", color: "#fff" }}>{j.fullName}</div>
            <div style={{ font: "500 12px/1.3 var(--sans)", color: "rgba(255,255,255,.7)", marginTop: 3 }}>{j.position || "Jornal"} · <span style={{ fontFamily: "var(--mono)", color: "#F2B48A" }}>{codigoColaborador(j.fullName, j.dni) || ETIQUETA_CARNET}</span></div>
          </div>
          <button onClick={cerrar} aria-label="Cerrar" style={{ position: "relative", width: 34, height: 34, borderRadius: "50%", border: "none", background: "rgba(255,255,255,.14)", color: "#fff", fontSize: 16, cursor: "pointer", flexShrink: 0 }}>✕</button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "4px 20px 16px" }}>
          {bloque("Trabajo", [
            fila("Empresa", EMPRESA_JORNALES === "subterra" ? "Subterra" : "Geotecnica"),
            fila("Modalidad", "Personal por día · sin contrato"),
            fila(proyectosDeJornal(j).length > 1 ? "Proyectos" : "Proyecto", textoProyectos(j) || "Sin proyecto"),
            fila("Estado", j.status === "inactive" ? `Ya no trabaja${j.fechaSalida ? ` · último día ${fechaCorta(j.fechaSalida)}` : ""}` : "Activo"),
            fila("Motivo de salida", j.status === "inactive" ? j.motivoSalida : null),
            fila("Registrado", j.createdAt ? `${fechaCorta(j.createdAt.slice(0, 10))}${j.createdBy ? ` · ${j.createdBy}` : ""}` : null),
          ])}
          {bloque("Identidad", [fila(esSV ? "DUI" : "Identidad", formatoDni(j.dni) || j.dni), fila("Identidad escaneada", tieneIdentidad(j) ? "Sí" : "Falta escanear")])}
          {bloque("Contacto", [fila("Teléfono", j.phone)])}
          {verPago && bloque("Pago", [fila("Pago por día", fmtL(j.salarioDia)), fila("Hora extra", `${fmtL(valorHora(j.salarioDia))} (el día ÷ 8)`)])}
          {bloque("Notas", j.notas ? <div style={{ fontSize: 13, color: CHARCOAL, lineHeight: 1.45, padding: "6px 0" }}>{j.notas}</div> : null)}
          <div style={{ marginTop: 16 }}>
            <div className="gt-label" style={{ color: ORANGE_DARK, fontSize: 9, marginBottom: 8 }}>Identidad escaneada</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>{marco(frente, "Frente")}{marco(reverso, "Reverso")}</div>
          </div>
        </div>
        <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", borderTop: "1px solid rgba(44,42,40,.07)", background: "rgba(249,249,248,.9)" }}>
          <button className="gt-btn" disabled={bajando} onClick={async () => { setBajando(true); try { await bajarCarnetsJornales([j]); } catch (e) { alert("No se pudo armar el carnet: " + (e?.message || e)); } finally { setBajando(false); } }} style={{ minHeight: 40, padding: "10px 16px", fontSize: 13.5 }}>{bajando ? "Armando…" : "Descargar carnet"}</button>
          {puedeEditar && <button className="gt-btn gt-btn-primario" onClick={() => { onEditar(); }} style={{ marginLeft: "auto", minHeight: 40, padding: "10px 20px", fontSize: 13.5 }}>Editar ficha</button>}
        </div>
      </div>} />
    {visor && <VisorArchivo archivo={visor} onClose={() => setVisor(null)} />}
  </>;
}

// verPago = false (16-dic-2026, Gerson): Jorge ve las fichas SIN cuánto ganan.
export function FichasJornales({ q = "", rol, user, proyectos = [], verPago = true, soloCampo = false }) {
  const isMobile = useIsMobile();
  const { lista, error, cargar, guardar, guardarCampos } = useJornaleros();
  const [filtro, setFiltro] = useState("activos");
  const [modal, setModal] = useState(null); // {t:"ver"|"editar"|"nuevo", j}
  const [bajandoTodos, setBajandoTodos] = useState(false);
  const puedeEditar = ROLES_RRHH_JORNAL.includes(rol);
  if (!lista) return <div className="gt-vidrio" style={{ padding: 30, textAlign: "center", fontSize: 13, color: "#6E6862" }}>Cargando jornales…</div>;
  const qq = q.trim().toLowerCase();
  const base = lista.filter(j => !qq || [j.fullName, j.dni, j.position, j.phone, textoProyectos(j)].filter(Boolean).join(" ").toLowerCase().includes(qq));
  const activos = base.filter(j => j.status !== "inactive");
  const sinId = activos.filter(j => !tieneIdentidad(j));
  const vista = (filtro === "activos" ? activos : filtro === "sinid" ? sinId : base.filter(j => j.status === "inactive")).slice().sort((a, b) => String(a.fullName).localeCompare(String(b.fullName), "es"));
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {error && aviso(error, C_ROJO)}
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      {pill(`Activos ${activos.length}`, filtro === "activos", () => setFiltro("activos"))}
      {(sinId.length > 0 || filtro === "sinid") && pill(`Falta identidad ${sinId.length}`, filtro === "sinid", () => setFiltro("sinid"))}
      {pill(`Ya no trabajan ${base.length - activos.length}`, filtro === "inactivos", () => setFiltro("inactivos"))}
      <span style={{ fontSize: 12.5, color: "#8A847D" }}>Personal por día · sin contrato · lo paga {EMPRESA_JORNALES === "subterra" ? "Subterra" : "Geotecnica"}</span>
      <div style={{ flex: 1 }} />
      <span role="button" title="Volver a leer de la nube" aria-label="Actualizar" className="gt-circulo" onClick={cargar} style={{ width: 38, height: 38, fontSize: 15 }}>↻</span>
      {vista.length > 0 && btn(bajandoTodos ? "Armando…" : `Carnets (${vista.length})`, async () => { if (bajandoTodos) return; if (vista.length > 1 && !confirm(`¿Bajar ${vista.length} carnets en un PDF (uno por hoja)?`)) return; setBajandoTodos(true); try { await bajarCarnetsJornales(vista, "Personal_por_dia"); } catch (e) { alert("No se pudo armar el carnet: " + (e?.message || e)); } finally { setBajandoTodos(false); } }, { chico: true, disabled: bajandoTodos })}
      {puedeEditar && btn("+ Nuevo jornal", () => setModal({ t: "nuevo" }), { c: ORANGE_DARK, lleno: true, chico: true })}
    </div>
    {vista.length === 0 ? <div className="gt-vidrio" style={{ padding: 36, textAlign: "center", fontSize: 13.5, color: "#6E6862" }}>{lista.length === 0 ? "Todavía no hay jornales registrados. Los ingenieros también los pueden agregar desde Mi RRHH → Asistencia de campo." : "Nadie coincide."}</div>
      : <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? 158 : 210}px, 1fr))`, gap: isMobile ? 10 : 16 }}>{vista.map((j, i) => <TarjetaJornal key={j.id} j={j} i={i} oculto={modal?.t === "ver" && modal.j.id === j.id} onAbrir={(rect) => setModal({ t: "ver", j, rect })} />)}</div>}
    {modal?.t === "ver" && <CarnetJornalVolteo j={lista.find(x => x.id === modal.j.id) || modal.j} origen={modal.rect} verPago={verPago} puedeEditar={puedeEditar || soloCampo}
      onCerrado={() => setModal(m => m?.t === "ver" ? null : m)} onEditar={() => setModal({ t: soloCampo ? "campo" : "editar", j: lista.find(x => x.id === modal.j.id) || modal.j })} />}
    {modal?.t === "campo" && <Modal title="Foto y datos del jornal" onClose={() => setModal(null)} fondoCierra={false}>
      <JornalCampoImpl j={modal.j} todos={lista} onGuardar={(id, c) => guardarCampos(id, c, user.nombre)} onClose={() => setModal(null)} /></Modal>}
    {(modal?.t === "editar" || modal?.t === "nuevo") && <Modal title={modal.t === "nuevo" ? "Nuevo jornal" : "Editar jornal"} wide onClose={() => setModal(null)} fondoCierra={false}>
      <JornalFormImpl inicial={modal.j || null} todos={lista} puedeTarifa={puedeEditar} user={user} proyectos={proyectos} onGuardar={guardar} onClose={() => setModal(null)} /></Modal>}
  </div>;
}

// ── Mi RRHH → Asistencia de campo ───────────────────────────────────────
export function AsistenciaCampo({ user, rol, proyectos, onVolver }) {
  const [sub, setSub] = useState("");
  const isMobile = useIsMobile();
  if (sub === "jornales") return <AsistenciaJornales user={user} rol={rol} proyectos={proyectos} onVolver={() => setSub("")} />;
  const caja = (ico, titulo, texto, onClick, apagada) => <div className={`gt-vidrio ${apagada ? "" : "gt-vidrio-hover"}`} role={apagada ? undefined : "button"} tabIndex={apagada ? -1 : 0} onClick={apagada ? undefined : onClick} onKeyDown={e => { if (!apagada && e.key === "Enter") onClick(); }}
    style={{ padding: isMobile ? 18 : "26px 28px", display: "flex", flexDirection: "column", gap: 16, cursor: apagada ? "default" : "pointer", opacity: apagada ? .62 : 1, minHeight: isMobile ? 0 : 220, borderRadius: 22 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
      <div style={{ width: 56, height: 56, borderRadius: 18, background: apagada ? "rgba(44,42,40,.06)" : "rgba(232,118,45,.12)", color: apagada ? "#8A847D" : "var(--naranja-tinta)", display: "flex", alignItems: "center", justifyContent: "center" }}><Ico d={ico} size={28} /></div>
      {apagada ? <Chip c={C_GRIS}>Por ahora la lleva Ana</Chip> : <Ico d={I.flecha} size={20} color="#A39C92" />}
    </div>
    <div><div style={{ font: "800 22px/1.15 var(--display)", color: CHARCOAL }}>{titulo}</div><div style={{ fontSize: 13.5, color: "#6E6862", marginTop: 6, lineHeight: 1.45 }}>{texto}</div></div>
  </div>;
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}><button type="button" className="gt-circulo" onClick={onVolver} aria-label="Atrás" style={{ width: 34, height: 34, fontSize: 15 }}>←</button><div style={{ font: "800 18px/1.2 var(--display)", color: CHARCOAL }}>Asistencia de campo</div></div>
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 14 }}>
      {caja(I.casco, "Jornales", "Personal por día. Marcás quién vino cada día y sus horas extra; el sistema calcula el pago del corte.", () => setSub("jornales"))}
      {caja(I.contrato, "Por contrato", "Permanentes y temporales. Por ahora su asistencia la sigue llevando Ana desde GeoTeam.", null, true)}
    </div>
  </div>;
}

// ── Editor de un día (celda) ─────────────────────────────────────────────
const OPCIONES_DIA = [[0, "No vino"], [0.5, "½ día"], [1, "Día"], [2, "Doble"]];
const OPCIONES_DIA_CORTO = [[0, "No vino"], [0.5, "½"], [1, "Día"], [2, "Doble"]];
function ControlDia({ valor, onValor, he, onHe, disabled, compacto, heNota }) {
  const v = valor === undefined || valor === "" ? null : Number(valor);
  const h = num(he);
  return <div style={{ display: "flex", alignItems: "center", gap: compacto ? 6 : 10, flexWrap: "wrap" }}>
    <div style={{ display: "inline-flex", background: "rgba(44,42,40,.06)", borderRadius: 12, padding: 3, gap: 2 }}>
      {(compacto ? OPCIONES_DIA_CORTO : OPCIONES_DIA).map(([x, l]) => { const on = v === x; return <button key={x} type="button" disabled={disabled} onClick={() => onValor(on ? "" : x)} aria-pressed={on}
        style={{ minWidth: compacto ? 30 : 58, minHeight: 36, padding: compacto ? "0 7px" : "0 8px", borderRadius: 10, border: "none", cursor: disabled ? "default" : "pointer", font: "700 12.5px/1 var(--sans)",
          background: on ? (x === 0 ? "#B03024" : x === 0.5 ? "#7A5230" : "#fff") : "transparent", color: on ? (x === 0 || x === 0.5 ? "#fff" : CHARCOAL) : "#6E6862", boxShadow: on && x >= 1 ? "0 1px 4px rgba(44,42,40,.15)" : "none" }}>{l}</button>; })}
    </div>
    <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }} title={heNota || "Horas extra"}>
      <span style={{ font: "700 11px/1 var(--sans)", color: "#8A847D", marginRight: 2 }}>HE</span>
      <button type="button" disabled={disabled || h <= 0} onClick={() => onHe(h - 1 <= 0 ? "" : h - 1)} style={{ width: compacto ? 30 : 34, height: 34, borderRadius: 10, border: "1px solid rgba(44,42,40,.12)", background: "#fff", cursor: "pointer", fontSize: 16, color: CHARCOAL }}>−</button>
      <input value={h || ""} inputMode="decimal" disabled={disabled} placeholder="0" onChange={e => { const n = e.target.value.replace(/[^\d.]/g, ""); onHe(n === "" ? "" : Math.min(MAX_HE_DIA, Number(n) || 0)); }}
        style={{ width: compacto ? 36 : 42, height: 34, borderRadius: 10, border: "1px solid rgba(44,42,40,.12)", textAlign: "center", font: "700 14px/1 var(--mono)", color: h ? "#B5571C" : CHARCOAL, background: "#fff", boxSizing: "border-box" }} />
      <button type="button" disabled={disabled || h >= MAX_HE_DIA} onClick={() => onHe(h + 1)} style={{ width: compacto ? 30 : 34, height: 34, borderRadius: 10, border: "1px solid rgba(44,42,40,.12)", background: "#fff", cursor: "pointer", fontSize: 16, color: CHARCOAL }}>+</button>
    </div>
  </div>;
}

// ── Guardado del proyecto en el corte (mezcla a tres vías) ───────────────
const espera = (ms) => new Promise(r => setTimeout(r, ms));
async function guardarProyecto({ corteId, short, base, local, user, esRRHH }) {
  const key = keyCorteJornal(corteId);
  for (let intento = 0; intento < 3; intento++) {
    let nube;
    try { nube = await store.getCloud(key); } catch { return { ok: false, msg: "No hay conexión con la nube. Tus cambios quedan guardados en este equipo; probá otra vez cuando haya señal." }; }
    const doc = nube && typeof nube === "object" ? nube : { corte: corteId, proyectos: {} };
    const nubeP = doc.proyectos?.[short] || null;
    const mezcla = mezclarProyecto(base, local, nubeP);
    const at = new Date().toISOString();
    const rec = { ...mezcla, updatedAt: at, updatedBy: user.nombre, asistenciaPor: nubeP?.asistenciaPor || (esRRHH ? "" : user.nombre) };
    const next = { ...doc, corte: corteId, proyectos: { ...(doc.proyectos || {}), [short]: rec } };
    if (!(await store.set(key, next))) return { ok: false, msg: "No se pudo guardar en la nube. Tus cambios quedan en este equipo; probá otra vez." };
    // ¿Lo mío está en la nube? (o porque es mi versión, o porque otro guardó encima ya con mis cambios)
    const loMioEsta = (d) => { const p = d?.proyectos?.[short]; return p?.updatedAt === at || (!!p && !cambiosEntre(mezclarProyecto(base, local, p), p)); };
    let v;
    try { v = await store.getCloud(key); } catch { return { ok: true, doc: next, sinConfirmar: true }; }
    if (!loMioEsta(v)) continue; // alguien guardó encima: lo mío se vuelve a aplicar sobre lo nuevo
    // Segunda lectura: un guardado que leyó ANTES que el mío pero escribió después se detecta acá.
    await espera(1200);
    try { const v2 = await store.getCloud(key); if (!loMioEsta(v2)) continue; return { ok: true, doc: v2 }; } catch { return { ok: true, doc: v }; }
  }
  return { ok: false, msg: "Otra persona estaba guardando este proyecto al mismo tiempo. Tus cambios siguen acá: tocá Guardar otra vez." };
}

// ── Pantalla principal: asistencia de jornales por proyecto y corte ─────
const draftKey = (corteId, short) => `gt-jornal-draft-${OPERACION}-${corteId}-${short}`;
const leerDraft = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && v.local ? v : null; } catch { return null; } };
const ponerDraft = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch { /* sin storage */ } };

export function AsistenciaJornales({ user, rol, proyectos = [], onVolver }) {
  const isMobile = useIsMobile();
  const hoy = hoyISO();
  const esRRHH = ROLES_RRHH_JORNAL.includes(rol);
  const soloVer = ROLES_SOLO_VER.includes(rol);
  const veDemas = VEN_LOS_DEMAS.includes(user.username);
  const { lista: jornaleros, guardar: guardarJornal, cargar: recargarJornales } = useJornaleros();
  const { resp, guardar: guardarResp, cargar: recargarResp } = useResponsables();
  const usuarios = useUsuarios();
  const labelDe = (u) => usuarios.find(x => x.username === u)?.label || u;
  const misProyectos = useMemo(() => new Set(proyectosDeResponsable(resp, user.username)), [resp, user.username]);
  const [corte, setCorte] = useState(() => corteDe(hoy));
  const prefKey = `gt-jornal-proy-${user.username}`;
  const [short, setShortRaw] = useState(() => { try { return localStorage.getItem(prefKey) || ""; } catch { return ""; } });
  const setShort = (s) => { setShortRaw(s); if (veDemas && !misProyectos.has(s)) return; try { localStorage.setItem(prefKey, s); } catch { /* */ } };
  // 13-nov-2026 (Gerson: "el mismo formato de la asistencia, por proyecto"): en la
  // computadora se entra a la hoja del corte (formato de la hoja de asistencia).
  const [vista, setVista] = useState(() => esRRHH && !isMobile ? "resumen" : isMobile ? "dia" : "corte");
  const [docs, setDocs] = useState({ corte: null, previo: null, error: "", cargando: true });
  // Marcajes de los jornales en la tablet (GeoClock, 24-nov-2026): {jornalId: {fecha: {ent, sal, proyecto}}}.
  const [gcJ, setGcJ] = useState({});
  const [base, setBase] = useState(proyectoVacio());
  const [local, setLocalRaw] = useState(proyectoVacio());
  const [recuperado, setRecuperado] = useState(false);
  const [fecha, setFecha] = useState(hoy);
  const [modal, setModal] = useState(null); // {t:"agregar"} | {t:"nuevo"} | {t:"celda", id, fecha}
  const [celdaHe, setCeldaHe] = useState(null); // menú de horas extra abierto en la hoja ("id|fecha")
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState(null);
  const tiraRef = useRef(null);
  // El día elegido (hoy, al entrar) siempre a la vista en la tira de días.
  useEffect(() => { const t = tiraRef.current; const el = t?.querySelector(`[data-dia="${fecha}"]`); if (t && el) t.scrollLeft = el.offsetLeft - t.offsetLeft - t.clientWidth / 2 + el.clientWidth / 2; }, [fecha, vista, short, docs.cargando]);

  const corteHoy = corteDe(hoy);
  // Proyecto que solo se mira: nunca usa ni deja borrador en el equipo (si no, la
  // próxima vez mostraría la asistencia vieja del borrador y no la de la nube).
  const soloMira = soloVer || (veDemas && !!resp && !!short && !misProyectos.has(short));
  const editable = !soloVer && (esRRHH || (misProyectos.has(short) && corte.id >= corteAnterior(corteHoy).id)) && corte.id <= corteHoy.id;
  // El ingeniero solo trabaja en SUS proyectos: si el recordado ya no es suyo, cae en el primero.
  useEffect(() => {
    if (!resp || esRRHH || soloVer) return;
    if (short && (veDemas || misProyectos.has(short))) return;
    const primero = [...misProyectos][0] || "";
    if (primero !== short) setShortRaw(primero);
  }, [resp, misProyectos]); // eslint-disable-line react-hooks/exhaustive-deps
  const proyOrden = useMemo(() => proyectos.filter(p => p.short && p.active !== false && !p.archived && (admiteSolicitudes(p.short) || (resp && resp[p.short])) && (esRRHH || soloVer || veDemas || misProyectos.has(p.short))).slice().sort((a, b) => String(a.name || a.short).localeCompare(String(b.name || b.short), "es", { sensitivity: "base", numeric: true })), [proyectos, esRRHH, soloVer, veDemas, misProyectos, resp]);
  const nombreDe = (s) => { const p = proyectos.find(x => x.short === s); return p?.name && p.name !== s ? `${p.short} · ${p.name}` : s; };

  const cargarCorte = useCallback(async (c) => {
    setDocs(d => ({ ...d, cargando: true, error: "" }));
    try {
      const [a, b] = await Promise.all([store.getCloud(keyCorteJornal(c.id)), store.getCloud(keyCorteJornal(corteAnterior(c).id))]);
      setDocs({ corte: a || { corte: c.id, proyectos: {} }, previo: b || { proyectos: {} }, error: "", cargando: false });
      // Marcajes de la tablet de las quincenas que toca el corte (best-effort).
      try {
        const keys = [...new Set(diasDelCorte(c).map(f => `gc-marks-${f.slice(0, 7)}-${+f.slice(8, 10) <= 15 ? "1Q" : "2Q"}`))];
        const arrs = await Promise.all(keys.map(k => store.getCloud(k).catch(() => [])));
        const m = {};
        arrs.flat().forEach(mk => {
          if (!mk || !mk.jornal || !mk.empId || mk.fecha < c.ini || mk.fecha > c.fin) return;
          const d = ((m[mk.empId] = m[mk.empId] || {})[mk.fecha] = m[mk.empId][mk.fecha] || {});
          if (mk.tipo === "entrada" && (!d.ent || (mk.min || 0) < (d.ent.min || 0))) { d.ent = mk; d.proyecto = mk.proyecto || ""; }
          if (mk.tipo === "salida" && (!d.sal || (mk.min || 0) > (d.sal.min || 0))) d.sal = mk;
        });
        setGcJ(m);
      } catch { setGcJ({}); }
    } catch { setDocs({ corte: null, previo: null, error: "No se pudo leer la nube. Revisá la señal y tocá ↻.", cargando: false }); }
  }, []);
  useEffect(() => { cargarCorte(corte); setFecha(hoy >= corte.ini && hoy <= corte.fin ? hoy : corte.ini); }, [corte.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al cambiar de proyecto o llegar la nube: base = nube; si hay borrador sin guardar, se recupera.
  useEffect(() => {
    if (!docs.corte || !short) return;
    // Proyecto que nadie ha guardado en este corte: arranca con la lista del corte
    // anterior (RRHH decide quién trabaja; no hay que volver a armarla cada 2 semanas).
    const prev = docs.previo?.proyectos?.[short];
    const nube = docs.corte.proyectos?.[short] || (prev?.jornaleros?.length ? (() => {
      const ids = prev.jornaleros.filter(id => { const fj = (jornaleros || []).find(j => j.id === id); return fj?.status !== "inactive" && (!proyectosDeJornal(fj).length || trabajaEnProyecto(fj, short)); });
      return { ...proyectoVacio(), jornaleros: ids, tarifas: Object.fromEntries(ids.filter(id => prev.tarifas?.[id] != null).map(id => [id, prev.tarifas[id]])) };
    })() : proyectoVacio());
    const dr = soloMira ? null : leerDraft(draftKey(corte.id, short));
    if (dr && cambiosEntre(dr.base, dr.local)) { setBase(dr.base); setLocalRaw(dr.local); setRecuperado(true); }
    else { setBase(nube); setLocalRaw(nube); setRecuperado(false); if (!soloMira) ponerDraft(draftKey(corte.id, short), null); }
  }, [docs.corte, docs.previo, short, corte.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Jornales con ESTE proyecto en su ficha (13-nov-2026, Gerson: "ponerle un proyecto a
  // cada jornal y que dependiendo de eso aparezcan"): entran solos a la lista del corte.
  // Quien se quitó a mano de este proyecto en esta pantalla no vuelve a entrar.
  const quitadosRef = useRef(new Set());
  useEffect(() => {
    if (!short || !jornaleros || !docs.corte) return;
    const enLista = new Set(local.jornaleros || []);
    const faltan = jornaleros.filter(j => j.status !== "inactive" && trabajaEnProyecto(j, short) && !enLista.has(j.id) && !quitadosRef.current.has(`${corte.id}|${short}|${j.id}`)).map(j => j.id);
    if (faltan.length) agregar(faltan);
  }, [short, jornaleros, base, docs.corte]); // eslint-disable-line react-hooks/exhaustive-deps

  // Regla del "1" (igual que GeoTeam): la ENTRADA marcada en la tablet pone el día en 1
  // en la hoja de SU proyecto, solo si la celda está vacía. Queda en el borrador hasta
  // "Guardar" (el ingeniero o RRHH lo confirman). Una vez por celda: si alguien la limpia
  // a mano, no vuelve a aparecer.
  const sembradosRef = useRef(new Set());
  useEffect(() => {
    if (!editable || !short || !docs.corte || recuperado) return;
    const pon = [];
    (local.jornaleros || []).forEach(id => Object.entries(gcJ[id] || {}).forEach(([f, d]) => {
      const k = `${corte.id}|${short}|${id}|${f}`;
      if (!d.ent || f > hoy || sembradosRef.current.has(k)) return;
      if (d.proyecto && d.proyecto !== short) return;
      if (!d.proyecto && !trabajaEnProyecto(ficha(id), short)) return;
      sembradosRef.current.add(k);
      if (local.dias?.[id]?.[f] === undefined) pon.push([id, f]);
    }));
    if (pon.length) setLocal(p => { let d = p.dias; pon.forEach(([id, f]) => { if (d?.[id]?.[f] === undefined) d = ponerCelda(d, id, f, 1); }); return { ...p, dias: d }; });
  }, [gcJ, local.jornaleros, short, docs.corte, editable, recuperado]); // eslint-disable-line react-hooks/exhaustive-deps
  const sucio = !soloMira && cambiosEntre(base, local);
  const setLocal = (fn) => setLocalRaw(prev => { const nx = typeof fn === "function" ? fn(prev) : fn; if (!soloMira) ponerDraft(draftKey(corte.id, short), { base, local: nx, at: new Date().toISOString() }); return nx; });
  const salir = (fn) => { if (sucio && !confirm("Tenés cambios sin guardar en este proyecto. Quedan guardados en este equipo, pero todavía no en la nube. ¿Salir igual?")) return; fn(); };

  const ficha = (id) => (jornaleros || []).find(j => j.id === id);
  const previoP = docs.previo?.proyectos?.[short] || null;
  const liq = useMemo(() => liquidarProyecto({ corte, proy: local, proyPrevio: previoP, jornaleros: jornaleros || [] }), [corte, local, previoP, jornaleros]);
  const dias = diasDelCorte(corte);

  const guardar = async () => {
    if (!sucio || guardando) return;
    setGuardando(true); setMsg(null);
    try {
      const r = await guardarProyecto({ corteId: corte.id, short, base, local, user, esRRHH });
      if (!r.ok) { setMsg({ c: C_ROJO, t: r.msg }); return; }
      const p = r.doc?.proyectos?.[short] || local;
      ponerDraft(draftKey(corte.id, short), null);
      setDocs(d => ({ ...d, corte: r.doc }));
      setBase(p); setLocalRaw(p); setRecuperado(false);
      setMsg({ c: C_VERDE, t: r.sinConfirmar ? "Guardado (no pude confirmarlo: revisá con ↻ cuando haya señal)." : "Guardado." });
      setTimeout(() => setMsg(m => m?.c === C_VERDE ? null : m), 2500);
    } finally { setGuardando(false); }
  };

  const agregar = (ids, nuevas = {}) => setLocal(p => { const n = { ...p, jornaleros: [...p.jornaleros], tarifas: { ...(p.tarifas || {}) } }; ids.forEach(id => { if (!n.jornaleros.includes(id)) { n.jornaleros.push(id); const f = nuevas[id] || ficha(id); if (f && n.tarifas[id] == null) n.tarifas[id] = num(f.salarioDia); } }); return n; });
  const quitar = (id) => {
    quitadosRef.current.add(`${corte.id}|${short}|${id}`);
    const tiene = Object.keys(local.dias?.[id] || {}).length || Object.keys(local.he?.[id] || {}).length;
    if (!confirm(`¿Quitar a ${ficha(id)?.fullName || "esta persona"} de ${short} en este corte?${tiene ? "\n\nSe borran los días y horas que tenía marcados en este corte." : ""}`)) return;
    setLocal(p => { const n = { ...p, jornaleros: p.jornaleros.filter(x => x !== id), dias: { ...p.dias }, he: { ...p.he }, tarifas: { ...(p.tarifas || {}) } }; delete n.dias[id]; delete n.he[id]; delete n.tarifas[id]; return n; });
  };
  const ponerDia = (id, f, v) => setLocal(p => ({ ...p, dias: ponerCelda(p.dias, id, f, v) }));
  const ponerHe = (id, f, v) => setLocal(p => ({ ...p, he: ponerCelda(p.he, id, f, v === 0 ? "" : v) }));
  const todosVinieron = (f) => setLocal(p => { let d = p.dias; p.jornaleros.forEach(id => { if (d?.[id]?.[f] === undefined) d = ponerCelda(d, id, f, 1); }); return { ...p, dias: d }; });

  // ── Exportar ──
  const identidadesDe = async (filas) => {
    const out = {};
    const dims = async (d) => { if (!d) return null; try { const im = await cargarImg(d); return { dataUrl: d, w: im.naturalWidth, h: im.naturalHeight }; } catch { return null; } };
    await Promise.all(filas.map(async f => { const j = f.ficha; if (!j) return; out[f.id] = { frente: await dims(await bajarFoto(j.dniFrente?.fileId)), reverso: await dims(await bajarFoto(j.dniReverso?.fileId)) }; }));
    return out;
  };
  const exportar = async (lista, tipo) => {
    const shortsLista = new Set(lista.map(p => p.short));
    const choques = traslapesDelCorte(docs.corte?.proyectos || {}).filter(t => t.proyectos.some(x => shortsLista.has(x)));
    if (choques.length && !confirm(`Ojo: hay ${choques.length} día${choques.length === 1 ? "" : "s"} marcado${choques.length === 1 ? "" : "s"} en DOS proyectos (se pagaría doble):\n\n${choques.slice(0, 12).map(t => textoTraslape(t, (id) => ficha(id)?.fullName)).join("\n")}${choques.length > 12 ? "\n…" : ""}\n\n¿Generar igual?`)) return;
    const faltan = lista.flatMap(p => p.liq.filas.filter(f => !tieneIdentidad(f.ficha)).map(f => f.nombre));
    if (tipo === "pdf" && faltan.length && !confirm(`Falta la identidad escaneada de:\n\n${faltan.join("\n")}\n\nEn el PDF van a salir con «Falta escanear». ¿Generarlo igual?`)) return;
    try {
      // 14-nov-2026: PDF y Excel con el estilo de la planilla y de contratistas (franjas de color, días pintados).
      if (tipo === "excel") { const { excelJornales } = await safeDynamicImport(() => import("./jornales-reporte.js"), "reporte"); await excelJornales({ proyectos: lista, empresa: EMPRESA_JORNALES }); return; }
      const { pdfJornales } = await safeDynamicImport(() => import("./jornales-reporte.js"), "reporte");
      const ids = await identidadesDe(lista.flatMap(p => p.liq.filas));
      await pdfJornales({ proyectos: lista, identidades: ids, empresa: EMPRESA_JORNALES, lugar: LUGAR, hoy });
    } catch (e) { alert("No se pudo armar el reporte: " + (e?.message || e)); }
  };
  const paqueteDe = (s, proy, liqx) => ({ short: s, nombre: nombreDe(s), liq: liqx, elaboradoPor: user.nombre, asistenciaPor: proy?.asistenciaPor || "" });

  // ── Encabezado: corte + proyecto ──
  const cabecera = <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <button type="button" className="gt-circulo" onClick={() => salir(onVolver)} aria-label="Atrás" style={{ width: 34, height: 34, fontSize: 15 }}>←</button>
      <div style={{ font: "800 18px/1.2 var(--display)", color: CHARCOAL }}>Jornales</div>
      <span style={{ fontSize: 12.5, color: "#6E6862" }}>personal por día · se paga cada 2 semanas</span>
      <div style={{ flex: 1 }} />
      <span role="button" title="Volver a leer de la nube" aria-label="Actualizar" className="gt-circulo" onClick={() => salir(() => { cargarCorte(corte); recargarJornales(); recargarResp(); })} style={{ width: 36, height: 36, fontSize: 15 }}>↻</span>
    </div>
    <div className="gt-vidrio" style={{ padding: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flex: isMobile ? "1 1 100%" : "0 0 auto" }}>
        <button type="button" className="gt-circulo" aria-label="Corte anterior" onClick={() => salir(() => setCorte(corteAnterior(corte)))} style={{ width: 34, height: 34 }}>‹</button>
        <div style={{ textAlign: "center", minWidth: 170, flex: 1 }}>
          <div style={{ font: "800 14.5px/1.2 var(--display)", color: CHARCOAL }}>Corte {nombreCorte(corte)}</div>
          <div style={{ fontSize: 11.5, color: corte.id === corteHoy.id ? "var(--naranja-tinta)" : "#8A847D", marginTop: 2 }}>{corte.id === corteHoy.id ? "corte actual · " : ""}se paga el {diaCorto(corte.pago)} {fechaCorta(corte.pago)}</div>
        </div>
        <button type="button" className="gt-circulo" aria-label="Corte siguiente" disabled={corte.id >= corteHoy.id} onClick={() => salir(() => setCorte(corteSiguiente(corte)))} style={{ width: 34, height: 34, opacity: corte.id >= corteHoy.id ? .35 : 1 }}>›</button>
      </div>
      {vista !== "responsables" && <select value={vista === "resumen" ? "" : short} onChange={e => salir(() => { setShort(e.target.value); if (vista === "resumen" && e.target.value) setVista(isMobile ? "dia" : "corte"); })} style={{ ...CTRL, flex: "1 1 220px", width: "auto", minWidth: 0 }}>
        <option value="">{vista === "resumen" ? esRRHH ? "Abrir o asignar jornales a un proyecto…" : "Abrir un proyecto…" : "Elegí el proyecto…"}</option>
        {(() => {
          // Arriba los proyectos que ya tienen jornales asignados (en este corte o en el anterior).
          const n = (s2) => docs.corte?.proyectos?.[s2]?.jornaleros?.length || docs.previo?.proyectos?.[s2]?.jornaleros?.length || 0;
          const op = (p) => <option key={p.short} value={p.short}>{nombreDe(p.short)}{n(p.short) ? ` · ${n(p.short)}` : ""}</option>;
          const con = proyOrden.filter(p => n(p.short)), sin = proyOrden.filter(p => !n(p.short));
          return con.length ? <><optgroup label="Con jornales">{con.map(op)}</optgroup><optgroup label="Otros proyectos">{sin.map(op)}</optgroup></> : sin.map(op);
        })()}
      </select>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(esRRHH || veDemas) && pill("Todos los proyectos", vista === "resumen", () => salir(() => setVista("resumen")))}
        {esRRHH && pill("Responsables", vista === "responsables", () => salir(() => setVista("responsables")))}
        {pill("Por día", vista === "dia", () => setVista("dia"))}
        {pill("Corte completo", vista === "corte", () => setVista("corte"))}
      </div>
    </div>
    {docs.error && aviso(docs.error, C_ROJO)}
    {vista !== "resumen" && !editable && !soloMira && corte.id < corteHoy.id && aviso(esRRHH ? "Este corte ya cerró." : "Este corte ya cerró: lo podés ver, pero solo RRHH lo corrige.", C_GRIS)}
    {soloMira && vista !== "resumen" && aviso((resp?.[short] || []).length ? `Solo lectura · la lleva ${resp[short].map(labelDe).join(" y ")}.` : "Solo lectura.", C_GRIS)}
  </div>;

  if (!jornaleros || docs.cargando) return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>{cabecera}<div className="gt-vidrio" style={{ padding: 30, textAlign: "center", fontSize: 13, color: "#6E6862" }}>Cargando…</div></div>;

  // ── Vista: todos los proyectos del corte (RRHH) ──
  const modalResp = modal?.t === "resp" ? <Modal title={`Responsables · ${nombreDe(modal.short)}`} onClose={() => setModal(null)}>
    <ResponsablesModal short={modal.short} nombre={nombreDe(modal.short)} actuales={resp?.[modal.short] || []} usuarios={usuarios} onGuardar={guardarResp} onClose={() => setModal(null)} /></Modal> : null;
  const chipsResp = (s2) => (resp?.[s2] || []).length ? (resp[s2]).map(u => <Chip key={u} c={C_GRIS}>{labelDe(u)}</Chip>) : [<Chip key="-" c={C_AMARILLO}>Sin responsable</Chip>];

  // ── Vista: responsables por proyecto (RRHH) ──
  if (vista === "responsables") {
    const conJ = (s2) => docs.corte?.proyectos?.[s2]?.jornaleros?.length || docs.previo?.proyectos?.[s2]?.jornaleros?.length || 0;
    const orden = proyOrden.slice().sort((a, b) => (conJ(b.short) ? 1 : 0) - (conJ(a.short) ? 1 : 0) || ((resp?.[b.short]?.length ? 1 : 0) - (resp?.[a.short]?.length ? 1 : 0)));
    return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {cabecera}
      <div style={{ fontSize: 12.5, color: "#6E6862" }}>Cada responsable ve solo sus proyectos en Mi RRHH → Asistencia de campo y marca la asistencia de los jornales. Puede haber más de uno por proyecto.</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {orden.map(p => <div key={p.short} className="gt-vidrio" style={{ padding: "10px 14px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 220px", minWidth: 0 }}>
            <div style={{ font: "800 14px/1.2 var(--display)", color: CHARCOAL }}>{nombreDe(p.short)}</div>
            <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>{chipsResp(p.short)}{conJ(p.short) ? <Chip c={C_NARANJA}>{conJ(p.short)} jornales</Chip> : null}</div>
          </div>
          {btn(resp?.[p.short]?.length ? "Cambiar" : "Asignar", () => setModal({ t: "resp", short: p.short }), { c: ORANGE_DARK, chico: true })}
        </div>)}
      </div>
      {modalResp}
    </div>;
  }

  if (vista === "resumen") {
    // Una CAJITA por proyecto (13-nov-2026, Gerson: "una cajita por proyecto que
    // ingresas y ves la asistencia del corte"): los que tienen asistencia en el
    // corte y los que tienen jornales asignados en la ficha.
    const shorts = new Set(Object.keys(docs.corte?.proyectos || {}));
    const vierPrevio = diasDelCorte(corteAnterior(corte))[13];
    Object.entries(docs.previo?.proyectos || {}).forEach(([s, p]) => { if (Object.values(p.he || {}).some(m => num(m?.[vierPrevio]) > 0)) shorts.add(s); });
    const porFicha = {};
    (jornaleros || []).filter(j => j.status !== "inactive").forEach(j => proyectosDeJornal(j).forEach(s => { (porFicha[s] = porFicha[s] || []).push(j.id); }));
    Object.keys(porFicha).forEach(s => shorts.add(s));
    const filas = [...shorts].filter(s => esRRHH || soloVer || veDemas || misProyectos.has(s)).map(s => {
      const guardado = docs.corte?.proyectos?.[s];
      const ids = [...new Set([...(guardado?.jornaleros || []), ...(porFicha[s] || [])])];
      const proy = { ...(guardado || {}), jornaleros: ids };
      const l = liquidarProyecto({ corte, proy, proyPrevio: docs.previo?.proyectos?.[s], jornaleros });
      return { s, proy, l, guardado: !!guardado };
    }).filter(x => x.l.filas.length).sort((a, b) => String(a.s).localeCompare(String(b.s), "es", { sensitivity: "base", numeric: true }));
    const choquesTodos = traslapesDelCorte(docs.corte?.proyectos || {});
    const tot = filas.reduce((t, x) => ({ p: t.p + x.l.filas.length, d: t.d + x.l.totales.dias, total: t.total + x.l.totales.total, faltan: t.faltan + x.l.filas.filter(f => !tieneIdentidad(f.ficha)).length }), { p: 0, d: 0, total: 0, faltan: 0 });
    const abrir = (s) => { setShort(s); setVista(isMobile ? "dia" : "corte"); };
    return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {cabecera}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, minmax(0,1fr))", gap: 8 }}>{tile(filas.length, "proyectos con jornales")}{tile(tot.p, "personas")}{tile(fmtN(tot.d), "días")}{esRRHH ? tile(fmtL0(tot.total), `a pagar el ${fechaCorta(corte.pago)}`, "#A94E16") : tile(fechaCorta(corte.pago), "día de pago")}</div>
      {choquesTodos.length > 0 && aviso(<span><b>Días cobrados en dos proyectos ({choquesTodos.length}):</b> {choquesTodos.map(t => textoTraslape(t, (id) => ficha(id)?.fullName)).join(" · ")}. Corregilo en la hoja de uno de los dos para no pagar doble.</span>, C_ROJO)}
      {tot.faltan > 0 && esRRHH && aviso(`Faltan ${tot.faltan} identidad${tot.faltan === 1 ? "" : "es"} por escanear. Se suben en GeoTeam → Empleados → Jornales.`)}
      {filas.length === 0 ? <div className="gt-vidrio" style={{ padding: 30, textAlign: "center", fontSize: 13, color: "#6E6862" }}>Todavía no hay jornales en ningún proyecto. Ponele el proyecto a cada jornal en su ficha (GeoTeam → Empleados → Jornales) y aparece acá su cajita.</div>
        : <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? 260 : 300}px, 1fr))`, gap: 12 }}>
          {filas.map(({ s, proy, l }, i) => {
            const faltan = l.filas.filter(f => !tieneIdentidad(f.ficha)).length;
            const conDatos = diasDelCorte(corte).filter(d => l.filas.some(f => f.dias?.[d] !== undefined)).length;
            const p = proyectos.find(x => x.short === s);
            return <div key={s} role="button" tabIndex={0} className="gt-vidrio gt-vidrio-hover gt-sube" onClick={() => abrir(s)} onKeyDown={e => { if (e.key === "Enter") abrir(s); }}
              style={{ padding: "16px 18px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 10, animationDelay: `${Math.min(i, 10) * 25}ms` }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ font: "800 16px/1.2 var(--display)", color: CHARCOAL }}>{s}</div>
                  <div style={{ fontSize: 11.5, color: "#A39C92", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p?.name && p.name !== s ? p.name : (p?.code || "")}</div>
                </div>
                <span style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(44,42,40,.05)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "#6E6862" }}>›</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8 }}>
                {[[l.filas.length, l.filas.length === 1 ? "persona" : "personas"], [fmtN(l.totales.dias), "días"], [fmtN(l.totales.horasHe), "h extra"]].map(([v, t]) => <div key={t}><div style={{ font: "800 19px/1 var(--display)", color: CHARCOAL }}>{v}</div><div style={{ fontSize: 11, color: "#6E6862", marginTop: 3 }}>{t}</div></div>)}
              </div>
              <div style={{ height: 6, borderRadius: 999, background: "rgba(44,42,40,.07)", overflow: "hidden" }}><div style={{ width: `${Math.round(conDatos / 14 * 100)}%`, height: "100%", background: conDatos >= 14 ? "#3E8E5A" : ORANGE }} /></div>
              <div style={{ fontSize: 11.5, color: "#6E6862", marginTop: -4 }}>{conDatos} de 14 días con asistencia{proy?.updatedBy ? ` · ${proy.updatedBy}` : ""}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{chipsResp(s)}{esRRHH && (l.encargado ? <Chip c={C_GRIS}>Depositar a {l.encargado}</Chip> : <Chip c={C_AMARILLO}>Sin encargado del pago</Chip>)}{esRRHH && faltan > 0 && <Chip c={C_AMARILLO}>Faltan {faltan} ID</Chip>}{(n => n ? <Chip c={C_ROJO}>{n} día{n === 1 ? "" : "s"} en otro proyecto</Chip> : null)(choquesTodos.filter(t => t.proyectos.includes(s)).length)}</div>
              {esRRHH && <div style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 10, borderTop: "1px solid rgba(44,42,40,.07)" }} onClick={e => e.stopPropagation()}>
                <div style={{ flex: 1, font: "800 18px/1 var(--mono)", color: "#A94E16" }}>{fmtL(l.totales.total)}</div>
                {btn("Excel", () => exportar([paqueteDe(s, proy, l)], "excel"), { chico: true })}{btn("PDF", () => exportar([paqueteDe(s, proy, l)], "pdf"), { c: ORANGE_DARK, lleno: true, chico: true })}
              </div>}
            </div>;
          })}
        </div>}
      {esRRHH && filas.length > 1 && <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>{btn("Excel de todos", () => exportar(filas.map(x => paqueteDe(x.s, x.proy, x.l)), "excel"), { chico: true })}{btn("PDF de todos los proyectos", () => exportar(filas.map(x => paqueteDe(x.s, x.proy, x.l)), "pdf"), { c: ORANGE_DARK, lleno: true, chico: true })}</div>}
    </div>;
  }

  if (!short) return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>{cabecera}<div className="gt-vidrio" style={{ padding: 30, textAlign: "center", fontSize: 13.5, color: "#6E6862" }}>{esRRHH || soloVer || misProyectos.size ? "Elegí el proyecto para llevar la asistencia de sus jornales." : "Todavía no sos responsable de ningún proyecto. RRHH te lo asigna."}</div></div>;

  const roster = local.jornaleros || [];
  const viernesFin = corte.fin;
  const faltanId = liq.filas.filter(f => !tieneIdentidad(f.ficha));
  const choques = traslapesDelCorte({ ...(docs.corte?.proyectos || {}), [short]: local }).filter(t => t.proyectos.includes(short));
  const choqueEn = new Set(choques.filter(t => t.tipo === "dia").map(t => `${t.id}|${t.fecha}`));

  // Lista del proyecto vacía: agregar o copiar la del corte anterior.
  const rosterPrevio = (previoP?.jornaleros || []).filter(id => { const f = ficha(id); return f && f.status !== "inactive"; });
  const barraLista = <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
    <span style={{ font: "800 15px/1.2 var(--display)", color: CHARCOAL }}>{roster.length} jornal{roster.length === 1 ? "" : "es"}</span>
    <span style={{ fontSize: 12.5, color: "#8A847D" }}>en {short}</span>
    {esRRHH && <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>{chipsResp(short)}<button type="button" onClick={() => setModal({ t: "resp", short })} style={{ border: "none", background: "none", color: ORANGE_DARK, font: "700 12px/1 var(--sans)", cursor: "pointer", padding: 2 }}>cambiar</button></span>}
    <div style={{ flex: 1 }} />
    {editable && esRRHH && roster.length === 0 && rosterPrevio.length > 0 && btn(`Copiar los ${rosterPrevio.length} del corte anterior`, () => agregar(rosterPrevio), { chico: true })}
    {editable && esRRHH && btn("+ Agregar jornal", () => setModal({ t: "agregar" }), { c: ORANGE_DARK, chico: true })}
  </div>;

  // ── Vista por día ──
  const vistaDia = () => {
    const esFin = fecha === viernesFin;
    return <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div ref={tiraRef} className="gm-scroll-x" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>
        {dias.map(d => { const on = d === fecha; const con = roster.some(id => local.dias?.[id]?.[d] !== undefined); return <button key={d} data-dia={d} type="button" onClick={() => setFecha(d)} aria-pressed={on}
          style={{ flexShrink: 0, width: 52, padding: "8px 0", borderRadius: 14, border: d === hoy && !on ? `1.5px solid ${ORANGE}` : "1px solid rgba(44,42,40,.1)", background: on ? CHARCOAL : "rgba(255,255,255,.75)", color: on ? "#fff" : CHARCOAL, cursor: "pointer", fontFamily: "inherit", opacity: d > hoy ? .55 : 1 }}>
          <div style={{ font: "700 10.5px/1 var(--sans)", opacity: .75, textTransform: "uppercase" }}>{diaCorto(d)}</div>
          <div style={{ font: "800 17px/1.15 var(--display)", marginTop: 3 }}>{+d.slice(8)}</div>
          <div style={{ width: 5, height: 5, borderRadius: "50%", margin: "4px auto 0", background: con ? (on ? "#F2A36B" : "#3E8E5A") : "transparent" }} />
        </button>; })}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ font: "800 16px/1.2 var(--display)", color: CHARCOAL }}>{(t => t.charAt(0).toUpperCase() + t.slice(1))(fechaLarga(fecha).replace(/ de \d{4}$/, ""))}</span>
        <div style={{ flex: 1 }} />
        {editable && roster.length > 0 && btn("Todos vinieron", () => todosVinieron(fecha), { chico: true })}
      </div>
      {esFin && aviso(`Hoy es el día del corte (en la mañana): el día se paga en este corte, pero las horas extra de la tarde pasan al corte siguiente.`, C_NARANJA)}
      {roster.length === 0 ? <div className="gt-vidrio" style={{ padding: 26, textAlign: "center", fontSize: 13, color: "#6E6862" }}>{esRRHH ? `Agregá a los jornales que trabajan en ${short}.` : `RRHH todavía no asignó jornales a ${short}. Pedile a Ana que los agregue.`}</div>
        : <div className={isMobile ? "gm-grupo" : ""} style={isMobile ? {} : { display: "flex", flexDirection: "column", gap: 6 }}>
          {roster.map(id => { const f = ficha(id); return <div key={id} className={isMobile ? "" : "gt-vidrio"} style={{ padding: isMobile ? "12px 14px" : "10px 14px", display: "flex", alignItems: isMobile ? "stretch" : "center", flexDirection: isMobile ? "column" : "row", gap: isMobile ? 10 : 14, borderBottom: isMobile ? "1px solid rgba(44,42,40,.07)" : undefined }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
              <Avatar nombre={f?.fullName} fileId={f?.photo?.fileId} size={38} radius={11} />
              <div style={{ minWidth: 0, flex: 1 }}><div style={{ font: "700 14px/1.2 var(--sans)", color: CHARCOAL, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f?.fullName || "(ficha borrada)"}</div><div style={{ fontSize: 11.5, color: "#8A847D", marginTop: 2 }}>{esRRHH ? `${fmtL0(local.tarifas?.[id] ?? f?.salarioDia)} / día${!tieneIdentidad(f) ? " · falta ID" : ""}` : (f?.position || "Jornal")}</div></div>
            </div>
            <ControlDia compacto={isMobile} disabled={!editable} valor={local.dias?.[id]?.[fecha]} onValor={(v) => ponerDia(id, fecha, v)} he={local.he?.[id]?.[fecha]} onHe={(v) => ponerHe(id, fecha, v)} heNota={esFin ? "Se pagan en el próximo corte" : undefined} />
          </div>; })}
        </div>}
    </div>;
  };

  // ── Vista del corte completo (cuadrícula) ──
  // Hoja del corte con el MISMO formato que la hoja de asistencia de GeoTeam
  // (13-nov-2026, Gerson: "tal cual, literal, como la llenamos en Honduras"):
  // tarjeta con la leyenda, el proyecto con su "Todos presentes", un renglón
  // por jornal, los días en columnas (D y F en naranja) y los totales a la
  // derecha. Tocá la celda: 1 → ½ → 2 → 0 → vacío; click derecho: horas extra.
  // En el celular, tocar abre el control del día de siempre.
  const vistaCorte = () => {
    const hayPrevia = liq.filas.some(f => f.hePrevia > 0);
    const TH_H = { padding: "8px 10px", textAlign: "left", color: "#6E6862", fontWeight: 700, borderBottom: "1px solid rgba(44,42,40,.08)", whiteSpace: "nowrap", fontSize: 11 };
    const TD_H = { padding: "6px 10px", color: "#2C2A28", whiteSpace: "nowrap" };
    const PAL = { presente: { bg: "#DCF3E4", fg: "#177243" }, descanso: { bg: "#F1F0ED", fg: "#8B847C" }, nsp: { bg: "#F7DEDC", fg: "#B03024" }, medio: { bg: "#F3E9DC", fg: "#7A5230" }, extra: { bg: "#FBE3D0", fg: "#A94E16" } };
    const DOW = ["D", "L", "M", "M", "J", "V", "S"];
    const dd = dias.map(f => { const y = +f.slice(0, 4), m0 = +f.slice(5, 7) - 1, d = +f.slice(8); const fer = esFeriado(y, m0, d); const w = new Date(f + "T12:00:00Z").getUTCDay(); return { fecha: f, day: d, dow: DOW[w], isSun: w === 0, isHoliday: fer, holidayName: fer ? nombreFeriado(y, m0, d) : "" }; });
    const CICLO = ["", 1, 0.5, 2, 0];
    const sig = (v) => CICLO[(CICLO.indexOf(v === undefined ? "" : Number(v)) + 1) % CICLO.length];
    const color = (v, d) => v === undefined ? null : Number(v) === 1 ? ((d.isSun || d.isHoliday) ? PAL.descanso : PAL.presente) : Number(v) === 0.5 ? PAL.medio : Number(v) === 2 ? PAL.extra : PAL.nsp;
    const filasDia = liq.filas.filter(f => !f.soloHePrevia);
    const llenos = filasDia.length > 0 && filasDia.every(f => dd.every(d => d.isSun || d.isHoliday || local.dias?.[f.id]?.[d.fecha] !== undefined));
    const todosPresentes = () => setLocal(p => {
      let m = p.dias;
      filasDia.forEach(f => dd.forEach(d => {
        if (d.isSun || d.isHoliday) return;                          // domingos y feriados: solo si se trabajaron (a mano)
        if (llenos) m = ponerCelda(m, f.id, d.fecha, "");
        else if (m?.[f.id]?.[d.fecha] === undefined) m = ponerCelda(m, f.id, d.fecha, 1);
      }));
      return { ...p, dias: m };
    });
    const proy = proyectos.find(x => x.short === short);
    return <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="gt-vidrio" style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ font: "800 16px/1.2 var(--display)", color: CHARCOAL }}>Corte {nombreCorte(corte)} · Jornales</div>
          <div style={{ fontSize: 12, color: "#6E6862", marginTop: 3 }}>{editable ? "Tocá una celda para cambiarla (1 → ½ → 2 → 0). Click derecho: horas extra de ese día. " : ""}Las horas del viernes {+viernesFin.slice(8)} (→) se pagan en el próximo corte.{(local.jornaleros || []).some(id => gcJ[id]) ? " El puntito = marcó en la tablet (pasá el mouse para ver la hora); su entrada pone el día en 1." : ""}</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
          {[["1", "Día", PAL.presente], ["½", "Medio día", PAL.medio], ["2", "Doble", PAL.extra], ["0", "No vino", PAL.nsp], ["+h", "Horas extra", PAL.extra]].map(([k, l, c]) => <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: "#6E6862" }}><span style={{ minWidth: 22, textAlign: "center", padding: "2px 6px", borderRadius: 6, background: c.bg, color: c.fg, fontWeight: 800, fontSize: 10.5 }}>{k}</span>{l}</span>)}
        </div>
      </div>
      <div className="gt-vidrio" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", borderBottom: "1px solid rgba(44,42,40,.07)" }}>
          <span style={{ font: "800 14px/1.2 var(--display)", color: CHARCOAL }}>{short} <span style={{ color: "#A39C92", fontWeight: 600, fontSize: 12.5 }}>{filasDia.length}</span>{proy?.name && proy.name !== short ? <span style={{ display: "block", font: "500 11px/1.3 var(--sans)", color: "#A39C92", marginTop: 2 }}>{proy.name}</span> : null}</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "#A39C92" }}>{proy?.code || ""}</span>
            {editable && filasDia.length > 0 && <button type="button" onClick={todosPresentes} style={{ minHeight: 30, padding: "5px 12px", borderRadius: 999, border: llenos ? "1px solid rgba(192,57,43,.3)" : "1px solid rgba(44,42,40,.14)", background: "rgba(255,255,255,.75)", color: llenos ? "#B03024" : CHARCOAL, font: "700 12px/1 var(--sans)", cursor: "pointer" }}>{llenos ? "Limpiar" : "Todos presentes"}</button>}
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead><tr style={{ background: "rgba(44,42,40,.025)" }}>
              <th style={{ ...TH_H, position: "sticky", left: 0, background: "#FAFAF9", zIndex: 2, minWidth: 190 }}>Jornal</th>
              {hayPrevia && <th style={{ ...TH_H, textAlign: "center" }} title="Horas extra del viernes del corte anterior (en la tarde)">HE {+liq.viernesPrevio.slice(8)}</th>}
              {dd.map(d => <th key={d.fecha} title={d.isHoliday ? `Feriado: ${d.holidayName}` : ""} style={{ ...TH_H, textAlign: "center", minWidth: 32, background: d.fecha === hoy ? "rgba(232,118,45,.08)" : undefined }}>
                <div style={{ fontSize: 10, color: (d.isHoliday || d.isSun) ? "#A94E16" : "#A39C92", fontWeight: d.isHoliday ? 700 : 600 }}>{d.isHoliday ? "F" : d.dow}</div>{d.day}
              </th>)}
              <th style={{ ...TH_H, textAlign: "center" }}>Días</th>
              <th style={{ ...TH_H, textAlign: "center" }}>H. extra</th>
              {esRRHH && <th style={{ ...TH_H, textAlign: "right" }}>Total</th>}
            </tr></thead>
            <tbody>
              {liq.filas.map(f => <tr key={f.id} style={{ borderBottom: "1px solid rgba(44,42,40,.06)" }}>
                <td style={{ ...TD_H, position: "sticky", left: 0, background: "#FAFAF9", zIndex: 1, fontWeight: 600, fontSize: 11 }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span>{f.nombre}</span>
                    <span style={{ fontFamily: "var(--mono)", fontSize: 9, fontWeight: 600, color: "#A39C92", letterSpacing: 0.3 }}>
                      {esRRHH && editable && !f.soloHePrevia ? <button type="button" onClick={() => { const n = prompt(`Pago por día de ${f.nombre} en este corte (${MONEDA}):`, String(f.tarifa)); if (n == null) return; const v = Number(String(n).replace(/[^\d.]/g, "")); if (!(v > 0)) return alert("Monto no válido."); setLocal(p => ({ ...p, tarifas: { ...(p.tarifas || {}), [f.id]: v } })); }} style={{ border: "none", background: "none", padding: 0, color: "#A39C92", textDecoration: "underline dotted", cursor: "pointer", font: "inherit" }}>{fmtL0(f.tarifa)}/día</button> : (f.ficha?.position || "JORNAL").toUpperCase()}
                      {f.soloHePrevia ? " · solo HE del corte anterior" : ""}
                      {editable && esRRHH && !f.soloHePrevia && <button type="button" onClick={() => quitar(f.id)} style={{ border: "none", background: "none", color: "#B03024", font: "700 9.5px/1 var(--sans)", cursor: "pointer", marginLeft: 6, padding: 0 }}>quitar</button>}
                    </span>
                  </div>
                </td>
                {hayPrevia && <td style={{ ...TD_H, textAlign: "center", fontWeight: 700, color: "#A94E16" }}>{f.hePrevia ? `+${fmtN(f.hePrevia)} h` : ""}</td>}
                {dd.map(d => {
                  if (f.soloHePrevia) return <td key={d.fecha} style={{ ...TD_H, border: "1px solid rgba(44,42,40,.06)" }} />;
                  const v = local.dias?.[f.id]?.[d.fecha], h = num(local.he?.[f.id]?.[d.fecha]);
                  const k = `${f.id}|${d.fecha}`, abierto = celdaHe === k, pc = color(v, d);
                  const gm = gcJ[f.id]?.[d.fecha];
                  const tabletTxt = gm ? `Tablet: ${gm.ent ? `entró ${gm.ent.hora}` : "sin entrada"}${gm.sal ? ` · salió ${gm.sal.hora}` : ""}` : "";
                  return <td key={d.fecha} title={[d.isHoliday ? d.holidayName : "", tabletTxt, "Click derecho: horas extra"].filter(Boolean).join("\n")}
                    onClick={() => { if (!editable) return; if (isMobile) setModal({ t: "celda", id: f.id, fecha: d.fecha }); else ponerDia(f.id, d.fecha, sig(v)); }}
                    onContextMenu={(ev) => { ev.preventDefault(); if (editable) setCeldaHe(abierto ? null : k); }}
                    style={{ ...TD_H, textAlign: "center", cursor: editable ? "pointer" : "default", background: pc ? pc.bg : "transparent", color: pc ? pc.fg : "#2C2A28", fontWeight: 700, userSelect: "none", minWidth: 32, border: "1px solid rgba(44,42,40,.06)", boxShadow: choqueEn.has(k) ? "inset 0 0 0 2px #B03024" : undefined, position: "relative", fontSize: 11.5 }}>
                    {v === undefined ? <span style={{ color: "#D8D4CE" }}>·</span> : Number(v) === 0.5 ? "½" : String(v)}
                    {gm?.ent && <span aria-hidden style={{ position: "absolute", top: 2, right: 2, width: 4, height: 4, borderRadius: "50%", background: gm.sal ? "#1D5FAF" : "#2E8B57" }} />}
                    {h > 0 && <div style={{ fontSize: 8, color: d.fecha === viernesFin ? "#A39C92" : "#A94E16", lineHeight: 1, fontWeight: 800, marginTop: 1 }}>+{fmtN(h)}h{d.fecha === viernesFin ? "→" : ""}</div>}
                    {abierto && <div style={{ position: "absolute", top: "100%", left: 0, background: "#fff", border: "1px solid #CBD5E1", borderRadius: 8, boxShadow: "0 4px 12px rgba(0,0,0,.15)", zIndex: 10, minWidth: 170, padding: 8, textAlign: "left" }} onClick={ev => ev.stopPropagation()}>
                      <div style={{ fontSize: 10.5, color: "#64748b", marginBottom: 6, fontWeight: 600 }}>Horas extra · {d.dow} {d.day}{d.fecha === viernesFin ? " · van al próximo corte" : ""}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {[0, 1, 2, 3, 4, 5, 6].map(n => <button key={n} type="button" onClick={() => { ponerHe(f.id, d.fecha, n); setCeldaHe(null); }} style={{ minWidth: 30, padding: "5px 0", borderRadius: 6, border: "1px solid rgba(44,42,40,.12)", background: h === n ? "#FBE3D0" : "#fff", font: "700 11.5px/1 var(--sans)", cursor: "pointer" }}>{n}</button>)}
                      </div>
                      <input type="number" min="0" max={MAX_HE_DIA} step="0.5" defaultValue={h || ""} placeholder="Otra cantidad" onKeyDown={e => { if (e.key === "Enter") { ponerHe(f.id, d.fecha, Math.max(0, Math.min(MAX_HE_DIA, Number(e.currentTarget.value) || 0))); setCeldaHe(null); } }} style={{ marginTop: 6, width: "100%", boxSizing: "border-box", padding: "5px 8px", borderRadius: 6, border: "1px solid #CBD5E1", fontSize: 12 }} />
                    </div>}
                  </td>;
                })}
                <td style={{ ...TD_H, textAlign: "center", fontWeight: 800 }}>{fmtN(f.totalDias)}</td>
                <td style={{ ...TD_H, textAlign: "center", fontWeight: 700, color: f.horasHe ? "#A94E16" : "#A39C92" }}>{fmtN(f.horasHe)}</td>
                {esRRHH && <td style={{ ...TD_H, textAlign: "right", fontWeight: 800 }}>{fmtL(f.total)}</td>}
              </tr>)}
              {liq.filas.length === 0 && <tr><td colSpan={dd.length + 5} style={{ padding: 26, textAlign: "center", fontSize: 13, color: "#6E6862" }}>{esRRHH ? `Agregá a los jornales que trabajan en ${short}.` : `RRHH todavía no asignó jornales a ${short}. Pedile a Ana que los agregue.`}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>;
  };

  // ── Datos de la solicitud + totales + exportar ──
  const pie = <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0,1.3fr) minmax(0,1fr)", gap: 12 }}>
    <div className="gt-vidrio" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ font: "800 14px/1.2 var(--display)", color: CHARCOAL }}>Datos de la solicitud de pago</div>
      <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Depositar a (quien gestiona el pago y el cierre)</span>
        <input value={local.encargado || ""} disabled={!editable} onChange={e => setLocal(p => ({ ...p, encargado: e.target.value }))} list="jornal-encargados" placeholder="Ej. David Hernández" style={CTRL} />
        <datalist id="jornal-encargados">{roster.map(id => ficha(id)).filter(Boolean).map(f => <option key={f.id} value={f.fullName} />)}</datalist></label>
      <label style={{ display: "flex", flexDirection: "column", gap: 5 }}><span style={LBL}>Observaciones</span><textarea value={local.observaciones || ""} disabled={!editable} rows={2} onChange={e => setLocal(p => ({ ...p, observaciones: e.target.value }))} style={{ ...CTRL, resize: "vertical" }} /></label>
    </div>
    <div className="gt-vidrio" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div><div style={LBL}>Días pagados</div><div style={{ font: "800 20px/1.2 var(--display)", color: CHARCOAL }}>{fmtN(liq.totales.dias)}</div></div>
        <div><div style={LBL}>Horas extra</div><div style={{ font: "800 20px/1.2 var(--display)", color: CHARCOAL }}>{fmtN(liq.totales.horasHe)}{liq.totales.heSiguiente ? <span style={{ fontSize: 11.5, color: "#8A847D", fontWeight: 600 }}> · {fmtN(liq.totales.heSiguiente)} al próximo</span> : null}</div></div>
      </div>
      <div style={{ borderTop: "1px solid rgba(44,42,40,.08)", paddingTop: 8 }}><div style={LBL}>Total a pagar el {diaCorto(corte.pago)} {fechaCorta(corte.pago)}</div><div style={{ font: "800 26px/1.15 var(--mono)", color: "#A94E16", letterSpacing: "-.02em" }}>{fmtL(liq.totales.total)}</div></div>
      {faltanId.length > 0 && <div style={{ fontSize: 12, color: "#7A5230" }}>Falta la identidad de {faltanId.map(f => f.nombre.split(" ").slice(0, 2).join(" ")).join(", ")}.</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{btn("Excel", () => exportar([paqueteDe(short, docs.corte?.proyectos?.[short], liq)], "excel"), { chico: true, disabled: !liq.filas.length })}{btn("PDF de solicitud de pago", () => exportar([paqueteDe(short, { ...(docs.corte?.proyectos?.[short] || {}), elaboradoPor: docs.corte?.proyectos?.[short]?.elaboradoPor || (!esRRHH ? user.nombre : "") }, liq)], "pdf"), { c: ORANGE_DARK, lleno: true, chico: true, disabled: !liq.filas.length })}</div>
      {sucio && <div style={{ fontSize: 11.5, color: "#8A847D" }}>El reporte sale con lo que ves, aunque no lo hayas guardado.</div>}
    </div>
  </div>;

  const celdaModal = modal?.t === "celda" ? (() => { const f = ficha(modal.id); return <Modal title={`${f?.fullName || ""} · ${diaCorto(modal.fecha)} ${fechaCorta(modal.fecha)}`} onClose={() => setModal(null)}>
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <ControlDia valor={local.dias?.[modal.id]?.[modal.fecha]} onValor={(v) => ponerDia(modal.id, modal.fecha, v)} he={local.he?.[modal.id]?.[modal.fecha]} onHe={(v) => ponerHe(modal.id, modal.fecha, v)} />
      {modal.fecha === viernesFin && <div style={{ fontSize: 12, color: "#8A847D" }}>Las horas extra de este viernes (después del corte) se pagan en el corte siguiente.</div>}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>{btn("Listo", () => setModal(null), { c: ORANGE_DARK, lleno: true })}</div>
    </div>
  </Modal>; })() : null;

  return <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: sucio ? 80 : 0 }}>
    {cabecera}
    {recuperado && sucio && aviso("Recuperé cambios que hiciste en este equipo y no se habían guardado en la nube. Revisalos y tocá Guardar.", C_NARANJA)}
    {barraLista}
    {choques.length > 0 && aviso(<span><b>Ojo, se pagaría doble:</b> {choques.map(t => textoTraslape(t, (id) => ficha(id)?.fullName, short)).join(" · ")}. Dejá el día en uno solo de los proyectos.</span>, C_ROJO)}
    {vista === "corte" ? vistaCorte() : vistaDia()}
    {roster.length > 0 && (esRRHH ? pie : <div className="gt-vidrio" style={{ padding: "12px 16px", display: "flex", gap: 22, flexWrap: "wrap", alignItems: "baseline" }}>
      <div><div style={LBL}>Días marcados en el corte</div><div style={{ font: "800 20px/1.2 var(--display)", color: CHARCOAL }}>{fmtN(liq.totales.dias)}</div></div>
      <div><div style={LBL}>Horas extra</div><div style={{ font: "800 20px/1.2 var(--display)", color: CHARCOAL }}>{fmtN(liq.totales.horasHe)}</div></div>
      <div style={{ fontSize: 12, color: "#8A847D", flex: "1 1 220px" }}>{soloMira ? "" : "RRHH arma la solicitud de pago con lo que marqués."}</div>
    </div>)}
    {msg && aviso(msg.t, msg.c)}
    {(sucio || guardando) && editable && <div style={{ position: "sticky", bottom: isMobile ? "calc(var(--gm-inferior, 0px) + 10px)" : 12, zIndex: 20, display: "flex", justifyContent: "center" }}>
      <div className="gt-vidrio" style={{ padding: "8px 8px 8px 16px", display: "flex", alignItems: "center", gap: 12, borderRadius: 999, boxShadow: "0 10px 30px rgba(44,42,40,.18)", background: "rgba(255,255,255,.96)" }}>
        <span style={{ fontSize: 12.5, color: "#6E6862" }}>Cambios sin guardar</span>
        {btn(guardando ? "Guardando…" : "Guardar asistencia", guardar, { c: ORANGE_DARK, lleno: true, chico: true, disabled: guardando, style: { borderRadius: 999 } })}
      </div>
    </div>}
    {modal?.t === "agregar" && <Modal title={`Agregar jornales a ${short}`} onClose={() => setModal(null)}>
      <AgregarJornales jornaleros={jornaleros} enLista={roster} otrosProyectos={docs.corte?.proyectos || {}} short={short} onAgregar={(ids) => { agregar(ids); setModal(null); }} onNuevo={() => setModal({ t: "nuevo" })} />
    </Modal>}
    {modal?.t === "nuevo" && <Modal title="Nuevo jornal" wide onClose={() => setModal(null)} fondoCierra={false}>
      <JornalFormImpl inicial={null} todos={jornaleros} puedeTarifa user={user} proyectos={proyectos} proyectoDefault={short} onGuardar={async (rec) => { const ok = await guardarJornal(rec); if (ok) agregar([rec.id], { [rec.id]: rec }); return ok; }} onClose={() => setModal(null)} />
    </Modal>}
    {celdaModal}
    {modalResp}
  </div>;
}

function AgregarJornales({ jornaleros, enLista, otrosProyectos, short, onAgregar, onNuevo }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState([]);
  const dondeEsta = (id) => Object.entries(otrosProyectos).filter(([s, p]) => s !== short && (p.jornaleros || []).includes(id)).map(([s]) => s);
  const qq = q.trim().toLowerCase();
  const cand = jornaleros.filter(j => j.status !== "inactive" && !enLista.includes(j.id) && (!qq || [j.fullName, j.dni].join(" ").toLowerCase().includes(qq))).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName), "es"));
  return <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
    <div style={{ display: "flex", gap: 8 }}><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre o identidad" style={CTRL} />{btn("+ Nuevo", onNuevo, { c: ORANGE_DARK, chico: true })}</div>
    <div style={{ maxHeight: 380, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
      {cand.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 13, color: "#6E6862" }}>{jornaleros.length === 0 ? "Todavía no hay jornales registrados. Tocá «+ Nuevo» para crear la ficha." : "Nadie más coincide. Si es alguien nuevo, tocá «+ Nuevo»."}</div>}
      {cand.map(j => { const on = sel.includes(j.id); const otros = dondeEsta(j.id); return <button key={j.id} type="button" onClick={() => setSel(s => on ? s.filter(x => x !== j.id) : [...s, j.id])}
        style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", padding: "8px 10px", borderRadius: 12, border: on ? `1.5px solid ${ORANGE}` : "1px solid rgba(44,42,40,.08)", background: on ? "rgba(232,118,45,.07)" : "rgba(255,255,255,.8)", cursor: "pointer", fontFamily: "inherit", minHeight: 50 }}>
        <Avatar nombre={j.fullName} fileId={j.photo?.fileId} size={34} radius={10} />
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 700, fontSize: 13.5, color: CHARCOAL }}>{j.fullName}</div><div style={{ fontSize: 11.5, color: "#6E6862" }}>{j.position || "Jornal"} · {fmtL0(j.salarioDia)}/día{otros.length ? ` · también en ${otros.join(", ")}` : ""}</div></div>
        <span style={{ width: 22, height: 22, borderRadius: 7, border: on ? "none" : "1.5px solid rgba(44,42,40,.2)", background: on ? ORANGE : "transparent", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13 }}>{on ? "✓" : ""}</span>
      </button>; })}
    </div>
    <div style={{ display: "flex", justifyContent: "flex-end" }}>{btn(sel.length ? `Agregar ${sel.length}` : "Agregar", () => onAgregar(sel), { c: ORANGE_DARK, lleno: true, disabled: !sel.length })}</div>
  </div>;
}
