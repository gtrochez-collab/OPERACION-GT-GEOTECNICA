// OFICINA VIRTUAL (22-dic-2026, Gerson: "una oficinita por departamento con el
// dibujo bonito: RRHH, Compras, Logística, Operaciones; empecemos con Compras y
// las demás vacías, bonitas"). Cada departamento es un cuarto dibujado en SVG;
// en el de Compras trabaja el agente (reglas de src/oficina-calc.js sobre los
// datos reales de GeoSupply y GeoShopping). Solo LEE: propone, no cambia nada.
import { useState, useEffect, useCallback } from "react";
import Logo from "./Logo.jsx";
import { store } from "./supabase.js";
import { GT_CSS } from "./gt-ui.js";
import { hallazgosCompras, resumenCompras } from "./oficina-calc.js";

const CSS = `
.of-bob{animation:ofBob 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:center bottom}
@keyframes ofBob{50%{transform:translateY(-1.5px)}}
.of-tecla{animation:ofTecla .5s ease-in-out infinite alternate;transform-box:fill-box}
.of-tecla.b{animation-delay:.25s}
@keyframes ofTecla{to{transform:translateY(-2.5px)}}
.of-ojo{animation:ofOjo 4.5s infinite;transform-box:fill-box;transform-origin:center}
@keyframes ofOjo{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
.of-vapor{animation:ofVapor 2.6s ease-out infinite;opacity:0}
.of-vapor.b{animation-delay:1.3s}
@keyframes ofVapor{0%{opacity:0;transform:translateY(0)}30%{opacity:.55}100%{opacity:0;transform:translateY(-14px)}}
.of-pantalla{animation:ofPantalla 2.4s ease-in-out infinite}
@keyframes ofPantalla{50%{opacity:.75}}
.of-renglon{animation:ofRenglon 1.8s steps(6) infinite;transform-box:fill-box;transform-origin:left}
.of-renglon.b{animation-delay:.6s}.of-renglon.c{animation-delay:1.2s}
@keyframes ofRenglon{from{transform:scaleX(.15)}to{transform:scaleX(1)}}
.of-burbuja{animation:ofBurbuja 3.2s ease-in-out infinite}
@keyframes ofBurbuja{50%{transform:translateY(-2px)}}
.of-cuarto{transition:transform .35s cubic-bezier(.32,.72,0,1),box-shadow .35s;cursor:pointer;border-radius:22px;overflow:hidden;background:#fff;box-shadow:0 1px 0 rgba(44,42,40,.06),0 10px 30px -18px rgba(44,42,40,.35)}
.of-cuarto:hover{transform:translateY(-3px);box-shadow:0 1px 0 rgba(44,42,40,.06),0 18px 40px -18px rgba(44,42,40,.45)}
.of-cuarto.activo{box-shadow:0 0 0 2px #E8762D,0 18px 40px -18px rgba(232,118,45,.55)}
.of-cuarto:focus-visible{outline:2px solid #E8762D;outline-offset:3px}
.of-fila{transition:background .2s}
.of-fila:hover{background:rgba(232,118,45,.07)}
@media (prefers-reduced-motion:reduce){.of-bob,.of-tecla,.of-ojo,.of-vapor,.of-pantalla,.of-renglon,.of-burbuja{animation:none}.of-vapor{opacity:.4}}
`;

const DEPTOS = [
  { id: "compras", nombre: "Compras", agente: "Agente de Compras", pared: "#F7EEE3", piso: "#D8BE9C", camisa: "#E8762D", pelo: "#3B2A20", piel: "#E9B98F", activo: true },
  { id: "rrhh", nombre: "Recursos Humanos", pared: "#EEF1EC", piso: "#CDBB9F" },
  { id: "logistica", nombre: "Logística", pared: "#ECEFF3", piso: "#C9B497" },
  { id: "operaciones", nombre: "Operaciones", pared: "#F3EEEA", piso: "#D2BB9B" },
];

