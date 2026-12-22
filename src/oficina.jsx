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
import { correrAgentes, keysOficina, flotaPatio, inventarioOficina, responderAgente, responderTodos, saberCompras, guiaCompras } from "./oficina-calc.js";
import { responderManual } from "./lucia-sabe.js";
import { propuestasLucia, ideasLucia, aplicarPropuestaEnSolicitud } from "./lucia.js";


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
  { id: "compras", nombre: "COMPRAS", x: 1, y: 1, w: 16, h: 11.5, piso: "#FCEFE4", borde: "#F3D9C3", tinta: "#D98A52", cols: 2, dx: 2, dy: 1, paso: 6 },
  { id: "logistica", nombre: "LOGÍSTICA", x: 18, y: 1, w: 6.5, h: 11.5, piso: "#E7F0FB", borde: "#CCDDF3", tinta: "#6F9BD6", cols: 1, dy: 1.5 },
  { id: "sala", nombre: "SALA", corto: "Sala de reuniones", x: 25.5, y: 1, w: 6.5, h: 11.5, piso: "#F1F2F5", borde: "#DDDFE5", tinta: "#8E9099" },
  { id: "rrhh", nombre: "RECURSOS HUMANOS", paso: 4.3, x: 1, y: 14, w: 14, h: 11.5, piso: "#EFEBFA", borde: "#DCD3F3", tinta: "#9A86D6", cols: 3 },
  { id: "direccion", nombre: "OPERACIONES", corto: "Mi oficina", x: 16, y: 14, w: 16, h: 11.5, piso: "#F6F1E8", borde: "#E6DCC9", tinta: "#B79A63" },
  { id: "almacen", nombre: "ALMACÉN", x: 39, y: 1, w: 22, h: 11.5, piso: "#F2EEE6", borde: "#DDD5C6", tinta: "#A9966F", cols: 2, dy: 4.4, dx: 4.5, paso: 6, alto: 2.9 },
  { id: "patio", nombre: "FLOTA", x: 39, y: 14, w: 22, h: 11.5, piso: "#E4E5EA", borde: "#D2D3DA", tinta: "#8E9099", abierto: true },
];
const EDIFICIO = { x: 0, y: 0, w: 33, h: 26.5 }, PATIO = { x: 38, y: 0, w: 24, h: 26.5 }, CALLE = { x: 33.6, w: 3.8 };
const ANCHO = 62, LARGO = 26.5;
const nombreCorto = (z) => z.corto || (z.nombre.charAt(0) + z.nombre.slice(1).toLowerCase());

// Dónde va el escritorio de cada agente dentro de su zona.
const puestoDe = (zona, i) => { const c = zona.cols || 2; return { x: zona.x + 2 + (zona.dx || 0) + (i % c) * (zona.paso || 4.7), y: zona.y + 2.2 + (zona.dy || 0) + Math.floor(i / c) * 4 }; };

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
.ofv-paseo{animation:ofvPaseo 40s ease-in-out infinite}
@keyframes ofvPaseo{0%,62%{transform:translate(0,0)}68%{transform:translate(46px,23px)}74%{transform:translate(46px,58px)}84%{transform:translate(46px,58px)}90%{transform:translate(46px,23px)}96%,100%{transform:translate(0,0)}}
.ofv-chat-burbuja{white-space:pre-wrap;word-break:break-word}
.ofv-oyendo{animation:ofvOye 1.2s ease-in-out infinite}
@keyframes ofvOye{50%{box-shadow:0 0 0 7px rgba(255,59,48,.18)}}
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
@media (prefers-reduced-motion:reduce){.ofv-bob,.ofv-pant,.ofv-pulso,.ofv-hoja,.ofv-paseo{animation:none}.ofv-panel{transition:none}}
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
    {!prox && <g className="ofv-paseo" style={{ animationDelay: `${-((a.id.length * 7 + a.id.charCodeAt(0) * 3) % 40)}s`, animationDuration: `${34 + (a.id.charCodeAt(1) % 9) * 2}s` }}><g className="ofv-bob">
      <rect x={bx - 11} y={by - 25} width={22} height={27} rx={10} fill={a.color} />
      <circle cx={bx - 1} cy={by - 33} r={9.5} fill="#E8B48A" />
      <path d={`M${bx - 10} ${by - 33} a9.5 9.5 0 0 1 19 -1 q-4 6 -9 7 q-6 -1 -10 -6z`} fill="#3B2A20" />
      <path d={`M${bx - 9} ${by - 16} l-12 6`} stroke="#E8B48A" strokeWidth="5" strokeLinecap="round" />
    </g></g>}
    <Caja x={x + 2.02} y={y + .72} w={.12} d={.6} h={.62} top="#48484A" izq="#3A3A3C" der="#2C2C2E" />
    {/* etiqueta: siempre del mismo tamaño en pantalla */}
    {zoom < .6 ? <g transform={`translate(${ex} ${ey}) scale(${k})`}>
      <circle r={a.estado === "te_necesita" ? 11 : 6} fill={est.color} stroke="#fff" strokeWidth="2.5" />
      {a.estado === "te_necesita" && <text y={4} textAnchor="middle" fill="#fff" style={{ font: "700 10.5px var(--sans, system-ui)" }}>{n > 99 ? "99+" : n}</text>}
    </g> : <g className="ofv-etiqueta" transform={`translate(${ex} ${ey}) scale(${k})`}>
      {(() => {
        const w = Math.max(84, Math.max((a.persona || "").length * 7.4, a.nombre.length * 5.6) + 34);
        return <>
          <rect className="fondo" x={-w / 2} y={-17} width={w} height={34} rx={17} fill={activo ? "#FFFFFF" : "rgba(255,255,255,.92)"} stroke={activo ? "#1D1D1F" : "rgba(0,0,0,.08)"} strokeWidth={activo ? 1.4 : 1} />
          <circle cx={-w / 2 + 14} cy={0} r={4} fill={est.color} />
          <text x={-w / 2 + 24} y={-1.5} fill="#1D1D1F" style={{ font: "700 12.5px var(--sans, system-ui)" }}>{a.persona || a.nombre}</text>
          <text x={-w / 2 + 24} y={11} fill="#86868B" style={{ font: "500 10px var(--sans, system-ui)" }}>{a.nombre}</text>
          {a.estado === "te_necesita" && <g className="ofv-pulso"><circle cx={w / 2 - 2} cy={-15} r={9} fill="#FF3B30" /><text x={w / 2 - 2} y={-11.2} textAnchor="middle" fill="#fff" style={{ font: "700 10.5px var(--sans, system-ui)" }}>{n > 99 ? "99+" : n}</text></g>}
        </>;
      })()}
    </g>}
  </g>;
}

// El letrero grande de la zona, pintado en el piso (como en las oficinas de los videos).
function NombreEnPiso({ z, rojos }) {
  const [ox, oy] = P(z.x + .7, z.y + z.h - .45);
  const ancho = z.nombre.length * .78 + .5;
  return <g transform={`matrix(${TW / 2} ${TH / 2} ${-TW / 2} ${TH / 2} ${ox} ${oy})`} style={{ pointerEvents: "none" }}>
    <text fill={z.tinta} opacity=".62" style={{ font: "800 1px var(--sans, system-ui)", letterSpacing: ".1px" }}>{z.nombre}</text>
    {rojos > 0 && <g className="ofv-pulso"><rect x={ancho} y={-.86} width={1.5} height={.98} rx={.49} fill="#FF3B30" /><text x={ancho + .75} y={-.1} textAnchor="middle" fill="#fff" style={{ font: "800 .7px var(--sans, system-ui)" }}>{rojos}</text></g>}
  </g>;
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
    <Planta x={1.4} y={9.4} /><Planta x={15.8} y={1.4} /><Planta x={23.4} y={9.6} />
    <Planta x={1.4} y={22.4} s={1.1} />
    <Estante x={3} y={1.05} /><Estante x={8} y={1.05} /><Estante x={19.6} y={1.05} /><Estante x={11.6} y={14.05} />
  </g>;
}

// El rótulo de la empresa, parado sobre el borde del fondo del edificio.
const LOGO_URL = `${import.meta.env.BASE_URL}brand/logo-color.png`;
function Rotulo() {
  const x0 = 9, y0 = .12, arriba = 5.3, alto = 2.3, ancho = 15;
  const [ox, oy] = P(x0, y0, arriba);
  return <g style={{ pointerEvents: "none" }}>
    {[1.2, ancho - 1.4].map((u, i) => <Caja key={i} x={x0 + u} y={y0 - .05} w={.2} d={.2} h={arriba - alto} top="#C7CAD1" izq="#AEB2BA" der="#9EA2AB" />)}
    <Caja x={x0} y={y0 - .12} z={arriba - alto} w={ancho} d={.22} h={alto} top="#F2F2F7" izq="#FFFFFF" der="#D1D1D6" />
    <g transform={`matrix(${TW / 2} ${TH / 2} 0 ${ZH} ${ox} ${oy + ZH * .0})`}>
      <g transform="translate(0 0)">
        <rect x={0} y={0} width={ancho} height={alto} fill="#FFFFFF" />
        <rect x={0} y={alto - .09} width={ancho} height={.09} fill="#E8762D" />
        <svg x={.45} y={.3} width={1.7} height={1.7} viewBox="0 0 523 523" preserveAspectRatio="xMinYMid slice"><image href={LOGO_URL} width="1443" height="523" /></svg>
        <text x={2.5} y={1.48} textLength={ancho - 3.1} lengthAdjust="spacingAndGlyphs" fill="#4A4A4F" style={{ font: "800 1.05px var(--sans, system-ui)" }}>GEOTECNICA <tspan fill="#E8762D">GROUP</tspan></text>
      </g>
    </g>
  </g>;
}

