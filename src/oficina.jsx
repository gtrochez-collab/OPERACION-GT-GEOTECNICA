// OFICINA VIRTUAL (22-dic-2026, Gerson: "una oficina grande vista de arriba,
// interactiva, que se pueda mover como un videojuego, estilo Apple como el
// sistema"). Un piso isométrico en SVG con cinco zonas (Compras, Operaciones,
// Dirección, Recursos Humanos, Logística) y un escritorio por agente. Se
// arrastra para moverse, rueda o pellizco para acercar; tocar una zona la
// enfoca y tocar un agente abre lo que encontró. Los agentes son reglas puras
// de src/oficina-calc.js sobre los datos reales: SOLO LEEN y proponen.
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { store } from "./supabase.js";
import { GT_CSS } from "./gt-ui.js";
import { hoyISO } from "./fechas.js";
import { correrAgentes, keysOficina, flotaPatio } from "./oficina-calc.js";

// ── Proyección isométrica ──────────────────────────────────────────────
const TW = 64, TH = 32, ZH = 34;
const P = (x, y, z = 0) => [(x - y) * TW / 2, (x + y) * TH / 2 - z * ZH];
const pts = (...ps) => ps.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");

// Caja con las tres caras que se ven desde abajo a la derecha.
function Caja({ x, y, z = 0, w, d, h, top, izq, der, stroke = "none", op = 1 }) {
  const t = pts(P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h));
  const l = pts(P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h));
  const r = pts(P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h));
  return <g opacity={op}><polygon points={l} fill={izq} stroke={stroke} strokeWidth=".6" /><polygon points={r} fill={der} stroke={stroke} strokeWidth=".6" /><polygon points={t} fill={top} stroke={stroke} strokeWidth=".6" /></g>;
}

// El edificio (izquierda) y el patio (derecha): almacén y parqueo de la flota.
const ZONAS = [
  { id: "compras", nombre: "COMPRAS", x: 1, y: 1, w: 16, h: 10, piso: "#FCEFE4", borde: "#F3D9C3", cols: 3 },
  { id: "logistica", nombre: "LOGÍSTICA", x: 18, y: 1, w: 14, h: 10, piso: "#E7F0FB", borde: "#CCDDF3", cols: 3 },
  { id: "rrhh", nombre: "RECURSOS HUMANOS", x: 1, y: 13, w: 16, h: 10, piso: "#EFEBFA", borde: "#DCD3F3", cols: 3 },
  { id: "direccion", nombre: "COORDINACIÓN DE OPERACIONES", corto: "Mi oficina", x: 18, y: 13, w: 14, h: 10, piso: "#F6F1E8", borde: "#E6DCC9" },
  { id: "almacen", nombre: "ALMACÉN", x: 36, y: 1, w: 16, h: 10, piso: "#F2EEE6", borde: "#DDD5C6", cols: 3, dy: 4.2, alto: 2.6 },
  { id: "patio", nombre: "FLOTA", x: 36, y: 13, w: 16, h: 10, piso: "#E4E5EA", borde: "#D2D3DA", abierto: true },
];
const EDIFICIO = { x: 0, y: 0, w: 33, h: 24 }, PATIO = { x: 35, y: 0, w: 18, h: 24 };
const ANCHO = 53, LARGO = 24;
const nombreCorto = (z) => z.corto || (z.nombre.charAt(0) + z.nombre.slice(1).toLowerCase());

// Dónde va el escritorio de cada agente dentro de su zona.
const puestoDe = (zona, i) => { const c = zona.cols || 2; return { x: zona.x + 2 + (i % c) * 4.7, y: zona.y + 2.2 + (zona.dy || 0) + Math.floor(i / c) * 4 }; };

// Aclara (f > 0) u oscurece (f < 0) un color.
const tono = (hex, f) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))); return `rgb(${c.join(",")})`; };

const ESTADO = {
  te_necesita: { color: "#FF3B30", texto: "te necesita" },
  atento: { color: "#FF9F0A", texto: "atento" },
  al_dia: { color: "#34C759", texto: "al día" },
  proximamente: { color: "#AEAEB2", texto: "próximamente" },
};

const CSS = `
.ofv{position:fixed;inset:0;background:radial-gradient(1400px 900px at 50% 30%,#FFFFFF 0%,#F5F5F7 55%,#ECECF0 100%);overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
.ofv svg{display:block;width:100%;height:100%;cursor:grab}
.ofv svg.arrastrando{cursor:grabbing}
.ofv-bob{animation:ofvBob 3.4s ease-in-out infinite}
@keyframes ofvBob{50%{transform:translateY(-1.6px)}}
.ofv-pant{animation:ofvPant 2.8s ease-in-out infinite}
@keyframes ofvPant{50%{opacity:.72}}
.ofv-pulso{animation:ofvPulso 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes ofvPulso{50%{transform:scale(1.18)}}
.ofv-hoja{animation:ofvHoja 5s ease-in-out infinite;transform-box:fill-box;transform-origin:bottom center}
@keyframes ofvHoja{50%{transform:rotate(2.5deg)}}
.ofv-zona{transition:opacity .45s ease}
.ofv-agente{cursor:pointer}
.ofv-agente:hover .ofv-etiqueta rect.fondo{fill:#FFFFFF}
.ofv-vidrio{background:rgba(255,255,255,.72);backdrop-filter:saturate(180%) blur(22px);-webkit-backdrop-filter:saturate(180%) blur(22px);border:1px solid rgba(255,255,255,.85);box-shadow:0 1px 0 rgba(0,0,0,.04),0 18px 50px -20px rgba(0,0,0,.28)}
.ofv-btn{border:none;background:rgba(255,255,255,.82);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 0 0 1px rgba(0,0,0,.06),0 8px 20px -10px rgba(0,0,0,.3);color:#1D1D1F;font:600 13px/1 var(--sans,system-ui);border-radius:999px;cursor:pointer;font-family:inherit}
.ofv-btn:hover{background:#fff}
.ofv-panel{transition:transform .5s cubic-bezier(.32,.72,0,1),opacity .35s}
.ofv-fila{transition:background .15s;cursor:pointer}
.ofv-fila:hover{background:rgba(0,0,0,.035)}
@media (prefers-reduced-motion:reduce){.ofv-bob,.ofv-pant,.ofv-pulso,.ofv-hoja{animation:none}.ofv-panel{transition:none}}
`;

function Planta({ x, y, s = 1 }) {
  const [px, py] = P(x + .3, y + .3, .45);
  return <g>
    <Caja x={x} y={y} w={.6} d={.6} h={.45} top="#D8D2C8" izq="#E8E3DA" der="#CFC8BC" />
    <g className="ofv-hoja">
      <ellipse cx={px - 7 * s} cy={py - 10 * s} rx={9 * s} ry={13 * s} fill="#7FB77E" />
      <ellipse cx={px + 7 * s} cy={py - 12 * s} rx={9 * s} ry={14 * s} fill="#6AA56B" />
      <ellipse cx={px} cy={py - 22 * s} rx={8 * s} ry={12 * s} fill="#8CC48A" />
    </g>
  </g>;
}

