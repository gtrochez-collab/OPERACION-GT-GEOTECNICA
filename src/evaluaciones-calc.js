// =====================================================================
// EVALUACIONES POR EQUIPO — lógica PURA (sin React ni store; Node-safe)
// 9-dic-2026, Gerson: "que cada jefe evalúe a SU equipo, en GeoTeam; no
// puede ser la misma métrica para todos: no puedo evaluar a Fernando lo
// mismo que a Ana". Para el cierre de año; SIN capataces, operadores ni
// cuadrillas (Gerson: "todavía no estamos en ese punto").
//
// Keys (solo getCloud, prefijo hr-eval en SKIP_LOCAL_PREFIXES):
//   hr-eval-config  { plantillas [{id, nombre, criterios [{id, nombre, ayuda, peso}]}],
//                     equipos [{id, nombre, evaluador (username), evaluadorNombre, plantillaId,
//                               miembros [{id, tipo emp|jornal|libre, empId, jornalId, nombre, cargo, plantillaId?}]}],
//   (un jornal de hr-jornaleros entra con tipo "jornal" + jornalId; una persona puede estar
//    en DOS equipos —Neftalí: lo evalúan el Dr. Edy y el Ing. Iglesias— y su calificación
//    final es el promedio de lo que le dieron)
//                     ciclos [{id, nombre, estado abierto|cerrado, fechaLimite YYYY-MM-DD}], updatedAt, updatedBy }
//   hr-evaluaciones [{id, cicloId, equipoId, miembroId, empId, nombre, cargo,
//                     plantillaId, plantillaNombre, criterios [{id, nombre, ayuda, peso, nota 1-5|null, comentario}],
//                     fortalezas, mejoras, compromisos, estado borrador|enviada, nota,
//                     evaluador {username, nombre}, cargadaPor {username, nombre},
//                     createdAt, updatedAt, enviadaAt, historial [{accion, por, at}]}]
// Los criterios se COPIAN a la evaluación: cambiar la plantilla después no
// altera lo ya evaluado.
// =====================================================================

export const KEY_EVAL_CONFIG = "hr-eval-config";
export const KEY_EVALUACIONES = "hr-evaluaciones";

export const ESCALA = [
  { n: 1, corto: "Muy bajo", label: "Muy por debajo de lo esperado" },
  { n: 2, corto: "Bajo", label: "Por debajo de lo esperado" },
  { n: 3, corto: "Cumple", label: "Cumple lo esperado" },
  { n: 4, corto: "Supera", label: "Supera lo esperado" },
  { n: 5, corto: "Sobresale", label: "Sobresaliente" },
];

// Quiénes ven TODAS las evaluaciones y administran equipos y criterios.
export const ROLES_EVAL_ADMIN = ["admin", "tesoreria"];
export const esAdminEval = (rol) => ROLES_EVAL_ADMIN.includes(rol);

const c = (id, nombre, ayuda, peso = 1) => ({ id, nombre, ayuda, peso });
// Gerson (10-dic-2026): TODAS las evaluaciones llevan 8 preguntas: 5 del puesto + estas 3 estándar.
// ESCONDIDAS a propósito (11-dic-2026, Gerson: "no lo pongas visible para nadie hasta que cerremos todas"):
// ni la pestaña Evaluaciones ni "Evaluar a mi equipo" salen mientras esto sea false.
export const EVALUACIONES_ABIERTAS = false;

export const ESTANDAR = [
  c("puntualidad", "Puntualidad y cumplimiento de horario", "¿Llega a tiempo, cumple su jornada y avisa cuando no puede venir?"),
  c("presion", "Manejo de la presión", "¿Mantiene la calma y responde bien cuando hay urgencias o mucha carga?"),
  c("actitud", "Actitud y disposición", "¿Tiene buena actitud, trata con respeto y ayuda al equipo y a la empresa?"),
];

// Los que evalúa la Lic. Carolina van SIN puntualidad (Gerson, 19-dic-2026): 7 preguntas.
export const ESTANDAR_DIRECCION = ESTANDAR.filter(k => k.id !== "puntualidad");

