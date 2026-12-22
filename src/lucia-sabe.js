// LO QUE LUCÍA SABE DEL SISTEMA (22-dic-2026, Gerson: "que aprenda cómo funciona el
// sistema, todo; ahorita solo está aprendiendo"). PURO: el manual del flujo de compras
// (quién hace qué y en qué paso) y "¿dónde está la SUP-…?" leído de GeoSupply.
// Pruebas: tests/lucia.test.mjs
import { ESTADOS_LINEA } from "./geosupply-calc.js";

const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fc = (iso) => { const d = String(iso || "").slice(0, 10); return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : ""; };

/** Quién tiene la pelota en cada estado de una línea de GeoSupply. */
export const QUIEN_TIENE = {
  pendiente_coord: "vos (el Coordinador): trae alguna alerta y espera tu visto bueno",
  revision_almacen: "Almacén (Óscar Paz): revisa si hay en el Almacén Central antes de comprar",
  plantel_pendiente: "el plantel/taller: se produce o ya está ahí",
  por_cotizar: "Compras (Ana): tiene que conseguir la cotización",
  cotizada: "vos: la cotización espera que la apruebes",
  comprada: "Finanzas y Tesorería: es una solicitud de pago en GeoShopping",
  despachada_almacen: "nadie: salió del Almacén Central",
  plantel_enviado: "nadie: salió del plantel",
  resuelta: "nadie: se resolvió sin compra",
  rechazada: "nadie: se rechazó",
};

export const MANUAL = [
  { re: /(como funciona|flujo|proceso|pasos|ciclo).*(compra|solicitud|supply|sistema)|como se compra|como compramos/,
    t: "Así camina una compra:\n1. El ingeniero pide en GeoSupply (contra la receta de GeoCost de su proyecto).\n2. Si trae alerta (fuera de receta, pasa el saldo, sin justificar) te llega a vos; si no, va directo a Almacén.\n3. Óscar revisa si hay en el Almacén Central o en el plantel: si hay, sale de ahí sin comprar.\n4. Si no hay, pasa a Compras: Ana pide la cotización y la carga.\n5. Vos aprobás la cotización y nace la solicitud de pago en GeoShopping (borrador).\n6. Finanzas (Christian) la revisa y la aprueba; la Lic. Carolina la paga en Tesorería.\n7. Ana decide cómo llega: Logística la lleva o el proveedor la entrega; se firma la ficha de recibido.\n8. Con la factura se cierra con contabilidad (Accounting)." },
  { re: /(receta|geocost|presupuesto)/,
    t: "La receta es el presupuesto de cada proyecto en GeoCost: qué materiales lleva y cuánto. Cuando un ingeniero pide algo que no está en la receta o que pasa lo que queda de su partida, la solicitud trae alerta y te llega a vos. Si un proyecto no tiene receta (Cataleya, PLAN-TALLER), no hay contra qué comparar: por eso te propongo armarlas." },
  { re: /(almacen|oscar|plantel|taller)/,
    t: "Antes de comprar, todo pasa por Almacén: Óscar revisa si hay en el Almacén Central (GeoInventory) o si lo produce el plantel/taller (placas, varillas roscadas). Si hay, lo despacha al proyecto y no se compra. Además, GeoSupply le avisa solo lo que tiene que mandar según la planificación de Neftalí." },
  { re: /(cotiza|ana)/,
    t: "Cotizar es de Ana: toma lo que quedó \"por cotizar\", pide precio al proveedor y carga la cotización (puede subir el PDF y el sistema la lee). Después vos la aprobás o la rechazás. Si la rechazás, la línea vuelve a \"por cotizar\" y hay que buscar otra. Yo le puedo decir a quién pedírselo y quién lo da más barato (pestaña Guía)." },
  { re: /(finanzas|christian|tesoreria|carolina|pago|pagar|geoshopping)/,
    t: "Cuando aprobás una cotización nace un borrador en GeoShopping. Christian (Finanzas) lo revisa y lo aprueba: puede devolverlo (por ejemplo \"se compra desde caja\") y entonces la línea vuelve a cotizarse. La Lic. Carolina paga en el orden de Prioridades o según Cuentas por pagar. Si es a crédito, se paga en abonos." },
  { re: /(entrega|logistica|ficha|recib)/,
    t: "Pagada la compra, Ana decide en \"Por coordinar\" cómo llega: Logística la va a traer, el proveedor la entrega en obra, o es un servicio. En cualquier caso tiene que volver una ficha de recibido firmada por el ingeniero." },
  { re: /(cierre|contab|accounting|factura)/,
    t: "El último paso es el cierre contable: con la factura (o el paquete completo) la compra pasa a Cerradas en Accounting. Andrés vigila lo que lleva más de 30 días pagado sin cerrar." },
  { re: /(estado|estados|que significa|que es).*(pendiente|cotizar|cotizada|comprada|revision|plantel|resuelt)|significa/,
    t: Object.entries(ESTADOS_LINEA).map(([k, e]) => `• ${e.label}: ${QUIEN_TIENE[k] ? `la tiene ${QUIEN_TIENE[k]}` : ""}`).join("\n") },
  { re: /(quien hace que|roles|quien es quien|equipo de compras)/,
    t: "• Ingenieros residentes: piden en GeoSupply.\n• Vos: apruebas lo que trae alerta y las cotizaciones.\n• Óscar (Almacén): revisa y despacha lo que hay.\n• Ana (Compras): cotiza, coordina la entrega y el cierre.\n• Christian (Finanzas): aprueba los pagos.\n• Lic. Carolina (Tesorería): paga.\n• Neftalí (Planificación): programa el material de cada día.\n• Yo, Lucía: te propongo qué aprobar, a quién comprarle y aviso lo que se atrasa." },
];

