// =====================================================================
// GEOCLOCK — Marcaje de entrada y salida del personal (ago 2026)
// =====================================================================
// Reloj de marcaje para tablet: el colaborador busca su nombre, firma en
// pantalla y registra ENTRADA o SALIDA. Corre en la tablet de Oscar
// (plantel central) y la de Ana (oficina); Gerson (admin/coordinador)
// supervisa. Reglas de negocio:
//   • Hora oficial: zona America/Tegucigalpa (UTC-6, sin DST) — NUNCA la
//     hora "local" del dispositivo formateada a otra zona.
//   • Tolerancia: TOLERANCIA_MIN (15 min) sobre la hora de entrada del
//     HORARIO del empleado (plantel 7:00–7:15, oficina 8:00–8:15, etc).
//     Después de eso el marcaje queda como LLEGADA TARDE y pide una
//     explicación que cae al "Reporte de llegadas tardías" de GeoTeam,
//     donde RRHH aprueba (día completo) o deniega (descuento proporcional).
//   • CANDADO: sin distribución de cuadrilla de la quincena actual
//     (hr-cuad, company|periodo|quincena) NO se puede marcar — obliga a
//     RRHH a armar la cuadrilla el día antes de que arranque la quincena.
//   • Los marcajes alimentan la asistencia de la quincena: al abrir la
//     hoja en GeoTeam, cada entrada siembra "1" en la celda del día.
//
// DATA (GeoClock es el ÚNICO escritor de estas keys):
//   gc-marks-<periodo>-<quincena>  → array de marcajes de esa quincena
//   gc-firma-<markId>              → { dataUrl } de la firma (PNG chico)
// Las decisiones de RRHH viven aparte en gc-tardies (escribe GeoTeam).
// Guardado robusto: getCloud → union por id → set → verify (+1 reintento).
// =====================================================================
import { useState, useEffect, useRef, useMemo } from "react";
import { store } from "./supabase.js";
import { USERS } from "./users.js";
import Logo from "./Logo.jsx";
import { esFeriadoQuincena } from "./holidays.js";
import { HORARIOS, horarioDe, TOLERANCIA_MIN, gcMarkKey, minTardeDe } from "./HRModule.jsx";
import { GT_CSS } from "./gt-ui.js";
import { MOVIL_CSS, BarraMovil, BarraInferior, PantallaCarga, TiraMovil, HojaMovil } from "./movil.jsx";
import { ubicacionDeMarcaje, ubicacionesDeTablet, nombreUbicacion, sedeDeJornal, jornalesDeTablet, proyectoDeJornalEnTablet } from "./geoclock-calc.js";
import { KEY_JORNALEROS } from "./jornales-calc.js";
import { esSV } from "./operacion.js";
import { vincularEmpleado, KEY_VINCULOS } from "./rrhh-solicitudes.js";
import { libroExcel, hojaExcel, descargarExcel } from "./reporte-estilo.js";
import { pdfRegistros } from "./registros-reporte.js";

// Rediseño GeoCore (23-oct-2026): vidrio, paleta carbón/naranja/gris, sin
// emojis. La tablet toma una FOTO automática al registrar (anti "marcar por
// otro") y la ubicación del marcaje la decide la persona (geoclock-calc.js).
const ORANGE = "#E8762D";
const ORANGE_DARK = "#C75F1F";
const CHARCOAL = "#2C2A28";
const CREAM = "#F9F9F8";
const BORDER = "rgba(44,42,40,.1)";
const STONE = "#6E6862";
const GREEN = "#177243";
const RED = "#B03024";
const AMBER = "#A94E16";
const COMPANIES = {
  subterra: { name: "Subterra Honduras", color: "#3E6A99" },
  geotecnica: { name: "Geotecnica Soluciones", color: "#2C5F5D" },
};
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// Hora/fecha actual en Tegucigalpa, calculada con Intl (independiente de la
// zona horaria configurada en la tablet).
const ahoraTegus = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Tegucigalpa",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const g = t => parts.find(p => p.type === t)?.value || "00";
  // hour12:false puede devolver "24" a medianoche en algunos motores.
  const h = Number(g("hour")) % 24;
  const m = Number(g("minute")), s = Number(g("second"));
  const fecha = `${g("year")}-${g("month")}-${g("day")}`;
  return {
    fecha,
    h, m, s,
    min: h * 60 + m,
    // Mismo formato que arrivalTimes de GeoTeam: hora SIN cero inicial.
    hora: `${h}:${String(m).padStart(2, "0")}`,
    dow: new Date(Number(g("year")), Number(g("month")) - 1, Number(g("day"))).getDay(),
  };
};
const quincenaDe = (fecha) => ({ periodo: fecha.slice(0, 7), quincena: Number(fecha.slice(8, 10)) <= 15 ? "1Q" : "2Q" });
const fechaLarga = (fecha, dow) => {
  const [y, m, d] = fecha.split("-").map(Number);
  return `${DIAS[dow].charAt(0).toUpperCase()}${DIAS[dow].slice(1)} ${d} de ${MESES[m - 1]} de ${y}`;
};
const hora12 = (h, m, s) => {
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { txt: `${h12}:${String(m).padStart(2, "0")}`, seg: String(s).padStart(2, "0"), ampm };
};
// Minutos desde medianoche de un "H:MM" / "HH:MM".
// ── UBICACIONES DE TABLET (21-ago-2026) ─────────────────────────────────
// Cada tablet de marcaje "es" una sede: la de administración marca en
// ADMINISTRACIÓN, la de Oscar en PLANTEL, y a futuro las de los ingenieros
// en su proyecto (se define en users.js con el campo `ubicacion`). GeoClock
// estampa la ubicación en cada marcaje, y Registros usa la lista de sedes
// con tablet para mostrar como NO MARCÓ a los asignados que no marcaron.
const sinAcentos = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const UBICACIONES_TABLET = [...new Set(USERS.flatMap(u => ubicacionesDeTablet(u)))];
const tabletDe = (label) => USERS.find(u => u.label === label) || null;
// ¿El proyecto asignado (short) pertenece a una sede con tablet?
const proyectoConTablet = (short) => {
  let p = sinAcentos(short);
  if (!p || p === "SIN PROYECTO") return false;
  // Desde el 28-oct-2026 el plantel se llama PLAN-TALLER: marca en la tablet
  // del PLANTEL (sin esto, Oscar Paz y el taller nunca salían como ausentes).
  if (p.startsWith("PLAN-TALLER")) p += " PLANTEL";
  return UBICACIONES_TABLET.some(u => p.includes(sinAcentos(u)));
};
// Ubicación de la tablet del usuario logueado (por su label en users.js).
const ubicacionDeUsuario = (label) => (USERS.find(u => u.label === label) || {}).ubicacion || "";