// Criterios de arranque por equipo. Gerson los ajusta en Evaluaciones → Criterios.
// APROBADOS por Gerson (19-dic-2026, "visto bueno"): pl-rrhh (Ana), pl-logistica (Óscar),
// pl-maquinas (Fernando), pl-servicio (Magdiel, Ricardo, Redys, Kevin Euceda),
// pl-almacen, pl-motoristas, pl-taller (soldadores) y pl-torno (Moisés y Leonardo) — los de Óscar;
// pl-operaciones (Gerson), pl-finanzas (Christian) y pl-maquinas-fondos (Fernando) — los evalúa la Lic. Carolina, con 7 (sin puntualidad);
// pl-contabilidad (Liliana y Kenia, las evalúa Christian); pl-residentes (los del Dr. Edy); pl-planificacion (Neftalí) y pl-estimaciones (Kathleen), de sus perfiles de puesto PMO-PP-002/003;
// pl-diseno (Ivonne, con inclinómetros) y pl-dibujo (Neftalí), los evalúa el Ing. Iglesias.
// Los que evalúa el Dr. Flores (Gerencias, 19-dic-2026): su mirada de dueño, 7 preguntas (5 el Ing. Iglesias).
const G = {
  resultados: c("resultados", "Resultados de su área", "¿Su área cumplió lo que se esperaba este año?"),
  dinero: c("dinero", "Cuidado del dinero de la empresa", "¿Cuida el costo y el gasto de su área, y ayuda a que los proyectos dejen utilidad?"),
  decisiones: c("decisiones", "Toma de decisiones", "¿Toma buenas decisiones a tiempo y se hace responsable de los resultados de su área?"),
  cliente: c("cliente", "Comunicación con el cliente", "¿Cómo es su comunicación con el cliente en lo que toca a su área: clara, oportuna y profesional?"),
  confianza: c("confianza", "Confianza y comunicación con la dirección", "¿Mantiene informada a la dirección, dice las cosas como son y se le puede confiar su área?"),
  presion: c("presion", "Manejo de la presión", "¿Mantiene la calma y responde bien cuando hay urgencias o mucha carga?"),
  equipo: c("equipo", "Manejo de su equipo", "¿Organiza, exige y saca adelante a su gente?"),
};