/** "¿Dónde está la SUP-2026-0055?" → estado de cada línea, quién la tiene y desde cuándo. */
export const dondeEsta = (folioTxt, solicitudes = []) => {
  const m = String(folioTxt).match(/(?:sup-?)?(\d{4})?-?(\d{1,4})/i); if (!m) return null;
  const num = m[2].padStart(4, "0");
  const s = solicitudes.find(x => String(x.folio || "").endsWith("-" + num) && (!m[1] || String(x.folio).includes(m[1])));
  if (!s) return { texto: `No encuentro la solicitud ${m[2]}.` };
  if (s.estado === "cancelada") return { texto: `La ${s.folio} (${s.projectCode}) la canceló el ingeniero.` };
  const lineas = (s.lineas || []).map(l => {
    const e = ESTADOS_LINEA[l.estado];
    const ult = (s.audit || []).filter(a => a.lineaId === l.id).pop();
    return `• ${l.descripcion}: ${e ? e.label.toLowerCase() : l.estado}${ult ? ` desde el ${fc(ult.at)}` : ""}${QUIEN_TIENE[l.estado] ? ` — la tiene ${QUIEN_TIENE[l.estado].split(":")[0]}` : ""}`;
  });
  return { texto: `${s.folio} · ${s.projectCode} · pedida el ${fc(s.fechaEnvio || s.createdAt)} por ${String(s.residente || "").split(".")[0]}:\n${lineas.join("\n")}` };
};

/** Si la pregunta es sobre cómo funciona el sistema o dónde está una solicitud, la contesto; si no, null. */
export const responderManual = (pregunta, { solicitudes = [] } = {}) => {
  const q = norm(pregunta);
  if (/\bsup\b|sup-|solicitud\s*\d|(donde|como) (esta|va|anda).*\d/.test(q) && /\d/.test(q)) return dondeEsta(q.replace(/^.*?(sup[- ]?|solicitud\s*|\b)(?=\d)/, ""), solicitudes);
  // "¿Dónde cotizo varilla?" o "quién vende cemento" son de la Guía, no del manual.
  if (/(donde|quien|precio|cuanto|proveedor|vende)/.test(q) && !/(como funciona|que es|que hace|flujo|proceso|quien hace|quien es quien|significa)/.test(q)) return null;
  const hit = MANUAL.find(x => x.re.test(q));
  return hit ? { texto: hit.t } : null;
};
