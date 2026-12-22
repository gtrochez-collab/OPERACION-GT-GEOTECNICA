import { useState, useEffect, useLayoutEffect, useRef } from "react";
import HRModule from "./HRModule.jsx";
import PurchasesModule from "./PurchasesModule.jsx";
import LogisticsModule from "./LogisticsModule.jsx";
import GeoDrillVault from "./GeoDrillVault.jsx";
import SafetyModule from "./SafetyModule.jsx";
import GeoClockModule from "./GeoClockModule.jsx";
import GeoCostModule from "./GeoCostModule.jsx";
import TasksModule from "./TasksModule.jsx";
import GeoSupplyModule from "./GeoSupplyModule.jsx";
import OficinaModule from "./oficina.jsx";
import GeoInventoryModule from "./GeoInventoryModule.jsx";
import GeoFinanceModule from "./GeoFinanceModule.jsx";
import { ROLES_FINANCE, pendientesFinance } from "./geofinance-calc.js";
import { ROLES_INVENTARIO } from "./geoinventory-calc.js";
// GeoChat: desactivado temporalmente (jun 2026). El polling y los mensajes
// en localStorage estaban presionando el cache. Cuando lo retomemos, sera
// con Supabase Realtime + bypass de localStorage (ya esta listo).
// import ChatModule, { fetchUnreadSummary, playBeep } from "./ChatModule.jsx";
import { store, onSyncStateChange } from "./supabase.js";
import { GT_CSS } from "./gt-ui.js";
import { useIsMobile } from "./geocost-ui.jsx";
import { MOVIL_CSS, AppMovilContext, BarraInferior, CuentaMovil, esAppInstalada } from "./movil.jsx";
import Logo, { GeoCoreSello, GeoCoreMark } from "./Logo.jsx";
import { BRAND, FONT } from "./theme.js";
import { USERS, ROLE_LABEL, USUARIOS_DE_BAJA } from "./users.js";
import MapaOperaciones from "./mapa-operaciones.jsx";
import { OPERACION, OPERACION_ACTUAL, leerOperacion, guardarOperacion, operacionesDe } from "./operacion.js";
// GeoSupply (2-oct-2026): contador de pendientes por rol en la tarjeta del Panel.
import { contarPendientes, configEfectiva } from "./geosupply-calc.js";
import { enviosPendientes } from "./suministro-calc.js";
import { hoyISO } from "./fechas.js";

// ── Modulos del sistema ──
// Cada modulo tiene un acento de color distinto (complementarios al naranja de marca).
// NOTA: GeoChat (id "geochat") esta temporalmente desactivado — ver import comentado arriba.
const MODULES = [
  {
    id: "rrhh",
    operaciones: ["hn", "sv"],   // (9-nov-2026) también en la operación de El Salvador
    name: "GeoTeam",
    icon: "👥",
    desc: "El equipo, la asistencia y la planilla.",
    accent: "#2C5F5D",
    // Ana (asistente_compras) entra con acceso ACOTADO (ago 2026): empleados
    // sin salarios, contratos, vacaciones, permisos, asistencia, HE y
    // constancias — sin planilla, movimientos ni costos. El recorte fino de
    // pestañas vive en HRModule (isAnaRH).
    // Lic. Carolina (tesoreria): acceso COMPLETO igual que Gerson (18-ago).
    // Oscar (logistica): SOLO el aprobador de Llegadas tardías — responsable
    // de las tardanzas marcadas desde su tablet de plantel/almacén.
    // Hub de RRHH (20-oct-2026): TODOS los usuarios entran (menos la tablet de
    // marcaje). Los que no son de RRHH ven SOLO su portal "Mi RRHH" (su
    // asistencia de GeoClock y sus solicitudes); el recorte vive en HRModule.
    roles: ["admin", "tesoreria", "asistente", "costos", "recepcion", "asistente_compras", "logistica", "gerencia", "coordinador", "coordinador_maquinas", "compras_ops", "residente", "visor_compras", "almacenista", "almacen_visor", "planificacion", "motorista", "contabilidad", "asistente_sv"],
  },
  {
    id: "compras-operaciones",
    operaciones: ["hn", "sv"],   // (18-nov-2026) también en El Salvador, en dólares
    name: "GeoShopping",
    icon: "🛒",
    desc: "Compras, pagos y cierre contable.",
    accent: "#8B3A3A",
    roles: ["admin", "tesoreria", "gerencia", "costos", "recepcion", "asistente_compras", "visor_compras", "compras_ops", "cierre_conta", "asistente_sv"],
  },
  {
    // GeoSupply (2-oct-2026): solicitudes de material del residente →
    // almacén → cotización → aprobación → borrador en GeoShopping. Los
    // residentes (rol `residente`, creados desde GeoTeam → Accesos) SOLO
    // entran acá y a Mis Tareas — nunca a GeoShopping (pagos, bancos).
    // Finanzas (costos/compras_ops/tesoreria) y gerencia entran a MIRAR.
    id: "geosupply",
    operaciones: ["hn", "sv"],   // (18-nov-2026) también en El Salvador, en dólares
    name: "GeoSupply",
    icon: "📦",
    desc: "Solicitudes de material: del residente a la aprobación.",
    accent: "#C75F1F",
    roles: ["admin", "residente", "logistica", "asistente_compras", "recepcion", "costos", "compras_ops", "tesoreria", "gerencia", "planificacion"],   // recepcion = Jorge: mismo acceso que Ana (14-dic-2026)
  },
  {
    // GeoInventory (13-oct-2026): inventario, ubicaciones y herramientas.
    // Roles en geoinventory-calc.js (permisosDe): Gerson y la Lic. Carolina
    // todo; Óscar y Ana cargan; Christian, Arturo y gerencia solo ven.
    id: "geoinventory",
    operaciones: ["hn", "sv"],   // (9-nov-2026) también en la operación de El Salvador
    name: "GeoInventory",
    icon: "🧰",
    desc: "Inventario, ubicaciones y herramientas.",
    accent: "#C75F1F",
    roles: ROLES_INVENTARIO,
  },
  {
    id: "maquinas",
    name: "GeoMachinery",
    icon: "⚙️",
    desc: "Repuestos y mantenimiento, por máquina.",
    accent: "#7C3AED",
    roles: ["admin", "coordinador_maquinas", "tesoreria", "gerencia", "costos", "recepcion", "visor_compras", "compras_ops", "cierre_conta"],
  },
  {
    id: "geocost",
    operaciones: ["hn", "sv"],   // (18-nov-2026) también en El Salvador, en dólares
    name: "GeoCost",
    icon: "📊",
    desc: "Presupuesto vs. gasto real, por proyecto.",
    accent: "#C75F1F",
    // Central de costos (9-sep-2026): Gerson administra tasa y movilizaciones;
    // Christian (costos) y Carolina (tesoreria) reclasifican y acreditan
    // movilizaciones; gerencia solo lectura. 16-sep-2026: Arturo (compras_ops)
    // entra SOLO para cargar/editar presupuestos de proyecto (ver GeoCostModule).
    roles: ["admin", "costos", "tesoreria", "gerencia", "compras_ops"],
  },
  {
    // GeoFinance (27-nov-2026): cajas chicas de compras varias y combustible.
    // El ingeniero pide, Christian aprueba, la Lic. Carolina acredita y
    // Contabilidad valida las facturas. Solo Honduras por ahora.
    id: "geofinance",
    name: "GeoFinance",
    icon: "💵",
    desc: "Cajas chicas: pedirlas, acreditarlas y liquidarlas.",
    accent: "#C75F1F",
    roles: ROLES_FINANCE,
  },
  {
    id: "geosafety",
    oculto: true,   // 14-oct-2026: Gerson pidió esconderlo del panel "de momento" (el código sigue intacto)
    name: "GeoSafety",
    icon: "🦺",
    desc: "EPP: catálogo, dotación e inventario.",
    accent: "#B45309",
    // Acceso restringido (ago 2026, pedido de Gerson): admin (Gerson y Daniel)
    // = todo; tesoreria (Carolina), costos (Christian) y logistica (Oscar)
    // entran como INGENIEROS RESIDENTES — solo catalogo, carrito y enviar
    // requisicion. Todos los demas roles quedaron fuera del modulo.
    roles: ["admin", "tesoreria", "costos", "logistica"],
  },
  {
    id: "logistica",
    name: "GeoLogistics",
    icon: "🚛",
    desc: "Flota, rutas y despachos.",
    accent: "#2D4A6B",
    // Fernando: solo lectura (1-dic-2026). 10-dic-2026: residentes, tesorería, Christian y Ana entran SOLO a "Solicitudes" (pedir carro, traslados, diligencias).
    roles: ["admin", "logistica", "recepcion", "motorista", "coordinador_maquinas", "residente", "tesoreria", "costos", "asistente_compras"],
  },
  {
    id: "geoclock",
    name: "GeoClock",
    icon: "⏰",
    desc: "Entradas y salidas del personal, con firma.",
    accent: "#C75F1F",
    // Tablets de marcaje (ago 2026): Oscar (logistica) en el plantel central,
    // Ana (asistente_compras) en oficina y el usuario dedicado "marcaje"
    // (tablet de administración — SOLO ve este módulo). Gerson supervisa.
    // Lic. Carolina (tesoreria) entra para corregir marcajes manuales.
    roles: ["admin", "coordinador", "tesoreria", "asistente_compras", "logistica", "marcaje"],
    // 23-oct-2026: GeoClock se abre desde GeoTeam → Asistencia; no sale en el
    // panel. La tablet (rol marcaje) lo sigue viendo porque es su único módulo.
    oculto: true,
  },
  {
    id: "geodrill-vault",
    oculto: true,   // 14-oct-2026: Gerson pidió esconderlo del panel "de momento" (el código sigue intacto)
    name: "GeoDrill Vault",
    icon: "🗄️",
    desc: "Picas, portapicas y herramienta de perforación.",
    accent: "#0F4C75",
    roles: ["admin", "tesoreria", "almacenista", "almacen_visor"],
  },
  {
    // Oficina virtual (22-dic-2026, Gerson): una oficina dibujada por
    // departamento; en Compras trabaja un agente que revisa GeoSupply y
    // GeoShopping y avisa (solo lee). Las demás oficinas, vacías por ahora.
    id: "oficina",
    name: "Oficina virtual",
    icon: "🏢",
    desc: "Los agentes de cada departamento.",
    accent: "#E8762D",
    roles: ["admin"],
  },
  {
    // Mis tareas (18-sep-2026, pedido de Gerson): "una herramienta para que
    // TODOS los colaboradores podamos organizar nuestras tareas con fecha".
    // Cada quien ve solo las suyas (key `gt-todos-<username>`), así que va
    // abierto a todos los roles menos la tablet kiosco de marcaje.
    id: "tareas",
    operaciones: ["hn", "sv"],   // (9-nov-2026) también en la operación de El Salvador
    oculto: true,   // 14-oct-2026: Gerson pidió esconderlo del panel "de momento" (el código sigue intacto)
    name: "Mis Tareas",
    icon: "✅",
    desc: "Organizá tus pendientes con fecha.",
    accent: "#C75F1F",
    roles: [...new Set([...USERS.map(u => u.role), "residente", "planificacion"])].filter(r => r !== "marcaje"),
  },
];