export const PLANTILLAS_BASE = [
  { id: "pl-jefaturas", nombre: "Dirección y jefaturas de área", criterios: [
    c("resultados", "Resultados del área", "Lo que el área entregó en el año contra lo que se esperaba"),
    c("liderazgo", "Liderazgo y desarrollo de su equipo", "Dirige, forma y da seguimiento a su gente"),
    c("planificacion", "Planificación y cumplimiento de metas", "Se adelanta, pone fechas y las cumple"),
    c("recursos", "Manejo del presupuesto y los recursos", "Cuida costos, equipo y tiempo de la empresa"),
    c("decisiones", "Toma de decisiones", "Decide con criterio y se hace cargo del resultado"),
    ...ESTANDAR,
  ] },
  { id: "pl-rrhh", nombre: "Recursos Humanos y apoyo a compras", criterios: [
    c("expedientes", "Contratos, altas y bajas y asistencia al día", "¿Los contratos, las altas y bajas y la asistencia de su gente quedan al día y sin errores?"),
    c("solicitudes", "Atención de las solicitudes del personal", "¿Atiende y resuelve a tiempo vacaciones, permisos, constancias y reportes?"),
    c("coordinar", "Coordinación de lo pagado hacia el proyecto", "¿Coordina a tiempo lo que ya se pagó para que llegue al proyecto, sin que se le acumule?"),
    c("cotizar", "Cotizaciones", "¿Cotiza bien y rápido lo que piden los proyectos, buscando buen precio?"),
    c("confidencialidad", "Discreción y criterio", "¿Maneja con discreción y criterio la información del personal?"),
    ...ESTANDAR,
  ] },
  { id: "pl-logistica", nombre: "Logística, almacén y taller (jefatura)", criterios: [
    c("orden", "Orden e inventario", "¿El almacén, el taller y el plantel están ordenados y lo que hay está inventariado?"),
    c("despachos", "Despachos y flota", "¿Lo que piden los proyectos llega a tiempo y los vehículos están en buen estado y bien controlados?"),
    c("liderazgo", "Liderazgo y coordinación", "¿Organiza a su equipo y coordina bien con los proyectos y compras?"),
    c("disponibilidad", "Disponibilidad y solución de problemas", "¿Está disponible cuando la operación lo necesita y resuelve los imprevistos?"),
    c("fondos", "Manejo y trazabilidad de los fondos", "¿Maneja bien las cajas chicas de su área: pide lo justo, registra cada gasto con su factura y liquida a tiempo?"),
    ...ESTANDAR,
  ] },
  { id: "pl-maquinas", nombre: "Gestión de máquinas (jefatura)", criterios: [
    c("disponibilidad", "Disponibilidad de la maquinaria", "¿La maquinaria está disponible cuando el proyecto la necesita, sin paros por falta de mantenimiento?"),
    c("preventivo", "Horómetro y mantenimiento preventivo", "¿Lleva al día el horómetro y los mantenimientos preventivos de cada máquina?"),
    c("respuesta", "Respuesta ante fallas", "¿Cuando una máquina falla, responde rápido y la vuelve a poner a trabajar?"),
    c("costos", "Control del gasto y de las cajas chicas", "¿Controla el gasto en repuestos y reparaciones, y maneja bien sus cajas chicas: lo justo, cada gasto con su factura y liquidado a tiempo?"),
    c("liderazgo", "Liderazgo del servicio técnico", "¿Organiza, enseña y saca adelante a su equipo de servicio técnico?"),
    ...ESTANDAR,
  ] },
  { id: "pl-servicio", nombre: "Servicio técnico (mecánicos)", criterios: [
    c("calidad", "Calidad de las reparaciones", "¿El trabajo queda bien hecho y la máquina no regresa por la misma falla?"),
    c("respuesta", "Tiempo de respuesta", "¿Atiende rápido cuando se le llama y termina en el tiempo acordado?"),
    c("conocimiento", "Diagnóstico y conocimiento técnico", "¿Encuentra la falla y sabe cómo resolverla sin estar probando a ciegas?"),
    c("herramientas", "Cuidado de herramientas y repuestos", "¿Cuida las herramientas, no pierde ni desperdicia repuestos y devuelve lo que usa?"),
    c("seguridad", "Seguridad, orden y limpieza", "¿Usa su equipo de protección y deja el área y la máquina limpias y ordenadas?"),
    ...ESTANDAR,
  ] },
  { id: "pl-almacen", nombre: "Almacén y auxiliares", criterios: [
    c("entregas", "Exactitud y rapidez en las entregas", "¿Entrega exactamente lo que se pide, a tiempo y sin atrasar a los proyectos?"),
    c("registro", "Registro en el sistema", "¿Carga en GeoInventory las entradas, salidas y conteos el mismo día?"),
    c("mandados", "Mandados y diligencias", "¿Hace rápido y bien los mandados que se le encargan y, cuando anda en la moto, maneja con cuidado y la cuida?"),
    c("orden", "Orden, limpieza y cuidado", "¿Mantiene el almacén y las oficinas limpios y ordenados, y cuida que nada se dañe ni se pierda?"),
    c("disposicion", "Disposición para apoyar", "¿Apoya cuando se le necesita, incluso quedándose más tarde para dejar todo listo para el día siguiente?"),
    ...ESTANDAR,
  ] },
  { id: "pl-motoristas", nombre: "Motoristas", criterios: [
    c("manejo", "Manejo seguro", "¿Maneja con prudencia y respeta las leyes de tránsito, sin accidentes ni multas?"),
    c("vehiculo", "Cuidado del vehículo", "¿Mantiene el vehículo limpio, revisa aceite, llantas y frenos, y reporta las fallas a tiempo?"),
    c("entregas", "Puntualidad en las entregas", "¿Sale y llega a la hora que se le pide y cumple los viajes programados?"),
    c("carga", "Cuidado de la carga", "¿El material llega completo y en buen estado, y entrega con su comprobante firmado?"),
    c("disposicion", "Disposición para apoyar", "¿Está disponible cuando se le necesita, incluso fuera de horario o en viajes de urgencia?"),
    ...ESTANDAR,
  ] },
  { id: "pl-taller", nombre: "Taller · soldadura", criterios: [
    c("calidad", "Calidad de la soldadura", "¿Las soldaduras quedan firmes, limpias y bien terminadas, sin tener que repetirlas?"),
    c("tiempos", "Cumplimiento de tiempos", "¿Entrega lo que se le pide en el tiempo acordado, sin atrasar a la maquinaria ni a los proyectos?"),
    c("material", "Aprovechamiento del material", "¿Cuida el material y los consumibles (electrodos, discos, gas), sin desperdicio?"),
    c("seguridad", "Seguridad y equipo de protección", "¿Usa siempre su equipo de protección y trabaja sin poner en riesgo a otros?"),
    c("equipo", "Cuidado del equipo y orden del taller", "¿Cuida las máquinas y herramientas, y deja el taller limpio y ordenado?"),
    ...ESTANDAR,
  ] },
  { id: "pl-torno", nombre: "Taller · torno", criterios: [
    c("calidad", "Precisión y acabado de las piezas", "¿Las piezas torneadas quedan a la medida exacta y con buen acabado, sin tener que repetirlas?"),
    c("tiempos", "Cumplimiento de tiempos", "¿Entrega lo que se le pide en el tiempo acordado, sin atrasar a la maquinaria ni a los proyectos?"),
    c("material", "Aprovechamiento del material", "¿Cuida el material y las herramientas de corte (cuchillas, insertos, brocas), sin desperdicio?"),
    c("seguridad", "Seguridad y equipo de protección", "¿Usa siempre su equipo de protección y trabaja sin poner en riesgo a otros?"),
    c("equipo", "Cuidado del torno y orden del taller", "¿Cuida el torno y sus herramientas, y deja el taller limpio y ordenado?"),
    ...ESTANDAR,
  ] },
  { id: "pl-operaciones", nombre: "Coordinación de Operaciones", criterios: [
    c("resultados", "Resultados de la operación", "¿La operación a su cargo cumplió lo que se esperaba este año?"),
    c("procesos", "Procesos", "¿Crea, ordena y hace cumplir procesos claros para que el trabajo no dependa de una sola persona?"),
    c("innovacion", "Innovación y mejora continua", "¿Propone ideas nuevas y herramientas que mejoran la forma de trabajar, y las pone en práctica?"),
    c("fondos", "Manejo de los fondos y confidencialidad", "¿Pide los fondos con anticipación y con su respaldo, rinde cuentas claras y maneja con reserva la información de la empresa?"),
    c("liderazgo", "Liderazgo y comunicación con la dirección", "¿Dirige bien a su equipo y mantiene informada a la dirección?"),
    ...ESTANDAR_DIRECCION,
  ] },
  { id: "pl-finanzas", nombre: "Apoyo financiero", criterios: [
    c("flujo", "Flujo de fondos", "¿Proyecta con buen tiempo cuánto va a ingresar y cómo se va a gastar, y programa los pagos para que no haya sorpresas ni faltantes?"),
    c("cajas", "Solicitudes de cajas chicas", "¿Revisa que las solicitudes de cajas chicas y de combustible de los proyectos vengan completas y las envía a la Lic. a tiempo, sin atrasos?"),
    c("exactitud", "Exactitud de los números", "¿Los reportes, cuadros y cálculos que entrega son correctos y no hay que rehacerlos?"),
    c("informacion", "Información oportuna a la dirección", "¿Mantiene informada a la dirección de cómo están los fondos, con números claros y a tiempo para decidir?"),
    c("confidencialidad", "Confidencialidad y orden", "¿Maneja la información financiera con reserva y la mantiene ordenada y respaldada?"),
    ...ESTANDAR_DIRECCION,
  ] },
  { id: "pl-maquinas-fondos", nombre: "Gestión de máquinas · fondos y pagos", criterios: [
    c("solicitudes", "Solicitudes de fondos en orden", "¿Pide los fondos de maquinaria con anticipación, con su cotización y respaldo completo, sin urgencias de última hora?"),
    c("justificacion", "Justificación del gasto", "¿Explica con claridad para qué es cada pago de repuestos, reparaciones o servicios, y pide solo lo necesario?"),
    c("rendicion", "Rendición de cuentas", "¿Liquida a tiempo los fondos y cajas que recibe, con cada gasto respaldado por su factura?"),
    c("seguimiento", "Seguimiento a proveedores y pagos", "¿Da seguimiento a lo que se pagó hasta que el repuesto o servicio llega, y avisa si algo no se cumplió?"),
    c("comunicacion", "Comunicación con Tesorería", "¿Informa a tiempo lo que se va a necesitar pagar en maquinaria, para que se pueda planificar?"),
    ...ESTANDAR_DIRECCION,
  ] },
  { id: "pl-gerencia", nombre: "Gerencias · jefaturas", criterios: [G.resultados, G.dinero, G.decisiones, G.cliente, G.confianza, G.presion, G.equipo] },
  { id: "pl-gerencia-maquinas", nombre: "Gerencias · maquinaria", criterios: [G.resultados, G.dinero, G.decisiones,
    c("cuidado", "Cuidado de la maquinaria", "¿Cuida las máquinas y los equipos de la empresa, con su mantenimiento al día, para que duren y no se dañen por descuido?"),
    G.confianza, G.presion, G.equipo] },
  { id: "pl-gerencia-estudios", nombre: "Gerencias · estudios e ingeniería de campo", criterios: [
    c("estudios", "Calidad de los estudios e informes", "¿Sus estudios geotécnicos e informes son correctos, claros y le sirven a la dirección para decidir?"),
    c("entrega", "Entrega a tiempo de los informes", "¿Entrega los estudios e informes en la fecha que se comprometió?"),
    c("campo", "Liderazgo técnico en campo", "¿Apoya la ejecución como cabeza de ingeniería en campo y asume la conducción cuando el Dr. Edy no está?"),
    G.cliente, G.confianza, G.presion, G.equipo] },
  { id: "pl-gerencia-diseno", nombre: "Gerencias · dirección de diseño y ofertas", criterios: [
    c("disenos", "Calidad de los diseños", "¿Los diseños y cálculos que salen de su área son correctos, seguros y se pueden construir sin rehacerlos?"),
    c("ofertas", "Calidad de las ofertas", "¿Las ofertas que prepara son claras, completas, competitivas y se entregan a tiempo?"),
    c("alineadas", "Ofertas alineadas con la ejecución", "¿Las ofertas y presupuestos reflejan bien lo que de verdad cuesta ejecutar la obra en campo, para que el proyecto se lleve a cabo como se ofertó?"),
    c("apoyo", "Apoyo a la dirección", "¿Es un apoyo confiable para la dirección, con buen criterio técnico para las decisiones importantes?"),
    c("vision", "Visión y crecimiento", "¿Aporta ideas y decisiones que hacen crecer a la empresa y la posicionan mejor en el mercado?"),
  ] },
  { id: "pl-contabilidad", nombre: "Contabilidad", criterios: [
    c("exactitud", "Exactitud de los registros", "¿Lo que registra cuadra y no hay que rehacerlo?"),
    c("cierres", "Cierres y entregas a tiempo", "¿Entrega en fecha los cierres de mes, las liquidaciones de cajas chicas y los reportes?"),
    c("fiscal", "Cumplimiento fiscal", "¿Tiene en regla las declaraciones, las retenciones y las facturas, sin multas ni atrasos?"),
    c("orden", "Orden de la documentación", "¿Tiene todo respaldado, archivado y fácil de encontrar?"),
    c("confidencialidad", "Confidencialidad", "¿Maneja con reserva la información contable y de pagos de la empresa?"),
    ...ESTANDAR,
  ] },
  { id: "pl-residentes", nombre: "PMO · Ingenieros residentes", criterios: [
    c("programa", "Avance según el programa", "¿El proyecto a su cargo avanza según lo planificado, y avisa a tiempo cuando algo lo va a atrasar?"),
    c("costos", "Control de materiales y costos", "¿Pide el material con anticipación, solo lo necesario, cuida que no se desperdicie y se mantiene dentro del presupuesto?"),
    c("calidad", "Calidad y seguridad en la obra", "¿El trabajo cumple el diseño y las especificaciones, y hace cumplir las normas de seguridad a toda la cuadrilla?"),
    c("cuadrilla", "Manejo de la cuadrilla", "¿Organiza, exige y cuida a su gente, y lleva al día la asistencia del personal?"),
    c("bitacora", "Bitácora en GeoOps", "¿Llena a tiempo la bitácora diaria en GeoOps y la mantiene actualizada?"),
    ...ESTANDAR,
  ] },
  { id: "pl-planificacion", nombre: "PMO · Planificación y control de calidad", criterios: [
    c("lastplanner", "Planificación con Last Planner", "¿Prepara a tiempo el cronograma, el Look Ahead y el plan semanal de cada proyecto, y da seguimiento al cumplimiento (PPC) y a las causas de atraso?"),
    c("ejecucion", "Planes de ejecución", "¿Sus planes de corte y de secuencia constructiva son claros, se pueden ejecutar y cuadran con los planos?"),
    c("calidad", "Control de calidad", "¿Define el plan de calidad de cada proyecto, procesa y carga a GeoOps los resultados de laboratorio, y avisa de inmediato cuando algo no cumple?"),
    c("materiales", "Materiales del cliente y requerimientos", "¿Solicita a tiempo al cliente los materiales que le tocan, como concreto o cemento, y entrega cada semana los requerimientos de material?"),
    c("dossier", "Documentación y dossier", "¿Mantiene al día la documentación técnica de cada proyecto y tiene listo el dossier de calidad para el cierre?"),
    ...ESTANDAR,
  ] },
  { id: "pl-estimaciones", nombre: "PMO · Estimaciones, avance y logística", criterios: [
    c("estimaciones", "Estimaciones en fecha", "¿Presenta las estimaciones en la fecha exacta de cada proyecto, con su respaldo preparado durante el período y no a última hora?"),
    c("cobro", "Conciliación y cobro", "¿Concilia la obra con los residentes y el cliente, y da seguimiento a cada estimación hasta que se cobra?"),
    c("avance", "Control de avance", "¿Mantiene al día las tareas tipo, la curva S y los planos de avance en GeoOps?"),
    c("bitacoras", "Seguimiento a las bitácoras", "¿Exige y da seguimiento a que todos los residentes llenen su bitácora y reporte diario, y avisa cuando no lo hacen?"),
    c("stock", "Stock y logística de materiales", "¿Lleva bien el stock en GeoOps y programa las entregas a tiempo, sin faltantes que detengan la obra?"),
    ...ESTANDAR,
  ] },
  { id: "pl-control", nombre: "PMO · Planificación y control", criterios: [
    c("exactitud", "Exactitud de estimaciones y avances", "Los números se pueden cobrar y defender"),
    c("plazos", "Entregas a tiempo", "Estimaciones, programaciones y reportes en fecha"),
    c("seguimiento", "Seguimiento a los proyectos", "Detecta atrasos y faltantes antes de que peguen"),
    c("reportes", "Calidad de los reportes", "Claros, completos y fáciles de leer"),
    c("coordinacion", "Coordinación con residentes y Operaciones", "Pide y da la información a tiempo"),
    ...ESTANDAR,
  ] },
  { id: "pl-diseno", nombre: "Diseño y oficina técnica", criterios: [
    c("calidad", "Calidad técnica de planos y cálculos", "¿Sus planos, detalles y cálculos son correctos y completos, sin tener que rehacerlos?"),
    c("plazos", "Cumplimiento de plazos", "¿Entrega los planos y memorias en la fecha que se comprometió?"),
    c("detalle", "Atención al detalle", "¿Revisa su trabajo antes de entregarlo, cuidando medidas, cotas y notas?"),
    c("inclinometros", "Instalación y lecturas de inclinómetros", "¿Instala bien los inclinómetros, toma las lecturas a tiempo y las procesa y entrega sin errores?"),
    c("archivo", "Orden de archivos y versiones", "¿Mantiene ordenados los archivos, de forma que siempre se sepa cuál es el plano vigente?"),
    ...ESTANDAR,
  ] },
  { id: "pl-dibujo", nombre: "Diseño · dibujo y apoyo técnico", criterios: [
    c("calidad", "Calidad del dibujo y detallado", "¿Sus planos de obra, planos de taller y detalles son correctos y completos, sin tener que rehacerlos?"),
    c("plazos", "Cumplimiento de plazos", "¿Entrega los planos y dibujos en la fecha que se comprometió?"),
    c("detalle", "Atención al detalle", "¿Revisa su trabajo antes de entregarlo, cuidando medidas, cotas y notas?"),
    c("apoyo", "Apoyo técnico a la obra", "¿Apoya a tiempo a los ingenieros con las interferencias y con el cálculo de volúmenes a partir de la topografía?"),
    c("archivo", "Orden de archivos y versiones", "¿Mantiene ordenados los archivos, de forma que siempre se sepa cuál es el plano vigente?"),
    ...ESTANDAR,
  ] },
];