// Un escritorio con su agente: la pantalla mira hacia nosotros (+x) y el agente
// está sentado del otro lado de la mesa, de espaldas.
function Puesto({ a, x, y, activo, onElegir, zoom }) {
  const est = ESTADO[a.estado] || ESTADO.atento;
  const prox = a.estado === "proximamente";
  const n = a.hallazgos.length;
  const [bx, by] = P(x + 1.75, y + 1, .45);
  const [ex, ey] = P(x + 1, y + 1, 2.25);
  const pant = [P(x + .27, y + .62, .8), P(x + .27, y + 1.42, .8), P(x + .27, y + 1.42, 1.32), P(x + .27, y + .62, 1.32)];
  const pantColor = prox ? "#C7C7CC" : a.estado === "te_necesita" ? "#FFB4A8" : a.estado === "al_dia" ? "#BDE8C8" : "#BFD8F7";
  const k = 1 / Math.max(.55, Math.min(zoom, 1.6));
  return <g className="ofv-agente" onClick={(e) => { e.stopPropagation(); onElegir(a.id); }} role="button" aria-label={`Agente de ${a.nombre}`}>
    {/* sombra */}
    <polygon points={pts(P(x - .1, y - .1), P(x + 2.4, y - .1), P(x + 2.4, y + 2.1), P(x - .1, y + 2.1))} fill="rgba(0,0,0,.05)" />
    {/* mesa */}
    <Caja x={x} y={y} w={1.3} d={2} h={.72} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.05)" />
    {/* monitor */}
    <Caja x={x + .15} y={y + .55} w={.1} d={.94} h={.62} z={.74} top="#2C2C2E" izq="#3A3A3C" der="#1C1C1E" />
    <polygon className={prox ? "" : "ofv-pant"} points={pts(...pant)} fill={pantColor} />
    {!prox && [0, 1, 2].map(i => { const [l1x, l1y] = P(x + .28, y + .72 + i * .05, 1.2 - i * .12), [l2x, l2y] = P(x + .28, y + 1.2 - i * .1, 1.2 - i * .12); return <line key={i} x1={l1x} y1={l1y} x2={l2x} y2={l2y} stroke="rgba(255,255,255,.85)" strokeWidth="1.6" strokeLinecap="round" />; })}
    <Caja x={x + .55} y={y + .7} w={.35} d={.6} h={.03} z={.72} top="#F2F2F7" izq="#D1D1D6" der="#C7C7CC" />
    {/* taza */}
    <Caja x={x + .6} y={y + 1.55} w={.18} d={.18} h={.16} z={.72} top={a.color} izq={a.color} der={a.color} op={prox ? .4 : .9} />
    {/* silla y agente (detrás de la mesa, más lejos de nosotros no: del lado +x) */}
    <Caja x={x + 1.45} y={y + .7} w={.65} d={.65} h={.42} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
    {!prox && <g className="ofv-bob">
      <rect x={bx - 11} y={by - 25} width={22} height={27} rx={10} fill={a.color} />
      <circle cx={bx - 1} cy={by - 33} r={9.5} fill="#E8B48A" />
      <path d={`M${bx - 10} ${by - 33} a9.5 9.5 0 0 1 19 -1 q-4 6 -9 7 q-6 -1 -10 -6z`} fill="#3B2A20" />
      <path d={`M${bx - 9} ${by - 16} l-12 6`} stroke="#E8B48A" strokeWidth="5" strokeLinecap="round" />
    </g>}
    <Caja x={x + 2.02} y={y + .72} w={.12} d={.6} h={.62} top="#48484A" izq="#3A3A3C" der="#2C2C2E" />
    {/* etiqueta: siempre del mismo tamaño en pantalla */}
    {zoom < .6 ? <g transform={`translate(${ex} ${ey}) scale(${k})`}>
      <circle r={a.estado === "te_necesita" ? 11 : 6} fill={est.color} stroke="#fff" strokeWidth="2.5" />
      {a.estado === "te_necesita" && <text y={4} textAnchor="middle" fill="#fff" style={{ font: "700 10.5px var(--sans, system-ui)" }}>{n > 99 ? "99+" : n}</text>}
    </g> : <g className="ofv-etiqueta" transform={`translate(${ex} ${ey}) scale(${k})`}>
      {(() => {
        const w = Math.max(70, a.nombre.length * 6.6 + 30);
        return <>
          <rect className="fondo" x={-w / 2} y={-13} width={w} height={26} rx={13} fill={activo ? "#FFFFFF" : "rgba(255,255,255,.9)"} stroke={activo ? "#1D1D1F" : "rgba(0,0,0,.08)"} strokeWidth={activo ? 1.4 : 1} />
          <circle cx={-w / 2 + 13} cy={0} r={4} fill={est.color} />
          <text x={-w / 2 + 23} y={4.2} fill="#1D1D1F" style={{ font: "600 12px var(--sans, system-ui)" }}>{a.nombre}</text>
          {a.estado === "te_necesita" && <g className="ofv-pulso"><circle cx={w / 2 - 2} cy={-12} r={9} fill="#FF3B30" /><text x={w / 2 - 2} y={-8.2} textAnchor="middle" fill="#fff" style={{ font: "700 10.5px var(--sans, system-ui)" }}>{n > 99 ? "99+" : n}</text></g>}
        </>;
      })()}
    </g>}
  </g>;
}

// El letrero grande de la zona, pintado en el piso (como en las oficinas de los videos).
function NombreEnPiso({ z }) {
  const [ox, oy] = P(z.x + .6, z.y + z.h - .5);
  return <text transform={`matrix(${TW / 2} ${TH / 2} ${-TW / 2} ${TH / 2} ${ox} ${oy})`} fill="rgba(60,60,67,.16)" style={{ font: "800 .82px var(--sans, system-ui)", letterSpacing: ".12px" }}>{z.nombre}</text>;
}

const LOMOS = ["#E8762D", "#5E8FD8", "#34A37A", "#D1D1D6", "#9B7BD4", "#3A3A3C"];
function Estante({ x, y }) {
  return <g>
    <Caja x={x} y={y} w={3} d={.35} h={1.5} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" />
    {LOMOS.map((c, j) => <Caja key={j} x={x + .2 + j * .45} y={y + .06} w={.3} d={.25} h={.42 + (j % 3) * .08} z={.85} top={c} izq={c} der="rgba(0,0,0,.18)" />)}
  </g>;
}

function Decoracion() {
  return <g>
    <Planta x={1.4} y={9.6} /><Planta x={15.8} y={1.4} /><Planta x={30.6} y={1.4} s={1.15} /><Planta x={18.4} y={9.6} />
    <Planta x={1.4} y={21.6} s={1.1} /><Planta x={15.8} y={21.6} />
    <Estante x={3} y={1.05} /><Estante x={8} y={1.05} /><Estante x={20} y={1.05} /><Estante x={3} y={13.05} /><Estante x={8} y={13.05} />
  </g>;
}