// Curvas de nivel por la ventana (las del logo de GeoCore).
const Ventana = ({ x, y, encendido }) => <g>
  <rect x={x - 4} y={y - 4} width={98} height={78} rx={6} fill="#FFFFFF" stroke="#D9D4CC" />
  <rect x={x} y={y} width={90} height={70} rx={3} fill={encendido ? "url(#of-cielo)" : "#C9D3DC"} />
  <g fill="none" stroke={encendido ? "#7FA27A" : "#A3AEB8"} strokeWidth="1.4" opacity=".9">
    <path d={`M${x} ${y + 58} C${x + 20} ${y + 40} ${x + 45} ${y + 44} ${x + 90} ${y + 30}`} />
    <path d={`M${x} ${y + 66} C${x + 25} ${y + 50} ${x + 50} ${y + 54} ${x + 90} ${y + 42}`} />
    <path d={`M${x + 18} ${y + 70} C${x + 35} ${y + 60} ${x + 60} ${y + 62} ${x + 90} ${y + 54}`} />
  </g>
  {encendido && <circle cx={x + 70} cy={y + 18} r={7} fill="#FFD9A0" />}
  <line x1={x + 45} y1={y} x2={x + 45} y2={y + 70} stroke="#FFFFFF" strokeWidth="3" />
  <line x1={x} y1={y + 35} x2={x + 90} y2={y + 35} stroke="#FFFFFF" strokeWidth="3" />
</g>;

const Planta = ({ x, y }) => <g>
  <path d={`M${x} ${y} l-10 -26 M${x} ${y} l2 -34 M${x} ${y} l12 -24`} stroke="#5E8C5A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
  <ellipse cx={x - 10} cy={y - 28} rx="7" ry="4" fill="#6FA16A" transform={`rotate(-50 ${x - 10} ${y - 28})`} />
  <ellipse cx={x + 2} cy={y - 36} rx="7" ry="4" fill="#7FB07A" transform={`rotate(-85 ${x + 2} ${y - 36})`} />
  <ellipse cx={x + 13} cy={y - 26} rx="7" ry="4" fill="#6FA16A" transform={`rotate(-30 ${x + 13} ${y - 26})`} />
  <path d={`M${x - 12} ${y} h24 l-3 20 h-18 z`} fill="#C9C3BA" />
</g>;

const Estante = ({ x, y }) => <g>
  <rect x={x} y={y + 34} width={96} height={5} rx={2} fill="#B99A78" />
  {[["#E8762D", 12], ["#3A3836", 10], ["#C9C3BA", 14], ["#8FA3B8", 11], ["#E8762D", 9], ["#6E6A64", 13]].map(([c, w], i, a) => {
    const xx = x + 4 + a.slice(0, i).reduce((s, b) => s + b[1] + 3, 0);
    return <rect key={i} x={xx} y={y + 34 - (22 + (i % 3) * 4)} width={w} height={22 + (i % 3) * 4} rx={2} fill={c} />;
  })}
</g>;

const Agente = ({ d }) => <g transform="translate(210 172) scale(1.3) translate(-210 -172)"><g className="of-bob">
  {/* silla */}
  <rect x={186} y={112} width={48} height={56} rx={12} fill="#3A3836" />
  {/* cuerpo y cabeza */}
  <path d="M190 168 q0 -38 20 -40 q20 2 20 40 z" fill={d.camisa} />
  <circle cx={210} cy={114} r={15} fill={d.piel} />
  <path d="M195 112 q2 -17 15 -17 q14 0 15 17 q-6 -8 -15 -8 q-9 0 -15 8 z" fill={d.pelo} />
  <g className="of-ojo"><circle cx={204.5} cy={116} r={1.8} fill="#2C2A28" /><circle cx={215.5} cy={116} r={1.8} fill="#2C2A28" /></g>
  <path d="M206 122 q4 3 8 0" stroke="#9A5B3C" strokeWidth="1.4" fill="none" strokeLinecap="round" />
  {/* manos tecleando */}
  <circle className="of-tecla" cx={190} cy={158} r={4.5} fill={d.piel} />
  <circle className="of-tecla b" cx={230} cy={158} r={4.5} fill={d.piel} />