// Gerson (9-dic-2026): las evaluaciones del cierre se terminan a más tardar el miércoles 16 de diciembre.
export const CICLO_BASE = { id: "cierre-2026", nombre: "Cierre de año 2026", estado: "abierto", fechaLimite: "2026-12-22" };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_SEM = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
/** "miércoles 16 de diciembre" (fecha pura, sin corrimiento de zona). */
export function fechaLarga(iso) {
  const [y, m, d] = String(iso || "").split("-").map(Number); if (!y || !m || !d) return "";
  return `${DIAS_SEM[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} de ${MESES[m - 1]}`;
}
/** Días que faltan para la fecha límite (0 = hoy, negativo = ya pasó). null si no hay fecha. hoy = YYYY-MM-DD de Honduras. */
export function diasParaLimite(ciclo, hoy) {
  if (!ciclo?.fechaLimite || !hoy) return null;
  const a = Date.UTC(...hoy.split("-").map((n, i) => i === 1 ? n - 1 : +n)), b = Date.UTC(...ciclo.fechaLimite.split("-").map((n, i) => i === 1 ? n - 1 : +n));
  return Math.round((b - a) / 86400000);
}
/** "Faltan 7 días" · "Vence mañana" · "Vence hoy" · "Venció hace 2 días". */
export function textoLimite(ciclo, hoy) {
  const d = diasParaLimite(ciclo, hoy); if (d == null) return "";
  return d > 1 ? `faltan ${d} días` : d === 1 ? "vence mañana" : d === 0 ? "vence hoy" : `venció hace ${-d} ${-d === 1 ? "día" : "días"}`;
}

