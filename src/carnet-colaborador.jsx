// =====================================================================
// CARNET DE VIDRIO + VOLTEO, compartido (18-dic-2026, Gerson: "a los jornales
// el mismo efecto y la misma ficha que los empleados de Geotecnica y Subterra")
// =====================================================================
// Copia FIEL de las piezas del carnet de Empleados de GeoTeam (HRModule.jsx:
// `curvasDe`, CURVAS_CUERPO, CURVAS_CARNET y `CarnetVolteo`), sacadas a su
// propio archivo para que las use jornales.jsx sin importar HRModule (que
// importa jornales: sería un ciclo). ⚠ Pendiente: que HRModule también las
// importe de acá y borre su copia (se dejó para no mezclar con el Dashboard
// sin publicar que vive en HRModule).
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { GT_CSS } from "./gt-ui.js";

const curvasDe = (W, H, N, M, seed, niveles, nivelNaranja) => {
  // celdas del muestreo N×M sobre un lienzo W×H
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
export const curvasPath = curvasDe(240, 70, 56, 17, 20261023, [.34, .40, .46, .52, .58, .64], .49);
export const curvasCuerpo = curvasDe(240, 200, 60, 50, 20261024, [.30, .36, .42, .48, .54, .60, .66, .72], .51);
/** Código del colaborador (copia de `genEmpCode` de HRModule): 1ª letra del
 *  nombre + 1ª del primer apellido + últimos 5 dígitos de la identidad. */
export const codigoColaborador = (fullName, dni) => {
  if (!fullName || !dni) return "";
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const surnameIdx = parts.length <= 3 ? parts.length - 1 : parts.length - 2;
  const last5 = String(dni).replace(/[^\d]/g, "").slice(-5).padStart(5, "0");
  return `${(parts[0][0] || "").toUpperCase()}${(parts[surnameIdx][0] || "").toUpperCase()}${last5}`;
};
export const CURVAS_CUERPO = (
  <svg viewBox={`0 0 ${curvasCuerpo.W} ${curvasCuerpo.H}`} preserveAspectRatio="xMidYMid slice" aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
    <path d={curvasCuerpo.tenues} fill="none" stroke="rgba(232,118,45,.13)" strokeWidth=".6" strokeLinecap="round" />
    <path d={curvasCuerpo.naranja} fill="none" stroke="rgba(232,118,45,.30)" strokeWidth=".9" strokeLinecap="round" />
  </svg>
);
export const CURVAS_CARNET = (
  <svg viewBox={`0 0 ${curvasPath.W} ${curvasPath.H}`} preserveAspectRatio="xMidYMid slice" aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
    <path d={curvasPath.tenues} fill="none" stroke="rgba(232,118,45,.32)" strokeWidth=".7" strokeLinecap="round" />
    <path d={curvasPath.naranja} fill="none" stroke="rgba(232,118,45,.9)" strokeWidth="1" strokeLinecap="round" />
  </svg>
);

export function CarnetVolteo({ origen, onCerrado, frente, dorso }) {
  const reducir = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [fase, setFase] = useState(reducir || !origen ? "abierto" : "inicio");
  const vw = window.innerWidth, vh = window.innerHeight;
  const W = Math.min(400, vw - 28), H = Math.min(640, vh - 40);
  const left = (vw - W) / 2, top = (vh - H) / 2;
  useEffect(() => {
    if (fase !== "inicio") return;
    let r2; const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setFase("abierto")); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [fase]);
  const cerrandoRef = useRef(false);
  const cerrar = () => {
    if (cerrandoRef.current) return;
    cerrandoRef.current = true;
    if (reducir || !origen) { onCerrado(); return; }
    setFase("cerrando");
    setTimeout(onCerrado, 900);
  };
  useEffect(() => {
    const k = (ev) => { if (ev.key === "Escape") cerrar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  const enOrigen = fase !== "abierto" && origen;
  const s = origen ? origen.width / W : 1;
  const tf = enOrigen ? `translate(${origen.left - left}px, ${origen.top + origen.height / 2 - (top + (H * s) / 2)}px) scale(${s})` : "none";
  // Suavidad (15-oct-2026, "al quitarlo se ve laggy"): durante el viaje NADA
  // lleva backdrop-filter (el blur a pantalla completa recalculándose en cada
  // frame era el tirón) — caras con fondo sólido, fondo oscuro sin blur y
  // will-change en lo que se mueve. Abrir desacelera; cerrar es ease-in-out
  // para que "aterrice" sobre su lugar.
  const curva = fase === "cerrando" ? "cubic-bezier(.65,0,.35,1)" : "cubic-bezier(.22,1,.36,1)";
  const durMov = fase === "cerrando" ? 820 : 860, durGiro = fase === "cerrando" ? 780 : 940;
  const cara = { position: "absolute", inset: 0, borderRadius: 26, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", overflow: "hidden", boxShadow: "0 30px 80px rgba(28,26,24,.28), 0 0 0 1px rgba(44,42,40,.07)" };
  return createPortal(<div style={{ position: "fixed", inset: 0, zIndex: 1000 }}>
    <style>{GT_CSS}</style>
    <div onClick={cerrar} style={{ position: "absolute", inset: 0, background: "rgba(28,26,24,.42)", opacity: fase === "abierto" ? 1 : 0, transition: `opacity ${fase === "cerrando" ? 700 : 600}ms ease`, willChange: "opacity" }} />
    <div style={{ position: "absolute", left, top, width: W, height: H, transformOrigin: "top left", transform: tf, transition: reducir ? "none" : `transform ${durMov}ms ${curva}`, perspective: 1800, willChange: "transform" }}>
      <div style={{ position: "relative", width: "100%", height: "100%", transformStyle: "preserve-3d", transform: enOrigen ? "rotateY(0deg)" : "rotateY(180deg)", transition: reducir ? "none" : `transform ${durGiro}ms ${curva}`, willChange: "transform" }}>
        <div style={{ ...cara, background: "linear-gradient(165deg,#fff 0%,#FAFAF9 100%)" }}>{frente}</div>
        <div role="dialog" aria-modal="true" style={{ ...cara, transform: "rotateY(180deg)", background: "#fff" }}>{dorso(cerrar)}</div>
      </div>
    </div>
  </div>, document.body);
}