</g></g>;

function Cuarto({ d, activo, onClick, burbuja }) {
  const on = !!d.activo;
  return <div role="button" tabIndex={0} className={"of-cuarto" + (activo ? " activo" : "")} onClick={onClick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }} aria-pressed={activo} aria-label={`Oficina de ${d.nombre}`}>
    <svg viewBox="0 0 400 250" style={{ display: "block", width: "100%", height: "auto" }} role="img" aria-hidden="true">
      <defs>
        <linearGradient id="of-cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#BFDDF2" /><stop offset="1" stopColor="#EAF4FA" /></linearGradient>
        <radialGradient id={`of-luz-${d.id}`} cx=".5" cy="0" r=".9"><stop offset="0" stopColor="#FFE7C2" stopOpacity=".75" /><stop offset="1" stopColor="#FFE7C2" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="400" height="178" fill={d.pared} />
      <polygon points="0,178 400,178 400,250 0,250" fill={d.piso} />
      {[195, 214, 234].map(y => <line key={y} x1="0" y1={y} x2="400" y2={y} stroke="rgba(0,0,0,.06)" />)}
      <rect y="174" width="400" height="5" fill="rgba(0,0,0,.07)" />
      {/* letrero del departamento */}
      <rect x="22" y="18" width={Math.max(92, d.nombre.length * 7.6 + 24)} height="26" rx="13" fill="#2C2A28" />
      <circle cx="36" cy="31" r="4" fill={on ? "#E8762D" : "#77736D"} />
      <text x="46" y="35.5" fill="#FFFFFF" style={{ font: "700 11.5px var(--sans, system-ui)" }}>{d.nombre}</text>
      <Estante x={24} y={60} />
      <Ventana x={286} y={30} encendido={on} />
      {/* reloj */}
      <circle cx="250" cy="44" r="12" fill="#FFFFFF" stroke="#D9D4CC" /><path d="M250 37 v7 l5 3" stroke="#2C2A28" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* lámpara */}
      <line x1="210" y1="0" x2="210" y2="18" stroke="#8A857E" />
      <path d="M198 26 q12 -14 24 0 z" fill={on ? "#E8762D" : "#8A857E"} />
      {on && <polygon points="198,26 222,26 300,178 120,178" fill={`url(#of-luz-${d.id})`} />}
      {on ? <Agente d={d} /> : <g><rect x={186} y={118} width={48} height={50} rx={12} fill="#7B7771" /><rect x={192} y={128} width={36} height={6} rx={3} fill="rgba(255,255,255,.15)" /></g>}
      {/* escritorio */}
      <rect x="112" y="164" width="196" height="12" rx="4" fill="#9C7A57" />
      <rect x="120" y="176" width="180" height="40" rx="3" fill="#B08D68" />
      <rect x="128" y="184" width="70" height="24" rx="3" fill="rgba(0,0,0,.06)" />
      {/* laptop: la tapa de espaldas a nosotros */}
      <path d="M186 164 l5 -20 h38 l5 20 z" fill={on ? "#D9D4CC" : "#BDB8B0"} />
      <circle cx="210" cy="155" r="3" fill={on ? "#FFFFFF" : "#CFCAC2"} />
      {on && <rect className="of-pantalla" x="188" y="143" width="44" height="2" fill="#FFD9A0" />}
      {/* papeles y café */}
      <rect x="130" y="156" width="30" height="8" rx="1.5" fill="#FFFFFF" stroke="#E2DDD5" />
      <rect x="133" y="152" width="30" height="8" rx="1.5" fill="#FFFFFF" stroke="#E2DDD5" transform="rotate(-4 148 156)" />
      <rect x="268" y="150" width="14" height="14" rx="3" fill={on ? "#E8762D" : "#9A958E"} />
      <path d="M282 153 q6 0 6 5 q0 5 -6 5" stroke={on ? "#E8762D" : "#9A958E"} strokeWidth="2" fill="none" />
      {on && <><path className="of-vapor" d="M272 146 q-3 -5 0 -10" stroke="#C9C3BA" strokeWidth="1.6" fill="none" /><path className="of-vapor b" d="M278 146 q3 -5 0 -10" stroke="#C9C3BA" strokeWidth="1.6" fill="none" /></>}
      <Planta x={360} y={214} />
      {/* burbuja de lo que está haciendo */}
      {on && burbuja && <g className="of-burbuja">
        <rect x="236" y="88" width={burbuja.length * 6.2 + 22} height="24" rx="12" fill="#FFFFFF" stroke="rgba(44,42,40,.1)" />
        <path d="M244 112 l-6 8 l12 -8 z" fill="#FFFFFF" />
        <text x="247" y="104" fill="#2C2A28" style={{ font: "700 10.5px var(--sans, system-ui)" }}>{burbuja}</text>
      </g>}
      {!on && <>
        <rect width="400" height="250" fill="rgba(36,38,44,.10)" />
        <rect x="140" y="104" width="120" height="30" rx="15" fill="rgba(255,255,255,.92)" />
        <text x="200" y="123.5" textAnchor="middle" fill="#2C2A28" style={{ font: "700 11.5px var(--sans, system-ui)" }}>Próximamente</text>
      </>}
    </svg>
  </div>;
}