// El almacén: racks altos con cajas al fondo y tarimas.
function Almacen() {
  const z = ZONAS.find(v => v.id === "almacen");
  const cajas = ["#D9B88F", "#C9A477", "#E3C7A2", "#B8946A"];
  return <g>
    {[0, 1, 2].map(r => { const x = z.x + 1.2 + r * 5, y = z.y + .8; return <g key={r}>
      {[0, 1, 2].map(n => <g key={n}>
        <Caja x={x} y={y} z={.1 + n * .85} w={3.8} d={1.1} h={.08} top="#C7CAD1" izq="#AEB2BA" der="#9EA2AB" />
        {[0, 1, 2, 3].map(k => (r + n + k) % 4 !== 3 && <Caja key={k} x={x + .15 + k * .9} y={y + .15} z={.18 + n * .85} w={.75} d={.8} h={.5 + ((r + k + n) % 2) * .12} top={tono(cajas[(r + n + k) % 4], .12)} izq={cajas[(r + n + k) % 4]} der={tono(cajas[(r + n + k) % 4], -.12)} />)}
      </g>)}
      {[[0, 0], [3.7, 0], [0, 1], [3.7, 1]].map(([dx, dy2], k) => <Caja key={k} x={x + dx} y={y + dy2} w={.1} d={.1} h={2.65} top="#E8762D" izq="#E8762D" der="#C96420" />)}
    </g>; })}
    {/* tarimas con sacos y un montacargas */}
    <Caja x={z.x + 1.3} y={z.y + 3} w={1.4} d={1.2} h={.14} top="#C9A477" izq="#B8946A" der="#A6835B" />
    <Caja x={z.x + 1.4} y={z.y + 3.08} z={.14} w={1.2} d={1} h={.55} top="#E9E6DF" izq="#D8D4CB" der="#C8C3B8" />
    <Caja x={z.x + 13.4} y={z.y + 2.6} w={1.1} d={1.7} h={.55} z={.12} top="#F2B544" izq="#E8A52E" der="#D4921F" />
    <Caja x={z.x + 13.5} y={z.y + 2.7} w={.9} d={.8} h={.7} z={.67} top="#3A3A3C" izq="#2C3440" der="#232A34" />
    <Caja x={z.x + 13.45} y={z.y + 4.3} w={.08} d={.08} h={1.5} top="#3A3A3C" izq="#48484A" der="#2C2C2E" /><Caja x={z.x + 14.4} y={z.y + 4.3} w={.08} d={.08} h={1.5} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
    <Planta x={z.x + 14.6} y={z.y + 8.6} />
  </g>;
}

// Un vehículo de la flota visto en isométrico (el frente mira hacia nosotros).
const VIDRIO = "#2C3440";
function Vehiculo({ v, x, y, zoom, onClick }) {
  // Las piezas se describen a lo largo de "y" y se dibujan giradas: el largo queda sobre x, así se ve el costado.
  const Q = (p) => <Caja {...p} x={x + (p.y - y)} y={y + (p.x - x)} w={p.d} d={p.w} />;
  const c = v.color, top = tono(c, .1), izq = tono(c, -.08), der = tono(c, -.2);
  const rueda = () => null;
  const f = v.forma; let largo = 2.5, alto = 1.2, cuerpo;
  if (f === "moto") { largo = 1.5; alto = .8; cuerpo = <><Q x={x + .45} y={y + .2} w={.26} d={1.3} h={.5} z={.1} top="#3A3A3C" izq="#2C2C2E" der="#1C1C1E" /><Q x={x + .4} y={y + .5} w={.36} d={.6} h={.22} z={.6} top={top} izq={izq} der={der} stroke="rgba(0,0,0,.16)" /></>; }
  else if (f === "lowboy") { largo = 3.6; alto = .7; cuerpo = <>{rueda(.2)}{rueda(.8)}<Q x={x} y={y} w={1.2} d={3.6} h={.16} z={.34} top="#8E8E93" izq="#6E6E73" der="#5A5A5F" /><Q x={x + .1} y={y + 3} w={1} d={.5} h={.3} z={.5} top="#6E6E73" izq="#5A5A5F" der="#48484A" /></>; }
  else if (f === "camion" || f === "mixer" || f === "camioncito") {
    const chico = f === "camioncito"; largo = chico ? 2.6 : 3.4; alto = chico ? 1.3 : 1.8;
    const cab = largo - (chico ? .8 : .95), hc = chico ? .85 : 1.1;
    cuerpo = <>{rueda(.35)}{rueda(cab + .15)}
      <Q x={x} y={y} w={1.2} d={largo} h={.16} z={.3} top="#6E6E73" izq="#5A5A5F" der="#48484A" />
      {f === "mixer" ? <><Q x={x + .1} y={y + .2} w={1} d={cab - .4} h={1.15} z={.46} top="#F7F7F9" izq="#E5E5EA" der="#D1D1D6" /><Q x={x + .08} y={y + .9} w={1.04} d={.3} h={1.19} z={.44} top="#E8762D" izq="#E8762D" der="#C96420" /></>
        : chico ? <><Q x={x} y={y + .05} w={1.2} d={cab - .1} h={.1} z={.46} top="#C7CAD1" izq="#AEB2BA" der="#9EA2AB" />{[[0, 0], [1.12, 0]].map(([dx], k) => <Q key={k} x={x + dx} y={y + .05} w={.08} d={cab - .1} h={.3} z={.56} top="#D1D1D6" izq="#C7CAD1" der="#AEB2BA" />)}</>
        : <Q x={x - .03} y={y + .05} w={1.26} d={cab - .12} h={1.2} z={.46} top="#FAFAFB" izq="#E8E8ED" der="#D7D7DD" stroke="rgba(0,0,0,.05)" />}
      <Q x={x} y={y + cab} w={1.2} d={largo - cab} h={hc * .5} z={.46} top={top} izq={izq} der={der} stroke="rgba(0,0,0,.16)" />
      <Q x={x + .02} y={y + cab + .02} w={1.16} d={largo - cab - .06} h={hc * .5} z={.46 + hc * .5} top={top} izq={VIDRIO} der={VIDRIO} />
    </>;
  } else {
    const suv = f === "suv"; largo = 2.5; alto = 1.15;
    cuerpo = <>{rueda(.3)}{rueda(1.7)}
      <Q x={x} y={y} w={1.2} d={largo} h={.44} z={.24} top={top} izq={izq} der={der} stroke="rgba(0,0,0,.16)" />
      <Q x={x + .06} y={y + (suv ? .25 : 1)} w={1.08} d={suv ? 1.6 : .95} h={.4} z={.68} top={top} izq={VIDRIO} der={VIDRIO} />
    </>;
  }
  const parado = v.estado === "fuera_servicio" || v.estado === "reparacion";
  const [ex, ey] = P(x + largo / 2, y + .6, alto + .55), k = 1 / Math.max(.55, Math.min(zoom, 1.6));
  const alerta = v.urgencia === "vencido" ? "#FF3B30" : v.urgencia === "pronto" ? "#FF9F0A" : null;
  return <g className="ofv-agente" opacity={parado ? .5 : 1} onClick={onClick}>
    <polygon points={pts(P(x - .05, y - .1), P(x + largo + .1, y - .1), P(x + largo + .1, y + 1.35), P(x - .05, y + 1.35))} fill="rgba(0,0,0,.07)" />
    {cuerpo}
    {f !== "moto" && (f === "lowboy" ? [.5, 1.1] : [.6, largo - .65]).map((pos, n) => { const [wx, wy] = P(x + pos, y + 1.22, .2); return <g key={n}><ellipse cx={wx} cy={wy} rx={7} ry={7.6} fill="#1C1C1E" /><ellipse cx={wx} cy={wy} rx={3} ry={3.3} fill="#8E8E93" /></g>; })}
    <title>{`${v.plate} · ${v.nombre}${parado ? " · " + v.estado.replace("_", " ") : ""}`}</title>
    {zoom >= 1.3 || (alerta && zoom >= .8) ? <g transform={`translate(${ex} ${ey}) scale(${k})`}>
      <rect x={-31} y={-9} width={62} height={18} rx={5} fill="#fff" stroke={alerta || "rgba(0,0,0,.25)"} strokeWidth={alerta ? 1.6 : 1} />
      <text y={4} textAnchor="middle" fill="#1D1D1F" style={{ font: "700 9.5px var(--mono, ui-monospace, monospace)" }}>{v.plate.slice(0, 8) || "—"}</text>
    </g> : alerta && <g transform={`translate(${ex} ${ey}) scale(${k})`}><circle r={5.5} fill={alerta} stroke="#fff" strokeWidth="2" /></g>}
  </g>;
}