/** Lo guardado en la nube + lo de arranque para lo que falte. */
export function configEfectiva(cfg) {
  const o = cfg && typeof cfg === "object" && !Array.isArray(cfg) ? cfg : {};
  return {
    ...o,
    plantillas: Array.isArray(o.plantillas) && o.plantillas.length ? o.plantillas : PLANTILLAS_BASE,
    equipos: Array.isArray(o.equipos) ? o.equipos : [],
    ciclos: Array.isArray(o.ciclos) && o.ciclos.length ? o.ciclos : [CICLO_BASE],
  };
}

export const cicloActivo = (cfg) => { const l = configEfectiva(cfg).ciclos; return l.find(x => x.estado !== "cerrado") || l[l.length - 1]; };
export const plantillaDe = (cfg, id) => configEfectiva(cfg).plantillas.find(p => p.id === id) || null;
/** La plantilla con que se evalúa a un miembro: la suya o la del equipo. */
export const plantillaDeMiembro = (cfg, equipo, miembro) => plantillaDe(cfg, miembro?.plantillaId || equipo?.plantillaId);

/** Los equipos que evalúa un usuario. */
// 19-dic-2026 (Gerson): se abren EQUIPO POR EQUIPO cuando sus criterios quedan aprobados
// (`equipo.habilitado = true` en hr-eval-config). Un equipo no habilitado no le sale a su
// evaluador mientras EVALUACIONES_ABIERTAS sea false. Primero: Servicio técnico (Fernando).
export const equipoHabilitado = (e) => EVALUACIONES_ABIERTAS || !!e?.habilitado;
/** ¿Se muestra el apartado de Evaluaciones (admin)? Con al menos un equipo habilitado. */
export const evaluacionesVisibles = (cfg) => EVALUACIONES_ABIERTAS || configEfectiva(cfg).equipos.some(e => e.habilitado);
/** Los equipos que evalúa un usuario (solo los habilitados). */
export const equiposDe = (cfg, username) => configEfectiva(cfg).equipos.filter(e => e.evaluador && e.evaluador === username && equipoHabilitado(e));

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(n * 100) / 100;