// El almacén: racks altos con cajas al fondo y tarimas.
function Almacen({ onInventario, zoom }) {
  const z = ZONAS.find(v => v.id === "almacen");
  const cajas = ["#D9B88F", "#C9A477", "#E3C7A2", "#B8946A"];
  const [lx, ly] = P(z.x + 11, z.y + 1.3, 3.5), k = 1 / Math.max(.55, Math.min(zoom, 1.6));
  return <g>
    <g className="ofv-agente" onClick={onInventario}>
    <polygon points={pts(P(z.x + .8, z.y + .5), P(z.x + 21, z.y + .5), P(z.x + 21, z.y + 2.2), P(z.x + .8, z.y + 2.2))} fill="rgba(0,0,0,.04)" />
    {[0, 1, 2, 3].map(r => { const x = z.x + 1.2 + r * 5.1, y = z.y + .8; return <g key={r}>
      {[0, 1, 2].map(n => <g key={n}>
        <Caja x={x} y={y} z={.1 + n * .85} w={3.8} d={1.1} h={.08} top="#C7CAD1" izq="#AEB2BA" der="#9EA2AB" />
        {[0, 1, 2, 3].map(k => (r + n + k) % 4 !== 3 && <Caja key={k} x={x + .15 + k * .9} y={y + .15} z={.18 + n * .85} w={.75} d={.8} h={.5 + ((r + k + n) % 2) * .12} top={tono(cajas[(r + n + k) % 4], .12)} izq={cajas[(r + n + k) % 4]} der={tono(cajas[(r + n + k) % 4], -.12)} />)}
      </g>)}
      {[[0, 0], [3.7, 0], [0, 1], [3.7, 1]].map(([dx, dy2], k) => <Caja key={k} x={x + dx} y={y + dy2} w={.1} d={.1} h={2.65} top="#E8762D" izq="#E8762D" der="#C96420" />)}
    </g>; })}
    {zoom >= .6 && <g className="ofv-etiqueta" transform={`translate(${lx} ${ly}) scale(${k})`}>
      <rect className="fondo" x={-48} y={-13} width={96} height={26} rx={13} fill="rgba(255,255,255,.92)" stroke="rgba(0,0,0,.08)" />
      <circle cx={-34} cy={0} r={4} fill="#C9A477" /><text x={-24} y={4.2} fill="#1D1D1F" style={{ font: "600 12px var(--sans, system-ui)" }}>Inventario</text>
    </g>}
    </g>
    {/* tarimas con sacos y un montacargas */}
    <Caja x={z.x + 1.3} y={z.y + 3} w={1.4} d={1.2} h={.14} top="#C9A477" izq="#B8946A" der="#A6835B" />
    <Caja x={z.x + 1.4} y={z.y + 3.08} z={.14} w={1.2} d={1} h={.55} top="#E9E6DF" izq="#D8D4CB" der="#C8C3B8" />
    <Caja x={z.x + 19.6} y={z.y + 2.6} w={1.1} d={1.7} h={.55} z={.12} top="#F2B544" izq="#E8A52E" der="#D4921F" />
    <Caja x={z.x + 19.7} y={z.y + 2.7} w={.9} d={.8} h={.7} z={.67} top="#3A3A3C" izq="#2C3440" der="#232A34" />
    <Caja x={z.x + 19.65} y={z.y + 4.3} w={.08} d={.08} h={1.5} top="#3A3A3C" izq="#48484A" der="#2C2C2E" /><Caja x={z.x + 20.6} y={z.y + 4.3} w={.08} d={.08} h={1.5} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
    <Planta x={z.x + 20.4} y={z.y + 9.2} />
    {/* tarimas listas para salir, junto al portón */}
    {[0, 1, 2].map(k => <g key={k}><Caja x={z.x + .9} y={z.y + 5.2 + k * 1.7} w={1.4} d={1.2} h={.14} top="#C9A477" izq="#B8946A" der="#A6835B" /><Caja x={z.x + 1} y={z.y + 5.28 + k * 1.7} z={.14} w={1.2} d={1} h={.4 + k * .2} top={k === 1 ? "#F7F7F9" : "#E3C7A2"} izq={k === 1 ? "#E5E5EA" : "#D9B88F"} der={k === 1 ? "#D1D1D6" : "#C9A477"} /></g>)}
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
  const porCol = 5, carril = 1.62, paso = 4.2;
  const orden = { moto: 0, suv: 1, pickup: 1, camioncito: 2, camion: 3, mixer: 3, lowboy: 4 };   // lo bajito adelante del rótulo del almacén
  const lista = [...flota].sort((a, b) => orden[a.forma] - orden[b.forma]);
  const sitios = lista.map((v, i) => ({ v, x: z.x + 1 + Math.floor(i / porCol) * paso, y: z.y + 1.4 + (i % porCol) * carril }));
  sitios.sort((a, b) => (a.x + a.y) - (b.x + b.y));
  return <g>
    {[0, 1, 2, 3, 4].map(c => Array.from({ length: porCol + 1 }, (_, i) => { const x = z.x + .85 + c * paso, y = z.y + 1.22 + i * carril; return <line key={c + "-" + i} x1={P(x, y)[0]} y1={P(x, y)[1]} x2={P(x + 3.6, y)[0]} y2={P(x + 3.6, y)[1]} stroke="#fff" strokeWidth="2" opacity=".85" />; }))}
    {sitios.map(s => <Vehiculo key={s.v.id} v={s.v} x={s.x} y={s.y} zoom={zoom} onClick={(e) => { e.stopPropagation(); onElegir(); }} />)}
  </g>;
}

// Tu oficina: escritorio grande, pantalla de la operación, sala y mesa de reuniones.
// La sala de reuniones: mesa larga con los agentes sentados y la pantalla.
function Sala({ agentes, zoom, onElegir, activo }) {
  const z = ZONAS.find(x => x.id === "sala");
  const mx = z.x + 2.4, my = z.y + 2.4, mw = 1.7, md = 6.6;
  const sentados = (agentes || []).filter(a => !a.sinPuesto);
  const sillas = sentados.map((a, i) => { const lado = i % 2, fila = Math.floor(i / 2); return { a, x: lado ? mx + mw + .25 : mx - 1.05, y: my + .5 + fila * 1.55 }; });
  const [ex, ey] = P(z.x + z.w / 2, z.y + 1.6, 2.6);
  const k = 1 / Math.max(.55, Math.min(zoom, 1.6));
  const W = (px, pz) => P(z.x + px, z.y + .05, pz + .75);
  return <g className="ofv-agente" onClick={(e) => { e.stopPropagation(); onElegir("sala"); }}>
    <polygon points={pts(P(z.x + 1, z.y + 1.4), P(z.x + z.w - .8, z.y + 1.4), P(z.x + z.w - .8, z.y + 10.2), P(z.x + 1, z.y + 10.2))} fill="#E6E8EE" />
    <polygon points={pts(W(1.2, .3), W(5.4, .3), W(5.4, 1.9), W(1.2, 1.9))} fill="#1D1D1F" stroke="#3A3A3C" strokeWidth="2" />
    <polygon points={pts(W(1.5, .5), W(5.1, .5), W(5.1, 1.7), W(1.5, 1.7))} fill="#2C3E5A" className="ofv-pant" />
    {sillas.filter(c => c.x < mx).map(c => <Persona key={c.a.id} {...c} />)}
    <Caja x={mx} y={my} w={mw} d={md} h={.72} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.06)" />
    {[1.2, 3.2, 5.2].map((v, i) => <Caja key={i} x={mx + .6} y={my + v} w={.5} d={.4} h={.04} z={.72} top="#F2F2F7" izq="#E5E5EA" der="#D1D1D6" />)}
    {sillas.filter(c => c.x > mx).map(c => <Persona key={c.a.id} {...c} />)}
    {zoom >= .6 && <g className="ofv-etiqueta" transform={`translate(${ex} ${ey}) scale(${k})`}>
      <rect className="fondo" x={-66} y={-14} width={132} height={28} rx={14} fill={activo ? "#fff" : "rgba(255,255,255,.92)"} stroke={activo ? "#1D1D1F" : "rgba(0,0,0,.08)"} strokeWidth={activo ? 1.4 : 1} />
      <text x={0} y={4.4} textAnchor="middle" fill="#1D1D1F" style={{ font: "600 12px var(--sans, system-ui)" }}>Sala de reuniones</text>
    </g>}
  </g>;
}
function Persona({ a, x, y }) {
  const [bx, by] = P(x + .5, y + .4, .45);
  return <g>
    <Caja x={x} y={y} w={.8} d={.8} h={.42} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
    <path d={`M${bx - 8} ${by - 2} Q${bx} ${by - 26} ${bx + 8} ${by - 2} Z`} fill={a.color} />
    <circle cx={bx} cy={by - 28} r={6.5} fill="#E8B48A" /><path d={`M${bx - 6.5} ${by - 30} a6.5 6.5 0 0 1 13 0 z`} fill="#3A2A20" />
  </g>;
}