// El sistema visual (tokens + clases gt-*) vive en gt-ui.js — es COMPARTIDO
// con los módulos rediseñados (GeoShopping). Acá se monta en login/
// bienvenida/panel y se desmonta al entrar a un módulo.
const UI_CSS = GT_CSS;

// Entrada a un módulo (3-sep, pedido de Gerson: "un efecto de como que
// ingresar al sistema, una transición smooth"). CSS propio y mínimo porque
// los módulos viejos NO montan GT_CSS. El panel hace el fade de salida
// (estado `saliendo`) y el módulo aparece con este keyframe.
const ENTRADA_CSS = `
@keyframes gtEntraModulo{from{opacity:0;transform:translateY(12px) scale(.992)}}
.gt-entra-modulo{animation:gtEntraModulo 560ms cubic-bezier(.16,1,.3,1) backwards}
@media (prefers-reduced-motion:reduce){.gt-entra-modulo{animation:none !important}}
`;

// ── Versículo del día (rota por día del año; RVR1960, cortos) ──
const VERSICULOS = [
  { ref: "Job 22:28", txt: "Determinarás asimismo una cosa, y te será firme, y sobre tus caminos resplandecerá luz." },
  { ref: "Colosenses 3:23", txt: "Y todo lo que hagáis, hacedlo de corazón, como para el Señor y no para los hombres." },
  { ref: "Proverbios 16:3", txt: "Encomienda a Jehová tus obras, y tus pensamientos serán afirmados." },
  { ref: "Salmos 90:17", txt: "Sea la luz de Jehová nuestro Dios sobre nosotros, y la obra de nuestras manos confirma sobre nosotros." },
  { ref: "Josué 1:9", txt: "Esfuérzate y sé valiente; no temas ni desmayes, porque Jehová tu Dios estará contigo dondequiera que vayas." },
  { ref: "Filipenses 4:13", txt: "Todo lo puedo en Cristo que me fortalece." },
  { ref: "Proverbios 22:29", txt: "¿Has visto hombre solícito en su trabajo? Delante de los reyes estará." },
  { ref: "Salmos 127:1", txt: "Si Jehová no edificare la casa, en vano trabajan los que la edifican." },
  { ref: "Eclesiastés 9:10", txt: "Todo lo que te viniere a la mano para hacer, hazlo según tus fuerzas." },
  { ref: "Isaías 41:10", txt: "No temas, porque yo estoy contigo; no desmayes, porque yo soy tu Dios que te esfuerzo." },
  { ref: "Mateo 6:33", txt: "Buscad primeramente el reino de Dios y su justicia, y todas estas cosas os serán añadidas." },
  { ref: "Proverbios 3:5-6", txt: "Fíate de Jehová de todo tu corazón... reconócelo en todos tus caminos, y él enderezará tus veredas." },
  { ref: "Salmos 118:24", txt: "Este es el día que hizo Jehová; nos gozaremos y alegraremos en él." },
  { ref: "Gálatas 6:9", txt: "No nos cansemos, pues, de hacer bien; porque a su tiempo segaremos, si no desmayamos." },
  { ref: "1 Corintios 15:58", txt: "Estad firmes y constantes, creciendo en la obra del Señor siempre, sabiendo que vuestro trabajo en el Señor no es en vano." },
  { ref: "Salmos 37:5", txt: "Encomienda a Jehová tu camino, y confía en él; y él hará." },
  { ref: "Proverbios 21:5", txt: "Los pensamientos del diligente ciertamente tienden a la abundancia." },
  { ref: "Nehemías 8:10", txt: "El gozo de Jehová es vuestra fuerza." },
  { ref: "Santiago 1:5", txt: "Si alguno de vosotros tiene falta de sabiduría, pídala a Dios, el cual da a todos abundantemente." },
  { ref: "Salmos 121:1-2", txt: "Alzaré mis ojos a los montes... mi socorro viene de Jehová, que hizo los cielos y la tierra." },
  { ref: "2 Timoteo 1:7", txt: "Porque no nos ha dado Dios espíritu de cobardía, sino de poder, de amor y de dominio propio." },
];
const versiculoDeHoy = () => {
  const d = new Date();
  const dia = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  return VERSICULOS[dia % VERSICULOS.length];
};

// ── Frase del día bajo el saludo (neutra en género a propósito) ──
const FRASES = [
  "Hoy toca dar tu mejor versión.",
  "Hagamos que hoy cuente.",
  "Paso firme, obra segura.",
  "Los detalles hacen la excelencia.",
  "Un buen día para avanzar.",
  "La constancia construye más que la fuerza.",
  "Cada día suma al proyecto.",
  "Lo que se mide, mejora.",
  "Primero la seguridad, siempre.",
  "La obra avanza cuando el equipo avanza.",
];
const fraseDeHoy = () => {
  const d = new Date();
  const dia = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  return FRASES[dia % FRASES.length];
};

// ¿El usuario pidió menos movimiento? (los heroes se saltan por completo)
const prefiereMenosMovimiento = () =>
  typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Saludo por hora de Honduras + nombre de pila (sin "Lic./Ing.").