/** Promedio ponderado de los criterios CALIFICADOS (1-5). null si no hay ninguno. */
export function notaDe(criterios) {
  let suma = 0, pesos = 0;
  for (const k of criterios || []) {
    const n = num(k.nota); if (n < 1 || n > 5) continue;
    const p = num(k.peso) > 0 ? num(k.peso) : 1;
    suma += n * p; pesos += p;
  }
  return pesos ? r2(suma / pesos) : null;
}
export const pctDe = (nota) => nota == null ? null : Math.round((nota / 5) * 100);

/** Cómo se lee una nota. tono: verde | azul | gris | arena | rojo. */
export function etiquetaNota(nota) {
  if (nota == null) return { texto: "Sin calificar", tono: "gris" };
  if (nota >= 4.5) return { texto: "Sobresaliente", tono: "verde" };
  if (nota >= 3.5) return { texto: "Supera lo esperado", tono: "verde" };
  if (nota >= 2.5) return { texto: "Cumple lo esperado", tono: "azul" };
  if (nota >= 1.5) return { texto: "Necesita mejorar", tono: "arena" };
  return { texto: "Muy por debajo", tono: "rojo" };
}

export const faltanPorCalificar = (ev) => (ev?.criterios || []).filter(k => !(num(k.nota) >= 1 && num(k.nota) <= 5));