function MiOficina({ n, zoom, onElegir, activo, resumen, nombre }) {
  const d = ZONAS.find(z => z.id === "direccion");
  const x = d.x + 6.4, y = d.y + 3.2;
  const [ex, ey] = P(x + 1.6, y + 1.7, 2.7);
  const k = 1 / Math.max(.55, Math.min(zoom, 1.6));
  const alf = pts(P(d.x + 4.4, d.y + 2.2), P(d.x + 12, d.y + 2.2), P(d.x + 12, d.y + 7.2), P(d.x + 4.4, d.y + 7.2));
  // la pantalla grande va en la pared del fondo (plano y = d.y)
  const W = (py, pz) => P(d.x + .05, d.y + py - 1.2, pz + .75);
  return <g className="ofv-agente" onClick={(e) => { e.stopPropagation(); onElegir("vos"); }}>
    <polygon points={alf} fill="#EADFCB" stroke="#DCCDB2" strokeWidth="1" />
    {/* pantalla de la operación */}
    <polygon points={pts(W(4, .45), W(10, .45), W(10, 1.6), W(4, 1.6))} fill="#1D1D1F" stroke="#3A3A3C" strokeWidth="2" />
    {resumen.map((r, i) => { const bx = 4.5 + i * 1.1, h = .15 + .75 * r.frac; return <g key={r.id}>
      <polygon points={pts(W(bx, .6), W(bx + .6, .6), W(bx + .6, .6 + h), W(bx, .6 + h))} fill={r.rojos ? "#FF6B5E" : "#5FD38A"} className="ofv-pant" />
    </g>; })}
    {/* librero con el casco de oro */}
    <Caja x={d.x + 13.2} y={d.y + .3} w={1.6} d={.5} h={1} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" />
    <Caja x={d.x + 13.7} y={d.y + .38} w={.55} d={.34} h={.26} z={1} top="#F4D675" izq="#E9B949" der="#C9982A" /><Caja x={d.x + 13.62} y={d.y + .36} w={.72} d={.4} h={.06} z={1} top="#E9B949" izq="#C9982A" der="#B8891A" />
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
    <Planta x={d.x + .8} y={d.y + 8.2} s={1.25} /><Planta x={d.x + 14.8} y={d.y + 8.8} s={1.1} /><Planta x={d.x + 15} y={d.y + .5} />
    {/* mesa de reuniones */}
    <Caja x={d.x + 11.6} y={d.y + 6.9} w={3} d={1.5} h={.62} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.05)" />
    {[0, 1, 2].map(i => <Caja key={i} x={d.x + 11.8 + i * 1} y={d.y + 8.6} w={.55} d={.5} h={.4} top="#D1D1D6" izq="#C7C7CC" der="#AEAEB2" />)}
    {[0, 1, 2].map(i => <Caja key={"b" + i} x={d.x + 11.8 + i * 1} y={d.y + 6.2} w={.55} d={.5} h={.4} top="#D1D1D6" izq="#C7C7CC" der="#AEAEB2" />)}
    {/* barra de café */}
    <Caja x={d.x + 5} y={d.y + 8.4} w={3} d={.9} h={.9} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.05)" />
    <Caja x={d.x + 5.3} y={d.y + 8.55} w={.55} d={.5} h={.5} z={.9} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
    <Caja x={d.x + 6.6} y={d.y + 8.6} w={.22} d={.22} h={.26} z={.9} top="#E8762D" izq="#E8762D" der="#C96420" />
    {zoom >= .6 && <g transform={`translate(${ex} ${ey}) scale(${k})`}>
      <rect x={-100} y={-23} width={200} height={46} rx={23} fill="#1D1D1F" stroke={activo ? "#E8762D" : "none"} strokeWidth="2" />
      <text x={n > 0 ? -82 : 0} y={-3} textAnchor={n > 0 ? "start" : "middle"} fill="#fff" style={{ font: "700 13px var(--sans, system-ui)" }}>{nombre || "Vos"}</text>
      <text x={n > 0 ? -82 : 0} y={12} textAnchor={n > 0 ? "start" : "middle"} fill="rgba(255,255,255,.66)" style={{ font: "500 10.5px var(--sans, system-ui)" }}>Coordinador de Operaciones</text>
      {n > 0 && <g className="ofv-pulso"><rect x={58} y={-10} width={30} height={20} rx={10} fill="#FF3B30" /><text x={73} y={4} textAnchor="middle" fill="#fff" style={{ font: "700 11px var(--sans, system-ui)" }}>{n}</text></g>}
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
const NOMBRE_MODULO = { geosupply: "GeoSupply", "compras-operaciones": "GeoShopping", rrhh: "GeoTeam", logistica: "GeoLogistics", maquinas: "GeoMachinery", geoinventory: "GeoInventory" };

// Dictado: el navegador escucha y escribe (Chrome, Edge y Safari, también en el celular); al terminar manda solo.
function useDictado(setTexto, alTerminar, reinicio) {
  const Reconocedor = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const [oyendo, setOyendo] = useState(false);
  const recRef = useRef(null);
  useEffect(() => () => { try { recRef.current?.abort(); } catch { /* nada */ } }, [reinicio]);
  const dictar = () => {
    if (oyendo) { try { recRef.current?.stop(); } catch { /* nada */ } return; }
    if (!Reconocedor) return;
    const r = new Reconocedor();
    r.lang = "es-HN"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let final = "";
    r.onresult = (ev) => {
      let parcial = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const t = ev.results[i][0].transcript; if (ev.results[i].isFinal) final += t; else parcial += t; }
      setTexto((final + parcial).trim());
    };
    r.onend = () => { setOyendo(false); recRef.current = null; if (final.trim()) alTerminar(final.trim()); };
    r.onerror = () => { setOyendo(false); recRef.current = null; };
    recRef.current = r; setOyendo(true); setTexto("");
    try { r.start(); } catch { setOyendo(false); }
  };
  return { Reconocedor, oyendo, dictar };
}

const Microfono = ({ oyendo, onClick }) => <button type="button" onClick={onClick} className={`ofv-btn${oyendo ? " ofv-oyendo" : ""}`} aria-label={oyendo ? "Dejar de escuchar" : "Hablar"} title={oyendo ? "Te estoy escuchando… tocá para terminar" : "Tocá y hablá"} style={{ width: 40, height: 40, padding: 0, flexShrink: 0, background: oyendo ? "#FF3B30" : "#fff", color: oyendo ? "#fff" : "#1D1D1F" }}>
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
</button>;

