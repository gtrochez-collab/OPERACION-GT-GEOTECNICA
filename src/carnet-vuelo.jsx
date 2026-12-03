// =====================================================================
// CARNET con curvas de nivel + VUELO del carnet a la ficha — compartido por
// la Flota de GeoLogistics y las Máquinas de GeoMachinery (3-dic-2026: se
// sacó de LogisticsModule tal cual, para que las dos se vean y se muevan igual).
// =====================================================================
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { GT_CSS } from "./gt-ui.js";

// Curvas de nivel de la franja del carnet (las del login, calculadas una vez)
const curvasDe = (W, H, N, M, seed, niveles, nivelNaranja) => {
  const perm = (() => { const p = [...Array(256).keys()]; let sd = seed; for (let i = 255; i > 0; i--) { sd = (sd * 16807) % 2147483647; const j = sd % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } const o = new Uint8Array(512); for (let i = 0; i < 512; i++) o[i] = p[i & 255]; return o; })();
  const fade = (t) => t * t * (3 - 2 * t);
  const n2 = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), X = xi & 255, Y = yi & 255, xf = x - xi, yf = y - yi; const h = (a, b) => perm[perm[(X + a) & 255] + ((Y + b) & 255)] / 255; const u = fade(xf), v = fade(yf); return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v; };
  const f = (x, y) => n2(x, y) * .6 + n2(x * 2.1 + 7.3, y * 2.1 + 3.1) * .3 + n2(x * 4.4 + 1.7, y * 4.4 + 9.2) * .1;
  const g = []; for (let j = 0; j <= M; j++) { g[j] = []; for (let i = 0; i <= N; i++) g[j][i] = f(i * 0.11, j * 0.19); }
  const cw = W / N, ch = H / M;
  const nivel = (lv) => {
    let d = "";
    const lerp = (a, b, va, vb) => (lv - va) / (vb - va || 1e-9) * (b - a) + a;
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const a = g[j][i], b = g[j][i + 1], c = g[j + 1][i + 1], dd = g[j + 1][i];
      const x0 = i * cw, x1 = (i + 1) * cw, y0 = j * ch, y1 = (j + 1) * ch;
      const idx = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (dd > lv ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const T = [lerp(x0, x1, a, b), y0], R = [x1, lerp(y0, y1, b, c)], B = [lerp(x0, x1, dd, c), y1], L = [x0, lerp(y0, y1, a, dd)];
      const seg = { 1: [L, B], 2: [B, R], 3: [L, R], 4: [T, R], 5: [T, L, B, R], 6: [T, B], 7: [T, L], 8: [T, L], 9: [T, B], 10: [T, R, L, B], 11: [T, R], 12: [L, R], 13: [B, R], 14: [L, B] }[idx];
      for (let k = 0; k < seg.length; k += 2) d += `M${seg[k][0].toFixed(1)} ${seg[k][1].toFixed(1)}L${seg[k + 1][0].toFixed(1)} ${seg[k + 1][1].toFixed(1)}`;
    }
    return d;
  };
  return { tenues: niveles.map(nivel).join(""), naranja: nivelNaranja != null ? nivel(nivelNaranja) : "", W, H };
};
const curvasFranja = curvasDe(240, 70, 56, 17, 20261117, [.34, .40, .46, .52, .58, .64], .49);
export const CURVAS_FRANJA = <svg viewBox={`0 0 ${curvasFranja.W} ${curvasFranja.H}`} preserveAspectRatio="xMidYMid slice" aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
  <path d={curvasFranja.tenues} fill="none" stroke="rgba(232,118,45,.30)" strokeWidth=".7" strokeLinecap="round" />
  <path d={curvasFranja.naranja} fill="none" stroke="rgba(232,118,45,.9)" strokeWidth="1" strokeLinecap="round" />
</svg>;

// ── VUELO DEL CARNET (27-nov-2026, Gerson: "el efecto de GeoTeam, que la ficha
// se viene de la pantalla a la foto"). El carnet chico vuela desde su lugar en
// la lista hasta el carnet grande de la ficha girando sobre su eje (frente =
// el carnet chico, dorso = el grande), como CarnetVolteo de GeoTeam. Al volver
// hace el viaje al revés. Sin backdrop-filter mientras viaja (era el tirón en
// GeoTeam) y respeta prefers-reduced-motion.
export const VUELO_CSS = `.lg-viaje .gt-vidrio{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;background:#fff!important;box-shadow:none!important}
@keyframes lgFichaEntra{from{opacity:0;transform:translateY(14px)}}
.lg-ficha-entra{animation:lgFichaEntra 620ms cubic-bezier(.22,1,.36,1) 260ms backwards}
@media (prefers-reduced-motion:reduce){.lg-ficha-entra{animation:none}}`;
export const prefiereQuieto = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
export function VueloCarnet({ desde, hasta, frente, dorso, alReves = false, onFin }) {
  const [listo, setListo] = useState(false);
  useEffect(() => {
    // setTimeout y no requestAnimationFrame: con la pestaña en segundo plano el rAF se pausa y el carnet quedaba quieto.
    const t0 = setTimeout(() => setListo(true), 34);
    const t = setTimeout(onFin, alReves ? 880 : 980);
    return () => { clearTimeout(t0); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const W = hasta.width, s = desde.width / W;
  const enOrigen = alReves ? listo : !listo;
  const curva = alReves ? "cubic-bezier(.65,0,.35,1)" : "cubic-bezier(.22,1,.36,1)";
  const dur = alReves ? 800 : 900;
  const cara = { position: "absolute", left: 0, top: 0, width: W, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", borderRadius: 22, overflow: "hidden", background: "#fff", boxShadow: "0 30px 80px rgba(28,26,24,.26), 0 0 0 1px rgba(44,42,40,.07)" };
  return createPortal(<div className="lg-viaje" style={{ position: "fixed", inset: 0, zIndex: 900, pointerEvents: "none" }}>
    <style>{GT_CSS}{VUELO_CSS}</style>
    <div style={{ position: "absolute", left: hasta.left, top: hasta.top, width: W, height: enOrigen ? desde.height / s : hasta.height, transformOrigin: "top left", transform: enOrigen ? `translate(${desde.left - hasta.left}px, ${desde.top - hasta.top}px) scale(${s})` : "none", transition: `transform ${dur}ms ${curva}, height ${dur}ms ${curva}`, perspective: 1600, willChange: "transform" }}>
      <div style={{ position: "relative", width: "100%", height: "100%", transformStyle: "preserve-3d", transform: enOrigen ? "rotateY(0deg)" : "rotateY(180deg)", transition: `transform ${dur + 60}ms ${curva}`, willChange: "transform" }}>
        <div style={{ ...cara, height: "100%" }}>{frente}</div>
        <div style={{ ...cara, height: "100%", transform: "rotateY(180deg)" }}>{dorso}</div>
      </div>
    </div>
  </div>, document.body);
}