/** Antes de ENVIAR: todo calificado y, si la nota es baja o muy alta en algo, que diga por qué. */
export function validarEnvio(ev) {
  const faltan = faltanPorCalificar(ev);
  if (!ev?.criterios?.length) return "Este equipo no tiene criterios. Pedile a Coordinación que los cargue.";
  if (faltan.length) return `Falta calificar ${faltan.length === 1 ? `"${faltan[0].nombre}"` : `${faltan.length} criterios`}.`;
  const sinPorque = ev.criterios.filter(k => num(k.nota) <= 2 && String(k.comentario || "").trim().length < 5);
  if (sinPorque.length) return `Explicá en el comentario por qué calificaste bajo "${sinPorque[0].nombre}".`;
  if (String(ev.fortalezas || "").trim().length < 5) return "Escribí al menos una fortaleza.";
  if (String(ev.mejoras || "").trim().length < 5) return "Escribí al menos algo que tiene que mejorar.";
  return "";
}

/** La evaluación de un miembro en un ciclo (hay UNA por ciclo + equipo + miembro). */
export const evaluacionDe = (evals, cicloId, equipoId, miembroId) =>
  (evals || []).find(e => e && e.cicloId === cicloId && e.equipoId === equipoId && e.miembroId === miembroId) || null;

/** Evaluación en blanco para un miembro, con los criterios COPIADOS de su plantilla. */
export function nuevaEvaluacion({ id, ciclo, equipo, miembro, plantilla, evaluador, ahora }) {
  return {
    id, cicloId: ciclo.id, cicloNombre: ciclo.nombre, equipoId: equipo.id, equipoNombre: equipo.nombre,
    miembroId: miembro.id, empId: miembro.empId || null, nombre: miembro.nombre, cargo: miembro.cargo || "",
    plantillaId: plantilla?.id || null, plantillaNombre: plantilla?.nombre || "",
    criterios: (plantilla?.criterios || []).map(k => ({ id: k.id, nombre: k.nombre, ayuda: k.ayuda || "", peso: num(k.peso) > 0 ? num(k.peso) : 1, nota: null, comentario: "" })),
    fortalezas: "", mejoras: "", compromisos: "", estado: "borrador", nota: null,
    evaluador: { username: equipo.evaluador || evaluador?.username || "", nombre: equipo.evaluadorNombre || evaluador?.nombre || "" },
    createdAt: ahora, updatedAt: ahora, historial: [],
  };
}

/**
 * Quién puede VER una evaluación: quien evalúa ese equipo y los administradores
 * de evaluaciones. NADIE ve la suya (ni un administrador): se la entrega su jefe.
 */
export function puedeVer(ev, user, cfg) {
  if (!ev || !user) return false;
  if (user.empId && ev.empId && user.empId === ev.empId) return false;
  if (esSobreMi(ev, user)) return false;
  if (esAdminEval(user.rol)) return true;
  const eq = configEfectiva(cfg).equipos.find(e => e.id === ev.equipoId);
  return !!user.username && (ev.evaluador?.username === user.username || eq?.evaluador === user.username);
}
const limpio = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\b(lic|ing|dr|dra|abog|don|sr|sra)\b\.?/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
/** ¿Esta evaluación (o este miembro) es de quien está viendo? Por ficha o, si no tiene, por nombre. */
export function esSobreMi(evOMiembro, user) {
  if (!evOMiembro || !user) return false;
  if (user.empId && evOMiembro.empId) return user.empId === evOMiembro.empId;
  const a = limpio(evOMiembro.nombre), b = limpio(user.nombre);
  if (!a || !b) return false;
  const pa = a.split(" "), pb = b.split(" ");
  const corto = pa.length <= pb.length ? pa : pb, largo = pa.length <= pb.length ? pb : pa;
  return corto.length >= 2 && corto.every(w => largo.includes(w));
}

/** Quién puede ESCRIBIR una evaluación: su evaluador mientras no la envíe; un administrador siempre (menos la suya). */
export function puedeEditar(ev, user, cfg, ciclo) {
  if (!puedeVer(ev, user, cfg)) return false;
  if (ciclo && ciclo.estado === "cerrado") return false;
  if (esAdminEval(user.rol)) return true;
  return ev.estado !== "enviada";
}