// Hablarle a todo el equipo sin entrar a nadie: barra abajo y las respuestas encima.
function ChatEquipo({ agentes, chica, onElegir, ancho, enSala }) {
  const [texto, setTexto] = useState("");
  const [msgs, setMsgs] = useState(() => { try { return JSON.parse(sessionStorage.getItem("ofv-chat-equipo") || "[]"); } catch { return []; } });
  useEffect(() => { try { sessionStorage.setItem("ofv-chat-equipo", JSON.stringify(msgs.slice(-40))); } catch { /* sin espacio */ } }, [msgs]);
  const [abierto, setAbierto] = useState(false);
  const finRef = useRef(null), mandarRef = useRef(null);
  const { Reconocedor, oyendo, dictar } = useDictado(setTexto, (t) => mandarRef.current?.(t), null);
  useEffect(() => { finRef.current?.scrollIntoView({ block: "end" }); }, [msgs, abierto]);
  const mandar = (q) => {
    const pregunta = (q ?? texto).trim(); if (!pregunta) return;
    setMsgs(m => [...m, { de: "yo", texto: pregunta }, { de: "equipo", ...responderTodos(agentes, pregunta) }]);
    setTexto(""); setAbierto(true);
  };
  mandarRef.current = mandar;
  const color = (id) => agentes.find(a => a.id === id)?.color || "#8E8E93";
  if (enSala) return <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
    <div style={{ overflowY: "auto", flex: 1, padding: "4px 14px 8px", display: "flex", flexDirection: "column", gap: 8 }}>
      {msgs.map((m, i) => m.de === "yo"
        ? <div key={i} className="ofv-chat-burbuja" style={{ alignSelf: "flex-end", maxWidth: "86%", background: "#E8762D", color: "#fff", borderRadius: "18px 18px 6px 18px", padding: "8px 13px", font: "500 13.5px/1.4 var(--sans)" }}>{m.texto}</div>
        : <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6, alignSelf: "flex-start", maxWidth: "96%" }}>
          {m.texto && <div className="ofv-chat-burbuja" style={{ background: "rgba(0,0,0,.05)", borderRadius: "18px 18px 18px 6px", padding: "8px 13px", font: "600 13.5px/1.4 var(--sans)", color: "#1D1D1F" }}>{m.texto}</div>}
          {m.partes.map(pp => <div key={pp.id} onClick={() => onElegir(pp.id)} style={{ display: "flex", gap: 9, cursor: "pointer", background: "rgba(255,255,255,.7)", border: "1px solid rgba(0,0,0,.06)", borderRadius: 16, padding: "8px 11px" }}>
            <div style={{ width: 28, height: 28, borderRadius: 99, background: color(pp.id), color: "#fff", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", font: "700 10.5px/1 var(--sans)" }}>{pp.persona.slice(0, 2).toUpperCase()}</div>
            <div style={{ minWidth: 0 }}><div style={{ font: "700 12.5px/1.3 var(--sans)", color: "#1D1D1F" }}>{pp.persona} <span style={{ fontWeight: 500, color: "#86868B" }}>· {pp.nombre}</span></div><div className="ofv-chat-burbuja" style={{ font: "500 12.5px/1.4 var(--sans)", color: "#3A3A3C" }}>{pp.texto}</div></div>
          </div>)}
        </div>)}
      <div ref={finRef} />
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "4px 14px 8px" }}>
      {["¿Qué está pasando?", "Lo urgente", "¿Qué me proponen?", "¿Qué mejorarían?"].map(t => <button key={t} className="ofv-btn" onClick={() => mandar(t === "¿Qué está pasando?" ? "resumen" : t)} style={{ padding: "7px 11px", fontSize: 12 }}>{t}</button>)}
    </div>
    <form onSubmit={(e) => { e.preventDefault(); mandar(); }} style={{ display: "flex", gap: 8, padding: "6px 14px 14px" }}>
      {Reconocedor && <Microfono oyendo={oyendo} onClick={dictar} />}
      <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={oyendo ? "Te escuchamos…" : "Hablale al equipo…"} style={{ flex: 1, minWidth: 0, border: "1px solid rgba(0,0,0,.1)", borderRadius: 999, padding: "10px 14px", font: "500 14px/1.2 var(--sans)", background: "#fff", outline: "none", fontFamily: "inherit" }} />
      <button type="submit" className="ofv-btn" aria-label="Enviar" style={{ width: 40, height: 40, padding: 0, flexShrink: 0, background: "#E8762D", color: "#fff", fontSize: 16 }}>↑</button>
    </form>
  </div>;
  return <div style={{ position: "absolute", zIndex: 4, ...(chica ? { left: 8, right: 8, bottom: 104 } : { right: 16, bottom: ancho >= 1290 ? 16 : 108, width: 410 }), display: "flex", flexDirection: "column", gap: 8 }}>
    {abierto && msgs.length > 0 && <div className="ofv-vidrio ofv-panel" style={{ borderRadius: 24, maxHeight: chica ? "42vh" : "56vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", padding: "12px 14px 8px 16px" }}>
        <div style={{ flex: 1, font: "700 13.5px/1.2 var(--sans)", color: "#1D1D1F" }}>Todo el equipo</div>
        <button className="ofv-btn" onClick={() => setMsgs([])} style={{ padding: "6px 10px", fontSize: 12, marginRight: 6 }}>Limpiar</button>
        <button className="ofv-btn" aria-label="Esconder" onClick={() => setAbierto(false)} style={{ width: 30, height: 30, padding: 0 }}>×</button>
      </div>
      <div style={{ overflowY: "auto", padding: "4px 14px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
        {msgs.map((m, i) => m.de === "yo"
          ? <div key={i} className="ofv-chat-burbuja" style={{ alignSelf: "flex-end", maxWidth: "86%", background: "#E8762D", color: "#fff", borderRadius: "18px 18px 6px 18px", padding: "8px 13px", font: "500 13.5px/1.4 var(--sans)" }}>{m.texto}</div>
          : <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6, alignSelf: "flex-start", maxWidth: "94%" }}>
            {m.texto && <div className="ofv-chat-burbuja" style={{ background: "rgba(0,0,0,.05)", borderRadius: "18px 18px 18px 6px", padding: "8px 13px", font: "600 13.5px/1.4 var(--sans)", color: "#1D1D1F" }}>{m.texto}</div>}
            {m.partes.map(p => <div key={p.id} onClick={() => onElegir(p.id)} title={`Abrir a ${p.persona}`} style={{ display: "flex", gap: 9, cursor: "pointer", background: "rgba(255,255,255,.7)", border: "1px solid rgba(0,0,0,.06)", borderRadius: 16, padding: "8px 11px" }}>
              <div style={{ width: 28, height: 28, borderRadius: 99, background: color(p.id), color: "#fff", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", font: "700 10.5px/1 var(--sans)" }}>{p.persona.slice(0, 2).toUpperCase()}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: "700 12.5px/1.3 var(--sans)", color: "#1D1D1F" }}>{p.persona} <span style={{ fontWeight: 500, color: "#86868B" }}>· {p.nombre}</span></div>
                <div className="ofv-chat-burbuja" style={{ font: "500 12.5px/1.4 var(--sans)", color: "#3A3A3C" }}>{p.texto}</div>
              </div>
            </div>)}
          </div>)}
        <div ref={finRef} />
      </div>
    </div>}
    <form className="ofv-vidrio" onSubmit={(e) => { e.preventDefault(); mandar(); }} style={{ display: "flex", gap: 7, alignItems: "center", padding: 6, borderRadius: 999 }}>
      {Reconocedor && <Microfono oyendo={oyendo} onClick={dictar} />}
      <input value={texto} onChange={(e) => setTexto(e.target.value)} onFocus={() => msgs.length && setAbierto(true)} placeholder={oyendo ? "Te escuchamos…" : "Hablale a todo el equipo…"} style={{ flex: 1, minWidth: 0, border: "none", background: "transparent", padding: "8px 6px", font: "500 14px/1.2 var(--sans)", outline: "none", fontFamily: "inherit", color: "#1D1D1F" }} />
      {!texto && !chica && <button type="button" className="ofv-btn" onClick={() => mandar("¿Qué es lo más urgente?")} style={{ padding: "8px 11px", fontSize: 12, whiteSpace: "nowrap", boxShadow: "none", background: "rgba(0,0,0,.05)" }}>Lo urgente</button>}
      <button type="submit" className="ofv-btn" aria-label="Enviar" style={{ width: 40, height: 40, padding: 0, flexShrink: 0, background: "#E8762D", color: "#fff", fontSize: 16 }}>↑</button>
    </form>
  </div>;
}

const CONF = { alta: { t: "Segura", c: "#248A3D", bg: "rgba(52,199,89,.12)" }, media: { t: "Bastante segura", c: "#B26A00", bg: "rgba(255,159,10,.14)" }, baja: { t: "No estoy segura", c: "#C4321F", bg: "rgba(255,59,48,.1)" } };
function TarjetaPropuesta({ p, puede, ocupada, onAprobar, onDescartar }) {
  const [motivo, setMotivo] = useState(p.motivo || "");
  const [porqueNo, setPorqueNo] = useState(null);
  const dev = p.accion === "devolver", cf = CONF[p.confianza] || CONF.media;
  return <div style={{ margin: "0 14px 12px", padding: 14, borderRadius: 18, background: "rgba(255,255,255,.78)", border: "1px solid rgba(0,0,0,.07)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span style={{ font: "700 11px/1 var(--sans)", padding: "5px 9px", borderRadius: 999, background: dev ? "rgba(255,59,48,.1)" : "rgba(52,199,89,.12)", color: dev ? "#C4321F" : "#248A3D" }}>{dev ? "Devolver" : "Aprobar"}</span>
      <span style={{ font: "600 11px/1 var(--sans)", padding: "5px 9px", borderRadius: 999, background: cf.bg, color: cf.c }}>{cf.t}</span>
      <span style={{ flex: 1 }} />
      <span style={{ font: "500 11px/1 var(--mono, ui-monospace, monospace)", color: "#86868B" }}>{p.folio}</span>
    </div>
    <div style={{ font: "700 14.5px/1.3 var(--sans)", color: "#1D1D1F", marginTop: 9 }}>{p.titulo}</div>
    <div style={{ font: "500 12px/1.4 var(--sans)", color: "#86868B", marginTop: 2 }}>{p.proyecto} · {String(p.residente || "").split(".")[0]} · {p.espera === 0 ? "llegó hoy" : `espera hace ${p.espera} ${p.espera === 1 ? "día" : "días"}`}{p.estimado > 0 ? ` · ≈ L ${Math.round(p.estimado).toLocaleString("es-HN")}${p.conPrecio < p.lineas.length ? " (sin precio de todo)" : ""}` : ""}</div>
    <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 2 }}>
      {p.lineas.map(l => <div key={l.id} style={{ font: "500 12.5px/1.35 var(--sans)", color: "#3A3A3C" }}>· {Number(l.cantidad).toLocaleString("es-HN")} {l.unidad} {l.descripcion}{l.donde ? <span style={{ color: "#86868B" }}> — {l.donde.proveedor}</span> : null}</div>)}
    </div>
    <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 14, background: "rgba(0,0,0,.035)" }}>
      {p.porque.map((t, i) => <div key={i} style={{ font: "500 12.5px/1.4 var(--sans)", color: "#1D1D1F", marginTop: i ? 3 : 0 }}>· {t}</div>)}
    </div>
    {dev && <div style={{ marginTop: 10 }}>
      <div style={{ font: "600 11.5px/1.3 var(--sans)", color: "#86868B", marginBottom: 4 }}>Lo que va a leer el ingeniero</div>
      <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(0,0,0,.1)", borderRadius: 12, padding: "8px 10px", font: "500 13px/1.4 var(--sans)", fontFamily: "inherit", resize: "vertical", background: "#fff" }} />
    </div>}
    {porqueNo !== null && <div style={{ marginTop: 10 }}>
      <input autoFocus value={porqueNo} onChange={(e) => setPorqueNo(e.target.value)} placeholder="¿Por qué no? (opcional, así aprendo)" style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(0,0,0,.1)", borderRadius: 999, padding: "9px 13px", font: "500 13px/1.2 var(--sans)", fontFamily: "inherit", background: "#fff" }} />
    </div>}
    {puede ? <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
      {porqueNo === null ? <>
        <button className="ofv-btn" disabled={!!ocupada} onClick={() => onAprobar(p, motivo)} style={{ flex: 1, padding: "10px 12px", background: dev ? "#C4321F" : "#1D1D1F", color: "#fff" }}>{ocupada === p.id ? "Guardando…" : dev ? "Sí, devolver" : "Sí, aprobar"}</button>
        <button className="ofv-btn" disabled={!!ocupada} onClick={() => setPorqueNo("")} style={{ padding: "10px 14px" }}>No</button>
      </> : <>
        <button className="ofv-btn" disabled={!!ocupada} onClick={() => onDescartar(p, porqueNo)} style={{ flex: 1, padding: "10px 12px" }}>Descartar</button>
        <button className="ofv-btn" onClick={() => setPorqueNo(null)} style={{ padding: "10px 14px" }}>Volver</button>
      </>}
    </div> : <div style={{ marginTop: 10, font: "500 12px/1.4 var(--sans)", color: "#86868B" }}>Solo el Lic. Gerson aprueba las propuestas.</div>}
  </div>;
}

