// =====================================================================
// USUARIOS DEL SISTEMA — Grupo Geotecnica
// =====================================================================
// Lista compartida entre App.jsx (login) y ChatModule.jsx (DMs).
// Cualquier usuario nuevo se agrega aqui — ambos modulos lo recogen
// automaticamente.
// =====================================================================

export const USERS = [
  { username: "administrador", password: "1234geo",        role: "admin",              label: "Lic. Gerson Trochez", operaciones: ["hn", "sv"] },
  { username: "daniel",        password: "daniel1234",     role: "admin",              label: "Daniel Flores" },
  { username: "asistente",     password: "asistente1234",  role: "asistente",          label: "Asistente" },
  { username: "carolina",      password: "carolina1234",   role: "tesoreria",          label: "Lic. Carolina Flores-Hernandez", operaciones: ["hn", "sv"] },
  { username: "gerencia",      password: "gerencia1234",   role: "gerencia",           label: "Gerencia" },
  { username: "gerson",        password: "gerson1234",     role: "coordinador",        label: "Lic. Gerson Trochez" },
  { username: "christian",     password: "christian1234",  role: "costos",             label: "Lic. Christian Gallo", operaciones: ["hn", "sv"] },
  // ubicacion: la "sede" de la tablet de marcaje de este usuario. GeoClock la
  // estampa en cada marcaje y Registros la usa para listar como NO MARCÓ a
  // los asignados de esa sede que no marcaron. Para sumar la tablet de un
  // ingeniero en proyecto: crear su usuario con role "marcaje" y su
  // ubicacion = short del proyecto (ej. "PILOTES-EBENEZER").
  // marcaPropia (3-nov-2026): marca SU PROPIA entrada/salida en GeoClock desde
  // su celular ("Mi marcaje", con foto, firma y GPS). Fernando y Oscar empiezan
  // la jornada antes de las 7 recibiendo llamadas, sin haber llegado al plantel.
  { username: "oscarpaz",      password: "oscarpaz1234",   role: "logistica",          label: "Oscar Paz", ubicacion: "PLANTEL", marcaPropia: true,
    // 12-nov-2026 (Gerson): Óscar va a El Salvador a cargar el inventario —
    // allá entra SOLO a GeoInventory y con acceso COMPLETO (crea ubicaciones,
    // carga artículos en cualquier ubicación). En Honduras todo sigue igual.
    operaciones: ["hn", "sv"], modulosPorOperacion: { sv: ["geoinventory"] }, inventarioCompletoEn: ["sv"] },
  { username: "jorge",         password: "jorge1234",      role: "recepcion",          label: "Jorge Castellanos" },
  { username: "ana",           password: "ana1234",        role: "asistente_compras",  label: "Ana Vasquez" },
  { username: "fernando",      password: "fernando1234",   role: "coordinador_maquinas", label: "Lic. Fernando Diaz", marcaPropia: true },
  { username: "almacen",       password: "almacen1234",    role: "almacenista",          label: "Encargado de Almacen" },
  { username: "jose",          password: "jose1234",       role: "almacen_visor",        label: "Jose (Asistente Almacen)" },
  // Arturo (compras_ops) salió de la empresa: se retiró su usuario el
  // 26-oct-2026. El rol compras_ops queda en el código por si se reasigna.
  // Tablet de marcaje de OFICINA/ADMINISTRACIÓN (ago 2026): solo GeoClock.
  // Sus marcajes los aprueba Ana en Llegadas tardías (GeoTeam). La clave
  // también es el candado del modo kiosco para salir del reloj.
  // 15-oct-2026, pedido de Gerson: Dr. Raúl Flores con acceso COMPLETO (admin)
  // e Ing. César Iglesias como visualizador de todo (gerencia = solo lectura).
  { username: "raul.flores",   password: "GeoCore-i2Ro4f",  role: "admin",                label: "Dr. Raúl Flores", operaciones: ["hn", "sv"] },
  { username: "cesar.iglesias", password: "GeoCore-K6pdC8", role: "gerencia",             label: "Ing. César Iglesias" },
  // 26-oct-2026, pedido de Gerson: Dr. Edy Montalván SOLO VISUALIZADOR de
  // GeoSupply, GeoShopping, GeoMachinery, GeoInventory y GeoCost (gerencia =
  // solo lectura en todos). Sin GeoLogistics (gerencia no lo tiene).
  // 9-dic-2026: entra a GeoTeam SOLO a Mi RRHH (`soloMiRRHH`) para evaluar a
  // la PMO; no ve fichas, planillas ni asistencia (antes no entraba a GeoTeam).
  { username: "edy.montalvan",  password: "GeoCore-gfiBPy", role: "gerencia",             label: "Dr. Edy Montalván", soloMiRRHH: true },
  // 23-oct-2026: la tablet de la pared cubre ADMINISTRACIÓN y PLANTEL (ahí
  // marcan oficinas, taller y almacén). La ubicación de cada marcaje la decide
  // la PERSONA (cuadrilla o departamento) — ver geoclock-calc.js.
  { username: "marcaje",       password: "marcaje1234",    role: "marcaje",              label: "Marcaje de Asistencia", ubicacion: "ADMINISTRACIÓN", ubicaciones: ["ADMINISTRACIÓN", "PLANTEL"] },
];