/** Avance de un equipo en un ciclo. */
export function avanceEquipo(equipo, evals, cicloId) {
  const filas = (equipo?.miembros || []).map(m => { const ev = evaluacionDe(evals, cicloId, equipo.id, m.id); return { miembro: m, ev, estado: !ev ? "pendiente" : ev.estado === "enviada" ? "enviada" : "borrador" }; });
  const enviadas = filas.filter(f => f.estado === "enviada");
  const notas = enviadas.map(f => f.ev.nota).filter(n => n != null);
  return { filas, total: filas.length, enviadas: enviadas.length, borradores: filas.filter(f => f.estado === "borrador").length,
    pendientes: filas.filter(f => f.estado === "pendiente").length, promedio: notas.length ? r2(notas.reduce((a, b) => a + b, 0) / notas.length) : null };
}

/** Resumen de todo un ciclo (para Coordinación). */
export function resumenCiclo(cfg, evals, cicloId) {
  const equipos = configEfectiva(cfg).equipos.map(e => ({ equipo: e, ...avanceEquipo(e, evals, cicloId) }));
  const total = equipos.reduce((a, e) => a + e.total, 0), enviadas = equipos.reduce((a, e) => a + e.enviadas, 0);
  const notas = equipos.flatMap(e => e.filas.filter(f => f.estado === "enviada" && f.ev.nota != null).map(f => f.ev.nota));
  return { equipos, total, enviadas, borradores: equipos.reduce((a, e) => a + e.borradores, 0), pendientes: total - enviadas,
    promedio: notas.length ? r2(notas.reduce((a, b) => a + b, 0) / notas.length) : null };
}

/** Lo que le falta a un usuario por evaluar en el ciclo abierto (para el aviso de Mi RRHH). */
export function pendientesDe(cfg, evals, username) {
  const ciclo = cicloActivo(cfg);
  if (!ciclo || ciclo.estado === "cerrado") return 0;
  return equiposDe(cfg, username).reduce((a, e) => a + avanceEquipo(e, evals, ciclo.id).filas.filter(f => f.estado !== "enviada").length, 0);
}

/** Revisa un equipo antes de guardarlo. */
export function validarEquipo(eq) {
  if (String(eq?.nombre || "").trim().length < 3) return "Poné el nombre del equipo.";
  if (!eq.evaluador) return "Elegí quién evalúa a este equipo.";
  if (!eq.plantillaId) return "Elegí los criterios con que se evalúa.";
  const vistos = new Set();
  for (const m of eq.miembros || []) {
    if (String(m.nombre || "").trim().length < 3) return "Hay una persona sin nombre.";
    const k = m.empId || m.jornalId || limpio(m.nombre);
    if (vistos.has(k)) return `${m.nombre} está dos veces en el equipo.`;
    vistos.add(k);
  }
  return "";
}

/** La misma persona en cualquier equipo: por ficha, por jornal o por nombre. */
export const llavePersona = (m) => m?.empId ? "e:" + m.empId : m?.jornalId ? "j:" + m.jornalId : "n:" + limpio(m?.nombre);

/**
 * La calificación por persona del ciclo: promedio de sus evaluaciones ENVIADAS
 * (casi siempre una; dos si la comparten dos jefes). Ordenadas de mayor a menor.
 */
export function calificacionesPorPersona(cfg, evals, cicloId) {
  const mapa = new Map();
  for (const e of configEfectiva(cfg).equipos) for (const m of e.miembros || []) {
    const k = llavePersona(m);
    if (!mapa.has(k)) mapa.set(k, { llave: k, nombre: m.nombre, cargo: m.cargo || "", jornal: m.tipo === "jornal", empId: m.empId || null, evaluaciones: [] });
    const ev = evaluacionDe(evals, cicloId, e.id, m.id);
    mapa.get(k).evaluaciones.push({ equipo: e.nombre, evaluador: e.evaluadorNombre || e.evaluador, estado: !ev ? "pendiente" : ev.estado, nota: ev && ev.estado === "enviada" ? ev.nota : null });
  }
  return [...mapa.values()].map(p => {
    const notas = p.evaluaciones.map(x => x.nota).filter(n => n != null);
    const nota = notas.length ? r2(notas.reduce((a, b) => a + b, 0) / notas.length) : null;
    return { ...p, nota, pct: pctDe(nota), completa: p.evaluaciones.every(x => x.estado === "enviada") };
  }).sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || a.nombre.localeCompare(b.nombre, "es"));
}

/** Revisa una plantilla de criterios antes de guardarla. */
export function validarPlantilla(p) {
  if (String(p?.nombre || "").trim().length < 3) return "Poné el nombre de estos criterios.";
  const cs = (p.criterios || []).filter(k => String(k.nombre || "").trim());
  if (cs.length < 3) return "Poné al menos 3 criterios.";
  if (cs.some(k => !(num(k.peso) > 0))) return "El peso de cada criterio tiene que ser mayor que cero.";
  return "";
}