const minDe = (hhmm) => {
  const [h, m] = String(hhmm || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const normaliza = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const iniciales = (nombre) => {
  const p = String(nombre || "?").trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[1][0] : (p[0] || "?").slice(0, 2)).toUpperCase();
};
// ── Helpers de la vista Registros ──
// Lista de fechas "YYYY-MM-DD" del rango (inclusive), tope 120 días.
const fechasEnRango = (desde, hasta) => {
  const out = [];
  const [y1, m1, d1] = String(desde || "").split("-").map(Number);
  const [y2, m2, d2] = String(hasta || desde || "").split("-").map(Number);
  if (!y1 || !m1 || !d1) return out;
  let cur = new Date(y1, m1 - 1, d1);
  const fin = (y2 && m2 && d2) ? new Date(y2, m2 - 1, d2) : cur;
  let guard = 0;
  while (cur <= fin && guard++ < 120) {
    out.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`);
    cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
  }
  return out;
};
// Quincenas (periodo|Q) que cubre un rango de fechas — para saber qué keys
// gc-marks-* hay que cargar.
const quincenasDeRango = (desde, hasta) => {
  const seen = new Set();
  const out = [];
  fechasEnRango(desde, hasta).forEach(f => {
    const q = quincenaDe(f);
    const k = `${q.periodo}|${q.quincena}`;
    if (!seen.has(k)) { seen.add(k); out.push(q); }
  });
  return out;
};
// "7h 29m" a partir de horas decimales; null = "—".
const fmtHoras = (h) => {
  if (h == null || !Number.isFinite(h)) return "—";
  let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  if (mm === 60) { hh++; mm = 0; }
  return `${hh}h ${String(mm).padStart(2, "0")}m`;
};
// "Lun 18/08" para las filas del reporte.
const fmtDiaCorto = (fecha) => {
  const [y, m, d] = String(fecha).split("-").map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const dia = DIAS[dow] || "";
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1, 3)} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
};

// ── Cámara de la tablet (23-oct-2026) ──────────────────────────────────
// Vista previa de la cámara frontal mientras la persona marca; al confirmar
// se captura un cuadro (JPEG ~320 px, 10-25 KB) que se guarda en
// gc-foto-<markId>. Si no hay cámara o no dan permiso, el marcaje sigue
// (queda `sinFoto`) — la foto es evidencia, no candado.
const CamaraMarcaje = ({ camRef, onEstado }) => {
  const videoRef = useRef(null);
  const [estado, setEstado] = useState("pidiendo");   // pidiendo | lista | sin
  useEffect(() => {
    let stream = null, vivo = true;
    const arrancar = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setEstado("sin"); onEstado && onEstado(false); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        if (!vivo) { stream.getTracks().forEach(t => t.stop()); return; }
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => {}); }
        setEstado("lista"); onEstado && onEstado(true);
      } catch { setEstado("sin"); onEstado && onEstado(false); }
    };
    arrancar();
    if (camRef) camRef.current = {
      capturar: () => {
        const v = videoRef.current;
        if (!v || !v.videoWidth || estado === "sin") return null;
        try {
          const W = 320, H = Math.round(W * (v.videoHeight / v.videoWidth));
          const c = document.createElement("canvas"); c.width = W; c.height = H;
          const ctx = c.getContext("2d");
          // Espejo: así la foto queda como la ve la persona en la pantalla.
          ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(v, 0, 0, W, H);
          return c.toDataURL("image/jpeg", 0.7);
        } catch { return null; }
      },
    };
    return () => { vivo = false; if (stream) stream.getTracks().forEach(t => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div style={{ position: "relative", width: "100%", aspectRatio: "4 / 3", borderRadius: 16, overflow: "hidden", background: "#2C2A28" }}>
    <video ref={videoRef} muted playsInline autoPlay style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)", display: estado === "sin" ? "none" : "block" }} />
    {estado !== "lista" && <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, color: "rgba(255,255,255,.85)", fontSize: 13, fontWeight: 700, padding: 12, textAlign: "center" }}>
      {estado === "pidiendo" ? "Encendiendo la cámara…" : "Sin cámara: el marcaje queda sin foto"}
    </div>}
    {estado === "lista" && <div style={{ position: "absolute", left: 10, bottom: 8, padding: "4px 10px", borderRadius: 999, background: "rgba(0,0,0,.45)", color: "#fff", fontSize: 11.5, fontWeight: 700 }}>Mirá a la cámara: se toma la foto al registrar</div>}
  </div>;
};

// ── Pad de firma (canvas táctil) ──────────────────────────────────────
// A NIVEL DE MÓDULO (convención del proyecto: los forms definidos dentro
// del componente se remontan con cualquier re-render y pierden el trazo).
// `padRef.current` expone { clear, toDataURL, hasInk } al padre.
const SignaturePad = ({ padRef, onInk }) => {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const inkRef = useRef(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    // Fallbacks: en algunos montajes el efecto corre antes del layout y
    // clientWidth viene 0 — un canvas de 0px hace no-op el trazo y revienta
    // el export (drawImage con width 0). Con el fallback SIEMPRE hay lienzo.
    const w = canvas.clientWidth || canvas.offsetWidth || 640;
    const h = canvas.clientHeight || canvas.offsetHeight || 170;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = CHARCOAL;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const pos = (ev) => {
      const r = canvas.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    };
    const down = (ev) => { ev.preventDefault(); drawing.current = true; const p = pos(ev); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    const move = (ev) => {
      if (!drawing.current) return;
      ev.preventDefault();
      const p = pos(ev);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      if (!inkRef.current) { inkRef.current = true; onInk && onInk(true); }
    };
    const up = () => { drawing.current = false; };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    if (padRef) padRef.current = {
      clear: () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); inkRef.current = false; onInk && onInk(false); },
      hasInk: () => inkRef.current,
      toDataURL: () => {
        // Reescala a 320px de ancho para que la firma pese poco (~4-8 KB).
        // Lee el tamaño REAL actual del canvas (no el del closure) y protege
        // contra dimensiones 0 para que el export nunca reviente.
        const srcW = canvas.width || 1, srcH = canvas.height || 1;
        const out = document.createElement("canvas");
        out.width = 320;
        out.height = Math.max(1, Math.round(320 * (srcH / srcW)));
        const octx = out.getContext("2d");
        octx.fillStyle = "#fff";
        octx.fillRect(0, 0, out.width, out.height);
        octx.drawImage(canvas, 0, 0, out.width, out.height);
        // JPEG comprimido: una firma PNG salía ~180 KB (antialiasing) y dos
        // marcajes diarios de 40 personas llenan el localStorage de la
        // tablet en días. JPEG q0.8 sobre fondo blanco queda en ~5-15 KB.
        return out.toDataURL("image/jpeg", 0.8);
      },
    };
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <canvas ref={canvasRef} style={{ width: "100%", height: 170, background: "#fff", border: "1.5px dashed rgba(44,42,40,.25)", borderRadius: 14, touchAction: "none", cursor: "crosshair", display: "block" }} />;
};

// ── Módulo ────────────────────────────────────────────────────────────
// ── MI MARCAJE (3-nov-2026, Fernando y Oscar) ──
// Quien lleva `marcaPropia` en users.js marca SU entrada/salida desde su
// celular: misma pantalla de la persona (foto, firma, tardanza), pero solo
// para él, con GPS como evidencia (best-effort: sin permiso igual marca).
// Si su rol no es de GeoClock solo ve "Mi marcaje"; Oscar conserva además el
// reloj del plantel y Registros. En una tablet compartida "Mi marcaje" pide su
// clave la PRIMERA vez y el dispositivo queda recordado (localStorage).
const ROLES_RELOJ = ["admin", "coordinador", "tesoreria", "asistente_compras", "logistica", "marcaje"];
const pedirGPS = () => new Promise((res) => {
  if (!navigator.geolocation) return res(null);
  const t = setTimeout(() => res(null), 9000);
  navigator.geolocation.getCurrentPosition(
    (pos) => { clearTimeout(t); res({ lat: Math.round(pos.coords.latitude * 1e6) / 1e6, lng: Math.round(pos.coords.longitude * 1e6) / 1e6, precision: Math.round(pos.coords.accuracy || 0) }); },
    () => { clearTimeout(t); res(null); },
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
});

export default function GeoClockModule({ userRole = "admin", userName, userKey, userEmpId, onBack, onLogout, volverA = null }) {
  const [emps, setEmps] = useState([]);
  // JORNALES (24-nov-2026, Gerson: "que los jornales puedan marcar entrada y
  // salida en la tablet"): fichas de hr-jornaleros. No tienen cuadrilla ni
  // llegada tarde (se pagan al día); su sede sale del proyecto de su ficha.
  const [jornaleros, setJornaleros] = useState([]);
  const [cuads, setCuads] = useState([]);
  const [marks, setMarks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState(false);
  const [now, setNow] = useState(ahoraTegus());
  const yoUser = USERS.find(u => u.username === userKey) || null;
  const marcaPropia = !!yoUser?.marcaPropia;
  const soloMio = marcaPropia && !ROLES_RELOJ.includes(userRole);
  const [modoPropio, setModoPropio] = useState(soloMio);
  const [vinculos, setVinculos] = useState({});
  const [view, setView] = useState("search"); // search | person | done
  const [sel, setSel] = useState(null);
  const [search, setSearch] = useState("");
  const [tipoAccion, setTipoAccion] = useState("entrada");
  const [explicacion, setExplicacion] = useState("");
  const [tieneFirma, setTieneFirma] = useState(false);
  const [saving, setSaving] = useState(false);
  const [doneInfo, setDoneInfo] = useState(null);
  // Cache de fotos { fileId: dataUrl } — las mismas fotos de la ficha de
  // GeoTeam (cp-file-<id>). Se cargan en segundo plano DESPUÉS del primer
  // paint (patrón de HRModule) para no frenar la lista en la tablet; quedan
  // en memoria todo el día (la key cp-file- no cachea en localStorage).
  const [fotos, setFotos] = useState({});
  // Comentario opcional del marcaje de SALIDA (ej. "salgo del plantel a
  // proyecto La Cañada a terminar la jornada allá") — pedido 18-ago-2026.
  const [comentSalida, setComentSalida] = useState("");
  // ── Vista REGISTROS (reporte de entradas/salidas) ──
  const [regDesde, setRegDesde] = useState(() => ahoraTegus().fecha);
  const [regHasta, setRegHasta] = useState(() => ahoraTegus().fecha);
  const [regPersona, setRegPersona] = useState("");
  const [regProy, setRegProy] = useState("");
  const [regHoja, setRegHoja] = useState(false);   // hoja de filtros en el celular
  // Marcajes cargados por quincena para el reporte: { "periodo|Q": [...] }.
  const [regMarks, setRegMarks] = useState({});
  const [regLoading, setRegLoading] = useState(false);
  // Quincenas que NO se pudieron leer de la nube (el reporte estaría
  // incompleto): se muestra banner y se advierte antes de exportar.
  const [regErr, setRegErr] = useState([]);
  // Corrección MANUAL de marcajes olvidados (18-ago, caso de Ariel): Ana,
  // Gerson y la Lic. Carolina pueden colocar la entrada/salida que el
  // colaborador no marcó, con justificación OBLIGATORIA e historial.
  // corr = { empId, fecha, tipo, hora, justif } | null (modal cerrado).
  const [corr, setCorr] = useState(null);
  const [corrSaving, setCorrSaving] = useState(false);
  // Decisiones de RRHH sobre llegadas tarde (gc-tardies). GeoClock SOLO LEE
  // esta key (el único escritor es HRModule): sirve para pintar en Registros
  // si la tardanza fue aprobada (verde) o denegada (rojo).
  const [regTardies, setRegTardies] = useState([]);
  // Marcaje abierto en el modal de detalle/edición (con su historial).
  const [det, setDet] = useState(null);
  const [detSaving, setDetSaving] = useState(false);
  const [verHoy, setVerHoy] = useState(false);
  const padRef = useRef(null);
  const camRef = useRef(null);
  const [camOk, setCamOk] = useState(null);     // null = sin pedir · true · false
  const [ancho, setAncho] = useState(typeof window !== "undefined" ? window.innerWidth : 1200);
  const [filtroUbic, setFiltroUbic] = useState("");   // búsqueda: pill de ubicación
  const [letra, setLetra] = useState("");             // búsqueda: índice A–Z
  const idleTimer = useRef(null);
  // Un jornal visto como "persona" del reloj (mismos campos que una ficha de GeoTeam).
  const personasJornal = useMemo(() => (jornaleros || []).filter(j => j && j.id && j.fullName).map(j => ({
    ...j, company: j.company || (esSV ? "subterra" : "geotecnica"), position: j.position || "Jornal",
    department: "Jornales", esJornal: true, status: j.status === "inactive" ? "inactive" : "active",
    proyecto: proyectoDeJornalEnTablet(tabletDe(userName), j) || j.proyecto || "",
    project: proyectoDeJornalEnTablet(tabletDe(userName), j) || j.proyecto || "",
  })), [jornaleros, userName]);
  // Todos los que pueden tener marcajes: fichas de GeoTeam + jornales.
  const personas = useMemo(() => [...emps, ...personasJornal], [emps, personasJornal]);

  // Reloj en vivo (1 tick por segundo, zona Tegucigalpa)
  useEffect(() => {
    const t = setInterval(() => setNow(ahoraTegus()), 1000);
    return () => clearInterval(t);
  }, []);

  const q = quincenaDe(now.fecha);
  const marksKey = gcMarkKey(q.periodo, q.quincena);

  const loadAll = async () => {
    try {
      const [e, cq, mk] = await Promise.all([
        store.get("hr-emps5"),
        store.get("hr-cuad"),
        store.get(marksKey),
      ]);
      if (Array.isArray(e)) setEmps(e);
      if (Array.isArray(cq)) setCuads(cq);
      // Jornales: best-effort (si la nube no responde, se queda con lo que había).
      try { const jn = await store.getCloud(KEY_JORNALEROS); if (Array.isArray(jn)) setJornaleros(jn); } catch { /* sin jornales */ }
      if (marcaPropia) { try { const v = await store.getCloud(KEY_VINCULOS); if (v && typeof v === "object") setVinculos(v); } catch { /* por nombre */ } }
      setMarks(Array.isArray(mk) ? mk : []);
      setLoadErr(!Array.isArray(e) || e.length === 0);
    } catch {
      setLoadErr(true);
    } finally {
      setLoaded(true);
    }
  };
  useEffect(() => { loadAll(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [marksKey]);
  // Refresco al volver el foco a la pestaña (la tablet queda abierta todo el día)
  useEffect(() => {
    const onFocus = () => loadAll();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marksKey]);

  // Kiosk: si alguien deja la pantalla de persona abierta, vuelve sola.
  // El timer se REINICIA con cualquier actividad (tocar, firmar, escribir) —
  // sin esto, a alguien firmando despacio se le borraba todo a los 120s.
  useEffect(() => {
    const arm = () => {
      clearTimeout(idleTimer.current);
      if (view === "person") idleTimer.current = setTimeout(() => reset(), 120000);
      if (view === "done") idleTimer.current = setTimeout(() => reset(), 7000);
      // Kiosk: la vista Registros también vuelve sola al marcaje (si queda
      // abierta, la tablet no muestra el buscador y el polling se congela).
      if (view === "registros" && (userRole === "logistica" || userRole === "asistente_compras" || userRole === "marcaje")) {
        idleTimer.current = setTimeout(() => reset(), 180000);
      }
    };
    arm();
    const onActivity = () => { if (view === "person" || view === "registros") arm(); };
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    return () => {
      clearTimeout(idleTimer.current);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, sel?.id]);
  // La tablet kiosk nunca pierde el foco (queda abierta todo el día), así que
  // el listener de focus no alcanza: polling suave cada 3 min refresca
  // cuadrillas (candado) y marcajes hechos en la OTRA tablet.
  useEffect(() => {
    const t = setInterval(() => { if (view === "search") loadAll(); }, 180000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, marksKey]);
  // Fotos de los ACTIVOS en segundo plano, una vez cargada la lista — solo
  // las que falten en el cache (mismo patrón que HRModule). No bloquea el
  // primer paint: la card muestra iniciales y la foto aparece al llegar.
  useEffect(() => {
    const faltan = [];
    const vistos = new Set();
    for (const e of personas) {
      const fid = e.status === "active" ? e.photo?.fileId : null;
      if (fid && !fotos[fid] && !vistos.has(fid)) { vistos.add(fid); faltan.push(fid); }
    }
    if (!faltan.length) return;
    (async () => {
      const results = await Promise.all(faltan.map(async (fid) => {
        try { const f = await store.get(`cp-file-${fid}`); return [fid, f?.dataUrl || null]; }
        catch { return [fid, null]; }
      }));
      setFotos(prev => {
        const next = { ...prev };
        let changed = false;
        for (const [fid, url] of results) if (url && !next[fid]) { next[fid] = url; changed = true; }
        return changed ? next : prev;
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personas]);
  // Vista Registros: carga los marcajes de TODAS las quincenas que cubre el
  // rango elegido (lectura directa a nube para ver lo último; si una key
  // falla se queda con lo que hubiera en cache de la sesión).
  useEffect(() => {
    if (view !== "registros") return;
    const qs = quincenasDeRango(regDesde, regHasta).slice(0, 9); // tope ~4.5 meses
    if (!qs.length) return;
    let vivo = true;
    (async () => {
      setRegLoading(true);
      const fallas = [];
      try {
        const entries = await Promise.all(qs.map(async ({ periodo, quincena }) => {
          const k = `${periodo}|${quincena}`;
          try {
            const mk = await store.getCloud(gcMarkKey(periodo, quincena));
            return [k, Array.isArray(mk) ? mk : []];
          } catch {
            // Sin nube: NO mostrar el reporte como si estuviera completo.
            // Para la quincena ACTUAL, caer al estado vivo del reloj (marks).
            fallas.push(`${quincena} ${periodo}`);
            const esActual = periodo === q.periodo && quincena === q.quincena;
            return [k, regMarks[k] || (esActual ? marks : [])];
          }
        }));
        // Decisiones de RRHH (aprobada/denegada) para colorear las tardanzas.
        let tds = [];
        try { const t = await store.getCloud("gc-tardies"); tds = Array.isArray(t) ? t : []; }
        catch { tds = []; }
        if (vivo) {
          setRegMarks(prev => ({ ...prev, ...Object.fromEntries(entries) }));
          setRegTardies(tds);
          setRegErr(fallas);
        }
      } finally { if (vivo) setRegLoading(false); }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, regDesde, regHasta]);
  // ── Cálculo del reporte (memoizado: el reloj re-renderiza cada segundo y
  // sin esto un rango de 120 días × 40 personas se recalcularía por tick) ──
  const regData = useMemo(() => {
    const hoyF = now.fecha;
    const fechas = fechasEnRango(regDesde, regHasta);
    // fechasEnRango tiene tope 120 días: si el rango pedido es más largo,
    // avisar en vez de exportar un reporte incompleto en silencio.
    const truncado = fechas.length > 0 && fechas[fechas.length - 1] < regHasta ? fechas[fechas.length - 1] : null;
    const proyectoDe = (emp, fecha) => {
      const { periodo, quincena } = quincenaDe(fecha);
      const cu = cuads.find(c => c && c.company === emp.company && c.periodo === periodo && c.quincena === quincena);
      return (cu?.assignments || {})[emp.id] || emp.project || "SIN PROYECTO";
    };
    const rowsAll = [];
    fechas.forEach(fecha => {
      const q2 = quincenaDe(fecha);
      const arr = regMarks[`${q2.periodo}|${q2.quincena}`] || [];
      const delDia = arr.filter(mk => mk && mk.fecha === fecha);
      [...new Set(delDia.map(mk => mk.empId))].forEach(eid => {
        // Empleado borrado de hr-emps5: sus horas NO pueden desaparecer del
        // reporte — el mark trae nombre y empresa, se arma una ficha sintética.
        const emp = personas.find(e => e.id === eid)
          || { id: eid, fullName: `${(delDia.find(mk => mk.empId === eid) || {}).empNombre || "(desconocido)"} (baja)`, company: (delDia.find(mk => mk.empId === eid) || {}).company || "", project: "", status: "inactive" };
        if (regPersona && eid !== regPersona) return;
        const entradas = delDia.filter(mk => mk.empId === eid && mk.tipo === "entrada").sort((a, b) => (a.min || 0) - (b.min || 0));
        const salidas = delDia.filter(mk => mk.empId === eid && mk.tipo === "salida").sort((a, b) => (b.min || 0) - (a.min || 0));
        const ent = entradas[0] || null, sal = salidas[0] || null;
        // Guards NaN: min podría faltar en un mark corrupto/editado a mano.
        const eMin = Number.isFinite(ent?.min) ? ent.min : null;
        const sMin = Number.isFinite(sal?.min) ? sal.min : null;
        let brutas = null, almuerzo = 0, netas = null;
        if (eMin != null && sMin != null && sMin > eMin) {
          brutas = (sMin - eMin) / 60;
          almuerzo = (eMin <= 12 * 60 && sMin >= 13 * 60) ? 1 : 0;
          netas = Math.max(0, brutas - almuerzo);
        }
        // Estado HONESTO cuando no hay total: "en curso" SOLO hoy; un día
        // pasado sin salida es "sin salida"; entrada+salida incoherentes
        // (mismo minuto, o turno que cruzó medianoche) = "marcas inválidas".
        // Día CERRADO = ya pasó (el reloj solo marca el día en curso, tope
        // 11:59 PM). En un día cerrado: sin salida = "NO MARCÓ"; sin entrada
        // = "NO MARCÓ" (la regla de negocio: sin entrada al cierre de la
        // jornada se entiende como NO SE PRESENTÓ — el NSP va en GeoTeam).
        const cerrado = fecha < hoyF;
        const estado = netas != null ? null
          : sal && ent ? "marcas inválidas"
          : !sal && ent ? (fecha === hoyF ? "en curso" : "—") : "—";
        rowsAll.push({ fecha, emp, proy: proyectoDe(emp, fecha), ent, sal, brutas, almuerzo, netas, estado, cerrado });
      });
      // ── AUSENTES DE LAS SEDES CON TABLET (21-ago-2026, caso José Miguel) ──
      // Antes el reporte solo listaba a quienes marcaron: el que no vino era
      // invisible y no había cómo ponerle marcaje manual desde acá. Ahora, en
      // días CERRADOS donde la tablet SÍ operó (hubo entradas), los activos
      // asignados por cuadrilla a una sede con tablet (PLANTEL,
      // ADMINISTRACIÓN, y los proyectos que se sumen en users.js) que no
      // tienen ningún marcaje aparecen con NO MARCÓ en entrada y salida —
      // listos para el ➕ de marcaje manual, o para confirmar el NSP en la
      // hoja de GeoTeam. Si nadie marcó ese día (tablet apagada), no se
      // inventa nada.
      // HOY también salen (3-nov-2026, Gerson: "quiero ver a todos los que
      // no marcaron") como "Sin marcar": el día sigue abierto, así que no es
      // todavía un "No se presentó".
      const cerradoDia = fecha < hoyF;
      if (fecha <= hoyF && delDia.some(mk => mk && mk.tipo === "entrada")) {
        const marcaron = new Set(delDia.map(mk => mk.empId));
        personas.forEach(e => {
          if (e.status !== "active" || marcaron.has(e.id)) return;
          if (e.noMarca) return;   // no requiere marcaje: no es un ausente
          if (regPersona && e.id !== regPersona) return;
          const proy = proyectoDe(e, fecha);
          if (!proyectoConTablet(proy)) return;
          rowsAll.push({ fecha, emp: e, proy, ent: null, sal: null, brutas: null, almuerzo: 0, netas: null, estado: "—", cerrado: cerradoDia, ausente: true });
        });
      }
    });
    // El filtro de proyecto activo SIEMPRE está en las opciones (si no, al
    // cambiar el rango el select quedaba "huérfano" en blanco).
    const proyOpciones = [...new Set([...rowsAll.map(r => r.proy), ...(regProy ? [regProy] : [])])].sort();
    const rows = (regProy ? rowsAll.filter(r => r.proy === regProy) : rowsAll)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.ausente ? 1 : 0) - (b.ausente ? 1 : 0) || String(a.emp.fullName).localeCompare(String(b.emp.fullName)));
    const grupos = {};
    rows.forEach(r => { (grupos[r.proy] = grupos[r.proy] || []).push(r); });
    const totNetas = rows.reduce((s, r) => s + (r.netas || 0), 0);
    const totTardes = rows.filter(r => r.ent && r.ent.tarde).length;
    const totAusentes = rows.filter(r => r.ausente).length;
    return { rows, grupos, proyOpciones, totNetas, totTardes, totAusentes, truncado };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regMarks, regDesde, regHasta, regPersona, regProy, personas, cuads, now.fecha]);

  useEffect(() => { const f = () => setAncho(window.innerWidth); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);

  const reset = () => {
    setView("search"); setSel(null); setSearch(""); setExplicacion("");
    setTieneFirma(false); setDoneInfo(null); setTipoAccion("entrada"); setComentSalida("");
    if (soloMio) { if (yo) seleccionar(yo); } else setModoPropio(false);
  };

  // Los que no requieren marcaje (jefaturas) no salen en el reloj: no tienen
  // por qué marcar y solo estorbaban en la búsqueda.
  // + los jornales del proyecto que cubre esta tablet (PLAN-TALLER en el plantel).
  const jornalesAqui = useMemo(() => { const ids = new Set(jornalesDeTablet(tabletDe(userName), jornaleros).map(j => j.id)); return personasJornal.filter(j => ids.has(j.id)); }, [jornaleros, personasJornal, userName]);
  const activos = [...emps.filter(e => e.status === "active" && !e.noMarca), ...(soloMio ? [] : jornalesAqui)];
  const resultados = (search.trim().length >= 1
    ? activos.filter(e => normaliza(e.fullName).includes(normaliza(search)))
    : activos
  ).slice().sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));

  const marksHoy = marks.filter(mk => mk && mk.fecha === now.fecha);
  const marksDe = (empId) => marksHoy.filter(mk => mk.empId === empId);
  const entradaDe = (empId) => marksDe(empId).find(mk => mk.tipo === "entrada") || null;
  const salidaDe = (empId) => marksDe(empId).find(mk => mk.tipo === "salida") || null;

  // Candado de cuadrilla: sin distribución de la quincena ACTUAL para la
  // empresa del colaborador, no hay marcaje.
  const cuadrillaOk = (emp) => !!emp?.esJornal || cuads.some(c => c && c.company === emp.company && c.periodo === q.periodo && c.quincena === q.quincena);
  // Proyecto asignado en la cuadrilla de esta quincena (para la ubicación del marcaje).
  const asignacionDe = (emp) => { const c = cuads.find(x => x && x.company === emp.company && x.periodo === q.periodo && x.quincena === q.quincena); return (c?.assignments || {})[emp.id] || ""; };
  const ubicacionDe = (emp) => emp?.esJornal ? sedeDeJornal(tabletDe(userName), emp.proyecto) : ubicacionDeMarcaje(tabletDe(userName), emp, asignacionDe(emp));
  const yo = marcaPropia ? vincularEmpleado({ username: userKey, label: userName, empId: userEmpId }, emps, vinculos).emp : null;
  // Solo "Mi marcaje" (Fernando): al cargar entra directo a su pantalla.
  useEffect(() => {
    if (soloMio && loaded && yo && !sel) seleccionar(yo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soloMio, loaded, yo?.id]);

  const selEmp = sel ? personas.find(e => e.id === sel.id) || sel : null;
  const horario = selEmp ? horarioDe(selEmp) : HORARIOS.plantel;
  const entradaMin = selEmp ? minDe(horario.entrada) : minDe("7:00");
  // Atraso EFECTIVO: se cuenta desde que vence la tolerancia, no desde la
  // hora de entrada (fix 19-ago-2026). Horario 8:00 + 15 min de gracia →
  // quien marca 8:20 llegó 5 min tarde, y eso es lo que se le descuenta.
  const minTarde = Math.max(0, now.min - (entradaMin + TOLERANCIA_MIN));
  // Domingos y feriados NO tienen "llegada tarde": son días pagados por ley
  // (trabajarlos es DT/TF, decidido por RRHH) — el reloj solo deja constancia.
  const esDomFer = now.dow === 0 || esFeriadoQuincena(q.periodo, Number(now.fecha.slice(8, 10)));
  // Los jornales se pagan al día: no tienen llegada tarde (la hora queda igual en el marcaje).
  const esTarde = tipoAccion === "entrada" && !esDomFer && !selEmp?.esJornal && now.min > entradaMin + TOLERANCIA_MIN;

  const seleccionar = async (e) => {
    setSel(e); setView("person"); setExplicacion(""); setTieneFirma(false); setComentSalida("");
    setTipoAccion(entradaDe(e.id) ? "salida" : "entrada");
    // Si el candado está cerrado según el estado local, re-chequear con la
    // NUBE antes de bloquear: RRHH pudo haber creado la cuadrilla hace un
    // rato y la tablet kiosk (que nunca pierde el foco) no se enteró.
    if (!cuadrillaOk(e)) {
      try {
        const cqFresh = await store.getCloud("hr-cuad");
        if (Array.isArray(cqFresh)) setCuads(cqFresh);
      } catch { /* sin nube: se queda con lo local */ }
    }
    if (e.photo?.fileId) {
      // Prioridad: si la foto del seleccionado aún no llegó del bulk, traerla ya.
      if (!fotos[e.photo.fileId]) {
        try { const f = await store.get(`cp-file-${e.photo.fileId}`); if (f?.dataUrl) setFotos(prev => ({ ...prev, [e.photo.fileId]: f.dataUrl })); } catch { /* sin foto */ }
      }
    }
  };

  // ── Guardado robusto del marcaje ──
  const unionById = (a, b) => {
    const by = {};
    [...(a || []), ...(b || [])].forEach(x => { if (x && x.id) by[x.id] = x; });
    return Object.values(by);
  };
  const registrar = async () => {
    if (saving || !selEmp) return;
    if (!padRef.current?.hasInk()) return alert("Falta tu firma — firmá en el recuadro para registrar.");
    if (esTarde && !explicacion.trim()) return alert("Llegaste tarde: contanos brevemente por qué. Tu explicación va a RRHH para que decidan si se otorga el permiso.");
    if (!cuadrillaOk(selEmp)) return alert("No hay distribución de cuadrilla para esta quincena. Avisale a RRHH.");
    if (tipoAccion === "entrada" && entradaDe(selEmp.id)) return alert(`Ya registraste tu ENTRADA hoy a las ${entradaDe(selEmp.id).hora}.`);
    if (tipoAccion === "salida" && salidaDe(selEmp.id)) return alert(`Ya registraste tu SALIDA hoy a las ${salidaDe(selEmp.id).hora}.`);
    setSaving(true);
    try {
      const t = ahoraTegus(); // re-lee la hora al confirmar (no la del render)
      const tDomFer = t.dow === 0 || esFeriadoQuincena(t.fecha.slice(0, 7), Number(t.fecha.slice(8, 10)));
      const tarde = tipoAccion === "entrada" && !tDomFer && !selEmp.esJornal && t.min > entradaMin + TOLERANCIA_MIN;
      // Borde de la tolerancia: si entre el render y el click se cruzó el
      // límite (7:10:59 → 7:11), la validación del render dejó pasar una
      // tardanza SIN explicación. Se re-valida con la hora fresca.
      if (tarde && !explicacion.trim()) {
        setNow(t); // re-render: aparece el panel ámbar con el textarea
        alert("Justo se pasó la tolerancia — contanos brevemente por qué llegás tarde y volvé a tocar Registrar.");
        return;
      }
      // La key se calcula desde la hora RELEÍDA al confirmar (no la del
      // render): si el marcaje cae justo al cruzar de quincena/medianoche,
      // el mark va a la quincena de SU fecha (evita marks huérfanos).
      const kq = quincenaDe(t.fecha);
      const keyAtSave = gcMarkKey(kq.periodo, kq.quincena);
      // 1) Leer la NUBE primero (aborta acá si no hay señal — así tampoco se
      //    sube una firma huérfana) y re-chequear duplicados contra ELLA:
      //    el estado local de una tablet kiosk puede estar viejo y no saber
      //    que la OTRA tablet ya registró a esta persona.
      let cloudArr;
      try { const c = await store.getCloud(keyAtSave); cloudArr = Array.isArray(c) ? c : []; }
      catch { alert("No hay conexión con la nube — el marcaje NO se registró. Avisale al encargado y volvé a intentar."); return; }
      const dup = cloudArr.find(x => x && x.empId === selEmp.id && x.fecha === t.fecha && x.tipo === tipoAccion);
      if (dup) {
        if (keyAtSave === marksKey) setMarks(cloudArr);
        alert(`Ya registraste tu ${tipoAccion.toUpperCase()} hoy a las ${dup.hora}${dup.registradoPor ? ` (tablet de ${dup.registradoPor})` : ""}. No hace falta marcar de nuevo.`);
        return;
      }
      const id = uid();
      const nowIso = new Date().toISOString();
      // 2) Firma (si falla, no queda un marcaje sin firma)
      const firmaOk = await store.set(`gc-firma-${id}`, {
        dataUrl: padRef.current.toDataURL(),
        empId: selEmp.id, fecha: t.fecha, tipo: tipoAccion, createdAt: nowIso,
      });
      if (!firmaOk) { alert("No se pudo guardar la firma en la nube. Revisá la señal y volvé a intentar — NO se registró nada."); return; }
      // 2b) Foto automática de la tablet (evidencia de que marcó la persona).
      const fotoData = camRef.current?.capturar?.() || null;
      const propio = modoPropio && yo && selEmp.id === yo.id;
      const gps = propio ? await pedirGPS() : null;
      if (fotoData) {
        const fotoOk = await store.set(`gc-foto-${id}`, { dataUrl: fotoData, empId: selEmp.id, fecha: t.fecha, tipo: tipoAccion, createdAt: nowIso });
        if (!fotoOk) { alert("No se pudo guardar la foto en la nube. Revisá la señal y volvé a intentar — NO se registró nada."); return; }
      }
      // 3) Marcaje: SOLO nube + el mark nuevo. El estado local de React NO
      //    entra al merge — si un admin borró un marcaje desde la nube, la
      //    union con `marks` viejo lo resucitaría.
      const mark = {
        id,
        empId: selEmp.id,
        empNombre: selEmp.fullName,
        company: selEmp.company,
        fecha: t.fecha,
        hora: t.hora,
        min: t.min,
        tipo: tipoAccion,
        tarde,
        minTarde: tarde ? Math.max(0, t.min - (entradaMin + TOLERANCIA_MIN)) : 0,
        horarioEntrada: horario.entrada,
        explicacion: tarde ? explicacion.trim() : "",
        // Comentario opcional de la SALIDA (ej. "salgo del plantel a proyecto")
        comentario: tipoAccion === "salida" ? comentSalida.trim() : "",
        firmaId: id,
        fotoId: fotoData ? id : null,
        sinFoto: !fotoData,
        registradoPor: userName || "GeoClock",
        // La ubicación la decide la PERSONA (cuadrilla o departamento), no
        // la tablet: la de la pared cubre administración y plantel. Desde su
        // propia cuenta (Mi marcaje) queda "SU DISPOSITIVO" + el GPS.
        ubicacion: propio ? "SU DISPOSITIVO" : ubicacionDe(selEmp),
        // Jornal: lo lee la hoja de jornales (la entrada pone el día en 1).
        ...(selEmp.esJornal ? { jornal: true, proyecto: selEmp.proyecto || "" } : {}),
        ...(propio ? { marcaPropia: true, gps: gps || null, sinGps: !gps } : {}),
        ts: nowIso,
        createdAt: nowIso,
      };
      let next = [...unionById(cloudArr, [mark])];
      let ok = await store.set(keyAtSave, next);
      // VERIFY (+1 reintento): el marcaje debe estar en la nube. Cubre la
      // carrera de dos tablets escribiendo con segundos de diferencia.
      let verified = false;
      for (let intento = 0; intento < 2 && ok; intento++) {
        try {
          const back = await store.getCloud(keyAtSave);
          if (Array.isArray(back) && back.some(x => x && x.id === id)) { verified = true; if (keyAtSave === marksKey) setMarks(back); break; }
          // No está: alguien escribió encima — re-merge y reintentar una vez.
          next = [...unionById(Array.isArray(back) ? back : [], next)];
          if (!next.some(x => x.id === id)) next.push(mark);
          ok = await store.set(keyAtSave, next);
        } catch { break; }
      }
      if (!ok || !verified) {
        alert("El marcaje NO se pudo verificar en la nube. Volvé a intentarlo — si sigue fallando, avisale a RRHH.");
        return;
      }
      setDoneInfo({ tipo: tipoAccion, hora: t.hora, tarde, minTarde: mark.minTarde, nombre: selEmp.fullName.split(" ").slice(0, 2).join(" ") });
      setView("done");
    } finally {
      setSaving(false);
    }
  };

  // ── Corrección MANUAL de marcajes (18-ago-2026, caso de Ariel) ──
  // Solo Ana (asistente_compras), Gerson (admin/coordinador) y la Lic.
  // Carolina (tesoreria). Coloca la ENTRADA o SALIDA que el colaborador no
  // marcó, con justificación OBLIGATORIA; el mark queda manual:true con
  // historial (quién, cuándo, por qué, y que el colaborador NO marcó).
  const puedeCorregir = userRole === "admin" || userRole === "coordinador" || userRole === "tesoreria" || userRole === "asistente_compras";
  const guardarMarcaManual = async () => {
    if (corrSaving || !corr) return;
    const emp = personas.find(e => e.id === corr.empId);
    if (!emp) return alert("Elegí al colaborador.");
    const hoyF = ahoraTegus().fecha;
    if (!corr.fecha || corr.fecha > hoyF) return alert("La fecha no puede ser futura.");
    const [hh, mm] = String(corr.hora || "").split(":").map(Number);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return alert("Poné la hora (ej. 16:00).");
    if (String(corr.justif || "").trim().length < 3) return alert("La justificación es OBLIGATORIA — queda en el historial del marcaje.");
    setCorrSaving(true);
    try {
      const q2 = quincenaDe(corr.fecha);
      const key = gcMarkKey(q2.periodo, q2.quincena);
      let cloudArr;
      try { const c = await store.getCloud(key); cloudArr = Array.isArray(c) ? c : []; }
      catch { alert("No hay conexión con la nube — no se guardó nada. Reintentá."); return; }
      const dup = cloudArr.find(x => x && x.empId === corr.empId && x.fecha === corr.fecha && x.tipo === corr.tipo);
      if (dup) { alert(`Ya existe una ${corr.tipo.toUpperCase()} de ${emp.fullName} ese día (${dup.hora}${dup.manual ? ", manual" : ""}). Quitala primero si está mal.`); return; }
      const nowIso = new Date().toISOString();
      const id = uid();
      const hora = `${hh}:${String(mm).padStart(2, "0")}`;
      const mark = {
        id, empId: emp.id, empNombre: emp.fullName, company: emp.company,
        fecha: corr.fecha, hora, min: hh * 60 + mm, tipo: corr.tipo,
        // Manual NUNCA genera tardanza: es una corrección administrativa con
        // justificación de RRHH, no un marcaje del colaborador.
        tarde: false, minTarde: 0, horarioEntrada: horarioDe(emp).entrada,
        explicacion: "", comentario: "",
        ...(emp.esJornal ? { jornal: true, proyecto: emp.proyecto || "" } : {}),
        manual: true, justificacion: String(corr.justif).trim(), editadoPor: userName || "RRHH",
        historial: [{ accion: `${corr.tipo} colocada MANUALMENTE (el colaborador no marcó)`, por: userName || "RRHH", justificacion: String(corr.justif).trim(), fecha: hoyF, at: nowIso }],
        firmaId: null, registradoPor: userName || "RRHH", ts: nowIso, createdAt: nowIso,
      };
      let next = [...unionById(cloudArr, [mark])];
      const ok = await store.set(key, next);
      let verified = false;
      try { const back = await store.getCloud(key); if (Array.isArray(back) && back.some(x => x && x.id === id)) { verified = true; next = back; } } catch { verified = false; }
      if (!ok || !verified) { alert("No se pudo VERIFICAR el guardado en la nube — reintentá."); return; }
      setRegMarks(prev => ({ ...prev, [`${q2.periodo}|${q2.quincena}`]: next }));
      if (key === marksKey) setMarks(next);
      setCorr(null);
      alert(`${corr.tipo === "entrada" ? "ENTRADA" : "SALIDA"} manual guardada para ${emp.fullName} — ${corr.fecha} a las ${hora}. Quedó en el historial con tu justificación.`);
    } finally { setCorrSaving(false); }
  };
  const borrarMarcaManual = async (mk) => {
    if (!puedeCorregir || !mk.manual) return;
    if (!confirm(`¿Quitar la ${mk.tipo.toUpperCase()} MANUAL de ${mk.empNombre} (${mk.fecha} · ${mk.hora})?\n\nJustificación original: "${mk.justificacion || "—"}"\n\nPodés volver a colocarla con la hora correcta (queda nuevo historial).`)) return;
    const q2 = quincenaDe(mk.fecha);
    const key = gcMarkKey(q2.periodo, q2.quincena);
    let cloudArr;
    try { const c = await store.getCloud(key); cloudArr = Array.isArray(c) ? c : []; }
    catch { return alert("Sin conexión con la nube — no se quitó nada."); }
    const next = cloudArr.filter(x => x && x.id !== mk.id);
    const ok = await store.set(key, next);
    let verified = false;
    try { const back = await store.getCloud(key); verified = Array.isArray(back) && !back.some(x => x && x.id === mk.id); } catch { verified = false; }
    if (!ok || !verified) return alert("No se pudo verificar — reintentá.");
    setRegMarks(prev => ({ ...prev, [`${q2.periodo}|${q2.quincena}`]: next }));
    if (key === marksKey) setMarks(next);
    setDet(null);
  };

  // ── Tardanzas: decisión de RRHH y minutos EFECTIVOS ──
  // La decisión vive en gc-tardies (la escribe GeoTeam). Un registro en
  // estado "pendiente" (o sin registro) sigue sin decidir.
  const decisionDe = (mk) => {
    if (!mk || !mk.tarde) return null;
    const t = (regTardies || []).find(x => x && x.markId === mk.id);
    return t && (t.estado === "aprobada" || t.estado === "denegada") ? t : null;
  };
  // Minutos tarde recalculados desde la hora marcada y el horario del propio
  // marcaje: los guardados antes del 19-ago-2026 traen la cuenta vieja (desde
  // la hora de entrada en vez de desde el fin de la tolerancia).
  const minTardeMk = (mk) => {
    if (!mk || !mk.tarde) return 0;
    const emp = personas.find(e => e.id === mk.empId);
    return minTardeDe(mk.hora, mk.horarioEntrada || horarioDe(emp).entrada);
  };
  // Estado visual de una entrada tarde: verde si RRHH la aprobó (justificada,
  // día completo), rojo si la denegó (se descuenta), ámbar si está pendiente.
  const estiloTarde = (mk) => {
    const dec = decisionDe(mk);
    if (!dec) return { bg: "#F3E9DC", fg: "#7A5230", txt: "por decidir", hora: AMBER };
    if (dec.estado === "aprobada") return { bg: "#DCF3E4", fg: GREEN, txt: "justificada", hora: GREEN };
    return { bg: "rgba(192,57,43,.08)", fg: RED, txt: "se descuenta", hora: RED };
  };

  // Abre el detalle de un marcaje (lo ven TODOS los roles; editar solo
  // quienes pueden corregir). Trae la firma bajo demanda si tiene.
  const abrirDetalle = (mk) => {
    if (!mk) return;
    setDet({ mk, hora: mk.hora || "", comentario: mk.comentario || "", justif: "", firma: undefined, foto: mk.fotoId ? undefined : null });
    if (mk.fotoId) {
      (async () => {
        try { const f = await store.get(`gc-foto-${mk.fotoId}`); setDet(d => (d && d.mk.id === mk.id ? { ...d, foto: f?.dataUrl || null } : d)); }
        catch { setDet(d => (d && d.mk.id === mk.id ? { ...d, foto: null } : d)); }
      })();
    }
    if (mk.firmaId) {
      (async () => {
        try { const f = await store.get(`gc-firma-${mk.firmaId}`); setDet(d => (d && d.mk.id === mk.id ? { ...d, firma: f?.dataUrl || null } : d)); }
        catch { setDet(d => (d && d.mk.id === mk.id ? { ...d, firma: null } : d)); }
      })();
    }
  };

  // ── Editar un marcaje existente (hora / comentario) con historial ──
  // Cualquier cambio queda registrado en mk.historial: quién, cuándo, qué
  // cambió y por qué. Al mover la hora de una ENTRADA se recalcula si sigue
  // siendo tarde y cuántos minutos, con el horario del colaborador.
  const guardarEdicion = async () => {
    if (!det || !puedeCorregir) return;
    const mk = det.mk;
    const nuevaHora = String(det.hora || "").trim();
    const justif = String(det.justif || "").trim();
    if (!/^\d{1,2}:\d{2}$/.test(nuevaHora)) return alert("Poné una hora válida (formato 24 h, ej. 7:05 o 16:30).");
    const [nh, nm] = nuevaHora.split(":").map(Number);
    if (!(nh >= 0 && nh <= 23 && nm >= 0 && nm <= 59)) return alert("Hora fuera de rango.");
    const nuevoComent = mk.tipo === "salida" ? String(det.comentario || "").trim() : (mk.comentario || "");
    const cambioHora = nuevaHora !== mk.hora;
    const cambioComent = nuevoComent !== (mk.comentario || "");
    if (!cambioHora && !cambioComent) return alert("No cambiaste nada.");
    if (justif.length < 3) return alert("Escribí la justificación del cambio (queda en el historial).");
    setDetSaving(true);
    try {
      const q2 = quincenaDe(mk.fecha);
      const key = gcMarkKey(q2.periodo, q2.quincena);
      let cloudArr;
      try { const c = await store.getCloud(key); cloudArr = Array.isArray(c) ? c : []; }
      catch { setDetSaving(false); return alert("Sin conexión con la nube — no se guardó nada. Reintentá."); }
      const actual = cloudArr.find(x => x && x.id === mk.id);
      if (!actual) { setDetSaving(false); return alert("Ese marcaje ya no existe en la nube (alguien lo borró). Cerrá y volvé a abrir Registros."); }
      const emp = personas.find(e => e.id === mk.empId);
      const horarioEnt = actual.horarioEntrada || horarioDe(emp).entrada;
      const esDomFer = (() => {
        const d = new Date(`${mk.fecha}T12:00:00`);
        return d.getDay() === 0 || esFeriadoQuincena(mk.fecha.slice(0, 7), Number(mk.fecha.slice(8, 10)));
      })();
      const minNuevo = nh * 60 + nm;
      // Una marca MANUAL nunca genera tardanza (la colocó RRHH, no el reloj).
      const tardeNuevo = actual.tipo === "entrada" && !actual.manual && !actual.jornal && !esDomFer
        && minNuevo > (minDe(horarioEnt) + TOLERANCIA_MIN);
      const acciones = [];
      if (cambioHora) acciones.push(`hora ${actual.tipo} corregida: ${actual.hora} → ${nuevaHora}`);
      if (cambioComent) acciones.push(`comentario de salida ${actual.comentario ? "modificado" : "agregado"}`);
      const entrada = {
        accion: acciones.join(" · "), por: userName, justificacion: justif,
        fecha: ahoraTegus().fecha, at: new Date().toISOString(),
        antes: { hora: actual.hora, comentario: actual.comentario || "" },
      };
      const editado = {
        ...actual, hora: nuevaHora, min: minNuevo, comentario: nuevoComent,
        tarde: tardeNuevo, minTarde: tardeNuevo ? minTardeDe(nuevaHora, horarioEnt) : 0,
        editadoPor: userName, editadoAt: entrada.at,
        historial: [...(Array.isArray(actual.historial) ? actual.historial : []), entrada],
      };
      const next = cloudArr.map(x => (x && x.id === mk.id ? editado : x));
      const ok = await store.set(key, next);
      let verified = false;
      try {
        const back = await store.getCloud(key);
        verified = Array.isArray(back) && back.some(x => x && x.id === mk.id && x.hora === nuevaHora);
        if (verified) { setRegMarks(prev => ({ ...prev, [`${q2.periodo}|${q2.quincena}`]: back })); if (key === marksKey) setMarks(back); }
      } catch { verified = false; }
      if (!ok || !verified) { setDetSaving(false); return alert("No se pudo VERIFICAR el cambio en la nube — reintentá."); }
      const avisoTarde = mk.tarde && !tardeNuevo ? "\n\nOJO: con la hora nueva ya NO es llegada tarde. Si tenía decisión de RRHH, revisá la pestaña Llegadas tardías de GeoTeam."
        : (!mk.tarde && tardeNuevo ? "\n\nOJO: con la hora nueva SÍ es llegada tarde — cae en Llegadas tardías de GeoTeam para decidirla." : "");
      setDet(null);
      alert(`Marcaje actualizado. El cambio quedó en el historial.${avisoTarde}`);
    } finally { setDetSaving(false); }
  };

  // ── UI ──
  // MODO KIOSCO: en las tablets de Oscar (logistica) y Ana (asistente_compras)
  // los botones de salida piden la contraseña del encargado — sin esto,
  // cualquier colaborador podía tocar "← Módulos" y navegar GeoLogistics/
  // GeoSafety/GeoTeam con la sesión del encargado. Admin/coordinador salen libre.
  const esKiosk = userRole === "logistica" || userRole === "asistente_compras" || userRole === "marcaje";
  const conClave = (accion) => {
    if (!esKiosk) return accion();
    const pass = prompt("Modo kiosco — contraseña del encargado para salir:");
    if (pass === null || pass === "") return;
    const okPass = USERS.some(u => u.label === userName && u.password === pass);
    if (!okPass) return alert("Contraseña incorrecta.");
    accion();
  };
  const claveDispositivo = `gt-clock-mio-${userKey || ""}`;
  const abrirMio = () => {
    if (!yo) { setModoPropio(true); setSel(null); setView("search"); return; }
    const entrar = () => { setModoPropio(true); seleccionar(yo); };
    let recordado = false;
    try { recordado = localStorage.getItem(claveDispositivo) === "1"; } catch { /* sin storage */ }
    if (!esKiosk || recordado) return entrar();
    // Tablet compartida: la primera vez pide la clave y recuerda ESTE equipo
    // (en el celular de Oscar se pide una sola vez; en la del plantel nadie
    // la sabe, así que nadie marca "como Oscar desde su cuenta").
    const pass = prompt(`Mi marcaje — escribí la contraseña de ${userName} (solo la primera vez en este equipo):`);
    if (pass === null || pass === "") return;
    if (!USERS.some(u => u.username === userKey && u.password === pass)) return alert("Contraseña incorrecta.");
    try { localStorage.setItem(claveDispositivo, "1"); } catch { /* igual entra */ }
    entrar();
  };
  const tabsReloj = [...(marcaPropia ? [["mi", "Mi marcaje"]] : []), ...(soloMio ? [] : [["search", "Reloj"], ["registros", "Registros"]])];
  const tabActiva = view === "registros" ? "registros" : modoPropio ? "mi" : "search";
  const irTab = (id) => {
    if (id === tabActiva) return;
    if (id === "registros") return conClave(() => setView("registros"));
    if (id === "mi") return abrirMio();
    setModoPropio(false); setView("search"); setSel(null); setSearch(""); setDoneInfo(null);
  };
  const reloj = hora12(now.h, now.m, now.s);
  const btnBig = (bg, disabled) => ({
    padding: "16px 26px", borderRadius: 16, border: "none", cursor: disabled ? "not-allowed" : "pointer",
    background: disabled ? "#D8D2C8" : bg, color: "#fff", fontSize: 18, fontWeight: 800,
    boxShadow: disabled ? "none" : "0 6px 18px rgba(44,42,40,0.18)", letterSpacing: 0.3, minHeight: 58,
  });

  if (!loaded) return <PantallaCarga titulo={"GeoClock"} />;

  const ubicsTablet = ubicacionesDeTablet(tabletDe(userName));
  // Modo liviano en las tablets kiosk y en equipos flojos (el vidrio con
  // desenfoque las trababa — Honor/Xiaomi).
  const liviano = esKiosk || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;

  const pill = (label, onClick, { lleno = false, c = CHARCOAL } = {}) => <button type="button" onClick={onClick} style={{ minHeight: 36, padding: "7px 14px", borderRadius: 999, border: lleno ? "1px solid transparent" : "1px solid rgba(44,42,40,.14)", background: lleno ? c : "rgba(255,255,255,.75)", color: lleno ? "#fff" : c, font: "700 12.5px/1 var(--sans)", cursor: "pointer", whiteSpace: "nowrap" }}>{label}</button>;
  return <div className={`gt-root gt-entra-modulo${liviano ? " gt-liviano" : ""}`} style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--sans)", color: CHARCOAL, display: "flex", flexDirection: "column", position: "relative", overflow: "hidden" }}>
    <style>{GT_CSS}</style>
    <div className="gt-brillo gt-brillo-a" aria-hidden />
    <div className="gt-brillo gt-brillo-b" aria-hidden />
    {/* CELULAR (3-nov-2026): barra de app + menú lateral (movil.jsx). En
        la tablet kiosco salir sigue pidiendo la clave (conClave). */}
    {ancho < 768 && <>
      <style>{MOVIL_CSS}</style>
      <BarraMovil titulo={soloMio ? "Mi marcaje" : "GeoClock"} icono={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>} usuario={userName} rol={ubicsTablet.length ? ubicsTablet.map(nombreUbicacion).join(" · ") : "Marcaje de asistencia"} onLogout={() => conClave(onLogout)} />
      <BarraInferior tituloMas="GeoClock" secciones={tabsReloj.length > 1 ? tabsReloj.map(([id, label]) => ({ id, label })) : []} activa={tabActiva} onElegir={irTab} guardia={conClave} />
    </>}
    {ancho >= 768 && <>
    {/* HEADER igual al de GeoTeam / GeoInventory (23-oct-2026): ← · logo ·
        ícono · nombre | usuario · Cerrar sesión; debajo las pestañas. En la
        tablet kiosco salir pide la clave del encargado (conClave). */}
    <div style={{ position: "relative", zIndex: 2, flexShrink: 0, borderBottom: "1px solid rgba(44,42,40,.08)", padding: ancho < 768 ? "10px 12px" : "12px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: ancho < 768 ? 8 : 12, minWidth: 0 }}>
        <button type="button" className="gt-circulo" onClick={() => conClave(onBack)} title={volverA ? `Volver a ${volverA}` : "Volver al panel"} aria-label="Volver" style={{ width: 40, height: 40, fontSize: 17 }}>←</button>
        <Logo size={ancho < 768 ? 28 : 34} />
        <div style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(232,118,45,.12)", color: "var(--naranja-tinta)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg></div>
        {ancho >= 768 && <div style={{ font: "800 15px/1 var(--display)", color: CHARCOAL }}>GeoClock</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}>
        {ancho >= 768 && <div style={{ textAlign: "right" }}>
          <div style={{ font: "600 13px/1.3 var(--sans)", color: CHARCOAL }}>{userName || "GeoClock"}</div>
          <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2 }}>{ubicsTablet.length ? ubicsTablet.map(nombreUbicacion).join(" · ") : "Marcaje de asistencia"}</div>
        </div>}
        <button type="button" onClick={() => conClave(onLogout)} title="Cerrar sesión" style={{ minHeight: 36, padding: "8px 14px", borderRadius: 999, border: "1px solid rgba(192,57,43,.25)", background: "rgba(192,57,43,.06)", color: "#B03024", font: "700 12px/1 var(--sans)", cursor: "pointer" }}>{ancho < 768 ? "Salir" : "Cerrar sesión"}</button>
      </div>
    </div>
    <div style={{ position: "relative", zIndex: 2, display: "flex", borderBottom: "1px solid rgba(44,42,40,.08)", flexShrink: 0, paddingLeft: ancho < 768 ? 4 : 20 }}>
      {tabsReloj.map(([id, label]) => {
        const on = id === tabActiva;
        return <button key={id} type="button" onClick={() => irTab(id)}
        style={{ padding: ancho < 768 ? "12px 13px" : "14px 18px", background: "transparent", border: "none", boxShadow: on ? `inset 0 -2px 0 ${ORANGE}` : "none", color: on ? "var(--naranja-tinta)" : "var(--text-3)", font: `${on ? 800 : 600} 13px/1 var(--sans)`, cursor: "pointer", whiteSpace: "nowrap" }}>{label}</button>; })}
    </div>

    </>}
    <div style={{ position: "relative", zIndex: 1, flex: 1, maxWidth: view === "person" || view === "done" ? 900 : "none", width: "100%", margin: "0 auto", padding: ancho < 768 ? "12px 12px 32px" : "18px 24px 32px", boxSizing: "border-box" }}>
      {loadErr && <div className="gt-vidrio" style={{ padding: "12px 16px", fontSize: 13, color: RED, marginBottom: 14 }}>
        No se pudo cargar la lista de personal desde la nube. Revisá la conexión y tocá <b onClick={loadAll} style={{ cursor: "pointer", textDecoration: "underline" }}>reintentar</b>.
      </div>}

      {/* ── BÚSQUEDA ── */}
      {view === "search" && modoPropio && !yo && <div className="gt-vidrio" style={{ padding: "22px 24px", maxWidth: 560, margin: "30px auto", fontSize: 14, color: CHARCOAL, lineHeight: 1.6 }}>
        <div style={{ font: "800 18px/1.2 var(--display)", marginBottom: 6 }}>No encontré tu ficha</div>
        No pude vincular tu usuario ({userName}) con un colaborador de GeoTeam. Avisale a RRHH para que lo vinculen en GeoTeam → Mi RRHH.
      </div>}
      {view === "search" && !modoPropio && (() => {
        const dos = ancho >= 1000;
        const nEnt = marksHoy.filter(mk => mk.tipo === "entrada").length, nSal = marksHoy.filter(mk => mk.tipo === "salida").length, nTarde = marksHoy.filter(mk => mk.tipo === "entrada" && mk.tarde).length;
        const hayJornales = resultados.some(e => e.esJornal);
        const lista = resultados.filter(e => (!filtroUbic || (filtroUbic === "__jornales__" ? e.esJornal : ubicacionDe(e) === filtroUbic)) && (!letra || normaliza(e.fullName).startsWith(normaliza(letra))));
        const letras = [...new Set(resultados.map(e => normaliza(e.fullName).charAt(0).toUpperCase()))].filter(Boolean).sort();
        const nombreCortoF = (n) => { const p = String(n || "").trim().split(/\s+/); return p.length >= 3 ? `${p[0]} ${p[2]}` : p.join(" "); };
        const pillF = (label, on, onClick, key) => <button key={key} type="button" onClick={onClick} style={{ minHeight: 34, padding: "6px 13px", borderRadius: 999, border: on ? "1px solid transparent" : "1px solid rgba(44,42,40,.12)", background: on ? ORANGE_DARK : "rgba(255,255,255,.75)", color: on ? "#fff" : CHARCOAL, font: "700 12.5px/1 var(--sans)", cursor: "pointer" }}>{label}</button>;
        const ultimos = marksHoy.slice().sort((a, b) => (b.min || 0) - (a.min || 0) || String(b.ts || "").localeCompare(String(a.ts || "")));
        const stat = (v, l, c = CHARCOAL) => <div style={{ flex: 1, padding: "10px 12px", borderRadius: 14, background: "rgba(44,42,40,.04)" }}><div style={{ font: "800 22px/1 var(--display)", color: c }}>{v}</div><div style={{ fontSize: 11, color: STONE, marginTop: 4 }}>{l}</div></div>;
        // Panel del reloj: alto completo a la derecha en pantalla ancha (con
        // los últimos marcajes del día); franja arriba en la tablet vertical.
        const panel = dos
          ? <div className="gt-vidrio" style={{ position: "sticky", top: 16, padding: "24px 22px", display: "flex", flexDirection: "column", gap: 16, height: "calc(100vh - 150px)", minHeight: 460, boxSizing: "border-box" }}>
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "#A39C92" }}>{fechaLarga(now.fecha, now.dow)}</div>
                <div style={{ fontFamily: "var(--mono)", fontWeight: 700, fontSize: 62, lineHeight: 1, color: CHARCOAL, letterSpacing: "-.03em", marginTop: 8, whiteSpace: "nowrap" }}>{reloj.txt}<span style={{ fontSize: 26, color: ORANGE }}>:{reloj.seg}</span><span style={{ fontSize: 18, color: STONE, fontWeight: 600, marginLeft: 8 }}>{reloj.ampm}</span></div>
                <div style={{ font: "800 22px/1.15 var(--display)", color: CHARCOAL, letterSpacing: "-.02em", marginTop: 16 }}>Marcá tu asistencia</div>
                <div style={{ fontSize: 13.5, color: STONE, marginTop: 4 }}>Hay que dar el mejor de los esfuerzos hoy.</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>{stat(nEnt, "entradas")}{stat(nSal, "salidas")}{stat(nTarde, "tarde", nTarde ? AMBER : CHARCOAL)}</div>
              <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: STONE, marginBottom: 8 }}>Últimos marcajes</div>
                <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2, marginRight: -6, paddingRight: 6 }}>
                  {ultimos.length === 0 && <div style={{ fontSize: 12.5, color: "#A39C92" }}>Nadie ha marcado todavía.</div>}
                  {ultimos.map(mk => <div key={mk.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 2px", borderBottom: "1px solid rgba(44,42,40,.05)" }}>
                    <span style={{ width: 7, height: 7, borderRadius: "50%", flexShrink: 0, background: mk.tipo === "salida" ? "#1D5FAF" : mk.tarde ? ORANGE : GREEN }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: CHARCOAL, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nombreCortoF(mk.empNombre)}</span>
                    <span style={{ fontSize: 11.5, color: STONE }}>{mk.tipo === "entrada" ? "entró" : "salió"}</span>
                    <span style={{ fontFamily: "var(--mono)", fontSize: 12.5, fontWeight: 700, color: mk.tipo === "salida" ? "#1D5FAF" : mk.tarde ? AMBER : GREEN }}>{mk.hora}</span>
                  </div>)}
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: "#A39C92" }}>{q.quincena} {q.periodo}{ubicsTablet.length ? ` · ${ubicsTablet.map(nombreUbicacion).join(" · ")}` : ""}</div>
            </div>
          : <div className="gt-vidrio" style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: "800 22px/1.1 var(--display)", color: CHARCOAL, letterSpacing: "-.02em" }}>Marcá tu asistencia</div>
                <div style={{ fontSize: 13.5, color: STONE, marginTop: 6 }}>Hay que dar el mejor de los esfuerzos hoy.</div>
                <div style={{ fontSize: 12, color: "#A39C92", marginTop: 8 }}>{nEnt} entrada{nEnt === 1 ? "" : "s"} · {nSal} salida{nSal === 1 ? "" : "s"} hoy</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "#A39C92" }}>{fechaLarga(now.fecha, now.dow)}</div>
                <div style={{ fontFamily: "var(--mono)", fontWeight: 700, fontSize: 44, lineHeight: 1, color: CHARCOAL, letterSpacing: "-.03em", marginTop: 6, whiteSpace: "nowrap" }}>{reloj.txt}<span style={{ fontSize: 20, color: ORANGE }}>:{reloj.seg}</span><span style={{ fontSize: 15, color: STONE, fontWeight: 600, marginLeft: 8 }}>{reloj.ampm}</span></div>
              </div>
            </div>;
        return <div style={{ display: "grid", gridTemplateColumns: dos ? "minmax(0, 1fr) 360px" : "minmax(0, 1fr)", gap: 18, alignItems: "start" }}>
          {!dos && panel}
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Escribí tu nombre…" autoFocus
              style={{ width: "100%", boxSizing: "border-box", padding: "14px 18px", fontSize: 18, borderRadius: 16, border: `1.5px solid ${search ? ORANGE : "rgba(44,42,40,.12)"}`, outline: "none", background: "rgba(255,255,255,.85)", fontFamily: "inherit", color: CHARCOAL }} />
            {!search && <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              {(ubicsTablet.length > 1 || hayJornales) && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{pillF("Todos", !filtroUbic, () => setFiltroUbic(""), "t")}{ubicsTablet.length > 1 && ubicsTablet.map(u => pillF(nombreUbicacion(u), filtroUbic === u, () => setFiltroUbic(filtroUbic === u ? "" : u), u))}{hayJornales && pillF("Jornales", filtroUbic === "__jornales__", () => setFiltroUbic(filtroUbic === "__jornales__" ? "" : "__jornales__"), "j")}</div>}
              <div style={{ display: "flex", gap: 2, flexWrap: "wrap", marginLeft: "auto" }}>{letras.map(l => <button key={l} type="button" onClick={() => setLetra(letra === l ? "" : l)} style={{ width: 30, height: 30, borderRadius: 9, border: "none", background: letra === l ? ORANGE_DARK : "transparent", color: letra === l ? "#fff" : STONE, font: "700 12.5px/1 var(--sans)", cursor: "pointer" }}>{l}</button>)}</div>
            </div>}
            {/* Personas SIN caja (23-oct-2026, Gerson: "demasiados cuadritos, me
                cansa la vista"): foto redonda, nombre y punto de estado, como
                los contactos del iPhone; el fondo aparece solo al pasar/tocar. */}
            <div className="gc-personas" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: "6px 4px" }}>
              <style>{`.gc-persona{background:transparent;border:none;border-radius:18px;transition:background .15s}.gc-persona:hover,.gc-persona:focus-visible{background:rgba(255,255,255,.75);outline:none}.gc-persona:active{background:rgba(232,118,45,.10)}`}</style>
              {lista.map(e => {
                const ent = entradaDe(e.id), sal = salidaDe(e.id);
                const anillo = ent ? (ent.tarde ? ORANGE : GREEN) : "transparent";
                return <button key={e.id} type="button" className="gc-persona" onClick={() => seleccionar(e)}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "12px 6px 10px", cursor: "pointer", textAlign: "center", fontFamily: "inherit" }}>
                  <span style={{ padding: 2.5, borderRadius: "50%", border: `2px solid ${anillo}`, display: "inline-flex" }}>
                    {fotos[e.photo?.fileId]
                      ? <img src={fotos[e.photo.fileId]} alt="" style={{ width: 62, height: 62, borderRadius: "50%", objectFit: "cover", display: "block" }} />
                      : <span style={{ width: 62, height: 62, borderRadius: "50%", background: "rgba(44,42,40,.07)", color: STONE, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 18 }}>{iniciales(e.fullName)}</span>}
                  </span>
                  <span style={{ font: "600 12.5px/1.25 var(--sans)", color: CHARCOAL, width: "100%", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{nombreCortoF(e.fullName)}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: ent ? (ent.tarde ? AMBER : GREEN) : "#C2BCB3" }}>{ent ? `${ent.hora}${sal ? ` → ${sal.hora}` : ""}` : "Sin marcar"}</span>
                </button>;
              })}
              {lista.length === 0 && <div className="gt-vidrio" style={{ gridColumn: "1/-1", textAlign: "center", color: STONE, fontSize: 14, padding: 30 }}>{search ? <>No encontramos a nadie con "{search}". Probá con otro nombre o avisale al encargado.</> : "Nadie con este filtro."}</div>}
            </div>
          </div>
          {dos && panel}
        </div>;
      })()}

      {/* ── PERSONA: marcar ── */}
      {view === "person" && selEmp && (() => {
        const ent = entradaDe(selEmp.id), sal = salidaDe(selEmp.id);
        const co = COMPANIES[selEmp.company] || { name: selEmp.company, color: STONE };
        const gate = cuadrillaOk(selEmp);
        const yaMarcoTodo = ent && sal;
        const puedeEntrada = !ent;
        const puedeSalida = !sal;
        const ubic = modoPropio && yo && selEmp.id === yo.id ? "" : ubicacionDe(selEmp);
        const limite = (() => { const t = entradaMin + TOLERANCIA_MIN; return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; })();
        const bloqueado = saving || !tieneFirma || (esTarde && !explicacion.trim());
        const segBtn = (label, on, enabled, onClick) => <button type="button" disabled={!enabled} onClick={onClick}
          style={{ flex: 1, minHeight: 56, padding: "12px 10px", borderRadius: 16, cursor: enabled ? "pointer" : "not-allowed", font: "800 16px/1.2 var(--display)", border: on ? "1px solid transparent" : "1px solid rgba(44,42,40,.12)", background: on ? CHARCOAL : "rgba(255,255,255,.75)", color: on ? "#fff" : enabled ? CHARCOAL : "#B5AFA6" }}>{label}</button>;
        return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {!modoPropio && <button type="button" onClick={reset} style={{ alignSelf: "flex-start", minHeight: 38, padding: "8px 16px", borderRadius: 999, border: "1px solid rgba(44,42,40,.14)", background: "rgba(255,255,255,.75)", color: CHARCOAL, font: "700 13px/1 var(--sans)", cursor: "pointer" }}>← No soy yo</button>}
          <div className="gt-vidrio" style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            {fotos[selEmp.photo?.fileId]
              ? <img src={fotos[selEmp.photo.fileId]} alt="" style={{ width: 76, height: 76, borderRadius: 20, objectFit: "cover" }} />
              : <div style={{ width: 76, height: 76, borderRadius: 20, background: "rgba(44,42,40,.07)", color: STONE, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 24 }}>{iniciales(selEmp.fullName)}</div>}
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ font: "800 21px/1.15 var(--display)", color: CHARCOAL, letterSpacing: "-.01em" }}>{selEmp.fullName}</div>
              <div style={{ fontSize: 13, color: STONE, marginTop: 4 }}>{selEmp.position || "—"} · {co.name}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {selEmp.esJornal
                  ? <span style={{ padding: "4px 10px", borderRadius: 999, background: "rgba(44,42,40,.06)", color: STONE, fontSize: 11.5, fontWeight: 700 }}>Jornal{selEmp.proyecto ? ` · ${selEmp.proyecto}` : ""}</span>
                  : <span style={{ padding: "4px 10px", borderRadius: 999, background: "rgba(44,42,40,.06)", color: STONE, fontSize: 11.5, fontWeight: 700 }}>Horario {horario.entrada} – {horario.salida || "?"} · tolerancia hasta {limite}</span>}
                {ubic && <span style={{ padding: "4px 10px", borderRadius: 999, background: "rgba(232,118,45,.14)", color: "#A94E16", fontSize: 11.5, fontWeight: 700 }}>Marcás en {nombreUbicacion(ubic)}</span>}
                {!ubic && modoPropio && <span title="Se guarda tu ubicación GPS como evidencia (si el celular da permiso)" style={{ padding: "4px 10px", borderRadius: 999, background: "rgba(232,118,45,.14)", color: "#A94E16", fontSize: 11.5, fontWeight: 700 }}>Desde tu celular · con ubicación</span>}
              </div>
            </div>
            <div style={{ textAlign: "right", fontSize: 12.5, display: "flex", flexDirection: "column", gap: 4 }}>
              {ent ? <span style={{ color: ent.tarde ? AMBER : GREEN, fontWeight: 800 }}>Entrada {ent.hora}</span> : <span style={{ color: "#A39C92" }}>Entrada pendiente</span>}
              {sal ? <span style={{ color: "#1D5FAF", fontWeight: 800 }}>Salida {sal.hora}</span> : <span style={{ color: "#A39C92" }}>Salida pendiente</span>}
            </div>
          </div>

          {!gate && <div className="gt-vidrio" style={{ padding: "18px 20px", textAlign: "center", boxShadow: "inset 3px 0 0 #B03024" }}>
            <div style={{ font: "800 17px/1.2 var(--display)", color: RED }}>Todavía no se puede marcar esta quincena</div>
            <div style={{ fontSize: 13.5, color: STONE, marginTop: 6, lineHeight: 1.5 }}>No hay cuadrilla {q.quincena} {q.periodo} para {co.name}. Avisale a RRHH que la arme en GeoTeam → Asistencia.</div>
          </div>}

          {gate && yaMarcoTodo && <div className="gt-vidrio" style={{ padding: "22px 20px", textAlign: "center" }}>
            <div style={{ width: 56, height: 56, borderRadius: "50%", margin: "0 auto 10px", background: "#DCF3E4", color: GREEN, display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
            <div style={{ font: "800 17px/1.2 var(--display)", color: CHARCOAL }}>Ya marcaste entrada y salida hoy</div>
            <div style={{ fontSize: 13, color: STONE, marginTop: 4 }}>Entrada {ent.hora} · Salida {sal.hora}. Buen trabajo, {selEmp.fullName.split(" ")[0]}.</div>
          </div>}

          {gate && !yaMarcoTodo && <>
            <div style={{ display: "flex", gap: 10 }}>
              {segBtn(ent ? `Entrada · ${ent.hora}` : "Entrada", tipoAccion === "entrada", puedeEntrada, () => setTipoAccion("entrada"))}
              {segBtn(sal ? `Salida · ${sal.hora}` : "Salida", tipoAccion === "salida", puedeSalida, () => setTipoAccion("salida"))}
            </div>

            {esTarde && <div className="gt-vidrio" style={{ padding: "14px 16px", boxShadow: "inset 3px 0 0 #E8762D" }}>
              <div style={{ font: "800 16px/1.2 var(--display)", color: CHARCOAL }}>Llegaste tarde <span style={{ color: AMBER, fontSize: 14 }}>+{minTarde} min después de tu tolerancia ({limite})</span></div>
              <div style={{ fontSize: 12.5, color: STONE, margin: "6px 0 8px" }}>Contanos por qué. Tu explicación va a RRHH, que decide si se paga el día completo o se descuenta lo que llegaste tarde.</div>
              <textarea value={explicacion} onChange={e => setExplicacion(e.target.value)} rows={2} placeholder="Ej: se accidentó el bus, cita médica, tráfico en la salida al sur…"
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(44,42,40,.14)", fontSize: 14, fontFamily: "inherit", resize: "vertical", outline: "none", background: "rgba(255,255,255,.85)" }} />
            </div>}
            {tipoAccion === "entrada" && !esTarde && !selEmp.esJornal && <div style={{ fontSize: 13, color: GREEN, fontWeight: 700, padding: "0 4px" }}>Vas a tiempo: son las {now.hora} y tu tolerancia va hasta las {limite}.</div>}

            {tipoAccion === "salida" && <div className="gt-vidrio" style={{ padding: "12px 16px" }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: CHARCOAL }}>¿Algún comentario? <span style={{ fontWeight: 500, fontSize: 12, color: STONE }}>(opcional) · ej. "salgo del plantel a proyecto"</span></div>
              <textarea value={comentSalida} onChange={e => setComentSalida(e.target.value)} rows={2} placeholder="Escribí tu comentario acá…"
                style={{ width: "100%", boxSizing: "border-box", marginTop: 8, padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(44,42,40,.14)", fontSize: 14, fontFamily: "inherit", resize: "vertical", outline: "none", background: "rgba(255,255,255,.85)" }} />
            </div>}

            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.3fr)", gap: 12 }}>
              <div className="gt-vidrio" style={{ padding: 12 }}>
                <div style={{ fontWeight: 800, fontSize: 13, color: CHARCOAL, marginBottom: 8 }}>Tu foto</div>
                <CamaraMarcaje camRef={camRef} onEstado={setCamOk} />
              </div>
              <div className="gt-vidrio" style={{ padding: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <span style={{ fontWeight: 800, fontSize: 13, color: CHARCOAL }}>Firmá para confirmar</span>
                  <button type="button" onClick={() => padRef.current?.clear()} style={{ padding: "5px 12px", borderRadius: 999, border: "1px solid rgba(44,42,40,.14)", background: "rgba(255,255,255,.75)", color: STONE, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Borrar</button>
                </div>
                <SignaturePad padRef={padRef} onInk={setTieneFirma} />
              </div>
            </div>

            <button type="button" onClick={registrar} disabled={bloqueado}
              style={{ minHeight: 60, padding: "16px 26px", borderRadius: 18, border: "none", cursor: bloqueado ? "not-allowed" : "pointer", background: bloqueado ? "rgba(44,42,40,.18)" : ORANGE_DARK, color: "#fff", font: "800 18px/1 var(--display)", boxShadow: bloqueado ? "none" : "0 8px 22px rgba(199,95,31,.28)" }}>
              {saving ? "Registrando…" : `Registrar ${tipoAccion} · ${now.hora}`}
            </button>
            {!tieneFirma && <div style={{ textAlign: "center", fontSize: 12, color: STONE }}>La firma es obligatoria para registrar.</div>}
          </>}
        </div>;
      })()}

      {/* ── CONFIRMACIÓN ── */}
      {view === "done" && doneInfo && <div style={{ textAlign: "center", padding: "40px 10px" }}>
        <div style={{ width: 110, height: 110, borderRadius: "50%", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "center", background: doneInfo.tarde ? "rgba(232,118,45,.16)" : "#DCF3E4", color: doneInfo.tarde ? AMBER : GREEN }}>
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{doneInfo.tarde ? <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></> : <path d="M5 12.5l4.5 4.5L19 7.5" />}</svg>
        </div>
        <div style={{ font: "800 26px/1.15 var(--display)", color: CHARCOAL, marginTop: 16, letterSpacing: "-.02em" }}>
          {doneInfo.tipo === "entrada" ? "Entrada registrada" : "Salida registrada"} · {doneInfo.hora}
        </div>
        <div style={{ fontSize: 15, color: STONE, marginTop: 8, maxWidth: 520, margin: "8px auto 0" }}>
          {doneInfo.tarde
            ? <>Llegaste <b style={{ color: AMBER }}>{doneInfo.minTarde} min tarde</b>. Tu explicación quedó en el reporte de RRHH.</>
            : <>{doneInfo.tipo === "entrada" ? "Buen día" : "Buen descanso"}, {doneInfo.nombre}.</>}
        </div>
        <button type="button" onClick={reset} style={{ marginTop: 22, minHeight: 50, padding: "13px 34px", borderRadius: 16, border: "none", background: ORANGE_DARK, color: "#fff", font: "800 15px/1 var(--display)", cursor: "pointer" }}>Listo</button>
      </div>}

      {/* ── REGISTROS: reporte de entradas y salidas ── */}
      {view === "registros" && (() => {
        const hoy = ahoraTegus().fecha;
        const lunesHoy = (() => {
          const [y, m, d] = hoy.split("-").map(Number);
          const dow = new Date(y, m - 1, d).getDay();
          const lun = new Date(y, m - 1, d - ((dow + 6) % 7)); // lunes de esta semana
          return `${lun.getFullYear()}-${String(lun.getMonth() + 1).padStart(2, "0")}-${String(lun.getDate()).padStart(2, "0")}`;
        })();
        const preset = (tipo) => {
          if (tipo === "hoy") { setRegDesde(hoy); setRegHasta(hoy); }
          if (tipo === "semana") {
            setRegDesde(lunesHoy);
            setRegHasta(hoy);
          }
          if (tipo === "mes") { setRegDesde(`${hoy.slice(0, 7)}-01`); setRegHasta(hoy); }
        };
        // El cálculo (filas, grupos, totales) vive en regData (useMemo arriba)
        // para no recomputarse con cada tick del reloj.
        const { rows, grupos, proyOpciones, totNetas, totTardes, totAusentes, truncado } = regData;
        const personasOpc = activos.slice().sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
        const nombreCorto = (s) => { const p = String(s || "").split(/\s+/); return p.length > 2 ? `${p[0]} ${p[1]} ${p[2][0]}.` : s; };
        const chip = (txt, on, onClick) => (
          <span key={txt} role="button" onClick={onClick} style={{ padding: "7px 14px", borderRadius: 999, border: `1px solid ${on ? "transparent" : "rgba(44,42,40,.14)"}`, background: on ? ORANGE_DARK : "rgba(255,255,255,.75)", color: on ? "#fff" : CHARCOAL, font: "700 12.5px/1 var(--sans)", cursor: "pointer", userSelect: "none" }}>{txt}</span>
        );
        const selSt = { minHeight: 36, padding: "6px 12px", borderRadius: 11, border: "1px solid rgba(44,42,40,.12)", background: "rgba(255,255,255,.85)", fontSize: 13, fontFamily: "inherit", color: CHARCOAL, outline: "none" };
        // ── Exportar Excel (estilo único de reportes, reporte-estilo.js) ──
        // exceljs escribe el texto como TEXTO: un comentario que empiece con
        // = + - @ ya no se evalúa como fórmula (el apóstrofe del CSV sobraba).
        const filtrosTxt = [
          `${fmtDiaCorto(regDesde)} ${regDesde.slice(0, 4)}${regDesde !== regHasta ? ` a ${fmtDiaCorto(regHasta)} ${regHasta.slice(0, 4)}` : ""}`,
          regPersona ? ((personas.find(e => e.id === regPersona) || {}).fullName || "") : "Todos los colaboradores",
          regProy || "Todos los proyectos",
        ].join(" · ");
        const estadoTardanza = (mk) => { const d = decisionDe(mk); return d ? (d.estado === "aprobada" ? "Justificada (aprobada)" : "Se descuenta (denegada)") : "Pendiente de decision"; };
        const bajarExcel = async () => {
          if (!rows.length) return alert("No hay registros en el filtro actual para exportar.");
          if ((regErr.length || truncado) && !confirm("El reporte puede estar INCOMPLETO (" + (regErr.length ? `no se pudieron cargar: ${regErr.join(", ")}` : `el rango se cortó en ${truncado}`) + ").\n\n¿Exportar igual?")) return;
          try {
            const wb = await libroExcel();
            hojaExcel(wb, {
              nombre: "Registros", titulo: "GeoClock · Entradas y salidas", subtitulo: filtrosTxt,
              columnas: [
                { t: "Fecha", key: "fecha", ancho: 12 }, { t: "Dia", key: "dia", ancho: 11 }, { t: "Colaborador", key: "colab", ancho: 32 },
                { t: "Empresa", key: "empresa", ancho: 20 }, { t: "Proyecto", key: "proy", ancho: 22 }, { t: "Entrada", key: "ent", ancho: 11 },
                { t: "Min tarde", key: "minTarde", ancho: 10, formato: "num" }, { t: "Estado tardanza", key: "estTarde", ancho: 22 },
                { t: "Salida", key: "sal", ancho: 11 }, { t: "Comentario salida", key: "coment", ancho: 30 },
                { t: "Manual / Justificacion", key: "manual", ancho: 40 }, { t: "Horas brutas", key: "brutas", ancho: 12, formato: "num2" },
                { t: "Almuerzo (h)", key: "almuerzo", ancho: 12, formato: "num2" }, { t: "Horas laboradas", key: "netas", ancho: 14, formato: "num2" },
              ],
              filas: rows.map(r => ({
                fecha: r.fecha, dia: fmtDiaCorto(r.fecha), colab: r.emp.fullName, empresa: (COMPANIES[r.emp.company] || {}).name || r.emp.company, proy: r.proy,
                ent: r.ent ? r.ent.hora : (r.cerrado ? "NO MARCO" : r.ausente ? "SIN MARCAR" : ""), minTarde: r.ent && r.ent.tarde ? Number(minTardeMk(r.ent)) || 0 : null,
                estTarde: r.ent && r.ent.tarde ? estadoTardanza(r.ent) : "",
                sal: r.sal ? r.sal.hora : (r.cerrado ? "NO MARCO" : r.ausente ? "SIN MARCAR" : ""), coment: (r.sal && r.sal.comentario) || "",
                manual: [r.ent && r.ent.manual ? `ENTRADA manual por ${r.ent.editadoPor}: ${r.ent.justificacion || ""}` : "", r.sal && r.sal.manual ? `SALIDA manual por ${r.sal.editadoPor}: ${r.sal.justificacion || ""}` : ""].filter(Boolean).join(" | "),
                brutas: r.brutas != null ? Math.round(r.brutas * 100) / 100 : null, almuerzo: r.brutas != null ? Math.round(r.almuerzo * 100) / 100 : null,
                netas: r.netas != null ? Math.round(r.netas * 100) / 100 : null,
              })),
              total: { fecha: "Total", colab: `${rows.length} registro(s)`, minTarde: null, netas: Math.round(totNetas * 100) / 100 },
            });
            await descargarExcel(wb, `GeoClock_registros_${regDesde}_a_${regHasta}.xlsx`);
          } catch (e) { alert("No se pudo generar el Excel: " + (e?.message || e)); }
        };
        // ── PDF (18-nov-2026): jsPDF con el estilo nuevo, se baja directo ──
        const imprimirPDF = async () => {
          if (!rows.length) return alert("No hay registros en el filtro actual para imprimir.");
          if ((regErr.length || truncado) && !confirm("El reporte puede estar INCOMPLETO (" + (regErr.length ? `no se pudieron cargar: ${regErr.join(", ")}` : `el rango se cortó en ${truncado}`) + ").\n\n¿Generarlo igual?")) return;
          const notaHora = (mk) => mk.manual ? "manual" : mk.marcaPropia ? "celular" : (mk.historial || []).length ? "editada" : "";
          const tardeDe = (mk) => {
            if (!mk || !mk.tarde) return null;
            const d = decisionDe(mk);
            const tono = d ? (d.estado === "aprobada" ? "verde" : "rojo") : "naranja";
            const txt = d ? (d.estado === "aprobada" ? "justificada" : "se descuenta") : "pendiente";
            return { txt: `+${minTardeMk(mk)} min · ${txt}`, tono };
          };
          const estadoPdf = (r) => {
            if (r.netas != null) return { txt: "Completo", tono: "verde" };
            if (r.estado === "en curso") return { txt: "En jornada", tono: "gris" };
            if (r.ausente && !r.cerrado) return { txt: "Sin marcar", tono: "naranja" };
            if (r.ausente) return { txt: "No se presentó", tono: "rojo" };
            if (r.ent && !r.sal && r.cerrado) return { txt: "Sin salida", tono: "naranja" };
            if (!r.ent && r.sal) return { txt: "Sin entrada", tono: "naranja" };
            return { txt: r.estado && r.estado !== "—" ? r.estado.charAt(0).toUpperCase() + r.estado.slice(1) : "—", tono: "gris" };
          };
          const fila = (r) => ({
            fecha: r.fecha, dia: fmtDiaCorto(r.fecha), nombre: r.emp.fullName, ausente: !!r.ausente,
            empresa: (COMPANIES[r.emp.company] || {}).name || r.emp.company || "",
            ent: r.ent ? { hora: r.ent.hora, nota: notaHora(r.ent), tarde: tardeDe(r.ent) } : null,
            entFalta: !r.ent && !r.ausente && r.cerrado ? { txt: "No marcó", tono: "rojo" } : null,
            sal: r.sal ? { hora: r.sal.hora, nota: notaHora(r.sal) } : null,
            salFalta: !r.sal && !r.ausente && r.cerrado ? { txt: "No marcó", tono: "rojo" } : null,
            netas: r.netas, brutas: r.brutas, almuerzo: r.almuerzo, estado: estadoPdf(r),
            notas: [r.ent && r.ent.manual ? `Entrada manual por ${r.ent.editadoPor}: ${r.ent.justificacion || ""}` : "", r.sal && r.sal.manual ? `Salida manual por ${r.sal.editadoPor}: ${r.sal.justificacion || ""}` : "", (r.sal && r.sal.comentario) || "", r.ent && r.ent.tarde && r.ent.explicacion ? `Tarde: ${r.ent.explicacion}` : ""].filter(Boolean).join(" · "),
          });
          const personaEmp = regPersona ? personas.find(e => e.id === regPersona) : null;
          const cos = [...new Set(rows.map(r => r.emp.company).filter(Boolean))];
          const [yd, md, dd] = regDesde.split("-").map(Number), [yh, mh, dh] = regHasta.split("-").map(Number);
          const rango = regDesde === regHasta ? `${dd} de ${MESES[md - 1]} de ${yd}`
            : `${dd} ${MESES[md - 1].slice(0, 3)}${yd !== yh ? ` ${yd}` : ""} - ${dh} ${MESES[mh - 1].slice(0, 3)} ${yh}`;
          try {
            await pdfRegistros({
              empresa: (personaEmp && personaEmp.company) || (cos.length === 1 ? cos[0] : "geotecnica"),
              titulo: "Reporte de marcajes", rango, filtros: filtrosTxt, persona: personaEmp ? personaEmp.fullName : "",
              varios: regDesde !== regHasta, desde: regDesde, hasta: regHasta,
              kpis: { registros: rows.length - totAusentes, ausentes: totAusentes, horas: totNetas, tardes: totTardes },
              proyectos: Object.keys(grupos).sort().map(short => ({ short, filas: grupos[short].map(fila) })),
            });
          } catch (e) { alert("No se pudo generar el PDF: " + (e?.message || e)); }
        };
        const varios = regDesde !== regHasta;
        const btnR = (label, onClick, lleno) => <button type="button" onClick={onClick} style={{ minHeight: 36, padding: "7px 14px", borderRadius: 999, border: lleno ? "1px solid transparent" : "1px solid rgba(44,42,40,.14)", background: lleno ? ORANGE_DARK : "rgba(255,255,255,.75)", color: lleno ? "#fff" : CHARCOAL, font: "700 12.5px/1 var(--sans)", cursor: "pointer", whiteSpace: "nowrap" }}>{label}</button>;
        const chipR = (txt, c, bg, title) => <span title={title} style={{ display: "inline-flex", alignItems: "center", padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 700, color: c, background: bg, whiteSpace: "nowrap" }}>{txt}</span>;
        const hora = (mk, color) => <span role="button" title="Ver foto, firma e historial" onClick={() => abrirDetalle(mk)} style={{ fontFamily: "var(--mono)", fontWeight: 700, fontSize: 13.5, color, cursor: "pointer" }}>{mk.hora}{mk.manual ? <span style={{ fontFamily: "var(--sans)", fontSize: 10, color: "#6E6862", marginLeft: 5 }}>manual</span> : mk.marcaPropia ? <span title="Marcó desde su celular (Mi marcaje)" style={{ fontFamily: "var(--sans)", fontSize: 10, color: "#6E6862", marginLeft: 5 }}>celular</span> : (mk.historial || []).length ? <span style={{ fontFamily: "var(--sans)", fontSize: 10, color: "#6E6862", marginLeft: 5 }}>editada</span> : null}</span>;
        // Un ausente (sin ningún marcaje) ya lo dice la columna Estado: en sus
        // celdas solo va el "+" para colocar la hora a mano. "No marcó" en rojo
        // queda para cuando falta UNA de las dos marcas.
        const falta = (r, tipo) => <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{r.ausente ? <span style={{ color: "#C9C3BA" }}>—</span> : chipR("No marcó", RED, "rgba(192,57,43,.08)", tipo === "entrada" ? "Día cerrado sin entrada" : "No marcó su salida ese día")}{puedeCorregir && <button type="button" title={`Colocar la ${tipo} a mano (con justificación)`} onClick={() => setCorr({ empId: r.emp.id, fecha: r.fecha, tipo, hora: "", justif: "" })} style={{ width: 24, height: 24, borderRadius: "50%", border: "1px solid rgba(44,42,40,.14)", background: "rgba(255,255,255,.8)", color: ORANGE_DARK, font: "800 14px/1 var(--sans)", cursor: "pointer", padding: 0 }}>+</button>}</span>;
        const estadoDe = (r) => {
          if (r.netas != null) return chipR("Completo", GREEN, "#DCF3E4");
          if (r.estado === "en curso") return chipR("En jornada", STONE, "rgba(44,42,40,.06)");
          if (r.ausente && !r.cerrado) return chipR("Sin marcar", AMBER, "rgba(232,118,45,.14)", "Hoy todavía no ha marcado entrada");
          if (r.ausente) return chipR("No se presentó", RED, "rgba(192,57,43,.08)");
          if (r.ent && !r.sal && r.cerrado) return chipR("Sin salida", AMBER, "rgba(232,118,45,.14)");
          if (!r.ent && r.sal) return chipR("Sin entrada", AMBER, "rgba(232,118,45,.14)");
          return chipR(r.estado || "—", STONE, "rgba(44,42,40,.06)");
        };
        const COLS = varios ? "92px minmax(0,1.6fr) 1fr 1fr 90px 130px" : "minmax(0,1.6fr) 1fr 1fr 90px 130px";
        // ── CELULAR (6-nov-2026, Gerson: "los registros en el celular se miran
        // bien abultados"): arriba solo Hoy · Semana · Mes + "Filtros" (fechas,
        // colaborador, proyecto y exportar van en una hoja), las cifras en una
        // tira deslizable y cada persona en UNA fila compacta (foto, nombre,
        // entrada → salida y las horas). La tabla de la computadora no cambia.
        const movil = ancho < 768;
        const esHoyR = regDesde === hoy && regHasta === hoy;
        const esSemanaR = !esHoyR && regDesde === lunesHoy && regHasta === hoy;
        const esMesR = !esHoyR && !esSemanaR && regDesde === `${hoy.slice(0, 7)}-01` && regHasta === hoy;
        const rangoLibre = !esHoyR && !esSemanaR && !esMesR;
        const nFiltrosR = (regPersona ? 1 : 0) + (regProy ? 1 : 0) + (rangoLibre ? 1 : 0);
        const segM = (txt, on, onClick) => <button key={txt} type="button" onClick={onClick} style={{ flex: "0 0 auto", padding: "9px 14px", borderRadius: 999, border: "none", background: on ? CHARCOAL : "#fff", color: on ? "#fff" : CHARCOAL, font: `${on ? 700 : 600} 13.5px/1 var(--sans)`, boxShadow: on ? "none" : "0 1px 2px rgba(44,42,40,.06)", cursor: "pointer", whiteSpace: "nowrap" }}>{txt}</button>;
        const campoM = { display: "block", width: "100%", minWidth: 0, height: 46, borderRadius: 12, border: "none", background: "#fff", padding: "0 12px", fontFamily: "inherit", fontSize: 16, color: CHARCOAL, boxSizing: "border-box", outline: "none" };
        const accionM = (txt, onClick, color) => <button type="button" className="gm-item" onClick={() => { setRegHoja(false); onClick(); }} style={{ minHeight: 48 }}><span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: color || CHARCOAL }}>{txt}</span><span style={{ color: "#C9C3BA", fontSize: 18 }}>›</span></button>;
        const barraMovilR = <>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {segM("Hoy", esHoyR, () => preset("hoy"))}
            {segM("Semana", esSemanaR, () => preset("semana"))}
            {segM("Mes", esMesR, () => preset("mes"))}
            <div style={{ flex: 1 }} />
            <button type="button" onClick={() => setRegHoja(true)} style={{ flexShrink: 0, height: 38, padding: "0 14px", borderRadius: 999, border: "none", background: nFiltrosR ? "rgba(232,118,45,.14)" : "#EDECEA", color: nFiltrosR ? "#A94E16" : CHARCOAL, font: "700 13.5px/1 var(--sans)", cursor: "pointer" }}>Filtros{nFiltrosR ? ` · ${nFiltrosR}` : ""}</button>
          </div>
          {nFiltrosR > 0 && <div style={{ fontSize: 12.5, color: STONE, padding: "0 4px", marginTop: -4 }}>{filtrosTxt}</div>}
          <HojaMovil abierta={regHoja} onClose={() => setRegHoja(false)} titulo="Filtros">
            <div className="gm-encab" style={{ marginTop: 4 }}>Fechas</div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}>
              <label style={{ fontSize: 12, color: STONE, minWidth: 0 }}>Desde<input type="date" value={regDesde} onChange={e => e.target.value && setRegDesde(e.target.value)} style={{ ...campoM, marginTop: 4 }} /></label>
              <label style={{ fontSize: 12, color: STONE, minWidth: 0 }}>Hasta<input type="date" value={regHasta} onChange={e => e.target.value && setRegHasta(e.target.value)} style={{ ...campoM, marginTop: 4 }} /></label>
            </div>
            <div className="gm-encab">Colaborador</div>
            <select value={regPersona} onChange={e => setRegPersona(e.target.value)} style={campoM}>
              <option value="">Todos los colaboradores</option>
              {personasOpc.map(e => <option key={e.id} value={e.id}>{nombreCorto(e.fullName)}</option>)}
            </select>
            <div className="gm-encab">Proyecto</div>
            <select value={regProy} onChange={e => setRegProy(e.target.value)} style={campoM}>
              <option value="">Todos los proyectos</option>
              {proyOpciones.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <div className="gm-encab">Acciones</div>
            <div className="gm-grupo">
              {puedeCorregir && accionM("Marcaje manual", () => setCorr({ empId: "", fecha: ahoraTegus().fecha, tipo: "entrada", hora: "", justif: "" }))}
              {accionM("Descargar Excel", bajarExcel)}
              {accionM("Descargar PDF", imprimirPDF)}
            </div>
            {nFiltrosR > 0 && <button type="button" onClick={() => { preset("hoy"); setRegPersona(""); setRegProy(""); }} style={{ marginTop: 16, width: "100%", height: 46, borderRadius: 12, border: "none", background: "#fff", color: "#B03024", font: "700 15px/1 var(--sans)", cursor: "pointer" }}>Limpiar filtros</button>}
          </HojaMovil>
          <div style={{ padding: "0 2px", overflowX: "clip" }}>
            <TiraMovil items={[
              { v: rows.length - totAusentes, l: "Registros" },
              { v: totAusentes, l: "No marcaron", c: totAusentes ? RED : undefined },
              { v: fmtHoras(totNetas), l: "Horas laboradas" },
              { v: totTardes, l: "Llegadas tarde", c: totTardes ? AMBER : undefined },
              { v: Object.keys(grupos).length, l: "Proyectos" },
            ]} />
          </div>
        </>;
        const grupoMovilR = (proy, rs, sub) => <div key={proy}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, margin: "2px 6px 8px" }}>
            <span style={{ font: "700 12px/1.3 var(--sans)", letterSpacing: ".04em", textTransform: "uppercase", color: "#8A847D", minWidth: 0 }}>{proy} · {rs.length}</span>
            <span style={{ fontSize: 12, color: STONE, whiteSpace: "nowrap", fontFamily: "var(--mono)" }}>{fmtHoras(sub)}</span>
          </div>
          <div className="gm-grupo">
            {rs.map(r => {
              const st = r.ent && r.ent.tarde ? estiloTarde(r.ent) : null;
              const ef = (r.emp && personas.find(x => x.id === r.emp.id)) || r.emp;
              return <div key={`${r.emp.id}-${r.fecha}`} className="gm-item" style={{ cursor: "default", minHeight: 60, alignItems: "center" }}>
                {fotos[ef?.photo?.fileId] ? <img src={fotos[ef.photo.fileId]} alt="" style={{ width: 38, height: 38, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} /> : <span style={{ width: 38, height: 38, borderRadius: "50%", background: "rgba(44,42,40,.07)", color: STONE, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{iniciales(r.emp.fullName)}</span>}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: CHARCOAL, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nombreCorto(r.emp.fullName)}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 3, fontSize: 13, color: STONE }}>
                    {varios && <span>{fmtDiaCorto(r.fecha)} ·</span>}
                    {r.ent ? hora(r.ent, st ? st.hora : GREEN) : r.cerrado || r.ausente ? falta(r, "entrada") : <span style={{ color: "#C9C3BA" }}>—</span>}
                    <span style={{ color: "#C9C3BA" }}>→</span>
                    {r.sal ? hora(r.sal, "#1D5FAF") : r.cerrado || r.ausente ? falta(r, "salida") : <span style={{ color: "#C9C3BA" }}>—</span>}
                    {st && chipR(`+${minTardeMk(r.ent)} min`, st.fg, st.bg, `Tarde · ${st.txt}`)}
                  </div>
                  {r.sal && r.sal.comentario && <div style={{ fontSize: 12, color: STONE, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.sal.comentario}</div>}
                </div>
                <div style={{ flexShrink: 0, textAlign: "right" }}>
                  {r.netas != null
                    ? <span title={r.brutas != null ? `${fmtHoras(r.brutas)} brutas${r.almuerzo ? " − 1 h de almuerzo" : ""}` : ""} style={{ fontFamily: "var(--mono)", fontSize: 14, fontWeight: 700, color: CHARCOAL }}>{fmtHoras(r.netas)}</span>
                    : estadoDe(r)}
                </div>
              </div>;
            })}
          </div>
        </div>;
        return <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 1320, margin: "0 auto" }}>
          {movil ? barraMovilR : <>
          {/* Barra: rango · filtros · acciones */}
          <div className="gt-vidrio" style={{ padding: "12px 14px", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ display: "flex", gap: 6 }}>
              {chip("Hoy", regDesde === hoy && regHasta === hoy, () => preset("hoy"))}
              {chip("Esta semana", false, () => preset("semana"))}
              {chip("Este mes", regDesde === `${hoy.slice(0, 7)}-01` && regHasta === hoy, () => preset("mes"))}
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="date" value={regDesde} onChange={e => e.target.value && setRegDesde(e.target.value)} style={selSt} />
              <span style={{ color: "#A39C92", fontSize: 12 }}>a</span>
              <input type="date" value={regHasta} onChange={e => e.target.value && setRegHasta(e.target.value)} style={selSt} />
            </div>
            <select value={regPersona} onChange={e => setRegPersona(e.target.value)} style={{ ...selSt, maxWidth: 210 }}>
              <option value="">Todos los colaboradores</option>
              {personasOpc.map(e => <option key={e.id} value={e.id}>{nombreCorto(e.fullName)}</option>)}
            </select>
            <select value={regProy} onChange={e => setRegProy(e.target.value)} style={{ ...selSt, maxWidth: 210 }}>
              <option value="">Todos los proyectos</option>
              {proyOpciones.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <div style={{ flex: 1 }} />
            {puedeCorregir && btnR("Marcaje manual", () => setCorr({ empId: "", fecha: ahoraTegus().fecha, tipo: "entrada", hora: "", justif: "" }))}
            {btnR("Excel", bajarExcel)}
            {btnR("PDF", imprimirPDF)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
            {[["Registros", rows.length - totAusentes, CHARCOAL], ["No marcaron", totAusentes, totAusentes ? RED : CHARCOAL], ["Horas laboradas", fmtHoras(totNetas), CHARCOAL], ["Llegadas tarde", totTardes, totTardes ? AMBER : CHARCOAL], ["Proyectos", Object.keys(grupos).length, CHARCOAL]].map(([l, v, c]) => (
              <div key={l} className="gt-vidrio" style={{ padding: "12px 16px" }}>
                <div style={{ font: "800 24px/1 var(--display)", color: c, letterSpacing: "-.02em" }}>{v}</div>
                <div style={{ fontSize: 11.5, color: STONE, marginTop: 5 }}>{l}</div>
              </div>
            ))}
          </div>
          </>}
          {regErr.length > 0 && <div className="gt-vidrio" style={{ padding: "10px 14px", fontSize: 13, color: RED }}>No se pudieron cargar los marcajes de {regErr.join(", ")}. El reporte puede estar incompleto: revisá la conexión y volvé a elegir el rango.</div>}
          {truncado && <div className="gt-vidrio" style={{ padding: "10px 14px", fontSize: 13, color: AMBER }}>El rango supera 120 días: se muestra hasta el {truncado}.</div>}
          {regLoading && <div style={{ textAlign: "center", color: STONE, fontSize: 13, padding: 10 }}>Cargando marcajes…</div>}
          {!regLoading && rows.length === 0 && <div className="gt-vidrio" style={{ padding: 30, textAlign: "center", color: STONE, fontSize: 14 }}>No hay marcajes en este rango.</div>}
          {Object.keys(grupos).sort().map(proy => {
            const rs = grupos[proy];
            const sub = rs.reduce((t, r) => t + (r.netas || 0), 0);
            if (movil) return grupoMovilR(proy, rs, sub);
            return <div key={proy} className="gt-vidrio" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "12px 18px", borderBottom: "1px solid rgba(44,42,40,.07)" }}>
                <span style={{ font: "800 15px/1.2 var(--display)", color: CHARCOAL }}>{proy} <span style={{ color: "#A39C92", fontWeight: 600, fontSize: 12.5 }}>{rs.length}</span></span>
                <span style={{ fontSize: 12.5, color: STONE }}>{fmtHoras(sub)} laboradas</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, padding: "8px 18px", fontSize: 11, fontWeight: 700, color: "#A39C92" }}>
                {varios && <span>Fecha</span>}<span>Colaborador</span><span>Entrada</span><span>Salida</span><span style={{ textAlign: "right" }}>Horas</span><span style={{ textAlign: "right" }}>Estado</span>
              </div>
              {rs.map(r => {
                const st = r.ent && r.ent.tarde ? estiloTarde(r.ent) : null;
                const ef = (r.emp && personas.find(x => x.id === r.emp.id)) || r.emp;
                return <div key={`${r.emp.id}-${r.fecha}`} style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, alignItems: "center", padding: "9px 18px", borderTop: "1px solid rgba(44,42,40,.05)" }}>
                  {varios && <span style={{ fontSize: 12.5, color: STONE }}>{fmtDiaCorto(r.fecha)}</span>}
                  <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    {fotos[ef?.photo?.fileId] ? <img src={fotos[ef.photo.fileId]} alt="" style={{ width: 30, height: 30, borderRadius: 10, objectFit: "cover", flexShrink: 0 }} /> : <span style={{ width: 30, height: 30, borderRadius: 10, background: "rgba(44,42,40,.07)", color: STONE, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{iniciales(r.emp.fullName)}</span>}
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: CHARCOAL, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nombreCorto(r.emp.fullName)}</span>
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    {r.ent ? hora(r.ent, st ? st.hora : GREEN) : r.cerrado || r.ausente ? falta(r, "entrada") : <span style={{ color: "#C9C3BA" }}>—</span>}
                    {st && chipR(`+${minTardeMk(r.ent)} min`, st.fg, st.bg, `Tarde · ${st.txt}`)}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span>{r.sal ? hora(r.sal, "#1D5FAF") : r.cerrado || r.ausente ? falta(r, "salida") : <span style={{ color: "#C9C3BA" }}>—</span>}</span>
                    {r.sal && r.sal.comentario && <span title={r.sal.comentario} style={{ fontSize: 11, color: STONE, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.sal.comentario}</span>}
                  </span>
                  <span title={r.brutas != null ? `${fmtHoras(r.brutas)} brutas${r.almuerzo ? " − 1 h de almuerzo" : ""}` : ""} style={{ textAlign: "right", fontFamily: "var(--mono)", fontSize: 13, fontWeight: 700, color: r.netas != null ? CHARCOAL : "#C9C3BA" }}>{r.netas != null ? fmtHoras(r.netas) : "—"}</span>
                  <span style={{ textAlign: "right" }}>{estadoDe(r)}</span>
                </div>;
              })}
            </div>;
          })}
          {rows.length > 0 && movil && <div style={{ fontSize: 11.5, color: "#A39C92", padding: "0 6px" }}>Tocá una hora para ver la foto, la firma y el historial.</div>}
          {rows.length > 0 && !movil && <div style={{ fontSize: 11.5, color: "#A39C92", padding: "0 4px" }}>Tocá una hora para ver la foto, la firma y el historial. Las horas descuentan 1 h de almuerzo cuando la jornada cruza el mediodía. Los minutos tarde se cuentan desde que vence la tolerancia de {TOLERANCIA_MIN} min.</div>}
          {/* ── Modal de MARCAJE MANUAL (justificación obligatoria) ── */}
          {corr && <div style={{ position: "fixed", inset: 0, background: "rgba(44,42,40,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 16 }} onClick={() => !corrSaving && setCorr(null)}>
            <div onClick={e => e.stopPropagation()} style={{ background: "#fff", borderRadius: 18, padding: "20px 22px", width: "100%", maxWidth: 460, display: "flex", flexDirection: "column", gap: 12, boxShadow: "0 20px 60px rgba(44,42,40,0.3)" }}>
              <div>
                <div style={{ fontWeight: 900, fontSize: 17 }}>Marcaje manual</div>
                <div style={{ fontSize: 12, color: STONE, marginTop: 2 }}>Para cuando el colaborador NO marcó. Queda en el historial: quién lo colocó, cuándo y por qué.</div>
              </div>
              <label style={{ fontSize: 12, fontWeight: 700, color: "#5C5853" }}>Colaborador
                <select value={corr.empId} onChange={e => setCorr(c => ({ ...c, empId: e.target.value }))} style={{ width: "100%", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: `1px solid ${BORDER}`, fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                  <option value="">— Elegí —</option>
                  {activos.slice().sort((a, b) => String(a.fullName).localeCompare(String(b.fullName))).map(e => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                </select>
              </label>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: "#5C5853", flex: 1 }}>Fecha
                  <input type="date" max={ahoraTegus().fecha} value={corr.fecha} onChange={e => setCorr(c => ({ ...c, fecha: e.target.value }))} style={{ width: "100%", marginTop: 4, padding: "8px 12px", borderRadius: 10, border: `1px solid ${BORDER}`, fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
                </label>
                <label style={{ fontSize: 12, fontWeight: 700, color: "#5C5853" }}>Tipo
                  <select value={corr.tipo} onChange={e => setCorr(c => ({ ...c, tipo: e.target.value }))} style={{ display: "block", marginTop: 4, padding: "8px 12px", borderRadius: 10, border: `1px solid ${BORDER}`, fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                    <option value="entrada">Entrada</option>
                    <option value="salida">Salida</option>
                  </select>
                </label>
                <label style={{ fontSize: 12, fontWeight: 700, color: "#5C5853" }}>Hora
                  <input type="time" value={corr.hora} onChange={e => setCorr(c => ({ ...c, hora: e.target.value }))} style={{ display: "block", marginTop: 4, padding: "8px 12px", borderRadius: 10, border: `1px solid ${BORDER}`, fontSize: 14, fontFamily: "inherit", outline: "none" }} />
                </label>
              </div>
              <label style={{ fontSize: 12, fontWeight: 700, color: "#5C5853" }}>Justificación (obligatoria)
                <textarea rows={2} value={corr.justif} onChange={e => setCorr(c => ({ ...c, justif: e.target.value }))}
                  placeholder='Ej: "Salió a las 4 pero se le olvidó marcar — confirmado con Oscar"'
                  style={{ width: "100%", boxSizing: "border-box", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: `1px solid ${BORDER}`, fontSize: 13.5, fontFamily: "inherit", resize: "vertical", outline: "none" }} />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button disabled={corrSaving} onClick={() => setCorr(null)} style={{ padding: "10px 18px", borderRadius: 10, border: `1px solid ${BORDER}`, background: "#fff", color: STONE, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Cancelar</button>
                <button disabled={corrSaving} onClick={guardarMarcaManual} style={{ padding: "10px 20px", borderRadius: 10, border: "none", background: corrSaving ? "#D8D2C8" : "#6D28D9", color: "#fff", fontSize: 13, fontWeight: 800, cursor: corrSaving ? "wait" : "pointer" }}>{corrSaving ? "Guardando…" : "Guardar marcaje manual"}</button>
              </div>
            </div>
          </div>}

          {/* ── DETALLE DE UN MARCAJE: datos, firma, historial y edición ── */}
          {det && (() => {
            const mk = det.mk;
            const emp = personas.find(e => e.id === mk.empId);
            const dec = decisionDe(mk);
            const st = mk.tarde ? estiloTarde(mk) : null;
            const hist = Array.isArray(mk.historial) ? mk.historial : [];
            const lbl = { fontSize: 11, fontWeight: 800, color: STONE, letterSpacing: 0.5, textTransform: "uppercase" };
            const dato = (k, v) => <div><div style={lbl}>{k}</div><div style={{ fontSize: 13.5, fontWeight: 700, color: CHARCOAL, marginTop: 1 }}>{v}</div></div>;
            return <div style={{ position: "fixed", inset: 0, background: "rgba(44,42,40,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 16 }} onClick={() => !detSaving && setDet(null)}>
              <div onClick={e => e.stopPropagation()} style={{ background: "#fff", borderRadius: 18, padding: 22, width: 560, maxWidth: "96vw", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 24px 70px rgba(0,0,0,.25)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: CHARCOAL }}>{mk.tipo === "entrada" ? "Entrada" : "Salida"} · {mk.empNombre}</div>
                    <div style={{ fontSize: 12, color: STONE, marginTop: 2 }}>{fmtDiaCorto(mk.fecha)} de {mk.fecha.slice(0, 4)} · {(COMPANIES[mk.company] || {}).name || mk.company}</div>
                  </div>
                  <button onClick={() => !detSaving && setDet(null)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: STONE }}>✕</button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12, marginTop: 14, background: CREAM, borderRadius: 12, padding: "12px 14px" }}>
                  {dato("Hora marcada", mk.hora)}
                  {dato("Horario", `${mk.horarioEntrada || horarioDe(emp).entrada} (tolerancia ${TOLERANCIA_MIN} min)`)}
                  {mk.tipo === "entrada" && dato("Puntualidad", mk.tarde
                    ? <span style={{ color: st.hora }}>{minTardeMk(mk)} min tarde · {st.txt}</span>
                    : <span style={{ color: "#166534" }}>A tiempo ✓</span>)}
                  {dato("Registrado en", mk.marcaPropia ? `Su celular (${mk.registradoPor || "—"})` : (mk.registradoPor || "—"))}
                  {mk.marcaPropia && dato("Ubicación GPS", mk.gps ? <a href={`https://www.google.com/maps?q=${mk.gps.lat},${mk.gps.lng}`} target="_blank" rel="noreferrer" style={{ color: ORANGE_DARK, fontWeight: 700 }}>Ver en el mapa{mk.gps.precision ? ` · ±${mk.gps.precision} m` : ""}</a> : "Sin permiso de ubicación")}
                </div>

                {mk.tarde && <div style={{ marginTop: 12, background: st.bg, border: `1px solid ${st.fg}33`, borderRadius: 12, padding: "10px 14px" }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: st.fg }}>
                    {dec ? (dec.estado === "aprobada" ? "✓ Tardanza APROBADA por RRHH — el día se paga completo" : "✕ Tardanza DENEGADA — se aplica descuento proporcional") : "Tardanza PENDIENTE de decisión en GeoTeam"}
                  </div>
                  {mk.explicacion && <div style={{ fontSize: 12.5, color: CHARCOAL, marginTop: 4, fontStyle: "italic" }}>"{mk.explicacion}"</div>}
                  <div style={{ fontSize: 11, color: st.fg, marginTop: 4 }}>Llegó {minTardeMk(mk)} min después de su tolerancia (marcó {mk.hora}, límite {(() => { const t = minDe(mk.horarioEntrada || horarioDe(emp).entrada) + TOLERANCIA_MIN; return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; })()}).</div>
                </div>}

                {mk.manual && <div style={{ marginTop: 12, background: "#F5F3FF", border: "1px solid #DDD6FE", borderRadius: 12, padding: "10px 14px" }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: "#6D28D9" }}>Marcaje colocado MANUALMENTE por {mk.editadoPor || "—"}</div>
                  <div style={{ fontSize: 12.5, color: CHARCOAL, marginTop: 3 }}>{mk.justificacion || "—"}</div>
                </div>}

                {mk.comentario && !det.editando && <div style={{ marginTop: 12, fontSize: 12.5, color: "#3E6A99" }}>{mk.comentario}</div>}

                {mk.fotoId && <div style={{ marginTop: 12 }}>
                  <div style={lbl}>Foto al marcar</div>
                  {det.foto === undefined ? <div style={{ fontSize: 12, color: STONE }}>Cargando…</div>
                    : det.foto ? <img src={det.foto} alt="foto del marcaje" style={{ maxWidth: 240, borderRadius: 14, border: `1px solid ${BORDER}`, marginTop: 4, display: "block" }} />
                      : <div style={{ fontSize: 12, color: STONE }}>No se pudo cargar la foto.</div>}
                </div>}
                {mk.firmaId && <div style={{ marginTop: 12 }}>
                  <div style={lbl}>Firma</div>
                  {det.firma === undefined ? <div style={{ fontSize: 12, color: STONE }}>Cargando…</div>
                    : det.firma ? <img src={det.firma} alt="firma" style={{ maxWidth: 240, border: `1px solid ${BORDER}`, borderRadius: 8, background: "#fff", marginTop: 4 }} />
                      : <div style={{ fontSize: 12, color: STONE }}>No se pudo cargar la firma.</div>}
                </div>}

                {/* HISTORIAL de cambios del marcaje */}
                <div style={{ marginTop: 16 }}>
                  <div style={lbl}>Historial de cambios</div>
                  {hist.length === 0
                    ? <div style={{ fontSize: 12.5, color: STONE, marginTop: 4 }}>Sin cambios — el marcaje está tal como se registró en el reloj.</div>
                    : <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 6 }}>
                        {hist.map((h, i) => <div key={i} style={{ background: "#F8FAFC", borderLeft: "3px solid #94A3B8", borderRadius: 8, padding: "8px 12px" }}>
                          <div style={{ fontSize: 12.5, fontWeight: 700, color: CHARCOAL }}>{h.accion}</div>
                          {h.justificacion && <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>Motivo: {h.justificacion}</div>}
                          <div style={{ fontSize: 11, color: STONE, marginTop: 2 }}>{h.por} · {h.fecha ? fmtDiaCorto(h.fecha) : ""} {h.at ? new Date(h.at).toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit", timeZone: "America/Tegucigalpa" }) : ""}</div>
                        </div>)}
                      </div>}
                </div>

                {/* EDICIÓN (solo autorizados) */}
                {puedeCorregir && <div style={{ marginTop: 16, borderTop: `1px solid ${BORDER}`, paddingTop: 14 }}>
                  {!det.editando
                    ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button onClick={() => setDet(d => ({ ...d, editando: true }))} style={{ padding: "9px 16px", borderRadius: 10, border: "none", background: "#6D28D9", color: "#fff", fontSize: 13, fontWeight: 800, cursor: "pointer" }}>✏️ Corregir este marcaje</button>
                        {mk.manual && <button onClick={() => borrarMarcaManual(mk)} style={{ padding: "9px 16px", borderRadius: 10, border: "1px solid #FCA5A5", background: "#fff", color: "#B91C1C", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>🗑 Quitar marca manual</button>}
                      </div>
                    : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                          <div style={{ flex: "1 1 140px" }}>
                            <div style={lbl}>Hora corregida</div>
                            <input type="time" value={(() => { const [h, m] = String(det.hora || "0:00").split(":"); return `${String(h).padStart(2, "0")}:${m || "00"}`; })()}
                              onChange={e => { const v = e.target.value; if (!v) return; const [h, m] = v.split(":"); setDet(d => ({ ...d, hora: `${Number(h)}:${m}` })); }}
                              style={{ ...selSt, width: "100%", marginTop: 3 }} />
                          </div>
                          {mk.tipo === "salida" && <div style={{ flex: "2 1 200px" }}>
                            <div style={lbl}>Comentario de la salida</div>
                            <input value={det.comentario} onChange={e => setDet(d => ({ ...d, comentario: e.target.value }))} placeholder="ej. salió a proyecto" style={{ ...selSt, width: "100%", marginTop: 3 }} />
                          </div>}
                        </div>
                        <div>
                          <div style={lbl}>Justificación del cambio (obligatoria)</div>
                          <textarea value={det.justif} onChange={e => setDet(d => ({ ...d, justif: e.target.value }))} rows={2}
                            placeholder="ej. el colaborador marcó tarde por fila en el reloj; hora real confirmada con el residente"
                            style={{ width: "100%", marginTop: 3, padding: "8px 10px", borderRadius: 10, border: `1px solid ${BORDER}`, fontSize: 13, fontFamily: "inherit", resize: "vertical" }} />
                        </div>
                        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                          <button disabled={detSaving} onClick={() => setDet(d => ({ ...d, editando: false, hora: mk.hora, comentario: mk.comentario || "", justif: "" }))} style={{ padding: "9px 16px", borderRadius: 10, border: `1px solid ${BORDER}`, background: "#fff", color: STONE, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Cancelar</button>
                          <button disabled={detSaving} onClick={guardarEdicion} style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: detSaving ? "#D8D2C8" : "#6D28D9", color: "#fff", fontSize: 13, fontWeight: 800, cursor: detSaving ? "wait" : "pointer" }}>{detSaving ? "Guardando…" : "Guardar cambio"}</button>
                        </div>
                      </div>}
                </div>}
              </div>
            </div>;
          })()}
        </div>;
      })()}
    </div>

    <div style={{ position: "relative", zIndex: 1, textAlign: "center", padding: "12px 0 18px", fontSize: 11, color: "#A39C92" }}>
      GeoClock · Grupo Geotecnica · los marcajes alimentan la asistencia de GeoTeam
    </div>
  </div>;
}