const horaTegus = () => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Tegucigalpa", hour: "numeric", hour12: false }).format(new Date()));
const saludoDe = () => { const h = horaTegus(); return h < 12 ? "Buenos días" : h < 18 ? "Buenas tardes" : "Buenas noches"; };
const nombreDePila = (label) => String(label || "").replace(/^(Lic\.|Ing\.|Sr\.|Sra\.|Dr\.)\s+/i, "").split(" ")[0] || "";
const fechaLargaTegus = () => {
  const t = new Intl.DateTimeFormat("es-HN", { timeZone: "America/Tegucigalpa", weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export default function App() {
  const [user, setUser] = useState(null);
  // QR de GeoInventory (13-oct-2026): la etiqueta trae #inv=HER-0001. Con
  // sesión viva se abre el módulo directo (y él abre la ficha); sin sesión,
  // el hash sobrevive al login y `login()` lo respeta.
  const hashInventario = () => { try { return /[#&]inv=[A-Z]{3}-\d{3,}/i.test(window.location.hash); } catch { return false; } };
  const [activeModule, setActiveModule] = useState(() => hashInventario() ? "geoinventory" : null);
  const [syncState, setSyncState] = useState({ ok: true, error: null });
  // Celular (< 768 px): barra inferior y sin bienvenida. Es un hook para que
  // al girar/redimensionar se recalcule (con window.innerWidth suelto, la
  // barra se quedaba pegada al pasar a escritorio).
  const esTelefono = useIsMobile();
  // Bienvenida (31-ago-2026): se muestra UNA vez por sesión, tras el login.
  // Restaurar la sesión con la pestaña (F5) no la repite.
  const [welcomeDone, setWelcomeDone] = useState(() => {
    try { return sessionStorage.getItem("gt-welcome-done") === "1"; } catch { return true; }
  });
  // Operaciones (9-nov-2026): el país elegido en "¿Dónde vas a trabajar hoy?"
  // (sessionStorage `gt-operacion`, sobrevive al F5). null = todavía no eligió.
  // La página ARRANCA en `OPERACION` (operacion.js): elegir otro país recarga.
  const [operacionElegida, setOperacionElegida] = useState(() => leerOperacion());
  const irAOperacion = (id) => {
    guardarOperacion(id);
    try { sessionStorage.removeItem("gt-welcome-done"); sessionStorage.removeItem("gt-panel-hero-done"); } catch {}
    if (id !== OPERACION) { window.location.reload(); return; }
    setOperacionElegida(id);
    setWelcomeDone(false);
  };
  const cambiarOperacion = () => {
    cancelarSalida();
    guardarOperacion(null);
    setOperacionElegida(null);
    setActiveModule(null);
  };
  useEffect(() => {
    try {
      const s = sessionStorage.getItem("gt-session");
      const ses = s ? JSON.parse(s) : null;
      if (ses && USUARIOS_DE_BAJA.includes(ses.username)) sessionStorage.removeItem("gt-session");
      else if (ses) {
        const ops = operacionesDe(ses);
        if (ops.length === 1 && ops[0] !== OPERACION) { guardarOperacion(ops[0]); window.location.reload(); return; }
        setUser(ses);
        // 16-nov-2026 (caso Heydee): la sesión guarda el rol del momento del
        // login, así que un cambio en GeoTeam → Accesos no se veía hasta cerrar
        // sesión. Los accesos de `gt-usuarios` se releen de la nube al cargar:
        // desactivado → fuera; rol/nombre/ficha cambiados → se actualizan (y si
        // cambió el rol, vuelve al panel). Sin nube, se queda como estaba.
        if (!USERS.some(x => x.username === ses.username)) {
          store.getCloud("gt-usuarios").then((nube) => {
            if (!Array.isArray(nube)) return;
            const c = nube.find(x => x && x.username === ses.username);
            if (!c || c.activo === false) {
              try { sessionStorage.removeItem("gt-session"); } catch {}
              setUser(null); setActiveModule(null);
              return;
            }
            const fresca = { ...ses, role: c.role, label: c.label, empId: c.empId || null, proyectos: Array.isArray(c.proyectos) ? c.proyectos : [], operaciones: Array.isArray(c.operaciones) ? c.operaciones : undefined };
            if (JSON.stringify(fresca) === JSON.stringify(ses)) return;
            try { sessionStorage.setItem("gt-session", JSON.stringify(fresca)); } catch {}
            if (fresca.role !== ses.role) setActiveModule(null);
            setUser(fresca);
          }).catch((e) => console.warn("[sesión] no se pudo releer gt-usuarios:", e?.message || e));
        }
      }
    } catch {}
  }, []);

  useEffect(() => onSyncStateChange((s) => setSyncState(s)), []);

  // Login: primero los usuarios fijos de users.js; si no está ahí, los que
  // Gerson creó desde GeoTeam → Accesos (`gt-usuarios`, en la nube — SOLO con
  // getCloud: un cache viejo podría dejar entrar a alguien ya desactivado).
  // Contadores del Panel (GeoSupply): se leen SOLO con getCloud al mostrar el
  // panel y al volver el foco — nunca store.get (su re-sync podría escribir).
  const [badges, setBadges] = useState({});
  useEffect(() => {
    if (!user || activeModule) return;
    const puedeSupply = MODULES.find(m => m.id === "geosupply")?.roles.includes(user.role);
    let vivo = true;
    const leer = async () => {
      if (!puedeSupply) return;
      try {
        const [sol, cot, cf] = await Promise.all([store.getCloud("sp-solicitudes"), store.getCloud("sp-cotizaciones"), store.getCloud("sp-config")]);
        if (!vivo) return;
        let n = contarPendientes({ solicitudes: Array.isArray(sol) ? sol : [], cotizaciones: Array.isArray(cot) ? cot : [], rol: user.role, username: user.username, cfg: configEfectiva(cf) });
        // Almacén y Coordinador: + lo que la planificación pide mandar hoy/mañana.
        if (["logistica", "admin"].includes(user.role)) {
          try {
            const [pg, it, ci] = await Promise.all([store.getCloud("sp-programaciones"), store.getCloud("inv-items"), store.getCloud("sp-cierres").catch(() => [])]);
            n += enviosPendientes({ progs: Array.isArray(pg) ? pg : [], items: Array.isArray(it) ? it : [], cierres: Array.isArray(ci) ? ci : [], hoy: hoyISO() }).length;
          } catch { /* best effort */ }
        }
        if (!vivo) return;
        setBadges(b => ({ ...b, geosupply: n }));
      } catch (e) { console.warn("[panel] contador GeoSupply:", e?.message || e); }
    };
    // Hub de RRHH: a quienes deciden (Gerson, Carolina, Ana) les cuenta lo
    // que tienen por decidir y no cargaron ellos mismos.
    const leerRRHH = async () => {
      if (!["admin", "tesoreria", "asistente_compras"].includes(user.role)) return;
      try {
        const sol = await store.getCloud("hr-solicitudes");
        if (!vivo) return;
        const n = (Array.isArray(sol) ? sol : []).filter(x => ["pendiente", "en_revision"].includes(x.estado) && x.solicitadoPor?.username !== user.username).length;
        setBadges(b => ({ ...b, rrhh: n }));
      } catch (e) { console.warn("[panel] contador RRHH:", e?.message || e); }
    };
    // GeoFinance: cajas por aprobar (Christian), por acreditar (Lic. Carolina),
    // facturas por validar (Contabilidad) u observadas (quien pidió la caja).
    const leerFinance = async () => {
      if (!ROLES_FINANCE.includes(user.role) || OPERACION !== "hn") return;
      try {
        const cj = await store.getCloud("fn-cajas");
        if (!vivo) return;
        setBadges(b => ({ ...b, geofinance: pendientesFinance({ cajas: Array.isArray(cj) ? cj : [], rol: user.role, username: user.username }).total }));
      } catch (e) { console.warn("[panel] contador GeoFinance:", e?.message || e); }
    };
    leer(); leerRRHH(); leerFinance();
    const f = () => { if (document.visibilityState === "visible") { leer(); leerRRHH(); leerFinance(); } };
    window.addEventListener("focus", f);
    return () => { vivo = false; window.removeEventListener("focus", f); };
  }, [user, activeModule]);

  const login = async (username, password) => {
    const u = String(username || "").trim();
    if (USUARIOS_DE_BAJA.includes(u)) return false;
    const found = USERS.find((x) => x.username === u && x.password === password);
    let session = found ? { username: found.username, role: found.role, label: found.label, operaciones: found.operaciones } : null;
    if (!session) {
      try {
        const nube = await store.getCloud("gt-usuarios");
        const c = (Array.isArray(nube) ? nube : []).find((x) => x && x.activo !== false && x.username === u && x.password === password);
        if (c) session = { username: c.username, role: c.role, label: c.label, empId: c.empId || null, proyectos: Array.isArray(c.proyectos) ? c.proyectos : [], operaciones: Array.isArray(c.operaciones) ? c.operaciones : undefined };
      } catch (e) { console.warn("[login] no se pudo leer gt-usuarios:", e?.message || e); return "sin_red"; }
    }
    if (!session) return false;
    // Operaciones: con UN solo país se entra directo (y si la página arrancó
    // en otro, se recarga en el suyo); con varios, el mapa pregunta.
    const ops = operacionesDe(session);
    if (ops.length === 1) {
      guardarOperacion(ops[0]);
      if (ops[0] !== OPERACION) {
        try { sessionStorage.setItem("gt-session", JSON.stringify(session)); sessionStorage.removeItem("gt-welcome-done"); sessionStorage.removeItem("gt-panel-hero-done"); } catch {}
        window.location.reload();
        return true;
      }
      setOperacionElegida(ops[0]);
    } else { guardarOperacion(null); setOperacionElegida(null); }
    setUser(session);
    const porQR = hashInventario() && ROLES_INVENTARIO.includes(session.role);
    setActiveModule(porQR ? "geoinventory" : null);   // ninguna sesión hereda el módulo de la anterior (salvo que venga de un QR)
    setWelcomeDone(porQR);
    // Con storage bloqueado (Safari sin cookies) el accessor LANZA: si el
    // setItem quedara fuera del try, setWelcomeDone nunca corría y la
    // bienvenida no se mostraba jamás en ese navegador.
    try {
      sessionStorage.setItem("gt-session", JSON.stringify(session));
      sessionStorage.removeItem("gt-welcome-done");
      sessionStorage.removeItem("gt-panel-hero-done");
    } catch {}
    return true;
  };

  const logout = () => {
    cancelarSalida();
    setUser(null);
    setActiveModule(null);
    guardarOperacion(null);
    setOperacionElegida(null);
    try {
      sessionStorage.removeItem("gt-session");
      sessionStorage.removeItem("gt-welcome-done");
      sessionStorage.removeItem("gt-panel-hero-done");
    } catch {}
  };

  const finishWelcome = () => {
    try { sessionStorage.setItem("gt-welcome-done", "1"); } catch {}
    setWelcomeDone(true);
  };

  // Abrir un módulo desde el panel: el panel se desvanece 260 ms y recién
  // ahí monta el módulo (que entra con gtEntraModulo). Sin movimiento
  // preferido → directo.
  const [saliendo, setSaliendo] = useState(false);
  const salidaRef = useRef(null);   // timer del fade — se cancela en logout/volver
  const origenModuloRef = useRef(null);   // módulo desde el que se abrió el actual (onAbrirModulo)
  const abrirModulo = (id) => {
    if (saliendo) return;           // doble tap en dos tarjetas: gana el primero
    if (prefiereMenosMovimiento()) { setActiveModule(id); return; }
    setSaliendo(true);
    salidaRef.current = setTimeout(() => { salidaRef.current = null; setActiveModule(id); setSaliendo(false); }, 260);
  };
  const cancelarSalida = () => {
    if (salidaRef.current) { clearTimeout(salidaRef.current); salidaRef.current = null; }
    setSaliendo(false);
  };

  // Flecha "back" del panel: vuelve a la bienvenida del día (pedido 31-ago).
  const volverBienvenida = () => {
    cancelarSalida();
    try { sessionStorage.removeItem("gt-welcome-done"); } catch {}
    setWelcomeDone(false);
  };

  if (!user) return <LoginScreen onLogin={login} />;

  // ── ¿Dónde vas a trabajar hoy? (solo quien tiene más de una operación) ──
  const opsUsuario = operacionesDe(user);
  const variasOperaciones = opsUsuario.length > 1 && user.role !== "marcaje";
  if (variasOperaciones && !operacionElegida) {
    return (
      <>
        <style>{UI_CSS}</style>
        <MapaOperaciones user={user} operaciones={opsUsuario} onElegir={irAOperacion} onLogout={logout} />
      </>
    );
  }

  const syncBanner = !syncState.ok && syncState.error ? (
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, background: BRAND.red, color: "#fff", padding: "10px 18px", fontSize: 13, fontWeight: 600, zIndex: 9999, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, boxShadow: "0 2px 10px rgba(0,0,0,.2)", fontFamily: FONT.body }}>
      <span>⚠️ No se sincronizó a la nube ({syncState.error.key}). Los datos están en este navegador pero NO en Supabase.</span>
      <button onClick={() => setSyncState((s) => ({ ...s, ok: true }))} style={{ background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.3)", color: "#fff", padding: "4px 10px", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 700 }}>Ocultar</button>
    </div>
  ) : null;

  // ── Modulo activo ──
  // `userKey` = el username (estable, sin acentos): las keys por-usuario
  // (tareas, "visto" de la bandeja de compras) cuelgan de él.
  // Un módulo abierto DESDE otro (GeoTeam → Asistencia → GeoClock) vuelve a
  // ese módulo con "←", no al panel (23-oct-2026, Gerson: "no me deja regresar").
  const moduleProps = { userRole: user.role, userName: user.label, userKey: user.username, userProyectos: user.proyectos || [], userEmpId: user.empId || null,
    onBack: () => { const o = origenModuloRef.current; origenModuloRef.current = null; setActiveModule(o || null); },
    volverA: origenModuloRef.current ? (MODULES.find(m => m.id === origenModuloRef.current)?.name || null) : null,
    onLogout: logout,
    onAbrirModulo: (id) => { if (MODULES.some(m => m.id === id && m.roles.includes(user.role) && (m.operaciones || ["hn"]).includes(OPERACION))) { origenModuloRef.current = activeModule; setActiveModule(id); } } };
  // `oculto` (14-oct-2026): GeoSafety, GeoDrill Vault y Mis Tareas no salen en
  // el panel por ahora. Mis Tareas sigue abriéndose desde la tarjeta TO-DOS de
  // la bienvenida (onAbrirTareas), que no pasa por esta lista.
  // `sinModulos` (users.js): módulos que un usuario NO ve aunque su rol sí.
  const sinModulos = USERS.find((x) => x.username === user.username)?.sinModulos || [];
  // `marcaPropia` (users.js, 3-nov-2026): GeoClock aparece en SU panel para
  // marcar desde el celular, aunque su rol no lo tenga y el módulo esté oculto.
  const marcaPropia = !!USERS.find((x) => x.username === user.username)?.marcaPropia;
  // Operaciones (9-nov-2026): en El Salvador solo los módulos con `operaciones`
  // que incluyan "sv" (GeoTeam, GeoInventory, Mis Tareas); sin el campo = Honduras.
  const enOperacion = (m) => (m.operaciones || ["hn"]).includes(OPERACION);
  // `modulosPorOperacion` (users.js, 12-nov-2026): en esa operación el usuario
  // ve SOLO esos módulos (Óscar en El Salvador = solo GeoInventory).
  const soloEnOp = USERS.find((x) => x.username === user.username)?.modulosPorOperacion?.[OPERACION];
  const permitidos = MODULES.filter((m) => enOperacion(m) && (m.roles.includes(user.role) || (m.id === "geoclock" && marcaPropia)) && !sinModulos.includes(m.id) && (!soloEnOp || soloEnOp.includes(m.id)));
  const visibleEnPanel = (m) => !m.oculto || (m.id === "geoclock" && marcaPropia);
  const availableModules = permitidos.some(visibleEnPanel) ? permitidos.filter(visibleEnPanel) : permitidos;
  // Celular (3-nov-2026): el menú ☰ de cualquier módulo lista los demás
  // módulos para saltar directo (AppMovilContext, movil.jsx).
  const conBarra = esTelefono && user.role !== "marcaje";
  const appMovil = {
    modulos: availableModules.map(m => ({ id: m.id, name: m.name, badge: badges[m.id] || 0, icono: <IconoModulo id={m.id} fallback={m.icon} size={20} /> })),
    actual: activeModule, conBarra, marca: <GeoCoreMark size={42} />,
    abrir: (id) => { origenModuloRef.current = null; cancelarSalida(); setActiveModule(id); },
    inicio: () => { origenModuloRef.current = null; cancelarSalida(); setActiveModule(null); },
    usuario: user.label, rol: ROLE_LABEL[user.role] || user.role, logout,
  };
  // Wrapper con la animación de entrada. key=activeModule para que al cambiar
  // de módulo vuelva a entrar. El transform del keyframe dura 560 ms: los
  // position:fixed del módulo (brillos, modales) se referencian al wrapper
  // solo ese instante — el wrapper es pantalla completa, no se nota.
  const conEntrada = (modulo) => (
    <AppMovilContext.Provider value={appMovil}>
      {syncBanner}
      <style>{ENTRADA_CSS}</style>
      <div key={activeModule} className={`gt-entra-modulo${conBarra ? " gm-con-barra" : ""}`} style={{ minHeight: "100vh" }}>{modulo}</div>
    </AppMovilContext.Provider>
  );
  if (activeModule === "rrhh") return conEntrada(<HRModule {...moduleProps} />);
  if (activeModule === "compras-operaciones") return conEntrada(<PurchasesModule {...moduleProps} />);
  // GeoMachinery = el MISMO módulo de GeoShopping en modo "maquinas" (28-sep-2026):
  // misma estética y funcionamiento, sus keys mq-*, Fernando coordina, más
  // sus pestañas Máquinas y Costos. Ver CFG_MODULO en PurchasesModule.jsx.
  if (activeModule === "maquinas") return conEntrada(<PurchasesModule {...moduleProps} modo="maquinas" />);
  if (activeModule === "logistica") return conEntrada(<LogisticsModule {...moduleProps} />);
  if (activeModule === "geodrill-vault") return conEntrada(<GeoDrillVault {...moduleProps} />);
  if (activeModule === "geosafety") return conEntrada(<SafetyModule {...moduleProps} />);
  if (activeModule === "geoclock") return conEntrada(<GeoClockModule {...moduleProps} />);
  if (activeModule === "geocost") return conEntrada(<GeoCostModule {...moduleProps} />);
  if (activeModule === "tareas") return conEntrada(<TasksModule {...moduleProps} />);
  if (activeModule === "geosupply") return conEntrada(<GeoSupplyModule {...moduleProps} />);
  if (activeModule === "oficina") return conEntrada(<OficinaModule {...moduleProps} />);
  if (activeModule === "geoinventory") return conEntrada(<GeoInventoryModule {...moduleProps} />);
  if (activeModule === "geofinance") return conEntrada(<GeoFinanceModule {...moduleProps} />);
  // GeoChat desactivado temporalmente — ver comentario al inicio del archivo.


  // ── Bienvenida del día (todos menos la tablet kiosco de marcaje) ──
  // En el celular no hay bienvenida animada: se entra directo al Inicio.
  if (!welcomeDone && user.role !== "marcaje" && !esTelefono) {
    return (
      <>
        <style>{UI_CSS}</style>
        {syncBanner}
        <WelcomeScreen user={user} onStart={finishWelcome} onLogout={logout} onAbrirTareas={() => { finishWelcome(); setActiveModule("tareas"); }} onCambiarOperacion={variasOperaciones ? cambiarOperacion : null} />
      </>
    );
  }

  // ── Panel de Control ──
  return (
    <>
      {syncBanner}
      <AppMovilContext.Provider value={appMovil}>
        <PanelControl
          user={user}
          availableModules={availableModules}
          syncOk={syncState.ok}
          onOpen={abrirModulo}
          saliendo={saliendo}
          onLogout={logout}
          onVolverBienvenida={volverBienvenida}
          onCambiarOperacion={variasOperaciones ? cambiarOperacion : null}
          badges={badges}
        />
      </AppMovilContext.Provider>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// PANEL DE CONTROL (v2, 31-ago-2026): el título nace en grande al centro y
// viaja a su lugar (una vez por login, `gt-panel-hero-done`), header estilo
// IST — volver a la bienvenida + tuerquita de cuenta + logo — y tarjetas de
// módulo en vidrio con iconos monocromos que se pintan naranja al hover.
// ═══════════════════════════════════════════════════════════════════════════
// Título que nace en GRANDE al centro de la pantalla y VIAJA a su lugar real
// (FLIP invertido: se renderiza siempre en su posición final y, mientras dura
// el hero, un transform medido lo centra y lo agranda; al asentar, el
// transform vuelve a none con transición y el bloque aterriza suave).
// textAlign nunca cambia — animar textAlign/padding hacía SALTAR el texto.
function TituloHero({ esHero, escala = 1.4, altura = 0.4, children }) {
  const ref = useRef(null);
  const [tf, setTf] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !esHero) return;
    // Medir ANTES del primer paint (y con el scroll ya arriba): el rect es
    // la posición final porque tf aún es null.
    window.scrollTo(0, 0);
    const r = el.getBoundingClientRect();
    // Tope: que el bloque ESCALADO siempre quepa a lo ancho (en tablet/celu
    // el 1.4-1.5 lo sacaba de pantalla por la izquierda).
    const s = Math.max(1, Math.min(escala, (window.innerWidth - 48) / r.width));
    const dx = window.innerWidth / 2 - (r.left + (r.width * s) / 2);
    const dy = window.innerHeight * altura - (r.top + (r.height * s) / 2);
    setTf(`translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(${s})`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={ref}
      style={{
        width: "fit-content",
        transformOrigin: "top left",
        transform: esHero && tf ? tf : "none",
        transition: "transform 750ms var(--curva)",
        willChange: esHero ? "transform" : "auto",
      }}
    >{children}</div>
  );
}

function PanelControl({ user, availableModules, syncOk, onOpen, onLogout, onVolverBienvenida, onCambiarOperacion = null, saliendo = false, badges = {} }) {
  // El hero corre CADA VEZ que aparece el panel (3-sep, pedido de Gerson:
  // "si entrás a un módulo y volvés, ya no hace la transición"). La primera
  // vez por login aguanta 1.5 s; en los regresos 0.8 s para que ir y venir
  // entre módulos no se sienta lento. La flag solo distingue primera vez.
  const primeraVezRef = useRef(true);
  const [fase, setFase] = useState(() => {
    if (prefiereMenosMovimiento()) return "lista";
    try { primeraVezRef.current = sessionStorage.getItem("gt-panel-hero-done") !== "1"; } catch {}
    return "hero";
  });
  useEffect(() => {
    // El botón "Empezar el día" queda al FONDO de la bienvenida en pantallas
    // chicas: sin esto el panel abre scrolleado abajo y el hero no se ve.
    window.scrollTo(0, 0);
    try { sessionStorage.setItem("gt-panel-hero-done", "1"); } catch {}
  }, []);
  useEffect(() => {
    if (fase !== "hero") return;
    const t = setTimeout(() => setFase("lista"), primeraVezRef.current ? 1500 : 800);
    return () => clearTimeout(t);
  }, [fase]);
  const esHero = fase === "hero";
  const movil = useIsMobile();
  if (movil) return <PanelMovil user={user} availableModules={availableModules} syncOk={syncOk} onOpen={onOpen} onLogout={onLogout} saliendo={saliendo} badges={badges} />;

  return (
    <div className="gt-ui" style={{ display: "flex", flexDirection: "column", position: "relative", overflow: "hidden", height: esHero ? "100dvh" : undefined, minHeight: "100dvh", opacity: saliendo ? 0 : 1, pointerEvents: saliendo ? "none" : "auto", transition: "opacity 260ms var(--curva)" }}>
      <style>{UI_CSS}</style>
      <div className="gt-brillo gt-brillo-a" aria-hidden />
      <div className="gt-brillo gt-brillo-b" aria-hidden />

      {/* Header estilo IST: [← bienvenida] [tuerquita] [logo] · usuario a la derecha.
          A todo el ancho (SIN maxWidth): Gerson lo quiere pegado a la esquina. */}
      <header style={{ position: "relative", zIndex: 2, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, padding: "clamp(8px,1.6vh,18px) 24px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {user.role !== "marcaje" && (
            <button className="gt-circulo" onClick={onVolverBienvenida} title="Volver a la bienvenida" aria-label="Volver a la bienvenida"><IconoFlecha /></button>
          )}
          <MenuUsuario user={user} onLogout={onLogout} onCambiarOperacion={onCambiarOperacion} />
          <span style={{ marginLeft: 6, display: "inline-flex" }}><Logo size={40} /></span>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ font: "600 13px/1.3 var(--sans)", color: "var(--text)" }}>{user.label}</div>
          <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2 }}>{ROLE_LABEL[user.role] || user.role}</div>
        </div>
      </header>

      {/* Título: nace centrado XL y VIAJA a su lugar (TituloHero mide y anima) */}
      <div style={{ position: "relative", zIndex: 1, maxWidth: 1240, width: "100%", margin: "0 auto", boxSizing: "border-box", padding: "clamp(6px,3vh,40px) 28px 0" }}>
        <TituloHero esHero={esHero} escala={1.4}>
          <div className="gt-label gt-aparece" style={{ color: "var(--text-3)" }}>
            GeoCore · Grupo Geotecnica · {OPERACION_ACTUAL.pais}
          </div>
          <h1 className="gt-sube" style={{ font: "800 clamp(32px,min(5vw,7.5vh),64px)/1.05 var(--display)", letterSpacing: "-.025em", color: "var(--text)", margin: "clamp(6px,1.4vh,14px) 0 0" }}>
            Panel de <span style={{ color: "var(--marca-2)" }}>Control</span>
          </h1>
        </TituloHero>
      </div>

      {/* Módulos — entran escalonados cuando el título llega a su lugar.
          visibility+inert (no opacity en el padre): un padre con opacity <1
          apaga el backdrop-filter del vidrio, y opacity 0 dejaba las
          tarjetas alcanzables con Tab+Enter. */}
      <main inert={esHero || undefined} style={{ position: "relative", zIndex: 1, maxWidth: 1240, width: "100%", margin: "0 auto", padding: "clamp(12px,3vh,34px) 28px 8px", boxSizing: "border-box", flex: 1, visibility: esHero ? "hidden" : "visible" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(300px,100%), 1fr))", gap: "clamp(10px,1.8vh,18px)" }}>
          {availableModules.map((m, i) => (
            <PanelCard key={m.id} m={m} index={i} animar={!esHero} onOpen={() => onOpen(m.id)} badge={badges[m.id] || 0} />
          ))}
        </div>
      </main>

      {/* Footer */}
      {!esHero && (
        <footer className="gt-aparece" style={{ position: "relative", zIndex: 1, maxWidth: 1240, width: "100%", margin: "0 auto", padding: "clamp(6px,1.4vh,20px) 28px clamp(8px,2vh,26px)", boxSizing: "border-box", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, color: "var(--text-3)", fontSize: 12 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><GeoCoreSello size={20} fontSize={13} /><span>© Grupo Geotecnica</span><span style={{ color: "#B8B2AA" }}>·</span><span>by <b style={{ fontWeight: 700, color: "#5C5853" }}>Lic. Gerson Trochez</b></span></div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: syncOk ? "#059669" : BRAND.red }} />
            {syncOk ? "Sincronizado" : "Sin sincronizar"} · v2.0
          </div>
        </footer>
      )}
    </div>
  );
}

// ── INICIO EN EL CELULAR (3-nov-2026, 3ª pasada — Gerson: "como la Apple
// Store, con los menús abajo") ── sin barra arriba: título grande con tus
// iniciales (cuenta), los módulos en MOSAICOS deslizables en fila (como los
// productos de Apple), los pendientes como lista, y la barra flotante de
// abajo (BarraInferior) que vive en toda la app.
function PanelMovil({ user, availableModules, syncOk, onOpen, onLogout, saliendo, badges }) {
  const [cuenta, setCuenta] = useState(false);
  const [sinAviso, setSinAviso] = useState(() => { try { return esAppInstalada() || localStorage.getItem("gt-aviso-instalar") === "1"; } catch { return true; } });
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const ini = (() => { const p = String(user.label || "").replace(/^(lic|ing|arq|dr|dra)\.?\s+/i, "").trim().split(/\s+/); return ((p[0] || "?")[0] + (p[1] ? p[1][0] : "")).toUpperCase(); })();
  const nombre = String(user.label || "").replace(/^(lic|ing|arq|dr|dra)\.?\s+/i, "").split(/\s+/)[0];
  const ahora = new Date();
  const h = Number(new Intl.DateTimeFormat("es-HN", { hour: "numeric", hourCycle: "h23", timeZone: "America/Tegucigalpa" }).format(ahora));
  const saludo = h < 12 ? "Buenos días" : h < 18 ? "Buenas tardes" : "Buenas noches";
  const fecha = (() => { const f = new Intl.DateTimeFormat("es-HN", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Tegucigalpa" }).format(ahora); return f.charAt(0).toUpperCase() + f.slice(1); })();
  const pend = availableModules.filter(m => (badges[m.id] || 0) > 0);
  return (
    <div className="gt-ui" style={{ minHeight: "100dvh", background: "#F2F2F0", opacity: saliendo ? 0 : 1, transition: "opacity 200ms", pointerEvents: saliendo ? "none" : "auto" }}>
      <style>{UI_CSS}</style>
      <style>{MOVIL_CSS}</style>
      <div style={{ padding: "calc(18px + env(safe-area-inset-top)) 16px var(--gm-inferior)", maxWidth: 560, margin: "0 auto", minHeight: "100dvh", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, color: "#8A847D" }}>{fecha}</div>
            <h1 style={{ font: "800 27px/1.1 var(--display)", letterSpacing: "-.03em", color: "#2C2A28", margin: "4px 0 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{saludo}, {nombre}</h1>
          </div>
          <button type="button" onClick={() => setCuenta(true)} aria-label="Tu cuenta" style={{ width: 42, height: 42, borderRadius: "50%", border: "none", background: "#2C2A28", color: "#fff", font: "800 14px/1 var(--sans)", cursor: "pointer", flexShrink: 0 }}>{ini}</button>
        </div>

        {/* Módulos: mosaicos en fila deslizable (como la Apple Store) */}
        <div className="gm-scroll-x" style={{ margin: "20px -16px 0", padding: "0 16px 4px", gap: 10 }}>
          {availableModules.map(m => {
            const b = badges[m.id] || 0;
            return <button key={m.id} type="button" onClick={() => onOpen(m.id)} style={{ position: "relative", flex: "0 0 auto", width: 118, height: 118, borderRadius: 22, border: "none", background: "#fff", boxShadow: "0 1px 2px rgba(44,42,40,.05), 0 6px 18px rgba(44,42,40,.06)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, cursor: "pointer", fontFamily: "inherit", WebkitTapHighlightColor: "transparent" }}>
              <span style={{ width: 48, height: 48, borderRadius: 15, background: "rgba(232,118,45,.12)", color: "#C75F1F", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><IconoModulo id={m.id} fallback={m.icon} size={26} /></span>
              <span style={{ font: "700 13px/1.15 var(--sans)", color: "#2C2A28", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "0 8px" }}>{m.name}</span>
              {b > 0 && <span style={{ position: "absolute", top: 10, right: 10, minWidth: 20, height: 20, padding: "0 6px", borderRadius: 999, background: "#E8762D", color: "#fff", font: "800 11px/20px var(--sans)", textAlign: "center", boxSizing: "border-box" }}>{b}</span>}
            </button>;
          })}
        </div>

        {!sinAviso && <div className="gm-grupo" style={{ marginTop: 18, padding: "12px 14px", display: "flex", gap: 12, alignItems: "center" }}>
          <GeoCoreMark size={40} />
          <div style={{ flex: 1, fontSize: 13, color: "#5C5853", lineHeight: 1.35 }}><b style={{ color: "#2C2A28" }}>Instalá GeoCore</b><br />Tocá Compartir <span aria-hidden>⬆︎</span> y “Agregar a inicio”: abre a pantalla completa.</div>
          <button type="button" onClick={() => { setSinAviso(true); try { localStorage.setItem("gt-aviso-instalar", "1"); } catch {} }} aria-label="Cerrar aviso" style={{ border: "none", background: "transparent", color: "#A39C92", fontSize: 18, cursor: "pointer" }}>✕</button>
        </div>}

        <div style={{ font: "800 21px/1.2 var(--display)", letterSpacing: "-.015em", color: "#2C2A28", margin: "26px 0 10px" }}>Pendientes</div>
        {pend.length === 0
          ? <div className="gm-grupo" style={{ padding: "16px", display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ width: 34, height: 34, borderRadius: "50%", background: "#DCF3E4", color: "#177243", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, flexShrink: 0 }}>✓</span>
              <div style={{ fontSize: 14, color: "#2C2A28" }}><b>Todo al día.</b><div style={{ fontSize: 12.5, color: "#8A847D", marginTop: 2 }}>No tenés nada por atender.</div></div>
            </div>
          : <div className="gm-grupo">{pend.map(m => <button key={m.id} type="button" className="gm-item" onClick={() => onOpen(m.id)}>
              <span style={{ width: 34, height: 34, borderRadius: 10, background: "rgba(232,118,45,.12)", color: "#C75F1F", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><IconoModulo id={m.id} fallback={m.icon} size={19} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", font: "600 15.5px/1.2 var(--sans)", color: "#2C2A28" }}>{m.name}</span>
                <span style={{ display: "block", fontSize: 12.5, color: "#8A847D", marginTop: 2 }}>{m.id === "rrhh" ? `${badges[m.id]} ${badges[m.id] === 1 ? "solicitud de RRHH por decidir" : "solicitudes de RRHH por decidir"}` : m.id === "geosupply" ? `${badges[m.id]} por aprobar` : `${badges[m.id]} por atender`}</span>
              </span>
              <span style={{ minWidth: 22, height: 22, padding: "0 7px", borderRadius: 999, background: "#E8762D", color: "#fff", font: "800 12px/22px var(--sans)", textAlign: "center", boxSizing: "border-box" }}>{badges[m.id]}</span>
              <span aria-hidden style={{ color: "#C9C3BA", fontSize: 20, lineHeight: 1 }}>›</span>
            </button>)}</div>}

        <div style={{ marginTop: "auto", paddingTop: 22, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontSize: 12, color: "#8A847D" }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: syncOk ? "#059669" : BRAND.red }} />
          {syncOk ? "Sincronizado" : "Sin sincronizar"} · GeoCore
        </div>
      </div>
      <BarraInferior />
      <CuentaMovil abierta={cuenta} onClose={() => setCuenta(false)} usuario={user.label} rol={ROLE_LABEL[user.role] || user.role} onLogout={onLogout} />
    </div>
  );
}

// ── Tuerquita del header: menú de cuenta con la opción de cerrar sesión ──
function MenuUsuario({ user, onLogout, onCambiarOperacion }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div style={{ position: "relative", display: "inline-flex" }}>
      <button className="gt-circulo" onClick={() => setAbierto((o) => !o)} title="Cuenta" aria-label="Opciones de la cuenta" aria-expanded={abierto}>
        <IconoTuerca />
      </button>
      {abierto && (
        <>
          <div onClick={() => setAbierto(false)} aria-hidden style={{ position: "fixed", inset: 0, zIndex: 30 }} />
          <div className="gt-card gt-aparece" style={{ position: "absolute", top: 52, left: 0, zIndex: 31, minWidth: onCambiarOperacion ? 290 : 240, padding: 18, boxShadow: "var(--e2)" }}>
            <div style={{ font: "700 15px/1.3 var(--display)", color: "var(--text)" }}>{user.label}</div>
            <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 5 }}>{ROLE_LABEL[user.role] || user.role}</div>
            {onCambiarOperacion && (
              <button
                onClick={() => { setAbierto(false); onCambiarOperacion(); }}
                style={{ marginTop: 16, width: "100%", minHeight: 42, padding: "10px 14px", borderRadius: "var(--radio-control)", border: "1px solid var(--v-borde)", background: "rgba(255,255,255,.7)", color: "var(--text)", font: "700 13.5px/1 var(--sans)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
              ><span style={{ whiteSpace: "nowrap" }}>Cambiar de operación</span><span className="gt-label" style={{ color: "var(--text-3)", whiteSpace: "nowrap" }}>{OPERACION_ACTUAL.pais}</span></button>
            )}
            <button
              onClick={onLogout}
              style={{ marginTop: 16, width: "100%", minHeight: 42, padding: "10px 14px", borderRadius: "var(--radio-control)", border: "1px solid rgba(192,57,43,.25)", background: "rgba(192,57,43,.06)", color: "#B03024", font: "700 13.5px/1 var(--sans)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}
            ><IconoPower /> Cerrar sesión</button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Iconos SVG de línea (estilo IST): todos monocromos, currentColor ──
const IconoFlecha = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></svg>
);
const IconoPower = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 2v10" /><path d="M18.4 6.6a9 9 0 1 1-12.77.04" /></svg>
);
const IconoTuerca = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
// Icono por módulo (línea, 26px). Fallback: el emoji viejo de MODULES —
// así un módulo nuevo sin icono dibujado no queda con la cajita vacía.
function IconoModulo({ id, fallback, size = 26 }) {
  const trazos = {
    rrhh: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
    "compras-operaciones": <><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" /></>,
    maquinas: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />,
    geocost: <><circle cx="8" cy="8" r="6" /><path d="M18.09 10.37A6 6 0 1 1 10.34 18" /><path d="M7 6h1v4" /><path d="m16.71 13.88.7.71-2.82 2.82" /></>,
    geosafety: <><path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1z" /><path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5" /><path d="M4 15v-3a6 6 0 0 1 6-6" /><path d="M14 6a6 6 0 0 1 6 6v3" /></>,
    logistica: <><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></>,
    geoclock: <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>,
    oficina: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01" /></>,
    "geodrill-vault": <><rect x="2" y="3" width="20" height="5" rx="1" /><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" /><path d="M10 12h4" /></>,
    // Caja abierta con flecha hacia arriba: el material que SALE a obra.
    geoinventory: <><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" /><path d="M3 7.5 12 12l9-4.5" /><path d="M12 12v9" /><path d="M7.5 5.25 16.5 9.75" /></>,
    geofinance: <><path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></>,
    geosupply: <><path d="M12 3v8" /><path d="m8.5 6.5 3.5-3.5 3.5 3.5" /><path d="M3.3 9.8 12 13.8l8.7-4" /><path d="M4 9.8v7.4a1 1 0 0 0 .55.9L12 21.5l7.45-3.4a1 1 0 0 0 .55-.9V9.8" /><path d="M12 13.8v7.7" /></>,
  }[id];
  if (!trazos) return <span style={{ fontSize: 25 }} aria-hidden>{fallback}</span>;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{trazos}</svg>;
}

// ── Tarjeta de módulo (estética IST): vidrio, icono de LÍNEA monocromo —
// todas la misma cajita gris; el hover pinta cajita + dibujo de naranja. ──
function PanelCard({ m, onOpen, index = 0, animar = true, badge = 0 }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      className={`gt-vidrio gt-vidrio-hover${animar ? " gt-sube" : ""}`}
      onClick={onOpen}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      style={{ padding: "clamp(14px,2.6vh,26px) 24px clamp(12px,2.4vh,24px)", cursor: "pointer", animationDelay: `${90 + index * 60}ms`, outline: "none", position: "relative" }}
    >
      <div
        style={{
          width: "clamp(38px,6vh,54px)", height: "clamp(38px,6vh,54px)", borderRadius: 14,
          background: hover ? "rgba(232,118,45,.14)" : "rgba(44,42,40,.06)",
          color: hover ? "var(--marca-2)" : "var(--text-3)",
          display: "flex", alignItems: "center", justifyContent: "center",
          marginBottom: "clamp(8px,2vh,20px)",
          transition: "transform var(--mov-base) var(--curva), background var(--mov-base) var(--curva), color var(--mov-base) var(--curva)",
          transform: hover ? "scale(1.06)" : "scale(1)",
        }}
      ><IconoModulo id={m.id} fallback={m.icon} /></div>
      {/* Pendientes según el rol (GeoSupply): circulito naranja arriba de la cajita */}
      {badge > 0 && <span title={`${badge} pendiente${badge === 1 ? "" : "s"}`} style={{ position: "absolute", top: 18, left: 62, minWidth: 22, height: 22, padding: "0 6px", borderRadius: 999, background: "var(--marca-2)", color: "#fff", font: "800 11px/22px var(--sans)", textAlign: "center", boxShadow: "0 2px 8px rgba(232,118,45,.35)" }}>{badge}</span>}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        {/* Título en el MISMO gris que el icono (pedido 31-ago: simetría);
            el hover pinta título+icono+flecha de naranja a la vez. */}
        <div style={{ font: "800 clamp(18px,3vh,24px)/1.2 var(--display)", letterSpacing: "-.015em", color: hover ? "var(--marca-2)" : "var(--text-3)", transition: "color var(--mov-base) var(--curva)" }}>{m.name}</div>
        <span aria-hidden style={{ fontSize: 20, color: hover ? "var(--marca-2)" : "var(--text-faint)", transition: "transform var(--mov-base) var(--curva), color var(--mov-base)", transform: hover ? "translateX(4px)" : "translateX(0)" }}>→</span>
      </div>
      <div style={{ font: "400 clamp(12.5px,1.9vh,14px)/1.4 var(--sans)", color: "var(--text-2)", marginTop: 4 }}>{m.desc}</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// BIENVENIDA DEL DÍA (31-ago-2026) — saludo grande que transiciona a su lugar
// y tres tarjetas escalonadas: TO-DOS (personales, persistidos por usuario),
// BANDEJA (pendientes reales del sistema según el rol) y VERSÍCULO DEL DÍA.
// ═══════════════════════════════════════════════════════════════════════════
// TO-DOS de la bienvenida: fila, "!" de prioridad y su animación.
// El "!" apagado se asoma al pasar el mouse (en el celular siempre se ve).
const TODO_CSS = `
.gt-todo{display:flex;align-items:center;gap:6px;min-height:36px;padding:0 4px 0 8px;margin:0 -4px 0 -8px;border-radius:12px;border:1px solid transparent;transition:background .3s,border-color .3s}
.gt-todo.es-prio{background:rgba(232,118,45,.09);border-color:rgba(232,118,45,.22)}
.gt-todo-bang{width:26px;height:26px;flex-shrink:0;border-radius:999px;border:1.5px solid var(--hairline);background:transparent;color:var(--text-faint);font:900 14px/1 var(--display);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;opacity:0;transition:opacity .18s,background .25s,color .25s,border-color .25s,transform .18s}
.gt-todo:hover .gt-todo-bang,.gt-todo-bang:focus-visible{opacity:1}
.gt-todo-bang:hover{border-color:var(--marca-2);color:var(--marca-2);transform:scale(1.08)}
.gt-todo-bang.on{opacity:1;background:var(--marca-2);border-color:var(--marca-2);color:#fff;box-shadow:0 3px 10px rgba(232,118,45,.35)}
.gt-todo-bang.on:hover{color:#fff;background:#D4651F}
.gt-todo-bang.pop{animation:gtBang .5s cubic-bezier(.34,1.56,.64,1)}
@keyframes gtBang{0%{transform:scale(.55) rotate(-14deg)}60%{transform:scale(1.22) rotate(6deg)}100%{transform:scale(1) rotate(0)}}
.gt-todo-x{background:none;border:none;cursor:pointer;color:var(--text-faint);font-size:17px;min-width:32px;min-height:32px;padding:0;flex-shrink:0}
.gt-todo-x:hover{color:var(--text-2)}
.gt-todo-cuenta{display:inline-flex;align-items:center;gap:4px;padding:3px 9px 3px 7px;border-radius:999px;background:rgba(232,118,45,.12);color:var(--naranja-tinta);font:800 11px/1 var(--sans)}
.gt-todo-cuenta b{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:999px;background:var(--marca-2);color:#fff;font:900 10px/1 var(--display)}
@media (hover:none){.gt-todo-bang{opacity:.55}.gt-todo-bang.on{opacity:1}}
@media (prefers-reduced-motion:reduce){.gt-todo-bang.pop{animation:none}}
`;

function WelcomeScreen({ user, onStart, onLogout, onAbrirTareas, onCambiarOperacion = null }) {
  // fase "hero" (saludo centrado XL, que se disfrute) → fase "día" (arriba + tarjetas)
  const [fase, setFase] = useState(() => (prefiereMenosMovimiento() ? "dia" : "hero"));
  useEffect(() => {
    window.scrollTo(0, 0); // por si se vuelve desde el panel scrolleado
    if (fase !== "hero") return;
    const t = setTimeout(() => setFase("dia"), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nombre = nombreDePila(user.label);
  const saludo = saludoDe();
  const verso = versiculoDeHoy();
  const frase = fraseDeHoy();

  // ── TO-DOS personales (key propia por usuario — no toca ninguna data) ──
  const todosKey = `gt-todos-${user.username}`;
  const [todos, setTodos] = useState(null);   // null = cargando
  const [nuevo, setNuevo] = useState("");
  // Máximo 5 a la vista (7-sep, pedido de Gerson: "que no crezca la caja");
  // el resto detrás de un chip "+N". Al desplegar, la lista SCROLLEA dentro
  // del mismo alto — la tarjeta nunca cambia de tamaño.
  const [todosAbierto, setTodosAbierto] = useState(false);
  useEffect(() => {
    let vivo = true;
    (async () => {
      try { const t = await store.get(todosKey); if (vivo) setTodos(Array.isArray(t) ? t : []); }
      catch { if (vivo) setTodos([]); }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const guardarTodos = (next) => {
    setTodos(next);
    // Lista personal: best-effort — si la nube falla, el banner global avisa.
    store.set(todosKey, next);
  };
  const addTodo = () => {
    // Con la lista aún cargando, un set pisaría lo guardado en la nube.
    if (todos === null) return;
    const t = nuevo.trim();
    if (!t) return;
    guardarTodos([...todos, { id: Math.random().toString(36).slice(2, 10), txt: t, done: false, at: new Date().toISOString() }]);
    setNuevo("");
    setTodosAbierto(true);   // que se vea el que acabás de agregar
  };

  // PRIORIDAD "!" (17-nov-2026, sugerencia del buzón — Jonathan): cada
  // pendiente se puede marcar con un "!" naranja y sube arriba de todo.
  // Campo ADITIVO `prioridad: true` (+ `prioridadAt`) en gt-todos-<user>; lo
  // lee igual Mis Tareas. Al marcarla o hecharla, la fila VIAJA a su lugar
  // nuevo (FLIP abajo) en vez de saltar.
  const alternarPrioridad = (id) => {
    if (todos === null) return;
    setRecienBang(id);
    guardarTodos(todos.map((x) => x.id === id
      ? { ...x, prioridad: !x.prioridad, prioridadAt: !x.prioridad ? new Date().toISOString() : null }
      : x));
  };
  const [recienBang, setRecienBang] = useState(null);

  // Orden: prioritarias pendientes (la más reciente marcada arriba) →
  // pendientes → hechas. Sort estable: dentro de cada grupo, el orden
  // original — así los 5 visibles son los que importan, no los tachados.
  const rangoTodo = (t) => (t.done ? 2 : t.prioridad ? 0 : 1);
  const TODOS_VISIBLES = 5;
  const todosOrden = todos ? todos.slice().sort((a, b) => {
    const r = rangoTodo(a) - rangoTodo(b);
    if (r) return r;
    if (rangoTodo(a) === 0) return String(b.prioridadAt || "").localeCompare(String(a.prioridadAt || ""));
    return 0;
  }) : null;
  const nPrioritarias = todos ? todos.filter((t) => !t.done && t.prioridad).length : 0;

  // FLIP: antes de pintar, cada fila que cambió de lugar arranca donde
  // estaba y se desliza a su posición nueva.
  const filasTodoRef = useRef(new Map());
  const posTodoRef = useRef(new Map());
  const ordenClave = todosOrden ? todosOrden.map((t) => t.id).join("|") : "";
  useLayoutEffect(() => {
    const nuevas = new Map();
    filasTodoRef.current.forEach((el, id) => { if (el) nuevas.set(id, el.getBoundingClientRect().top); });
    if (!prefiereMenosMovimiento()) {
      nuevas.forEach((top, id) => {
        const antes = posTodoRef.current.get(id);
        const el = filasTodoRef.current.get(id);
        if (antes == null || !el || Math.abs(antes - top) < 1) return;
        el.animate(
          [{ transform: `translateY(${antes - top}px)` }, { transform: "translateY(0)" }],
          { duration: 420, easing: "cubic-bezier(.32,.72,0,1)" }
        );
      });
    }
    posTodoRef.current = nuevas;
  }, [ordenClave]);
  const todosVista = todosOrden ? (todosAbierto ? todosOrden : todosOrden.slice(0, TODOS_VISIBLES)) : null;
  const todosOcultos = todosOrden ? Math.max(0, todosOrden.length - TODOS_VISIBLES) : 0;

  // BANDEJA (31-ago-2026): va a estar amarrada al mail de cada usuario —
  // por pedido de Gerson queda EN BLANCO hasta que exista ese amarre.
  // (La versión con contadores de cp-purchases/gc-marks vivió unas horas;
  // si se retoma: leer SOLO con store.getCloud, nunca store.get.)

  const esHero = fase === "hero";
  const cardTitulo = (txt) => (
    <div className="gt-label" style={{ color: "var(--text-3)", marginBottom: 16 }}>{txt}</div>
  );

  return (
    <div className="gt-ui" style={{ position: "relative", overflow: "hidden", height: esHero ? "100dvh" : undefined }}>
      <div className="gt-brillo gt-brillo-a" aria-hidden />
      <div className="gt-brillo gt-brillo-b" aria-hidden />

      {/* Header: tuerquita de cuenta + logo a la izquierda, Saltar a la derecha */}
      <div style={{ position: "relative", zIndex: 3, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "18px 24px" }}>
        <div className="gt-aparece" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <MenuUsuario user={user} onLogout={onLogout} onCambiarOperacion={onCambiarOperacion} />
          <span style={{ marginLeft: 6, display: "inline-flex" }}><Logo size={40} /></span>
        </div>
        <button
          onClick={onStart}
          style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-3)", font: "500 13px/1 var(--sans)", padding: 10, minHeight: 44 }}
        >Saltar →</button>
      </div>

      {/* El saludo: nace centrado XL y VIAJA a su lugar (TituloHero mide y anima) */}
      <div style={{ position: "relative", zIndex: 1, maxWidth: 1240, margin: "0 auto", boxSizing: "border-box", padding: "40px 28px 0" }}>
        <TituloHero esHero={esHero} escala={1.5} altura={0.42}>
          <div className="gt-label gt-aparece" style={{ color: "var(--text-3)", marginBottom: 14, animationDelay: "120ms" }}>
            {fechaLargaTegus()}
          </div>
          <h1 className="gt-sube" style={{ font: "800 clamp(40px,5vw,64px)/1.05 var(--display)", letterSpacing: "-.025em", color: "var(--text)", margin: 0 }}>
            {saludo},<br />
            <span style={{ color: "var(--marca-2)" }}>{nombre}</span>.
          </h1>
          <div className="gt-sube" style={{ font: "500 15px/1.5 var(--sans)", color: "var(--text-2)", marginTop: 10, animationDelay: "420ms" }}>
            {frase}
          </div>
        </TituloHero>
      </div>

      {/* Tarjetas — entran escalonadas cuando el saludo llega a su lugar.
          visibility+inert (no opacity en el padre): un padre con opacity <1
          apaga el backdrop-filter del vidrio, y opacity 0 dejaba checkboxes
          y botones alcanzables con Tab. El fade lo hace cada tarjeta. */}
      <div
        inert={esHero || undefined}
        style={{
          position: "relative", zIndex: 1,
          maxWidth: 1240, margin: "0 auto", boxSizing: "border-box",
          padding: "34px 28px 60px",
          visibility: esHero ? "hidden" : "visible",
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px,100%), 1fr))", gap: 18 }}>
          {/* TO-DOS */}
          <div className={`gt-vidrio${!esHero ? " gt-sube" : ""}`} style={{ padding: 24, display: "flex", flexDirection: "column", minHeight: 300 }}>
            <style>{TODO_CSS}</style>
            {/* 18-sep-2026: el título abre la página completa de tareas (con
                fechas, vistas por día/semana y las ya hechas). Acá se queda el
                vistazo rápido de los 5 que faltan. */}
            <button onClick={onAbrirTareas} title="Abrir todas mis tareas"
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, width: "100%", background: "none", border: "none", padding: 0, marginBottom: 16, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}
              onMouseEnter={(e) => { e.currentTarget.querySelector(".gt-label").style.color = "var(--naranja-tinta)"; e.currentTarget.querySelector("svg").style.color = "var(--naranja-tinta)"; }}
              onMouseLeave={(e) => { e.currentTarget.querySelector(".gt-label").style.color = "var(--text-3)"; e.currentTarget.querySelector("svg").style.color = "var(--text-faint)"; }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                <span className="gt-label" style={{ color: "var(--text-3)", transition: "color .18s" }}>To-dos</span>
                {nPrioritarias > 0 && <span className="gt-todo-cuenta" title={`${nPrioritarias} con prioridad`}><b>!</b>{nPrioritarias}</span>}
              </span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ color: "var(--text-faint)", transition: "color .18s", flexShrink: 0 }}><path d="M5 12h14M12 5l7 7-7 7" /></svg>
            </button>
            {/* Alto TOPE de 5 filas (36px + 8 de gap): con más pendientes la
                tarjeta se queda igual y la lista scrollea al desplegarse. */}
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, minHeight: 0, maxHeight: 5 * 36 + 4 * 8, overflowY: todosAbierto ? "auto" : "hidden", scrollbarWidth: "thin" }}>
              {todos === null
                ? <div style={{ color: "var(--text-3)", fontSize: 14 }}>Cargando…</div>
                : todosVista.length === 0
                  ? <div style={{ color: "var(--text-2)", fontSize: 15 }}>Nada pendiente — día redondo.</div>
                  : todosVista.map((t) => (
                    <div key={t.id} ref={(el) => { if (el) filasTodoRef.current.set(t.id, el); else filasTodoRef.current.delete(t.id); }}
                      className={`gt-todo${t.prioridad && !t.done ? " es-prio" : ""}`}>
                      <label style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, cursor: "pointer", padding: "4px 0", minWidth: 0 }}>
                        <input type="checkbox" checked={!!t.done} onChange={() => guardarTodos(todos.map((x) => x.id === t.id ? { ...x, done: !x.done } : x))} style={{ width: 18, height: 18, cursor: "pointer", accentColor: "var(--marca-2)", flexShrink: 0 }} />
                        <span style={{ flex: 1, fontSize: 14.5, color: t.done ? "var(--text-faint)" : "var(--text)", fontWeight: t.prioridad && !t.done ? 600 : 400, textDecoration: t.done ? "line-through" : "none", wordBreak: "break-word", transition: "color .25s" }}>{t.txt}</span>
                      </label>
                      {!t.done && (
                        <button onClick={() => alternarPrioridad(t.id)}
                          className={`gt-todo-bang${t.prioridad ? " on" : ""}${recienBang === t.id ? " pop" : ""}`}
                          onAnimationEnd={() => setRecienBang(null)}
                          title={t.prioridad ? "Quitar prioridad" : "Marcar como prioridad"}
                          aria-pressed={!!t.prioridad}
                          aria-label={t.prioridad ? `Quitar prioridad a "${t.txt}"` : `Marcar "${t.txt}" como prioridad`}>!</button>
                      )}
                      <button onClick={() => guardarTodos(todos.filter((x) => x.id !== t.id))} title="Quitar" aria-label={`Quitar "${t.txt}"`} className="gt-todo-x">×</button>
                    </div>
                  ))}
            </div>
            {todosOcultos > 0 && (
              <button
                onClick={() => setTodosAbierto((o) => !o)}
                aria-expanded={todosAbierto}
                title={todosAbierto ? "Mostrar solo los primeros 5" : `Ver los ${todosOrden.length} pendientes`}
                style={{ alignSelf: "flex-start", marginTop: 10, padding: "4px 12px", borderRadius: 999, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--naranja-texto-chico)", font: "800 11.5px/1 var(--sans)", cursor: "pointer", minHeight: 28 }}
              >{todosAbierto ? "Ver menos" : `+${todosOcultos}  ver todos`}</button>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <input
                className="gt-input"
                style={{ fontSize: 14 }}
                placeholder={todos === null ? "Cargando tus pendientes…" : "Agregar pendiente…"}
                value={nuevo}
                disabled={todos === null}
                onChange={(e) => setNuevo(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") addTodo(); }}
              />
              <button onClick={addTodo} disabled={todos === null} title="Agregar" style={{ minWidth: 44, minHeight: 44, borderRadius: "var(--radio-control)", border: "1px solid var(--hairline)", background: "var(--surface)", cursor: todos === null ? "wait" : "pointer", fontSize: 19, color: todos === null ? "var(--text-faint)" : "var(--naranja-tinta)", fontWeight: 700 }}>+</button>
            </div>
          </div>

          {/* BANDEJA — en blanco a propósito (se va a amarrar al mail de cada uno) */}
          <div className={`gt-vidrio${!esHero ? " gt-sube" : ""}`} style={{ padding: 24, minHeight: 300, display: "flex", flexDirection: "column", animationDelay: "90ms" }}>
            {cardTitulo("Bandeja")}
            <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 8 }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--text-faint)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
                <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
              </svg>
              <div style={{ font: "600 15px/1.4 var(--sans)", color: "var(--text-2)", marginTop: 4 }}>Tu bandeja personal viene en camino.</div>
              <div style={{ fontSize: 13.5, lineHeight: 1.5, color: "var(--text-3)" }}>Pronto vas a recibir aquí tus avisos y pendientes.</div>
            </div>
          </div>

          {/* VERSÍCULO DEL DÍA */}
          <div className={`gt-vidrio${!esHero ? " gt-sube" : ""}`} style={{ padding: 24, minHeight: 300, display: "flex", flexDirection: "column", animationDelay: "180ms" }}>
            {cardTitulo("Versículo del día")}
            <div style={{ flex: 1 }}>
              <p style={{ font: "600 19px/1.55 var(--display)", letterSpacing: "-.01em", color: "var(--text)", margin: 0 }}>
                “{verso.txt}”
              </p>
            </div>
            <div className="gt-label" style={{ color: "var(--naranja-tinta)", marginTop: 16 }}>{verso.ref}</div>
          </div>
        </div>

        <button className={`gt-btn gt-btn-primario${!esHero ? " gt-sube" : ""}`} onClick={onStart} style={{ marginTop: 30, animationDelay: "270ms" }}>
          Empezar el día <span aria-hidden>→</span>
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// LOGIN (31-ago-2026) — foto de obra real a pantalla completa (rota con
// crossfade + Ken Burns sutil), branding grande a la izquierda y tarjeta de
// acceso a la derecha. Credenciales y flujo: EXACTAMENTE los de siempre.
// ═══════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════
// CURVAS DE NIVEL INTERACTIVAS (login, 14-sep-2026) — mismo efecto del sitio
// público (geotecnica-web.vercel.app, diseño de Daniel): un campo de ruido
// tipo Perlin se dibuja como líneas de nivel con marching squares; al mover
// el mouse un resplandor naranja recorre las curvas cerca del cursor
// (gradiente radial recortado a un círculo). Pedido de Gerson: "quiero ese
// diseño y ese efecto, blanco, líneas grises, y que se pongan naranjas al
// pasar el mouse encima — sin fotos". Vive a nivel de módulo (función pura,
// sin JSX) y se invoca desde un useEffect de LoginScreen.
function ruido2D(seed) {
  const p = [...Array(256).keys()];
  let s = seed;
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const fade = (t) => t * t * (3 - 2 * t);
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const X = xi & 255, Y = yi & 255, xf = x - xi, yf = y - yi;
    const h = (i, j) => perm[perm[(X + i) & 255] + ((Y + j) & 255)] / 255;
    const u = fade(xf), v = fade(yf);
    return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
  };
  return (x, y) => n2(x, y) * .55 + n2(x * 2.13 + 7.3, y * 2.13 + 3.1) * .3 + n2(x * 4.7 + 1.7, y * 4.7 + 9.2) * .15;
}
const NIVELES_CURVA = [.28, .34, .40, .46, .52, .58, .64, .70, .76, .82];
// `base` = color de las curvas en reposo (gris); `hot` = color del resplandor
// bajo el cursor (naranja de marca). Devuelve la función de limpieza.
function initCurvasDeNivel(canvas, { base = "rgba(44,42,40,.16)", hot = "#E8762D", reduced = false } = {}) {
  if (!canvas) return () => {};
  const noise = ruido2D(1337);
  const ctx = canvas.getContext("2d");
  const host = canvas.parentElement;
  let W, H, cols, rows, cell = 16, vals;
  let mx = -9999, my = -9999, tx = -9999, ty = -9999, t0 = performance.now(), raf = 0, alive = true, inView = true;
  const field = (time) => {
    const sc = 0.0042 * cell, tz = reduced ? 0 : time * 0.00004;
    const bump = mx > -9000; const sig = Math.max(90, W * 0.09);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let v = noise(i * sc + tz * 3, j * sc + tz);
      if (bump) { const dx = i * cell - mx, dy = j * cell - my; v += 0.32 * Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig)); }
      vals[j * cols + i] = v;
    }
  };
  const segs = (level, out) => {
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = vals[j * cols + i], b = vals[j * cols + i + 1], c = vals[(j + 1) * cols + i + 1], d = vals[(j + 1) * cols + i];
      const idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const x = i * cell, y = j * cell; const L = (p, q) => (level - p) / (q - p);
      const top = [x + cell * L(a, b), y], right = [x + cell, y + cell * L(b, c)], bottom = [x + cell * L(d, c), y + cell], left = [x, y + cell * L(a, d)];
      const push = (p, q) => out.push(p[0], p[1], q[0], q[1]);
      switch (idx) {
        case 1: case 14: push(left, bottom); break;
        case 2: case 13: push(bottom, right); break;
        case 3: case 12: push(left, right); break;
        case 4: case 11: push(top, right); break;
        case 5: push(top, left); push(bottom, right); break;
        case 6: case 9: push(top, bottom); break;
        case 7: case 8: push(top, left); break;
        case 10: push(top, right); push(left, bottom); break;
      }
    }
  };
  const draw = (time) => {
    if (!W) return;
    field(time); ctx.clearRect(0, 0, W, H);
    const all = []; NIVELES_CURVA.forEach((l) => segs(l, all));
    ctx.lineWidth = 1.1; ctx.strokeStyle = base;
    ctx.beginPath(); for (let k = 0; k < all.length; k += 4) { ctx.moveTo(all[k], all[k + 1]); ctx.lineTo(all[k + 2], all[k + 3]); } ctx.stroke();
    if (mx > -9000) {
      const R = Math.max(120, W * 0.13);
      ctx.save();
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, R);
      g.addColorStop(0, hot); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.clip();
      ctx.beginPath(); for (let k = 0; k < all.length; k += 4) { ctx.moveTo(all[k], all[k + 1]); ctx.lineTo(all[k + 2], all[k + 3]); } ctx.stroke();
      ctx.restore();
    }
  };
  const resize = () => {
    const r = host.getBoundingClientRect();
    W = canvas.width = Math.floor(r.width); H = canvas.height = Math.floor(r.height);
    cell = W > 900 ? 16 : 12; cols = Math.ceil(W / cell) + 1; rows = Math.ceil(H / cell) + 1;
    vals = new Float32Array(cols * rows); draw(0);
  };
  const loop = (now) => {
    if (!alive) return;
    if (inView) {
      if (tx > -9000) { mx = mx < -9000 ? tx : mx + (tx - mx) * .12; my = my < -9000 ? ty : my + (ty - my) * .12; }
      else if (mx > -9000) { mx += (-9999 - mx) * .05; if (mx < -8000) { mx = my = -9999; } }
      draw(now - t0);
    }
    raf = requestAnimationFrame(loop);
  };
  const onMove = (e) => { const r = canvas.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top; if (reduced) { mx = tx; my = ty; draw(0); } };
  const onLeave = () => { tx = ty = -9999; if (reduced) { mx = my = -9999; draw(0); } };
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);
  const io = new IntersectionObserver((es) => { inView = es[0].isIntersecting; }); io.observe(host);
  window.addEventListener("resize", resize);
  resize();
  if (!reduced) raf = requestAnimationFrame(loop);
  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    io.disconnect();
  };
}

function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef(null);
  const reduceMotion = prefiereMenosMovimiento();

  useEffect(() => initCurvasDeNivel(canvasRef.current, { reduced: reduceMotion }), [reduceMotion]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    await new Promise(r => setTimeout(r, 350));
    let ok = false;
    try { ok = await onLogin(username, password); } catch { ok = false; }
    if (ok === "sin_red") setError("No hay conexión con la nube. Esperá unos segundos y volvé a intentar.");
    else if (!ok) setError("Usuario o clave incorrecta");
    setLoading(false);
  };

  const verso = versiculoDeHoy();
  const tel = typeof window !== "undefined" && window.innerWidth < 768;

  // CELULAR (3-nov-2026): login de app — la marca GeoCore al centro, los dos
  // campos agrupados como en iOS y el botón grande. Todo en una pantalla.
  if (tel) return (
    <div style={{ minHeight: "100dvh", position: "relative", overflow: "hidden", fontFamily: "var(--sans)", background: "#FFFFFF", display: "flex", flexDirection: "column" }}>
      <style>{UI_CSS}</style>
      <canvas ref={canvasRef} aria-hidden style={{ position: "absolute", inset: 0, zIndex: 0, opacity: .55 }} />
      <form onSubmit={handleSubmit} style={{ position: "relative", zIndex: 1, flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "32px 22px calc(22px + env(safe-area-inset-bottom))", maxWidth: 420, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        <div className="gt-sube" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", marginTop: "auto" }}>
          <div style={{ borderRadius: 22, boxShadow: "0 14px 34px rgba(44,42,40,.28)" }}><GeoCoreMark size={84} /></div>
          <div style={{ font: "800 30px/1.1 var(--display)", letterSpacing: "-.025em", color: "#2C2A28", marginTop: 18 }}>Geo<span style={{ color: "var(--marca-2)" }}>Core</span></div>
          <div style={{ fontSize: 14, color: "#8A847D", marginTop: 6 }}>Sistema de operaciones · Grupo Geotecnica</div>
        </div>
        <div className="gt-sube" style={{ marginTop: 34, background: "#fff", borderRadius: 16, boxShadow: "0 0 0 1px rgba(44,42,40,.10), 0 8px 24px rgba(44,42,40,.08)", overflow: "hidden", animationDelay: "80ms" }}>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Usuario" autoComplete="username" autoCapitalize="none" autoCorrect="off"
            style={{ width: "100%", boxSizing: "border-box", border: "none", outline: "none", padding: "16px 16px", font: "500 16px/1.2 var(--sans)", color: "#2C2A28", background: "transparent", borderBottom: "1px solid rgba(44,42,40,.08)" }} />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Clave" autoComplete="current-password"
            style={{ width: "100%", boxSizing: "border-box", border: "none", outline: "none", padding: "16px 16px", font: "500 16px/1.2 var(--sans)", color: "#2C2A28", background: "transparent" }} />
        </div>
        {error && <div style={{ marginTop: 12, color: "#B03024", fontSize: 13.5, fontWeight: 600, textAlign: "center" }}>{error}</div>}
        <button type="submit" disabled={loading || !username || !password} className="gt-sube"
          style={{ marginTop: 18, height: 54, borderRadius: 15, border: "none", background: (loading || !username || !password) ? "#D9D5CF" : "#E8762D", color: "#fff", font: "800 16.5px/1 var(--sans)", cursor: "pointer", boxShadow: (loading || !username || !password) ? "none" : "0 8px 22px rgba(232,118,45,.35)", animationDelay: "140ms", transition: "background .2s" }}>
          {loading ? "Verificando…" : "Ingresar"}
        </button>
        <div style={{ marginTop: 16, textAlign: "center", fontSize: 12.5, color: "#8A847D" }}>¿Olvidaste tu clave? Contactá al administrador.</div>
        <div style={{ marginTop: "auto", paddingTop: 30, textAlign: "center" }}>
          <div style={{ font: "italic 400 12.5px/1.6 var(--sans)", color: "#8A847D" }}>“{verso.txt}”</div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "#C75F1F", marginTop: 6 }}>{verso.ref}</div>
        </div>
      </form>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", position: "relative", overflow: "hidden", fontFamily: "var(--sans)", background: "#FFFFFF" }}>
      <style>{UI_CSS}</style>

      {/* Curvas de nivel — fondo blanco, sin fotos (14-sep, mismo diseño y
          efecto del sitio público). El canvas reacciona al mouse en TODA el
          área; el form/tarjeta quedan por encima (zIndex 1) y siguen
          recibiendo el click con normalidad. */}
      <canvas ref={canvasRef} aria-hidden style={{ position: "absolute", inset: 0, zIndex: 0 }} />

      {/* Contenido */}
      <div style={{ position: "relative", zIndex: 1, minHeight: "100vh", display: "flex", flexDirection: "column", boxSizing: "border-box", padding: "clamp(20px,3.5vw,44px)" }}>
        {/* Logo */}
        <div className="gt-aparece" style={{ width: "fit-content" }}>
          <Logo size={46} />
        </div>

        {/* Centro: tagline izquierda + tarjeta derecha */}
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 40, flexWrap: "wrap", padding: "28px 0" }}>
          <div style={{ maxWidth: 620, minWidth: "min(100%, 320px)" }}>
            <div className="gt-sube" style={{ marginBottom: 14, animationDelay: "80ms" }}>
              <GeoCoreSello size={38} fontSize={24} />
            </div>
            <div className="gt-label gt-sube" style={{ color: "var(--naranja-tinta)", marginBottom: 20, animationDelay: "120ms" }}>
              Sistema de Gestión de Operaciones
            </div>
            <h1 className="gt-sube" style={{ font: "800 clamp(40px,5vw,68px)/1.08 var(--display)", letterSpacing: "-.022em", color: "var(--text)", margin: 0, animationDelay: "200ms" }}>
              Ingeniería que sostiene. <span style={{ color: "var(--marca-2)" }}>Proyectos que avanzan.</span>
            </h1>
          </div>

          {/* Tarjeta de acceso — mismo vidrio que el resto del rediseño */}
          <form onSubmit={handleSubmit} className="gt-vidrio gt-sube" style={{ width: "min(400px, 100%)", boxSizing: "border-box", padding: "34px 32px", animationDelay: "320ms" }}>
            <h2 style={{ font: "800 32px/1.12 var(--display)", letterSpacing: "-.02em", color: "var(--text)", margin: 0 }}>Bienvenido</h2>
            <p style={{ font: "400 14px/1.5 var(--sans)", color: "var(--text-2)", margin: "8px 0 26px" }}>Ingresá para continuar.</p>

            <label style={{ display: "block", marginBottom: 16 }}>
              <span className="gt-label" style={{ color: "var(--text-3)", display: "block", marginBottom: 8 }}>Usuario</span>
              <input className="gt-input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ej. administrador" autoFocus autoComplete="username" />
            </label>
            <label style={{ display: "block", marginBottom: 20 }}>
              <span className="gt-label" style={{ color: "var(--text-3)", display: "block", marginBottom: 8 }}>Clave</span>
              <input className="gt-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
            </label>

            {error && (
              <div style={{ background: "rgba(192,57,43,.10)", border: "1px solid rgba(192,57,43,.30)", borderRadius: "var(--radio-control)", padding: "10px 14px", color: "#B03024", fontSize: 13, fontWeight: 600, marginBottom: 16 }}>
                {error}
              </div>
            )}

            <button type="submit" className="gt-btn gt-btn-primario" disabled={loading || !username || !password} style={{ width: "100%" }}>
              {loading ? "Verificando…" : <>Ingresar <span aria-hidden>→</span></>}
            </button>

            <div style={{ marginTop: 18, textAlign: "center", fontSize: 12, color: "var(--text-3)" }}>
              ¿Olvidaste tu clave? Contactá al administrador.
            </div>

            <div style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid var(--hairline)", textAlign: "center" }}>
              <div className="gt-label" style={{ color: "var(--naranja-tinta)", marginBottom: 10 }}>{verso.ref}</div>
              <p style={{ font: "italic 400 13px/1.7 var(--sans)", color: "var(--text-2)", margin: 0 }}>“{verso.txt}”</p>
            </div>
          </form>
        </div>

        {/* Pie: ubicación + pista del efecto (mismo texto del sitio público) */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div className="gt-label" style={{ color: "var(--text-3)" }}>
            Tegucigalpa · San Pedro Sula — Honduras
          </div>
          <div className="gt-label" style={{ color: "var(--text-faint)" }}>
            Mové el cursor sobre las curvas de nivel
          </div>
        </div>
      </div>
    </div>
  );
}