const GRUPOS = [
  { tipo: "duplicado", titulo: "¿Pedido dos veces?", pista: "El mismo material, abierto en dos solicitudes del mismo proyecto." },
  { tipo: "aprobar", titulo: "Cotizaciones por aprobar", pista: "Esperan tu aprobación en GeoSupply." },
  { tipo: "texto", titulo: "Renglones que no dicen el material", pista: "Pasarían así a GeoShopping." },
  { tipo: "espera", titulo: "Llevan días por cotizar", pista: "3 días o más en Compras, o ya pasó la fecha de la obra." },
  { tipo: "borrador", titulo: "Borradores sin aprobar en GeoShopping", pista: "Vinieron de GeoSupply y nadie los ha aprobado." },
];
const COLOR = { rojo: "#C0392B", ambar: "#D68910", info: "#8A857E" };
const MODULO_NOMBRE = { geosupply: "GeoSupply", "compras-operaciones": "GeoShopping" };

function PanelCompras({ datos, cargando, revisadoAt, onRevisar, onAbrir }) {
  const [abiertos, setAbiertos] = useState({ duplicado: true, aprobar: true, texto: true });
  const h = datos ? hallazgosCompras({ ...datos, ahora: new Date() }) : [];
  const r = datos ? resumenCompras(datos) : null;
  const cifra = (n, t) => <div style={{ flex: 1, minWidth: 0, padding: "12px 14px", borderRadius: 16, background: "rgba(44,42,40,.04)" }}>
    <div style={{ font: "800 24px/1 var(--display)", color: "var(--text)" }}>{n ?? "—"}</div>
    <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 6 }}>{t}</div>
  </div>;
  return <div className="gt-vidrio" style={{ borderRadius: 24, padding: 20, display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 46, height: 46, borderRadius: 999, background: "#E8762D", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", font: "800 16px/1 var(--display)", flexShrink: 0 }}>AC</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ font: "800 16px/1.2 var(--display)", color: "var(--text)" }}>Agente de Compras</div>
        <div style={{ font: "500 12.5px/1.4 var(--sans)", color: "var(--text-3)" }}>Revisa GeoSupply y GeoShopping. No cambia nada: te avisa.</div>
      </div>
      <button className="gt-btn" onClick={onRevisar} disabled={cargando} style={{ flexShrink: 0 }}>{cargando ? "Revisando…" : "Revisar de nuevo"}</button>
    </div>
    <div style={{ display: "flex", gap: 10 }}>{cifra(r?.porCotizar, "Por cotizar")}{cifra(r?.porAprobar, "Por aprobar")}{cifra(r?.borradores, "Borradores")}</div>
    {revisadoAt && <div style={{ font: "500 12px/1 var(--sans)", color: "var(--text-3)" }}>Revisó a las {revisadoAt.toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" })} · encontró {h.length} {h.length === 1 ? "cosa" : "cosas"}</div>}
    {datos && !h.length && <div style={{ padding: 16, borderRadius: 16, background: "rgba(39,174,96,.08)", color: "#1E8449", font: "700 13px/1.4 var(--sans)" }}>Todo en orden: nada atrasado ni duplicado.</div>}
    {GRUPOS.map(g => {
      const items = h.filter(x => x.tipo === g.tipo); if (!items.length) return null;
      const ab = !!abiertos[g.tipo], rojos = items.filter(x => x.nivel === "rojo").length;
      return <div key={g.tipo} style={{ borderRadius: 16, border: "1px solid rgba(44,42,40,.08)", overflow: "hidden", background: "rgba(255,255,255,.6)" }}>
        <button onClick={() => setAbiertos(a => ({ ...a, [g.tipo]: !ab }))} aria-expanded={ab} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
          <span style={{ width: 9, height: 9, borderRadius: 9, background: rojos ? COLOR.rojo : COLOR.ambar, flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ font: "800 13.5px/1.2 var(--sans)", color: "var(--text)" }}>{g.titulo}</span>
            <span style={{ display: "block", font: "500 11.5px/1.3 var(--sans)", color: "var(--text-3)", marginTop: 2 }}>{g.pista}</span>
          </span>
          <span style={{ font: "800 13px/1 var(--sans)", color: "var(--text)", padding: "5px 9px", borderRadius: 999, background: "rgba(44,42,40,.06)" }}>{items.length}</span>
          <span style={{ color: "var(--text-3)", transform: ab ? "rotate(90deg)" : "none", transition: "transform .2s" }}>›</span>
        </button>
        {ab && items.map(x => <div key={x.id} className="of-fila" onClick={() => onAbrir(x.modulo)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onAbrir(x.modulo); }} title={`Abrir ${MODULO_NOMBRE[x.modulo] || ""}`} style={{ display: "flex", gap: 10, padding: "10px 14px", borderTop: "1px solid rgba(44,42,40,.06)", cursor: "pointer" }}>
          <span style={{ width: 7, height: 7, borderRadius: 7, background: COLOR[x.nivel], marginTop: 6, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ font: "700 12.5px/1.35 var(--sans)", color: "var(--text)" }}>{x.titulo}</div>
            <div style={{ font: "500 12px/1.35 var(--sans)", color: "var(--text-2, #5F5B55)" }}>{x.detalle}</div>
          </div>
          <span style={{ font: "600 11px/1.4 var(--mono, monospace)", color: "var(--text-3)", flexShrink: 0, textAlign: "right" }}>{x.folio}</span>
        </div>)}
      </div>;
    })}
  </div>;
}

export default function OficinaModule({ onBack, onLogout, userName, onAbrirModulo }) {
  const [sel, setSel] = useState("compras");
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [revisadoAt, setRevisadoAt] = useState(null);
  const [ancho, setAncho] = useState(() => window.innerWidth);
  useEffect(() => { const f = () => setAncho(window.innerWidth); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);

  const revisar = useCallback(async () => {
    setCargando(true); setError("");
    try {
      const [solicitudes, cotizaciones, purchases] = await Promise.all(["sp-solicitudes", "sp-cotizaciones", "cp-purchases"].map(k => store.getCloud(k)));
      if (!Array.isArray(solicitudes) || !Array.isArray(cotizaciones) || !Array.isArray(purchases)) throw new Error("sin datos");
      setDatos({ solicitudes, cotizaciones, purchases }); setRevisadoAt(new Date());
    } catch { setError("No pude leer GeoSupply ahorita. Probá de nuevo en un momento."); }
    setCargando(false);
  }, []);
  useEffect(() => { revisar(); }, [revisar]);

  const n = datos ? hallazgosCompras({ ...datos, ahora: new Date() }).length : null;
  const ancha = ancho >= 1180, chica = ancho < 700;
  const depto = DEPTOS.find(d => d.id === sel);

  return <div className="gt-ui" style={{ minHeight: "100dvh", background: "var(--bg)", position: "relative", overflow: "hidden" }}>
    <style>{GT_CSS}</style><style>{CSS}</style>
    <div className="gt-brillo gt-brillo-a" /><div className="gt-brillo gt-brillo-b" />
    <div style={{ position: "relative", zIndex: 2, borderBottom: "1px solid rgba(44,42,40,.08)", padding: chica ? "10px 12px" : "12px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        {onBack && <button className="gt-circulo" onClick={onBack} title="Volver al panel" aria-label="Volver al panel" style={{ width: 40, height: 40, fontSize: 17 }}>←</button>}
        <Logo size={chica ? 28 : 34} />
        <div style={{ font: "800 15px/1 var(--display)", color: "var(--text)" }}>Oficina virtual</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        {!chica && <div style={{ font: "600 13px/1.3 var(--sans)", color: "var(--text)" }}>{userName || "Usuario"}</div>}
        {onLogout && <button onClick={onLogout} style={{ minHeight: 36, padding: "8px 14px", borderRadius: 999, border: "1px solid rgba(192,57,43,.25)", background: "rgba(192,57,43,.06)", color: "#B03024", font: "700 12px/1 var(--sans)", cursor: "pointer", fontFamily: "inherit" }}>{chica ? "Salir" : "Cerrar sesión"}</button>}
      </div>
    </div>
    <div style={{ position: "relative", zIndex: 1, padding: chica ? "14px 12px 28px" : "22px 32px 32px", display: "grid", gridTemplateColumns: ancha ? "minmax(0,1.35fr) minmax(360px,1fr)" : "minmax(0,1fr)", gap: 22, alignItems: "start" }}>
      <div style={{ display: "grid", gridTemplateColumns: chica ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))", gap: 16 }}>
        {DEPTOS.map(d => <Cuarto key={d.id} d={d} activo={sel === d.id} onClick={() => setSel(d.id)} burbuja={d.activo ? (cargando ? "Revisando…" : n != null ? (n ? `Encontré ${n} ${n === 1 ? "cosa" : "cosas"}` : "Todo en orden") : null) : null} />)}
      </div>
      <div style={{ position: ancha ? "sticky" : "static", top: 20 }}>
        {error && sel === "compras" && <div style={{ marginBottom: 12, padding: 14, borderRadius: 16, background: "rgba(192,57,43,.08)", color: "#B03024", font: "600 13px/1.4 var(--sans)" }}>{error}</div>}
        {depto?.activo
          ? <PanelCompras datos={datos} cargando={cargando} revisadoAt={revisadoAt} onRevisar={revisar} onAbrir={(m) => onAbrirModulo?.(m)} />
          : <div className="gt-vidrio" style={{ borderRadius: 24, padding: 24 }}>
              <div style={{ font: "800 16px/1.2 var(--display)", color: "var(--text)" }}>{depto?.nombre}</div>
              <div style={{ font: "500 13px/1.5 var(--sans)", color: "var(--text-3)", marginTop: 8 }}>Esta oficina todavía está vacía. Aquí va a trabajar su agente cuando lo armemos.</div>
            </div>}
      </div>
    </div>
  </div>;
}