// La sala de reuniones: la ronda de cada uno, las ideas para mejorar y el chat con todos.
function PanelSala({ agentes, chica, onCerrar, onElegir }) {
  const [vista, setVista] = useState("ronda");
  const equipo = agentes.filter(a => !a.sinPuesto);
  const ideas = equipo.flatMap(a => (a.ideas || []).map(i => ({ ...i, a })));
  const props = equipo.reduce((n, a) => n + (a.propuestas || []).length, 0);
  return <div className="ofv-vidrio ofv-panel" style={{ position: "absolute", zIndex: 5, ...(chica ? { left: 8, right: 8, bottom: 8, maxHeight: "62vh" } : { right: 16, top: 80, bottom: 16, width: 400 }), borderRadius: 26, display: "flex", flexDirection: "column", overflow: "hidden" }} onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
    <div style={{ padding: "18px 18px 10px", display: "flex", gap: 12, alignItems: "flex-start" }}>
      <div style={{ flex: 1 }}>
        <div style={{ font: "600 11px/1 var(--sans)", color: "#86868B", letterSpacing: ".06em", textTransform: "uppercase" }}>Sala de reuniones</div>
        <div style={{ font: "700 19px/1.2 var(--sans)", color: "#1D1D1F", marginTop: 4 }}>Reunión con el equipo</div>
        <div style={{ font: "500 12.5px/1.4 var(--sans)", color: "#6E6E73", marginTop: 4 }}>{equipo.filter(a => a.estado === "te_necesita").length} te necesitan · {props} {props === 1 ? "propuesta" : "propuestas"} · {ideas.length} {ideas.length === 1 ? "idea" : "ideas"}</div>
      </div>
      <button className="ofv-btn" onClick={onCerrar} aria-label="Cerrar" style={{ width: 32, height: 32, padding: 0, fontSize: 16 }}>×</button>
    </div>
    <div style={{ display: "flex", gap: 4, margin: "0 18px 12px", padding: 3, borderRadius: 999, background: "rgba(0,0,0,.05)" }}>
      {[["ronda", "La ronda"], ["ideas", `Mejorar${ideas.length ? ` · ${ideas.length}` : ""}`], ["chat", "Hablar"]].map(([k, t]) => <button key={k} onClick={() => setVista(k)} style={{ flex: 1, border: "none", cursor: "pointer", padding: "8px 10px", borderRadius: 999, background: vista === k ? "#fff" : "transparent", boxShadow: vista === k ? "0 1px 3px rgba(0,0,0,.12)" : "none", font: "600 12.5px/1 var(--sans)", color: "#1D1D1F", fontFamily: "inherit" }}>{t}</button>)}
    </div>
    {vista === "chat" ? <ChatEquipo enSala agentes={agentes} chica={chica} onElegir={onElegir} /> : <div style={{ overflowY: "auto", borderTop: "1px solid rgba(0,0,0,.06)", flex: 1 }}>
      {vista === "ronda" && equipo.map(a => {
        const rojos = a.hallazgos.filter(h => h.nivel === "rojo"), ps = (a.propuestas || []).length;
        const dice = a.estado === "proximamente" ? "Todavía no arranco." : !a.hallazgos.length && !ps ? "Por mi lado, todo en orden." : `${a.hallazgos.length} ${a.hallazgos.length === 1 ? "cosa" : "cosas"}${rojos.length ? `, ${rojos.length} urgente${rojos.length === 1 ? "" : "s"}` : ""}${ps ? ` y ${ps} ${ps === 1 ? "propuesta" : "propuestas"} para vos` : ""}. ${(rojos[0] || a.hallazgos[0])?.titulo || ""}`;
        return <div key={a.id} className="ofv-fila" onClick={() => onElegir(a.id)} style={{ display: "flex", gap: 11, padding: "12px 18px", borderBottom: "1px solid rgba(0,0,0,.05)" }}>
          <div style={{ width: 34, height: 34, borderRadius: 99, background: a.color, color: "#fff", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", font: "700 11.5px/1 var(--sans)" }}>{a.persona.slice(0, 2).toUpperCase()}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ font: "700 13.5px/1.3 var(--sans)", color: "#1D1D1F" }}>{a.persona} <span style={{ fontWeight: 500, color: "#86868B" }}>· {a.nombre}</span></div>
            <div style={{ font: "500 12.5px/1.4 var(--sans)", color: "#3A3A3C" }}>{dice}</div>
          </div>
          <span style={{ width: 9, height: 9, borderRadius: 9, background: ESTADO[a.estado]?.color, marginTop: 6, flexShrink: 0 }} />
        </div>;
      })}
      {vista === "ideas" && (ideas.length ? ideas.map(i => <div key={i.id} style={{ margin: "12px 14px 0", padding: "12px 14px", borderRadius: 16, background: "rgba(232,118,45,.07)" }}>
        <div style={{ font: "600 11px/1 var(--sans)", color: "#86868B", marginBottom: 5 }}>{i.a.persona} propone</div>
        <div style={{ font: "700 13.5px/1.3 var(--sans)", color: "#1D1D1F" }}>{i.titulo}</div>
        <div style={{ font: "500 12.5px/1.45 var(--sans)", color: "#3A3A3C", marginTop: 3 }}>{i.detalle}</div>
      </div>) : <div style={{ padding: 24, font: "500 14px/1.45 var(--sans)", color: "#6E6E73" }}>Por ahora nadie ve algo que cambiar.</div>)}
      <div style={{ height: 14 }} />
    </div>}
  </div>;
}

// La guía de compras de Lucía: qué material, con quién se compra y a cuánto.
function GuiaCompras({ guia }) {
  const [q, setQ] = useState("");
  const nq = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const lista = (nq ? guia.filter(g => (g.material + " " + g.proveedores.map(p => p.proveedor).join(" ")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(nq)) : guia).slice(0, 80);
  const lps = (v) => `L ${Number(v).toLocaleString("es-HN", { maximumFractionDigits: v < 100 ? 2 : 0 })}`;
  return <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, borderTop: "1px solid rgba(0,0,0,.06)" }}>
    <div style={{ padding: "12px 14px 8px" }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscá un material o proveedor…" style={{ width: "100%", boxSizing: "border-box", border: "1px solid rgba(0,0,0,.1)", borderRadius: 999, padding: "9px 14px", font: "500 13.5px/1.2 var(--sans)", fontFamily: "inherit", background: "#fff", outline: "none" }} />
      <div style={{ font: "500 11.5px/1.3 var(--sans)", color: "#86868B", marginTop: 6, padding: "0 4px" }}>{guia.length} materiales que ya compramos o cotizamos. ★ = a quien más le compramos (el más confiable) · verde = el último precio más bajo en la misma unidad.</div>
    </div>
    <div style={{ overflowY: "auto", flex: 1, padding: "0 14px 14px" }}>
      {lista.map(g => <div key={g.material} style={{ padding: "10px 4px", borderBottom: "1px solid rgba(0,0,0,.05)" }}>
        <div style={{ font: "700 13px/1.3 var(--sans)", color: "#1D1D1F" }}>{g.material}</div>
        {g.proveedores.map((p, i) => <div key={p.proveedor} style={{ display: "flex", gap: 8, alignItems: "baseline", marginTop: 3, font: `${i ? 500 : 600} 12.5px/1.35 var(--sans)`, color: i ? "#6E6E73" : "#1D1D1F" }}>
          <span style={{ width: 12, color: "#E8762D" }}>{i ? "" : "★"}</span>
          <span style={{ flex: 1, minWidth: 0 }}>{p.proveedor}{p.proveedor === g.barato && g.proveedores.length > 1 ? <span style={{ marginLeft: 6, font: "700 10.5px/1 var(--sans)", padding: "3px 7px", borderRadius: 999, background: "rgba(52,199,89,.14)", color: "#248A3D", verticalAlign: 1 }}>Más barato</span> : null}{p.compras ? <span style={{ color: "#86868B", fontWeight: 500 }}> · {p.compras} {p.compras === 1 ? "compra" : "compras"}</span> : <span style={{ color: "#86868B", fontWeight: 500 }}> · cotizó</span>}{p.telefono ? <a href={`tel:${String(p.telefono).replace(/[^\d+]/g, "")}`} style={{ color: "#5E8FD8", fontWeight: 500, textDecoration: "none" }}> · {p.telefono}</a> : null}</span>
          {p.puUltimo > 0 && <span style={{ font: "600 12px/1 var(--mono, ui-monospace, monospace)", color: "#3A3A3C", whiteSpace: "nowrap" }}>{lps(p.puUltimo)}{p.unidad ? <span style={{ color: "#86868B", fontWeight: 500 }}>/{p.unidad}</span> : null}</span>}
        </div>)}
      </div>)}
      {!lista.length && <div style={{ padding: 20, font: "500 13.5px/1.4 var(--sans)", color: "#6E6E73" }}>No lo hemos comprado nunca: sería proveedor nuevo.</div>}
    </div>
  </div>;
}

function Panel({ sel, agentes, onCerrar, onAbrir, onElegir, chica, chats, setChats, puedeAprobar, trabajando, onAprobar, onDescartar }) {
  const [verTodos, setVerTodos] = useState(false);
  const [vista, setVista] = useState("hallazgos");
  const [texto, setTexto] = useState("");
  const finRef = useRef(null);
  const { Reconocedor, oyendo, dictar } = useDictado(setTexto, (t) => mandarRef.current?.(t), sel);
  const mandarRef = useRef(null);
  useEffect(() => { setVerTodos(false); setVista((agentes.find(x => x.id === sel)?.propuestas || []).length ? "propuestas" : "hallazgos"); setTexto(""); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  useEffect(() => { finRef.current?.scrollIntoView({ block: "end" }); }, [chats, vista, sel]);
  if (!sel) return null;
  const esVos = sel === "vos";
  const a = esVos ? null : agentes.find(x => x.id === sel);
  const zona = a ? ZONAS.find(z => z.id === a.zona) : null;
  const lista = esVos ? [] : a?.hallazgos || [];
  const tope = verTodos ? lista.length : 25;
  const est = a ? ESTADO[a.estado] : null;
  const puedeChat = !esVos && a && !a.sinPuesto;
  const conversacion = (chats[sel] || []);
  const mandar = (q) => {
    const pregunta = (q ?? texto).trim(); if (!pregunta || !a) return;
    const r = responderAgente(a, pregunta);
    setChats(c => ({ ...c, [sel]: [...(c[sel] || []), { de: "yo", texto: pregunta }, { de: "agente", texto: r.texto }] }));
    setTexto("");
    if (r.abrir) setTimeout(() => onAbrir(r.abrir), 700);
  };
  mandarRef.current = mandar;
  return <div className="ofv-vidrio ofv-panel" style={{ position: "absolute", zIndex: 5, ...(chica ? { left: 8, right: 8, bottom: 8, maxHeight: vista === "chat" || vista === "guia" ? "82vh" : "58vh" } : { right: 16, top: 80, bottom: 16, width: puedeChat ? 520 : 400 }), borderRadius: 26, display: "flex", flexDirection: "column", overflow: "hidden" }} onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
    <div style={{ padding: "18px 18px 12px", display: "flex", gap: 12, alignItems: "flex-start" }}>
      <div style={{ width: 44, height: 44, borderRadius: 999, background: esVos ? "#1D1D1F" : a.color, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", font: "700 15px/1 var(--sans)" }}>{esVos ? "Vos" : (a.persona || a.nombre).slice(0, 2).toUpperCase()}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ font: "600 11px/1 var(--sans)", color: "#86868B", letterSpacing: ".06em", textTransform: "uppercase" }}>{esVos ? "Coordinación de Operaciones" : zona?.nombre}</div>
        <div style={{ font: "700 19px/1.2 var(--sans)", color: "#1D1D1F", marginTop: 4 }}>{esVos ? "Lo que te necesita" : a.titulo || (a.persona ? `${a.persona} · ${a.nombre}` : `Agente de ${a.nombre}`)}</div>
        {!esVos && !a.sinPuesto && <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 8, padding: "4px 10px", borderRadius: 999, background: "rgba(0,0,0,.04)", font: "600 12px/1 var(--sans)", color: "#1D1D1F" }}><span style={{ width: 7, height: 7, borderRadius: 7, background: est.color }} />{est.texto}{lista.length ? ` · ${lista.length}` : ""}</div>}
      </div>
      <button className="ofv-btn" onClick={onCerrar} aria-label="Cerrar" style={{ width: 32, height: 32, padding: 0, fontSize: 16 }}>×</button>
    </div>
    {!esVos && !(puedeChat && (vista === "chat" || vista === "guia")) && <div style={{ padding: "0 18px 12px", font: "500 13px/1.45 var(--sans)", color: "#6E6E73" }}>{a.oficio}</div>}
    {puedeChat && <div style={{ display: "flex", gap: 4, margin: "0 18px 12px", padding: 3, borderRadius: 999, background: "rgba(0,0,0,.05)" }}>
      {[...((a.propuestas || []).length ? [["propuestas", `Propuestas · ${a.propuestas.length}`]] : []), ["hallazgos", `Encontró${lista.length ? ` · ${lista.length}` : ""}`], ...((a.guia || []).length ? [["guia", "Guía"]] : []), ["chat", `Hablar con ${a.persona || "el agente"}`]].map(([k, t]) => <button key={k} onClick={() => setVista(k)} style={{ flex: 1, border: "none", cursor: "pointer", padding: "8px 10px", borderRadius: 999, background: vista === k ? "#fff" : "transparent", boxShadow: vista === k ? "0 1px 3px rgba(0,0,0,.12)" : "none", font: "600 12.5px/1 var(--sans)", color: "#1D1D1F", fontFamily: "inherit" }}>{t}</button>)}
    </div>}
    {puedeChat && vista === "guia" ? <GuiaCompras guia={a.guia} /> : puedeChat && vista === "propuestas" ? <div style={{ overflowY: "auto", borderTop: "1px solid rgba(0,0,0,.06)", flex: 1, paddingTop: 12 }}>
      {(a.propuestas || []).map(p => <TarjetaPropuesta key={p.id} p={p} puede={puedeAprobar} ocupada={trabajando} onAprobar={onAprobar} onDescartar={onDescartar} />)}
      {(a.ideas || []).length > 0 && <div style={{ margin: "4px 14px 16px" }}>
        <div style={{ font: "700 11px/1 var(--sans)", color: "#86868B", letterSpacing: ".04em", textTransform: "uppercase", margin: "8px 4px" }}>Ideas de {a.persona}</div>
        {a.ideas.map(i => <div key={i.id} style={{ padding: "10px 12px", borderRadius: 14, background: "rgba(232,118,45,.07)", marginBottom: 8 }}>
          <div style={{ font: "700 13px/1.3 var(--sans)", color: "#1D1D1F" }}>{i.titulo}</div>
          <div style={{ font: "500 12.5px/1.45 var(--sans)", color: "#3A3A3C", marginTop: 3 }}>{i.detalle}</div>
        </div>)}
      </div>}
    </div> : puedeChat && vista === "chat" ? <>
      <div style={{ overflowY: "auto", borderTop: "1px solid rgba(0,0,0,.06)", flex: 1, padding: "14px 14px 6px", display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="ofv-chat-burbuja" style={{ alignSelf: "flex-start", maxWidth: "88%", background: "rgba(0,0,0,.05)", borderRadius: "18px 18px 18px 6px", padding: "9px 13px", font: "500 13.5px/1.42 var(--sans)", color: "#1D1D1F" }}>{responderAgente(a, "hola").texto}</div>
        {conversacion.map((m, i) => <div key={i} className="ofv-chat-burbuja" style={{ alignSelf: m.de === "yo" ? "flex-end" : "flex-start", maxWidth: "88%", background: m.de === "yo" ? "#E8762D" : "rgba(0,0,0,.05)", color: m.de === "yo" ? "#fff" : "#1D1D1F", borderRadius: m.de === "yo" ? "18px 18px 6px 18px" : "18px 18px 18px 6px", padding: "9px 13px", font: "500 13.5px/1.42 var(--sans)" }}>{m.texto}</div>)}
        <div ref={finRef} />
      </div>
      {a.estado !== "proximamente" && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "4px 14px 8px" }}>
        {["Lo más urgente", "Resumen", "Lo más viejo", "Abrí el módulo"].map(t => <button key={t} className="ofv-btn" onClick={() => mandar(t)} style={{ padding: "7px 11px", fontSize: 12 }}>{t}</button>)}
      </div>}
      <form onSubmit={(e) => { e.preventDefault(); mandar(); }} style={{ display: "flex", gap: 8, padding: "6px 14px 14px" }}>
        {Reconocedor && <Microfono oyendo={oyendo} onClick={dictar} />}
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={oyendo ? "Te escucho…" : Reconocedor ? `Tocá el micrófono o escribile a ${a.persona || "tu agente"}…` : `Escribile a ${a.persona || "tu agente"}…`} style={{ flex: 1, minWidth: 0, border: "1px solid rgba(0,0,0,.1)", borderRadius: 999, padding: "10px 14px", font: "500 14px/1.2 var(--sans)", background: "#fff", outline: "none", fontFamily: "inherit" }} />
        <button type="submit" className="ofv-btn" aria-label="Enviar" style={{ width: 40, height: 40, padding: 0, background: "#E8762D", color: "#fff", fontSize: 16 }}>↑</button>
      </form>
    </> : <>
    <div style={{ overflowY: "auto", borderTop: "1px solid rgba(0,0,0,.06)", flex: 1 }}>
      {esVos && agentes.filter(x => x.estado === "te_necesita").map(x => <div key={x.id} className="ofv-fila" onClick={() => onElegir(x.id)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 18px", borderBottom: "1px solid rgba(0,0,0,.05)" }}>
        <span style={{ width: 30, height: 30, borderRadius: 30, background: x.color, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ font: "600 14px/1.3 var(--sans)", color: "#1D1D1F" }}>{x.persona ? `${x.persona} · ${x.nombre}` : x.nombre} <span style={{ color: "#86868B", fontWeight: 500 }}>· {ZONAS.find(z => z.id === x.zona)?.nombre.toLowerCase()}</span></div>
          <div style={{ font: "500 12.5px/1.35 var(--sans)", color: "#6E6E73", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.hallazgos[0]?.titulo}</div>
        </div>
        <span style={{ font: "700 12px/1 var(--sans)", color: "#fff", background: "#FF3B30", padding: "5px 9px", borderRadius: 999 }}>{x.hallazgos.filter(h => h.nivel === "rojo").length}</span>
      </div>)}
      {esVos && !agentes.some(x => x.estado === "te_necesita") && <div style={{ padding: 24, font: "600 14px/1.4 var(--sans)", color: "#248A3D" }}>Nada te necesita ahorita.</div>}
      {!esVos && a.estado === "proximamente" && <div style={{ padding: 24, font: "500 14px/1.45 var(--sans)", color: "#6E6E73" }}>Este escritorio todavía está vacío. Aquí va a trabajar este agente cuando lo armemos.</div>}
      {!esVos && a.error && <div style={{ padding: "14px 18px", font: "600 13px/1.4 var(--sans)", color: "#C4321F" }}>No pude revisar: {a.error}</div>}
      {!esVos && !a.sinPuesto && a.estado === "al_dia" && <div style={{ padding: 24, font: "600 14px/1.4 var(--sans)", color: "#248A3D" }}>Todo en orden.</div>}
      {lista.slice(0, tope).map(h => <div key={h.id} className="ofv-fila" onClick={() => onAbrir(h.modulo)} title={`Abrir ${NOMBRE_MODULO[h.modulo] || ""}`} style={{ display: "flex", gap: 10, padding: "11px 18px", borderBottom: "1px solid rgba(0,0,0,.05)" }}>
        <span style={{ width: 8, height: 8, borderRadius: 8, background: COLOR_NIVEL[h.nivel], marginTop: 6, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {(a?.tareas || []).filter(t => !t.proximamente).length > 1 && h.tareaNombre && <div style={{ font: "700 10.5px/1 var(--sans)", color: "#86868B", letterSpacing: ".04em", textTransform: "uppercase", marginBottom: 4 }}>{h.tareaNombre}</div>}
          <div style={{ font: "600 13.5px/1.35 var(--sans)", color: "#1D1D1F" }}>{h.titulo}</div>
          <div style={{ font: "500 12.5px/1.4 var(--sans)", color: "#6E6E73" }}>{h.detalle}</div>
          {h.sugerencia && <div style={{ font: "600 12.5px/1.4 var(--sans)", color: "#A94E16", marginTop: 3 }}>{h.sugerencia}</div>}
        </div>
        {h.folio && <span style={{ font: "500 11px/1.5 var(--mono, ui-monospace, monospace)", color: "#86868B", flexShrink: 0 }}>{h.folio}</span>}
      </div>)}
      {lista.length > tope && <button className="ofv-btn" onClick={() => setVerTodos(true)} style={{ margin: "12px 18px 16px", padding: "10px 14px" }}>Ver los {lista.length - tope} que faltan</button>}
    </div>
    </>}
  </div>;
}

export default function OficinaModule({ onBack, userName, onAbrirModulo }) {
  const [agentes, setAgentes] = useState(null);
  const [flota, setFlota] = useState([]);
  // La conversación sobrevive a ir a otro módulo y volver (Gerson: "se pierde el chat").
  const [chats, setChats] = useState(() => { try { return JSON.parse(sessionStorage.getItem("ofv-chats") || "{}"); } catch { return {}; } });
  useEffect(() => { try { sessionStorage.setItem("ofv-chats", JSON.stringify(chats)); } catch { /* sin espacio */ } }, [chats]);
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
    const ags = correrAgentes(datos, hoy);
    try {
      const lu = ags.find(a => a.id === "lucia");
      if (lu) { lu.manual = (q) => responderManual(q, datos); lu.saber = saberCompras(datos); lu.proveedores = datos.providers; lu.guia = guiaCompras(lu.saber, datos.providers); lu.propuestas = propuestasLucia(datos, hoy); lu.ideas = ideasLucia(datos, hoy); if (lu.propuestas.length && lu.estado === "al_dia") lu.estado = "atento"; }
    } catch (e) { console.warn("[Oficina] Lucía", e); }
    setAgentes([...ags, inventarioOficina(datos.items)]); setFlota(flotaPatio(datos.vehiculos, hoy)); setRevisadoAt(new Date()); setCargando(false);
  }, []);
  useEffect(() => { revisar(); }, [revisar]);

  // ── Propuestas: SOLO Gerson las aprueba. Se escriben sobre la solicitud FRESCA de la nube. ──
  const puedeAprobar = userName === "Lic. Gerson Trochez";
  const [trabajando, setTrabajando] = useState(null);
  const anotarDecision = async (d) => {
    const nuevas = Array.isArray(d) ? d : [d];
    try { const prev = await store.getCloud("of-decisiones"); const arr = Array.isArray(prev) ? prev : []; await store.set("of-decisiones", [...arr, ...nuevas]); } catch (e) { console.warn("[Oficina] decisión sin anotar", e); }
  };
  const aprobarPropuesta = async (prop, motivo) => {
    if (!puedeAprobar || trabajando) return;
    setTrabajando(prop.id);
    try {
      for (let intento = 0; intento < 3; intento++) {
        const arr = await store.getCloud("sp-solicitudes");
        if (!Array.isArray(arr)) { alert("No pude leer GeoSupply. Revisá la conexión."); return; }
        const cur = arr.find(x => x.id === prop.solId);
        const r = aplicarPropuestaEnSolicitud(cur, prop, { por: userName, rol: "coordinador", at: new Date().toISOString(), motivo });
        if (!r.ok) { alert(r.error); await revisar(); return; }
        const rec = { ...r.sol, updatedAt: new Date().toISOString() };
        if (!(await store.set("sp-solicitudes", arr.map(x => x.id === rec.id ? rec : x)))) { alert("No se pudo guardar en la nube. Reintentá."); return; }
        await new Promise(res => setTimeout(res, 1200));
        const back = await store.getCloud("sp-solicitudes");
        const fila = Array.isArray(back) ? back.find(x => x.id === rec.id) : null;
        if (fila && fila.updatedAt === rec.updatedAt) {
          await anotarDecision({ id: `${prop.id}-${Date.now()}`, agente: "lucia", propuesta: prop.id, folio: prop.folio, proyecto: prop.proyecto, accion: prop.accion, material: prop.lineas.map(l => l.descripcion).join(" · "), decision: "aprobada", motivo: prop.accion === "devolver" ? (motivo ?? prop.motivo) : "", por: userName, at: new Date().toISOString() });
          await revisar(); return;
        }
      }
      alert("Alguien más guardó al mismo tiempo y no quedó. Volvé a intentar.");
    } catch (e) { alert("Sin conexión con la nube: no se guardó."); console.warn("[Oficina]", e); }
    finally { setTrabajando(null); }
  };
  const descartarPropuesta = async (prop, motivo) => {
    if (!puedeAprobar || trabajando) return;
    setTrabajando(prop.id);
    try {
      await anotarDecision(prop.lineas.map(l => ({ id: `${prop.id}-${l.id}-${Date.now()}`, agente: "lucia", propuesta: prop.id, folio: prop.folio, proyecto: prop.proyecto, accion: prop.accion, material: l.descripcion, decision: "descartada", motivo: String(motivo || "").trim(), por: userName, at: new Date().toISOString() })));
      setAgentes(ags => ags.map(a => a.id === "lucia" ? { ...a, propuestas: (a.propuestas || []).filter(p => p.id !== prop.id) } : a));
    } finally { setTrabajando(null); }
  };
  useEffect(() => { const f = () => setTam({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);

  // Cámara: encuadrar un rectángulo del mundo.
  const encuadre = useCallback((b, margen = 1, minimo = .25, panel = !!sel) => {
    const libreW = tam.w - (!chica && panel ? 400 : 0), libreH = tam.h - 90 - (chica && panel ? tam.h * .55 : 0);
    const z = Math.min(libreW / ((b.x1 - b.x0) * margen), libreH / ((b.y1 - b.y0) * margen));
    const cx = (b.x0 + b.x1) / 2 + (!chica && panel ? 200 / Math.max(minimo, z) : 0), cy = (b.y0 + b.y1) / 2 - 30 / z + (chica && panel ? tam.h * .27 / Math.max(minimo, z) : 0);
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

  const verTodo = () => { setZonaSel(null); setSel(null); volarA({ ...encuadre(TODO, 1.04, .25, false) }); };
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
  const puestos = ZONAS.filter(z => !z.deco).flatMap(z => (porZona[z.id] || []).filter(a => !a.sinPuesto).map((a, i) => ({ a, z, ...puestoDe(z, i) })));
  puestos.sort((p, q) => (p.x + p.y) - (q.x + q.y));

  return <div className="ofv gt-ui">
    <style>{GT_CSS}</style><style>{CSS}</style>
    <svg ref={svgRef} viewBox={vb} className={arrastrando ? "arrastrando" : ""} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClick={siEsClic(() => { if (sel) setSel(null); })}>
      <defs>
        <filter id="ofv-sombra" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="24" stdDeviation="26" floodColor="#000" floodOpacity=".14" /></filter>
      </defs>
      {/* la grama, la calle y las dos losas */}
      <g filter="url(#ofv-sombra)"><Caja x={-2.5} y={-2.5} z={-.95} w={ANCHO + 5} d={LARGO + 5} h={.3} top="#EEF5EA" izq="#DCE8D6" der="#D0DEC9" /></g>
      <Caja x={CALLE.x} y={-2.5} z={-.65} w={CALLE.w} d={LARGO + 5} h={.08} top="#DCDDE2" izq="#C9CAD0" der="#C0C1C8" />
      {Array.from({ length: 10 }, (_, i) => { const a = P(CALLE.x + CALLE.w / 2, -1.8 + i * 3.2, -.57), b = P(CALLE.x + CALLE.w / 2, -.4 + i * 3.2, -.57); return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#fff" strokeWidth="2.4" />; })}
      <Caja x={EDIFICIO.x} y={EDIFICIO.y} z={-.65} w={EDIFICIO.w} d={EDIFICIO.h} h={.65} top="#FAFAFB" izq="#E8E8ED" der="#DCDCE1" />
      <Caja x={PATIO.x} y={PATIO.y} z={-.65} w={PATIO.w} d={PATIO.h} h={.5} top="#EEEEF1" izq="#DADBE0" der="#CFD0D6" />
      {/* árboles en la grama */}
      {[[-1.6, 3], [-1.6, 12], [-1.6, 21], [6, -1.7], [16, -1.7], [27, -1.7], [44, -1.7], [56, -1.7], [10, 27.2], [22, 27.2], [62.6, 6], [62.6, 20]].map(([ax, ay], i) => { const [tx, ty] = P(ax, ay, -.65); return <g key={i} className="ofv-hoja">
        <rect x={tx - 2.5} y={ty - 20} width={5} height={20} rx={2} fill="#B59A7A" />
        <circle cx={tx} cy={ty - 34} r={19} fill="#8CC48A" /><circle cx={tx - 11} cy={ty - 24} r={13} fill="#7FB77E" /><circle cx={tx + 11} cy={ty - 25} r={14} fill="#6AA56B" />
      </g>; })}
      {/* garita y pluma en la entrada del patio */}
      <Caja x={PATIO.x + 9.5} y={PATIO.h + .1} z={-.65} w={5} d={2.2} h={.08} top="#DCDDE2" izq="#C9CAD0" der="#C0C1C8" />
      <Caja x={PATIO.x + 7.6} y={PATIO.h - 1.3} w={1.5} d={1.2} h={1.5} z={-.15} top="#FFFFFF" izq="#E5E5EA" der="#D1D1D6" stroke="rgba(0,0,0,.06)" />
      <Caja x={PATIO.x + 7.5} y={PATIO.h - 1.4} w={1.7} d={1.4} h={.12} z={1.35} top="#E8762D" izq="#E8762D" der="#C96420" />
      <Caja x={PATIO.x + 9.4} y={PATIO.h - .5} w={.14} d={.14} h={.9} z={-.15} top="#3A3A3C" izq="#48484A" der="#2C2C2E" />
      <Caja x={PATIO.x + 9.4} y={PATIO.h - .48} w={4.6} d={.1} h={.1} z={.7} top="#FF6B5E" izq="#FF3B30" der="#D9483B" />
      <Rotulo />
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
          <NombreEnPiso z={z} rojos={(porZona[z.id] || []).filter(a => a.estado === "te_necesita").length} />
        </g>;
      })}
      <Decoracion />
      <g opacity={zonaSel && zonaSel !== "almacen" ? .45 : 1} style={{ transition: "opacity .45s" }}><Almacen zoom={zoom} onInventario={(e) => { e.stopPropagation(); if (gesto.current.movido > 6) return; setSel("inventario"); setZonaSel("almacen"); }} /></g>
      <g opacity={zonaSel && zonaSel !== "patio" ? .45 : 1} style={{ transition: "opacity .45s" }}><Parqueo flota={flota} zoom={zoom} onElegir={() => { if (gesto.current.movido > 6) return; setSel("diego"); setZonaSel("patio"); }} /></g>
      <g opacity={zonaSel && zonaSel !== "sala" ? .45 : 1} style={{ transition: "opacity .45s" }}><Sala agentes={agentes} zoom={zoom} activo={sel === "sala"} onElegir={(id) => { if (gesto.current.movido > 6) return; setSel(id); setZonaSel("sala"); }} /></g>
      <g opacity={zonaSel && zonaSel !== "direccion" ? .45 : 1} style={{ transition: "opacity .45s" }}><MiOficina nombre={userName} n={teNecesitan.length} zoom={zoom} activo={sel === "vos"} resumen={resumen} onElegir={(id) => { if (gesto.current.movido > 6) return; elegirAgente(id); }} /></g>
      {puestos.map(p => <g key={p.a.id} opacity={zonaSel && zonaSel !== p.z.id ? .45 : 1} style={{ transition: "opacity .45s" }}>
        <Puesto a={p.a} x={p.x} y={p.y} zoom={zoom} activo={sel === p.a.id} onElegir={(id) => { if (gesto.current.movido > 6) return; elegirAgente(id); }} />
      </g>)}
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
        {[["te_necesita", "te necesitan"], ["atento", "atentos"], ["al_dia", "al día"]].map(([k, t]) => <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 8, background: ESTADO[k].color }} />{agentes.filter(a => a.estado === k && !a.sinPuesto).length} {t}</span>)}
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
    {pista && agentes && <div className="ofv-vidrio" style={{ position: "absolute", left: "50%", bottom: chica ? 170 : 24, transform: "translateX(-50%)", zIndex: 4, padding: "10px 16px", borderRadius: 999, font: "600 12.5px/1.2 var(--sans)", color: "#1D1D1F", pointerEvents: "none", whiteSpace: "nowrap" }}>Arrastrá para moverte · {chica ? "pellizcá" : "rueda"} para acercar · tocá un agente</div>}

    {agentes && !sel && <ChatEquipo agentes={agentes} chica={chica} ancho={tam.w} onElegir={elegirAgente} />}
    {sel === "sala" && <PanelSala agentes={agentes || []} chica={chica} onCerrar={() => setSel(null)} onElegir={elegirAgente} />}
    {sel !== "sala" && <Panel puedeAprobar={puedeAprobar} trabajando={trabajando} onAprobar={aprobarPropuesta} onDescartar={descartarPropuesta} sel={sel} agentes={agentes || []} chica={chica} chats={chats} setChats={setChats} onCerrar={() => { setSel(null); setZonaSel(null); }} onElegir={elegirAgente} onAbrir={(m) => onAbrirModulo?.(m)} />}
  </div>;
}
