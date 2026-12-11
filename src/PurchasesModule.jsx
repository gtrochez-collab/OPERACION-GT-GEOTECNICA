import { useState, useEffect, useRef } from "react";
import Logo from "./Logo.jsx";
import { store } from "./supabase.js";
import { MONEDA, esSV, TASA_FIJA, IMPUESTO, FACTOR_IMP, IMP_TXT, ID_FISCAL, MONEDA_NOMBRE } from "./operacion.js";
import { GT_CSS } from "./gt-ui.js";
import { MOVIL_CSS, BarraMovil, BarraInferior, TituloMovil, PantallaCarga, TiraMovil, HojaMovil } from "./movil.jsx";
import { PROJECTS as CANONICAL_PROJECTS, admiteSolicitudes } from "./projects.js";
import { safeDynamicImport } from "./lazyLoad.js";
import { USERS } from "./users.js";
// GeoCost (9-sep-2026): partida del presupuesto y sobregiro en la solicitud.
// Lógica pura (sin store) — acá solo se LEE cc-presupuestos/cc-config.
import { opcionesPartidas, disponibleDePartida, movimientosDeProyecto, hnlToUsd, num, TASA_DEFAULT, repartirLineas, UNIDADES, textoVarilla } from "./geocost-calc.js";
import { LineasPresupuesto, evaluarLineas, errorLineas, lineasParaGuardar, descripcionDeLineas, lineasIniciales } from "./lineas-presupuesto.jsx";
import { fmtUSD } from "./geocost-ui.jsx";
import { useMaquinaria, MaquinasVista, MiMaquina, MantenimientosMaq } from "./maquinaria.jsx";
// Visor de archivos en la app (10-sep-2026): las fichas se abrían con window.open
// DESPUÉS del await y el navegador bloqueaba el popup (caso Arturo).
import { VisorArchivo } from "./visor-archivo.jsx";
import { hoyISO, diaHN } from "./fechas.js";
// Lector de cotizaciones en PDF (12-oct-2026): GeoMachinery llena las líneas solo.
import { leerPdf, parsearCotizacion, ajusteAlTotal, lineasPresupuestoDesdeLectura, memoriaDeCompras, cambiarSolucionLineas } from "./leer-cotizacion.js";
// GeoSupply (2-oct-2026): los borradores que nacen de una cotización aprobada
// llevan `origenSupply`; acá solo se rotula su corte.
import { etiquetaCorte, puPresupuestoUSD, semaforoVariacion, revertirCompraEnSolicitud, historialGestion, AREA_GESTION, duracionTexto } from "./geosupply-calc.js";
import { reporteHTML, descargarReporteDirecto, rKpis, rSeccion, rSeccionProyecto, pastelesDe, rTabla, rChip, rBarra, rDona, colorPaleta, RP, PDF_TEMA, pdfCabecera, pdfPie, latin1, libroExcel, hojaExcel, descargarExcel } from "./reporte-estilo.js";
// Abonos (17-oct-2026): pagos parciales con su comprobante; la solicitud se
// cierra solo cuando la suma de abonos cubre el total. Lógica pura y probada.
import { abonosVigentes, todosLosAbonos, tieneAbonos, totalAbonado, saldoDe, esAbonoParcial, porPagarDe, validarAbono, estadoTrasAbonos, cierreServicioAlPagar, unirAbonos, nubeTraeAbonosNuevos, usaPagosParciales, pagoSolicitadoDe, esperandoPedidoDePago, aPagarAhoraDe, validarPagoSolicitado, solicitadoTrasAbono } from "./abonos.js";

// Marca Geotecnica
const ORANGE = "#E8762D";
const ORANGE_DARK = "#C75F1F";
const BEIGE = "#F5F0E8";
const CREAM = "#FFFBF5";
const CHARCOAL = "#2C2A28";
const BORDER = "#DBD4C8";
const STONE = "#7A7268";

// ── Hook responsive ──
function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(typeof window !== "undefined" ? window.innerWidth < breakpoint : false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [breakpoint]);
  return isMobile;
}

// ── Constantes ──
// El Salvador (18-nov-2026): una sola empresa, Subterra El Salvador.
const COMPANIES = esSV ? {
  subterra:   { name: "Subterra El Salvador",  color: "#2C5F5D", accent: "#1F4644" },
} : {
  geotecnica: { name: "Geotecnica Soluciones", color: ORANGE, accent: ORANGE_DARK },
  subterra:   { name: "Subterra Honduras",     color: "#2C5F5D", accent: "#1F4644" },
};
const EMPRESA_DEFAULT = esSV ? "subterra" : "geotecnica";
// Lista canonica unificada con RRHH y Operations CC (src/projects.js).
const PROJECTS = CANONICAL_PROJECTS;
const UNITS = ["Unidad", "Bolsa", "Caja", "Rollo", "Galon", "Litro", "Kg", "Quintal", "Metro", "m2", "m3", "Par", "Set", "Servicio", "Global", "Viaje", "Hora"];
const PAYMENT_METHODS = esSV
  ? ["Transferencia Banco Agrícola", "Transferencia BAC", "Transferencia Banco Cuscatlán", "Transferencia Davivienda", "Cheque", "Efectivo", "Tarjeta corporativa", "Otro"]
  : ["Transferencia BAC", "Transferencia Banco Atlantida", "Transferencia Ficohsa", "Cheque", "Efectivo", "Tarjeta corporativa", "Otro"];

// Estados del proceso de Operaciones
// Semáforo de estados (3-sep-2026, pedido de Gerson: "juguemos más con los
// colores, está muy gris triste"): GRIS = pendiente de pago · VERDE clarito =
// pagado (todo verdecito una vez pagada) · AZUL = recibida por Tesorería ·
// AMARILLO = pagado pero falta la ficha. Tonos suaves, aesthetic.
const C_GRIS     = { color: "#6E6862", bg: "rgba(44,42,40,.06)" };
const C_VERDE    = { color: "#177243", bg: "#DCF3E4" };   // 5.1:1 sobre su fondo (AA)
const C_VERDE_2  = { color: "#146A3F", bg: "#C7EBD5" };
const C_AZUL     = { color: "#1D5FAF", bg: "#DDE9FA" };
const C_AMARILLO = { color: "#7A5230", bg: "#F3E9DC" };
// 18-sep-2026 — dos avisos nuevos, ambos con la paleta de siempre:
//   ROJO clarito  = VENCIDA (más de 2 semanas sin pago) — es un HECHO.
//   NARANJA clarito = URGENTE (lo marca el equipo de finanzas) — es una DECISIÓN.
// Si una solicitud es las dos, gana el rojo en el fondo (la alarma manda) y
// se muestran los dos chips.
const C_ROJO     = { color: "#B03024", bg: "rgba(192,57,43,.07)", borde: "rgba(192,57,43,.22)" };
const C_ULTRA    = { color: "#A94E16", bg: "rgba(232,118,45,.10)", borde: "rgba(232,118,45,.30)" };
// Naranja para chips chiquitos (token --naranja-texto-chico: el naranja puro
// no llega a contraste AA en texto ≤12px).
const C_NARANJA_CHIP = { color: "#A94E16", bg: "rgba(232,118,45,.14)" };

// ── VENCIDA: más de 2 semanas sin pago (18-sep-2026, pedido de Gerson) ──
// El reloj corre desde la FECHA DE CARGA (`createdAt`) — la misma columna que
// la tabla muestra al lado, así los días siempre cuadran con lo que se ve.
//
// ⚠ NO se usa `validatedAt`: ese campo se REESCRIBE cada vez que alguien le da
// "Aprobar y enviar a Tesorería" (por ejemplo al editar la solicitud para
// corregir algo), así que re-aprobar le reiniciaba el reloj y escondía el
// atraso. Lo cazó Gerson el 18-sep: la MAT-2026-0385 (Ebenezer) se cargó el
// 2-sep igual que sus vecinas, pero se volvió a aprobar el 9-sep y era la
// única de esa fecha que NO salía vencida.
//
// Se comparan solo FECHAS (sin horas): los timestamps mezclan medianoche UTC
// con hora local de Honduras y cruzaban el umbral un día antes.
const DIAS_VENCIDA = 14;
const diasDesdeYMDLocal = (iso) => {
  const ymd = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const ms = Date.parse(new Date().toLocaleDateString("en-CA") + "T00:00:00Z") - Date.parse(ymd + "T00:00:00Z");
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 86400000)) : null;
};
const esPagadaP = (p) => p?.status === "pagado" || p?.status === "finalizado";
// GeoMachinery (12-oct-2026, pedido de Gerson): Fernando dice QUÉ gestiona
// (`categoriaMaq`) y escribe la cotización línea por línea a mano, todas a UNA
// partida del presupuesto (en todos los proyectos es la misma: "Costos de
// operación"). `tipoCompra` sigue mandando el flujo: solo "servicio" se cierra
// solo al pagarse; las otras tres son material (pasan por Por coordinar).
const CATEGORIAS_MAQ = [
  { k: "repuestos",      t: "Repuestos",             d: "Piezas para una máquina" },
  { k: "compras_varias", t: "Compras varias",        d: "Aceites, grasa, mangueras, filtros, consumibles…" },
  { k: "mantenimiento",  t: "Mantenimiento",         d: "Mantenimiento preventivo o correctivo" },
  { k: "servicio",       t: "Servicio de proveedor", d: "No se coordina ni lleva ficha: al pagarse va directo a Por cerrar contable" },
];
const categoriaMaqDe = (p) => p?.categoriaMaq || (p?.tipoCompra === "servicio" ? "servicio" : "repuestos");
const r2 = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
// Línea escrita a mano: "2 Galón × Aceite 15W40".
const textoLineaManual = (l) => `${num(l.cantidad) > 0 ? `${num(l.cantidad).toLocaleString("es-HN")}${l.unidad ? " " + l.unidad : ""} × ` : ""}${String(l.nombre || "").trim()}`;
// GeoSupply (2-oct-2026): borrador que nace de una cotización APROBADA por el
// Coordinador. Vive en la vista "Borradores (n)" de Solicitudes hasta que
// Finanzas lo envía a Tesorería; NO cuenta en Pendientes de pago, Prioridades,
// CxP, Calendario ni Dashboard (sigue siendo `status:"borrador"`).
const esBorradorSupply = (p) => p?.status === "borrador" && !!p?.origenSupply;
// "2026-09-25" → "25 sep". Se parte el string a mano: `new Date("2026-09-25")`
// es medianoche UTC y en Honduras (UTC-6) imprimiría el día anterior.
const fmtCorta = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  if (!m) return "";
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("es-HN", { day: "numeric", month: "short" });
};
const fmtLarga = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  if (!m) return "Sin fecha";
  const t = new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const diasEsperandoPago = (p) => diasDesdeYMDLocal(p?.createdAt);
const estaVencida = (p) => {
  if (!p || esPagadaP(p)) return false;
  const d = diasEsperandoPago(p);
  return d != null && d > DIAS_VENCIDA;
};
const STATUSES = {
  borrador:   { label: "Borrador",                        ...C_GRIS,    order: 1, desc: "Operaciones aun no aprueba" },
  validado:   { label: "Aprobado por Coord. Operaciones", ...C_GRIS,    order: 2, desc: "Aprobado por Operaciones, en gestion de Tesoreria" },
  pagado:     { label: "Pagado (sin comprobante)",        ...C_VERDE,   order: 3, desc: "Pago realizado, falta cargar comprobante" },
  finalizado: { label: "Finalizado",                      ...C_VERDE_2, order: 4, desc: "Pago con comprobante cargado" },
};

// Estados que maneja Tesoreria (paralelos al estado de Operaciones)
const TREASURY_STATUSES = {
  pendiente: { label: "Pendiente Lic. Carolina", ...C_GRIS },
  recibida:  { label: "Recibida",                ...C_AZUL },
  pagada:    { label: "Pagada",                  ...C_VERDE },
};

// Estados de Recepcion de Materiales (logistica, post-pago)
const DELIVERY_STATUSES = {
  pendiente_entrega: { label: "Pendiente de entrega",      ...C_AMARILLO, icon: "📦" },
  // SOLO DISPLAY (3-sep, pedido de Gerson: "si está pagada y falta la ficha,
  // que diga pendiente de ficha"): la tabla de Solicitudes lo muestra cuando
  // el despacho ya fue ENTREGADO y la ficha no ha llegado (misma regla que la
  // etapa falta_ficha de Supply Chain). No es un deliveryStatus guardado.
  pendiente_ficha:   { label: "Pendiente de ficha",        ...C_AMARILLO, icon: "📋" },
  // entrega_proveedor: el PROVEEDOR la lleva directo a proyecto (no pasa por
  // logistica). Ana registra dia y hora de llegada; despues se sube la ficha
  // firmada o se cierra sin ficha. Agregado ago 2026 a pedido de Gerson.
  entrega_proveedor: { label: "La entrega el proveedor",    ...C_AMARILLO, icon: "🏪" },
  recibido:          { label: "Materiales recibidos",       ...C_AMARILLO, icon: "✅" },
  ficha_adjunta:     { label: "Ficha de recibido adjunta",  ...C_VERDE,    icon: "📋" },
  cerrado:           { label: "Compra cerrada",             ...C_VERDE_2,  icon: "🔒" },
};

// ── Utils ──
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ── File externalization (workaround del limite de tamaño de Supabase) ──
//
// Supabase tiene un limite practico de payload (~8MB en plan Pro, 1MB en
// free). Los archivos adjuntos (cotizaciones, recibos, fichas) embebidos
// como dataUrl base64 dentro de cada solicitud hacen que el array
// "cp-purchases" crezca muy rapido — en abril 2026 llego a 11.5MB y
// dejo de poder guardarse, bloqueando completamente el modulo.
//
// Solucion: cada archivo se guarda en su propia row de Supabase con key
// `cp-file-{fileId}`. En "cp-purchases" solo queda una referencia liviana
// con nombre, tamaño, tipo y fileId. En memoria reconstituimos los
// dataUrl al cargar, asi el resto del codigo (visor, PDF generator,
// descargas) sigue funcionando sin cambios.
//
// Compatibilidad: si la data vieja tiene dataUrl directo (sin fileId),
// la primera vez que se guarde se extraera automaticamente.
const FILE_FIELD_PATHS = [
  ["quoteFile"],
  ["receiptFile"],
  ["delivery", "fichaFile"],
];
const fileKey = (fileId) => `cp-file-${fileId}`;

// ── CÓDIGO DE SOLICITUD (19-ago-2026, pedido de Gerson) ──────────────────
// Correlativo profesional por TIPO y AÑO: MAT-2026-0001 (materiales de
// GeoShopping) vs MAQ-2026-0001 (repuestos de GeoMachinery), así conta
// distingue de un vistazo de qué módulo viene la solicitud. El número es
// GLOBAL del año (no por proyecto) para que no haya colisiones cuando dos
// proyectos comparten prefijo (RETENCIÓN-AUREA vs RETENCIÓN-CC EL CAMINO);
// el proyecto se muestra SIEMPRE junto al código en la UI y en los PDF.
const PREFIJO_CODIGO = "MAT";
// Siguiente correlativo mirando los códigos ya asignados del mismo año.
// `prefijo`: "MAT" (GeoShopping) o "MAQ" (GeoMachinery — mismo código desde
// el 28-sep-2026, ver CFG_MODULO).
const siguienteCodigo = (lista, anio, prefijo = PREFIJO_CODIGO) => {
  const yy = anio || new Date().getFullYear();
  const re = new RegExp(`^${prefijo}-${yy}-(\\d+)$`);
  let max = 0;
  (lista || []).forEach(p => {
    const m = re.exec(String(p?.codigo || ""));
    if (m) { const n = parseInt(m[1], 10); if (n > max) max = n; }
  });
  return `${prefijo}-${yy}-${String(max + 1).padStart(4, "0")}`;
};

// ═══════════════════════════════════════════════════════════════════════════
// UN SOLO CÓDIGO PARA GeoShopping Y GeoMachinery (28-sep-2026, pedido de
// Gerson: "aplicale a GeoMachinery la misma estética y funcionamiento que
// GeoShopping, exactamente igual"). GeoMachinery ES este mismo módulo con
// `modo="maquinas"`: cambian las keys, el prefijo del código, quién coordina
// (Fernando en vez de Ana) y se suman sus pestañas propias (Máquinas y
// Costos). Todo lo demás —Prioridades, Cuentas por pagar, Calendario,
// Supply Chain, Por coordinar, Entregas, Accounting, ítems del presupuesto—
// es el MISMO código: lo que se mejore en uno le llega al otro.
// Prioridades / CxP / Calendario van SEPARADOS por módulo (decisión de
// Gerson): cada uno tiene su propia cola en su propia key.
// ═══════════════════════════════════════════════════════════════════════════
const CFG_MODULO = {
  compras: {
    nombre: "GeoShopping", key: "cp-purchases", otraKey: "mq-purchases",
    priKey: "cp-prioridades", cxpKey: "cp-cxp", prefijo: "MAT",
    despachoSource: "compra", despachoTipo: "material_compra", notaDespacho: "[Coord. con proveedor]",
    moduloPartida: "compras", coordinador: "Ana", queSeCompra: "materiales",
  },
  maquinas: {
    nombre: "GeoMachinery", key: "mq-purchases", otraKey: "cp-purchases",
    priKey: "mq-prioridades", cxpKey: "mq-cxp", prefijo: "MAQ",
    despachoSource: "maquinas", despachoTipo: "repuesto_maquinas", notaDespacho: "[Coord. con proveedor — Maquinas]",
    moduloPartida: "maquinas", coordinador: "Fernando", queSeCompra: "repuestos",
  },
};


const getAtPath = (obj, path) => path.reduce((cur, k) => cur?.[k], obj);
const setAtPath = (obj, path, value) => {
  // Devuelve una nueva copia del objeto con el path actualizado (immutable).
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  return { ...obj, [head]: setAtPath(obj?.[head] || {}, rest, value) };
};

// Extrae los archivos pesados de un array de purchases. Devuelve la version
// "light" (sin dataUrl) y la lista de archivos a guardar por separado.
//
// IMPORTANTE: solo sube archivos NUEVOS — los que tienen dataUrl pero NO tienen
// fileId todavia. Los archivos que ya tienen fileId fueron subidos en alguna
// sesion previa (o re-hidratados via restoreFiles) y NO necesitan re-subirse.
// Esto evita que cada save tarde decenas de segundos re-subiendo decenas de PDFs.
// El campo dataUrl en light siempre se strippea para mantener la nube liviana.
const extractFiles = (purchases) => {
  const filesToSave = [];
  const light = purchases.map((p) => {
    let cleaned = p;
    for (const path of FILE_FIELD_PATHS) {
      const file = getAtPath(cleaned, path);
      if (!file) continue;
      const hasDataUrl = !!file.dataUrl;
      const hasFileId = !!file.fileId;

      if (hasDataUrl && !hasFileId) {
        // Archivo NUEVO (fresh upload): subir y reemplazar con ref.
        const fileId = uid();
        filesToSave.push({ fileId, content: { name: file.name, type: file.type, size: file.size, dataUrl: file.dataUrl } });
        cleaned = setAtPath(cleaned, path, { fileId, name: file.name, type: file.type, size: file.size });
      } else if (hasDataUrl && hasFileId) {
        // Archivo YA subido pero hidratado en memoria — solo strippeamos dataUrl para light.
        // NO re-subimos (ya esta en cloud bajo fileId).
        cleaned = setAtPath(cleaned, path, { fileId: file.fileId, name: file.name, type: file.type, size: file.size });
      }
      // Si no tiene dataUrl, ya es un ref puro — no tocar.
    }
    return cleaned;
  });
  return { light, filesToSave };
};

// Toma purchases con refs y carga los archivos correspondientes en memoria.
// Devuelve los purchases con dataUrl reconstituido.
// EXPORTADA para que otros modulos (Logistica) puedan hidratar archivos antes
// de generar fichas / pdfs que requieran los archivos completos.
export const restoreFiles = async (lightPurchases) => {
  // Recolectar todos los fileIds que necesitan ser cargados (los que tienen
  // fileId pero no tienen dataUrl ya cargado).
  const ids = new Set();
  for (const p of lightPurchases) {
    for (const path of FILE_FIELD_PATHS) {
      const f = getAtPath(p, path);
      if (f?.fileId && !f.dataUrl) ids.add(f.fileId);
    }
  }
  if (ids.size === 0) return lightPurchases;
  const fileMap = {};
  await Promise.all(
    [...ids].map(async (id) => {
      try {
        const f = await store.get(fileKey(id));
        if (f) fileMap[id] = f;
      } catch {}
    })
  );
  return lightPurchases.map((p) => {
    let restored = p;
    for (const path of FILE_FIELD_PATHS) {
      const ref = getAtPath(restored, path);
      if (!ref?.fileId || ref.dataUrl) continue;
      const full = fileMap[ref.fileId];
      if (full) {
        restored = setAtPath(restored, path, { ...full, fileId: ref.fileId });
      }
    }
    return restored;
  });
};
// Una fecha PURA ("2026-11-01") es medianoche UTC: sin timeZone UTC salía un
// día antes en Honduras (28-oct-2026: el borrador decía "Pago 31 oct" y la fecha era 1 nov).
const fmt = d => d ? new Date(d).toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric", ...(/^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? { timeZone: "UTC" } : {}) }) : "—";
const fmtDT = d => d ? new Date(d).toLocaleString("es-HN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const fmtL = n => (n != null && n !== "") ? `${MONEDA} ${Number(n).toLocaleString("es-HN", { minimumFractionDigits: 2 })}` : `${MONEDA} 0.00`;
const fmtMB = b => b ? (b / 1024 / 1024).toFixed(2) + " MB" : "—";
const projLabel = s => { const p = PROJECTS.find(x => x.short === s); return p ? `${p.short} — ${p.name}` : s; };

const readFileAsDataUrl = file => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve({ name: file.name, type: file.type, size: file.size, dataUrl: r.result });
  r.onerror = reject;
  r.readAsDataURL(file);
});

// ── UI primitives ──
const Badge = ({ children, color = "#64748b" }) => <span style={{ background: color + "18", color, padding: "2px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>{children}</span>;

// Controles con la estética GeoCore (3-nov-2026, Gerson: "la nueva solicitud se
// quedó con la interfaz vieja"): pastillas, campos gris suave y etiqueta chica,
// los mismos tokens que geocost-ui. Mismos nombres y variantes de siempre.
const CTRL_CP = { padding: "10px 12px", border: "1px solid rgba(44,42,40,.12)", borderRadius: 12, fontSize: 14, outline: "none", background: "#F4F4F2", color: "#2C2A28", fontFamily: "inherit", width: "100%", boxSizing: "border-box", minWidth: 0 };
const LABEL_CP = { fontSize: 11.5, fontWeight: 700, color: "#6E6862", letterSpacing: ".02em" };
const Btn = ({ children, onClick, variant = "primary", small, style: sx, disabled, type, title }) => {
  const b = { border: "none", borderRadius: 999, cursor: disabled ? "not-allowed" : "pointer", fontWeight: 700, fontSize: small ? 12 : 13.5, padding: small ? "6px 13px" : "10px 20px", opacity: disabled ? 0.5 : 1, fontFamily: "inherit", letterSpacing: 0.1 };
  const v = {
    primary: { ...b, background: ORANGE, color: "#fff", boxShadow: "0 4px 14px rgba(232,118,45,.28)" },
    success: { ...b, background: "#2F7A4B", color: "#fff" },
    info: { ...b, background: "#2C2A28", color: "#fff" },
    warn: { ...b, background: "#B7791F", color: "#fff" },
    danger: { ...b, background: "rgba(192,57,43,.06)", color: "#B03024", border: "1px solid rgba(192,57,43,.25)" },
    ghost: { ...b, background: "rgba(44,42,40,.05)", color: "#5C5853", border: "1px solid rgba(44,42,40,.10)" },
  };
  return <button type={type || "button"} title={title} style={{ ...(v[variant] || v.primary), ...sx }} onClick={onClick} disabled={disabled}>{children}</button>;
};

const Input = ({ label, style: sx, ...p }) => <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>{label && <label style={LABEL_CP}>{label}</label>}<input style={{ ...CTRL_CP, ...sx }} {...p} /></div>;

const Textarea = ({ label, style: sx, ...p }) => <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>{label && <label style={LABEL_CP}>{label}</label>}<textarea style={{ ...CTRL_CP, resize: "vertical", minHeight: 70, ...sx }} {...p} /></div>;

// Acepta strings, {value,label} y — desde GeoCost (9-sep-2026) — grupos
// {group, options} que salen como <optgroup> (partidas por categoría).
const Select = ({ label, options, emptyLabel = "—", style: sx, ...p }) => {
  const opt = o => <option key={typeof o === "string" ? o : o.value} value={typeof o === "string" ? o : o.value}>{typeof o === "string" ? o : o.label}</option>;
  return <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>{label && <label style={LABEL_CP}>{label}</label>}<select style={{ ...CTRL_CP, ...sx }} {...p}><option value="">{emptyLabel}</option>{(options || []).map((o, i) => o && typeof o === "object" && o.group ? <optgroup key={o.group + i} label={o.group}>{(o.options || []).map(opt)}</optgroup> : opt(o))}</select></div>;
};

// En el celular (< 768 px) la ventana sube como HOJA desde abajo y usa todo
// el ancho (3-nov-2026, rediseño móvil).
const esTel = () => typeof window !== "undefined" && window.innerWidth < 768;
const Modal = ({ title, onClose, children, wide, size }) => <div style={{ position: "fixed", inset: 0, background: "rgba(44,42,40,.38)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", display: "flex", alignItems: esTel() ? "flex-end" : "center", justifyContent: "center", zIndex: 1000, padding: esTel() ? 0 : 12 }} onClick={onClose}>
  <div style={{ background: "#fff", borderRadius: esTel() ? "22px 22px 0 0" : 22, padding: esTel() ? "18px 16px calc(20px + env(safe-area-inset-bottom))" : "24px 26px", width: esTel() ? "100vw" : size === "xl" ? "96vw" : wide ? "min(1180px, 90vw)" : 640, maxWidth: esTel() ? "100vw" : "98vw", maxHeight: esTel() ? "94dvh" : "94vh", overflowY: "auto", boxShadow: "0 24px 70px rgba(44,42,40,.28)", color: "#2C2A28", boxSizing: "border-box" }} onClick={e => e.stopPropagation()}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, gap: 12 }}>
      <h3 style={{ margin: 0, font: "800 19px/1.2 var(--display, inherit)", letterSpacing: "-.01em" }}>{title}</h3>
      <button onClick={onClose} aria-label="Cerrar" style={{ background: "rgba(44,42,40,.05)", border: "none", width: 34, height: 34, borderRadius: "50%", fontSize: 16, cursor: "pointer", color: "#6E6862", flexShrink: 0 }}>✕</button>
    </div>
    {children}
  </div>
</div>;

const StatCard = ({ label, value, icon, color = "#BE185D" }) => <div style={{ background: "#fff", borderRadius: 14, padding: "18px 22px", border: "1px solid #E2E8F0", flex: 1, minWidth: 170 }}>
  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
    <div style={{ background: color + "15", color, width: 40, height: 40, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{icon}</div>
    <div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
      <div style={{ fontSize: 12, color: "#64748b" }}>{label}</div>
    </div>
  </div>
</div>;

// File preview widget
// `verArchivo` (opcional): delega el visor al padre. Los FileSlot del DetailView
// se REMONTAN con cada refresh del módulo (DetailView vive dentro del componente
// principal) y un visor local se cerraría solo al volver de "Abrir en pestaña".
const FileSlot = ({ label, file, canUpload, onUpload, onRemove, accent = "#2563EB", verArchivo }) => {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [visor, setVisor] = useState(null);

  // Abre un archivo, hidratandolo desde cloud si solo tiene fileId (sin dataUrl).
  // Ahora que la carga inicial NO hidrata archivos en bulk (para evitar saturar
  // Supabase), cada click "Ver/Descargar" tiene que cargar el archivo on-demand.
  const openFile = async () => {
    if (!file) return;
    let fileToOpen = file;
    if (!file.dataUrl && file.fileId) {
      console.group(`[FileSlot] Cargar archivo on-demand`);
      console.log("fileId:", file.fileId);
      console.log("name:", file.name, "| size:", file.size, "| type:", file.type);
      setOpening(true);
      const tStart = Date.now();
      try {
        const full = await store.get(`cp-file-${file.fileId}`);
        const tEnd = Date.now();
        console.log(`store.get tardo ${tEnd - tStart}ms`);
        if (!full) {
          // El archivo NO existe en la nube. Causa probable: el upload original
          // fallo (Supabase timeout, sesion expirada, etc) y solo quedo la ref
          // huerfana en cp-purchases.
          console.error("Archivo no encontrado en cp-file-" + file.fileId);
          alert(`❌ El archivo "${file.name}" no se encuentra en la nube.\n\nProbablemente el upload original fallo. Reemplazalo subiendo el archivo de nuevo desde 'Reemplazar archivo'.`);
          setOpening(false);
          console.groupEnd();
          return;
        }
        if (!full.dataUrl) {
          console.error("Cloud devolvio el archivo pero sin dataUrl:", full);
          alert(`❌ El archivo "${file.name}" esta corrupto en la nube (sin contenido).\n\nReemplazalo subiendo el archivo de nuevo desde 'Reemplazar archivo'.`);
          setOpening(false);
          console.groupEnd();
          return;
        }
        console.log("✓ Cargado OK, abriendo...");
        fileToOpen = { ...full, fileId: file.fileId };
      } catch (err) {
        console.error("Excepcion cargando archivo:", err);
        const msg = err?.message || String(err);
        if (msg.includes("Timeout")) {
          alert(`⏱ El archivo "${file.name}" tardo mas de 30 segundos en cargar.\n\nPuede ser que Supabase este lento. Reintenta en unos segundos.`);
        } else {
          alert(`Error cargando "${file.name}": ${msg}\n\nAbri la consola del navegador (Cmd+Option+I) para mas detalles.`);
        }
        setOpening(false);
        console.groupEnd();
        return;
      }
      setOpening(false);
      console.groupEnd();
    }
    if (fileToOpen.type?.startsWith("image/") || fileToOpen.type === "application/pdf") {
      // Visor DENTRO de la app (10-sep-2026). Antes: window.open() DESPUÉS del
      // await → popup bloqueado en Safari/iPad (y en Chrome si el gesto venció)
      // y el `if (w)` se tragaba el fallo: "toco Ver y no pasa nada" (Arturo).
      if (verArchivo) verArchivo(fileToOpen); else setVisor(fileToOpen);
    } else {
      // Descarga para Excel/Word/etc — el <a download> no es popup, no lo bloquean
      const a = document.createElement("a");
      a.href = fileToOpen.dataUrl;
      a.download = fileToOpen.name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    }
  };

  const onPick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    // Limite duro: 2 MB. Archivos mas grandes fallan la sincronizacion con Supabase.
    if (f.size > 2 * 1024 * 1024) {
      alert(`❌ El archivo pesa ${fmtMB(f.size)}.\n\nLimite maximo: 2 MB.\n\nPara reducir el tamaño:\n• PDFs: usar Adobe "Reducir tamaño" o https://smallpdf.com/compress-pdf\n• Imagenes: exportar como JPG de menor calidad\n• Excel: guardar como CSV si es posible\n\nArchivos mas grandes no se guardan correctamente en la nube.`);
      e.target.value = ""; return;
    }
    if (f.size > 1 * 1024 * 1024) {
      if (!confirm(`⚠️ El archivo pesa ${fmtMB(f.size)}. Mas de 1 MB puede ralentizar la app.\n\n¿Subir de todas formas?`)) {
        e.target.value = ""; return;
      }
    }
    setBusy(true);
    try {
      const fd = await readFileAsDataUrl(f);
      // AWAIT onUpload — si es async (uploads que persisten a cloud), el
      // spinner "Subiendo..." se mantiene hasta que la persistencia confirme.
      // Antes esto era fire-and-forget y el spinner se quitaba antes del save real.
      await onUpload(fd);
    } catch (err) {
      alert("Error al leer/subir el archivo: " + (err?.message || err));
    }
    setBusy(false);
    e.target.value = "";
  };

  return <div style={{ border: `1px dashed ${accent}`, borderRadius: 12, padding: 14, background: accent + "08", display: "flex", flexDirection: "column", gap: 8 }}>
    <div style={{ fontSize: 12, fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: 0.4 }}>{label}</div>
    {file ? <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <div style={{ flex: 1, minWidth: 150 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#1E293B", wordBreak: "break-all" }}>
          {file.type === "application/pdf" ? "📄" : file.type?.startsWith("image/") ? "🖼️" : "📎"} {file.name}
        </div>
        <div style={{ fontSize: 11, color: "#64748b" }}>{file.type} · {fmtMB(file.size)}</div>
      </div>
      <Btn small variant="info" onClick={openFile} disabled={opening}>{opening ? "Cargando..." : "Ver / Descargar"}</Btn>
      {canUpload && <Btn small variant="danger" onClick={() => { if (confirm("¿Eliminar este archivo?")) onRemove(); }}>Eliminar</Btn>}
    </div> : <div style={{ fontSize: 12, color: "#94A3B8" }}>Sin archivo adjunto</div>}
    {canUpload && <>
      <input ref={ref} type="file" style={{ display: "none" }} accept=".pdf,image/*,.xls,.xlsx,.doc,.docx" onChange={onPick} />
      <Btn small variant="ghost" onClick={() => ref.current?.click()} disabled={busy}>
        {busy ? "Subiendo..." : file ? "Reemplazar archivo" : "+ Subir archivo"}
      </Btn>
    </>}
    {visor && <VisorArchivo archivo={visor} onClose={() => setVisor(null)} />}
  </div>;
};

// Status badge (estado de Operaciones)
const StatusBadge = ({ status }) => {
  const s = STATUSES[status] || STATUSES.borrador;
  return <span style={{ background: s.bg, color: s.color, padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>{s.label}</span>;
};

// Treasury badge (estado paralelo que maneja Tesoreria)
const TreasuryBadge = ({ status }) => {
  if (!status) return null;
  const s = TREASURY_STATUSES[status];
  if (!s) return null;
  return <span style={{ background: s.bg, color: s.color, padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", border: `1px solid ${s.color}30` }}>{s.label}</span>;
};

// Delivery badge (estado de recepcion de materiales)
const DeliveryBadge = ({ status }) => {
  if (!status) return null;
  const s = DELIVERY_STATUSES[status];
  if (!s) return null;
  return <span style={{ background: s.bg, color: s.color, padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", border: `1px solid ${s.color}30` }}>{s.label}</span>;
};

// Deriva el treasuryStatus para registros legacy que no lo tengan
const deriveTreasury = (p) => {
  if (p.treasuryStatus) return p.treasuryStatus;
  if (p.status === "pagado" || p.status === "finalizado") return "pagada";
  if (p.status === "validado") return "pendiente";
  return null;
};

// Deriva el deliveryStatus para registros legacy que no lo tengan
const deriveDelivery = (p) => {
  if (p.deliveryStatus) return p.deliveryStatus;
  if (p.status === "pagado" || p.status === "finalizado") return "pendiente_entrega";
  return null;
};

// ── Ficha de Recibido — PDF horizontal (A4 landscape), simple, para campo ──
// EXPORTADA para que otros modulos (Logistica) puedan generar la misma ficha
// y los motoristas/recepcion la lleven al proveedor al ir a recoger.
export const generateFichaPDF = async (purchaseLight, projectObj, companyName) => {
  // Asegurar que tenemos los archivos hidratados (dataUrl). Si el caller pasa
  // un purchase light (refs por fileId, sin dataUrl), los cargamos aqui antes
  // de generar el PDF — sino los embeds salen vacios.
  // Esto permite que el caller no tenga que preocuparse de pre-hidratar.
  const needsHydration = (purchaseLight.quoteFile?.fileId && !purchaseLight.quoteFile?.dataUrl) ||
                         (purchaseLight.receiptFile?.fileId && !purchaseLight.receiptFile?.dataUrl);
  const [purchase] = needsHydration ? await restoreFiles([purchaseLight]) : [purchaseLight];

  const { jsPDF } = await safeDynamicImport(() => import("jspdf"), "jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const PW = 297, PH = 210, M = 14, CW = PW - 2 * M; // util: 269mm ancho

  const projFull = projectObj ? `${projectObj.short} — ${projectObj.name}` : (purchase.projectCode || "—");
  const fileName = `Ficha-Recibido-${purchase.projectCode}-${(purchase.provider || "").replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
  const hasQuotePDF = purchase.quoteFile?.dataUrl && purchase.quoteFile.type === "application/pdf";
  const hasQuoteImg = purchase.quoteFile?.dataUrl && purchase.quoteFile.type?.startsWith("image/");
  const hasReceiptPDF = purchase.receiptFile?.dataUrl && purchase.receiptFile.type === "application/pdf";
  const hasReceiptImg = purchase.receiptFile?.dataUrl && purchase.receiptFile.type?.startsWith("image/");

  // Estilo único de reportes (26-oct-2026, src/reporte-estilo.js): blanco,
  // carbón, UN acento naranja, tarjetas gris clarito y líneas finas.
  const T = PDF_TEMA;
  const tc = c => doc.setTextColor(...c);
  const fc = c => doc.setFillColor(...c);
  const dc = c => doc.setDrawColor(...c);
  const lw = n => doc.setLineWidth(n);
  const f  = (n, s = "normal") => { doc.setFontSize(n); doc.setFont("helvetica", s); };
  const ln = (x1, y1, x2, y2) => doc.line(x1, y1, x2, y2);
  const tx = (t, x, y, op) => doc.text(latin1(t), x, y, op);

  // Etiqueta de campo (gris pequeño)
  const lbl = (t, x, y) => { f(6.8, "bold"); tc(T.texto3); tx(String(t).toUpperCase(), x, y, { charSpace: 0.2 }); };
  // Valor relleno (bold oscuro)
  const val = (v, x, y, mw) => {
    f(9.5, "bold"); tc(T.carbon);
    const t = latin1(String(v || "—"));
    doc.text(mw ? (doc.splitTextToSize(t, mw)[0] || "") : t, x, y);
  };
  // Linea en blanco para firma
  const blk = (x, y, w) => { dc(T.carbon); lw(0.3); ln(x, y, x + w, y); };
  // Casilla de verificacion
  const cbx = (x, y) => { dc(T.texto2); lw(0.3); doc.roundedRect(x, y, 3.8, 3.8, 0.6, 0.6, "S"); };

  // ════════════════════════════════════════════════════════
  // 1. CABECERA estándar (marca GeoCore, logo de la empresa, título)
  // ════════════════════════════════════════════════════════
  const empresaKey = purchase.company === "subterra" || /subterra/i.test(companyName || "") ? "subterra" : "geotecnica";
  let y = await pdfCabecera(doc, {
    titulo: "Acta de entrega y recepción",
    subtitulo: [purchase.codigo, purchase.projectCode, companyName || "Geotecnica Soluciones"].filter(Boolean).join("  ·  "),
    empresa: empresaKey, margen: M, y: M,
  });
  // A la derecha, a la altura del título: folio a mano, ID y anexos.
  f(9, "normal"); tc(T.texto2);
  tx("Folio N°: _______________", PW - M, M + 16, { align: "right" });
  f(6.8, "normal"); tc(T.texto3);
  tx(`ID ${purchase.id}`, PW - M, M + 21.5, { align: "right" });
  if (hasQuotePDF || hasQuoteImg || hasReceiptPDF || hasReceiptImg) {
    const partes = [];
    if (hasQuotePDF || hasQuoteImg) partes.push("Cotizacion");
    if (hasReceiptPDF || hasReceiptImg) partes.push("Transferencia");
    f(7.5, "bold"); tc(T.naranjaTexto);
    tx(`${partes.join(" + ")} incluida${partes.length > 1 ? "s" : ""} en pag. 2+`, PW - M, M + 26.5, { align: "right" });
  }

  // ════════════════════════════════════════════════════════
  // 2. REFERENCIA DE LA COMPRA — pre-llenado (tarjeta gris clarito)
  // ════════════════════════════════════════════════════════
  const refY = y, refH = 35;
  fc(T.fondo); doc.roundedRect(M, y, CW, refH, 3, 3, "F");
  f(6.8, "bold"); tc(T.texto2); tx("REFERENCIA DE LA COMPRA", M + 5, y + 5.5, { charSpace: 0.3 });

  // Columna izquierda (120mm): 3 filas de datos
  const Lx = M + 5, Lw = 115, halfL = (Lw - 4) / 2;
  const r1 = y + 11, r2 = y + 20, r3 = y + 29;

  lbl("Proyecto", Lx, r1); lbl("N° Cotizacion", Lx + halfL + 4, r1);
  val(projFull, Lx, r1 + 4, halfL); val(purchase.quoteNumber || "—", Lx + halfL + 4, r1 + 4, halfL);

  lbl("Proveedor", Lx, r2); lbl("Aprobado por Operaciones", Lx + halfL + 4, r2);
  val(purchase.provider || "—", Lx, r2 + 4, halfL); val(purchase.opsResponsible || "—", Lx + halfL + 4, r2 + 4, halfL);

  lbl("Metodo de pago", Lx, r3); lbl("Fecha de pago", Lx + halfL + 4, r3);
  val(purchase.paymentMethod || "—", Lx, r3 + 4, halfL); val(fmt(purchase.paymentDate), Lx + halfL + 4, r3 + 4, halfL);

  // Divisor vertical fino
  dc(T.lineaFuerte); lw(0.2); ln(M + 121, refY + 7, M + 121, refY + refH - 4);

  // Columna derecha: Descripcion + Monto
  const Rx = M + 126, Rw = CW - 126 - 4;
  lbl("Descripcion de materiales / servicio", Rx, r1);
  f(9.5, "bold"); tc(T.carbon);
  doc.text(doc.splitTextToSize(latin1(purchase.description || "—"), Rw).slice(0, 2), Rx, r1 + 4);

  lbl("Monto total pagado", Rx, r3);
  f(15, "bold"); tc(T.verde); tx(fmtL(purchase.amount), Rx, r3 + 5.5);

  y = refY + refH + 4.5;

  // ════════════════════════════════════════════════════════
  // 3. AVISO AL MOTORISTA — la ficha es UNA sola pagina (acta completa):
  //    referencia de la compra + detalle a cotejar + firmas. Pedido del
  //    usuario 23-jul-2026: sin paginas repetidas ni filas de relleno.
  //    (Texto plano: la helvetica de jsPDF no soporta emojis.)
  // ════════════════════════════════════════════════════════
  const avisoTxt = "Motorista: cotejar UNA POR UNA las cantidades entregadas contra el detalle de abajo ANTES de solicitar la firma. El Ingeniero/Residente firma que recibe EXACTAMENTE lo descrito en la cotizacion pagada con esta solicitud.";
  const avisoLns = doc.splitTextToSize(latin1(avisoTxt), CW - 6);
  fc(T.naranja); doc.roundedRect(M, y - 2.6, 1, avisoLns.length * 3.6 + 1.2, 0.5, 0.5, "F");
  f(7.8, "normal"); tc(T.texto2); doc.text(avisoLns, M + 4, y);
  let ay = y + avisoLns.length * 3.6 + 3;

  // ── Tabla de cantidades ──
  const xN = M, xCant = M + 8, xDesc = M + 30, xOk = M + 195, xObs = M + 221;
  const wDesc = xOk - xDesc - 4, wObs = PW - M - xObs;
  const rowH = 8;
  const firmasTop = PH - M - 52;
  const tableBottom = firmasTop - 4;

  // Header de la tabla — solo se dibuja cuando hay items estructurados
  // (sin items, el detalle va en un recuadro y el header sobraria).
  const drawTableHeader = () => {
    f(6.8, "bold"); tc(T.texto3);
    const o = { charSpace: 0.2 };
    tx("#", xN + 2, ay + 4.6, o);
    tx("CANT.", xCant + 2, ay + 4.6, o);
    tx("DESCRIPCION DEL MATERIAL / SERVICIO", xDesc, ay + 4.6, o);
    tx("ENTREGADO", xOk, ay + 4.6, o);
    tx("OBSERVACION", xObs, ay + 4.6, o);
    dc(T.lineaFuerte); lw(0.3); ln(M, ay + 7, PW - M, ay + 7);
    ay += 7;
  };

  const drawRow = (num, cant, descTxt) => {
    if (ay + rowH > tableBottom) return false;
    dc(T.linea); lw(0.2); ln(M, ay + rowH, PW - M, ay + rowH);
    f(8.5, "normal"); tc(T.texto3);
    tx(String(num), xN + 2, ay + 5.3);
    tc(T.carbon);
    if (cant) { f(9, "bold"); tx(String(cant).slice(0, 12), xCant + 2, ay + 5.3); }
    else blk(xCant + 2, ay + 5.5, 16);
    f(8.5, "normal"); tc(T.carbon);
    if (descTxt) doc.text(doc.splitTextToSize(latin1(descTxt), wDesc)[0] || "", xDesc, ay + 5.3);
    else { dc(T.lineaFuerte); lw(0.25); ln(xDesc, ay + 5.5, xDesc + wDesc - 4, ay + 5.5); }
    cbx(xOk + 7, ay + 2);
    dc(T.lineaFuerte); lw(0.25); ln(xObs, ay + 5.5, xObs + wObs - 4, ay + 5.5);
    ay += rowH;
    return true;
  };

  const itemsArr = Array.isArray(purchase.items)
    ? purchase.items.filter(it => it && ((it.description || it.desc || it.name || "").trim() || it.qty || it.cantidad))
    : [];
  let rowNum = 1;
  if (itemsArr.length > 0) {
    drawTableHeader();
    let dibujados = 0;
    for (const it of itemsArr) {
      const qty = it.qty ?? it.cantidad ?? it.cant ?? "";
      const unit = it.unit ?? it.unidad ?? "";
      const cant = [qty, unit].filter(Boolean).join(" ");
      const desc = it.description || it.desc || it.name || "";
      if (!drawRow(rowNum, cant, desc)) break;
      rowNum++; dibujados++;
    }
    if (dibujados < itemsArr.length) {
      f(7.5, "normal"); tc(T.texto3);
      tx(`(+${itemsArr.length - dibujados} item(s) mas — cotejar contra la cotizacion anexa)`, M + 2, ay + 4);
      ay += 6;
    }
  } else {
    // Sin items estructurados: el detalle pagado va en un recuadro amplio —
    // eso es lo que el motorista coteja y el ingeniero firma. Sin filas de
    // relleno (se sentian repetitivas).
    f(6.8, "bold"); tc(T.texto3); tx("DETALLE SEGUN COTIZACION PAGADA (COTEJAR CONTRA ESTO)", M, ay + 4, { charSpace: 0.2 });
    ay += 6;
    // Clamp por espacio: la descripcion nunca se come el recuadro de
    // observaciones (~20mm reservados) ni desborda sobre las firmas.
    const maxLines = Math.max(2, Math.floor((tableBottom - ay - 24 - 4) / 4.5));
    const descLines = doc.splitTextToSize(latin1(purchase.description || "—"), CW - 8).slice(0, Math.min(10, maxLines));
    const descBoxH = 4 + descLines.length * 4.5;
    fc(T.fondo); doc.roundedRect(M, ay, CW, descBoxH, 2.5, 2.5, "F");
    f(9, "bold"); tc(T.carbon); doc.text(descLines, M + 4, ay + 5);
    ay += descBoxH + 3;
  }

  // ── Observaciones de la entrega (faltantes / parciales / diferencias) ──
  // Espacio para anotar a mano, p.ej. "fui por 20 varillas y el proveedor
  // solo tenia 10" — llena el espacio libre hasta las firmas.
  if (tableBottom - ay > 10) {
    f(6.8, "bold"); tc(T.texto3);
    tx("OBSERVACIONES DE LA ENTREGA (FALTANTES, ENTREGAS PARCIALES, DIFERENCIAS)", M, ay + 4, { charSpace: 0.2 });
    ay += 6;
    const obsH = tableBottom - ay;
    dc(T.lineaFuerte); lw(0.25); doc.roundedRect(M, ay, CW, obsH, 2.5, 2.5, "S");
    dc(T.linea); lw(0.2);
    for (let ly = ay + 8; ly < ay + obsH - 2; ly += 8) ln(M + 4, ly, PW - M - 4, ly);
    ay += obsH;
  }

  // ── Firmas grandes ──
  const sigW2 = (CW - 10) / 2;
  const cajaFirma = (x, titulo, campos, nota) => {
    fc(T.fondo); doc.roundedRect(x, firmasTop, sigW2, 48, 3, 3, "F");
    fc(T.naranja); doc.roundedRect(x + sigW2 / 2 - 6, firmasTop + 2.6, 12, 0.8, 0.4, 0.4, "F");
    f(9.5, "bold"); tc(T.carbon); tx(titulo, x + sigW2 / 2, firmasTop + 8.5, { align: "center" });
    let sl = firmasTop + 15;
    lbl(campos[0], x + 5, sl); blk(x + 5, sl + 4.5, sigW2 - 10); sl += 10;
    const half = (sigW2 - 14) / 2;
    lbl(campos[1], x + 5, sl); blk(x + 5, sl + 4.5, half);
    lbl(campos[2], x + 5 + half + 6, sl); blk(x + 5 + half + 6, sl + 4.5, half); sl += 10;
    lbl("Firma", x + 5, sl); blk(x + 5, sl + 4.5, sigW2 - 10); sl += 9;
    f(6.5, "normal"); tc(T.texto3);
    tx(nota, x + 5, sl + 2.5, { maxWidth: sigW2 - 10 });
  };
  // Ingeniero / Residente RECIBE
  cajaFirma(M, "INGENIERO / RESIDENTE — RECIBE", ["Nombre completo", "Cargo", "DNI"],
    "Al firmar certifico que RECIBI las cantidades exactas arriba detalladas, completas y en buen estado.");
  // Motorista ENTREGA
  cajaFirma(M + sigW2 + 10, "MOTORISTA — ENTREGA", ["Nombre completo", "Placa vehiculo", "Fecha / Hora"],
    "Confirmo que coteje y ENTREGUE las cantidades exactas al Ingeniero/Residente indicado.");

  // ════════════════════════════════════════════════════════
  // PAG. 2+: Adjuntos en orden — Cotizacion + Transferencia de pago
  // ════════════════════════════════════════════════════════
  // Lista ordenada de anexos a incluir. Cada item tiene titulo, subtitulo y archivo.
  const anexos = [];
  if (purchase.quoteFile?.dataUrl) {
    anexos.push({
      titulo: "COTIZACION DE REFERENCIA",
      subtitulo: `${purchase.provider || "—"} · N° ${purchase.quoteNumber || "—"} · ${projFull}`,
      file: purchase.quoteFile,
    });
  }
  if (purchase.receiptFile?.dataUrl) {
    anexos.push({
      titulo: "COMPROBANTE DE TRANSFERENCIA / PAGO",
      subtitulo: `${purchase.provider || "—"} · ${fmtL(purchase.amount)} · ${fmt(purchase.paymentDate)} · ${purchase.paymentMethod || "—"}`,
      file: purchase.receiptFile,
    });
  }

  // Si no hay nada que adjuntar, guardar y salir
  if (anexos.length === 0) {
    pdfPie(doc, { margen: M });
    doc.save(fileName);
    return;
  }

  // Agregar imagenes (JPG/PNG) como paginas nuevas con jsPDF — antes del merge PDF
  const imgAnexos = anexos.filter(a => a.file.type?.startsWith("image/"));
  const pdfAnexos = anexos.filter(a => a.file.type === "application/pdf");

  imgAnexos.forEach(({ titulo, subtitulo, file }) => {
    doc.addPage();
    f(11, "bold"); tc(T.carbon); tx(titulo, PW / 2, 14, { align: "center" });
    f(8.5, "normal"); tc(T.texto2); tx(subtitulo, PW / 2, 20, { align: "center" });
    dc(T.lineaFuerte); lw(0.25); ln(M, 23, PW - M, 23);
    try {
      doc.addImage(file.dataUrl, file.type.includes("png") ? "PNG" : "JPEG", M, 26, CW, PH - 40);
    } catch {
      f(10, "normal"); tc(T.texto3); tx("(imagen no incrustable)", PW / 2, PH / 2, { align: "center" });
    }
  });
  // Pie estándar en las páginas hechas con jsPDF (acta + imágenes anexas);
  // los PDFs anexos se pegan después tal cual, sin tocarlos.
  pdfPie(doc, { margen: M });

  // Si no hay PDFs que mergear → guardar directo
  if (pdfAnexos.length === 0) {
    doc.save(fileName);
    return;
  }

  // Hay PDFs externos → mergear con pdf-lib
  const fichaBytes = doc.output("arraybuffer");
  const { PDFDocument } = await safeDynamicImport(() => import("pdf-lib"), "pdf-lib");
  const pdfOut = await PDFDocument.load(fichaBytes);

  for (const { titulo, file } of pdfAnexos) {
    try {
      // dataUrl → Uint8Array
      const base64 = file.dataUrl.split(",")[1];
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

      const pdfIn = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const indices = pdfIn.getPageIndices();
      const pages = await pdfOut.copyPages(pdfIn, indices);
      pages.forEach(p => pdfOut.addPage(p));
    } catch (e) {
      console.warn(`pdf-lib: no se pudo incrustar "${titulo}" —`, e);
    }
  }

  const merged = await pdfOut.save();
  const blob = new Blob([merged], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// ── ProjectFormImpl: nivel de modulo para estabilidad de identidad ──
// IMPORTANTE: vive aqui (fuera de PurchasesModule) para que React no lo desmonte
// en cada render del padre. Recibe sus dependencias como props.
function ProjectFormImpl({ project, onSaved, allProjects, upsertProjectMeta, renameProjectAlias, setModal }) {
  const [f, setF] = useState(project || { short: "", name: "", code: "" });
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const isEdit = !!project;
  const aliasCambio = isEdit && f.short !== project.short;
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ background: "#EFF6FF", border: "1px solid #93C5FD", borderRadius: 10, padding: 12, fontSize: 12, color: "#1E40AF" }}>
      💡 El <b>codigo contable</b> es opcional. Podes dejarlo vacio ahora y agregarlo luego cuando lo tengas.
    </div>
    {aliasCambio && <div style={{ background: "#F3E9DC", border: "1px solid #DCC9B0", borderRadius: 10, padding: 12, fontSize: 12, color: "#92400E" }}>
      ⚠️ Vas a cambiar el alias de <b>"{project.short}"</b> a <b>"{f.short}"</b>. Al guardar, todas las solicitudes existentes que usaban el alias viejo se van a actualizar automaticamente al nuevo. Vas a tener que confirmar.
    </div>}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
      <Input label="Alias / Identificador corto *" value={f.short} onChange={e => u("short", e.target.value.toUpperCase())} placeholder="Ej: ICON" />
      <Input label="Codigo contable (opcional)" value={f.code} onChange={e => u("code", e.target.value)} placeholder="Ej: HF-12-4-17-2026" />
      <div style={{ gridColumn: "1/-1" }}>
        <Input label="Nombre completo del proyecto *" value={f.name} onChange={e => u("name", e.target.value)} placeholder="Ej: Cimentacion Torre ICON" />
      </div>
    </div>
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
      <Btn variant="ghost" onClick={() => setModal(null)}>Cancelar</Btn>
      <Btn variant="success" onClick={async () => {
        const cleanShort = (f.short || "").trim().toUpperCase();
        const cleanName = (f.name || "").trim();
        if (!cleanShort || !cleanName) return alert("Alias y nombre son obligatorios");
        if (!isEdit) {
          // CREAR nuevo proyecto
          if (allProjects.some(p => p.short === cleanShort)) return alert("Ya existe un proyecto con ese alias. Usa otro.");
          const ok = await upsertProjectMeta(cleanShort, { short: cleanShort, name: cleanName, code: f.code });
          if (!ok) {
            // La sync a la nube fallo tras reintentos. NO cerramos el modal para
            // que el usuario pueda reintentar sin re-tipear. El proyecto quedo en
            // este navegador pero avisamos que podria perderse.
            alert(`⚠️ El proyecto "${cleanShort}" se guardo en este navegador pero NO se pudo sincronizar a la nube.\n\nRevisa tu conexion a internet y volve a tocar "Crear proyecto". Si cerras sesion o abris en otro dispositivo antes de sincronizar, se puede perder.`);
            return;
          }
          if (onSaved) onSaved(cleanShort);
          setModal(null);
          alert(`Proyecto "${cleanShort}" creado y sincronizado. Ya podes usarlo al crear solicitudes.`);
          return;
        }
        // EDITAR existente
        if (cleanShort !== project.short) {
          // Renombre con cascade
          const ok = await renameProjectAlias(project.short, cleanShort, { name: cleanName, code: f.code });
          if (ok) {
            if (onSaved) onSaved(cleanShort);
            setModal(null);
          }
        } else {
          // Solo cambios de nombre/codigo
          const ok = await upsertProjectMeta(cleanShort, { short: cleanShort, name: cleanName, code: f.code });
          if (!ok) {
            alert("⚠️ Los cambios se ven en pantalla pero NO se sincronizaron a la nube. Revisa tu conexion y volve a guardar.");
            return;
          }
          if (onSaved) onSaved(cleanShort);
          setModal(null);
          alert("Proyecto actualizado");
        }
      }}>{isEdit ? (aliasCambio ? "Renombrar y actualizar solicitudes" : "Guardar cambios") : "Crear proyecto"}</Btn>
    </div>
  </div>;
}

// ── PurchaseFormImpl: nivel de modulo ──
// Mismo razonamiento que ProjectFormImpl: vive aqui para que React mantenga la
// identidad del componente estable entre renders del padre. Recibe deps por props.
// ── CorreccionFormImpl (18-sep-2026, pedido de Gerson) ───────────────────
// Corregir el PROYECTO o la PARTIDA de una compra YA PAGADA. Solo Gerson
// (admin) y Christian (costos) — "por si acaso Arturo se equivoca".
//
// ⚠ A propósito NO se reusa PurchaseFormImpl: sus dos botones fuerzan
// `status: "borrador"` / `"validado"` y resetean `treasuryStatus`, así que
// editar con él una compra pagada le borraría a Carolina el pago, la fecha y
// el comprobante. Este form hace un PARCHE de tres campos y no toca nada más.
function CorreccionFormImpl({ purchase, setModal, allProjects, presupuestos, tasa, calcDisponible, updatePurchase, addAudit, userName, moduloPartida = "compras" }) {
  const [projectCode, setProjectCode] = useState(purchase.projectCode || "");
  const [partidaId, setPartidaId] = useState(purchase.partidaId || "");
  // Ítems del presupuesto (25-sep-2026): la corrección reparte la compra entre
  // varias partidas igual que el form de solicitud.
  const [lineas, setLineas] = useState(() => lineasIniciales(purchase));
  const [motivo, setMotivo] = useState("");
  const [justif, setJustif] = useState(purchase.sobregiroJustificacion || "");
  const [saving, setSaving] = useState(false);

  const pres = (presupuestos || []).find(x => x.projectCode === projectCode && x.estado !== "cerrado");
  const partidaSel = pres ? (pres.partidas || []).find(x => x.id === partidaId) : null;
  const opciones = pres ? opcionesPartidas(pres, moduloPartida) : [];
  const opcionesSel = (() => {
    const enOps = opciones.some(g => (g.options || []).some(o => o.value === partidaId));
    return !enOps && partidaSel ? [...opciones, { group: "Actual", options: [{ value: partidaSel.id, label: partidaSel.nombre || "(sin nombre)" }] }] : opciones;
  })();
  const sinElegibles = !!pres && opciones.length === 0 && !partidaSel;
  const tasaN = num(tasa) || TASA_DEFAULT;
  const disp = partidaSel && calcDisponible ? calcDisponible(projectCode, partidaId, purchase.id) : null;
  const montoUSD = hnlToUsd(num(purchase.amount), tasaN);
  const sobregiro = disp && montoUSD > disp.disponibleUSD ? montoUSD - disp.disponibleUSD : 0;

  // GeoMachinery (12-oct-2026): UNA partida; las líneas escritas a mano se
  // conservan y solo cambian de partida.
  const esMaqCorr = moduloPartida === "maquinas";
  const modoItems = !esMaqCorr && !!pres && !sinElegibles;
  const evL = modoItems ? evaluarLineas({ pres, lineas, montoTotal: purchase.amount, tasa: tasaN, disponibleDe: (pid) => calcDisponible ? calcDisponible(projectCode, pid, purchase.id) : null }) : null;
  const firmaLineas = (ls) => JSON.stringify((ls || []).filter(l => l.partidaId && num(l.monto) > 0).map(l => [l.partidaId, num(l.monto), num(l.cantidad)]));
  const cambioProyecto = projectCode !== (purchase.projectCode || "");
  const cambioPartida = modoItems ? firmaLineas(lineas) !== firmaLineas(lineasIniciales(purchase)) : (partidaId || "") !== (purchase.partidaId || "");
  const conPartidaMaq = esMaqCorr && !!pres && !sinElegibles;
  const hayCambio = cambioProyecto || cambioPartida;

  const nombrePartida = (id, presu) => {
    const pp = presu ? (presu.partidas || []).find(x => x.id === id) : null;
    return pp ? (pp.nombre || "(sin nombre)") : (id ? "(partida de otro presupuesto)" : "Por clasificar");
  };
  const presOriginal = (presupuestos || []).find(x => x.projectCode === purchase.projectCode);

  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ background: C_AMARILLO.bg, border: `1px solid ${C_AMARILLO.color}55`, borderRadius: 12, padding: "12px 15px", fontSize: 12.5, color: C_AMARILLO.color, lineHeight: 1.55 }}>
      Esta compra <b>ya está pagada</b>. Acá solo se corrige a qué <b>proyecto</b> y <b>partida</b> se le carga el gasto —
      el pago, la fecha, el comprobante y el estado quedan intactos. Queda registrado en la bitácora.
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
      <div><div style={{ fontSize: 11, color: "#64748b", fontWeight: 700 }}>Proveedor</div><div style={{ fontWeight: 700 }}>{purchase.provider}</div></div>
      <div><div style={{ fontSize: 11, color: "#64748b", fontWeight: 700 }}>Monto</div><div style={{ fontWeight: 800, color: "#059669" }}>{fmtL(purchase.amount)}</div></div>
    </div>

    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={LABEL_CP}>Proyecto</label>
      <select value={projectCode} onChange={e => { const v = e.target.value; setProjectCode(v); if (v !== purchase.projectCode) { setPartidaId(""); setLineas([]); } else { setPartidaId(purchase.partidaId || ""); setLineas(lineasIniciales(purchase)); } }}
        style={CTRL_CP}>
        <option value="">—</option>
        {(allProjects || []).filter(p => admiteSolicitudes(p.short) || p.short === purchase.projectCode).map(p => <option key={p.short} value={p.short}>{p.short} — {p.name}</option>)}
      </select>
    </div>

    {pres && sinElegibles && <div style={{ fontSize: 12, color: "#6E6862", fontStyle: "italic" }}>
      El presupuesto no tiene partida para compras — quedará por clasificar en GeoCost
    </div>}
    {modoItems && <div style={{ display: "flex", flexDirection: "column", gap: 8, background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 12, padding: 14 }}>
      <LineasPresupuesto modulo={moduloPartida} pres={pres} lineas={lineas} onChange={setLineas} montoTotal={purchase.amount} tasa={tasaN}
        disponibleDe={(pid) => calcDisponible ? calcDisponible(projectCode, pid, purchase.id) : null} isMobile={typeof window !== "undefined" && window.innerWidth < 640} />
      {evL.sobregiroUSD > 0 && <div style={{ background: C_ULTRA.bg, border: `1px solid ${C_ULTRA.borde}`, borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C_ULTRA.color }}>Sobrepasa el presupuesto en {fmtUSD(evL.sobregiroUSD)}</div>
        <Textarea label="Justificación del sobregiro *" value={justif} onChange={e => setJustif(e.target.value)} placeholder="Por qué se carga igual" />
      </div>}
    </div>}
    {!pres && projectCode && <div style={{ fontSize: 12, color: "#6E6862", fontStyle: "italic" }}>
      Ese proyecto no tiene presupuesto en GeoCost — la compra no lleva partida.
    </div>}
    {conPartidaMaq && <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <Select label="Partida del presupuesto *" options={opcionesSel} value={partidaId || ""} onChange={e => setPartidaId(e.target.value)} emptyLabel="— Elegí la partida —" />
      {sobregiro > 0 && <Textarea label={`Sobrepasa la partida en ${fmtUSD(sobregiro)} — justificación *`} value={justif} onChange={e => setJustif(e.target.value)} placeholder="Por qué se carga igual" />}
    </div>}

    <Textarea label="Motivo de la corrección *" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej: la compra era para Villa San Miguel, no para Plantel" />

    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, borderTop: "1px solid #E2E8F0", paddingTop: 14 }}>
      <Btn variant="ghost" onClick={() => setModal(null)} disabled={saving}>Cancelar</Btn>
      <Btn variant="success" disabled={saving || !hayCambio} onClick={async () => {
        if (!projectCode) return alert("Elegí el proyecto.");
        if (modoItems) { const e = errorLineas(evL, { justificacion: justif, montoTotal: purchase.amount }); if (e) return alert(e + "."); }
        if (conPartidaMaq && !partidaSel) return alert("Elegí la partida del presupuesto.");
        if (conPartidaMaq && sobregiro > 0 && String(justif || "").trim().length < 5) return alert("Sobrepasa la partida: escribí la justificación.");
        if (String(motivo || "").trim().length < 5) return alert("Escribí el motivo de la corrección (mínimo 5 caracteres).");
        setSaving(true);
        try {
          const antesProy = purchase.projectCode || "—";
          const antesPart = nombrePartida(purchase.partidaId, presOriginal);
          const pidMaq = conPartidaMaq ? partidaId : "";
          const lineasG = modoItems ? lineasParaGuardar(pres, lineas)
            : esMaqCorr ? (purchase.lineas || []).map(l => ({ ...l, partidaId: pidMaq || null, categoria: partidaSel?.categoria || "" }))
            : [];
          const ahoraPart = esMaqCorr ? (pidMaq ? nombrePartida(pidMaq, pres) : "Por clasificar")
            : !modoItems ? "Por clasificar"
            : lineasG.length > 1 ? `${lineasG.length} ítems (${lineasG.map(l => l.nombre).join(", ")})` : nombrePartida(evL.principal, pres);
          // PARCHE: se copia la compra tal cual y solo se pisan los campos de
          // costo (proyecto, ítems/partida, sobregiro). La descripción NO se
          // toca: la compra ya se pagó y su ficha ya circuló con ese texto.
          const rec = {
            ...purchase,
            projectCode,
            lineas: lineasG,
            partidaId: modoItems ? evL.principal : pidMaq,
            sobregiroJustificacion: modoItems && evL.sobregiroUSD > 0 ? String(justif || "").trim() : (pidMaq && sobregiro > 0 ? String(justif || "").trim() : ""),
          };
          // Mismo tipo de audit que usa GeoCost al reclasificar: así `sP` lo
          // RESCATA si otra pestaña guarda encima con una foto vieja.
          const saved = addAudit(rec, "partida_reclasificada",
            `Corrección post-pago por ${userName || "—"}: ${antesProy} → ${projectCode} · ${antesPart} → ${ahoraPart}. Motivo: ${String(motivo).trim()}`);
          const ok = await updatePurchase(saved);
          if (ok !== false) setModal(null);
        } finally { setSaving(false); }
      }}>{saving ? "Guardando…" : "Guardar corrección"}</Btn>
    </div>
  </div>;
}

// ── CxpAddModal: nivel de módulo (si se define adentro se remonta en cada
// render y pierde lo tildado). Programar pagos: se eligen solicitudes, se les
// pone la fecha y —cuando la solicitud es PLAN DE PAGOS— cuánto se abona.
//
// `candidatas` viene con `yaProgramado` y `resta` ya calculados por el módulo:
// una solicitud a plan de pagos sigue apareciendo mientras le falte por
// programar, así el 2º y 3er abono se agregan desde el mismo lugar.
function CxpAddModal({ candidatas, ccColor, onClose, onAdd }) {
  const [sel, setSel] = useState({});       // { [purchaseId]: montoTexto }
  const [q, setQ] = useState("");
  const [fecha, setFecha] = useState("");
  const [soloCredito, setSoloCredito] = useState(false);
  const [saving, setSaving] = useState(false);
  const txt = q.trim().toLowerCase();
  const lista = (candidatas || [])
    .filter(p => !soloCredito || p.condicionPago === "credito")
    .filter(p => !txt
      || String(p.codigo || "").toLowerCase().includes(txt)
      || String(p.provider || "").toLowerCase().includes(txt)
      || String(p.projectCode || "").toLowerCase().includes(txt)
      || String(p.description || "").toLowerCase().includes(txt));
  // Las de crédito primero (son las que hay que calendarizar sí o sí) y dentro
  // de cada grupo, la que más lleva esperando.
  const ordenadas = lista.slice().sort((a, b) =>
    (b.condicionPago === "credito") - (a.condicionPago === "credito")
    || String(a.createdAt || "").localeCompare(String(b.createdAt || "")));

  const esPlan = (p) => p.condicionPago === "credito" && p.tipoCredito === "plan";
  const toggle = (p) => setSel(s => {
    if (p.id in s) { const { [p.id]: _, ...resto } = s; return resto; }
    // Al tildarla se propone lo que falta; en plan de pagos se puede cambiar.
    return { ...s, [p.id]: String(p.resta ?? p.amount ?? "") };
  });
  const setMonto = (id, v) => setSel(s => ({ ...s, [id]: v }));

  const ids = Object.keys(sel);
  const totalSel = ids.reduce((s, id) => s + (Number(sel[id]) || 0), 0);
  const nCredito = (candidatas || []).filter(p => p.condicionPago === "credito").length;
  // Ningún abono puede pasarse de lo que falta ni ser 0.
  const invalidas = ordenadas.filter(p => (p.id in sel) && (!(Number(sel[p.id]) > 0) || Number(sel[p.id]) > (p.resta ?? p.amount ?? 0) + 0.005));

  return <Modal title="Programar pagos" onClose={saving ? () => {} : onClose} wide>
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 9, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: "#475569", display: "block", marginBottom: 4 }}>Fecha en que hay que pagar *</label>
          <input type="date" value={fecha} onChange={e => setFecha(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", padding: "9px 13px", border: `1px solid ${fecha ? "rgba(232,118,45,.45)" : "var(--hairline, #CBD5E1)"}`, borderRadius: 10, fontSize: 13.5, fontFamily: "inherit", outline: "none", background: "var(--surface, #F8FAFC)", colorScheme: "light" }} />
        </div>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar código, proveedor, proyecto…"
          style={{ flex: "1 1 220px", minWidth: 0, padding: "9px 13px", border: "1px solid var(--hairline, #CBD5E1)", borderRadius: 10, fontSize: 13.5, fontFamily: "inherit", outline: "none", background: "var(--surface, #F8FAFC)" }} />
      </div>
      {nCredito > 0 && <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--text-2, #475569)", cursor: "pointer" }}>
        <input type="checkbox" checked={soloCredito} onChange={e => setSoloCredito(e.target.checked)} style={{ accentColor: ORANGE_DARK, cursor: "pointer" }} />
        Ver solo las de crédito ({nCredito})
      </label>}

      <div style={{ maxHeight: "46vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
        {ordenadas.length === 0 && <div style={{ padding: 30, textAlign: "center", color: "var(--text-3, #94A3B8)", fontSize: 13 }}>
          {(candidatas || []).length === 0 ? "No hay solicitudes pendientes de programar." : "Nada coincide con el filtro."}
        </div>}
        {ordenadas.map(p => {
          const activo = p.id in sel;
          const plan = esPlan(p);
          const malMonto = activo && (!(Number(sel[p.id]) > 0) || Number(sel[p.id]) > (p.resta ?? p.amount ?? 0) + 0.005);
          return <div key={p.id} style={{
            display: "grid", gridTemplateColumns: "22px minmax(0,1fr) auto", alignItems: "center", gap: 12,
            padding: "10px 13px", borderRadius: 12,
            border: `1px solid ${malMonto ? "rgba(192,57,43,.45)" : activo ? "rgba(232,118,45,.45)" : "var(--hairline, #E2E8F0)"}`,
            background: malMonto ? C_ROJO.bg : activo ? "rgba(232,118,45,.08)" : "var(--surface, #fff)",
          }}>
            <input type="checkbox" checked={activo} onChange={() => toggle(p)} aria-label={`Programar ${p.codigo || p.provider}`}
              style={{ width: 16, height: 16, accentColor: ORANGE_DARK, cursor: "pointer" }} />
            <div style={{ minWidth: 0, cursor: "pointer" }} onClick={() => toggle(p)}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3, #6E6862)" }}>{p.codigo || "—"}</span>
                <Badge color={ccColor}>{p.projectCode}</Badge>
                {p.condicionPago === "credito" && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_AZUL.color, background: C_AZUL.bg }}>
                  {plan ? "Plan de pagos" : "Crédito"}
                </span>}
              </div>
              <div style={{ font: "700 13px/1.3 var(--sans)", color: "var(--text, #2C2A28)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.provider}</div>
              <div style={{ fontSize: 11.5, color: "var(--text-3, #6E6862)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.description}</div>
              {p.yaProgramado > 0 && <div style={{ fontSize: 10.5, color: C_AZUL.color, fontWeight: 700, marginTop: 3 }}>
                Ya programado {fmtL(p.yaProgramado)} de {fmtL(p.amount)} — falta {fmtL(p.resta)}
              </div>}
            </div>
            <div style={{ textAlign: "right", whiteSpace: "nowrap", minWidth: 128 }}>
              {activo && plan ? <>
                <label style={{ fontSize: 9.5, fontWeight: 800, color: "var(--text-3, #6E6862)", textTransform: "uppercase", letterSpacing: ".04em", display: "block", marginBottom: 3 }}>Abono</label>
                <input type="number" step="0.01" min="0" value={sel[p.id]} onChange={e => setMonto(p.id, e.target.value)}
                  aria-label={`Monto a abonar de ${p.codigo || p.provider}`}
                  style={{ width: 120, boxSizing: "border-box", padding: "6px 9px", textAlign: "right", border: `1px solid ${malMonto ? "rgba(192,57,43,.45)" : "var(--hairline, #CBD5E1)"}`, borderRadius: 9, fontSize: 13, fontWeight: 700, fontFamily: "inherit", outline: "none", background: "#fff" }} />
                <div style={{ fontSize: 9.5, color: malMonto ? C_ROJO.color : "var(--text-3, #6E6862)", marginTop: 3 }}>
                  {malMonto ? `máximo ${fmtL(p.resta)}` : `de ${fmtL(p.resta)}`}
                </div>
              </> : <>
                <div style={{ font: "800 14px/1.2 var(--display)", color: "var(--text, #2C2A28)" }}>{fmtL(p.resta ?? p.amount)}</div>
                {plan && <div style={{ fontSize: 9.5, color: "var(--text-3, #6E6862)", marginTop: 3 }}>tildala para abonar</div>}
              </>}
            </div>
          </div>;
        })}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", borderTop: "1px solid var(--hairline, #E2E8F0)", paddingTop: 12 }}>
        <span style={{ fontSize: 12.5, color: invalidas.length ? C_ROJO.color : "var(--text-3, #6E6862)" }}>
          {invalidas.length ? "Revisá los montos marcados en rojo"
            : ids.length ? <>{ids.length} pago{ids.length === 1 ? "" : "s"} · <b style={{ color: "var(--text, #2C2A28)" }}>{fmtL(totalSel)}</b>{fecha ? <> · el <b>{fmtCorta(fecha)}</b></> : ""}</>
              : "Ninguna seleccionada"}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Btn>
          <Btn variant="primary" disabled={!ids.length || !fecha || !!invalidas.length || saving}
            title={!fecha ? "Elegí primero la fecha de pago" : ""}
            onClick={async () => { setSaving(true); try { await onAdd(ids.map(id => ({ purchaseId: id, monto: Number(sel[id]) || 0 })), fecha); } finally { setSaving(false); } }}>
            {saving ? "Programando…" : `Programar ${ids.length || ""}`.trim()}
          </Btn>
        </div>
      </div>
    </div>
  </Modal>;
}

// ── PrioridadAddModal: nivel de módulo (mismo motivo que los otros forms —
// definido adentro se remontaría en cada render y perdería lo tildado).
// Elegir qué solicitudes entran a la cola de pago de Tesorería.
function PrioridadAddModal({ candidatas, ccColor, onClose, onAdd }) {
  const [sel, setSel] = useState([]);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const txt = q.trim().toLowerCase();
  const lista = (candidatas || []).filter(p => !txt
    || String(p.codigo || "").toLowerCase().includes(txt)
    || String(p.provider || "").toLowerCase().includes(txt)
    || String(p.projectCode || "").toLowerCase().includes(txt)
    || String(p.description || "").toLowerCase().includes(txt));
  // Las que más esperan, primero: es el orden en que uno las va a priorizar.
  const ordenadas = lista.slice().sort((a, b) => String(a.validatedAt || a.createdAt || "").localeCompare(String(b.validatedAt || b.createdAt || "")));
  const toggle = (id) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  const totalSel = (candidatas || []).filter(p => sel.includes(p.id)).reduce((s, p) => s + (Number(p.amount) || 0), 0);

  return <Modal title="Agregar a la cola de pago" onClose={saving ? () => {} : onClose} wide>
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por código, proveedor, proyecto…" autoFocus
        style={{ padding: "9px 13px", border: "1px solid var(--hairline, #CBD5E1)", borderRadius: 10, fontSize: 13.5, fontFamily: "inherit", outline: "none", background: "var(--surface, #F8FAFC)" }} />
      <div style={{ maxHeight: "52vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
        {ordenadas.length === 0 && <div style={{ padding: 30, textAlign: "center", color: "var(--text-3, #94A3B8)", fontSize: 13 }}>
          {(candidatas || []).length === 0 ? "No hay solicitudes pendientes de pago fuera de la cola." : "Nada coincide con la búsqueda."}
        </div>}
        {ordenadas.map(p => {
          const activo = sel.includes(p.id);
          const venc = estaVencida(p);
          const dias = diasEsperandoPago(p);
          return <label key={p.id} style={{
            display: "grid", gridTemplateColumns: "22px minmax(0,1fr) auto", alignItems: "center", gap: 12,
            padding: "10px 13px", borderRadius: 12, cursor: "pointer",
            border: `1px solid ${activo ? "rgba(232,118,45,.45)" : venc ? C_ROJO.borde : "var(--hairline, #E2E8F0)"}`,
            background: activo ? "rgba(232,118,45,.08)" : venc ? C_ROJO.bg : "var(--surface, #fff)",
          }}>
            <input type="checkbox" checked={activo} onChange={() => toggle(p.id)} style={{ width: 16, height: 16, accentColor: ORANGE_DARK, cursor: "pointer" }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3, #6E6862)" }}>{p.codigo || "—"}</span>
                <Badge color={ccColor}>{p.projectCode}</Badge>
                {venc && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_ROJO.color, background: C_ROJO.bg }}>Vencida</span>}
              </div>
              <div style={{ font: "700 13px/1.3 var(--sans)", color: "var(--text, #2C2A28)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.provider}</div>
              <div style={{ fontSize: 11.5, color: "var(--text-3, #6E6862)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.description}</div>
            </div>
            <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
              <div style={{ font: "800 14px/1.2 var(--display)", color: "var(--text, #2C2A28)" }}>{fmtL(p.amount)}</div>
              <div style={{ fontSize: 10.5, marginTop: 2, color: venc ? C_ROJO.color : "var(--text-3, #6E6862)", fontWeight: venc ? 800 : 500 }}>{dias != null ? `${dias} días` : "—"}</div>
            </div>
          </label>;
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", borderTop: "1px solid var(--hairline, #E2E8F0)", paddingTop: 12 }}>
        <span style={{ fontSize: 12.5, color: "var(--text-3, #6E6862)" }}>
          {sel.length ? <>{sel.length} seleccionada{sel.length === 1 ? "" : "s"} · <b style={{ color: "var(--text, #2C2A28)" }}>{fmtL(totalSel)}</b></> : "Ninguna seleccionada"}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Btn>
          <Btn variant="primary" disabled={!sel.length || saving} onClick={async () => { setSaving(true); try { await onAdd(sel); } finally { setSaving(false); } }}>
            {saving ? "Agregando…" : `Agregar ${sel.length || ""}`.trim()}
          </Btn>
        </div>
      </div>
    </div>
  </Modal>;
}

function PurchaseFormImpl({ purchase, co, userName, setModal, getProject, allProjects, purchases, providers, addAudit, saveOrAlert, upsertProvider, presupuestos, tasa, calcDisponible, encolarPago, prefijo = PREFIJO_CODIGO, moduloPartida = "compras", machines = null, soloBorrador = false }) {
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState(purchase || {
    company: co, projectCode: "", provider: "", description: "",
    amount: "", quoteNumber: "", opsResponsible: userName || "",
    cierreResponsable: "", detalleMateriales: "",
    // Condición de pago (21-sep-2026): "contado" | "credito". Las de crédito
    // las calendariza Christian en "Cuentas por pagar"; `tipoCredito` dice si
    // es un solo pago o un plan de abonos (ahí se programa cada uno).
    condicionPago: "contado", tipoCredito: "unico",
    // Tipo de compra (23-sep-2026): "material" | "servicio". Los servicios de
    // proveedor (colado de concreto, topografía, rentas…) los gestionan Gerson
    // o Christian directo: al pagarse se saltan "Por coordinar" y caen en
    // "Por cerrar contable" sin pasar por Ana ni Logística.
    tipoCompra: "material",
    // GeoCost (9-sep-2026): de qué partida del presupuesto baja la compra.
    // Solo se exige si el proyecto tiene presupuesto en cc-presupuestos.
    partidaId: "", sobregiroJustificacion: "",
    opsNotes: "", bacAccount: "", providerBank: "", providerAccountType: "", providerAccountHolder: "", providerRTN: "", quoteFile: null, receiptFile: null,
    // Ficha de proveedor NUEVO (20-ago-2026): si el proveedor no existe en la
    // base, se puede completar su ficha acá mismo y queda guardado en
    // cp-providers — que es COMPARTIDA por GeoShopping y GeoMachinery.
    provNuevo: false, provTelefono: "", provContacto: "", provEmail: "", provNotas: "",
    status: "borrador", createdAt: new Date().toISOString(), audit: [],
    paymentMethod: "Transferencia BAC", paymentReference: "", paymentDate: "", treasuryNotes: "",
  });
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const linkedProject = getProject(f.projectCode);
  // Destino del pago: si nadie lo eligió, crédito → Cuentas por pagar; si no, normal.
  const destinoForm = f.destinoPago || ((f.condicionPago || "contado") === "credito" ? "cxp" : "normal");
  // PAGO PARCIAL (11-nov-2026): lo que se pide AHORA de la cuenta completa.
  // Devuelve el mensaje de error o los campos a guardar. Al aprobar queda
  // firmado (quién y cuándo) y entra al historial `solicitudesPago`.
  const camposParcial = (aprobar) => {
    if (tieneAbonos(f)) return {};                                   // ya tiene abonos: el pedido vive en el detalle
    if (!f.pagoSolicitado) return { pagosParciales: false, pagoSolicitado: null, solicitudesPago: [] };
    const monto = r2(num(f.pagoSolicitado.monto));
    if (!(monto > 0)) return { error: "Poné cuánto se pide pagar ahora (o elegí «El monto completo»)." };
    if (num(f.amount) > 0 && monto > num(f.amount) + 1) return { error: "Lo que se pide ahora no puede ser mayor al monto total de la cuenta." };
    const sol = { id: f.pagoSolicitado.id || uid(), monto, nota: String(f.pagoSolicitado.nota || "").trim(), fechaRequerida: f.fechaPagoRequerida || "",
      ...(aprobar ? { por: userName || "", at: new Date().toISOString() } : {}) };
    return { pagosParciales: true, pagoSolicitado: sol, solicitudesPago: aprobar ? [sol] : [] };
  };

  // ── GeoCost: partida + sobregiro (9-sep-2026) ──
  // Solo aplica si el proyecto elegido tiene presupuesto ACTIVO; si no, el
  // form es idéntico al de siempre. `partidaSel` exige que la partida exista
  // en ese presupuesto (un id viejo de otro proyecto no cuenta como elegida).
  const presConPartidas = (presupuestos || []).find(p => p.projectCode === f.projectCode && p.estado !== "cerrado");
  const partidaSel = presConPartidas ? (presConPartidas.partidas || []).find(x => x.id === f.partidaId) : null;
  // Partidas ELEGIBLES para compras: módulo "compras" + "libre". Si el
  // presupuesto no trae ninguna (ej. uno armado solo con MO + movilización) la
  // partida NO se exige y la compra cae a "Por clasificar" en GeoCost — antes el
  // form quedaba bloqueado con un Select vacío (revisión adversarial, #5).
  // Si la compra ya trae una partida de otro módulo (reclasificada desde
  // GeoCost), se conserva como grupo "Actual" para no perderla al editar ni
  // dejar el select controlado en blanco (#18) — espejo de GeoMachinery.
  const opcionesCC = presConPartidas ? opcionesPartidas(presConPartidas, moduloPartida) : [];
  const opcionesSelectCC = (() => {
    const enOps = opcionesCC.some(g => (g.options || []).some(o => o.value === f.partidaId));
    return !enOps && partidaSel ? [...opcionesCC, { group: "Actual", options: [{ value: partidaSel.id, label: partidaSel.nombre || "(sin nombre)" }] }] : opcionesCC;
  })();
  const sinElegiblesCC = !!presConPartidas && opcionesCC.length === 0 && !partidaSel;
  const tasaCC = TASA_FIJA || num(tasa) || TASA_DEFAULT;
  // Al editar, la propia compra se excluye del usado (si no se contaría dos veces).
  const dispCC = partidaSel && calcDisponible ? calcDisponible(f.projectCode, f.partidaId, purchase?.id) : null;
  const montoUSD = hnlToUsd(num(f.amount), tasaCC);
  const sobregiroCC = dispCC && num(f.amount) > 0 && montoUSD > dispCC.disponibleUSD ? montoUSD - dispCC.disponibleUSD : 0;
  // ── ÍTEMS DEL PRESUPUESTO (25-sep-2026) ──
  // Con presupuesto activo, "qué se compra" ya no es texto libre: se eligen los
  // ítems de la receta del PM (cada uno a su partida). El texto libre queda
  // como "detalle adicional" opcional. Ver src/lineas-presupuesto.jsx.
  // GeoMachinery NO usa los ítems de la receta: una partida + líneas a mano.
  const esMaqForm = prefijo === "MAQ";
  const modoItems = !esMaqForm && !!presConPartidas && !sinElegiblesCC;
  // Líneas A MANO: GeoMachinery siempre, y GeoShopping cuando el proyecto NO
  // tiene receta (3-nov-2026, Gerson: "en las solicitudes directas no deja
  // agregar ítem por ítem, lo pone en un solo párrafo"). Antes era un
  // textarea libre; ahora cantidad · unidad · qué es · monto, y el total suma.
  const lineasLibres = !modoItems;
  const lineasForm = Array.isArray(f.lineas) ? f.lineas : lineasIniciales(f);
  // ── Líneas MANUALES (GeoMachinery, 12-oct-2026; GeoShopping sin receta, 3-nov) ──
  const lineasM = lineasLibres ? (Array.isArray(f.lineas) ? f.lineas : []) : [];
  // ISV (12-oct-2026, Gerson: "a todas las compras automáticamente se les debe
  // sumar el 15%"): los montos de las líneas van SIN ISV y el total = suma ×
  // 1.15. Se puede desmarcar (exentas). Las solicitudes viejas no lo traen.
  const factorIsv = (p) => lineasLibres && (p.sumarIsv ?? !purchase) ? FACTOR_IMP : 1;
  const sumarIsv = factorIsv(f) > 1;
  // RETENCIÓN DE ISR 10 % (2-dic-2026, Yaquelin: "en el caso de la retención de
  // ISR no se descuenta automáticamente"): solo El Salvador, sobre el SUBTOTAL
  // (sin IVA). El monto total (lo que se paga) = subtotal + IVA − retención.
  const RET_ISR = 0.10;
  const retencionIsr = esSV && !!f.retencionIsr;
  const totalDe = (p, suma) => r2(suma * factorIsv(p) - (esSV && p.retencionIsr ? suma * RET_ISR : 0));
  const [leyendo, setLeyendo] = useState(false);
  const [lectura, setLectura] = useState(null);
  const conContenido = (l) => String(l.nombre || "").trim() || num(l.monto) > 0 || num(l.cantidad) > 0;
  const lineasMValidas = lineasM.filter(conContenido);
  const sumaM = r2(lineasMValidas.reduce((a, l) => a + num(l.monto), 0));
  // Cambiar las líneas arrastra el monto total MIENTRAS nadie lo haya tocado a
  // mano (si el total era la suma, sigue siendo la suma). Si Fernando escribió
  // otro total (ISV o flete al final), se respeta y la diferencia se reparte.
  const setLineasM = (ls) => setF(p => {
    const viejo = totalDe(p, r2((Array.isArray(p.lineas) ? p.lineas : []).filter(conContenido).reduce((a, l) => a + num(l.monto), 0)));
    const nuevo = totalDe(p, r2(ls.filter(conContenido).reduce((a, l) => a + num(l.monto), 0)));
    const seguia = !p.amount || Math.abs(num(p.amount) - viejo) < 0.005;
    return { ...p, lineas: ls, amount: seguia && nuevo > 0 ? String(nuevo) : p.amount };
  });
  const toggleIsv = (v) => setF(p => {
    const suma = r2((Array.isArray(p.lineas) ? p.lineas : []).filter(conContenido).reduce((a, l) => a + num(l.monto), 0));
    const seguia = !p.amount || Math.abs(num(p.amount) - totalDe(p, suma)) < 0.005;
    return { ...p, sumarIsv: v, amount: seguia && suma > 0 ? String(totalDe({ ...p, sumarIsv: v }, suma)) : p.amount };
  });
  const toggleRetIsr = (v) => setF(p => {
    const suma = r2((Array.isArray(p.lineas) ? p.lineas : []).filter(conContenido).reduce((a, l) => a + num(l.monto), 0));
    const seguia = !p.amount || Math.abs(num(p.amount) - totalDe(p, suma)) < 0.005;
    return { ...p, retencionIsr: v, amount: seguia && suma > 0 ? String(totalDe({ ...p, retencionIsr: v }, suma)) : p.amount };
  });
  // ── LEER LA COTIZACIÓN (PDF con texto) → líneas, N°, proveedor, total ──
  const esPdf = (fd) => !!fd && /pdf/i.test(`${fd.type || ""} ${fd.name || ""}`);
  // Lo que se llena igual en los tres casos: el PDF, el N° y el proveedor
  // (con su cuenta y RTN) — solo si están vacíos, nunca se pisa lo escrito.
  const comunesLectura = (p, r, pv, fd) => {
    const nx = { ...p, quoteFile: fd };
    if (r.numero && !String(p.quoteNumber || "").trim()) nx.quoteNumber = r.numero;
    if (pv && !String(p.provider || "").trim()) {
      nx.provider = pv.name;
      const bac = (pv.bankAccounts || []).find(b => /bac/i.test(b.bank || "")) || (pv.bankAccounts || [])[0];
      if (bac) { nx.bacAccount = bac.number || ""; nx.providerBank = bac.bank || ""; nx.providerAccountType = bac.type || ""; nx.providerAccountHolder = bac.holder || ""; }
      if (pv.rtn) nx.providerRTN = pv.rtn;
    }
    if (!nx.providerRTN && r.rtn) nx.providerRTN = r.rtn;
    return nx;
  };
  // Tres casos (12-oct-2026):
  //   · GeoMachinery → líneas a mano + ISV 15 % (el primero que se hizo);
  //   · GeoShopping con receta → cada renglón se BUSCA en el presupuesto
  //     (lineasPresupuestoDesdeLectura); lo que no aparece queda sin ítem;
  //   · GeoShopping sin receta → se llena "Qué se está comprando".
  const leerCotizacion = async (fd) => {
    if (!esPdf(fd) || !fd.dataUrl) { alert("Solo se pueden leer cotizaciones en PDF. Las fotos se escriben a mano."); return; }
    setLeyendo(true); setLectura(null);
    try {
      const filas = await leerPdf(fd.dataUrl, (fn) => safeDynamicImport(fn, "lector de PDF"));
      const r = parsearCotizacion(filas, { providers: providers || [] });
      if (!r.items.length) { setLectura({ error: filas.length < 3 ? "Este PDF no trae texto (es una foto o un escaneo): escribí las líneas a mano." : "No reconocí las líneas de esta cotización: escribilas a mano." }); return; }
      const pv = r.proveedor ? (providers || []).find(x => x.id === r.proveedor.id) || r.proveedor : null;
      const base = { n: r.items.length, numero: r.numero, proveedor: pv?.name || "", proveedorOtro: pv && String(f.provider || "").trim() && pv.name !== f.provider ? pv.name : "",
        isvEnLinea: r.items.some(it => it.isvEnLinea), descuento: r.items.some(it => it.descuento) };
      if (lineasLibres) {
        if (lineasMValidas.length && !confirm(`Ya hay ${lineasMValidas.length} línea(s) escritas.\n\n¿Reemplazarlas con las ${r.items.length} que leí de la cotización?`)) return;
        const ls = r.items.map(it => ({ id: uid(), cantidad: String(it.cantidad), unidad: it.unidad, nombre: it.nombre, monto: String(it.monto), pu: num(it.cantidad) > 0 ? String(Math.round(it.monto / num(it.cantidad) * 10000) / 10000) : "" }));
        const suma = r2(r.items.reduce((a, it) => a + it.monto, 0));
        setF(p => ({ ...comunesLectura(p, r, pv, fd), lineas: ls, sumarIsv: true, amount: String(r2(suma * FACTOR_IMP)) }));
        const calc = r2(suma * FACTOR_IMP);
        setLectura({ ...base, modo: "maq", suma, calc, total: r.total, cuadra: r.total != null ? Math.abs(r.total - calc) <= 1 : null, sinIsvEnCot: r.total != null && Math.abs(r.total - suma) <= 1 });
        return;
      }
      const aj = ajusteAlTotal(r);
      if (modoItems) {
        const ya = lineasForm.filter(l => l.partidaId || num(l.monto) > 0);
        if (ya.length && !confirm(`Ya hay ${ya.length} ítem(s) cargados.\n\n¿Reemplazarlos con los ${r.items.length} renglones que leí de la cotización?`)) return;
        const res = lineasPresupuestoDesdeLectura(r, presConPartidas, { modulo: moduloPartida, memoria: memoriaDeCompras((purchases || []).filter(x => x.id !== purchase?.id)) });
        setF(p => ({ ...comunesLectura(p, r, pv, fd), lineas: res.lineas, amount: String(aj.total) }));
        setLectura({ ...base, modo: "items", ajuste: aj, m: res.nEmparejadas, sinPareja: res.sinPareja, solucion: res.solucion, recordados: res.lineas.filter(l => l.leido?.recordado).length });
        return;
      }
      if (String(f.description || "").trim() && !confirm("¿Reemplazar lo que dice \"Qué se está comprando\" con lo que leí de la cotización?")) return;
      const desc = r.items.map(it => `${Number(it.cantidad).toLocaleString("es-HN")} ${it.unidad} × ${it.nombre}`).join("\n");
      setF(p => ({ ...comunesLectura(p, r, pv, fd), description: desc, amount: String(aj.total) }));
      setLectura({ ...base, modo: "texto", ajuste: aj });
    } catch (e) {
      console.warn("[leer cotización]", e);
      if (!e?.isStaleChunk) setLectura({ error: "No pude abrir el PDF: " + (e?.message || e) });
    } finally { setLeyendo(false); }
  };
  // La caja "Leer la cotización" y el aviso de lo que se leyó (los usan
  // GeoMachinery, GeoShopping con receta y GeoShopping sin receta). Son JSX
  // en variables (no componentes) para no remontarse con cada tecla.
  const cajaLeer = <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", border: `1px dashed ${ORANGE}`, background: "rgba(232,118,45,.05)", borderRadius: 12, padding: "10px 12px" }}>
    <div style={{ flex: 1, minWidth: 220, fontSize: 12.5, color: "#475569" }}><b style={{ color: "#0f172a" }}>Leer la cotización</b> · {lineasLibres ? "subí el PDF y lleno las líneas, el N° y el proveedor." : modoItems ? "subí el PDF y busco cada renglón en el presupuesto; también lleno el monto, el N° y el proveedor." : "subí el PDF y lleno qué se compra, el monto, el N° y el proveedor."} Vos solo revisás.</div>
    <label style={{ display: "inline-flex", alignItems: "center", padding: "8px 14px", borderRadius: 999, background: ORANGE_DARK, color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: leyendo ? "wait" : "pointer", opacity: leyendo ? .7 : 1 }}>
      {leyendo ? "Leyendo…" : "Subir PDF y leer"}
      <input type="file" accept="application/pdf,.pdf" style={{ display: "none" }} disabled={leyendo} onChange={async e => {
        const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
        if (file.size > 2 * 1024 * 1024) { alert(`El PDF pesa ${fmtMB(file.size)} (límite 2 MB). Comprimilo antes de subir.`); return; }
        try { const fd = await readFileAsDataUrl(file); await leerCotizacion(fd); } catch (err) { alert("No pude leer el archivo: " + (err?.message || err)); }
      }} />
    </label>
    {esPdf(f.quoteFile) && f.quoteFile.dataUrl && !leyendo && <button type="button" onClick={() => leerCotizacion(f.quoteFile)} style={{ background: "none", border: "none", color: ORANGE_DARK, fontSize: 12, fontWeight: 800, cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}>Leer la que ya está adjunta</button>}
  </div>;
  const textoAjuste = (aj) => aj.modo === "isv" ? <>Monto total con {IMPUESTO.nombre} <b>{fmtL(aj.total)}</b> ✓ cuadra con la cotización</>
    : aj.modo === "exenta" ? <>La cotización no cobra {IMPUESTO.nombre} · monto total <b>{fmtL(aj.total)}</b></>
    : aj.modo === "proporcional" ? <>Monto total <b>{fmtL(aj.total)}</b> tal cual la cotización (trae descuento o ítems exentos)</>
    : aj.modo === "no_cuadra" ? <><b>La cotización dice {fmtL(aj.total)}, pero los renglones suman {fmtL(aj.suma)} + {IMPUESTO.nombre} = {fmtL(aj.calculado)}: revisá si falta alguno</b></>
    : <>No encontré el total: lo calculé con el 15 % (<b>{fmtL(aj.total)}</b>)</>;
  const avisoLectura = lectura && (lectura.error
    ? <div style={{ fontSize: 12.5, color: C_AMARILLO.color, background: C_AMARILLO.bg, borderRadius: 10, padding: "9px 12px", fontWeight: 600 }}>{lectura.error}</div>
    : (() => {
      const maq = lectura.modo === "maq";
      // En vivo: cuántos renglones leídos ya tienen ítem (se pone verde al resolverlos)
      const leidas = lectura.modo === "items" ? lineasForm.filter(l => l.leido) : [];
      const conItem = leidas.filter(l => l.partidaId).length, sinItem = leidas.length - conItem;
      const bien = maq ? lectura.cuadra !== false : ["isv", "exenta", "proporcional"].includes(lectura.ajuste?.modo) && !sinItem;
      return <div style={{ fontSize: 12.5, color: bien ? C_VERDE.color : C_AMARILLO.color, background: bien ? C_VERDE.bg : C_AMARILLO.bg, borderRadius: 10, padding: "9px 12px", lineHeight: 1.55 }}>
        <b>Leí {lectura.n} {maq ? (lectura.n === 1 ? "línea" : "líneas") : (lectura.n === 1 ? "renglón" : "renglones")}</b>{lectura.proveedor ? <> de <b>{lectura.proveedor}</b></> : ""}{lectura.numero ? <> · cotización <b>{lectura.numero}</b></> : ""}.
        {maq && <>
          {" "}Suma {fmtL(lectura.suma)} + {IMP_TXT} = <b>{fmtL(lectura.calc)}</b>
          {lectura.total != null && (lectura.cuadra ? <> · la cotización dice {fmtL(lectura.total)} ✓ cuadra</> : lectura.sinIsvEnCot ? <> · la cotización dice {fmtL(lectura.total)} (no le cobra {IMPUESTO.nombre}: si es exenta, desmarcá "Sumar {IMPUESTO.nombre}")</> : <> · <b>la cotización dice {fmtL(lectura.total)}: revisá las líneas</b></>)}
        </>}
        {lectura.modo === "items" && <> {sinItem ? <>Encontré <b>{conItem} de {leidas.length}</b></> : <>Los <b>{leidas.length}</b> tienen su ítem</>} en el presupuesto{lectura.recordados ? <> ({lectura.recordados} por compras anteriores)</> : ""}.{lectura.solucion && <> Solución{" "}
          <select value={lectura.solucion} onChange={e => { const sl = e.target.value; setF(p => ({ ...p, lineas: cambiarSolucionLineas(Array.isArray(p.lineas) ? p.lineas : [], presConPartidas, sl, { modulo: moduloPartida }) })); setLectura(l => ({ ...l, solucion: sl })); }}
            style={{ padding: "3px 6px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12.5, fontWeight: 700, fontFamily: "inherit", background: "#fff" }}>
            {[...new Set((presConPartidas?.partidas || []).map(x => String(x.solucion || "").trim()).filter(Boolean))].map(x => <option key={x} value={x}>{x}</option>)}
          </select>{" "}(si es otra, cambiala y muevo los ítems).</>}{sinItem > 0 && <> <b>{sinItem} no {sinItem === 1 ? "lo encontré" : "los encontré"}</b>: {sinItem === 1 ? "quedó" : "quedaron"} en amarillo sin ítem — elegí de qué ítem del presupuesto sale la plata (y "Es otro material" si hace falta) o quitalo.</>}</>}
        {!maq && <> {textoAjuste(lectura.ajuste || {})}</>}
        {lectura.isvEnLinea && <> · los precios venían con {IMPUESTO.nombre} incluido, los dejé sin {IMPUESTO.nombre}</>}
        {lectura.descuento && <> · traía descuento por línea, ya está aplicado</>}
        {lectura.proveedorOtro && <> · ojo: la cotización parece de <b>{lectura.proveedorOtro}</b></>}
        <div style={{ fontSize: 11.5, opacity: .85, marginTop: 2 }}>{maq ? "Revisá cada línea y corregí lo que haga falta antes de aprobar." : lectura.modo === "items" ? "Revisá que cada ítem sea el correcto: debajo de cada uno dice qué traía la cotización." : "Revisá el texto y el monto antes de aprobar."}</div>
      </div>;
    })());
  // PRECIO UNITARIO (3-nov-2026, Gerson: "pongo 22 unidades, me pide el
  // precio unitario y el sistema calcula el total"): cada línea lleva `pu`
  // y su `monto` (total de la línea) = cantidad × P.U. Las líneas viejas sin
  // `pu` lo derivan de monto ÷ cantidad para mostrarlo.
  const puDe = (l) => (l.pu !== undefined && l.pu !== "") ? l.pu
    : (num(l.cantidad) > 0 && num(l.monto) > 0 ? String(Math.round(num(l.monto) / num(l.cantidad) * 10000) / 10000) : "");
  const uLineaM = (id, k, v) => setLineasM(lineasM.map(l => {
    if (l.id !== id) return l;
    const nx = { ...l, [k]: v };
    if (k === "cantidad" || k === "pu") {
      const pu = k === "pu" ? v : puDe(l);
      nx.pu = pu;
      nx.monto = num(nx.cantidad) > 0 && num(pu) > 0 ? String(r2(num(nx.cantidad) * num(pu))) : "";
    }
    return nx;
  }));
  const errorLineasM = (aprobar) => {
    if (!lineasLibres) return null;
    // Las solicitudes VIEJAS de texto libre se pueden seguir aprobando sin
    // líneas (su texto quedó en "Detalle adicional"); las nuevas, no.
    const exigir = aprobar && (!purchase || (purchase.lineas || []).length > 0);
    if (exigir && !lineasMValidas.length) return "Escribí al menos una línea de la cotización (qué es, cantidad y monto)";
    for (const l of lineasMValidas) {
      if (!String(l.nombre || "").trim()) return "Hay una línea sin descripción";
      if (!(num(l.cantidad) > 0)) return `"${String(l.nombre).trim()}": falta la cantidad`;
      if (!(num(l.monto) > 0)) return `"${String(l.nombre).trim()}": falta el precio unitario`;
    }
    return null;
  };
  // La partida de siempre ("Costos de operación") se elige sola: la única que
  // haya; si hay varias, la de módulo máquinas; si no, la que se llame así.
  const unicaPartidaMaq = (() => {
    if (!esMaqForm || !presConPartidas) return "";
    const ids = opcionesCC.flatMap(g => (g.options || []).map(o => o.value));
    if (ids.length === 1) return ids[0];
    const pts = (presConPartidas.partidas || []).filter(x => ids.includes(x.id));
    const deMaq = pts.filter(x => x.modulo === "maquinas");
    if (deMaq.length === 1) return deMaq[0].id;
    const deOper = pts.filter(x => /costos? de operaci/i.test(x.nombre || ""));
    return deOper.length === 1 ? deOper[0].id : "";
  })();
  useEffect(() => { if (unicaPartidaMaq && !f.partidaId) setF(p => ({ ...p, partidaId: unicaPartidaMaq })); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unicaPartidaMaq]);
  const dispDe = (pid) => calcDisponible ? calcDisponible(f.projectCode, pid, purchase?.id) : null;
  // Al editar una solicitud VIEJA (texto libre) su descripción original pasa a
  // "detalle adicional" — si no, al guardar se perdía lo que se había escrito.
  const extraForm = f.detalleExtra !== undefined ? f.detalleExtra
    : (Array.isArray(purchase?.lineas) && purchase.lineas.length ? "" : (purchase?.description || ""));
  const evL = modoItems ? evaluarLineas({ pres: presConPartidas, lineas: lineasForm, montoTotal: f.amount, tasa: tasaCC, disponibleDe: dispDe }) : null;
  // Validación compartida por "Guardar borrador" y "Aprobar": null = OK.
  const errorPartidaCC = (aprobar = false) => {
    if (modoItems) return errorLineas(evL, { justificacion: f.sobregiroJustificacion, montoTotal: f.amount });
    { const eM = errorLineasM(aprobar); if (eM) return eM; }
    if (!presConPartidas || sinElegiblesCC) return null;
    if (!partidaSel) return "Elegí la partida del presupuesto de la que baja esta compra";
    if (sobregiroCC > 0 && String(f.sobregiroJustificacion || "").trim().length < 5) return "Sobrepasa la partida: escribí la justificación del sobregiro (mínimo 5 caracteres)";
    return null;
  };
  // Campos GeoCost que van en el `rec` de AMBOS botones. La justificación
  // vive en `f` y el Textarea solo se muestra con sobregiro: si el monto se
  // corrige y ya no sobrepasa (o el proyecto cambia a uno sin presupuesto), el
  // texto viejo NO debe viajar con la compra (#20). Sin partida elegible se
  // guarda "" para que GeoCost la muestre en "Por clasificar" (#5).
  const camposCC = () => {
    if (lineasLibres) {
      const pid = presConPartidas && !sinElegiblesCC ? (f.partidaId || "") : "";
      const pt = pid ? (presConPartidas.partidas || []).find(x => x.id === pid) : null;
      const lineas = lineasMValidas.map(l => ({
        id: l.id || uid(), partidaId: pid || null, categoria: pt?.categoria || "", ...(pt?.solucion ? { solucion: pt.solucion } : {}),
        nombre: String(l.nombre || "").trim(), unidad: String(l.unidad || "").trim(), cantidad: num(l.cantidad), pu: num(puDe(l)) || null, monto: r2(num(l.monto)), manual: true,
      }));
      const extra = String(extraForm || "").trim();
      const desc = [lineas.map(textoLineaManual).join("\n"), extra].filter(Boolean).join("\n");
      return {
        lineas, partidaId: pid,
        sobregiroJustificacion: pid && sobregiroCC > 0 ? String(f.sobregiroJustificacion || "").trim() : "",
        description: desc || f.description || "",
        detalleExtra: extra,
        ...(esMaqForm ? { categoriaMaq: categoriaMaqDe(f) } : {}),
        sumarIsv,
        ...(esSV ? { retencionIsr, retencionIsrMonto: retencionIsr ? r2(sumaM * RET_ISR) : 0 } : {}),
      };
    }
    if (modoItems) {
      const lineas = lineasParaGuardar(presConPartidas, lineasForm);
      const extra = String(extraForm || "").trim();
      return {
        lineas,
        partidaId: evL.principal,
        sobregiroJustificacion: evL.sobregiroUSD > 0 ? String(f.sobregiroJustificacion || "").trim() : "",
        // La descripción se ARMA con los ítems (+ el detalle opcional): la
        // leen la tabla, la ficha de entrega, los despachos y los reportes.
        description: [descripcionDeLineas(lineas), extra].filter(Boolean).join("\n"),
        detalleExtra: extra,
      };
    }
    // Sin presupuesto (o cambió a un proyecto sin él): fuera los ítems.
    return {
      lineas: [],
      partidaId: sinElegiblesCC ? "" : (f.partidaId || ""),
      sobregiroJustificacion: presConPartidas && sobregiroCC > 0 ? String(f.sobregiroJustificacion || "").trim() : "",
    };
  };

  // Registra el proveedor de la solicitud en cp-providers (base COMPARTIDA por
  // los dos módulos). Si ya existe, solo completa los huecos — nunca pisa lo
  // que alguien ya cargó a mano. Best effort: si falla, la solicitud igual se
  // guarda (el auto-import de la próxima carga lo recupera).
  const registrarProveedorSiNuevo = async (rec) => {
    try {
      if (!upsertProvider) return;
      const nombre = String(rec.provider || "").trim();
      if (!nombre) return;
      const existente = (providers || []).find(pv => String(pv.name || "").trim().toLowerCase() === nombre.toLowerCase());
      const cuenta = { bank: rec.providerBank || "", type: rec.providerAccountType || "", number: rec.bacAccount || "", holder: rec.providerAccountHolder || nombre };
      const tieneCuenta = !!(cuenta.bank || cuenta.number || cuenta.type);
      if (existente) {
        // Completar solo lo que falte (RTN, cuenta, teléfono, contacto).
        const parche = {};
        if (!existente.rtn && rec.providerRTN) parche.rtn = rec.providerRTN;
        if (tieneCuenta && !(existente.bankAccounts || []).some(b => (b.number || "") === cuenta.number && cuenta.number)) {
          parche.bankAccounts = [...(existente.bankAccounts || []), cuenta];
        }
        if (rec.provNuevo) {
          if (!existente.contactName && rec.provContacto) parche.contactName = rec.provContacto;
          if (!existente.contactEmail && rec.provEmail) parche.contactEmail = rec.provEmail;
          if (rec.provTelefono && !(existente.phones || []).includes(rec.provTelefono)) parche.phones = [...(existente.phones || []).filter(Boolean), rec.provTelefono];
        }
        if (Object.keys(parche).length) await upsertProvider({ ...existente, ...parche, autoImported: false });
        return;
      }
      await upsertProvider({
        id: uid(), name: nombre,
        rtn: rec.providerRTN || "",
        phones: rec.provTelefono ? [rec.provTelefono] : [],
        bankAccounts: tieneCuenta ? [cuenta] : [],
        contactName: rec.provContacto || "",
        contactEmail: rec.provEmail || "",
        notes: rec.provNotas || (rec.provNuevo ? "" : "Creado desde una solicitud de compra — completar datos."),
        autoImported: !rec.provNuevo,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      });
    } catch (e) { console.warn("No se pudo registrar el proveedor:", e?.message || e); }
  };


  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {/* minmax(0,1fr): con "1fr" los nombres largos de proyecto (UTH SPS…) estiraban
        la columna y el form se salía del modal por la derecha (12-oct-2026). */}
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 14 }}>
      <Select label="Empresa" options={Object.entries(COMPANIES).map(([value, c]) => ({ value, label: c.name }))} value={f.company} onChange={e => u("company", e.target.value)} />
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: "#475569", display: "flex", justifyContent: "space-between" }}>
          <span>Proyecto</span>
          <button type="button" onClick={() => setModal({ t: "new-project", returnTo: purchase ? { t: "edit", d: purchase } : { t: "new" } })} style={{ background: "none", border: "none", color: "#BE185D", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>+ Nuevo proyecto</button>
        </label>
        <select style={CTRL_CP} value={f.projectCode} onChange={e => {
          // Cambiar de proyecto suelta la partida (es de OTRO presupuesto).
          const v = e.target.value;
          setF(p => p.projectCode === v ? p : ({ ...p, projectCode: v, partidaId: "", lineas: [] }));
        }}>
          <option value="">—</option>
          {allProjects.filter(p => admiteSolicitudes(p.short) || p.short === purchase?.projectCode).map(p => <option key={p.short} value={p.short}>{p.short} — {p.name}{p.isCustom ? " (nuevo)" : ""}{p.code ? "" : " · sin codigo"}</option>)}
        </select>
      </div>
      {/* GeoCost (9-sep-2026): partida del presupuesto — SOLO si el proyecto
          tiene presupuesto activo. Disponible en vivo; si la compra (en USD a
          la tasa vigente) lo sobrepasa, no bloquea pero exige justificación. */}
      {presConPartidas && sinElegiblesCC && <div style={{ gridColumn: "1/-1", fontSize: 12, color: "#6E6862", fontStyle: "italic" }}>
        El presupuesto no tiene partida para compras — quedará por clasificar en GeoCost
      </div>}
      {/* Con presupuesto: los ítems van más abajo, después del monto total
          (el reparto se calcula contra ese total). */}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: "#475569", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>Proveedor</span>
          {(providers || []).length > 0 && <span style={{ fontSize: 10, color: "#94A3B8", fontStyle: "italic" }}>{(providers || []).length} conocidos</span>}
        </label>
        <input
          list="providers-datalist"
          style={CTRL_CP}
          value={f.provider}
          onChange={e => u("provider", e.target.value)}
          onBlur={e => {
            // Auto-fill al terminar de escribir/elegir. Se dispara tanto cuando
            // el user tipea a mano como cuando elige del datalist. onChange no
            // siempre captura el valor final del datalist en Safari/Firefox.
            const newName = (e.target.value || "").trim();
            if (!newName) return;
            const match = (providers || []).find(p => (p.name || "").trim().toLowerCase() === newName.toLowerCase());
            if (!match) {
              console.log("[Autofill proveedor] Sin match para:", newName, "— providers cargados:", (providers || []).length);
              return;
            }
            console.log("[Autofill proveedor] Match:", match.name, "| cuentas:", match.bankAccounts?.length || 0, "| RTN:", match.rtn || "—");
            // PISAMOS SIEMPRE (sin los guards de "if empty") — asi cambiar de proveedor
            // reemplaza los datos del anterior. El usuario puede editar despues si
            // necesita ajustar.
            const bac = (match.bankAccounts || []).find(b => /bac/i.test(b.bank || "")) || (match.bankAccounts || [])[0];
            if (bac) {
              if (bac.number) u("bacAccount", bac.number);
              if (bac.bank) u("providerBank", bac.bank);
              if (bac.type) u("providerAccountType", bac.type);
              if (bac.holder) u("providerAccountHolder", bac.holder);
            }
            if (match.rtn) u("providerRTN", match.rtn);
          }}
          placeholder="Escribe o elige de la lista"
        />
        <datalist id="providers-datalist">
          {(providers || []).map(p => <option key={p.id} value={p.name} />)}
        </datalist>
      </div>
      <Input label="N° de Cotizacion" value={f.quoteNumber} onChange={e => u("quoteNumber", e.target.value)} placeholder="Ej: COT-2026-0123" />
      {/* GeoMachinery: la máquina o compresor al que va el repuesto (alimenta
          "Gasto por máquina" y la pestaña Costos). */}
      {machines && <div style={{ gridColumn: "1/-1" }}>
        <Select label="Máquina vinculada (opcional)"
          options={machines.slice().sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "")).map(m => ({ value: m.id, label: `${m.tipo === "compresor" ? "Compresor" : "Máquina"} — ${m.nombre}` }))}
          emptyLabel="— Sin vincular —" value={f.machineId || ""} onChange={e => u("machineId", e.target.value)} />
      </div>}
      <Input label={`Monto total (${MONEDA_NOMBRE})`} type="number" step="0.01" value={f.amount} onChange={e => u("amount", e.target.value)} placeholder="0.00" />
      {/* CONTADO o CRÉDITO (21-sep-2026, pedido de Gerson): las compras
          grandes muchas veces vienen a crédito, y esas las CALENDARIZA
          Christian en la pestaña "Cuentas por pagar". Acá solo se marca la
          condición; la fecha acordada es una sugerencia para esa pestaña.
          Las solicitudes viejas sin el campo se tratan como contado. */}
      {/* TIPO DE COMPRA (23-sep-2026, pedido de Gerson): los servicios de
          proveedor no se coordinan ni llevan ficha de recibido — al pagarse
          van directo a "Por cerrar contable". Default Material = lo de
          siempre: si alguien se olvida de marcarla, cae con Ana como antes. */}
      <div style={{ gridColumn: "1/-1", display: "flex", flexDirection: "column", gap: 8 }}>
        <label style={LABEL_CP}>{esMaqForm ? "Qué se está gestionando" : "Tipo de compra"}</label>
        {esMaqForm && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {CATEGORIAS_MAQ.map(o => {
            const activo = categoriaMaqDe(f) === o.k;
            return <button key={o.k} type="button" title={o.d}
              onClick={() => setF(p => ({ ...p, categoriaMaq: o.k, tipoCompra: o.k === "servicio" ? "servicio" : "material" }))}
              style={{ padding: "8px 18px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 800,
                border: activo ? "1px solid transparent" : "1px solid #CBD5E1",
                background: activo ? ORANGE_DARK : "#F8FAFC", color: activo ? "#fff" : "#475569" }}>{o.t}</button>;
          })}
        </div>}
        {!esMaqForm && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[{ k: "material", t: prefijo === "MAQ" ? "Repuesto / material" : "Material", d: `Se coordina la entrega (${prefijo === "MAQ" ? "Fernando" : "Ana"} → Logística) y lleva ficha de recibido` },
            { k: "servicio", t: "Servicio de proveedor", d: "Colado de concreto, topografía, rentas… — no se coordina ni lleva ficha" }].map(o => {
            const activo = (f.tipoCompra || "material") === o.k;
            return <button key={o.k} type="button" title={o.d}
              onClick={() => u("tipoCompra", o.k)}
              style={{ padding: "8px 18px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 800,
                border: activo ? "1px solid transparent" : "1px solid #CBD5E1",
                background: activo ? ORANGE_DARK : "#F8FAFC", color: activo ? "#fff" : "#475569" }}>{o.t}</button>;
          })}
        </div>}
        {(f.tipoCompra || "material") === "servicio" && <div style={{ fontSize: 11.5, color: C_AZUL.color, background: C_AZUL.bg, border: "1px solid rgba(29,95,175,.22)", borderRadius: 10, padding: "9px 12px", lineHeight: 1.5 }}>
          Cuando la Lic. la pague va directo a <b>Por cerrar contable</b> — no pasa por {prefijo === "MAQ" ? "Fernando" : "Ana"} ni por Logística, y no se le pide ficha de recibido.
        </div>}
      </div>
      <div style={{ gridColumn: "1/-1", display: "flex", flexDirection: "column", gap: 8 }}>
        <label style={LABEL_CP}>Condición de pago</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[{ k: "contado", t: "Contado", d: "Se paga de una, entra a la cola normal de Tesorería" },
            { k: "credito", t: "Crédito", d: "El proveedor nos dio plazo — se calendariza en Cuentas por pagar" }].map(o => {
            const activo = (f.condicionPago || "contado") === o.k;
            return <button key={o.k} type="button" title={o.d}
              onClick={() => u("condicionPago", o.k)}
              style={{ padding: "8px 18px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 800,
                border: activo ? "1px solid transparent" : "1px solid #CBD5E1",
                background: activo ? ORANGE_DARK : "#F8FAFC", color: activo ? "#fff" : "#475569" }}>{o.t}</button>;
          })}
        </div>
        {(f.condicionPago || "contado") === "credito" && <div style={{ background: C_AZUL.bg, border: `1px solid rgba(29,95,175,.22)`, borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 12, color: C_AZUL.color, fontWeight: 700 }}>¿Cómo se paga el crédito?</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[{ k: "unico", t: "Un solo pago", d: "Se paga completa en la fecha que se programe" },
              { k: "plan", t: "Plan de pagos", d: "Se abona por partes — en Cuentas por pagar se programa cada abono" }].map(o => {
              const activo = (f.tipoCredito || "unico") === o.k;
              return <button key={o.k} type="button" title={o.d}
                onClick={() => u("tipoCredito", o.k)}
                style={{ padding: "7px 16px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: 800,
                  border: activo ? "1px solid transparent" : "1px solid rgba(29,95,175,.30)",
                  background: activo ? C_AZUL.color : "#fff", color: activo ? "#fff" : C_AZUL.color }}>{o.t}</button>;
            })}
          </div>
          <div style={{ fontSize: 11.5, color: C_AZUL.color, lineHeight: 1.5, opacity: .9 }}>
            {(f.tipoCredito || "unico") === "plan"
              ? <>Al aprobarla va a aparecer en <b>Cuentas por pagar</b> para programar cada abono con su fecha y su monto.</>
              : <>Al aprobarla va a aparecer en <b>Cuentas por pagar</b> para ponerle la fecha de pago.</>}
          </div>
        </div>}
      </div>
      {/* PAGO PARCIAL (11-nov-2026, pedido de Christian): "la cuenta es de un
          millón pero ahorita solo le pido a la Lic. 200 mil". El monto total
          sigue siendo la cuenta completa; acá se dice cuánto se pide AHORA.
          Los siguientes pagos se piden desde el detalle de la solicitud. Solo
          antes del primer abono (después el pedido vive en el detalle). */}
      {!tieneAbonos(f) && <div style={{ gridColumn: "1/-1", display: "flex", flexDirection: "column", gap: 8 }}>
        <label style={LABEL_CP}>¿Cuánto se pide pagar ahora?</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[{ k: false, t: "El monto completo" }, { k: true, t: "Solo una parte" }].map(o => {
            const activo = !!f.pagoSolicitado === o.k;
            return <button key={String(o.k)} type="button"
              onClick={() => setF(p => ({ ...p, pagoSolicitado: o.k ? (p.pagoSolicitado || { id: uid(), monto: "", nota: "" }) : null }))}
              style={{ padding: "8px 18px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 800,
                border: activo ? "1px solid transparent" : "1px solid #CBD5E1",
                background: activo ? ORANGE_DARK : "#F8FAFC", color: activo ? "#fff" : "#475569" }}>{o.t}</button>;
          })}
        </div>
        {f.pagoSolicitado && <div style={{ background: C_NARANJA_CHIP.bg, border: "1px solid rgba(232,118,45,.28)", borderRadius: 10, padding: 12, display: "grid", gridTemplateColumns: "minmax(160px, 220px) minmax(0,1fr)", gap: 12, alignItems: "end" }}>
          <Input label={`Se pide pagar ahora (${MONEDA})`} type="number" min="0" step="0.01" value={f.pagoSolicitado.monto ?? ""} onChange={e => setF(p => ({ ...p, pagoSolicitado: { ...p.pagoSolicitado, monto: e.target.value } }))} />
          <Input label="Nota para la Lic. (opcional)" value={f.pagoSolicitado.nota || ""} onChange={e => setF(p => ({ ...p, pagoSolicitado: { ...p.pagoSolicitado, nota: e.target.value } }))} placeholder="Ej. primer abono acordado con el proveedor" />
          <div style={{ gridColumn: "1/-1", fontSize: 12, color: "#A94E16", lineHeight: 1.5 }}>
            {num(f.amount) > 0 && num(f.pagoSolicitado.monto) > 0
              ? <>La cuenta es de <b>{fmtL(f.amount)}</b>; ahora se pide <b>{fmtL(f.pagoSolicitado.monto)}</b> y quedan <b>{fmtL(Math.max(0, num(f.amount) - num(f.pagoSolicitado.monto)))}</b> para los siguientes pedidos.</>
              : <>Poné arriba el monto total de la cuenta y acá cuánto se pide pagar ahora.</>}
            {" "}La Lic. registra el pago como abono y la solicitud sigue abierta hasta completar el total. El siguiente pago se pide desde el detalle de la solicitud.
          </div>
        </div>}
      </div>}
      {/* FECHA REQUERIDA + DESTINO DEL PAGO (25-sep-2026, pedido de Finanzas):
          todas entran al Calendario de Pago con esa fecha; si es Prioridad o
          Cuenta por pagar, al APROBARLA se agrega sola a esa pestaña (ya no
          hay que ir a meterla a mano). Normal = solo calendario. */}
      <div style={{ gridColumn: "1/-1", display: "grid", gridTemplateColumns: "minmax(160px, 220px) minmax(0,1fr)", gap: 14, alignItems: "end" }}>
        <Input label="Fecha en que se requiere el pago (opcional)" type="date" value={f.fechaPagoRequerida || ""} onChange={e => u("fechaPagoRequerida", e.target.value)} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label style={LABEL_CP}>Va a</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[{ k: "normal", t: "Normal", d: "Solo entra al Calendario de Pago con su fecha" },
              { k: "prioridad", t: "Prioridades", d: "Entra a la cola de Prioridades de la Lic. Carolina con esa fecha tope" },
              { k: "cxp", t: "Cuentas por pagar", d: "Se programa el pago para esa fecha en Cuentas por pagar" }].map(o => {
              const activo = destinoForm === o.k;
              return <button key={o.k} type="button" title={o.d} onClick={() => u("destinoPago", o.k)}
                style={{ padding: "8px 16px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 800,
                  border: activo ? "1px solid transparent" : "1px solid #CBD5E1",
                  background: activo ? ORANGE_DARK : "#F8FAFC", color: activo ? "#fff" : "#475569" }}>{o.t}</button>;
            })}
          </div>
        </div>
      </div>
      <Input label="Responsable de Operaciones" value={f.opsResponsible} onChange={e => u("opsResponsible", e.target.value)} placeholder="Quien valida por Operaciones" />
      {/* Dropdown de usuarios (20-ago-2026): el responsable de cierre ahora
          filtra el tablero "Por cerrar contable" — cada quien ve las suyas —
          así que tiene que ser un usuario del sistema, no texto libre. Si la
          solicitud vieja traía un nombre escrito a mano, se conserva como
          opción para no perderlo. */}
      <Select label="Responsable de cierre contable" emptyLabel="— Sin asignar —"
        options={[...new Set([...USERS.map(u2 => u2.label), ...(f.cierreResponsable ? [f.cierreResponsable] : [])])].sort()}
        value={f.cierreResponsable || ""} onChange={e => u("cierreResponsable", e.target.value)} />
      {/* CAMPO ÚNICO (20-ago-2026): antes había "Descripción de la compra" y
          además "Detalle de materiales" — lo mismo escrito dos veces. Ahora
          este es el único, y alimenta `description` (que es lo que ven la
          tabla, las cards, la ficha de entrega, los despachos y los
          reportes). `detalleMateriales` queda solo en las solicitudes viejas
          que ya lo tenían. */}
      {lineasLibres
        ? <div style={{ gridColumn: "1/-1", display: "flex", flexDirection: "column", gap: 12, background: "#F7F6F4", border: "1px solid rgba(44,42,40,.08)", borderRadius: 16, padding: 14 }}>
            {/* 1) La partida del presupuesto (una sola para toda la compra) */}
            {esMaqForm && presConPartidas && !sinElegiblesCC && <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <Select label="Partida del presupuesto *" options={opcionesSelectCC} value={f.partidaId || ""} onChange={e => u("partidaId", e.target.value)} emptyLabel="— Elegí la partida —" />
              {dispCC && <div style={{ fontSize: 12, color: "#64748b" }}>Disponible en la partida: <b style={{ color: dispCC.disponibleUSD < 0 ? C_ROJO.color : "#0f172a" }}>{fmtUSD(dispCC.disponibleUSD)}</b>{esSV ? "" : <> · ≈ {fmtL(dispCC.disponibleUSD * tasaCC)}</>}</div>}
              {sobregiroCC > 0 && <div style={{ background: "rgba(232,118,45,.10)", border: "1px solid rgba(232,118,45,.35)", borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "#A94E16" }}>Sobrepasa la partida en {fmtUSD(sobregiroCC)}</div>
                <Textarea label="Justificación del sobregiro *" value={f.sobregiroJustificacion || ""} onChange={e => u("sobregiroJustificacion", e.target.value)} placeholder="Por qué se aprueba igual" />
              </div>}
            </div>}
            {presConPartidas && sinElegiblesCC && <div style={{ fontSize: 12, color: "#6E6862", fontStyle: "italic" }}>El presupuesto no tiene partida para {esMaqForm ? "máquinas" : "compras"}: quedará por clasificar en GeoCost.</div>}
            {f.projectCode && !presConPartidas && <div style={{ fontSize: 12, color: "#6E6862", fontStyle: "italic" }}>Este proyecto no tiene presupuesto en GeoCost: la compra no lleva partida.</div>}
            {/* 2) Leer la cotización en PDF → llena las líneas solo */}
            {cajaLeer}
            {avisoLectura}
            {/* 3) La cotización, línea por línea */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <label style={LABEL_CP}>{esMaqForm ? "La cotización, línea por línea *" : "Qué se está comprando, ítem por ítem *"}</label>
                <span style={{ fontSize: 11.5, color: "#64748b" }}>{sumarIsv ? `Precios unitarios SIN ${IMPUESTO.nombre} (el ${Math.round(IMPUESTO.pct * 100)} % se suma al total)` : "Precios unitarios tal cual la cotización"}</span>
              </div>
              <datalist id="maq-unidades">{UNIDADES.map(x => <option key={x} value={x} />)}</datalist>
              {lineasM.length > 0 && !esTel() && <div style={{ display: "grid", gridTemplateColumns: "76px 100px minmax(0,1fr) 110px 110px 28px", gap: 6, fontSize: 10.5, fontWeight: 800, color: "#94A3B8", textTransform: "uppercase", letterSpacing: .4, padding: "0 2px" }}>
                <span>Cant.</span><span>Unidad</span><span>Qué es</span><span style={{ textAlign: "right" }}>P.U. L</span><span style={{ textAlign: "right" }}>Total L</span><span />
              </div>}
              {lineasM.map(l => <div key={l.id} style={esTel()
                ? { display: "grid", gridTemplateColumns: "54px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 24px", gridTemplateAreas: '"n n n n n" "c u p m x"', gap: 6, alignItems: "center", padding: 8, borderRadius: 12, background: "#fff", border: "1px solid rgba(44,42,40,.08)" }
                : { display: "grid", gridTemplateColumns: "76px 100px minmax(0,1fr) 110px 110px 28px", gap: 6, alignItems: "center" }}>
                <input type="number" min="0" step="any" value={l.cantidad ?? ""} onChange={e => uLineaM(l.id, "cantidad", e.target.value)} placeholder="1" style={{ gridArea: esTel() ? "c" : undefined, minWidth: 0, padding: "8px 8px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13.5, background: "#fff", textAlign: "right" }} />
                <input list="maq-unidades" value={l.unidad || ""} onChange={e => uLineaM(l.id, "unidad", e.target.value)} placeholder="Unidad" style={{ gridArea: esTel() ? "u" : undefined, minWidth: 0, padding: "8px 8px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13.5, background: "#fff" }} />
                <input value={l.nombre || ""} onChange={e => uLineaM(l.id, "nombre", e.target.value)} placeholder={esMaqForm ? "Ej. Aceite hidráulico ISO 68" : "Ej. Sacos de cemento 42.5 kg"} style={{ gridArea: esTel() ? "n" : undefined, minWidth: 0, padding: "8px 10px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13.5, background: "#fff", minWidth: 0 }} />
                <input type="number" min="0" step="any" value={puDe(l)} onChange={e => uLineaM(l.id, "pu", e.target.value)} placeholder="P.U." aria-label="Precio unitario" style={{ gridArea: esTel() ? "p" : undefined, minWidth: 0, padding: "8px 8px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13.5, background: "#fff", textAlign: "right" }} />
                <span title="Cantidad × precio unitario" style={{ gridArea: esTel() ? "m" : undefined, minWidth: 0, padding: "8px 6px", fontSize: 13.5, fontWeight: 800, color: num(l.monto) > 0 ? "#2C2A28" : "#C9C3BA", textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{num(l.monto) > 0 ? fmtL(l.monto) : "—"}</span>
                <button type="button" title="Quitar línea" onClick={() => setLineasM(lineasM.filter(x => x.id !== l.id))} style={{ gridArea: esTel() ? "x" : undefined, minWidth: 0, background: "none", border: "none", color: "#94A3B8", fontSize: 16, cursor: "pointer" }}>✕</button>
              </div>)}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 2 }}>
                <button type="button" onClick={() => setLineasM([...lineasM, { id: uid(), cantidad: "", unidad: "", nombre: "", pu: "", monto: "" }])} style={{ background: "#fff", border: `1px dashed ${ORANGE}`, color: ORANGE_DARK, borderRadius: 999, padding: "7px 14px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>+ Agregar línea</button>
                {lineasMValidas.length > 0 && <div style={{ fontSize: 12.5, color: "#475569", textAlign: "right" }}>
                  Subtotal <b style={{ color: "#0f172a" }}>{fmtL(sumaM)}</b>
                  {sumarIsv && <> · {IMP_TXT} <b style={{ color: "#0f172a" }}>{fmtL(r2(r2(sumaM * FACTOR_IMP) - sumaM))}</b></>}
                  {retencionIsr && <> · Retención ISR 10 % <b style={{ color: "#B03024" }}>− {fmtL(r2(sumaM * RET_ISR))}</b></>}
                  {(sumarIsv || retencionIsr) && <> · Total a pagar <b style={{ color: "#0f172a" }}>{fmtL(totalDe(f, sumaM))}</b></>}
                  {num(f.amount) > 0 && Math.abs(num(f.amount) - totalDe(f, sumaM)) >= 0.005 && <div style={{ color: "#A94E16", fontWeight: 700 }}>El monto total dice {fmtL(f.amount)} (la diferencia se reparte entre las líneas)</div>}
                </div>}
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#475569", cursor: "pointer", alignSelf: "flex-start" }}>
                <input type="checkbox" checked={sumarIsv} onChange={e => toggleIsv(e.target.checked)} /> Sumar {IMP_TXT} al total (desmarcá solo si la compra es exenta)
              </label>
              {esSV && <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#475569", cursor: "pointer", alignSelf: "flex-start" }}>
                <input type="checkbox" checked={retencionIsr} onChange={e => toggleRetIsr(e.target.checked)} /> Retención de ISR 10 % (se descuenta del subtotal; marcala si la cotización la trae)
              </label>}
            </div>
            <Textarea label="Detalle adicional (opcional)" value={extraForm || ""} onChange={e => u("detalleExtra", e.target.value)} placeholder={esMaqForm ? "Para qué máquina, horómetro, garantía, algo que la cotización diga distinto…" : "Para qué es, marca, medida exacta, algo que la cotización diga distinto…"} />
          </div>
        : modoItems
        ? <div style={{ gridColumn: "1/-1", display: "flex", flexDirection: "column", gap: 10, background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 12, padding: 14 }}>
            {cajaLeer}
            {avisoLectura}
            <LineasPresupuesto modulo={moduloPartida} pres={presConPartidas} lineas={lineasForm} onChange={ls => u("lineas", ls)} montoTotal={f.amount} tasa={tasaCC} disponibleDe={dispDe} isMobile={typeof window !== "undefined" && window.innerWidth < 640} />
            {evL.sobregiroUSD > 0 && <div style={{ background: "rgba(232,118,45,.10)", border: "1px solid rgba(232,118,45,.35)", borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#A94E16" }}>Sobrepasa el presupuesto en {fmtUSD(evL.sobregiroUSD)}</div>
              <Textarea label="Justificación del sobregiro *" value={f.sobregiroJustificacion || ""} onChange={e => u("sobregiroJustificacion", e.target.value)} placeholder="Por qué se aprueba igual" />
            </div>}
            <Textarea label="Detalle adicional (opcional)" value={extraForm || ""} onChange={e => u("detalleExtra", e.target.value)} placeholder="Marca, medida exacta, algo que la cotización diga distinto…" />
          </div>
        : <div style={{ gridColumn: "1/-1", display: "flex", flexDirection: "column", gap: 10 }}>
            {cajaLeer}
            {avisoLectura}
            <Textarea label="Qué se está comprando (tal cual la cotización) *" value={f.description} onChange={e => u("description", e.target.value)} placeholder={"Un renglón por ítem, como viene en la cotización:\n2 × Sacos de cemento 42.5 kg\n10 × Varilla 3/8 grado 60"} />
          </div>}

      {/* FICHA DEL PROVEEDOR (20-ago-2026, pedido de Gerson) ─────────────────
          Si el nombre escrito no está en la base, se avisa y con un check se
          expanden los campos para dejar la ficha completa. Al guardar la
          solicitud el proveedor queda registrado en cp-providers, que es la
          MISMA base de GeoShopping y GeoMachinery: no hay que volver a
          crearlo en el otro módulo. */}
      {(() => {
        const nombre = String(f.provider || "").trim();
        const yaExiste = !!nombre && (providers || []).some(pv => String(pv.name || "").trim().toLowerCase() === nombre.toLowerCase());
        const esNuevo = !!nombre && !yaExiste;
        return <div style={{ gridColumn: "1/-1", background: "#F7F6F4", border: "1px solid rgba(44,42,40,.08)", borderLeft: esNuevo ? "3px solid #E8762D" : "1px solid rgba(44,42,40,.08)", borderRadius: 16, padding: "14px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: "#2C2A28" }}>
              {esNuevo ? "Proveedor nuevo · no está en la base" : <>Datos bancarios del proveedor <span style={{ fontWeight: 500, color: "#8A847D", fontSize: 12 }}>opcional</span></>}
            </div>
            {esNuevo && <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 700, color: "#2C2A28", cursor: "pointer", background: "#fff", border: "1px solid rgba(44,42,40,.10)", borderRadius: 999, padding: "5px 12px" }}>
              <input type="checkbox" checked={!!f.provNuevo} onChange={e => u("provNuevo", e.target.checked)} style={{ width: 15, height: 15, cursor: "pointer", accentColor: "#E8762D" }} />
              Guardar su ficha completa
            </label>}
          </div>
          {esNuevo && !f.provNuevo && <div style={{ fontSize: 11.5, color: "#047857", marginBottom: 10 }}>
            “{nombre}” se va a agregar a la lista de proveedores igual, pero sin datos. Marcá la casilla para completar su ficha (teléfono, contacto, cuenta) y dejarla lista para Tesorería.
          </div>}
          {esNuevo && f.provNuevo && <div style={{ fontSize: 11.5, color: "#065F46", marginBottom: 10, fontWeight: 600 }}>
            Al guardar la solicitud, <b>{nombre}</b> queda registrado en la base de proveedores — disponible en GeoShopping y en GeoMachinery.
          </div>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Input label="Banco" value={f.providerBank || ""} onChange={e => u("providerBank", e.target.value)} placeholder={esSV ? "Ej: Banco Agrícola, BAC, Cuscatlán" : "Ej: BAC, Banpais, Atlantida"} />
            <Input label="Tipo de cuenta" value={f.providerAccountType || ""} onChange={e => u("providerAccountType", e.target.value)} placeholder="Ahorro / Cheques" />
            <Input label="Titular de la cuenta" value={f.providerAccountHolder || ""} onChange={e => u("providerAccountHolder", e.target.value)} placeholder="Nombre del titular" />
            <Input label={ID_FISCAL} value={f.providerRTN || ""} onChange={e => u("providerRTN", e.target.value)} placeholder={esSV ? "0614-010190-101-2" : "0801-1990-12345"} />
            <div style={{ gridColumn: "1/-1" }}>
              <Input label="Numero de cuenta" value={f.bacAccount} onChange={e => u("bacAccount", e.target.value)} placeholder="Ej: 10-251-000123" />
            </div>
            {esNuevo && f.provNuevo && <>
              <Input label="Teléfono" value={f.provTelefono || ""} onChange={e => u("provTelefono", e.target.value)} placeholder="+504 9999-9999" />
              <Input label="Persona de contacto" value={f.provContacto || ""} onChange={e => u("provContacto", e.target.value)} placeholder="Nombre de quien atiende" />
              <Input label="Correo" value={f.provEmail || ""} onChange={e => u("provEmail", e.target.value)} placeholder="ventas@proveedor.hn" />
              <Input label="Nota interna" value={f.provNotas || ""} onChange={e => u("provNotas", e.target.value)} placeholder="Horarios, condiciones, quién lo atiende…" />
            </>}
          </div>
        </div>;
      })()}

      <div style={{ gridColumn: "1/-1" }}>
        <Textarea label="Notas de Operaciones para Tesoreria" value={f.opsNotes} onChange={e => u("opsNotes", e.target.value)} placeholder="Urgencia, condiciones de pago, referencias al proyecto, etc." />
      </div>
    </div>

    {linkedProject && !linkedProject.costsRequestFile && <div style={{ background: "#F3E9DC", border: "1px solid #DCC9B0", borderRadius: 10, padding: 12, fontSize: 12, color: "#92400E" }}>
      ⚠️ El proyecto <b>{linkedProject.short}</b> aun no tiene cargada la solicitud original validada por Costos. Podes subirla en la pestaña <b>Proyectos</b>.
    </div>}
    {linkedProject && linkedProject.costsRequestFile && <div style={{ background: "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 10, padding: 12, fontSize: 12, color: "#065F46" }}>
      ✓ Proyecto <b>{linkedProject.short}</b> ya tiene solicitud validada por Costos adjunta: <b>{linkedProject.costsRequestFile.name}</b>
    </div>}

    <FileSlot
      label="Cotizacion aprobada del proveedor"
      file={f.quoteFile}
      canUpload
      accent="#2563EB"
      onUpload={fd => { u("quoteFile", fd); if (!esPdf(fd)) return; if (lineasLibres ? !lineasMValidas.length : modoItems ? !lineasForm.some(l => l.partidaId || num(l.monto) > 0) : !String(f.description || "").trim()) leerCotizacion(fd); }}
      onRemove={() => u("quoteFile", null)}
    />

    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: 12, fontSize: 12, color: "#64748b" }}>
      {soloBorrador
        ? <>💡 Guardá la solicitud como <b>Borrador</b>. Otra persona la revisa, la aprueba y la envía a Tesorería.</>
        : <>💡 Al <b>Aprobar</b> la solicitud pasa a Tesoreria con estado <b>Pendiente Lic. Carolina</b>. Antes de aprobar podes guardar como <b>Borrador</b> y completar luego.</>}
    </div>

    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
      <div style={{ fontSize: 12, color: "#64748b" }}>
        {purchase ? `Creada: ${fmtDT(purchase.createdAt)}` : "Nueva solicitud"}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {saving && <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", background: "#F3E9DC", border: "1px solid #DCC9B0", borderRadius: 8, fontSize: 12, color: "#92400E", fontWeight: 700 }}>
          <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid #DCC9B0", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
          Guardando — NO cierres ni refresques
        </div>}
        <Btn variant="ghost" onClick={() => setModal(null)} disabled={saving}>Cancelar</Btn>
        <Btn variant="warn" disabled={saving} onClick={async () => {
          if (!f.projectCode || !f.provider || (lineasLibres && !esMaqForm && !lineasMValidas.length && !String(extraForm || "").trim()) || !f.amount) return alert(lineasLibres && !esMaqForm && !lineasMValidas.length ? "Complete proyecto, proveedor, monto y al menos una línea de lo que se compra" : "Complete proyecto, proveedor y monto");
          { const eCC = errorPartidaCC(false); if (eCC) return alert(eCC); }   // GeoCost: partida + sobregiro
          const parc = camposParcial(false); if (parc.error) return alert(parc.error);
          setSaving(true);
          try {
            const rec = { ...f, ...camposCC(), ...parc, destinoPago: destinoForm, id: f.id || uid(), codigo: f.codigo || siguienteCodigo(purchases, undefined, prefijo), status: "borrador", treasuryStatus: null };
            await registrarProveedorSiNuevo(rec);
            const saved = purchase ? addAudit(rec, "edited", "Guardado como borrador") : addAudit(rec, "created", "Creado como borrador");
            const next = purchase
              ? purchases.map(p => p.id === saved.id ? saved : p)
              : [...purchases, saved];
            const ok = await saveOrAlert(next);
            if (ok) setModal(null);
          } finally {
            setSaving(false);
          }
        }}>{saving ? "..." : "💾 Guardar borrador"}</Btn>
        {!soloBorrador && <Btn variant="success" disabled={saving} onClick={async () => {
          if (!f.projectCode || !f.provider || (lineasLibres && !esMaqForm && !lineasMValidas.length && !String(extraForm || "").trim()) || !f.amount || !f.quoteNumber || !f.opsResponsible) return alert(lineasLibres && !esMaqForm && !lineasMValidas.length ? "Para aprobar: complete proyecto, proveedor, monto, N° cotizacion, responsable y al menos una línea" : "Para aprobar: complete proyecto, proveedor, monto, N° cotizacion y responsable");
          { const eCC = errorPartidaCC(true); if (eCC) return alert(eCC); }   // GeoCost: partida + sobregiro
          const parc = camposParcial(true); if (parc.error) return alert(parc.error);
          // La fecha requerida es OPCIONAL (29-sep-2026, pedido de Gerson): sin
          // ella la solicitud no sale en el Calendario (salvo que vaya a
          // Cuentas por pagar, que la programa para hoy y se reprograma ahí).
          if (!f.quoteFile) { if (!confirm("No hay cotizacion adjunta. ¿Aprobar de todas formas?")) return; }
          setSaving(true);
          try {
            const rec = { ...f, ...camposCC(), ...parc, destinoPago: destinoForm, id: f.id || uid(), codigo: f.codigo || siguienteCodigo(purchases, undefined, prefijo), status: "validado", treasuryStatus: "pendiente", validatedAt: new Date().toISOString() };
            await registrarProveedorSiNuevo(rec);
            let saved = addAudit(rec, "approved", `Aprobado por Coord. Operaciones (${f.opsResponsible})`);
            if (parc.pagoSolicitado) saved = addAudit(saved, "pago_solicitado", `Pago parcial: se pide ${fmtL(parc.pagoSolicitado.monto)} de ${fmtL(rec.amount)}${parc.pagoSolicitado.nota ? ` — ${parc.pagoSolicitado.nota}` : ""}`);
            const next = purchase
              ? purchases.map(p => p.id === saved.id ? saved : p)
              : [...purchases, saved];
            const ok = await saveOrAlert(next);
            if (ok) {
              setModal(null);
              // Prioridades / Cuentas por pagar: se agrega sola (best effort —
              // la solicitud ya quedó guardada; si esto falla, avisa y se
              // puede agregar a mano desde esa pestaña).
              const donde = encolarPago ? await encolarPago(saved) : null;
              alert(`✓ Solicitud aprobada. Paso a Tesoreria como 'Pendiente Lic. Carolina'.${parc.pagoSolicitado ? `\n\nSe le pide pagar ahora ${fmtL(parc.pagoSolicitado.monto)} de ${fmtL(saved.amount)}.` : ""}${donde ? `\n\nSe agregó a ${donde} para el ${saved.fechaPagoRequerida}.` : ""}`);
            }
          } finally {
            setSaving(false);
          }
        }}>{saving ? "..." : "✓ Aprobar y enviar a Tesoreria"}</Btn>}
      </div>
    </div>
  </div>;
}

// Ítem "fuera de presupuesto" de GeoSupply (4-nov-2026, Gerson: "Cataleya ni
// siquiera tiene presupuesto; y en Villa San Miguel ¿bajo qué partida está
// cargado?"): sin receta en GeoCost no hay presupuesto del que estar fuera →
// "sin receta"; con receta se dice a qué partida se carga la compra (GeoCost
// la cuenta con la partida principal de la solicitud) o que cae en Por clasificar.
const etiquetaFueraReceta = (purchase, presupuestos) => {
  const pres = (presupuestos || []).find(x => x && x.projectCode === purchase?.projectCode && x.estado !== "cerrado");
  if (!pres) return { txt: "sin receta en GeoCost", color: "#6E6862" };
  const par = (pres.partidas || []).find(x => x.id === purchase?.partidaId);
  if (par) return { txt: `fuera de la receta · se carga a ${par.nombre}`, color: C_AMARILLO.color };
  return { txt: "fuera de la receta · sin partida (Por clasificar en GeoCost)", color: C_AMARILLO.color };
};

// ── Revisión del borrador de GeoSupply (17-nov-2026, Gerson: "que Christian
// vea la partida presupuestaria, un informe más completo, datos bancarios,
// todo, para que esté seguro de lo que viene aprobado por mí y lo mande más
// rápido a las licenciadas"). PURA sobre lo que ya hay en memoria: el
// borrador, la receta (cc-presupuestos), el maestro de proveedores y —si se
// cargó— la cotización aprobada de GeoSupply (su `evaluacion` trae el P.U.
// contra el presupuesto, el semáforo y la justificación de Compras). La usan
// el informe del modal y la fila de la lista, así los dos dicen lo mismo.
const SEM_BORR = { verde: { t: "En precio", c: C_VERDE }, amarillo: { t: "Algo arriba", c: C_AMARILLO }, rojo: { t: "Arriba", c: C_ROJO }, sin_base: { t: "Sin base", c: C_GRIS } };
const normCuenta = (s) => String(s || "").replace(/[^0-9a-z]/gi, "").toLowerCase();
const revisionBorrador = ({ purchase, presupuestos = [], providers = [], purchases = [], cot = null, calcDisponible = null, tasa = TASA_DEFAULT }) => {
  const o = purchase?.origenSupply || {};
  const pres = (presupuestos || []).find(x => x && x.projectCode === purchase?.projectCode && x.estado !== "cerrado") || null;
  const partidaDe = (pid) => (pres?.partidas || []).find(x => x.id === pid) || null;
  const tasaU = num(o.tasaCambioUsada) || num(tasa) || TASA_DEFAULT;
  const descs = String(purchase?.description || "").split("\n");
  const evLs = cot?.evaluacion?.lineas || [];
  const filas = (purchase?.lineas || []).map((l, i) => {
    const ev = evLs.find(e => (e.requestLineId || e.id) === l.id) || null;
    const pa = partidaDe(l.partidaId);
    const cant = num(l.cantidad), monto = num(l.monto);
    const pu = ev && num(ev.puLps) > 0 ? num(ev.puLps) : (cant > 0 ? monto / cant : 0);
    const puPresUSD = ev && ev.puPresupuestoUSD != null ? num(ev.puPresupuestoUSD) : puPresupuestoUSD(pa);
    const fuera = !!(l.fueraPresupuesto || l.sinReceta);
    const varPct = fuera ? null : (ev && ev.variacionPct != null ? ev.variacionPct : (puPresUSD > 0 && pu > 0 ? (pu / tasaU - puPresUSD) / puPresUSD : null));
    const sem = fuera ? "sin_base" : (ev?.semaforo || semaforoVariacion(varPct));
    const queEs = ev?.descripcion || String(descs[i] || "").replace(/^[\d.,]+\s*[^\s×]*\s*×\s*/, "") || l.nombre || "—";
    const partidaTxt = pa ? [pa.solucion, pa.categoria, pa.nombre].filter(Boolean).join(" · ") : fuera ? etiquetaFueraReceta(purchase, presupuestos).txt : "Sin partida (Por clasificar en GeoCost)";
    return { l, ev, pa, cant, monto, pu, puPresL: puPresUSD > 0 ? puPresUSD * tasaU : 0, puPresUSD, varPct, sem, queEs, partidaTxt, fuera, justificacion: ev?.justificacion || "", parcial: !!ev?.parcial };
  });
  const sumaLineas = filas.reduce((a, f) => a + f.monto, 0);
  const amount = num(purchase?.amount);
  // Impacto en cada partida: la parte del TOTAL que le toca (proporcional,
  // como reparte GeoCost) contra lo que le quedaba sin contar esta compra.
  const porPartida = {};
  filas.forEach(f => {
    const pid = f.l.partidaId || (f.fuera ? purchase.partidaId : null);
    if (!pid) return;
    (porPartida[pid] = porPartida[pid] || { pid, pa: partidaDe(pid), monto: 0, n: 0 });
    porPartida[pid].monto += f.monto; porPartida[pid].n++;
  });
  const impacto = Object.values(porPartida).map(x => {
    const parteL = sumaLineas > 0 ? x.monto / sumaLineas * amount : 0;
    const parteUSD = parteL / (TASA_FIJA || num(tasa) || TASA_DEFAULT);
    const disp = calcDisponible ? calcDisponible(purchase.projectCode, x.pid, purchase.id) : null;
    return { ...x, parteL, parteUSD, disp, quedaUSD: disp ? disp.disponibleUSD - parteUSD : null };
  }).sort((a, b) => b.parteL - a.parteL);
  // Proveedor del maestro y su cuenta.
  const nombreN = (s) => String(s || "").trim().toLowerCase();
  const prov = (providers || []).find(p => p && nombreN(p.name) === nombreN(purchase?.provider)) || null;
  const cuentasMaestro = (prov?.bankAccounts || []).filter(b => b && String(b.number || "").trim());
  const cuentaCompleta = !!(String(purchase?.bacAccount || "").trim() && String(purchase?.providerBank || "").trim() && String(purchase?.providerAccountHolder || "").trim());
  const coincideMaestro = !!purchase?.bacAccount && cuentasMaestro.some(b => normCuenta(b.number) === normCuenta(purchase.bacAccount));
  const checks = [];
  const add = (k, ok, titulo, detalle, nivel) => checks.push({ k, nivel: nivel || (ok ? "ok" : "ojo"), titulo, detalle });
  add("aprobada", !!o.aprobadoPor, o.aprobadoPor ? `Aprobada por ${o.aprobadoPor}` : "Sin aprobación registrada", o.aprobadoAt ? fmtDT(o.aprobadoAt) : "");
  add("cotizacion", !!purchase?.quoteFile, purchase?.quoteFile ? `Cotización adjunta${purchase.quoteNumber ? ` · N° ${purchase.quoteNumber}` : ""}` : "Falta el PDF de la cotización", "");
  const fleteB = num(purchase?.flete);
  const cuadra = !filas.length || Math.abs(sumaLineas + fleteB - amount) <= 1;
  add("cuadra", cuadra, cuadra ? (fleteB > 0 ? "El total cuadra con los ítems + flete" : "El total cuadra con los ítems") : "El total no cuadra con los ítems", cuadra ? (fleteB > 0 ? `${fmtL(amount)} · flete ${fmtL(fleteB)}` : fmtL(amount)) : `Ítems ${fmtL(sumaLineas)}${fleteB > 0 ? ` + flete ${fmtL(fleteB)}` : ""} · total ${fmtL(amount)}`);
  if (!cuentaCompleta) add("banco", false, "Datos bancarios incompletos", cuentasMaestro.length ? "El maestro sí tiene cuenta: usala abajo" : "El maestro tampoco tiene cuenta");
  else if (!prov) add("banco", true, "Datos bancarios completos", "El proveedor no está en el maestro", "info");
  else if (!coincideMaestro) add("banco", false, "La cuenta no coincide con el maestro", "Revisá cuál es la buena abajo");
  else add("banco", true, "Cuenta bancaria igual a la del maestro", `${purchase.providerBank} · ${purchase.bacAccount}`);
  const conPartida = filas.filter(f => f.pa || f.fuera).length;
  if (!pres) add("partida", true, "Proyecto sin receta en GeoCost", "No hay partida que revisar", "info");
  else add("partida", conPartida === filas.length, conPartida === filas.length ? "Cada ítem con su partida" : `${filas.length - conPartida} ítem(s) sin partida`, `${conPartida} de ${filas.length}`);
  const nSem = (s) => filas.filter(f => f.sem === s).length;
  const rojos = filas.filter(f => f.sem === "rojo");
  if (pres && filas.some(f => f.sem !== "sin_base")) {
    const det = [nSem("verde") && `${nSem("verde")} en precio`, nSem("amarillo") && `${nSem("amarillo")} algo arriba`, rojos.length && `${rojos.length} arriba${rojos.every(f => f.justificacion) ? " (justificados)" : ""}`].filter(Boolean).join(" · ");
    add("precio", !rojos.length, rojos.length ? "Precio arriba del presupuesto" : "Precios dentro del presupuesto", det, rojos.length && rojos.every(f => f.justificacion) ? "info" : undefined);
  }
  const sobre = impacto.filter(x => x.quedaUSD != null && x.quedaUSD < -0.005);
  if (pres && impacto.some(x => x.disp)) add("disponible", !sobre.length, sobre.length ? `Sobrepasa ${sobre.length === 1 ? "la partida" : `${sobre.length} partidas`}` : "Alcanza el disponible de la partida", sobre.length ? sobre.map(x => `${x.pa?.nombre || "partida"}: se pasa ${fmtUSD(-x.quedaUSD)}`).join(" · ") : "");
  // ¿Ya existe esta compra? Mismo proyecto, mismo proveedor y el mismo monto
  // (±L 1) en los últimos/próximos 45 días. Caso real del 17-nov-2026:
  // MAT-2026-0679 (borrador de GeoSupply) = MAT-2026-0678, cargada a mano y
  // pagada el mismo día — 130 bolsas de cemento, L 31,415.80.
  const diasDe = (x) => { const t = new Date(x?.createdAt || 0).getTime(); return isFinite(t) ? t / 86400000 : 0; };
  const gemelas = (purchases || []).filter(x => x && x.id !== purchase?.id && x.projectCode === purchase?.projectCode && nombreN(x.provider) === nombreN(purchase?.provider) && Math.abs(num(x.amount) - amount) <= 1 && Math.abs(diasDe(x) - diasDe(purchase)) <= 45 && !["rechazado", "cancelado", "anulado"].includes(x.status));
  if (gemelas.length) checks.unshift({ k: "duplicado", nivel: "ojo", titulo: `Posible duplicado de ${gemelas.map(x => x.codigo || "otra solicitud").join(", ")}`, detalle: gemelas.map(x => `${x.codigo || ""} · ${["pagado", "finalizado"].includes(x.status) ? "ya pagada" : x.status === "validado" ? "en Tesorería" : "borrador"} · ${fmtL(x.amount)} · ${fmt(x.createdAt)}`).join(" | ") });
  const pendientes = checks.filter(c => c.nivel === "ojo").length;
  return { o, pres, gemelas, filas, sumaLineas, impacto, prov, cuentasMaestro, coincideMaestro, cuentaCompleta, checks, pendientes, tasaU };
};

// ── BorradorSupplyFormImpl (2-oct-2026; informe completo 17-nov-2026) ──
// El borrador que viene de GeoSupply. Arriba la REVISIÓN RÁPIDA (aprobación,
// cotización, total, cuenta contra el maestro, partidas, precio, disponible),
// después proveedor y pago · la solicitud, los ítems con su partida y el P.U.
// contra el presupuesto, y lo que le toca a cada partida. Finanzas solo
// confirma 4 cosas (condición de pago, fecha, "Va a", cierre contable) y
// puede tomar la cuenta del maestro si el borrador vino sin ella. "Enviar a
// Tesorería" = el mismo `validado` + `encolarPago` del flujo normal. A NIVEL
// DE MÓDULO (no se remonta al tipear).
function BorradorSupplyFormImpl({ purchase, presupuestos = [], providers = [], purchases = [], calcDisponible, tasa, puedeEnviar, userName, setModal, updatePurchase, addAudit, enviar, devolver, verArchivo, setProviders }) {
  // Devolver a Compras (23-nov-2026): null = cerrado; si no, el motivo que se escribe.
  const [dev, setDev] = useState(null);
  const [f, setF] = useState({ condicionPago: purchase.condicionPago || "contado", tipoCredito: purchase.tipoCredito || "unico", fechaPagoRequerida: purchase.fechaPagoRequerida || "", destinoPago: purchase.destinoPago || ((purchase.condicionPago || "contado") === "credito" ? "cxp" : "normal"), cierreResponsable: purchase.cierreResponsable || "" });
  const [saving, setSaving] = useState(false);
  const [sup, setSup] = useState({ cargando: true, cot: null, sols: [], usuarios: [] });
  // Datos bancarios editables (19-nov-2026, Gerson: "que Christian pueda
  // editar y ver los datos bancarios más fácil").
  const [editBanco, setEditBanco] = useState(null);
  const [copiado, setCopiado] = useState("");
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const o = purchase.origenSupply || {};
  // La cotización y la(s) solicitud(es) de GeoSupply: solo lectura, de la nube.
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [cs, ss, us] = await Promise.all([store.getCloud("sp-cotizaciones"), store.getCloud("sp-solicitudes"), store.getCloud("gt-usuarios").catch(() => null)]);
        if (!vivo) return;
        const cot = (Array.isArray(cs) ? cs : []).find(c => c && c.id === o.quoteId) || null;
        const ids = new Set([o.requestId, ...((cot?.lineas || []).map(l => l.requestId))].filter(Boolean));
        setSup({ cargando: false, cot, sols: (Array.isArray(ss) ? ss : []).filter(s => s && ids.has(s.id)), usuarios: Array.isArray(us) ? us : [] });
      } catch { if (vivo) setSup({ cargando: false, cot: null, sols: [], usuarios: [], error: true }); }
    })();
    return () => { vivo = false; };
  }, [o.quoteId, o.requestId]);
  const rv = revisionBorrador({ purchase, presupuestos, providers, purchases, cot: sup.cot, calcDisponible, tasa });
  const nombreDe = (un) => [...USERS, ...sup.usuarios].find(x => x && x.username === un)?.label || un || "—";
  const cambio = f.condicionPago !== (purchase.condicionPago || "contado") || f.tipoCredito !== (purchase.tipoCredito || "unico") || f.fechaPagoRequerida !== (purchase.fechaPagoRequerida || "") || f.destinoPago !== (purchase.destinoPago || "") || f.cierreResponsable !== (purchase.cierreResponsable || "");
  const armar = () => ({ ...purchase, condicionPago: f.condicionPago, tipoCredito: f.condicionPago === "credito" ? f.tipoCredito : "", fechaPagoRequerida: f.fechaPagoRequerida, destinoPago: f.destinoPago, cierreResponsable: f.cierreResponsable });
  const guardar = async () => {
    setSaving(true);
    try { const ok = await updatePurchase(addAudit(armar(), "edited", `Finanzas ajustó condición/fecha/destino/cierre (${userName})`)); if (ok) setModal(null); }
    finally { setSaving(false); }
  };
  const enviarAhora = async () => {
    if (rv.pendientes && !confirm(`Hay ${rv.pendientes} ${rv.pendientes === 1 ? "punto" : "puntos"} por revisar:\n\n${rv.checks.filter(c => c.nivel === "ojo").map(c => `• ${c.titulo}${c.detalle ? ` — ${c.detalle}` : ""}`).join("\n")}\n\n¿La enviás igual a Tesorería?`)) return;
    setSaving(true);
    try {
      let rec = purchase;
      if (cambio) { rec = addAudit(armar(), "edited", `Finanzas ajustó condición/fecha/destino/cierre (${userName})`); const ok = await updatePurchase(rec); if (!ok) return; }
      const ok = await enviar(rec);
      if (ok) setModal(null);
    } finally { setSaving(false); }
  };
  // El borrador nació sin cuenta (o con otra): tomar la del maestro de proveedores.
  const usarCuenta = async (b) => {
    if (!confirm(`¿Usar esta cuenta en ${purchase.codigo}?\n\n${b.bank || "Banco"} · ${b.type || ""} ${b.number}\nTitular: ${b.holder || "—"}`)) return;
    setSaving(true);
    try {
      const rec = addAudit({ ...purchase, bacAccount: b.number || "", providerBank: b.bank || "", providerAccountType: b.type || "", providerAccountHolder: b.holder || "", providerRTN: purchase.providerRTN || rv.prov?.rtn || "", origenSupply: { ...o, avisos: (o.avisos || []).filter(a => !/datos bancarios/i.test(a)) } }, "edited", `Cuenta bancaria tomada del maestro de proveedores: ${b.bank || ""} ${b.number} (${userName})`);
      await updatePurchase(rec);
    } finally { setSaving(false); }
  };
  // Guarda la cuenta en el maestro de proveedores (cp-providers) sobre la
  // nube FRESCA: si el número ya está, lo actualiza; si no, lo agrega. Si el
  // proveedor no existe en el maestro, lo crea con esa cuenta.
  const guardarEnMaestro = async (e) => {
    try {
      const nube = await store.getCloud("cp-providers");
      if (!Array.isArray(nube)) return false;
      const nN = (x) => String(x || "").trim().toLowerCase();
      const cuentaN = { bank: e.bank.trim(), type: e.type.trim(), number: e.number.trim(), holder: e.holder.trim() };
      const i = nube.findIndex(p => p && nN(p.name) === nN(purchase.provider));
      const ahora = new Date().toISOString();
      let next, idProv;
      if (i >= 0) {
        const p = nube[i]; idProv = p.id;
        const cs = (p.bankAccounts || []).filter(Boolean);
        const j = cs.findIndex(b => normCuenta(b.number) === normCuenta(cuentaN.number));
        const nuevas = j >= 0 ? cs.map((b, k) => k === j ? { ...b, ...cuentaN } : b) : [...cs, cuentaN];
        next = nube.map((x, k) => k === i ? { ...p, bankAccounts: nuevas, rtn: p.rtn || e.rtn.trim(), updatedAt: ahora } : x);
      } else {
        idProv = uid();
        next = [...nube, { id: idProv, name: String(purchase.provider || "").trim(), rtn: e.rtn.trim(), bankAccounts: [cuentaN], phones: [], autoImported: false, createdAt: ahora, updatedAt: ahora }];
      }
      if (!(await store.set("cp-providers", next))) return false;
      const v = await store.getCloud("cp-providers");
      const vp = Array.isArray(v) && v.find(x => x && x.id === idProv);
      if (!vp || !(vp.bankAccounts || []).some(b => normCuenta(b.number) === normCuenta(cuentaN.number))) return false;
      if (setProviders) setProviders(v);
      return true;
    } catch { return false; }
  };
  const abrirEditBanco = () => setEditBanco({ bank: purchase.providerBank || "", type: purchase.providerAccountType || "", number: purchase.bacAccount || "", holder: purchase.providerAccountHolder || purchase.provider || "", rtn: purchase.providerRTN || rv.prov?.rtn || "", maestro: true });
  const guardarBanco = async () => {
    const e = editBanco;
    if (!String(e.bank).trim()) return alert("Escribí el banco.");
    if (!String(e.number).trim()) return alert("Escribí el número de cuenta.");
    if (!String(e.holder).trim()) return alert("Escribí a nombre de quién está la cuenta.");
    setSaving(true);
    try {
      const rec = addAudit({ ...purchase, providerBank: e.bank.trim(), providerAccountType: e.type.trim(), bacAccount: e.number.trim(), providerAccountHolder: e.holder.trim(), providerRTN: e.rtn.trim(), origenSupply: { ...o, avisos: (o.avisos || []).filter(a => !/datos bancarios/i.test(a)) } }, "edited", `Finanzas corrigió los datos bancarios: ${e.bank.trim()} ${e.number.trim()} (${userName})`);
      const ok = await updatePurchase(rec);
      if (!ok) return;
      if (e.maestro && !(await guardarEnMaestro(e))) alert("La solicitud quedó corregida, pero no pude actualizar el maestro de proveedores. Hacelo desde la pestaña Proveedores.");
      setEditBanco(null);
    } finally { setSaving(false); }
  };
  const copiar = async (k, v) => {
    try { await navigator.clipboard.writeText(String(v || "")); setCopiado(k); setTimeout(() => setCopiado(c => c === k ? "" : c), 1600); }
    catch { prompt("Copiá el dato:", String(v || "")); }
  };
  const pill = (txt, on, onClick, c = ORANGE_DARK) => <button type="button" onClick={onClick} style={{ padding: "7px 13px", borderRadius: 999, border: on ? "none" : "1px solid rgba(44,42,40,.12)", background: on ? c : "rgba(255,255,255,.7)", color: on ? "#fff" : "#5C5853", font: "700 12px/1 inherit", cursor: "pointer" }}>{txt}</button>;
  const tel = esTel();
  const CAJA = { background: "#fff", border: "1px solid rgba(44,42,40,.09)", borderRadius: 16, padding: tel ? 14 : "16px 18px", display: "flex", flexDirection: "column", gap: 8, minWidth: 0 };
  const TIT = { fontSize: 10.5, fontWeight: 800, color: "#8A847D", textTransform: "uppercase", letterSpacing: ".06em" };
  const dato = (k, v, extra) => <div style={{ display: "flex", gap: 10, fontSize: 13, alignItems: "baseline", minWidth: 0 }}><span style={{ color: "#8A847D", width: 112, flexShrink: 0, fontSize: 12 }}>{k}</span><span style={{ minWidth: 0, overflowWrap: "anywhere", color: CHARCOAL, ...extra }}>{v}</span></div>;
  const marca = (nivel) => { const c = nivel === "ok" ? C_VERDE : nivel === "ojo" ? C_AMARILLO : C_GRIS; return <span style={{ width: 22, height: 22, borderRadius: "50%", background: c.bg, color: c.color, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 900, flexShrink: 0 }}>{nivel === "ok" ? "✓" : nivel === "ojo" ? "!" : "·"}</span>; };
  const chipSem = (fl) => { const s = SEM_BORR[fl.sem] || SEM_BORR.sin_base; const txt = fl.sem === "sin_base" ? (fl.fuera ? "Fuera de receta" : "Sin base") : `${fl.varPct >= 0 ? "+" : ""}${(fl.varPct * 100).toFixed(1)} %`; return <span title={s.t} style={{ padding: "3px 8px", borderRadius: 999, fontSize: 11, fontWeight: 800, color: s.c.color, background: s.c.bg, whiteSpace: "nowrap" }}>{txt}</span>; };
  const solNotas = sup.sols.map(s => String(s.notas || "").trim()).filter(Boolean);
  const detalleDe = (lid) => { for (const s of sup.sols) { const l = (s.lineas || []).find(x => x.id === lid); if (l && String(l.detalle || "").trim()) return l.detalle; } return ""; };
  const quienCotizo = sup.cot ? (sup.cot.creadaPor ? nombreDe(sup.cot.creadaPor) : (sup.cot.audit || [])[0]?.by || "") : "";
  const cuenta = purchase.bacAccount ? purchase : null;
  const otrasCuentas = rv.cuentasMaestro.filter(b => normCuenta(b.number) !== normCuenta(purchase.bacAccount));
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {/* Revisión rápida */}
    <div style={{ ...CAJA, background: rv.pendientes ? "rgba(251,239,196,.35)" : "rgba(220,243,228,.4)", border: `1px solid ${rv.pendientes ? "rgba(138,90,0,.18)" : "rgba(23,114,67,.18)"}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ font: "800 16px/1.2 var(--display, inherit)", color: CHARCOAL }}>{rv.pendientes ? `${rv.pendientes} ${rv.pendientes === 1 ? "punto" : "puntos"} por revisar` : "Todo en orden · lista para Tesorería"}</div>
        <span style={{ fontSize: 12, color: "#6E6862" }}>{o.folioSolicitud || "—"} · {o.folioCotizacion || "—"}{o.corte ? ` · ${etiquetaCorte(o.corte).titulo}` : ""}</span>
        <div style={{ marginLeft: "auto", textAlign: "right" }}><div style={{ font: "800 20px/1 var(--display, inherit)", color: CHARCOAL }}>{fmtL(purchase.amount)}</div><div style={{ fontSize: 10.5, color: "#8A847D", marginTop: 3 }}>total con {IMPUESTO.nombre}</div></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: tel ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))", gap: "8px 18px" }}>
        {rv.checks.map(c => <div key={c.k} style={{ display: "flex", gap: 9, alignItems: "flex-start", minWidth: 0 }}>
          {marca(c.nivel)}
          <div style={{ minWidth: 0 }}><div style={{ fontSize: 13, fontWeight: 700, color: CHARCOAL }}>{c.titulo}</div>{c.detalle && <div style={{ fontSize: 11.5, color: "#6E6862", overflowWrap: "anywhere" }}>{c.detalle}</div>}</div>
        </div>)}
      </div>
    </div>

    {/* CÓMO SE GESTIONÓ (27-nov-2026): quién hizo cada paso y cuánto esperó en cada área. */}
    {!sup.cargando && (() => {
      const h = historialGestion({ purchase, cot: sup.cot, sols: sup.sols });
      if (!h.pasos.length) return null;
      const peor = h.areas[0];
      return <details style={{ ...CAJA, display: "block" }}>
        <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", listStyle: "none" }}>
          <span style={TIT}>Cómo se gestionó</span>
          <span style={{ fontSize: 13, color: CHARCOAL }}><b>{h.total}</b> desde que se pidió · lleva <b>{h.enFinanzas || "menos de 1 h"}</b> en Finanzas</span>
          {peor && <span style={{ fontSize: 12, color: "#6E6862" }}>· donde más esperó: <b style={{ color: CHARCOAL }}>{AREA_GESTION[peor.area]}</b> ({peor.texto})</span>}
          <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 700, color: "#A94E16" }}>Ver paso a paso</span>
        </summary>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "12px 0 4px" }}>
          {h.areas.map(a => <span key={a.area} style={{ padding: "5px 11px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: a === peor ? "rgba(232,118,45,.14)" : "rgba(44,42,40,.06)", color: a === peor ? "#A94E16" : "#5C5853" }}>{AREA_GESTION[a.area]} · {a.texto}</span>)}
        </div>
        <div style={{ marginTop: 8 }}>
          {h.pasos.map((e, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: tel ? "minmax(0,1fr)" : "150px minmax(0,1fr) auto", gap: tel ? 2 : 14, padding: "9px 0", borderTop: "1px solid rgba(44,42,40,.07)", alignItems: "baseline" }}>
            <span style={{ fontSize: 12, color: "#8A847D", whiteSpace: "nowrap" }}>{new Date(e.at).toLocaleString("es-HN", { timeZone: "America/Tegucigalpa", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
            <span style={{ minWidth: 0 }}><span style={{ fontSize: 13.5, fontWeight: 700, color: CHARCOAL }}>{e.titulo}</span><span style={{ fontSize: 12.5, color: "#6E6862" }}> · {e.quien || "—"}{e.nota ? ` · ${e.nota}` : ""}</span></span>
            <span style={{ fontSize: 12, fontWeight: 700, color: e.esperaMs >= 2 * 86400000 ? "#B03024" : "#8A847D", whiteSpace: "nowrap" }}>{e.espero ? `${e.espero} después` : ""}</span>
          </div>)}
          <div style={{ display: "grid", gridTemplateColumns: tel ? "minmax(0,1fr)" : "150px minmax(0,1fr) auto", gap: tel ? 2 : 14, padding: "9px 0", borderTop: "1px solid rgba(44,42,40,.07)", alignItems: "baseline" }}>
            <span style={{ fontSize: 12, color: "#8A847D" }}>Hoy</span>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: CHARCOAL }}>Sigue como borrador en Finanzas</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: h.enFinanzasMs >= 2 * 86400000 ? "#B03024" : "#8A847D", whiteSpace: "nowrap" }}>{h.enFinanzas ? `lleva ${h.enFinanzas}` : ""}</span>
          </div>
        </div>
      </details>;
    })()}

    {/* DATOS PARA LA TRANSFERENCIA (19-nov-2026): grandes, con copiar y editables. */}
    <div style={{ ...CAJA, gap: 12, border: cuenta ? "1px solid rgba(44,42,40,.09)" : "1px solid rgba(138,90,0,.3)", background: cuenta ? "#fff" : "rgba(251,239,196,.3)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={TIT}>Datos para la transferencia</div>
        {cuenta && rv.prov && !editBanco && <span style={{ padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 800, color: rv.coincideMaestro ? C_VERDE.color : C_AMARILLO.color, background: rv.coincideMaestro ? C_VERDE.bg : C_AMARILLO.bg }}>{rv.coincideMaestro ? "✓ Igual al maestro de proveedores" : "Distinta al maestro de proveedores"}</span>}
        {puedeEnviar && !editBanco && <div style={{ marginLeft: "auto" }}><Btn small variant={cuenta ? "ghost" : "primary"} disabled={saving} onClick={abrirEditBanco}>{cuenta ? "Editar datos bancarios" : "Agregar la cuenta"}</Btn></div>}
      </div>
      {editBanco ? <div style={{ display: "grid", gridTemplateColumns: tel ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))", gap: 12 }}>
        <Input label="Banco *" list="borr-bancos" value={editBanco.bank} onChange={e => setEditBanco(p => ({ ...p, bank: e.target.value }))} placeholder={esSV ? "Ej: Banco Agrícola" : "Ej: BAC, Ficohsa, Atlántida"} style={{ fontSize: 15 }} />
        <datalist id="borr-bancos">{(esSV ? ["Banco Agrícola", "BAC", "Banco Cuscatlán", "Davivienda", "Banco de América Central", "Banco Promerica", "Banco Hipotecario"] : ["BAC", "Ficohsa", "Atlántida", "Banpaís", "Banco de Occidente", "Davivienda", "Banrural", "Lafise", "Promerica", "Banco Azteca", "Cuscatlán"]).map(b => <option key={b} value={b} />)}</datalist>
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <label style={LABEL_CP}>Tipo de cuenta</label>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{["Ahorro", "Cheques", "Corriente"].map(t => <span key={t}>{pill(t, String(editBanco.type).toLowerCase() === t.toLowerCase(), () => setEditBanco(p => ({ ...p, type: t })), CHARCOAL)}</span>)}</div>
        </div>
        <div style={{ gridColumn: "1/-1" }}><Input label="Número de cuenta *" value={editBanco.number} onChange={e => setEditBanco(p => ({ ...p, number: e.target.value }))} placeholder="Ej: 730123456" style={{ fontSize: 19, fontWeight: 800, fontFamily: "ui-monospace, Menlo, monospace", letterSpacing: ".04em" }} /></div>
        <Input label="A nombre de *" value={editBanco.holder} onChange={e => setEditBanco(p => ({ ...p, holder: e.target.value }))} style={{ fontSize: 15 }} />
        <Input label={ID_FISCAL} value={editBanco.rtn} onChange={e => setEditBanco(p => ({ ...p, rtn: e.target.value }))} style={{ fontSize: 15 }} />
        <label style={{ gridColumn: "1/-1", display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: CHARCOAL, cursor: "pointer" }}>
          <input type="checkbox" checked={!!editBanco.maestro} onChange={e => setEditBanco(p => ({ ...p, maestro: e.target.checked }))} style={{ width: 16, height: 16, accentColor: ORANGE }} />
          Guardarla también en el maestro de proveedores (la próxima compra ya viene con esta cuenta)
        </label>
        <div style={{ gridColumn: "1/-1", display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Btn small variant="ghost" disabled={saving} onClick={() => setEditBanco(null)}>Cancelar</Btn>
          <Btn small variant="success" disabled={saving} onClick={guardarBanco}>{saving ? "Guardando…" : "Guardar datos bancarios"}</Btn>
        </div>
      </div> : cuenta ? (() => {
        const campo = (k, label, v, { mono, grande, copiable, span, copia } = {}) => <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, gridColumn: span && !tel ? `span ${span}` : undefined, padding: "10px 12px", borderRadius: 12, background: "rgba(44,42,40,.035)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: "#8A847D", textTransform: "uppercase", letterSpacing: ".06em" }}>{label}</span>
            {copiable && v && <button type="button" onClick={() => copiar(k, copia ?? v)} style={{ marginLeft: "auto", background: copiado === k ? C_VERDE.bg : "#fff", color: copiado === k ? C_VERDE.color : CHARCOAL, border: "1px solid rgba(44,42,40,.12)", borderRadius: 999, padding: "3px 10px", fontSize: 11, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>{copiado === k ? "Copiado ✓" : "Copiar"}</button>}
          </div>
          <div style={{ fontSize: grande ? 22 : 16, fontWeight: 800, color: v ? CHARCOAL : C_AMARILLO.color, fontFamily: mono ? "ui-monospace, Menlo, monospace" : undefined, letterSpacing: mono ? ".03em" : undefined, overflowWrap: "anywhere", lineHeight: 1.2 }}>{v || "Falta"}</div>
        </div>;
        return <div style={{ display: "grid", gridTemplateColumns: tel ? "minmax(0,1fr)" : "repeat(4, minmax(0,1fr))", gap: 8 }}>
          {campo("banco", "Banco", purchase.providerBank)}
          {campo("tipo", "Tipo de cuenta", purchase.providerAccountType)}
          {campo("cuenta", "Número de cuenta", purchase.bacAccount, { mono: true, grande: true, copiable: true, span: 2 })}
          {campo("titular", "A nombre de", purchase.providerAccountHolder, { copiable: true, span: 2 })}
          {campo("rtn", ID_FISCAL, purchase.providerRTN || rv.prov?.rtn, { mono: true, copiable: true })}
          {campo("monto", "Monto a pagar", fmtL(purchase.amount), { copiable: true, copia: num(purchase.amount).toFixed(2) })}
        </div>;
      })() : <div style={{ fontSize: 14, color: C_AMARILLO.color, fontWeight: 700 }}>Vino sin datos bancarios.{puedeEnviar ? " Agregá la cuenta o usá una del maestro." : ""}</div>}
      {puedeEnviar && !editBanco && otrasCuentas.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", borderRadius: 12, background: "rgba(44,42,40,.04)" }}>
        <div style={{ fontSize: 11.5, color: "#6E6862", fontWeight: 700 }}>{cuenta ? "Otras cuentas en el maestro de proveedores" : "El maestro de proveedores sí la tiene"}</div>
        {otrasCuentas.map((b, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, flex: 1, minWidth: 0 }}><b>{b.bank || "Banco"}</b> · {b.type || ""} <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 700 }}>{b.number}</span>{b.holder ? ` · ${b.holder}` : ""}</span>
          <Btn small variant="ghost" disabled={saving} onClick={() => usarCuenta(b)}>Usar esta</Btn>
        </div>)}
      </div>}
    </div>

    <div style={{ display: "grid", gridTemplateColumns: tel ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))", gap: 14 }}>
      {/* Proveedor */}
      <div style={CAJA}>
        <div style={TIT}>Proveedor</div>
        {dato("Proveedor", <b>{purchase.provider}</b>)}
        {dato(ID_FISCAL, purchase.providerRTN || rv.prov?.rtn || <span style={{ color: "#8A847D" }}>—</span>)}
        {rv.prov && (rv.prov.contactName || (rv.prov.phones || []).length > 0) && dato("Contacto", [rv.prov.contactName, ...(rv.prov.phones || [])].filter(Boolean).join(" · "))}
        {rv.prov && dato("Pagos a cuenta", rv.prov.constanciaFile?.fileId ? "Tiene constancia" : rv.prov.sinConstancia ? <span style={{ color: "#A94E16", fontWeight: 700 }}>No tiene constancia · retener 1 % ({fmtL((Number(purchase.amount) || 0) * 0.01)})</span> : <span style={{ color: "#8A847D" }}>Sin constancia en el maestro</span>)}
        {dato("Cotización", <span>{purchase.quoteNumber ? <b>N° {purchase.quoteNumber}</b> : "Sin número"} {purchase.quoteFile && <button type="button" onClick={() => verArchivo(purchase.quoteFile)} style={{ background: "none", border: "none", color: "#1D5FAF", fontWeight: 700, cursor: "pointer", fontSize: 12.5, padding: 0, marginLeft: 6 }}>Ver PDF</button>}</span>)}
      </div>
      {/* La solicitud */}
      <div style={CAJA}>
        <div style={TIT}>La solicitud</div>
        {dato("Proyecto", <b>{projLabel(purchase.projectCode)}</b>)}
        {dato("Pidió", nombreDe(o.residente))}
        {o.fechaRequeridaObra && dato("En obra el", <b>{fmt(o.fechaRequeridaObra)}</b>)}
        {o.urgente && dato("Urgente", <span><span style={{ color: C_ROJO.color, fontWeight: 800 }}>Sí</span>{o.justificacionUrgencia ? ` · ${o.justificacionUrgencia}` : ""}</span>)}
        {quienCotizo && dato("Cotizó", quienCotizo)}
        {dato("Aprobó", <span><b>{o.aprobadoPor || "—"}</b>{o.aprobadoAt ? ` · ${fmtDT(o.aprobadoAt)}` : ""}</span>)}
        {sup.cot?.comentario && dato("Al aprobar", `"${sup.cot.comentario}"`)}
        {solNotas.map((n, i) => <div key={i}>{dato(i ? "" : "Notas", `"${n}"`, { fontStyle: "italic" })}</div>)}
        {!esSV && dato("Tasa usada", `L ${num(rv.tasaU).toFixed(2)} / $`)}
        {sup.cargando && <div style={{ fontSize: 11.5, color: "#8A847D" }}>Cargando la cotización de GeoSupply…</div>}
        {sup.error && <div style={{ fontSize: 11.5, color: C_AMARILLO.color }}>No pude leer GeoSupply; el P.U. se calcula con el borrador.</div>}
      </div>
    </div>

    {/* Ítems con su partida y el precio contra el presupuesto */}
    <div style={CAJA}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}><div style={TIT}>Ítems ({rv.filas.length})</div><span style={{ marginLeft: "auto", fontSize: 11.5, color: "#8A847D" }}>P.U. con {IMPUESTO.nombre}{esSV ? "" : ` · presupuesto a L ${num(rv.tasaU).toFixed(2)}`}</span></div>
      {!tel && rv.filas.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 96px 112px 112px 86px 118px", gap: 10, fontSize: 10.5, fontWeight: 800, color: "#8A847D", textTransform: "uppercase", letterSpacing: ".04em", padding: "0 0 4px", borderBottom: "1px solid rgba(44,42,40,.08)" }}>
        <span>Qué es · partida</span><span style={{ textAlign: "right" }}>Cantidad</span><span style={{ textAlign: "right" }}>P.U.</span><span style={{ textAlign: "right" }}>P.U. presup.</span><span style={{ textAlign: "right" }}>Precio</span><span style={{ textAlign: "right" }}>Monto</span>
      </div>}
      {rv.filas.map((fl, i) => {
        const det = detalleDe(fl.l.id);
        const cabeza = <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: CHARCOAL, overflowWrap: "anywhere" }}>{fl.queEs}</div>
          {det && det !== fl.queEs && <div style={{ fontSize: 11.5, color: "#6E6862" }}>Pidió: {det}</div>}
          <div style={{ fontSize: 11.5, color: fl.pa ? "#6E6862" : C_AMARILLO.color, fontWeight: fl.pa ? 500 : 700, overflowWrap: "anywhere" }}>Partida: {fl.partidaTxt}</div>
          {fl.parcial && <div style={{ fontSize: 11.5, color: "#6E6862" }}>Compra parcial: el resto sigue pendiente en GeoSupply</div>}
          {fl.justificacion && <div style={{ fontSize: 11.5, color: C_ROJO.color }}>Justificación de Compras: "{fl.justificacion}"</div>}
        </div>;
        const cantTxt = `${fl.cant.toLocaleString("es-HN", { maximumFractionDigits: 3 })} ${fl.l.unidad || ""}`.trim();
        if (tel) return <div key={fl.l.id || i} style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 0", borderTop: i ? "1px solid rgba(44,42,40,.07)" : "none" }}>
          {cabeza}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
            <span>{cantTxt} × {fmtL(fl.pu)}</span>{fl.puPresL > 0 && <span style={{ color: "#8A847D" }}>presup. {fmtL(fl.puPresL)}</span>}{chipSem(fl)}<b style={{ marginLeft: "auto", fontSize: 13 }}>{fmtL(fl.monto)}</b>
          </div>
        </div>;
        return <div key={fl.l.id || i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 96px 112px 112px 86px 118px", gap: 10, alignItems: "start", padding: "8px 0", borderTop: i ? "1px solid rgba(44,42,40,.07)" : "none", fontSize: 12.5 }}>
          {cabeza}
          <span style={{ textAlign: "right" }}>{cantTxt}</span>
          <span style={{ textAlign: "right" }}>{fmtL(fl.pu)}</span>
          <span style={{ textAlign: "right", color: "#6E6862" }}>{fl.puPresL > 0 ? fmtL(fl.puPresL) : "—"}</span>
          <span style={{ textAlign: "right" }}>{chipSem(fl)}</span>
          <b style={{ textAlign: "right" }}>{fmtL(fl.monto)}</b>
        </div>;
      })}
      {!rv.filas.length && <div style={{ fontSize: 12.5, color: "#6E6862", whiteSpace: "pre-line" }}>{purchase.description}</div>}
      {rv.filas.length > 0 && <div style={{ display: "flex", justifyContent: "flex-end", gap: 16, fontSize: 12.5, borderTop: "1px solid rgba(44,42,40,.12)", paddingTop: 8 }}>
        <span style={{ color: "#6E6862" }}>Suma de ítems <b style={{ color: CHARCOAL }}>{fmtL(rv.sumaLineas)}</b></span>
        {num(purchase.flete) > 0 && <span style={{ color: "#6E6862" }}>Flete <b style={{ color: CHARCOAL }}>{fmtL(purchase.flete)}</b></span>}
        <span style={{ color: "#6E6862" }}>Total a pagar <b style={{ color: CHARCOAL, fontSize: 14 }}>{fmtL(purchase.amount)}</b></span>
      </div>}
    </div>

    {/* Lo que le toca a cada partida */}
    {rv.impacto.length > 0 && <div style={CAJA}>
      <div style={TIT}>Partidas del presupuesto que toca</div>
      {rv.impacto.map(x => {
        const pres = x.disp?.presupuestoUSD || 0, antes = x.disp ? x.disp.disponibleUSD : null;
        const usado = x.disp ? Math.max(0, pres - antes) : 0;
        const pctUsado = pres > 0 ? Math.min(100, usado / pres * 100) : 0, pctEsta = pres > 0 ? Math.max(0, Math.min(100 - pctUsado, x.parteUSD / pres * 100)) : 0;
        const pasa = x.quedaUSD != null && x.quedaUSD < -0.005;
        return <div key={x.pid} style={{ display: "flex", flexDirection: "column", gap: 5, padding: "6px 0" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: CHARCOAL, minWidth: 0, flex: 1 }}>{x.pa ? [x.pa.solucion, x.pa.categoria, x.pa.nombre].filter(Boolean).join(" · ") : "Partida"}</span>
            <span style={{ fontSize: 12.5 }}>esta compra <b>{fmtL(x.parteL)}</b> <span style={{ color: "#8A847D" }}>≈ {fmtUSD(x.parteUSD)}</span></span>
          </div>
          {x.disp && pres > 0 && <div style={{ height: 7, borderRadius: 99, background: "rgba(44,42,40,.07)", overflow: "hidden", display: "flex" }}>
            <div style={{ width: `${pctUsado}%`, background: "#8A847D" }} /><div style={{ width: `${pasa ? 100 - pctUsado : pctEsta}%`, background: pasa ? C_ROJO.color : ORANGE_DARK }} />
          </div>}
          {x.disp && <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11.5, color: "#6E6862" }}>
            <span>Presupuesto {fmtUSD(pres)}</span><span>Ya usado {fmtUSD(usado)}</span><span>Disponible antes {fmtUSD(antes)}</span>
            <span style={{ color: pasa ? C_ROJO.color : C_VERDE.color, fontWeight: 800 }}>{pasa ? `Se pasa ${fmtUSD(-x.quedaUSD)}` : `Queda ${fmtUSD(x.quedaUSD)}`}</span>
          </div>}
        </div>;
      })}
      {purchase.sobregiroJustificacion && <div style={{ fontSize: 12, color: C_ULTRA.color }}>Justificación del sobregiro: "{purchase.sobregiroJustificacion}"</div>}
    </div>}

    <div style={{ ...CAJA, display: "grid", gridTemplateColumns: tel ? "minmax(0,1fr)" : "1fr 1fr", gap: 14 }}>
      <div style={{ ...TIT, gridColumn: "1/-1" }}>Lo que confirma Finanzas</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label style={LABEL_CP}>Condición de pago</label>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{pill("Contado", f.condicionPago !== "credito", () => { u("condicionPago", "contado"); if (f.destinoPago === "cxp") u("destinoPago", "normal"); })}{pill("Crédito", f.condicionPago === "credito", () => { u("condicionPago", "credito"); u("destinoPago", "cxp"); })}</div>
        {f.condicionPago === "credito" && <div style={{ display: "flex", gap: 6 }}>{pill("Un solo pago", f.tipoCredito !== "plan", () => u("tipoCredito", "unico"), CHARCOAL)}{pill("Plan de pagos", f.tipoCredito === "plan", () => u("tipoCredito", "plan"), CHARCOAL)}</div>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <Input label="Fecha en que se requiere el pago" type="date" value={f.fechaPagoRequerida} onChange={e => u("fechaPagoRequerida", e.target.value)} />
        {o.fechaRequeridaObra && <div style={{ fontSize: 11.5, color: "#6E6862" }}>Viene 2 días antes de que se necesite en obra ({fmt(o.fechaRequeridaObra)}).</div>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label style={LABEL_CP}>Va a</label>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{[["normal", "Normal"], ["prioridad", "Prioridades"], ["cxp", "Cuentas por pagar"]].map(([k, l]) => <span key={k}>{pill(l, f.destinoPago === k, () => u("destinoPago", k))}</span>)}</div>
      </div>
      <Select label="Responsable de cierre contable" options={[...new Set([...USERS.map(u2 => u2.label), ...(f.cierreResponsable ? [f.cierreResponsable] : [])])].sort()} value={f.cierreResponsable} onChange={e => u("cierreResponsable", e.target.value)} emptyLabel="Sin asignar" />
    </div>
    {dev !== null && <div style={{ ...CAJA, borderLeft: `3px solid ${C_AMARILLO.color}`, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={TIT}>Devolver a Compras</div>
      <div style={{ fontSize: 13, color: "#6E6862" }}>Vuelve a Ana para cotizar otra vez. Sale de Borradores y, cuando la reenvíe, el Coordinador la aprueba de nuevo.</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{["Hay un proveedor más barato", "Precio arriba del presupuesto", "La cotización está vencida", "Hay que cotizar con otro proveedor"].map(t => <span key={t}>{pill(t, dev === t, () => setDev(t))}</span>)}</div>
      <Textarea label="¿Por qué la devolvés? (Ana lo va a ver)" value={dev} onChange={e => setDev(e.target.value)} placeholder="Ej. Ferretería X la tiene a L 380 el rollo; cotizala con ellos" style={{ minHeight: 64 }} autoFocus />
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
        <Btn variant="ghost" onClick={() => setDev(null)} disabled={saving}>Cancelar</Btn>
        <Btn variant="danger" disabled={saving || dev.trim().length < 5} onClick={async () => { setSaving(true); const ok = await devolver(purchase, dev); setSaving(false); if (ok) setModal(null); }}>{saving ? "…" : "Devolver a Compras"}</Btn>
      </div>
    </div>}
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
      <Btn variant="ghost" onClick={() => setModal(null)} disabled={saving}>Cerrar</Btn>
      {puedeEnviar && devolver && dev === null && <Btn variant="danger" onClick={() => setDev("")} disabled={saving}>Devolver a Compras</Btn>}
      {puedeEnviar && <Btn variant="ghost" onClick={guardar} disabled={saving || !cambio}>Guardar cambios</Btn>}
      {puedeEnviar && <Btn variant="success" onClick={enviarAhora} disabled={saving}>{saving ? "…" : "Enviar a Tesorería"}</Btn>}
    </div>
  </div>;
}

// ── MachineFormImpl (GeoMachinery, portado el 28-sep-2026 desde el viejo
// MachinesModule — misma lógica, estética nueva). A NIVEL DE MÓDULO: dentro
// del componente se remontaba y perdía la foto a medio subir.
function MachineFormImpl({ machine, setModal, upsertMachine, deleteMachine }) {
  const [f, setF] = useState(machine || {
    id: "",
    tipo: "maquina",            // "maquina" | "compresor"
    nombre: "",
    diametroTipo: "",           // "pequeño" | "grande" | "" (solo aplica si tipo=maquina)
    diametroNotas: "",          // texto libre opcional (solo aplica si tipo=maquina)
    foto: null,
  });
  const [saving, setSaving] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const isEdit = !!machine;
  return <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
      <Select label="Tipo *" options={[{ value: "maquina", label: "Máquina" }, { value: "compresor", label: "Compresor" }]} emptyLabel="—" value={f.tipo} onChange={e => u("tipo", e.target.value)} />
      <Input label="Nombre *" value={f.nombre} onChange={e => u("nombre", e.target.value)} placeholder="Ej: Perforadora #3, Compresor Atlas Copco" />
    </div>
    {f.tipo === "maquina" && <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
      <Select label="Diámetro" options={[{ value: "pequeño", label: "Pequeño" }, { value: "grande", label: "Grande" }]} emptyLabel="—" value={f.diametroTipo || ""} onChange={e => u("diametroTipo", e.target.value)} />
      <Input label="Notas del diámetro (opcional)" value={f.diametroNotas || ""} onChange={e => u("diametroNotas", e.target.value)} placeholder="Ej: 76mm HQ, 96mm PQ" />
    </div>}
    <FileSlot label="Foto de la máquina (opcional)" file={f.foto} canUpload accent={ORANGE} onUpload={fd => u("foto", fd)} onRemove={() => u("foto", null)} />
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 12, borderTop: "1px solid #E2E8F0", alignItems: "center" }}>
      <div>
        {isEdit && deleteMachine && <Btn small variant="danger" onClick={async () => {
          if (!confirm(`¿Eliminar la máquina "${f.nombre}"? Esta acción no se puede deshacer.`)) return;
          const ok = await deleteMachine(f.id);
          if (ok === false) return alert("⚠️ No se pudo eliminar en la nube. Reintentá.");
          setModal(null);
        }}>Eliminar máquina</Btn>}
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <Btn variant="ghost" onClick={() => setModal(null)} disabled={saving}>Cancelar</Btn>
        <Btn variant="success" disabled={saving} onClick={async () => {
          if (!f.nombre?.trim()) return alert("El nombre es obligatorio");
          if (!f.tipo) return alert("Seleccioná el tipo (máquina o compresor)");
          setSaving(true);
          try {
            const ok = await upsertMachine({ ...f, nombre: f.nombre.trim() });
            if (ok === false) return alert("⚠️ No se pudo guardar en la nube. Reintentá.");
            setModal(null);
          } finally { setSaving(false); }
        }}>{saving ? "Guardando…" : (isEdit ? "Guardar" : "Crear máquina")}</Btn>
      </div>
    </div>
  </div>;
}

// ── PaymentFormImpl: nivel de modulo (mismo motivo que los anteriores) ──
// 9-dic-2026 (Gerson): el proveedor NO tiene constancia de pagos a cuenta → se le
// retiene el 1 %. Lo marca Jorge (o quien maneja proveedores) en el maestro.
function AvisoRetencion1({ monto }) {
  const m = Number(monto) || 0;
  return <div style={{ background: "rgba(232,118,45,.08)", border: "1px solid rgba(232,118,45,.35)", borderRadius: 10, padding: "10px 14px", fontSize: 12.5, color: "#7A3A10", lineHeight: 1.45 }}>
    <b>Proveedor sin constancia de pagos a cuenta:</b> retener el 1 % ({fmtL(m * 0.01)}). A transferir: <b>{fmtL(m - m * 0.01)}</b>.
  </div>;
}
function PaymentFormImpl({ purchase, setModal, addAudit, updatePurchase, sinConstancia = false }) {
  const [f, setF] = useState({
    paymentMethod: purchase.paymentMethod || "Transferencia BAC",
    paymentDate: purchase.paymentDate || hoyISO(),
    treasuryNotes: purchase.treasuryNotes || "",
    receiptFile: purchase.receiptFile || null,
  });
  const [saving, setSaving] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));

  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ background: "#F3E9DC", border: "1px solid #DCC9B0", borderRadius: 10, padding: 14 }}>
      <div style={{ fontSize: 12, color: "#92400E", fontWeight: 700, marginBottom: 4 }}>DETALLE DE LA SOLICITUD</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13 }}>
        <div><b>Proveedor:</b> {purchase.provider}</div>
        <div><b>Proyecto:</b> {projLabel(purchase.projectCode)}</div>
        <div><b>Descripcion:</b> {purchase.description}</div>
        <div><b>Monto:</b> <span style={{ color: "#059669", fontWeight: 700, fontSize: 15 }}>{fmtL(purchase.amount)}</span></div>
        <div><b>N° Cotizacion:</b> {purchase.quoteNumber || "—"}</div>
        <div><b>Aprobado por:</b> {purchase.opsResponsible || "—"}</div>
      </div>
    </div>
    {sinConstancia && <AvisoRetencion1 monto={purchase.amount} />}

    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
      <Select label="Metodo de pago" options={PAYMENT_METHODS} value={f.paymentMethod} onChange={e => u("paymentMethod", e.target.value)} />
      <Input label="Fecha del pago" type="date" value={f.paymentDate} onChange={e => u("paymentDate", e.target.value)} />
    </div>

    <FileSlot
      label="🧾 Adjuntar transferencia (foto, PDF o Excel)"
      file={f.receiptFile}
      canUpload
      accent="#059669"
      onUpload={fd => u("receiptFile", fd)}
      onRemove={() => u("receiptFile", null)}
    />

    <Textarea label="Notas de Tesoreria" value={f.treasuryNotes} onChange={e => u("treasuryNotes", e.target.value)} placeholder="Observaciones, descuentos aplicados, retenciones, etc." />

    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
      <Btn variant="ghost" onClick={() => setModal(null)} disabled={saving}>Cancelar</Btn>
      <Btn variant="success" disabled={saving} onClick={async () => {
        if (!f.paymentMethod || !f.paymentDate) return alert("Seleccione metodo y fecha de pago");
        const hasReceipt = !!f.receiptFile;
        console.group(`[PaymentForm] Registrar pago ${purchase.id}`);
        console.log("Method:", f.paymentMethod, "| Date:", f.paymentDate, "| hasReceipt:", hasReceipt);
        if (hasReceipt) console.log("Receipt file:", f.receiptFile?.name, "size:", f.receiptFile?.size, "type:", f.receiptFile?.type);
        setSaving(true);
        try {
          // SERVICIO DE PROVEEDOR (23-sep-2026): al pagarse queda CERRADO sin
          // ficha — exactamente lo que hacía a mano el botón "Sin ficha" de
          // Ana, pero automático. Así todos los tableros (Por coordinar, Por
          // cerrar contable, Supply Chain, el candado de Logística) lo leen
          // como ya resuelto sin tocar su lógica. Solo si la entrega todavía
          // no avanzó: nunca pisa una ficha adjunta ni una entrega del
          // proveedor ya en curso.
          // La regla vive en abonos.js (`cierreServicioAlPagar`) porque el
          // último abono que completa un pago parcial la aplica igual.
          const srv = cierreServicioAlPagar(purchase, new Date().toISOString());
          const esServicio = srv.esServicio;
          const rec = {
            ...purchase, ...f,
            status: hasReceipt ? "finalizado" : "pagado",
            treasuryStatus: "pagada",
            deliveryStatus: srv.deliveryStatus,
            delivery: srv.delivery,
            paidAt: new Date(f.paymentDate).toISOString(),
            finalizedAt: hasReceipt ? new Date().toISOString() : purchase.finalizedAt || null,
          };
          const note = hasReceipt
            ? `Pago ${f.paymentMethod} registrado con comprobante — FINALIZADA`
            : `Pago ${f.paymentMethod} registrado sin comprobante`;
          let saved = addAudit(rec, "paid", note);
          if (esServicio) saved = addAudit(saved, "closed_no_ficha", "Servicio de proveedor: pasa directo a Por cerrar contable (no se coordina ni lleva ficha)");
          if (srv.sinLogistica) saved = addAudit(saved, "closed_no_logistics", "GeoMachinery: pasa directo a Accounting al pagar (la coordina Fernando, sin logística)");
          console.log("Llamando updatePurchase...");
          const ok = await updatePurchase(saved);
          console.log("updatePurchase devolvio:", ok);
          if (!ok) {
            alert("⚠️ El pago NO se sincronizo a la nube.\n\nAbri la consola del navegador (Cmd+Option+I) y revisa que dice. Reintenta el guardado o avisame que pasa.");
            return;
          }
          setModal({ t: "detail", d: saved });
          setTimeout(() => alert(hasReceipt
            ? "✓ Pago registrado y comprobante adjuntado. Solicitud FINALIZADA."
            : "✓ Pago registrado. Podes adjuntar el comprobante mas tarde desde el detalle."
          ), 100);
        } catch (err) {
          console.error("Error en Registrar pago:", err);
          alert(`❌ Error registrando pago: ${err?.message || err}\n\nMira la consola del navegador para detalles.`);
        } finally {
          setSaving(false);
          console.groupEnd();
        }
      }}>{saving ? "💾 Guardando..." : "💰 Registrar pago"}</Btn>
    </div>
  </div>;
}

// ─────────────────────────────────────────────────────────────────────────
// AbonoFormImpl (17-oct-2026, pedido de Christian): registrar un ABONO
// (pago parcial) a una solicitud, con su comprobante OBLIGATORIO. La
// solicitud se cierra sola cuando la suma de abonos cubre el total
// (estadoTrasAbonos de abonos.js). Modo "convertir": una solicitud que se
// registró como pagada completa pero en realidad solo lleva una parte — el
// pago que ya tiene pasa a ser el abono 1 con su comprobante.
// Vive a nivel de módulo (mismo motivo que los demás forms: dentro del
// componente se remonta con cada refresh y se pierde lo escrito).
// ─────────────────────────────────────────────────────────────────────────
function AbonoFormImpl({ purchase, modo = "nuevo", setModal, addAudit, updatePurchase, userName, sinConstancia = false }) {
  const convertir = modo === "convertir";
  const base = convertir ? { ...purchase, abonos: [] } : purchase;
  const falta = saldoDe(base);
  const nAbonos = abonosVigentes(base).length;
  const [f, setF] = useState({
    // Pago parcial (11-nov-2026): si Finanzas pidió solo una parte, arranca con lo pedido.
    monto: convertir ? String(num(purchase.amount)) : String(pagoSolicitadoDe(base) || falta),
    fecha: convertir ? (String(purchase.paymentDate || "").slice(0, 10) || hoyISO()) : hoyISO(),
    metodo: (convertir && purchase.paymentMethod) || purchase.paymentMethod || "Transferencia BAC",
    comprobante: convertir ? (purchase.receiptFile || null) : null,
    nota: "",
  });
  const [saving, setSaving] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const monto = r2(num(f.monto));
  const quedaria = r2(Math.max(0, falta - monto));
  const completa = monto > 0 && quedaria <= 1;
  const error = validarAbono(base, { monto, fecha: f.fecha, comprobante: f.comprobante });

  const guardar = async () => {
    if (error) return alert(error);
    setSaving(true);
    try {
      // 1) El comprobante va a su propia fila (cp-file-<id>): dentro del array
      //    de abonos el extractFiles del guardado no lo vería y la solicitud
      //    excedería el límite de Supabase.
      let ref = null;
      const c = f.comprobante;
      if (c.fileId) {
        ref = { fileId: c.fileId, name: c.name, type: c.type, size: c.size };
      } else {
        const fileId = uid();
        const okFile = await store.set(fileKey(fileId), { name: c.name, type: c.type, size: c.size, dataUrl: c.dataUrl });
        if (!okFile) {
          alert("⚠️ No se pudo subir el comprobante a la nube. Revisá la conexión y volvé a intentar.\n\nNo se guardó el abono.");
          return;
        }
        ref = { fileId, name: c.name, type: c.type, size: c.size };
      }

      // 2) Abono nuevo + estado de la solicitud según TODOS sus abonos
      const ahora = new Date().toISOString();
      const abono = { id: uid(), monto, fecha: f.fecha, metodo: f.metodo, comprobante: ref, nota: f.nota.trim(), registradoPor: userName || "", registradoAt: ahora };
      // Lo pedido por Finanzas baja con el abono (si se cubrió, queda esperando el siguiente pedido).
      const conAbono = { ...base, abonos: [...todosLosAbonos(base), abono], ...(usaPagosParciales(base) ? { pagoSolicitado: solicitadoTrasAbono(base, monto) } : {}) };
      const { rec, completo, esServicio, sinLogistica, recienCompletada } = estadoTrasAbonos(conAbono, ahora);
      const n = abonosVigentes(rec).length;
      const resumen = `abonado ${fmtL(totalAbonado(rec))} de ${fmtL(rec.amount)}${completo ? "" : ` — falta ${fmtL(saldoDe(rec))}`}`;
      let saved = addAudit(rec, convertir ? "pago_a_abonos" : "abono", convertir
        ? `El pago registrado pasa a ser el abono 1 (${fmtL(monto)}, ${f.metodo}) — ${resumen}`
        : `Abono ${n} de ${fmtL(monto)} (${f.metodo}) — ${resumen}`);
      if (completo && recienCompletada) saved = addAudit(saved, "paid", `Pago completado con ${n} abono${n === 1 ? "" : "s"} — FINALIZADA`);
      if (completo && recienCompletada && esServicio) saved = addAudit(saved, "closed_no_ficha", "Servicio de proveedor: pasa directo a Por cerrar contable (no se coordina ni lleva ficha)");
      if (completo && recienCompletada && sinLogistica) saved = addAudit(saved, "closed_no_logistics", "GeoMachinery: pasa directo a Accounting al pagar (la coordina Fernando, sin logística)");

      // 3) Guardado robusto (sP: getCloud + merge + verify)
      const ok = await updatePurchase(saved);
      if (!ok) {
        alert("⚠️ El abono NO se sincronizó a la nube. Reintentá en unos segundos (lo que escribiste sigue acá).");
        return;
      }
      setModal({ t: "detail", d: saved });
      setTimeout(() => alert(completo
        ? `✓ Abono registrado. Con ${n} abono${n === 1 ? "" : "s"} se completó el pago: la solicitud quedó FINALIZADA.`
        : esperandoPedidoDePago(saved)
          ? `✓ Abono registrado. De la cuenta faltan ${fmtL(saldoDe(saved))}, pero por ahora no hay otro pago pedido: queda esperando que Finanzas pida el siguiente.`
          : `✓ Abono registrado. Falta ${fmtL(saldoDe(saved))}; la solicitud sigue pendiente de pago en Tesorería.`), 100);
    } catch (err) {
      console.error("Error registrando abono:", err);
      alert(`❌ Error registrando el abono: ${err?.message || err}`);
    } finally {
      setSaving(false);
    }
  };

  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {sinConstancia && !convertir && <AvisoRetencion1 monto={monto || falta} />}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px,1fr))", gap: 10 }}>
      {[
        ["Monto de la solicitud", fmtL(purchase.amount), CHARCOAL],
        [convertir ? "Ya abonado" : `Abonado (${nAbonos} abono${nAbonos === 1 ? "" : "s"})`, fmtL(totalAbonado(base)), "#059669"],
        ["Falta pagar", fmtL(falta), C_AMARILLO.color],
        ...(!convertir && usaPagosParciales(base) ? [["Se pide pagar ahora", pagoSolicitadoDe(base) ? fmtL(pagoSolicitadoDe(base)) : "Nada pedido", "#A94E16"]] : []),
      ].map(([l, v, c]) => <div key={l} style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "10px 12px" }}>
        <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>{l}</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: c, marginTop: 2 }}>{v}</div>
      </div>)}
    </div>

    {convertir && <div style={{ background: C_AMARILLO.bg, border: "1px solid rgba(146,64,14,.25)", borderRadius: 10, padding: 12, fontSize: 13, color: "#78350F", lineHeight: 1.45 }}>
      Esta solicitud se registró como <b>pagada completa</b>. Poné cuánto se pagó <b>de verdad</b> con ese pago: pasa a ser el <b>abono 1</b> con su comprobante, y lo que falte queda pendiente para los siguientes abonos.
      {!completa && monto > 0 && <> La solicitud vuelve a <b>pendiente de pago</b> en Tesorería con saldo de <b>{fmtL(quedaria)}</b> y no aparece en Por coordinar ni en Entregas hasta que se complete el pago.</>}
    </div>}

    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 14 }}>
      <Input label={convertir ? `Monto pagado con ese pago (${MONEDA})` : `Monto del abono (${MONEDA})`} type="number" min="0" step="0.01" value={f.monto} onChange={e => u("monto", e.target.value)} />
      <Input label="Fecha del abono" type="date" value={f.fecha} onChange={e => u("fecha", e.target.value)} />
      <Select label="Método" options={PAYMENT_METHODS} value={f.metodo} onChange={e => u("metodo", e.target.value)} />
    </div>
    {!convertir && falta > 0 && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: -6 }}>
      {pagoSolicitadoDe(base) > 0 && pagoSolicitadoDe(base) < falta && <button type="button" onClick={() => u("monto", String(pagoSolicitadoDe(base)))} style={{ background: "none", border: "1px solid rgba(232,118,45,.45)", borderRadius: 999, padding: "3px 10px", fontSize: 11.5, fontWeight: 700, color: "#A94E16", cursor: "pointer", fontFamily: "inherit" }}>Lo que pidió Finanzas ({fmtL(pagoSolicitadoDe(base))})</button>}
      <button type="button" onClick={() => u("monto", String(falta))} style={{ background: "none", border: "1px solid #CBD5E1", borderRadius: 999, padding: "3px 10px", fontSize: 11.5, fontWeight: 700, color: "#475569", cursor: "pointer", fontFamily: "inherit" }}>Todo lo que falta ({fmtL(falta)})</button>
    </div>}

    <FileSlot
      label="🧾 Comprobante de la transferencia (obligatorio)"
      file={f.comprobante}
      canUpload
      accent="#059669"
      onUpload={fd => u("comprobante", fd)}
      onRemove={() => u("comprobante", null)}
    />

    <Textarea label="Nota (opcional)" value={f.nota} onChange={e => u("nota", e.target.value)} placeholder="Ej. segundo abono acordado con el proveedor" />

    {monto > 0 && !error && <div style={{ background: completa ? "#ECFDF5" : "#F8FAFC", border: `1px solid ${completa ? "#6EE7B7" : "#E2E8F0"}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, color: completa ? "#065F46" : "#334155", fontWeight: 600 }}>
      {completa
        ? "Con este abono se completa el pago: la solicitud queda FINALIZADA."
        : `Después de este abono faltará ${fmtL(quedaria)}. La solicitud sigue pendiente de pago.`}
    </div>}
    {error && monto > 0 && <div style={{ fontSize: 12.5, color: C_ROJO.color, fontWeight: 700 }}>{error}</div>}

    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
      <Btn variant="ghost" onClick={() => setModal({ t: "detail", d: purchase })} disabled={saving}>Cancelar</Btn>
      <Btn variant="success" disabled={saving || !!error} onClick={guardar}>{saving ? "Guardando..." : convertir ? "Pasar a abonos" : "Registrar abono"}</Btn>
    </div>
  </div>;
}

// ─────────────────────────────────────────────────────────────────────────
// PedirPagoFormImpl (11-nov-2026, pedido de Christian): pedirle a la Lic.
// Carolina el SIGUIENTE pago parcial de una solicitud ya aprobada ("la cuenta
// es de un millón; ahora pido 200 mil, después otros 300…"). También sirve
// para pasar a pagos parciales una solicitud que se aprobó por el total, o
// para corregir lo pedido mientras todavía no se paga. La solicitud vuelve a
// "Pendiente Lic. Carolina" y, si va a Cuentas por pagar, se programa ese pago.
// ─────────────────────────────────────────────────────────────────────────
function PedirPagoFormImpl({ purchase, setModal, addAudit, updatePurchase, userName, encolarPago }) {
  const vigente = pagoSolicitadoDe(purchase) > 0 ? purchase.pagoSolicitado : null;
  const falta = saldoDe(purchase);
  const [f, setF] = useState({
    monto: vigente ? String(pagoSolicitadoDe(purchase)) : "",
    nota: vigente?.nota || "",
    fecha: vigente?.fechaRequerida || purchase.fechaPagoRequerida || "",
  });
  const [saving, setSaving] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const monto = r2(num(f.monto));
  const error = validarPagoSolicitado(purchase, monto);
  const historial = (purchase.solicitudesPago || []).filter(Boolean);

  const guardar = async () => {
    if (error) return alert(error);
    setSaving(true);
    try {
      const ahora = new Date().toISOString();
      const sol = { id: vigente?.id || uid(), monto, nota: f.nota.trim(), fechaRequerida: f.fecha || "", por: userName || "", at: ahora };
      const hist = vigente ? historial.map(h => h.id === sol.id ? sol : h) : [...historial, sol];
      if (!hist.some(h => h.id === sol.id)) hist.push(sol);
      const rec = { ...purchase, pagosParciales: true, pagoSolicitado: sol, solicitudesPago: hist, treasuryStatus: "pendiente",
        ...(f.fecha ? { fechaPagoRequerida: f.fecha } : {}) };
      const nPedido = hist.findIndex(h => h.id === sol.id) + 1;
      const saved = addAudit(rec, "pago_solicitado", `${vigente ? "Pedido de pago corregido" : `Pedido de pago ${nPedido}`}: ${fmtL(monto)} de ${fmtL(purchase.amount)} (falta ${fmtL(falta)})${sol.nota ? ` — ${sol.nota}` : ""}`);
      const ok = await updatePurchase(saved);
      if (ok === false) return;
      const donde = encolarPago ? await encolarPago(saved) : null;
      setModal({ t: "detail", d: saved });
      setTimeout(() => alert(`✓ Se le pidió a la Lic. Carolina pagar ${fmtL(monto)}.${donde ? `\n\nQuedó en ${donde}${sol.fechaRequerida ? ` para el ${sol.fechaRequerida}` : ""}.` : ""}`), 100);
    } finally { setSaving(false); }
  };

  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px,1fr))", gap: 10 }}>
      {[["Cuenta completa", fmtL(purchase.amount), CHARCOAL],
        ["Ya pagado", fmtL(totalAbonado(purchase)), "#059669"],
        ["Falta pagar", fmtL(falta), C_AMARILLO.color]].map(([l, v, c]) => <div key={l} style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "10px 12px" }}>
        <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>{l}</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: c, marginTop: 2 }}>{v}</div>
      </div>)}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px,1fr))", gap: 14 }}>
      <Input label={`Se pide pagar ahora (${MONEDA})`} type="number" min="0" step="0.01" value={f.monto} onChange={e => u("monto", e.target.value)} />
      <Input label="Fecha en que se requiere (opcional)" type="date" value={f.fecha} onChange={e => u("fecha", e.target.value)} />
    </div>
    {falta > 0 && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: -6 }}>
      <button type="button" onClick={() => u("monto", String(falta))} style={{ background: "none", border: "1px solid #CBD5E1", borderRadius: 999, padding: "3px 10px", fontSize: 11.5, fontWeight: 700, color: "#475569", cursor: "pointer", fontFamily: "inherit" }}>Todo lo que falta ({fmtL(falta)})</button>
    </div>}
    <Textarea label="Nota para la Lic. (opcional)" value={f.nota} onChange={e => u("nota", e.target.value)} placeholder="Ej. segundo abono acordado con el proveedor" />
    {monto > 0 && !error && <div style={{ background: C_NARANJA_CHIP.bg, border: "1px solid rgba(232,118,45,.28)", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#A94E16", fontWeight: 600 }}>
      La Lic. va a ver que de esta cuenta se pide pagar ahora <b>{fmtL(monto)}</b>. Después de pagarlo faltarán <b>{fmtL(Math.max(0, falta - monto))}</b>.
    </div>}
    {error && monto > 0 && <div style={{ fontSize: 12.5, color: C_ROJO.color, fontWeight: 700 }}>{error}</div>}
    {historial.length > 0 && <div style={{ fontSize: 12, color: "#64748b" }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>Pedidos anteriores</div>
      {historial.map((h, i) => <div key={h.id}>Pedido {i + 1}: {fmtL(h.monto)}{h.por ? ` · ${h.por}` : ""}{h.at ? ` · ${fmtCorta(h.at.slice(0, 10)) || h.at.slice(0, 10)}` : ""}</div>)}
    </div>}
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
      <Btn variant="ghost" onClick={() => setModal({ t: "detail", d: purchase })} disabled={saving}>Cancelar</Btn>
      <Btn variant="success" disabled={saving || !!error} onClick={guardar}>{saving ? "Guardando..." : vigente ? "Corregir lo pedido" : "Pedir este pago"}</Btn>
    </div>
  </div>;
}

// ─────────────────────────────────────────────────────────────────────────
// ProviderFormImpl: form de proveedor (CRUD)
// ─────────────────────────────────────────────────────────────────────────
function ProviderFormImpl({ provider, setModal, upsertProvider, deleteProvider, subirConstanciaProveedor }) {
  const [f, setF] = useState(provider || {
    id: "",
    name: "",
    rtn: "",
    phones: [""],
    bankAccounts: [{ bank: "", type: "", number: "", holder: "" }],
    contactName: "",
    contactEmail: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const u = (k, v) => setF(p => ({ ...p, [k]: v }));
  const isEdit = !!provider;
  const [visor, setVisor] = useState(null); // constancia de pagos a cuenta (visor en la app)

  const setPhone = (idx, v) => setF(p => ({ ...p, phones: p.phones.map((x, i) => i === idx ? v : x) }));
  const addPhone = () => setF(p => ({ ...p, phones: [...(p.phones || []), ""] }));
  const removePhone = (idx) => setF(p => ({ ...p, phones: p.phones.filter((_, i) => i !== idx) }));

  const setBank = (idx, k, v) => setF(p => ({ ...p, bankAccounts: p.bankAccounts.map((b, i) => i === idx ? { ...b, [k]: v } : b) }));
  const addBank = () => setF(p => ({ ...p, bankAccounts: [...(p.bankAccounts || []), { bank: "", type: "", number: "", holder: "" }] }));
  const removeBank = (idx) => setF(p => ({ ...p, bankAccounts: p.bankAccounts.filter((_, i) => i !== idx) }));

  return <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <div style={{ background: "#EFF6FF", border: "1px solid #93C5FD", borderRadius: 10, padding: 12, fontSize: 12, color: "#1E40AF" }}>
      💡 Esta info se usa para que el equipo (Ana) coordine retiros con el proveedor y para que al crear una nueva solicitud se rellenen automaticamente los datos bancarios.
    </div>

    {/* Datos generales */}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
      <Input label="Nombre del proveedor *" value={f.name} onChange={e => u("name", e.target.value)} placeholder="Razon social o nombre comercial" />
      <Input label={ID_FISCAL} value={f.rtn || ""} onChange={e => u("rtn", e.target.value)} placeholder={esSV ? "0614-010190-101-2" : "0801-1990-12345"} />
      <Input label="Persona de contacto" value={f.contactName} onChange={e => u("contactName", e.target.value)} placeholder="Ej: Ing. Juan Perez" />
      <Input label="Email" value={f.contactEmail} onChange={e => u("contactEmail", e.target.value)} placeholder="contacto@proveedor.com" />
    </div>

    {/* Telefonos */}
    <div>
      <div style={{ fontSize: 11, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>📞 Telefonos</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {(f.phones || []).map((ph, i) => (
          <div key={i} style={{ display: "flex", gap: 8 }}>
            <input style={{ ...CTRL_CP, flex: 1 }} value={ph} onChange={e => setPhone(i, e.target.value)} placeholder={`Telefono ${i + 1}`} />
            {(f.phones.length > 1) && <Btn small variant="danger" onClick={() => removePhone(i)}>×</Btn>}
          </div>
        ))}
        <Btn small variant="ghost" onClick={addPhone}>+ Agregar telefono</Btn>
      </div>
    </div>

    {/* Cuentas bancarias — 4 campos por cuenta (Banco, Tipo, Titular, Numero) */}
    <div>
      <div style={{ fontSize: 11, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>🏦 Cuentas bancarias</div>
      <div style={{ fontSize: 11, color: "#94A3B8", marginBottom: 8, fontStyle: "italic" }}>
        Estos datos se cargan automaticamente al crear una nueva solicitud con este proveedor.
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {(f.bankAccounts || []).map((b, i) => (
          <div key={i} style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5 }}>
                Cuenta {i + 1}{i === 0 ? " (principal)" : ""}
              </div>
              {(f.bankAccounts.length > 1) && <Btn small variant="danger" onClick={() => removeBank(i)}>× Eliminar</Btn>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <Input label="Banco" value={b.bank} onChange={e => setBank(i, "bank", e.target.value)} placeholder={esSV ? "Ej: Banco Agrícola, BAC, Cuscatlán" : "Ej: BAC, Ficohsa, Atlantida"} />
              <Input label="Tipo de cuenta" value={b.type} onChange={e => setBank(i, "type", e.target.value)} placeholder="Ahorro / Cheques" />
              <Input label="Titular de la cuenta" value={b.holder} onChange={e => setBank(i, "holder", e.target.value)} placeholder="Nombre del titular" />
              <Input label="Numero de cuenta" value={b.number} onChange={e => setBank(i, "number", e.target.value)} placeholder="Ej: 10-251-000123" />
            </div>
          </div>
        ))}
        <Btn small variant="ghost" onClick={addBank}>+ Agregar otra cuenta bancaria</Btn>
      </div>
    </div>

    {/* CONSTANCIA DE PAGOS A CUENTA (19-ago-2026, pedido de Gerson):
        Contabilidad la exige en cada paquete de cierre. Se sube UNA VEZ por
        proveedor y el sistema la adjunta sola a todos sus paquetes — así Ana
        y Fernando dejan de buscarla en sus archivos cada vez. */}
    <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 10, padding: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: "#065F46", marginBottom: 4 }}>🏦 Constancia de pagos a cuenta (PDF)</div>
      <div style={{ fontSize: 11.5, color: "#047857", marginBottom: 8 }}>
        Se adjunta AUTOMÁTICAMENTE al paquete de cierre contable de todas las compras de este proveedor. Subila una sola vez.
      </div>
      {f.constanciaFile?.fileId
        ? <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#065F46" }}>✓ {f.constanciaFile.name}</span>
            <Btn small variant="ghost" onClick={async () => {
              try { const full = await store.get(fileKey(f.constanciaFile.fileId)); if (!full?.dataUrl) return alert("No se pudo cargar."); setVisor({ ...full, name: full.name || f.constanciaFile.name }); } catch (e) { alert("Error: " + e.message); }
            }}>👁 Ver</Btn>
            <Btn small variant="danger" onClick={() => { if (confirm("¿Quitar la constancia de este proveedor?\n\nDejará de adjuntarse a los paquetes de cierre.")) u("constanciaFile", null); }}>× Quitar</Btn>
          </div>
        : <div>
            <input type="file" accept=".pdf,image/*" id="prov-constancia" style={{ display: "none" }}
              onChange={async (e) => {
                const file = e.target.files?.[0]; if (!file) return; e.target.value = "";
                const ref = await subirConstanciaProveedor(file);
                if (ref) u("constanciaFile", ref);
              }} />
            <label htmlFor="prov-constancia" style={{ display: "inline-block", background: "#059669", color: "#fff", padding: "8px 14px", borderRadius: 8, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>📎 Subir constancia (PDF)</label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 12.5, color: "#7A3A10", fontWeight: 700, cursor: "pointer" }}>
              <input type="checkbox" checked={!!f.sinConstancia} onChange={e => setF(p => ({ ...p, sinConstancia: e.target.checked, sinConstanciaAt: e.target.checked ? new Date().toISOString() : null }))} />
              El proveedor NO tiene constancia de pagos a cuenta (se le retiene el 1 %)
            </label>
          </div>}
    </div>

    <Textarea label="Notas internas" value={f.notes} onChange={e => u("notes", e.target.value)} placeholder="Cualquier observacion: horarios, persona de planta, condiciones especiales..." />

    {/* Botones */}
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 12, borderTop: "1px solid #E2E8F0", alignItems: "center" }}>
      <div>
        {isEdit && deleteProvider && <Btn small variant="danger" onClick={async () => {
          if (!confirm(`¿Eliminar proveedor "${f.name}"? Esta accion no se puede deshacer.`)) return;
          await deleteProvider(f.id);
          setModal(null);
        }}>🗑 Eliminar proveedor</Btn>}
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <Btn variant="ghost" onClick={() => setModal(null)} disabled={saving}>Cancelar</Btn>
        <Btn variant="success" disabled={saving} onClick={async () => {
          if (!f.name?.trim()) return alert("El nombre del proveedor es obligatorio");
          setSaving(true);
          try {
            // Limpiar phones y bankAccounts vacios
            const cleanPhones = (f.phones || []).map(s => s.trim()).filter(Boolean);
            const cleanBanks = (f.bankAccounts || []).filter(b => b.bank?.trim() || b.number?.trim());
            await upsertProvider({ ...f, name: f.name.trim(), phones: cleanPhones, bankAccounts: cleanBanks, autoImported: false });
            setModal(null);
          } finally {
            setSaving(false);
          }
        }}>{saving ? "..." : (isEdit ? "💾 Guardar" : "+ Crear proveedor")}</Btn>
      </div>
    </div>
    {visor && <VisorArchivo archivo={visor} onClose={() => setVisor(null)} />}
  </div>;
}

// ─────────────────────────────────────────────────────────────────────────
// SendPickupFormImpl: form para enviar una compra a Logistica como orden
// de recogida. Ana lo usa despues de hablar con el proveedor.
// ─────────────────────────────────────────────────────────────────────────
// ── ENTREGA DIRECTA DEL PROVEEDOR ──
// Muchas compras NO hay que ir a traerlas: el proveedor las lleva al proyecto.
// Ana registra el dia y la HORA en que llegan (unico punto del flujo con hora)
// y la compra deja de aparecer como "por coordinar" — queda esperando la
// llegada, y ahi se sube la ficha firmada o se cierra sin ficha.
function EntregaDirectaFormImpl({ purchase, provider, setModal, marcarEntregaDirecta }) {
  // Si ya estaba marcada (boton "Cambiar fecha/hora"), el form se hidrata con
  // lo guardado — si no, arranca en mañana 09:00. Sin esto, reprogramar
  // borraba el contacto y las notas que Ana ya habia escrito.
  const yaMarcada = purchase.delivery?.arrivalAt ? new Date(purchase.delivery.arrivalAt) : null;
  const mañana = new Date();
  mañana.setHours(0, 0, 0, 0);
  mañana.setDate(mañana.getDate() + 1);
  const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString();
  const [fecha, setFecha] = useState(local(yaMarcada || mañana).slice(0, 10));
  const [hora, setHora] = useState(yaMarcada ? local(yaMarcada).slice(11, 16) : "09:00");
  const [contacto, setContacto] = useState(purchase.delivery?.arrivalContacto || provider?.contactName || "");
  const [notas, setNotas] = useState(purchase.delivery?.arrivalNotas || "");
  const [sending, setSending] = useState(false);

  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ background: "#CCFBF1", border: "1px solid #5EEAD4", borderRadius: 10, padding: 12, fontSize: 12, color: "#134E4A" }}>
      <b>Compra:</b> {purchase.provider} — {purchase.description}<br />
      <b>Proyecto destino:</b> {purchase.projectCode || "—"}
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "1fr 150px", gap: 12 }}>
      <Input
        label="Fecha de llegada al proyecto *"
        type="date"
        value={fecha}
        onChange={e => setFecha(e.target.value)}
        title="El dia que el proveedor dijo que la lleva"
      />
      <Input
        label="Hora *"
        type="time"
        value={hora}
        onChange={e => setHora(e.target.value)}
      />
    </div>

    <Input
      label="Quien confirma del lado del proveedor"
      value={contacto}
      onChange={e => setContacto(e.target.value)}
      placeholder="Ej: Ing. Juan Perez"
    />

    <Textarea
      label="Notas (opcional)"
      value={notas}
      onChange={e => setNotas(e.target.value)}
      placeholder={"Ej:\n• Entregan en porton principal\n• Preguntar por el residente\n• Traen la factura fisica"}
    />

    <div style={{ background: "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 10, padding: 12, fontSize: 12, color: "#065F46" }}>
      ✓ Esta compra <b>no se manda a Logistica</b> — la trae el proveedor. Queda en “Entrega del proveedor” con su dia y hora; cuando llegue, subis la ficha firmada o la cerras sin ficha.
    </div>

    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, paddingTop: 12, borderTop: "1px solid #E2E8F0" }}>
      <Btn variant="ghost" onClick={() => setModal(null)} disabled={sending}>Cancelar</Btn>
      <Btn variant="success" disabled={sending} onClick={async () => {
        if (!fecha) return alert("La fecha de llegada es obligatoria");
        if (!hora) return alert("La hora de llegada es obligatoria");
        setSending(true);
        const ok = await marcarEntregaDirecta(purchase, { fecha, hora, contacto: contacto.trim(), notas: notas.trim() });
        setSending(false);
        if (ok) setModal(null);
      }}>{sending ? "Guardando…" : "🏪 Confirmar entrega del proveedor"}</Btn>
    </div>
  </div>;
}

function SendPickupFormImpl({ purchase, provider, setModal, enviarAOrdenRecogida }) {
  const mañana = new Date();
  mañana.setDate(mañana.getDate() + 1);
  const defaultDate = mañana.toISOString().slice(0, 10);

  const [fechaConfirmada, setFechaConfirmada] = useState(defaultDate);
  const [contactoProveedor, setContactoProveedor] = useState(provider?.contactName || "");
  const [telefono, setTelefono] = useState(provider?.phones?.[0] || "");
  const [notas, setNotas] = useState("");
  const [sending, setSending] = useState(false);

  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ background: "#F3E9DC", border: "1px solid #DCC9B0", borderRadius: 10, padding: 12, fontSize: 12, color: "#78350F" }}>
      <b>Compra:</b> {purchase.provider} — {purchase.description}<br />
      <b>Proyecto destino:</b> {purchase.projectCode}
    </div>

    <Input
      label="Fecha confirmada de retiro *"
      type="date"
      value={fechaConfirmada}
      onChange={e => setFechaConfirmada(e.target.value)}
      hint="Cuando el proveedor te dijo que puedes ir a retirar"
    />

    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
      <Input
        label="Persona de contacto en proveedor"
        value={contactoProveedor}
        onChange={e => setContactoProveedor(e.target.value)}
        placeholder="Ej: Ing. Juan Perez"
      />
      <Input
        label="Telefono del contacto"
        value={telefono}
        onChange={e => setTelefono(e.target.value)}
        placeholder="Ej: +504 9999-9999"
      />
    </div>

    <Textarea
      label="Notas / instrucciones para el motorista"
      value={notas}
      onChange={e => setNotas(e.target.value)}
      placeholder={"Ej:\n• Direccion exacta del proveedor\n• Cargar por puerta lateral\n• Llevar transporte cerrado\n• Pedir facturas A y B"}
    />

    <div style={{ background: "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 10, padding: 12, fontSize: 12, color: "#065F46" }}>
      ✓ Al enviar, esta orden cae automaticamente en el modulo de Logistica. Oscar/Jorge le asignan vehiculo + motorista y la marcan en ruta cuando salgan.
    </div>

    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, paddingTop: 12, borderTop: "1px solid #E2E8F0" }}>
      <Btn variant="ghost" onClick={() => setModal(null)} disabled={sending}>Cancelar</Btn>
      <Btn variant="success" disabled={sending} onClick={async () => {
        if (!fechaConfirmada) return alert("La fecha confirmada es obligatoria");
        setSending(true);
        try {
          const { ok } = await enviarAOrdenRecogida(purchase, {
            fechaConfirmada,
            contactoProveedor: contactoProveedor.trim(),
            notas: [
              contactoProveedor.trim() ? `Contacto: ${contactoProveedor.trim()}` : "",
              telefono.trim() ? `Telefono: ${telefono.trim()}` : "",
              notas.trim(),
            ].filter(Boolean).join("\n"),
          });
          if (ok) {
            setModal(null);
            alert("✓ Orden de recogida enviada a Logistica. Aparece automaticamente en el Kanban de Oscar/Jorge.");
          } else {
            alert("⚠️ Se guardo localmente pero hubo un problema sincronizando con la nube. Reintenta si es necesario.");
            setModal(null);
          }
        } finally {
          setSending(false);
        }
      }}>{sending ? "Enviando..." : "🚛 Enviar a Logistica"}</Btn>
    </div>
  </div>;
}

// ── MODULO ──
export default function PurchasesModule({ userRole, userName, userKey, onBack, onLogout, modo = "compras" }) {
  // GeoShopping (modo "compras") o GeoMachinery (modo "maquinas") — ver CFG_MODULO.
  const esMaq = modo === "maquinas";
  const CFG = CFG_MODULO[esMaq ? "maquinas" : "compras"];
  const isAdmin = userRole === "admin";
  const isTesoreria = userRole === "tesoreria";
  const isGerencia = userRole === "gerencia";
  // compras_ops (Arturo Trochez, ago 2026) → MISMOS permisos que Christian
  // DENTRO de GeoShopping. Se maneja como isCostos aqui para no duplicar
  // reglas; en GeoMachinery sigue siendo solo lectura y NO tiene GeoTeam.
  const isCostos = userRole === "costos" || (!esMaq && userRole === "compras_ops");
  const isRecepcion = userRole === "recepcion";
  // Lic. Fernando Diaz — coordinador de maquinaria: en GeoMachinery crea
  // solicitudes, gestiona máquinas y es quien COORDINA las entregas (el rol
  // que Ana tiene en GeoShopping).
  const isCoordinadorMaquinas = esMaq && userRole === "coordinador_maquinas";
  // `isAsistenteCompras` = "quien coordina las entregas en ESTE módulo": Ana
  // en GeoShopping, Fernando en GeoMachinery. Decide la bandeja Por coordinar,
  // el aviso "!" de pago nuevo (decisión de Gerson: solo el coordinador), el
  // menú reducido (solo en GeoShopping — Fernando tiene permisos de admin en
  // su módulo) y los permisos de cierre contable.
  const isAnaRol = userRole === "asistente_compras";
  const isAsistenteCompras = esMaq ? isCoordinadorMaquinas : isAnaRol;
  // En GeoMachinery Arturo (compras_ops) sigue siendo SOLO LECTURA.
  // 16-nov-2026 (Gerson): Heydee e Isaac (rol `cierre_conta`) cierran con
  // Contabilidad el atraso de facturas — SOLO ven Accounting y Proveedores, en
  // solo lectura (Heydee además edita proveedores: esEditoraProveedores).
  const isCierreConta = userRole === "cierre_conta";
  const isVisorCompras = userRole === "visor_compras" || isCierreConta || (esMaq && userRole === "compras_ops");   // solo lectura

  // Permisos (segregacion de funciones):
  // admin → Operaciones: crea, edita borradores, valida, envia a Tesoreria, edita proyectos.
  //         NO puede pagar ni cambiar estado a pagado/finalizado.
  // costos (Lic. Christian Gallo) → MISMOS permisos que admin en Compras (puede crear
  //         solicitudes y editar proyectos). Cambio solicitado 22-may-2026.
  // tesoreria (Lic. Carolina) → UNICA que registra pago, sube comprobante,
  //         y cambia estado a pagado/finalizado.
  // gerencia → solo lectura.
  // recepcion (Jorge Castellanos) → SOLO subir/editar fichas de recibido de compras
  //         ya pagadas. No puede crear solicitudes, ni proyectos, ni registrar pagos.
  // asistente_compras (Ana Vasquez) → SOLO la vista "Por coordinar" (kanban de compras
  //         pagadas) + Proveedores (CRUD). NO crea solicitudes, NO aprueba, NO paga.
  //         Su funcion: coordinar con proveedores la fecha de retiro y enviar la orden
  //         a Logistica cuando este confirmada. Cambio solicitado jun-2026.
  // Asistente administrativa de El Salvador (2-dic-2026): CARGA los POs como
  // BORRADOR y los edita mientras sigan en borrador; NO valida, NO envía a
  // Tesorería y no toca proyectos. Solo ve la lista de Solicitudes.
  const isAsistenteSV = !esMaq && userRole === "asistente_sv";
  const canCreate = isAdmin || isCostos || isCoordinadorMaquinas;                                          // crear/editar/validar solicitudes + editar proyectos
  const canDraft = canCreate || isAsistenteSV;                                                             // crear/editar BORRADORES
  const canPay = isTesoreria;                                                     // SOLO Carolina registra pago y cambia estado financiero
  const canViewOnly = isGerencia || isVisorCompras;                               // gerencia y visor de compras (Arturo) son read-only
  const canEditDelivery = isAdmin || isCostos || isRecepcion || isCoordinadorMaquinas;                     // subir/editar fichas de recibido
  // 16-nov-2026 (Gerson): de las dos de cierre contable, SOLO Heydee edita
  // proveedores ("nos los va a actualizar"); Isaac solo los mira.
  const esEditoraProveedores = isCierreConta && userKey === "heydee.fonseca";
  const canManageProviders = isAdmin || isCostos || isAsistenteCompras || isAnaRol || isRecepcion || esEditoraProveedores;  // CRUD de proveedores (Ana primaria, Jorge tambien para no quedar trabados)
  const canSendToLogistics = isAdmin || isCostos || isAsistenteCompras || isAnaRol;
  // CRUD de máquinas (solo GeoMachinery; Jorge incluido para cargar máquinas)
  const canManageMachines = esMaq && (isAdmin || isCostos || isCoordinadorMaquinas || isRecepcion);           // crear orden de recogida desde compra pagada
  // CORREGIR UNA COMPRA YA PAGADA (18-sep-2026, pedido de Gerson: "solo a mi y
  // a Christian, por si acaso Arturo se equivoca en el proyecto o en la
  // partida presupuestaria"). OJO: `isCostos` incluye a Arturo (compras_ops),
  // por eso acá se compara el rol CRUDO. Solo toca proyecto + partida: el
  // estado, el pago y el comprobante de Carolina quedan intactos.
  const canCorregirPagada = isAdmin || userRole === "costos";
  // LISTA DE PRIORIDADES: la arma Finanzas (Gerson, Christian, Arturo) y la
  // lee/reordena también Carolina — es su cola de pago. Gerencia y el visor
  // de compras solo miran.
  const canEditPri = isAdmin || isCostos || isTesoreria;

  const [co, setCo] = useState(EMPRESA_DEFAULT);
  // ── GUARDIA ANTI-PISADA DEL AUTO-REFRESH (20-ago-2026) ──────────────────
  // El bug de "se confirma pero la tarjeta sigue ahí / se va a la segunda":
  // los diálogos nativos (confirm/prompt/alert) le quitan el foco a la
  // ventana; al cerrarse se dispara el evento `focus`, que corre el
  // auto-refresh EN PARALELO con el guardado. Ese refresh lee la nube de
  // ANTES del save y pisa el estado local con la foto vieja — el dato sí se
  // guardó, pero la pantalla mostraba lo anterior. Regla: toda mutación
  // local estampa `lastLocalMutAtRef`; el refresh se salta si hubo una
  // mutación hace menos de 8 s (para cuando el save termina, ya pasó).
  const lastLocalMutAtRef = useRef(0);
  const [purchases, _setPurchasesRaw] = useState([]);
  const setPurchases = (v) => { lastLocalMutAtRef.current = Date.now(); _setPurchasesRaw(v); };
  const [customProjects, setCustomProjects] = useState([]);
  const [providers, setProviders] = useState([]);
  // Catálogo de máquinas (solo GeoMachinery): mq-machines, CRUD en la pestaña Máquinas.
  const [machines, setMachines] = useState([]);
  // Máquinas como la Flota + horómetro + mantenimientos (3-dic-2026, maquinaria.jsx).
  const MQ = useMaquinaria(esMaq, setMachines);
  const [despachos, _setDespachosRaw] = useState([]); // shared con LogisticsModule — para saber si una compra ya tiene orden de recogida
  const setDespachos = (v) => { lastLocalMutAtRef.current = Date.now(); _setDespachosRaw(v); };
  const [loaded, setLoaded] = useState(false);
  const [modal, setModal] = useState(null);
  const [visorGlobal, setVisorGlobal] = useState(null);   // PDF de GeoSupply en el modal de borrador
  const [borrSel, setBorrSel] = useState([]);              // selección masiva en "Borradores (n)" — ARRIBA del return de Cargando (orden de hooks)
  const volverARef = useRef(null);   // pestaña a la que se regresa al cerrar la solicitud (irASolicitud)
  useEffect(() => {
    if (modal === null && volverARef.current) { setSec(volverARef.current); volverARef.current = null; }
  }, [modal]);
  // Visor de archivos en la app (10-sep-2026): UN estado a nivel de módulo para
  // lo que abren Proyectos, Cerradas y los FileSlot del DetailView (que se
  // remonta con cada refresh — un visor local ahí se cerraría solo).
  const [visor, setVisor] = useState(null);
  // ── LISTA DE PRIORIDADES (18-sep-2026, pedido de Gerson) ────────────────
  // Reemplaza el Excel gigante que Finanzas le armaba a mano a Tesorería cada
  // semana. Vive en su PROPIA key (`cp-prioridades`) y NO dentro de las
  // solicitudes: así reordenar no reescribe las 438 filas de cp-purchases ni
  // compite con los pagos de Carolina (mismo criterio de ownership que
  // gc-marks / gc-tardies en GeoClock).
  // Shape: [{ id: <purchaseId>, urgente: bool, addedBy, createdAt }] — el ORDEN
  // DEL ARRAY es la prioridad (índice 0 = se paga primero).
  // ⚠ El campo se llama `createdAt` a propósito: es el único nombre que mira el
  // re-sync de supabase.js para RESCATAR filas que otro usuario agregó cuando
  // el cache local quedó más nuevo que la nube. Con `addedAt` esas entradas se
  // habrían perdido en silencio (mismo agujero que borraba solicitudes de
  // Fernando en GeoMachinery).
  const [prioridades, _setPrioridadesRaw] = useState([]);
  const prioridadesRef = useRef([]);
  const setPrioridades = (v) => { prioridadesRef.current = v; _setPrioridadesRaw(v); };
  const [priSaving, setPriSaving] = useState(false);
  const [priModal, setPriModal] = useState(null);   // { t: "add" }
  const [priDrag, setPriDrag] = useState(null);     // índice que se está arrastrando
  // ── CUENTAS POR PAGAR (21-sep-2026, pedido de Gerson) ───────────────────
  // Christian le CALENDARIZA los pagos a Tesorería: las compras grandes que el
  // proveedor nos da a crédito, y las que simplemente pueden esperar y no
  // entran en Prioridades. Key propia `cp-cxp` (mismo criterio de ownership
  // que cp-prioridades: reordenar/reprogramar no reescribe cp-purchases).
  // Shape: [{ id: <purchaseId>, fecha: "YYYY-MM-DD", nota, addedBy, createdAt }].
  // Acá el orden lo manda la FECHA, no el array — es un calendario, no una cola.
  const [cxp, _setCxpRaw] = useState([]);
  const cxpRef = useRef([]);
  const setCxp = (v) => { cxpRef.current = v; _setCxpRaw(v); };
  const [cxpSaving, setCxpSaving] = useState(false);
  const [cxpModal, setCxpModal] = useState(null);   // { t: "add", soloCredito? }
  const [cxpFiltro, setCxpFiltro] = useState("todas");  // todas|vencidas|semana|mes|despues
  // Calendario de Pago (23-sep-2026, pedido de Gerson: "que al entrar ya te
  // cargue las del día de hoy"): arranca en el mes Y EL DÍA de hoy, con las
  // solicitudes de ese día ya abiertas a la derecha — no hace falta tocar
  // nada. `hoyISO()` (no `new Date()` a secas): es la fecha de HONDURAS, el
  // mismo bug de las 6pm que ya corregimos en el resto del sistema.
  const [calMes, setCalMes] = useState(() => hoyISO().slice(0, 7));
  const [calDia, setCalDia] = useState(() => hoyISO());
  // GeoCost (9-sep-2026): fuentes SOLO LECTURA para la partida del form.
  // Setters crudos a propósito: no son mutaciones locales, no deben frenar
  // el auto-refresh vía lastLocalMutAtRef.
  const [presupuestos, setPresupuestos] = useState([]);
  const [ccConfig, setCcConfig] = useState(null);
  const [otraPurchasesCC, setOtraPurchasesCC] = useState([]);
  const [movilizacionesCC, setMovilizacionesCC] = useState([]);
  const tasaCC = TASA_FIJA || num(ccConfig?.tasa) || TASA_DEFAULT;
  // Disponible de una partida a la tasa vigente. `excluirId` = la compra que
  // se está editando (si no, se contaría dos veces). Sin MO ni máquinas de
  // GeoTeam acá: el form solo necesita compras/máquinas/movilizaciones.
  const calcDisponible = (projectCode, partidaId, excluirId) => {
    const pres = (presupuestos || []).find(x => x.projectCode === projectCode && x.estado !== "cerrado");
    if (!pres || !partidaId) return null;
    try {
      const movs = movimientosDeProyecto({
        pres,
        // La lista propia va a su lado (cp en GeoShopping, mq en GeoMachinery)
        cpPurchases: esMaq ? otraPurchasesCC : (excluirId ? purchases.filter(x => x.id !== excluirId) : purchases),
        mqPurchases: esMaq ? (excluirId ? purchases.filter(x => x.id !== excluirId) : purchases) : otraPurchasesCC,
        movilizaciones: movilizacionesCC,
        atts: [], hes: [], emps: [], heSalBase: {}, machines: [], tasa: tasaCC,
        // customProjects: sin ellos `mismoProyecto` resuelve por alias legacy
        // (PLANTEL es alias de PLANTEL-OFICINA) y el disponible mezclaba
        // proyectos — GeoCost sí los pasa y daba OTRO número para la misma
        // partida (revisión adversarial, #2/#26).
        customProjects,
      });
      return disponibleDePartida({ pres, partidaId, movs });
    } catch (e) { console.warn("[GeoCost] no se pudo calcular el disponible:", e?.message || e); return null; }
  };
  const isMobile = useIsMobile();
  const [filtrosMovil, setFiltrosMovil] = useState(false);
  // Default section depende del rol:
  // - Ana (asistente_compras) → "ana" (Por coordinar)
  // - Jorge (recepcion) → "providers" (su tarea principal en Compras: mantener
  //   datos bancarios de proveedores al dia)
  // - admin/gerencia/costos → "dashboard" (vista ejecutiva)
  // - Resto → "list" (solicitudes)
  const canSeeDashboardDefault = isAdmin || isGerencia || isCostos || isVisorCompras;
  const defaultSec = isCierreConta
    ? "accounting"                 // Heydee e Isaac: solo Accounting
    : isCoordinadorMaquinas
    ? "list"                       // Fernando arranca en Solicitudes (como antes en GeoMachinery)
    : isAsistenteCompras
    ? "ana"
    : isRecepcion
      ? "providers"
      : canSeeDashboardDefault
        ? "dashboard"
        : "list";
  const [sec, setSec] = useState(defaultSec);
  // Espejo en un ref: el effect del auto-refresh corre con deps [] y su
  // closure capturaría el `sec` inicial para siempre.
  const secRef = useRef(sec);
  useEffect(() => { secRef.current = sec; }, [sec]);
  // Filtro de mes de "Por cerrar contablemente" (por fecha de PAGO).
  // Default: mes actual — el histórico viejo no se le viene encima a nadie,
  // pero queda accesible eligiendo el mes o "Todos".
  const [contaMes, setContaMes] = useState(() => hoyISO().slice(0, 7));   // mes de Honduras (UTC corría al siguiente de noche el último día)
  // Filtro por responsable de cierre en "Por cerrar contable" (supervisores)
  const [contaSoloSinFicha, setContaSoloSinFicha] = useState(false);   // Por cerrar: solo "Sin ficha de Logística", todos los meses
  // Por cerrar contable (rediseño 28-sep-2026): filtro por tipo, proyecto,
  // texto y grupos desplegados (preferencia de pantalla en localStorage).
  const [contaTipo, setContaTipo] = useState("");
  const [contaProy, setContaProy] = useState("");
  const [contaQ, setContaQ] = useState("");
  const [contaAbiertos, setContaAbiertos] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem(`gt-conta-abiertos${esMaq ? "-mq" : ""}`) || "[]"); return Array.isArray(v) ? v : []; }
    catch { return []; }
  });
  const abrirConta = (lista) => {
    setContaAbiertos(lista);
    try { localStorage.setItem(`gt-conta-abiertos${esMaq ? "-mq" : ""}`, JSON.stringify(lista)); } catch {}
  };
  const [contaResp, setContaResp] = useState("");
  // Filtros del archivo de cerradas contablemente (mes de cierre / proyecto / texto)
  const [provQ, setProvQ] = useState("");   // buscador de proveedores
  const [provFiltro, setProvFiltro] = useState("");   // "" | "incompletos" | "constancia" | "top20"
  const [maqQ, setMaqQ] = useState("");               // buscador de la pestaña Máquinas (GeoMachinery)
  const [proyQ, setProyQ] = useState("");   // buscador de proyectos (23-sep-2026)
  // ── Bandeja "Por coordinar" (21-sep-2026) ──
  const [coordMes, setCoordMes] = useState("");          // filtro por mes de pago
  const [coordVista, setCoordVista] = useState("proyecto");  // proyecto | espera
  const [coordQ, setCoordQ] = useState("");
  const [coordProy, setCoordProy] = useState("");        // filtro por proyecto
  // ── "¡ Pago nuevo!" (21-sep-2026, pedido de Gerson) ──────────────────────
  // Cuando la Lic. Carolina paga algo, un "!" naranja al lado del proyecto le
  // avisa a Ana que hay algo que todavía no vio ahí. Se guarda EN LOCALSTORAGE
  // (por usuario, `gt-coord-visto-<userKey>`), no en Supabase: es "lo que YO ya
  // miré", cada quien tiene la suya, y no hace falta sincronizarla entre
  // dispositivos — si Ana lo ve en la compu, en el teléfono lo puede volver a
  // ver, no pasa nada.
  const vistoKey = `gt-coord-visto-${esMaq ? "mq-" : ""}${userKey || "anon"}`;   // cada módulo con la suya
  const [coordVisto, _setCoordVistoRaw] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem(vistoKey) || "null"); return v && typeof v === "object" ? v : null; }
    catch { return null; }
  });
  const setCoordVisto = (next) => {
    _setCoordVistoRaw(next);
    try { localStorage.setItem(vistoKey, JSON.stringify(next)); } catch {}
  };
  // Momento REAL en que se registró el pago — no `paidAt` (esa es una fecha
  // pura, sin hora, así que dos pagos del mismo día no se podrían distinguir).
  // Se lee del audit `paid` que deja `registrarPago`, con su `at` ISO completo.
  const horaPagada = (p) => {
    const ult = [...(p.audit || [])].reverse().find(a => a.action === "paid");
    return ult?.at || (p.paidAt ? `${String(p.paidAt).slice(0, 10)}T00:00:00.000Z` : p.createdAt);
  };
  // Baseline la PRIMERA vez que se activa esta función: todo lo pendiente
  // actual queda "visto" de una — si no, el día que esto sale a producción se
  // prende medio tablero de golpe con compras viejas que Ana ya conocía.
  useEffect(() => {
    if (coordVisto !== null || !loaded || !isAsistenteCompras) return;   // solo Ana la usa
    const ahora = new Date().toISOString();
    const porProyecto = {};
    purchases.forEach(p => { porProyecto[p.projectCode || "SIN PROYECTO"] = ahora; });
    setCoordVisto(porProyecto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, coordVisto]);
  // Marcar un proyecto como visto AHORA (al abrirlo, o al expandir todo).
  const marcarVisto = (proyecto) => setCoordVisto({ ...(coordVisto || {}), [proyecto]: new Date().toISOString() });
  // Proyectos DESPLEGADOS (21-sep-2026, "que se puedan compactar para que no
  // sea ese listón"). Vacío = todo compacto: la pestaña arranca como un índice
  // de una fila por proyecto. Se recuerda en localStorage —preferencia de
  // pantalla, no dato de negocio: nunca toca Supabase.
  const [coordAbiertos, setCoordAbiertos] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem(`gt-coord-abiertos${esMaq ? "-mq" : ""}`) || "[]"); return Array.isArray(v) ? v : []; }
    catch { return []; }
  });
  const abrirCoord = (lista) => {
    setCoordAbiertos(lista);
    try { localStorage.setItem(`gt-coord-abiertos${esMaq ? "-mq" : ""}`, JSON.stringify(lista)); } catch {}
  };
  // ENTREGAS DE PROVEEDOR (24-sep-2026): mismo patrón que Por coordinar —
  // grupos compactables por proyecto (localStorage, preferencia de pantalla),
  // buscador y filtro de proyecto.
  const [entQ, setEntQ] = useState("");
  const [entProy, setEntProy] = useState("");
  const [entAbiertos, setEntAbiertos] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem(`gt-entregas-abiertos${esMaq ? "-mq" : ""}`) || "[]"); return Array.isArray(v) ? v : []; }
    catch { return []; }
  });
  const abrirEnt = (lista) => {
    setEntAbiertos(lista);
    try { localStorage.setItem(`gt-entregas-abiertos${esMaq ? "-mq" : ""}`, JSON.stringify(lista)); } catch {}
  };
  const [rez, setRez] = useState(null);       // modal de cierre de rezagadas
  const [rezSaving, setRezSaving] = useState(false);
  const [cerrMes, setCerrMes] = useState("");
  const [cerrQuien, setCerrQuien] = useState("");   // Cerradas: quién cerró (28-sep-2026)
  const [cerrAbiertos, setCerrAbiertos] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem(`gt-cerr-abiertos${esMaq ? "-mq" : ""}`) || "[]"); return Array.isArray(v) ? v : []; }
    catch { return []; }
  });
  const abrirCerr = (lista) => {
    setCerrAbiertos(lista);
    try { localStorage.setItem(`gt-cerr-abiertos${esMaq ? "-mq" : ""}`, JSON.stringify(lista)); } catch {}
  };
  const [cerrProy, setCerrProy] = useState("");
  const [cerrQ, setCerrQ] = useState("");
  // Mes del reporte ejecutivo de materiales (pestaña Costos).
  const [costosMesEjec, setCostosMesEjec] = useState(() => hoyISO().slice(0, 7));
  // Filtros de Solicitudes (24-ago-2026, rediseño pedido por Gerson):
  //   ver: "pendientes" (default — la cola de pago de Carolina) | "pagadas" | "todas"
  //   mes: "" = todos. Aplica sobre la fecha que corresponde a lo que se ve
  //        (solicitud si son pendientes, pago si son pagadas).
  // Reemplazó el rango Desde/Hasta: nadie lo usaba y confundía.
  const [filter, setFilter] = useState({ ver: "pendientes", project: "", provider: "", mes: "" });
  // Cotizaciones aprobadas de GeoSupply (solo lectura): la lista de
  // "Borradores" las usa para decir lo mismo que el informe (P.U. contra el
  // presupuesto y la justificación de Compras). Se leen al entrar a la vista.
  const [cotsSupply, setCotsSupply] = useState([]);
  useEffect(() => {
    if (filter.ver !== "borradores" || esMaq) return;
    let vivo = true;
    store.getCloud("sp-cotizaciones").then(c => { if (vivo && Array.isArray(c)) setCotsSupply(c); }).catch(() => {});
    return () => { vivo = false; };
  }, [filter.ver]);
  // Estado de expansion/colapso de sub-secciones en el Kanban de Ana.
  // Keys: `${projectKey}-enlog`, `${projectKey}-cierre`, `${projectKey}-cerradas`.
  // Default: enlog y cierre abiertas (undefined → tratado como true), cerradas oculto.
  const [anaExpand, setAnaExpand] = useState({});
  // Estado del Command Center (Resumen). showCompleted: incluir cerradas.
  // projectCode: filtrar a un solo proyecto.
  // Orden de la tabla de Solicitudes: pago_desc (default) | pago_asc | estado
  // Default por rol: para Tesorería, "Solicitudes" ES su pantalla de trabajo y
  // su cola de pago (validadas, sin fecha de pago) tiene que ir arriba — con
  // el orden por fecha de pago quedaba al fondo de 321 filas.
  // Orden de la tabla. Default para TODOS: "estado" = pendientes de pago
  // arriba (pedido de Gerson: que Carolina entre y vea su cola primero, sin
  // confundirse). Los otros modos se eligen con botones.
  // Coherente con el default de arriba (ver: "pendientes"): la que MÁS lleva
  // esperando el pago va primero, para que a nadie se le quede colgada.
  const [listOrden, setListOrden] = useState("solicitud_asc");
  // ── Filtros de Supply Chain (v3, 18-sep-2026) ──
  // Quedaron 4: cuándo se pagó (semana lunes-domingo por defecto), en qué
  // etapa está, si se ven las cerradas y el buscador. Los de rango libre,
  // proyecto, responsable y orden por atraso se retiraron con la v2 —
  // Gerson: "qué desorden, no dan ganas de ver eso".
  const [scModo, setScModo] = useState("semana");       // semana | anterior | mes | todo
  // Etapas elegidas (24-sep-2026: MULTI-selección — "ver solo las que están
  // en logística y por coordinar al mismo tiempo"). [] = todas.
  const [scEtapas, setScEtapas] = useState([]);
  const [scQ, setScQ] = useState("");
  // Mes de las metricas mensuales del Dashboard ("" = mes actual).
  const [dashMonth, setDashMonth] = useState("");
  // Los gráficos del Dashboard "cargan" al entrar (1-sep: "que haya el
  // efecto que cargan hasta donde están parados, smooth y lento"): arranca
  // en false y un tick después pasa a true — las barras y la dona
  // transicionan de 0 a su valor real.
  const reduceMotion = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [dashAnim, setDashAnim] = useState(reduceMotion);
  useEffect(() => {
    if (reduceMotion) { setDashAnim(true); return; }   // sin animación: nacen cargados
    if (sec !== "dashboard" || !loaded) { setDashAnim(false); return; }
    // `loaded` en las deps: al entrar desde el panel, el módulo muestra
    // "Cargando…" primero — si el flip a true pasaba antes de que existieran
    // las tarjetas, nacían ya al 100% y "no cargaban" (pedido 3-sep).
    setDashAnim(false);
    const t = setTimeout(() => setDashAnim(true), 160);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec, loaded]);

  useEffect(() => {
    (async () => {
      const [p, cps, prov, desp, pri, cxpIni, mach] = await Promise.all([
        store.get(CFG.key),
        store.get("cp-projects"),
        store.get("cp-providers"),
        store.get("lg-despachos"),
        store.get(CFG.priKey),
        store.get(CFG.cxpKey),
        esMaq ? store.get("mq-machines") : Promise.resolve(null),
      ]);
      if (Array.isArray(mach)) setMachines(mach);
      if (Array.isArray(pri)) setPrioridades(pri.filter(x => x && x.id));
      if (Array.isArray(cxpIni)) setCxp(cxpIni.filter(x => x && x.id));
      let purchasesArr = [];
      if (p) {
        // Migracion 1: asegurar treasuryStatus y deliveryStatus
        const migrated = p.map(x => ({
          ...x,
          treasuryStatus: deriveTreasury(x),
          deliveryStatus: deriveDelivery(x),
          delivery: x.delivery || {},
        }));
        // Mostrar la UI INMEDIATAMENTE con datos livianos. Los archivos se cargan
        // ON-DEMAND cuando el usuario los necesita (abrir detalle, generar PDF).
        //
        // IMPORTANTE: NO hacemos bulk restoreFiles aqui. Antes lo haciamos en
        // background, pero con 70+ compras eso disparaba 50+ queries paralelas a
        // Supabase (cp-file-*), saturando las conexiones y disparando timeouts
        // (error 57014). Eso causaba que los SAVE de Carolina (pagos/comprobantes)
        // compitieran con esas queries pendientes y fallaran.
        //
        // generateFichaPDF y otros call sites ya hacen restoreFiles para la compra
        // especifica que necesitan — ese es el patron correcto.
        setPurchases(migrated);
        purchasesArr = migrated;
      }
      if (cps) setCustomProjects(cps);
      if (Array.isArray(desp)) setDespachos(desp);

      // Cargar proveedores existentes + auto-importar nombres de proveedores de las
      // compras ya creadas (para que Ana pueda completar sus datos sin tener que
      // re-tipearlos). Si un provider name ya esta en la lista, no se duplica.
      const existingProviders = Array.isArray(prov) ? prov : [];
      const knownNames = new Set(existingProviders.map(p => (p.name || "").trim().toLowerCase()));
      const importedFromPurchases = [];
      const seenInThisImport = new Set();
      for (const pp of purchasesArr) {
        const name = (pp.provider || "").trim();
        if (!name) continue;
        const lk = name.toLowerCase();
        if (knownNames.has(lk) || seenInThisImport.has(lk)) continue;
        seenInThisImport.add(lk);
        // Captura cualquier dato bancario que ya tenga la compra (de campos viejos o nuevos)
        const accountNumber = pp.bacAccount;
        const accountBank = pp.providerBank || (accountNumber ? "BAC" : "");
        const accountType = pp.providerAccountType || "";
        const accountHolder = pp.providerAccountHolder || name;
        const hasBank = !!(accountBank || accountNumber || accountType || accountHolder !== name);
        importedFromPurchases.push({
          id: uid(),
          name,
          rtn: pp.providerRTN || "",
          phones: [],
          bankAccounts: hasBank ? [{ bank: accountBank, type: accountType, number: accountNumber || "", holder: accountHolder }] : [],
          contactName: "",
          contactEmail: "",
          notes: "Importado automaticamente de solicitudes existentes — completar datos.",
          autoImported: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
      const finalProviders = [...existingProviders, ...importedFromPurchases];
      setProviders(finalProviders);
      if (importedFromPurchases.length > 0) {
        // Solo guardar si hubo imports nuevos (no escribir si no hay cambios)
        store.set("cp-providers", finalProviders);
        console.info(`[Compras] Auto-importados ${importedFromPurchases.length} proveedores nuevos desde compras existentes.`);
      }

      setLoaded(true);

      // GeoCost (9-sep-2026): presupuestos por proyecto, tasa y las otras fuentes que
      // consumen partidas — SOLO LECTURA (getCloud: store.get podría re-sincronizar
      // cache viejo hacia la nube desde acá). Si falla, el form sigue igual que antes.
      try { const [pr, cf, mq, mv] = await Promise.all([store.getCloud("cc-presupuestos"), store.getCloud("cc-config"), store.getCloud(CFG.otraKey), store.getCloud("cc-movilizaciones")]); if (Array.isArray(pr)) setPresupuestos(pr); if (cf && typeof cf === "object") setCcConfig(cf); if (Array.isArray(mq)) setOtraPurchasesCC(mq); if (Array.isArray(mv)) setMovilizacionesCC(mv); } catch (e) { console.warn("[GeoCost] no se pudieron leer presupuestos:", e?.message || e); }
    })();
  }, []);

  // Auto-refresh al volver a la pestaña — si Carolina subio un comprobante mientras
  // admin/Christian/Ana estaban en otra tab, al volver ven el cambio sin recargar.
  useEffect(() => {
    const refreshFromCloud = async () => {
      // Cambios locales recientes → no arriesgar pisarlos con una foto vieja.
      if (Date.now() - lastLocalMutAtRef.current < 8000) { console.log("[refresh] omitido: guardado local reciente"); return; }
      try {
        const [p, desp, pri, cxpN, mach] = await Promise.all([
          store.get(CFG.key),
          store.get("lg-despachos"),
          store.getCloud(CFG.priKey),
          store.getCloud(CFG.cxpKey),
          esMaq ? store.get("mq-machines") : Promise.resolve(null),
        ]);
        if (Array.isArray(mach) && Date.now() - lastLocalMutAtRef.current >= 8000) setMachines(mach);
        // Lista de prioridades: si Finanzas reordenó en otra máquina, al volver
        // a la pestaña se ve el orden nuevo. getCloud (no get) — es una lista
        // chiquita y compartida, el cache viejo acá solo confundiría.
        if (Array.isArray(pri) && Date.now() - lastLocalMutAtRef.current >= 8000) setPrioridades(pri.filter(x => x && x.id));
        if (Array.isArray(cxpN) && Date.now() - lastLocalMutAtRef.current >= 8000) setCxp(cxpN.filter(x => x && x.id));
        if (Array.isArray(p)) {
          const migrated = p.map(x => ({
            ...x,
            treasuryStatus: deriveTreasury(x),
            deliveryStatus: deriveDelivery(x),
            delivery: x.delivery || {},
          }));
          if (Date.now() - lastLocalMutAtRef.current < 8000) { console.log("[refresh] descartado post-fetch: hubo un guardado mientras se leía la nube"); return; }
          _setPurchasesRaw(migrated);
          // NO bulk-hidratar archivos en focus tampoco — load on-demand evita
          // saturar Supabase. Archivos se cargan al abrir detalle/generar PDF.
        }
        if (Array.isArray(desp)) _setDespachosRaw(desp);
      } catch (e) {
        console.warn("[Compras] Auto-refresh fallo:", e?.message || e);
      }
      // GeoCost (9-sep-2026): presupuestos por proyecto, tasa y las otras fuentes que
      // consumen partidas — SOLO LECTURA (getCloud: store.get podría re-sincronizar
      // cache viejo hacia la nube desde acá). Si falla, el form sigue igual que antes.
      try { const [pr, cf, mq, mv] = await Promise.all([store.getCloud("cc-presupuestos"), store.getCloud("cc-config"), store.getCloud(CFG.otraKey), store.getCloud("cc-movilizaciones")]); if (Array.isArray(pr)) setPresupuestos(pr); if (cf && typeof cf === "object") setCcConfig(cf); if (Array.isArray(mq)) setOtraPurchasesCC(mq); if (Array.isArray(mv)) setMovilizacionesCC(mv); } catch (e) { console.warn("[GeoCost] no se pudieron leer presupuestos:", e?.message || e); }
    };
    const onFocus = () => refreshFromCloud();
    const onVisChange = () => { if (document.visibilityState === "visible") refreshFromCloud(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisChange);
    // LATIDO en las pestañas de cola (21-sep-2026, pedido de Gerson: "lo que
    // haga la Lic. viaja acá inmediatamente"). El refresh por `focus` solo
    // dispara al volver a la ventana; si Ana deja "Por coordinar" abierta toda
    // la mañana no veía los pagos nuevos. Una lectura por minuto, SOLO con la
    // pestaña visible y solo en las vistas que son cola de trabajo — y el
    // propio refreshFromCloud se salta si hubo una mutación local hace <8 s.
    const latido = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (!["ana", "prioridades", "cxp", "calendario", "list"].includes(secRef.current)) return;
      refreshFromCloud();
    }, 60000);
    return () => {
      clearInterval(latido);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, []);

  // Guarda los purchases extrayendo los archivos pesados a rows separadas
  // para no exceder el limite de tamaño de Supabase. Devuelve true si todo
  // se guardo en la nube, false si fallo (el cache local siempre se hace).
  //
  // IMPORTANTE: guardamos los archivos SERIALMENTE (uno por uno, no en
  // paralelo). En paralelo, Supabase rate-limita y devuelve errores
  // intermitentes que disparaban este mismo alerta. Serial es un poco mas
  // lento pero 100% confiable. Cada store.set ya tiene su propio retry
  // con backoff (3 intentos) para absorber glitches puntuales.
  // Guarda purchases con verificacion post-save robusta:
  // 1. Pre-fetch del cloud para mergear con cambios concurrentes (otro usuario / otra Mac)
  // 2. Save archivos serial
  // 3. Save cp-purchases con array MERGED
  // 4. Verificacion: re-fetch desde cloud y comparar count
  // 5. Si no coincide → alerta roja explicita con detalles
  const sP = async (d) => {
    const tStart = Date.now();
    const groupLabel = `[sP] save ${new Date().toISOString()}`;
    console.group(groupLabel);
    try {
      setPurchases(d);
      console.log("📦 Local state actualizado:", d.length, "purchases");

      // 1) PRE-FETCH cloud DIRECTO (fix ago 2026 — en GeoMachinery se borraban
      // solicitudes de Fernando por este mismo agujero): store.get ante un
      // timeout de Supabase cae al CACHE LOCAL de este navegador; con cache
      // viejo el merge no ve solicitudes nuevas de otros y las escribe FUERA
      // de la nube sin que la verificacion lo detecte. getCloud SIN cache —
      // si la nube no responde, NO se guarda (mejor reintentar que borrar).
      let cloudPrevia;
      try {
        cloudPrevia = await store.getCloud(CFG.key);
      } catch (e) {
        console.error("⛔ Nube no responde en pre-fetch — abortando save para no pisar datos ajenos:", e?.message || e);
        alert("⚠️ No hay conexión con la nube en este momento.\n\nNO se guardó nada para no arriesgar solicitudes de otros usuarios. Esperá unos segundos y volvé a intentar (tus cambios siguen en pantalla).");
        return false;
      }
      const cloudPreviaArr = Array.isArray(cloudPrevia) ? cloudPrevia : [];
      console.log("☁️ Cloud actual:", cloudPreviaArr.length, "purchases");

      // 2) DETECTAR BORRADOS INTENCIONALES: lo que estaba en nuestro state previo
      // pero ya no esta en `d` fue BORRADO por el usuario. Esos IDs NO deben volver
      // del cloud aunque cloudPreviaArr aun los tenga (race vs nuestro propio save anterior).
      const previousIds = new Set(purchases.map(p => p.id));
      const ourIds = new Set(d.map(p => p.id));
      const deletedIds = new Set();
      previousIds.forEach(id => { if (!ourIds.has(id)) deletedIds.add(id); });
      if (deletedIds.size > 0) {
        console.log(`🗑 Borrados intencionales: ${deletedIds.size}`, [...deletedIds]);
      }
      // GUARDIA anti-borrado masivo: los flujos legitimos borran DE A UNA
      // (removePurchase con confirm) — mas de una de golpe huele a state viejo.
      if (deletedIds.size > 1) {
        const nombres = cloudPreviaArr.filter(p => deletedIds.has(p.id)).map(p => `• ${p.description || p.id}`).join("\n");
        if (!confirm(`⚠️ Este guardado ELIMINARÍA ${deletedIds.size} solicitudes de la nube:\n\n${nombres}\n\n¿Es intencional? (Si no borraste nada, tocá Cancelar y recargá la página.)`)) {
          console.warn("⛔ Guardado cancelado por el usuario (guardia anti-borrado masivo).");
          return false;
        }
      }

      // GeoCost (9-sep-2026): la Central reclasifica partidas escribiendo por id en la
      // nube. Nuestra fila local GANA en todo lo demás, pero si la nube trae entradas
      // de audit `partida_reclasificada` que la fila local no tiene, esa
      // reclasificación es POSTERIOR a nuestra foto: adoptamos partidaId/
      // sobregiroJustificacion y sumamos esas entradas al audit (si no, el próximo
      // pago de Carolina la borraba en silencio — revisión adversarial).
      const cloudById = new Map(cloudPreviaArr.map(p => [p.id, p]));
      let rescatadas = 0;
      let abonosRescatados = 0;
      const dR = d.map(p => {
        const c = cloudById.get(p.id);
        if (!c) return p;
        let out = p;
        const atsLocal = new Set((p.audit || []).filter(a => a?.action === "partida_reclasificada").map(a => a.at));
        const nuevas = (c.audit || []).filter(a => a?.action === "partida_reclasificada" && !atsLocal.has(a.at));
        if (nuevas.length) {
          rescatadas++;
          // `lineas` (25-sep-2026): "Dividir en ítems" de GeoCost reparte la compra
          // entre varias partidas — viaja junto con la partida principal.
          // `ajustaDescripcion` (30-sep-2026): una corrección de sustitutos que
          // también reescribió la descripción — esa viaja junto con las líneas.
          const conDesc = nuevas.some(a => a?.ajustaDescripcion);
          out = { ...out, partidaId: c.partidaId, lineas: Array.isArray(c.lineas) ? c.lineas : out.lineas, sobregiroJustificacion: c.sobregiroJustificacion ?? out.sobregiroJustificacion, ...(conDesc ? { description: c.description, detalleExtra: c.detalleExtra } : {}), audit: [...(out.audit || []), ...nuevas] };
        }
        // ABONOS (17-oct-2026): si la nube trae abonos (o anulaciones) que esta
        // fila no tiene, otra pantalla los registró después de nuestra foto.
        // Se UNEN por id y el estado de pago se recalcula con todos — así el
        // guardado de quien tenía la solicitud abierta de antes no borra el
        // abono (ni su comprobante) que Tesorería acaba de registrar.
        if (nubeTraeAbonosNuevos(out, c)) {
          abonosRescatados++;
          const ACC = new Set(["abono", "abono_anulado", "pago_a_abonos", "paid", "closed_no_ficha"]);
          const yaEn = new Set((out.audit || []).map(a => `${a?.action}|${a?.at}`));
          const auditNube = (c.audit || []).filter(a => ACC.has(a?.action) && !yaEn.has(`${a.action}|${a.at}`));
          // Pago parcial: el abono de la nube ya bajó lo pedido — manda la nube.
          // (Salvo que ESTA pantalla acabe de pedir uno nuevo: ese se respeta.)
          const atsPedNube = new Set((c.audit || []).filter(a => a?.action === "pago_solicitado").map(a => a.at));
          const pedidoPropioNuevo = (out.audit || []).some(a => a?.action === "pago_solicitado" && !atsPedNube.has(a.at));
          const pedidoNube = usaPagosParciales(c) && !pedidoPropioNuevo ? { pagoSolicitado: c.pagoSolicitado ?? null } : {};
          const { rec } = estadoTrasAbonos({ ...out, ...pedidoNube, abonos: unirAbonos(out.abonos, c.abonos) }, new Date().toISOString());
          out = { ...rec, audit: [...(out.audit || []), ...auditNube] };
        }
        // PAGO PARCIAL (11-nov-2026): si en la nube Finanzas pidió un pago que
        // esta fila no tiene, se adopta (si no, guardar con la foto vieja lo borraba).
        {
          const yaPed = new Set((out.audit || []).filter(a => a?.action === "pago_solicitado").map(a => a.at));
          const pedNube = (c.audit || []).filter(a => a?.action === "pago_solicitado" && !yaPed.has(a.at));
          if (pedNube.length) {
            out = { ...out, pagosParciales: true, pagoSolicitado: c.pagoSolicitado ?? null, solicitudesPago: c.solicitudesPago || out.solicitudesPago,
              treasuryStatus: c.treasuryStatus, fechaPagoRequerida: c.fechaPagoRequerida ?? out.fechaPagoRequerida, audit: [...(out.audit || []), ...pedNube] };
          }
        }
        return out;
      });
      if (rescatadas > 0) console.log(`[sP] partidas rescatadas de GeoCost: ${rescatadas}`);
      if (abonosRescatados > 0) console.log(`[sP] abonos rescatados de la nube: ${abonosRescatados}`);

      // 3) MERGE: tomar todo lo de cloud + agregar lo nuestro que no este en cloud
      // (basado en id), EXCLUYENDO los que acabamos de borrar. `dR` = `d` con
      // las partidas rescatadas arriba.
      const cloudExtras = cloudPreviaArr.filter(p => !ourIds.has(p.id) && !deletedIds.has(p.id));
      const merged = [...dR, ...cloudExtras];
      if (cloudExtras.length > 0 || rescatadas > 0 || abonosRescatados > 0) {
        if (cloudExtras.length > 0) console.warn(`⚠️ Encontradas ${cloudExtras.length} solicitudes en cloud que no estaban en local — mergeadas.`);
        setPurchases(merged); // actualizar UI con merge (+ partidas rescatadas)
      }
      // Re-log post-filtrado para confirmar que los borrados no vuelven
      const cloudBorradosResucitados = cloudPreviaArr.filter(p => deletedIds.has(p.id));
      if (cloudBorradosResucitados.length > 0) {
        console.log(`✅ Filtrados ${cloudBorradosResucitados.length} items borrados que el cloud todavia tenia (no resucitan).`);
      }

      // 3) Extraer archivos
      const { light, filesToSave } = extractFiles(merged);
      console.log("🗂 Archivos a subir:", filesToSave.length, "| light array:", light.length, "purchases");

      // 4) Save archivos serial. Si CUALQUIER archivo falla, NO guardamos
      // cp-purchases — sino quedariamos con refs huerfanas (fileId en el array
      // pero el cp-file-<id> no existe en cloud). Asi el usuario reintenta y
      // cuando funcione el upload, el resto del save procede.
      const failedFiles = [];
      for (const f of filesToSave) {
        console.log(`📤 Subiendo cp-file-${f.fileId} (${f.content?.name}, ${(f.content?.size / 1024 / 1024).toFixed(2)} MB)...`);
        const ok = await store.set(fileKey(f.fileId), f.content);
        if (!ok) {
          failedFiles.push(f);
          console.error(`❌ Fallo upload de cp-file-${f.fileId}`);
        } else {
          console.log(`✓ cp-file-${f.fileId} subido OK`);
        }
      }

      // 5) Save cp-purchases SOLO si todos los archivos subieron OK.
      // Si algun archivo fallo, abortamos para no dejar refs huerfanas.
      let purchasesOk = false;
      if (failedFiles.length > 0) {
        console.error(`⛔ ${failedFiles.length} archivo(s) fallaron — NO guardo cp-purchases para evitar refs huerfanas. El usuario debe reintentar.`);
      } else {
        purchasesOk = await store.set(CFG.key, light);
        console.log("☁️ Save cp-purchases →", purchasesOk ? "OK" : "FAIL");
      }

      // 6) VERIFICACION: re-fetch DIRECTO desde cloud y comparar (getCloud —
      // store.get podia devolver el propio cache local y dar un falso OK)
      let verifiedOk = true;
      let verifiedCount = null;
      if (purchasesOk) {
        try {
          const verify = await store.getCloud(CFG.key);
          verifiedCount = Array.isArray(verify) ? verify.length : null;
          // VERIFICACION SEMANTICA (20-ago-2026). Antes se comparaba el COUNT
          // exacto: si otro usuario creaba una solicitud durante los ~2s que
          // dura el guardado, los numeros no cuadraban y salia un error FALSO
          // ("VERIFICACION POST-SAVE FALLO") que ademas dejaba el modal
          // abierto — la compra parecia "trabada" aunque si se habia guardado.
          // Con 5 personas trabajando a la vez eso pasaba seguido.
          // Ahora lo que importa es: ¿esta TODO lo nuestro en la nube?
          if (!Array.isArray(verify)) {
            verifiedOk = false;
            console.error("❌ VERIFICACION: la nube no devolvio una lista.");
          } else {
            const verifyIds = new Set(verify.map(p => p && p.id));
            const missing = light.filter(p => !verifyIds.has(p.id));
            if (missing.length > 0) {
              verifiedOk = false;
              console.error("❌ VERIFICACION FALLO — faltan en la nube:", missing.map(p => p.id));
            } else if (verifiedCount > light.length) {
              // La nube tiene MAS: alguien creo algo mientras guardabamos. No
              // es un error — se incorpora a la pantalla para no trabajar con
              // una lista incompleta.
              const nuestros = new Set(light.map(p => p.id));
              const ajenas = verify.filter(p => p && !nuestros.has(p.id));
              console.warn(`ℹ️ ${ajenas.length} solicitud(es) creadas por otro usuario durante el guardado — incorporadas a la vista.`);
              setPurchases([...dR, ...ajenas]);
            }
          }
        } catch (e) {
          console.warn("No se pudo verificar post-save:", e);
        }
      }

      const tEnd = Date.now();
      console.log(`⏱ Save completado en ${tEnd - tStart}ms. OK: ${purchasesOk && verifiedOk}`);

      // 7) Errores → alerta
      if (!purchasesOk || failedFiles.length > 0 || !verifiedOk) {
        const lastErr = store.getLastError?.();
        const detalleError = lastErr ? `\n\nError tecnico: ${lastErr.message}` : "";
        const archivosProblema = failedFiles.length > 0
          ? `\n\nArchivos que NO subieron (${failedFiles.length}):\n${failedFiles.map(f => `• ${f.content?.name || f.fileId} (${(f.content?.size / 1024 / 1024).toFixed(2)} MB)`).join("\n")}`
          : "";
        const verifProblem = !verifiedOk
          ? `\n\n⚠️ VERIFICACION POST-SAVE FALLO:\nEnviadas: ${light.length} | Cloud devolvio: ${verifiedCount}\nEsto significa que Supabase acepto el save pero no lo persistio correctamente. Es un problema del backend.`
          : "";
        alert(
          "⚠️ Atencion: el guardado tuvo problemas.\n\n" +
          "Estado: " + (purchasesOk ? "Supabase dijo OK" : "Supabase fallo") +
          (verifiedOk ? "" : " · Verificacion fallo") +
          archivosProblema +
          verifProblem +
          detalleError +
          "\n\nLos datos quedan en este navegador. Si refrescas y desaparece, hay un problema con la sincronizacion."
        );
        return false;
      }
      return true;
    } finally {
      console.groupEnd();
    }
  };
  // Guarda la lista de proyectos custom. AWAIT + retorna ok — igual que las
  // compras (sP/saveOrAlert). Antes era fire-and-forget: el proyecto se veia en
  // pantalla pero si la sync a la nube fallaba, se perdia en silencio (bug:
  // "no se guardan los proyectos nuevos"). Ahora el caller sabe si fallo y avisa.
  const sCP = async (d) => {
    setCustomProjects(d);
    return await store.set("cp-projects", d);
  };

  // ── CRUD de Proveedores ──
  const saveProviders = async (next) => {
    setProviders(next);
    return await store.set("cp-providers", next);
  };
  // Sube la constancia de pagos a cuenta a su propia row y devuelve la ref
  // (el enlace al proveedor lo hace el form al guardar).
  const subirConstanciaProveedor = async (fileObj) => {
    if (!fileObj) return null;
    if (fileObj.size > 2 * 1024 * 1024) { alert(`❌ El archivo pesa ${(fileObj.size / 1024 / 1024).toFixed(2)} MB (límite 2 MB). Comprimilo antes de subir.`); return null; }
    try {
      const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(fileObj); });
      const fileId = uid();
      const ok = await store.set(fileKey(fileId), { name: fileObj.name, type: fileObj.type, size: fileObj.size, dataUrl });
      if (!ok) { alert("⚠️ No se pudo subir el archivo a la nube. Reintentá."); return null; }
      return { fileId, name: fileObj.name, type: fileObj.type, size: fileObj.size, subidaAt: new Date().toISOString() };
    } catch (e) { alert("Error subiendo la constancia: " + (e?.message || e)); return null; }
  };

  const upsertProvider = async (p) => {
    const exists = providers.find(x => x.id === p.id);
    const updated = { ...p, updatedAt: new Date().toISOString() };
    const next = exists ? providers.map(x => x.id === p.id ? updated : x) : [...providers, { ...updated, id: p.id || uid(), createdAt: new Date().toISOString() }];
    return await saveProviders(next);
  };
  // Proveedor marcado "no tiene constancia de pagos a cuenta" (retención 1 %).
  const provSinConstancia = (nombre) => {
    const k = String(nombre || "").trim().toLowerCase();
    const pv = k && providers.find(x => String(x.name || "").trim().toLowerCase() === k);
    return !!(pv && pv.sinConstancia && !pv.constanciaFile?.fileId);
  };
  const marcarSinConstancia = async (prov, valor) => {
    let nube;
    try { nube = await store.getCloud("cp-providers"); } catch { nube = null; }
    if (!Array.isArray(nube)) { alert("No hay conexión con la nube. No se guardó: reintentá."); return false; }
    if (!nube.some(x => x.id === prov.id)) { alert("No encontré este proveedor en la nube. Recargá la página."); return false; }
    const at = new Date().toISOString();
    const next = nube.map(x => x.id !== prov.id ? x : { ...x, sinConstancia: !!valor, sinConstanciaPor: valor ? (userName || userKey || "") : null, sinConstanciaAt: valor ? at : null, updatedAt: at });
    const ok = await store.set("cp-providers", next);
    if (!ok) { alert("No se pudo guardar. Reintentá."); return false; }
    try { const v = await store.getCloud("cp-providers"); const r = Array.isArray(v) && v.find(x => x.id === prov.id); if (!r || !!r.sinConstancia !== !!valor) { alert("No pude confirmar el guardado. Revisá y reintentá."); return false; } setProviders(v); } catch { setProviders(next); }
    return true;
  };
  const deleteProvider = async (id) => {
    return await saveProviders(providers.filter(x => x.id !== id));
  };
  // ── CRUD de Máquinas (solo GeoMachinery; mq-machines, merge por id) ──
  const saveMachines = async (next) => {
    setMachines(next);
    const merged = await mergeById("mq-machines", next, machines);
    if (merged !== next) setMachines(merged);
    return await store.set("mq-machines", merged);
  };
  const upsertMachine = async (m) => {
    const exists = machines.find(x => x.id === m.id);
    const updated = { ...m, updatedAt: new Date().toISOString() };
    const next = exists
      ? machines.map(x => x.id === m.id ? updated : x)
      : [...machines, { ...updated, id: m.id || uid(), createdAt: new Date().toISOString() }];
    return await saveMachines(next);
  };
  const deleteMachine = async (id) => saveMachines(machines.filter(x => x.id !== id));
  // Buscar proveedor por nombre (case-insensitive). Devuelve el objeto provider o null.
  const findProviderByName = (name) => {
    if (!name) return null;
    const lk = name.trim().toLowerCase();
    return providers.find(p => (p.name || "").trim().toLowerCase() === lk) || null;
  };

  // ── Enviar compra a Logistica como orden de recogida ──
  // Crea un despacho en lg-despachos con la info necesaria para que Logistica
  // coordine el retiro. Ana usa esto cuando ya hablo con el proveedor y
  // confirmo la fecha de retiro.
  //
  // ROBUSTEZ (mismo patron que sP() para purchases):
  // 1. PRE-FETCH cloud antes de save → evita pisar despachos que Oscar/Jorge
  //    agregaron concurrentemente (race condition entre 3 Macs simultaneas).
  // 2. MERGE por id → si nuestro local tiene una version del mismo id la nuestra
  //    gana; resto del cloud se preserva.
  // 3. VERIFICACION post-save → re-fetch cloud y confirmar que nuestro despacho
  //    quedo persistido. Si no, alerta explicita.
  const enviarAOrdenRecogida = async (purchase, opts = {}) => {
    const tStart = Date.now();
    console.group(`[enviarAOrdenRecogida] ${new Date().toISOString()}`);
    try {
      const rec = {
        id: uid(),
        source: CFG.despachoSource,
        sourcePurchaseId: purchase.id,
        tipo: CFG.despachoTipo,
        descripcion: purchase.description || "",
        origen: purchase.provider || "Proveedor",
        destino: `Proyecto ${purchase.projectCode || ""}`.trim(),
        projectCode: purchase.projectCode || "",
        vehicleId: "",
        motorista: "",
        fechaNecesaria: opts.fechaConfirmada || "",
        fechaProgramada: opts.fechaConfirmada || "",
        fechaEjecutada: "",
        estado: "pendiente",
        pickupInfo: {
          coordinadoPor: userName || userRole,
          coordinadoAt: new Date().toISOString(),
          fechaConfirmada: opts.fechaConfirmada || "",
          contactoProveedor: opts.contactoProveedor || "",
          notas: opts.notas || "",
        },
        notas: opts.notas ? `${CFG.notaDespacho}\n${opts.notas}` : "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      console.log("📦 Nuevo despacho a crear:", rec.id, "para compra", purchase.id);

      // 1) PRE-FETCH cloud
      const cloudPrevio = await store.get("lg-despachos");
      const cloudArr = Array.isArray(cloudPrevio) ? cloudPrevio : [];
      console.log("☁️ Cloud actual:", cloudArr.length, "despachos | Local:", despachos.length);

      // 2) Verificar idempotencia: si por alguna razon ya hay un despacho con
      // mismo sourcePurchaseId en cloud (race vs otro Ana en otra tab), abortar
      // y devolver el existente — evita duplicados.
      const existenteCloud = cloudArr.find(d => d.sourcePurchaseId === purchase.id);
      if (existenteCloud) {
        console.warn("⚠️ Ya existe despacho para esta compra en cloud:", existenteCloud.id, "— no duplico.");
        // Sincronizar local con cloud
        setDespachos(cloudArr);
        return { ok: true, despachoId: existenteCloud.id, alreadyExisted: true };
      }

      // 3) MERGE: tomar todo de cloud + agregar nuestro nuevo (cloud es source of truth
      // para no perder lo que Oscar/Jorge agregaron mientras Ana editaba)
      const localIds = new Set(despachos.map(d => d.id));
      const cloudIds = new Set(cloudArr.map(d => d.id));
      // Local-only (despachos que Ana edito/agrego pero aun no estan en cloud)
      const localOnly = despachos.filter(d => !cloudIds.has(d.id));
      if (localOnly.length > 0) {
        console.log(`📤 ${localOnly.length} despachos locales no estan en cloud — incluyendo en merge.`);
      }
      const cloudExtras = cloudArr.filter(d => !localIds.has(d.id));
      if (cloudExtras.length > 0) {
        console.log(`📥 ${cloudExtras.length} despachos en cloud no estaban en local — preservando.`);
      }
      // Merged = cloud (base autoritativa) + local-only + el nuevo rec
      const merged = [...cloudArr, ...localOnly, rec];
      console.log("🔀 Merged:", merged.length, "despachos");

      // 4) Save
      setDespachos(merged);
      const okSave = await store.set("lg-despachos", merged);
      console.log("☁️ Save lg-despachos →", okSave ? "OK" : "FAIL");

      // 5) VERIFICACION post-save: re-fetch y confirmar que nuestro despacho esta
      let verifiedOk = okSave;
      if (okSave) {
        try {
          const verify = await store.get("lg-despachos");
          const verifyArr = Array.isArray(verify) ? verify : [];
          const found = verifyArr.find(d => d.id === rec.id);
          if (!found) {
            verifiedOk = false;
            console.error("❌ VERIFICACION FALLO: cloud no devolvio el despacho recien creado");
          } else {
            console.log("✅ Verificado en cloud:", verifyArr.length, "despachos totales");
          }
        } catch (e) {
          console.warn("⚠️ No se pudo verificar post-save:", e?.message || e);
        }
      }

      const tEnd = Date.now();
      console.log(`⏱ enviarAOrdenRecogida completo en ${tEnd - tStart}ms. OK: ${verifiedOk}`);
      return { ok: verifiedOk, despachoId: rec.id };
    } finally {
      console.groupEnd();
    }
  };
  const cp = purchases.filter(p => p.company === co);

  // Lista unificada de proyectos (base + custom con metadata adicional).
  // Reglas:
  // - Para cada proyecto BASE: si hay una entrada custom con mismo short, sus campos
  //   sobreescriben los del base (name, code, costsRequestFile, etc.). Esto permite
  //   editar proyectos base sin tocar el codigo hardcoded.
  // - Si la entrada custom tiene `hidden: true`, el proyecto base NO se muestra
  //   (usado al renombrar un base — el alias viejo queda oculto).
  // - Si la entrada custom tiene `deleted: true`, tampoco se muestra (soft-delete).
  // - Proyectos custom puros (sin base) aparecen si no estan deleted/hidden.
  const getAllProjects = () => {
    const baseShorts = new Set(PROJECTS.map(p => p.short));
    const result = [];
    PROJECTS.forEach(p => {
      const extra = customProjects.find(cp => cp.short === p.short);
      if (extra?.hidden || extra?.deleted) return; // base oculto/borrado por override
      // Merge: base + extra (extra gana). Mantenemos isCustom: false porque sigue siendo base.
      const merged = { ...p, ...(extra || {}), isCustom: false };
      result.push(merged);
    });
    customProjects.forEach(cp => {
      if (baseShorts.has(cp.short)) return; // ya manejado arriba
      if (cp.hidden || cp.deleted) return;
      result.push({ ...cp, isCustom: true });
    });
    // ORDEN ALFABÉTICO (18-sep-2026, pedido de Gerson: "que los proyectos
    // aparezcan en orden alfabético cuando vas a poner un proyecto en una
    // solicitud de compra"). Se ordena en la FUENTE para que salga igual en
    // el form, en el filtro de Solicitudes y en la pestaña Proyectos.
    // `localeCompare` con sensitivity base: los acentos y las mayúsculas no
    // mandan a CIMENTACIÓN al final de la lista.
    result.sort((a, b) => String(a.short || "").localeCompare(String(b.short || ""), "es", { sensitivity: "base", numeric: true }));
    return result;
  };
  const allProjects = getAllProjects();
  const getProject = (short) => allProjects.find(p => p.short === short);

  // Actualizar metadata custom de un proyecto (base o nuevo)
  const upsertProjectMeta = async (short, patch) => {
    const base = PROJECTS.find(p => p.short === short);
    const existing = customProjects.find(cp => cp.short === short);
    if (existing) {
      return await sCP(customProjects.map(cp => cp.short === short ? { ...cp, ...patch } : cp));
    } else {
      const seed = base ? { short: base.short, name: base.name, code: base.code } : { short };
      return await sCP([...customProjects, { ...seed, ...patch, createdAt: new Date().toISOString() }]);
    }
  };

  // Eliminar un proyecto (custom puro o base, vía soft-delete).
  // - Si el proyecto tiene solicitudes asociadas, NO se permite borrar (hay que migrarlas
  //   o renombrar primero). Se le indica al usuario que use el rename con cascade.
  // - Para customProjects puros: se quita del array.
  // - Para proyectos BASE: se agrega una entrada custom con { deleted: true } para
  //   ocultarlo (soft-delete; revertible editando customProjects manualmente).
  const deleteProject = async (short) => {
    const asociadas = purchases.filter(p => p.projectCode === short);
    if (asociadas.length > 0) {
      alert(
        `❌ No se puede eliminar el proyecto "${short}" porque tiene ${asociadas.length} solicitud(es) asociada(s).\n\n` +
        `Para eliminarlo:\n` +
        `1) Renombra el alias (renombra con cascade — las solicitudes se transfieren al nuevo proyecto),\n  o\n` +
        `2) Elimina manualmente las solicitudes asociadas primero.`
      );
      return false;
    }
    const baseProj = PROJECTS.find(p => p.short === short);
    if (!confirm(`¿Eliminar el proyecto "${short}"?${baseProj ? "\n\n(Es un proyecto base del sistema. Se va a ocultar — podes restaurarlo si lo necesitas.)" : ""}\n\nEsta accion solo se puede deshacer manualmente.`)) return false;

    let nextCP;
    const existingCustom = customProjects.find(cp => cp.short === short);
    if (baseProj) {
      // Soft-delete del base: agregar override con deleted: true
      if (existingCustom) {
        nextCP = customProjects.map(cp => cp.short === short ? { ...cp, deleted: true, deletedAt: new Date().toISOString() } : cp);
      } else {
        nextCP = [...customProjects, { short, deleted: true, deletedAt: new Date().toISOString() }];
      }
    } else {
      // Custom puro: lo eliminamos directamente del array
      nextCP = customProjects.filter(cp => cp.short !== short);
    }
    setCustomProjects(nextCP);
    const ok = await store.set("cp-projects", nextCP);
    if (ok) {
      alert(`✓ Proyecto "${short}" eliminado.`);
    } else {
      alert(`⚠️ El cambio se guardo en este dispositivo pero hubo un problema sincronizando con la nube.`);
    }
    return ok;
  };

  // Renombrar el alias de un proyecto en cascada:
  // - Actualiza customProjects (cambia el short)
  // - Actualiza TODAS las solicitudes de compra que usaban el alias viejo → al nuevo
  // - Si el alias viejo era de un proyecto base de PROJECTS, crea una entrada
  //   custom con el nuevo short para "ocultar" el base con el nombre/code editado.
  // Devuelve true si tuvo exito, false si fue cancelado o hubo error.
  const renameProjectAlias = async (oldShort, newShort, patch) => {
    if (!oldShort || !newShort || oldShort === newShort) return false;
    // Validar conflicto: si newShort ya existe en otro proyecto (custom o base)
    if (allProjects.some(p => p.short === newShort)) {
      alert(`❌ Ya existe un proyecto con el alias "${newShort}". Elegi otro.`);
      return false;
    }
    // Contar solicitudes afectadas
    const afectadas = purchases.filter(p => p.projectCode === oldShort);
    const baseProj = PROJECTS.find(p => p.short === oldShort);
    const advertenciaBase = baseProj ? `\n\nNota: "${oldShort}" es un proyecto base del sistema. El alias viejo seguira existiendo en el codigo, pero quedara oculto bajo el nuevo nombre.` : "";
    const mensaje = `¿Renombrar alias "${oldShort}" → "${newShort}"?\n\n` +
      `Esto va a actualizar ${afectadas.length} solicitud(es) existente(s) ` +
      `que apuntaban a "${oldShort}". Despues van a aparecer correctamente bajo "${newShort}".` +
      advertenciaBase + `\n\n¿Continuar?`;
    if (!confirm(mensaje)) return false;

    // 1) Actualizar customProjects: el item con oldShort pasa a newShort
    let nextCP;
    const existingCustom = customProjects.find(cp => cp.short === oldShort);
    if (existingCustom) {
      // El proyecto vive en customProjects → simplemente actualizo el short
      nextCP = customProjects.map(cp => cp.short === oldShort ? { ...cp, ...patch, short: newShort, renamedFrom: oldShort, renamedAt: new Date().toISOString() } : cp);
    } else {
      // Era proyecto BASE sin override custom previo. Necesito:
      //   a) Ocultar el base viejo agregando una entrada con { short: oldShort, hidden: true }
      //   b) Crear la nueva entrada custom con el nuevo short y los datos editados
      const seed = baseProj ? { name: baseProj.name, code: baseProj.code } : {};
      nextCP = [
        ...customProjects,
        { short: oldShort, hidden: true, renamedTo: newShort, hiddenAt: new Date().toISOString() },
        { ...seed, ...patch, short: newShort, renamedFrom: oldShort, createdAt: new Date().toISOString() },
      ];
    }

    // 2) Actualizar todas las solicitudes que usaban el alias viejo
    const nextPurchases = purchases.map(p => p.projectCode === oldShort ? { ...p, projectCode: newShort } : p);

    // 3) Persistir AMBOS atomicamente. Primero customProjects (rapido) y despues
    // purchases (que puede tener archivos pesados).
    setCustomProjects(nextCP);
    store.set("cp-projects", nextCP);
    const ok = await sP(nextPurchases);

    if (ok) {
      alert(`✓ Renombrado: "${oldShort}" → "${newShort}".\n${afectadas.length} solicitud(es) actualizada(s).`);
    } else {
      alert(`⚠️ El renombre se guardo en este dispositivo pero hubo un problema sincronizando con la nube. Revisa el mensaje anterior y reintenta si es necesario.`);
    }
    return ok;
  };

  const addAudit = (p, action, note) => ({
    ...p,
    audit: [...(p.audit || []), { action, by: userName || userRole, role: userRole, at: new Date().toISOString(), note: note || "" }],
  });

  // Devuelve la promise de sP (true=OK, false=fallo) para que los callers que
  // hacen uploads de archivos puedan AWAIT y dar feedback al usuario en caso
  // de error. Antes esto retornaba void y los errores quedaban en silencio.
  const updatePurchase = (updated) => sP(purchases.map(p => p.id === updated.id ? updated : p));

  // ── GUARDAR LA LISTA DE PRIORIDADES (18-sep-2026) ───────────────────────
  // Array chiquito y propio, pero igual lo pueden tocar dos personas de
  // Finanzas a la vez. Reglas (mismas que el resto del módulo):
  //   · pre-fetch con getCloud — si la nube no responde, NO se guarda.
  //   · RESCATE: lo que alguien más agregó y yo nunca tuve se conserva (se
  //     pega al final); lo que yo saqué a propósito no revive, porque estaba
  //     en mi lista previa.
  //   · verify releyendo la nube: todos MIS ids tienen que estar.
  // ── Guardado de las LISTAS PROPIAS de GeoShopping (cp-prioridades, cp-cxp) ──
  // Arrays chiquitos de {id, ...} cuyo dueño es este módulo. Mismas reglas de
  // siempre: pre-fetch con getCloud (si la nube no responde NO se guarda y se
  // revierte la pantalla), RESCATE de lo que otro agregó y yo nunca tuve (lo
  // que yo saqué a propósito no revive, porque estaba en mi lista previa) y
  // verify releyendo la nube.
  const sListaPropia = async ({ key, next, previa, setLista, setSaving, etiqueta }) => {
    setLista(next);
    setSaving(true);
    lastLocalMutAtRef.current = Date.now();
    try {
      let cloud;
      try { cloud = await store.getCloud(key); }
      catch (e) {
        console.error(`[${key}] nube no responde:`, e?.message || e);
        setLista(previa);
        alert(`⚠️ No hay conexión con la nube.\n\nNo se guardó el cambio en ${etiqueta}. Esperá unos segundos y volvé a intentar.`);
        return false;
      }
      const cloudArr = Array.isArray(cloud) ? cloud : [];
      const idsMios = new Set(next.map(x => x.id));
      const idsPrevios = new Set(previa.map(x => x.id));
      const ajenas = cloudArr.filter(c => c && c.id && !idsMios.has(c.id) && !idsPrevios.has(c.id));
      const merged = [...next, ...ajenas];
      const ok = await store.set(key, merged);
      if (!ok) {
        setLista(previa);
        alert(`⚠️ No se pudo guardar ${etiqueta}. Volvé a intentar.`);
        return false;
      }
      let verify;
      try { verify = await store.getCloud(key); } catch { verify = null; }
      if (Array.isArray(verify)) {
        const enNube = new Set(verify.map(x => x?.id));
        const faltan = next.filter(x => !enNube.has(x.id));
        if (faltan.length) {
          alert(`⚠️ ${etiqueta} se guardó incompleta (${faltan.length} solicitud(es) no quedaron en la nube). Recargá la página y revisá antes de seguir.`);
          return false;
        }
      }
      setLista(merged);
      lastLocalMutAtRef.current = Date.now();
      return true;
    } finally { setSaving(false); }
  };

  const sPri = (next) => sListaPropia({
    key: CFG.priKey, next, previa: prioridadesRef.current || [],
    setLista: setPrioridades, setSaving: setPriSaving, etiqueta: "la lista de prioridades",
  });
  const sCxp = (next) => sListaPropia({
    key: CFG.cxpKey, next, previa: cxpRef.current || [],
    setLista: setCxp, setSaving: setCxpSaving, etiqueta: "la programación de pagos",
  });

  // Al APROBAR una solicitud (25-sep-2026, pedido de Finanzas): según su
  // `destinoPago` entra sola a Prioridades (con su fecha tope) o a Cuentas por
  // pagar (un pago por el total, en su fecha — si es plan de pagos, Christian
  // ajusta el monto y agrega los demás abonos). "normal" no toca nada: el
  // Calendario la lee directo de `fechaPagoRequerida`. Idempotente: si ya
  // está, solo actualiza la fecha. Devuelve el nombre de la pestaña o null.
  const encolarPago = async (p) => {
    const fecha = p?.fechaPagoRequerida || "";
    const ahora = new Date().toISOString();
    if (p?.destinoPago === "prioridad") {
      const cur = prioridadesRef.current || [];
      const ya = cur.find(e => e.id === p.id);
      if (ya && (ya.fechaRequerida || "") === fecha) return "Prioridades";
      const next = ya ? cur.map(e => e.id === p.id ? { ...e, fechaRequerida: fecha } : e)
        : [...cur, { id: p.id, urgente: false, addedBy: userName, createdAt: ahora, fechaRequerida: fecha }];
      return (await sPri(next)) ? "Prioridades" : null;
    }
    if (p?.destinoPago === "cxp") {
      const cur = cxpRef.current || [];
      // PAGO PARCIAL (11-nov-2026): cada pedido es UN pago programado, por lo
      // pedido y con el id del pedido (idempotente: re-encolar solo lo ajusta).
      const sol = usaPagosParciales(p) && p.pagoSolicitado?.id ? p.pagoSolicitado : null;
      if (sol) {
        const ya = cur.find(e => e.id === sol.id);
        const entrada = { id: sol.id, purchaseId: p.id, fecha: sol.fechaRequerida || fecha || hoyISO(), monto: pagoSolicitadoDe(p), nota: sol.nota || "", addedBy: ya?.addedBy || userName, createdAt: ya?.createdAt || ahora };
        if (ya && ya.fecha === entrada.fecha && Number(ya.monto) === entrada.monto) return "Cuentas por pagar";
        const next = ya ? cur.map(e => e.id === sol.id ? { ...e, ...entrada } : e) : [...cur, entrada];
        return (await sCxp(next)) ? "Cuentas por pagar" : null;
      }
      const suyas = cur.filter(e => e.purchaseId === p.id);
      if (suyas.length > 1) return "Cuentas por pagar";          // plan de abonos ya armado: no se toca
      if (suyas.length === 1) {
        if (!fecha || suyas[0].fecha === fecha) return "Cuentas por pagar";
        return (await sCxp(cur.map(e => e.id === suyas[0].id ? { ...e, fecha } : e))) ? "Cuentas por pagar" : null;
      }
      const next = [...cur, { id: uid(), purchaseId: p.id, fecha: fecha || hoyISO(), monto: Number(p.amount) || 0, nota: "", addedBy: userName, createdAt: ahora }];
      return (await sCxp(next)) ? "Cuentas por pagar" : null;
    }
    return null;
  };

  // ── SALIDAS ALTERNATIVAS DEL KANBAN DE ANA (ago 2026) ──
  // Hasta ahora una compra pagada SOLO salia de "Por coordinar" mandandola a
  // Logistica. Dos casos reales de la empresa no encajaban ahi:
  //   1) El PROVEEDOR la lleva directo al proyecto (no hay que ir a traerla).
  //   2) Rentas y servicios (ej. "Pago de seguridad mayo") que no llevan
  //      ficha de recibido ni despacho — solo hay que cerrarlas.
  // Ambas escriben con updatePurchase (merge + verify de sP) y dejan huella
  // en el audit log.
  const marcarEntregaDirecta = async (purchase, { fecha, hora, contacto, notas }) => {
    const arrivalAt = new Date(`${fecha}T${hora || "00:00"}`).toISOString();
    const rec = {
      ...purchase,
      deliveryStatus: "entrega_proveedor",
      delivery: {
        ...(purchase.delivery || {}),
        entregaDirecta: true,
        arrivalAt,
        arrivalContacto: contacto || "",
        arrivalNotas: notas || "",
        expectedDate: fecha,               // compat con la vista de Recepcion
        coordinadoPor: userName,
        updatedAt: new Date().toISOString(),
      },
    };
    const saved = addAudit(rec, "entrega_directa_proveedor", `Proveedor entrega en proyecto el ${fecha} ${hora || ""}`.trim());
    const ok = await updatePurchase(saved);
    if (!ok) alert("⚠️ Se marcó en este dispositivo pero NO se sincronizó a la nube. Reintentá.");
    return ok;
  };

  // Deshacer la entrega directa: el proveedor no cumplio y hay que mandar el
  // camion. Vuelve a "Por coordinar" conservando el historial en el audit.
  const revertirEntregaDirecta = async (purchase) => {
    if (!confirm(`¿El proveedor NO la va a entregar?\n\n${purchase.provider} — ${purchase.description}\n\nVuelve a "Por coordinar" para que la mandés a Logística.`)) return false;
    const rec = {
      ...purchase,
      deliveryStatus: "pendiente_entrega",
      delivery: { ...(purchase.delivery || {}), entregaDirecta: false, updatedAt: new Date().toISOString() },
    };
    const saved = addAudit(rec, "entrega_directa_revertida", "El proveedor no la entrega — vuelve a coordinacion");
    const ok = await updatePurchase(saved);
    if (!ok) alert("⚠️ Se revirtió en este dispositivo pero NO se sincronizó a la nube. Reintentá.");
    return ok;
  };

  // Reabrir una compra cerrada sin ficha (se cerro por error). Solo admin.
  const reabrirCerrada = async (purchase) => {
    if (!confirm(`¿REABRIR ${purchase.provider} — ${purchase.description}?\n\nVuelve al circuito como pendiente de entrega.`)) return false;
    const rec = {
      ...purchase,
      deliveryStatus: "pendiente_entrega",
      delivery: { ...(purchase.delivery || {}), cerradaSinFicha: false, reabiertaPor: userName, reabiertaAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    };
    const saved = addAudit(rec, "reabierta", "Compra reabierta (estaba cerrada sin ficha)");
    const ok = await updatePurchase(saved);
    if (!ok) alert("⚠️ Se reabrió en este dispositivo pero NO se sincronizó a la nube. Reintentá.");
    return ok;
  };

  // "ES SERVICIO" (23-sep-2026 — antes "Sin ficha"): saca de "Por coordinar"
  // una compra que en realidad es un servicio de proveedor (colado de
  // concreto, topografía, rentas…) y la manda a "Por cerrar contable" sin
  // pedir ficha. Es el mismo cierre que ahora se hace SOLO al pagar cuando la
  // solicitud viene marcada como Servicio; este botón queda para el acumulado
  // viejo y para las que alguien olvidó marcar. Un solo confirm — antes pedía
  // además un prompt con el motivo y a Ana le costaba 2 ventanas por compra.
  // Marca también `tipoCompra: "servicio"` para que quede bien clasificada.
  const cerrarSinFicha = async (purchase) => {
    // GeoMachinery (28-sep-2026): es su "Cerrar sin logística" de siempre —
    // no aplica retiro (servicio en sitio, lo recoge Fernando, etc.).
    if (esMaq) {
      if (!confirm(`¿Cerrar "${purchase.provider} — ${(purchase.description || "").slice(0, 60)}" SIN enviar a logística?\n\nUsalo cuando no aplica retiro (servicio en sitio, lo recoge Fernando, etc.). Pasa a Por cerrar contable.`)) return false;
      const recM = { ...purchase, deliveryStatus: "cerrado", delivery: { ...(purchase.delivery || {}), cerradaSinFicha: true, closingNotes: purchase.delivery?.closingNotes || "Cerrada sin logística", closedBy: userName, closedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } };
      const okM = await updatePurchase(addAudit(recM, "closed_no_logistics", "Cerrada sin envio a logistica"));
      if (!okM) alert("⚠️ Se cerró en este dispositivo pero NO se sincronizó a la nube. Reintentá.");
      return okM;
    }
    if (!confirm(`¿Es un SERVICIO de proveedor?\n\n${purchase.provider} — ${purchase.description}\n${fmtL(Number(purchase.amount) || 0)}\n\nSale de Por coordinar y pasa a Por cerrar contable. No se coordina ni se le pide ficha de recibido.`)) return false;
    const rec = {
      ...purchase,
      tipoCompra: "servicio",
      deliveryStatus: "cerrado",
      delivery: {
        ...(purchase.delivery || {}),
        cerradaSinFicha: true,
        esServicio: true,
        closingNotes: "Servicio de proveedor — no lleva ficha de recibido",
        closedBy: userName,
        closedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
    const saved = addAudit(rec, "closed_no_ficha", `Marcada como servicio de proveedor por ${userName || "—"}: pasa a Por cerrar contable`);
    const ok = await updatePurchase(saved);
    if (!ok) alert("⚠️ Se marcó en este dispositivo pero NO se sincronizó a la nube. Reintentá.");
    return ok;
  };

  // Subir ficha firmada desde el Kanban (sin abrir el detail). Pedido del
  // coordinador: Jorge necesita poder subir la ficha directo desde la lista
  // de compras "En logistica" sin tener que abrir cada solicitud. El upload
  // es atomico: archivo a row separada + referencia en la compra + estado
  // "ficha_adjunta". Mismo flujo que LogisticsModule.uploadFichaFirmada,
  // pero standalone (no requiere despacho — funciona aunque la compra no
  // tenga orden de recogida formal).
  const uploadFichaFromCard = async (purchase, fileObj) => {
    if (!fileObj) return false;
    if (fileObj.size > 2 * 1024 * 1024) {
      alert(`❌ El archivo pesa ${(fileObj.size / 1024 / 1024).toFixed(2)} MB.\n\nLimite maximo: 2 MB por archivo.\n\nReduci antes de subir:\n• PDFs: https://smallpdf.com/compress-pdf\n• Fotos: exportar como JPG calidad media`);
      return false;
    }
    try {
      // 1) Leer como dataUrl
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(fileObj);
      });

      // 2) Subir archivo a row separada
      const fileId = uid();
      const content = { name: fileObj.name, type: fileObj.type, size: fileObj.size, dataUrl };
      const okFile = await store.set(fileKey(fileId), content);
      if (!okFile) {
        alert("⚠️ No se pudo subir el archivo a la nube. Verifica tu conexion e intenta de nuevo.");
        return false;
      }

      // 3) Pre-fetch cp-purchases DIRECTO de la nube para no pisar cambios
      // concurrentes de Ana/Carolina. Antes usaba store.get con fallback al
      // state del render: ante un timeout eso reescribia TODO el array desde
      // una foto vieja y borraba solicitudes ajenas (fix ago 2026). Sin nube
      // se aborta — el archivo ya subio y se puede reintentar el enlace.
      let cloudPurchases;
      try {
        cloudPurchases = await store.getCloud(CFG.key);
      } catch (e) {
        alert("⚠️ No hay conexión con la nube.\n\nEl archivo se subió pero NO se enlazó a la solicitud (no se guardó nada más, para no arriesgar solicitudes de otros). Reintentá en un momento.");
        return false;
      }
      if (!Array.isArray(cloudPurchases)) {
        alert("⚠️ No se pudo leer la lista de solicitudes desde la nube. Reintentá en un momento.");
        return false;
      }
      const arr = cloudPurchases;
      const idx = arr.findIndex(p => p.id === purchase.id);
      if (idx === -1) {
        alert("⚠️ No se encontro la compra original. Recargar la pagina e intenta de nuevo.");
        return false;
      }

      // 4) Actualizar la compra con la referencia
      const orig = arr[idx];
      const updated = {
        ...orig,
        deliveryStatus: "ficha_adjunta",
        delivery: {
          ...(orig.delivery || {}),
          fichaFile: { fileId, name: fileObj.name, type: fileObj.type, size: fileObj.size },
          fichaScanned: true,
          fichaUploadedAt: new Date().toISOString(),
        },
        audit: [
          ...(orig.audit || []),
          {
            action: "ficha_uploaded_from_kanban",
            by: userName || userRole,
            role: userRole,
            at: new Date().toISOString(),
            note: `Ficha firmada subida desde Compras (Kanban): ${fileObj.name}`,
          },
        ],
      };
      const nextPurchases = [...arr];
      nextPurchases[idx] = updated;

      // 5) Save
      const okSave = await store.set(CFG.key, nextPurchases);
      if (!okSave) {
        alert("⚠️ El archivo se subio pero no se pudo enlazar a la compra. Reintenta el upload.");
        return false;
      }
      setPurchases(nextPurchases);
      return true;
    } catch (err) {
      console.error("uploadFichaFromCard error:", err);
      alert("Error subiendo la ficha: " + (err?.message || err));
      return false;
    }
  };
  const removePurchase = (id) => sP(purchases.filter(p => p.id !== id));

  // ── BORRADO TOTAL DE UNA SOLICITUD (20-ago-2026) ─────────────────────────
  // SOLO Gerson (pedido explícito: "solo a mi porfa"). Es para pruebas y
  // solicitudes creadas por error que ya avanzaron en el flujo — las demás
  // opciones de borrado no llegan a los pasos de logística / cierre contable.
  // Limpia TODO el rastro: la solicitud, los despachos que generó en
  // GeoLogistics y los archivos adjuntos (que si no quedan huérfanos en la
  // base). Patrón robusto: getCloud + verify; sin nube, no borra nada.
  // Una compra está CERRADA contablemente si conta trae la factura, el paquete
  // digitalizado, o si se cerró a mano por ser REZAGADA del flujo viejo
  // (conta.legacy — 20-ago-2026: cientos de compras anteriores a este flujo ya
  // habían cerrado con conta en la vida real pero quedaron varadas acá).
  const yaCerradaConta = (z) => !!(z?.conta?.fileId || z?.conta?.facturaFile?.fileId || z?.conta?.legacy);
  const puedeBorrarSolicitud = userName === "Lic. Gerson Trochez";
  // ── CIERRE DE REZAGADAS (20-ago-2026, solo Gerson) ───────────────────────
  // Las compras anteriores a este flujo ya cerraron con Contabilidad en la
  // vida real, pero en el sistema quedaron varadas en cualquier fase. Esto
  // las manda a "Cerradas contablemente" registrando QUIÉN las cerró, sin
  // pedir archivo (no existe digitalizado de las viejas).
  const aplicarCierreRezagadas = async (lista, responsable, nota) => {
    if (!lista.length) return alert("No hay solicitudes que cerrar con ese criterio.");
    const ids = new Set(lista.map(z => z.id));
    let cloud;
    try { cloud = await store.getCloud(CFG.key); }
    catch { alert("⚠️ Sin conexión con la nube — no se cerró nada. Reintentá."); return false; }
    if (!Array.isArray(cloud)) { alert("⚠️ No se pudo leer la lista desde la nube."); return false; }
    const at = new Date().toISOString();
    const next = cloud.map(z => {
      if (!z || !ids.has(z.id) || yaCerradaConta(z)) return z;
      return {
        ...z,
        conta: { legacy: true, tipo: "rezagada", cerradoPor: responsable, cerradoAt: at, nota: nota || "" },
        audit: [...(z.audit || []), {
          ts: at, action: "cierre_contable_rezagada", by: userName || userRole, role: userRole,
          note: `Cerrada contablemente (rezagada del flujo anterior) — responsable: ${responsable}${nota ? ` · ${nota}` : ""}`,
        }],
      };
    });
    const ok = await store.set(CFG.key, next);
    let verified = false;
    try {
      const back = await store.getCloud(CFG.key);
      verified = Array.isArray(back) && lista.every(z => { const f = back.find(y => y && y.id === z.id); return f && yaCerradaConta(f); });
    } catch { verified = false; }
    if (!ok || !verified) { alert("⚠️ No se pudo VERIFICAR el cierre en la nube — reintentá."); return false; }
    setPurchases(next);

    // Cerrar también los despachos abiertos de esas compras: si no, quedan
    // trabados en el kanban de Logística pidiendo una ficha que nunca va a
    // llegar (son del flujo viejo).
    try {
      const cd = await store.getCloud("lg-despachos");
      if (Array.isArray(cd)) {
        let tocados = 0;
        const nd = cd.map(d => {
          if (!d || !ids.has(d.sourcePurchaseId) || d.estado === "cerrado" || d.estado === "cancelado") return d;
          tocados++;
          return { ...d, estado: "cerrado", fechaEjecutada: d.fechaEjecutada || at.slice(0, 10), updatedAt: at };
        });
        if (tocados) await store.set("lg-despachos", nd);
      }
    } catch { /* best effort: la compra ya quedó cerrada */ }
    return true;
  };

  const borrarSolicitudCompleta = async (p) => {
    if (!puedeBorrarSolicitud) return;
    const docs = [
      p.quoteFile && "cotización",
      p.receiptFile && "comprobante de pago",
      p.delivery?.fichaFile && "ficha de recibido",
      (p.conta?.facturaFile || p.conta?.fileId) && "cierre contable",
    ].filter(Boolean);
    const desps = despachos.filter(d => d && d.sourcePurchaseId === p.id);
    if (!confirm(`🗑 ¿BORRAR DEFINITIVAMENTE esta solicitud?\n\n${p.codigo || "sin código"} — ${p.provider || ""}\n${(p.description || "").slice(0, 90)}\n${fmtL(p.amount)}\n\nSe elimina la solicitud${desps.length ? `, ${desps.length} despacho(s) en GeoLogistics` : ""}${docs.length ? ` y sus archivos (${docs.join(", ")})` : ""}.\n\nNO se puede deshacer. Es para pruebas o solicitudes creadas por error.`)) return;
    if (docs.length && !confirm(`Última confirmación: esta solicitud YA tiene ${docs.join(", ")}.\n\n¿Seguro que la borrás?`)) return;

    // 1) Solicitud (getCloud + verify)
    let cloud;
    try { cloud = await store.getCloud(CFG.key); }
    catch { return alert("⚠️ Sin conexión con la nube — no se borró nada. Reintentá."); }
    if (!Array.isArray(cloud)) return alert("⚠️ No se pudo leer la lista desde la nube — no se borró nada.");
    const next = cloud.filter(z => z && z.id !== p.id);
    if (next.length === cloud.length) {
      alert("Esa solicitud ya no existe en la nube (alguien la borró antes). Se refresca la vista.");
      setPurchases(next); return;
    }
    const ok = await store.set(CFG.key, next);
    let verified = false;
    try { const back = await store.getCloud(CFG.key); verified = Array.isArray(back) && !back.some(z => z && z.id === p.id); } catch { verified = false; }
    if (!ok || !verified) return alert("⚠️ No se pudo VERIFICAR el borrado en la nube — reintentá.");
    setPurchases(next);

    // 2) Despachos vinculados (best effort: la compra ya se fue)
    if (desps.length) {
      try {
        const cd = await store.getCloud("lg-despachos");
        if (Array.isArray(cd)) {
          const nd = cd.filter(d => !(d && d.sourcePurchaseId === p.id));
          if (nd.length !== cd.length) await store.set("lg-despachos", nd);
        }
      } catch { alert("La solicitud se borró, pero no se pudieron quitar sus despachos de GeoLogistics. Borralos a mano desde ese módulo."); }
    }

    // 3) Archivos adjuntos (quiet: si alguno falla es basura huérfana, no vale asustar)
    const fileIds = [
      p.quoteFile?.fileId, p.receiptFile?.fileId,
      p.delivery?.fichaFile?.fileId,
      p.conta?.facturaFile?.fileId, p.conta?.fileId,
    ].filter(Boolean);
    for (const fid of fileIds) {
      try { await store.remove(fileKey(fid), { quiet: true }); } catch { /* huérfano */ }
    }
    alert(`🗑 Solicitud ${p.codigo || ""} eliminada por completo.`);
  };

  // ── MIGRACIÓN: asignar código a las solicitudes viejas (19-ago-2026) ──
  // Solo admin. Numera por orden de CREACIÓN (createdAt) dentro de cada año,
  // respetando los códigos que ya existan. getCloud + verify, como todo lo
  // que reescribe el array completo.
  const asignarCodigosFaltantes = async () => {
    const sinCodigo = purchases.filter(p => p && !p.codigo);
    if (!sinCodigo.length) return alert("Todas las solicitudes ya tienen código. ✔");
    if (!confirm(`¿Asignar código a ${sinCodigo.length} solicitud(es) sin código?\n\nSe numeran por fecha de creación con el formato ${CFG.prefijo}-AÑO-0000. Las que ya tienen código NO se tocan.`)) return;
    let cloud;
    try { cloud = await store.getCloud(CFG.key); }
    catch { return alert("⚠️ Sin conexión con la nube — no se asignó nada. Reintentá."); }
    if (!Array.isArray(cloud)) return alert("⚠️ No se pudo leer la lista desde la nube.");
    const contadores = {};
    cloud.forEach(p => {
      const m = new RegExp(`^${CFG.prefijo}-(\\d{4})-(\\d+)$`).exec(String(p?.codigo || ""));
      if (m) { const y = m[1], n = parseInt(m[2], 10); contadores[y] = Math.max(contadores[y] || 0, n); }
    });
    const orden = cloud.map((p, i) => ({ p, i })).filter(x => x.p && !x.p.codigo)
      .sort((a, b) => String(a.p.createdAt || "").localeCompare(String(b.p.createdAt || "")) || a.i - b.i);
    const next = [...cloud];
    orden.forEach(({ p, i }) => {
      const y = String(p.createdAt || new Date().toISOString()).slice(0, 4);
      contadores[y] = (contadores[y] || 0) + 1;
      next[i] = { ...p, codigo: `${CFG.prefijo}-${y}-${String(contadores[y]).padStart(4, "0")}` };
    });
    const ok = await store.set(CFG.key, next);
    let verified = false;
    try { const back = await store.getCloud(CFG.key); verified = Array.isArray(back) && back.filter(p => p && !p.codigo).length === 0; } catch { verified = false; }
    if (!ok || !verified) return alert("⚠️ No se pudo VERIFICAR la asignación en la nube — reintentá.");
    setPurchases(next);
    alert(`✅ Listo: ${orden.length} solicitud(es) numeradas.`);
  };

  // ── CIERRE CONTABLE (ago 2026, flujo de Ana) ──
  // El "paquete" físico (ficha firmada + factura + comprobante) se entrega a
  // Contabilidad; cuando conta lo devuelve procesado, Ana sube el paquete
  // completo DIGITALIZADO acá. Ese upload es LA regla del cierre: sin paquete
  // subido la compra sigue "por cerrar contablemente". Mismo patrón atómico
  // que uploadFichaFromCard (archivo a row propia + getCloud + enlace).
  // El campo `conta` es ortogonal a deliveryStatus — no toca ningún flujo
  // existente (Resumen/Dashboard/Recepción siguen leyendo deliveryStatus).
  const uploadPaqueteConta = async (purchase, fileObj, tipo = "paquete") => {
    if (!fileObj) return false;
    if (fileObj.size > 2 * 1024 * 1024) {
      alert(`❌ El archivo pesa ${(fileObj.size / 1024 / 1024).toFixed(2)} MB.\n\nLimite maximo: 2 MB por archivo.\n\nReduci antes de subir:\n• PDFs: https://smallpdf.com/compress-pdf\n• Fotos: exportar como JPG calidad media`);
      return false;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(fileObj);
      });
      const fileId = uid();
      const okFile = await store.set(fileKey(fileId), { name: fileObj.name, type: fileObj.type, size: fileObj.size, dataUrl });
      if (!okFile) { alert("⚠️ No se pudo subir el archivo a la nube. Reintentá."); return false; }
      let cloudPurchases;
      try { cloudPurchases = await store.getCloud(CFG.key); }
      catch { alert("⚠️ Sin conexión con la nube. El archivo subió pero NO se enlazó — reintentá en un momento."); return false; }
      if (!Array.isArray(cloudPurchases)) { alert("⚠️ No se pudo leer la lista de solicitudes. Reintentá."); return false; }
      const idx = cloudPurchases.findIndex(p => p.id === purchase.id);
      if (idx === -1) { alert("⚠️ No se encontró la compra. Recargá la página."); return false; }
      const orig = cloudPurchases[idx];
      const updated = {
        ...orig,
        conta: {
          // "factura": solo la factura escaneada (lo normal — conta ya tiene
          // el resto del paquete impreso). "paquete": el paquete completo
          // digitalizado. Cualquiera de las dos CIERRA la compra.
          ...(tipo === "factura"
            ? { facturaFile: { fileId, name: fileObj.name, type: fileObj.type, size: fileObj.size } }
            : { fileId, name: fileObj.name, type: fileObj.type, size: fileObj.size }),
          tipo,
          cerradoPor: userName, cerradoAt: new Date().toISOString(),
        },
        audit: [...(orig.audit || []), {
          action: "cierre_contable", by: userName || userRole, role: userRole,
          at: new Date().toISOString(),
          note: `Cerrada contablemente — ${tipo === "factura" ? "factura escaneada" : "paquete digitalizado"}: ${fileObj.name}`,
        }],
      };
      const next = [...cloudPurchases];
      next[idx] = updated;
      const okSave = await store.set(CFG.key, next);
      if (!okSave) { alert("⚠️ El archivo subió pero no se enlazó. Reintentá el upload."); return false; }
      setPurchases(next);
      return true;
    } catch (err) {
      console.error("uploadPaqueteConta error:", err);
      alert("Error subiendo el paquete: " + (err?.message || err));
      return false;
    }
  };

  // Reabrir un cierre contable hecho por error (solo admin y Ana).
  const reabrirCierreConta = async (purchase) => {
    if (!confirm(`¿REABRIR el cierre contable de ${purchase.provider} — ${purchase.description}?\n\nVuelve a "Por cerrar contablemente". El paquete subido queda en el historial.`)) return false;
    let cloudPurchases;
    try { cloudPurchases = await store.getCloud(CFG.key); }
    catch { alert("⚠️ Sin conexión con la nube — no se reabrió."); return false; }
    const idx = (cloudPurchases || []).findIndex(p => p.id === purchase.id);
    if (idx === -1) { alert("⚠️ No se encontró la compra."); return false; }
    const orig = cloudPurchases[idx];
    const updated = {
      ...orig,
      conta: null,
      contaAnterior: orig.conta || null,
      audit: [...(orig.audit || []), { action: "cierre_contable_reabierto", by: userName || userRole, role: userRole, at: new Date().toISOString(), note: "Cierre contable reabierto" }],
    };
    const next = [...cloudPurchases]; next[idx] = updated;
    const ok = await store.set(CFG.key, next);
    if (ok) setPurchases(next);
    else alert("⚠️ No se sincronizó — reintentá.");
    return ok;
  };

  // Paquete imprimible para conta: portada con los datos de la compra +
  // los documentos adjuntos (imágenes embebidas a página; los PDF se listan
  // con aviso porque el navegador no los imprime embebidos de forma fiable).
  // ── PAQUETE DE CIERRE CONTABLE (19-ago-2026) ─────────────────────────────
  // UN solo PDF descargable con TODO adentro: portada con logo + checklist de
  // Contabilidad, y a continuación los documentos anexos (PDFs mergeados con
  // pdf-lib, imágenes embebidas a página). Antes era una página HTML que solo
  // listaba los PDFs "imprimilos aparte" — conta necesita el paquete completo
  // de una para engrapar la factura física y archivarlo.
  //
  // Checklist que exige conta: ficha de recibido (si aplica), comprobante de
  // pago, cotización, constancia de pagos a cuenta del proveedor y factura.
  const imprimirPaqueteConta = async (p) => {
    const pu = p;
    try {
      const cargar = async (ref) => {
        if (!ref?.fileId) return null;
        try { const f = await store.get(fileKey(ref.fileId)); return f?.dataUrl ? { ...ref, dataUrl: f.dataUrl, type: ref.type || f.type, name: ref.name || f.name } : null; }
        catch { return null; }
      };
      const prov = findProviderByName(pu.provider);
      const [comp, ficha, quote, constancia, factura] = await Promise.all([
        cargar(pu.receiptFile), cargar(pu.delivery?.fichaFile), cargar(pu.quoteFile),
        cargar(prov?.constanciaFile), cargar(pu.conta?.facturaFile),
      ]);
      // Abonos (17-oct-2026): conta necesita TODOS los comprobantes, no solo
      // el del último abono (que es el que queda en receiptFile).
      const abonosPaq = abonosVigentes(pu);
      const compAbonos = abonosPaq.length ? await Promise.all(abonosPaq.map(a => cargar(a.comprobante))) : [];

      const { jsPDF } = await safeDynamicImport(() => import("jspdf"), "jspdf");
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const PW = 210, PH = 297, M = 16, CW = PW - 2 * M;
      const T = PDF_TEMA;
      const fL = (n) => MONEDA + " " + Number(n || 0).toLocaleString("es-HN", { minimumFractionDigits: 2 });
      const tc = (c) => doc.setTextColor(...c);
      const fs = (n, st) => doc.setFont("helvetica", st || "normal").setFontSize(n);
      const tx = (t, x, yy, op) => doc.text(latin1(t), x, yy, op);

      // ── PORTADA (estilo único de reportes, 26-oct-2026) ──
      const nombreEmp = COMPANIES[pu.company]?.name || pu.company || "";
      let y = await pdfCabecera(doc, {
        titulo: "Paquete de cierre contable",
        subtitulo: [CFG.nombre, pu.codigo || "sin código", nombreEmp].filter(Boolean).join("  ·  "),
        empresa: pu.company === "subterra" ? "subterra" : "geotecnica", margen: M, y: M,
      });

      // Datos de la compra: una tabla limpia (etiqueta gris · valor carbón,
      // línea fina entre filas) sobre una tarjeta gris clarita.
      const filas = [
        ["Código de solicitud", String(pu.codigo || "— sin asignar —")],
        ["Empresa", nombreEmp || "—"],
        ["Proyecto", pu.projectCode || "—"],
      ];
      filas.push(
        ["Proveedor", pu.provider || "—"],
        [`${ID_FISCAL} del proveedor`, prov?.rtn || pu.providerRTN || "—"],
        ["Descripción", pu.description || "—"],
        ["Monto", fL(pu.amount)],
        ["N° de cotización", pu.quoteNumber || "—"],
        ["Forma / referencia de pago", [pu.paymentMethod, pu.paymentReference].filter(Boolean).join(" · ") || "—"],
        ["Fecha de pago", pu.paidAt ? new Date(pu.paidAt).toLocaleDateString("es-HN", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" }) : "—"],
        ...(abonosPaq.length ? [["Pagada en abonos", `${abonosPaq.length} abono${abonosPaq.length === 1 ? "" : "s"}: ` + abonosPaq.map(a => `${fL(a.monto)} (${a.fecha})`).join(" · ")]] : []),
        ["Responsable de cierre contable", pu.cierreResponsable || "— sin asignar —"],
      );
      const filaH = 7.6, colV = M + 62;
      doc.setFillColor(...T.fondo); doc.roundedRect(M, y, CW, filas.length * filaH + 4, 3, 3, "F");
      y += 2;
      filas.forEach(([k, v], i) => {
        if (i > 0) { doc.setDrawColor(...T.linea); doc.setLineWidth(0.2); doc.line(M + 4, y, PW - M - 4, y); }
        fs(6.8, "bold"); tc(T.texto3); tx(String(k).toUpperCase(), M + 5, y + 4.9, { charSpace: 0.2 });
        const esMonto = k === "Monto";
        fs(esMonto ? 10 : 8.8, esMonto ? "bold" : "normal"); tc(T.carbon);
        tx(doc.splitTextToSize(latin1(String(v)), PW - M - 5 - colV)[0] || "", colV, y + 5.1);
        y += filaH;
      });
      y += 2 + 9;

      // Detalle de materiales (si lo registraron)
      // Solo si aporta algo DISTINTO de la descripción: desde el 20-ago-2026 el
      // detalle según cotización y la descripción son el mismo campo, así que
      // en las solicitudes nuevas esto no se repite.
      if (pu.detalleMateriales && String(pu.detalleMateriales).trim() !== String(pu.description || "").trim()) {
        fs(7, "bold"); tc(T.texto3); tx("DETALLE SEGÚN COTIZACIÓN", M, y, { charSpace: 0.3 }); y += 5;
        fs(8.5, "normal"); tc(T.carbon);
        const lineas = doc.splitTextToSize(latin1(String(pu.detalleMateriales)), CW - 4).slice(0, 12);
        lineas.forEach(l => { doc.text(l, M, y); y += 4; });
        y += 6;
      }

      // Checklist de Contabilidad
      fs(11, "bold"); tc(T.carbon); tx("Documentos del paquete", M, y); y += 2.5;
      doc.setDrawColor(...T.lineaFuerte); doc.setLineWidth(0.25); doc.line(M, y, PW - M, y); y += 7;
      const sinFichaOk = pu.deliveryStatus === "cerrado" && !ficha;
      const items = [
        ["Ficha de recibido firmada", !!ficha, sinFichaOk ? "No aplica — " + (pu.delivery?.closingNotes || "servicio / renta") : (ficha ? ficha.name : "PENDIENTE"), sinFichaOk],
        abonosPaq.length
          ? ["Comprobantes de los abonos", compAbonos.every(Boolean), `${compAbonos.filter(Boolean).length} de ${abonosPaq.length} adjuntos`, false]
          : ["Comprobante de pago", !!comp, comp ? comp.name : "PENDIENTE", false],
        ["Cotización", !!quote, quote ? quote.name : "PENDIENTE", false],
        ["Constancia de pagos a cuenta", !!constancia, constancia ? constancia.name : "PENDIENTE — subila en la ficha del proveedor", false],
        ["Factura del proveedor", !!factura, factura ? factura.name : "SE ENGRAPA FÍSICAMENTE a este paquete", false],
      ];
      // Marca dibujada (Helvetica no trae ✓/✗): círculo verde con palomita
      // = está; círculo gris con raya = no aplica; círculo rojo vacío = falta.
      items.forEach(([label, ok, nota, na]) => {
        const cx = M + 2.6, cy = y - 1.3, r = 2.4;
        doc.setLineWidth(0.35);
        if (ok) {
          doc.setFillColor(...T.verde); doc.circle(cx, cy, r, "F");
          doc.setDrawColor(...T.blanco); doc.setLineWidth(0.5);
          doc.line(cx - 1.1, cy + 0.05, cx - 0.3, cy + 0.85); doc.line(cx - 0.3, cy + 0.85, cx + 1.2, cy - 0.8);
        } else if (na) {
          doc.setDrawColor(...T.texto3); doc.circle(cx, cy, r, "S"); doc.line(cx - 1.1, cy, cx + 1.1, cy);
        } else {
          doc.setDrawColor(...T.rojo); doc.circle(cx, cy, r, "S");
        }
        fs(9.5, "bold"); tc(T.carbon); tx(String(label), M + 8, y);
        fs(7.8, "normal"); tc(ok ? T.texto2 : (na ? T.texto3 : T.rojo)); tx(String(nota).slice(0, 70), M + 78, y);
        y += 5;
        doc.setDrawColor(...T.linea); doc.setLineWidth(0.2); doc.line(M + 8, y - 1, PW - M, y - 1);
        y += 3.5;
      });
      y += 4;
      fs(7.8, "normal"); tc(T.texto3);
      doc.text(doc.splitTextToSize(latin1("Los documentos digitalizados van en las páginas siguientes. Engrapá la factura original a este paquete y subilo escaneado en \"Por cerrar contable\" para dejar la compra cerrada en el sistema."), CW), M, y);

      // Pie de portada
      fs(7, "normal"); tc(T.texto3);
      tx("Preparado por " + (userName || "Operaciones") + "  ·  " + CFG.nombre, PW - M, PH - 15, { align: "right" });
      pdfPie(doc, { margen: M });

      // ── ANEXOS ─────────────────────────────────────────────────────────
      // Se ensamblan TODOS con pdf-lib para respetar el ORDEN exacto y el
      // aspect ratio de las imágenes (antes las imágenes iban primero con
      // jsPDF estiradas a fuerza — salían "pandas" — y los PDFs después,
      // así que el orden y la proporción se perdían).
      //
      // Orden pedido por Gerson (19-ago-2026):
      //   portada → FACTURA escaneada → ficha de recibido → comprobante y
      //   cotización (solo si la ficha no los trae) → constancia.
      //
      // OJO con el duplicado: la ficha que sube Logística suele ser el PDF
      // completo de la Ficha de Entrega, que YA lleva la cotización y el
      // comprobante adjuntos. Si ese PDF trae 3+ páginas se asume que los
      // incluye y no se vuelven a adjuntar — así el paquete no repite el
      // mismo documento dos veces.
      const { PDFDocument, StandardFonts, rgb } = await safeDynamicImport(() => import("pdf-lib"), "pdf-lib");
      const out = await PDFDocument.load(doc.output("arraybuffer"));
      const helv = await out.embedFont(StandardFonts.Helvetica);
      const helvB = await out.embedFont(StandardFonts.HelveticaBold);
      const bytesDe = (dataUrl) => {
        const b64 = String(dataUrl).split(",")[1] || "";
        const bin = atob(b64);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return arr;
      };

      // ¿La ficha ya trae comprobante y cotización adentro?
      let fichaTraeAnexos = false;
      if (ficha && String(ficha.type || "") === "application/pdf") {
        try {
          const fDoc = await PDFDocument.load(bytesDe(ficha.dataUrl), { ignoreEncryption: true });
          fichaTraeAnexos = fDoc.getPageCount() >= 3;
        } catch { /* si no se puede leer, mejor adjuntar todo */ }
      }

      // Con abonos van TODOS sus comprobantes aunque la ficha traiga uno
      // adentro: la ficha solo pudo embeber el que existía cuando se generó.
      const compAnexos = abonosPaq.length
        ? compAbonos.map((f, i) => [`COMPROBANTE DE ABONO ${i + 1} DE ${abonosPaq.length}`, f])
        : (fichaTraeAnexos ? [] : [["COMPROBANTE DE PAGO", comp]]);
      const anexos = [
        ["FACTURA DEL PROVEEDOR", factura],
        ["FICHA DE RECIBIDO FIRMADA", ficha],
        ...compAnexos,
        ...(fichaTraeAnexos ? [] : [["COTIZACIÓN", quote]]),
        ["CONSTANCIA DE PAGOS A CUENTA", constancia],
      ].filter(([, f]) => !!f);

      const fileName = `PAQUETE-${String(pu.codigo || pu.id).replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
      const fallidos = [];
      for (const [titulo, f] of anexos) {
        const tipo = String(f.type || "");
        try {
          if (tipo === "application/pdf") {
            const inDoc = await PDFDocument.load(bytesDe(f.dataUrl), { ignoreEncryption: true });
            const pages = await out.copyPages(inDoc, inDoc.getPageIndices());
            pages.forEach(pg => out.addPage(pg));
          } else if (tipo.startsWith("image/")) {
            // pdf-lib solo embebe PNG y JPEG. Las fotos que sube la gente
            // vienen en cualquier formato (webp, heic convertido, gif…), así
            // que se normalizan a PNG con un canvas: lo que el navegador
            // pueda mostrar, entra al paquete.
            const aPng = async (dataUrl) => {
              const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = () => rej(new Error("imagen ilegible")); x.src = dataUrl; });
              const cv = document.createElement("canvas");
              cv.width = im.naturalWidth || im.width; cv.height = im.naturalHeight || im.height;
              if (!cv.width || !cv.height) throw new Error("imagen sin dimensiones");
              cv.getContext("2d").drawImage(im, 0, 0);
              return bytesDe(cv.toDataURL("image/png"));
            };
            let img = null;
            const directo = tipo.includes("png") || tipo.includes("jpeg") || tipo.includes("jpg");
            if (directo) {
              const bytes = bytesDe(f.dataUrl);
              try { img = tipo.includes("png") ? await out.embedPng(bytes) : await out.embedJpg(bytes); }
              catch { img = await out.embedPng(await aPng(f.dataUrl)); }
            } else {
              img = await out.embedPng(await aPng(f.dataUrl));
            }
            // Hoja en la orientación que le calce a la imagen (una foto
            // horizontal ya no se aplasta dentro de una hoja vertical).
            const horizontal = img.width > img.height;
            const [PWp, PHp] = horizontal ? [841.89, 595.28] : [595.28, 841.89]; // A4 en puntos
            const page = out.addPage([PWp, PHp]);
            const mm = 34, topBar = 62;
            page.drawText(titulo, { x: mm, y: PHp - 30, size: 11, font: helvB, color: rgb(0.909, 0.463, 0.176) });
            page.drawText(`${pu.codigo || ""} · ${pu.provider || ""}`.slice(0, 90), { x: mm, y: PHp - 44, size: 8, font: helv, color: rgb(0.43, 0.41, 0.39) });
            page.drawLine({ start: { x: mm, y: PHp - 52 }, end: { x: PWp - mm, y: PHp - 52 }, thickness: 1, color: rgb(0.909, 0.463, 0.176) });
            // Escalado PROPORCIONAL dentro del área útil
            const maxW = PWp - 2 * mm, maxH = PHp - topBar - mm;
            const esc2 = Math.min(maxW / img.width, maxH / img.height);
            const w = img.width * esc2, h = img.height * esc2;
            page.drawImage(img, { x: (PWp - w) / 2, y: mm + (maxH - h) / 2, width: w, height: h });
          }
        } catch (e) { console.warn("No se pudo incrustar " + titulo, e); fallidos.push(titulo); }
      }
      const merged = await out.save();
      const blob = new Blob([merged], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (fallidos.length) alert("El paquete se descargó, pero no se pudieron incrustar: " + fallidos.join(", ") + ".\nImprimilos aparte desde la solicitud.");
    } catch (e) {
      if (!e?.isStaleChunk) alert("No se pudo armar el paquete: " + (e?.message || e));
    }
  };
  // Helper: guarda y retorna true/false segun exito. Para los botones que
  // quieren cerrar el modal solo si el guardado fue exitoso.
  const saveOrAlert = async (newPurchases) => {
    const ok = await sP(newPurchases);
    return ok;
  };

  const cc = COMPANIES[co];

  // ── Filtros aplicados ──
  // Una compra está PAGADA si tesorería ya la pagó (pagado o finalizado).
  const esPagada = esPagadaP;   // definido a nivel de módulo (lo usa también Prioridades)
  // Fecha con la que se filtra por mes: la de PAGO si ya se pagó, si no la de
  // carga — así "agosto" significa lo natural en cada caso.
  const fechaFiltro = (p) => String((esPagada(p) ? (p.paidAt || p.paymentDate) : null) || p.createdAt || "").slice(0, 7);
  const filtered = cp.filter(p => {
    // Los borradores de GeoSupply SOLO se ven en su vista; en las demás no existen.
    if (esBorradorSupply(p) !== (filter.ver === "borradores")) return false;
    if (filter.ver === "pendientes" && esPagada(p)) return false;
    if (filter.ver === "pagadas" && !esPagada(p)) return false;
    if (filter.project && p.projectCode !== filter.project) return false;
    if (filter.provider && !(p.provider || "").toLowerCase().includes(filter.provider.toLowerCase())) return false;
    if (filter.mes && fechaFiltro(p) !== filter.mes) return false;
    return true;
  });

  // ── Stats ──
  const stats = {
    total: cp.length,
    borrador: cp.filter(p => p.status === "borrador").length,
    validado: cp.filter(p => p.status === "validado").length,
    pagado: cp.filter(p => p.status === "pagado").length,
    finalizado: cp.filter(p => p.status === "finalizado").length,
    montoPendiente: cp.filter(p => p.status === "validado").reduce((s, p) => s + porPagarDe(p), 0),
    // Mismo criterio del Dashboard: slice(0,7) sobre el string UTC de paidAt
    // (getMonth() en hora local corría al mes anterior los pagos del día 1 —
    // el mismo número salía distinto en la tira de Solicitudes y el Dashboard).
    montoPagadoMes: (() => {
      const h = new Date();
      const mesStr = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}`;
      return cp.filter(p => (p.status === "pagado" || p.status === "finalizado") && p.paidAt && String(p.paidAt).slice(0, 7) === mesStr).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    })(),
    sinRecibido: cp.filter(p => (p.status === "pagado" || p.status === "finalizado") && p.deliveryStatus !== "cerrado").length,
  };

  // Pantalla de carga con el MISMO fondo del sistema (antes era beige y
  // "parpadeaba" entre el panel y el módulo, rompiendo la entrada smooth).
  if (!loaded) return <PantallaCarga titulo={CFG.nombre} />;

  // PurchaseFormImpl y PaymentFormImpl viven a nivel de modulo (final del archivo).
  // NO definir aqui — la identidad del componente cambiaria en cada render del padre
  // y React desmontaria los inputs, perdiendo el focus al tipear.

  // ── VISTA DETALLE ──
  const DetailView = ({ purchase }) => {
    const [p, setP] = useState(purchase);
    const s = STATUSES[p.status] || STATUSES.borrador;

    // Estado de Recepcion de Materiales
    const [dlvEdit, setDlvEdit] = useState(false);
    const [df, setDf] = useState({
      expectedDate: p.delivery?.expectedDate || "",
      actualDate: p.delivery?.actualDate || "",
      receivedBy: p.delivery?.receivedBy || "",
      receivedByRole: p.delivery?.receivedByRole || "",
      observations: p.delivery?.observations || "",
      fichaGenerated: p.delivery?.fichaGenerated || false,
      fichaSigned: p.delivery?.fichaSigned || false,
      fichaScanned: p.delivery?.fichaScanned || false,
      fichaFile: p.delivery?.fichaFile || null,
      closingNotes: p.delivery?.closingNotes || "",
    });
    const ud = (k, v) => setDf(d => ({ ...d, [k]: v }));

    const saveDelivery = (newDf, newStatus) => {
      // MERGE, no reemplazo: `df` solo tiene los 10 campos del form de
      // recepcion. Sin el spread de p.delivery, guardar aqui borraba los
      // datos de la entrega directa del proveedor (arrivalAt, contacto,
      // notas) y los del cierre sin ficha. Ademas, un guardado sin "fecha
      // real" NO debe degradar una compra que el proveedor va a entregar.
      const noDegradar = p.deliveryStatus === "entrega_proveedor" && newStatus === "pendiente_entrega";
      const rec = {
        ...p,
        deliveryStatus: noDegradar ? "entrega_proveedor" : (newStatus || p.deliveryStatus || "pendiente_entrega"),
        delivery: { ...(p.delivery || {}), ...newDf, updatedAt: new Date().toISOString() },
      };
      const labels = {
        recibido: "Materiales marcados como recibidos",
        ficha_adjunta: "Ficha de recibido adjuntada",
        cerrado: "Compra cerrada por Operaciones",
        pendiente_entrega: "Seguimiento de entrega actualizado",
      };
      const saved = addAudit(rec, "delivery_updated", labels[newStatus] || "Datos de recepcion actualizados");
      setP(saved); updatePurchase(saved);
      setDlvEdit(false);
    };

    const setFichaFile = (fd) => {
      const newDf = { ...df, fichaFile: fd, fichaScanned: true, fichaUploadedAt: new Date().toISOString() };
      setDf(newDf);
      saveDelivery(newDf, "ficha_adjunta");
    };
    const removeFichaFile = () => {
      if (!confirm("¿Eliminar la ficha adjunta?")) return;
      const newDf = { ...df, fichaFile: null, fichaScanned: false };
      setDf(newDf);
      const prev = p.deliveryStatus === "ficha_adjunta" ? "recibido" : (p.deliveryStatus || "recibido");
      saveDelivery(newDf, prev);
    };

    // Helper: actualiza state local + persiste + alerta si fallo.
    // El caller hace AWAIT — asi FileSlot mantiene "Subiendo..." hasta que
    // el cloud realmente confirma. Antes esto era fire-and-forget y los
    // fallos quedaban en silencio.
    const persistConFeedback = async (saved, ctxLabel = "archivo") => {
      const prev = p;
      setP(saved);
      try {
        const ok = await updatePurchase(saved);
        if (!ok) {
          alert(`⚠️ El ${ctxLabel} se ve en pantalla pero NO se sincronizo a la nube.\n\nSi cerrás esta ventana sin reintentarlo, se va a perder. Reintenta el upload o avisame.`);
          // Revertir modal state para que no de la falsa impresion de que se guardo
          setP(prev);
          return false;
        }
        return true;
      } catch (err) {
        alert(`❌ Error subiendo ${ctxLabel}: ${err?.message || err}`);
        setP(prev);
        return false;
      }
    };

    const setQuoteFile = async (fd) => {
      const rec = { ...p, quoteFile: fd };
      const saved = addAudit(rec, "quote_uploaded", `Cotizacion cargada: ${fd.name}`);
      await persistConFeedback(saved, "cotizacion");
    };
    const removeQuoteFile = async () => {
      const rec = { ...p, quoteFile: null };
      const saved = addAudit(rec, "quote_removed", "Cotizacion eliminada");
      await persistConFeedback(saved, "cotizacion");
    };

    const setReceiptFile = async (fd) => {
      const rec = { ...p, receiptFile: fd, status: "finalizado", treasuryStatus: "pagada", finalizedAt: new Date().toISOString() };
      const saved = addAudit(rec, "receipt_uploaded", `Comprobante cargado — solicitud FINALIZADA`);
      const ok = await persistConFeedback(saved, "comprobante de transferencia");
      if (ok) {
        // Confirmacion explicita para Carolina — sabe que quedo guardado
        console.info("✅ Comprobante guardado y verificado en cloud:", fd.name);
      }
    };
    const removeReceiptFile = async () => {
      if (!confirm("¿Eliminar comprobante? La solicitud volvera a estado 'Pagado sin comprobante'.")) return;
      const rec = { ...p, receiptFile: null, status: "pagado", treasuryStatus: "pagada", finalizedAt: null };
      const saved = addAudit(rec, "receipt_removed", "Comprobante eliminado");
      await persistConFeedback(saved, "comprobante");
    };

    const revertToValidado = () => {
      if (!confirm("¿Revertir pago? Borrara datos del pago y volvera al proceso de Tesoreria.")) return;
      const rec = { ...p, status: "validado", treasuryStatus: "recibida", paidAt: null, paymentMethod: "", paymentDate: "", receiptFile: null };
      const saved = addAudit(rec, "payment_reverted", "Pago revertido por Tesoreria");
      setP(saved); updatePurchase(saved);
    };

    const markAsReceived = () => {
      const rec = { ...p, treasuryStatus: "recibida" };
      const saved = addAudit(rec, "received", "Recibida por Lic. Carolina");
      setP(saved); updatePurchase(saved);
    };

    const canEditOps = canCreate ? (p.status === "borrador" || p.status === "validado") : (isAsistenteSV && p.status === "borrador" && !esBorradorSupply(p));
    // PAGOS EN EMERGENCIA: admin (Gerson) y costos (Christian) pueden registrar
    // pago + subir comprobante cuando Carolina no esta disponible. Carolina
    // sigue siendo la primaria — esto es solo para no quedarse trabados.
    const isEmergencyPayer = isAdmin || isCostos;
    const canRegisterPay = (canPay || isEmergencyPayer) && p.status === "validado";
    const canUploadReceiptEmergency = isEmergencyPayer && (p.status === "pagado" || p.status === "finalizado");
    const canUploadReceipt = (canPay || canUploadReceiptEmergency) && (p.status === "pagado" || p.status === "finalizado");
    const canRevertPay = canPay && (p.status === "pagado" || p.status === "finalizado");
    const canMarkReceived = canPay && p.status === "validado" && p.treasuryStatus === "pendiente";
    // Flag para mostrar aviso visual cuando admin/costos esta actuando en lugar de Carolina
    const isActingAsEmergency = isEmergencyPayer && !isTesoreria && (p.status === "validado" || p.status === "pagado" || p.status === "finalizado");

    // ── ABONOS (17-oct-2026, pedido de Christian) ──
    // Mismos permisos que registrar un pago. Con abonos, el pago completo y
    // "Revertir pago" se apagan: el estado lo manda la suma de los abonos y
    // cada uno se anula por separado (queda tachado, nunca se borra).
    const conAbonos = todosLosAbonos(p).length > 0;
    const hayAbonosVigentes = tieneAbonos(p);
    const canAbonar = (canPay || isEmergencyPayer) && p.status === "validado";
    // Christian carga los abonos de las compras a crédito (17-oct-2026): mismo
    // grupo que ya corrige compras pagadas (Gerson + Christian) + Carolina.
    const canAnularAbono = (canPay || canCorregirPagada) && conAbonos;
    // Una solicitud que se registró pagada completa pero solo lleva una parte
    // (caso MAT-2026-0416): el pago que tiene pasa a ser el abono 1.
    const canPasarAAbonos = (canPay || canCorregirPagada) && esPagadaP(p) && !conAbonos;
    const verComprobanteAbono = async (ref) => {
      if (!ref?.fileId) return;
      try {
        const full = await store.getCloud(fileKey(ref.fileId));
        if (!full?.dataUrl) return alert(`No se encontró el comprobante "${ref.name}" en la nube.`);
        const archivo = { ...full, fileId: ref.fileId, name: full.name || ref.name, type: full.type || ref.type };
        if (archivo.type?.startsWith("image/") || archivo.type === "application/pdf") { setVisor(archivo); return; }
        const a = document.createElement("a"); a.href = archivo.dataUrl; a.download = archivo.name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      } catch (e) { alert("Error cargando el comprobante: " + (e?.message || e)); }
    };
    const anularAbono = async (a) => {
      const motivo = prompt(`¿Anular el abono de ${fmtL(a.monto)} del ${fmtCorta(a.fecha) || a.fecha}?\n\nQueda tachado en el historial (no se borra). Escribí el motivo:`);
      if (motivo === null) return;
      if (!motivo.trim()) return alert("Escribí el motivo para anular el abono.");
      const ahora = new Date().toISOString();
      const abonos = todosLosAbonos(p).map(x => x.id === a.id ? { ...x, anulado: true, anuladoPor: userName || "", anuladoAt: ahora, motivoAnulacion: motivo.trim() } : x);
      const { rec } = estadoTrasAbonos({ ...p, abonos }, ahora);
      const saved = addAudit(rec, "abono_anulado", `Abono de ${fmtL(a.monto)} del ${a.fecha} anulado: ${motivo.trim()} — falta ${fmtL(saldoDe(rec))}`);
      await persistConFeedback(saved, "abono anulado");
    };

    return <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Header de estado */}
      <div style={{ background: s.bg, border: `2px solid ${s.color}`, borderRadius: 12, padding: "14px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11, color: "#475569", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 }}>Estado actual</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: s.color }}>{s.label}</div>
          <div style={{ fontSize: 12, color: s.color, opacity: 0.85 }}>{s.desc}</div>
          {p.treasuryStatus && <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
            <span style={{ fontSize: 11, color: "#475569", fontWeight: 600 }}>Tesoreria:</span>
            <TreasuryBadge status={p.treasuryStatus} />
            {canPay && p.treasuryStatus === "pendiente" && <Btn small variant="info" onClick={markAsReceived}>✓ Marcar como Recibida</Btn>}
          </div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#059669" }}>{fmtL(p.amount)}</div>
          <div style={{ fontSize: 11, color: "#64748b" }}>Monto total</div>
          {hayAbonosVigentes && <div style={{ marginTop: 6, fontSize: 12, fontWeight: 700 }}>
            <span style={{ color: "#059669" }}>Abonado {fmtL(totalAbonado(p))}</span>
            {esAbonoParcial(p) && <span style={{ color: C_AMARILLO.color }}> · falta {fmtL(saldoDe(p))}</span>}
          </div>}
        </div>
      </div>

      {/* PAGO PARCIAL (11-nov-2026, pedido de Christian): lo que Finanzas le
          pide pagar AHORA a la Lic. de la cuenta completa. */}
      {usaPagosParciales(p) && p.status === "validado" && (() => {
        const pedido = pagoSolicitadoDe(p);
        const sol = p.pagoSolicitado;
        const nPed = Math.max(1, (p.solicitudesPago || []).findIndex(h => h.id === sol?.id) + 1);
        return <div style={{ background: pedido ? C_NARANJA_CHIP.bg : "#F4F3F1", border: `1px solid ${pedido ? "rgba(232,118,45,.30)" : "rgba(44,42,40,.10)"}`, borderRadius: 12, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: pedido ? "#A94E16" : "#6E6862", textTransform: "uppercase", letterSpacing: 0.5 }}>{pedido ? `Pago parcial · pedido ${nPed}` : "Pago parcial"}</div>
            {pedido
              ? <div style={{ fontSize: 15, color: CHARCOAL }}>Se pide pagar ahora <b style={{ fontSize: 19 }}>{fmtL(pedido)}</b> <span style={{ color: "#6E6862" }}>de la cuenta de {fmtL(p.amount)}</span></div>
              : <div style={{ fontSize: 14, color: CHARCOAL }}>Por ahora no hay pago pedido. Faltan <b>{fmtL(saldoDe(p))}</b> de la cuenta; Finanzas pide el siguiente cuando toque.</div>}
            {pedido > 0 && <div style={{ fontSize: 12, color: "#6E6862" }}>
              {sol?.por ? `Lo pidió ${sol.por}` : ""}{sol?.at ? ` el ${fmtCorta(sol.at.slice(0, 10)) || sol.at.slice(0, 10)}` : ""}
              {sol?.fechaRequerida ? ` · se requiere el ${fmtCorta(sol.fechaRequerida) || sol.fechaRequerida}` : ""}
              {sol?.nota ? ` · “${sol.nota}”` : ""}
            </div>}
          </div>
          {canCreate && <Btn small variant={pedido ? "ghost" : "success"} onClick={() => setModal({ t: "pedir-pago", d: p })}>{pedido ? "Corregir lo pedido" : "Pedir siguiente pago"}</Btn>}
        </div>;
      })()}

      {/* Origen GeoSupply (2-oct-2026): solo lectura, para que Finanzas vea de dónde viene */}
      {p.origenSupply && <div style={{ background: C_NARANJA_CHIP.bg, border: "1px solid rgba(232,118,45,.25)", borderRadius: 12, padding: "12px 16px", fontSize: 13, color: CHARCOAL, display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: C_NARANJA_CHIP.color, textTransform: "uppercase", letterSpacing: 0.5 }}>Viene de GeoSupply</div>
        <div>Solicitud <b>{p.origenSupply.folioSolicitud || "—"}</b> · Cotización <b>{p.origenSupply.folioCotizacion || "—"}</b>{p.origenSupply.corte ? ` · ${etiquetaCorte(p.origenSupply.corte).titulo}` : ""}{p.origenSupply.urgente ? " · URGENTE" : ""}</div>
        <div style={{ fontSize: 12, color: "#5C5853" }}>Pidió el residente <b>{p.origenSupply.residente || "—"}</b> · aprobó <b>{p.origenSupply.aprobadoPor || "—"}</b> el {fmtDT(p.origenSupply.aprobadoAt)} · tasa L {Number(p.origenSupply.tasaCambioUsada || 0).toFixed(2)}</div>
        {(p.origenSupply.avisos || []).length > 0 && <div style={{ fontSize: 12, color: C_AMARILLO.color, fontWeight: 700 }}>⚠ {p.origenSupply.avisos.join(" · ")}</div>}
      </div>}

      {/* Info general */}
      <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12, padding: 18 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 12 }}>Datos de la solicitud</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, fontSize: 13 }}>
          <div><div style={{ fontSize: 11, color: "#64748b" }}>Empresa</div><div style={{ fontWeight: 600 }}>{COMPANIES[p.company]?.name}</div></div>
          <div><div style={{ fontSize: 11, color: "#64748b" }}>Proyecto</div><div style={{ fontWeight: 600 }}>{projLabel(p.projectCode)}</div></div>
          {/* GeoCost (9-sep-2026): partida del presupuesto, solo si el proyecto
              tiene presupuesto. Sin partida = "por clasificar" en GeoCost. */}
          {(() => {
            const presCC = (presupuestos || []).find(x => x.projectCode === p.projectCode);
            if (!presCC) return null;
            const partida = (presCC.partidas || []).find(x => x.id === p.partidaId);
            // Con ítems (25-sep-2026): cada ítem a su partida, con la parte del
            // total que le toca (el ISV/flete se reparte proporcional).
            const ls = Array.isArray(p.lineas) ? p.lineas.filter(l => l && l.partidaId && num(l.monto) > 0) : [];
            if (ls.length) {
              const rep = repartirLineas(ls, num(p.amount));
              return <div style={{ gridColumn: "1/-1" }}>
                <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>Ítems del presupuesto</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {rep.map(l => {
                    const pt = (presCC.partidas || []).find(x => x.id === l.partidaId);
                    return <div key={l.id} style={{ display: "flex", gap: 10, alignItems: "baseline", fontSize: 12.5 }}>
                      <span style={{ fontWeight: 700, color: "#0f172a", minWidth: 0, flex: 1 }}>
                        {l.varilla ? textoVarilla(l.varilla, l.cantidad, l.unidad) : <>
                        {num(l.cantidad) > 0 ? `${num(l.cantidad).toLocaleString("es-HN")} ${(l.sustituto ? l.sustituto.unidad : l.unidad) || ""} × ` : ""}
                        {l.sustituto ? l.sustituto.nombre : l.manual ? l.nombre : (pt?.nombre || l.nombre || "(partida borrada)")}</>}
                        {/* Sustituto (30-sep-2026): se compró otra cosa con la plata de la partida */}
                        {l.sustituto && <>
                          <span style={{ marginLeft: 6, padding: "1px 8px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: C_AMARILLO.color, background: C_AMARILLO.bg }}>Sustituto</span>
                          <span style={{ display: "block", fontSize: 11, fontWeight: 500, color: "#64748b", marginTop: 1 }}>se carga a: {pt?.nombre || l.nombre}{l.sustituto.motivo ? ` — ${l.sustituto.motivo}` : ""}</span>
                        </>}
                      </span>
                      <span style={{ color: "#64748b", fontSize: 11 }}>{l.manual || l.varilla ? (pt?.nombre || "") : [pt?.solucion || l.solucion, pt?.categoria || l.categoria].filter(Boolean).join(" · ")}</span>
                      <span style={{ fontWeight: 700, color: "#059669", whiteSpace: "nowrap" }}>{fmtL(l.montoHNL)}</span>
                    </div>;
                  })}
                </div>
                {p.sobregiroJustificacion && <div style={{ fontSize: 11.5, fontStyle: "italic", color: "#6E6862", marginTop: 4 }}>Sobregiro: {p.sobregiroJustificacion}</div>}
              </div>;
            }
            return <div>
              <div style={{ fontSize: 11, color: "#64748b" }}>Partida</div>
              {partida
                ? <div style={{ fontWeight: 700 }}>{partida.nombre}</div>
                : <div style={{ fontWeight: 600, color: C_AMARILLO.color }}>Sin partida — por clasificar</div>}
              {p.sobregiroJustificacion && <div style={{ fontSize: 11.5, fontStyle: "italic", color: "#6E6862", marginTop: 2 }}>Sobregiro: {p.sobregiroJustificacion}</div>}
            </div>;
          })()}
          <div><div style={{ fontSize: 11, color: "#64748b" }}>Fecha de carga</div><div style={{ fontWeight: 600 }}>{fmt(p.createdAt)}</div></div>
          <div><div style={{ fontSize: 11, color: "#64748b" }}>Proveedor</div><div style={{ fontWeight: 600 }}>{p.provider}</div></div>
          <div><div style={{ fontSize: 11, color: "#64748b" }}>N° Cotizacion</div><div style={{ fontWeight: 600 }}>{p.quoteNumber || "—"}</div></div>
          <div><div style={{ fontSize: 11, color: "#64748b" }}>Responsable Ops</div><div style={{ fontWeight: 600 }}>{p.opsResponsible || "—"}</div></div>
          <div><div style={{ fontSize: 11, color: "#64748b" }}>Validado</div><div style={{ fontWeight: 600 }}>{fmtDT(p.validatedAt)}</div></div>
          {esMaq && p.machineId && (() => {
            const mm = machines.find(x => x.id === p.machineId);
            if (!mm) return null;
            return <div style={{ gridColumn: "1/-1" }}>
              <div style={{ fontSize: 11, color: "#64748b" }}>Máquina vinculada</div>
              <div style={{ fontWeight: 600 }}>{mm.tipo === "compresor" ? "Compresor" : "Máquina"} — {mm.nombre}
                {mm.diametroTipo && <span style={{ color: "#64748b", fontWeight: 500 }}> · diámetro {mm.diametroTipo}</span>}</div>
            </div>;
          })()}
          <div style={{ gridColumn: "1/-1" }}>
            <div style={{ fontSize: 11, color: "#64748b" }}>Descripcion</div>
            {/* pre-line: un renglón por ítem (antes salía todo pegado en una línea) */}
            <div style={{ fontWeight: 500, lineHeight: 1.5, whiteSpace: "pre-line" }}>{p.description}</div>
          </div>
          {p.cierreResponsable && <div>
            <div style={{ fontSize: 11, color: "#64748b" }}>Responsable de cierre contable</div>
            <div style={{ fontWeight: 700, color: "#0F766E" }}>🧾 {p.cierreResponsable}</div>
          </div>}
          {p.detalleMateriales && String(p.detalleMateriales).trim() !== String(p.description || "").trim() && <div style={{ gridColumn: "1/-1" }}>
            <div style={{ fontSize: 11, color: "#64748b" }}>Detalle de materiales (según cotización)</div>
            <div style={{ whiteSpace: "pre-wrap", color: "#334155", background: "#F8FAFC", border: "1px solid #E2E8F0", padding: 10, borderRadius: 8, fontSize: 12.5 }}>{p.detalleMateriales}</div>
          </div>}
          {p.opsNotes && <div style={{ gridColumn: "1/-1" }}>
            <div style={{ fontSize: 11, color: "#64748b" }}>Notas de Operaciones</div>
            <div style={{ fontStyle: "italic", color: "#334155", background: "#F1F5F9", padding: 10, borderRadius: 8 }}>{p.opsNotes}</div>
          </div>}
        </div>

        {/* Datos bancarios del proveedor — destacados para Carolina */}
        {(p.providerBank || p.providerAccountType || p.providerAccountHolder || p.providerRTN || p.bacAccount) && (
          <div style={{ marginTop: 16, padding: 12, background: "#FAF5EE", border: "1px solid #DCC9B0", borderRadius: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#92400E", marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>💳 Datos bancarios del proveedor</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, fontSize: 13 }}>
              <div><div style={{ fontSize: 10, color: "#92400E" }}>Banco</div><div style={{ fontWeight: 600 }}>{p.providerBank || "—"}</div></div>
              <div><div style={{ fontSize: 10, color: "#92400E" }}>Tipo de cuenta</div><div style={{ fontWeight: 600 }}>{p.providerAccountType || "—"}</div></div>
              <div><div style={{ fontSize: 10, color: "#92400E" }}>Titular</div><div style={{ fontWeight: 600 }}>{p.providerAccountHolder || "—"}</div></div>
              <div><div style={{ fontSize: 10, color: "#92400E" }}>{ID_FISCAL}</div><div style={{ fontWeight: 600 }}>{p.providerRTN || "—"}</div></div>
              <div style={{ gridColumn: "span 2" }}><div style={{ fontSize: 10, color: "#92400E" }}>Numero de cuenta</div><div style={{ fontWeight: 700, fontFamily: "ui-monospace, Menlo, monospace" }}>{p.bacAccount || "—"}</div></div>
            </div>
          </div>
        )}
      </div>

      {/* Pago (si aplica) */}
      {(p.status === "pagado" || p.status === "finalizado") && <div style={{ background: "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 12, padding: 18 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#065F46", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 12 }}>💰 Datos del pago (Tesoreria)</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, fontSize: 13 }}>
          <div><div style={{ fontSize: 11, color: "#047857" }}>Metodo</div><div style={{ fontWeight: 600 }}>{p.paymentMethod}</div></div>
          <div><div style={{ fontSize: 11, color: "#047857" }}>Fecha de pago</div><div style={{ fontWeight: 600 }}>{fmt(p.paymentDate)}</div></div>
          {p.treasuryNotes && <div style={{ gridColumn: "1/-1" }}>
            <div style={{ fontSize: 11, color: "#047857" }}>Notas de Tesoreria</div>
            <div style={{ fontStyle: "italic", color: "#064E3B", background: "#fff", padding: 10, borderRadius: 8, border: "1px solid #A7F3D0" }}>{p.treasuryNotes}</div>
          </div>}
        </div>
      </div>}

      {/* Abonos (17-oct-2026): pagos parciales, cada uno con su comprobante */}
      {conAbonos && (() => {
        const lista = [...todosLosAbonos(p)].sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")) || String(a.registradoAt || "").localeCompare(String(b.registradoAt || "")));
        const abonado = totalAbonado(p);
        const pct = num(p.amount) > 0 ? Math.min(100, (abonado / num(p.amount)) * 100) : 0;
        const parcial = esAbonoParcial(p);
        let nVig = 0;
        return <div style={{ background: "#fff", border: `1px solid ${parcial ? "rgba(146,64,14,.25)" : "#6EE7B7"}`, borderRadius: 12, padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5 }}>Abonos</div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              <span style={{ color: "#059669" }}>{fmtL(abonado)}</span>
              <span style={{ color: "#64748b", fontWeight: 500 }}> de {fmtL(p.amount)}</span>
              {parcial
                ? <span style={{ color: C_AMARILLO.color }}> · falta {fmtL(saldoDe(p))}</span>
                : hayAbonosVigentes && <span style={{ color: "#059669" }}> · pago completo</span>}
            </div>
          </div>
          <div style={{ height: 8, borderRadius: 999, background: "#F1F5F9", overflow: "hidden", marginBottom: 12 }}>
            <div style={{ width: `${pct}%`, height: "100%", background: parcial ? "#D97706" : "#059669", borderRadius: 999 }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {lista.map(a => {
              const n = a.anulado ? null : ++nVig;
              return <div key={a.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", padding: "9px 12px", borderRadius: 10, background: a.anulado ? "#F8FAFC" : "#F8FAF5", border: "1px solid #E2E8F0", opacity: a.anulado ? 0.7 : 1 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: CHARCOAL, textDecoration: a.anulado ? "line-through" : "none" }}>
                    {a.anulado ? "Abono anulado" : `Abono ${n}`} · {fmtL(a.monto)}
                    <span style={{ fontWeight: 500, color: "#64748b" }}> · {fmtCorta(a.fecha) || a.fecha} · {a.metodo || "—"}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                    registró {a.registradoPor || "—"}{a.nota ? ` · ${a.nota}` : ""}
                    {a.anulado && <span style={{ color: C_ROJO.color }}> · anuló {a.anuladoPor || "—"}: {a.motivoAnulacion || "sin motivo"}</span>}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {a.comprobante?.fileId && <Btn small variant="ghost" onClick={() => verComprobanteAbono(a.comprobante)} title={a.comprobante.name}>Ver comprobante</Btn>}
                  {!a.anulado && canAnularAbono && <Btn small variant="ghost" onClick={() => anularAbono(a)} style={{ color: C_ROJO.color }}>Anular</Btn>}
                </div>
              </div>;
            })}
          </div>
        </div>;
      })()}

      {/* Archivos */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
        <FileSlot
          label="📐 Solicitud original (Costos)"
          verArchivo={setVisor}
          file={getProject(p.projectCode)?.costsRequestFile}
          canUpload={false}
          accent="#7C3AED"
          onUpload={() => {}}
          onRemove={() => {}}
        />
        <FileSlot
          label="📄 Cotizacion del proveedor"
          verArchivo={setVisor}
          file={p.quoteFile}
          canUpload={canEditOps}
          accent="#2563EB"
          onUpload={setQuoteFile}
          onRemove={removeQuoteFile}
        />
        <div>
          <FileSlot
            label={conAbonos ? "🧾 Comprobante (último abono)" : "🧾 Comprobante de transferencia"}
            verArchivo={setVisor}
            file={p.receiptFile}
            canUpload={canUploadReceipt && !conAbonos}
            accent="#059669"
            onUpload={setReceiptFile}
            onRemove={removeReceiptFile}
          />
          {canUploadReceiptEmergency && !isTesoreria && (
            <div style={{ marginTop: 6, fontSize: 10, color: "#92400E", background: "#F3E9DC", border: "1px solid #DCC9B0", borderRadius: 6, padding: "4px 8px", lineHeight: 1.4 }}>
              ⚠️ Subida de emergencia habilitada para {isAdmin ? "Admin" : "Costos"}. Lo normal es que la suba la Lic. Carolina.
            </div>
          )}
        </div>
      </div>

      {/* ═══ Recepcion de Materiales ═══ */}
      {(p.status === "pagado" || p.status === "finalizado") && (() => {
        const ds = DELIVERY_STATUSES[p.deliveryStatus] || DELIVERY_STATUSES.pendiente_entrega;
        const isClosed = p.deliveryStatus === "cerrado";
        const canEditDlv = canEditDelivery && !isClosed;

        return <div style={{ border: `2px solid ${ds.color}`, borderRadius: 12, overflow: "hidden" }}>
          {/* Header de recepcion */}
          <div style={{ background: ds.bg, padding: "12px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 22 }}>{ds.icon}</span>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: ds.color, textTransform: "uppercase", letterSpacing: 0.4 }}>Recepcion de Materiales</div>
                <div style={{ fontSize: 15, fontWeight: 800, color: ds.color }}>{ds.label}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {/* Alerta si pendiente */}
              {p.deliveryStatus === "pendiente_entrega" && <div style={{ background: "#F3E9DC", border: "1px solid #DCC9B0", borderRadius: 8, padding: "6px 12px", fontSize: 12, color: "#92400E", fontWeight: 600 }}>
                ⚠️ Compra pagada — pendiente registrar recepcion de materiales
              </div>}
              <Btn small variant="info" onClick={async () => { await generateFichaPDF(p, getProject(p.projectCode), COMPANIES[p.company]?.name); }}>📥 Descargar Ficha PDF</Btn>
              {canEditDlv && !dlvEdit && <Btn small variant="info" onClick={() => setDlvEdit(true)}>✏️ Editar recepcion</Btn>}
            </div>
          </div>

          <div style={{ background: "#fff", padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
            {dlvEdit && canEditDlv ? (
              /* Formulario de edicion */
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                  <Input label="Fecha esperada de entrega" type="date" value={df.expectedDate} onChange={e => ud("expectedDate", e.target.value)} />
                  <Input label="Fecha real de entrega" type="date" value={df.actualDate} onChange={e => ud("actualDate", e.target.value)} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <Input label="Nombre de quien recibio" value={df.receivedBy} onChange={e => ud("receivedBy", e.target.value)} placeholder="Nombre completo" />
                  <Input label="Cargo de quien recibio" value={df.receivedByRole} onChange={e => ud("receivedByRole", e.target.value)} placeholder="Cargo en el proyecto" />
                </div>
                <Textarea label="Observaciones de recepcion" value={df.observations} onChange={e => ud("observations", e.target.value)} placeholder="Estado de los materiales, faltantes, incidencias, etc." />
                <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
                  {[["fichaGenerated","Ficha de recibido generada"],["fichaSigned","Ficha firmada"],["fichaScanned","Ficha escaneada"]].map(([k, label]) => (
                    <label key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
                      <input type="checkbox" checked={!!df[k]} onChange={e => ud(k, e.target.checked)} style={{ width: 16, height: 16 }} />
                      {label}
                    </label>
                  ))}
                </div>
                <Textarea label="Notas de cierre (Operaciones)" value={df.closingNotes} onChange={e => ud("closingNotes", e.target.value)} placeholder="Notas finales, conformidad, observaciones para el expediente..." />
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <Btn variant="ghost" onClick={() => setDlvEdit(false)}>Cancelar</Btn>
                  <Btn variant="warn" onClick={() => saveDelivery(df, df.actualDate ? "recibido" : "pendiente_entrega")}>
                    💾 Guardar
                  </Btn>
                  {df.actualDate && df.receivedBy && <Btn variant="success" onClick={() => saveDelivery(df, "recibido")}>
                    ✅ Marcar materiales recibidos
                  </Btn>}
                  {/* Boton "Cerrar compra" removido a pedido del coordinador:
                      el cierre contable lo maneja Ana directamente con contabilidad
                      por fuera del sistema. Una vez que Jorge sube la ficha, la
                      compra queda como "Lista para contabilidad" (informativo). */}
                </div>
              </div>
            ) : (
              /* Vista de datos de recepcion */
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, fontSize: 13 }}>
                  <div><div style={{ fontSize: 10, color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Fecha esperada</div><div style={{ fontWeight: 600 }}>{fmt(p.delivery?.expectedDate) || "—"}</div></div>
                  <div><div style={{ fontSize: 10, color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Fecha real de entrega</div><div style={{ fontWeight: 600 }}>{fmt(p.delivery?.actualDate) || "—"}</div></div>
                  <div><div style={{ fontSize: 10, color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Recibido por</div><div style={{ fontWeight: 600 }}>{p.delivery?.receivedBy || "—"}</div></div>
                  <div><div style={{ fontSize: 10, color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Cargo</div><div style={{ fontWeight: 600 }}>{p.delivery?.receivedByRole || "—"}</div></div>
                </div>
                {p.delivery?.observations && <div style={{ background: "#F8FAFC", borderRadius: 8, padding: 10, fontSize: 13, color: "#334155" }}>
                  <div style={{ fontSize: 10, color: "#64748b", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Observaciones</div>
                  {p.delivery.observations}
                </div>}
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12 }}>
                  {[["fichaGenerated","Ficha generada"],["fichaSigned","Ficha firmada"],["fichaScanned","Ficha escaneada"]].map(([k, label]) => (
                    <div key={k} style={{ display: "flex", alignItems: "center", gap: 4, color: p.delivery?.[k] ? "#059669" : "#94A3B8", fontWeight: 600 }}>
                      {p.delivery?.[k] ? "✅" : "⬜"} {label}
                    </div>
                  ))}
                </div>
                {p.delivery?.closingNotes && <div style={{ background: "#F0FDF4", borderRadius: 8, padding: 10, fontSize: 13, color: "#065F46", border: "1px solid #BBF7D0" }}>
                  <div style={{ fontSize: 10, color: "#047857", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Notas de cierre</div>
                  {p.delivery.closingNotes}
                </div>}
                {isClosed && <div style={{ background: "#DCFCE7", border: "2px solid #059669", borderRadius: 10, padding: "10px 16px", display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: "#065F46", fontSize: 14 }}>
                  🔒 Compra cerrada — ciclo completo completado
                </div>}
              </div>
            )}

            {/* Ficha adjunta (PDF/imagen) */}
            <FileSlot
              label="📋 Ficha de recibido (PDF firmado)"
              verArchivo={setVisor}
              file={df.fichaFile}
              canUpload={canEditDelivery && !isClosed}
              accent="#7C3AED"
              onUpload={setFichaFile}
              onRemove={removeFichaFile}
            />
          </div>
        </div>;
      })()}

      {/* Historial / Auditoria */}
      {p.audit && p.audit.length > 0 && <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12, padding: 18 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 12 }}>📜 Historial</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflowY: "auto" }}>
          {p.audit.slice().reverse().map((a, i) => <div key={i} style={{ fontSize: 12, padding: "6px 10px", background: "#F8FAFC", borderRadius: 6, borderLeft: "3px solid #BE185D" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <span style={{ fontWeight: 700, color: "#BE185D", textTransform: "uppercase", fontSize: 10 }}>{a.action.replace(/_/g, " ")}</span>
              <span style={{ color: "#64748b", fontSize: 10 }}>{fmtDT(a.at)}</span>
            </div>
            <div style={{ color: "#334155" }}>{a.note}</div>
            <div style={{ fontSize: 10, color: "#94A3B8" }}>Por: <b>{a.by}</b> ({a.role})</div>
          </div>)}
        </div>
      </div>}

      {/* Aviso de emergencia — visible cuando admin/costos esta actuando como Carolina */}
      {isActingAsEmergency && (
        <div style={{ background: "#F3E9DC", border: "2px solid #DCC9B0", borderRadius: 10, padding: 12, fontSize: 13, color: "#92400E", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 20 }}>⚠️</span>
          <div>
            <div style={{ fontWeight: 800, marginBottom: 2 }}>Modo emergencia — {isAdmin ? "Administrador" : "Costos"}</div>
            <div style={{ fontSize: 12, lineHeight: 1.4 }}>
              Tenes habilitado registrar pago y subir comprobante porque Lic. Carolina no esta disponible.
              Quedara registrado en el historial que vos lo hiciste, no ella.
            </div>
          </div>
        </div>
      )}

      {/* Acciones */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingTop: 10, borderTop: "1px solid #E2E8F0" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canEditOps && <Btn variant="ghost" onClick={() => setModal({ t: "edit", d: p })}>✏️ Editar (Ops)</Btn>}
          {/* Corregir proyecto/partida de una compra YA PAGADA — solo Gerson y
              Christian (18-sep-2026). No toca el pago ni el comprobante. */}
          {canCorregirPagada && esPagadaP(p) && <Btn variant="ghost" onClick={() => setModal({ t: "corregir", d: p })} title="Corregir el proyecto o la partida presupuestaria">✏️ Corregir proyecto / partida</Btn>}
          {canRegisterPay && !hayAbonosVigentes && !usaPagosParciales(p) && <Btn variant="success" onClick={() => setModal({ t: "pay", d: p })}>💰 Registrar pago{isActingAsEmergency && p.status === "validado" ? " (emergencia)" : ""}</Btn>}
          {canAbonar && (usaPagosParciales(p)
            ? <Btn variant={pagoSolicitadoDe(p) ? "success" : "ghost"} onClick={() => setModal({ t: "abono", d: p })} title="Se registra como abono con su comprobante; la solicitud se cierra cuando se complete el total">💰 Registrar pago{pagoSolicitadoDe(p) ? ` de ${fmtL(pagoSolicitadoDe(p))}` : " (abono)"}</Btn>
            : <Btn variant={hayAbonosVigentes ? "success" : "ghost"} onClick={() => setModal({ t: "abono", d: p })} title="Pago parcial: se registra con su comprobante y la solicitud se cierra cuando se complete el total">➕ Registrar abono{hayAbonosVigentes ? ` (falta ${fmtL(saldoDe(p))})` : ""}</Btn>)}
          {canCreate && p.status === "validado" && !usaPagosParciales(p) && <Btn variant="ghost" onClick={() => setModal({ t: "pedir-pago", d: p })} title="La cuenta es por el total, pero ahora solo se pide pagar una parte">Pedir solo una parte</Btn>}
          {canPasarAAbonos && <Btn variant="ghost" onClick={() => setModal({ t: "abono", d: p, modo: "convertir" })} title="Se registró como pagada completa pero solo lleva una parte: el pago que tiene pasa a ser el abono 1">↔ Pasar a abonos</Btn>}
          {canRevertPay && !conAbonos && <Btn variant="warn" onClick={revertToValidado}>↺ Revertir pago</Btn>}
          {canCreate && <Btn variant="danger" onClick={() => { if (confirm(`¿Eliminar la solicitud de ${p.provider}?`)) { removePurchase(p.id); setModal(null); } }}>🗑 Eliminar</Btn>}
        </div>
        <Btn variant="ghost" onClick={() => setModal(null)}>Cerrar</Btn>
      </div>
    </div>;
  };

  // ── FORMULARIO: Crear / Editar proyecto ──
  // ProjectForm vive a nivel de modulo (ProjectFormImpl). Lo invocamos directamente
  // desde el switch de modales pasando deps del closure como props. NO definir
  // wrappers aqui adentro — la identidad del componente cambia en cada render del
  // padre y React desmonta los inputs perdiendo foco/typing.

  // ── SECCIONES ──
  // ── PROYECTOS (rediseño 18-sep-2026, pedido de Gerson: "qué horrible se ven,
  // quiero que se vean como en GeoCost") ──────────────────────────────────────
  // Mismas piezas que `renderProyectosGrid` de GeoCostModule: tarjetas
  // `.gt-vidrio` clickeables, nombre en display, código en mono, barra de
  // avance y dos columnas de cifras abajo. Sin emojis, sin StatCards de
  // colores sueltos — solo la paleta blanco/gris/naranja/carbón + el verde
  // del semáforo para lo ya pagado. La LÓGICA (stats, subir archivo de
  // Costos, editar/borrar proyecto, ir a sus solicitudes) quedó igual.
  // ── PROYECTOS (rediseño 23-sep-2026, pedido de Gerson: "no me gusta como se
  // ven en ventanitas como kanban, muy desordenadas — cajitas largas de
  // vidrio con toda la info, y un buscador porque cada vez son más") ────────
  // Antes era una grilla de tarjetas cuadradas (`repeat(auto-fill, minmax(300px,1fr))`):
  // con 24+ proyectos ya no se leía en orden, cada fila del mosaico tenía una
  // cantidad distinta de tarjetas y el ojo saltaba sin patrón. Ahora es una
  // LISTA: una fila larga de vidrio por proyecto, toda la misma info de
  // siempre acomodada en horizontal — se lee de arriba a abajo, no como
  // mosaico. Buscador arriba (por nombre, código o proyecto) como el de
  // Proveedores. La lógica (stats, subir archivo, editar/borrar, ir a las
  // solicitudes) quedó igual.
  const renderProjects = () => {
    const projectStats = allProjects.map(proj => {
      const ps = cp.filter(x => x.projectCode === proj.short);
      const paid = ps.filter(x => x.status === "pagado" || x.status === "finalizado");
      const pending = ps.filter(x => x.status === "validado");
      const draft = ps.filter(x => x.status === "borrador");
      return {
        project: proj,
        count: ps.length,
        total: ps.reduce((s, x) => s + (Number(x.amount) || 0), 0),
        pendingAmt: pending.reduce((s, x) => s + (Number(x.amount) || 0), 0),
        paidAmt: paid.reduce((s, x) => s + (Number(x.amount) || 0), 0),
        pendingCount: pending.length,
        paidCount: paid.length,
        draftCount: draft.length,
        finalizedCount: ps.filter(x => x.status === "finalizado").length,
        vencidas: ps.filter(estaVencida).length,
      };
    });
    // Los que tienen movimiento primero; dentro de cada grupo, alfabético
    // (allProjects ya viene ordenado).
    const ordenados = [...projectStats.filter(p => p.count > 0), ...projectStats.filter(p => p.count === 0)];
    const txt = proyQ.trim().toLowerCase();
    const filtrados = !txt ? ordenados : ordenados.filter(p =>
      String(p.project.short || "").toLowerCase().includes(txt)
      || String(p.project.name || "").toLowerCase().includes(txt)
      || String(p.project.code || "").toLowerCase().includes(txt));

    const empresa = {
      total: projectStats.reduce((s, p) => s + p.total, 0),
      pending: projectStats.reduce((s, p) => s + p.pendingAmt, 0),
      paid: projectStats.reduce((s, p) => s + p.paidAmt, 0),
      count: projectStats.reduce((s, p) => s + p.count, 0),
      activos: projectStats.filter(p => p.count > 0).length,
    };

    const uploadCostsFile = async (short, fd) => { upsertProjectMeta(short, { costsRequestFile: fd }); };
    const removeCostsFile = (short) => {
      if (!confirm("¿Eliminar el archivo de solicitud de Costos de este proyecto?")) return;
      upsertProjectMeta(short, { costsRequestFile: null });
    };

    const chipMini = (txt2, c) => <span style={{ display: "inline-flex", alignItems: "center", padding: "2px 9px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: c.color, background: c.bg, whiteSpace: "nowrap", letterSpacing: ".02em" }}>{txt2}</span>;

    const fila = ({ project, count, total, pendingAmt, paidAmt, pendingCount, paidCount, vencidas }) => {
      const abrir = () => { setFilter({ ver: "todas", project: project.short, provider: "", mes: "" }); setListOrden("estado"); setSec("list"); };
      const pct = total > 0 ? paidAmt / total : 0;
      return <div key={project.short}
        className="gt-vidrio gt-vidrio-hover"
        role={count > 0 ? "button" : undefined} tabIndex={count > 0 ? 0 : undefined}
        aria-label={count > 0 ? `Ver las ${count} solicitudes de ${project.short}` : undefined}
        onClick={count > 0 ? abrir : undefined}
        onKeyDown={count > 0 ? (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); abrir(); } } : undefined}
        style={{ padding: isMobile ? "14px 16px" : "16px 22px", display: "flex", flexDirection: "column", gap: 12, cursor: count > 0 ? "pointer" : "default", opacity: count > 0 ? 1 : .72 }}>

        {/* Fila principal: nombre — barra — cifras, todo horizontal */}
        <div style={{ display: "flex", alignItems: isMobile ? "flex-start" : "center", gap: isMobile ? 10 : 24, flexWrap: isMobile ? "wrap" : "nowrap" }}>
          {/* Identidad del proyecto */}
          <div style={{ minWidth: isMobile ? "100%" : 220, flex: isMobile ? "1 1 100%" : "0 0 auto" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ font: "800 15px/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{project.short}</span>
              {vencidas > 0 && chipMini(`${vencidas} vencida${vencidas === 1 ? "" : "s"}`, C_ROJO)}
              {!project.code && chipMini("Sin código", C_GRIS)}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-2)", marginTop: 3, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: isMobile ? "normal" : "nowrap" }}>{project.name}</div>
            <div style={{ font: "500 10px/1 var(--mono, ui-monospace)", color: "var(--text-3)", marginTop: 4 }}>{project.code || "código contable pendiente"}</div>
          </div>

          {/* Barra de avance — se estira a lo ancho de la fila */}
          {count > 0 && <div style={{ flex: isMobile ? "1 1 100%" : 1, minWidth: isMobile ? "100%" : 120, display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ height: 8, borderRadius: 999, background: "rgba(44,42,40,.07)", overflow: "hidden", display: "flex" }}>
              <div style={{ width: `${Math.round(pct * 100)}%`, background: CHARCOAL, transition: "width .6s var(--curva)" }} />
              <div style={{ flex: 1, background: pendingAmt > 0 ? ORANGE : "transparent" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", font: "500 9.5px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".03em", textTransform: "uppercase" }}>
              <span>{Math.round(pct * 100)} % pagado</span>
              <span>{count} solicitud{count === 1 ? "" : "es"}</span>
            </div>
          </div>}

          {/* Cifras — a la derecha en escritorio */}
          <div style={{ display: "flex", gap: isMobile ? 20 : 28, flexShrink: 0, marginLeft: isMobile ? 0 : "auto" }}>
            <div style={{ textAlign: isMobile ? "left" : "right" }}>
              <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9 }}>Por pagar</div>
              <div style={{ font: "800 15px/1.15 var(--display)", letterSpacing: "-.01em", marginTop: 3, color: pendingAmt > 0 ? "var(--naranja-tinta)" : "var(--text-3)", whiteSpace: "nowrap" }}>{fmtL(pendingAmt)}</div>
              {pendingCount > 0 && <div style={{ fontSize: 10, color: "var(--text-3)", marginTop: 1 }}>{pendingCount} sol.</div>}
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9 }}>Pagado</div>
              <div style={{ font: "800 15px/1.15 var(--display)", letterSpacing: "-.01em", marginTop: 3, color: paidAmt > 0 ? C_VERDE.color : "var(--text-3)", whiteSpace: "nowrap" }}>{fmtL(paidAmt)}</div>
              {paidCount > 0 && <div style={{ fontSize: 10, color: "var(--text-3)", marginTop: 1 }}>{paidCount} sol.</div>}
            </div>
          </div>
        </div>

        {/* Solicitud original de Costos + acciones (no propagan el click) */}
        <div onClick={e => e.stopPropagation()} style={{ borderTop: "1px solid var(--hairline)", paddingTop: 11, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, flexShrink: 0 }}>Solicitud original (Costos)</div>
          {project.costsRequestFile ? <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flex: 1, minWidth: 0 }}>
            <div style={{ minWidth: 90 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-2)", wordBreak: "break-all", lineHeight: 1.3 }}>{project.costsRequestFile.name}</div>
              <div style={{ fontSize: 9.5, color: "var(--text-3)", marginTop: 1 }}>{fmtMB(project.costsRequestFile.size)}</div>
            </div>
            <Btn small variant="ghost" onClick={() => {
              const f = project.costsRequestFile;
              if (f.type?.startsWith("image/") || f.type === "application/pdf") setVisor(f);   // visor in-app, sin popup
              else { const a = document.createElement("a"); a.href = f.dataUrl; a.download = f.name; a.click(); }
            }}>Ver</Btn>
            {canCreate && <Btn small variant="ghost" onClick={() => removeCostsFile(project.short)} title="Quitar el archivo">✕</Btn>}
          </div> : <div style={{ fontSize: 11, color: "var(--text-3)", flex: 1 }}>Sin archivo adjunto</div>}
          {canCreate && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginLeft: isMobile ? 0 : "auto" }}>
            <input type="file" accept=".pdf,image/*,.xls,.xlsx,.doc,.docx" style={{ display: "none" }} id={`costs-${project.short}`} onChange={async (e) => {
              const file = e.target.files?.[0]; if (!file) return;
              if (file.size > 2 * 1024 * 1024) { alert(`❌ ${fmtMB(file.size)}. Maximo 2 MB. Reduci el PDF en https://smallpdf.com/compress-pdf`); e.target.value = ""; return; }
              if (file.size > 1 * 1024 * 1024 && !confirm(`⚠️ ${fmtMB(file.size)}. ¿Continuar?`)) { e.target.value = ""; return; }
              const fd = await readFileAsDataUrl(file);
              uploadCostsFile(project.short, fd);
              e.target.value = "";
            }} />
            <Btn small variant="ghost" onClick={() => document.getElementById(`costs-${project.short}`).click()}>
              {project.costsRequestFile ? "Reemplazar" : "+ Subir archivo"}
            </Btn>
            <Btn small variant="ghost" onClick={() => setModal({ t: "edit-project", d: project })} title="Editar proyecto">Editar</Btn>
            <Btn small variant="ghost" disabled={count > 0} onClick={() => deleteProject(project.short)}
              title={count > 0 ? `No se puede borrar: tiene ${count} solicitud(es)` : "Eliminar proyecto"}>🗑</Btn>
          </div>}
        </div>
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 16 }}>
      {/* Tira resumen — misma que Solicitudes y Prioridades */}
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: empresa.activos, l: "proyectos con movimiento" },
          { v: empresa.count, l: "solicitudes" },
          { v: fmtL(empresa.pending), l: "por pagar", c: "var(--naranja-tinta)" },
          { v: fmtL(empresa.paid), l: "ya pagado" },
        ].map((x, i, arr) => (
          <div key={x.l} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 40%" : 1, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>

      {/* Buscador + nuevo proyecto */}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <input value={proyQ} onChange={e => setProyQ(e.target.value)} placeholder="Buscar proyecto por nombre o código…"
          style={{ flex: "1 1 260px", minWidth: 200, padding: "9px 14px", border: "1px solid var(--hairline)", borderRadius: 12, fontSize: 13, fontFamily: "inherit", outline: "none", background: "var(--surface)", color: "var(--text)" }} />
        {proyQ && <Btn small variant="ghost" onClick={() => setProyQ("")}>Limpiar</Btn>}
        {canCreate && <Btn variant="primary" onClick={() => setModal({ t: "new-project" })} style={{ marginLeft: "auto" }}>+ Nuevo proyecto</Btn>}
      </div>

      {/* La lista */}
      {filtrados.length === 0
        ? <div className="gt-vidrio" style={{ padding: "38px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 13.5 }}>Ningún proyecto coincide con "{proyQ}".</div>
        : <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 10 }}>
            {filtrados.map(fila)}
          </div>}
    </div>;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PROVEEDORES — CRUD compartido entre admin/costos/Ana
  // ─────────────────────────────────────────────────────────────────────────
  // ── PROVEEDORES (rediseño 28-sep-2026, pedido de Gerson: "ordenámelo en la
  // misma estética") — lista de filas de vidrio agrupada por LETRA, con tira
  // resumen, buscador y filtro de los que tienen datos incompletos. Cada fila
  // dice cuántas compras tiene y cuánto se le ha pagado. Click = editar (los
  // mismos permisos de siempre: canManageProviders). La lógica no cambió.
  // ── COSTOS DE MAQUINARIA (solo GeoMachinery; admin/gerencia/costos) ──
  // datosCostosMes y el reporte ejecutivo PDF se portaron TAL CUAL del viejo
  // MachinesModule (28-sep-2026) — por PROYECTO y por MÁQUINA, por fecha de pago.
  const datosCostosMes = (mesEjec) => {
    const delMes = purchases.filter(x => (x.status === "pagado" || x.status === "finalizado") && String(x.paidAt || "").slice(0, 7) === mesEjec);
    const proy = {}; const maq = {}; const porEmp = { geotecnica: { total: 0, n: 0 }, subterra: { total: 0, n: 0 } };
    delMes.forEach(x => {
      const amt = Number(x.amount) || 0;
      const pk = x.projectCode || "SIN PROYECTO";
      const mk = x.machineId || "__sin__";
      const co2 = x.company === "subterra" ? "subterra" : "geotecnica";
      if (!proy[pk]) proy[pk] = { short: pk, total: 0, n: 0, maqs: {} };
      proy[pk].total += amt; proy[pk].n++;
      if (!proy[pk].maqs[mk]) proy[pk].maqs[mk] = { total: 0, items: [] };
      proy[pk].maqs[mk].total += amt; proy[pk].maqs[mk].items.push(x);
      if (!maq[mk]) maq[mk] = { total: 0, n: 0 };
      maq[mk].total += amt; maq[mk].n++;
      porEmp[co2].total += amt; porEmp[co2].n++;
    });
    const nombreMaq = (mk) => mk === "__sin__" ? "Sin máquina asignada" : (machines.find(m => m.id === mk)?.nombre || "Máquina eliminada");
    return { delMes, proy, maq, porEmp, nombreMaq };
  };

  const exportMaquinasEjecutivoPDF = (mesEjec) => {
    if (!mesEjec) return alert("Elegí el mes del reporte.");
    const [yy, mmn] = mesEjec.split("-").map(Number);
    const mesNombreRaw = new Date(yy, mmn - 1, 1).toLocaleDateString("es-HN", { month: "long", year: "numeric" });
    const mesTitulo = mesNombreRaw.charAt(0).toUpperCase() + mesNombreRaw.slice(1);
    const fL = (n) => MONEDA + " " + Number(n || 0).toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const TAG = { geotecnica: "GEO", subterra: "SUB" };
    const { delMes, proy, maq, porEmp, nombreMaq } = datosCostosMes(mesEjec);
    if (!delMes.length) return alert(`No hay pagos de maquinaria en ${mesTitulo}.`);
    const rowsProy = Object.values(proy).sort((a, b) => b.total - a.total);
    const rowsMaq = Object.entries(maq).map(([k, v]) => ({ key: k, nombre: nombreMaq(k), ...v })).sort((a, b) => b.total - a.total);
    const totalG = rowsProy.reduce((sm, r) => sm + r.total, 0);
    // Estilo único de reportes (26-oct-2026): src/reporte-estilo.js
    const top = rowsProy.slice(0, 7), otros = rowsProy.slice(7);
    const totOtros = otros.reduce((sm, r) => sm + r.total, 0);
    const pcP = pastelesDe(rowsProy.map(r => r.short));
    const segs = [
      ...top.map((r) => ({ label: r.short, valor: r.total, valorTxt: fL(r.total), color: pcP[r.short].base })),
      ...(otros.length ? [{ label: `Otros (${otros.length})`, valor: totOtros, valorTxt: fL(totOtros), color: RP.lineaFuerte }] : []),
    ];
    const maxMaq = Math.max(...rowsMaq.map(r => r.total), 1);
    const barrasMaq = rowsMaq.slice(0, 12).map(r => `<div style="margin-bottom:9px">
        <div style="display:flex;justify-content:space-between;gap:10px;font-size:10.5px;margin-bottom:4px"><b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${r.key === "__sin__" ? `color:${RP.naranjaTexto}` : ""}">${esc(r.nombre)}</b><span class="mono">${fL(r.total)}</span></div>
        ${rBarra([{ valor: r.total, color: r.key === "__sin__" ? RP.naranja : RP.carbon }], maxMaq)}
      </div>`).join("");
    const chipCo = (c2) => rChip(TAG[c2] || "GEO", c2 === "subterra" ? "naranja" : "");
    const fechaPago = (x) => x.paidAt ? new Date(x.paidAt).toLocaleDateString("es-HN", { day: "2-digit", month: "short", timeZone: "UTC" }) : "—";
    const detalleDe = (x) => esc(x.description || "—") + (x.detalleMateriales && String(x.detalleMateriales).trim() !== String(x.description || "").trim() ? `<div class="rp-nota" style="white-space:pre-wrap">${esc(x.detalleMateriales)}</div>` : "");
    const bloques = rowsProy.map(r => {
      const maqsOrd = Object.entries(r.maqs).map(([mk, v]) => ({ mk, nombre: nombreMaq(mk), ...v })).sort((a, b) => b.total - a.total);
      const filas = [];
      maqsOrd.forEach(mq2 => {
        filas.push({ clase: "sub", celdas: [esc(mq2.nombre), `<span class="suave">${mq2.items.length} pago${mq2.items.length !== 1 ? "s" : ""}</span>`, "", fL(mq2.total)] });
        mq2.items.forEach(x => filas.push([`${chipCo(x.company === "subterra" ? "subterra" : "geotecnica")} <b>${esc(x.provider || "—")}</b>`, detalleDe(x), `<span class="suave">${fechaPago(x)}</span>`, fL(x.amount)]));
      });
      return rSeccionProyecto(pcP[r.short], r.short,
        rTabla({
          columnas: [{ t: "Proveedor", ancho: "26%" }, { t: "Qué se pagó" }, { t: "Pagada", num: true, ancho: "70px" }, { t: "Monto", num: true, ancho: "110px" }],
          filas,
          total: [`Subtotal ${esc(r.short)}`, `${maqsOrd.length} máquina${maqsOrd.length !== 1 ? "s" : ""} · ${r.n} pago${r.n !== 1 ? "s" : ""}`, "", fL(r.total)],
        }), `<span class="mono">${fL(r.total)}</span>`);
    }).join("");
    const empresasConGasto = ["geotecnica", "subterra"].filter(c2 => porEmp[c2].total > 0);
    const cuerpo = rKpis([
      { label: "Gasto total en maquinaria", valor: fL(totalG), sub: `${delMes.length} pagos · ${rowsMaq.length} máquinas · ${rowsProy.length} proyectos` },
      ...empresasConGasto.map(c2 => ({ label: c2 === "subterra" ? "Subterra Honduras" : "Geotecnica Soluciones", valor: fL(porEmp[c2].total), sub: `${porEmp[c2].n} pagos` })),
      { label: "Máquina más costosa", valor: rowsMaq.length ? rowsMaq[0].nombre : "—", sub: rowsMaq.length ? fL(rowsMaq[0].total) : "", mono: false },
    ])
      + `<div class="rp-grid2"><div class="rp-caja">${rSeccion("Por proyecto", rDona(segs, { tam: 150, centro: String(rowsProy.length), centroSub: "proyectos" }))}</div><div class="rp-caja">${rSeccion("Por máquina", barrasMaq)}</div></div>`
      + `<div class="rp-salto"></div>`
      + `<div class="rp-nota" style="margin:0 0 14px">Cada pago con su empresa: ${chipCo("geotecnica")} Geotecnica Soluciones · ${chipCo("subterra")} Subterra Honduras. Cada máquina bajo el proyecto de la solicitud.</div>`
      + bloques
      + rTabla({ columnas: [{ t: "" }, { t: "", num: true }], filas: [], total: [`Gasto total en maquinaria del grupo · ${mesTitulo}`, fL(totalG)] })
      + `<div class="rp-nota" style="margin-top:14px">Solicitudes de repuestos y mantenimiento con pago realizado y fecha de pago en ${esc(mesTitulo)}, de ambas empresas, agrupadas por el proyecto de la solicitud y la máquina vinculada. No incluye materiales de construcción (ver GeoShopping). Preparado por ${esc(userName || "Operaciones")} · GeoMachinery.</div>`;
    descargarReporteDirecto(reporteHTML({ titulo: "Costo de maquinaria", subtitulo: `Reporte ejecutivo mensual · ${mesTitulo} · repuestos y mantenimiento`, cuerpo }));
  };

  const renderCostosMaq = () => {
    const mesNombreRaw = (() => { const [y2, m2] = costosMesEjec.split("-").map(Number); const t = new Date(y2, m2 - 1, 1).toLocaleDateString("es-HN", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); })();
    const { delMes, proy, maq, nombreMaq } = datosCostosMes(costosMesEjec);
    const rowsMaq = Object.entries(maq).map(([k, v]) => ({ key: k, nombre: nombreMaq(k), ...v })).sort((a, b) => b.total - a.total);
    const rowsProy = Object.values(proy).sort((a, b) => b.total - a.total);
    const totalG = rowsProy.reduce((sm, r) => sm + r.total, 0);
    const maxM = Math.max(...rowsMaq.map(r => r.total), 1);
    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9 }}>Mes del reporte</span>
        <input type="month" value={costosMesEjec} onChange={e => e.target.value && setCostosMesEjec(e.target.value)}
          style={{ padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: "var(--surface)", color: "var(--text-2)" }} />
        <button onClick={() => exportMaquinasEjecutivoPDF(costosMesEjec)}
          style={{ marginLeft: "auto", padding: "7px 16px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 800, border: "1px solid transparent", background: ORANGE, color: "#fff", whiteSpace: "nowrap" }}>Reporte ejecutivo PDF — {mesNombreRaw}</button>
      </div>
      {delMes.length === 0
        ? <div className="gt-vidrio" style={{ padding: "44px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>Sin pagos de maquinaria en {mesNombreRaw}.</div>
        : <>
          <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
            {[{ v: fmtL(totalG), l: "gasto del mes" }, { v: rowsMaq.length, l: "máquinas con gasto" }, { v: rowsProy.length, l: "proyectos" }, { v: delMes.length, l: "pagos" }].map((x, i, arr) => <div key={x.l} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--text)", whiteSpace: "nowrap" }}>{x.v}</div>
                <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
              </div>
              {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
            </div>)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1fr)", gap: 14, alignItems: "start" }}>
            <div className="gt-vidrio" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="gt-label" style={{ color: "var(--text-2)" }}>Por máquina</div>
              {rowsMaq.map(r => <div key={r.key}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, fontWeight: 700, color: r.key === "__sin__" ? C_AMARILLO.color : "var(--text)" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.nombre} <span style={{ color: "var(--text-3)", fontWeight: 500 }}>({r.n})</span></span>
                  <span style={{ whiteSpace: "nowrap" }}>{fmtL(r.total)}</span>
                </div>
                <div style={{ height: 7, borderRadius: 5, background: "rgba(44,42,40,.06)", overflow: "hidden", marginTop: 5 }}>
                  <div style={{ width: `${(r.total / maxM) * 100}%`, height: "100%", borderRadius: 5, background: r.key === "__sin__" ? "#E4B94A" : CHARCOAL }} />
                </div>
              </div>)}
            </div>
            <div className="gt-vidrio" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 4 }}>
              <div className="gt-label" style={{ color: "var(--text-2)", marginBottom: 6 }}>Por proyecto (máquinas adentro)</div>
              {rowsProy.map(r => <details key={r.short} style={{ borderBottom: "1px solid var(--hairline)", padding: "8px 0" }}>
                <summary style={{ cursor: "pointer", display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, fontWeight: 800, color: "var(--text)", listStyle: "none" }}>
                  <span>{r.short} <span style={{ color: "var(--text-3)", fontWeight: 500 }}>({r.n} pago{r.n !== 1 ? "s" : ""})</span></span>
                  <span style={{ color: "var(--naranja-tinta)", whiteSpace: "nowrap" }}>{fmtL(r.total)}</span>
                </summary>
                <div style={{ marginTop: 6, paddingLeft: 12 }}>
                  {Object.entries(r.maqs).map(([mk2, v]) => <div key={mk2} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11.5, padding: "3px 0", color: "var(--text-2)" }}>
                    <span>{nombreMaq(mk2)} <span style={{ color: "var(--text-3)" }}>({v.items.length})</span></span>
                    <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{fmtL(v.total)}</span>
                  </div>)}
                </div>
              </details>)}
            </div>
          </div>
        </>}
    </div>;
  };

  // ── MÁQUINAS (solo GeoMachinery; portado 28-sep-2026 con la estética de
  // vidrio): el catálogo de máquinas y compresores que se vinculan a las
  // solicitudes de repuestos. Cada tarjeta dice cuánto se le ha gastado.
  const renderMachines = () => {
    const q = maqQ.trim().toLowerCase();
    const gastoDe = (id) => cp.filter(x => x.machineId === id && (x.status === "pagado" || x.status === "finalizado")).reduce((sm, x) => sm + (Number(x.amount) || 0), 0);
    const nDe = (id) => cp.filter(x => x.machineId === id).length;
    const sorted = machines.slice()
      .filter(m => !q || [m.nombre, m.tipo, m.diametroTipo, m.diametroNotas].some(v => String(v || "").toLowerCase().includes(q)))
      .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" }));
    const nComp = machines.filter(m => m.tipo === "compresor").length;
    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: machines.length, l: "registradas" },
          { v: machines.length - nComp, l: "máquinas" },
          { v: nComp, l: "compresores" },
          { v: fmtL(cp.filter(x => x.machineId && (x.status === "pagado" || x.status === "finalizado")).reduce((sm, x) => sm + (Number(x.amount) || 0), 0)), l: "pagado en repuestos" },
        ].map((x, i, arr) => <div key={x.l} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--text)", whiteSpace: "nowrap" }}>{x.v}</div>
            <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
          </div>
          {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
        </div>)}
      </div>
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <input value={maqQ} onChange={e => setMaqQ(e.target.value)} placeholder="Buscar máquina o compresor…"
          style={{ flex: "1 1 240px", minWidth: 180, padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", outline: "none", background: "var(--surface)" }} />
        {maqQ && <Btn small variant="ghost" onClick={() => setMaqQ("")}>Limpiar</Btn>}
        {canManageMachines && <button onClick={() => setModal({ t: "machine-new" })}
          style={{ marginLeft: "auto", padding: "7px 16px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 800, border: "1px solid transparent", background: ORANGE, color: "#fff", whiteSpace: "nowrap" }}>+ Agregar máquina</button>}
      </div>
      {sorted.length === 0
        ? <div className="gt-vidrio" style={{ padding: "44px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>
            {maqQ ? "Ninguna máquina coincide con la búsqueda." : "Aún no hay máquinas registradas."}
          </div>
        : <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(auto-fill, minmax(250px, 1fr))", gap: 14 }}>
          {sorted.map(m => {
            const comp = m.tipo === "compresor";
            const abrir = () => canManageMachines && setModal({ t: "machine-edit", d: m });
            const gasto = gastoDe(m.id);
            return <div key={m.id} className={`gt-vidrio${canManageMachines ? " gt-vidrio-hover" : ""}`} role={canManageMachines ? "button" : undefined} tabIndex={canManageMachines ? 0 : undefined}
              onClick={abrir} onKeyDown={(ev) => { if (canManageMachines && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); abrir(); } }}
              style={{ padding: 14, cursor: canManageMachines ? "pointer" : "default", display: "flex", flexDirection: "column", gap: 10 }}>
              {m.foto?.dataUrl
                ? <img src={m.foto.dataUrl} alt={m.nombre} style={{ width: "100%", height: 140, objectFit: "cover", borderRadius: 12, background: "rgba(44,42,40,.05)" }} />
                : <div style={{ width: "100%", height: 140, borderRadius: 12, background: "rgba(44,42,40,.05)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-faint)" }}>
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg>
                  </div>}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div style={{ font: "800 14.5px/1.25 var(--display)", color: "var(--text)", minWidth: 0 }}>{m.nombre}</div>
                <span style={{ padding: "2px 10px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: comp ? C_AZUL.color : C_NARANJA_CHIP.color, background: comp ? C_AZUL.bg : C_NARANJA_CHIP.bg, whiteSpace: "nowrap" }}>{comp ? "Compresor" : "Máquina"}</span>
              </div>
              {!comp && (m.diametroTipo || m.diametroNotas) && <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>
                {m.diametroTipo && <span style={{ fontWeight: 700, textTransform: "capitalize" }}>{m.diametroTipo}</span>}
                {m.diametroTipo && m.diametroNotas && " — "}{m.diametroNotas}
              </div>}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderTop: "1px solid var(--hairline)", paddingTop: 8 }}>
                <span style={{ fontSize: 11, color: "var(--text-3)" }}>{nDe(m.id)} solicitud{nDe(m.id) === 1 ? "" : "es"}</span>
                <span style={{ font: "800 13.5px/1 var(--display)", color: gasto > 0 ? "var(--text)" : "var(--text-faint)" }}>{gasto > 0 ? fmtL(gasto) : "—"}</span>
              </div>
            </div>;
          })}
        </div>}
    </div>;
  };

  const renderProviders = () => {
    const q = provQ.trim().toLowerCase();
    const incompletoDe = (p) => !p.phones?.length || !p.bankAccounts?.length;
    // Compras por proveedor (por nombre, sin mayúsculas): cuántas y cuánto pagado
    const porProv = {};
    cp.forEach(x => {
      const k = String(x.provider || "").trim().toLowerCase();
      if (!k) return;
      const a = porProv[k] = porProv[k] || { n: 0, pagado: 0 };
      a.n++;
      if (x.status === "pagado" || x.status === "finalizado") a.pagado += Number(x.amount) || 0;
    });
    const statsDe = (p) => porProv[String(p.name || "").trim().toLowerCase()] || { n: 0, pagado: 0 };
    const nIncompletos = providers.filter(incompletoDe).length;
    const nConstancia = providers.filter(p => p.constanciaFile?.fileId).length;
    // 9-dic-2026 (Gerson): TOP 20 = los 20 proveedores a los que más se les ha
    // pagado — para enfocarse en que tengan los datos completos y la constancia
    // de pagos a cuenta. En ese filtro la lista va por ranking, no por letra.
    const top20 = providers.slice().filter(p => statsDe(p).pagado > 0)
      .sort((a, b) => statsDe(b).pagado - statsDe(a).pagado).slice(0, 20);
    const rankTop = new Map(top20.map((p, i) => [p.id, i + 1]));
    // "Listo" = datos completos y la constancia resuelta: subida, o marcado que NO la tiene (retención 1 %).
    const listoTop = (p) => !incompletoDe(p) && (!!p.constanciaFile?.fileId || !!p.sinConstancia);
    const nSinConst = providers.filter(p => p.sinConstancia && !p.constanciaFile?.fileId).length;
    const nTopListos = top20.filter(listoTop).length;
    const esTop = provFiltro === "top20";
    const sorted = providers.slice()
      .filter(p => !esTop || rankTop.has(p.id))
      .filter(p => provFiltro !== "incompletos" || incompletoDe(p))
      .filter(p => provFiltro !== "constancia" || p.constanciaFile?.fileId)
      .filter(p => provFiltro !== "sinconst" || (p.sinConstancia && !p.constanciaFile?.fileId))
      .filter(p => {
        if (!q) return true;
        const campos = [p.name, p.rtn, p.contactName, p.contactEmail, ...(p.phones || []),
          ...(p.bankAccounts || []).flatMap(b => [b.bank, b.number, b.holder])];
        return campos.some(v => String(v || "").toLowerCase().includes(q));
      })
      .sort((a, b) => esTop ? rankTop.get(a.id) - rankTop.get(b.id) : (a.name || "").localeCompare(b.name || "", "es", { sensitivity: "base" }));
    const letraDe = (p) => {
      const c = String(p.name || "").trim().charAt(0).toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      return /[A-Z]/.test(c) ? c : "#";
    };
    const letras = [];
    sorted.forEach(p => { const l = letraDe(p); if (!letras.length || letras[letras.length - 1].l !== l) letras.push({ l, items: [] }); letras[letras.length - 1].items.push(p); });
    const pill = (tx, activo, onClick) => <button key={tx} onClick={onClick} aria-pressed={activo} style={{
      padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: activo ? "1px solid transparent" : "1px solid var(--hairline)",
      background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)", fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap" }}>{tx}</button>;

    const fila = (p) => {
      const inc = incompletoDe(p);
      const st = statsDe(p);
      const cuentas = p.bankAccounts || [];
      const abrir = () => canManageProviders && setModal({ t: "provider-edit", d: p });
      return <div key={p.id} className={`gt-vidrio${canManageProviders ? " gt-vidrio-hover" : ""}`} role={canManageProviders ? "button" : undefined} tabIndex={canManageProviders ? 0 : undefined}
        onClick={abrir} onKeyDown={(ev) => { if (canManageProviders && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); abrir(); } }}
        style={{ padding: isMobile ? "12px 14px" : "13px 18px", cursor: canManageProviders ? "pointer" : "default",
          display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1.3fr) minmax(0,1fr) minmax(0,1.2fr) auto", gap: isMobile ? 8 : 18, alignItems: "center" }}>
        {/* Quién es */}
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {esTop && <span style={{ font: "800 12px/1 var(--display)", color: "var(--naranja-tinta)", minWidth: 24 }}>#{rankTop.get(p.id)}</span>}
            <span style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", wordBreak: "break-word" }}>{p.name}</span>
            {!p.constanciaFile?.fileId && p.sinConstancia && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: "#A94E16", background: "rgba(232,118,45,.1)", whiteSpace: "nowrap" }} title={`Marcado por ${p.sinConstanciaPor || "-"}`}>No tiene constancia · retener 1 %</span>}
            {esTop && !p.constanciaFile?.fileId && !p.sinConstancia && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: C_ROJO.color, background: C_ROJO.bg, whiteSpace: "nowrap" }}>Falta constancia</span>}
            {esTop && listoTop(p) && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: C_VERDE.color, background: C_VERDE.bg, whiteSpace: "nowrap" }}>Listo</span>}
            {inc && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: C_AMARILLO.color, background: C_AMARILLO.bg, whiteSpace: "nowrap" }}>Datos incompletos</span>}
            {p.constanciaFile?.fileId && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: C_VERDE.color, background: C_VERDE.bg, whiteSpace: "nowrap" }} title="Tiene subida la constancia de pagos a cuenta">Constancia</span>}
          </div>
          {p.rtn && <div style={{ font: "600 11px/1.3 var(--mono, ui-monospace)", color: "var(--text-3)", marginTop: 3 }}>{ID_FISCAL} {p.rtn}</div>}
          {canManageProviders && !p.constanciaFile?.fileId && <button type="button" onClick={async (ev) => {
              ev.stopPropagation();
              const valor = !p.sinConstancia;
              if (!confirm(valor ? `¿Marcar que ${p.name} NO tiene constancia de pagos a cuenta?\n\nA sus pagos se les retiene el 1 %.` : `¿Quitar la marca de "no tiene constancia" a ${p.name}?`)) return;
              await marcarSinConstancia(p, valor);
            }} onKeyDown={ev => ev.stopPropagation()}
            style={{ marginTop: 6, padding: "4px 11px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 800, border: "1px solid var(--hairline)", background: "var(--surface)", color: p.sinConstancia ? "var(--text-3)" : "#A94E16" }}>
            {p.sinConstancia ? "Quitar la marca" : "No tiene constancia (retener 1 %)"}</button>}
        </div>
        {/* Contacto */}
        <div style={{ minWidth: 0, fontSize: 11.5, color: "var(--text-2)", display: "flex", flexDirection: "column", gap: 2 }}>
          {p.contactName && <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.contactName}</span>}
          {p.phones?.length > 0 && <span style={{ color: "var(--text-3)" }}>{p.phones.join(" · ")}</span>}
          {p.contactEmail && <span style={{ color: "var(--text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.contactEmail}</span>}
          {!p.contactName && !p.phones?.length && !p.contactEmail && <span style={{ color: "var(--text-faint)", fontStyle: "italic" }}>Sin contacto</span>}
        </div>
        {/* Banco */}
        <div style={{ minWidth: 0, fontSize: 11.5, color: "var(--text-2)", display: "flex", flexDirection: "column", gap: 2 }}>
          {cuentas.length > 0
            ? <>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><b>{cuentas[0].bank || "—"}</b>{cuentas[0].type ? ` · ${cuentas[0].type}` : ""}</span>
              {cuentas[0].number && <span style={{ font: "600 11px/1.3 var(--mono, ui-monospace)", color: "var(--text-3)" }}>{cuentas[0].number}</span>}
              {cuentas.length > 1 && <span style={{ fontSize: 10.5, color: "var(--text-3)" }}>+{cuentas.length - 1} cuenta{cuentas.length > 2 ? "s" : ""} más</span>}
            </>
            : <span style={{ color: "var(--text-faint)", fontStyle: "italic" }}>Sin cuenta bancaria</span>}
        </div>
        {/* Compras */}
        <div style={{ textAlign: isMobile ? "left" : "right", whiteSpace: "nowrap" }}>
          <div style={{ font: "800 14px/1.15 var(--display)", color: st.pagado > 0 ? "var(--text)" : "var(--text-faint)" }}>{st.pagado > 0 ? fmtL(st.pagado) : "—"}</div>
          <div style={{ fontSize: 10.5, color: "var(--text-3)", marginTop: 2 }}>{st.n} compra{st.n === 1 ? "" : "s"}</div>
        </div>
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: providers.length, l: "proveedores", on: () => setProvFiltro("") },
          { v: providers.length - nIncompletos, l: "con datos completos", c: C_VERDE.color },
          { v: nIncompletos, l: "datos incompletos", c: nIncompletos ? C_AMARILLO.color : undefined, on: () => setProvFiltro(provFiltro === "incompletos" ? "" : "incompletos") },
          { v: nConstancia, l: "con constancia", on: () => setProvFiltro(provFiltro === "constancia" ? "" : "constancia") },
        ].map((x, i, arr) => (
          <div key={x.l} onClick={x.on} role={x.on ? "button" : undefined} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0, cursor: x.on ? "pointer" : "default" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {pill("Todos", !provFiltro, () => setProvFiltro(""))}
        {top20.length > 0 && pill(`Top ${top20.length} · ${nTopListos} listos`, esTop, () => setProvFiltro(esTop ? "" : "top20"))}
        {pill(`Datos incompletos (${nIncompletos})`, provFiltro === "incompletos", () => setProvFiltro(provFiltro === "incompletos" ? "" : "incompletos"))}
        {pill(`Con constancia (${nConstancia})`, provFiltro === "constancia", () => setProvFiltro(provFiltro === "constancia" ? "" : "constancia"))}
        {nSinConst > 0 && pill(`No tienen constancia (${nSinConst})`, provFiltro === "sinconst", () => setProvFiltro(provFiltro === "sinconst" ? "" : "sinconst"))}
        <input value={provQ} onChange={e => setProvQ(e.target.value)} placeholder={`Buscar por nombre, ${ID_FISCAL}, contacto o banco…`}
          style={{ flex: "1 1 240px", minWidth: 180, marginLeft: isMobile ? 0 : "auto", padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", outline: "none", background: "var(--surface)" }} />
        {(provQ || provFiltro) && <Btn small variant="ghost" onClick={() => { setProvQ(""); setProvFiltro(""); }}>Limpiar</Btn>}
        {canManageProviders && <button onClick={() => setModal({ t: "provider-new" })}
          style={{ padding: "7px 16px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 800, border: "1px solid transparent", background: ORANGE, color: "#fff", whiteSpace: "nowrap" }}>+ Agregar proveedor</button>}
      </div>
      {sorted.length === 0
        ? <div className="gt-vidrio" style={{ padding: "44px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>
            {provQ || provFiltro ? "Ningún proveedor coincide con la búsqueda." : "Aún no hay proveedores. Tocá + Agregar proveedor."}
          </div>
        : esTop
        ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 8 }}>
            <div style={{ fontSize: 12, color: "var(--text-3)", padding: "2px 4px" }}>Los {top20.length} proveedores a los que más se les ha pagado · <b style={{ color: nTopListos === top20.length ? C_VERDE.color : "var(--text)" }}>{nTopListos} de {top20.length}</b> con datos completos y constancia de pagos a cuenta</div>
            {sorted.map(fila)}
          </div>
        : letras.map(g => <div key={g.l} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "6px 4px 0" }}>
              <span style={{ font: "800 17px/1 var(--display)", color: "var(--naranja-tinta)" }}>{g.l}</span>
              <span style={{ fontSize: 11, color: "var(--text-3)" }}>{g.items.length}</span>
            </div>
            {g.items.map(fila)}
          </div>)}
    </div>;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // DASHBOARD GERENCIAL — vista ejecutiva de alto nivel
  // ─────────────────────────────────────────────────────────────────────────
  // Solo admin/gerencia/costos. Enfoque en "que falta pagar, que falta llegar,
  // que falta ficha". KPIs + donut de estados + top 5 proyectos + alertas.
  // ── DASHBOARD (v4, 1-sep-2026) ──
  // TRES tarjetas compactas en vidrio: barras Por proyecto · dona de gasto
  // del mes (en medio) · gasto por mes (tendencia global, últimos 6 meses,
  // click en una barra = ver ese mes). Todo en la paleta naranja/carbón/gris
  // y con carga animada (dashAnim: las barras y la dona crecen de 0 a su
  // valor, smooth y lento, al entrar al Dashboard).
  const renderDashboard = () => {
    const hoy = new Date();
    const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
    const esGlobal = dashMonth === "global";
    const mesSel = esGlobal ? mesActual : (dashMonth || mesActual);
    const mesSelLabel = esGlobal ? "histórico global" : (() => {
      const [y, m] = mesSel.split("-").map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString("es-HN", { month: "long", year: "numeric" });
    })();
    const mesCorto = esGlobal ? "GLOBAL" : mesSelLabel.split(" ")[0].toUpperCase();

    const isPaid = (p) => p.status === "pagado" || p.status === "finalizado";
    // Global = TODO lo pagado (hay compras pagadas viejas SIN paidAt);
    // por mes exige paidAt igual que siempre.
    const enVista = (p) => isPaid(p) && (esGlobal || (!!p.paidAt && String(p.paidAt).slice(0, 7) === mesSel));

    const montoPorPagar = cp.filter(p => p.status === "validado").reduce((s, p) => s + porPagarDe(p), 0);
    const pagadoVista = cp.filter(enVista).reduce((s, p) => s + (Number(p.amount) || 0), 0);

    // ── Dona: gasto por proyecto (paleta naranja/carbón/gris) ──
    const DONUT_COLORS = ["#E8762D", "#2C2A28", "#F2A265", "#8C857D", "#C75F1F", "#C9C3BA", "#6E6862"];
    const gastoProy = {};
    cp.forEach(p => {
      if (!enVista(p)) return;
      const key = p.projectCode || "Sin proyecto";
      gastoProy[key] = (gastoProy[key] || 0) + (Number(p.amount) || 0);
    });
    const gastoSorted = Object.entries(gastoProy).sort((a, b) => b[1] - a[1]);
    const otrosGasto = gastoSorted.slice(6).reduce((s, [, v]) => s + v, 0);
    const donutCats = [
      ...gastoSorted.slice(0, 6).map(([k, v], i) => ({ key: k, label: k, count: v, color: DONUT_COLORS[i % DONUT_COLORS.length] })),
      ...(otrosGasto > 0 ? [{ key: "_otros", label: "Otros", count: otrosGasto, color: "#D8D3CC" }] : []),
    ];
    const donutTotal = donutCats.reduce((s, c) => s + c.count, 0);
    const shortL = (v) => v >= 1e6 ? `${MONEDA} ${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${MONEDA} ${Math.round(v / 1e3)}k` : `${MONEDA} ${Math.round(v)}`;
    const donutR = 58, donutInner = 40;
    const donutCircum = 2 * Math.PI * donutR;
    let accAngle = 0;
    const donutArcs = donutCats.map(c => {
      const frac = donutTotal > 0 ? c.count / donutTotal : 0;
      const dash = frac * donutCircum;
      const seg = { ...c, dash, gap: donutCircum - dash, rotation: accAngle };
      accAngle += frac * 360;
      return seg;
    });

    // ── Por proyecto: pendiente de pago (Lic. Carolina) + pagado en la vista ──
    const proyRows = (() => {
      const acc = {};
      cp.forEach(p => {
        const key = p.projectCode || "_sin_proyecto";
        if (!acc[key]) acc[key] = { porPagar: 0, nPorPagar: 0, pagadoMes: 0, nPagadoMes: 0 };
        if (p.status === "validado") { acc[key].porPagar += porPagarDe(p); acc[key].nPorPagar++; }
        if (enVista(p)) { acc[key].pagadoMes += Number(p.amount) || 0; acc[key].nPagadoMes++; }
      });
      return Object.entries(acc)
        .map(([key, v]) => ({ key, name: allProjects.find(pr => pr.short === key)?.name || key, ...v }))
        .filter(r => r.porPagar > 0 || r.pagadoMes > 0)
        .sort((a, b) => (b.porPagar + b.pagadoMes) - (a.porPagar + a.pagadoMes));
    })();
    const totPorPagarProy = proyRows.reduce((s, r) => s + r.porPagar, 0);
    const totPagadoMesProy = proyRows.reduce((s, r) => s + r.pagadoMes, 0);
    const maxBarra = Math.max(1, ...proyRows.map(r => Math.max(r.pagadoMes, r.porPagar)));

    // ── Gasto por mes (GLOBAL, últimos 6 meses) — la tendencia general ──
    const meses6 = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      meses6.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
    const gastoPorMes = meses6.map(m => ({
      mes: m,
      label: new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString("es-HN", { month: "short" }).replace(".", ""),
      total: cp.filter(p => isPaid(p) && String(p.paidAt || "").slice(0, 7) === m).reduce((s, p) => s + (Number(p.amount) || 0), 0),
    }));
    const maxMes = Math.max(1, ...gastoPorMes.map(g => g.total));
    // El delta compara los dos últimos meses COMPLETOS (el mes en curso a
    // medias contra agosto completo daba "-99%" el día 1 y asustaba de gratis).
    const mesUltimo = gastoPorMes[gastoPorMes.length - 2], mesPenult = gastoPorMes[gastoPorMes.length - 3];
    const deltaMes = (mesUltimo?.total > 0 && mesPenult?.total > 0)
      ? Math.round(((mesUltimo.total - mesPenult.total) / mesPenult.total) * 100) : null;

    // ── UI ──
    const CARBON = "#2C2A28";
    const tituloCard = (txt) => (
      <div className="gt-label" style={{ color: "var(--text-3)", marginBottom: 14 }}>{txt}</div>
    );
    const pill = (txt, activo, onClick, title) => (
      <button key={txt} onClick={onClick} title={title} style={{ padding: "7px 14px", borderRadius: 999, border: activo ? "1px solid transparent" : "1px solid var(--hairline)", background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)", fontSize: 12, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{txt}</button>
    );
    const puntoLeyenda = (color, txt) => (
      <span key={txt} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, color: "var(--text-2)" }}>
        <span style={{ width: 9, height: 9, borderRadius: 3, background: color }} />{txt}
      </span>
    );
    // Barra horizontal que CARGA: nace en 0 y crece a su valor (dashAnim)
    // OJO: función, NO componente (<Barra/> se remontaba en cada render del
    // padre y la transición de width nunca corría — "el de la izquierda no
    // carga como los otros").
    const barra = (valor, color, delay = 0) => (
      <div style={{ flex: 1, height: 7, borderRadius: 5, background: "rgba(44,42,40,.06)", overflow: "hidden" }}>
        <div style={{ width: dashAnim ? `${Math.max(valor > 0 ? 2 : 0, (valor / maxBarra) * 100)}%` : "0%", height: "100%", borderRadius: 5, background: color, transition: `width 1100ms var(--curva) ${delay}ms` }} />
      </div>
    );

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* CELULAR (3-nov-2026): una sola fila — mes · Global · PDF. */}
        {isMobile ? <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input type="month" value={esGlobal ? "" : mesSel} onChange={e => e.target.value && setDashMonth(e.target.value)} aria-label="Mes"
            style={{ flex: 1, minWidth: 0, height: 40, padding: "0 12px", border: "none", borderRadius: 12, background: esGlobal ? "#EDECEA" : "#fff", boxShadow: esGlobal ? "none" : "0 1px 2px rgba(44,42,40,.06)", fontFamily: "inherit", fontWeight: 700, color: esGlobal ? "#8A847D" : "#2C2A28" }} />
          <button type="button" onClick={() => setDashMonth(esGlobal ? "" : "global")} style={{ height: 40, padding: "0 13px", borderRadius: 999, border: "none", background: esGlobal ? "#2C2A28" : "#EDECEA", color: esGlobal ? "#fff" : "#2C2A28", font: "700 13px/1 var(--sans)", cursor: "pointer", whiteSpace: "nowrap" }}>Global</button>
          {!esGlobal && (!esMaq || canSeeCostosMaq) && <button type="button" onClick={() => esMaq ? exportMaquinasEjecutivoPDF(mesSel) : exportComprasEjecutivoPDF(mesSel)} aria-label="Reporte ejecutivo PDF" style={{ height: 40, padding: "0 13px", borderRadius: 999, border: "none", background: "rgba(232,118,45,.14)", color: "#A94E16", font: "800 13px/1 var(--sans)", cursor: "pointer" }}>PDF</button>}
        </div>
        : <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div>
            {!esGlobal && (!esMaq || canSeeCostosMaq) && (
              <button onClick={() => esMaq ? exportMaquinasEjecutivoPDF(mesSel) : exportComprasEjecutivoPDF(mesSel)} title={`Reporte ejecutivo de materiales de ${mesSelLabel} (portada + detalle por proyecto)`}
                style={{ padding: "7px 16px", borderRadius: 999, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--naranja-tinta)", fontSize: 12, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
                Reporte ejecutivo PDF — {mesSelLabel}
              </button>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className="gt-label" style={{ color: "var(--text-3)" }}>Ver</span>
            {pill("Por mes", !esGlobal, () => { if (esGlobal) setDashMonth(""); }, "Las tarjetas muestran el mes elegido")}
            {!esGlobal && (
              <input type="month" value={mesSel} onChange={e => setDashMonth(e.target.value)}
                title="Mes para el pagado, la dona y Por proyecto"
                style={{ padding: "7px 12px", border: "1px solid var(--hairline)", borderRadius: 999, fontSize: 12.5, background: "var(--surface)", fontFamily: "inherit", fontWeight: 700, color: "var(--text)" }} />
            )}
            {pill("Global (todo)", esGlobal, () => setDashMonth("global"), "Histórico completo, sin filtro de mes")}
          </div>
        </div>}

        {/* Las 3 tarjetas: barras · dona · tendencia por mes */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(3, minmax(0,1fr))", gap: 16, alignItems: "stretch" }}>

          {/* 1 — POR PROYECTO (barras). CELULAR: una fila por proyecto con UNA
              barra apilada (carbón pagado + naranja por pagar) y los montos en
              corto — antes eran dos barras y dos renglones por proyecto y la
              tarjeta medía dos pantallas. */}
          {isMobile ? <div className="gt-vidrio" style={{ padding: "14px 16px", minWidth: 0 }}>
            {tituloCard(esGlobal ? "Por proyecto · histórico" : `Por proyecto · ${mesSelLabel}`)}
            <div style={{ display: "flex", gap: 18, marginBottom: 12 }}>
              <div><div style={{ font: "800 19px/1.1 var(--display)", letterSpacing: "-.02em", color: CARBON }}>{fmtL(pagadoVista)}</div><div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 2 }}>{esGlobal ? "pagado" : "pagado en el mes"}</div></div>
              <div><div style={{ font: "800 19px/1.1 var(--display)", letterSpacing: "-.02em", color: "var(--naranja-tinta)" }}>{fmtL(montoPorPagar)}</div><div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 2 }}>por pagar</div></div>
            </div>
            {proyRows.length === 0 && <div style={{ fontSize: 12.5, color: "var(--text-faint)", fontStyle: "italic" }}>Nada por pagar ni pagos en {mesSelLabel}.</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {proyRows.slice(0, 8).map((r, i) => {
                const tot = r.pagadoMes + r.porPagar; const maxTot = Math.max(1, ...proyRows.map(x => x.pagadoMes + x.porPagar));
                return <div key={r.key} style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <span style={{ flex: 1, minWidth: 0, font: "600 12px/1.3 var(--sans)", color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name || r.key}</span>
                    {r.pagadoMes > 0 && <span style={{ fontSize: 11.5, fontWeight: 800, color: CARBON, whiteSpace: "nowrap" }}>{shortL(r.pagadoMes)}</span>}
                    {r.porPagar > 0 && <span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--naranja-tinta)", whiteSpace: "nowrap" }}>{shortL(r.porPagar)}</span>}
                  </div>
                  <div style={{ display: "flex", height: 6, borderRadius: 3, background: "rgba(44,42,40,.06)", overflow: "hidden", marginTop: 4, width: `${Math.max(4, (tot / maxTot) * 100)}%`, transition: "width 1100ms var(--curva)", transitionDelay: `${i * 60}ms` }}>
                    <div style={{ width: tot ? `${(r.pagadoMes / tot) * 100}%` : 0, background: CARBON }} />
                    <div style={{ flex: 1, background: ORANGE }} />
                  </div>
                </div>;
              })}
              {proyRows.length > 8 && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>+ {proyRows.length - 8} proyectos más (el total incluye todo)</div>}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, borderTop: "1px solid var(--hairline)", marginTop: 12, paddingTop: 10 }}>
              <span style={{ display: "flex", gap: 12 }}>{puntoLeyenda(CARBON, "Pagado")}{puntoLeyenda(ORANGE, "Por pagar")}</span>
              <span style={{ display: "flex", gap: 10 }}><span style={{ fontSize: 11.5, fontWeight: 800, color: CARBON }}>{shortL(totPagadoMesProy)}</span><span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--naranja-tinta)" }}>{shortL(totPorPagarProy)}</span></span>
            </div>
          </div>
          : <div className="gt-vidrio" style={{ padding: 20, minWidth: 0, display: "flex", flexDirection: "column" }}>
            {tituloCard(esGlobal ? "Por proyecto — histórico" : `Por proyecto — ${mesSelLabel}`)}
            <div style={{ display: "flex", gap: 22, flexWrap: "wrap", marginBottom: 12 }}>
              <div>
                <div style={{ font: "800 clamp(19px,1.6vw,24px)/1.1 var(--display)", letterSpacing: "-.02em", color: CARBON }}>{fmtL(pagadoVista)}</div>
                <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 3 }}>{esGlobal ? "Pagado total" : "Pagado en el mes"}</div>
              </div>
              <div>
                <div style={{ font: "800 clamp(19px,1.6vw,24px)/1.1 var(--display)", letterSpacing: "-.02em", color: "var(--naranja-tinta)" }}>{fmtL(montoPorPagar)}</div>
                <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 3 }}>Por pagar (Lic. Carolina)</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 14, marginBottom: 10 }}>
              {puntoLeyenda(CARBON, "Pagado")}
              {puntoLeyenda(ORANGE, "Por pagar")}
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
              {proyRows.length === 0 && (
                <div style={{ fontSize: 12.5, color: "var(--text-faint)", fontStyle: "italic", padding: "14px 0" }}>
                  Nada por pagar y ningún pago registrado en {mesSelLabel}.
                </div>
              )}
              {proyRows.slice(0, 7).map((r, i) => (
                <div key={r.key} title={`${r.name} — ${r.nPorPagar} por pagar · ${r.nPagadoMes} pagadas`} style={{ minWidth: 0 }}>
                  <div style={{ font: "600 10px/1.3 var(--mono)", color: "var(--text-2)", marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.key}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      {barra(r.pagadoMes, CARBON, i * 90)}
                      <span style={{ fontSize: 10, fontWeight: 700, color: r.pagadoMes > 0 ? CARBON : "var(--text-faint)", width: 84, textAlign: "right", whiteSpace: "nowrap", flexShrink: 0 }}>{r.pagadoMes > 0 ? fmtL(r.pagadoMes) : "—"}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      {barra(r.porPagar, ORANGE, i * 90 + 45)}
                      <span style={{ fontSize: 10, fontWeight: 700, color: r.porPagar > 0 ? "var(--naranja-tinta)" : "var(--text-faint)", width: 84, textAlign: "right", whiteSpace: "nowrap", flexShrink: 0 }}>{r.porPagar > 0 ? fmtL(r.porPagar) : "—"}</span>
                    </div>
                  </div>
                </div>
              ))}
              {proyRows.length > 7 && (
                <div style={{ fontSize: 10, color: "var(--text-faint)" }}>+ {proyRows.length - 7} proyecto{proyRows.length - 7 !== 1 ? "s" : ""} más (el total incluye todo)</div>
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, borderTop: "1px solid var(--hairline)", marginTop: 12, paddingTop: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-2)" }}>TOTAL</span>
              <span style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: CARBON }}>{fmtL(totPagadoMesProy)}</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: "var(--naranja-tinta)" }}>{fmtL(totPorPagarProy)}</span>
              </span>
            </div>
          </div>}

          {/* CELULAR (3-nov-2026, Gerson: "los dashboards se ven abultados;
              dejemos UN solo resumen"): la dona y las barras por mes solo en
              la computadora. En el celular queda la tarjeta "Por proyecto". */}
          {!isMobile && <>
          {/* 2 — GASTO POR PROYECTO (dona, en medio) */}
          <div className="gt-vidrio" style={{ padding: 20, minWidth: 0, display: "flex", flexDirection: "column" }}>
            {tituloCard(esGlobal ? "Gasto global por proyecto" : `Gasto del mes por proyecto — ${mesSelLabel}`)}
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
              <svg viewBox="0 0 160 160" style={{ width: isMobile ? 150 : "min(62%, 210px)", height: "auto", flexShrink: 0 }}>
                <g transform="translate(80,80)">
                  <circle r={donutR} fill="none" stroke="rgba(44,42,40,.06)" strokeWidth={donutR - donutInner} />
                  {donutTotal > 0 && donutArcs.map(seg => (
                    <circle
                      key={seg.key}
                      r={donutR}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={donutR - donutInner}
                      strokeDasharray={dashAnim ? `${seg.dash} ${seg.gap}` : `0 ${donutCircum}`}
                      transform={`rotate(${-90 + seg.rotation})`}
                      style={{ transition: "stroke-dasharray 1300ms var(--curva)" }}
                    />
                  ))}
                  <text textAnchor="middle" y="-3" style={{ fontSize: 14, fontWeight: 800, fill: "var(--text)" }}>{shortL(donutTotal)}</text>
                  <text textAnchor="middle" y="13" style={{ fontSize: 7.5, fill: "var(--text-3)", letterSpacing: 0.5 }}>PAGADO {mesCorto}</text>
                </g>
              </svg>
              <div style={{ display: "flex", flexDirection: "column", gap: 7, width: "100%", minWidth: 0 }}>
                {donutCats.length === 0 && (
                  <div style={{ fontSize: 12.5, color: "var(--text-faint)", fontStyle: "italic", textAlign: "center" }}>Sin pagos registrados en {mesSelLabel}.</div>
                )}
                {donutCats.map(c => {
                  const pct = donutTotal > 0 ? Math.round((c.count / donutTotal) * 100) : 0;
                  return (
                    <div key={c.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                      <div style={{ width: 10, height: 10, borderRadius: 3, background: c.color, flexShrink: 0 }} />
                      <div style={{ flex: 1, color: "var(--text)", font: "600 10.5px/1.3 var(--mono)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.label}</div>
                      <div style={{ fontWeight: 700, color: "var(--text)", fontSize: 11, whiteSpace: "nowrap" }}>{fmtL(c.count)}</div>
                      <div style={{ color: "var(--text-3)", fontWeight: 800, fontSize: 11, width: 34, textAlign: "right" }}>{pct}%</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3 — GASTO POR MES (tendencia global; click en una barra = ver ese mes) */}
          <div className="gt-vidrio" style={{ padding: 20, minWidth: 0, display: "flex", flexDirection: "column" }}>
            {tituloCard("Gasto por mes — últimos 6 meses")}
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
              <div style={{ font: "800 clamp(19px,1.6vw,24px)/1.1 var(--display)", letterSpacing: "-.02em", color: CARBON }}>{fmtL(gastoPorMes.reduce((s, g) => s + g.total, 0))}</div>
              {deltaMes != null && (
                <span title={`${mesUltimo.label}: ${fmtL(mesUltimo.total)} · ${mesPenult.label}: ${fmtL(mesPenult.total)}`}
                  style={{ fontSize: 11, fontWeight: 800, color: deltaMes > 0 ? "var(--naranja-tinta)" : "var(--text-3)" }}>
                  {mesUltimo.label} vs {mesPenult.label}: {deltaMes > 0 ? "+" : ""}{deltaMes}%
                </span>
              )}
            </div>
            <div className="gt-label" style={{ color: "var(--text-3)", marginBottom: 16 }}>Total del semestre (global)</div>
            <div style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: isMobile ? 8 : 12, minHeight: isMobile ? 120 : 170, paddingBottom: 4 }}>
              {gastoPorMes.map((g, i) => {
                const activo = !esGlobal && g.mes === mesSel;
                const hPct = Math.max(g.total > 0 ? 4 : 1.5, (g.total / maxMes) * 100);
                return (
                  <div key={g.mes} onClick={() => setDashMonth(g.mes)} title={`${g.label}: ${fmtL(g.total)} — click para ver este mes`}
                    style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, cursor: "pointer", height: "100%" }}>
                    <div style={{ fontSize: 9, fontWeight: 800, color: activo ? "var(--naranja-tinta)" : "var(--text-3)", whiteSpace: "nowrap", minHeight: 11 }}>{g.total > 0 ? shortL(g.total) : ""}</div>
                    {/* Wrapper de altura idéntica en las 6 columnas: la barra
                        mide % de ESTO (si midiera la columna, los labels se
                        comían el espacio y los meses altos salían iguales). */}
                    <div style={{ flex: 1, width: "100%", maxWidth: 40, display: "flex", alignItems: "flex-end", minWidth: 0 }}>
                      <div style={{ width: "100%", height: dashAnim ? `${hPct}%` : "1.5%", borderRadius: "7px 7px 3px 3px", background: activo ? ORANGE : (g.total > 0 ? "#C9C3BA" : "rgba(44,42,40,.08)"), transition: `height 1100ms var(--curva) ${i * 110}ms, background var(--mov-rapido)` }} />
                    </div>
                    <div style={{ font: "700 9.5px/1 var(--mono)", color: activo ? "var(--naranja-tinta)" : "var(--text-3)", textTransform: "uppercase", letterSpacing: 0.5 }}>{g.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
          </>}
        </div>
        {/* GeoMachinery: GASTO POR MÁQUINA del mes (para el reporte mensual
            de costos de Gerson — portado del viejo módulo el 28-sep-2026).
            Por fecha de PAGO; lo que no tiene máquina va en "Sin máquina". */}
        {esMaq && (() => {
          const acc = {};
          cp.forEach(x => {
            if (!isPaid(x) || (!esGlobal && String(x.paidAt || "").slice(0, 7) !== mesSel)) return;
            const k = x.machineId || "__sin__";
            if (!acc[k]) acc[k] = { monto: 0, n: 0, proys: {} };
            acc[k].monto += Number(x.amount) || 0; acc[k].n++;
            const pk = x.projectCode || "—";
            acc[k].proys[pk] = (acc[k].proys[pk] || 0) + (Number(x.amount) || 0);
          });
          const gastoMaq = Object.entries(acc).map(([k, v]) => ({ key: k, nombre: k === "__sin__" ? "Sin máquina asignada" : (machines.find(m => m.id === k)?.nombre || "Máquina eliminada"), ...v })).sort((a, b) => b.monto - a.monto);
          const tot = gastoMaq.reduce((sm, r) => sm + r.monto, 0);
          const maxG = Math.max(1, ...gastoMaq.map(r => r.monto));
          const excel = async () => {
            try {
              const periodo = esGlobal ? "global" : mesSel;
              const wb = await libroExcel();
              hojaExcel(wb, {
                nombre: "Gasto por máquina", titulo: "Gasto por máquina", subtitulo: `GeoMachinery · ${mesSelLabel}`,
                columnas: [
                  { t: "Mes", key: "mes", ancho: 10, formato: "texto" },
                  { t: "Máquina", key: "maquina", ancho: 32, formato: "texto" },
                  { t: "Solicitudes", key: "n", ancho: 12, formato: "num" },
                  { t: "Gasto (L)", key: "monto", ancho: 18, formato: "lps" },
                  { t: "Proyectos", key: "proys", ancho: 60, formato: "texto" },
                ],
                filas: gastoMaq.map(r => ({ mes: periodo, maquina: r.nombre, n: r.n, monto: Math.round(r.monto * 100) / 100, proys: Object.entries(r.proys).map(([pk, v]) => `${pk}: L ${v.toFixed(2)}`).join(" | ") })),
                total: { maquina: "TOTAL", n: gastoMaq.reduce((sm, r) => sm + r.n, 0), monto: Math.round(tot * 100) / 100 },
              });
              await descargarExcel(wb, `gasto-maquinas-${periodo}.xlsx`);
            } catch (err) { if (!err?.isStaleChunk) alert("No se pudo generar el Excel: " + (err?.message || err)); }
          };
          return <div className="gt-vidrio" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div className="gt-label" style={{ color: "var(--text-2)" }}>Gasto por máquina — {mesSelLabel}</div>
              {(canSeeCostosMaq || isVisorCompras) && gastoMaq.length > 0 && <button onClick={excel}
                style={{ padding: "5px 12px", borderRadius: 999, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-2)", fontSize: 11.5, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>Excel</button>}
            </div>
            {gastoMaq.length === 0
              ? <div style={{ fontSize: 12.5, color: "var(--text-3)", fontStyle: "italic", padding: "10px 2px" }}>Ningún pago de repuestos o mantenimiento en {mesSelLabel}.</div>
              : <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))", gap: "10px 28px" }}>
                {gastoMaq.map((r, i) => <div key={r.key} style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: r.key === "__sin__" ? C_AMARILLO.color : "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.nombre} <span style={{ color: "var(--text-3)", fontWeight: 500 }}>({r.n})</span></span>
                    <span style={{ font: "800 12.5px/1 var(--display)", color: "var(--text)", whiteSpace: "nowrap" }}>{fmtL(r.monto)}</span>
                  </div>
                  <div style={{ display: "flex", marginTop: 5 }}>{barra(r.monto * (maxBarra / maxG), r.key === "__sin__" ? "#E4B94A" : CHARCOAL, i * 60)}</div>
                  <div style={{ fontSize: 10.5, color: "var(--text-3)", marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{Object.entries(r.proys).map(([pk, v]) => `${pk}: ${fmtL(v)}`).join(" · ")}</div>
                </div>)}
              </div>}
            {gastoMaq.length > 0 && <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--hairline)", paddingTop: 10, fontSize: 12.5, fontWeight: 800 }}>
              <span className="gt-label" style={{ color: "var(--text-3)" }}>Total</span><span>{fmtL(tot)}</span>
            </div>}
            {gastoMaq.some(r => r.key === "__sin__") && <div style={{ fontSize: 11.5, color: C_AMARILLO.color, background: C_AMARILLO.bg, borderRadius: 10, padding: "7px 11px" }}>Hay pagos sin máquina vinculada — asignales la máquina en la solicitud para que el reporte quede completo.</div>}
          </div>;
        })()}
      </div>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────
  // COMMAND CENTER — Resumen end-to-end por proyecto
  // ─────────────────────────────────────────────────────────────────────────
  // Vista para admin/gerencia/costos. Cada compra muestra TODO su lifecycle
  // (validacion → pago → coordinacion Ana → logistica → ficha Jorge → cerrado)
  // con la PROXIMA ACCION PENDIENTE destacada. Asi el coordinador ve de un
  // vistazo donde esta cada cosa sin saltar entre modulos.
  const computeLifecycle = (p) => {
    const desp = despachos.find(d => d.sourcePurchaseId === p.id);
    const isPaid = p.status === "pagado" || p.status === "finalizado";
    const hasReceipt = !!p.receiptFile;
    const hasDesp = !!desp;
    const hasVehicle = !!desp?.vehicleId;
    const enRuta = desp?.estado === "en_ruta";
    const entregado = desp?.estado === "entregado" || p.deliveryStatus === "ficha_adjunta" || p.deliveryStatus === "cerrado";
    const fichaUploaded = !!p.delivery?.fichaFile;
    // Salidas alternativas del kanban de Ana (ago 2026). Se usa el FLAG
    // persistido para no confundir cierres viejos (que si pasaron por
    // logistica) con los cierres nuevos de servicios/rentas.
    // El flag persistido sobrevive a la subida de la ficha: asi la barra de
    // fases sigue contando "la trajo el proveedor" y no deja "Coordinada Ana"
    // y "Logistica" apagados para siempre.
    const entregaDirecta = p.deliveryStatus === "entrega_proveedor" || !!p.delivery?.entregaDirecta;
    const esperandoProveedor = p.deliveryStatus === "entrega_proveedor";
    const cerradaSinFicha = p.deliveryStatus === "cerrado" && !fichaUploaded && !!p.delivery?.cerradaSinFicha;
    // Desde el POV del coordinador (admin/gerencia/costos), una compra esta
    // "lista" cuando Jorge subio la ficha — de ahi en adelante Ana cierra con
    // contabilidad y NO necesitamos visibilidad. Si conta tiene problema, avisa.
    const lista = fichaUploaded || p.deliveryStatus === "cerrado";

    // Estado y "siguiente accion" en lenguaje claro
    let nextAction = "";
    let nextOwner = "";
    if (p.status === "borrador") { nextAction = "Aprobar para enviar a Tesoreria"; nextOwner = "Operaciones"; }
    else if (p.status === "validado") { nextAction = "Registrar pago"; nextOwner = "Lic. Carolina"; }
    else if (isPaid && !hasReceipt) { nextAction = "Subir comprobante"; nextOwner = "Lic. Carolina"; }
    else if (cerradaSinFicha) { nextAction = `🔒 Cerrada sin ficha${p.delivery?.closingNotes ? ` — ${p.delivery.closingNotes}` : ""}`; nextOwner = ""; }
    else if (esperandoProveedor && !fichaUploaded) {
      const llega = p.delivery?.arrivalAt ? new Date(p.delivery.arrivalAt) : null;
      nextAction = `🏪 La entrega el proveedor${llega ? ` — llega ${llega.toLocaleDateString("es-HN", { day: "2-digit", month: "short" })} ${llega.toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit" })}` : ""}`;
      nextOwner = "Proveedor";
    }
    else if (isPaid && hasReceipt && !hasDesp) { nextAction = "Coordinar con proveedor + enviar a logistica"; nextOwner = esMaq ? "Fernando Diaz" : "Ana Vasquez"; }
    else if (hasDesp && !hasVehicle && desp?.estado === "pendiente") { nextAction = "Asignar vehiculo + motorista"; nextOwner = "Oscar Paz"; }
    else if (hasVehicle && !enRuta && !entregado) { nextAction = "Salir en ruta"; nextOwner = "Oscar Paz"; }
    else if (enRuta) { nextAction = "Entregar en proyecto"; nextOwner = "Motorista"; }
    else if (entregado && !fichaUploaded) { nextAction = "Entregado — pendiente subir ficha de recibido firmada"; nextOwner = "Jorge Castellanos"; }
    else if (fichaUploaded) { nextAction = "✓ Lista — pasar a contabilidad"; nextOwner = ""; }

    return {
      desp, isPaid, hasReceipt, hasDesp, hasVehicle, enRuta, entregado, fichaUploaded, lista,
      entregaDirecta, esperandoProveedor, cerradaSinFicha,
      nextAction, nextOwner,
    };
  };

  // ── Pestaña COSTOS — vista ejecutiva de costos por proyecto ──
  // ─────────────────────────────────────────────────────────────────────────
  // REPORTE EJECUTIVO MENSUAL DE MATERIALES (19-ago-2026, pedido de Gerson)
  // Espejo del "Costo de Mano de Obra" de GeoTeam: portada con KPIs + dona
  // por proyecto + mezcla por empresa, y detalle por proyecto con CADA compra
  // (incluido su detalle de materiales según cotización). AMBAS empresas.
  // Mes por fecha de PAGO (paidAt) — mismo criterio que el Dashboard.
  // ─────────────────────────────────────────────────────────────────────────
  const exportComprasEjecutivoPDF = (mesEjec) => {
    if (!mesEjec) return alert("Elegí el mes del reporte.");
    const [yy, mmn] = mesEjec.split("-").map(Number);
    const mesNombreRaw = new Date(yy, mmn - 1, 1).toLocaleDateString("es-HN", { month: "long", year: "numeric" });
    const mesTitulo = mesNombreRaw.charAt(0).toUpperCase() + mesNombreRaw.slice(1);
    const fL = (n) => MONEDA + " " + Number(n || 0).toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const TAG = { geotecnica: "GEO", subterra: "SUB" };
    const delMes = purchases.filter(x => (x.status === "pagado" || x.status === "finalizado") && String(x.paidAt || "").slice(0, 7) === mesEjec);
    if (!delMes.length) return alert(`No hay compras pagadas en ${mesTitulo}.`);
    const proy = {};
    const porEmp = { geotecnica: { total: 0, n: 0 }, subterra: { total: 0, n: 0 } };
    delMes.forEach(x => {
      const k = x.projectCode || "SIN PROYECTO";
      if (!proy[k]) proy[k] = { short: k, name: getProject(x.projectCode)?.name || "", total: 0, n: 0, porCo: { geotecnica: 0, subterra: 0 }, items: [] };
      const amt = Number(x.amount) || 0;
      proy[k].total += amt; proy[k].n++;
      const co2 = x.company === "subterra" ? "subterra" : "geotecnica";
      proy[k].porCo[co2] += amt;
      if (porEmp[co2]) { porEmp[co2].total += amt; porEmp[co2].n++; }
      proy[k].items.push(x);
    });
    const rowsG = Object.values(proy).map(r => ({ ...r, items: r.items.sort((a, b) => String(a.paidAt || "").localeCompare(String(b.paidAt || ""))) })).sort((a, b) => b.total - a.total);
    const totalG = rowsG.reduce((sm, r) => sm + r.total, 0);
    // Estilo único de reportes (26-oct-2026): src/reporte-estilo.js
    const top = rowsG.slice(0, 7), otros = rowsG.slice(7);
    const pcP = pastelesDe(rowsG.map(r => r.short));
    const segs = [
      ...top.map((r) => ({ label: r.short, valor: r.total, valorTxt: fL(r.total), color: pcP[r.short].base })),
      ...(otros.length ? [{ label: `Otros (${otros.length})`, valor: otros.reduce((sm, r) => sm + r.total, 0), valorTxt: fL(otros.reduce((sm, r) => sm + r.total, 0)), color: "#DDDBD7" }] : []),
    ];
    const empresasConGasto = ["geotecnica", "subterra"].filter(c2 => porEmp[c2].total > 0);
    const COLOR_EMP = { geotecnica: RP.carbon, subterra: RP.naranja };
    const maxEmp = Math.max(...empresasConGasto.map(c2 => porEmp[c2].total), 1);
    const barrasEmp = empresasConGasto.map(c2 => `<div style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;font-size:10.5px;margin-bottom:5px"><b>${esc(COMPANIES[c2].name)}</b><span class="mono">${fL(porEmp[c2].total)}</span></div>
        ${rBarra([{ valor: porEmp[c2].total, color: COLOR_EMP[c2] }], maxEmp)}
        <div class="rp-nota">${porEmp[c2].n} compra${porEmp[c2].n !== 1 ? "s" : ""} · ${totalG > 0 ? ((porEmp[c2].total / totalG) * 100).toFixed(1) : "0"} % del grupo</div>
      </div>`).join("");
    const chipCo = (c2) => rChip(TAG[c2] || "?", c2 === "subterra" ? "naranja" : "");
    const fechaPago = (x) => x.paidAt ? new Date(x.paidAt).toLocaleDateString("es-HN", { day: "2-digit", month: "short", timeZone: "UTC" }) : "—";
    const detalleDe = (x) => esc(x.description || "—") + (x.detalleMateriales && String(x.detalleMateriales).trim() !== String(x.description || "").trim() ? `<div class="rp-nota" style="white-space:pre-wrap">${esc(x.detalleMateriales)}</div>` : "");
    const bloques = rowsG.map(r => rSeccionProyecto(pcP[r.short], `${r.short}${r.name ? " · " + r.name : ""}`,
      rTabla({
        columnas: [{ t: "Proveedor", ancho: "26%" }, { t: "Qué se compró" }, { t: "Pagada", num: true, ancho: "70px" }, { t: "Monto", num: true, ancho: "110px" }],
        filas: r.items.map(x => [`${chipCo(x.company === "subterra" ? "subterra" : "geotecnica")} <b>${esc(x.provider || "—")}</b>`, detalleDe(x), `<span class="suave">${fechaPago(x)}</span>`, fL(x.amount)]),
        total: [`${r.n} compra${r.n !== 1 ? "s" : ""}`, [r.porCo.geotecnica > 0 ? `GEO ${fL(r.porCo.geotecnica)}` : "", r.porCo.subterra > 0 ? `SUB ${fL(r.porCo.subterra)}` : ""].filter(Boolean).join(" · "), "", fL(r.total)],
      }), `<span class="mono">${fL(r.total)}</span>`)).join("");
    const cuerpo = rKpis([
      { label: "Gasto total del grupo", valor: fL(totalG), sub: `${delMes.length} compras · ${rowsG.length} proyectos` },
      ...empresasConGasto.map(c2 => ({ label: COMPANIES[c2].name, valor: fL(porEmp[c2].total), sub: `${porEmp[c2].n} compras` })),
      { label: "Ticket promedio", valor: fL(delMes.length ? totalG / delMes.length : 0), sub: "por compra pagada" },
    ])
      + `<div class="rp-grid2"><div class="rp-caja">${rSeccion("Por proyecto", rDona(segs, { tam: 150, centro: String(rowsG.length), centroSub: "proyectos" }))}</div><div class="rp-caja">${rSeccion("Por empresa", barrasEmp)}</div></div>`
      + `<div class="rp-salto"></div>` + bloques
      + rTabla({ columnas: [{ t: "" }, { t: "", num: true }], filas: [], total: [`Gasto total en materiales · ${mesTitulo}`, fL(totalG)] })
      + `<div class="rp-nota" style="margin-top:14px">Compras pagadas (pagado o finalizado) con fecha de pago en ${esc(mesTitulo)}, de ambas empresas, por el monto de la solicitud aprobada. No incluye repuestos de maquinaria (ver GeoMachinery). Preparado por ${esc(userName || "Operaciones")}.</div>`;
    descargarReporteDirecto(reporteHTML({ titulo: "Costo de materiales", subtitulo: `Reporte ejecutivo mensual · ${mesTitulo}`, cuerpo }));
  };

  const renderCostos = () => {
    const cardStyle = {
      background: "#fff",
      border: `1px solid ${BORDER}`,
      borderRadius: 12,
      padding: 16,
      boxShadow: "0 1px 3px rgba(15,23,42,0.05)",
    };
    const costByProj = {};
    cp.forEach(p => {
      const key = p.projectCode || "_sin_proyecto";
      if (!costByProj[key]) costByProj[key] = { solicitudes: 0, pagado: 0, porPagar: 0 };
      costByProj[key].solicitudes++;
      const amt = Number(p.amount) || 0;
      if (p.status === "pagado" || p.status === "finalizado") costByProj[key].pagado += amt;
      else costByProj[key].porPagar += amt;
    });
    const costRows = Object.entries(costByProj)
      .map(([key, v]) => {
        const proj = allProjects.find(pr => pr.short === key);
        const total = v.pagado + v.porPagar;
        return { key, name: proj?.name || key, ...v, total, pctPagado: total > 0 ? Math.round((v.pagado / total) * 100) : 0 };
      })
      .sort((a, b) => b.total - a.total);
    const totalMat = costRows.reduce((s, r) => s + r.total, 0);
    const totalPagado = costRows.reduce((s, r) => s + r.pagado, 0);
    const totalPorPagar = costRows.reduce((s, r) => s + r.porPagar, 0);
    const pctPagadoGlobal = totalMat > 0 ? Math.round((totalPagado / totalMat) * 100) : 0;
    const pctPorPagarGlobal = totalMat > 0 ? 100 - pctPagadoGlobal : 0;
    const barColor = (pct) => pct >= 90 ? "#059669" : pct >= 50 ? "#D97706" : "#DC2626";

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {/* HEADER */}
        <div style={{
          background: "linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 100%)",
          border: `1px solid ${BORDER}`, borderRadius: 12, padding: "14px 18px",
          display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8,
        }}>
          <div>
            <div style={{ fontSize: isMobile ? 16 : 20, fontWeight: 800, color: CHARCOAL, letterSpacing: -0.3 }}>
              💵 Costos por Proyecto
            </div>
            <div style={{ fontSize: 12, color: STONE, marginTop: 4 }}>Desglose de pagos y saldos pendientes por proyecto</div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <label style={{ fontSize: 10, fontWeight: 700, color: STONE, textTransform: "uppercase", letterSpacing: 0.5 }}>Mes del reporte</label>
              <input type="month" value={costosMesEjec} onChange={e => e.target.value && setCostosMesEjec(e.target.value)} style={{ padding: "8px 12px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13, background: "#fff", fontFamily: "inherit" }} />
            </div>
            <Btn onClick={() => exportComprasEjecutivoPDF(costosMesEjec)}>🏢 Reporte ejecutivo PDF</Btn>
          </div>
        </div>

        {/* KPI CARDS */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, minmax(0,1fr))", gap: 12 }}>
          <div style={{ ...cardStyle, background: "#F0FDF4", border: "1px solid #BBF7D0", textAlign: "center", padding: 18 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>💵 Costo total materiales</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#1E293B" }}>{fmtL(totalMat)}</div>
          </div>
          <div style={{ ...cardStyle, background: "#F0FDF4", border: "1px solid #BBF7D0", textAlign: "center", padding: 18 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>✅ Ya pagado</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#059669" }}>{fmtL(totalPagado)}</div>
            <div style={{ fontSize: 12, color: "#64748B", marginTop: 4 }}>{pctPagadoGlobal}% del total</div>
          </div>
          <div style={{ ...cardStyle, background: "#FAF5EE", border: "1px solid #E6D8C6", textAlign: "center", padding: 18 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>⏳ Por pagar</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#D97706" }}>{fmtL(totalPorPagar)}</div>
            <div style={{ fontSize: 12, color: "#64748B", marginTop: 4 }}>{pctPorPagarGlobal}% del total</div>
          </div>
        </div>

        {/* TABLA DESGLOSE */}
        <div style={cardStyle}>
          <div style={{ fontSize: 13, fontWeight: 800, color: CHARCOAL, marginBottom: 14, letterSpacing: -0.2 }}>
            Desglose por proyecto
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #E2E8F0" }}>
                  {["Proyecto", "Solic.", "Pagado", "Por pagar", "Total", "% Pagado"].map(h => (
                    <th key={h} style={{ textAlign: h === "Proyecto" ? "left" : "right", padding: "10px 8px", fontSize: 10, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: 0.4 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {costRows.map(r => (
                  <tr key={r.key} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={{ padding: "10px 8px" }}>
                      <div style={{ fontWeight: 700, color: CHARCOAL, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11 }}>{r.key}</div>
                      {r.name !== r.key && <div style={{ fontSize: 10, color: STONE, marginTop: 2 }}>{r.name}</div>}
                    </td>
                    <td style={{ padding: "10px 8px", textAlign: "right", color: "#64748B" }}>{r.solicitudes}</td>
                    <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#059669" }}>{fmtL(r.pagado)}</td>
                    <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#D97706" }}>{fmtL(r.porPagar)}</td>
                    <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: CHARCOAL }}>{fmtL(r.total)}</td>
                    <td style={{ padding: "10px 8px", textAlign: "right", width: 130 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
                        <div style={{ width: 60, height: 8, borderRadius: 4, background: "#F1F5F9", overflow: "hidden" }}>
                          <div style={{ width: `${r.pctPagado}%`, height: "100%", background: barColor(r.pctPagado), transition: "width .3s" }} />
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 700, color: barColor(r.pctPagado), minWidth: 34, textAlign: "right" }}>{r.pctPagado}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid #CBD5E1" }}>
                  <td style={{ padding: "10px 8px", fontWeight: 800, color: CHARCOAL, fontSize: 12 }}>TOTAL</td>
                  <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: CHARCOAL }}>{costRows.reduce((s, r) => s + r.solicitudes, 0)}</td>
                  <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#059669" }}>{fmtL(totalPagado)}</td>
                  <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#D97706" }}>{fmtL(totalPorPagar)}</td>
                  <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: CHARCOAL }}>{fmtL(totalMat)}</td>
                  <td style={{ padding: "10px 8px", textAlign: "right" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
                      <div style={{ width: 60, height: 8, borderRadius: 4, background: "#F1F5F9", overflow: "hidden" }}>
                        <div style={{ width: `${pctPagadoGlobal}%`, height: "100%", background: barColor(pctPagadoGlobal), transition: "width .3s" }} />
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 800, color: barColor(pctPagadoGlobal), minWidth: 34, textAlign: "right" }}>{pctPagadoGlobal}%</span>
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderLifecycleBar = (p, lc) => {
    // Compras que NO pasan por logistica (las trae el proveedor, o son
    // servicios/rentas cerrados sin ficha): la barra se acorta en vez de
    // dejar hitos apagados para siempre.
    const cerradaOk = p.deliveryStatus === "cerrado";
    const phases = [
      { key: "solicitud",  emoji: "📝", label: "Solicitud",      done: true },
      { key: "validado",   emoji: "✅", label: "Validada",       done: ["validado","pagado","finalizado"].includes(p.status) },
      { key: "pagado",     emoji: "💰", label: "Pagada",         done: lc.isPaid },
      { key: "compr",      emoji: "🧾", label: "Comprobante",    done: lc.hasReceipt },
      ...(lc.entregaDirecta || lc.cerradaSinFicha ? [
        { key: "coord",    emoji: "📞", label: "Coordinada Ana", done: true },
        ...(lc.entregaDirecta ? [{ key: "provee", emoji: "🏪", label: "Trae proveedor", done: true }] : []),
        { key: "entreg",   emoji: "📦", label: "Entregada",      done: lc.entregado || cerradaOk },
        ...(lc.cerradaSinFicha
          ? [{ key: "cierre", emoji: "🔒", label: "Cerrada sin ficha", done: true }]
          : [{ key: "ficha", emoji: "📋", label: "Ficha firmada", done: lc.fichaUploaded }]),
      ] : [
        { key: "coord",    emoji: "📞", label: "Coordinada Ana", done: lc.hasDesp },
        { key: "logistica",emoji: "🚛", label: "Logistica",      done: lc.hasVehicle },
        { key: "entreg",   emoji: "📦", label: "Entregada",      done: lc.entregado },
        { key: "ficha",    emoji: "📋", label: "Ficha firmada",  done: lc.fichaUploaded },
      ]),
    ];
    // El "current" es la primera fase NO done
    const currentIdx = phases.findIndex(ph => !ph.done);
    return (
      <div style={{ display: "flex", gap: 3, alignItems: "center", flexWrap: "nowrap" }}>
        {phases.map((ph, i) => {
          const isCurrent = i === currentIdx;
          const bg = ph.done ? "#059669" : isCurrent ? "#F59E0B" : "#E2E8F0";
          const color = ph.done || isCurrent ? "#fff" : "#94A3B8";
          return (
            <div key={ph.key} title={`${ph.label}${ph.done ? " ✓" : isCurrent ? " (siguiente)" : " (pendiente)"}`} style={{
              background: bg, color, fontSize: 11, fontWeight: 700,
              width: 24, height: 24, borderRadius: 4,
              display: "flex", alignItems: "center", justifyContent: "center",
              border: isCurrent ? "2px solid #D97706" : "none",
              transition: "all .15s",
            }}>{ph.emoji}</div>
          );
        })}
      </div>
    );
  };

  // ═══════════════════════════════════════════════════════════════════════
  // SUPPLY CHAIN (24-ago-2026) — reemplaza el viejo "Resumen".
  // Para qué sirve: ver en 5 segundos DÓNDE está parada cada compra, DESDE
  // CUÁNDO, y DE QUIÉN es la pelota. El eje del tiempo es la FECHA DE PAGO
  // (paidAt): es el momento desde el que Gerson tiene que estar encima.
  //
  // Una compra vive en UNA sola etapa. El orden de las reglas define la
  // prioridad (la primera que calza gana):
  //   esperando_pago → por_coordinar → en_logistica → con_proveedor
  //   → falta_ficha → por_cerrar → cerrada
  // ═══════════════════════════════════════════════════════════════════════
  // Semáforo del sistema (3-sep): gris = esperando pago · naranja = acción de
  // Compras · azul = en camino · amarillo = falta un documento · verde = cerrada.
  // `bar` es el color sólido de las barritas segmentadas de las ventanitas.
  const ETAPAS = [
    { k: "esperando_pago", label: "Esperando pago",      ...C_GRIS,     bar: "#B9B3AA", quien: "Lic. Carolina" },
    { k: "por_coordinar",  label: "Por coordinar",       color: "#C75F1F", bg: "rgba(232,118,45,.14)", bar: "#E8762D", quien: "Ana / Compras" },
    { k: "en_logistica",   label: "En logística",        ...C_AZUL,     bar: "#4A86D8", quien: "Logística" },
    { k: "con_proveedor",  label: "Con el proveedor",    ...C_AZUL,     bar: "#8FB4E8", quien: "Ana / Compras" },
    { k: "falta_ficha",    label: "Falta ficha firmada", ...C_AMARILLO, bar: "#E4B94A", quien: "Logística" },
    { k: "por_cerrar",     label: "Por cerrar con conta", ...C_AMARILLO, bar: "#7A5230", quien: "Responsable de cierre" },
    { k: "cerrada",        label: "Cerrada",             ...C_VERDE_2,  bar: "#3E9E6B", quien: "—" },
  ];
  const ETAPA = Object.fromEntries(ETAPAS.map(e => [e.k, e]));

  // ═══════════════════════════════════════════════════════════════════════════
  // SUPPLY CHAIN — v3 (18-sep-2026, pedido de Gerson)
  // ═══════════════════════════════════════════════════════════════════════════
  // La v2 (ventanitas por proyecto + ranking + tabla + 6 filtros) le resultó
  // un desorden: "no dan ganas de ver eso". Lo que él realmente quiere es
  // simple: **el día que la Lic. Carolina paga algo, que le aparezca ahí, bien
  // ordenadito, con su proyecto y en qué etapa del proceso va.**
  //
  // Entonces: lista de compras PAGADAS agrupada POR DÍA DE PAGO (lo más
  // reciente arriba), en tarjetas de vidrio como Prioridades. Filtro de tiempo
  // por SEMANA DE LUNES A DOMINGO (lo que pidió), chips por etapa, buscador.
  // Click en una tarjeta = abre esa solicitud.
  //
  // Se CONSERVA `etapaDe` tal cual (la clasificación auditada contra la data
  // real en ago-2026): esperando_pago → cerrada → por_cerrar → falta_ficha →
  // en_logistica → con_proveedor → por_coordinar. Lo que se retiró es solo la
  // presentación: ventanitas por proyecto, ranking "a quién apurar", tabla y
  // los filtros de rango libre / responsable / orden por atraso.
  const renderSupplyChain = () => {
    // Días entre dos FECHAS (sin horas): paidAt se guarda como medianoche UTC y
    // `new Date()` es hora local, así que comparar timestamps daba un día de
    // más de las 18:00 en adelante — y eso cruzaba los umbrales del semáforo.
    const hoyYMD = new Date().toLocaleDateString("en-CA");   // YYYY-MM-DD local
    const diasDesde = (iso) => {
      const ymd = String(iso || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
      const ms = Date.parse(hoyYMD + "T00:00:00Z") - Date.parse(ymd + "T00:00:00Z");
      return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 86400000)) : null;
    };
    // Índice por compra: con 440 compras × 185 despachos, buscar con .find() en
    // cada fila era O(n·m) por render. Se ignoran los CANCELADOS (esa compra
    // volvió a manos de Compras) y, si hay varios, gana el más reciente.
    const despPorCompra = {};
    despachos.forEach(d => {
      if (!d || !d.sourcePurchaseId || d.estado === "cancelado") return;
      const prev = despPorCompra[d.sourcePurchaseId];
      const ts = String(d.updatedAt || d.createdAt || "");
      if (!prev || ts > String(prev.updatedAt || prev.createdAt || "")) despPorCompra[d.sourcePurchaseId] = d;
    });
    const despachoDe = (id) => despPorCompra[id] || null;
    // Quién coordina esta compra: el proyecto MAQUINAS lo lleva Fernando desde
    // GeoMachinery (el kanban de Ana lo excluye), el resto es Compras/Ana.
    const coordinaCompra = (x) => esMaq || /MAQUINA/i.test(String(x.projectCode || "")) ? "Fernando / Máquinas" : "Ana / Compras";

    // Etapa + "desde cuándo" + responsable concreto de esa etapa. (Sin cambios
    // desde la auditoría de ago-2026 contra las compras reales.)
    const etapaDe = (x) => {
      const d = despachoDe(x.id);
      if (x.status === "borrador") return null;                       // aún no aprobada: no es supply chain
      if (x.status === "validado") return { k: "esperando_pago", desde: x.validatedAt || x.createdAt, quien: "Lic. Carolina" };
      if (yaCerradaConta(x)) return { k: "cerrada", desde: x.conta?.cerradoAt, quien: x.conta?.cerradoPor || "—" };
      const respCierre = x.cierreResponsable || "sin asignar";
      if (x.deliveryStatus === "ficha_adjunta" || x.deliveryStatus === "cerrado") return { k: "por_cerrar", desde: x.delivery?.fichaUploadedAt || x.delivery?.closedAt || x.paidAt, quien: respCierre };
      if (d && (d.estado === "entregado" || d.estado === "cerrado")) return { k: "falta_ficha", desde: d.fechaEjecutada || d.updatedAt, quien: "Logística", detalle: d.motorista || "" };
      if (d) return { k: "en_logistica", desde: d.createdAt || x.paidAt, quien: "Logística", detalle: d.motorista || "" };
      // Materiales ya recibidos en proyecto (o ficha quitada): el pendiente es
      // la ficha, no coordinar de nuevo — si no, el atraso se le cargaba a
      // Compras cuando el material ya está en obra.
      if (x.deliveryStatus === "recibido") return { k: "falta_ficha", desde: x.delivery?.actualDate || x.paidAt, quien: "Logística", detalle: "recibido en proyecto" };
      if (x.deliveryStatus === "entrega_proveedor") return { k: "con_proveedor", desde: x.delivery?.arrivalAt || x.paidAt, quien: coordinaCompra(x), detalle: x.provider };
      return { k: "por_coordinar", desde: x.paidAt || x.paymentDate || x.createdAt, quien: coordinaCompra(x) };
    };

    // ── Semana de LUNES a DOMINGO (pedido explícito) ──
    // Se arma con partes LOCALES: `new Date(ymd)` es medianoche UTC y en
    // Honduras (UTC-6) devolvía el día anterior, corriendo la semana entera.
    const hoyD = new Date(); hoyD.setHours(0, 0, 0, 0);
    const lunesDe = (d) => { const x = new Date(d); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow); x.setHours(0, 0, 0, 0); return x; };
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const lunEsta = lunesDe(hoyD);
    const domEsta = new Date(lunEsta); domEsta.setDate(domEsta.getDate() + 6);
    const lunPasada = new Date(lunEsta); lunPasada.setDate(lunPasada.getDate() - 7);
    const domPasada = new Date(lunEsta); domPasada.setDate(domPasada.getDate() - 1);
    const RANGOS = {
      semana:   { label: "Esta semana",   desde: ymd(lunEsta),   hasta: ymd(domEsta) },
      anterior: { label: "Semana pasada", desde: ymd(lunPasada), hasta: ymd(domPasada) },
      mes:      { label: "Este mes",      desde: `${hoyD.getFullYear()}-${String(hoyD.getMonth() + 1).padStart(2, "0")}-01`, hasta: `${hoyD.getFullYear()}-${String(hoyD.getMonth() + 1).padStart(2, "0")}-31` },
      todo:     { label: "Todo",          desde: null, hasta: null },
    };
    const rango = RANGOS[scModo] || RANGOS.semana;
    // 24-sep-2026: también "falta_ficha" — Gerson: "en Supply Chain solo
    // por coordinar, en logística y lo del proveedor". Hoy el candado de
    // GeoLogistics no deja marcar entregado sin ficha, así que esa etapa solo
    // la llenan despachos viejos (antes del 19-ago); esos se revisan uno a
    // uno en Por cerrar contable (filtro "Sin ficha de Logística").
    const FUERA_SC = ["por_cerrar", "cerrada", "falta_ficha"];

    // La fecha que manda acá es la del PAGO (es "el día que Carolina pagó").
    // Las pagadas viejas sin paidAt caen a paymentDate; si no tienen ninguna,
    // van al grupo "Sin fecha de pago" para que no queden invisibles.
    const fpago = (x) => String(x.paidAt || x.paymentDate || "").slice(0, 10);

    const todas = cp.map(x => {
      if (!esPagada(x)) return null;                 // Supply Chain = lo que YA se pagó
      const e = etapaDe(x);
      if (!e) return null;
      return { x, ...e, dias: diasDesde(e.desde), cfg: ETAPA[e.k], pago: fpago(x) };
    }).filter(Boolean);

    const enRango = (r) => !rango.desde || (r.pago && r.pago >= rango.desde && r.pago <= rango.hasta);
    const txt = scQ.trim().toLowerCase();
    const base = todas
      .filter(enRango)
      // Supply Chain = lo que sigue EN CAMINO (24-sep-2026, Gerson: "a mí me
      // interesa ver cuando la Lic. las paga, si están paradas en por
      // coordinar, en logística o con el proveedor"). Lo que ya llegó a Por
      // cerrar con conta ya se entregó — eso lo revisa él en esa pestaña.
      .filter(r => !FUERA_SC.includes(r.k))
      .filter(r => !txt || [r.x.codigo, r.x.provider, r.x.description, r.x.projectCode].some(v => String(v || "").toLowerCase().includes(txt)));
    const filas = scEtapas.length ? base.filter(r => scEtapas.includes(r.k)) : base;

    // Agrupado por día de pago, lo más reciente arriba.
    const porDia = {};
    filas.forEach(r => { const k = r.pago || "—"; (porDia[k] = porDia[k] || []).push(r); });
    const dias = Object.keys(porDia).sort((a, b) => (a === "—" ? 1 : b === "—" ? -1 : b.localeCompare(a)));

    const total = base.reduce((s, r) => s + (Number(r.x.amount) || 0), 0);
    const conteoEtapa = {};
    base.forEach(r => { conteoEtapa[r.k] = (conteoEtapa[r.k] || 0) + 1; });

    const fechaLarga = (d) => {
      if (d === "—") return "Sin fecha de pago";
      const [y, m, dd] = d.split("-").map(Number);
      const t = new Date(y, m - 1, dd).toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long" });
      return t.charAt(0).toUpperCase() + t.slice(1);
    };

    const pill = (txt2, activo, onClick, title) => (
      <button key={txt2} onClick={onClick} title={title} aria-pressed={activo} style={{
        padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
        border: activo ? "1px solid transparent" : "1px solid var(--hairline)",
        background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)",
        fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
      }}>{txt2}</button>
    );

    const tarjeta = (r) => {
      const c = r.cfg || C_GRIS;
      // Semáforo del tiempo parado EN ESA ETAPA (≤3 al día · 4-7 ojo · +7 apurar)
      const punto = r.k === "cerrada" || r.dias == null ? "#C9C3BA" : r.dias <= 3 ? "#8C857D" : r.dias <= 7 ? "#E4B94A" : ORANGE;
      return <div key={r.x.id} className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0}
        aria-label={`Abrir ${r.x.codigo || r.x.provider}`}
        onClick={() => setModal({ t: "detail", d: r.x })}
        onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); setModal({ t: "detail", d: r.x }); } }}
        style={{
          padding: isMobile ? "12px 14px" : "13px 18px", cursor: "pointer",
          display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) auto auto",
          alignItems: "center", gap: isMobile ? 9 : 18,
        }}>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".02em" }}>{r.x.codigo || "—"}</span>
            <Badge color={cc.color}>{r.x.projectCode}</Badge>
          </div>
          <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.x.provider}</div>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.x.description}</div>
        </div>
        {/* Etapa del proceso + de quién depende */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: isMobile ? "flex-start" : "flex-end", gap: 5, minWidth: 0 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 11px", borderRadius: 999, fontSize: 11, fontWeight: 800, color: c.color, background: c.bg, whiteSpace: "nowrap" }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: punto, flexShrink: 0 }} />
            {c.label}
          </span>
          <span style={{ fontSize: 10.5, color: "var(--text-3)", whiteSpace: "nowrap" }}>
            {r.quien}{r.dias != null && r.k !== "cerrada" ? ` · ${r.dias}d` : ""}
          </span>
        </div>
        <div style={{ textAlign: isMobile ? "left" : "right", whiteSpace: "nowrap" }}>
          <div style={{ font: "800 16px/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{fmtL(r.x.amount)}</div>
        </div>
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      {/* Resumen (21-sep-2026: retirado a pedido de Gerson — "no necesito ese
          cuadrito"). `total`/`dias` quedan calculados por si se retoma. */}

      {/* Filtros: cuándo se pagó · en qué etapa está · buscador */}
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 58 : 0 }}>Pagadas</span>
          {Object.entries(RANGOS).map(([k, v]) => pill(v.label, scModo === k, () => setScModo(k), v.desde ? `${v.desde} → ${v.hasta}` : "Todas las pagadas"))}
          {rango.desde && <span style={{ fontSize: 10.5, color: "var(--text-3)", fontFamily: "var(--mono, ui-monospace)" }}>{rango.desde} → {rango.hasta}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 58 : 0 }}>Etapa</span>
          {pill(`Todas (${base.length})`, scEtapas.length === 0, () => setScEtapas([]))}
          {/* Multi-selección: cada pill se prende/apaga sola. */}
          {ETAPAS.filter(e => e.k !== "esperando_pago" && !FUERA_SC.includes(e.k) && (conteoEtapa[e.k] || scEtapas.includes(e.k))).map(e =>
            pill(`${e.label} (${conteoEtapa[e.k] || 0})`, scEtapas.includes(e.k),
              () => setScEtapas(scEtapas.includes(e.k) ? scEtapas.filter(k => k !== e.k) : [...scEtapas, e.k]),
              "Podés elegir varias a la vez"))}
          <input value={scQ} onChange={e => setScQ(e.target.value)} placeholder="Buscar código, proveedor, material…"
            style={{ flex: "0 1 260px", minWidth: 150, marginLeft: "auto", padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", outline: "none", background: "var(--surface)" }} />
        </div>
      </div>

      {/* Agrupado por día de pago */}
      {filas.length === 0
        ? <div className="gt-vidrio" style={{ padding: "38px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 13.5 }}>
            {scModo === "semana" ? "Todavía no hay pagos esta semana." : "No hay compras pagadas con estos filtros."}
          </div>
        : dias.map(d => {
            const grupo = porDia[d];
            const suma = grupo.reduce((s, r) => s + (Number(r.x.amount) || 0), 0);
            return <div key={d} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
                <span className="gt-label" style={{ color: "var(--text-2)", fontSize: 10.5 }}>{fechaLarga(d)}</span>
                <span style={{ fontSize: 11, color: "var(--text-3)" }}>{grupo.length} compra{grupo.length === 1 ? "" : "s"}</span>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--naranja-tinta)" }}>{fmtL(suma)}</span>
              </div>
              {grupo.slice().sort((a, b) => (Number(b.x.amount) || 0) - (Number(a.x.amount) || 0)).map(tarjeta)}
            </div>;
          })}
    </div>;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // POR COORDINAR — bandeja de decisión (21-sep-2026, rediseño pedido por Gerson)
  // ═══════════════════════════════════════════════════════════════════════════
  // Antes era un "kanban" por proyecto con scroll horizontal. No era un kanban:
  // de las 4 sub-secciones quedó SOLO `por_coordinar` (las otras tres viven en
  // sus propias pestañas), así que eran 60 tarjetas TODAS en el mismo estado,
  // repartidas en 14 columnas que no caben en pantalla, y cada una repetía los
  // mismos 4 botones grandes a todo color (~240 botones). Gerson: "qué relajo
  // visual, no dan ganas de ver eso".
  //
  // Lo que Ana hace acá es TRIAGE: por cada compra que pagó la Lic. Carolina
  // elige UNA de tres salidas. Eso pide una bandeja, no un tablero:
  //   · Una sola columna (cero scroll horizontal), AGRUPADA POR PROYECTO
  //     (pedido explícito: "visualizar todo en orden por proyecto cada pago
  //     que hace la Lic. Carolina").
  //   · Dentro de cada proyecto, primero la que MÁS lleva esperando; y los
  //     proyectos se ordenan por su compra más vieja — lo urgente sube solo.
  //   · Toggle a vista plana "Lo que más espera" para cuando importa la cola.
  //   · Las 3 salidas como botones chicos; la ficha PDF y el teléfono quedan
  //     discretos (se usan poco y competían con la decisión).
  // El banner amarillo de "Flujo" se retiró: los botones ya lo dicen.
  const renderAnaKanban = () => {
    const despachoDe = (purchaseId) => despachos.find(d => d.sourcePurchaseId === purchaseId);

    // Clasificación (SIN CAMBIOS — la lógica auditada en ago-2026).
    // Solo interesa `por_coordinar`; el resto alimenta los accesos directos.
    const clasificar = (p) => {
      if (p.status !== "pagado" && p.status !== "finalizado") return null;
      // El proyecto MAQUINAS lo coordina Fernando desde GeoMachinery — a Ana
      // no le corresponde (20-ago-2026). Los demás roles sí lo siguen viendo.
      if (!esMaq && isAsistenteCompras && String(p.projectCode || "").toUpperCase().includes("MAQUINA")) return null;
      if (yaCerradaConta(p)) return null;                       // vive en "Cerradas"
      if (p.deliveryStatus === "ficha_adjunta" || p.deliveryStatus === "cerrado") return "listas";
      if (p.deliveryStatus === "entrega_proveedor") return "entrega_directa";
      const d = despachoDe(p.id);
      if (d && (d.estado === "pendiente" || d.estado === "programado" || d.estado === "en_ruta" || d.estado === "entregado")) return "en_logistica";
      return "por_coordinar";
    };

    // Días desde el pago (solo FECHAS: paidAt es medianoche UTC y comparar
    // timestamps con hora local daba un día de más de las 18:00 en adelante).
    const hoyL = new Date().toLocaleDateString("en-CA");
    const diasDesdePago = (p) => {
      const y = String(p.paidAt || p.paymentDate || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(y)) return null;
      return Math.max(0, Math.floor((Date.parse(hoyL + "T00:00:00Z") - Date.parse(y + "T00:00:00Z")) / 86400000));
    };

    const totales = { por_coordinar: 0, entrega_directa: 0, en_logistica: 0, listas: 0 };
    const todas = [];
    cp.forEach(p => {
      const b = clasificar(p);
      if (!b) return;
      totales[b]++;
      if (b === "por_coordinar") todas.push(p);
    });

    const mesesDisponibles = [...new Set(todas.map(p => String(p.paidAt || p.paymentDate || "").slice(0, 7)).filter(Boolean))].sort().reverse();
    // Proyectos del selector: con su conteo, alfabéticos. Se calculan ANTES
    // del filtro de proyecto (si no, al elegir uno desaparecerían los demás).
    const proyectosDisponibles = (() => {
      const m = {};
      todas
        .filter(p => !coordMes || String(p.paidAt || p.paymentDate || "").slice(0, 7) === coordMes)
        .forEach(p => { const k = p.projectCode || "SIN PROYECTO"; m[k] = (m[k] || 0) + 1; });
      return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0], "es", { sensitivity: "base" }));
    })();
    const txt = coordQ.trim().toLowerCase();
    const filas = todas
      .filter(p => !coordMes || String(p.paidAt || p.paymentDate || "").slice(0, 7) === coordMes)
      .filter(p => !coordProy || (p.projectCode || "SIN PROYECTO") === coordProy)
      .filter(p => !txt || [p.codigo, p.provider, p.description, p.projectCode].some(v => String(v || "").toLowerCase().includes(txt)));

    const monto = filas.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const masVieja = filas.reduce((mx, p) => Math.max(mx, diasDesdePago(p) ?? 0), 0);

    // La que más espera primero (sin fecha de pago al final: no se puede medir).
    const porEspera = (a, b) => {
      const da = diasDesdePago(a), db = diasDesdePago(b);
      if (da == null && db == null) return 0;
      if (da == null) return 1;
      if (db == null) return -1;
      return db - da;
    };

    // Agrupado por proyecto; los proyectos se ordenan por su compra MÁS VIEJA.
    const grupos = (() => {
      const m = {};
      filas.forEach(p => { const k = p.projectCode || "SIN PROYECTO"; (m[k] = m[k] || []).push(p); });
      return Object.entries(m)
        .map(([proyecto, items]) => {
          // Solo a Ana (21-sep-2026, pedido de Gerson: "solo a Ana, porque es
          // ella quien usa ese apartado") — si no, a cualquiera que abriera
          // esta pestaña (Gerson, Christian) le salía su propio "!", cuando el
          // aviso es para quien de verdad tiene que coordinar la salida.
          const desde = isAsistenteCompras ? coordVisto?.[proyecto] : null;
          const nuevos = desde ? items.filter(p => horaPagada(p) > desde).length : 0;
          return {
            proyecto,
            items: items.slice().sort(porEspera),
            monto: items.reduce((s, p) => s + (Number(p.amount) || 0), 0),
            espera: items.reduce((mx, p) => Math.max(mx, diasDesdePago(p) ?? 0), 0),
            nuevos,
          };
        })
        // Con pago nuevo primero: es lo que Ana tiene que revisar YA.
        .sort((a, b) => (b.nuevos > 0) - (a.nuevos > 0) || b.espera - a.espera || b.items.length - a.items.length || a.proyecto.localeCompare(b.proyecto));
    })();
    // Con un proyecto filtrado se abre solo: filtrar a uno y verlo cerrado no
    // tendría sentido. Si no, manda lo que el usuario dejó abierto.
    const estaAbierto = (proy) => !!coordProy || coordAbiertos.includes(proy);
    const todosAbiertos = grupos.length > 0 && grupos.every(g => coordAbiertos.includes(g.proyecto));
    const toggleGrupo = (proy) => {
      const abriendo = !coordAbiertos.includes(proy);
      abrirCoord(abriendo ? [...coordAbiertos, proy] : coordAbiertos.filter(x => x !== proy));
      if (abriendo) marcarVisto(proy);   // al abrirlo, Ana ya lo vio
    };

    const pill = (t, activo, onClick, title) => (
      <button key={t} onClick={onClick} title={title} aria-pressed={activo} style={{
        padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
        border: activo ? "1px solid transparent" : "1px solid var(--hairline)",
        background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)",
        fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
      }}>{t}</button>
    );

    // Botón de SALIDA: chico, sin emoji, con el color que le toca en la paleta.
    const salida = (txt2, onClick, tono, title) => (
      <button onClick={onClick} title={title} style={{
        padding: "7px 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
        border: tono.borde ? `1px solid ${tono.borde}` : "1px solid transparent",
        background: tono.bg, color: tono.color, fontSize: 12, fontWeight: 800, whiteSpace: "nowrap",
      }}>{txt2}</button>
    );
    const T_LOG  = { bg: ORANGE, color: "#fff" };                                        // la salida principal
    const T_PROV = { bg: C_AZUL.bg, color: C_AZUL.color, borde: "rgba(29,95,175,.22)" };
    const T_SIN  = { bg: "var(--surface)", color: "var(--text-3)", borde: "var(--hairline)" };

    const tarjeta = (p) => {
      const prov = findProviderByName(p.provider);
      const dias = diasDesdePago(p);
      const tel = prov?.phones?.[0];
      const desdeProy = isAsistenteCompras ? coordVisto?.[p.projectCode || "SIN PROYECTO"] : null;
      const esNueva = !!desdeProy && horaPagada(p) > desdeProy;
      return <div key={p.id} className="gt-vidrio" style={{
        padding: isMobile ? "13px 14px" : "14px 18px",
        display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) auto",
        gap: isMobile ? 12 : 18, alignItems: "center",
        background: esNueva ? C_ULTRA.bg : undefined, borderColor: esNueva ? C_ULTRA.borde : undefined,
      }}>
        {/* Qué es */}
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
          {esNueva && <span style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 5, padding: "2px 9px", borderRadius: 999, fontSize: 10, fontWeight: 800, color: C_ULTRA.color, background: "#fff" }}>
            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 13, height: 13, borderRadius: "50%", background: ORANGE, color: "#fff", fontSize: 9, fontWeight: 900 }}>!</span>
            Pago nuevo
          </span>}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".02em" }}>{p.codigo || "—"}</span>
            {dias != null && <span style={{ fontSize: 10.5, color: dias > 7 ? "var(--naranja-tinta)" : "var(--text-3)", fontWeight: dias > 7 ? 800 : 500 }}>
              pagada hace {dias} d
            </span>}
            <span style={{ marginLeft: "auto", font: "800 15px/1 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{fmtL(p.amount)}</span>
          </div>
          <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", wordBreak: "break-word" }}>{p.provider}</div>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.description}</div>
          {/* Contacto + ficha: discretos, se usan poco */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 2 }}>
            {tel
              ? <a href={`tel:${tel}`} style={{ fontSize: 11, color: C_AZUL.color, textDecoration: "none", fontWeight: 700 }}>{prov.contactName ? `${prov.contactName} · ` : ""}{tel}</a>
              : <button onClick={() => setSec("providers")} style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--text-faint)", cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Sin contacto — agregar</button>}
            <button onClick={async () => { try { await generateFichaPDF(p, getProject(p.projectCode), COMPANIES[p.company]?.name); } catch (err) { if (!err?.isStaleChunk) alert("No se pudo generar la ficha: " + (err?.message || err)); } }}
              style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--text-3)", cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Ficha de entrega</button>
            <button onClick={() => setModal({ t: "detail", d: p })}
              style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--text-3)", cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Ver solicitud</button>
            {puedeBorrarSolicitud && <>
              <button onClick={() => setRez({ modo: "una", purchase: p, quien: "", otro: "", nota: "" })} title="Cerrar contablemente (rezagada del flujo anterior)"
                style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--text-faint)", cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Cerrar rezagada</button>
              <button onClick={() => borrarSolicitudCompleta(p)} title="Borrar esta solicitud por completo"
                style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--text-faint)", cursor: "pointer", fontFamily: "inherit" }}>🗑</button>
            </>}
          </div>
        </div>
        {/* La decisión: una de tres */}
        {canSendToLogistics && <div style={{ display: "flex", gap: 7, flexWrap: "wrap", justifyContent: isMobile ? "flex-start" : "flex-end", flexShrink: 0 }}>
          {salida("Logística", () => setModal({ t: "send-pickup", d: p }), T_LOG, "Nosotros la vamos a traer — se crea la orden de recogida")}
          {salida("Proveedor", () => setModal({ t: "entrega-directa", d: p }), T_PROV, "El proveedor la lleva al proyecto")}
          {esMaq
            ? salida("Sin logística", () => cerrarSinFicha(p), T_SIN, "No aplica retiro (servicio en sitio, lo recoge Fernando…): pasa a Por cerrar contable")
            : salida("Es servicio", () => cerrarSinFicha(p), T_SIN, "Servicio de proveedor (colado, topografía, rentas…): pasa a Por cerrar contable sin ficha")}
        </div>}
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      {/* Resumen + accesos a las fases siguientes */}
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: filas.length, l: "por coordinar", c: "var(--naranja-tinta)" },
          { v: fmtL(monto), l: "en decisión" },
          { v: grupos.length, l: "proyectos" },
          { v: masVieja ? `${masVieja} d` : "—", l: "la que más espera", c: masVieja > 7 ? C_ROJO.color : undefined },
          { v: totales.entrega_directa, l: "con el proveedor →", go: "entregas" },
          { v: totales.en_logistica + totales.listas, l: "por cerrar contable →", go: "conta" },
        ].map((x, i, arr) => (
          // En móvil van 2 por fila (45 %): con 3 el monto largo se pegaba al
          // número vecino, y el nowrap lo hacía desbordar.
          <div key={x.l} onClick={x.go ? () => setSec(x.go) : undefined}
            style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0, cursor: x.go ? "pointer" : "default" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 48 : 0 }}>Ver</span>
          {pill("Por proyecto", coordVista === "proyecto", () => setCoordVista("proyecto"), "Agrupadas por proyecto, el más atrasado arriba")}
          {pill("Lo que más espera", coordVista === "espera", () => setCoordVista("espera"), "Todas en una cola, la más vieja primero")}
          {/* Compactar / expandir todo (solo aplica agrupado por proyecto) */}
          {coordVista === "proyecto" && grupos.length > 1 && (
            todosAbiertos
              ? pill("Compactar todo", false, () => abrirCoord([]), "Dejar solo la fila de cada proyecto")
              : pill("Expandir todo", false, () => {
                  abrirCoord(grupos.map(g => g.proyecto));
                  const ahora = new Date().toISOString();
                  setCoordVisto({ ...(coordVisto || {}), ...Object.fromEntries(grupos.map(g => [g.proyecto, ahora])) });
                }, "Abrir todos los proyectos")
          )}
          <input value={coordQ} onChange={e => setCoordQ(e.target.value)} placeholder="Buscar código, proveedor, material…"
            style={{ flex: "0 1 250px", minWidth: 150, marginLeft: "auto", padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", outline: "none", background: "var(--surface)" }} />
        </div>
        {/* Filtro por PROYECTO */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 48 : 0 }}>Proyecto</span>
          <select value={coordProy} onChange={e => { setCoordProy(e.target.value); if (e.target.value) marcarVisto(e.target.value); }}
            style={{ padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: coordProy ? "rgba(232,118,45,.08)" : "var(--surface)", fontWeight: coordProy ? 700 : 400, color: "var(--text-2)", maxWidth: "100%" }}>
            <option value="">Todos los proyectos</option>
            {proyectosDisponibles.map(([nombre, n]) => <option key={nombre} value={nombre}>{nombre} ({n})</option>)}
          </select>
          {(coordProy || coordMes || coordQ) && <Btn small variant="ghost" onClick={() => { setCoordProy(""); setCoordMes(""); setCoordQ(""); }}>Limpiar</Btn>}
        </div>
        {mesesDisponibles.length > 1 && <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 48 : 0 }}>Pagadas</span>
          {pill("Todas", !coordMes, () => setCoordMes(""))}
          {mesesDisponibles.map(m => {
            const [yy, mm] = m.split("-").map(Number);
            const lbl = new Date(yy, mm - 1, 1).toLocaleDateString("es-HN", { month: "short", year: "2-digit" });
            return pill(lbl.charAt(0).toUpperCase() + lbl.slice(1), coordMes === m, () => setCoordMes(m === coordMes ? "" : m));
          })}
        </div>}
      </div>

      {/* La bandeja */}
      {filas.length === 0
        ? <div className="gt-vidrio" style={{ padding: "44px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>
            {todas.length === 0 ? "Nada por coordinar. Cuando la Lic. Carolina pague una solicitud, cae acá." : "Nada con estos filtros."}
          </div>
        : coordVista === "espera"
          ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>{filas.slice().sort(porEspera).map(tarjeta)}</div>
          : grupos.map(g => {
            const abierto = estaAbierto(g.proyecto);
            return <div key={g.proyecto} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
              {/* Fila del proyecto: compacta se lee como índice; click abre */}
              <div className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} aria-expanded={abierto}
                aria-label={`${abierto ? "Compactar" : "Abrir"} ${g.proyecto}${g.nuevos ? ` — ${g.nuevos} pago(s) nuevo(s) sin ver` : ""}`}
                onClick={() => toggleGrupo(g.proyecto)}
                onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggleGrupo(g.proyecto); } }}
                style={{ padding: isMobile ? "11px 14px" : "11px 18px", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: g.nuevos ? C_ULTRA.bg : abierto ? "rgba(232,118,45,.05)" : undefined, border: g.nuevos ? `1px solid ${C_ULTRA.borde}` : undefined }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden
                  style={{ color: "var(--text-3)", flexShrink: 0, transform: abierto ? "rotate(90deg)" : "none", transition: "transform .18s var(--curva)" }}><path d="M9 18l6-6-6-6" /></svg>
                {/* Pago nuevo que Ana no ha visto (21-sep-2026, pedido de Gerson):
                    "!" naranja al lado del proyecto. Se apaga solo al abrirlo. */}
                {g.nuevos > 0 && <span title={`${g.nuevos} pago${g.nuevos === 1 ? "" : "s"} nuevo${g.nuevos === 1 ? "" : "s"} de Tesorería`}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, borderRadius: "50%", background: ORANGE, color: "#fff", fontSize: 11, fontWeight: 900, flexShrink: 0 }}>!</span>}
                <span style={{ font: "800 13px/1.2 var(--sans)", color: "var(--text)", letterSpacing: ".01em", minWidth: 0, wordBreak: "break-word" }}>{g.proyecto}</span>
                <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>{g.items.length} por coordinar</span>
                {g.nuevos > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, color: C_ULTRA.color, whiteSpace: "nowrap" }}>{g.nuevos} nuevo{g.nuevos === 1 ? "" : "s"}</span>}
                <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  {g.espera > 7 && <span style={{ fontSize: 10.5, fontWeight: 800, color: C_ROJO.color, whiteSpace: "nowrap" }}>la más vieja, {g.espera} d</span>}
                  <span style={{ font: "800 14px/1 var(--display)", color: "var(--naranja-tinta)", whiteSpace: "nowrap" }}>{fmtL(g.monto)}</span>
                </span>
              </div>
              {abierto && g.items.map(tarjeta)}
            </div>;
          })}
    </div>;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ENTREGAS DE PROVEEDOR (rediseño 24-sep-2026, pedido de Gerson: "ponele la
  // estética que ya hemos puesto en los demás, que sea como Por coordinar, que
  // se pueda compactar por proyecto y tenga las opciones que ya tiene")
  // ═══════════════════════════════════════════════════════════════════════════
  // Qué pasa acá: Ana eligió "Proveedor" en Por coordinar → el proveedor lleva
  // el material directo al proyecto. Ana descarga la ficha en blanco, se la
  // manda al ingeniero que recibe y, cuando vuelve firmada, la sube → la compra
  // pasa sola a Por cerrar contable. Si el proveedor no cumple, "No la entrega"
  // la devuelve a Por coordinar. La LÓGICA (qué entra, uploadFichaFromCard,
  // revertirEntregaDirecta, modal entrega-directa) NO cambió: solo presentación.
  const renderEntregasProveedor = () => {
    const activas = cp.filter(p => (p.status === "pagado" || p.status === "finalizado") && p.deliveryStatus === "entrega_proveedor" && !yaCerradaConta(p));
    const hoy = hoyISO();
    // Estado de la llegada, comparando DÍAS de Honduras (arrivalAt es un
    // timestamp completo; new Date() en crudo mezclaría zonas).
    const llegadaDe = (p) => {
      const iso = p.delivery?.arrivalAt;
      if (!iso) return { k: "sin", dia: "" };
      const dia = diaHN(iso);
      if (dia < hoy) return { k: "atrasada", dia };
      if (dia === hoy) return { k: "hoy", dia };
      return { k: "proxima", dia };
    };
    const fmtLlega = (iso) => {
      const d = new Date(iso);
      if (isNaN(d)) return "";
      const f = d.toLocaleDateString("es-HN", { timeZone: "America/Tegucigalpa", weekday: "short", day: "numeric", month: "short" });
      const h = d.toLocaleTimeString("es-HN", { timeZone: "America/Tegucigalpa", hour: "numeric", minute: "2-digit" });
      return `${f} · ${h}`;
    };
    const diasAtraso = (dia) => Math.max(0, Math.round((Date.parse(hoy + "T00:00:00Z") - Date.parse(dia + "T00:00:00Z")) / 86400000));

    const proyectosDisponibles = (() => {
      const m = {};
      activas.forEach(p => { const k = p.projectCode || "SIN PROYECTO"; m[k] = (m[k] || 0) + 1; });
      return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0], "es", { sensitivity: "base" }));
    })();
    const txt = entQ.trim().toLowerCase();
    const filas = activas
      .filter(p => !entProy || (p.projectCode || "SIN PROYECTO") === entProy)
      .filter(p => !txt || [p.codigo, p.provider, p.description, p.projectCode].some(v => String(v || "").toLowerCase().includes(txt)));

    const monto = filas.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const nAtrasadas = filas.filter(p => llegadaDe(p).k === "atrasada").length;
    const nHoy = filas.filter(p => llegadaDe(p).k === "hoy").length;

    // Dentro del proyecto: la que debió llegar primero va arriba; sin fecha al final.
    const porLlegada = (a, b) => (a.delivery?.arrivalAt || "9999").localeCompare(b.delivery?.arrivalAt || "9999");
    const grupos = (() => {
      const m = {};
      filas.forEach(p => { const k = p.projectCode || "SIN PROYECTO"; (m[k] = m[k] || []).push(p); });
      return Object.entries(m)
        .map(([proyecto, items]) => ({
          proyecto,
          items: items.slice().sort(porLlegada),
          monto: items.reduce((s, p) => s + (Number(p.amount) || 0), 0),
          atrasadas: items.filter(p => llegadaDe(p).k === "atrasada").length,
          hoy: items.filter(p => llegadaDe(p).k === "hoy").length,
        }))
        // Lo atrasado sube solo, después lo que llega hoy, después alfabético.
        .sort((a, b) => b.atrasadas - a.atrasadas || b.hoy - a.hoy || a.proyecto.localeCompare(b.proyecto, "es", { sensitivity: "base" }));
    })();
    const estaAbierto = (proy) => !!entProy || entAbiertos.includes(proy);
    const todosAbiertos = grupos.length > 0 && grupos.every(g => entAbiertos.includes(g.proyecto));
    const toggleGrupo = (proy) => abrirEnt(entAbiertos.includes(proy) ? entAbiertos.filter(x => x !== proy) : [...entAbiertos, proy]);

    const pill = (t, activo, onClick, title) => (
      <button key={t} onClick={onClick} title={title} aria-pressed={activo} style={{
        padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
        border: activo ? "1px solid transparent" : "1px solid var(--hairline)",
        background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)",
        fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
      }}>{t}</button>
    );
    const enlace = (t, onClick, color, title) => (
      <button onClick={onClick} title={title}
        style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: color || "var(--text-3)", cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>{t}</button>
    );
    const chipLlegada = (p) => {
      const l = llegadaDe(p);
      const c = l.k === "atrasada" ? C_ROJO : l.k === "hoy" ? C_NARANJA_CHIP : l.k === "proxima" ? C_AZUL : C_GRIS;
      const t = l.k === "atrasada" ? `Debió llegar${diasAtraso(l.dia) ? ` · hace ${diasAtraso(l.dia)} d` : ""}`
        : l.k === "hoy" ? "Llega hoy" : l.k === "proxima" ? "Llega" : "Sin fecha de llegada";
      return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 10px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: c.color, background: c.bg, whiteSpace: "nowrap" }}>
        {t}{p.delivery?.arrivalAt && <span style={{ fontWeight: 600, opacity: .85 }}>{fmtLlega(p.delivery.arrivalAt)}</span>}
      </span>;
    };

    const tarjeta = (p) => {
      const l = llegadaDe(p);
      const inputId = `entrega-ficha-${p.id}`;
      return <div key={p.id} className="gt-vidrio" style={{
        padding: isMobile ? "13px 14px" : "14px 18px",
        display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) auto",
        gap: isMobile ? 12 : 18, alignItems: "center",
        background: l.k === "atrasada" ? C_ROJO.bg : undefined, borderColor: l.k === "atrasada" ? C_ROJO.borde : undefined,
      }}>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".02em" }}>{p.codigo || "—"}</span>
            {chipLlegada(p)}
            <span style={{ marginLeft: "auto", font: "800 15px/1 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{fmtL(p.amount)}</span>
          </div>
          <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", wordBreak: "break-word" }}>{p.provider}</div>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.description}</div>
          {(p.delivery?.arrivalContacto || p.delivery?.arrivalNotas || p.cierreResponsable) && <div style={{ fontSize: 11, color: "var(--text-3)", display: "flex", gap: 12, flexWrap: "wrap" }}>
            {p.delivery?.arrivalContacto && <span>Recibe: <b style={{ color: "var(--text-2)" }}>{p.delivery.arrivalContacto}</b></span>}
            {p.delivery?.arrivalNotas && <span>{p.delivery.arrivalNotas}</span>}
            {p.cierreResponsable && <span>Cierra con conta: <b style={{ color: "var(--text-2)" }}>{p.cierreResponsable}</b></span>}
          </div>}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 2 }}>
            {canSendToLogistics && enlace("Cambiar fecha/hora", () => setModal({ t: "entrega-directa", d: p }), C_AZUL.color)}
            {canSendToLogistics && enlace("No la entrega", () => revertirEntregaDirecta(p), undefined, "El proveedor no cumple — vuelve a Por coordinar")}
            {enlace("Ver solicitud", () => setModal({ t: "detail", d: p }))}
            {puedeBorrarSolicitud && <>
              {enlace("Cerrar rezagada", () => setRez({ modo: "una", purchase: p, quien: "", otro: "", nota: "" }), "var(--text-faint)", "Cerrar contablemente (rezagada del flujo anterior)")}
              <button onClick={() => borrarSolicitudCompleta(p)} title="Borrar esta solicitud por completo"
                style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--text-faint)", cursor: "pointer", fontFamily: "inherit" }}>🗑</button>
            </>}
          </div>
        </div>
        {/* Las dos acciones de Ana: ficha en blanco → al ingeniero; firmada → acá */}
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", justifyContent: isMobile ? "flex-start" : "flex-end", flexShrink: 0 }}>
          <button onClick={async () => { try { await generateFichaPDF(p, getProject(p.projectCode), COMPANIES[p.company]?.name); } catch (e) { if (!e?.isStaleChunk) alert("No se pudo generar la ficha: " + (e?.message || e)); } }}
            title="Descargala y mandásela al ingeniero que recibe"
            style={{ padding: "7px 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-2)", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap" }}>Ficha en blanco</button>
          {canSendToLogistics && <>
            <input type="file" accept=".pdf,image/*" id={inputId} style={{ display: "none" }}
              onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; e.target.value = ""; const ok = await uploadFichaFromCard(p, f); if (ok) alert("✓ Ficha firmada subida.\nLa compra pasó a Por cerrar contable."); }} />
            <label htmlFor={inputId} title="La que te devolvió firmada el ingeniero — la compra pasa a Por cerrar contable"
              style={{ padding: "7px 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: "1px solid transparent", background: ORANGE, color: "#fff", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", display: "inline-block" }}>Subir ficha firmada</label>
          </>}
        </div>
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      {/* Resumen */}
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: filas.length, l: "con el proveedor", c: C_AZUL.color },
          { v: fmtL(monto), l: "en camino" },
          { v: grupos.length, l: "proyectos" },
          { v: nHoy, l: "llegan hoy", c: nHoy ? "var(--naranja-tinta)" : undefined },
          { v: nAtrasadas, l: "debieron llegar", c: nAtrasadas ? C_ROJO.color : undefined },
          { v: "", l: "por cerrar contable →", go: "conta" },
        ].map((x, i, arr) => (
          <div key={x.l} onClick={x.go ? () => setSec(x.go) : undefined}
            style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0, cursor: x.go ? "pointer" : "default" }}>
            <div style={{ minWidth: 0 }}>
              {x.v !== "" && <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.v}</div>}
              <div className="gt-label" style={{ color: x.go ? "var(--naranja-tinta)" : "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9 }}>Proyecto</span>
        <select value={entProy} onChange={e => setEntProy(e.target.value)}
          style={{ padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: entProy ? "rgba(232,118,45,.08)" : "var(--surface)", fontWeight: entProy ? 700 : 400, color: "var(--text-2)", maxWidth: "100%" }}>
          <option value="">Todos los proyectos</option>
          {proyectosDisponibles.map(([nombre, n]) => <option key={nombre} value={nombre}>{nombre} ({n})</option>)}
        </select>
        {!entProy && grupos.length > 1 && (todosAbiertos
          ? pill("Compactar todo", false, () => abrirEnt([]), "Dejar solo la fila de cada proyecto")
          : pill("Expandir todo", false, () => abrirEnt(grupos.map(g => g.proyecto)), "Abrir todos los proyectos"))}
        {(entProy || entQ) && <Btn small variant="ghost" onClick={() => { setEntProy(""); setEntQ(""); }}>Limpiar</Btn>}
        <input value={entQ} onChange={e => setEntQ(e.target.value)} placeholder="Buscar código, proveedor, material…"
          style={{ flex: "0 1 250px", minWidth: 150, marginLeft: "auto", padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", outline: "none", background: "var(--surface)" }} />
      </div>

      {filas.length === 0
        ? <div className="gt-vidrio" style={{ padding: "44px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>
            {activas.length === 0 ? "Nada con el proveedor. Cuando en Por coordinar elijás \"Proveedor\", la compra cae acá hasta que subás la ficha firmada." : "Nada con estos filtros."}
          </div>
        : grupos.map(g => {
            const abierto = estaAbierto(g.proyecto);
            return <div key={g.proyecto} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
              <div className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} aria-expanded={abierto}
                aria-label={`${abierto ? "Compactar" : "Abrir"} ${g.proyecto}`}
                onClick={() => toggleGrupo(g.proyecto)}
                onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggleGrupo(g.proyecto); } }}
                style={{ padding: isMobile ? "11px 14px" : "11px 18px", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: abierto ? "rgba(232,118,45,.05)" : undefined }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden
                  style={{ color: "var(--text-3)", flexShrink: 0, transform: abierto ? "rotate(90deg)" : "none", transition: "transform .18s var(--curva)" }}><path d="M9 18l6-6-6-6" /></svg>
                <span style={{ font: "800 13px/1.2 var(--sans)", color: "var(--text)", letterSpacing: ".01em", minWidth: 0, wordBreak: "break-word" }}>{g.proyecto}</span>
                <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>{g.items.length} con el proveedor</span>
                <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  {g.atrasadas > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, color: C_ROJO.color, whiteSpace: "nowrap" }}>{g.atrasadas} debi{g.atrasadas === 1 ? "ó" : "eron"} llegar</span>}
                  {g.hoy > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--naranja-tinta)", whiteSpace: "nowrap" }}>{g.hoy} llega{g.hoy === 1 ? "" : "n"} hoy</span>}
                  <span style={{ font: "800 14px/1 var(--display)", color: "var(--naranja-tinta)", whiteSpace: "nowrap" }}>{fmtL(g.monto)}</span>
                </span>
              </div>
              {abierto && g.items.map(tarjeta)}
            </div>;
          })}
    </div>;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // POR CERRAR CONTABLEMENTE (ago 2026) — todo lo que ya salió de coordinación
  // y todavía no tiene el paquete de cierre subido. La regla del cierre: se
  // considera cerrada SOLO cuando Ana sube el paquete digitalizado que le
  // devuelve Contabilidad. Los badges dicen exactamente qué falta y de quién.
  // ─────────────────────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────
  // CERRADAS CONTABLEMENTE (19-ago-2026) — archivo ordenado de todo lo que ya
  // cerró, con filtros por MES de cierre y por PROYECTO. Se separó de "Por
  // cerrar" para que ese tablero quede solo con lo pendiente.
  // ─────────────────────────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════
  // ACCOUNTING (28-sep-2026, pedido de Gerson): "Por cerrar contable" y
  // "Cerradas" viven en UNA pestaña. La entrada son dos cajas grandes de
  // vidrio; click → su vista (con "← Accounting" para volver). Por dentro
  // siguen siendo las secciones "conta" y "cerradas" de siempre, así todos
  // los accesos directos (Por coordinar, Entregas…) llegan igual.
  // ═══════════════════════════════════════════════════════════════════════════
  const volverAccounting = () => <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
    <button onClick={() => setSec("accounting")} style={{ padding: "6px 13px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 800, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-2)" }}>← Accounting</button>
    <span style={{ font: "800 16px/1.2 var(--display)", color: "var(--text)", letterSpacing: "-.01em" }}>{sec === "cerradas" ? "Cerradas" : "Por cerrar contable"}</span>
  </div>;

  const renderAccounting = () => {
    const mias = cp.filter(p => veTodasConta || esMiaConta(p));
    let nPor = 0, montoPor = 0, nListas = 0, nSinFicha = 0;
    mias.forEach(p => {
      const t = clasificarConta(p);
      if (!t || t === "cerrada") return;
      nPor++; montoPor += Number(p.amount) || 0;
      if (t === "lista") nListas++;
      if (t === "falta_logistica") nSinFicha++;
    });
    const cerradas = cp.filter(yaCerradaConta);
    const mesHoy = hoyISO().slice(0, 7);
    const cerradasMes = cerradas.filter(p => String(p.conta?.cerradoAt || "").slice(0, 7) === mesHoy);
    const montoCerr = cerradas.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const caja = (titulo, sub, n, detalle, onClick, acento, extra) => <div className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} onClick={onClick}
      onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); onClick(); } }}
      style={{ padding: isMobile ? "22px 20px" : "30px 32px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 14, minHeight: isMobile ? 0 : 240, justifyContent: "space-between" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div>
          <div style={{ font: `800 ${isMobile ? 21 : 26}px/1.1 var(--display)`, letterSpacing: "-.02em", color: "var(--text)" }}>{titulo}</div>
          <div style={{ fontSize: 13, color: "var(--text-3)", marginTop: 6 }}>{sub}</div>
        </div>
        <span style={{ width: 38, height: 38, borderRadius: 12, background: acento.bg, color: acento.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 18, fontWeight: 800 }}>→</span>
      </div>
      <div>
        <div style={{ font: `800 ${isMobile ? 34 : 44}px/1 var(--display)`, letterSpacing: "-.03em", color: acento.color }}>{n}</div>
        <div style={{ fontSize: 13, color: "var(--text-2)", marginTop: 6, fontWeight: 600 }}>{detalle}</div>
        {extra && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>{extra}</div>}
      </div>
    </div>;
    const chip = (t, c) => <span key={t} style={{ padding: "3px 11px", borderRadius: 999, fontSize: 11, fontWeight: 800, color: c.color, background: c.bg }}>{t}</span>;
    return <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))", gap: 16 }}>
      {caja("Por cerrar contable", veTodasConta ? "Todas las compras pagadas que falta cerrar con Contabilidad" : "Las tuyas y las que no tienen responsable",
        nPor, `${fmtL(montoPor)} en cierre`, () => setSec("conta"), C_ULTRA,
        [nListas > 0 && chip(`${nListas} listas para cerrar`, C_VERDE), nSinFicha > 0 && chip(`${nSinFicha} sin ficha de Logística`, C_ROJO)].filter(Boolean))}
      {caja("Cerradas", "El archivo de lo que ya se entregó a Contabilidad",
        cerradas.length, `${fmtL(montoCerr)} cerrado`, () => setSec("cerradas"), C_VERDE,
        [chip(`${cerradasMes.length} cerradas este mes`, C_GRIS)])}
    </div>;
  };

  // ── CERRADAS (rediseño 28-sep-2026) — archivo agrupado por proyecto, con
  // los mismos filtros y estética que Por cerrar contable. La lógica de
  // antes quedó igual: ver factura/paquete (visor en la app), re-descargar
  // el PDF, reabrir (admin/Ana) y borrar (solo Gerson).
  const renderCerradas = () => {
    const todas = cp.filter(yaCerradaConta);
    const mesDeCierre = (p) => String(p.conta?.cerradoAt || "").slice(0, 7);
    const meses = [...new Set(todas.map(mesDeCierre).filter(Boolean))].sort().reverse();
    const quienes = [...new Set(todas.map(p => p.conta?.cerradoPor).filter(Boolean))].sort();
    const tipoDe = (p) => p.conta?.legacy ? "rezagada" : p.conta?.fileId ? "paquete" : "factura";
    const TIPO_C = { factura: { l: "Con factura", c: C_VERDE }, paquete: { l: "Paquete completo", c: C_AZUL }, rezagada: { l: "Rezagada", c: C_GRIS } };
    const base = todas.filter(p => !cerrMes || mesDeCierre(p) === cerrMes).filter(p => !cerrQuien || p.conta?.cerradoPor === cerrQuien);
    const proyectosDisponibles = (() => {
      const m = {};
      base.forEach(p => { const k = p.projectCode || "SIN PROYECTO"; m[k] = (m[k] || 0) + 1; });
      return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0], "es", { sensitivity: "base" }));
    })();
    const t = cerrQ.trim().toLowerCase();
    const lista = base
      .filter(p => !cerrProy || (p.projectCode || "SIN PROYECTO") === cerrProy)
      .filter(p => !t || [p.codigo, p.provider, p.description, p.projectCode, p.conta?.cerradoPor].some(v => String(v || "").toLowerCase().includes(t)));
    const total = lista.reduce((sm, p) => sm + (Number(p.amount) || 0), 0);
    const grupos = (() => {
      const m = {};
      lista.forEach(p => { const k = p.projectCode || "SIN PROYECTO"; (m[k] = m[k] || []).push(p); });
      return Object.entries(m).map(([proyecto, items]) => ({
        proyecto, items: items.slice().sort((a, b) => String(b.conta?.cerradoAt || "").localeCompare(String(a.conta?.cerradoAt || ""))),
        monto: items.reduce((s, p) => s + (Number(p.amount) || 0), 0),
      })).sort((a, b) => (a.proyecto === "SIN PROYECTO") - (b.proyecto === "SIN PROYECTO") || a.proyecto.localeCompare(b.proyecto, "es", { sensitivity: "base" }));
    })();
    const estaAbierto = (proy) => !!cerrProy || cerrAbiertos.includes(proy);
    const todosAbiertos = grupos.length > 0 && grupos.every(g => cerrAbiertos.includes(g.proyecto));
    const toggleGrupo = (proy) => abrirCerr(cerrAbiertos.includes(proy) ? cerrAbiertos.filter(x => x !== proy) : [...cerrAbiertos, proy]);
    const verArchivo = async (ref) => {
      if (!ref?.fileId) return alert("Sin archivo adjunto.");
      try {
        const full = await store.get(fileKey(ref.fileId));
        if (!full?.dataUrl) return alert("No se pudo cargar el archivo.");
        setVisor({ ...full, name: full.name || ref.name }); // visor en la app (10-sep-2026)
      } catch (e) { alert("Error: " + e.message); }
    };
    const mesLbl = (m) => { const [y2, m2] = m.split("-").map(Number); const tx = new Date(y2, m2 - 1, 1).toLocaleDateString("es-HN", { month: "long", year: "numeric" }); return tx.charAt(0).toUpperCase() + tx.slice(1); };
    const SELECT = { padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: "var(--surface)", color: "var(--text-2)", maxWidth: "100%" };
    const pill = (tx, activo, onClick, title) => <button key={tx} onClick={onClick} title={title} aria-pressed={activo} style={{
      padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: activo ? "1px solid transparent" : "1px solid var(--hairline)",
      background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)", fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap" }}>{tx}</button>;
    const boton = (tx, onClick, tono = "ghost", title) => <button onClick={onClick} title={title} style={{
      padding: "6px 13px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
      border: tono === "rojo" ? `1px solid ${C_ROJO.borde}` : "1px solid var(--hairline)", background: tono === "rojo" ? C_ROJO.bg : "var(--surface)", color: tono === "rojo" ? C_ROJO.color : "var(--text-2)" }}>{tx}</button>;
    const fechaCierre = (p) => p.conta?.cerradoAt ? new Date(p.conta.cerradoAt).toLocaleDateString("es-HN", { timeZone: "America/Tegucigalpa", day: "numeric", month: "short", year: "numeric" }) : "—";

    const tarjeta = (p) => {
      const tc = TIPO_C[tipoDe(p)];
      return <div key={p.id} className="gt-vidrio" style={{ padding: isMobile ? "13px 14px" : "14px 18px", display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) auto", gap: isMobile ? 12 : 18, alignItems: "center" }}>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".02em" }}>{p.codigo || "—"}</span>
            <span style={{ padding: "2px 10px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: tc.c.color, background: tc.c.bg, whiteSpace: "nowrap" }}>{tc.l}</span>
            <span style={{ fontSize: 10.5, color: "var(--text-3)" }}>cerró {p.conta?.cerradoPor || "—"} · {fechaCierre(p)}</span>
            <span style={{ marginLeft: "auto", font: "800 15px/1 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{fmtL(p.amount)}</span>
          </div>
          <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", wordBreak: "break-word" }}>{p.provider}</div>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.description}</div>
          {p.conta?.legacy && p.conta?.nota && <div style={{ fontSize: 11, color: "var(--text-3)", fontStyle: "italic" }}>{p.conta.nota}</div>}
        </div>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", justifyContent: isMobile ? "flex-start" : "flex-end" }}>
          {p.conta?.facturaFile?.fileId && boton("Factura", () => verArchivo(p.conta.facturaFile))}
          {p.conta?.fileId && boton("Paquete", () => verArchivo({ fileId: p.conta.fileId, type: p.conta.type }))}
          {boton("PDF", () => imprimirPaqueteConta(p), "ghost", "Re-descargar el paquete de cierre")}
          {boton("Ver solicitud", () => setModal({ t: "detail", d: p }))}
          {(isAdmin || isAsistenteCompras) && boton("Reabrir", () => reabrirCierreConta(p), "rojo", "Vuelve a Por cerrar contable")}
          {puedeBorrarSolicitud && boton("🗑", () => borrarSolicitudCompleta(p), "rojo", "Borrar esta solicitud por completo (solo vos)")}
        </div>
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      {volverAccounting()}
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: lista.length, l: "cerradas", c: C_VERDE.color },
          { v: fmtL(total), l: "monto cerrado" },
          { v: grupos.length, l: "proyectos" },
          { v: lista.filter(p => tipoDe(p) === "factura").length, l: "con factura" },
          { v: lista.filter(p => tipoDe(p) === "paquete").length, l: "paquete completo" },
          { v: lista.filter(p => tipoDe(p) === "rezagada").length, l: "rezagadas" },
        ].map((x, i, arr) => (
          <div key={x.l} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9 }}>Cerradas en</span>
        <select value={cerrMes} onChange={e => setCerrMes(e.target.value)} style={{ ...SELECT, fontWeight: cerrMes ? 700 : 400 }}>
          <option value="">Todos los meses</option>
          {meses.map(m => <option key={m} value={m}>{mesLbl(m)}</option>)}
        </select>
        <select value={cerrProy} onChange={e => setCerrProy(e.target.value)} style={{ ...SELECT, background: cerrProy ? "rgba(232,118,45,.08)" : "var(--surface)", fontWeight: cerrProy ? 700 : 400 }}>
          <option value="">Todos los proyectos</option>
          {proyectosDisponibles.map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}
        </select>
        <select value={cerrQuien} onChange={e => setCerrQuien(e.target.value)} style={{ ...SELECT, fontWeight: cerrQuien ? 700 : 400 }}>
          <option value="">Cerró: todos</option>
          {quienes.map(n => <option key={n} value={n}>Cerró: {n}</option>)}
        </select>
        {!cerrProy && grupos.length > 1 && (todosAbiertos
          ? pill("Compactar todo", false, () => abrirCerr([]))
          : pill("Expandir todo", false, () => abrirCerr(grupos.map(g => g.proyecto))))}
        {(cerrMes || cerrProy || cerrQ || cerrQuien) && <Btn small variant="ghost" onClick={() => { setCerrMes(""); setCerrProy(""); setCerrQ(""); setCerrQuien(""); }}>Limpiar</Btn>}
        <input value={cerrQ} onChange={e => setCerrQ(e.target.value)} placeholder="Buscar código, proveedor, quién cerró…"
          style={{ flex: "0 1 250px", minWidth: 150, marginLeft: "auto", padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", outline: "none", background: "var(--surface)" }} />
      </div>
      {lista.length === 0
        ? <div className="gt-vidrio" style={{ padding: "44px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>
            {todas.length === 0 ? "Todavía no hay compras cerradas contablemente." : "Ninguna coincide con los filtros."}
          </div>
        : grupos.map(g => {
            const abierto = estaAbierto(g.proyecto);
            return <div key={g.proyecto} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
              <div className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} aria-expanded={abierto} aria-label={`${abierto ? "Compactar" : "Abrir"} ${g.proyecto}`}
                onClick={() => toggleGrupo(g.proyecto)}
                onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggleGrupo(g.proyecto); } }}
                style={{ padding: isMobile ? "11px 14px" : "11px 18px", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: abierto ? "rgba(232,118,45,.05)" : undefined }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden
                  style={{ color: "var(--text-3)", flexShrink: 0, transform: abierto ? "rotate(90deg)" : "none", transition: "transform .18s var(--curva)" }}><path d="M9 18l6-6-6-6" /></svg>
                <span style={{ font: "800 13px/1.2 var(--sans)", color: "var(--text)", letterSpacing: ".01em", minWidth: 0, wordBreak: "break-word" }}>{g.proyecto}</span>
                <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>{g.items.length} cerrada{g.items.length === 1 ? "" : "s"}</span>
                <span style={{ marginLeft: "auto", font: "800 14px/1 var(--display)", color: C_VERDE.color, whiteSpace: "nowrap" }}>{fmtL(g.monto)}</span>
              </div>
              {abierto && g.items.map(tarjeta)}
            </div>;
          })}
    </div>;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // POR CERRAR CONTABLE — rediseño 28-sep-2026 (pedido de Gerson: "feo,
  // desordenado, nada user friendly — mismas funciones con la estética de los
  // demás, cajitas de vidrio y mismos colores"). Mismo patrón que Por
  // coordinar / Entregas de proveedor: tira resumen, filtros, grupos
  // COMPACTABLES por proyecto (`contaAbiertos` en localStorage, preferencia de
  // pantalla) y tarjetas-fila con la acción a la derecha.
  // La LÓGICA no cambió: `clasificar` (lista · falta_logistica ·
  // falta_proveedor · en_camino · cerrada), el filtro por mes de PAGO, el
  // botón "Sin ficha de Logística (N)" de todos los meses, el responsable de
  // cierre editable en la tarjeta, uploadPaqueteConta (factura o paquete),
  // imprimirPaqueteConta, rezagadas y borrar. Lo único que cambió de fondo:
  // quién ve TODO — ahora solo Gerson (admin) y la Lic. Carolina (tesorería);
  // los demás ven las suyas y las sin asignar.
  // ═══════════════════════════════════════════════════════════════════════════
  // ── Clasificación del cierre contable (compartida por Por cerrar y la
  // entrada de Accounting, así los números de las dos cuadran) ──
  // Entra: pagada/finalizada con un CAMINO decidido (despacho de logística,
  // entrega del proveedor, ficha adjunta o cerrada sin ficha). Las que siguen
  // sin decidir viven en Por coordinar.
  const despachoDeConta = (purchaseId) => despachos.find(d => d.sourcePurchaseId === purchaseId);
  const clasificarConta = (p) => {
    if (p.status !== "pagado" && p.status !== "finalizado") return null;
    if (yaCerradaConta(p)) return "cerrada";
    if (p.deliveryStatus === "ficha_adjunta") return "lista";
    if (p.deliveryStatus === "cerrado") return "lista"; // sin ficha (servicio/renta)
    if (p.deliveryStatus === "entrega_proveedor") return "falta_proveedor";
    const d = despachoDeConta(p.id);
    if (d) return (d.estado === "entregado" || d.estado === "cerrado") ? "falta_logistica" : "en_camino";
    return null; // sin camino decidido → sigue en Por coordinar
  };
  // ── QUIÉN VE QUÉ (28-sep-2026: "solo la Lic. Carolina y yo las vemos
  // todas") — cada quien ve las compras donde ÉL es el responsable de cierre
  // más las SIN ASIGNAR (para que nada quede invisible). Gerson y Carolina
  // ven todas, con selector por responsable.
  const esSupervisorConta = isAdmin || isTesoreria;
  // 16-nov-2026 (Gerson): Heydee e Isaac entran de VISOR para cerrar con
  // Contabilidad el atraso de facturas — necesitan ver TODAS las compras por
  // cerrar y cerradas (solo miran y bajan el paquete; no cierran ni asignan).
  // 9-dic-2026 (Gerson): Jorge (recepcion) también ve TODAS en Accounting, como Heydee e Isaac.
  const veTodasConta = esSupervisorConta || isVisorCompras || isRecepcion;
  const esMiaConta = (z) => !z.cierreResponsable || z.cierreResponsable === userName;

  const renderConta = () => {
    const despachoDe = despachoDeConta;
    const clasificar = clasificarConta;
    const paraMi = (z) => veTodasConta
      ? (!contaResp || (contaResp === "__sin__" ? !z.cierreResponsable : z.cierreResponsable === contaResp))
      : esMiaConta(z);
    const RESP_OPCIONES = [...new Set(USERS.map(u2 => u2.label))].sort();
    const mesDe = (x) => String(x.paidAt || x.createdAt || "").slice(0, 7);
    const mesesDisponibles = [...new Set(cp.filter(x => clasificar(x)).map(mesDe).filter(Boolean))].sort().reverse();
    const soloSinFicha = contaSoloSinFicha;
    const enMes = (x) => soloSinFicha || !contaMes || mesDe(x) === contaMes;
    const nSinFichaTodas = cp.filter(paraMi).filter(p => clasificar(p) === "falta_logistica").length;
    const puedeCerrarConta = isAdmin || isAsistenteCompras || isCostos;

    // Días desde el pago (solo FECHAS — paidAt es medianoche UTC)
    const hoyL = hoyISO();
    const diasDesdePago = (p) => {
      const y = String(p.paidAt || p.paymentDate || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(y)) return null;
      return Math.max(0, Math.floor((Date.parse(hoyL + "T00:00:00Z") - Date.parse(y + "T00:00:00Z")) / 86400000));
    };

    // Base del mes (y responsable) ANTES de los filtros de tipo/proyecto/texto:
    // de ahí salen los contadores de la tira y el selector de proyecto.
    const base = [];
    let cerradasMes = 0;
    cp.filter(enMes).filter(paraMi).forEach(p => {
      const t = clasificar(p);
      if (!t) return;
      if (t === "cerrada") { cerradasMes++; return; }
      if (soloSinFicha && t !== "falta_logistica") return;
      base.push({ p, t });
    });
    const cuenta = (t) => base.filter(x => x.t === t).length;
    const proyectosDisponibles = (() => {
      const m = {};
      base.forEach(({ p }) => { const k = p.projectCode || "SIN PROYECTO"; m[k] = (m[k] || 0) + 1; });
      return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0], "es", { sensitivity: "base" }));
    })();
    const txt = contaQ.trim().toLowerCase();
    const filas = base
      .filter(x => !contaTipo || x.t === contaTipo)
      .filter(x => !contaProy || (x.p.projectCode || "SIN PROYECTO") === contaProy)
      .filter(x => !txt || [x.p.codigo, x.p.provider, x.p.description, x.p.projectCode, x.p.cierreResponsable].some(v => String(v || "").toLowerCase().includes(txt)));
    const monto = filas.reduce((s, x) => s + (Number(x.p.amount) || 0), 0);

    // Dentro del proyecto: lo que se puede cerrar YA primero, después lo que
    // está trabado; y en cada tipo la que más lleva pagada.
    const ORDEN_T = { lista: 0, falta_logistica: 1, falta_proveedor: 2, en_camino: 3 };
    const orden = (a, b) => ORDEN_T[a.t] - ORDEN_T[b.t] || (diasDesdePago(b.p) ?? -1) - (diasDesdePago(a.p) ?? -1);
    const grupos = (() => {
      const m = {};
      filas.forEach(x => { const k = x.p.projectCode || "SIN PROYECTO"; (m[k] = m[k] || []).push(x); });
      return Object.entries(m).map(([proyecto, items]) => ({
        proyecto, items: items.slice().sort(orden),
        monto: items.reduce((s, x) => s + (Number(x.p.amount) || 0), 0),
        listas: items.filter(x => x.t === "lista").length,
        sinFicha: items.filter(x => x.t === "falta_logistica").length,
      })).sort((a, b) => (a.proyecto === "SIN PROYECTO") - (b.proyecto === "SIN PROYECTO") || a.proyecto.localeCompare(b.proyecto, "es", { sensitivity: "base" }));
    })();
    const estaAbierto = (proy) => !!contaProy || contaAbiertos.includes(proy);
    const todosAbiertos = grupos.length > 0 && grupos.every(g => contaAbiertos.includes(g.proyecto));
    const toggleGrupo = (proy) => abrirConta(contaAbiertos.includes(proy) ? contaAbiertos.filter(x => x !== proy) : [...contaAbiertos, proy]);

    const pill = (t, activo, onClick, title) => (
      <button key={t} onClick={onClick} title={title} aria-pressed={activo} style={{
        padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
        border: activo ? "1px solid transparent" : "1px solid var(--hairline)",
        background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)",
        fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
      }}>{t}</button>
    );
    const enlace = (t, onClick, color, title) => (
      <button onClick={onClick} title={title}
        style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: color || "var(--text-3)", cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>{t}</button>
    );
    const SELECT = { padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: "var(--surface)", color: "var(--text-2)", maxWidth: "100%" };
    const mesLbl = (m) => { const [y, mm] = m.split("-").map(Number); const t = new Date(y, mm - 1, 1).toLocaleDateString("es-HN", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };

    // Cómo se ve cada tipo (semáforo de la casa)
    const TIPO = {
      lista:           { l: "Lista para cerrar",           c: C_VERDE },
      falta_logistica: { l: "Sin ficha de Logística",      c: C_ROJO },
      falta_proveedor: { l: "Falta ficha del proveedor",   c: C_AMARILLO },
      en_camino:       { l: "Con Logística",               c: C_AZUL },
    };

    const tarjeta = ({ p, t }) => {
      const d = despachoDe(p.id);
      const dias = diasDesdePago(p);
      const servicio = t === "lista" && p.deliveryStatus === "cerrado" && !p.delivery?.fichaFile;
      const cfg = TIPO[t];
      const chipTxt = t === "lista" ? (servicio ? "Lista · servicio sin ficha" : "Lista · ficha adjunta") : t === "en_camino" ? `Con Logística · ${d?.estado || "pendiente"}` : cfg.l;
      const idF = `conta-fact-${p.id}`, idP = `conta-paq-${p.id}`;
      return <div key={p.id} className="gt-vidrio" style={{
        padding: isMobile ? "13px 14px" : "14px 18px",
        display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) auto",
        gap: isMobile ? 12 : 18, alignItems: "center",
        background: t === "falta_logistica" ? C_ROJO.bg : undefined, borderColor: t === "falta_logistica" ? C_ROJO.borde : undefined,
      }}>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".02em" }}>{p.codigo || "—"}</span>
            <span style={{ padding: "2px 10px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: cfg.c.color, background: t === "falta_logistica" ? "#fff" : cfg.c.bg, whiteSpace: "nowrap" }}>{chipTxt}</span>
            {dias != null && <span style={{ fontSize: 10.5, color: "var(--text-3)" }}>pagada hace {dias} d</span>}
            <span style={{ marginLeft: "auto", font: "800 15px/1 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{fmtL(p.amount)}</span>
          </div>
          <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", wordBreak: "break-word" }}>{p.provider}</div>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.description}</div>
          {t === "falta_logistica" && d?.motorista && <div style={{ fontSize: 11, color: C_ROJO.color, fontWeight: 600 }}>
            La entregó {d.motorista}{d.fechaEjecutada ? ` el ${d.fechaEjecutada}` : ""} — la ficha firmada la tiene Logística.
          </div>}
          {/* Responsable del cierre: editable acá mismo (queda en la bitácora) */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
            <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9 }}>Cierra</span>
            <select value={p.cierreResponsable || ""} disabled={canViewOnly}
              onChange={async (e) => {
                if (canViewOnly) return;
                const v = e.target.value;
                const saved = addAudit({ ...p, cierreResponsable: v }, "cierre_responsable", v ? `Responsable de cierre contable: ${v}` : "Responsable de cierre contable quitado");
                const ok = await updatePurchase(saved);
                if (!ok) alert("⚠️ No se pudo guardar el responsable — reintentá.");
              }}
              style={{ ...SELECT, padding: "4px 9px", fontSize: 11.5, fontWeight: 700, color: p.cierreResponsable ? "var(--text-2)" : C_AMARILLO.color, background: p.cierreResponsable ? "var(--surface)" : C_AMARILLO.bg }}>
              <option value="">— sin asignar —</option>
              {[...new Set([...USERS.map(u2 => u2.label), ...(p.cierreResponsable ? [p.cierreResponsable] : [])])].sort().map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            {enlace("Ver solicitud", () => setModal({ t: "detail", d: p }))}
            {puedeBorrarSolicitud && <>
              {enlace("Cerrar rezagada", () => setRez({ modo: "una", purchase: p, quien: "", otro: "", nota: "" }), "var(--text-faint)", "Cerrar contablemente esta rezagada del flujo anterior (solo vos)")}
              <button onClick={() => borrarSolicitudCompleta(p)} title="Borrar esta solicitud por completo (solo vos)"
                style={{ background: "none", border: "none", padding: 0, fontSize: 11, color: "var(--text-faint)", cursor: "pointer", fontFamily: "inherit" }}>🗑</button>
            </>}
          </div>
        </div>
        {/* La acción que toca según el tipo */}
        <div style={{ display: "flex", flexDirection: "column", gap: 7, alignItems: isMobile ? "stretch" : "flex-end", flexShrink: 0 }}>
          {t === "lista" && <>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap", justifyContent: isMobile ? "flex-start" : "flex-end" }}>
              <button onClick={() => imprimirPaqueteConta(p)} title="Un PDF con portada, checklist y todos los documentos adjuntos"
                style={{ padding: "7px 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-2)", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap" }}>Paquete PDF</button>
              {puedeCerrarConta && <>
                <input type="file" accept=".pdf,image/*" id={idF} style={{ display: "none" }}
                  onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; e.target.value = ""; const ok = await uploadPaqueteConta(p, f, "factura"); if (ok) alert("✅ Factura subida — la compra quedó CERRADA CONTABLEMENTE.\n\nPasó a \"Cerradas\"."); }} />
                <label htmlFor={idF} title="Escaneá la factura que trajo el proveedor — con eso la compra se cierra"
                  style={{ padding: "7px 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: "1px solid transparent", background: ORANGE, color: "#fff", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", display: "inline-block" }}>Subir factura y cerrar</label>
              </>}
            </div>
            {puedeCerrarConta && <>
              <input type="file" accept=".pdf,image/*" id={idP} style={{ display: "none" }}
                onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; e.target.value = ""; const ok = await uploadPaqueteConta(p, f, "paquete"); if (ok) alert("✅ Paquete completo subido — la compra quedó CERRADA CONTABLEMENTE."); }} />
              <label htmlFor={idP} title="Alternativa: subir el paquete entero ya escaneado con todo adentro"
                style={{ fontSize: 11, color: "var(--text-3)", cursor: "pointer", textDecoration: "underline" }}>…o subir el paquete completo escaneado</label>
            </>}
          </>}
          {t === "falta_proveedor" && <button onClick={() => setSec("entregas")}
            style={{ padding: "7px 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${C_AMARILLO.color}44`, background: C_AMARILLO.bg, color: C_AMARILLO.color, fontSize: 12, fontWeight: 800, whiteSpace: "nowrap" }}>Ir a Entregas de proveedor →</button>}
        </div>
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      {volverAccounting()}
      {/* Resumen — cada número filtra (o lleva a su pestaña) */}
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: base.length, l: "por cerrar", c: "var(--naranja-tinta)", on: () => setContaTipo("") },
          { v: fmtL(base.reduce((s, x) => s + (Number(x.p.amount) || 0), 0)), l: "en cierre" },
          { v: cuenta("lista"), l: "listas para cerrar", c: cuenta("lista") ? C_VERDE.color : undefined, on: () => setContaTipo(contaTipo === "lista" ? "" : "lista") },
          { v: cuenta("falta_logistica"), l: "sin ficha de logística", c: cuenta("falta_logistica") ? C_ROJO.color : undefined, on: () => setContaTipo(contaTipo === "falta_logistica" ? "" : "falta_logistica") },
          { v: cuenta("falta_proveedor"), l: "falta ficha proveedor", c: cuenta("falta_proveedor") ? C_AMARILLO.color : undefined, on: () => setContaTipo(contaTipo === "falta_proveedor" ? "" : "falta_proveedor") },
          { v: cerradasMes, l: "cerradas →", on: () => setSec("cerradas") },
        ].map((x, i, arr) => (
          <div key={x.l} onClick={x.on} role={x.on ? "button" : undefined}
            style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0, cursor: x.on ? "pointer" : "default" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 58 : 0 }}>Pagadas en</span>
          <select value={contaMes} disabled={soloSinFicha} onChange={e => setContaMes(e.target.value)} title={soloSinFicha ? "Con \"Sin ficha de Logística\" se ven todos los meses" : undefined}
            style={{ ...SELECT, opacity: soloSinFicha ? .5 : 1, fontWeight: contaMes ? 700 : 400 }}>
            <option value="">Todos los meses</option>
            {[...new Set([...mesesDisponibles, ...(contaMes ? [contaMes] : [])])].sort().reverse().map(m => <option key={m} value={m}>{mesLbl(m)}</option>)}
          </select>
          {nSinFichaTodas > 0 && <button onClick={() => setContaSoloSinFicha(!soloSinFicha)} aria-pressed={soloSinFicha}
            title="Solo las que Logística marcó entregadas SIN subir la ficha — de todos los meses"
            style={{ padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
              border: soloSinFicha ? "1px solid transparent" : `1px solid ${C_ROJO.borde}`, background: soloSinFicha ? C_ROJO.color : C_ROJO.bg, color: soloSinFicha ? "#fff" : C_ROJO.color }}>
            Sin ficha de Logística — todos los meses ({nSinFichaTodas}){soloSinFicha ? " ×" : ""}
          </button>}
          {puedeBorrarSolicitud && <button onClick={() => setRez({ modo: "lote", hasta: "", quien: "", otro: "", nota: "cerradas con conta antes del nuevo flujo" })}
            title="Cerrar de un golpe todas las compras viejas que ya cerraron con conta pero quedaron varadas en el sistema"
            style={{ marginLeft: "auto", padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap", border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-3)" }}>Cerrar rezagadas en lote</button>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 58 : 0 }}>Ver</span>
          {pill(`Todas (${base.length})`, !contaTipo, () => setContaTipo(""))}
          {Object.entries(TIPO).filter(([k]) => cuenta(k) || contaTipo === k).map(([k, v]) => pill(`${v.l} (${cuenta(k)})`, contaTipo === k, () => setContaTipo(contaTipo === k ? "" : k)))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, minWidth: isMobile ? 58 : 0 }}>Proyecto</span>
          <select value={contaProy} onChange={e => setContaProy(e.target.value)} style={{ ...SELECT, background: contaProy ? "rgba(232,118,45,.08)" : "var(--surface)", fontWeight: contaProy ? 700 : 400 }}>
            <option value="">Todos los proyectos</option>
            {proyectosDisponibles.map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}
          </select>
          {veTodasConta
            ? <select value={contaResp} onChange={e => setContaResp(e.target.value)} style={{ ...SELECT, background: contaResp ? "rgba(232,118,45,.08)" : "var(--surface)", fontWeight: contaResp ? 700 : 400 }}>
                <option value="">Cierra: todos</option>
                <option value="__sin__">Cierra: sin asignar</option>
                {RESP_OPCIONES.map(n => <option key={n} value={n}>Cierra: {n}</option>)}
              </select>
            : <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>Ves las tuyas y las sin asignar</span>}
          {!contaProy && grupos.length > 1 && (todosAbiertos
            ? pill("Compactar todo", false, () => abrirConta([]), "Dejar solo la fila de cada proyecto")
            : pill("Expandir todo", false, () => abrirConta(grupos.map(g => g.proyecto)), "Abrir todos los proyectos"))}
          {(contaProy || contaQ || contaTipo || contaResp || soloSinFicha) && <Btn small variant="ghost" onClick={() => { setContaProy(""); setContaQ(""); setContaTipo(""); setContaResp(""); setContaSoloSinFicha(false); }}>Limpiar</Btn>}
          <input value={contaQ} onChange={e => setContaQ(e.target.value)} placeholder="Buscar código, proveedor, responsable…"
            style={{ flex: "0 1 250px", minWidth: 150, marginLeft: "auto", padding: "6px 11px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", outline: "none", background: "var(--surface)" }} />
        </div>
      </div>

      {/* Los grupos por proyecto */}
      {filas.length === 0
        ? <div className="gt-vidrio" style={{ padding: "44px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>
            {base.length === 0 ? "Nada por cerrar contablemente con este mes. Probá con \"Todos los meses\"." : "Nada con estos filtros."}
          </div>
        : <>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", padding: "0 4px" }}>{filas.length} compra{filas.length === 1 ? "" : "s"} · {fmtL(monto)}</div>
          {grupos.map(g => {
            const abierto = estaAbierto(g.proyecto);
            return <div key={g.proyecto} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
              <div className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0} aria-expanded={abierto}
                aria-label={`${abierto ? "Compactar" : "Abrir"} ${g.proyecto}`}
                onClick={() => toggleGrupo(g.proyecto)}
                onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggleGrupo(g.proyecto); } }}
                style={{ padding: isMobile ? "11px 14px" : "11px 18px", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: abierto ? "rgba(232,118,45,.05)" : undefined }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden
                  style={{ color: "var(--text-3)", flexShrink: 0, transform: abierto ? "rotate(90deg)" : "none", transition: "transform .18s var(--curva)" }}><path d="M9 18l6-6-6-6" /></svg>
                <span style={{ font: "800 13px/1.2 var(--sans)", color: "var(--text)", letterSpacing: ".01em", minWidth: 0, wordBreak: "break-word" }}>{g.proyecto}</span>
                <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>{g.items.length} por cerrar</span>
                <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  {g.listas > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, color: C_VERDE.color, whiteSpace: "nowrap" }}>{g.listas} lista{g.listas === 1 ? "" : "s"}</span>}
                  {g.sinFicha > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, color: C_ROJO.color, whiteSpace: "nowrap" }}>{g.sinFicha} sin ficha</span>}
                  <span style={{ font: "800 14px/1 var(--display)", color: "var(--naranja-tinta)", whiteSpace: "nowrap" }}>{fmtL(g.monto)}</span>
                </span>
              </div>
              {abierto && g.items.map(tarjeta)}
            </div>;
          })}
        </>}
    </div>;
  };

  // ═════════════════════════════════════════════════════════════════════════
  // PRIORIDADES (18-sep-2026, pedido de Gerson)
  // Reemplaza el Excel gigante que Finanzas le armaba a mano a Tesorería:
  // acá agregan las solicitudes YA CARGADAS y las ordenan por urgencia. La
  // Lic. Carolina paga de arriba hacia abajo mientras tenga fondos y, con un
  // click en cualquier tarjeta, cae directo en esa solicitud.
  // El orden del array ES la prioridad. Ver `sPri` para el guardado.
  // ═════════════════════════════════════════════════════════════════════════

  // Lleva a la solicitud en la pestaña Solicitudes y le abre el detalle.
  // Limpia los filtros para que la fila quede visible detrás del modal (si no,
  // al cerrar podía caer en una vista donde esa solicitud está filtrada).
  // Al CERRAR la solicitud se vuelve a la pestaña de donde vino (25-sep-2026,
  // pedido de la Lic. Carolina: "cuando la cierro quiero volver a estar en
  // Prioridades, no quedar en Solicitudes"). Vale para Prioridades, Cuentas
  // por pagar y Calendario: si en el detalle abre el pago y lo registra, al
  // cerrarse ese modal también regresa.
  const irASolicitud = (p) => {
    if (sec !== "list") volverARef.current = sec;
    setFilter({ ver: "todas", project: "", provider: "", mes: "" });
    setListOrden("estado");
    setSec("list");
    setModal({ t: "detail", d: p });
  };

  // Reordena SOLO las entradas visibles (las de la otra empresa conservan su
  // posición global exacta): se recorre el array completo y cada hueco que
  // ocupaba una entrada visible se vuelve a llenar con la cola reordenada.
  const reordenarVisibles = (nuevosVisibles) => {
    const ids = new Set(nuevosVisibles.map(x => x.id));
    const cola = [...nuevosVisibles];
    return prioridades.map(e => ids.has(e.id) ? cola.shift() : e);
  };

  const renderPrioridades = () => {
    const porIdGlobal = new Map(purchases.map(p => [p.id, p]));
    // Entradas de ESTA empresa cuya solicitud todavía existe.
    const visibles = prioridades.map(e => ({ e, p: porIdGlobal.get(e.id) })).filter(x => x.p && x.p.company === co);
    const pendientes = visibles.filter(x => !esPagada(x.p));
    const pagadas = visibles.filter(x => esPagada(x.p));
    // Basura: entradas de solicitudes borradas (de cualquier empresa).
    const huerfanas = prioridades.filter(e => !porIdGlobal.has(e.id));

    // Abonos (17-oct-2026): de una solicitud abonada solo cuenta lo que falta.
    // Pago parcial (11-nov-2026): de una cuenta que se paga por pedidos, solo lo pedido.
    const total = pendientes.reduce((s, x) => s + aPagarAhoraDe(x.p), 0);
    const nUrg = pendientes.filter(x => x.e.urgente).length;
    const nVenc = pendientes.filter(x => estaVencida(x.p)).length;

    const mover = (id, delta) => {
      const orden = pendientes.map(x => x.e);
      const i = orden.findIndex(e => e.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= orden.length) return;
      const copia = [...orden];
      [copia[i], copia[j]] = [copia[j], copia[i]];
      sPri(reordenarVisibles([...copia, ...pagadas.map(x => x.e)]));
    };
    const soltarEn = (destino) => {
      if (priDrag == null || priDrag === destino) { setPriDrag(null); return; }
      const orden = pendientes.map(x => x.e);
      const copia = [...orden];
      const [movida] = copia.splice(priDrag, 1);
      copia.splice(destino, 0, movida);
      setPriDrag(null);
      sPri(reordenarVisibles([...copia, ...pagadas.map(x => x.e)]));
    };
    const toggleUrgente = (id) => sPri(prioridades.map(e => e.id === id ? { ...e, urgente: !e.urgente } : e));
    const quitar = (id) => sPri(prioridades.filter(e => e.id !== id));
    const limpiar = () => {
      const fuera = new Set([...pagadas.map(x => x.e.id), ...huerfanas.map(e => e.id)]);
      if (!fuera.size) return;
      if (!confirm(`¿Quitar ${fuera.size} solicitud(es) ya pagadas de la lista?`)) return;
      sPri(prioridades.filter(e => !fuera.has(e.id)));
    };

    // FECHA DE PAGO REQUERIDA (21-sep-2026, pedido de Gerson): hasta cuándo
    // aguanta. Se compara como STRING YYYY-MM-DD contra hoy LOCAL — `new Date`
    // sobre una fecha pura es medianoche UTC y en Honduras corría un día.
    const hoyLocal = new Date().toLocaleDateString("en-CA");
    const setFechaReq = (id, v) => sPri(prioridades.map(en => en.id === id ? { ...en, fechaRequerida: v || "" } : en));
    const estadoFecha = (fr) => {
      if (!fr) return null;
      if (fr < hoyLocal) {
        const d = Math.round((Date.parse(hoyLocal + "T00:00:00Z") - Date.parse(fr + "T00:00:00Z")) / 86400000);
        return { txt: d === 1 ? "Se pasó 1 día" : `Se pasó ${d} días`, c: C_ROJO };
      }
      if (fr === hoyLocal) return { txt: "Pagar hoy", c: C_ULTRA };
      const d = Math.round((Date.parse(fr + "T00:00:00Z") - Date.parse(hoyLocal + "T00:00:00Z")) / 86400000);
      return { txt: d === 1 ? "Mañana" : `En ${d} días`, c: d <= 3 ? C_AMARILLO : C_GRIS };
    };

    const chip = (txt, c) => <span style={{ display: "inline-flex", alignItems: "center", padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: c.color, background: c.bg, whiteSpace: "nowrap", letterSpacing: ".01em" }}>{txt}</span>;

    const iconBtn = (txt, onClick, title, activo) => <button
      type="button" title={title} aria-label={title}
      onClick={(ev) => { ev.stopPropagation(); onClick(); }}
      disabled={priSaving}
      style={{
        width: 30, height: 30, borderRadius: 9, cursor: priSaving ? "wait" : "pointer",
        border: `1px solid ${activo ? "transparent" : "var(--hairline)"}`,
        background: activo ? ORANGE_DARK : "var(--surface)",
        color: activo ? "#fff" : "var(--text-3)",
        fontSize: 13, fontWeight: 800, fontFamily: "inherit", lineHeight: 1,
        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}>{txt}</button>;

    const tarjeta = (x, i) => {
      const { e, p } = x;
      const venc = estaVencida(p);
      const dias = diasEsperandoPago(p);
      // El rojo de "vencida" manda sobre el naranja de "urgente": es un hecho,
      // no una decisión. Los dos chips igual se muestran.
      const tono = venc ? C_ROJO : e.urgente ? C_ULTRA : null;
      return <div
        key={e.id}
        className="gt-vidrio gt-vidrio-hover"
        role="button" tabIndex={0}
        aria-label={`Abrir solicitud ${p.codigo || p.provider}`}
        draggable={canEditPri && !isMobile}
        onDragStart={() => setPriDrag(i)}
        onDragOver={(ev) => { if (priDrag != null) ev.preventDefault(); }}
        onDrop={(ev) => { ev.preventDefault(); soltarEn(i); }}
        onDragEnd={() => setPriDrag(null)}
        onClick={() => irASolicitud(p)}
        onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); irASolicitud(p); } }}
        style={{
          padding: isMobile ? "12px 14px" : "13px 18px",
          display: "grid",
          gridTemplateColumns: isMobile ? "34px minmax(0,1fr)" : "38px minmax(0,1fr) auto auto",
          alignItems: "center",
          gap: isMobile ? 10 : 16,
          cursor: "pointer",
          background: tono ? tono.bg : undefined,
          borderColor: tono ? tono.borde : undefined,
          opacity: priDrag === i ? 0.45 : 1,
          transition: "opacity .15s",
        }}>
        {/* Puesto en la cola */}
        <div style={{ font: "800 17px/1 var(--mono, ui-monospace)", color: tono ? tono.color : "var(--text-3)", fontVariantNumeric: "tabular-nums", textAlign: "center" }}>
          {String(i + 1).padStart(2, "0")}
        </div>
        {/* Qué es */}
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".02em" }}>{p.codigo || "—"}</span>
            <Badge color={cc.color}>{p.projectCode}</Badge>
            {e.urgente && chip("Urgente", C_ULTRA)}
            {venc && chip("Vencida", C_ROJO)}
            {(() => { const ef = estadoFecha(e.fechaRequerida); return ef ? chip(`${fmtCorta(e.fechaRequerida)} · ${ef.txt}`, ef.c) : null; })()}
          </div>
          <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.provider}</div>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.description}</div>
          {/* Quién la puso en la cola (21-sep-2026, pedido de Gerson: "si
              Arturo la puso en prioridad que salga que fue él"). */}
          {e.addedBy && <div style={{ fontSize: 10.5, color: "var(--text-3)" }}>la priorizó {e.addedBy}</div>}
          {isMobile && <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 3 }}>
            <span style={{ font: "800 15px/1 var(--display)", color: "var(--text)" }}>{fmtL(aPagarAhoraDe(p))}</span>
            {usaPagosParciales(p)
              ? <span style={{ fontSize: 11, color: "#A94E16", fontWeight: 700 }}>{pagoSolicitadoDe(p) ? `pedido de ${fmtL(p.amount)}` : "sin pago pedido"}</span>
              : esAbonoParcial(p) && <span style={{ fontSize: 11, color: C_AMARILLO.color, fontWeight: 700 }}>falta de {fmtL(p.amount)}</span>}
            <span style={{ fontSize: 11, color: venc ? C_ROJO.color : "var(--text-3)", fontWeight: venc ? 800 : 500 }}>{dias != null ? `${dias} días` : ""}</span>
          </div>}
        </div>
        {/* Cuánto y desde cuándo */}
        {!isMobile && <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
          <div style={{ font: "800 16px/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{fmtL(aPagarAhoraDe(p))}</div>
          {usaPagosParciales(p)
            ? <div style={{ fontSize: 10.5, marginTop: 2, color: "#A94E16", fontWeight: 700 }}>{pagoSolicitadoDe(p) ? `pedido de la cuenta de ${fmtL(p.amount)}` : `sin pago pedido · falta ${fmtL(saldoDe(p))}`}</div>
            : esAbonoParcial(p) && <div style={{ fontSize: 10.5, marginTop: 2, color: C_AMARILLO.color, fontWeight: 700 }}>falta de {fmtL(p.amount)} · abonado {fmtL(totalAbonado(p))}</div>}
          <div style={{ fontSize: 10.5, marginTop: 3, color: venc ? C_ROJO.color : "var(--text-3)", fontWeight: venc ? 800 : 500 }}>
            {dias != null ? `esperando ${dias} días` : "—"}
          </div>
        </div>}
        {/* Acciones */}
        {canEditPri && <div onClick={ev => ev.stopPropagation()} style={{ display: "flex", alignItems: "center", gap: 5, gridColumn: isMobile ? "1 / -1" : undefined, justifyContent: isMobile ? "flex-end" : undefined, flexWrap: "wrap" }}>
          {/* Hasta cuándo aguanta esta solicitud */}
          <input type="date" value={e.fechaRequerida || ""} onChange={ev => setFechaReq(e.id, ev.target.value)}
            title="Fecha de pago requerida" aria-label={`Fecha de pago requerida de ${p.codigo || p.provider}`} disabled={priSaving}
            style={{ padding: "5px 8px", border: "1px solid var(--hairline)", borderRadius: 9, fontSize: 11, fontFamily: "inherit", background: "var(--surface)", color: "var(--text-2)", colorScheme: "light" }} />
          {iconBtn("↑", () => mover(e.id, -1), "Subir")}
          {iconBtn("↓", () => mover(e.id, 1), "Bajar")}
          {iconBtn("!", () => toggleUrgente(e.id), e.urgente ? "Quitar urgente" : "Marcar urgente", e.urgente)}
          {iconBtn("✕", () => quitar(e.id), "Quitar de la lista")}
        </div>}
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      {/* Resumen */}
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: pendientes.length, l: "en la cola" },
          { v: fmtL(total), l: "por pagar", c: "var(--naranja-tinta)" },
          { v: nUrg, l: "urgentes", c: nUrg ? C_ULTRA.color : undefined },
          { v: nVenc, l: "vencidas", c: nVenc ? C_ROJO.color : undefined },
        ].map((x, i, arr) => (
          <div key={x.l} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 40%" : 1, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>

      {/* Acciones */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, color: "var(--text-3)" }}>
          {isTesoreria ? "Pagá de arriba hacia abajo. Click en una tarjeta para abrirla." : "Arrastrá o usá ↑ ↓ para ordenar. Click en una tarjeta para abrirla."}
        </span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {priSaving && <span style={{ fontSize: 11.5, color: "var(--naranja-tinta)", fontWeight: 700 }}>Guardando…</span>}
          {canEditPri && (pagadas.length > 0 || huerfanas.length > 0) && <Btn small variant="ghost" onClick={limpiar}>Quitar pagadas ({pagadas.length + huerfanas.length})</Btn>}
          {canEditPri && <Btn variant="primary" onClick={() => setPriModal({ t: "add" })}>+ Agregar solicitudes</Btn>}
        </div>
      </div>

      {/* La cola */}
      {pendientes.length === 0
        ? <div className="gt-vidrio" style={{ padding: "38px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 13.5 }}>
            La cola está vacía.{canEditPri ? " Agregá las solicitudes que Tesorería debe pagar primero." : ""}
          </div>
        : <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>{pendientes.map(tarjeta)}</div>}

      {/* Ya pagadas — se quedan a la vista para saber por dónde va la semana */}
      {pagadas.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
        <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 4 }}>Ya pagadas ({pagadas.length})</div>
        {pagadas.map(({ e, p }) => <div key={e.id} className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0}
          onClick={() => irASolicitud(p)} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); irASolicitud(p); } }}
          style={{ padding: "10px 18px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer", background: C_VERDE.bg, borderColor: "rgba(23,114,67,.18)", flexWrap: "wrap" }}>
          <span style={{ color: C_VERDE.color, fontWeight: 800, fontSize: 14 }}>✓</span>
          <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: C_VERDE.color }}>{p.codigo || "—"}</span>
          <span style={{ font: "700 13px/1 var(--sans)", color: "var(--text-2)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.provider}</span>
          <span style={{ font: "700 13px/1 var(--sans)", color: C_VERDE.color }}>{fmtL(p.amount)}</span>
        </div>)}
      </div>}
    </div>;
  };

  // Modal para agregar solicitudes a la cola: solo lo NO pagado que todavía no
  // está en la lista, con buscador y check múltiple.
  const renderPriModal = () => {
    if (!priModal || priModal.t !== "add") return null;
    return <PrioridadAddModal
      candidatas={cp.filter(p => !esPagada(p) && !esBorradorSupply(p) && !prioridades.some(e => e.id === p.id))}
      ccColor={cc.color}
      onClose={() => setPriModal(null)}
      onAdd={async (ids) => {
        const ahora = new Date().toISOString();
        const ok = await sPri([...prioridades, ...ids.map(id => ({ id, urgente: false, addedBy: userName || "", createdAt: ahora }))]);
        if (ok) setPriModal(null);
      }}
    />;
  };

  // ═════════════════════════════════════════════════════════════════════════
  // CUENTAS POR PAGAR (21-sep-2026, pedido de Gerson)
  // ═════════════════════════════════════════════════════════════════════════
  // Christian le CALENDARIZA los pagos a Tesorería. Dos casos:
  //   · Las compras grandes que el proveedor nos dio a CRÉDITO (marcadas en la
  //     solicitud como "un solo pago" o "plan de pagos").
  //   · Las que simplemente PUEDEN ESPERAR y no entran en Prioridades.
  // Diferencia con Prioridades: allá el orden del array es la cola de urgencia;
  // acá manda la FECHA — es un calendario, no una cola.
  //
  // ABONOS (21-sep-2026): una entrada de `cp-cxp` es UN PAGO PROGRAMADO, no una
  // solicitud. Una solicitud a "plan de pagos" tiene VARIAS entradas (ej. una
  // de L 800,000 abonada en 3 partes). Por eso `id` es el id del abono y
  // `purchaseId` apunta a la solicitud — `sListaPropia` mergea por `id`, así
  // que cada abono viaja solo. Las de pago único llevan una sola entrada con
  // el monto completo.
  const cxpDe = (purchaseId) => cxp.filter(e => e.purchaseId === purchaseId);
  const cxpProgramado = (purchaseId) => cxpDe(purchaseId).reduce((s, e) => s + (Number(e.monto) || 0), 0);

  const renderCxp = () => {
    const porIdGlobal = new Map(purchases.map(p => [p.id, p]));
    const visibles = cxp.map(e => ({ e, p: porIdGlobal.get(e.purchaseId) })).filter(x => x.p && x.p.company === co);
    const pendientes = visibles.filter(x => !esPagada(x.p));
    const pagadas = visibles.filter(x => esPagada(x.p));
    const huerfanas = cxp.filter(e => !porIdGlobal.has(e.purchaseId));

    // Créditos aprobados a los que todavía les falta programar plata: el hueco
    // que esta pestaña existe para tapar.
    const sinProgramar = cp.filter(p => p.condicionPago === "credito" && !esPagada(p) && p.status !== "borrador"
      && cxpProgramado(p.id) < (Number(p.amount) || 0) - 0.005);

    const hoyL = new Date().toLocaleDateString("en-CA");
    const finSemana = (() => { const d = new Date(); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow + 6); return d.toLocaleDateString("en-CA"); })();
    const finMes = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).toLocaleDateString("en-CA"); })();

    const clase = (f) => !f ? "sinfecha" : f < hoyL ? "vencidas" : f <= finSemana ? "semana" : f <= finMes ? "mes" : "despues";
    const FILTROS = [
      { k: "todas", label: "Todos" },
      { k: "vencidas", label: "Se pasaron" },
      { k: "semana", label: "Esta semana" },
      { k: "mes", label: "Este mes" },
      { k: "despues", label: "Más adelante" },
    ];
    const cuenta = (k) => k === "todas" ? pendientes.length : pendientes.filter(x => clase(x.e.fecha) === k).length;
    const filas = cxpFiltro === "todas" ? pendientes : pendientes.filter(x => clase(x.e.fecha) === cxpFiltro);

    const totalDe = (arr) => arr.reduce((s, x) => s + (Number(x.e.monto) || 0), 0);
    const nVencidas = pendientes.filter(x => clase(x.e.fecha) === "vencidas").length;

    const setFecha = (id, v) => sCxp(cxp.map(en => en.id === id ? { ...en, fecha: v || "" } : en));
    const setMonto = (id, v) => sCxp(cxp.map(en => en.id === id ? { ...en, monto: Number(v) || 0 } : en));
    const quitar = (id) => sCxp(cxp.filter(en => en.id !== id));
    const limpiar = () => {
      const fuera = new Set([...pagadas.map(x => x.e.id), ...huerfanas.map(e => e.id)]);
      if (!fuera.size) return;
      if (!confirm(`¿Quitar ${fuera.size} pago(s) de solicitudes ya pagadas de la programación?`)) return;
      sCxp(cxp.filter(en => !fuera.has(en.id)));
    };
    const aPrioridades = (p) => {
      if (prioridades.some(en => en.id === p.id)) { setSec("prioridades"); return; }
      sPri([...prioridades, { id: p.id, urgente: false, addedBy: userName || "", createdAt: new Date().toISOString() }]);
      setSec("prioridades");
    };

    // Agrupado por fecha de pago; sin fecha al final.
    const grupos = (() => {
      const m = {};
      filas.forEach(x => { const k = x.e.fecha || "—"; (m[k] = m[k] || []).push(x); });
      return Object.keys(m).sort((a, b) => a === "—" ? 1 : b === "—" ? -1 : a.localeCompare(b))
        .map(f => ({ fecha: f, items: m[f].slice().sort((a, b) => (Number(b.e.monto) || 0) - (Number(a.e.monto) || 0)) }));
    })();

    const pill = (t, activo, onClick, n) => (
      <button key={t} onClick={onClick} aria-pressed={activo} style={{
        padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
        border: activo ? "1px solid transparent" : "1px solid var(--hairline)",
        background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)",
        fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 6,
      }}>{t}{n != null && <span style={{ fontSize: 10.5, opacity: activo ? .85 : .6, fontVariantNumeric: "tabular-nums" }}>{n}</span>}</button>
    );

    const tarjeta = ({ e, p }) => {
      const cl = clase(e.fecha);
      const tono = cl === "vencidas" ? C_ROJO : cl === "semana" ? C_ULTRA : null;
      const enPri = prioridades.some(x => x.id === p.id);
      const abonos = cxpDe(p.id);
      const plan = p.condicionPago === "credito" && p.tipoCredito === "plan";
      const nAbono = plan ? abonos.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).findIndex(a => a.id === e.id) + 1 : 0;
      const programado = cxpProgramado(p.id);
      const parcial = (Number(e.monto) || 0) < (Number(p.amount) || 0) - 0.005;
      return <div key={e.id} className="gt-vidrio gt-vidrio-hover" style={{
        padding: isMobile ? "12px 14px" : "13px 18px",
        display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) auto auto",
        alignItems: "center", gap: isMobile ? 10 : 16,
        background: tono ? tono.bg : undefined, borderColor: tono ? tono.borde : undefined,
      }}>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4, cursor: "pointer" }}
          onClick={() => irASolicitud(p)} role="button" tabIndex={0}
          onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); irASolicitud(p); } }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)", letterSpacing: ".02em" }}>{p.codigo || "—"}</span>
            <Badge color={cc.color}>{p.projectCode}</Badge>
            {plan
              ? <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_AZUL.color, background: C_AZUL.bg }}>Abono {nAbono} de {abonos.length}</span>
              : p.condicionPago === "credito" && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_AZUL.color, background: C_AZUL.bg }}>Crédito</span>}
            {enPri && <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_ULTRA.color, background: C_ULTRA.bg }}>También en Prioridades</span>}
          </div>
          <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.provider}</div>
          <div style={{ fontSize: 11.5, color: "var(--text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.description}</div>
          <div style={{ fontSize: 10.5, color: "var(--text-3)" }}>
            {parcial && <>de {fmtL(p.amount)} · programado {fmtL(programado)} · falta {fmtL((Number(p.amount) || 0) - programado)} · </>}
            {e.addedBy ? `programó ${e.addedBy}` : ""}
          </div>
        </div>
        <div style={{ textAlign: isMobile ? "left" : "right", whiteSpace: "nowrap" }}>
          {canEditPri
            ? <input type="number" step="0.01" min="0" value={e.monto ?? ""} onChange={ev => setMonto(e.id, ev.target.value)} disabled={cxpSaving}
                aria-label={`Monto a pagar de ${p.codigo || p.provider}`} title="Monto de este pago"
                style={{ width: 128, boxSizing: "border-box", padding: "6px 9px", textAlign: "right", border: "1px solid var(--hairline)", borderRadius: 9, font: "800 14px/1.2 var(--display)", fontFamily: "inherit", outline: "none", background: "var(--surface)", color: "var(--text)" }} />
            : <div style={{ font: "800 16px/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--text)" }}>{fmtL(e.monto)}</div>}
        </div>
        {canEditPri && <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", justifyContent: isMobile ? "flex-end" : undefined }}>
          <input type="date" value={e.fecha || ""} onChange={ev => setFecha(e.id, ev.target.value)} disabled={cxpSaving}
            title="Fecha en que hay que pagarla" aria-label={`Fecha de pago de ${p.codigo || p.provider}`}
            style={{ padding: "5px 8px", border: "1px solid var(--hairline)", borderRadius: 9, fontSize: 11, fontFamily: "inherit", background: "var(--surface)", color: "var(--text-2)", colorScheme: "light" }} />
          <button onClick={() => aPrioridades(p)} disabled={cxpSaving} title={enPri ? "Ver en Prioridades" : "Pasarla a la cola de Prioridades"}
            style={{ height: 30, padding: "0 11px", borderRadius: 9, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-3)", fontSize: 11, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
            {enPri ? "Ver" : "A prioridades"}
          </button>
          <button onClick={() => quitar(e.id)} disabled={cxpSaving} title="Quitar este pago de la programación" aria-label="Quitar este pago"
            style={{ width: 30, height: 30, borderRadius: 9, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-3)", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>✕</button>
        </div>}
      </div>;
    };

    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
      {/* Resumen: lo que de verdad necesita saber Tesorería */}
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: pendientes.length, l: "pagos programados" },
          { v: fmtL(totalDe(pendientes)), l: "total por pagar" },
          { v: fmtL(totalDe(pendientes.filter(x => ["vencidas", "semana"].includes(clase(x.e.fecha))))), l: "vence esta semana", c: "var(--naranja-tinta)" },
          { v: nVencidas, l: "se pasaron de fecha", c: nVencidas ? C_ROJO.color : undefined },
        ].map((x, i, arr) => (
          <div key={x.l} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 45%" : 1, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>

      {/* Créditos a los que les falta programar plata */}
      {canEditPri && sinProgramar.length > 0 && <div className="gt-vidrio" style={{ padding: "13px 18px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: C_AZUL.bg, borderColor: "rgba(29,95,175,.22)" }}>
        <span style={{ fontSize: 13, color: C_AZUL.color, fontWeight: 600, flex: 1, minWidth: 200 }}>
          Hay <b>{sinProgramar.length}</b> solicitud{sinProgramar.length === 1 ? "" : "es"} a crédito con pagos sin programar — falta {fmtL(sinProgramar.reduce((s, p) => s + Math.max(0, (Number(p.amount) || 0) - cxpProgramado(p.id)), 0))}
        </span>
        <Btn small variant="info" onClick={() => setCxpModal({ t: "add", soloCredito: true })}>Programarlos</Btn>
      </div>}

      {/* Acciones + filtros */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
          {FILTROS.map(f => pill(f.label, cxpFiltro === f.k, () => setCxpFiltro(f.k), cuenta(f.k)))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {cxpSaving && <span style={{ fontSize: 11.5, color: "var(--naranja-tinta)", fontWeight: 700 }}>Guardando…</span>}
          {canEditPri && (pagadas.length > 0 || huerfanas.length > 0) && <Btn small variant="ghost" onClick={limpiar}>Quitar pagadas ({pagadas.length + huerfanas.length})</Btn>}
          {canEditPri && <Btn variant="primary" onClick={() => setCxpModal({ t: "add" })}>+ Programar pago</Btn>}
        </div>
      </div>

      {/* El calendario */}
      {filas.length === 0
        ? <div className="gt-vidrio" style={{ padding: "38px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 13.5 }}>
            {pendientes.length === 0
              ? (canEditPri ? "Todavía no hay pagos programados. Agregá las solicitudes a crédito y las que pueden esperar." : "Todavía no hay pagos programados.")
              : "Nada en este rango."}
          </div>
        : grupos.map(g => {
          const cl = clase(g.fecha === "—" ? "" : g.fecha);
          const suma = g.items.reduce((s, x) => s + (Number(x.e.monto) || 0), 0);
          return <div key={g.fecha} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
              <span className="gt-label" style={{ color: cl === "vencidas" ? C_ROJO.color : "var(--text-2)", fontSize: 10.5 }}>
                {g.fecha === "—" ? "Sin fecha" : fmtLarga(g.fecha)}
              </span>
              {cl === "vencidas" && <span style={{ fontSize: 10.5, fontWeight: 800, color: C_ROJO.color }}>se pasó</span>}
              <span style={{ fontSize: 11, color: "var(--text-3)" }}>{g.items.length} pago{g.items.length === 1 ? "" : "s"}</span>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--naranja-tinta)" }}>{fmtL(suma)}</span>
            </div>
            {g.items.map(tarjeta)}
          </div>;
        })}

      {/* Ya pagadas */}
      {pagadas.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 9 }}>
        <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 4 }}>Ya pagadas ({pagadas.length})</div>
        {pagadas.map(({ e, p }) => <div key={e.id} className="gt-vidrio gt-vidrio-hover" role="button" tabIndex={0}
          onClick={() => irASolicitud(p)} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); irASolicitud(p); } }}
          style={{ padding: "10px 18px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer", background: C_VERDE.bg, borderColor: "rgba(23,114,67,.18)", flexWrap: "wrap" }}>
          <span style={{ color: C_VERDE.color, fontWeight: 800, fontSize: 14 }}>✓</span>
          <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: C_VERDE.color }}>{p.codigo || "—"}</span>
          <span style={{ font: "700 13px/1 var(--sans)", color: "var(--text-2)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.provider}</span>
          <span style={{ font: "700 13px/1 var(--sans)", color: C_VERDE.color }}>{fmtL(e.monto)}</span>
        </div>)}
      </div>}
    </div>;
  };

  // Modal para programar pagos. Una solicitud sigue apareciendo mientras le
  // FALTE plata por programar (así se agrega el 2º y 3er abono de un plan).
  const renderCxpModal = () => {
    if (!cxpModal || cxpModal.t !== "add") return null;
    let candidatas = cp
      .filter(p => !esPagada(p) && p.status !== "borrador")
      .map(p => {
        const yaProgramado = cxpProgramado(p.id);
        return { ...p, yaProgramado, resta: Math.max(0, (Number(p.amount) || 0) - yaProgramado) };
      })
      .filter(p => p.resta > 0.005);
    if (cxpModal.soloCredito) candidatas = candidatas.filter(p => p.condicionPago === "credito");
    return <CxpAddModal
      candidatas={candidatas}
      ccColor={cc.color}
      onClose={() => setCxpModal(null)}
      onAdd={async (items, fecha) => {
        const ahora = new Date().toISOString();
        const ok = await sCxp([...cxp, ...items.map((it, i) => ({
          id: `${Date.now().toString(36)}${i}${Math.random().toString(36).slice(2, 6)}`,
          purchaseId: it.purchaseId, fecha, monto: it.monto,
          addedBy: userName || "", createdAt: ahora,
        }))]);
        if (ok) setCxpModal(null);
      }}
    />;
  };

  // ═════════════════════════════════════════════════════════════════════════
  // CALENDARIO DE PAGO (21-sep-2026, pedido de Gerson)
  // ═════════════════════════════════════════════════════════════════════════
  // "Un cuarto a la izquierda de la página el calendario del mes; si apretás
  //  una fecha, a la derecha te salen las solicitudes de pago tanto de
  //  Prioridades como de Cuentas por pagar que han programado Arturo y
  //  Christian."
  // Une las DOS fuentes en una sola vista de día:
  //   · `cp-cxp`    → pagos programados (con su monto; los abonos de un plan
  //                   cuentan por separado).
  //   · `cp-prioridades` → las que tienen `fechaRequerida` (hasta cuándo
  //                   aguantan). Se muestran aparte porque son un COMPROMISO,
  //                   no un pago programado: no suman al total del día.
  const renderCalendario = () => {
    const porIdGlobal = new Map(purchases.map(p => [p.id, p]));
    const dePagina = (p) => p && p.company === co && !esPagada(p);

    // Eventos por día: { [YYYY-MM-DD]: { pagos: [...], requeridas: [...] } }
    const porDia = {};
    const push = (f, tipo, obj) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f || ""))) return;
      (porDia[f] = porDia[f] || { pagos: [], requeridas: [] })[tipo].push(obj);
    };
    cxp.forEach(e => { const p = porIdGlobal.get(e.purchaseId); if (dePagina(p)) push(e.fecha, "pagos", { e, p }); });
    prioridades.forEach(e => { const p = porIdGlobal.get(e.id); if (dePagina(p)) push(e.fechaRequerida, "requeridas", { e, p }); });
    // "Normal" (25-sep-2026): toda solicitud con fecha requerida entra al
    // calendario aunque no esté en Prioridades ni en Cuentas por pagar (si ya
    // está en alguna de las dos, sale por esa y no se duplica).
    const enPri = new Set(prioridades.filter(e => e.fechaRequerida).map(e => e.id));
    const enCxp = new Set(cxp.map(e => e.purchaseId));
    purchases.forEach(p => {
      if (!dePagina(p) || p.status === "borrador" || !p.fechaPagoRequerida || enPri.has(p.id) || enCxp.has(p.id)) return;
      push(p.fechaPagoRequerida, "requeridas", { e: { id: "n-" + p.id, addedBy: p.opsResponsible || "" }, p, normal: true });
    });

    const hoyL = new Date().toLocaleDateString("en-CA");
    const [y, m] = calMes.split("-").map(Number);
    const primero = new Date(y, m - 1, 1);
    const diasEnMes = new Date(y, m, 0).getDate();
    const offset = (primero.getDay() + 6) % 7;   // lunes = 0
    const ymdDe = (d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const mesLabel = primero.toLocaleDateString("es-HN", { month: "long", year: "numeric" });
    const irMes = (delta) => {
      const d = new Date(y, m - 1 + delta, 1);
      setCalMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    };
    const totalDia = (f) => (porDia[f]?.pagos || []).reduce((s, x) => s + (Number(x.e.monto) || 0), 0);
    const totalMes = Object.keys(porDia).filter(f => f.startsWith(calMes)).reduce((s, f) => s + totalDia(f), 0);
    const nMes = Object.keys(porDia).filter(f => f.startsWith(calMes)).reduce((s, f) => s + porDia[f].pagos.length, 0);

    const sel = calDia && porDia[calDia] ? porDia[calDia] : { pagos: [], requeridas: [] };

    const filaDetalle = ({ e, p, normal }, tipo) => <div key={(tipo === "pagos" ? "c" : "p") + e.id} className="gt-vidrio gt-vidrio-hover"
      role="button" tabIndex={0} onClick={() => irASolicitud(p)}
      onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); irASolicitud(p); } }}
      style={{ padding: "12px 16px", cursor: "pointer", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 14, alignItems: "center",
        background: tipo === "requeridas" && !normal ? C_ULTRA.bg : undefined, borderColor: tipo === "requeridas" && !normal ? C_ULTRA.borde : undefined }}>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          <span style={{ font: "800 11px/1 var(--mono, ui-monospace)", color: "var(--text-3)" }}>{p.codigo || "—"}</span>
          <Badge color={cc.color}>{p.projectCode}</Badge>
          {tipo === "requeridas" && normal
            ? <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_GRIS.color, background: C_GRIS.bg }}>Pago requerido</span>
            : tipo === "requeridas"
            ? <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_ULTRA.color, background: "#fff" }}>Prioridades · fecha tope</span>
            : (p.condicionPago === "credito" && p.tipoCredito === "plan")
              ? <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, color: C_AZUL.color, background: C_AZUL.bg }}>Abono de {fmtL(p.amount)}</span>
              : null}
        </div>
        <div style={{ font: "700 13.5px/1.25 var(--sans)", color: "var(--text)", wordBreak: "break-word" }}>{p.provider}</div>
        <div style={{ fontSize: 11.5, color: "var(--text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.description}</div>
        {e.addedBy && <div style={{ fontSize: 10.5, color: "var(--text-3)" }}>
          {tipo === "pagos" ? "programó" : normal ? "la pidió" : "la priorizó"} {e.addedBy}
        </div>}
      </div>
      <div style={{ font: "800 16px/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--text)", whiteSpace: "nowrap" }}>
        {fmtL(tipo === "pagos" ? e.monto : p.amount)}
      </div>
    </div>;

    return <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(280px, 1fr) minmax(0, 3fr)", gap: 16, alignItems: "start" }}>
      {/* ── El mes ── */}
      <div className="gt-vidrio" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <button onClick={() => irMes(-1)} aria-label="Mes anterior" style={{ width: 30, height: 30, borderRadius: 9, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-3)", cursor: "pointer", fontSize: 13, fontFamily: "inherit" }}>‹</button>
          <div style={{ textAlign: "center", minWidth: 0 }}>
            <div style={{ font: "800 15px/1.2 var(--display)", color: "var(--text)", textTransform: "capitalize" }}>{mesLabel}</div>
            <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, marginTop: 2 }}>{nMes} pago{nMes === 1 ? "" : "s"} · {fmtL(totalMes)}</div>
          </div>
          <button onClick={() => irMes(1)} aria-label="Mes siguiente" style={{ width: 30, height: 30, borderRadius: 9, border: "1px solid var(--hairline)", background: "var(--surface)", color: "var(--text-3)", cursor: "pointer", fontSize: 13, fontFamily: "inherit" }}>›</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0,1fr))", gap: 4 }}>
          {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
            <div key={i} style={{ textAlign: "center", font: "800 9.5px/1 var(--mono, ui-monospace)", color: "var(--text-faint)", padding: "2px 0 6px" }}>{d}</div>
          ))}
          {Array.from({ length: offset }, (_, i) => <div key={`v${i}`} />)}
          {Array.from({ length: diasEnMes }, (_, i) => {
            const d = i + 1;
            const f = ymdDe(d);
            const ev = porDia[f];
            const nPagos = ev?.pagos.length || 0;
            const nReq = ev?.requeridas.length || 0;
            const activo = calDia === f;
            const esHoy = f === hoyL;
            const atrasado = nPagos > 0 && f < hoyL;
            return <button key={d} onClick={() => setCalDia(activo ? "" : f)} aria-pressed={activo}
              title={nPagos || nReq ? `${nPagos} pago(s)${nReq ? ` · ${nReq} con fecha tope` : ""} — ${fmtL(totalDia(f))}` : ""}
              style={{
                aspectRatio: "1", minHeight: 34, borderRadius: 10, cursor: "pointer", fontFamily: "inherit",
                border: esHoy && !activo ? `1px solid ${ORANGE}` : "1px solid transparent",
                background: activo ? CHARCOAL : atrasado ? C_ROJO.bg : nPagos ? C_ULTRA.bg : nReq ? "rgba(44,42,40,.04)" : "transparent",
                color: activo ? "#fff" : atrasado ? C_ROJO.color : "var(--text-2)",
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, padding: 0,
              }}>
              <span style={{ font: `${nPagos || nReq ? 800 : 500} 12px/1 var(--sans)` }}>{d}</span>
              {(nPagos > 0 || nReq > 0) && <span style={{ display: "flex", gap: 2 }}>
                {nPagos > 0 && <span style={{ width: 4, height: 4, borderRadius: "50%", background: activo ? "#fff" : atrasado ? C_ROJO.color : ORANGE }} />}
                {nReq > 0 && <span style={{ width: 4, height: 4, borderRadius: "50%", background: activo ? "rgba(255,255,255,.6)" : "var(--text-faint)" }} />}
              </span>}
            </button>;
          })}
        </div>

        {/* Leyenda mínima */}
        <div style={{ display: "flex", flexDirection: "column", gap: 5, borderTop: "1px solid var(--hairline)", paddingTop: 11 }}>
          {[{ c: ORANGE, t: "Pago programado" }, { c: C_ROJO.color, t: "Se pasó de fecha" }, { c: "var(--text-faint)", t: "Fecha requerida / tope de Prioridades" }].map(l => (
            <div key={l.t} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 10.5, color: "var(--text-3)" }}>
              <span style={{ width: 5, height: 5, borderRadius: "50%", background: l.c, flexShrink: 0 }} />{l.t}
            </div>
          ))}
        </div>
      </div>

      {/* ── El día ── */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 12 }}>
        {!calDia
          ? <div className="gt-vidrio" style={{ padding: "52px 24px", textAlign: "center", color: "var(--text-3)", fontSize: 14 }}>
              Tocá un día del calendario para ver qué se paga ese día.
            </div>
          : <>
            <div className="gt-vidrio" style={{ padding: "13px 20px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ font: "800 16px/1.2 var(--display)", color: "var(--text)" }}>{fmtLarga(calDia)}</div>
                <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, marginTop: 3 }}>
                  {sel.pagos.length} pago{sel.pagos.length === 1 ? "" : "s"}{sel.requeridas.length ? ` · ${sel.requeridas.length} con fecha tope` : ""}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ font: "800 19px/1.15 var(--display)", letterSpacing: "-.01em", color: "var(--naranja-tinta)" }}>{fmtL(totalDia(calDia))}</div>
                <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, marginTop: 2 }}>a pagar ese día</div>
              </div>
            </div>

            {sel.pagos.length === 0 && sel.requeridas.length === 0 && <div className="gt-vidrio" style={{ padding: "38px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 13.5 }}>
              Nada programado para ese día.
            </div>}

            {sel.pagos.length > 0 && <>
              <div className="gt-label" style={{ color: "var(--text-2)", fontSize: 10.5, marginTop: 2 }}>Cuentas por pagar</div>
              {sel.pagos.slice().sort((a, b) => (Number(b.e.monto) || 0) - (Number(a.e.monto) || 0)).map(x => filaDetalle(x, "pagos"))}
            </>}

            {sel.requeridas.length > 0 && <>
              <div className="gt-label" style={{ color: "var(--text-2)", fontSize: 10.5, marginTop: 6 }}>Se requiere pagar ese día</div>
              {sel.requeridas.slice().sort((a, b) => (Number(b.p.amount) || 0) - (Number(a.p.amount) || 0)).map(x => filaDetalle(x, "requeridas"))}
            </>}
          </>}
      </div>
    </div>;
  };

  const renderList = () => {
    // ORDEN (24-ago-2026, pedido de Gerson): por defecto por FECHA DE PAGO
    // (lo más reciente arriba) — es el dato con el que él persigue la cadena.
    // Con el selector se puede volver al orden por estado o invertir.
    const fpagoOrd = (x) => String(x.paidAt || x.paymentDate || "");
    const dataSorted = filtered.slice().sort((a, b) => {
      // Por fecha de SOLICITUD — pero SIEMPRE respetando la numeración del
      // código (1-sep, pedido de Gerson: varias del mismo día salían
      // desordenadas — la 0368 en medio de la 0365 y la 0366). El código es
      // correlativo global del año, así que ES el orden real de creación;
      // solo las viejas sin código caen al createdAt.
      if (listOrden === "solicitud_asc" || listOrden === "solicitud_desc") {
        const codNum = (x) => {
          const m = String(x.codigo || "").match(/-(\d{4})-(\d+)$/);
          return m ? Number(m[1]) * 100000 + Number(m[2]) : null;
        };
        const ca = codNum(a), cb = codNum(b);
        const cmp = (ca != null && cb != null)
          ? ca - cb
          : new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        return listOrden === "solicitud_asc" ? cmp : -cmp;
      }
      if (listOrden === "estado") {
        const ord = { validado: 1, pagado: 2, borrador: 3, finalizado: 4 };
        const da = ord[a.status] || 9, db = ord[b.status] || 9;
        if (da !== db) return da - db;
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
      const fa = fpagoOrd(a), fb = fpagoOrd(b);
      if (!fa && !fb) return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      if (!fa) return 1;          // sin pagar al final
      if (!fb) return -1;
      return listOrden === "pago_asc" ? fa.localeCompare(fb) : fb.localeCompare(fa);
    });

    const providers = [...new Set(cp.map(p => p.provider).filter(Boolean))].sort();

    return <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 10 : 16 }}>
      {/* CELULAR: el resumen en UNA fila deslizable (3-nov-2026). */}
      {isMobile && <TiraMovil items={[
        { v: stats.validado, l: "por pagar", c: "var(--naranja-tinta)" },
        { v: fmtL(stats.montoPendiente), l: "monto por pagar", c: "var(--naranja-tinta)" },
        cp.some(estaVencida) && { v: cp.filter(estaVencida).length, l: "vencidas", c: C_ROJO.color },
        { v: fmtL(stats.montoPagadoMes), l: "pagado este mes" },
        { v: stats.total, l: "solicitudes" },
      ]} />}
      {/* RESUMEN (rediseño 31-ago): un solo cuadrito — "tanta tarjeta es
          repetitivo, cansa la vista". Sin emojis. */}
      {!isMobile && <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: isMobile ? 12 : 0, flexWrap: "wrap" }}>
        {[
          { v: stats.total, l: "solicitudes" },
          { v: stats.validado, l: "pendientes de pago", c: "var(--naranja-tinta)" },
          { v: fmtL(stats.montoPendiente), l: "por pagar", c: "var(--naranja-tinta)" },
          { v: fmtL(stats.montoPagadoMes), l: "pagado este mes" },
          { v: stats.finalizado, l: "finalizadas" },
          // Vencidas: solo aparece si hay (18-sep-2026)
          ...(cp.some(estaVencida) ? [{ v: cp.filter(estaVencida).length, l: "vencidas", c: C_ROJO.color }] : []),
        ].map((x, i, arr) => (
          <div key={x.l} style={{ display: "flex", alignItems: "center", flex: isMobile ? "1 1 40%" : 1, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "800 clamp(15px,1.3vw,19px)/1.15 var(--display)", letterSpacing: "-.01em", color: x.c || "var(--text)", whiteSpace: "nowrap" }}>{x.v}</div>
              <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>{x.l}</div>
            </div>
            {!isMobile && i < arr.length - 1 && <div style={{ width: 1, alignSelf: "stretch", background: "var(--hairline)", margin: "0 18px 0 auto" }} />}
          </div>
        ))}
      </div>}

      {/* Carolina destacado si es tesoreria */}
      {!isMobile && isTesoreria && stats.validado > 0 && <div className="gt-vidrio" style={{ borderLeft: "3px solid #E8762D", padding: "13px 18px", color: "var(--text)", fontSize: 14, fontWeight: 500 }}>
        Hola Lic. Carolina — tenés <b style={{ color: "var(--naranja-tinta)" }}>{stats.validado} solicitud{stats.validado === 1 ? "" : "es"}</b> pendiente{stats.validado === 1 ? "" : "s"} de pago por <b>{fmtL(stats.montoPendiente)}</b>.
      </div>}

      {/* Filtros + acciones */}
      {/* BARRA DE FILTROS (24-ago-2026) — botones en vez de menús: se elige QUÉ
          ver, de QUÉ mes y en qué ORDEN. Los órdenes cambian según lo que se
          está viendo: mirando pendientes importa la fecha de solicitud (quién
          lleva más esperando), mirando pagadas importa la fecha de pago. */}
      {(() => {
        const btn = (txt, activo, onClick, title) => (
          <button onClick={onClick} title={title} style={{ padding: "5px 11px", borderRadius: 999, border: activo ? "1px solid transparent" : "1px solid var(--hairline)", background: activo ? ORANGE_DARK : "var(--surface)", color: activo ? "#fff" : "var(--text-2)", fontSize: 11.5, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{txt}</button>
        );
        const nPend = cp.filter(x => !esPagada(x) && !esBorradorSupply(x)).length;
        const nPag = cp.filter(x => esPagada(x)).length;
        const nBorr = cp.filter(esBorradorSupply).length;
        // Meses con algo, según lo que se está viendo.
        const mesesOpts = [...new Set(cp
          .filter(x => filter.ver === "borradores" ? esBorradorSupply(x) : !esBorradorSupply(x) && (filter.ver === "todas" || (filter.ver === "pagadas" ? esPagada(x) : !esPagada(x))))
          .map(fechaFiltro).filter(Boolean))].sort().reverse();
        const mesLbl = (m) => { const [y, mm] = m.split("-").map(Number); const t = new Date(y, mm - 1, 1).toLocaleDateString("es-HN", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };
        // Al cambiar de vista, un orden que ya no aplica se reajusta solo.
        const setVer = (v) => {
          setFilter(f2 => ({ ...f2, ver: v, mes: "" }));
          if (v === "pendientes" && !["solicitud_asc", "solicitud_desc"].includes(listOrden)) setListOrden("solicitud_asc");
          if (v === "pagadas" && !["pago_desc", "pago_asc"].includes(listOrden)) setListOrden("pago_desc");
          if (v === "todas") setListOrden("estado");
          if (v === "borradores") setListOrden("solicitud_desc");
        };
        const sep = !isMobile && <div aria-hidden style={{ width: 1, height: 22, background: "var(--hairline)", margin: "0 6px" }} />;
        // CELULAR (3-nov-2026): arriba solo QUÉ ver + buscador; orden, mes y
        // proyecto van en la hoja "Filtros" (antes la barra llenaba media pantalla).
        if (isMobile) {
          const activos = (filter.mes ? 1 : 0) + (filter.project ? 1 : 0);
          const seg = (txt, on, onClick) => <button key={txt} type="button" onClick={onClick} style={{ flex: "0 0 auto", padding: "8px 13px", borderRadius: 999, border: "none", background: on ? "#2C2A28" : "#fff", color: on ? "#fff" : "#2C2A28", font: `${on ? 700 : 600} 13.5px/1 var(--sans)`, boxShadow: on ? "none" : "0 1px 2px rgba(44,42,40,.06)", cursor: "pointer", whiteSpace: "nowrap" }}>{txt}</button>;
          const opcion = (txt, on, onClick) => <button key={txt} type="button" className="gm-item" onClick={onClick} style={{ minHeight: 46 }}><span style={{ flex: 1, fontSize: 15 }}>{txt}</span>{on && <span style={{ color: "#C75F1F", fontWeight: 800 }}>✓</span>}</button>;
          const ordenes = [
            ...(filter.ver !== "pagadas" ? [["solicitud_asc", "La que más espera"], ["solicitud_desc", "La más nueva"]] : []),
            ...(filter.ver !== "pendientes" ? [["pago_desc", "Pago más reciente"], ["pago_asc", "Pago más antiguo"]] : []),
            ...(filter.ver === "todas" ? [["estado", "Pendientes primero"]] : []),
          ];
          return <>
            <div className="gm-scroll-x">
              {seg(`Por pagar · ${nPend}`, filter.ver === "pendientes", () => setVer("pendientes"))}
              {seg(`Pagadas · ${nPag}`, filter.ver === "pagadas", () => setVer("pagadas"))}
              {seg("Todas", filter.ver === "todas", () => setVer("todas"))}
              {!esMaq && seg(`Borradores · ${nBorr}`, filter.ver === "borradores", () => setVer("borradores"))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={filter.provider} onChange={e => setFilter(f2 => ({ ...f2, provider: e.target.value }))} placeholder="Buscar proveedor" list="providers-list"
                style={{ flex: 1, minWidth: 0, height: 42, padding: "0 14px", border: "none", borderRadius: 12, background: "#EDECEA", fontFamily: "inherit", color: "#2C2A28", outline: "none" }} />
              <datalist id="providers-list">{providers.map(pv => <option key={pv} value={pv} />)}</datalist>
              <button type="button" onClick={() => setFiltrosMovil(true)} style={{ flexShrink: 0, height: 42, padding: "0 14px", borderRadius: 12, border: "none", background: activos ? "rgba(232,118,45,.14)" : "#EDECEA", color: activos ? "#A94E16" : "#2C2A28", font: "700 14px/1 var(--sans)", cursor: "pointer" }}>Filtros{activos ? ` · ${activos}` : ""}</button>
            </div>
            <HojaMovil abierta={filtrosMovil} onClose={() => setFiltrosMovil(false)} titulo="Filtros">
              <div className="gm-encab" style={{ marginTop: 4 }}>Orden</div>
              <div className="gm-grupo">{ordenes.map(([k, t]) => opcion(t, listOrden === k, () => setListOrden(k)))}</div>
              <div className="gm-encab">Mes {filter.ver === "pagadas" ? "de pago" : "de la solicitud"}</div>
              <select value={filter.mes} onChange={e => setFilter(f2 => ({ ...f2, mes: e.target.value }))} style={{ width: "100%", height: 46, borderRadius: 12, border: "none", background: "#fff", padding: "0 12px", fontFamily: "inherit", color: "#2C2A28" }}>
                <option value="">Todos los meses</option>
                {mesesOpts.map(m => <option key={m} value={m}>{mesLbl(m)}</option>)}
              </select>
              <div className="gm-encab">Proyecto</div>
              <select value={filter.project} onChange={e => setFilter(f2 => ({ ...f2, project: e.target.value }))} style={{ width: "100%", height: 46, borderRadius: 12, border: "none", background: "#fff", padding: "0 12px", fontFamily: "inherit", color: "#2C2A28" }}>
                <option value="">Todos los proyectos</option>
                {allProjects.map(p2 => <option key={p2.short} value={p2.short}>{p2.short}</option>)}
              </select>
              {(filter.mes || filter.project || filter.provider) && <button type="button" onClick={() => { setFilter(f2 => ({ ...f2, project: "", provider: "", mes: "" })); }} style={{ marginTop: 16, width: "100%", height: 46, borderRadius: 12, border: "none", background: "#fff", color: "#B03024", font: "700 15px/1 var(--sans)", cursor: "pointer" }}>Limpiar filtros</button>}
            </HojaMovil>
          </>;
        }
        // Dos filas compactas: [VER · ORDEN] arriba, [MES · proyecto · proveedor]
        // abajo (3-sep: "la info llega a la mitad del cuadrito, hagámoslo más
        // chiqui").
        return <div className="gt-vidrio" style={{ padding: isMobile ? "10px 14px" : "10px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 10, flexWrap: "wrap" }}>
          {/* Qué ver */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: "var(--text-3)", textTransform: "uppercase", letterSpacing: 0.5, minWidth: isMobile ? 62 : 0 }}>Ver</span>
            {btn(`Pendientes de pago (${nPend})`, filter.ver === "pendientes", () => setVer("pendientes"), "Lo que Tesorería tiene por pagar")}
            {btn(`Pagadas (${nPag})`, filter.ver === "pagadas", () => setVer("pagadas"), "Las que ya pagó Tesorería")}
            {btn("Ambas", filter.ver === "todas", () => setVer("todas"), "Todas, con las pendientes arriba")}
            {!esMaq && btn(`Borradores (${nBorr})`, filter.ver === "borradores", () => setVer("borradores"), "Cotizaciones aprobadas en GeoSupply que Finanzas completa y envía a Tesorería")}
          </div>
          {/* Orden (el separador va DENTRO para que envuelva junto con el grupo) */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {sep}
            <span style={{ fontSize: 10, fontWeight: 800, color: "var(--text-3)", textTransform: "uppercase", letterSpacing: 0.5, minWidth: isMobile ? 62 : 0 }}>Orden</span>
            {filter.ver !== "pagadas" && <>
              {btn("Solicitud: la que más espera", listOrden === "solicitud_asc", () => setListOrden("solicitud_asc"), "Por fecha de solicitud, la más antigua primero")}
              {btn("Solicitud: la más nueva", listOrden === "solicitud_desc", () => setListOrden("solicitud_desc"))}
            </>}
            {filter.ver !== "pendientes" && <>
              {btn("Pago: más reciente", listOrden === "pago_desc", () => setListOrden("pago_desc"), "Por fecha de pago, lo último pagado primero")}
              {btn("Pago: más antiguo", listOrden === "pago_asc", () => setListOrden("pago_asc"))}
            </>}
            {filter.ver === "todas" && btn("Pendientes primero", listOrden === "estado", () => setListOrden("estado"))}
          </div>
          </div>
          {/* Mes + proyecto + proveedor */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: "var(--text-3)", textTransform: "uppercase", letterSpacing: 0.5, minWidth: isMobile ? 62 : 0 }}>Mes</span>
            <select value={filter.mes} onChange={e => setFilter(f2 => ({ ...f2, mes: e.target.value }))}
              title={filter.ver === "pagadas" ? "Mes en que se pagó" : "Mes de la solicitud"}
              style={{ padding: "6px 10px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: filter.mes ? "#FFF7ED" : "var(--surface)", fontWeight: filter.mes ? 700 : 400 }}>
              <option value="">Todos los meses</option>
              {mesesOpts.map(m => <option key={m} value={m}>{mesLbl(m)}</option>)}
            </select>
            <span style={{ fontSize: 10.5, color: "#94A3B8" }}>{filter.ver === "pagadas" ? "(mes de pago)" : filter.ver === "pendientes" ? "(mes de la solicitud)" : "(pago si ya pagó, si no la carga)"}</span>
            <select value={filter.project} onChange={e => setFilter(f2 => ({ ...f2, project: e.target.value }))}
              style={{ padding: "6px 10px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: filter.project ? "#FFF7ED" : "var(--surface)" }}>
              <option value="">Todos los proyectos</option>
              {allProjects.map(p2 => <option key={p2.short} value={p2.short}>{p2.short}</option>)}
            </select>
            <input value={filter.provider} onChange={e => setFilter(f2 => ({ ...f2, provider: e.target.value }))} placeholder="Buscar proveedor…" list="providers-list"
              style={{ flex: "0 1 220px", minWidth: 150, padding: "6px 10px", border: "1px solid var(--hairline)", borderRadius: 10, fontSize: 12.5, fontFamily: "inherit", background: "var(--surface)" }} />
            <datalist id="providers-list">{providers.map(pv => <option key={pv} value={pv} />)}</datalist>
            {(filter.mes || filter.project || filter.provider || filter.ver !== "pendientes") &&
              <Btn small variant="ghost" onClick={() => { setFilter({ ver: "pendientes", project: "", provider: "", mes: "" }); setListOrden("solicitud_asc"); }}>Limpiar</Btn>}
          </div>
        </div>;
      })()}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "#64748b", fontSize: 13 }}>{isMobile ? `${filtered.length} solicitudes` : `${filtered.length} de ${cp.length} solicitudes`}</span>
        </span>
        {isAdmin && cp.some(p => p && !p.codigo) && <Btn variant="ghost" onClick={asignarCodigosFaltantes} title="Numera las solicitudes viejas que todavía no tienen código">Asignar códigos faltantes ({purchases.filter(p => p && !p.codigo).length})</Btn>}
        {canDraft && <Btn variant="primary" onClick={() => setModal({ t: "new" })}>+ Nueva solicitud</Btn>}
        {!canCreate && canPay && <div style={{ fontSize: 12, color: "#64748b" }}>Click en una fila para revisar y gestionar el pago →</div>}
      </div>

      {/* BORRADORES de GeoSupply (2-oct-2026): agrupados por proyecto y corte */}
      {filter.ver === "borradores" ? renderBorradoresSupply(dataSorted) : <>
      {/* CELULAR (3-nov-2026): una TARJETA por solicitud en vez de la tabla
          de 12 columnas (en el teléfono había que deslizar de lado). Mismos
          datos, mismos chips; tocarla abre el detalle. */}
      {isMobile ? <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {dataSorted.length === 0 && <div className="gt-vidrio" style={{ padding: 28, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>{cp.length === 0 ? "Aún no hay solicitudes registradas para esta empresa." : "No hay resultados con los filtros aplicados."}</div>}
        {dataSorted.map(p => {
          const venc = estaVencida(p); const diasV = diasEsperandoPago(p);
          const chip = (txt, c, title) => <span title={title} style={{ padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 800, color: c.color, background: c.bg, whiteSpace: "nowrap" }}>{txt}</span>;
          return <div key={p.id} role="button" tabIndex={0} onClick={() => setModal({ t: "detail", d: p })}
            style={{ background: venc ? C_ROJO.bg : "#fff", borderRadius: 18, padding: "13px 14px", boxShadow: "0 1px 2px rgba(44,42,40,.05), 0 6px 18px rgba(44,42,40,.06)", border: venc ? `1px solid ${C_ROJO.borde}` : "1px solid rgba(44,42,40,.05)", cursor: "pointer", display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
              <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 800, fontSize: 12, color: "#6E6862" }}>{p.codigo || "Sin código"}</span>
              <span style={{ fontWeight: 800, fontSize: 16, color: CHARCOAL, whiteSpace: "nowrap" }}>{fmtL(p.amount)}</span>
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: CHARCOAL, lineHeight: 1.25 }}>{p.provider || "Sin proveedor"}</div>
            <div style={{ fontSize: 12.5, color: "#6E6862" }}>{p.projectCode}</div>
            {p.description && <div style={{ fontSize: 13, color: "#5C5853", lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", whiteSpace: "pre-line" }}>{p.description}</div>}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 2 }}>
              <StatusBadge status={p.status} />
              {venc && chip(`Vencida · ${diasV} d`, C_ROJO, `Lleva ${diasV} días sin pago`)}
              <TreasuryBadge status={p.treasuryStatus} />
              {usaPagosParciales(p) && p.status === "validado" && (pagoSolicitadoDe(p)
                ? chip(`Se pide ${fmtL(pagoSolicitadoDe(p))}`, C_NARANJA_CHIP)
                : chip("Esperando pedido de pago", C_GRIS))}
              {esAbonoParcial(p) && chip(`Abonada · falta ${fmtL(saldoDe(p))}`, C_AMARILLO)}
              {p.tipoCompra === "servicio" && chip("Servicio", C_AZUL)}
              {p.origenSupply && chip("GeoSupply", C_NARANJA_CHIP)}
              <DeliveryBadge status={p.deliveryStatus === "pendiente_entrega" && despachos.some(d => d.sourcePurchaseId === p.id && d.estado !== "cancelado" && (d.estado === "entregado" || d.estado === "cerrado")) ? "pendiente_ficha" : p.deliveryStatus} />
            </div>
            <div style={{ fontSize: 11.5, color: "#8A847D", display: "flex", gap: 10, flexWrap: "wrap" }}>
              <span>Cargada {fmt(p.createdAt)}</span>
              {p.paymentDate && <span>Pagada {fmt(p.paymentDate)}</span>}
              {p.opsResponsible && <span>{p.opsResponsible}</span>}
            </div>
          </div>;
        })}
      </div> : <>
      {/* Tabla */}
      <div className="gt-vidrio" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ background: "rgba(44,42,40,.06)", borderBottom: "1px solid rgba(44,42,40,.10)" }}>
            <th style={TH}>Código</th>
            <th style={TH}>Estado</th>
            <th style={TH}>Proyecto</th>
            <th style={TH}>Proveedor</th>
            <th style={TH}>Descripcion</th>
            <th style={TH}>Monto</th>
            <th style={TH}>Fecha carga</th>
            <th style={TH}>Fecha pago</th>
            <th style={TH}>Responsable</th>
            <th style={{ ...TH, textAlign: "center" }}>Cotiz.</th>
            <th style={{ ...TH, textAlign: "center" }}>Comp.</th>
            <th style={{ ...TH, textAlign: "right" }}></th>
          </tr></thead>
          <tbody>
            {dataSorted.length === 0 && <tr><td colSpan={12} style={{ padding: 40, textAlign: "center", color: "#94A3B8" }}>
              {cp.length === 0 ? "Aun no hay solicitudes registradas para esta empresa." : "No hay resultados con los filtros aplicados."}
            </td></tr>}
            {dataSorted.map(p => { const venc = estaVencida(p); const diasV = diasEsperandoPago(p); return <tr key={p.id} style={{ borderBottom: "1px solid #F1F5F9", cursor: "pointer", background: venc ? C_ROJO.bg : undefined }} onClick={() => setModal({ t: "detail", d: p })}>
              <td style={{ ...TD, fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 800, fontSize: 11.5, color: CHARCOAL, whiteSpace: "nowrap" }}>{p.codigo || <span style={{ color: "#CBD5E1", fontWeight: 400 }}>—</span>}</td>
              <td style={TD}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                  <StatusBadge status={p.status} />
                  {/* Servicio de proveedor (23-sep-2026): no se coordina ni lleva ficha */}
                  {p.tipoCompra === "servicio" && <span title="Servicio de proveedor — al pagarse va directo a Por cerrar contable" style={{ padding: "2px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 800, color: C_AZUL.color, background: C_AZUL.bg, whiteSpace: "nowrap" }}>Servicio</span>}
                  {p.categoriaMaq && p.categoriaMaq !== "servicio" && <span style={{ padding: "2px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 800, color: C_GRIS.color, background: C_GRIS.bg, whiteSpace: "nowrap" }}>{(CATEGORIAS_MAQ.find(c => c.k === p.categoriaMaq) || {}).t}</span>}
                  {p.origenSupply && <span title={`Viene de GeoSupply: ${p.origenSupply.folioSolicitud || ""} · ${p.origenSupply.folioCotizacion || ""}`} style={{ padding: "2px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 800, color: C_NARANJA_CHIP.color, background: C_NARANJA_CHIP.bg, whiteSpace: "nowrap" }}>GeoSupply</span>}
                  {/* VENCIDA: +2 semanas sin pago (18-sep-2026) */}
                  {venc && <span title={`Lleva ${diasV} días sin pago`} style={{ padding: "2px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 800, color: C_ROJO.color, background: C_ROJO.bg, border: `1px solid ${C_ROJO.borde}`, whiteSpace: "nowrap" }}>Vencida · {diasV} d</span>}
                  <TreasuryBadge status={p.treasuryStatus} />
                  {/* Abonos (17-oct-2026): pagada por partes, todavía con saldo */}
                  {usaPagosParciales(p) && p.status === "validado" && <span title="La cuenta se paga por partes: Finanzas pide cada pago" style={{ padding: "2px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 800, color: pagoSolicitadoDe(p) ? "#A94E16" : "#6E6862", background: pagoSolicitadoDe(p) ? C_NARANJA_CHIP.bg : "#F1F0EE", whiteSpace: "nowrap" }}>{pagoSolicitadoDe(p) ? "Pago parcial" : "Esperando pedido"}</span>}
                  {esAbonoParcial(p) && <span title={`${abonosVigentes(p).length} abono(s) · ${fmtL(totalAbonado(p))} de ${fmtL(p.amount)}`} style={{ padding: "2px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 800, color: C_AMARILLO.color, background: C_AMARILLO.bg, whiteSpace: "nowrap" }}>Abonada · {abonosVigentes(p).length}</span>}
                  <DeliveryBadge status={
                    // Entregado por Logística pero sin ficha → lo que falta es la ficha.
                    p.deliveryStatus === "pendiente_entrega" && despachos.some(d => d.sourcePurchaseId === p.id && d.estado !== "cancelado" && (d.estado === "entregado" || d.estado === "cerrado"))
                      ? "pendiente_ficha" : p.deliveryStatus
                  } />
                </div>
              </td>
              <td style={TD}><Badge color={cc.color}>{p.projectCode}</Badge></td>
              <td style={{ ...TD, fontWeight: 600 }}>{p.provider}</td>
              <td style={{ ...TD, maxWidth: 280, whiteSpace: "normal" }}>{p.description}</td>
              <td style={{ ...TD, fontWeight: 700, color: "var(--text)" }}>
                {fmtL(p.amount)}
                {usaPagosParciales(p) && p.status === "validado"
                  ? (pagoSolicitadoDe(p)
                    ? <div style={{ fontSize: 11, fontWeight: 800, color: "#A94E16", marginTop: 2, whiteSpace: "nowrap" }}>se pide {fmtL(pagoSolicitadoDe(p))}</div>
                    : <div style={{ fontSize: 11, fontWeight: 700, color: "#6E6862", marginTop: 2, whiteSpace: "nowrap" }}>sin pago pedido · falta {fmtL(saldoDe(p))}</div>)
                  : esAbonoParcial(p) && <div style={{ fontSize: 11, fontWeight: 700, color: C_AMARILLO.color, marginTop: 2, whiteSpace: "nowrap" }}>falta {fmtL(saldoDe(p))}</div>}
              </td>
              <td style={TD}>{fmt(p.createdAt)}</td>
              <td style={TD}>{p.paymentDate ? fmt(p.paymentDate) : "—"}</td>
              <td style={TD}>{p.opsResponsible || "—"}</td>
              <td style={{ ...TD, textAlign: "center" }}>{p.quoteFile ? <span title={p.quoteFile.name} style={{ color: "#2563EB", fontSize: 14, fontWeight: 800 }}>✓</span> : <span style={{ color: "#CBD5E1" }}>—</span>}</td>
              <td style={{ ...TD, textAlign: "center" }}>{p.receiptFile ? <span title={p.receiptFile.name} style={{ color: "#059669", fontSize: 14, fontWeight: 800 }}>✓</span> : <span style={{ color: "#CBD5E1" }}>—</span>}</td>
              <td style={{ ...TD, textAlign: "right" }} onClick={e => e.stopPropagation()}>
                <Btn small variant="ghost" onClick={() => setModal({ t: "detail", d: p })}>Ver</Btn>
              </td>
            </tr>; })}
          </tbody>
        </table>
      </div>
      </>}
      </>}
    </div>;
  };

  // ── BORRADORES DE GeoSupply (2-oct-2026) ─────────────────────────────────
  // Cotizaciones aprobadas por el Coordinador que ya nacieron como borrador en
  // cp-purchases (con `origenSupply`). Finanzas confirma condición de pago,
  // fecha de pago, "Va a" y cierre contable, y las envía a Tesorería (de a una
  // o en lote). Al enviarse pasan a `validado` y siguen el flujo de siempre.
  const enviarBorradoresATesoreria = async (lista) => {
    const sinFecha = lista.filter(p => !p.fechaPagoRequerida);
    if (!confirm(`¿Enviar ${lista.length} ${lista.length === 1 ? "solicitud" : "solicitudes"} a Tesorería?${sinFecha.length ? `\n\n${sinFecha.length} sin fecha requerida de pago (no saldrán en el Calendario).` : ""}`)) return false;
    const at = new Date().toISOString();
    const ids = new Set(lista.map(p => p.id));
    const next = purchases.map(p => ids.has(p.id) ? addAudit({ ...p, status: "validado", treasuryStatus: "pendiente", validatedAt: at, opsResponsible: p.opsResponsible || userName, destinoPago: p.destinoPago || ((p.condicionPago || "contado") === "credito" ? "cxp" : "normal") }, "approved", `Enviada a Tesorería por Finanzas (${userName}) — origen GeoSupply ${p.origenSupply?.folioCotizacion || ""}`.trim()) : p);
    const ok = await saveOrAlert(next);
    if (!ok) return false;
    const enviadas = next.filter(p => ids.has(p.id));
    const dondes = [];
    for (const p of enviadas) { try { const d = encolarPago ? await encolarPago(p) : null; if (d) dondes.push(`${p.codigo} → ${d}`); } catch (e) { console.warn("[borradores] encolarPago", e); } }
    setBorrSel([]);
    alert(`✓ ${enviadas.length} enviada${enviadas.length === 1 ? "" : "s"} a Tesorería como 'Pendiente Lic. Carolina'.${dondes.length ? "\n\n" + dondes.join("\n") : ""}`);
    return true;
  };
  // ── Devolver a Compras (23-nov-2026, Gerson: "que Christian pueda regresar
  // los borradores con justificación hasta Ana, por ejemplo si identificó un
  // proveedor más barato; que no se queden acumulados"). Tres pasos, cada uno
  // sobre la nube FRESCA e idempotente (si algo falla, se reintenta sin
  // duplicar): 1) la cotización vuelve a "devuelta" con el motivo (Ana la ve
  // en GeoSupply para cotizar con otro proveedor; al reenviarla la aprueba el
  // Coordinador de nuevo); 2) lo que había comprado vuelve a "por cotizar" en
  // la(s) solicitud(es); 3) el borrador sale de GeoShopping (nunca llegó a
  // Tesorería; GeoCost deja de contarlo como comprometido). El PDF de la
  // cotización NO se borra: sigue siendo de la cotización.
  const devolverBorradorACompras = async (p, motivo) => {
    motivo = String(motivo || "").trim();
    if (motivo.length < 5) { alert("Escribí por qué la devolvés (Ana lo va a ver)."); return false; }
    const quoteId = p.origenSupply?.quoteId;
    if (!quoteId) { alert("Este borrador no tiene la cotización de GeoSupply."); return false; }
    const at = new Date().toISOString();
    const entradaAudit = (action, note, extra = {}) => ({ action, by: userName, role: userRole, at, note, ...extra });
    try {
      // 0) El borrador sigue siendo borrador (si ya se envió a Tesorería, no).
      const cp = await store.getCloud(CFG.key);
      if (!Array.isArray(cp)) { alert("No pude leer GeoShopping de la nube. No se devolvió nada."); return false; }
      const actual = cp.find(z => z && z.id === p.id);
      if (!actual) { alert("Ese borrador ya no está (alguien más lo trabajó). Se refresca la vista."); setPurchases(cp); return false; }
      if (actual.status !== "borrador") { alert("Ya se envió a Tesorería: no se puede devolver desde acá."); setPurchases(cp); return false; }

      // 1) La cotización → devuelta.
      const cs = await store.getCloud("sp-cotizaciones");
      const cots = Array.isArray(cs) ? cs : null;
      if (!cots) { alert("No pude leer las cotizaciones de GeoSupply. No se devolvió nada."); return false; }
      let cot = cots.find(c => c && c.id === quoteId);
      if (!cot) { alert("No encontré la cotización en GeoSupply. No se devolvió nada."); return false; }
      const yaDevuelta = (cot.devolucionesFinanzas || []).some(d => d.purchaseId === p.id);
      if (!yaDevuelta) {
        if (cot.estado !== "aprobada") { alert(`La cotización ${cot.folio} está "${cot.estado}", no aprobada. No se devolvió nada.`); return false; }
        const reg = { purchaseId: p.id, codigo: p.codigo || "", provider: p.provider || "", monto: Number(p.amount) || 0, por: userName, at, motivo };
        cot = { ...cot, estado: "devuelta", devueltaPor: "finanzas", comentario: motivo, purchaseId: null, purchaseCodigo: null, devolucionesFinanzas: [...(cot.devolucionesFinanzas || []), reg], audit: [...(cot.audit || []), entradaAudit("devuelta_finanzas", `Finanzas devolvió ${p.codigo || "el borrador"} a Compras: ${motivo}`, { purchaseId: p.id })], updatedAt: at };
        const okC = await store.set("sp-cotizaciones", cots.map(c => c && c.id === quoteId ? cot : c));
        const backC = okC ? await store.getCloud("sp-cotizaciones") : null;
        if (!Array.isArray(backC) || !backC.some(c => c && c.id === quoteId && c.updatedAt === at)) { alert("No se pudo guardar la devolución en GeoSupply. Reintentá."); return false; }
      }

      // 2) Las solicitudes: lo comprado vuelve a "por cotizar".
      const ss = await store.getCloud("sp-solicitudes");
      if (!Array.isArray(ss)) { alert(`${cot.folio} ya quedó devuelta, pero no pude leer las solicitudes. Volvé a darle "Devolver": no se duplica.`); return false; }
      const solIds = [...new Set((cot.lineas || []).map(cl => cl.requestId || cot.requestId).filter(Boolean))];
      const nuevas = {};
      solIds.forEach(sid => {
        const s0 = ss.find(x => x && x.id === sid); if (!s0) return;
        const r = revertirCompraEnSolicitud(s0, cot, { purchaseId: p.id, entrada: (l, nl) => entradaAudit("devuelta_finanzas", `${l.descripcion}: Finanzas devolvió ${p.codigo || "el borrador"} — vuelve a cotizarse (${motivo})`) });
        if (r) nuevas[sid] = { ...r, updatedAt: at };
      });
      if (Object.keys(nuevas).length) {
        const okS = await store.set("sp-solicitudes", ss.map(x => x && nuevas[x.id] ? nuevas[x.id] : x));
        const backS = okS ? await store.getCloud("sp-solicitudes") : null;
        if (!Array.isArray(backS) || Object.keys(nuevas).some(id => !backS.some(x => x && x.id === id && x.updatedAt === at))) { alert(`${cot.folio} ya quedó devuelta, pero no se pudieron regresar los ítems de la solicitud. Volvé a darle "Devolver": no se duplica.`); return false; }
      }

      // 3) El borrador sale de GeoShopping.
      const cp2 = await store.getCloud(CFG.key);
      if (!Array.isArray(cp2)) { alert("La cotización ya volvió a Compras, pero no pude quitar el borrador. Volvé a darle \"Devolver\"."); return false; }
      const sigue = cp2.find(z => z && z.id === p.id);
      if (sigue && sigue.status !== "borrador") { alert("Alguien lo envió a Tesorería mientras lo devolvías. Revisalo con Gerson."); setPurchases(cp2); return false; }
      const next = cp2.filter(z => z && z.id !== p.id);
      if (next.length !== cp2.length) {
        const ok = await store.set(CFG.key, next);
        let verificado = false;
        try { const back = await store.getCloud(CFG.key); verificado = Array.isArray(back) && !back.some(z => z && z.id === p.id); } catch { verificado = false; }
        if (!ok || !verificado) { alert("La cotización ya volvió a Compras, pero no pude quitar el borrador. Volvé a darle \"Devolver\": no se duplica."); return false; }
      }
      setPurchases(next);
      setBorrSel(prev => prev.filter(id => id !== p.id));
      alert(`Listo: ${p.codigo || "el borrador"} se devolvió a Compras.\n\nAna la ve en GeoSupply → Compras, "Devueltas", con tu motivo. Cuando la vuelva a cotizar, el Coordinador la aprueba y te llega otra vez como borrador.`);
      return true;
    } catch (e) { console.warn("[borradores] devolver", e); alert("Sin conexión con la nube. Reintentá: no se duplica."); return false; }
  };
  const renderBorradoresSupply = (lista) => {
    const puedeEnviar = canCreate;
    const grupos = (() => {
      const m = {};
      lista.forEach(p => { const k = p.projectCode || "—"; (m[k] = m[k] || []).push(p); });
      return Object.entries(m).map(([k, v]) => {
        const cortes = {};
        v.forEach(p => { const c = p.origenSupply?.corte ? etiquetaCorte(p.origenSupply.corte) : { id: "sin", titulo: "Sin corte", sub: "" }; (cortes[c.id] = cortes[c.id] || { etq: c, items: [] }).items.push(p); });
        return { k, items: v, total: v.reduce((a, p) => a + (Number(p.amount) || 0), 0), cortes: Object.values(cortes).sort((a, b) => String(b.etq.id).localeCompare(String(a.etq.id))) };
      }).sort((a, b) => a.k.localeCompare(b.k, "es", { sensitivity: "base", numeric: true }));
    })();
    const total = lista.reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const sel = lista.filter(p => borrSel.includes(p.id));
    const toggle = (id) => setBorrSel(s2 => s2.includes(id) ? s2.filter(x => x !== id) : [...s2, id]);
    const DEST = { normal: "Normal", prioridad: "Prioridades", cxp: "Cuentas por pagar" };
    // La misma revisión del informe (sin la cotización de GeoSupply: el P.U.
    // se compara con el del borrador), para ver de un vistazo qué está listo.
    const revs = {};
    lista.forEach(p => { try { revs[p.id] = revisionBorrador({ purchase: p, presupuestos, providers, purchases, cot: cotsSupply.find(c => c && c.id === p.origenSupply?.quoteId) || null, calcDisponible, tasa: tasaCC }); } catch { revs[p.id] = null; } });
    const nListas = lista.filter(p => revs[p.id] && !revs[p.id].pendientes).length;
    const chip = (txt, c = C_GRIS, title) => <span title={title} style={{ padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 800, color: c.color, background: c.bg, whiteSpace: "nowrap" }}>{txt}</span>;
    return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="gt-vidrio" style={{ padding: "11px 20px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <div><div style={{ font: "800 19px/1.15 var(--display)", color: "var(--text)" }}>{lista.length}</div><div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>borradores de GeoSupply</div></div>
        <div style={{ borderLeft: "1px solid var(--hairline)", paddingLeft: 14 }}><div style={{ font: "800 19px/1.15 var(--display)", color: "var(--naranja-tinta)" }}>{fmtL(total)}</div><div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>aprobado, aún no en Tesorería</div></div>
        <div style={{ borderLeft: "1px solid var(--hairline)", paddingLeft: 14 }}><div style={{ font: "800 19px/1.15 var(--display)", color: C_VERDE.color }}>{nListas}</div><div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>todo en orden</div></div>
        <div style={{ borderLeft: "1px solid var(--hairline)", paddingLeft: 14 }}><div style={{ font: "800 19px/1.15 var(--display)", color: "var(--text)" }}>{lista.length - nListas}</div><div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2, fontSize: 9 }}>con algo por revisar</div></div>
        {puedeEnviar && lista.length > 0 && <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Btn small variant="ghost" onClick={() => setBorrSel(sel.length === lista.length ? [] : lista.map(p => p.id))}>{sel.length === lista.length ? "Quitar selección" : "Seleccionar todos"}</Btn>
          <Btn small variant="success" disabled={!sel.length} onClick={() => enviarBorradoresATesoreria(sel)}>Enviar {sel.length || ""} a Tesorería</Btn>
        </div>}
      </div>
      {lista.length === 0 && <div className="gt-vidrio" style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-3)", fontSize: 13.5 }}>No hay borradores de GeoSupply. Aparecen acá cuando el Coordinador aprueba una cotización.</div>}
      {grupos.map(g => <div key={g.k} className="gt-vidrio" style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ font: "800 15px/1.2 var(--display)", color: "var(--text)" }}>{projLabel(g.k)}</div>
          <span style={{ fontSize: 12, color: "var(--text-3)" }}>{g.items.length} {g.items.length === 1 ? "borrador" : "borradores"}</span>
          <div style={{ marginLeft: "auto", fontWeight: 800, color: "var(--text)" }}>{fmtL(g.total)}</div>
        </div>
        {g.cortes.map(c => <div key={c.etq.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9 }}>{c.etq.titulo}{c.etq.sub ? ` · ${c.etq.sub}` : ""}</div>
          {c.items.map(p => {
            const o = p.origenSupply || {};
            const avisos = o.avisos || [];
            return <div key={p.id} onClick={() => setModal({ t: "borrador-supply", d: p })} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 14, background: avisos.length ? C_AMARILLO.bg : "rgba(255,255,255,.75)", border: "1px solid rgba(44,42,40,.08)", cursor: "pointer", flexWrap: "wrap" }}>
              {puedeEnviar && <input type="checkbox" checked={borrSel.includes(p.id)} onChange={() => toggle(p.id)} onClick={e => e.stopPropagation()} />}
              <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 800, fontSize: 11.5, color: CHARCOAL }}>{p.codigo}</span>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: CHARCOAL }}>{p.provider}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>{(p.lineas || []).length} {(p.lineas || []).length === 1 ? "ítem" : "ítems"} · {o.folioSolicitud} · {o.folioCotizacion} · aprobó {o.aprobadoPor || "—"} {o.aprobadoAt ? fmt(o.aprobadoAt) : ""}{(() => { const ms = Date.now() - Date.parse(o.aprobadoAt || p.createdAt || ""); return ms >= 86400000 ? <b style={{ color: ms >= 2 * 86400000 ? "#B03024" : "#6E6862" }}> · lleva {duracionTexto(ms)} en Finanzas</b> : null; })()}</div>
                {(() => { const rv = revs[p.id]; if (!rv) return null; const parts = rv.impacto.map(x => x.pa?.nombre).filter(Boolean); return <div style={{ fontSize: 11.5, color: "var(--text-2)", marginTop: 2, display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <span>Partida: <b>{parts.length ? parts[0] : rv.pres ? "sin partida" : "sin receta en GeoCost"}</b>{parts.length > 1 ? ` +${parts.length - 1}` : ""}</span>
                  {p.bacAccount && <span>{p.providerBank || "Banco"} · <span style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>···{String(p.bacAccount).replace(/\s/g, "").slice(-4)}</span>{rv.prov && !rv.coincideMaestro ? <b style={{ color: C_AMARILLO.color }}> · no coincide con el maestro</b> : ""}</span>}
                </div>; })()}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 5 }}>
                  {chip((p.condicionPago || "contado") === "credito" ? `Crédito · ${p.tipoCredito === "plan" ? "plan de pagos" : "un solo pago"}` : "Contado")}
                  {chip(`Va a: ${DEST[p.destinoPago] || "Normal"}`, p.destinoPago === "prioridad" ? C_ULTRA : p.destinoPago === "cxp" ? C_AZUL : C_GRIS)}
                  {o.fechaRequeridaObra && chip(`En obra ${fmt(o.fechaRequeridaObra)}`, C_AZUL)}{chip(p.fechaPagoRequerida ? `Pago ${fmt(p.fechaPagoRequerida)}` : "Sin fecha de pago", p.fechaPagoRequerida ? C_GRIS : C_AMARILLO)}
                  {chip(p.cierreResponsable ? `Cierra ${p.cierreResponsable}` : "Cierre sin asignar", p.cierreResponsable ? C_GRIS : C_AMARILLO)}
                  {revs[p.id] && (revs[p.id].pendientes ? chip(`${revs[p.id].pendientes} por revisar`, C_AMARILLO, revs[p.id].checks.filter(c => c.nivel === "ojo").map(c => c.titulo).join(" · ")) : chip("Todo en orden", C_VERDE))}
                  {o.urgente && chip("Urgente", C_ROJO)}
                  {avisos.map(a => chip(a, C_AMARILLO))}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: CHARCOAL }}>{fmtL(p.amount)}</div>
                <div className="gt-label" style={{ color: "var(--text-3)", fontSize: 9, marginTop: 3 }}>con {IMPUESTO.nombre}</div>
              </div>
              {puedeEnviar && <Btn small variant="success" onClick={e => { e.stopPropagation(); enviarBorradoresATesoreria([p]); }}>Enviar a Tesorería</Btn>}
            </div>;
          })}
        </div>)}
      </div>)}
    </div>;
  };

  // ── Modales ──
  const renderModal = () => {
    if (!modal) return null;
    const m = modal;
    switch (m.t) {
      case "new": return <Modal title="Nueva solicitud de compra" onClose={() => setModal(null)} wide><PurchaseFormImpl co={co} userName={userName} setModal={setModal} getProject={getProject} allProjects={allProjects} purchases={purchases} providers={providers} addAudit={addAudit} saveOrAlert={saveOrAlert} upsertProvider={upsertProvider} presupuestos={presupuestos} tasa={tasaCC} calcDisponible={calcDisponible} encolarPago={encolarPago} prefijo={CFG.prefijo} moduloPartida={CFG.moduloPartida} machines={esMaq ? machines : null} soloBorrador={isAsistenteSV} /></Modal>;
      case "edit": return <Modal title={`Editar solicitud — ${m.d.provider}`} onClose={() => setModal(null)} wide><PurchaseFormImpl purchase={m.d} co={co} userName={userName} setModal={setModal} getProject={getProject} allProjects={allProjects} purchases={purchases} providers={providers} addAudit={addAudit} saveOrAlert={saveOrAlert} upsertProvider={upsertProvider} presupuestos={presupuestos} tasa={tasaCC} calcDisponible={calcDisponible} encolarPago={encolarPago} prefijo={CFG.prefijo} moduloPartida={CFG.moduloPartida} machines={esMaq ? machines : null} soloBorrador={isAsistenteSV} /></Modal>;
      case "detail": return <Modal title={`Solicitud: ${m.d.provider} — ${m.d.projectCode}`} onClose={() => setModal(null)} wide><DetailView purchase={m.d} /></Modal>;
      case "borrador-supply": return <Modal title={`${m.d.codigo} — ${m.d.provider}`} onClose={() => setModal(null)} wide><BorradorSupplyFormImpl purchase={purchases.find(x => x.id === m.d.id) || m.d} presupuestos={presupuestos} providers={providers} purchases={purchases} calcDisponible={calcDisponible} tasa={tasaCC} puedeEnviar={canCreate} userName={userName} setModal={setModal} updatePurchase={updatePurchase} addAudit={addAudit} enviar={(p) => enviarBorradoresATesoreria([p])} devolver={esMaq ? null : devolverBorradorACompras} verArchivo={async (ref) => { try { const full = await store.getCloud(fileKey(ref.fileId)); if (!full?.dataUrl) return alert("No se pudo cargar el archivo."); setVisorGlobal({ ...full, name: full.name || ref.name }); } catch (e) { alert("Error: " + (e?.message || e)); } }} setProviders={setProviders} /></Modal>;
      case "corregir": return <Modal title={`Corregir proyecto / partida — ${m.d.codigo || m.d.provider}`} onClose={() => setModal(null)} wide><CorreccionFormImpl purchase={m.d} setModal={setModal} allProjects={allProjects} presupuestos={presupuestos} tasa={tasaCC} calcDisponible={calcDisponible} updatePurchase={updatePurchase} addAudit={addAudit} userName={userName} moduloPartida={CFG.moduloPartida} /></Modal>;
      case "pay": return <Modal title={`Registrar pago — ${m.d.provider}`} onClose={() => setModal(null)} wide><PaymentFormImpl purchase={m.d} setModal={setModal} addAudit={addAudit} updatePurchase={updatePurchase} sinConstancia={provSinConstancia(m.d.provider)} /></Modal>;
      case "abono": return <Modal title={`${m.modo === "convertir" ? "Pasar a abonos" : "Registrar abono"} — ${m.d.codigo || m.d.provider}`} onClose={() => setModal({ t: "detail", d: m.d })} wide><AbonoFormImpl purchase={purchases.find(x => x.id === m.d.id) || m.d} modo={m.modo} setModal={setModal} addAudit={addAudit} updatePurchase={updatePurchase} userName={userName} sinConstancia={provSinConstancia(m.d.provider)} /></Modal>;
      case "pedir-pago": return <Modal title={`Pedir pago — ${m.d.codigo || m.d.provider}`} onClose={() => setModal({ t: "detail", d: m.d })} wide><PedirPagoFormImpl purchase={purchases.find(x => x.id === m.d.id) || m.d} setModal={setModal} addAudit={addAudit} updatePurchase={updatePurchase} userName={userName} encolarPago={encolarPago} /></Modal>;
      case "new-project": return <Modal title="Nuevo proyecto" onClose={() => setModal(null)}><ProjectFormImpl allProjects={allProjects} upsertProjectMeta={upsertProjectMeta} renameProjectAlias={renameProjectAlias} setModal={setModal} onSaved={(short) => { if (m.returnTo) setModal(m.returnTo); }} /></Modal>;
      case "edit-project": return <Modal title={`Editar proyecto — ${m.d.short}`} onClose={() => setModal(null)}><ProjectFormImpl allProjects={allProjects} upsertProjectMeta={upsertProjectMeta} renameProjectAlias={renameProjectAlias} setModal={setModal} project={m.d} /></Modal>;
      case "provider-new":  return <Modal title="Nuevo proveedor" onClose={() => setModal(null)} wide><ProviderFormImpl setModal={setModal} upsertProvider={upsertProvider} subirConstanciaProveedor={subirConstanciaProveedor} /></Modal>;
      case "machine-new": return esMaq ? <Modal title="Nueva máquina" onClose={() => setModal(null)}><MachineFormImpl setModal={setModal} upsertMachine={upsertMachine} /></Modal> : null;
      case "machine-edit": return esMaq ? <Modal title={`Editar máquina — ${m.d.nombre}`} onClose={() => setModal(null)}><MachineFormImpl machine={m.d} setModal={setModal} upsertMachine={upsertMachine} deleteMachine={deleteMachine} /></Modal> : null;
      case "provider-edit": return <Modal title={`Editar proveedor — ${m.d.name}`} onClose={() => setModal(null)} wide><ProviderFormImpl provider={m.d} setModal={setModal} upsertProvider={upsertProvider} deleteProvider={esEditoraProveedores ? null : deleteProvider} subirConstanciaProveedor={subirConstanciaProveedor} /></Modal>;
      case "send-pickup":   return <Modal title={`🚛 Enviar a Logistica — ${m.d.provider}`} onClose={() => setModal(null)}><SendPickupFormImpl purchase={m.d} provider={findProviderByName(m.d.provider)} setModal={setModal} enviarAOrdenRecogida={enviarAOrdenRecogida} /></Modal>;
      case "entrega-directa": return <Modal title={`🏪 La entrega el proveedor — ${m.d.provider}`} onClose={() => setModal(null)}><EntregaDirectaFormImpl purchase={m.d} provider={findProviderByName(m.d.provider)} setModal={setModal} marcarEntregaDirecta={marcarEntregaDirecta} /></Modal>;
      default: return null;
    }
  };


  // ── MODAL: cerrar rezagadas del flujo anterior (solo Gerson) ──
  const modalRezagadas = () => {
    if (!rez) return null;
    const enLote = rez.modo === "lote";
    const candidatas = enLote
      ? cp.filter(z => (z.status === "pagado" || z.status === "finalizado") && !yaCerradaConta(z)
          && (!rez.hasta || String(z.paidAt || z.paymentDate || "").slice(0, 10) <= rez.hasta))
      : [rez.purchase];
    const responsable = (rez.quien === "__otro__" ? rez.otro : rez.quien).trim();
    const gente = [...new Set(USERS.map(u => u.label).filter(Boolean))].sort();
    return <div style={{ position: "fixed", inset: 0, background: "rgba(44,42,40,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1200, padding: 16 }} onClick={() => !rezSaving && setRez(null)}>
      <div onClick={e => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, padding: 22, width: 520, maxWidth: "96vw", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 24px 70px rgba(0,0,0,.25)" }}>
        <div style={{ fontSize: 17, fontWeight: 900, color: CHARCOAL }}>✅ Cerrar contablemente {enLote ? "en lote" : "esta solicitud"}</div>
        <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4, lineHeight: 1.5 }}>
          Para las compras <b>rezagadas del flujo anterior</b>: las que ya cerraron con Contabilidad en la vida real pero quedaron varadas en el sistema. No pide archivo — solo queda registrado quién las cerró.
        </div>

        {enLote
          ? <div style={{ marginTop: 14, background: "#FAF5EE", border: "1px solid #E6D8C6", borderRadius: 10, padding: 12 }}>
              <label style={{ fontSize: 10.5, fontWeight: 800, color: "#92400E", textTransform: "uppercase", letterSpacing: 0.5 }}>Cerrar todo lo pagado HASTA esta fecha</label>
              <input type="date" value={rez.hasta || ""} onChange={e => setRez(r => ({ ...r, hasta: e.target.value }))}
                style={{ display: "block", marginTop: 6, padding: "8px 12px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13, fontFamily: "inherit", width: "100%" }} />
              <div style={{ fontSize: 12, color: "#78350F", marginTop: 8, fontWeight: 700 }}>
                {rez.hasta ? `Se van a cerrar ${candidatas.length} solicitud(es) pagadas hasta el ${rez.hasta}.` : `Sin fecha: se cerrarían TODAS las ${candidatas.length} abiertas. Poné la fecha de corte del flujo viejo.`}
              </div>
            </div>
          : <div style={{ marginTop: 14, background: "#F8F2E6", borderRadius: 10, padding: 12, fontSize: 13 }}>
              <div style={{ fontWeight: 800, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11.5, color: "#64748b" }}>{rez.purchase.codigo || "sin código"}</div>
              <div style={{ fontWeight: 800, color: CHARCOAL, marginTop: 2 }}>{rez.purchase.provider}</div>
              <div style={{ color: "#475569", fontSize: 12 }}>{String(rez.purchase.description || "").slice(0, 100)}</div>
              <div style={{ color: "#059669", fontWeight: 800, marginTop: 3 }}>{fmtL(rez.purchase.amount)}</div>
            </div>}

        <div style={{ marginTop: 14 }}>
          <label style={{ fontSize: 10.5, fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5 }}>¿Quién la cerró con Contabilidad? *</label>
          <select value={rez.quien} onChange={e => setRez(r => ({ ...r, quien: e.target.value }))}
            style={{ display: "block", width: "100%", marginTop: 6, padding: "9px 12px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13, fontFamily: "inherit", background: "#fff" }}>
            <option value="">— Elegí —</option>
            {gente.map(g => <option key={g} value={g}>{g}</option>)}
            <option value="__otro__">✏️ Otro (escribir)…</option>
          </select>
          {rez.quien === "__otro__" && <input value={rez.otro} onChange={e => setRez(r => ({ ...r, otro: e.target.value }))}
            placeholder="Nombre de quien cerró" autoFocus
            style={{ display: "block", width: "100%", marginTop: 8, padding: "9px 12px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13, fontFamily: "inherit" }} />}
        </div>

        <div style={{ marginTop: 12 }}>
          <label style={{ fontSize: 10.5, fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5 }}>Nota (opcional)</label>
          <input value={rez.nota} onChange={e => setRez(r => ({ ...r, nota: e.target.value }))}
            placeholder="ej. cerradas con conta antes del nuevo flujo"
            style={{ display: "block", width: "100%", marginTop: 6, padding: "9px 12px", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: 13, fontFamily: "inherit" }} />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
          <Btn variant="ghost" disabled={rezSaving} onClick={() => setRez(null)}>Cancelar</Btn>
          <Btn variant="success" disabled={rezSaving || !responsable || candidatas.length === 0} onClick={async () => {
            if (!responsable) return alert("Elegí o escribí quién la cerró.");
            if (enLote && !confirm(`¿Cerrar ${candidatas.length} solicitud(es) como rezagadas?\n\nResponsable: ${responsable}\n\nPasan directo a "Cerradas contablemente" y sus despachos abiertos en Logística también se cierran.`)) return;
            setRezSaving(true);
            try {
              const ok = await aplicarCierreRezagadas(candidatas, responsable, rez.nota);
              if (ok) { setRez(null); alert(`✅ ${candidatas.length} solicitud(es) cerradas contablemente a nombre de ${responsable}.`); }
            } finally { setRezSaving(false); }
          }}>{rezSaving ? "Cerrando…" : `Cerrar ${enLote ? candidatas.length + " solicitud(es)" : "esta compra"}`}</Btn>
        </div>
      </div>
    </div>;
  };

  // ── LAYOUT ──
  // Sin emojis (rediseño 31-ago): pestañas de texto limpio, estilo IST.
  const allNav = [
    { id: "dashboard", label: "Dashboard" },
    // Calendario de Pago va JUSTO después del Dashboard (24-sep-2026, pedido
    // de Gerson).
    { id: "calendario", label: "Calendario de Pago" },
    // "Prioridades" va ANTES de Solicitudes (18-sep, pedido de Gerson: "un
    // apartado al lado de solicitudes, o antes mejor dicho"): es la cola de
    // pago que Finanzas le ordena a Tesorería.
    { id: "prioridades", label: "Prioridades" },
    // "Cuentas por pagar" va DESPUÉS de Prioridades (21-sep): es la
    // calendarización de lo que puede esperar y de lo que vino a crédito.
    { id: "cxp", label: "Cuentas por pagar" },
    { id: "list", label: "Solicitudes" },   // 2ª pestaña (3-sep, pedido de Gerson)
    // "costos" se retiró (31-ago, pedido de Gerson: "es lo mismo que el
    // Dashboard y nos quita espacio") — el Reporte ejecutivo PDF se genera
    // desde el Dashboard. renderCostos queda sin pestaña.
    { id: "resumen", label: "Supply Chain" },
    { id: "projects", label: "Proyectos" },
    // GeoMachinery (28-sep-2026): sus dos pestañas propias — el catálogo de
    // máquinas y los costos por máquina (reporte ejecutivo).
    ...(esMaq ? [{ id: "machines", label: "Máquinas" }, { id: "mimaq", label: "Mi máquina" }, { id: "mantmaq", label: "Mantenimientos" }, { id: "costos", label: "Costos" }] : []),
    { id: "ana", label: "Por coordinar" },
    { id: "entregas", label: "Entregas de proveedor" },
    // Accounting (28-sep-2026): Por cerrar contable + Cerradas en una sola
    // pestaña con dos cajas de entrada (las secciones internas siguen siendo
    // "conta" y "cerradas", por eso la pestaña se marca activa en las tres).
    { id: "accounting", label: "Accounting" },
    { id: "providers", label: "Proveedores" },
  ];
  // Dashboard y Resumen (command center) solo para admin/gerencia/costos —
  // quien necesita seguimiento end-to-end. Ana ve su Kanban.
  const canSeeDashboard = isAdmin || isGerencia || isCostos || isVisorCompras || isCoordinadorMaquinas;
  // 11-dic-2026 (Gerson): Ana y Jorge también ven Supply Chain, para seguir que
  // logística recoja y entregue lo que se coordinó desde Por coordinar.
  const canSeeResumen = canSeeDashboard || isAnaRol || isRecepcion;
  // Prioridades es la cola de pago: la arma Finanzas y la ejecuta Tesorería.
  // Jorge (recepción) y Ana no tienen nada que hacer ahí.
  const canSeePri = canEditPri || isGerencia || isVisorCompras || isCoordinadorMaquinas;
  // Costos de maquinaria: SOLO admin / gerencia / costos. Fernando NO la ve ni
  // exporta (pedido de Gerson 19-ago-2026).
  const canSeeCostosMaq = esMaq && (isAdmin || isGerencia || isCostos);
  const visibleNav = isCierreConta
    ? allNav.filter(n => n.id === "accounting" || n.id === "providers")
    : isAsistenteSV
    ? allNav.filter(n => n.id === "list")
    : isAsistenteCompras && !esMaq
    ? allNav.filter(n => n.id === "resumen" || n.id === "ana" || n.id === "entregas" || n.id === "accounting" || n.id === "providers")
    : allNav.filter(n => {
        if (n.id === "resumen") return canSeeResumen;
        if (n.id === "dashboard") return canSeeDashboard;
        if (["prioridades", "cxp", "calendario"].includes(n.id)) return canSeePri;
        if (n.id === "costos") return canSeeCostosMaq;
        if (n.id === "mimaq") return canManageMachines;
        return true;
      });
  const roleLabel = isAdmin ? "Operaciones"
    : isTesoreria ? "Tesoreria"
    : isGerencia ? "Gerencia (solo lectura)"
    : isCierreConta ? "Cierre contable (solo lectura)"
    : isAsistenteSV ? "Asistente administrativa (borradores)"
    : isVisorCompras ? "Visor de Compras (solo lectura)"
    : userRole === "compras_ops" ? "Compras / Operaciones"
    : isCostos ? "Costos / Operaciones"
    : isCoordinadorMaquinas ? "Coord. Máquinas"
    : isAsistenteCompras ? "Asistente de Compras"
    : isRecepcion ? "Recepcion"
    : userRole;
  const logoUrl = `${import.meta.env.BASE_URL}brand/logo-color.png`;

  return <div className="gt-entra-modulo" style={{ display: "flex", flexDirection: "column", minHeight: "100dvh", height: "100dvh", fontFamily: "inherit", background: "#F9F9F8", color: CHARCOAL }}>
    {/* Sistema visual compartido (tokens + clases gt-*). ⚠ SIN `precedence`. */}
    <style>{GT_CSS}</style>
    {/* Manchas de brillo (fixed, z0): sin ellas el backdrop-filter del vidrio
        no tiene nada que difuminar. Header/nav/contenido van con zIndex 1+. */}
    <div className="gt-brillo gt-brillo-a" aria-hidden />
    <div className="gt-brillo gt-brillo-b" aria-hidden />

    {/* CELULAR (3-nov-2026): barra de app + menú lateral (movil.jsx). */}
    {isMobile && (() => {
      const ico = esMaq ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg> : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" /></svg>;
      return <>
        <style>{MOVIL_CSS}</style>
        <BarraMovil titulo={CFG.nombre} icono={ico} usuario={userName} rol={roleLabel} onLogout={onLogout} />
        <BarraInferior tituloMas={CFG.nombre} principales={["list", "prioridades", "dashboard"]} secciones={visibleNav} activa={["accounting", "conta", "cerradas"].includes(sec) ? "accounting" : sec} onElegir={setSec} />
      </>;
    })()}
    {!isMobile && <>
    {/* HEADER (rediseño 31-ago, estilo IST): compacto — volver, logo y nombre
        del módulo a la izquierda; usuario y salida a la derecha. El hero con
        la ilustración del carrito se retiró ("estilo apple, sin saturar"). */}
    <div style={{ position: "relative", zIndex: 2, flexShrink: 0, borderBottom: "1px solid rgba(44,42,40,.08)", padding: isMobile ? "10px 12px" : "12px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 12, minWidth: 0 }}>
        {onBack && <button className="gt-circulo" onClick={onBack} title="Volver al panel" aria-label="Volver al panel" style={{ width: 40, height: 40, fontSize: 17 }}>←</button>}
        <Logo size={isMobile ? 28 : 34} />
        {/* El dibujito del carrito identifica el módulo (1-sep: "en vez de
            que diga GeoShopping"). El nombre queda en el title/aria. */}
        <div title={esMaq ? "GeoMachinery — Repuestos & Tesorería" : "GeoShopping — Compras & Tesorería"} aria-label={CFG.nombre} style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(232,118,45,.12)", color: "var(--naranja-tinta)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          {esMaq
            // Llave inglesa (mismo ícono de GeoMachinery en el panel de control)
            ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg>
            : <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" /></svg>}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}>
        {!isMobile && <div style={{ textAlign: "right" }}>
          <div style={{ font: "600 13px/1.3 var(--sans)", color: "var(--text)" }}>{userName || "Usuario"}</div>
          <div className="gt-label" style={{ color: "var(--text-3)", marginTop: 2 }}>{roleLabel}</div>
        </div>}
        {onLogout && <button onClick={onLogout} title="Cerrar sesión" style={{ minHeight: 36, padding: "8px 14px", borderRadius: 999, border: "1px solid rgba(192,57,43,.25)", background: "rgba(192,57,43,.06)", color: "#B03024", font: "700 12px/1 var(--sans)", cursor: "pointer" }}>Cerrar sesión</button>}
      </div>
    </div>

    {/* TOPNAV — texto limpio sin emojis, subrayado naranja en la activa */}
    <div style={{
      position: "relative",
      zIndex: 2,
      display: "flex",
      borderBottom: "1px solid rgba(44,42,40,.08)",
      overflowX: "auto",
      whiteSpace: "nowrap",
      flexShrink: 0,
      paddingLeft: isMobile ? 8 : 20,
      scrollbarWidth: "thin",
    }}>
      {visibleNav.map(n => {
        const active = n.id === "accounting" ? ["accounting", "conta", "cerradas"].includes(sec) : sec === n.id;
        return <button
          key={n.id}
          onClick={() => setSec(n.id)}
          style={{
            padding: isMobile ? "12px 14px" : "14px 18px",
            background: "transparent",
            border: "none",
            boxShadow: active ? `inset 0 -2px 0 ${ORANGE}` : "none",
            color: active ? "var(--naranja-tinta)" : "var(--text-3)",
            cursor: "pointer",
            fontSize: 13.5,
            fontWeight: active ? 800 : 600,
            fontFamily: "inherit",
            transition: "color .15s",
            whiteSpace: "nowrap",
          }}
          onMouseEnter={e => { if (!active) e.currentTarget.style.color = "var(--text)"; }}
          onMouseLeave={e => { if (!active) e.currentTarget.style.color = "var(--text-3)"; }}
        >{n.label}</button>;
      })}
    </div>

    </>}

    {/* CONTENIDO — sin strip de título: la pestaña activa ya dice dónde estás
        (pedido 31-ago: "quitemos ese texto, es repetitivo") */}
    <div style={{ position: "relative", zIndex: 1, flex: 1, overflow: "auto" }}>
      <div style={{ padding: isMobile ? "8px 14px 20px 14px" : "12px 32px 28px 32px" }}>{isMobile && <TituloMovil>{(visibleNav.find(n => n.id === (["conta", "cerradas"].includes(sec) ? "accounting" : sec)) || {}).label}</TituloMovil>}{
        sec === "dashboard" ? renderDashboard()
          : sec === "prioridades" ? renderPrioridades()
          : sec === "cxp" ? renderCxp()
          : sec === "calendario" ? renderCalendario()
          : sec === "resumen" ? renderSupplyChain()
          : sec === "projects" ? renderProjects()
          : sec === "providers" ? renderProviders()
          : sec === "ana" ? renderAnaKanban()
          : sec === "entregas" ? renderEntregasProveedor()
          : sec === "accounting" ? renderAccounting()
          : sec === "conta" ? renderConta()
          : sec === "cerradas" ? renderCerradas()
          : sec === "machines" && esMaq ? <MaquinasVista machines={machines} MQ={MQ} compras={cp} canEdit={canManageMachines} isAdmin={isAdmin} isMobile={isMobile} user={{ username: userKey, nombre: userName }} onNueva={() => setModal({ t: "machine-new" })} onEliminar={deleteMachine} />
          : sec === "mimaq" && esMaq && canManageMachines ? <MiMaquina machines={machines} MQ={MQ} user={{ username: userKey, nombre: userName }} isMobile={isMobile} onVerFicha={(id) => { MQ.setFichaTab("horo"); MQ.setFichaId(id); setSec("machines"); }} />
          : sec === "mantmaq" && esMaq ? <MantenimientosMaq machines={machines} MQ={MQ} canEdit={canManageMachines} isAdmin={isAdmin} isMobile={isMobile} user={{ username: userKey, nombre: userName }} onVerFicha={(id, tab = "mant") => { MQ.setFichaTab(tab); MQ.setFichaId(id); setSec("machines"); }} />
          : sec === "costos" && canSeeCostosMaq ? renderCostosMaq()
          : renderList()
      }</div>
    </div>
    {/* Usuarios read-only (gerencia, visor de compras) SOLO pueden abrir el
        modal de detalle — es de solo lectura (sin botones de mutacion). El
        resto de modales (nuevo/editar/pagar/etc.) sigue bloqueado para ellos. */}
    {(!canViewOnly || modal?.t === "detail" || (canManageProviders && String(modal?.t || "").startsWith("provider"))) && renderModal()}
    {visorGlobal && <VisorArchivo archivo={visorGlobal} onClose={() => setVisorGlobal(null)} />}
    {renderPriModal()}
    {renderCxpModal()}
    {modalRezagadas()}
    {visor && <VisorArchivo archivo={visor} onClose={() => setVisor(null)} />}
  </div>;
}

const TH = { padding: "10px 14px", textAlign: "left", color: "var(--text-3, #475569)", fontWeight: 700, borderBottom: "1px solid var(--hairline, #E2E8F0)", whiteSpace: "nowrap", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.3 };
const TD = { padding: "10px 14px", color: "var(--text-2, #334155)", whiteSpace: "nowrap", fontSize: 13 };