function Parqueo({ flota, zoom, onElegir }) {
  const z = ZONAS.find(v => v.id === "patio");
  const porCol = 6, carril = 1.58, paso = 3.9;
  const orden = { camion: 0, mixer: 0, lowboy: 0, camioncito: 1, pickup: 2, suv: 2, moto: 3 };
  const lista = [...flota].sort((a, b) => orden[a.forma] - orden[b.forma]);
  const sitios = lista.map((v, i) => ({ v, x: z.x + .5 + Math.floor(i / porCol) * paso, y: z.y + .5 + (i % porCol) * carril }));
  sitios.sort((a, b) => (a.x + a.y) - (b.x + b.y));
  return <g>
    {[0, 1, 2, 3].map(c => Array.from({ length: porCol + 1 }, (_, i) => { const x = z.x + .35 + c * paso, y = z.y + .32 + i * carril; return <line key={c + "-" + i} x1={P(x, y)[0]} y1={P(x, y)[1]} x2={P(x + 3.6, y)[0]} y2={P(x + 3.6, y)[1]} stroke="#fff" strokeWidth="2" opacity=".85" />; }))}
    {sitios.map(s => <Vehiculo key={s.v.id} v={s.v} x={s.x} y={s.y} zoom={zoom} onClick={(e) => { e.stopPropagation(); onElegir(); }} />)}
  </g>;
}

// Tu oficina: escritorio grande, pantalla de la operación, sala y mesa de reuniones.
function MiOficina({ n, zoom, onElegir, activo, resumen }) {
  const d = ZONAS.find(z => z.id === "direccion");
  const x = d.x + 5.2, y = d.y + 3.2;
  const [ex, ey] = P(x + 1.6, y + 1.7, 2.7);
  const k = 1 / Math.max(.55, Math.min(zoom, 1.6));
  const alf = pts(P(d.x + 3.4, d.y + 2.2), P(d.x + 10.6, d.y + 2.2), P(d.x + 10.6, d.y + 7.2), P(d.x + 3.4, d.y + 7.2));
  // la pantalla grande va en la pared del fondo (plano y = d.y)
  const W = (px, pz) => P(d.x + px, d.y + .05, pz);
  return <g className="ofv-agente" onClick={(e) => { e.stopPropagation(); onElegir("vos"); }}>
    <polygon points={alf} fill="#EADFCB" stroke="#DCCDB2" strokeWidth="1" />
    {/* pantalla de la operación */}
    <polygon points={pts(W(4, .45), W(10, .45), W(10, 1.6), W(4, 1.6))} fill="#1D1D1F" stroke="#3A3A3C" strokeWidth="2" />
    {resumen.map((r, i) => { const bx = 4.5 + i * 1.1, h = .15 + .75 * r.frac; return <g key={r.id}>
      <polygon points={pts(W(bx, .6), W(bx + .6, .6), W(bx + .6, .6 + h), W(bx, .6 + h))} fill={r.rojos ? "#FF6B5E" : "#5FD38A"} className="ofv-pant" />
    </g>; })}
    {/* librero con el casco de oro */}
    <Estante x={d.x + .6} y={d.y + .2} />
    <Caja x={d.x + 11.2} y={d.y + .3} w={1.6} d={.5} h={1} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" />
    <Caja x={d.x + 11.7} y={d.y + .38} w={.55} d={.34} h={.26} z={1} top="#F4D675" izq="#E9B949" der="#C9982A" /><Caja x={d.x + 11.62} y={d.y + .36} w={.72} d={.4} h={.06} z={1} top="#E9B949" izq="#C9982A" der="#B8891A" />
    {/* escritorio grande con dos monitores */}
    <Caja x={x} y={y} w={1.5} d={3.4} h={.74} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.05)" />
    {[.35, 1.85].map((dy2, i) => <g key={i}>
      <Caja x={x + .2} y={y + dy2} w={.1} d={1.25} h={.68} z={.76} top="#2C2C2E" izq="#3A3A3C" der="#1C1C1E" />
      <polygon className="ofv-pant" points={pts(P(x + .32, y + dy2 + .08, .84), P(x + .32, y + dy2 + 1.17, .84), P(x + .32, y + dy2 + 1.17, 1.38), P(x + .32, y + dy2 + .08, 1.38))} fill={i ? "#BFD8F7" : "#FFD3B0"} />
    </g>)}
    <Caja x={x + .75} y={y + 1.25} w={.35} d={.7} h={.03} z={.74} top="#F2F2F7" izq="#D1D1D6" der="#C7C7CC" />
    <Caja x={x + .8} y={y + 2.9} w={.2} d={.2} h={.18} z={.74} top="#E8762D" izq="#E8762D" der="#C96420" />
    <Caja x={x + 1.9} y={y + 1.35} w={.75} d={.75} h={.45} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
    <g className="ofv-bob">{(() => { const [vx, vy] = P(x + 2.25, y + 1.72, .45); return <>
      <rect x={vx - 12} y={vy - 27} width={24} height={29} rx={11} fill="#1D1D1F" />
      <circle cx={vx - 1} cy={vy - 36} r={10} fill="#E8B48A" />
      <path d={`M${vx - 11} ${vy - 36} a10 10 0 0 1 20 -1 q-4 6 -10 7 q-6 -1 -10 -6z`} fill="#2A1E17" />
      <path d={`M${vx - 10} ${vy - 17} l-13 6`} stroke="#E8B48A" strokeWidth="5" strokeLinecap="round" />
    </>; })()}</g>
    <Caja x={x + 2.55} y={y + 1.38} w={.13} d={.7} h={.7} top="#48484A" izq="#3A3A3C" der="#2C2C2E" />
    {/* sala: sofá, mesita y sillón */}
    <Caja x={d.x + .8} y={d.y + 4.2} w={1.25} d={3} h={.45} top="#D9E5F2" izq="#C9D8E8" der="#B7C9DD" />
    <Caja x={d.x + .8} y={d.y + 4.2} w={.35} d={3} h={.95} top="#C9D8E8" izq="#B7C9DD" der="#A9BCD2" />
    <Caja x={d.x + 2.5} y={d.y + 5} w={1} d={1.4} h={.32} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" />
    <Caja x={d.x + 2.8} y={d.y + 5.4} w={.22} d={.22} h={.16} z={.32} top="#E8762D" izq="#E8762D" der="#C96420" />
    <Planta x={d.x + .8} y={d.y + 8.2} s={1.25} /><Planta x={d.x + 12.8} y={d.y + 8.8} s={1.1} /><Planta x={d.x + 3.2} y={d.y + .5} />
    {/* mesa de reuniones */}
    <Caja x={d.x + 9.6} y={d.y + 6.9} w={3} d={1.5} h={.62} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.05)" />
    {[0, 1, 2].map(i => <Caja key={i} x={d.x + 9.8 + i * 1} y={d.y + 8.6} w={.55} d={.5} h={.4} top="#D1D1D6" izq="#C7C7CC" der="#AEAEB2" />)}
    {[0, 1, 2].map(i => <Caja key={"b" + i} x={d.x + 9.8 + i * 1} y={d.y + 6.2} w={.55} d={.5} h={.4} top="#D1D1D6" izq="#C7C7CC" der="#AEAEB2" />)}
    {/* barra de café */}
    <Caja x={d.x + 5} y={d.y + 8.4} w={3} d={.9} h={.9} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.05)" />
    <Caja x={d.x + 5.3} y={d.y + 8.55} w={.55} d={.5} h={.5} z={.9} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
    <Caja x={d.x + 6.6} y={d.y + 8.6} w={.22} d={.22} h={.26} z={.9} top="#E8762D" izq="#E8762D" der="#C96420" />
    {zoom >= .6 && <g transform={`translate(${ex} ${ey}) scale(${k})`}>
      <rect x={-112} y={-15} width={224} height={30} rx={15} fill="#1D1D1F" stroke={activo ? "#E8762D" : "none"} strokeWidth="2" />
      <text x={n > 0 ? -98 : 0} y={4.5} textAnchor={n > 0 ? "start" : "middle"} fill="#fff" style={{ font: "700 12px var(--sans, system-ui)" }}>Coordinador de Operaciones</text>
      {n > 0 && <g className="ofv-pulso"><rect x={76} y={-9} width={28} height={18} rx={9} fill="#FF3B30" /><text x={90} y={4} textAnchor="middle" fill="#fff" style={{ font: "700 10.5px var(--sans, system-ui)" }}>{n}</text></g>}
    </g>}
  </g>;
}