export const ROLE_LABEL = {
  admin:              "Administrador",
  asistente:          "Asistente",
  tesoreria:          "Tesoreria",
  gerencia:           "Gerencia (solo lectura)",
  coordinador:        "Coordinador de Operaciones",
  costos:             "Costos / Operaciones",
  logistica:          "Logistica / Flota",
  recepcion:          "Recepcion / Logistica",
  asistente_compras:  "Asistente de Compras / Coordinacion",
  coordinador_maquinas: "Coordinador de Maquinas",
  almacenista:        "Encargado de Almacen (GeoDrill Vault)",
  almacen_visor:      "Visor de Almacen (solo lectura)",
  visor_compras:      "Visor de Compras (solo lectura)",
  cierre_conta:       "Cierre contable (solo Accounting)",
  compras_ops:        "Compras / Operaciones",
  marcaje:            "Tablet de Marcaje (GeoClock)",
  // GeoSupply (2-oct-2026): ingenieros residentes. NO viven en USERS — se crean
  // desde GeoTeam → Accesos (key `gt-usuarios`, amarrados a su ficha de
  // hr-emps5 y a sus proyectos). Solo entran a GeoSupply y Mis Tareas.
  residente:          "Ingeniero Residente",
  // Suministro a obra (24-nov-2026): Neftalí, PMO. Carga la programación de
  // entregas, vigila la cobertura y que los residentes cuenten su inventario.
  planificacion:      "Planificación (PMO)",
  // Bitácora del carro (26-nov-2026, pedido de Óscar Paz): cada motorista
  // registra desde su teléfono la salida y la llegada del carro (km, tanque,
  // foto del tablero, cómo está). Solo ve GeoLogistics → Mi carro y Mi RRHH.
  motorista:          "Motorista",
  // GeoFinance (27-nov-2026): Contabilidad valida las facturas de las cajas
  // chicas conforme los ingenieros las registran, y cierra la caja.
  contabilidad:       "Contabilidad",
  // Asistente administrativa de El Salvador (2-dic-2026, Gerson: "marca la
  // asistencia en GeoTeam y carga los POs en GeoShopping"). GeoTeam: solo
  // Asistencia y Mi RRHH, sin montos. GeoShopping: carga solicitudes como
  // BORRADOR; otra persona las valida y las manda a Tesorería.
  asistente_sv:       "Asistente administrativa (El Salvador)",
};

// Roles que puede asignar Gerson al dar acceso desde GeoTeam. Admin NO: el
// administrador se agrega a mano en este archivo.
// `operaciones` (9-nov-2026): países a los que entra el usuario (hn · sv). Sin el
// campo = solo Honduras. Con más de uno, al entrar elige en el mapa.
export const ROLES_ASIGNABLES = ["residente", "planificacion", "gerencia", "visor_compras", "recepcion", "logistica", "asistente_compras", "compras_ops", "costos", "tesoreria", "cierre_conta", "motorista", "contabilidad", "asistente_sv"];

// Color para el avatar de cada usuario (rotativo segun el username)
export const userColor = (username) => {
  const palette = ["#0F4C75", "#8B3A3A", "#1B4332", "#7C3AED", "#E8762D", "#0891B2", "#BE185D", "#D97706"];
  if (!username) return "#64748b";
  let hash = 0;
  for (let i = 0; i < username.length; i++) hash = (hash * 31 + username.charCodeAt(i)) | 0;
  return palette[Math.abs(hash) % palette.length];
};

// Iniciales para el avatar
export const userInitials = (label) => {
  if (!label) return "?";
  // Quita prefijos como "Lic." antes de tomar las iniciales
  const clean = label.replace(/^(Lic\.|Ing\.|Sr\.|Sra\.|Dr\.)\s+/i, "").trim();
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length > 2 ? 2 : 1][0]).toUpperCase();
};

// Usuarios dados de baja (26-oct-2026): si alguien quedó con la sesión
// abierta en un navegador, App la cierra al recargar. También bloquea que
// alguien les recree el acceso desde GeoTeam → Accesos con el mismo usuario.
export const USUARIOS_DE_BAJA = ["arturo"];