const limites = (z, pad = .6) => {
  const c = [P(z.x - pad, z.y - pad), P(z.x + z.w + pad, z.y - pad), P(z.x + z.w + pad, z.y + z.h + pad), P(z.x - pad, z.y + z.h + pad), P(z.x - pad, z.y - pad, 2.4)];
  const xs = c.map(p => p[0]), ys = c.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
const TODO = limites({ x: 0, y: 0, w: ANCHO, h: LARGO }, .4);

const COLOR_NIVEL = { rojo: "#FF3B30", ambar: "#FF9F0A", info: "#8E8E93" };
const NOMBRE_MODULO = { geosupply: "GeoSupply", "compras-operaciones": "GeoShopping", rrhh: "GeoTeam", logistica: "GeoLogistics", maquinas: "GeoMachinery" };

function Panel({ sel, agentes, onCerrar, onAbrir, onElegir, chica }) {
  const [verTodos, setVerTodos] = useState(false);
  useEffect(() => setVerTodos(false), [sel]);
  if (!sel) return null;
  const esVos = sel === "vos";
  const a = esVos ? null : agentes.find(x => x.id === sel);
  const zona = a ? ZONAS.find(z => z.id === a.zona) : null;
  const lista = esVos ? [] : a?.hallazgos || [];
  const tope = verTodos ? lista.length : 25;
  const est = a ? ESTADO[a.estado] : null;
  return <div className="ofv-vidrio ofv-panel" style={{ position: "absolute", zIndex: 5, ...(chica ? { left: 8, right: 8, bottom: 8, maxHeight: "58vh" } : { right: 16, top: 80, bottom: 16, width: 370 }), borderRadius: 26, display: "flex", flexDirection: "column", overflow: "hidden" }} onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
    <div style={{ padding: "18px 18px 12px", display: "flex", gap: 12, alignItems: "flex-start" }}>
      <div style={{ width: 44, height: 44, borderRadius: 999, background: esVos ? "#1D1D1F" : a.color, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", font: "700 15px/1 var(--sans)" }}>{esVos ? "Vos" : a.nombre.slice(0, 2).toUpperCase()}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ font: "600 11px/1 var(--sans)", color: "#86868B", letterSpacing: ".06em", textTransform: "uppercase" }}>{esVos ? "Coordinación de Operaciones" : zona?.nombre}</div>
        <div style={{ font: "700 19px/1.2 var(--sans)", color: "#1D1D1F", marginTop: 4 }}>{esVos ? "Lo que te necesita" : `Agente de ${a.nombre}`}</div>
        {!esVos && <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 8, padding: "4px 10px", borderRadius: 999, background: "rgba(0,0,0,.04)", font: "600 12px/1 var(--sans)", color: "#1D1D1F" }}><span style={{ width: 7, height: 7, borderRadius: 7, background: est.color }} />{est.texto}{lista.length ? ` · ${lista.length}` : ""}</div>}
      </div>
      <button className="ofv-btn" onClick={onCerrar} aria-label="Cerrar" style={{ width: 32, height: 32, padding: 0, fontSize: 16 }}>×</button>
    </div>
    {!esVos && <div style={{ padding: "0 18px 12px", font: "500 13px/1.45 var(--sans)", color: "#6E6E73" }}>{a.oficio}</div>}
    <div style={{ overflowY: "auto", borderTop: "1px solid rgba(0,0,0,.06)", flex: 1 }}>
      {esVos && agentes.filter(x => x.estado === "te_necesita").map(x => <div key={x.id} className="ofv-fila" onClick={() => onElegir(x.id)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 18px", borderBottom: "1px solid rgba(0,0,0,.05)" }}>
        <span style={{ width: 30, height: 30, borderRadius: 30, background: x.color, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ font: "600 14px/1.3 var(--sans)", color: "#1D1D1F" }}>{x.nombre} <span style={{ color: "#86868B", fontWeight: 500 }}>· {ZONAS.find(z => z.id === x.zona)?.nombre.toLowerCase()}</span></div>
          <div style={{ font: "500 12.5px/1.35 var(--sans)", color: "#6E6E73", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.hallazgos[0]?.titulo}</div>
        </div>
        <span style={{ font: "700 12px/1 var(--sans)", color: "#fff", background: "#FF3B30", padding: "5px 9px", borderRadius: 999 }}>{x.hallazgos.filter(h => h.nivel === "rojo").length}</span>
      </div>)}
      {esVos && !agentes.some(x => x.estado === "te_necesita") && <div style={{ padding: 24, font: "600 14px/1.4 var(--sans)", color: "#248A3D" }}>Nada te necesita ahorita.</div>}
      {!esVos && a.estado === "proximamente" && <div style={{ padding: 24, font: "500 14px/1.45 var(--sans)", color: "#6E6E73" }}>Este escritorio todavía está vacío. Aquí va a trabajar este agente cuando lo armemos.</div>}
      {!esVos && a.error && <div style={{ padding: "14px 18px", font: "600 13px/1.4 var(--sans)", color: "#C4321F" }}>No pude revisar: {a.error}</div>}
      {!esVos && a.estado === "al_dia" && <div style={{ padding: 24, font: "600 14px/1.4 var(--sans)", color: "#248A3D" }}>Todo en orden.</div>}
      {lista.slice(0, tope).map(h => <div key={h.id} className="ofv-fila" onClick={() => onAbrir(h.modulo)} title={`Abrir ${NOMBRE_MODULO[h.modulo] || ""}`} style={{ display: "flex", gap: 10, padding: "11px 18px", borderBottom: "1px solid rgba(0,0,0,.05)" }}>
        <span style={{ width: 8, height: 8, borderRadius: 8, background: COLOR_NIVEL[h.nivel], marginTop: 6, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ font: "600 13.5px/1.35 var(--sans)", color: "#1D1D1F" }}>{h.titulo}</div>
          <div style={{ font: "500 12.5px/1.4 var(--sans)", color: "#6E6E73" }}>{h.detalle}</div>
        </div>
        {h.folio && <span style={{ font: "500 11px/1.5 var(--mono, ui-monospace, monospace)", color: "#86868B", flexShrink: 0 }}>{h.folio}</span>}
      </div>)}
      {lista.length > tope && <button className="ofv-btn" onClick={() => setVerTodos(true)} style={{ margin: "12px 18px 16px", padding: "10px 14px" }}>Ver los {lista.length - tope} que faltan</button>}
    </div>
  </div>;
}

export default function OficinaModule({ onBack, userName, onAbrirModulo }) {
  const [agentes, setAgentes] = useState(null);
  const [flota, setFlota] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [revisadoAt, setRevisadoAt] = useState(null);
  const [sel, setSel] = useState(null);
  const [zonaSel, setZonaSel] = useState(null);
  const [tam, setTam] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [cam, setCam] = useState(null);           // {cx, cy, z}
  const [arrastrando, setArrastrando] = useState(false);
  const [pista, setPista] = useState(() => !localStorage.getItem("gt-oficina-pista"));
  const camRef = useRef(null); camRef.current = cam;
  const animRef = useRef(0);
  const punteros = useRef(new Map());
  const gesto = useRef({ movido: 0, dist: 0 });
  const svgRef = useRef(null);
  const chica = tam.w < 760;

  const revisar = useCallback(async () => {
    setCargando(true);
    const hoy = hoyISO(), K = keysOficina(hoy), datos = {};
    await Promise.all(Object.entries(K).map(async ([k, key]) => { try { datos[k] = await store.getCloud(key); } catch { datos[k] = null; } }));
    Object.keys(datos).forEach(k => { if (datos[k] == null && k !== "corteActual" && k !== "evalConfig") datos[k] = []; });
    setAgentes(correrAgentes(datos, hoy)); setFlota(flotaPatio(datos.vehiculos, hoy)); setRevisadoAt(new Date()); setCargando(false);
  }, []);
  useEffect(() => { revisar(); }, [revisar]);
  useEffect(() => { const f = () => setTam({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);

  // Cámara: encuadrar un rectángulo del mundo.
  const encuadre = useCallback((b, margen = 1, minimo = .25) => {
    const libreW = tam.w - (!chica && sel ? 400 : 0), libreH = tam.h - 90 - (chica && sel ? tam.h * .55 : 0);
    const z = Math.min(libreW / ((b.x1 - b.x0) * margen), libreH / ((b.y1 - b.y0) * margen));
    const cx = (b.x0 + b.x1) / 2 + (!chica && sel ? 200 / Math.max(minimo, z) : 0), cy = (b.y0 + b.y1) / 2 - 30 / z + (chica && sel ? tam.h * .27 / Math.max(minimo, z) : 0);
    return { cx, cy, z: Math.max(minimo, Math.min(z, 2.6)) };
  }, [tam, chica, sel]);
  const volarA = useCallback((dest) => {
    cancelAnimationFrame(animRef.current);
    const ini = camRef.current;
    if (!ini || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setCam(dest); return; }
    const t0 = performance.now(), dur = 750, ease = (t) => 1 - Math.pow(1 - t, 3);
    const paso = (t) => {
      const k = ease(Math.min(1, (t - t0) / dur));
      setCam({ cx: ini.cx + (dest.cx - ini.cx) * k, cy: ini.cy + (dest.cy - ini.cy) * k, z: ini.z * Math.pow(dest.z / ini.z, k) });
      if (k < 1) animRef.current = requestAnimationFrame(paso);
    };
    animRef.current = requestAnimationFrame(paso);
  }, []);
  useEffect(() => { if (!cam) setCam(encuadre(TODO, 1.04)); }, [cam, encuadre]);

  const verTodo = () => { setZonaSel(null); setSel(null); volarA({ ...encuadre(TODO, 1.04) }); };
  const entrarZona = (id) => {
    const z = ZONAS.find(x => x.id === id); if (!z || z.deco) return;
    setZonaSel(id); volarA(encuadre(limites(z), 1.08, chica ? .4 : .8));
  };
  const elegirAgente = (id) => {
    setSel(id);
    const a = agentes?.find(x => x.id === id);
    const zid = id === "vos" ? "direccion" : a?.zona;
    if (zid) { setZonaSel(zid); }
  };
  // Al abrir o cerrar el panel, reencuadrar la zona para que no quede debajo.
  useEffect(() => {
    if (!zonaSel) return;
    const z = ZONAS.find(x => x.id === zonaSel); if (z) volarA(encuadre(limites(z), 1.08, chica ? .4 : .8));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, zonaSel]);
  useEffect(() => { const f = (e) => { if (e.key === "Escape") { if (sel) setSel(null); else verTodo(); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); });

  // Arrastrar, rueda y pellizco.
  const aMundo = (sx, sy, c = camRef.current) => ({ x: c.cx + (sx - tam.w / 2) / c.z, y: c.cy + (sy - tam.h / 2) / c.z });
  const zoomEn = (sx, sy, factor) => {
    cancelAnimationFrame(animRef.current);
    setCam(c => { const z = Math.max(.25, Math.min(3, c.z * factor)); const m = aMundo(sx, sy, c); return { z, cx: m.x - (sx - tam.w / 2) / z, cy: m.y - (sy - tam.h / 2) / z }; });
  };
  const quitarPista = () => { if (pista) { setPista(false); try { localStorage.setItem("gt-oficina-pista", "1"); } catch { /* sin storage */ } } };
  const onPointerDown = (e) => {
    cancelAnimationFrame(animRef.current);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesto.current.movido = 0;
    if (punteros.current.size === 2) { const [a, b] = [...punteros.current.values()]; gesto.current.dist = Math.hypot(a.x - b.x, a.y - b.y); }
  };
  const onPointerMove = (e) => {
    const prev = punteros.current.get(e.pointerId); if (!prev) return;
    const act = { x: e.clientX, y: e.clientY };
    if (punteros.current.size === 1) {
      const dx = act.x - prev.x, dy = act.y - prev.y;
      gesto.current.movido += Math.abs(dx) + Math.abs(dy);
      if (gesto.current.movido > 4) { setArrastrando(true); quitarPista(); try { svgRef.current?.setPointerCapture?.(e.pointerId); } catch { /* ya no está */ } }
      setCam(c => ({ ...c, cx: c.cx - dx / c.z, cy: c.cy - dy / c.z }));
    } else if (punteros.current.size === 2) {
      punteros.current.set(e.pointerId, act);
      const [a, b] = [...punteros.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (gesto.current.dist > 0) zoomEn((a.x + b.x) / 2, (a.y + b.y) / 2, d / gesto.current.dist);
      gesto.current.dist = d; gesto.current.movido += 10; quitarPista();
      return;
    }
    punteros.current.set(e.pointerId, act);
  };
  const onPointerUp = (e) => { punteros.current.delete(e.pointerId); if (!punteros.current.size) setTimeout(() => setArrastrando(false), 0); };
  useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const f = (e) => { e.preventDefault(); quitarPista(); zoomEn(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022))); };
    el.addEventListener("wheel", f, { passive: false });
    return () => el.removeEventListener("wheel", f);
  });
  // Un clic que vino de arrastrar no cuenta como clic.
  const siEsClic = (fn) => (e) => { if (gesto.current.movido > 6) { e.stopPropagation(); return; } fn(e); };

  const porZona = useMemo(() => {
    const m = {}; (agentes || []).forEach(a => (m[a.zona] ||= []).push(a)); return m;
  }, [agentes]);
  const teNecesitan = (agentes || []).filter(a => a.estado === "te_necesita");
  const resumen = ZONAS.filter(z => porZona[z.id]).map(z => { const ag = porZona[z.id].filter(a => a.estado !== "proximamente"), rojos = ag.filter(a => a.estado === "te_necesita").length; return { id: z.id, rojos, frac: ag.length ? rojos / ag.length : 0 }; });
  const zoom = cam?.z || 1;
  const vb = cam ? `${cam.cx - tam.w / 2 / cam.z} ${cam.cy - tam.h / 2 / cam.z} ${tam.w / cam.z} ${tam.h / cam.z}` : `${TODO.x0} ${TODO.y0} ${TODO.x1 - TODO.x0} ${TODO.y1 - TODO.y0}`;

  // Todo lo que tiene volumen, ordenado de atrás hacia adelante.
  const puestos = ZONAS.filter(z => !z.deco).flatMap(z => (porZona[z.id] || []).map((a, i) => ({ a, z, ...puestoDe(z, i) })));
  puestos.sort((p, q) => (p.x + p.y) - (q.x + q.y));

  return <div className="ofv gt-ui">
    <style>{GT_CSS}</style><style>{CSS}</style>
    <svg ref={svgRef} viewBox={vb} className={arrastrando ? "arrastrando" : ""} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClick={siEsClic(() => { if (sel) setSel(null); })}>
      <defs>
        <filter id="ofv-sombra" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="24" stdDeviation="26" floodColor="#000" floodOpacity=".14" /></filter>
      </defs>
      {/* la losa del piso */}
      <g filter="url(#ofv-sombra)"><Caja x={EDIFICIO.x} y={EDIFICIO.y} z={-.5} w={EDIFICIO.w} d={EDIFICIO.h} h={.5} top="#FAFAFB" izq="#E8E8ED" der="#DCDCE1" /></g>
      {/* el patio: asfalto claro, con la calle que lo une al edificio */}
      <g filter="url(#ofv-sombra)"><Caja x={PATIO.x} y={PATIO.y} z={-.5} w={PATIO.w} d={PATIO.h} h={.38} top="#EEEEF1" izq="#DADBE0" der="#CFD0D6" /></g>
      <Caja x={EDIFICIO.x + EDIFICIO.w} y={10.6} z={-.5} w={PATIO.x - EDIFICIO.w} d={2.8} h={.38} top="#EEEEF1" izq="#DADBE0" der="#CFD0D6" />
      {/* zonas */}
      {ZONAS.map(z => {
        const atenuada = zonaSel && zonaSel !== z.id;
                return <g key={z.id} className="ofv-zona" opacity={atenuada ? .45 : 1} onClick={siEsClic((e) => { e.stopPropagation(); setSel(null); entrarZona(z.id); })} style={{ cursor: "pointer" }}>
          <polygon points={pts(P(z.x, z.y), P(z.x + z.w, z.y), P(z.x + z.w, z.y + z.h), P(z.x, z.y + z.h))} fill={z.piso} stroke={z.borde} strokeWidth="1.5" />
          {/* paredes al fondo: vidrio en las oficinas, lámina clara en el almacén; el parqueo va abierto */}
          {!z.abierto && (() => { const a = z.alto || 1.7, lam = !!z.alto; return <>
            <polygon points={pts(P(z.x, z.y), P(z.x + z.w, z.y), P(z.x + z.w, z.y, a), P(z.x, z.y, a))} fill={lam ? "#ECEDF1" : "rgba(255,255,255,.55)"} stroke="rgba(255,255,255,.95)" strokeWidth="1.2" />
            <polygon points={pts(P(z.x, z.y), P(z.x, z.y + z.h), P(z.x, z.y + z.h, a), P(z.x, z.y, a))} fill={lam ? "#E2E3E8" : "rgba(255,255,255,.4)"} stroke="rgba(255,255,255,.95)" strokeWidth="1.2" />
            <polyline points={pts(P(z.x, z.y + z.h, a), P(z.x, z.y, a), P(z.x + z.w, z.y, a))} fill="none" stroke="rgba(0,0,0,.08)" strokeWidth="1" />
          </>; })()}
          <NombreEnPiso z={z} />
        </g>;
      })}
      <Decoracion />
      <g opacity={zonaSel && zonaSel !== "almacen" ? .45 : 1} style={{ transition: "opacity .45s", pointerEvents: "none" }}><Almacen /></g>
      <g opacity={zonaSel && zonaSel !== "patio" ? .45 : 1} style={{ transition: "opacity .45s" }}><Parqueo flota={flota} zoom={zoom} onElegir={() => { if (gesto.current.movido > 6) return; setSel("flota"); setZonaSel("patio"); }} /></g>
      <g opacity={zonaSel && zonaSel !== "direccion" ? .45 : 1} style={{ transition: "opacity .45s" }}><MiOficina n={teNecesitan.length} zoom={zoom} activo={sel === "vos"} resumen={resumen} onElegir={(id) => { if (gesto.current.movido > 6) return; elegirAgente(id); }} /></g>
      {puestos.map(p => <g key={p.a.id} opacity={zonaSel && zonaSel !== p.z.id ? .45 : 1} style={{ transition: "opacity .45s" }}>
        <Puesto a={p.a} x={p.x} y={p.y} zoom={zoom} activo={sel === p.a.id} onElegir={(id) => { if (gesto.current.movido > 6) return; elegirAgente(id); }} />
      </g>)}
      {/* letreros flotantes de cada zona (visibles de lejos), encima de todo */}
      {zoom < .6 && ZONAS.filter(z => !z.deco).map(z => {
        const rojos = (porZona[z.id] || []).filter(a => a.estado === "te_necesita").length;
        const [cx, cy] = P(z.x + z.w / 2, z.y, 2.1);
        const k = 1 / Math.max(.45, Math.min(zoom, 1.6));
        return <g key={z.id} opacity={zonaSel && zonaSel !== z.id ? .5 : 1} transform={`translate(${cx} ${cy}) scale(${k})`} style={{ pointerEvents: "none" }}>
          <rect x={-84} y={-17} width={168} height={34} rx={17} fill="rgba(255,255,255,.94)" stroke="rgba(0,0,0,.06)" />
          <text x={rojos ? -8 : 0} y={5} textAnchor="middle" fill="#1D1D1F" style={{ font: "700 13px var(--sans, system-ui)" }}>{nombreCorto(z)}</text>
          {rojos > 0 && <g className="ofv-pulso"><circle cx={62} cy={0} r={10} fill="#FF3B30" /><text x={62} y={4} textAnchor="middle" fill="#fff" style={{ font: "700 11px var(--sans, system-ui)" }}>{rojos}</text></g>}
        </g>;
      })}
      {!agentes && <text x={(TODO.x0 + TODO.x1) / 2} y={(TODO.y0 + TODO.y1) / 2} textAnchor="middle" fill="#86868B" style={{ font: "600 18px var(--sans, system-ui)" }}>Los agentes están llegando a la oficina…</text>}
    </svg>

    {/* barra de arriba */}
    <div style={{ position: "absolute", top: 14, left: 14, right: 14, zIndex: 4, display: "flex", alignItems: "center", gap: 10, pointerEvents: "none" }}>
      <div className="ofv-vidrio" style={{ pointerEvents: "auto", display: "flex", alignItems: "center", gap: 10, padding: "7px 14px 7px 7px", borderRadius: 999 }}>
        {onBack && <button className="ofv-btn" onClick={onBack} aria-label="Volver al panel" style={{ width: 36, height: 36, padding: 0, fontSize: 16 }}>←</button>}
        <div>
          <div style={{ font: "700 15px/1.1 var(--sans)", color: "#1D1D1F" }}>Oficina virtual</div>
          <div style={{ font: "500 11.5px/1.2 var(--sans)", color: "#86868B" }}>{cargando ? "Los agentes están revisando…" : revisadoAt ? `Revisaron a las ${revisadoAt.toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" })}` : ""}</div>
        </div>
      </div>
      {agentes && !chica && <div className="ofv-vidrio" style={{ pointerEvents: "auto", display: "flex", gap: 14, padding: "11px 16px", borderRadius: 999, font: "600 12.5px/1 var(--sans)", color: "#1D1D1F" }}>
        {[["te_necesita", "te necesitan"], ["atento", "atentos"], ["al_dia", "al día"]].map(([k, t]) => <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 8, background: ESTADO[k].color }} />{agentes.filter(a => a.estado === k).length} {t}</span>)}
      </div>}
      <div style={{ flex: 1 }} />
      <button className="ofv-btn" onClick={revisar} disabled={cargando} style={{ pointerEvents: "auto", padding: "11px 16px", whiteSpace: "nowrap" }}>{cargando ? "Revisando…" : chica ? "Revisar" : "Revisar de nuevo"}</button>
      {!chica && <div className="ofv-vidrio" style={{ pointerEvents: "auto", padding: "11px 16px", borderRadius: 999, font: "600 12.5px/1 var(--sans)", color: "#1D1D1F" }}>{userName}</div>}
    </div>

    {/* zonas rápidas + controles */}
    <div style={{ position: "absolute", left: 14, bottom: 14, zIndex: 4, display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start", ...(chica && sel ? { display: "none" } : {}) }}>
      <div className="ofv-vidrio" style={{ display: "flex", flexWrap: "nowrap", overflowX: "auto", gap: 4, padding: 5, borderRadius: 999, maxWidth: "calc(100vw - 28px)", scrollbarWidth: "none" }}>
        <button className="ofv-btn" onClick={verTodo} style={{ padding: "9px 13px", whiteSpace: "nowrap", flexShrink: 0, background: !zonaSel ? "#1D1D1F" : undefined, color: !zonaSel ? "#fff" : undefined, boxShadow: "none" }}>Todo el piso</button>
        {ZONAS.filter(z => !z.deco).map(z => <button key={z.id} className="ofv-btn" onClick={() => { setSel(null); entrarZona(z.id); }} style={{ padding: "9px 13px", whiteSpace: "nowrap", flexShrink: 0, background: zonaSel === z.id ? "#1D1D1F" : "transparent", color: zonaSel === z.id ? "#fff" : undefined, boxShadow: "none" }}>{nombreCorto(z)}</button>)}
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <button className="ofv-btn" aria-label="Acercar" onClick={() => zoomEn(tam.w / 2, tam.h / 2, 1.3)} style={{ width: 38, height: 38, padding: 0, fontSize: 18 }}>+</button>
        <button className="ofv-btn" aria-label="Alejar" onClick={() => zoomEn(tam.w / 2, tam.h / 2, 1 / 1.3)} style={{ width: 38, height: 38, padding: 0, fontSize: 18 }}>−</button>
      </div>
    </div>
    {pista && agentes && <div className="ofv-vidrio" style={{ position: "absolute", left: "50%", bottom: chica ? 120 : 24, transform: "translateX(-50%)", zIndex: 4, padding: "10px 16px", borderRadius: 999, font: "600 12.5px/1.2 var(--sans)", color: "#1D1D1F", pointerEvents: "none", whiteSpace: "nowrap" }}>Arrastrá para moverte · {chica ? "pellizcá" : "rueda"} para acercar · tocá un agente</div>}

    <Panel sel={sel} agentes={agentes || []} chica={chica} onCerrar={() => setSel(null)} onElegir={elegirAgente} onAbrir={(m) => onAbrirModulo?.(m)} />
  </div>;
}
