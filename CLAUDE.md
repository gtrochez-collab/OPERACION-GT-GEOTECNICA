# GeoCore — Sistema de Operaciones de Grupo Geotecnica

> **Trabajo de operación con Gerson** (pagos, bajas, reportes, correos, cambios a la base): leer primero **OPERACION.md** (reglas de trabajo) y usar `ops/sb.mjs` para leer/escribir la base.

**Nombre y marca (15-oct-2026, elegido por Gerson)**: el sistema se llama
**GeoCore** (el núcleo de todos los módulos Geo). Logo = curvas de nivel
naranja/blanco sobre carbón (las del login): `public/brand/geocore/`
(geocore.svg + PNG 180/192/512), `GeoCoreMark`/`GeoCoreSello` en `Logo.jsx`.
Título de pestaña "GeoCore · Grupo Geotecnica", favicon, apple-touch-icon y
`public/manifest.webmanifest` (instalable en el celular). El logo de
Geotecnica (`Logo`) se queda como logo de la EMPRESA.

App React (Vite) interna para Geotecnica Soluciones / Subterra Honduras.
SPA sin backend propio: datos en Supabase (tabla key-value `app_data`) con
cache localStorage. Deploy automático a GitHub Pages al hacer push a `main`.

## OPERACIONES — Honduras y El Salvador (9-nov-2026)
Gerson: "me pidieron migrar la operación salvadoreña a nuestro sistema;
empecemos con RRHH". `src/operacion.js` (puro, Node-safe): `OPERACIONES`
(hn · sv, con país, empresas, moneda y sedes con lon/lat y foto),
`OPERACION` = la operación con la que ARRANCÓ la página (sessionStorage
`gt-operacion`, default hn), `esSV`, `keyDe(k, op)` / `sufijoKey(k)`.
**Separación de datos**: el store (`supabase.js`) le pega el sufijo `@sv` a
TODA key en la operación de El Salvador (`hr-emps5@sv`, `inv-items@sv`,
`cp-file-<id>@sv`…) en get/getCloud/set/remove; Honduras NO lleva sufijo
(sus keys quedan exactas, nada se migró). Globales sin sufijo: `gt-usuarios`
y `gt-todos-*`. `store.getCloudDe(k, op)` lee otra operación (el mapa cuenta
colaboradores). Como varios módulos arman constantes al cargar (PROJECTS,
feriados, EMPRESAS, COMPANIES), la operación es FIJA por página: elegir otra
guarda `gt-operacion` y RECARGA (la sesión sobrevive y cae en la bienvenida).
**Mapa "¿Dónde vas a trabajar hoy?"** (`src/mapa-operaciones.jsx`, inspirado
en el del IST que hizo Gerson): tras el login, quien tiene `operaciones` con
más de un país (users.js: administrador, carolina, christian, raul.flores; o
`operaciones` en gt-usuarios) ve Centroamérica (`src/mapa-centroamerica.js`,
Natural Earth 50m → paths SVG + `proyectar(lon,lat)`, generado con un script
de la sesión); toca un país → el mapa se acerca (viewBox animado, el país
centrado en el 56 % izquierdo) y con una sola sede se abre sola la tarjeta
(logo de la empresa en vez de foto — Tegucigalpa `brand/logo-color.png` (el que tiene transparencia),
San Salvador `brand/subterra.png`, campo `logo` de la sede—, colaboradores activos, empresas, moneda, "Entrar a esta
operación") → bienvenida de siempre. Pines y rótulos en HTML sobre el SVG con
el MISMO viewBox (ampliado a la proporción del contenedor, nunca recortado).
"Cambiar de operación" en la tuerquita (bienvenida y panel) vuelve al mapa.
Honduras y El Salvador van pintados de NARANJA (donde hay presencia), sin
texto de ayuda. **Logo de la empresa por operación**: `Logo` (Logo.jsx) con
`esSV` arma el lockup horizontal de Subterra (marca redonda recortada de
`subterra.png` + "SUBTERRA · A Geotecnica Group Company"); GeoTeam y
GeoInventory usan `<Logo>` (antes un <img> fijo de Geotecnica).
Un usuario de UN solo país entra directo (y si la página arrancó en otro,
se recarga en el suyo). La tablet `marcaje` nunca ve el mapa.
**El Salvador**: `MODULES` lleva `operaciones: ["hn","sv"]` solo en rrhh,
geoinventory y tareas (sin el campo = Honduras); `onAbrirModulo` también lo
respeta. Empresa única Subterra (`COMPANIES`/`EMPRESAS` con esSV; razón
social SUBTERRA, S.A. DE C.V., confirmada el 13-nov-2026); la
pista Subterra/Geotecnica se esconde con una sola empresa (`VARIAS_EMPRESAS`).
`PROJECTS` = [] en sv (los proyectos nacen en cp-projects@sv). Feriados de
El Salvador en holidays.js (`FERIADOS_FIJOS_SV`, sin Semana Morazánica).
GeoInventory: Vault y Taller son solo hn (`UBICACIONES_FIJAS[].operaciones`);
SV arranca con el Almacén Central. GeoTeam: una base vacía de verdad NO
muestra el aviso rojo de "no se pudieron cargar" (solo en esSV, verificando
con getCloud). Accesos: pills "Operaciones" en `AccesoFormImpl` (campo
`operaciones` en gt-usuarios; default la operación actual). El panel dice
"GeoCore · Grupo Geotecnica · <país>". ⚠ PENDIENTE a propósito: la planilla
sigue con reglas de Honduras (IHSS/RAP/L); El Salvador necesita ISSS 3 %,
AFP 7.25 %, renta en USD — se hace cuando Roberto mande la data. Las
etiquetas "(L)" de salarios también siguen en lempiras.
**Roberto Guerra** (administrador de Subterra El Salvador): acceso
`roberto.guerra` en gt-usuarios, rol `gerencia` (solo lectura),
`operaciones: ["sv"]`, sin ficha (empId null) — creado el 9-nov-2026 por REST.
**Óscar Paz en SV (12-nov-2026)**: `oscarpaz` (users.js) lleva `operaciones: ["hn","sv"]`, `modulosPorOperacion: {sv: ["geoinventory"]}` (App.jsx filtra el panel: en SV solo GeoInventory) e `inventarioCompletoEn: ["sv"]` (GeoInventoryModule usa `permisosDe("admin")` en esa operación: crea ubicaciones y carga en cualquiera). En Honduras sigue como siempre.
**Óscar Paz y José Andrés Sierra crean ubicaciones (16-dic-2026, Gerson)**: `puedeCrearUbicacion(perms, username)` en geoinventory-calc (lista `CREAN_UBICACIONES`, por persona: `oscarpaz` y `jose.sierra`, no todo el rol logistica). Ven "+ Nueva oficina" en GeoInventory; quien la crea queda de responsable por defecto (o de ayudante si pone a otro) para poder cargarle inventario. Cambiar responsables, quitar estantes y ajustar stock sigue igual.
**Editan lo que cargan + registro de eliminados (18-dic-2026, Gerson: "que Óscar Paz y José Andrés puedan editar los ítems que carguen; que no puedan borrar, pero si alguien borra un ítem quiero saberlo siempre")**: `puedeEditarArticulo({perms, enMia, item, username})` en geoinventory-calc — con `perms.editar`, edita lo de sus ubicaciones Y todo lo que él mismo cargó (`createdBy`), esté donde esté (FichaImpl recibe `userKey`). Eliminar sigue siendo solo admin/tesorería. La edición guarda en el movimiento `detalle [{campo, antes, despues}]` (nombre, marca, serie, notas…) y Movimientos lo muestra "nombre «X» → «Y»". **`inv-eliminados`** (key NUEVA, solo se agrega): al eliminar se pide el MOTIVO y se escribe `registroEliminado(item, {by, byName, motivo})` (quién, cuándo, motivo, quién lo cargó y una copia del artículo) ANTES del borrado suave; si ese registro no se guarda, no se elimina. Movimientos → pill roja "Eliminados" (solo `perms.config`: admin y tesorería). Se llenó con los 20 que ya estaban eliminados (buriles OTR-0001…0020, oct-2026, sin motivo).
**PLANILLA SV (13-nov-2026)**: `src/planilla-sv.js` (pura, `tests/planilla-sv.test.mjs`, calca la 2Q oct-2026 de la Lic. Diana Calles al centavo: $1,588.60). `armarLinea` con `pais:"sv"` (default OPERACION) → `armarLineaSV`: ISSS 3 % tope $15/quincena, AFP 7.25 %, ISR quincenal CADA quincena (tabla: exento hasta $275; 10 %/20 %/30 %) sobre cotizable − ISSS − AFP, patronal AFP 8.75 % e ISSS 7.5 % (tope $75) informativo, vacación = recargo 30 % de los días V (editable), horas extras en la MISMA quincena escritas en la línea (`heSV {diurnas ×2, nocturnas ×2.5}`), feriado (asueto) trabajado +1 diario (doble), descanso semanal trabajado +0.5 e INCAPACIDAD: la empresa paga 3 días, desde el 4º seguido se descuenta el diario (lo paga el ISSS al 75 %) — investigado el 13-nov, Gerson: "eso lo buscamos nosotros". A Roberto solo se le pregunta: unidad del perforista y si a todo contratista se le retiene 10 % con HE a tarifa ÷ 8. Redondeo como Excel (`r2` de planilla-sv) y el líquido arrastra decimales. `conLeySV` recalcula en cada edición (upLinea). PDF/Excel con columnas de Diana (`columnasSV`, `colsSV`). Edy y Roberto SÍ tienen bonificación de $1,000/mes (Gerson, 13-nov-2026). **Roberto contestó (13-nov)**: se paga APARTE, $500 cada quincena, solo ISR 10 % (sin ISSS ni AFP) → planilla **"Servicios profesionales eventuales"** (calcada del PDF de Diana: #, nombre, puesto, DUI, NIT, salario, ISR 10 %, total descuentos, líquido; Elaborado/Autorizado). En SV `armarLineaSV` deja `bq: 0` y pone `eventual = bonificación/2` (editable, `eventualManual` sobrevive a Releer asistencia); `eventualSV` (planilla-sv) = monto − 10 %; `totalesLinea().eventual`, `resumenPlanilla` suma `eventual/eventualIsr/eventualLiquido/eventualPersonas` y `totalGeneral` lo incluye; el registro guarda `totalEventual`. En el editor SV las dos tarjetas son Planilla de salarios / Servicios profesionales eventuales (`payParte "eventual"`, `renderEventualParte`) y cada una baja su PDF/Excel (`parte: "eventual"`, `Planilla_Servicios_Eventuales_…`). El voucher SV trae la tabla de eventuales y la caja "Transacción 2 · servicios eventuales". Primera planilla (1Q nov) en seco: salarios $1,477.30 + eventuales $900. Roberto también confirmó: perforista = **ML perforado** (dato de la bitácora diaria de Geo Ops; Edy manda la solicitud de pago de Martínez y el detalle de horas de los demás) y a todo contratista 10 % ISR con HE = tarifa ÷ 8. Proyectos SV (13-nov): Sky Park terminó el 13-nov; Izcacuyo Boutique Apartments arrancó el 13, MASW Alas Doradas el lunes 16 y MASW CMI el martes 17 (agregados a cp-projects@sv sin código).
**CONTRATISTAS SV (13-nov-2026)**: `src/contratistas-calc.js` (pura, `tests/contratistas-calc.test.mjs`, calca la "Estimación de Pago Contratistas · Batch Q02 OCT.26": $2,115.19) + `src/contratistas.jsx`. Keys `hr-contratistas` [{nombre, dui, banco, contratos [{codigo SVSERV26-…, servicio, rol, proyecto, modo dia|unidad, tarifa, valorHora}]}] y `hr-contrat-<AAAA-MM>-<Q>` {registros {contratoId: {dias {fecha: 0|0.5|1|2}, he {fecha: h}, unidades}}}; mezcla a 3 vías + borrador en localStorage. Suma = días × tarifa + horas × valor hora (tarifa ÷ 8) o unidades × tarifa; − 10 % ISR. RRHH: Asistencia → caja "Contratistas" (en SV reemplaza a Jornales); el PM (Edy) desde Mi RRHH → Asistencia de campo con `soloAsistencia` (sin montos ni exportar). Seed del 13-nov: 4 personas / 5 contratos del listado nov-2026 (perforista Carlos Martínez = por unidad, unidad por confirmar con Roberto). Ubicaciones SV en `cp-projects@sv` (13-nov-2026): ADMINISTRACIÓN (permanentes) y ESTUDIO SKY PARK (SE-30-3-10, el único proyecto en curso — PENDIENTE confirmar con Roberto si hay otros); la cuadrilla las ofrece y los contratos de contratistas eligen su ubicación (`proyectos` = hrProjects); la asistencia de contratistas y la HOJA DEL CORTE de jornales (Honduras) usan el MISMO formato que la hoja de asistencia de GeoTeam (13-nov-2026, Gerson: "tal cual, literal"): tarjeta con leyenda, resumen por ubicación, tabla por proyecto con días en columnas (D/F naranja, `esFeriado`), "Todos presentes"/"Limpiar" (salta domingos y feriados), click = 1 → ½ → 2 → 0 → vacío, click derecho = menú de horas extra, totales a la derecha; jornales en la compu entra directo a "Corte completo" (en el celular sigue "Por día" y tocar abre el control del día). **Proyecto en la FICHA del jornal (13-nov-2026, Gerson)**: campo `proyecto` (short) en hr-jornaleros (`JornalFormImpl` con `proyectos`; tarjeta lo muestra); al abrir un proyecto, los jornales activos con ese proyecto en su ficha ENTRAN SOLOS a la lista del corte (efecto con `quitadosRef` para no re-agregar a quien se quitó a mano) y al heredar la lista del corte anterior NO se arrastra a quien su ficha ya dice otro proyecto. "Todos los proyectos" = UNA CAJITA por proyecto (los del corte + los de las fichas): personas · días · h extra, barrita de días con asistencia, responsables, y para RRHH total + Excel/PDF; tocarla abre la hoja del corte. El menú "Abrir o asignar jornales a un proyecto…" también sale ahí. **VARIOS PROYECTOS por jornal (11-dic-2026, Gerson: "un jornal que trabajó mitad del corte en un proyecto y mitad en otro")**: campo ADITIVO `proyectos: [short]` en hr-jornaleros (`proyecto` = el primero, para lo viejo); `proyectosDeJornal` / `trabajaEnProyecto` / `textoProyectos` en jornales-calc. El form trae chips + "Agregar otro proyecto"; el jornal entra solo a la lista del corte de CADA proyecto suyo y el aviso de traslapes de siempre (`traslapesDelCorte`) cuida que no se pague el mismo día dos veces. GeoClock: `proyectoDeJornalEnTablet` estampa en el marcaje el proyecto que cubre esa tablet.
**CONTRATISTAS en la PLANILLA + Batch Q01 NOV.26 (14-nov-2026)**: Roberto mandó la "Estimación de Pago Contratistas · Batch Q01 NOV.26" ($2,404.09; el archivo dice "1-15/10" y "16-31 oct" adentro, plantilla sin actualizar: es la 1Q nov) y el motor la calcó al centavo (`tests/contratistas-calc.test.mjs`). Cambios: (1) el registro de asistencia suma `heN {fecha: h}` (HE NOCTURNAS, mismo precio que la diurna: tarifa ÷ 8) y `uni {fecha: n}` (el perforista lleva sus METROS POR DÍA de la bitácora de Geo Ops; si no hay `uni` se usa el total viejo `unidades`); `ponerPorDia(asis, id, campo, fecha, n)`; `liquidarContrato` devuelve `horasD/horasN/montoHeD/montoHeN`; la mezcla a 3 vías cubre `heN` y `uni`. (2) La hoja: fila del perforista con un campo de ML por día, menú de click derecho con Diurnas/Nocturnas, columnas Días/ML · HE diur. · HE noct., la `nota` del registro bajo el nombre, y **"Todos presentes" marca TODOS los días** (domingos y feriados incluidos: los contratistas dan servicio todos los días — Roberto: 15 de 15). (3) PDF y Excel calcados del de Roberto: hoja "Proveedores servicios" (código, nombre, proyecto/UG con código, rol, DUI, valor hora, tarifa, inicio/fin, total entregado, suma por días, HE diurnas y nocturnas con precio y suma, suma global, ISR, líquido, comentarios) + hoja "Resumen para pagos" (dirección, correo, teléfono, banco, cuenta); `lps3` en hojaExcel para 3.125. (4) **Planilla SV = TRES tarjetas**: salarios · servicios eventuales · **Contratistas de servicios** (`renderContratistasParte`, `payContrat` leído con getCloud de hr-contratistas + hr-contrat-<periodo>-<Q>; solo lectura, se corrige en la asistencia; PDF/Excel de contratistas desde la barra). (4b) **El PDF de contratistas es jsPDF** (14-nov-2026, Gerson: "muy gris, aburrida; bonita como la de los fijos y las bonificaciones"): `construirContratistasPDF` / `exportarContratistasPDF` en planilla-export.js (franjas `SEC_CT` Contratista · Servicio de la quincena · Horas extra · Suma global · Retención · A pagar · Datos de pago, filas alternadas, totales en naranja, Resumen para pagos en su tabla, firmas); `estimacionPDF({…})` de contratistas.jsx ya NO abre ventana (solo arma las filas con `filasReporte`). Los subtotales de la planilla SV suman SIN redondear (`isrX`/`sujetoX` de `deduccionesSV`, como el Excel de Diana: ISR 153.20) y el NIT "Homologado con DUI" se imprime como el DUI. `cargarImagen` achica a 600 px las imágenes grandes (el logo de Subterra hacía PDFs de 5 MB). (5) `hr-contrat-2026-11-1Q@sv` cargada por REST con los números del Excel: días exactos para los de 15/15; Pérez vigilancia 12 días puestos del 1 al 12, las 7 h extra (2 + 5) puestas el 3 y 4 de nov y los 74.55 ML de Martínez como total sin detalle — cada registro lleva una `nota` "por confirmar con Edy".
**GeoShopping, GeoCost y GeoSupply en El Salvador (18-nov-2026, Gerson: "me pidieron habilitarlos con todos los features; allá todo es en dólares")**: `MODULES` lleva `operaciones: ["hn","sv"]` en compras-operaciones, geosupply y geocost (GeoMachinery y GeoLogistics siguen solo hn). operacion.js suma `IMPUESTO` (ISV 15 % / **IVA 13 %**), `FACTOR_IMP`, `IMP_TXT`, `ID_FISCAL` (RTN / **NIT**), `MONEDA_NOMBRE` y `TASA_FIJA` (1 en SV): `hnlToUsd`/`usdToHnl`/`TASA_DEFAULT` de geocost-calc la respetan, así el presupuesto en USD y las compras en $ se comparan 1 a 1 aunque cc-config@sv diga otra cosa; GeoCost esconde el chip de tasa, la columna "L" de Movimientos (pantalla y PDF) y los equivalentes en L. Montos con `MONEDA` en fmtL de GeoShopping, geocost-ui, geocost-pdf, lineas-presupuesto y los mensajes de geosupply-calc; el 1.15 del form de líneas, del lector de cotizaciones (leer-cotizacion.js) y de GeoSupply es `FACTOR_IMP`. Empresa única Subterra El Salvador (`COMPANIES`/`EMPRESA_DEFAULT`, `co` arranca en subterra; el borrador de GeoSupply nace subterra), bancos y métodos de pago salvadoreños, y el encabezado de los tres módulos usa `<Logo>` (Subterra en SV). Proyectos = `cp-projects@sv` (projectCode = short). ⚠ La mano de obra que GeoCost lee de GeoTeam SV sigue con la fórmula de Honduras (`calcCostoMOPuro`). **Constancia SV**: `deduccionesConstancia` con esSV = ISSS 3 % (tope $30), AFP 7.25 % y renta (2 × la quincenal de planilla-sv), montos "US$", "Documento Único de Identidad (DUI) número", "en la ciudad de San Salvador"; de paso la fecha de ingreso dice "el uno (01)" (decía "el un"). **Reportes directos (mismo día)**: el PDF de Registros de GeoClock es jsPDF (`src/registros-reporte.js`, `pdfRegistros`, mismo estilo que asistencia; con una sola persona filtrada el título y el archivo llevan su nombre) y los 4 que aún eran HTML (Costo MO por quincena y ejecutivo, ejecutivos de materiales y maquinaria) bajan con `descargarReporteDirecto(html)` de reporte-estilo.js: iframe oculto en la misma página + `descargarReportePDF`, sin abrir pestaña. Ya no queda ningún reporte que abra otra pantalla (salvo GeoSafety/GeoDrill Vault, ocultos).
**Fichas SV (10-nov-2026)**: 3 colaboradores del listado de Roberto en
`hr-emps5@sv` + `hr-contracts@sv` (Roberto = José Roberto Campos Guerra,
su acceso ya tiene `empId`). `MONEDA` / `DOC_ID` de operacion.js: GeoTeam,
jornales y `fmtLps` muestran $ y "DUI" en El Salvador. Campos aditivos de
la ficha (form solo en SV, salvo los de pago): `fechaNacimiento`, `sede`,
`nit`, `afp`, `nup`, `isss`, `metodoPago`, `banco {nombre, tipoCuenta,
cuenta}`, `descuentosConvenidos`; el dorso del carnet los muestra (Pago se
oculta con hideSalary).

## OFICINA VIRTUAL (22-dic-2026, Gerson: "una oficina grande vista de arriba, interactiva, que se pueda mover como un videojuego casi, estilo Apple como el sistema")
Módulo `oficina` (solo admin) → `src/oficina.jsx`: UN piso isométrico en SVG (proyección 2:1, `P(x,y,z)`, `Caja` con sus tres caras) con zonas Compras · Dirección · Operaciones · Recursos Humanos · Café (decoración) · Logística: pisos pastel, paredes de vidrio, nombre pintado en el piso, y un escritorio con su muñequito por AGENTE (pantalla roja/azul/verde según estado, etiqueta de vidrio con punto y globito rojo con el número cuando "te necesita"). **Cámara** = viewBox (`cam {cx, cy, z}`): arrastrar para moverse, rueda o pellizco para acercar, +/−, pills "Todo el piso / zona" que VUELAN a la zona (`volarA`, 750 ms; respeta reduced-motion); tocar una zona la enfoca y atenúa las demás; tocar un agente abre el panel de vidrio (derecha en la compu, abajo en el celular) con lo que encontró — tocar un hallazgo abre su módulo (`onAbrirModulo`). De lejos (zoom < .6) las etiquetas se vuelven puntos y sale un letrero por zona. El escritorio "Vos" en Dirección junta los agentes que te necesitan. ⚠ El puntero se captura solo después de arrastrar de verdad (capturarlo en pointerdown se comía los clics de los agentes). (⚠ la lista de zonas y agentes de este párrafo es la de la 1ª pasada: ver la 2ª pasada más abajo.) Los agentes son reglas PURAS de `src/oficina-calc.js` (`DEF_AGENTES`, `correrAgentes(datos, hoy)`, `keysOficina(hoy)`, `estadoAgente`; `tests/oficina-calc.test.mjs`), leídas con getCloud, SOLO LEEN: **Compras** → Solicitudes (material pedido dos veces, `mismoMaterial`), Cotizaciones (3+ días por cotizar o fecha de obra vencida, por aprobar, renglones que no nombran el material), Por pagar (borradores de GeoSupply sin aprobar 2+ días, validadas sin pago 14+ días, pagos de cp-cxp vencidos), Cierre contable (pagadas hace 30+ días sin conta, UNA línea por proyecto); **Operaciones** → Material en obra (proyecto con programación vigente y 2+ días sin sp-cierre), Jornales (`traslapesDelCorte` del corte actual + activos sin identidad), Rendimiento (próximamente); **RRHH** → Contratos (activos vencidos o a ≤30 días, solo de gente activa), Solicitudes (hr-solicitudes pendiente/en revisión), Evaluaciones (equipos habilitados del ciclo abierto sin enviar todas); **Logística** → Envíos del almacén (`enviosPendientes`), Flota (`estadoPreventivo`, seguro y revisión a ≤15 días), Maquinaria (`estadoServicio`; las sin plan = UNA línea info), Transporte (lg-solicitudes pendientes). Un agente que falla no tumba a los demás (`error`). Estados: te_necesita (algún rojo) · atento · al_dia · proximamente. **2ª pasada (22-dic, Gerson: "mi oficina abajo donde estaba Logística, más grande; el almacén y la flota afuera, con los carritos")**: el piso es EDIFICIO (Compras · Logística · Recursos Humanos · **Coordinación de Operaciones** = la oficina de Gerson, `MiOficina`: escritorio con dos monitores, pantalla de la operación en la pared con una barra por zona, sala, mesa de reuniones, café y el casco de oro; ya NO hay zona Operaciones ni Café) + PATIO unido por una calle: **Almacén** (`Almacen`: racks con cajas, tarimas, montacargas; agentes Pedidos del campo · Envíos · Material en obra) y **Flota** (`Parqueo`: un `Vehiculo` por cada lg-vehicles con su forma —`flotaPatio`: camión, camioncito, mixer, lowboy, pickup, SUV, moto—, su color, placa al acercarse y borde rojo/ámbar si el servicio está vencido/pronto; tocar uno abre el agente de Flota). Agentes nuevos: **Recepción** (líneas `pendiente_coord` por solicitud: días esperando el visto bueno, fuera de presupuesto, sin justificación + los duplicados), **Auditor** (cotizaciones por aprobar + si otro proveedor dio ese material ≥10 % más barato en cotizaciones aprobadas de los últimos 120 días, `agAuditor`), **Pedidos del campo** (`revision_almacen` y `plantel_pendiente`), y Asistencia / Horas extra como "próximamente" (Jornales pasó a RRHH; Rendimiento se quitó). **3ª pasada (22-dic, "más bonita; los nombres se montan; parqueo y almacén más grandes")**: todo va sobre una losa de GRAMA con árboles, una CALLE con línea punteada entre el edificio y el patio, garita con pluma en la entrada; almacén y parqueo de 22 de ancho. Se QUITARON los letreros flotantes de zona: el nombre va pintado en una franja libre al frente de cada zona (`NombreEnPiso`, color `tinta` de la zona) con su globito rojo acostado en el piso — ⚠ nada alto pegado a la pared del fondo de la zona de adelante en esos primeros ~10 de x (por eso la pantalla de la oficina de Gerson va en la pared izquierda y los carros bajitos van en las primeras columnas del parqueo). El rótulo de su oficina dice su nombre (`userName`) + "Coordinador de Operaciones". **4ª pasada (22-dic, "GEOTECNICA GROUP arriba; RRHH muy grande; tocar los racks da el inventario; un chat para hablarles, con nombres, que se muevan")**: `Rotulo` = valla con el logo y "GEOTECNICA GROUP" parada en el borde del fondo del edificio (pintada en el plano de la pared con `matrix`). RRHH más angosta (14) y la oficina de Gerson más ancha (16). Tocar los racks del almacén abre `inventarioOficina(inv-items)` (resumen por categoría + lo del Almacén Central; `sinPuesto`: no tiene escritorio ni cuenta en los contadores). Cada agente tiene **nombre de persona** (`persona` en DEF_AGENTES: Lucía Recepción, Mateo Cotizaciones, Andrés Auditor, Sofía Por pagar, Renata Cierre (Gerson pidió quitar "Valeria"), Diego Flota, Camila Transporte, Tomás Maquinaria, Elena Asistencia, Pablo Horas extra, Isabel Contratos, Daniela Solicitudes, Gabriel Evaluaciones, Rosa Jornales, Marcos Pedidos, Julia Envíos, Hugo Material en obra), se levanta y camina un rato (`ofv-paseo`, desfasado por agente, respeta reduced-motion) y el panel trae **"Hablar con <nombre>"**: chat por agente (`responderAgente`, PURO, con prueba) que entiende hola · qué hacés · lo más urgente · resumen · lo más viejo · abrí el módulo · y busca cualquier palabra (proyecto, proveedor, placa, folio) en sus hallazgos. ⚠ SIN IA todavía (reglas); la conversación vive solo en la pantalla (no se guarda). **Dictado** (Gerson: "no me gusta escribir"): botón de micrófono en el chat con la Web Speech API del navegador (`SpeechRecognition`/`webkitSpeechRecognition`, `es-HN`; Chrome, Edge y Safari incluido iPhone), escribe mientras hablás y al terminar MANDA la pregunta sola; sin soporte el botón no sale. **Hablarle a TODO el equipo (22-dic, Gerson: "una forma de hablarle a todos en conjunto, abajito, sin entrar a nadie")**: `ChatEquipo` = barra de vidrio abajo a la derecha (en el celular, sobre las pills; se esconde con un panel abierto) con micrófono (hook `useDictado`, el mismo del chat de cada agente) y "Lo urgente"; `responderTodos(agentes, pregunta)` (PURO, con prueba) contesta "hola/resumen" (quién tiene algo y quién está al día), "lo urgente" (los rojos de cada quien) o busca la palabra en los hallazgos de TODOS; cada respuesta es una tarjeta con la persona y tocarla abre a ese agente. **8 AGENTES + SALA + LUCÍA NIVEL 2 (22-dic, Gerson: "no me sale tener tantos empleados, me voy a confundir"; "arrancá con Lucía, solo yo apruebo; que tengan criterio, que no sean bobos, que me propongan ideas"; "una sala de conferencias para que hablemos")**: las 17 reglas quedaron como `TAREAS` y `DEF_AGENTES` son 8 personas con `tareas: [...]` — Compras: **Lucía** (recepción + cotizaciones) y **Andrés** (auditoría + por pagar + cierre contable: el que compra no es el que controla); RRHH: **Elena** (jornales; asistencia y horas extra próximamente), **Isabel** (contratos + evaluaciones), **Daniela** (solicitudes); Logística: **Diego** (flota + transporte + maquinaria); Almacén: **Marcos** (pedidos), **Julia** (envíos + material en obra). Cada hallazgo lleva `tarea`/`tareaNombre` (el panel lo rotula si el agente tiene varias). Los nombres viejos (Mateo, Sofía, Renata, Camila, Tomás, Pablo, Gabriel, Rosa, Hugo) ya no existen. Logística quedó angosta (6.5) y al lado está la **Sala de reuniones** (`Sala`: mesa larga con los 8 sentados, pantalla; `PanelSala`: La ronda —lo que dice cada uno, tocar abre al agente—, Mejorar —las ideas de todos— y Hablar —`ChatEquipo enSala`—). ⚠ FIX: Recepción y Pedidos contaban solicitudes CANCELADAS (`vivasDe`). **Lucía nivel 2** (`src/lucia.js`, PURO, `tests/lucia.test.mjs`): `propuestasLucia` mira cada línea `pendiente_coord` de solicitudes vivas y decide aprobar (→ Almacén, la misma `aprobar_coord`) o devolver (`rechazar` con el motivo que lee el ingeniero, editable) con criterio: pedido dos veces en otra solicitud viva del mismo proyecto → devolver; ya le aprobaste ese material a ese proyecto (`historialCoordinador` del audit) → aprobar; sin receta con historial de aprobaciones → aprobar; fuera de la receta sin justificar → devolver salvo que sea barato (< L 6,000 con el último precio, `BARATO`); excede saldo; último precio y proveedor (`ultimoPrecio` de cotizaciones aprobadas); si hay en el Almacén Central; días contra la fecha de la obra. Confianza alta/media/baja. **Solo Gerson aprueba** (`userName === "Lic. Gerson Trochez"`): "Sí, aprobar/devolver" escribe con `aplicarPropuestaEnSolicitud` sobre la solicitud FRESCA (solo líneas que siguen en pendiente_coord; audit con "propuesta de Lucía") + verificación a 1.2 s + 3 intentos; "No" pide el porqué (opcional). Todo queda en **`of-decisiones`** (key NUEVA, solo se agrega: {agente, propuesta, folio, proyecto, accion, material, decision aprobada|descartada, motivo, por, at}); lo descartado no vuelve y lo parecido baja a "No estoy segura" con tu motivo. `ideasLucia`: armar receta (proyectos con 4+ materiales sin receta en 60 días), cotizar junto (mismo material en 2+ proyectos), ingeniero que no justifica, tiempo promedio de aprobación. El chat entiende "qué proponés" y "qué mejorarías" (también con todo el equipo). **Lucía especialista en compras (22-dic, Gerson: "mensajes demasiado extensos; pedido 2 veces puede ser 2 solicitudes distintas; que sepa dónde se cotiza cada ítem y cuál es el proveedor, para darle WhatsApp después; empezamos puliendo Compras; una guía")**: el "por qué" de cada propuesta son 2-4 frases cortas (las razones se juntan por tipo: "Ya le aprobaste todo esto antes (0075, 0077)"). Duplicado = SOLO con la MISMA cantidad y ≤3 días entre solicitudes (se devuelve "Parece repetido"); con otra cantidad o más días es adicional: Recepción lo muestra como `info` "También en otra solicitud" y la propuesta dice "parece adicional". `saberCompras({cotizaciones, purchases})` (oficina-calc) junta todo lo cotizado (sp-cotizaciones) y comprado (cp-purchases: usa `l.cot` —como lo escribió el proveedor— antes que el nombre de la partida) y `dondeCotizar(material, saber, providers, consulta)` da los proveedores (★ al que más se le compra, último P.U., el más bajo, teléfono de cp-providers); `mismoParaComprar` es más estricto que `mismoMaterial` (misma primera palabra y mismas medidas: tubo 2" ≠ 6"; una pregunta solo exige que sus números estén). Cada línea de la propuesta lleva `donde` y la tarjeta dice "— Lazarus & Lazarus". El chat de Lucía contesta "¿dónde cotizo varilla #5?", "quién vende cemento", "precio del alambre". Pestaña **Guía** (`guiaCompras`, ~200 materiales con sus 3 proveedores, buscador, teléfono que marca). La oficina lee también `cp-providers`. **2ª pasada (22-dic, Gerson: "el chat muy chiquito"; "que identifique quién lo vende más barato y quién mejor; es mi manual de compras"; "no entiendo lo que encontró")**: el panel de un agente mide 520 en la compu (82vh en el celular con Hablar o Guía) y esconde la descripción mientras chateás. Guía: chip verde "Más barato" (`masBarato`: el último P.U. más bajo comparando SOLO en la unidad del que más se le compra) y ★ = a quien más le compramos (el más confiable). La tarea `cotizaciones` se llama **"Falta cotizar"** (`agFaltaCotizar`): cada línea `por_cotizar` con proyecto · folio · cantidad · días y una `sugerencia` de compradora (naranja en el panel): a quién pedírselo y el más barato; si la cotización se RECHAZÓ (audit `devolver_cot`) dice cuál y de quién y propone otros proveedores; si Finanzas la devolvió "desde caja", que se confirme y se cierre; +30 días = "¿se compró por fuera?"; servicio/mantenimiento sin historial = "pedirlo al taller". `palabras` entiende "N.10" como "No.10". **Lucía aprende el sistema (22-dic, Gerson: "que aprenda cómo funciona el sistema, todo; ahorita solo está aprendiendo")**: `src/lucia-sabe.js` (PURO, pruebas en tests/lucia.test.mjs): `MANUAL` (cómo camina una compra de GeoSupply a Accounting, receta, almacén, cotizar, finanzas/tesorería, entrega, cierre, estados, quién hace qué), `QUIEN_TIENE` por estado de línea y `dondeEsta(folio)` ("¿dónde está la SUP-0055?" → cada línea, su estado, desde cuándo y quién la tiene). `responderManual` va ANTES de la guía en el chat de Lucía (`a.manual`), pero deja pasar las preguntas de proveedor/precio. Los chats (de cada agente y del equipo) se guardan en sessionStorage (`ofv-chats`, `ofv-chat-equipo`): sobreviven a ir a otro módulo y volver. Cerrar el panel de un agente también quita el atenuado de las zonas. ⚠ Sigue SIN IA (reglas). PLAN acordado con Gerson: nivel 1 vigilar (hecho) → nivel 2 preparar: bandeja de propuestas que una persona aprueba, empezando por Recepción, luego Pedidos del almacén, Cierre contable (lista diaria para Ana), Asistencia (2027: una tablet por proyecto) y Horas extra (Ana las valida en campo y las lleva en un Drive: falta el acceso) → nivel 3: cotizar por WhatsApp e IA. Siguiente paso (sin hacer): agente con IA en un servidor y bandeja de propuestas que una persona aprueba; antes, sacar las llaves y contraseñas del repo público.

## Comandos
- `npm run dev` — dev server (puerto 5173). Usar preview_start con launch.json, no Bash.
- `npm run build` — SIEMPRE compilar antes de commit (es la red de seguridad).
- `npm test` — pruebas Node (node:test) de la lógica pura: `tests/geosupply-calc.test.mjs`, `tests/geocost-maq.test.mjs`, `tests/leer-cotizacion.test.mjs`, `tests/geoinventory-calc.test.mjs`, `tests/planilla-calc.test.mjs`, `tests/abonos.test.mjs`, `tests/rrhh-solicitudes.test.mjs`, `tests/geoclock-calc.test.mjs`, `tests/reporte-estilo.test.mjs`, `tests/jornales-calc.test.mjs`, `tests/logistica-calc.test.mjs` , `tests/geofinance-calc.test.mjs` y `tests/ihss-calc.test.mjs`.
- Deploy: `git push origin main` dispara `.github/workflows/deploy.yml` → gh-pages.
  URL: https://gtrochez-collab.github.io/OPERACION-GT-GEOTECNICA/
- Verificar deploy: `gh run list` + grep del texto nuevo en el bundle publicado.

## ⚠️ Datos de PRODUCCIÓN
`src/supabase.js` tiene credenciales de producción hardcodeadas — el dev local
escribe a la MISMA base que usan los usuarios reales. No crear/guardar datos de
prueba sin limpiarlos después. Verificaciones destructivas: usar períodos dummy
(ej. 2030-01) y borrarlos al terminar vía la propia UI.

## Módulos (src/)
- `App.jsx` — login (usuarios en `users.js`, roles por módulo en array MODULES).
  **Rediseño estético total (31-ago-2026)**: login + pantalla de bienvenida +
  panel de control, estilo "Apple claro" con colores Geotecnica (inspirado en
  el sistema escolar IST que Gerson co-diseñó). SOLO estética: credenciales,
  roles, ruteo, sesión `gt-session` y banner de sync quedaron intactos; los
  módulos internos NO se tocaron. Piezas:
  - `UI_CSS` (template string montado como `<style>` SOLO en login/bienvenida/
    panel — al entrar a un módulo se desmonta, los módulos usan sus estilos
    inline): tokens (--marca carbón, --marca-2 #E8762D, --bg #F9F9F8
    blanco griseito casi blanco — el beige se retiró el 31-ago y el tono se
    aclaró dos veces el 3-sep a pedido de Gerson; el `body` de index.html
    lleva el MISMO valor porque queda expuesto en el fade panel→módulo. La
    paleta del rediseño es blanco/gris/naranja/carbón y las manchas de
    brillo naranja/gris, e0/e1/e2,
    --curva cubic-bezier(.32,.72,0,1)), clases `gt-*`, keyframes solo-`from` +
    `fill-mode: backwards`, manchas de brillo 47s/59s (primos) — desde el
    15-oct-2026 las mueve `src/brillos.js` (iniciado en main.jsx) a ~12
    cuadros/s por los MISMOS keyframes y ease-in-out (clase `gt-brillos-js`
    en <html> apaga la animación CSS, que queda de respaldo): a 60 cuadros/s
    el vidrio se re-desenfocaba en cada cuadro y en PCs Windows se sentía
    laggy; a la vista es idéntico. Pausa con la pestaña oculta. Vidrio
    `--v-fondo-foto`, `prefers-reduced-motion` respetado.
  - `LoginScreen`: **14-sep-2026, reemplazo total del fondo** — Gerson pidió
    el mismo diseño y efecto del sitio público (geotecnica-web.vercel.app,
    obra de Daniel): fondo BLANCO con curvas de nivel (ruido tipo Perlin +
    marching squares, `initCurvasDeNivel`/`ruido2D`/`NIVELES_CURVA` a nivel
    de módulo) dibujadas en un `<canvas>` a pantalla completa; al mover el
    mouse un resplandor naranja (gradiente radial recortado a un círculo)
    recorre las curvas cerca del cursor. SIN fotos (las 2 fotos de obra y el
    Ken Burns se retiraron; `public/brand/login/obra-2.jpg`/`obra-4.jpg`
    quedan en disco por si se reusan en otro lado). Tagline "Ingeniería que
    sostiene. Proyectos que avanzan.", tarjeta `.gt-vidrio` (antes tenía un
    fondo especial `--v-fondo-foto` para verse sobre una foto — ya no hace
    falta, es el vidrio estándar), versículo del día, pista "Mové el cursor
    sobre las curvas de nivel" en el pie (mismo texto que el sitio público).
    `initCurvasDeNivel` respeta `prefiereMenosMovimiento()` (curvas fijas,
    solo reaccionan al mouse sin animación de fondo) y se limpia con
    `IntersectionObserver` + `resize` + listeners de puntero, igual patrón
    que el resto del rediseño. Fuentes nuevas en index.html: Plus Jakarta
    Sans + IBM Plex Mono (Inter y Manrope siguen para los módulos).
  - `WelcomeScreen`: tras login, saludo XL ("Buenos días, Gerson.", hero de
    2.6 s) + `fraseDeHoy()` (FRASES neutras en género, rotan por día) que
    transiciona smooth a 3 tarjetas `.gt-vidrio` — TO-DOS (persisten en
    Supabase `gt-todos-<username>`, best-effort; input deshabilitado mientras
    carga: un add con todos===null pisaba la lista en la nube), BANDEJA
    (**EN BLANCO a propósito, 31-ago**: va a estar amarrada al mail de cada
    usuario; la versión con contadores de cp-purchases/gc-tardies vivió unas
    horas
    — **TO-DOS con tope de 5 (7-sep, "que no crezca la caja")**: pendientes
    primero (sort estable), 5 a la vista y chip "+N ver todos" / "Ver
    menos"; al desplegar la lista SCROLLEA dentro del mismo alto (maxHeight
    = 5 filas), así la tarjeta nunca cambia de tamaño. `addTodo` abre la
    lista para que se vea lo recién agregado. Lo demás del párrafo aplica
    a la BANDEJA: — si se retoma, leer SOLO con `store.getCloud`, NUNCA store.get:
    su re-sync de cache viejo puede ESCRIBIR cp-purchases desde una pantalla
    decorativa) y VERSÍCULO (`VERSICULOS` RVR1960, rota por día). Header:
    tuerquita `MenuUsuario` (popover con Cerrar sesión) + logo a la
    izquierda, "Saltar" a la derecha. Botón "Empezar el día". Se muestra UNA
    vez por login (`gt-welcome-done` en sessionStorage — F5 no la repite);
    el rol "marcaje" (kiosk) la SALTA. ⚠ React 19: no ponerle `precedence`
    al <style> de UI_CSS (lo izaría al <head> para siempre y el CSS se
    filtraría a los módulos).
  - `TituloHero` (FLIP invertido): el bloque del título se renderiza SIEMPRE
    en su posición final y, durante el hero, un transform MEDIDO
    (useLayoutEffect pre-paint) lo centra y agranda; al asentar, transform →
    none con transición y "aterriza". textAlign nunca cambia (animar
    textAlign/padding hacía SALTAR el texto — hallazgo adversarial). Escala
    con TOPE al ancho del viewport (en tablet el 1.4 sacaba el título de
    pantalla). `prefiereMenosMovimiento()` salta ambos heroes; la flag
    `gt-panel-hero-done` se estampa al ARRANCAR (irse a mitad no lo repite);
    los contenedores ocultos usan visibility+inert, NO opacity (un padre con
    opacity<1 apaga el backdrop-filter del vidrio y opacity 0 dejaba
    tarjetas alcanzables con Tab+Enter).
  - **Panel sin scroll (23-oct-2026, "que todo quepa en la pantalla, incluso el
    pie, en el monitor y en la Surface chica")**: header, título, tarjetas y pie
    usan `clamp(..., vh, ...)` en paddings, gaps, ícono, título y descripción
    (`PanelCard`, `PanelControl`), grilla `minmax(300px)` y `minHeight: 100dvh`
    en la raíz (el pie queda abajo). Verificado a 1280×680 y 1368×912: sin
    scroll con 7 módulos.
  - **Entrada a módulos (3-sep)**: `abrirModulo(id)` desvanece el panel
    260 ms (`saliendo` → opacity 0 + scale 1.012 en el root de
    PanelControl) y recién ahí monta el módulo envuelto en
    `conEntrada()` → `<div key={activeModule} className="gt-entra-modulo">`
    con `ENTRADA_CSS` propio (keyframe gtEntraModulo 560 ms; CSS mínimo e
    independiente porque los módulos viejos NO montan GT_CSS). GeoShopping
    además pone la clase en su root REAL (la del wrapper se gasta en el
    "Cargando…"). Con prefers-reduced-motion va directo. El timer vive en
    `salidaRef` y `cancelarSalida()` lo corta en logout/volverBienvenida;
    login() limpia activeModule (ninguna sesión hereda el módulo de la
    anterior); el panel lleva pointerEvents:none mientras se desvanece y
    NO usa scale (el transform en el root hacía saltar los brillos fixed).
    `body` en index.html es #F7F7F5 (= --bg: queda expuesto en el fade). La pantalla "Cargando GeoShopping…"
    usa el fondo del sistema para no parpadear beige.
  - `PanelControl` (componente propio, v2 31-ago): el H1 "Panel de Control"
    nace centrado XL y viaja a su lugar **CADA VEZ que aparece el panel**
    (3-sep, pedido de Gerson: "si entrás a un módulo y volvés ya no hacía la
    transición"): la primera vez por login aguanta 1.5 s y en los regresos
    0.8 s (`primeraVezRef`, la flag `gt-panel-hero-done` solo distingue
    primera vez; login/logout la limpian). Header
    estilo IST: [← `volverBienvenida` (borra gt-welcome-done; oculto para
    marcaje)] [tuerquita MenuUsuario] [logo] + usuario a la derecha.
    `PanelCard` en `.gt-vidrio` con iconos SVG de LÍNEA monocromos
    (`IconoModulo` por id, fallback al emoji de MODULES): cajita gris igual
    para todos, hover pinta cajita+dibujo+flecha de naranja; entrada
    escalonada al asentarse el hero (prop `animar`). Ambas pantallas hacen
    scrollTo(0,0) al montar (el botón "Empezar el día" queda al fondo en
    pantallas chicas y el hero no se veía). Footer con estado de sync.
- `PurchasesModule.jsx` (GeoShopping) — compras: Dashboard mensual, Costos,
  **Supply Chain** (reemplazó al viejo "Resumen" el 24-ago-2026), Solicitudes, Proyectos,
  Por coordinar (bandeja de decisión de Ana → logística), Proveedores. Exporta `generateFichaPDF`.
  **Rediseño estético (31-ago-2026, SOLO presentación)**: el módulo monta
  `<style>{GT_CSS}</style>` de `gt-ui.js` (tokens + clases gt-* compartidos
  con App; ⚠ sin `precedence`) + manchas `.gt-brillo` en el root (sin ellas
  el backdrop-filter del vidrio no difumina nada). Header compacto estilo
  IST (se retiró el hero con CarritoSVG): [← gt-circulo][logo][GeoShopping]
  + usuario + Cerrar sesión. Pestañas SIN emojis. Se quitó el strip de
  título por pestaña ("Dashboard gerencial / N solicitudes" — repetitivo).
  **Dashboard (v4, 1-sep)**: TRES tarjetas compactas `.gt-vidrio` —
  barras "Por proyecto" (pagado carbón + por pagar naranja en grande y
  barras dobles), la dona EN MEDIO, y "Gasto por mes — últimos 6 meses"
  (GLOBAL, barras verticales clickeables: click = ver ese mes; el delta
  compara los 2 últimos meses COMPLETOS — el mes en curso a medias daba
  -99% el día 1). Carga ANIMADA: `dashAnim` (useState + useEffect por
  [sec]) hace crecer barras y dona de 0 a su valor (1.1-1.3s, --curva) al
  entrar a la pestaña — paleta SOLO naranja/carbón/gris. ⚠ El efecto
  depende de `[sec, loaded]`: al entrar desde el panel el módulo muestra
  "Cargando…" y el flip a true pasaba ANTES de que existieran las tarjetas
  (nacían al 100%, "no cargan") — con `loaded` en las deps se re-dispara al
  llegar los datos. Selector Por
  mes / **Global** (dashMonth==="global" es valor mágico, solo lo lee
  renderDashboard; Global incluye pagadas viejas SIN paidAt — por mes
  sigue exigiéndolo). Botón "Reporte ejecutivo PDF — <mes>" en el propio
  Dashboard: la pestaña **Costos se retiró** (31-ago, "es lo mismo";
  renderCostos quedó sin ruteo). Se eliminaron la fila de 7 KPIs, las
  alertas y "Suministro pendiente". ⚠ MAQUINAS en "Por proyecto" (cp,
  códigos MAT-) ≠ el por pagar de GeoMachinery (mq, códigos MAQ-): bases
  distintas, ambas correctas — auditado 31-ago contra la nube; la futura
  "central de costos" las unificará. **Solicitudes**: las 7
  StatCard → UNA tira resumen en vidrio, banner de Carolina sobrio, barra
  de filtros y tabla en `.gt-vidrio`, TreasuryBadge/DeliveryBadge sin
  emoji, ✓ en cotización/comprobante. **3-sep — semáforo de colores**
  (Gerson: "está muy gris triste, juguemos más con los colores"): consts
  C_GRIS/C_VERDE/C_VERDE_2/C_AZUL/C_AMARILLO esparcidas en STATUSES/
  TREASURY/DELIVERY — GRIS = pendiente de pago (validado, Pendiente Lic.
  Carolina), VERDE clarito = pagado (todo verdecito una vez pagada:
  pagado/finalizado/pagada/ficha_adjunta/cerrado), AZUL = recibida por
  Tesorería, AMARILLO = pagado pero falta la ficha (pendiente_entrega,
  entrega_proveedor, recibido). `pendiente_ficha` es una entrada SOLO DE
  DISPLAY: la tabla de Solicitudes la muestra cuando el despacho ya está
  entregado/cerrado y falta la ficha (misma regla que la etapa falta_ficha
  de Supply Chain); el estado guardado sigue siendo pendiente_entrega y su
  label "Pendiente de entrega" (la revisión adversarial cazó que
  relabelar el estado real mentía en las compras que Ana ni coordinó).
  Solo color/bg; labels/order intactos. Solicitudes es la 2ª pestaña. Barra
  de filtros en DOS filas compactas (VER+ORDEN / MES+proyecto+proveedor) y
  tira resumen más baja. ⚠ En renderDashboard las barras son la FUNCIÓN
  `barra()` (no un componente `<Barra/>`: definido dentro del render se
  remontaba en cada flip de dashAnim y nacía ya al 100% sin animar — "el de
  la izquierda no carga"); orden "más nueva/más vieja" SIEMPRE por numeración de código
  (regex sobre `codigo`, fallback createdAt para viejas sin código);
  header con chip de carrito SVG en vez del texto "GeoShopping". La
  lógica (filtros, orden, permisos, modales) quedó INTACTA. Fixes de la revisión adversarial: grid móvil con
  minmax(0,1fr)+minWidth:0 (la tabla nowrap inflaba el track y la pestaña
  entera paneaba); stats.montoPagadoMes clasifica por slice(0,7) UTC
  (getMonth() local corría al mes anterior los pagos del día 1 y el mismo
  número salía distinto que en el Dashboard); subrayado de pestaña con
  inset boxShadow (el marginBottom:-1 se recortaba en el overflow).
  **PRIORIDADES — cola de pago de Tesorería (18-sep-2026, pedido de Gerson)**:
  `renderPrioridades` + `PrioridadAddModal` (a nivel de módulo). Reemplaza el
  Excel gigante que Finanzas le armaba a mano a Carolina cada semana: Finanzas
  agrega ahí las solicitudes YA CARGADAS, las ORDENA por urgencia (↑ ↓ o
  drag&drop en escritorio) y marca las que van con prioridad máxima; Carolina
  paga de arriba hacia abajo mientras tenga fondos. Click en cualquier tarjeta
  → `irASolicitud` lleva a la pestaña Solicitudes con el detalle abierto (limpia
  los filtros para que la fila quede visible detrás del modal). Es la pestaña
  que va ANTES de Solicitudes ("al lado, o antes mejor dicho"); para Carolina es
  la PRIMERA (no tiene Dashboard).
  Key propia **`cp-prioridades`** — NO campos dentro de las solicitudes:
  reordenar no reescribe las 440 filas de cp-purchases ni compite con los pagos
  de Carolina (mismo criterio de ownership que gc-marks/gc-tardies). Shape
  `[{id: <purchaseId>, urgente, addedBy, createdAt}]` y el **ORDEN DEL ARRAY ES
  LA PRIORIDAD** (índice 0 = se paga primero). ⚠ El campo se llama `createdAt`
  a propósito: es el único nombre que mira el re-sync de supabase.js para
  RESCATAR filas ajenas cuando el cache local queda más nuevo que la nube.
  `sPri` guarda con el patrón de siempre: pre-fetch `getCloud` (si la nube no
  responde NO se guarda y se revierte el estado local), RESCATE de lo que otro
  agregó y yo nunca tuve (lo que yo saqué a propósito no revive porque estaba en
  mi lista previa) y verify releyendo la nube. `reordenarVisibles` reordena solo
  las entradas de la empresa activa dejando las de la otra en su posición global
  exacta. Las pagadas caen solas a una tira verde "Ya pagadas" (con botón
  "Quitar pagadas", que también limpia huérfanas de solicitudes borradas).
  Permisos: `canEditPri` = admin/costos/compras_ops/tesoreria; gerencia y visor
  solo miran; Ana y Jorge no ven la pestaña.
  **CUENTAS POR PAGAR (21-sep-2026, pedido de Gerson)**: `renderCxp` +
  `CxpAddModal` (a nivel de módulo), pestaña DESPUÉS de Prioridades. Christian
  le CALENDARIZA los pagos a Tesorería. Dos casos: las compras grandes que el
  proveedor nos dio a **crédito**, y las que simplemente **pueden esperar** y
  no entran en Prioridades. ⚠ Diferencia conceptual con Prioridades: allá el
  ORDEN DEL ARRAY es la cola de urgencia; acá manda la **FECHA** — es un
  calendario, no una cola. Key propia **`cp-cxp`**, shape
  `[{id, fecha: "YYYY-MM-DD", nota, addedBy, createdAt}]`.
  Vista: tira resumen (programadas · total · lo que vence esta semana · las que
  se pasaron de fecha), aviso azul con los **créditos aprobados sin
  calendarizar** y botón para programarlos de una, pills de rango (Todas · Se
  pasaron · Esta semana · Este mes · Más adelante) y la lista **agrupada por
  fecha de pago** con el total de cada día. Lo vencido va en rojo (`C_ROJO`) y
  lo de esta semana en naranja (`C_ULTRA`). Cada tarjeta trae el datepicker
  para reprogramar, un botón **"A prioridades"** (la empuja a la cola urgente y
  navega allá; si ya está, solo navega) y la ✕. Las pagadas caen solas a la
  tira verde con "Quitar pagadas".
  **ABONOS / PLAN DE PAGOS (21-sep-2026, 2ª pasada)**: una entrada de `cp-cxp`
  es **UN PAGO PROGRAMADO, no una solicitud** — `{id (del abono), purchaseId,
  fecha, monto, addedBy, createdAt}`. Una solicitud a "plan de pagos" tiene
  VARIAS entradas (el caso de Gerson: L 800,000 abonados por partes). `id` es
  el id del abono porque `sListaPropia` mergea por `id`: así cada abono viaja
  solo. Helpers `cxpDe(purchaseId)` / `cxpProgramado(purchaseId)`. En el modal,
  una solicitud sigue apareciendo **mientras le falte plata por programar**
  (`resta = amount − yaProgramado`), así el 2º y 3er abono se agregan desde el
  mismo lugar; si es plan de pagos aparece un input de monto (prellenado con lo
  que falta) y NO deja pasarse ni poner 0. La tarjeta muestra "Abono N de M",
  "de X · programado Y · falta Z" y el monto es editable en línea.
  **CONDICIÓN DE PAGO en la solicitud (21-sep-2026)**: campos aditivos
  `condicionPago` ("contado" | "credito", default contado — las viejas sin el
  campo se leen como contado) y `tipoCredito` ("unico" | "plan"). Dos pills
  Contado/Crédito y, dentro de Crédito, dos más: **Un solo pago** / **Plan de
  pagos** (Gerson: "que salga si es 1 solo pago o plan de pago y ya, de ahí que
  ellos programen los pagos en cuentas por pagar"). `fechaPagoAcordada` se
  RETIRÓ del form: la fecha se pone en Cuentas por pagar, no acá.
  **ABONOS — pagos parciales con comprobante (17-oct-2026, pedido de
  Christian)**: una solicitud (normalmente a crédito) se paga por partes y la
  solicitud NO se cierra hasta cubrir el total. Lógica PURA en `src/abonos.js`
  (`tests/abonos.test.mjs`); campo ADITIVO `abonos: [{id, monto, fecha,
  metodo, comprobante {fileId…}, nota, registradoPor, registradoAt, anulado?,
  anuladoPor?, anuladoAt?, motivoAnulacion?}]` en cp-/mq-purchases (aplica a
  GeoShopping y GeoMachinery, es el mismo código). `estadoTrasAbonos` manda el
  estado: con saldo > L 1 (`TOLERANCIA_ABONO`) queda `validado` +
  treasuryStatus `recibida` SIN datos de pago (sigue en Pendientes,
  Prioridades, CxP; NO pasa a Por coordinar/Entregas — decisión: la logística
  arranca al pago completo); al completarse → `finalizado` con fecha, método
  y comprobante del ÚLTIMO abono (`paidAt` medianoche UTC como el pago normal)
  + audit `paid` (lo lee el "!" de Ana) y, si es servicio,
  `cierreServicioAlPagar` (la misma regla que ahora usa PaymentFormImpl).
  UI en DetailView: "➕ Registrar abono" (mismos permisos que Registrar pago:
  Carolina + emergencia admin/costos; con abonos vigentes se APAGAN "Registrar
  pago" completo, "Revertir pago" y la subida del comprobante suelto), panel
  "Abonos" con barra de avance, "Ver comprobante" (visor) y "Anular"
  (Carolina, Gerson y Christian — `canCorregirPagada`; motivo obligatorio;
  queda TACHADO, nunca se borra); "↔ Pasar a abonos" (mismos tres: Christian
  es quien carga los abonos de las compras a crédito) en una pagada SIN abonos: su pago pasa a
  ser el abono 1 con su comprobante (caso MAT-2026-0416 de ECOMETAL, marcada
  pagada completa con solo L 500,000 abonados). Form `AbonoFormImpl` a nivel
  de módulo, modal `abono` (`modo: "convertir"`). El comprobante se sube a su
  propia fila `cp-file-<id>` ANTES de guardar (extractFiles no recorre
  arrays). `sP` RESCATA abonos: si la nube trae abonos/anulaciones que la fila
  local no tiene (`nubeTraeAbonosNuevos`), los une por id (`unirAbonos`,
  anulado pegajoso) y recalcula el estado. Saldo visible: chip "Abonada · N" y
  "falta L X" en la tabla, Prioridades muestra lo que FALTA (Christian manda
  "el saldito" ahí), Dashboard y la tira de Solicitudes suman `porPagarDe`.
  Paquete de cierre: fila "Pagada en abonos" + TODOS los comprobantes ("ABONO
  N DE M"). Pendiente a propósito: GeoCost sigue contando la compra entera
  como comprometida hasta el pago completo (no parte ejecutado/comprometido),
  y los pagos programados de `cp-cxp` no se marcan solos al abonar.
  **PAGO PARCIAL SOLICITADO (11-nov-2026, pedido de Christian)**: "la cuenta
  es de L 1,000,000 pero ahorita solo le pido a la Lic. 200 mil". Campos
  ADITIVOS: `pagosParciales: true`, `pagoSolicitado {id, monto, nota,
  fechaRequerida, por, at}` (lo que se pide pagar AHORA; null = nada pedido) y
  `solicitudesPago[]` (historial). Lógica en `abonos.js` (`pagoSolicitadoDe`,
  `esperandoPedidoDePago`, `aPagarAhoraDe`, `validarPagoSolicitado`,
  `solicitadoTrasAbono`; pruebas en `tests/abonos.test.mjs`). Form de
  solicitud: "¿Cuánto se pide pagar ahora? El monto completo / Solo una parte"
  (solo antes del primer abono); el monto total sigue siendo la cuenta entera.
  Detalle: franja naranja "Pago parcial · pedido N — se pide L X de la cuenta
  de L Y" (o gris "Por ahora no hay pago pedido"), botón **Pedir siguiente
  pago / Corregir lo pedido** (canCreate) y "Pedir solo una parte" en una
  aprobada por el total — `PedirPagoFormImpl`, modal `pedir-pago`: vuelve a
  treasuryStatus `pendiente` y, si va a Cuentas por pagar, `encolarPago`
  programa UN pago por lo pedido con el id del pedido. Carolina paga con
  **Registrar pago de L X** (= AbonoFormImpl prellenado con lo pedido; el
  "Registrar pago" completo se oculta); el abono baja lo pedido y, cubierto,
  queda "Esperando pedido". Tabla/tarjetas: chip "Pago parcial" / "Esperando
  pedido" y "se pide L X" bajo el monto; Prioridades muestra y suma solo lo
  pedido. `sP` rescata los pedidos de la nube (audit `pago_solicitado`).
  Dashboard y tiras siguen sumando la deuda completa (`porPagarDe`).
  **CALENDARIO DE PAGO (21-sep-2026)**: `renderCalendario`, pestaña después de
  Cuentas por pagar. Mes en la columna izquierda (~1/4) y el detalle del día a
  la derecha, como lo pidió. Une las DOS fuentes: `cp-cxp` (pagos programados,
  con monto — suman al total del día) y `cp-prioridades` con `fechaRequerida`
  (fecha TOPE, un compromiso, no un pago: van aparte y NO suman). Cada día
  lleva puntito naranja (pago), rojo (se pasó) o gris (fecha tope); hoy va con
  borde naranja. Cada fila dice **quién lo programó / quién lo priorizó**.
  Estados `calMes` / `calDia` inicializados en `hoyISO()` (23-sep-2026: "que
  al entrar ya te cargue las del día de hoy" — arranca en el mes Y el día de
  hoy, con el detalle de la derecha ya abierto).
  **FECHA REQUERIDA + "Va a" en la solicitud (25-sep-2026, pedido de
  Finanzas)**: campos aditivos `fechaPagoRequerida` (YYYY-MM-DD, OPCIONAL
  desde el 29-sep-2026 — antes era obligatoria para aprobar; sin fecha no sale
  en el Calendario, y si va a CxP se programa para hoy) y `destinoPago` ("normal" | "prioridad" | "cxp"; sin elegir:
  crédito → cxp, si no normal). TODAS entran al Calendario de Pago. Al
  APROBAR, `encolarPago(saved)` (a nivel del módulo, se pasa como prop a
  PurchaseFormImpl) la agrega SOLA: prioridad → al final de `cp-prioridades`
  con `fechaRequerida`; cxp → UN pago por el total en esa fecha en `cp-cxp`
  (si ya tiene uno, solo le mueve la fecha; si ya tiene varios abonos, no la
  toca). Idempotente, vía `sPri`/`sCxp` (sListaPropia). Normal no escribe
  nada: `renderCalendario` la lee directo (chip gris "Pago requerido", "la
  pidió <responsable>") salvo que ya esté en Prioridades con fecha o en CxP.
  **Volver a la pestaña de origen (25-sep-2026, pedido de la Lic.
  Carolina)**: `irASolicitud` guarda en `volverARef` la pestaña desde donde
  se abrió (Prioridades, Cuentas por pagar o Calendario) y un effect sobre
  `modal` regresa ahí al CERRARSE el modal — incluso después de registrar el
  pago desde el detalle.
  **QUIÉN lo agregó (21-sep-2026)**: las tarjetas de Prioridades muestran "la
  priorizó <fulano>" y las de Cuentas por pagar "programó <fulano>", leyendo el
  `addedBy` que ya se guardaba.
  **FECHA DE PAGO REQUERIDA en Prioridades (21-sep-2026)**: campo aditivo
  `fechaRequerida` en las entradas de `cp-prioridades`, con datepicker en cada
  tarjeta y un chip que dice cuánto falta ("En 2 días" gris/ámbar · "Pagar hoy"
  naranja · "Se pasó N días" rojo). Se compara como STRING YYYY-MM-DD contra
  hoy LOCAL — `new Date` sobre una fecha pura es medianoche UTC y en Honduras
  corría un día.
  ⚠ `sPri` y `sCxp` comparten **`sListaPropia({key, next, previa, ...})`**: el
  guardado robusto de las listas propias de GeoShopping (pre-fetch `getCloud`,
  rescate de lo ajeno, verify) vive en UN solo lugar — si se agrega otra lista
  de este tipo, reusarlo.
  **VENCIDA — +2 semanas sin pago (18-sep-2026)**: `estaVencida(p)` /
  `diasEsperandoPago(p)` / `DIAS_VENCIDA = 14` a nivel de módulo. El reloj corre
  desde la FECHA DE CARGA (`createdAt`) — la misma columna que la tabla muestra
  al lado, así los días siempre cuadran con lo que se ve — y compara SOLO fechas
  (los timestamps mezclan medianoche UTC con hora local y cruzaban el umbral un
  día antes). ⚠ **NO usar `validatedAt`**: ese campo se REESCRIBE cada vez que
  alguien le da "Aprobar y enviar a Tesorería" (por ejemplo al editar la
  solicitud), así que re-aprobar reiniciaba el reloj y ESCONDÍA el atraso. Lo
  cazó Gerson el mismo 18-sep: la MAT-2026-0385 (Ebenezer) se cargó el 2-sep
  igual que sus vecinas pero se re-aprobó el 9-sep, y era la única de esa fecha
  que no salía vencida. Pinta de **rojo clarito** (`C_ROJO`) la fila
  en Solicitudes con el chip "Vencida · N d" y la tarjeta en Prioridades; el
  contador "vencidas" solo aparece en la tira resumen si hay alguna. El
  **naranja clarito** (`C_ULTRA`) es "Urgente", que lo marca Finanzas a mano. Si
  una es las dos, el fondo va ROJO (es un hecho, no una decisión) y se muestran
  los dos chips.
  **Proyectos en orden ALFABÉTICO (18-sep-2026)**: `getAllProjects()` ordena por
  `short` con `localeCompare("es", {sensitivity:"base", numeric:true})` — se
  ordena en la FUENTE, así sale igual en el form de solicitud, en el filtro de
  Solicitudes y en la pestaña Proyectos (los acentos ya no mandan CIMENTACIÓN al
  final).
  **Corregir una compra YA PAGADA (18-sep-2026)**: `CorreccionFormImpl` + modal
  `corregir` + botón en DetailView. SOLO Gerson y Christian
  (`canCorregirPagada = isAdmin || userRole === "costos"` — se compara el rol
  CRUDO porque `isCostos` incluye a Arturo). Cambia únicamente **proyecto** y
  **partida** (con el mismo Select de GeoCost, disponible y justificación de
  sobregiro) + motivo obligatorio; el estado, el pago, la fecha y el comprobante
  de Carolina quedan intactos. ⚠ A propósito NO reusa `PurchaseFormImpl`: sus
  dos botones fuerzan `status: "borrador"/"validado"` y resetean
  `treasuryStatus`, así que editar con él una compra pagada le BORRABA el pago a
  Carolina. El audit se escribe con la acción `partida_reclasificada`, la misma
  que `sP` RESCATA de la nube antes de mergear.
  **POR COORDINAR — bandeja de decisión (21-sep-2026)** — Gerson: "qué relajo
  visual". El "kanban" no era un kanban: de las 4 sub-secciones quedó SOLO
  `por_coordinar` (las otras tres viven en sus pestañas), así que eran 60
  tarjetas TODAS en el mismo estado repartidas en 14 columnas con scroll
  horizontal, cada una repitiendo los mismos 4 botones grandes (~240 botones).
  Y un kanban sin etapas no tiene a dónde arrastrar: al elegir la salida la
  compra SE VA del tablero. Ahora es una **bandeja**: una sola columna,
  **AGRUPADA POR PROYECTO** (pedido explícito: "visualizar en orden por
  proyecto cada pago que hace la Lic. Carolina"), con los proyectos ordenados
  por su compra MÁS VIEJA y, dentro de cada uno, la que más lleva esperando
  primero. Toggle `coordVista` **Por proyecto** (default) / **Lo que más
  espera** (cola plana). Tarjeta compacta: código · "pagada hace N d" (naranja
  a los +7) · proveedor · qué se compró (2 líneas) · monto, y las **3 salidas
  como botones chicos** — Logística (naranja, la principal) · Proveedor (azul)
  · Sin ficha (ghost). Teléfono del proveedor, "Ficha de entrega", "Ver
  solicitud" y las acciones solo-Gerson (cerrar rezagada / borrar) quedan como
  enlaces discretos: se usan poco y competían con la decisión. Filtros:
  buscador + pills de mes de pago. La tira resumen lleva accesos directos a
  "con el proveedor →" y "por cerrar contable →" (los StatCards viejos). **Se
  retiró el banner amarillo del Flujo** (Gerson: "ese texto es innecesario").
  `clasificar()` quedó INTACTA. Estados: `coordMes`/`coordVista`/`coordQ`/
  `coordProy`/`coordAbiertos`.
  **Grupos COMPACTABLES + filtro por proyecto (21-sep-2026)** — Gerson: "que
  se puedan compactar para que no sea ese listón, y un filtro por proyecto".
  Cada proyecto es una FILA de vidrio clickeable (chevron + nombre + cuántas +
  "la más vieja, N d" + monto): compacta, la pestaña entera es un índice de 15
  filas que cabe en una pantalla; click la abre. `coordAbiertos` guarda los
  proyectos desplegados y se persiste en **localStorage** (`gt-coord-abiertos`)
  — es preferencia de pantalla, NO dato de negocio: nunca toca Supabase. Pill
  "Expandir todo" / "Compactar todo" (solo con más de un grupo). El selector
  de proyecto se arma ANTES de aplicar su propio filtro (si no, al elegir uno
  desaparecerían los demás del select) y trae el conteo; con un proyecto
  filtrado el grupo se abre SOLO (filtrar a uno y verlo cerrado no tendría
  sentido). Botón "Limpiar" cuando hay algún filtro puesto.
  **"¡ Pago nuevo!" (21-sep-2026, pedido de Gerson)**: "un '!' naranja al lado
  de cada proyecto cuando la Lic. Carolina haga un pago nuevo que Ana no ha
  visto". `coordVisto` = `{ [proyecto]: isoTimestamp }` en **localStorage**
  (`gt-coord-visto-<userKey>`, por usuario — cada quien la suya, NO va a
  Supabase: es "lo que YO ya miré", no un dato del negocio). `horaPagada(p)`
  lee el `at` (ISO completo) del audit `paid` que deja `registrarPago` — NO
  `paidAt`, que es una fecha PURA sin hora y no distinguiría dos pagos del
  mismo día. Un proyecto con algo pagado DESPUÉS de `coordVisto[proyecto]`
  muestra el círculo "!" naranja + fondo `C_ULTRA` en su fila y sube al tope
  del orden (antes que "la más vieja"); dentro, la tarjeta del ítem nuevo
  lleva su propio badge "Pago nuevo". Se apaga solo con el gesto de VER: abrir
  el grupo, "Expandir todo", o elegirlo en el filtro de proyecto — todos
  llaman a `marcarVisto(proyecto)`. **Solo Ana** (`isAsistenteCompras`) — el
  aviso, el baseline y sus escrituras a localStorage se gatean a ese rol: sin
  eso, a Gerson o Christian les salía su propio "!" al abrir la pestaña, cuando
  el aviso es para quien de verdad coordina la salida. **Baseline** (`useEffect`
  con `loaded`): la
  primera vez que corre esta función en cada navegador, TODO lo pendiente
  actual queda "visto" de una — si no, el día que salió a producción se
  hubiera prendido medio tablero de golpe con compras viejas que Ana ya
  conocía. `moduleProps` de App.jsx ahora lleva `userKey` (el username) para
  que estas keys por-usuario cuelguen de algo estable.
  **LATIDO de 60 s (21-sep-2026)**: el auto-refresh solo corría con el evento
  `focus`, así que si Ana dejaba "Por coordinar" abierta toda la mañana no veía
  los pagos nuevos de Carolina. Ahora un `setInterval` de 60 s llama a
  `refreshFromCloud` **solo** con la pestaña visible y solo en las vistas que
  son cola de trabajo (`ana`, `prioridades`, `list`) — la sección se lee de
  `secRef` porque el effect corre con deps `[]` y su closure congelaría el
  `sec` inicial. Sigue respetando la guardia de 8 s por mutación local.
  **SERVICIOS DE PROVEEDOR (23-sep-2026, SOLO GeoShopping)** — a Ana se le
  acumulaban en Por coordinar los colados de Concremix, la topografía, etc.:
  un servicio no tiene material que mover ni ficha de recibido. Campo aditivo
  `tipoCompra` ("material" default | "servicio"; las viejas sin campo =
  material) con pills **Material / Servicio de proveedor** en el form, antes
  de Condición de pago. Al PAGAR (`PaymentFormImpl`), si es servicio y no
  tiene camino decidido, queda `deliveryStatus: "cerrado"` + `delivery
  {cerradaSinFicha, esServicio, closedBy: "Automático al pagar (servicio)"}`
  + audit `closed_no_ficha` → cae DIRECTO en Por cerrar contable (mismo
  camino que las 54 "cerradas sin ficha" que ya existían; `clasificar()` no
  se tocó). En la bandeja, el botón "Sin ficha" pasó a **"Es servicio"**: un
  solo confirm, y además marca `tipoCompra: "servicio"` (sirve para las que
  ya estaban acumuladas). Chip azul "Servicio" en la tabla de Solicitudes.
  ⚠ GeoMachinery NO se tocó a propósito (Gerson: "aún nada a geomachinery").
  **ENTREGAS DE PROVEEDOR rediseñada (24-sep-2026)** — Gerson: "qué feo como
  eran antes, ponele la estética de los demás y que sea como Por coordinar".
  `renderEntregasProveedor` usa el MISMO patrón de la bandeja: tira resumen en
  vidrio (con el proveedor · monto · proyectos · llegan hoy · debieron llegar ·
  acceso a Por cerrar contable), filtro por proyecto + buscador + Expandir/
  Compactar todo, y grupos COMPACTABLES por proyecto (`entAbiertos` en
  localStorage `gt-entregas-abiertos`, preferencia de pantalla; con un
  proyecto filtrado se abre solo). Los proyectos con atrasadas suben primero,
  luego los que reciben hoy. Tarjeta: código · chip de llegada (AZUL "Llega"
  · NARANJA "Llega hoy" · ROJO "Debió llegar · hace N d", comparando DÍAS de
  Honduras con `diaHN(arrivalAt)` vs `hoyISO()`) · monto · proveedor · qué se
  compró · quién recibe / cierra con conta; a la derecha las dos acciones de
  Ana: **Ficha en blanco** (ghost) y **Subir ficha firmada** (naranja); como
  enlaces: Cambiar fecha/hora, No la entrega, Ver solicitud y las solo-Gerson.
  Se retiró el banner teal explicativo. La lógica (qué entra, uploadFichaFromCard,
  revertirEntregaDirecta, modal entrega-directa) NO cambió.
  **Orden de pestañas (24-sep-2026)**: Calendario de Pago va JUSTO después del
  Dashboard (antes iba después de Cuentas por pagar).
  **POR CERRAR CONTABLE rediseñada (28-sep-2026)** — Gerson: "feo,
  desordenado, nada user friendly; mismas funciones con la estética de los
  demás". `renderConta` usa el patrón de Por coordinar / Entregas: tira
  resumen en vidrio donde CADA número filtra (por cerrar · en cierre · listas
  para cerrar · sin ficha de logística · falta ficha proveedor · cerradas →),
  filtros (mes de PAGO, botón rojo "Sin ficha de Logística — todos los
  meses", pills de tipo `contaTipo`, proyecto `contaProy`, responsable,
  buscador `contaQ`, Expandir/Compactar, Limpiar, "Cerrar rezagadas en lote"
  solo Gerson) y grupos COMPACTABLES por proyecto (`contaAbiertos`,
  localStorage `gt-conta-abiertos`). Dentro de cada proyecto: primero las
  LISTAS (se pueden cerrar ya), después sin ficha de logística, falta ficha
  del proveedor y con logística; en cada tipo, la que más lleva pagada.
  Tarjeta-fila: código · chip del tipo (VERDE lista / ROJO sin ficha de
  Logística — fondo rojo clarito / ÁMBAR falta ficha proveedor / AZUL con
  Logística) · "pagada hace N d" · monto, proveedor, qué se compró, quién la
  entregó (sin ficha), select "Cierra" editable (updatePurchase + audit
  `cierre_responsable`), enlaces Ver solicitud / Cerrar rezagada / 🗑; a la
  derecha: **Paquete PDF** + **Subir factura y cerrar** (naranja) + "…o
  subir el paquete completo" en las listas, "Ir a Entregas de proveedor →"
  en las del proveedor. Se retiró el banner amarillo de "la regla del
  cierre". La lógica (`clasificar`, uploadPaqueteConta, imprimirPaqueteConta,
  rezagadas) NO cambió. ⚠ **Quién ve TODO cambió**: `esSupervisorConta` =
  admin + tesorería (Gerson y la Lic. Carolina — "solo la Lic. y yo las
  vemos todas"); antes era admin/gerencia/visor_compras. Los demás ven las
  suyas + las sin asignar. `contaMes` arranca con `hoyISO()` (UTC corría al
  mes siguiente la noche del último día). Auditado con la nube el 28-sep:
  sep-2026 = 131 por cerrar (84 listas, 9 proveedor, 38 con logística), 17
  cerradas — igual que la vista vieja.
  **ACCOUNTING (28-sep-2026, pedido de Gerson)**: "Por cerrar contable" y
  "Cerradas" se juntaron en UNA pestaña **Accounting** (`sec` "accounting")
  cuya entrada son dos cajas grandes de vidrio (`renderAccounting`: por
  cerrar con monto + chips "N listas" / "N sin ficha"; cerradas con monto y
  "N este mes"); click → la vista, que lleva "← Accounting" arriba
  (`volverAccounting()`). Por dentro siguen siendo las secciones "conta" y
  "cerradas" (todos los `setSec("conta")` de Por coordinar/Entregas siguen
  sirviendo); la pestaña se marca activa en las tres. La clasificación del
  cierre vive UNA vez a nivel del componente (`clasificarConta`,
  `despachoDeConta`, `esSupervisorConta`, `esMiaConta`) y la usan la entrada
  y el tablero, así los números cuadran. Ana ve Accounting (antes "conta").
  **CERRADAS rediseñada (28-sep-2026)**: mismo patrón que Por cerrar — tira
  resumen (cerradas · monto · proyectos · con factura · paquete completo ·
  rezagadas), filtros mes de CIERRE / proyecto / "Cerró: X" (`cerrQuien`) /
  buscador / Expandir-Compactar / Limpiar, grupos compactables por proyecto
  (`cerrAbiertos`, localStorage `gt-cerr-abiertos`; lo más reciente arriba) y
  tarjeta-fila con chip del tipo (VERDE con factura · AZUL paquete completo ·
  GRIS rezagada), quién cerró y cuándo, y botones Factura · Paquete · PDF ·
  Ver solicitud · Reabrir (admin/Ana) · 🗑 (solo Gerson). Se retiró el banner
  verde. La lógica no cambió.
  **PROVEEDORES rediseñada (28-sep-2026)**: tira resumen (proveedores · con
  datos completos · datos incompletos · con constancia — los dos últimos
  filtran), barra con pills Todos / Datos incompletos / Con constancia
  (`provFiltro`), buscador `provQ`, "+ Agregar proveedor"; lista de filas de
  vidrio AGRUPADA POR LETRA (A, B, C…, acentos normalizados) con 4 columnas:
  nombre + RTN + chips (Datos incompletos ámbar / Constancia verde) ·
  contacto · primera cuenta bancaria (+N más) · **cuánto se le ha pagado y
  cuántas compras** (de cp-purchases por nombre). Click = editar (mismos
  permisos `canManageProviders`). Se retiró el banner azul. "Datos
  incompletos" = sin teléfono O sin cuenta (misma regla que el badge viejo). **TOP 20 (9-dic-2026, Gerson)**: pill "Top 20 · N listos" = los 20 proveedores a los que más se les ha pagado (por nombre, en el módulo), en orden de ranking (#1…) con chips "Falta constancia" (rojo) / "Datos incompletos" / "Listo" (datos completos + constancia de pagos a cuenta) — para que Heydee complete primero esos. **SIN CONSTANCIA = RETENCIÓN 1 % (9-dic-2026, Gerson)**: quien maneja proveedores (`canManageProviders`: Jorge, Ana, Heydee, admin, costos) marca con un botón en la fila (o la casilla en la ficha) que el proveedor NO tiene constancia de pagos a cuenta → campos aditivos `sinConstancia`, `sinConstanciaPor`, `sinConstanciaAt` en cp-providers (`marcarSinConstancia`: getCloud → map → set → verify). Chip "No tiene constancia · retener 1 %", pill "No tienen constancia (N)", cuenta como resuelto en el Top 20, y `AvisoRetencion1` sale en Registrar pago y Registrar abono (1 % del monto y lo que queda a transferir) y en la revisión del borrador de Christian. Solo AVISA: no cambia el monto guardado.
  **PROYECTOS rediseñado (18-sep-2026)** — Gerson: "qué horrible se ven, quiero
  que se vean como en GeoCost". `renderProjects` usa las mismas piezas que
  `renderProyectosGrid` de GeoCostModule: tarjetas `.gt-vidrio gt-vidrio-hover`
  clickeables (abren las solicitudes de ese proyecto), nombre en `var(--display)`,
  código en mono, barra de avance carbón (pagado) + naranja (por pagar), y dos
  columnas Por pagar / Pagado. Se retiraron los StatCards de colores sueltos
  (→ tira resumen en vidrio) y el chip "NUEVO" (lo traía casi todo proyecto:
  puro ruido). Chips que quedan: "N vencidas" (rojo) y "Sin código" (gris).
  **De grilla a LISTA + buscador (23-sep-2026)** — Gerson: "no me gusta como se
  ven en ventanitas como kanban, muy desordenadas — cajitas largas de vidrio,
  un buscador porque cada vez son más". La grilla de tarjetas cuadradas
  (`repeat(auto-fill, minmax(300px,1fr))`) se volvió un mosaico sin orden de
  lectura pasados los 20+ proyectos: cada fila del grid traía una cantidad
  distinta de tarjetas y el ojo saltaba sin patrón. Ahora `fila()` (antes
  `tarjeta()`) es una fila `.gt-vidrio` LARGA por proyecto — la misma info de
  siempre (nombre, código, chips, barra de avance, por pagar/pagado, archivo de
  Costos, editar/borrar) acomodada en horizontal en vez de apilada en un
  cuadrado — en una sola columna (`gridTemplateColumns: minmax(0,1fr)`), así se
  lee de arriba a abajo como una lista. Buscador `proyQ` arriba (nombre, código
  o proyecto — mismo patrón que `provQ` de Proveedores) con botón Limpiar. El
  botón "+ Nuevo proyecto" se movió de la cajita punteada al final a la barra
  del buscador. La lógica no cambió.
  **Fix — partida de MOVILIZACIÓN en las solicitudes (18-sep-2026)**: Gerson
  pagó una movilización de Villa San Miguel POR SOLICITUDES (no por el flujo de
  GeoCost) y el Select no le ofrecía la partida "Generales · Movilización".
  `partidasParaModulo` de `geocost-calc.js` ahora incluye las de módulo
  `movilizacion` cuando se piden las de `compras` o `maquinas`: una movilización
  se puede pagar por los dos caminos y las dos bajan de la MISMA partida (no hay
  doble conteo — cada movimiento se cuenta una sola vez).
  **Flujo de cierre contable (19-ago-2026, pedido de Gerson)**: el form de
  solicitud lleva `cierreResponsable` (quién cierra con conta) y
  `detalleMateriales` (qué se compra, según cotización — opcional).
  **Campo único (20-ago-2026)**: el form tenía "Descripción de la compra" Y
  "Detalle de materiales" — lo mismo tipeado dos veces. Ahora hay UN solo
  textarea ("Qué se está comprando, tal cual la cotización") que escribe en
  `description`, que es lo que leen la tabla, las cards, la ficha de entrega,
  los despachos y los reportes. `detalleMateriales` sobrevive solo en las
  solicitudes viejas, y el paquete/reportes/modal lo muestran únicamente si
  DIFIERE de `description` (si no, saldría duplicado). El kanban
  "Por coordinar" de Ana quedó LIMPIO: solo lo accionable (pagadas sin camino);
  al elegir salida la compra se va a su pestaña. Pestañas nuevas (Ana las ve):
  **🏪 Entregas de proveedor** (deliveryStatus entrega_proveedor, por proyecto:
  descargar ficha en blanco → el ingeniero la firma → Ana la sube →
  ficha_adjunta) y **🧾 Por cerrar contable** (todo lo pagado con camino
  decidido y sin `conta`; filtro por MES de pago, default mes actual — el
  backlog histórico no se viene encima). Badges de responsabilidad: "SIN FICHA
  de Logística" (despacho entregado sin ficha — presión a logística),
  "Falta ficha del proveedor", "Con Logística", "Ficha lista". Cierre = subir
  el paquete digitalizado que devuelve conta (`p.conta = {fileId, cerradoPor,
  cerradoAt}`, ortogonal a deliveryStatus — no toca Resumen/Recepción);
  `imprimirPaqueteConta` genera portada + checklist + docs embebidos (imágenes
  a página; PDFs se listan). `uploadPaqueteConta`/`reabrirCierreConta` con el
  patrón atómico de uploadFichaFromCard. Futuro: módulo GeoAccounting para
  que conta vea estas compras (aún NO se hace).
  **Código de solicitud (19-ago-2026)**: `codigo` correlativo por tipo y año —
  `MAT-2026-0001` en GeoShopping vs `MAQ-2026-0001` en GeoMachinery, para que
  conta distinga el módulo de origen. Numeración GLOBAL del año (no por
  proyecto: dos proyectos pueden compartir prefijo, ej. RETENCIÓN-AUREA y
  RETENCIÓN-CC EL CAMINO); el proyecto se muestra siempre al lado.
  `siguienteCodigo(lista)` lo asigna al crear (borrador o aprobada);
  `asignarCodigosFaltantes` (botón solo-admin en Solicitudes) numera las
  viejas por createdAt con getCloud + verify. Sale en la tabla, en las cards
  y en el paquete de cierre.
  **Proveedor nuevo desde la solicitud (20-ago-2026)**: si el nombre tipeado
  en el form no está en cp-providers, aparece el aviso "🆕 Proveedor nuevo" +
  checkbox "Guardar su ficha completa" que expande teléfono/contacto/correo/
  nota (los bancarios y RTN ya estaban en el form). `registrarProveedorSiNuevo`
  corre al guardar la solicitud (borrador o aprobada): crea el proveedor con
  ficha completa (autoImported:false) o, si ya existe, solo RELLENA huecos
  (nunca pisa datos cargados a mano). cp-providers es compartida: queda
  disponible en ambos módulos al instante. Best effort: si falla, la
  solicitud igual se guarda y el auto-import del load lo recupera.
  **Constancia de pagos a cuenta (19-ago-2026)**: `provider.constanciaFile`
  — se sube UNA vez en la ficha del proveedor (`subirConstanciaProveedor`,
  disponible en el form de proveedores de AMBOS módulos: cp-providers es
  compartida, así que subirla en uno sirve para los dos) y
  el paquete de cierre la adjunta sola en todas sus compras (conta la exige
  en cada paquete; antes Ana y Fernando la buscaban a mano).
  **Paquete de cierre = PDF REAL (19-ago-2026)**: `imprimirPaqueteConta` ya no
  genera HTML imprimible sino un PDF descargable con jsPDF + merge de pdf-lib:
  portada con logo/branding + datos + checklist de conta (ficha si aplica,
  comprobante, cotización, constancia de pagos a cuenta, factura) y a
  continuación TODOS los anexos (PDFs mergeados de verdad, imágenes a página).
  Nombre: `PAQUETE-<codigo>.pdf`.
  **ORDEN y anti-duplicado (20-ago-2026)**: los anexos se ensamblan TODOS con
  pdf-lib (antes las imágenes iban primero con jsPDF `addImage` estiradas a la
  fuerza — salían "pandas" — y los PDFs después, así que el orden se perdía).
  Orden: portada → **FACTURA escaneada** → ficha de recibido → comprobante y
  cotización → constancia. Las imágenes van en hoja horizontal o vertical
  según su forma, escaladas proporcionalmente, y se normalizan a PNG con un
  canvas (pdf-lib NO acepta webp/gif: el comprobante de prueba era `image/webp`
  y se habría perdido). **Duplicado**: la ficha que sube Logística suele ser el
  PDF completo de la Ficha de Entrega, que YA lleva cotización y comprobante
  adentro; si ese PDF trae 3+ páginas (`fichaTraeAnexos`) esos dos no se
  vuelven a adjuntar.
  **Cierre por FACTURA (19-ago-2026)**: `uploadPaqueteConta(purchase, file, tipo)`
  — tipo "factura" (el camino corto: conta escanea solo la factura que trajo el
  proveedor) o "paquete" (todo digitalizado). Cualquiera CIERRA la compra:
  `conta.facturaFile` o `conta.fileId`.
  **Cierre de REZAGADAS (20-ago-2026, solo Gerson)**: las compras anteriores a
  este flujo ya cerraron con conta en la vida real pero quedaron varadas en
  cualquier fase. `aplicarCierreRezagadas(lista, responsable, nota)` las manda
  a Cerradas SIN pedir archivo: `conta = {legacy:true, tipo:"rezagada",
  cerradoPor, cerradoAt, nota}` + audit con quién lo hizo, y cierra también sus
  despachos abiertos en `lg-despachos` (si no quedan trabados pidiendo una
  ficha que nunca va a llegar). El modal (`rez` / `modalRezagadas`) pide el
  RESPONSABLE — selector con los labels de USERS + "Otro (escribir)" — en dos
  modos: **una** (✅ en la card, junto al 🗑) o **lote** (botón en la barra de
  "Por cerrar contable", con fecha de corte: cierra todo lo pagado hasta esa
  fecha). Helper `yaCerradaConta(z)` = fileId || facturaFile || legacy — TODAS
  las clasificaciones lo usan, así una cerrada desaparece de Por coordinar,
  Entregas de proveedor y Por cerrar a la vez.
  **Borrado total de una solicitud (20-ago-2026)**: `borrarSolicitudCompleta`
  + `puedeBorrarSolicitud` (= `userName === "Lic. Gerson Trochez"`, pedido
  explícito: "solo a mi porfa"). Papelera 🗑 en las cards de Por coordinar,
  Por cerrar contable y en la tabla de Cerradas. Doble confirm (el segundo
  solo si ya tiene documentos), y limpia TODO el rastro: la solicitud
  (getCloud + verify), los despachos de `lg-despachos` con ese
  `sourcePurchaseId` y los `cp-file-*` adjuntos (cotización, comprobante,
  ficha, factura/paquete de conta) con `store.remove(quiet)`. Es para pruebas
  y solicitudes creadas por error que ya avanzaron en el flujo.
  **Pestaña ✅ Cerradas (19-ago-2026)**: `renderCerradas` — archivo con filtros
  por MES de cierre, PROYECTO y búsqueda libre; tabla con código, fecha, monto,
  quién cerró, y botones para ver la factura/paquete, re-descargar el PDF y
  reabrir (admin/Ana). Se sacó de "Por cerrar" para que ese tablero quede solo
  con lo pendiente.
  **SUPPLY CHAIN v3 (18-sep-2026)** — Gerson: "qué desorden, no dan ganas de
  ver eso". Se retiró toda la presentación de la v2 (ventanitas por proyecto,
  ranking "a quién apurar", tabla y los filtros de rango libre / proyecto /
  responsable / orden por atraso). Ahora es lo que él pidió: **las compras YA
  PAGADAS agrupadas por DÍA DE PAGO** (lo más reciente arriba), en tarjetas
  `.gt-vidrio` como Prioridades, cada una con su proyecto, proveedor, monto y
  **en qué etapa del proceso va** (chip de color + punto de semáforo por días
  parados + de quién depende). Filtros: **semana de LUNES A DOMINGO** (default)
  · Semana pasada · Este mes · Todo, chips por etapa, "ver cerradas" y
  buscador. Click en una tarjeta abre esa solicitud. `etapaDe()` quedó
  INTACTA (la clasificación auditada en ago-2026); los estados se redujeron a
  `scModo`/`scEtapas`/`scQ`. Se retiró la tira resumen
  (23-sep-2026, Gerson: "no necesito ese cuadrito") — quedan solo los filtros
  y la lista agrupada por día. **24-sep-2026**: Supply Chain muestra SOLO lo
  que sigue EN CAMINO — se excluyen `por_cerrar` y `cerrada` (`FUERA_SC`;
  Gerson: "si ya pasó a por cerrar con conta significa que ya se entregó, eso
  lo reviso yo allá"; se retiró el check "ver cerradas"). Quedan por
  coordinar, en logística y con el proveedor (`falta_ficha` también se sacó el
  mismo día: con el candado de GeoLogistics esa etapa solo la llenan 98
  despachos VIEJOS —jun-ago— entregados sin ficha, y Gerson los revisa uno a
  uno en Por cerrar contable con el botón rojo **"Sin ficha de Logística
  (N)"** (`contaSoloSinFicha`: muestra SOLO esas, de TODOS los meses — con el
  default del mes actual quedaban escondidas). El filtro de etapa
  es MULTI-selección (`scEtapas` array, [] = todas): "ver las que están en
  logística y por coordinar al mismo tiempo". El texto de abajo describe la v2,
  que ya no existe — se conserva solo por el detalle de la lógica de etapas.
  **SUPPLY CHAIN — presentación v2 (3-sep, RETIRADA el 18-sep)**: sin título, filtro compacto
  en una fila (se quitaron el select de proyecto y el input de
  responsable), tira resumen (dinero en cadena + etapas como CHIPS
  clickeables del semáforo), **VENTANITAS `.gt-vidrio` por proyecto**
  (click = toggle `scProy`; barrita segmentada por etapa con `ETAPAS[].bar`;
  se calculan sobre `base0` = todos los filtros MENOS proyecto y etapa, para
  que al elegir una no desaparezcan las demás; `base` = base0 + proyecto),
  tira "A quién apurar" solo si hay atrasos (click = filtra responsable, el
  chip "Responsable: X ×" lo quita), tabla en vidrio con título dinámico.
  ETAPAS recoloreadas al semáforo (gris esperando pago · naranja por
  coordinar · azul logística/proveedor · amarillo falta ficha/por cerrar ·
  verde cerrada) sin emojis; `sem()` gris/amarillo/naranja como PUNTO de
  color + texto carbón (compartía los pares color/bg de la etapa vecina). La
  lógica de clasificación de abajo NO cambió. Revisión adversarial (7-sep,
  18 agentes) aplicada: chip "Proyecto: X ×" en el filtro (scProy quedaba
  pegado a un proyecto que ya no estaba en base0 tras cambiar de mes y solo
  salías con Limpiar); las demás ventanitas NO se atenúan si la activa ya no
  existe; con un chip de etapa activo la ventanita muestra "N de M" y atenúa
  los otros segmentos de su barrita; el monto grande de la ventanita es SIN
  cerradas (igual que la tira; lo cerrado va al tooltip); foco visible con
  teclado (`.gt-vidrio[role=button]:focus-visible` en GT_CSS, sin
  outline:none inline) y `aria-pressed` en ventanitas/chips; leyenda del
  semáforo de días en el header de la tabla; filtro en 3 grupos con
  borde izquierdo (los `sep` sueltos quedaban huérfanos al envolver);
  pills activas con ORANGE_DARK (el naranja puro con texto blanco daba
  2.97:1 — aplicado también a Dashboard y Solicitudes); token
  `--naranja-texto-chico` #A94E16 para naranja en texto ≤12px; ventanitas
  inactivas a .88 + barrita desaturada (al .55 el texto no se leía);
  `bar` de por_cerrar #8A5A00 (era casi igual a falta_ficha) y gap 1px
  entre segmentos; anillo del vidrio más marcado (sobre #F9F9F8 el borde
  desaparecía); thead visible + scroll con paddingBottom.
  **SUPPLY CHAIN (24-ago-2026, reemplaza "Resumen")**: `renderSupplyChain` —
  para ver en 5 s dónde está parada cada compra, desde cuándo y de quién es la
  pelota. `ETAPAS`/`ETAPA` a nivel de módulo; `etapaDe(x)` clasifica en UNA
  etapa por orden de prioridad: esperando_pago (status validado) → cerrada
  (yaCerradaConta) → por_cerrar (ficha_adjunta/cerrado) → falta_ficha (despacho
  entregado/cerrado) → en_logistica (despacho vivo, NO cancelado) →
  con_proveedor (entrega_proveedor) → por_coordinar. El reloj de cada etapa
  corre desde su hito (`desde`) y el semáforo es ≤3d verde / 4-7 ámbar / +7
  rojo. Filtros de tiempo sobre la FECHA DE PAGO: todo / mes / semana (7 días
  desde la fecha elegida) / rango; más proyecto, responsable, texto y etapa
  (click en la tarjeta). OJO: las tarjetas y el ranking se calculan sobre
  `base` (todos los filtros MENOS etapa) para poder saltar entre etapas; la
  tabla usa `filas` (base + etapa). Índice `despPorCompra`: ignora CANCELADOS
  (esa compra volvió a Compras) y gana el despacho MÁS RECIENTE. Ranking "a
  quién apurar" = suma de días de las paradas >3d por responsable CANÓNICO
  (`quien` agrupa, `detalle` muestra el motorista — antes "Logística" se
  fragmentaba en 3 etiquetas y el ranking mentía). Auditado con data real: las
  321 compras quedan clasificadas, ninguna invisible.
  **Revisión adversarial aplicada (24-ago-2026)**: eje de tiempo `fEje` cae a
  validatedAt/createdAt (había compras pagadas viejas sin paidAt que quedaban
  invisibles con el filtro de mes Y sin contar como atrasadas); esperando_pago
  ya NO se cuela en los filtros de fecha (antes contaminaba el dinero total con
  todo lo no pagado de la historia); `diasDesde` compara SOLO fechas (paidAt es
  medianoche UTC: de las 18:00 en adelante contaba un día de más y cruzaba el
  semáforo); `scMes` default con partes LOCALES y el mes elegido siempre en el
  select; deliveryStatus "recibido" sin despacho → falta_ficha (el material ya
  está en obra, el pendiente es de Logística); MAQUINAS se atribuye a Fernando
  igual que en el kanban; el orden por atraso deja las cerradas al final;
  destildar "ver cerradas" limpia el filtro de esa etapa.
  **Barra de filtros de Solicitudes rediseñada (24-ago-2026)**: botones en vez
  de menús. `filter = {ver, project, provider, mes}` — `ver` es
  "pendientes" (DEFAULT, la cola de pago de Carolina) | "pagadas" | "todas";
  el rango Desde/Hasta se reemplazó por un selector de MES que aplica sobre la
  fecha que corresponde (`fechaFiltro`: pago si ya se pagó, carga si no). Los
  botones de ORDEN son contextuales: viendo pendientes salen solicitud_asc
  ("la que más espera", default) / solicitud_desc; viendo pagadas, pago_desc /
  pago_asc; en "ambas" se suma "pendientes primero" (estado). `setVer` reajusta
  el orden solo si el activo no aplica a la vista nueva — si no, quedaba un
  orden sin botón activo. Antes: `listOrden` con select y default por rol.
  **Orden de Solicitudes por FECHA DE PAGO (24-ago-2026)**: `listOrden`
  (pago_desc | pago_asc | estado) con selector en la barra; las sin pagar van
  al final. OJO: para `tesoreria` el default es "estado" — Solicitudes ES la
  pantalla de Carolina y su cola de pago quedaba al fondo de 321 filas.
  **Reporte ejecutivo de MATERIALES (19-ago-2026)**: `exportComprasEjecutivoPDF(mes)`
  en la pestaña Costos (botón + input month) — clon del "Costo de Mano de Obra"
  de GeoTeam: portada con KPIs + dona SVG por proyecto + gasto/mezcla por
  empresa (las empresas sin gasto NO se pintan), y detalle por proyecto con
  CADA compra y su `detalleMateriales`. Mes por `paidAt`; las fechas se
  formatean con `timeZone:"UTC"` porque paidAt se guarda como medianoche UTC
  (sin eso mostraba el día anterior en Honduras).
- **GeoMachinery = `PurchasesModule` con `modo="maquinas"` (28-sep-2026, pedido
  de Gerson: "aplicale la misma estética y funcionamiento que GeoShopping,
  exactamente igual")**. `MachinesModule.jsx` se RETIRÓ (queda en el historial
  de git); App.jsx monta `<PurchasesModule modo="maquinas" />`. Todo lo de
  GeoShopping (vidrio, Prioridades, Cuentas por pagar, Calendario, Supply
  Chain, Por coordinar, Entregas, Accounting, Proveedores, ítems del
  presupuesto, fecha requerida, servicios…) es el MISMO código para los dos:
  lo que se mejore en uno le llega al otro. Lo que cambia vive en
  **`CFG_MODULO`** (a nivel de módulo en PurchasesModule): `key`
  mq-purchases, `otraKey` cp-purchases (para el disponible de GeoCost),
  `priKey` **mq-prioridades**, `cxpKey` **mq-cxp** (colas SEPARADAS por
  módulo — decisión de Gerson), `prefijo` MAQ (`siguienteCodigo(lista, año,
  prefijo)` y "Asignar códigos faltantes"), despachos `source: "maquinas"` /
  `tipo: "repuesto_maquinas"`, `moduloPartida` "maquinas" (Select de partida,
  `LineasPresupuesto modulo=` y `CorreccionFormImpl`), coordinador Fernando.
  Roles en modo máquinas: `isCoordinadorMaquinas` (Fernando) crea/edita,
  entrega, maneja proveedores y máquinas; `isAsistenteCompras` pasa a
  significar "quien COORDINA en este módulo" (Ana en GeoShopping, Fernando en
  GeoMachinery) → la bandeja, el aviso "!" de pago nuevo (solo él), cerrar
  contable; `isAnaRol` es el rol crudo de Ana (permisos de proveedores/
  logística). El menú reducido de Ana es SOLO en GeoShopping. Arturo
  (compras_ops) es SOLO LECTURA en GeoMachinery (`isCostos` no lo incluye,
  `isVisorCompras` sí). Fernando arranca en Solicitudes, ve Dashboard/Supply
  Chain/Prioridades (solo mira) y NO ve Costos. Pestañas PROPIAS (solo
  `esMaq`): **Máquinas** (`renderMachines` en vidrio: tarjeta por máquina con
  foto, tipo, diámetro, solicitudes y lo pagado; `MachineFormImpl` a nivel de
  módulo; `canManageMachines` = admin/costos/Fernando/Jorge; mq-machines con
  `mergeById`) y **Costos** (`renderCostosMaq` en vidrio + `datosCostosMes` y
  `exportMaquinasEjecutivoPDF` portados TAL CUAL; `canSeeCostosMaq` =
  admin/gerencia/costos). El Dashboard suma la tarjeta "Gasto por máquina"
  (con CSV) y su botón de reporte PDF usa el de maquinaria. El form trae
  "Máquina vinculada (opcional)" (`machineId`) y el detalle la muestra. En Por
  coordinar el tercer botón es **"Sin logística"** (su "Cerrar sin logística"
  de siempre: `closed_no_logistics`, NO marca servicio). Header con la llave
  inglesa. Las preferencias de pantalla en localStorage llevan sufijo `-mq`
  (`gt-coord-abiertos-mq`, `gt-coord-visto-mq-<user>`…) para no mezclarse.
  GeoCost ahora deja "Dividir en ítems" también en repuestos (mq-purchases).
  **MÁQUINAS COMO LA FLOTA + HORÓMETRO + MANTENIMIENTOS (3-dic-2026, Gerson: "a Fernando algo como la flota, igualito, con el mismo movimiento; los operadores le reportan todos los días el horómetro y así ve cuándo le toca el mantenimiento; un 'Mi máquina' como 'Mi carro' y una tablita de mantenimientos")**: `src/maquinaria.jsx` + `src/maquinaria-calc.js` (puro, `tests/maquinaria-calc.test.mjs`). El carnet con curvas y el VUELO de la Flota se mudaron a **`src/carnet-vuelo.jsx`** (`CURVAS_FRANJA`, `VueloCarnet`, `VUELO_CSS`, `prefiereQuieto`) y lo usan GeoLogistics y GeoMachinery. PurchasesModule (solo `esMaq`) llama `useMaquinaria(esMaq, setMachines)` (lecturas, mantenimientos, `fichaId`/`fichaTab` compartidos entre pestañas) y tiene 3 pestañas: **Máquinas** (`MaquinasVista`: tiles, filtros, carnets de vidrio con foto/silueta de perforadora o compresor, horómetro y estado → ficha que vuela: foto cambiable a `cp-file-*` (`foto {fileId}`; las viejas con `foto.dataUrl` también se ven), datos, Editar (`MaqDatosForm`), Eliminar solo admin, KPIs Horómetro · Próximo servicio (barra) · Ritmo h/día · Gasto del año, y pestañas Horómetro · Mantenimientos · Repuestos = las MAQ con `machineId`; reemplaza a `renderMachines`, que quedó sin ruteo) · **Mi máquina** (`MiMaquina`, solo `canManageMachines`: "Horómetro del día", las que faltan hoy arriba en naranja, `LecturaForm` con número grande, fecha hoy/ayer, operador, Bien/Tiene algo + nota y foto opcional) · **Mantenimientos** (`MantenimientosMaq`: programa preventivo por HORAS con barra, "faltan X h · ~N días a este ritmo", e historial). Keys NUEVAS **`mq-horometro`** y **`mq-mantenimientos`** (shapes en la cabecera de maquinaria-calc.js) y campos ADITIVOS en `mq-machines` (horometro, horometroFecha, mantIntervaloHoras —default 250, el "Mtto. prev. 250 hrs" de las compras—, ultimoServicioHoras/Fecha, proxServicioHoras, estado operando|disponible|mantenimiento|reparacion|fuera_servicio, marca, modelo, serie, anio, operador, proyecto, notas). Toda escritura getCloud → cambio sobre lo fresco → set → verify. El horómetro NO puede bajar ni pasar a una lectura posterior (`validarLectura`; aviso si sube más de 24 h/día); un PREVENTIVO guarda el último servicio y el próximo (= horas + intervalo, o el que se escriba). Al 3-dic las 41 máquinas estaban "Sin plan" (falta cargar intervalo y último servicio en Editar).
  **Líneas A MANO + "qué se gestiona" (12-oct-2026, pedido de Gerson)**: en
  GeoMachinery ya NO se eligen ítems de la receta. `esMaqForm` (prefijo MAQ)
  en `PurchaseFormImpl`: (1) pills **Repuestos · Compras varias · Mantenimiento
  · Servicio de proveedor** (`CATEGORIAS_MAQ`, campo aditivo `categoriaMaq`;
  solo "servicio" pone `tipoCompra: "servicio"`, las otras tres son material y
  pasan por Por coordinar como siempre; chip gris en la tabla); (2) UNA
  **Partida del presupuesto** (Select con `opcionesPartidas(pres,"maquinas")`,
  disponible y sobregiro sobre el monto total) que se elige SOLA
  (`unicaPartidaMaq`: la única, o la de módulo máquinas, o la que se llame
  "Costos de operación" — en todos los presupuestos es la misma); (3) la
  cotización **línea por línea**: cantidad · unidad (datalist `UNIDADES` de
  GeoCost) · qué es · monto L con ISV, "+ Agregar línea", suma; el **monto
  total sigue a la suma** mientras nadie lo toque (si se escribe otro total —
  ISV o flete al final — se respeta y la diferencia se reparte proporcional).
  Se guarda como `lineas: [{id, partidaId (la elegida), categoria, nombre,
  unidad, cantidad, monto, manual:true}]` y `description` = un renglón por
  línea ("2 Cubeta × Aceite hidráulico ISO 68") + detalle adicional. Aprobar
  exige ≥1 línea completa (las solicitudes VIEJAS de texto libre se siguen
  pudiendo aprobar sin líneas: su texto queda en "Detalle adicional").
  GeoCost: `movimientosCompras` pone la unidad de las líneas manuales en la
  descripción y emite un movimiento por línea a esa partida (prueba
  `tests/geocost-maq.test.mjs`); en Movimientos NO se ofrece "Editar ítems"
  para ellas (lo pisaría con los de la receta). Corregir compra pagada en
  GeoMachinery = una partida; las líneas manuales se re-apuntan sin perder
  sus nombres. DetailView muestra el nombre escrito + la partida al lado.
  **GeoShopping SIN receta = líneas a mano (3-nov-2026, Gerson: "en las
  solicitudes directas no deja agregar ítem por ítem, lo pone en un solo
  párrafo")**: `lineasLibres = !modoItems` en `PurchaseFormImpl` — las mismas
  líneas de GeoMachinery (cantidad · unidad · qué es · monto, subtotal + ISV
  15 % con su check, el monto total sigue a la suma, lector de PDF llena las
  líneas) también en GeoShopping cuando el proyecto no tiene receta (ej.
  PLAN-TALLER). Se guardan como `lineas [{…, manual:true, partidaId:null}]` y
  `description` un renglón por línea + detalle adicional. Las viejas de texto
  libre siguen aprobándose sin líneas (su texto cae en "Detalle adicional").
  En el celular cada línea va en 2 renglones (`gridTemplateAreas`).
  **Precio unitario (3-nov-2026, Gerson)**: cada línea a mano (GeoShopping
  sin receta y GeoMachinery) se llena con cantidad + **P.U.** y el total de
  la línea se CALCULA (`monto` = cantidad × `pu`, campo aditivo `pu`); ya no
  se escribe el monto. Las líneas viejas sin `pu` lo derivan (`puDe`: monto ÷
  cantidad). El lector de PDF también llena el P.U.
  **Fix de paso**: el form de solicitud (ambos módulos) se salía del modal por
  la derecha con los nombres largos de proyecto — grid `minmax(0,1fr)` y
  selects `width:100%`.
  **LEER LA COTIZACIÓN EN PDF + ISV automático (12-oct-2026, pedido de
  Gerson)**: "hay cotizaciones muy largas y es tedioso escribir una por una;
  que el sistema la lea y él solo valide y corrija". `src/leer-cotizacion.js`
  SIN servicios externos: `leerPdf` usa **pdf.js** (`pdfjs-dist`, carga
  diferida con `safeDynamicImport`, worker por `?url`) para sacar el texto con
  su posición → `filasDeItems` arma filas/celdas → `parsearCotizacion` (PURA,
  `tests/leer-cotizacion.test.mjs`) reconoce: ÍTEMS = toda fila donde
  cantidad × precio = un número a la derecha (total de línea; o subtotal y
  después descuento → neto, caso REASA; o total CON ISV = q×p×1.15, caso
  Larach — ahí el monto queda sin ISV); descripción = lo que está antes de la
  cantidad (sin # de fila, moneda ni "Disponible/Nacional") + hasta 2
  renglones de continuación alineados; unidad = palabra pegada a la cantidad
  (`unidadDe`; "L." es Lempiras, nunca Litro) o pista en la descripción
  ("CK-4/CUB" → Cubeta); coma decimal ("278,26"); subtotal/ISV/total por
  etiqueta ("Monto Bruto", "Sub-Total", "Imp. S / V", "Monto Neto", "Total a
  pagar"…); N° de cotización; RTN; proveedor contra cp-providers (primero por
  RTN, luego por nombre; nunca nuestras empresas). Medido el 12-oct contra 58
  cotizaciones REALES en PDF con texto del sistema: lee bien 52 (las otras son
  estados de cuenta, rentas en dólares y un PDF con texto roto); de 113
  cotizaciones, 42 son FOTOS y 13 PDFs escaneados — esos NO tienen texto y se
  siguen escribiendo a mano (para leerlos haría falta OCR o IA: servicio
  externo, a consultar con Gerson). En GeoMachinery (`esMaqForm`): caja
  "Leer la cotización · Subir PDF y leer" arriba de las líneas (y "Leer la que
  ya está adjunta"); subir la cotización en el FileSlot de abajo también la lee
  si no hay líneas. Llena líneas, N°, proveedor (+ cuenta bancaria y RTN del
  maestro, solo si el campo estaba vacío), adjunta el PDF y pone el total.
  Banner verde "Leí N líneas de X · Suma + ISV = total · la cotización dice …
  ✓ cuadra" o ámbar si no cuadra. **ISV**: campo aditivo `sumarIsv` (default
  true en solicitudes NUEVAS de GeoMachinery; las viejas no lo traen): las
  líneas van SIN ISV y el monto total = suma × 1.15 ("Subtotal · ISV 15 % ·
  Total"), checkbox para desmarcarlo en compras exentas.
  **El lector también en GeoSupply y GeoShopping (12-oct-2026, 2ª pasada)** —
  Gerson: "¿cuando Ana suba la cotización se llenan los campos solos?" y "que
  Finanzas en GeoShopping tenga lo mismo, pero allá sigue la receta del
  pastel: ¿cómo busca en el presupuesto un tubo PVC de 2"?". Piezas PURAS
  nuevas en `leer-cotizacion.js` (con pruebas): `tokensDe`/`parecido`
  (palabras sin acentos ni códigos de producto, medidas normalizadas — 2" →
  2in, 1-1/4" → 1y1/4in, #5/No.5 → n5, 6x2.35m → 6m 2.35m — y si dos textos
  traen medidas de la MISMA clase que no coinciden, casi seguro son otra cosa),
  `emparejar` (mejor pareja primero, uno-a-uno opcional), `ajusteAlTotal`
  (factor de los renglones al total: isv ×1.15 · exenta · proporcional
  —descuento global o mezcla de exentos— · no_cuadra · sin_total),
  `lineasSupplyDesdeLectura`/`lineaSupplyDe` (GeoSupply: contra lo POR
  COTIZAR del proyecto, P.U. CON ISV, varilla en lances) y
  `lineasPresupuestoDesdeLectura` (GeoShopping: contra las partidas
  comprables de la receta; con varias SOLUciones elige la que reconoce más; a
  igualdad gana la partida CON plata —la de $0 es material del cliente—; la
  varilla de una partida en Ton va a "Acero…" con #/largo/lances).
  **PRESENTACIÓN — rollos/cajas (30-oct-2026, caso FANASA)**: "POLIDUCTO DE
  3/4" X 100 YDS" son ROLLOS de 100 yardas; Ana cargó 8 Yarda a L 395 y el
  semáforo dio +5,318 % (era 800 Yarda a L 3.95, −46 %). `presentacionEn`
  reconoce "X 100 YDS / X 6 M / x 100 lbs / X 100 PIES" (no "4 X 8 PIES", que
  es medida) → `item.presentacion {n, unidad}`; `cantidadEnUnidad` convierte
  SOLO si lo pedido (o la partida) viene en esa unidad: `lineaSupplyDe` y
  `lineasPresupuestoDesdeLectura` multiplican la cantidad y el P.U. sale
  dividido; `leido.convertido` se muestra ("= 800 Yarda, cada uno trae 100").
  El "100" ya no se pierde del nombre. UNIDAD_DE suma Yarda y Pie. Red de
  seguridad: un rojo de +200 % o más avisa "¿Viene por rollo, caja o
  paquete?" en el form de Ana y en la aprobación. CTZ-2026-0018 / MAT-2026-0618
  / SUP-2026-0007 se corrigieron en la nube (800 Yarda, monto intacto) y la
  CTZ-2026-0020 (la MISMA cot. 55 reenviada por las "792 pendientes") quedó
  rechazada por duplicada.
  **MEMORIA ("que aprenda")**: `memoriaDeCompras(purchases)` + `recordar`:
  cada línea de cp-purchases guarda ahora `cot` (ADITIVO: cómo lo escribió el
  proveedor; lo escriben `lineasParaGuardar` y `borradorDesdeCotizacion`), y
  también cuentan los `sustituto.nombre` viejos. Se recuerda por NOMBRE de
  partida, así sirve entre proyectos con la misma receta. Si el recuerdo era
  sustituto, la línea nace ya como "Es otro material" (ICMOVA: GRAVIN 3/8 →
  Concreto premezclado, sustituto Gravín 3/8). **GeoSupply**
  (`CotizacionFormImpl`): caja "Leer la cotización" arriba (sube el PDF a
  `cp-file-*` y lo lee; el "Adjuntar PDF" de abajo también lee si no hay
  ítems; "Leer la que ya está adjunta" baja el archivo con `bajarArchivo`):
  marca los ítems, pone cantidad (parcial si es menos), P.U. con ISV, total,
  N° y proveedor (solo si estaban vacíos). Debajo de cada ítem "En la
  cotización: …"; los renglones que no son de lo pedido salen en el aviso con
  un select "Es… (elegí de lo pedido)" (`asignar`), y el mensaje rojo de abajo
  explica que no cuadra por esos renglones (no por el ISV). **GeoShopping**
  (`PurchaseFormImpl`, NO en GeoMachinery): `cajaLeer`/`avisoLectura` son JSX
  compartidos por los 3 casos; con receta llena los ítems de
  `LineasPresupuesto` (cada uno con `leido` = lo que decía el PDF — se
  muestra, no se guarda) y el MONTO = total de la cotización; los sin ítem
  quedan en AMARILLO "No lo encontré en el presupuesto — elegí de qué ítem
  sale o quitalo" (categoría/solución libres, siguen a las pills;
  `errorLineas` no deja guardar hasta resolverlos) y con "Es otro material"
  pre-llenado con el texto de la cotización. El aviso se actualiza en vivo
  (verde cuando todos tienen ítem) y con varias soluciones trae un select
  para mover TODO a otra (`cambiarSolucionLineas`). Sin receta llena "Qué se
  está comprando" un renglón por ítem. **Medido el 12-oct** contra las 20
  compras reales que ya tenían ítems de receta + PDF (memoria SIN la propia
  compra): 16 renglones al ítem correcto, **0 equivocados**, 7 sin ítem (2 no
  están en la receta —tubo 1-1/4" y 1/2"—, 3 Admix de Lazarus que se aprenden
  en cuanto Finanzas los confirme una vez, 2 ruido del PDF). Además: el N°
  de cotización exige un dígito y la misma línea ("COTIZACION\nFecha" daba
  "Fecha"; "No.: S61334" de Construsmart ahora sí sale), y las palabras de
  giro ("ferretería", "distribuidora"…) ya no identifican proveedor solas.
  Verificado el 28-sep montando el módulo con cada rol (admin, Fernando,
  Carolina) sobre la data real, todas las pestañas sin errores, y GeoShopping
  igual que antes.
- `HRModule.jsx` (GeoTeam) — Empleados (fotos), Contratos (tabla por urgencia),
  Planilla, Asistencia (cuadrillas → grid 1/0/INC/DT/DT2/TF + override 1*),
  Horas Extras, Costos MO, Dashboard, KPI's, Llegadas tardías. Bonificaciones
  oculto (código intacto).
  **REDISEÑO GeoCore (15-oct-2026, pedido de Gerson: "todo feo, desordenado,
  muchos colores, mucho texto")** — primera pasada: encabezado, Dashboard,
  KPI's y Empleados (el resto de pestañas viene una por una, empezando por
  Contratos). GT_CSS se monta en TODO GeoTeam; encabezado igual al de
  GeoInventory (← · logo · GeoTeam · pista Subterra/Geotecnica · usuario ·
  Cerrar sesión), pestañas SIN emojis, se retiraron el hero con la ilustración
  `TeamSVG`, el título repetido de la pestaña y el badge "N activos". Helpers
  del componente: `tituloCaja`, `cifra`, `pista` (control segmentado de
  spans, sirve a solo-lectura), `PAL_MES`. **Dashboard** (v2 del mismo día — Gerson:
  "la primera mejor masa salarial en ruedita por departamento, cambiando entre
  meses; todas del mismo tamaño") = 3 cajas de vidrio IGUALES que llenan el
  alto, con la pista de los últimos 6 meses arriba (`dashMeses[0]` = mes a la
  vista): Masa salarial (dona por departamento del ROSTER de ese mes: salario
  + bonificación de quien estuvo en la empresa —entró antes de fin de mes y no
  había salido antes del 1—; con hideSalary cuenta personas) · Por proyecto
  (total de mano de obra del mes arriba + barras, de `statsDeMes`) · Hoy (dona
  GeoClock + "Pendientes" clickeables a su pestaña). **KPI's** = 5 cajitas (Colaboradores,
  Masa salarial —Antigüedad con hideSalary—, Ausentismo, Tardanzas, Rotación) +
  "Masa salarial del año" y "El equipo". Gráficos SVG recoloreados a
  carbón/naranja/gris (planilla real naranja, proyección gris) y las
  iniciales de los avatares sin arcoíris. **Empleados** = CARNETS de vidrio
  (`CarnetFrente` a nivel de módulo: franja carbón con curvas de nivel,
  empresa, tipo de contrato, foto, nombre, cargo, código y depto/fin de
  contrato); filtros: buscador, depto y pista Todos/Permanentes/Temporales/
  Honorarios. Click → `CarnetVolteo` (portal a body, FLIP desde el rect del
  carnet tocado + rotateY 180°, Esc/fondo cierran con la animación inversa,
  respeta reduced-motion): el DORSO trae toda la ficha (trabajo, identidad,
  contacto, salario si !hideSalary, equipo de GeoInventory) con "Editar
  ficha" (abre el modal `ee` de siempre) y "Eliminar" (mismos permisos que
  la ✕ vieja). ⚠ Dashboard, KPI's y Empleados quedan FUERA del `<fieldset
  disabled>` de solo-lectura (`SIN_CANDADO`): no tienen controles que
  escriban (se ocultan por rol) y así gerencia/costos pueden buscar.
  **Animaciones (15-oct-2026, "que carguen, cool pero smooth y lento")**:
  `grafAnim` (0→1 dos frames después de entrar a Dashboard/KPI's o cambiar de
  empresa; el useEffect va ANTES del return de "Cargando") alimenta
  `GTDonut progreso` (las tajadas se dibujan en barrido con transición de
  stroke-dasharray + rotate, y al cambiar de mes se reacomodan suave),
  `GTMonthBars progreso` (crecen desde abajo escalonadas), los anchos de las
  barras y `CuentaArriba` (cifras que cuentan hasta su valor en ~1.4 s;
  respeta reduced-motion; ~2.4 s). `ANIM_GRAF` = 2200ms cubic-bezier(.22,1,.36,1). ⚠ El stroke-dasharray de la dona va en `style` (como ATRIBUTO SVG Chrome no lo transiciona y la dona salía de golpe).
  **CONTRATOS (rediseño 15-oct-2026, "cajitas largas por empleado que se
  puedan compactar o desglosar, sin tanto texto")**: `ContractsView` (sigue
  siendo función, no componente) = 4 contadores de vidrio que FILTRAN
  (`ctFiltro`: vencidos · vencen en 30 días · vigentes · sin contrato),
  barra con buscador (nombre/DNI/código), Expandir/Compactar todo, "Generar
  faltantes (N)" y "+ Nuevo contrato"; y UNA FILA DE VIDRIO por colaborador
  ordenada por urgencia (vencidos primero): foto (iniciales en gris suave,
  `EmpAvatar suave`), nombre, cargo, tipo ("Por obra"/Permanente/Honorarios),
  "N días con contrato" (`cumulativeDaysOf`, toda la cadena de renovaciones),
  fecha de fin y chip de estado. ⚠ SOLO 3 COLORES y nada de negro (Gerson,
  2ª pasada del 15-oct): rojo = vencido, naranja = alerta (≤30 d) y acción
  principal (Renovar, Crear), verde = vigente/indefinido y "Pasa a
  permanencia". Se RETIRÓ todo lo de la regla de 180 días (barra, filtro
  "cerca de 180", "cumplió 180") — Gerson la va a repensar; el 3er contador
  ahora es "Vigentes". Click → se despliega (`ctAbiertos`) con
  inicio/fin/grupo/salario (si !hideSalary)/días con contrato, historial (cada
  contrato con "Editar" → modal `cte`) y Renovar / Pasa a permanencia / Crear
  contrato (mismos modales `ctr`/`perm`/`ctn`). Columnas de ancho FIJO para
  que las filas queden alineadas. El banner del snapshot de mayo se volvió un
  enlace discreto al pie. Contratos entra a `SIN_CANDADO` (los botones que
  escriben se ocultan con isReadOnly).
  El carnet ya no usa backdrop-filter mientras viaja (era el tirón al
  cerrarlo): caras sólidas, fondo oscuro sin blur, will-change, abrir ~0.9 s
  desacelerando y cerrar ~0.8 s ease-in-out.
  **PLANILLA (16-oct-2026, "mi mayor gol": la Lic. Carolina la genera acá,
  ya no en Excel)**: `src/planilla-calc.js` (lógica PURA, probada en
  `tests/planilla-calc.test.mjs`) + `src/planilla-export.js` (PDF con jsPDF
  legal apaisado y Excel con **exceljs**, dependencia nueva cargada bajo
  demanda) + la UI en HRModule (`renderPlanillaLista` / `renderPlanillaEditor`,
  estados `payVista`/`payDraft`/`payAbiertos`/`payNuevo`…). Calca el Excel
  "Para revisión 1Q 10.26" de Carolina (GEO STRUCTURES = Geotecnica):
  **ordinario = mensual/2** en quincena completa (NO diario×días: la 2Q tiene
  16 días; alta/baja a mitad → diario×días con tope mensual/2; el diario se
  multiplica SIN redondear, como =J/30), bonificación = mensual/2, feriado
  trabajado (TF) +2 diarios, domingo (DT) +1 / DT2 +2, NSP −1 diario,
  llegada tarde denegada proporcional, INC y V pagan completo. **Deducciones
  de ley SOLO en la 2Q**: IHSS cuota fija 595.16 (permanentes y temporales),
  RAP = (mensual − 11,903.13) × 1.5 % (Geotecnica permanentes; `emp.sinRap`
  exime), ISR = lo que manda el contador (`emp.isrMensual`, editable en la
  línea y se RECUERDA en la ficha al guardar). **Cooperativa se descuenta
  TODAS las quincenas** (así va en la hoja de Carolina). **Honorarios**:
  quincenales con ISR 12.5 % sobre lo que cobran; `emp.honorariosPago =
  "mensual"` cobra el mes completo en `emp.honorariosQuincena` (default 1Q)
  y no entra en la otra (pill en la línea, se recuerda). **HORAS EXTRAS de la
  quincena ANTERIOR** (quincena vencida: 1Q oct paga HE de 2Q sep) entran
  como ingreso por colaborador (`horasExtrasDe` sobre hr-he con
  `heHoraBase`, que respeta el ajuste de salario base de HE) — con la data
  real de oct-2026 dio L 38,860.41, EXACTO el "HE" del Excel de Carolina.
  **Planilla de HORAS EXTRAS APARTE (20-oct-2026, Gerson: "que la planilla
  de horas extras sea por aparte, no en la misma")**: el neto de salarios
  (`totalesLinea().neto`, `resumenPlanilla().neto`) YA NO incluye HE;
  `heMonto`/`res.he`/`hePersonas`/`hePorMetodo`/`totalGeneral` van aparte y
  el registro guarda `total` (salarios) + `totalHe`. En el editor, dos
  tarjetas arriba "Planilla de salarios" / "Planilla de horas extras"
  (`payParte`); la de HE (`renderHeParte`) lista por colaborador las bandas,
  hora base, horas, monto y método de pago. PDF y Excel salen en archivos
  SEPARADOS (`parte: "salarios" | "he"` en construir/exportar*;
  `Planilla_Horas_Extras_<empresa>_<Q>_<periodo>`). Regla de siempre: la
  planilla de la 2Q paga las HE de la 1Q del mismo mes; la 1Q, las de la 2Q
  del mes anterior. Al 20-oct no existía hoja de HE de la 1Q oct (Gerson ya
  tenía un borrador de 2Q oct guardado SIN HE): cuando la carguen, "↻ Releer
  asistencia" la trae.
  **Nombres (14-nov-2026, observación del Dr. Flores)**: en la portada de la planilla la cifra que decía "Ingresos" ahora dice **"Bonificaciones y extras"** (todo lo que se paga encima del ordinario: bonificaciones, domingos/feriados y bonos). El PDF que sale de la hoja de horas extras se titula **"Reporte de horas extras"** (como "Reporte de asistencia"); "Planilla de horas extras" es solo el que sale de Planilla. El reporte toma el monto de cada persona de `horasExtrasDe` (el mismo cálculo de la planilla), así ambos totales coinciden al centavo.
  **Ajustes de la 1Q nov-2026 (14-nov, con la Lic. Carolina)**: Uriel (Subterra) — su incapacidad de noviembre SIGUE la de octubre (sin día trabajado en medio), así que los 15 días van al 34 % (neto L 1,101.45, como la Lic.); se marcó INC el 31-oct en la hoja de la 2Q oct para que la racha no se corte. José Miguel Rodríguez — descuento por llegadas tarde redondeado a L 1,215 (era 1,214.67) solo en esa línea; la fórmula del sistema (días que vino − días pagados = 2.52 días = 1,210 min de GeoClock) es la correcta, la de la Lic. (7.48 − 5) no. Gerson: bonificación L 10,000/mes desde nov-2026 (autorizó el Dr. Flores). Totales 1Q nov: Geotecnica L 350,848.63 + HE 36,290.10; Subterra L 292,644.00 + HE 37,308.42.
  **ISR DE HONORARIOS (14-nov-2026, Gerson)**: el 12.5 % de los honorarios quincenales va sobre TODO lo que cobran (ordinario + bonificación + domingos y feriados trabajados; antes era solo ordinario + bonif. — Allan 1Q nov: 1,468.75 → 1,566.67). Quien trae la **constancia de pagos a cuenta** lleva `sinIsr` en la ficha (casilla en Editar ficha, solo honorarios) y no se le retiene: Edwin Johan desde la 1Q nov. En el PDF el grupo "Honorarios · pago quincenal" SIEMPRE lleva la columna "ISR 12.5 %" (también en la 1Q, donde el resto no lleva deducciones de ley); el Excel la rotula "ISR (12.5 % quincenales)". La 1Q nov de Geotecnica ya publicada se corrigió en la nube (total L 347,839.95). **Extras que NO pasan solos** (se escriben en la línea cada quincena): préstamo de Marvin Zelaya (C5/8 en 1Q nov, L 1,500), bono foráneo de David Hernández (L 4,000), bono Presa de Ester Cruz (L 3,000) y bono Lanzado Aurea de Josué Adonay (L 1,000, mientras dure el lanzado). Cooperativas corregidas en fichas el 14-nov: Daniel López L 1,362, José Miguel Rodríguez L 1,141.50, Nelson López L 1,294.50.
  **CARNETS PARA IMPRIMIR (25-nov-2026, Gerson: "carnets para representación con el diseño que tenemos pero con el logo oficial: foto, posición, código, código de barras, departamento, DNI, sexo")**: `src/carnet-pdf.js` (`dibujarCarnet` en <canvas> + `descargarCarnets` jsPDF, CR80 vertical 53.98×85.6 mm, una hoja por persona; Code 128 B propio `anchosCode128`, prueba en `tests/carnet.test.mjs`). Banda carbón con las curvas del carnet de la pantalla (`curvasPath`/`curvasCuerpo` exportadas de HRModule), placa blanca con el LOGO OFICIAL de la empresa de la persona (`LOGO_EMPRESA`), foto, nombre, cargo (hasta 2 renglones), Código (`genEmpCode`, exportada) · DNI / Sexo · Departamento y el código de barras del código. En GeoTeam: "Descargar carnet" en el dorso de cada ficha y "Carnets (N)" en Empleados (los ACTIVOS de la lista filtrada, un PDF).
  **INCAPACIDAD (30-oct-2026, Gerson — caso Uriel)**: los primeros 3 días
  SEGUIDOS de una incapacidad los paga la empresa completos; desde el 4º paga
  el IHSS y la empresa solo reconoce el 34 % → deducción `descuentoIncap` =
  días × 66 % × diario (`INC_DIAS_EMPRESA`, `INC_PCT_EMPRESA`; solo salario,
  la bonificación no se toca). La racha cuenta días calendario: un domingo o
  feriado en "1" EN MEDIO de la incapacidad sigue en ella, y la racha viene
  de la quincena anterior (`rachaIncapAlCierre` → `ctx.incPrevias`). Línea:
  `diasIncapIhss`; fila "Incapacidad · N días al 34 %" en el editor, columna
  "Incapacidad (L)" en el Excel y dentro de "NSP/tarde/inc." en el PDF. ⚠
  Costos MO (calcCostoMO) sigue contando INC = día completo.
  **HONORARIOS MENSUALES (30-oct-2026, Gerson)**: Gustavo, Arturo, Mauro,
  Melissa y Oscar Alvarado cobran MENSUAL (`honorariosPago: "mensual"`,
  puesto en sus fichas ese día). Se pagan en la **2Q con el MES completo**
  (`quincenaHonorarioMensual` default "2Q"; antes era 1Q): `entraEnPlanilla`
  mira el mes (quien salió el 11 cobra sus 11 días), HRModule junta la
  asistencia de las dos quincenas (`sumarAsistencias`) y `armarLinea`
  prorratea diario × días si entró/salió a mitad, con tope el mensual. El
  ISR del mensual lo pone Gerson A MANO (el quincenal sigue con 12.5 %
  automático, editable). `gruposPlanilla(lines)`: Permanentes · Temporales ·
  Honorarios quincenal · Honorarios mensual (PDF: una tabla por grupo).
  Excel: los honorarios van en su PROPIA hoja "Honorarios" (como la de la
  Lic. Carolina: DNI, fecha de contratación, honorarios mensuales, del
  período, feriados/domingos, ISR…) armada con la misma `armarHoja`; la hoja
  Planilla cierra con salarios + honorarios = total a pagar y por método.
  Cada línea admite **extras** `[{id, tipo ingreso|deduccion, concepto,
  monto}]` (lo que ella escribía en OTROS INGRESOS/OTRAS DEDUCCIONES con
  nota), `metodoPago` transferencia|cheque|ach (se recuerda en la ficha; el
  cierre suma por método, como su "CK/ACH") y `nota`. Registro en `hr-pays`
  v3: `{id, company, periodo, quincena, estado borrador|publicada, lines,
  heDe, total, count, date, createdBy, updatedAt/By, publicadaAt/Por}`;
  `lineaParaGuardar` sigue llenando so/o1/otros/tDed/neto para lo viejo
  (`totalesLinea` también suma líneas v2). Guardado getCloud → reemplazar por
  id → set → verify; `recordarEnFichas` escribe isrMensual/metodoPago/
  honorariosPago en hr-emps5 solo si cambiaron. Pantalla: lista de planillas
  (filas de vidrio por año, chip Borrador/Publicada, Eliminar solo admin) +
  tarjeta "Siguiente: …" con mes/1Q-2Q; editor = avisos (asistencia leída o
  "sin asistencia: se paga completa", HE de X, llegadas tarde sin decidir →
  pestaña, 1Q/2Q), 6 tiles, buscador + pista por tipo + Expandir todo, UNA
  FILA DE VIDRIO por colaborador (días · ordinario · ingresos · deducciones ·
  neto) que se despliega en Ingresos (bonif editable, feriados, domingos, HE,
  extras +Agregar) · Deducciones (NSP, tarde, ISR editable en 2Q, IHSS, RAP,
  coop editable, extras) · Asistencia/HE/método de pago/nota; barra fija
  abajo: Excel · PDF · Guardar borrador · Publicar. "↻ Releer asistencia"
  regenera conservando extras/ISR/nota/método. `puedePlanilla` = admin y
  tesorería; los demás solo miran (Planilla sigue bajo el fieldset de solo
  lectura). Se RETIRARON PayrollGen, PayDetail, exportCSV/exportPrint y los
  modales pn/pd. PDF: tiles, tabla por tipo (ISR/IHSS/RAP solo en 2Q),
  totales por grupo, cierre por tipo / método / Salarios+HE=Total, firmas y
  hoja de Horas extras por banda; revisado como imagen con la réplica Node.
  **Excel con marca (30-oct-2026, Gerson: "viene toda blanca, fea; logos,
  naranja, bonita")**: logo de la empresa arriba a la izquierda (`logo` →
  `wb.addImage`, reducido a 240 px con `achicarLogo`; `LOGO_EMPRESA` se
  exporta de reporte-estilo), franja naranja bajo la cabecera, tiles
  Colaboradores / Total a pagar (naranja), bandas Colaborador · Ingresos ·
  Deducciones · A pagar sobre el encabezado carbón, títulos de grupo con
  tinte y filo naranja, filas alternadas, neto en naranja clarito, total en
  carbón con el neto naranja; Calibri (Helvetica Neue/Menlo no existen en
  Windows). Toda fórmula guarda su `result` (los visores de celular no
  calculan) + `fullCalcOnLoad`. Misma estética en Horas extras y Resumen.
  **2ª pasada (mismo día)**: ⚠ el neto del Excel era `J+N−W` y "Total
  ingresos" (N) YA incluye el ordinario → lo contaba DOS veces (Daniel
  13,119 en vez de 6,261.95; el PDF y la pantalla estaban bien). La hoja se
  arma ahora con la lista `COLS` (sección, ancho, valor, formato) y las
  fórmulas usan sus letras: neto = Total ingresos − Total deducciones.
  Gerson: "ingresos de un color, deducciones de otro, pastel; a detalle; no
  uses negro" → secciones Colaborador (gris) · Asistencia de la quincena
  (azul: días pagados, no se presentó, llegadas tarde, horas tarde,
  incapacidad, al 34 %, vacaciones, feriados y domingos trabajados) ·
  Ingresos (verde) · Deducciones (rosa) · A pagar (naranja); encabezados y
  total en pastel, SIN carbón de fondo.
  Excel: hoja Planilla (encabezado carbón, formato "L" #,##0.00, subtotales
  y total con SUM, columnas ISR/IHSS/RAP ocultas en 1Q, congelado), Horas
  extras y Resumen. ⚠ Diferencias ficha vs Excel de Carolina detectadas el
  16-oct (NO se tocaron): bonificaciones Ester 10,000 vs 4,000 (+6,000 era
  un bono extraordinario), Josué Manuel 1,977 vs 2,000, Marvin 2,959 vs
  3,000, Nacho 1,019 vs 1,000, Teófilo 1,980 vs 2,000, coop Nelson 1,056 vs
  1,294.50, Mauro salario 0 vs 54,000; honorarios mensuales según ella:
  Arturo, Gustavo, Mauro, Melissa y Oscar.
  **SOLO HORAS EXTRAS (15-dic-2026, Gerson — caso Luis Elías)**: quien se fue con `pagadoEnLiquidacion` no entra en la planilla, pero si se le deben HE de la quincena anterior va una línea `soloHe: true` (`armarLineaSoloHe` en planilla-calc): cuenta SOLO en la planilla de horas extras; `lineasSalario(lines)` la saca de la de salarios (conteo, editor, PDF, Excel) y "Releer asistencia" la conserva con las HE frescas. NO se agrega sola (la liquidación podría ya incluir esas HE): hoy se pone por REST cuando Gerson lo confirma.
  **VOUCHERS / comprobantes de pago (9-nov-2026, Gerson)**: `src/voucher-pdf.js`
  (`descargarVouchers`, jsPDF carta vertical, UNO por colaborador y por hoja,
  estilo único de reportes: logo de la empresa, tarjeta del colaborador, 4
  cifras, Ingresos y Deducciones lado a lado, Horas extras abajo, total en
  DOS cajas de total al pie: SALARIO (transacción 1) y HORAS EXTRAS
  (transacción 2) — Gerson: "se pagan en dos transacciones distintas"; la
  cifra de arriba es "Salario a pagar"; firmas RRHH / Recibí conforme) + `conceptosVoucher` /
  `lineasVoucher` / `sinVoucher` en planilla-calc (`tests/voucher.test.mjs`).
  ⚠ El de **Gerson Trochez NUNCA se genera** (pedido explícito). Vista
  `payVista "vouchers"` (`renderVouchers`): Descargar todos (N) + Voucher por
  persona; botón "Vouchers" en cada planilla de la lista y en el editor (de lo
  GUARDADO). Borrador → confirm y chip BORRADOR en el PDF. **Ana**
  (`soloVouchers`) ve la pestaña Planilla SOLO para esto: la fila abre
  Vouchers, no el editor, y no genera/edita/publica; cambia de empresa con el
  selector de siempre. Las cajas de Registros de Solicitudes (Vacaciones ·
  Permisos · Constancias) son GRANDES con los 4 más recientes.
  **HUB DE RRHH (20-oct-2026, pedido de Gerson: "un hub de RRHH para todos:
  ver su asistencia de GeoClock, pedir vacaciones, permisos, constancias y
  reportar problemas; Ana carga por la gente de campo y yo apruebo; que
  quede en la ficha")**: `src/rrhh-solicitudes.js` (lógica PURA,
  `tests/rrhh-solicitudes.test.mjs`) + `src/rrhh-hub.jsx` (pantallas a
  nivel de módulo) + integración en HRModule. TODOS los roles entran a
  GeoTeam (MODULES en App.jsx, menos la tablet `marcaje`): los que NO son de
  RRHH (`esPortalSolo`: residentes, Fernando, Arturo, visores…) ven SOLO la
  pestaña **Mi RRHH** (`PortalRRHH`): tarjeta con su ficha, cajas de vidrio
  Mi asistencia (`MiAsistencia`: marcajes de GeoClock por quincena —entrada
  primera / salida última / horas con almuerzo / tarde con la decisión de
  RRHH— leídos con getCloud de `gc-marks-*`) · Vacaciones (días tomados este
  año) · Permisos · Constancias · Reportar un problema, y "Mis solicitudes".
  Los de RRHH ven además la pestaña **Solicitudes** (`BandejaRRHH`:
  contadores por tipo que filtran, Por decidir / Decididas / Todas, buscador,
  "+ Nueva solicitud") con los REGISTROS de siempre abajo (Vacaciones ·
  Permisos · Constancias → `renderVacs/renderLvs/renderCons`, que dejaron
  de ser pestañas) y "Mi RRHH" al final. Badge naranja en la pestaña y en
  el Panel (`badges.rrhh`, solo admin/tesorería/Ana) con lo que tienen por
  decidir y no cargaron ellos. **Usuario ↔ ficha** (`vincularEmpleado`):
  `gt-vinculos` {username: empId} > `empId` de la sesión (accesos de
  GeoTeam) > nombre (todas las palabras del label, sin títulos, en UNA
  ficha; el exacto gana); si no se encuentra o es ambiguo, el portal ofrece
  "Elegir mi ficha" (self-service, se guarda en gt-vinculos). Cualquiera
  puede pedir **en nombre de otra persona** (queda `solicitadoPor` +
  `enNombreDe`). Key **`hr-solicitudes`** `[{id, folio RH-AAAA-NNNN, tipo
  vacaciones|permiso|constancia|reporte, empId, empNombre, company, cargo,
  solicitadoPor {username, nombre}, enNombreDe, estado pendiente|en_revision|
  aprobada|resuelta|denegada|cancelada, nota, adjuntos [{fileId…} en
  cp-file-*: foto comprimida o PDF ≤2 MB], historial[], decision {por, at,
  motivo}, resultado, …campos del tipo}]`; se escribe SIEMPRE getCloud → fn
  → set → verify (`sSol`). **Deciden** admin, tesorería y Ana (`puedeDecidir`:
  nunca el que la cargó; la constancia DE TRABAJO lleva salario → solo
  Gerson/Carolina). **Al aprobar**: vacaciones → `hr-vacs` (anexar con
  getCloud) + `syncVacacion` (marca "V"); permiso → un registro por día
  hábil en `hr-lvs` + marca 1/0; constancia → `hr-cons` + `resultado.doc`;
  reporte → "Tomar en revisión" / "Responder y resolver". La ficha (dorso
  del carnet) muestra **Vacaciones tomadas** (`vacacionesTomadas`).
  **CONSTANCIAS calcadas de la que Gerson firma** (`constanciaDoc`, doc con
  runs en negrita + tabla; `ConstanciaVista` en pantalla y `constanciaPDF`
  carta con `escribirRuns`): "CONSTANCIA DE TRABAJO", "el señor/la señora
  NOMBRE EN MAYÚSCULAS, identificado con el número de identidad …, labora
  para la empresa <razón social> desde el dos (02) de julio de dos mil
  veinticinco (2025)…", cargo, modalidad por `contractType`, salario en
  letras (`lempirasEnLetras`), tabla Salario mensual · (−) IHSS 595.16 ·
  (−) RAP (solo Geotecnica permanentes) · Salario neto, cierre "a los siete
  (07) días del mes de … del año …" y firma "Lic. Gerson Trochez ·
  Coordinador de Operaciones · <razón social>". `EMPRESAS` trae razón
  social y logo por empresa: Subterra = "SUBTERRA, S.A." (logo
  `public/brand/subterra.png`, el redondo que mandó Gerson el 20-oct) y
  Geotecnica = "GEOSTRUCTURES, S.A. DE C.V." (razón social confirmada por Gerson el 20-oct;
  logo horizontal `public/brand/geotecnica.png`). Tipos: `trabajo` (con
  salario) y `laboral` (sin el párrafo del salario). El PDF va en **Times,
  JUSTIFICADO** (`tokensDe`/`escribirRuns`: una palabra puede mezclar
  normal y negrita, ej. "FERNÁNDEZ," con la coma sin negrita; jsPDF no
  mezcla fuentes en un renglón solo) y tabla con bordes grises, calcado del
  Word de Gerson. jsPDF no trae "−": `l1()` normaliza guiones al pintar.
  **Portal a lo ancho (20-oct, 2ª pasada)**: perfil con foto grande a la
  izquierda y 2+2 cajas (Mi asistencia · Vacaciones / Permisos ·
  Constancias) a la derecha, "Reportar un problema" como fila delgada, y
  abajo "En trámite" e "Historial" por separado. **Mi RRHH es la PRIMERA
  pestaña y la de entrada para TODOS** (incluidos admin y tesorería). Las
  cajas Vacaciones / Permisos / Constancias abren una sub-vista con el
  HISTORIAL de la persona (hr-vacs / hr-lvs / hr-cons agrupados por año,
  tiles, "Descargar PDF" en las constancias que salieron de una solicitud)
  y el botón "+ Pedir…" (Gerson: "si dice 5 días tomados, ¿dónde los veo?"). **Reportes de JORNALES (8-dic-2026, Gerson: "que los jefes directos puedan reportar un problema de un jornal")**: en Nueva solicitud → Reporte → "Para otra persona", el buscador también ofrece a los jornales ACTIVOS de `hr-jornaleros` (HRModule los lee con getCloud al abrir el form, `jornalesHub`; chip "Jornal · <proyecto>"). La solicitud lleva `jornal: true` + `proyecto` y `empId` = id del jornal; a un jornal SOLO se le reporta un problema (`validarSolicitud`; cambiar de tipo con un jornal elegido lo suelta). Bandeja y detalle lo muestran con "Jornal · proyecto" y sin foto. Los reportes caen en GeoTeam → Solicitudes (Gerson, Carolina, Ana; los confidenciales solo Gerson y Carolina) y en el circulito del panel; NO hay aviso por correo. Un REPORTE solo lo ve quien lo cargó y RRHH, NUNCA la persona reportada (`esMia` ignora `empId` en los reportes; 8-dic-2026, Gerson). **PDF de cualquier solicitud o reporte (8-dic-2026, Gerson: "para fines legales")**: botón "Descargar PDF" en el detalle (`SolicitudDetalleImpl`) → `descargarSolicitudPDF(sol, {por})` de `src/solicitud-pdf.js` (jsPDF carta vertical, estilo de reportes): persona o jornal, lo reportado TAL CUAL, quién lo cargó (usuario) y en nombre de quién, fecha y hora de Honduras, estado y decisión de RRHH, historial completo, lista de adjuntos y la nota "Copia fiel del registro … generado por …"; cada foto adjunta va en su hoja y los PDF adjuntos se unen al final con pdf-lib. `Reporte_<folio>.pdf` / `Solicitud_<folio>.pdf`. Probado el 20-oct con solicitudes de prueba de Fernando
  (borradas después): vacaciones 2030 aprobadas → hr-vacs + carnet; constancia
  aprobada → vista previa y PDF iguales al modelo.
  **HUB DE ASISTENCIA (23-oct-2026, Gerson: "asistencia, llegadas tardías
  y horas extras juntos en un solo apartado tipo Solicitudes; misma
  estética, sin tantos colores ni texto, nada de emojis; y que ahí viva
  GeoClock")**: las pestañas Asistencia · Llegadas tardías · Horas Extras
  se volvieron UNA pestaña **Asistencia** (`renderAsistenciaHub`, estado
  `asisSub` "" | hojas | tardanzas | he) con cajas de vidrio: Asistencia
  (quincenas con cuadrilla / última hoja) · Llegadas tardías (badge = por
  decidir de la empresa activa, también en la pestaña) · Horas extras
  (última hoja, horas y L) · GeoClock (entradas de hoy; abre el módulo vía
  `onAbrirModulo("geoclock")`, prop nueva de `moduleProps` en App.jsx).
  Cada caja abre la sub-vista con "←". Los atajos viejos (Dashboard
  "pendientes", avisos de Planilla) pasan por `irA(id)` / `tieneSec(id)`
  (`SUB_ASIS` traduce attendance/tardanzas/horasextras). Oscar
  (`isOscarTardies`) solo ve la caja de tardanzas. Helpers de vidrio del
  componente: `btnH`, `chipH`, `pillH`, `tileH`, `IcoH`, `CTRL_H`,
  `cabeceraSub`. **Listas** (`renderAtts`, `renderHE`): una fila de vidrio
  por quincena (1Q/2Q grande + mes, colaboradores · proyectos con chips,
  Registrada / Sin registrar, Asistencia · Cuadrilla · ✕). **Llegadas
  tardías** (`renderTardanzas`): tiles por decidir / aprobadas / denegadas /
  colaboradores, pills de estado, selects de colaborador y quien decide,
  archivo (Recientes · mes · fecha), y una fila de vidrio por tardanza
  (avatar, hora en mono, chip "+N min", "decide Ana", chip de estado,
  explicación entre comillas, descuento en una línea, Ver foto · Ver firma ·
  Denegar · Aprobar · Revertir · Borrar). La lógica (aprobar/denegar/
  revertir/borrar, responsables, archivo) NO cambió. **Hojas** (`AttendanceGrid`
  / `HorasExtrasGrid`): encabezado de vidrio con leyenda, aviso de NSP con
  acento naranja, resumen en tiles, cada proyecto en un contenedor de vidrio
  con cabecera clara (ya no la barra de color de la empresa), encabezados de
  tabla neutros (`TH_H`/`TD_H`, D y F en naranja) y UNA paleta corta de
  celdas (`PAL_CELDA`: verde presente · gris descanso pagado · rojo NSP ·
  ámbar incapacidad · azul vacaciones · naranja TF/DT/DT2 · gris bloqueado;
  el 1* no cambia de color, lo dice el rótulo). Bandas de HE en grises
  (`HE_BANDAS`), totales en carbón/verde, botones Cerrar · PDF · Guardar
  (`gt-btn`). La lógica de las grids (ciclo de celdas, overrides, horas de
  entrada, NSP sugeridos, guardado) quedó INTACTA.
  **JORNALES — personal por día (10-nov-2026, Gerson)**: `src/jornales-calc.js`
  (PURA, `tests/jornales-calc.test.mjs`) + `src/jornales.jsx` (pantallas) +
  `src/jornales-reporte.js` (PDF/Excel). Ayudantes y otros que se pagan AL DÍA,
  SIN contrato, en su PROPIA lista **`hr-jornaleros`** (nunca en hr-emps5: no
  tocan planilla, cuadrillas, GeoClock, costos MO ni KPIs). Los paga Geotecnica
  (`EMPRESA_JORNALES`; Subterra en SV). Ficha: nombre, identidad (13 dígitos,
  sin duplicados), teléfono, cargo, `salarioDia`, foto y la **identidad
  escaneada** `dniFrente`/`dniReverso` (foto o PDF → la 1ª hoja se convierte a
  imagen con pdf.js; todo en `cp-file-*`). **Cortes** de 14 días de SÁBADO a
  VIERNES (ancla 17-oct-2026), el corte es el viernes EN LA MAÑANA y se paga el
  LUNES siguiente (`corteDe`: 31-oct→13-nov se paga 16-nov). Los DÍAS del
  viernes del corte entran; sus HORAS EXTRA (tarde) pasan al corte siguiente
  (`fechasHeDelCorte` = vie anterior…jueves). HE = día ÷ 8, sin recargos. Día:
  0 no vino · ½ · 1 · 2 doble. Asistencia en **`hr-jornal-<sábado de inicio>`**
  = `{corte, proyectos: {[short]: {jornaleros, dias {id:{fecha:v}}, he, tarifas
  (snapshot del pago/día al agregarlo), encargado ("depositar a"),
  observaciones, updatedAt/By, elaboradoPor}}}`. Guardado con **mezcla a TRES
  VÍAS** por celda (`mezclarProyecto`: lo que cambié yo sobre la nube fresca) +
  verify + segunda lectura a 1.2 s + 2 reintentos; el borrador vive en
  localStorage (`gt-jornal-draft-<op>-<corte>-<short>`) hasta guardar (en campo
  se cae la señal) y se recupera solo. Keys `hr-jornal*` en SKIP_LOCAL_PREFIXES
  (solo getCloud). **Dónde**: GeoTeam → Empleados → pill **Jornales** (solo con
  Geotecnica; tarjetas tipo carnet, "Falta identidad", ficha con las fotos;
  editan admin/tesorería/Ana) · Asistencia → caja **Jornales** (RRHH: "Todos
  los proyectos" con total por proyecto, PDF/Excel por proyecto o de todos) ·
  **Mi RRHH → Asistencia de campo** (`ROLES_CAMPO_JORNAL`: residentes + RRHH)
  con dos cajas: Jornales y "Por contrato" (apagada: la sigue llevando Ana). El
  ingeniero elige el proyecto (se recuerda; arriba los que tienen jornales),
  vista **Por día** (tira de 14 días, "Todos vinieron", controles
  No vino/½/Día/Doble + HE) o **Corte completo** (cuadrícula; tocar celda abre
  el editor). ⚠ **El ingeniero SOLO marca la asistencia** (11-nov-2026, Gerson:
  "ellos no pueden decidir si contratar a alguien; el ingeniero solamente pone
  la asistencia, nada más"): no crea fichas, no agrega ni quita gente del
  proyecto, no ve montos, ni "depositar a", ni exporta — todo eso es de RRHH
  (admin/tesorería/Ana), que arma la lista del proyecto desde Asistencia →
  Jornales y genera la solicitud de pago. La lista del proyecto PASA SOLA al
  corte siguiente (un proyecto sin guardar en el corte arranca con la lista
  activa del anterior; `mezclarProyecto` parte de la base cuando la nube no
  tiene el proyecto). Ingenieros editan el corte actual y el anterior; RRHH
  cualquiera. **RESPONSABLES por proyecto (10-nov-2026, Gerson: "designar qué
  ingeniero es el responsable de cada proyecto"; Óscar Paz lleva los jornales
  del plantel y el taller)**: key **`hr-jornal-responsables`** `{[short]:
  [username]}` (puede haber varios), pill "Responsables" en Asistencia →
  Jornales (RRHH: Asignar/Cambiar con la lista de USERS + gt-usuarios) y
  "cambiar" junto a la lista del proyecto. Quien no es RRHH ve SOLO sus
  proyectos (cae solo en el primero) y solo los edita él; "Asistencia de campo"
  en Mi RRHH sale para RRHH, residentes y CUALQUIER rol que sea responsable de
  algo (`useResponsables` en HRModule — así le sale a Óscar, rol logistica).
  PLANTEL y PLANTEL-OFICINA no se ofrecen (`admiteSolicitudes`): el plantel es
  PLAN-TALLER. Dato del 10-nov: PLAN-TALLER → oscarpaz. **Óscar VE los demás (16-dic-2026, Gerson)**: `VEN_LOS_DEMAS` en jornales.jsx — edita solo sus proyectos y los otros los abre en solo lectura ("Todos los proyectos", sin montos ni exportar). Lo que solo se mira (`soloMira`, también gerencia/costos) no usa ni deja borrador local. En el PDF: "Asistencia tomada por" = el ingeniero
  (`asistenciaPor`, el primero no-RRHH que guarda) y "Elaborado por · Recursos
  Humanos" = quien exporta. **Solicitud de pago** (calca el Excel de
  Cataleya "SOLICITUD DE PAGO M.O PERSONAL LOCAL POR DIA"): PDF apaisado con
  lugar y fecha, proyecto, período, fecha de pago, motivo, depositar a,
  elaborado por, cifras, tabla por persona con los 14 días (HE debajo de cada
  día, las del viernes con → al próximo, columna de HE del viernes anterior),
  días × valor + HE × valor/8, total, "Favor depositar a X, quien se encargará
  de gestionar el pago y el cierre", firmas y — en hoja aparte — las
  **IDENTIDADES** frente/reverso de cada persona (Gerson: "100 % tienen que
  venir"; si falta avisa antes y sale "Falta escanear"). Verificado el 10-nov
  con datos ZZ (borrados): fichas con identidad, asistencia, mezcla con un
  guardado ajeno simultáneo, reporte, celular y rol residente.
  **Solicitud de pago en colores (14-nov-2026, Gerson: "que sea bonita, en
  colores, como contratistas; el Excel igual")**: `jornales-reporte.js` ya NO
  arma HTML: `construirJornalesPDF`/`pdfJornales` (jsPDF carta apaisada, se baja
  directo) con franjas Jornal · Asistencia del corte · Pago por días · Horas
  extra · A pagar, cada día pintado como en la hoja de asistencia (1 verde · ½
  ámbar · 2 naranja · 0 rojo; D/F en naranja), HE debajo del día, totales en
  naranja, caja carbón con el total, firmas e identidades en tarjetas (imágenes
  pasadas a JPEG ≤900 px con `aJpeg`); varios proyectos = portada con resumen.
  `excelJornales({proyectos, empresa})`: logo, franjas, días pintados, HE por
  fecha, fórmulas con `result` (total días = SUM, valor HE = valor día ÷ 8,
  total = días + HE) y hoja Resumen con varios proyectos.
  **Identidad derecha (14-nov-2026, Gerson: "aseguremos siempre que la identidad
  venga recta")**: `CampoFoto` con `girable` (frente y reverso del jornal) trae
  botones ⟲ ⟳ que giran la foto 90° y la REESCRIBEN en el mismo `cp-file-<id>`
  (`girarFoto`; la ficha no cambia) y un aviso ámbar cuando la foto es más alta
  que ancha. **TRASLAPES (14-nov-2026, Gerson: "que no le estemos pagando doble en dos proyectos")**: `traslapesDelCorte(proyectos)` (jornales-calc, con prueba) = la misma persona con día (o HE) en la MISMA fecha en dos proyectos del corte. "Todos los proyectos" muestra un aviso rojo con la lista y un chip rojo en la cajita de cada proyecto metido; la hoja del proyecto (con lo que se está editando) avisa "Ojo, se pagaría doble: Ricardo Saul: sáb 31 también en …" y pinta la celda con borde rojo; exportar PDF/Excel pide confirmación si hay. No bloquea: puede ser medio día en cada uno. Corte 31 oct–13 nov revisado: sin traslapes.
  **DOMINGO TRABAJADO = DOBLE (14-nov-2026, Gerson)**: al cargar el Excel de un proyecto, un domingo trabajado va en 2 aunque el ingeniero lo haya puesto en 1 (Lacthosa: Nelson Josué dom 8; Cataleya: Jeferson Reyes dom 1). También: si la plantilla del ingeniero no suma una columna (Cataleya: HE del sáb 31), se corrige y se suma — y se explica en Observaciones.
  **JORNALES MARCAN EN LA TABLET (24-nov-2026, Gerson: "que los jornales puedan marcar entrada y salida en la tablet; para el plantel ahorita, a futuro todos los proyectos con tablet")**: GeoClock lee `hr-jornaleros` (getCloud) y suma a la lista del reloj los jornales ACTIVOS cuyo `proyecto` de ficha cubre la tablet (`jornalesDeTablet` / `sedeDeJornal` en geoclock-calc, con prueba: PLAN-TALLER/PLANTEL* → tablet del PLANTEL; una tablet de proyecto con `ubicacion` = su short → sus jornales; sin ubicaciones = todos). Pastilla "Jornales" en el filtro. Sin candado de cuadrilla y SIN llegada tarde (se pagan al día; la hora queda en el marcaje). El mark lleva `jornal: true` + `proyecto`; GeoTeam los excluye de sus conteos de "Hoy". Registros los muestra con su proyecto (y como ausentes si su proyecto tiene tablet) y el marcaje manual también los ofrece. **Hoja de jornales**: al abrir un proyecto lee los gc-marks de las quincenas del corte y, como el "1 verde" de GeoTeam, la ENTRADA pone el día en 1 en la hoja de SU proyecto (solo celda vacía, una vez por celda, queda en el borrador hasta Guardar); la celda lleva un puntito (verde entró · azul entró y salió) y el tooltip con las horas. Las HE NO salen de la salida todavía (las sigue poniendo el ingeniero). ⚠ Josué López Flores existe como jornal (Micropilotes) Y como empleado en hr-emps5: si su proyecto tuviera tablet saldría dos veces.
  **CARNET DE LOS JORNALES (18-dic-2026, Gerson: "el mismo efecto y la misma ficha que los empleados")**: Empleados → Jornales usa el MISMO carnet de vidrio que los empleados (`CarnetJornalFrente`: franja carbón con curvas, logo, chip "Jornal", foto, nombre, cargo y abajo identidad —o "Falta ID" en rojo— + punto y proyecto) y al tocarlo vuela y se VOLTEA (`CarnetJornalVolteo`): dorso con Trabajo (modalidad, proyecto(s), estado con último día y motivo de salida), Identidad, Contacto, Pago (solo con `verPago`), Notas, las fotos de la identidad (abren el visor) y "Editar ficha". Las piezas compartidas (`curvasDe`, CURVAS_CUERPO, CURVAS_CARNET, `CarnetVolteo`) viven en **`src/carnet-colaborador.jsx`**, copia fiel de las de HRModule. ⚠ Pendiente: que HRModule importe de ahí y borre su copia (no se tocó para no mezclar con el Dashboard sin publicar). Se retiró `JornalDetalle` (el modal viejo). **Carnet para imprimir y "Personal por día" (18-dic-2026, Gerson: "que no diga jornal, para que no se vea tan feo")**: el carnet (pantalla, dorso e impreso) dice **"Personal por día"** (`ETIQUETA_CARNET`), nunca "Jornal". "Descargar carnet" en el dorso y "Carnets (N)" en la barra (los de la vista filtrada) → `bajarCarnetsJornales` usa el mismo `descargarCarnets` de los empleados (CR80) con código `codigoColaborador` (copia de genEmpCode), DNI, y en vez de Sexo/Departamento: Empresa · Modalidad (`etiqueta3/valor3`, `etiqueta4/valor4`, nuevos y opcionales en `dibujarCarnet`).
**Represa San José cargada el 14-nov** desde el Excel de Ester Cruz
  (6 personas, L 39,525, depositar a Ester Cruz): 4 fichas nuevas con su
  identidad leída de las fotos del Excel (Gerson las confirmó) y Edson y Emir
  (ya existían) pasados a Represa; a Emir se le corrigió "Naher" → "Nahel".
  **Aurea II cargada el 14-nov** (Excel "TORRE ICON" de Edwin Johan Ávila, proyecto
  `AUREA EDIFICIO CORPORATIVO 2DA ETAPA`, depositar a Johan Avila): 14 personas,
  L 96,675 — 11 fichas nuevas con identidad (4 fotos de celular recortadas a la
  tarjeta) + Ricardo/Marvin/Gerson Daniel (sábado 31 en Aurea, desde el lunes en
  Represa). En ESE Excel el sábado de 4 h cuenta como día completo (así cuadra su
  total). Las HE de la tarde del viernes 30-oct van en `hr-jornal-2026-10-17`
  (corte anterior, `proyPrevio`) para que salgan en la columna "HE 30" y se paguen
  en este corte. ⚠ Al leer estos Excel con exceljs las fechas vienen como `Date`:
  pasarlas a ISO con `toISOString().slice(0,10)` (con `String()` quedaron mal en
  el primer intento y se corrigió al instante).
  **PDF de HORAS EXTRAS en colores (14-nov-2026, Gerson: "que las horas extra vengan bonitas como la solicitud de jornales; un clic y se descarga, sin otra página")**: el botón "PDF para planilla" de la hoja de HE ya no abre el reporte HTML: `exportHePDF` arma las mismas filas de siempre y `pdfHorasExtras` (`src/horas-extras-reporte.js`, jsPDF carta apaisada) lo baja directo. Hoja 1: portada con logo de la empresa, 4 cifras, "Por proyecto" con el pastel de cada uno y barra, caja "cómo se calcula" + caja carbón con el total. Hoja 2: resumen por colaborador para planilla (Permanentes / Temporales / Otros) con franjas Colaborador · Horas extra por banda (+25/+50/+75 % ámbar, ×2 domingo naranja) · Total · A pagar, subtotales y firmas (Elaborado por RRHH · Revisado · Autorizado). Después: detalle por proyecto con su cabecera pastel. Verificado con la 2Q oct-2026 de Geotecnica (L 36,290.10, 6 hojas) y Subterra (L 39,308.41).
  **PDF de ASISTENCIA en colores (14-nov-2026, mismo día)**: "Exportar PDF" de la hoja de asistencia ya no abre el HTML: `exportAttendancePDF` (async) arma cada celda con las reglas de siempre (texto + colores de `PAL_CELDA`, el pastel del otro proyecto en los "1*" con su rayita, la hora de llegada debajo) y `pdfAsistencia` (`src/asistencia-reporte.js`, jsPDF carta apaisada) lo baja directo: portada con 4 cifras, resumen por proyecto con su pastel, leyenda + chips de los proyectos de los "1*", una tabla por proyecto (franjas Colaborador · Asistencia de la quincena · Totales Días/Dom/Fer/NSP/INC; un proyecto que cabe en una hoja no se parte) y la hoja "Resumen para planilla" (NSP · Incapacidades · Vacaciones · **Domingos trabajados** con las fechas — DT2 marcado "(triple)" — y Feriados trabajados si hay; pedido de la Lic. Carolina el 14-nov-2026; cada sección pasa entera a la hoja siguiente si cabe y repite su encabezado si es más larga) con firmas. El "1" regular ahora va verde, como en la hoja. Verificado con la 2Q oct-2026 de Geotecnica (6 hojas) y Subterra (5).
  **PDF de ALTAS Y BAJAS en colores (14-nov-2026, mismo día)**: el botón PDF de Altas y bajas baja directo `pdfMovimientos` (`src/movimientos-reporte.js`, jsPDF carta apaisada): portada con Altas (verde) · Bajas (rojo) · Neto, resumen por grupo A-D, tabla de ALTAS (franja verde "Ingreso": día 1 · Q · grupo · contrato · duración del contrato) y de BAJAS (franja roja "Salida": último día en la empresa), salario (solo si !hideSalary) con su total, motivo + notas, y firmas. Fechas cortas dd/mm/aa. Mismo filtro de mes/quincena que la pantalla. **Bonificación** (Gerson: "Cristian René tiene 23,000 + 2,000 de bonificación, tiene que salir en la alta"): los movimientos nuevos guardan `bonificacion` (alta, baja y paso a permanente); los viejos la toman de la ficha (`bonifMov`). Sale como "+ L 2,000.00 bonif." bajo el salario en la pantalla, el PDF (y su total) y como columna en el Excel.
  **ALTAS Y BAJAS + COSTOS rediseñadas (4-nov-2026, Gerson: "Movimientos lo
  llamaría altas y bajas; el mismo estilo que los demás")**: la pestaña
  `movimientos` se rotula **"Altas y bajas"** (el id no cambió). `renderMovs`:
  barra de vidrio (mes, pista Todo el mes/1Q/2Q, buscador `movsQ`, + Alta
  naranja / + Baja), tiles Altas (verde) · Bajas (rojo) · Neto + 4 cajitas de
  grupo, pista `movsVista` (Altas y bajas / Altas / Bajas), Excel · PDF, y
  listas de vidrio con una fila por movimiento (fecha · Q · grupo, nombre +
  cargo + DNI, contrato y duración, salario si !hideSalary, motivo/notas, ✎ ✕
  en circulitos). `renderCostosMO`: cabecera de vidrio con quincena + Excel +
  PDF, 5 tiles, UNA caja con una fila por proyecto (barra naranja del % y
  monto; click despliega la tabla — `costosAbiertos`), total en tinte naranja y
  caja aparte "Reporte ejecutivo del mes". Lógica y exportes sin cambios.
  **Portada del reporte ejecutivo de MO**: la hoja 1 es la portada completa —
  KPIs + 3 cajas (dona vertical por proyecto `rDona({vertical:true})` · costo
  por empresa + días y HE · personal por proyecto con barra GEO/SUB) — medida
  a 958 px: termina en 688 de 710. `rKpis` ya no parte "L 1,587,523.59"
  (nowrap y 16.5 px si el valor pasa de 12 caracteres).
- `GeoClockModule.jsx` **rediseño GeoCore (23-oct-2026)**: monta GT_CSS +
  brillos; encabezado con logo, ícono, "GeoClock" y las ubicaciones que
  cubre la tablet, reloj en mono, pills Registros · Módulos · Salir; búsqueda
  "Marcá tu asistencia" con tarjetas de vidrio (foto, nombre, cargo, Entrada
  7:55 / Sin marcar hoy); pantalla de la persona con tarjeta de identidad
  (horario y tolerancia, chip "Marcás en Plantel/Administración"), botones
  segmentados Entrada / Salida (carbón), aviso de tarde con acento naranja,
  **cámara + firma lado a lado** y el botón grande naranja "Registrar
  entrada · 8:02"; confirmación con círculo verde (o naranja si fue tarde).
  Sin emojis en ninguna pantalla (también Registros). **FOTO AUTOMÁTICA**
  (`CamaraMarcaje`, a nivel de módulo): `getUserMedia` frontal con vista
  previa espejada; al registrar, `camRef.current.capturar()` saca un JPEG de
  320 px (~10-25 KB) que se guarda en **`gc-foto-<markId>`** ANTES del
  marcaje (si no se puede subir, no se registra nada, igual que la firma);
  el mark lleva `fotoId` o `sinFoto: true` (sin cámara o sin permiso el
  marcaje sigue: la foto es evidencia, no candado). La foto se ve en el
  detalle del marcaje (Registros) y en "Ver foto" de Llegadas tardías.
  **UBICACIÓN POR PERSONA** (`src/geoclock-calc.js`, pura, con
  `tests/geoclock-calc.test.mjs`): la tablet de la pared (`marcaje`) lleva
  `ubicaciones: ["ADMINISTRACIÓN", "PLANTEL"]` en users.js; `ubicacionDeMarcaje
  (tablet, emp, asignacionCuadrilla)` decide: la cuadrilla de la quincena
  si coincide con una ubicación de la tablet → si no, departamento
  Administración/Contabilidad/RRHH → ADMINISTRACIÓN → el resto PLANTEL
  (una tablet de una sola ubicación siempre estampa esa). `UBICACIONES_TABLET`
  (para los NO MARCÓ de Registros) une `ubicacion` + `ubicaciones`.
  **4ª pasada (23-oct, "no me convence; los botones en otra posición que el
  resto de GeoTeam; Registros es un chorizote")**: encabezado IGUAL al de
  GeoTeam/GeoInventory (← en círculo · logo · ícono · GeoClock | usuario +
  ubicaciones · Cerrar sesión) y debajo PESTAÑAS Reloj · Registros (salir y
  Registros siguen pidiendo la clave en el kiosco). Reloj a todo el ancho:
  fichas a la izquierda y a la derecha un panel de vidrio de ALTO COMPLETO
  (fecha, reloj 62 px, "Marcá tu asistencia", 3 contadores entradas /
  salidas / tarde y "Últimos marcajes" con scroll). **Registros sin
  texto**: se retiraron el párrafo y la leyenda "Cómo leer"; una barra de
  vidrio (Hoy · Esta semana · Este mes · rango · colaborador · proyecto ·
  Marcaje manual · CSV · PDF), 4 tiles, y por proyecto una lista en grilla
  (Fecha solo si el rango es de varios días · foto + nombre · Entrada con
  chip "+N min" · Salida + comentario · Horas · Estado: Completo / En
  jornada / Sin salida / Sin entrada / No se presentó). Brutas y almuerzo
  pasaron al tooltip de Horas; "manual" / "editada" van en chiquito junto a
  la hora; un ausente muestra "—" + "+" (el Estado ya lo dice). Una nota de
  una línea al pie.
  **5ª pasada (23-oct, "demasiados cuadritos, me cansa la vista")**: las
  personas del reloj ya NO van en tarjetas: foto REDONDA de 62 px, nombre y
  hora debajo, sin caja (`.gc-persona`: fondo solo al pasar o tocar); un
  anillo verde (a tiempo) o naranja (tarde) alrededor de la foto de quien
  ya marcó. El panel del reloj y los últimos marcajes siguen a la derecha.
  **2ª pasada del mismo día**: GeoClock lleva `oculto: true` en MODULES (se
  abre desde GeoTeam → Asistencia; la tablet `marcaje` lo sigue viendo porque
  `availableModules` cae a TODOS los permitidos cuando no queda ninguno
  visible). `onAbrirModulo` guarda el módulo de origen (`origenModuloRef` en
  App) y el `onBack` del módulo abierto vuelve AHÍ (el botón dice "← GeoTeam",
  prop `volverA`); GeoTeam recuerda `sec`/`asisSub` en sessionStorage
  (`gt-hr-sec`, `gt-hr-asis`) para caer otra vez en Asistencia. La lista de
  personas del reloj son FICHAS de foto (64 px, nombre corto en 2 líneas,
  punto verde/naranja con la hora o "Sin marcar"), con pills de ubicación
  (Todos · Administración · Plantel, solo si la tablet cubre varias) y un
  índice A–Z; al escribir se filtra como siempre. **Modo liviano**
  (`gt-liviano` en GT_CSS: vidrio sólido, sin brillos ni transiciones) en
  las tablets kiosk y en equipos con ≤4 núcleos o ≤4 GB — las Honor/Xiaomi
  se trababan con el desenfoque. El aviso de NSP sugeridos de la hoja quedó
  en UNA línea ("Sin marcaje en GeoClock · N" + chips + botón; la explicación
  va en el tooltip).
  **3ª pasada (23-oct, "aprovechemos el ancho y la tablet; la hora grande
  en un cuadradito a la derecha")**: la búsqueda del reloj es a DOS
  columnas desde 1000 px (`ancho` por `resize`): izquierda buscador +
  filtros + fichas (112 px, foto 56); derecha una tarjeta de vidrio
  pegajosa con la fecha en mayúsculas chicas, el reloj corriendo (58 px,
  segundos en naranja), "Marcá tu asistencia", "Hay que dar el mejor de los
  esfuerzos hoy." y el conteo de entradas/salidas del día + quincena +
  ubicaciones. En la tablet en vertical la misma tarjeta va ARRIBA como
  franja (texto a la izquierda, reloj a la derecha). El reloj del
  encabezado solo aparece fuera de la búsqueda (compacto).
  **Dashboard gerencial + KPI's (ago 2026, estilo IsTeam)**: `renderDashboard`
  reescrito — `statsDeMes(periodo)` calcula presencia diaria/NSP/INC/VAC/costo
  MO por proyecto desde hr-atts2 (calcCostoMO) + planilla real (hr-pays) +
  tardanzas GeoClock. Selector multi-mes (`dashMeses`, chips toggle → tabla
  comparativa + líneas superpuestas). Gráficos SVG puros a nivel de módulo:
  `GTLineChart`/`GTDonut`/`GTMonthBars` (tooltips nativos `<title>`). Pestaña
  KPI's (`renderKpis`, `kpisMes` con ‹›): headcount, masa (planilla real
  dorada vs proyección roster azul en GTMonthBars, click en barra = ver mes),
  ausentismo, tardanzas, rotación (hr-movs bajas), vacaciones año, antigüedad,
  estructura por género (campo `sexo`) + stacked por depto. Ana NO ve
  dashboard/kpis; hideSalary gatea montos por si acaso.
  **Ficha: sexo + horario (ago 2026)**: `emp.sexo` (masculino/femenino, KPI
  estructura) y `emp.horario` (plantel 7-16 / oficina 8-17 / especial 9-18 /
  custom con horarioEntrada/horarioSalida). Helpers exportados: `HORARIOS`,
  `TOLERANCIA_MIN` (10), `horarioDe(e)`, `horaEntradaH(e)` (default plantel
  7:00), `hoyTegus()`, `gcMarkKey`, `quincenaAnterior` — GeoClock los importa.
  **Fórmula proporcional GENERALIZADA (ago 2026)**: se quitó el gate
  `payByHour` en planilla y calcCostoMO — cualquier `arrivalTimes[k]`
  descuenta, con base `horaEntradaH(emp)` (antes 7 fijo) y TOPE 8h (nunca más
  que el día). dayValueFor de la grid igual (piso 0). FIX crítico: PayrollGen
  L~1010 usaba `sheet?.arrivalTimes` (variable inexistente — ReferenceError
  desde may 2026; generar planilla estaba roto y nadie lo notó porque hr-pays
  está vacío) → `attSheet?.arrivalTimes`.
  **Llegadas tardías (`renderTardanzas`)**: marca tarde de GeoClock sin
  decisión = pendiente. Aprobar → gc-tardies {estado:"aprobada"} (día
  completo). Denegar → `marcarTardanzaEnAsistencia` fija la hora real en
  arrivalTimes de la hoja (merge getCloud + verify; ABORTA sinNube; sinHoja =
  ok, initialData la siembra al crearla) + decisión "denegada". Revertir
  limpia la hora pero CONSERVA el registro con estado "pendiente" +
  `historial` (array de {accion, por, fecha, at} — cada aprobación/
  denegación/reversión queda registrada en el cuadrito). `sGcTardies` opera
  por DELTA ({upsert}|{remove}) contra getCloud. Firmas on-demand
  (`firmaCache`). **Responsables (18-ago)**: `responsableDe(mk)` por
  mark.registradoPor — "Oscar Paz" → Oscar decide; "Ana Vasquez"/"Marcaje de
  Asistencia" → Ana; otros → solo supers (admin, coordinador, tesoreria =
  Lic. Carolina). Todos visualizan; botones gateados por `puedeDecidir`.
  Filtros: estado (chips) + colaborador + responsable (tardEstado/
  tardPersona/tardResp) + ARCHIVO por mes o fecha exacta (tardMes/tardFecha
  — un useEffect carga de la nube las quincenas del período elegido; default
  "Recientes" = quincena actual + anterior). Las Decididas se agrupan en
  carpetas mensuales (📁 mesLabel). Botón 🗑 Borrar SOLO para Gerson
  (`puedeBorrarTardanza` por userName): elimina el marcaje de su key
  gc-marks, vacía la firma, borra la decisión y limpia la hora si estaba
  denegada (para pruebas/errores). Ana y Oscar (`isOscarTardies`, rol
  logistica: SOLO esta pestaña en GeoTeam) tienen hideSalary — no ven el
  monto del descuento.
  **Marcajes → asistencia**: initialData siembra "1" por cada ENTRADA de
  GeoClock (solo celdas vacías) y `initialArrivals` siembra la hora de
  tardanzas DENEGADAS; `openGrid` es async y refresca los marks
  (`refreshMarksFor`) antes de abrir. loadAll carga gc-tardies + marks de la
  quincena actual y la anterior (`gcMarks` {periodo|Q: [...]}).
  **Acceso de Ana (`asistente_compras`, ago 2026)**: flag `isAnaRH` + `hideSalary`
  (= isAnaRH||isPhotoOnly). Ve 7 pestañas (ANA_TABS): Empleados (ficha completa
  + foto, SIN salario/bonificación, sin borrar gente), Contratos (crea/renueva
  pero los montos se HEREDAN y su sE no los toca), Vacaciones, Permisos,
  Asistencia, HE (sin overlay de salario base ni "hora:"), Constancias (solo
  Laboral). Sin Dashboard/Planilla/Movimientos/Costos. `hideSalary` gatea TODOS
  los montos: ficha, columna Salario de contratos, ContractForm/PermForm,
  overlay HE y constancia de Ingresos.
  **Vacaciones/permisos → asistencia (automático)**: `marcarEnAsistencia` +
  `syncVacacion`/`syncPermiso` escriben "V" (vacaciones) o "1"/"0" (permiso
  con/sin goce) en `hr-atts2`. Saltan domingos/feriados y días bloqueados por
  alta/baja; pisan solo "" y "1" (nunca 0/INC/DT/DT2/TF); al borrar el registro
  vuelven la celda a "1". ABORTAN si la nube no responde + verify. `initialData`
  RECONCILIA en cada apertura desde `hr-vacs`/`hr-lvs` (fuente de verdad), así
  que un guardado con la hoja abierta no pierde las V.
  **Cuadrillas**: `sCq` (hr-cuad) con merge por company|periodo|quincena contra
  getCloud + rescate + guardia anti-borrado múltiple + verify (antes era write
  full-array: así desapareció la de Subterra 1Q 2026-08 al guardar la de
  Geotecnica 9 s después). Botón **🔧 Reconstruir cuadrilla** en el aviso de
  "Asistencias históricas sin cuadrilla" (la rearma desde los assignments de la
  hoja). Una quincena nueva siembra copiando la cuadrilla más reciente.
- `LogisticsModule.jsx` (GeoLogistics) — flota y despachos (kanban Oscar/Jorge).
  **REDISEÑO COMPLETO (17-nov-2026, Gerson: "un mega módulo de logística;
  cada carro con su ficha; consumo de combustible; motoristas de GeoTeam;
  despachos en cajitas de vidrio como GeoShopping, no kanban; pocos textos")**:
  estética GeoCore (GT_CSS, vidrio, encabezado como GeoInventory, sin emojis).
  Pestañas Dashboard · Despachos · Flota · Mantenimientos · Motoristas (badge
  rojo en Despachos = atrasados, en Mantenimientos = servicios vencidos).
  Lógica PURA nueva en `src/logistica-calc.js` (`tests/logistica-calc.test.mjs`):
  rendimiento por TANQUE LLENO (km recorridos entre dos cargas llenas ÷ galones
  cargados en medio; lo de antes del primer lleno no cuenta) → km/galón,
  galones/100 km y costo por km; `estadoPreventivo` (vencido/pronto ≤15 % del
  intervalo o ≤15 d/ok/sin_plan); vencimientos; `listaMotoristas`;
  `urgenciaDespacho`. **Dashboard**: 5 cifras, Despachos (por hacer, en camino,
  atrasados, hoy + los 5 más urgentes), Alertas de la flota (servicio, seguro,
  revisión, pendientes → abren la ficha), dona de la flota por estado,
  entregas por mes, gasto de la flota (taller carbón + combustible naranja) y
  ranking de km por galón. **Flota** = carnets de vidrio (franja carbón con
  curvas, foto o silueta por tipo, placa estilo Honduras, km, estado, "!" si
  algo está vencido) → **FICHA** a página completa: carnet grande (foto que se
  cambia tocándola, comprimida a `cp-file-*`, campo `foto {fileId}`), datos y
  documentos con chips de vencimiento, cifras (km con "Actualizar", próximo
  servicio con barra, rendimiento, gasto del año) y pestañas Mantenimientos ·
  Combustible · Pendientes (con "Resuelto" → registra el correctivo y quita la
  línea) · Despachos del vehículo. Campos ADITIVOS del vehículo: `foto`,
  `motoristaEmpId`, `combustible`, `vin`, `motor`, `seguroPoliza`,
  `mantIntervaloKm` (default 5,000), `ultimoServicioKm/Fecha`. **Combustible**
  (key NUEVA `lg-combustible` `[{id, vehicleId, fecha, km, galones, monto,
  lleno, estacion, motoristaEmpId, motorista}]`; sube el km del vehículo).
  **Mantenimientos**: Programa preventivo (fila por vehículo con barra hacia el
  próximo servicio, ordenado por urgencia; registrar un PREVENTIVO sugiere el
  próximo = km + intervalo) · Pendientes (por vehículo) · Historial (filtros
  vehículo/tipo/mes + total). **Motoristas** = los de GeoTeam con cargo
  Motorista/Chofer/Conductor (activos) + los agregados a mano; key NUEVA
  `lg-motoristas` `[{empId, agregado, quitado, licenciaNumero, licenciaTipo,
  licenciaVence}]` (no toca hr-emps5); tarjeta con foto de GeoTeam, vehículo
  asignado, licencia y entregas del mes. **Despachos** = bandeja como Por
  coordinar: pills Por hacer · En camino · Entregados (por mes) · Sin ficha,
  buscador (código MAT/MAQ, proveedor…), grupos COMPACTABLES por proyecto
  (`gt-lg-abiertos` en localStorage; el más urgente arriba) y tarjeta-fila con
  el siguiente paso como botón (Programar → Salió en ruta → Entregado; si falta
  la ficha de compra el botón es "Subir ficha"), Ficha de entrega, Ver ficha
  firmada. Se conservaron TAL CUAL: candado de ficha (`fichaBloqueaEntrega`),
  `uploadFichaFirmada`, sync EPP, guardia anti-pisada del refresh. TODA
  escritura ahora va getCloud → cambio sobre lo fresco → set → verify
  (`guardarLista`; antes vehículos y mantenimientos escribían la foto local).
  **"Mi carro" también para admin (1-dic-2026, Gerson: "para enseñarle a Fernando")**: el admin ve la pestaña Mi carro al final de GeoLogistics y registra salida/llegada como un motorista (queda en lg-bitacora con su usuario; se anula desde la ficha del carro → Bitácora).
  **Fernando SOLO LECTURA (1-dic-2026, Gerson)**: `coordinador_maquinas` entra a GeoLogistics (MODULES en App.jsx); como no es `canEdit` (admin/logistica/recepcion) ve Dashboard, Despachos, Flota, Mantenimientos y Motoristas sin ningún botón que escriba (chip "Solo lectura").
  **VUELO DEL CARNET (27-nov-2026, Gerson: "el efecto de GeoTeam en la flota")**: tocar un carnet de la Flota hace que vuele desde su lugar hasta el carnet grande de la ficha girando sobre su eje (`VueloCarnet` a nivel de módulo; frente = foto del DOM del carnet chico, dorso = del grande, con `outerHTML`), y la columna derecha entra suave (`lg-ficha-entra`); "← Flota" hace el viaje al revés hasta su lugar en la cuadrícula (`data-veh` / `data-ficha-carnet`). Sin backdrop-filter mientras viaja, setTimeout y no rAF (con la pestaña oculta el rAF se pausaba), respeta reduced-motion; abrir la ficha desde otro lado (Dashboard, alertas) no vuela.
  **SOLICITUDES DE LOGÍSTICA (10-dic-2026, Gerson: "hoy todo es por WhatsApp")**: pestaña **Solicitudes** (2ª, badge = por atender) con `src/solicitudes-logistica.jsx` + `src/solicitudes-logistica-calc.js` (pura, `tests/solicitudes-logistica-calc.test.mjs`). Key **`lg-solicitudes`** (solo getCloud; shape en la cabecera del calc, folio LOG-AAAA-NNNN). Tipos: comprar combustible · compras varias · llevar o traer personal (cuántas personas) · llevar material, repuestos o piezas (qué) · mover una máquina o equipo de proyecto a proyecto (cuál, de dónde) · reservar un vehículo · otra diligencia; con fecha, hora, regreso opcional, sale de / va a, proyecto, "¿necesitás motorista?", notas y urgente. Estados pendiente → programada (logística asigna vehículo, motorista y hora; avisa si el carro o el motorista ya están ocupados a esa hora, `choques`, sin regreso = 2 h) → completada; rechazada (con motivo), cancelada (quien pidió o logística), reabrir. Atienden admin y logistica (`ROLES_ATIENDEN_LOG`); piden además residentes, Fernando, tesorería, costos y Ana — los que no son de logística (`soloPide`) entran a GeoLogistics SOLO a esta pestaña ("Mis solicitudes"). Pendiente: aviso en el panel, que el motorista vea en "Mi carro" lo que le programaron, y amarrar la máquina a mq-machines.
  **BITÁCORA DEL CARRO — "Mi carro" (26-nov-2026, pedido de Óscar Paz: "como el marcaje de la tablet: que el motorista, al montarse al carro, registre el kilometraje y al pararlo cómo queda")**: rol nuevo **`motorista`** (ROLE_LABEL "Motorista", en ROLES_ASIGNABLES → se crea desde GeoTeam → Accesos amarrado a su ficha): entra SOLO a GeoLogistics (pestaña única **Mi carro**, `MiCarroImpl`/`FormUso`/`CampoFotoTablero` a nivel de módulo en LogisticsModule) y a GeoTeam (Mi RRHH). Pantalla de teléfono: "¿Qué carro vas a usar?" (primero el suyo por `motoristaEmpId`, los demás abajo; un carro en uso por otro sale apagado "En uso · Fulano") → **Salida**: kilometraje (no puede ser menor al último registrado; avisa si hay km de más = se movió sin registro), combustible Vacío/¼/½/¾/Lleno, **foto del tablero obligatoria** (cámara trasera, se sube ANTES a `cp-file-*`; sin foto no se registra, como GeoClock), "¿Cómo está?" Bien / Tiene algo (con nota obligatoria) → mientras está abierto la pantalla dice "Estás usando HDA5248 · salió … con N km" y pide la **Llegada** con lo mismo + "Recorriste N km". Key NUEVA **`lg-bitacora`** `[{id, vehicleId, plate, empId, motorista, username, salida {at, km, combustible, estado bien|detalle, nota, fotoId}, llegada {…}|null, salto, recorrido, anulado?, createdAt, updatedAt}]`; `registrarUso` escribe sobre la nube FRESCA (`guardarLista`) y rechaza si el carro ya está en uso o el motorista ya tiene uno abierto; sube `kmActual` del vehículo. Lógica pura en logistica-calc (`NIVELES_COMBUSTIBLE`, `usoAbierto`, `ultimoKmBitacora`, `validarSalida`, `validarLlegada`, con prueba). Ficha del vehículo → pestaña **Bitácora** (primera): motorista, fecha y horas, km salida → llegada, tanque, recorrido, chips En uso · "N km sin registro antes de esta salida" (rojo) · lo que reportó (ámbar), Foto salida / Foto llegada (visor) y Anular con motivo (admin/logística). Motoristas al 26-nov: Dennis Acosta (MACK MIXER HDA5248), Elvin Solís, José Eduardo Yanes, Junior Cruz + Ubaldo Armijo y Jorge Castillo agregados a mano.
  **Botón de ficha en el KANBAN (19-ago-2026)**: el bloque de subir ficha
  firmada vivía SOLO en la card de "Entregados" (`renderCardEntregado`), así
  que Oscar no tenía cómo subirla antes de marcar entregado y el candado lo
  dejaba trabado. Ahora `renderCardDespacho` (la card del kanban) lleva
  "📎 Ficha de recibido (obligatoria)" con ids `kf-ficha-<id>` + aviso rojo,
  y muestra "✓ Ficha subida" cuando ya está.
  **Candado de ficha (19-ago-2026)**: `fichaBloqueaEntrega` — un despacho con
  `sourcePurchaseId` (source "compra" o "maquinas") NO se puede marcar
  entregado/cerrado sin la ficha de recibido subida (o la compra cerrada sin
  ficha: servicios/renta). Aplica en `updateDespachoEstado` y en `saveDespacho`
  (solo si el estado anterior no era ya entregado). EPP y manuales no se tocan.
  Si la nube no responde, BLOQUEA (no se asume que hay ficha). Logística ahora
  carga también `mq-purchases` (state `mqPurchases`, load + focus-refresh) y
  `sourcePurchase` se resuelve de ambas listas — sin eso los despachos de
  GeoMachinery no mostraban el botón de subir ficha y el candado los dejaba sin
  salida. `uploadFichaFirmada` usa `purchKey` dinámico en pre-fetch, save Y
  **verify** (el verify quedó hardcodeado a cp-purchases en el primer intento:
  toda ficha de maquinaria reportaba "VERIFICACION FALLO" aunque sí se
  guardaba — lo cazó la revisión adversarial).
- `GeoClockModule.jsx` (GeoClock, ago 2026) — marcaje entrada/salida en tablet
  (Oscar plantel central, Ana oficina; roles: admin, coordinador,
  tesoreria, asistente_compras, logistica, marcaje). Reloj vivo TZ **America/Tegucigalpa** vía
  Intl (`ahoraTegus()` — NUNCA hora local del dispositivo). El colaborador
  busca su nombre (activos de ambas empresas), firma en canvas
  (`SignaturePad` a NIVEL DE MÓDULO, export JPEG ~10KB — PNG pesaba 180KB y
  llenaba localStorage) y registra ENTRADA/SALIDA. Tolerancia
  `TOLERANCIA_MIN` sobre `horarioDe(emp).entrada`; pasado eso: "Llegaste
  tarde 😞" + explicación OBLIGATORIA → pendiente en gc-tardies (la decide
  RRHH). Domingos/feriados NUNCA son "tarde" (se pagan por ley). **CANDADO**:
  sin cuadrilla hr-cuad de company|periodo|quincena ACTUAL no se marca
  (obliga a armar la cuadrilla el día antes de la quincena). Guardado:
  firma primero (`gc-firma-<id>`), luego mark a `gc-marks-<periodo>-<Q>` con
  getCloud (throw → abort con alert) + union por id + verify + 1 retry
  (carrera de 2 tablets). Anti doble-marcaje por día. Kiosk: reset a
  búsqueda tras 120s (persona) / 7s (confirmación); refresh en window focus.
  Shape mark: {id, empId, empNombre, company, fecha, hora "H:MM" 24h SIN
  cero inicial (= formato arrivalTimes), min, tipo, tarde, minTarde,
  horarioEntrada, explicacion, comentario (opcional, solo salidas — ej.
  "salgo del plantel a proyecto"), firmaId, registradoPor, ts, createdAt}.
  **Vista Registros (18-ago-2026)**: reporte de entradas/salidas dentro de
  GeoClock (botón 📋 en el header, visible a todos los roles del módulo).
  Filas por colaborador+día agrupadas por proyecto (asignación de la
  cuadrilla de esa quincena, fallback emp.project); entrada = primera del
  día, salida = última; brutas = salida−entrada; ALMUERZO 1h se descuenta
  SOLO si la jornada cruza el mediodía (entrada ≤12:00 y salida ≥13:00);
  laboradas = brutas − almuerzo. Filtros: presets Hoy/Semana/Mes + rango
  libre (tope 120 días), persona y proyecto. Export CSV (BOM, Excel) y
  PDF imprimible sin emojis. Carga por getCloud de todas las quincenas del
  rango (quincenasDeRango). Tolerancia subida a 15 min (TOLERANCIA_MIN en
  HRModule — aplica a reloj, ficha y tardanzas a la vez).
  **NO REQUIERE MARCAJE (24-ago-2026)**: `emp.noMarca` (checkbox en la ficha,
  bloque azul junto a payByHour) — para jefaturas y personal que no marca en la
  tablet. Efectos: NO sale en la lista del reloj (`activos` lo filtra), NO
  genera fila de ausente "NO MARCÓ" en Registros, y NO se le sugiere NSP en el
  banner de la hoja de asistencia (`nspSugeridos`). Su día se maneja normal en
  la hoja de GeoTeam.
  **Tablets con UBICACIÓN + ausentes en Registros (21-ago-2026, caso José
  Miguel)**: cada tablet es una sede — `ubicacion` en users.js (oscarpaz =
  PLANTEL, marcaje = ADMINISTRACIÓN; una tablet de proyecto futuro = usuario
  role "marcaje" con ubicacion = short del proyecto). GeoClock estampa
  `mark.ubicacion` al marcar. En Registros, los ACTIVOS asignados por
  cuadrilla a una sede con tablet que no marcaron en un día CERRADO donde la
  tablet sí operó aparecen como fila NO MARCÓ/NO MARCÓ con sus ➕ de marcaje
  manual (`proyectoConTablet`, matching sin acentos por `includes`). Si nadie
  marcó ese día, no se inventa nada.
  **Corrección manual + NO MARCÓ (18-ago-2026, caso Ariel)**: el día cierra
  11:59 PM — en días CERRADOS la celda sin marca muestra badge rojo
  "NO MARCÓ"; regla de negocio: día cerrado SIN ENTRADA = NO SE PRESENTÓ
  (el reloj no fabrica filas de ausentes; el NSP se marca en la hoja de
  GeoTeam). `puedeCorregir` (admin/coordinador/tesoreria/asistente_compras =
  Gerson, Carolina y Ana; Oscar y marcaje NO) habilita: ➕ en la celda
  NO MARCÓ (modal precargado), botón global "✍️ Marcaje manual" (morado) y
  🗑 SOLO sobre marcas manuales (confirm con la justificación original).
  Mark manual: {manual:true, tarde:false, firmaId:null, justificacion,
  editadoPor, historial:[{accion:"entrada/salida colocada MANUALMENTE (el
  colaborador no marcó)", por, justificacion, fecha, at}]} — justificación
  OBLIGATORIA (≥3 chars), dup-check empId+fecha+tipo contra getCloud, badge
  morado "MANUAL" en Registros (tooltip: quién + por qué), la justificación
  sale en CSV (columna "Manual / Justificacion") y PDF ("(manual)" + nota).
  Los manuales siembran asistencia igual que un marcaje normal (initialData
  filtra por tipo==="entrada") y al ser tarde:false jamás generan tardanza.
  Si funciona en plantel esta quincena, la siguiente se agrega a proyectos.
  **EN USO REAL desde el 19-ago-2026** (10+ marcajes/día en plantel y oficina).
  **Minutos tarde desde la TOLERANCIA (19-ago-2026, pedido de Gerson)**: el
  atraso se cuenta desde que VENCE la tolerancia, no desde la hora de entrada
  — horario 8:00 + 15 min → marcar 8:20 son **5 min tarde** (antes decía 20).
  Helpers en HRModule: `horaLimiteH(e)` (= horaEntradaH + TOLERANCIA_MIN/60) y
  `minTardeDe(hora, horarioEntrada)`. Aplicado en TODO lo que cuenta atraso:
  reloj (mensaje + mark.minTarde), Registros, descuentoDe de tardanzas,
  PayrollGen, dayValueFor y calcCostoMO. Los marcajes viejos se RECALCULAN al
  vuelo desde hora+horarioEntrada (no se migran datos).
  **Detalle/edición de marcaje (19-ago-2026)**: en Registros la hora es
  clickeable → modal con datos, puntualidad, explicación, decisión de RRHH,
  firma e HISTORIAL. `puedeCorregir` habilita "✏️ Corregir este marcaje":
  cambia hora (y comentario en salidas) con justificación OBLIGATORIA, recalcula
  tarde/minTarde, avisa si el marcaje deja de ser (o pasa a ser) tardanza, y
  todo queda en `historial` [{accion, por, justificacion, fecha, at, antes}].
  Guardado con getCloud + verify. Chips: tarde APROBADA verde / DENEGADA rojo /
  pendiente ámbar (GeoClock LEE gc-tardies, sigue sin escribirla), MANUAL morado,
  ✎ con cambios. Leyenda "CÓMO LEER" arriba de la tabla; CSV con columna
  "Estado tardanza" y PDF con el estado en color.
- `SafetyModule.jsx` (GeoSafety) — EPP: catálogo con carrito estilo Amazon
  (ítems con foto/tipoEpp/descripción; requisición reparte un ítem entre
  VARIOS colaboradores de hr-emps5 con cant+motivo c/u: primera_vez/perdida/
  danio), inventario, proveedores (Chispa Safety, Larach, La Mundial, Summit,
  Infra, Amazon), Descuentos planilla (pérdidas → deducir, marca "deducido").
  Pestaña **Por comprar (PO)** (`ep-pos`): faltantes de stock → orden de
  compra con PDF agrupado por proveedor (crearPo con merge getCloud; el
  disponible descuenta lo comprometido en otras reqs abiertas). Reqs
  editables por admin (EditReqFormImpl; saveReqEdit merge que respeta estado
  de la nube y resetea deducido si cambia persona/motivo). Ítems con TALLA
  (solo camisa/botas). Dotación agrupada por proyecto según la última
  asistencia de GeoTeam (attAssign, shorts normalizados como resolveShortHR)
  + grupo JORNAL. GeoSafetyScene: paisaje SVG decorativo al pie (BG-20 +
  figuras con EPP).
  Pestaña **Dotación**: KITS POR PUESTO (const PUESTOS) — ingeniero (casco
  blanco+chaleco khaki, sin camisa/botas: no se proveen), operador_dg (casco
  anaranjado+polo negra, SIN guantes), operador_dp (casco anaranjado+camisa
  amarilla+guantes), ayudante/técnico (casco amarillo+camisa anaranjada),
  ayudante_concreto (=ayudante+opcionales látex/KN95/overol), mecánico (casco
  azul+guantes_mecanica), soldador (kit especial: careta/delantal/polainas/
  mangas/capucha — Kevin Hernández y Norman SUB), tornero (carnaza/esmerilar/
  lumbar/orejeras — Moisés SUB), visita (casco verde neón + chaleco azul vía
  chalecoColor, solo esos 2), oficina (sin EPP, excluido de KPIs). Jeans
  default en todos. "Braga de cuello" = tipoEpp `cubrenucas` (solo cambió el
  label). Avatar EppFigure SVG por puesto (color de casco + estilo
  de camisa; tiene=color, falta=punteado). autoPuesto: SEED_PUESTOS por nombre
  (listas DG/DP de Gerson) + keywords de position; override manual en
  `ep-puestos` (selector en la ficha). inferTipo(nombre) resuelve items/líneas
  viejas sin tipoEpp. KPIs solo personal de campo. Keys: `ep-*`.
  **Flujo req → logística (ago 2026)**: estados pendiente→aprobada→envio→
  `logistica`→entregada. "Enviar a logística" (enviarALogistica, idempotente)
  crea despachos en `lg-despachos` (UNO POR PROYECTO, source:"epp",
  sourceEppReqId, campos string obligatorios del form de GeoLogistics) para
  el kanban de Oscar; recogida en oficina administración. LogisticsModule.
  syncEppReq: al marcar entregado/cerrado TODOS los despachos de la req →
  req pasa sola a entregada (guard estado==="logistica"). eliminarReq borra
  también sus despachos. Escape "Marcar enviada (sin logística)".
  Pestaña **Mis pedidos** (residentes Oscar/Christian): sus reqs
  (solicitante===userName) con timeline + chips de despachos; refresh de
  ep-reqs/lg-despachos en window focus.
  **Dotación MANUAL (`ep-dota`, ago 2026)**: {empId:{tipo:{tiene,fecha}}} —
  el tiene/falta se marca A MANO en la ficha (toggle + fecha de recepción
  opcional, input date uncontrolled a propósito); las reqs entregadas ya NO
  marcan dotación, quedan como "Historial de entregas" en la ficha. Saver
  sDota con merge profundo getCloud por persona+tipo.
  Footer créditos "Lic. Gerson & Ing. Nanu · Capitel Group".
  ⚠ Forms (ItemFormImpl/ProvFormImpl) viven a NIVEL DE MÓDULO — definirlos
  dentro del componente causa remount y pérdida de estado al subir fotos.
  CartModal/FichaModal se renderizan como llamada `{CartModal()}`, no JSX.
- `GeoCostModule.jsx` (**GeoCost — Central de Costos por Proyecto, 9-sep-2026**)
  + `geocost-calc.js` (lógica PURA, sin React ni store) + `geocost-pdf.js`
  (Ficha de proyecto y Reporte de costos con jsPDF) + `geocost-forms.jsx`
  (PresupuestoForm / MovilizacionForm / MovilizacionDetalle / AjustesTasa, a
  nivel de módulo) + `geocost-ui.jsx` (primitivas Input/Select/Btn/Chip/
  Modal/Vidrio + fmtUSD/fmtL/fmtFecha + colores C_*). Roles: admin, costos,
  tesoreria, gerencia (solo lectura), compras_ops (16-sep-2026: Arturo entra
  SOLO para cargar/editar presupuestos — ver más abajo). Modelo APROBADO por Gerson tras 10
  preguntas de descubrimiento (no re-litigar): presupuesto en **USD** (así lo
  pasa el PM), compras en L, UNA tasa global editable en el módulo
  (`cc-config.tasa`, hoy 27.00; el chip "L 27.00 / $" del header la abre);
  solo proyectos NUEVOS empezando por VILLA SAN MIGUEL (presupuesto cargado
  el 9-sep con la `PLANTILLA_VILLA_SAN_MIGUEL`: 14 partidas = $175,075.32);
  **Comprometido** = solicitud `validado`, **Ejecutado** = `pagado|finalizado`;
  repuestos caen al proyecto de la solicitud (partida por defecto la de
  módulo `maquinas`); mano de obra BRUTA con la fórmula de GeoTeam
  (`calcCostoMOPuro` es PORT FIEL de `calcCostoMO` + HE quincena vencida —
  `horaLimiteH`/`HORARIOS`/`TOLERANCIA_MIN`/`hoyTegus` están DUPLICADOS como
  espejo para que Node pueda testear el archivo: **si cambian en HRModule,
  cambiar acá**); sin cargas patronales, sin contrato marco, sin avance
  físico (los reportes solo muestran % del presupuesto consumido). La Central
  NO duplica registros: compras/repuestos/MO se leen en vivo (SOLO
  `store.getCloud`, nunca `store.get`) y se clasifican por `partidaId`; lo
  único propio son presupuestos, movilizaciones y la tasa.
  **Partidas**: `{id, categoria (6 del PM: Generales, Materiales, Personal,
  Equipos, Servicios subcontratados, Otros), nombre, unidad, cantidad, pu,
  monto, modulo}` con `modulo` ∈ compras | maquinas | mo | movilizacion |
  libre (libre aparece en compras Y máquinas). `monto = cantidad×pu` si ambos
  > 0. Lo que no tiene partida cae a **"Por clasificar"** (cuenta en los
  totales del proyecto, no en ninguna partida); reclasificar (admin/costos/
  tesoreria) escribe `partidaId` + audit `partida_reclasificada` en
  cp-/mq-purchases con getCloud → map por id → set → verify (nunca el array
  local).
  **Movilizaciones** (pestaña propia; solo Gerson crea la "Solicitud de
  fondos" como el correo: origen → destino, renglones Combustible/Peajes/MO
  conductor/Imprevistos, total, "acreditar a"): Solicitada (gris) → Carolina
  **Recibida** (azul) → adjunta comprobante (`cc-file-<id>`) → **Acreditada**
  (verde). Solicitada/Recibida = comprometido; Acreditada = ejecutado.
  Cancelar/Eliminar solo admin con confirm (eliminar solo solicitada/
  cancelada). Código `MOV-YYYY-NNNN`.
  **Vistas**: Dashboard (tira KPI + tarjeta por proyecto con anillo carbón=
  ejecutado / naranja=comprometido y mini barras por categoría; carga animada
  `dashAnim` por [sec, loaded]; anillos/barras son FUNCIONES), Proyectos
  (cajitas → detalle con ficha, Por clasificar, partidas por categoría con
  barra doble, Movimientos con filtros y Select de reclasificación), botones
  **Ficha PDF** (réplica de la ficha que Gerson armaba a mano: solución,
  cliente, código, fechas, barra de duración, maquinaria, materiales
  recurrentes) y **Reporte PDF** (KPIs, tabla por partida, movimientos).
  Sobregiro NO bloquea: chips "80 % +" / "Sobregiro" (semaforoDe).
  **En GeoShopping/GeoMachinery** (solo cuando el proyecto tiene presupuesto
  activo — si no, el form es IDÉNTICO a antes): Select "Partida del
  presupuesto *" (optgroup por categoría; el `Select` local ganó soporte de
  `{group, options}`), línea "Disponible: $ · L", y si el monto (en USD a la
  tasa) supera el disponible → aviso naranja + `sobregiroJustificacion`
  obligatoria (≥ 5 chars). El módulo lee cc-presupuestos/cc-config best-effort
  con getCloud al cargar y en el refresh. DetailView muestra la partida.
  **Dashboard v2 (10-sep, "quiero gráficas de barras de TODOS los proyectos
  en la misma gráfica")**: tira KPI → fila `minmax(0,2fr) minmax(0,1fr)` con
  "Por proyecto" (barras VERTICALES agrupadas por presupuesto activo:
  presupuesto gris `GRIS_BARRA` · comprometido naranja · ejecutado carbón;
  eje Y con 4 guías y techo redondo `niceMax`; valores `fmtCorto` encima —
  se ocultan si la barra mide < 14px o choca con la vecina; click en el
  grupo abre el proyecto; > 6 proyectos scrollea horizontal DENTRO de la
  tarjeta) y "Por categoría" (barras dobles agregando `resumen.categorias`
  de toda la cartera, orden fijo `CATEGORIAS`); debajo "Gasto por mes —
  últimos 6 meses" (apiladas carbón+naranja sumando `resumen.porMes`) y las
  tarjetas por proyecto con anillo (Gerson: "me encanta") quedan igual.
  Helpers a nivel de módulo: `fmtCorto` ($ 850 · $ 31.5k · $ 175k · $ 1.2M),
  `niceMax`. Todo son FUNCIONES dentro del render con `dashAnim`/`reduceMotion`.
  **Dashboard v3 (11-sep, Gerson: "solo quiero 3, no más — el de barras, la
  ruedita por proyecto y el gasto por mes; la línea de Presupuesto/
  Comprometido/Ejecutado no hace falta porque solo es de San Miguel")**: UNA
  fila `minmax(0,1.35fr) minmax(0,1fr) minmax(0,1fr)` con `grafProyectos()` ·
  las tarjetas con anillo (una por presupuesto, apiladas en la columna del
  medio) · `grafMeses()` (H 200). Se RETIRARON la tira KPI, "Por categoría",
  `kpi()`, `cartera`, KPI_NUM/KPI_SUB e imports `resumenCartera`/`CATEGORIAS`
  del módulo. En tablet (768-1100px) las 3 columnas quedan apretadas — si
  Gerson lo ve en iPad, pasar a 2+1.
  **Movilizaciones con PROVEEDOR (11-sep)**: el botón es **"+ Registrar
  movilización"**; el form arranca con dos pills **De nosotros / Con
  proveedor** (`TIPOS_MOV` en geocost-calc; `mov.tipo` "propia"|"proveedor",
  registros viejos sin `tipo` = propia). Con proveedor: Proveedor* (datalist
  de `cp-providers`, texto libre), Monto L*, N° de cotización, y el bloque
  bancario se titula "Pagar a" pre-llenado con el proveedor; se guarda UN
  renglón "Servicio de movilización — <proveedor>" y `total = monto` para
  que `movimientosMovilizaciones`/resúmenes/PDF sigan igual; campos aditivos
  `tipo`, `proveedor`, `cotizacion` en cc-movilizaciones. Lista: chip
  "Proveedor" + "Pagar a: X"; filtro Todas · Nuestras · Con proveedor
  (`movTipo`); detalle muestra Proveedor/cotización en vez de Conductor.
  Gerson avisó que las movilizaciones se MUDARÁN a GeoLogistics cuando ese
  módulo se rediseñe (hoy viven acá a propósito).
  **Revisión adversarial aplicada (9-sep, 7 lentes + verificación cruzada)**:
  `sP` de AMBOS módulos RESCATA la reclasificación hecha en GeoCost antes de
  mergear (si la nube trae entradas de audit `partida_reclasificada` que la
  fila local no tiene, adopta `partidaId`/`sobregiroJustificacion` y suma esas
  entradas) — sin eso, el próximo pago de Carolina con la pestaña abierta
  desde antes borraba la partida en silencio y el verify semántico no lo veía;
  `cambiarEstadoMov` valida la transición contra el estado REAL de la nube
  (`DESDE_MOV`) porque los perms se calculan con el estado local del modal;
  `adjuntarComprobante` ya NO borra el `cc-file-*` si la falla fue del verify
  y la nube ya lo referencia; el tope de archivo es 2 MB (el empírico de
  cp-file-*, no 8); `fmtFecha` trata la medianoche UTC como fecha pura (paidAt
  salía un día antes en Honduras); `movimientosMO` deduplica hr-atts2 por
  company|periodo|quincena quedándose con `lastSaved` más nuevo (espejo de
  statsDeMes); partida huérfana (borrada del presupuesto) ya no pasa la
  validación ni finge sobregiro, y un presupuesto sin partidas elegibles para
  ese módulo NO bloquea el form; `customProjects` viaja al cálculo del
  disponible (alias legacy tipo PLANTEL mezclaban proyectos); la duración es
  la misma en pantalla, form y PDF (9-sep→14-oct = 35 días); las raíces de
  sección de GeoCost llevan `gridTemplateColumns: minmax(0,1fr)` (la tabla de
  Movimientos estiraba TODA la vista a 1124px en el teléfono); `cc-file-` se
  agregó a SKIP_LOCAL_PREFIXES y EVICTION_PRIORITY_PREFIXES de supabase.js.
  **GeoMachinery SIN Por coordinar (25-nov-2026, Gerson: "desde que la Lic. pague, que pasen de una a Accounting; Fernando coordina él solo, no ocupa logística")**: `cierreServicioAlPagar` (abonos.js) cierra TODA compra MAQ- pagada (`esCompraMaq` por código; pago normal y último abono) igual que su "Cerrar sin logística": `deliveryStatus: "cerrado"`, `delivery.cerradaSinFicha`, `closedBy: "Automático al pagar (GeoMachinery)"`, audit `closed_no_logistics` → cae directo en Accounting · Por cerrar. Ese día se pasaron así las 56 que estaban en Por coordinar (MAQ-2026-0001 se quedó: tiene despacho entregado).
  **ÍTEMS DEL PRESUPUESTO en las solicitudes (25-sep-2026, pedido de
  Gerson)** — "solo se debería comprar lo que está en la receta del pastel
  que me pasa el PM". Caso real: MAT-2026-0422 (Torre Adobe) traía tubo PVC
  4" + poliducto negro, que en el presupuesto son partidas DISTINTAS, y una
  solicitud solo podía ir a UNA partida. Ahora una solicitud lleva
  `lineas: [{id, partidaId, categoria, nombre, unidad, cantidad, monto}]`
  (campo ADITIVO en cp-purchases; nombre/unidad van COPIADOS del presupuesto
  al guardar). `monto` es el de la cotización; el TOTAL que manda sigue
  siendo `amount` (lo que paga Tesorería): `repartirLineas` (geocost-calc)
  le da a cada partida la PROPORCIÓN de su ítem — así el ISV, el flete o un
  descuento se reparten solos, y el último ítem se lleva el redondeo para
  cuadrar al centavo. `movimientosCompras` emite UN movimiento por ítem (id
  `<compraId>::<lineaId>`, `dividida: true`); sin `lineas` válidas la compra
  sigue como antes con su `partidaId` único (compatibilidad total).
  `partidaId` se sigue llenando con la partida de MÁS plata (para lo que aún
  lee una sola). Componente compartido **`src/lineas-presupuesto.jsx`**:
  `LineasPresupuesto` (pills de categoría con las que tiene el presupuesto →
  "+ Agregar ítem de X" → select SOLO con los ítems de esa categoría,
  cantidad con la unidad del PM, monto L; disponible por ítem y aviso si lo
  pasa; suma de ítems y aviso si difiere del total), `evaluarLineas`,
  `errorLineas`, `lineasParaGuardar`, `descripcionDeLineas`,
  `lineasIniciales` y `DividirItemsModal`. Se usa en: (1) **form de
  solicitud** de GeoShopping cuando el proyecto tiene presupuesto con ítems
  comprables (si no, el form es IDÉNTICO a antes, texto libre) — el textarea
  pasa a "Detalle adicional (opcional)" (`detalleExtra`) y `description` se
  ARMA con los ítems ("5 Lance × Tubo PVC…", un renglón por ítem) + ese
  detalle; al editar una VIEJA de texto libre, su descripción original cae
  en el detalle para no perderse; (2) **Corregir compra pagada** (Gerson/
  Christian) — reparte en ítems SIN tocar la descripción ni el pago;
  (3) **GeoCost → Movimientos**: enlace "Dividir en ítems" / "Editar ítems"
  bajo la partida de cada compra de GeoShopping (`guardarItems`: getCloud →
  map por id → set → verify, audit `partida_reclasificada`, que `sP` de
  GeoShopping RESCATA junto con `lineas`). Las filas ya divididas muestran
  el nombre de la partida (no el select de reclasificar). Los ítems de
  Personal (módulo `mo`) no se ofrecen: la MO sale de GeoTeam. Sobregiro:
  por partida, sumado; UNA justificación por solicitud. ⚠ **GeoMachinery NO
  tiene ítems todavía** (sigue con una partida; "Dividir" solo aparece en
  compras de GeoShopping porque el `sP` de GeoMachinery no rescata `lineas`).
  **SUSTITUTOS — "Es otro material" (30-sep-2026, caso Villa San Miguel)**: el
  presupuesto se hizo para colar pilotes con concreto premezclado
  subcontratado, pero por operación se cambió a fabricarlo con el Fiori
  propio (cemento, arena, grava). Diseño pidió que eso siga bajando de la
  partida "Concreto premezclado…", pero la descripción le decía a la Lic.
  Carolina "concreto premezclado" cuando se compraba arena. Cada ítem de
  `LineasPresupuesto` trae el enlace **"Es otro material"** → caja ámbar con
  "Qué se compra realmente" + Unidad + Motivo (opcional); la unidad junto a
  la cantidad pasa a ser la del material real. Se guarda en la línea como
  `sustituto: {nombre, unidad, motivo}` (ADITIVO); `nombre`/`unidad` de la
  línea siguen siendo los de la PARTIDA (GeoCost los usa). `descripcionDeLineas`
  escribe lo REAL ("32 m3 × Arena de río"); helpers `nombreRealDe` /
  `unidadRealDe`. `errorLineas` exige el nombre real si se marcó. En el
  detalle de la solicitud: nombre real + chip ámbar "Sustituto" + "se carga
  a: <partida> — <motivo>"; en GeoCost el movimiento lleva `sustituto: true`
  (chip "Sustituto" en Movimientos) y el detalle "sustituto de: <partida>".
  El detalle muestra la descripción con `pre-line` (antes salía todo pegado
  en un renglón). `sP` rescata también `description`/`detalleExtra` cuando la
  entrada de audit `partida_reclasificada` trae `ajustaDescripcion: true`.
  La MAT de ICMOVA (Villa San Miguel, L 57,120) se corrigió en la nube el
  30-sep: Gravín 3/8 (L 27,520, con ISV) y Arena de río (L 29,600, exento),
  32 m3 cada uno, como sustitutos del concreto premezclado. A futuro Gerson
  quiere "materiales permitidos" por partida en el presupuesto (aún NO).
  **P.U. REAL por ítem (26-oct-2026)**: `precioUnitarioReal(movs)` en
  `resumenPresupuesto` = (comprometido + ejecutado) ÷ cantidad comprada, solo
  de las líneas con cantidad en la unidad de la partida (`cantidadPartida`;
  sustitutos y líneas manuales no cuentan). En Proyectos sale "Real $ X /
  unidad (±N %)": verde igual o abajo del P.U. del PM, rojo si va +3 % arriba.
  Partida alimentada con SUSTITUTOS (se fabrica: concreto del Fiori en Villa
  San Miguel) → no se calcula de las compras (`fabricada`); el costo sale de
  la ficha de costo: "Poner costo real" (admin/costos/compras_ops) guarda
  `puRealManual` (USD) + `puRealFuente` en la partida (`guardarCostoReal`,
  solo toca esa partida sobre la nube fresca) y manda sobre el cálculo. VSM
  concreto = $161.90/m³ (ficha Fiori oct-2026). El 26-oct se corrigieron en
  la nube MAT-2026-0513/0579/0581 (decían 480/1/200 m³ de concreto; eran
  480/480/200 bolsas de cemento) → sustitutos, misma partida.
  **PARTIDAS AGREGADAS DESPUÉS (25-nov-2026, Gerson)**: campo ADITIVO `partida.agregada {at, por, motivo}` → chip ámbar "Agregada después · <motivo>" en el detalle de GeoCost y "Agregada después" en la receta de GeoSupply. Torre Adobe: por cambio de diseño se sumaron Varilla No.9 lance de 6m (100) y No.11 lance de 12m (100), con P.U. sacado POR METRO del lance de 9 m de la misma varilla ($42.59 y $95.95, nota "confirmar con el PM"); el presupuesto pasó a $190,267.58. La #9 de 6m NO existe en el mercado: se compra en lances de 12 m y se parte (1 = 2 de 6 m; nota en la partida). MAT-2026-0657 (SOGESA, 35 lances de 12 m, L 48,742.75, estaba en Por clasificar) se pasó a esa partida como 70 lances (línea con `conversion {compradas, unidad, factor: 2}` y `cot` para que el lector la recuerde): Real $25.79 / lance de 6 m. El form de presupuesto ahora CONSERVA lo que no edita de cada partida (`agregada`, `puRealManual`…; antes lo botaba al guardar).
  **Dashboard v4 (25-sep-2026)**: la columna del medio (una tarjeta con
  anillo POR proyecto, apiladas) no escalaba — "ahorita son 2 pero serán
  más" — y con nombres largos el título se encimaba con el anillo. La
  reemplaza `ruedaProyectos()`: UNA dona "Gastado por proyecto" (cada tajada
  = EJECUTADO de un proyecto, `PALETA` carbón/naranja/grises, total al
  centro) + la lista de proyectos debajo (scrollea dentro de la tarjeta) con
  su monto, su % del total y "N % de su presupuesto"; click abre el proyecto.
  **Unidades (25-sep-2026)**: el form de presupuesto traía "Global"
  pre-llenado en cada partida nueva y las 51 de Torre Adobe quedaron en
  "Global" aunque el PM las manda en Lance, Cubeta, Rollo, m… — ahora la
  unidad nace VACÍA y `UNIDADES` (sugerencias del datalist, texto libre)
  suma las del PM. Datos de Torre Adobe corregidos directo en la nube el
  25-sep con las unidades del presupuesto de ingeniería (37 de 51; las 14
  que no se veían en las capturas quedaron en blanco para llenarlas a mano)
  y su partida de mano de obra pasó de módulo `compras` a `mo` (la MO de
  GeoTeam caía en "Por clasificar"). En Proyectos la partida se lee "95
  Lance · P.U. $ 5.03".
  **VARIAS SOLUCIONES en un presupuesto (25-sep-2026, caso Aurea Edificio
  Corporativo 2da Etapa, HR-20-3-22)**: el PM manda algunos presupuestos
  divididos por SOLUCIÓN (1. Muro anclado · 2. Pantalla de pilotes · 3.
  Anclajes activos · 4. Otros), cada una con sus categorías, y el MISMO ítem
  se repite en varias con su propio monto. Campo ADITIVO `partida.solucion`
  (texto; vacío = presupuesto de una sola solución, que se ve y funciona
  igual que antes). Helpers `solucionesDe(pres)` / `tieneSoluciones(pres)`.
  PresupuestoForm: check "El proyecto tiene varias soluciones" → columna
  Solución (datalist con las ya usadas; "+ Partida" copia la de la fila
  anterior) y subtotal por solución; con el check, toda partida DEBE tener
  solución. Partidas en **$0 con nombre SÍ se aceptan** (antes el form las
  rechazaba): así vienen los "Materiales (CLIENTE)" del PM — nota "Material
  del cliente". `resumenPresupuesto` devuelve `soluciones: [{solucion,
  ...pct, categorias}]` y el detalle de GeoCost agrupa solución → categoría
  → partida con pills "Todas las soluciones / Muro anclado · 12 %…"
  (`solFiltro`). `opcionesPartidas` rotula los grupos "Solución ·
  Categoría". **MO con varias partidas `mo`** (una por solución): la MO de
  GeoTeam es por PROYECTO, así que se reparte PROPORCIONAL a lo que cada una
  presupuestó (el detalle del movimiento dice "Muro anclado: 69 %").
  En la solicitud (`LineasPresupuesto`) primero se elige la SOLUCIÓN (pills
  carbón), después la categoría y el ítem; la línea guarda `solucion`.
  Aurea 2da Etapa se cargó el 25-sep directo en la nube, TAL CUAL el PM: 88
  partidas, $238,382.87 (71,905.38 + 111,746.03 + 40,221.95 + 14,509.51 —
  cuadrado al centavo), incluye los materiales del cliente en $0 y la
  "Recarga acetileno" repetida de Anclajes activos ($30.28, así viene; por el
  precio parece oxígeno). Varilla #11 G60: cantidad 30.612657 Ton para que ×
  1,050 dé exacto $32,143.29. El PM usa tasa 26.89; GeoCost la global 27.
  Torre Adobe (mismo día): las 14 unidades que faltaban completadas y los 5
  materiales importados pasados de "Otros" a Materiales.
  **Acceso de Arturo/Christian a presupuestos (16-sep-2026, pedido de
  Gerson)**: `puedeEditarPresupuesto` pasó de `isAdmin` a
  `isAdmin || isCostos || isComprasOps` — Arturo (rol `compras_ops`, antes
  SIN acceso al módulo) entra ahora a GeoCost solo para cargar/editar
  presupuestos de proyecto; Christian (rol `costos`) ya entraba pero antes
  no podía tocar presupuestos, solo reclasificar. Tasa de cambio
  (`puedeTasa`), crear/recibir/acreditar movilizaciones y reclasificar
  partidas **NO cambiaron** — siguen exactamente como estaban (admin para
  tasa y movilizaciones; admin/costos/tesoreria para reclasificar).
- **EVALUACIONES POR EQUIPO — ESCONDIDAS hasta terminar (`EVALUACIONES_ABIERTAS = false` en evaluaciones-calc.js; 11-dic-2026, Gerson: "no lo pongas visible para nadie hasta que cerremos todas") (9-dic-2026, Gerson: "que cada jefe evalúe a SU equipo; no puede evaluar a Fernando lo mismo que a Ana")**: solo para el CIERRE DE AÑO 2026 (sin capataces, operadores ni cuadrillas). `src/evaluaciones-calc.js` (pura, `tests/evaluaciones-calc.test.mjs`) + `src/evaluaciones.jsx` (`useEvaluaciones`, `EvaluacionesVista`). Keys **`hr-eval-config`** {equipos [{id, nombre, evaluador (username), evaluadorNombre, plantillaId, miembros [{id, tipo emp|jornal|libre, empId, jornalId, nombre, cargo, plantillaId?}]}], plantillas (si se editan; si no, `PLANTILLAS_BASE`: 12 juegos de 7 criterios con peso), ciclos [{id cierre-2026, estado, fechaLimite "2026-12-16"}]} y **`hr-evaluaciones`** (una por ciclo+equipo+miembro, con los criterios COPIADOS, nota 1–5 por criterio, fortalezas/mejoras/compromisos, borrador|enviada); prefijo `hr-eval` en SKIP_LOCAL_PREFIXES. Nota = promedio ponderado; una nota de 1 o 2 exige comentario; no se envía incompleta. **Calificación por persona** (`calificacionesPorPersona`): promedio de sus evaluaciones enviadas (Neftalí está en DOS equipos: Dr. Edy y Ing. Iglesias). Nadie ve su propia evaluación (ni admin). Dónde: cada jefe en GeoTeam → Mi RRHH → "Evaluar a mi equipo" (con lo que le falta y la fecha límite); admin y tesorería tienen la pestaña **Evaluaciones** (Las que me tocan · Avance · Calificaciones · Equipos · Criterios, fecha límite editable, cerrar ciclo, reabrir). El Dr. Edy entra a GeoTeam SOLO a Mi RRHH (`soloMiRRHH` en users.js, antes `sinModulos`). Equipos cargados en la nube el 9-dic: Gerson → Ana, Óscar, Fernando · Fernando → Magdiel, Ricardo + jornales Redys, Carlos Aguilar, Kevin Euceda, Selvin · Óscar → Jonathan (almacén), motoristas (Dennis, Elvin, José Eduardo Yanes, Junior Cruz, Jorge Castillo), taller (Moisés y Leonardo Escober, Kevin Hernández, jornal Marvin Nahún Espinoza) · Christian → Liliana, Kenia · Dr. Edy → Kathleen, Neftalí y residentes · Ing. Iglesias → Ivonne, Neftalí · Dr. Flores → Iglesias, Carolina, Antonio, Edy, Gerson, Carlos Paz (sin ficha los que no tienen). PENDIENTE (Gerson): pulir los criterios equipo por equipo, y DESPUÉS el correo de RRHH a los evaluadores con un video tutorial corto. **Se abren EQUIPO POR EQUIPO (19-dic-2026)**: `equipo.habilitado = true` en hr-eval-config → a ese evaluador le sale "Evaluar a mi equipo" aunque `EVALUACIONES_ABIERTAS` siga false (`equipoHabilitado`, `equiposDe` solo devuelve los habilitados; la pestaña Evaluaciones del admin sale con `evaluacionesVisibles`). Fecha límite movida al **martes 22-dic**. Criterios APROBADOS: Ana, Óscar, Fernando y Servicio técnico. Habilitado: Servicio técnico (Fernando → Magdiel, Ricardo, Redys, Kevin Euceda; Carlos Aguilar y Selvin fuera por las bajas del 17-dic). Habilitados también Jefaturas (Gerson) y los 3 de Óscar (Almacén: Jonathan + José Andrés Sierra; Motoristas; Taller) con criterios aprobados; plantilla nueva **pl-torno** para Moisés y Leonardo (torneros, `miembro.plantillaId`), pl-taller queda para soldadores. **Lic. Carolina (19-dic-2026)**: equipo nuevo "Operaciones y Finanzas" (evaluador `carolina`, habilitado) → Gerson con **pl-operaciones**, Christian Gallo (sin ficha, tipo libre) con **pl-finanzas** y Fernando con **pl-maquinas-fondos** (su parte administrativa: fondos y pagos de maquinaria). Esos tres juegos llevan **7** preguntas: sin puntualidad (`ESTANDAR_DIRECCION`); el resto sigue con 8. Fernando queda en dos equipos (Gerson y la Lic.): su nota es el promedio. **Contabilidad habilitada (19-dic)**: Christian → Liliana y Kenia con pl-contabilidad reescrita en preguntas (aprobada). **PMO partido en dos (19-dic)**: "PMO · Residentes" (Dr. Edy → Ester, Allan, David, Johan, Óscar Alvarado, Yurien, Melissa, Mauro; pl-residentes aprobada, la 5 es la bitácora de GeoOps) HABILITADO, y "PMO · Planificación y control" (Kathleen → **pl-estimaciones**, Neftalí → **pl-planificacion**, sacadas de sus perfiles de puesto PMO-PP-003/002 del Dr. Edy; aprobadas y HABILITADO el mismo día). pl-control quedó sin uso. **Diseño habilitado (19-dic)**: Ing. Iglesias → Ivonne (pl-diseno, la 4 = instalación y lecturas de inclinómetros) y Neftalí (**pl-dibujo**: dibujo/detallado y apoyo técnico — interferencias y volúmenes de topografía). **Gerencias habilitada (19-dic, la última)**: el Dr. Flores evalúa a Iglesias (**pl-gerencia-diseno**, 5: diseños, ofertas, "ofertas alineadas con la ejecución" —la de los presupuestos, a propósito suave—, apoyo a la dirección, visión), Carlos Paz (**pl-gerencia-estudios**), Edy, Gerson y Christian (**pl-gerencia**: comunicación con el cliente) y Fernando (**pl-gerencia-maquinas**: cuidado de la maquinaria); 7 cada uno. Carolina y Antonio Ocampo salieron del equipo. Todos los equipos quedaron habilitados. Gerson sigue también en el equipo del Dr. Flores (Gerencias). Correo a cada evaluador desde RRHH con la MISMA plantilla ("Buen día, <nombre>:"), solo cambia equipo y personas. **Accesos**: el form ahora deja elegir también al personal por día (guarda `jornalId`, `empId` vacío).
- **SEGURO SOCIAL — IHSS (27-nov-2026, Gerson)**: GeoTeam → Altas y bajas → botón **Seguro Social** (solo admin y tesorería, solo Honduras) → `SeguroSocialImpl` (`src/ihss.jsx`; NO guarda nada en la nube). Cada fin de mes el IHSS manda la planilla pre-elaborada del mes ANTERIOR y da hasta el 30 para devolverla con las BAJAS de ese mes marcadas y las ALTAS del mes EN CURSO en un Word. Se sube el PDF: `leerPlanillaIHSS` (pdf.js, textos con posición) → `parsearPlanillaIHSS` (`src/ihss-calc.js`, pura, `tests/ihss-calc.test.mjs`: período, número patronal → empresa `PATRONOS_IHSS`, una fila por persona — la afiliación a veces repite la identidad —, columna "Fecha y razón de cambio") → `cruzarPlanilla` contra **hr-movs + hr-emps5**: BAJA = no hay ficha activa de esa persona en la empresa y hay movimiento de baja (o ficha inactiva) con último día hasta el fin del mes; una baja por paso a permanente no cuenta (la ficha sigue activa); quien salió ANTES del mes y sigue en la planilla (caso Luis Fernando Benavides, salió el 28-sep y venía en la de octubre; su ficha ya ni existía, solo el movimiento) se reporta con el DÍA 1 del mes ("BAJA 1 DE OCTUBRE DE 2026"); salió después del mes → va en la siguiente; en planilla y sin rastro en GeoTeam → aviso ámbar. `marcarPlanillaIHSS` (`src/ihss-docs.js`, pdf-lib) devuelve el MISMO PDF con el nombre encerrado (borde rojo, relleno amarillo) y el texto en rojo en la columna de cambios, como lo hace Gerson a mano (`BAJAS_<MES>_<SUB|GEO>_IHSS.pdf`). **Altas**: `altasDelMes` (movimientos de alta y fichas con ingreso en el mes siguiente al de la planilla; honorarios y pasos a permanente no van) → `docxAltasIHSS` llena la plantilla `public/plantillas/altas-ihss.docx` (el Word de Gerson con marcadores `{{MES}}`, `{{RAZON_SOCIAL}}`, `{{NOMBRE_PATRONO}}`, `{{DIRECCION}}`; JSZip, dependencia directa desde hoy): identidad con guiones, nombre y puesto en mayúsculas, salario de la ficha SIN bonificación (editable en pantalla), "INGRESO EL 2 DE NOVIEMBRE DE 2026"; con más de 15 altas agrega filas. En pantalla se puede desmarcar, corregir el texto de cada baja y marcar a mano a otra persona de la planilla. ⚠ La plantilla es la de Subterra: para Geotecnica cambia nombre, razón social y dirección, pero actividad, teléfono y riesgo quedan los de Subterra hasta que Gerson mande su Word. Pendiente: adjuntar las identidades escaneadas de las altas. Los archivos que se le generan a mano van en la carpeta `Seguro Social/` (NO se sube al repo).
- `GeoFinanceModule.jsx` (**GeoFinance — cajas chicas, 27-nov-2026**, Gerson: "un enlace del área financiera con el campo") + `geofinance-calc.js` (lógica PURA, `tests/geofinance-calc.test.mjs`) + `geofinance-pdf.js` (Liquidación de caja chica: portada jsPDF + comprobantes y facturas; los PDF adjuntos se unen con pdf-lib). Solo Honduras. **Compras varias y combustible son DOS cajas distintas** (Óscar pide las dos para PLAN-TALLER). Se piden a más tardar el **JUEVES** para la semana que arranca el lunes (`semanaSugerida`, `cierreDeSemana`; después del jueves se envía igual con `fueraDeCorte`). Flujo: `solicitada` → **Christian aprueba** (solo él, puede ajustar el monto con comentario; la caja de Christian la aprueba el admin — `puedeAprobar`) → `aprobada` → la **Lic. Carolina acredita** con fecha, monto y comprobante de transferencia OBLIGATORIO → `acreditada` → el ingeniero **liquida** (lo que sobra se DEVUELVE a la empresa: monto + comprobante del depósito obligatorio; si gastó de más queda anotado `faltante`, sin reposición automática) → `liquidada` → **Contabilidad** cierra cuando todas las facturas están validadas → `cerrada`. **Cajita registradora abierta desde que se PIDE** (`puedeRegistrarGasto`: solicitada/aprobada/acreditada): cada compra con fecha, dónde, qué, N.º de factura, monto y la FACTURA obligatoria (foto con cámara comprimida a 1500 px o PDF ≤ 2 MB en `cp-file-*`); en combustible además vehículo (lg-vehicles), galones y km opcionales (la meta es llegar a medir rendimientos; hoy solo valores). Contabilidad valida u observa (con nota) cada factura conforme se registra, sin esperar el cierre; lo observado lo corrige el dueño aun con la caja liquidada (vuelve a "por validar"); lo validado ya no se toca. Key **`fn-cajas`** (en SKIP_LOCAL_PREFIXES, solo getCloud; shape en la cabecera de geofinance-calc.js; folio `CJ-AAAA-NNNN`; una caja por solicitante + proyecto + tipo + semana); toda escritura = getCloud → fn sobre la caja fresca (valida el estado real) → set → verify. Roles (`ROLES_FINANCE`, `permisosFinance`): piden residentes, Fernando, Óscar (rol logistica), Christian y admin; ven TODO admin (Gerson y el Dr. Flores), tesorería, costos y contabilidad — gerencia NO entra; los demás solo sus cajas. **CIERRE = Liliana (27-nov-2026, Gerson)**: solo `CIERRAN_FINANCE` (`liliana.ramos`) y Gerson cierran la caja; Ariel valida facturas pero no cierra. Toda caja ya acreditada y sin cerrar está **"Por cerrar"** (`estaPorCerrar`, `pendienteDeCierre` → paso liquidar/corregir = depende del ingeniero · validar/cerrar = de Contabilidad; `dias` = días desde el sábado en que terminó su semana, en rojo): chip en las filas, aviso arriba de Mis cajas y pestaña **Por cerrar** (los que ven todo) agrupada POR PERSONA (`porCerrarPorPersona`: cuántas no ha cerrado, monto, atrasadas, qué falta en cada una; Liliana cierra desde ahí). **Gerson (`SUPER_FINANCE` = usuario `administrador`) puede hacer TODOS los pasos** (aprobar cualquiera, acreditar, validar y cerrar) para probar y seguir el flujo — el Dr. Flores y Daniel (también admin) NO. Rol nuevo **`contabilidad`** (GeoFinance + Mi RRHH): accesos `liliana.ramos` (Marlen Liliana Ramos, Subterra) y `ariel.zambrano` (Ariel Zambrano, Jefe de Contabilidad, Geotecnica) creados en gt-usuarios el 27-nov. Pestañas por rol: Mis cajas · Por aprobar · Por acreditar · Facturas · Todas las cajas; circulito en el panel (`pendientesFinance`). **DESGLOSE obligatorio (27-nov-2026, Gerson: "no podés solo pedir el dinero")**: la caja lleva `items [{id, rubro | equipoId/equipoTipo/equipoNombre, monto, nota}]` y `monto` = la suma. Compras varias: un renglón por rubro (`RUBROS_VARIAS`; "Otro" exige decir qué es). Combustible: un renglón por VEHÍCULO (lg-vehicles) o MÁQUINA (mq-machines) con su monto; el mismo selector agrupado sale al registrar cada carga. `detalle` pasó a ser "Notas generales" (opcional). La caja es para la semana COMPLETA (lunes a sábado) y la primera que se pide en el sistema es la del **7 al 12 de diciembre de 2026** (`PRIMERA_SEMANA`; se pide el jueves 3-dic): no se ofrecen semanas anteriores. ⚠ Pendiente: Gerson va a mandar la secuencia actual de las cajas para ajustar; NO baja de GeoCost todavía (no se sabe la partida) y el combustible no alimenta `lg-combustible`.
- `TasksModule.jsx` (**Mis Tareas, 18-sep-2026**) — pedido de Gerson: "que si le
  das click [a TO-DOS] entrés a otra página donde estén todos tus to-dos; una
  herramienta para que TODOS los colaboradores organicemos nuestras tareas CON
  FECHA, para planificarnos mejor". Módulo propio en MODULES (id `tareas`,
  abierto a todos los roles menos la tablet `marcaje`) + atajo desde el título
  de la tarjeta TO-DOS de la bienvenida (`onAbrirTareas` → cierra la bienvenida
  y entra al módulo). MISMA key que la tarjeta: **`gt-todos-<username>`** — a
  propósito, los pendientes viejos aparecen sin migrar nada y lo que se agrega
  en un lado se ve en el otro. Campos nuevos ADITIVOS: `fecha` (YYYY-MM-DD),
  `doneAt`; una tarea vieja sin fecha cae en "Sin fecha". Vistas: Todas · Hoy ·
  Esta semana (lunes→domingo) · Hechas, agrupadas por día. Una tarea con fecha
  pasada se pinta de ROJO clarito con "Atrasada N días" (misma semántica y
  colores que "Vencida" de GeoShopping). El guardado usa el patrón robusto
  (getCloud + rescate de lo que agregó el otro dispositivo + verify), no el
  best-effort de la tarjeta. Las fechas se comparan como STRING YYYY-MM-DD con
  partes locales — `new Date("2026-09-18")` es medianoche UTC y en Honduras
  devolvía el día anterior.
  **PRIORIDAD "!" (17-nov-2026, sugerencia del buzón vía Jonathan)**: campo
  ADITIVO `prioridad: true` + `prioridadAt` en `gt-todos-<user>`. En la
  tarjeta TO-DOS de la bienvenida cada pendiente trae un "!" (se asoma al
  pasar el mouse; en pantallas táctiles se ve tenue): tocarlo lo pinta de
  naranja con un "pop", la fila se tiñe y SUBE arriba de todo deslizándose
  (FLIP con `el.animate`, respeta reduced-motion; `TODO_CSS` en App.jsx).
  Orden: prioritarias (la última marcada arriba) → pendientes → hechas; el
  título muestra el chip "! N". En Mis Tareas: botón "!" en cada fila, grupo
  "! Prioridad" arriba de "Todas", pill "Prioridad !", cifra "con prioridad"
  y dentro de cada fecha las prioritarias van primero.
- `GeoSupplyModule.jsx` (**GeoSupply — Solicitudes de material, 2-oct-2026**)
  + `geosupply-calc.js` (lógica PURA, testeada: `npm test` →
  `tests/geosupply-calc.test.mjs`, node:test). Del residente a la aprobación:
  residente pide ítems de la receta (cc-presupuestos) → Almacén (Óscar,
  `logistica`) revisa stock → Compras (Ana) cotiza → Coordinador (Gerson)
  aprueba → la cotización aprobada cae como BORRADOR en GeoShopping y Finanzas
  solo completa condición de pago / fecha / "Va a" / cierre contable.
  Reemplaza la solicitud que hoy se hace en GeoControl (no se integra).
  **Decisiones aprobadas en la Fase 0 (no re-litigar)**: (1) el borrador en
  cp-purchases mantiene `status:"borrador"` + marca `origenSupply {requestId,
  quoteId, folios, aprobadoPor, aprobadoAt, tasaCambioUsada, avisos}` — todo lo
  que hoy excluye borradores lo sigue excluyendo; GeoCost lo contará como
  comprometido por la marca (Fase 4); (2) el corte se nombra **"Corte 40 ·
  2026"** (semana ISO) con "lun 28 sep – vie 2 oct" debajo, id `C40-2026`;
  (3) rol nuevo `residente`: SOLO GeoSupply + Mis Tareas, nunca GeoShopping;
  los residentes se crean desde **GeoTeam → Accesos**; (4) empresa del
  borrador = la del proyecto base, si no "geotecnica" (Finanzas confirma);
  (5) las automatizaciones por hora NO escriben nada: `estadoEfectivoLinea`
  trata una línea en revisión de almacén como "por cotizar · sin revisión"
  pasado el martes 15:00 (no hay servidor), y el estado se escribe cuando
  Compras actúa; (6) urgentes existen, se saltan el corte, pero cada una la
  aprueba Gerson y se mide en rojo; (7) Finanzas (costos/compras_ops/
  tesoreria) y gerencia entran SOLO LECTURA.
  **Keys**: `sp-solicitudes` (una por solicitud con sus `lineas[]` adentro:
  `{id, folio SUP-AAAA-NNNN, projectCode, residente (username),
  fechaRequeridaObra, corte{anio,semana}, urgente, justificacionUrgencia,
  estado, lineas[{id, partidaId, materialCode?, descripcion, unidad,
  cantidad, fueraPresupuesto, justificacion, excedeSaldo, estado,
  despachadoAlmacen, aCotizar, cantidadComprada, quoteIds[], motivoRechazo}],
  audit[]}`), `sp-cotizaciones` (`{id, folio CTZ-AAAA-NNNN, requestId,
  projectCode, providerId, provider, numeroProveedor, pdfFile, totalDeclarado,
  incluyeISV, condicionPago, lineas[{requestLineId, cantidad, parcial, puLps,
  justificacion}], estado, aprobadoPor, aprobadoAt, comentario,
  tasaCambioUsada, purchaseId, audit[]}`), `sp-config` (CONFIG_DEFAULT:
  cortes martes 12:00 / martes 15:00 / viernes 12:00, llegada mar–jue,
  semáforo 3 %/10 %, tolerancia L 1, `cierrePorProyecto`), `sp-file-<id>`
  (PDFs; en SKIP_LOCAL_PREFIXES). Bitácora = `audit[]` dentro de cada entidad
  (mismo patrón de cp-purchases), no una key aparte.
  **Estados** (geosupply-calc): solicitud borrador → enviada → en_proceso →
  completada / cancelada (`estadoCabecera` derivado de las líneas;
  `puedeCancelar` solo antes de que almacén toque algo). Línea: nace en
  `pendiente_coord` (fuera de presupuesto / excede saldo / urgente) o en
  `revision_almacen`; → `despachada_almacen` | parcial (despachado + resto a
  `por_cotizar`) | `por_cotizar` → `cotizada` → `comprada` (al aprobar la
  cotización; `cantidadComprada` acumula, así una cotización PARCIAL deja el
  resto pendiente) | `rechazada` (motivo obligatorio). `aplicarAccionLinea`
  valida cada transición. Cotización: borrador → enviada → aprobada /
  devuelta / rechazada. `saldoDePartida` = cantidad presupuestada − ítems de
  cp-purchases que consumen (validado/pagado/finalizado o borrador con
  origenSupply) − líneas activas no rechazadas (cantidad − cantidadComprada).
  `evaluarCotizacion`: P.U. con ISV en L → USD a la tasa; variación contra
  `pu` de la partida (el presupuesto ya trae ISV); semáforo; suma vs total con
  tolerancia y el mensaje "multiplicá cada P.U. por 1.15"; parcial exige la
  marca; rojo exige justificación. `borradorDesdeCotizacion` arma el registro
  con el MISMO shape del form de GeoShopping (`lineas` con partidaId para que
  nunca caiga en Por clasificar, `description` un renglón por ítem, datos
  bancarios de cp-providers o aviso "Proveedor sin datos bancarios en el
  maestro", fecha de pago = obra − 2 días, `destinoSugerido`: crédito → cxp,
  urgente o requerida el lun/mar próximo → prioridad, si no normal).
  **Hora Honduras**: `partesHN` (Intl + TZ_HN) para el cierre del martes;
  en el minuto exacto del hito ya se considera pasado.
  **Las 5 fases quedaron hechas el 2-oct-2026** (Gerson: "hacé todas las fases
  de una"). Pantallas por rol (`rolSupply`): **Coordinador** (admin) = Hoy ·
  Alertas · Cotizaciones · Solicitudes · Almacén · Compras · Dashboard ·
  Configuración; **Residente** = Mis solicitudes (+ Nueva solicitud, detalle
  con tracking tipo "dónde va mi pedido": `PasosLinea` Enviada → Almacén →
  **En cotización** → Aprobación → **Pendiente de pago** (pasa a "Pagado" en
  verde cuando la Lic. Carolina paga) → **En camino a tu proyecto** (pasa a
  "Entregado en tu proyecto" en verde con la FICHA FIRMADA — `entregaDe(pu)`:
  `delivery.fichaFile` o deliveryStatus `ficha_adjunta`, o `cerrado` sin
  ficha; el candado de GeoLogistics exige la ficha para marcar entregado) —
  nombres del 13-oct-2026, pedido de Gerson; el chip de la línea comprada
  dice lo mismo (Pendiente de pago / Pagado · en camino / Entregado en tu
  proyecto). "En camino / Terminadas": una completada sigue "en camino"
  hasta que tenga la ficha. En la simulación, "GeoShopping simulado" suma el
  botón "Logística: entregado con ficha" para ver el proceso hasta el final);
  **Almacén** (Óscar, `logistica`) = Almacén (Hay / Parcial / No hay por
  línea, "No hay nada de esto" por proyecto, cuenta regresiva al martes 15:00
  del corte más próximo) · Solicitudes; **Compras** (Ana) = Por cotizar
  (agrupado por proyecto, botón "Cotizar (N)" → `CotizacionFormImpl`:
  proveedor del maestro o nuevo, N° cotización, Contado/Crédito, checkbox por
  línea, cantidad con "parcial" automático, P.U. con ISV, semáforo en vivo,
  justificación si rojo, total, PDF a `cp-file-<id>`; devueltas con el
  comentario) · Cotizaciones · Solicitudes; **Finanzas/Gerencia** = Hoy ·
  Solicitudes · Cotizaciones · Dashboard, solo lectura. Forms a NIVEL DE
  MÓDULO: `SolicitudFormImpl` (buscador de la receta con saldo en vivo,
  "Excede el saldo" en vivo, "+ Agregar ítem fuera de presupuesto" con
  justificación, urgente con justificación, corte y llegada estimada al pie)
  y `CotizacionFormImpl`. Aprobación (`renderAprobar`, modal xl): TRES
  columnas lo pedido · lo cotizado · presupuesto (P.U.) con semáforo por
  línea, Ver PDF, comentario, **Aprobar / Devolver a Compras / Rechazar**;
  "Aprobar las N en verde" (masivo, solo `evaluacion.todasVerdes`).
  **Guardado**: `actualizarEn(key, setter, id, fn)` aplica `fn` al registro
  FRESCO de la nube (getCloud → fn → set → verify por `updatedAt`); nunca se
  escribe la foto local. `accionLinea`/`accionLineas` (una escritura por
  solicitud) usan `aplicarAccionLinea` del calc. `aprobarCotizacion` (la
  integración): lee TODO fresco (cotizaciones, solicitudes, cp-purchases,
  cp-providers, cc-config), re-evalúa, enriquece las líneas con la partida,
  (1) crea el BORRADOR en cp-purchases con `borradorDesdeCotizacion` + código
  `siguienteCodigoCompra` (IDEMPOTENTE: si ya existe uno con
  `origenSupply.quoteId` no se duplica; proveedor nuevo → cp-providers con
  `autoImported`), (2) `aprobar_cot` en las líneas (cantidadComprada → estado
  comprada / sigue por cotizar si fue parcial), (3) cotización `aprobada` con
  `tasaCambioUsada`, `purchaseId/purchaseCodigo`, `evaluacion` (snapshot del
  semáforo para el dashboard) y `avisos`. Devolver/Rechazar → `devolver_cot`
  en las líneas (vuelven a por cotizar). `materializarSinRevision`: si Compras
  cotiza una línea que almacén nunca revisó (venció el martes 15:00), primero
  se escribe `almacen_no_hay {sinRevision}` en la nube.
  **GeoShopping (PurchasesModule)**: `esBorradorSupply(p)` (a nivel de módulo);
  esos borradores SOLO se ven en la vista **"Borradores (n)"** de Solicitudes
  (`filter.ver === "borradores"`, botón junto a Pendientes/Pagadas/Ambas, no en
  GeoMachinery) y se EXCLUYEN de pendientes/ambas, de `nPend` y de las
  candidatas de Prioridades; chip naranja "GeoSupply" en la tabla; bloque
  "Viene de GeoSupply" en DetailView. `renderBorradoresSupply`: tira (n ·
  monto aprobado aún no en Tesorería · sin datos bancarios), grupos por
  PROYECTO → CORTE, fila con chips (Contado/Crédito · Va a · fecha de pago ·
  Cierra · Urgente · avisos), checkbox + "Seleccionar todos" + **"Enviar N a
  Tesorería"** (masivo) y botón por fila; click → `BorradorSupplyFormImpl`
  (lo que viene de la cotización en solo lectura + los 4 campos de Finanzas:
  condición de pago, fecha, Va a, cierre contable; Guardar / **Enviar a
  Tesorería**). `enviarBorradoresATesoreria` = el MISMO `validado` +
  `treasuryStatus pendiente` + `validatedAt` + audit `approved` + `encolarPago`
  del flujo normal, en UNA escritura de `sP`. `canCreate` (admin/costos/
  compras_ops) envía; Carolina solo mira. `visorGlobal` para el PDF.
  **"Fuera de presupuesto" en el borrador (4-nov-2026, Gerson: "Cataleya ni
  tiene presupuesto; ¿bajo qué partida carga Villa San Miguel?")**:
  `etiquetaFueraReceta(purchase, presupuestos)` en PurchasesModule — proyecto sin
  receta en GeoCost → "sin receta en GeoCost" (gris); con receta → "fuera de la
  receta · se carga a <partida principal de la solicitud>" o "· sin partida (Por
  clasificar en GeoCost)". Las líneas sin `partidaId` cuentan en GeoCost con la
  `partidaId` de la solicitud (`lineasValidas` las ignora → cae al fallback).
  `borradorDesdeCotizacion` ahora copia `sinReceta` a la línea.
  **INFORME DEL BORRADOR para Christian (17-nov-2026, Gerson: "que le diga
  la partida, un informe más completo, datos bancarios, todo, para que esté
  seguro de lo que viene aprobado por mí y lo mande más rápido a las
  licenciadas")**: `revisionBorrador` (a nivel de módulo en PurchasesModule)
  arma la REVISIÓN RÁPIDA — aprobada por · cotización adjunta · el total
  cuadra con los ítems · cuenta bancaria completa e IGUAL al maestro de
  proveedores · cada ítem con su partida · precio contra el P.U. del
  presupuesto (semáforo de GeoSupply; un rojo justificado por Compras no
  cuenta como pendiente) · alcanza el disponible de la partida · **posible
  duplicado** (mismo proyecto, proveedor y monto ±L 1 dentro de 45 días; caso
  real MAT-2026-0679 = MAT-2026-0678 ya pagada). `BorradorSupplyFormImpl`
  muestra arriba "N puntos por revisar" / "Todo en orden", luego Proveedor y
  pago (banco, tipo, número, titular, "coincide con el maestro", las otras
  cuentas del maestro con **"Usar esta"** — reescribe la cuenta del borrador y
  quita el aviso de "sin datos bancarios"), La solicitud (quién pidió, en obra,
  urgente, quién cotizó, comentario al aprobar, notas del residente — lee
  sp-cotizaciones/sp-solicitudes/gt-usuarios con getCloud, solo lectura),
  Ítems (qué es · partida solución/categoría/nombre · cantidad · P.U. · P.U.
  del presupuesto · variación · monto, justificación de Compras) y "Partidas
  del presupuesto que toca" (presupuesto, ya usado, disponible antes, esta
  compra, queda/se pasa con barra). "Enviar a Tesorería" con puntos
  pendientes pide confirmación con la lista. La lista de Borradores usa la
  misma revisión (lee sp-cotizaciones al entrar a la vista, `cotsSupply`):
  partida principal, banco ···últimos 4, chip "Todo en orden" / "N por
  revisar" y cifras "todo en orden" / "con algo por revisar".
  **Ítems en grande + datos bancarios editables (19-nov-2026, Gerson: "que
  el ingeniero que pide, el almacén que recibe y compras miremos lo mismo,
  más grande y fácil de leer; y que Christian pueda editar y ver los datos
  bancarios más fácil")**: en GeoSupply todo ítem pedido se ve IGUAL en Mis
  solicitudes (detalle), Almacén, Compras y Alertas: `CantidadGrande` (a nivel
  de módulo: la cantidad a 24 px con su unidad en una cajita a la izquierda,
  "de N" si se pide menos de lo pedido) + el nombre a 16.5 px con la partida
  debajo (`filaLinea` y las tarjetas de `renderDetalle`). La cabecera de cada
  solicitud (`porSolicitud`) dice quién pidió en grande y "Lo necesita en obra
  · lunes, 23 de noviembre" a la derecha; las notas van en su cajita blanca.
  En el form del ingeniero "Lo que pedís" va a 15.5 px y la cantidad a 17 px.
  En el celular el nombre queda AL LADO de la cantidad (`flex: 1 1 0`).
  GeoShopping → `BorradorSupplyFormImpl`: caja **"Datos para la
  transferencia"** a todo lo ancho debajo de la revisión rápida (banco, tipo,
  número de cuenta a 22 px mono, a nombre de, RTN/NIT y monto, con **Copiar**
  —el monto se copia sin "L"—, chip "Igual al maestro" / "Distinta") y
  **"Editar datos bancarios"** (`puedeEnviar`): banco con sugerencias, tipo
  Ahorro/Cheques/Corriente, número, titular, ID fiscal y la casilla "Guardarla
  también en el maestro de proveedores" (default sí: `guardarEnMaestro` sobre
  cp-providers FRESCO — actualiza la cuenta si el número ya está, si no la
  agrega, o crea el proveedor — + verify; prop `setProviders`). Audit
  "Finanzas corrigió los datos bancarios". "Usar esta" de las otras cuentas
  del maestro sigue ahí. La caja Proveedor quedó con RTN, contacto, constancia
  y cotización.
  **CÓMO SE GESTIONÓ (27-nov-2026, Gerson: "si algo del corte 4 sigue sin enviar podría pensar que es problema de Christian; ocupo el historial para encontrar responsables")**: `historialGestion({purchase, cot, sols})` (geosupply-calc, con prueba) arma la línea de tiempo del borrador desde las bitácoras: el ingeniero envió → Coordinador aprobó ítems → Almacén revisó → Compras envió la cotización (y reenvíos) → devoluciones → Coordinador aprobó → hoy sigue en Finanzas; cada paso con quién, cuándo y cuánto ESPERÓ (en rojo de 2 días para arriba), más el total por área (`areas`, la que más tardó resaltada). Caja plegable "Cómo se gestionó" en `BorradorSupplyFormImpl`, debajo de la revisión rápida; la fila de Borradores dice "lleva N días en Finanzas" desde 1 día. La tira de cifras de Borradores se QUEDA (Gerson).
  **DEVOLVER A COMPRAS desde el borrador (23-nov-2026, Gerson: "que
  Christian pueda regresar los borradores con justificación hasta Ana, ej.
  si identificó un proveedor más barato; que no se queden acumulados")**:
  botón rojo "Devolver a Compras" en `BorradorSupplyFormImpl` (`puedeEnviar`,
  solo GeoShopping) → caja con motivos rápidos (proveedor más barato, precio
  arriba del presupuesto, cotización vencida, otro proveedor) + texto
  obligatorio (≥ 5). `devolverBorradorACompras` (PurchasesModule), cada paso
  sobre la nube fresca e IDEMPOTENTE: (0) aborta si el borrador ya no es
  borrador; (1) la cotización `aprobada` → `devuelta` con `devueltaPor:
  "finanzas"`, `comentario` = motivo, `purchaseId/purchaseCodigo` null y
  `devolucionesFinanzas [{purchaseId, codigo, provider, monto, por, at,
  motivo}]`; (2) `revertirCompraEnSolicitud` (geosupply-calc, acción de línea
  nueva `revertir_compra`: resta lo que esa cotización compró → `por_cotizar`,
  audit `devuelta_finanzas` con lineaId + purchaseId para no restar dos
  veces); (3) quita el borrador de cp-purchases (nunca llegó a Tesorería;
  GeoCost deja de contarlo). El PDF de la cotización NO se borra. Ana la ve en
  GeoSupply → Compras, caja "Devueltas · volver a cotizar" con "Finanzas ·
  Lic. Christian Gallo: …" (las del Coordinador dicen "Coordinador:";
  `devueltaPor` se limpia al reenviar), la corrige y la reenvía; el
  Coordinador la aprueba otra vez (su ventana muestra "Finanzas la devolvió…")
  y nace un borrador NUEVO: `aprobarCotizacion` ignora los de
  `borradoresDevueltos(cot)`. Probado el 23-nov con datos ZZ (borrados).
  **FLETE en la cotización (27-nov-2026, pedido de Ana)**: hay cotizaciones con los mismos ítems más un cobro de flete. `CotizacionFormImpl` trae la casilla **"Trae flete"** + monto (con ISV, tal cual la cotización); campos ADITIVOS `traeFlete`, `flete` en sp-cotizaciones. `evaluarCotizacion` devuelve `sumaItems`, `flete` y `suma` = ítems + flete (lo que se compara contra el total); el flete NO toca el P.U. ni el semáforo, y marcado sin monto bloquea. `borradorDesdeCotizacion`: `amount` = total (incluye flete), `flete` aditivo en cp-purchases, `description` suma el renglón "Flete: L X"; NO es una línea — GeoCost lo reparte entre las partidas en proporción (`repartirLineas`). La aprobación muestra "incluye flete L X"; en GeoShopping la revisión rápida del borrador cuadra con ítems + flete y la caja Ítems muestra el flete. El lector de PDF todavía no detecta el flete solo (se marca a mano).
  **GeoCost**: `estadoCompraCosto` cuenta `borrador + origenSupply` como
  comprometido; al validarse sigue comprometido y al pagarse ejecutado — mismo
  registro, sin doble conteo (verificado 2-oct: $1,057.41 comprometido → tras
  pagar una, 759.26 + 298.15 = 1,057.41). Ítems con partida → nunca "Por
  clasificar".
  **Dashboard** (`renderDashboard` + `metricasDashboard` del calc): pills de
  corte (todos / actual / anteriores) + select de proyecto; tira (solicitudes
  · % enviadas dentro del corte · % urgentes · envío→aprobación · cotizaciones
  aprobadas · ítems fuera de corte); tarjetas Por estado · Semáforo de precio
  (barra verde/amarillo/rojo de los ítems aprobados + variación promedio por
  proyecto) · Por proyecto (barras) · Tiempo promedio por etapa (residente→
  almacén→cotización→aprobación→Tesorería→pago→entrega, con lg-despachos) ·
  Por residente (en corte %, urgentes %, rechazados) · Ítems fuera de corte.
  `enviadaEnCorte` = enviada ANTES del cierre de su corte (una urgente del
  miércoles cuenta como fuera). **Panel**: `PanelCard` recibe `badge`
  (circulito naranja) y App calcula `contarPendientes` por rol con getCloud al
  mostrar el panel (`badges.geosupply`).
  **Prueba de punta a punta (2-oct-2026, proyecto ZZ-PRUEBA-SUPPLY, borrado
  después)**: residente pidió 3 ítems de la receta + 1 fuera (uno excedía el
  saldo) → Coordinador aprobó la alerta y rechazó el fuera de presupuesto con
  motivo (el residente lo vio) → Almacén despachó 4 de 10 tubos y "No hay" al
  resto → Compras armó 2 cotizaciones de proveedores distintos (una con línea
  en rojo justificada; la otra no cuadró el total y quedó bloqueada con el
  mensaje del 1.15 hasta corregirla) → Coordinador aprobó una y devolvió la
  otra; Compras corrigió y se aprobó con "Aprobar las N en verde" → en
  GeoShopping aparecieron 2 borradores en "Borradores (2)" con proveedor,
  monto, ítems con partida y datos bancarios (la del proveedor nuevo con el
  aviso); Pendientes de pago NO los contó → GeoCost comprometido subió
  exactamente $1,057.41 y nada en Por clasificar → Finanzas envió los 2 en
  lote (uno cayó a Cuentas por pagar por ser crédito) → al pagarse uno pasó a
  ejecutado sin doble conteo → bitácora con usuario y fecha en cada paso.
  Pruebas Node: 15 (`npm test`).
  **Cambios del 12-oct-2026 (Gerson, al volver de viaje)**: (a) **el residente
  ya NO tiene proyectos asignados**: elige el proyecto en cada solicitud
  ("se rotan, cambian de proyecto rápido o se cubren"); `misProyectos` = TODOS,
  agrupados "Con receta en GeoCost" / "Sin receta". GeoTeam → Accesos ya no
  pide proyectos (el campo `proyectos` de gt-usuarios queda ignorado). Esto
  reemplaza la regla del spec "residente sin el proyecto asignado = acceso
  denegado" — decisión de Gerson, no re-litigar. (b) **SIMULACIÓN** (⚠ APAGADA el 27-oct-2026 al arrancar el uso real: `puedeSimular = false`; el código y las keys sp-sim-* quedan) (solo el
  Coordinador, botón "Simular el proceso" en Hoy): barra ámbar con "Ver como
  Residente · Almacén · Compras · Coordinador · Finanzas" (`simRol`, cambia el
  `rol` efectivo y salta a la primera pestaña de ese rol), keys PROPIAS
  `sp-sim-solicitudes` / `sp-sim-cotizaciones` / `sp-sim-purchases` (`K` +
  `kRef` para `cargar`), recetas y proveedores reales en solo lectura, el
  borrador sale con código `SIM-AAAA-NNNN` y `simulacion:true` a
  sp-sim-purchases (NUNCA a cp-purchases; el proveedor nuevo NO se crea en
  cp-providers). "GeoShopping simulado (n)" muestra los borradores como los
  vería Finanzas + el impacto en GeoCost por partida (`movimientosCompras`
  sobre los simulados) y deja "Finanzas: enviar a Tesorería" → "Tesorería:
  marcar pagada" para ver comprometido → ejecutado. "Reiniciar" borra las 3
  keys y los PDFs simulados (`store.remove`). **Borrar UNA solicitud simulada
  (13-oct-2026, pedido de Gerson)**: botón "Borrar" en cada fila de
  Solicitudes y "Borrar de la simulación" en el detalle, SOLO con `sim`
  prendido (`borrarSolicitudSim` aborta si `K` no apunta a las sp-sim-*). Se
  lleva sus cotizaciones simuladas (las que cubren SOLO ítems de ella; a una
  que también cubre otra solicitud solo se le quitan sus ítems), los
  borradores de sp-sim-purchases que salieron de esas cotizaciones y sus PDF;
  cada key con getCloud → quitar → set → verify. En simulación el saldo usa
  `purchasesVista` = reales + simulados. `gt-supply-sim` en sessionStorage.
  **Óscar PIDE para el plantel y el taller (26-oct-2026)**: el rol almacén
  también ve "+ Nueva solicitud" en Solicitudes (proyecto PLANTEL ya
  elegido). Sus solicitudes llevan `sinAlmacen: true`: no pasan por la
  revisión de almacén (sin alerta → `por_cotizar` directo; con alerta, al
  aprobarla el Coordinador → `por_cotizar`; desde el 26-oct en la noche lo
  "Sin receta" de Óscar va DIRECTO a Compras y el Coordinador aprueba en la
  cotización — solo urgente o fuera-de-receta pasan antes). **COTIZACIÓN
  ADJUNTA** (pedido de Óscar): en "Comprar material" cualquiera puede
  adjuntar la(s) cotización(es) que ya consiguió (`sol.cotizacionesAdjuntas`
  [refs cp-file-*]); en Compras sale "Trae cotización" y el form de Ana
  muestra "Ya viene con cotización" con Ver / "Usar y leer" (la pone como
  `pdfFile` y corre el lector). **Proyecto SIN receta** (el
  plantel): los ítems se piden libres, SIN justificación obligatoria
  (`linea.sinReceta`, alerta "Sin receta"), todos pasan por el Coordinador
  (aprueba o rechaza) y siguen el proceso normal de compra.
  **Numeración de cortes (26-oct-2026, Gerson)**: el primer corte REAL (cierre
  mar 27-oct-2026 12:00, semana ISO 44) es el **"Corte 1"** y siguen seguidos
  sin reiniciar por año (`LUNES_PRIMER_CORTE`, `numeroCorte`); lo anterior
  conserva "Corte NN · AAAA". El `id` (C44-2026) no cambió. (Reemplaza el
  nombre "Corte 40 · 2026" de la Fase 0.)
  **REVISIÓN DE SINCRONIZACIÓN antes del arranque real (26-oct-2026, noche)**:
  revisión adversarial + corrida real de punta a punta (datos ZZ borrados).
  Corregido: (1) CRÍTICO — una cotización que cubre ítems de VARIAS
  solicitudes solo actualizaba la primera (`cot.requestId`) y las demás
  quedaban trabadas en "cotizada" para siempre; `aprobarCotizacion` ahora
  agrupa por `linea.requestId` y actualiza cada solicitud; `renderAprobar`/
  `renderDetalle` buscan las líneas en todas. (2) `aprobarCotizacion` relee
  cp-purchases / sp-solicitudes / sp-cotizaciones JUSTO antes de cada
  escritura (antes usaba fotos de varios segundos y podía pisar un pago de
  Tesorería o una solicitud recién enviada) y VALIDA antes de crear el MAT
  que cada línea esté "cotizada" en esa cotización (si no, aborta: evita la
  compra doble). (3) `escribirLista` hace una SEGUNDA lectura ~1.2 s después
  del verify: si otro guardado simultáneo pisó el mío devuelve "perdida" y
  `crearEn`/`actualizarEn` rehacen la operación sobre la nube fresca (hasta
  2 reintentos; el folio se recalcula); si el verify no responde avisa "se
  guardó pero no pude confirmarlo" en vez de "no se guardó". (4) Guardia
  anti-pisada `lastLocalMutAtRef` (8 s) en `cargar`, y el latido/foco es
  LIVIANO (solo sp-solicitudes/sp-cotizaciones; todo lo demás cada 5
  latidos). (5) `guardarCotizacion`: si al enviar no se pudieron marcar las
  líneas, la cotización vuelve a borrador; `accionLineas` avisa cuando
  ninguna línea estaba en el estado esperado. (6) Login: si la nube no
  responde dice "No hay conexión" (antes "clave incorrecta"). (7) El
  contador de Almacén suma los pedidos al plantel. (8) sp-solicitudes y
  sp-cotizaciones en SKIP_LOCAL_PREFIXES. Pendiente (BAJO): archivos
  cp-file-* huérfanos al cancelar un form con cotización adjunta; archivar
  solicitudes viejas cuando sp-solicitudes pase ~1 MB.
  **RECETA DESPLEGADA al pedir (27-oct-2026, pedido de los ingenieros: "que
  salga la receta completa, así no se nos olvida nada")**: en
  `SolicitudFormImpl` ya no hay que buscar: TODA la receta sale agrupada por
  categoría (y solución si tiene varias), con lo que queda de cada ítem; un
  toque lo agrega (check verde + "En tu pedido · N"). El buscador solo
  filtra. La lista scrollea dentro de su caja (420 px).
  **Proyecto SIN receta → catálogo (27-oct-2026)**: `catalogo` (useMemo en
  el módulo) = los ítems pedibles de TODAS las recetas activas sin repetir
  (nombre + unidad) con en qué proyectos aparecen; en el form sale "Materiales
  de otras recetas" agrupado por categoría, un toque lo agrega como ítem libre
  (`deCatalogo: true`, nombre y unidad puestos) y sigue el camino de siempre
  (lo aprueba el Coordinador).
  **Almacén agrupado POR SOLICITUD (27-oct-2026, Óscar: "no me deja ver qué
  pidió cada uno, solo así por encima")**: dentro de cada proyecto, una cajita
  por solicitud (`porSolicitud`): folio, quién la pidió, fecha requerida,
  corte, N ítems, sus NOTAS y "Ver solicitud"; los ítems van debajo sin
  repetir folio/quién (`filaLinea({enSolicitud})` muestra solución ·
  categoría). Aplica a la revisión de compras, a los pedidos al plantel, a
  Compras y a Alertas. **Almacén fuera de plazo (27-oct, Gerson)**: lo que se
  pasó del martes 15:00 sin revisión sigue en la pestaña Almacén (chip "Sin
  revisión de almacén") y en Compras trae "¿Hay en almacén?" Hay / Parcial /
  No hay (`botonesAlmacen`, Óscar y el Coordinador) mientras la línea guardada
  siga en `revision_almacen` (nadie la cotizó todavía).
  **Un solo proyecto para el plantel (28-oct-2026, Gerson)**: PLANTEL
  ("Instalaciones Plantel") y PLANTEL-OFICINA ya NO reciben solicitudes:
  `PROYECTOS_SIN_SOLICITUDES` / `admiteSolicitudes` en projects.js los saca del
  selector de GeoSupply y del form de GeoShopping/GeoMachinery (salvo que la
  solicitud que se edita ya los tenga); todo se pide a **PLAN-TALLER** (el
  default de Óscar). Las compras viejas quedan como estaban. SUP-2026-0009 se
  movió a PLAN-TALLER en la nube. **"Aprobar y mandar a Finanzas"** en el form
  de cotización, solo el Coordinador: envía y aprueba de una
  (`guardarCotizacion` ahora devuelve la cotización → `aprobarCotizacion`) —
  para las que ya traen cotización.
  **Corte 1 + perdonar (28-oct-2026, Gerson)**: el Coordinador puede pasar
  una solicitud a otro corte desde su detalle ("Pasar al Corte N",
  `cambiarCorte`) → `corteAjustado {de, por, at, motivo}` + audit
  `corte_ajustado`; chip ámbar "Enviada tarde · ajustada" y en el Dashboard
  "Por residente" cuenta "N perdonadas" (y `enviadaEnCorte` las marca fuera de
  hora). SUP-0008/0009/0010/0012 se pasaron del Corte 2 al Corte 1 en la nube
  (todo el primer corte = Corte 1). Solicitudes ganó el filtro por corte
  (`solCorte`) y va ANTES de Cotizaciones en el menú del Coordinador.
  **Ítem por ítem: adelantar con constancia, "!" y resuelto sin compra
  (5-nov-2026, Gerson; caso SUP-2026-0018 de Johan, enviada el miércoles
  después del cierre del Corte 2 sin marcar urgente)**: (1) En el DETALLE de
  la solicitud, el Coordinador ve por cada ítem "Corte de este ítem: Corte N ·
  Pasar al Corte N−1 · Pasar al Corte N+1" (`postergarItems` de siempre, ahora
  con `cfg`). `LINEA_POSTERGABLE` suma `pendiente_coord`. `postergarLinea`
  marca `postergada.fueraDeTiempo` cuando la solicitud se envió DESPUÉS del
  cierre del corte destino (`entraFueraDeTiempo`); volver al corte de la
  propia solicitud BORRA `corte`/`postergada` (deshacer). La etiqueta la arma
  `ajusteCorteLinea(l, sol, cfg)` comparando el corte ACTUAL del ítem con el
  ORIGINAL (`postergada.de` o, si se movió la solicitud entera,
  `corteAjustado.de`) — ⚠ NO mirar solo `l.postergada`: el mismo 5-nov Gerson
  movió 3 ítems sueltos y después la solicitud entera, y los otros 8 salían
  sin constancia (y los 3 decían "Pasado" en vez de "Adelantado").
  `chipCorteLinea`: "Adelantado al Corte 2 · fuera de tiempo · era del Corte
  3" en ROJO, o "Pasado al…" gris; `fueraDeTiempo` = su corte actual ya había
  cerrado al enviarse (no aplica a urgentes). Bitácora
  `items_fuera_de_tiempo`. En `metricasDashboard` un ítem fuera de tiempo
  deja a la solicitud como "fuera de hora, perdonada" en Cumplimiento por
  residente. Con esto también salen en rojo las SUP-0009/0010/0012 que se
  pasaron del Corte 2 al 1 el 28-oct (ya contaban como perdonadas). (2) **"!" de prioridad** (`marcarPrioridad`, campo
  `linea.prioridad {por, at}`, `alternarPrioridad` con audit
  `prioridad_marcada/quitada`): botón en cada fila de Compras y en el detalle
  (solo Coordinador); la fila se pinta naranja con el "!" y `porProyecto` pone
  primero lo marcado (ítems y proyectos — aplica a todas las vistas que lo
  usan); la tira de Compras suma "con prioridad !" y el grupo se resalta. El
  residente NO ve el chip. (3) **Resuelto sin compra**: estado nuevo de línea
  `resuelta` (terminal, verde; acción `resolver` desde pendiente_coord /
  revision_almacen / por_cotizar, NO si está en una cotización; nota ≥ 5
  obligatoria → `resolucion {nota, por, at}`), botón "Ya resuelto" en Compras
  y en el detalle. Se queda en su corte; sigue contando en el saldo de la
  receta (el material sí se usó). Tracking: paso "En cotización" en verde con
  "Resuelto sin compra" y la nota debajo. Pruebas en
  `tests/geosupply-calc.test.mjs`.
  **"QUÉ ES EXACTAMENTE" en las partidas genéricas (6-nov-2026, Gerson —
  caso SUP-2026-0008: Johan pidió "Bodega / Letrina / Atenciones / EPP / Etc."
  y en la aprobación nadie sabía que era un microondas; lo había puesto en
  las NOTAS de la solicitud, que la ventana de aprobar no mostraba)**:
  `esPartidaGenerica(p)` (geosupply-calc: unidad Global/vacía o nombre con
  varios · etc · imprevistos · herramienta menor · bodega · atenciones ·
  otros) y campo ADITIVO `linea.detalle`: en `SolicitudFormImpl` cada ítem de
  la receta trae el input "Qué es exactamente" (obligatorio al ENVIAR si la
  partida es genérica; opcional "Detalle" en las demás). `queEs(l)` = detalle
  o descripción, y se usa en Almacén/Compras (`filaLinea`, con la partida en
  chiquito), el detalle del residente, la aprobación ("Lo pedido" + "partida:
  …"), el form de cotización (y `descripcion` de la línea cotizada → llega
  así a la descripción del borrador de GeoShopping) y el lector de PDF
  (`lineasSupplyDesdeLectura` empareja contra el detalle). La aprobación
  muestra además las NOTAS de la(s) solicitud(es) en una caja azul, y el form
  de cotización las pone bajo el ítem cuando no hay detalle (para las
  solicitudes viejas). Pruebas en `tests/geosupply-calc.test.mjs`.
  **Almacén ANTES que Compras, siempre (11-nov-2026, Gerson: "Ana debería
  aparecer hasta que Óscar confirme que no lo tiene"; caso SUP-2026-0034 de
  Allan, adelantada al Corte 3 cuando el plazo de almacén ya había vencido y
  salía en Almacén y en Compras a la vez)**: `estadoEfectivoLinea` YA NO
  convierte una línea `revision_almacen` vencida en "por cotizar": devuelve
  su estado guardado + `plazoAlmacenVencido` (chip "Almacén no ha revisado ·
  plazo vencido"). Se queda en Almacén hasta que Óscar o el Coordinador digan
  Hay / Parcial / No hay; los contadores del Panel siguen la misma regla.
  Reemplaza la decisión (5) de la Fase 0 y la del 27-oct.
  **Solicitudes más limpia (11-nov-2026, Gerson: "desordenado, muchos
  colores; prefiero ver solo el corte más reciente")**: arriba pills de los 4
  cortes más nuevos + "Todos los cortes" (los anteriores en un select);
  por defecto el corte EN CURSO (`solCorte` "__auto__"; el residente ve todos
  los suyos). Todo pedido cae en un corte: los de compra en el suyo, los
  pedidos al plantel y los borradores en la semana en que se mandaron.
  Agrupadas por PROYECTO en una caja de vidrio, una fila por solicitud con el
  estado como PUNTO de color + texto; urgente en rojo y lo demás (al plantel,
  fuera de corte, enviada tarde, rechazados) en gris, sin chips.
  **Cumplimiento por residente (28-oct-2026, Gerson: "que diga qué es cada
  una")**: la tarjeta del Dashboard es una tabla a todo lo ancho con columnas
  rotuladas (Enviadas · A tiempo "4 de 7" + % · Fuera de hora + perdonadas ·
  Urgentes · Rechazados) y una leyenda de una línea abajo.
  **Dashboard más compacto (28-oct-2026, Gerson)**: quedan filtro de corte,
  tira global, **Por proyecto** (barras VERTICALES: a tiempo carbón · fuera de
  hora naranja · al plantel gris; tocar una barra filtra el proyecto), Tiempo
  promedio por etapa y Cumplimiento por residente. Se retiraron "Por estado"
  (se mudó a **Hoy** como "Dónde están las solicitudes", con pills por corte,
  `renderEstadoCorte` / `hoyCorte`), "Semáforo de precio" e "Ítems fuera de
  corte" (el número sigue en la tira).
  **Borrador para Finanzas: fecha en obra (28-oct-2026, Gerson: "¿cómo va a
  ver Christian qué día se necesita en proyecto?")**: `origenSupply` lleva
  ahora `fechaRequeridaObra` y `justificacionUrgencia`; el form del borrador
  muestra "Se necesita en obra el …" + "Urgente · aprobada por …" + el por qué,
  y debajo de la fecha de pago "viene puesta 2 días antes"; la fila trae el
  chip azul "En obra …". MAT-2026-0601 se completó en la nube. Fix de paso:
  `fmt` de PurchasesModule formatea las fechas PURAS en UTC (el chip decía
  "Pago 31 oct" para el 1 nov).
  **GEOLITO EL TÉCNICO (28-oct-2026)**: `src/geolito.jsx`, solo en GeoSupply,
  circulito abajo a la derecha que abre un chat de preguntas frecuentes SIN IA
  ni servicio externo (respuestas escritas, con días/horas de la
  Configuración). Preguntas: "¿Cómo funciona el proceso?" y "¿Qué pasa si
  envío una solicitud fuera de tiempo y la necesito?". Imagen
  `public/brand/geolito.png` (si falta, sale un dibujo SVG de respaldo).
  **PEDIR AL PLANTEL / TALLER (26-oct-2026)**: caso Ing. Yurien (Cataleya):
  placas de anclaje y varillas roscadas que se producen en soldadura/torno y
  Almacén va enviando según se necesita — NO es compra. Al crear la solicitud
  se elige "Comprar material" | "Pedir al plantel / taller" (`sol.tipo`
  "compra" | "plantel"; `esPedidoPlantel`). Plantel: ítems libres
  (`linea.plantel`), sin receta, sin corte ni urgente, sin alertas → nacen en
  `plantel_pendiente` y le llegan DIRECTO a Óscar (decisión de Gerson: sin
  aprobación) en el bloque "Pedidos al plantel / taller" de la pestaña
  Almacén: Enviar todo · Una parte (`plantel_enviar`, acumula
  `enviadoPlantel` + `enviosPlantel[]`, completo → `plantel_enviado`) · No hay
  (`plantel_no_hay`: rechazada con nota, `noHayPlantel`; el ingeniero decide
  si lo pide como compra). El ingeniero ve barra "Enviado X de Y" con cada
  envío. Fuera de Dashboard, "fuera de corte" y "faltan para el viernes".
  La SUP-2026-0001 de la Ing. Yurien (5 ítems mal pedidos como compra) se
  borró el 26-oct a pedido de Gerson (respaldo en el scratchpad de la sesión).
  **VARILLA POR PESO (12-oct-2026, caso acero de Villa San Miguel)**: el PM
  manda el acero como UNA partida en **Ton** ("Acero de construcción, varios
  diámetros", 46.22 Ton a $1,050) pero se compra en LANCES. Decisión de
  Gerson: la receta queda COMO LA MANDÓ EL PM (no se inventa un reparto por
  diámetro) y el sistema convierte con la tabla estándar ASTM A615
  (`VARILLAS` en geocost-calc: kg/m de #2 a #11; `pesoLanceKg`,
  `kgPorUnidad` Ton/kg/qq/lb, `cantidadDeVarilla`, `nombreVarilla`,
  `textoVarilla`, `esPartidaVarillaPorPeso` = unidad de peso + nombre
  acero/varilla/hierro/refuerzo; Torre Adobe, que ya viene por lance, NO la
  activa). Línea con `varilla: {n, largo, lances}` y `cantidad` en la unidad
  de la partida. Dónde: `LineasPresupuesto` (GeoShopping: caja gris "Se compra
  en lances" con #, largo 6/9/12 y lances → llena la cantidad),
  `SolicitudFormImpl` de GeoSupply (la varilla se puede agregar varias veces,
  una línea por diámetro; `excede` suma todas las líneas de la partida;
  descripción "Varilla #5 (5/8") de 9 m · 20 lances") y `CotizacionFormImpl`
  (Ana cotiza LANCES y P.U. POR LANCE; cantidad en Ton y `puLps` por Ton se
  derivan, así el semáforo compara contra los $1,050/Ton). Descripción en
  GeoShopping/GeoCost: "1,000 lances × Varilla #5 (5/8") de 9 m · 13.97 Ton".
  Datos corregidos en la nube el 12-oct: MAT-2026-0515 era "1,000 Ton" → 1,000
  lances #5 9 m = 13.968 Ton (con `ajustaDescripcion`); MAT-2026-0416 desglosada
  en 430 #6 9 m + 245 #5 9 m + 302 #8 12 m = 26.47 Ton (descripción intacta).
  Saldo real: 46.22 − 40.44 = **5.78 Ton**. En plata la partida va $788 arriba
  ($49,319 / $48,531) por PRECIO (ECOMETAL ~$1,197/Ton vs $1,050 del PM) y
  porque el alambre de amarre (MAT-0412 y MAT-0469, $907) también carga ahí
  (Gerson: se queda ahí). Pruebas en `tests/geocost-maq.test.mjs`.
- **SUMINISTRO A OBRA (24-nov-2026, Gerson: "estamos muy desconectados con el suministro de materiales en proyectos; quiero ir 3 días o una semana adelante de la operación para que nunca nos quedemos sin material")**: tres piezas.
  (1) **Inventario en obra = GeoInventory**, lo actualiza el RESIDENTE. Rol `residente` entra a GeoInventory (`permisosDe`: `alcance "propias"`, `soloLoSuyo`, `contar`, sin ajustar/eliminar/ubicaciones): solo ve SUS proyectos (los de `hr-jornal-responsables` + responsable/ayudante de la ubicación), con pestañas Mi proyecto · Agregar · Movimientos y, con un solo proyecto, entra directo. En la vista de un PROYECTO el inventario va separado en **Consumibles** (`esConsumible` = por cantidad y categoría materiales/insumos; un consumible contado en 0 sigue saliendo) y **Equipo y herramientas**. Acción nueva `conteo` en `aplicarMovimiento` ("hay N", se registra aunque no cambie y guarda `item.conteos[ubicacionId] = {at, by, byName, cantidad}`); `ConteoImpl` ("Contar lo que queda", lunes y jueves obligatorio: `ultimoDiaConteo` / `conteoAlDia`). Los artículos son GLOBALES (un solo "Cemento GU" con `stock` por ubicación): lo que llega al plantel entra al Almacén Central y la salida hacia el proyecto lo suma ahí. **Proyectos activos**: key `gt-proyectos-activos` {shorts, updatedAt, updatedBy}; admin → Inicio → Proyectos → "Elegir activos" (los demás quedan en "Ver terminados (N)"; vacío = se ven todos). (2) **Planificación = GeoSupply → pestaña Planificación** (`src/suministro.jsx` `PlanificacionVista`, edita admin y el rol nuevo `planificacion` = Neftalí, PMO): `sp-programaciones` [{id, projectCode, numero, titulo, semanas [lunes], materiales [{id, nombre, unidad, itemId}], dias {fecha: {matId: n}}, nota, creadaPor/At, updatedAt/By, anulada}] calcada de su Excel "Programación de agregados" (lunes a sábado, total por semana, total programado); vigente = número más alto; "Nueva versión" copia materiales. (3) **Cobertura = GeoSupply → pestaña Cobertura** (`CoberturaVista`; la ven coordinador, planificación, Ana, Óscar, Finanzas y gerencia): por proyecto (activos + con programación + con consumibles), cada material con En obra · Próx. 7 días · Alcanza para (`coberturaMaterial`: días hasta el primer día que no alcanza; rojo < 3 · ámbar < 7 · verde) · Falta para la semana, y el estado del conteo del residente. Lógica pura en `src/suministro-calc.js` (`tests/suministro-calc.test.mjs`). Rol `planificacion` ("Planificación (PMO)"): GeoSupply (Cobertura, Planificación, Solicitudes y Cotizaciones en lectura), GeoInventory (todos los proyectos, `alcance "proyectos"`), GeoCost solo lectura, Mi RRHH. **COMPROMETIDO + "con almacén cubrimos hasta" + PDF (24-nov-2026, Gerson con Neftalí)**: en GeoInventory un artículo por cantidad se puede **Comprometer** (acción `comprometer` en `aplicarMovimiento`: `item.compromisos [{id, de, para, cantidad, nota, por, porNombre, at}]`, no mueve stock; `disponibleEn` = stock − comprometido; la salida hacia `para` lo consume sola (`mov.deCompromiso`) y una salida que tocaría lo comprometido para OTRO destino se bloquea; "Liberar" en la ficha). Dato del 24-nov: 130 bolsas de Cemento HE Argos del Almacén comprometidas para TORRE ADOBE (Ing. Melissa) → 270 libres. La cobertura cuenta OBRA + ALMACÉN (`almacenParaProyecto`: lo libre + lo apartado para ese proyecto, nunca lo de otro) y `estadoPorDia` pinta cada día: verde lo cubre la obra · azul lo cubre el almacén (hay que mandarlo) · rojo no alcanza (comprar); `resumenDias` → obra hasta · con almacén hasta · falta desde · por conseguir · mandar. En Planificación el editor recalcula EN VIVO al escribir, con el cuadro "¿Hasta cuándo estamos cubiertos?", y cada material puede llevar la **partida de la receta** (`material.partidaId`; `recetaDeMaterial` con `saldoDePartida`: presupuesto · comprado · quedan, en cantidad; avisa si la programación pide más de lo que queda — Neftalí quiere "levantar la mano" si un ingeniero pide 1000 y el proyecto presupuesta 500; si la unidad de la partida es otra, no compara: caso VSM, el cemento cae en "Concreto premezclado" m3). Materiales sin artículo en GeoInventory = gris (`sin_dato`), no rojo. `itemDeMaterial` empareja también por palabras ("Cemento HE" ↔ "Cemento HE Argos", solo con un candidato). PDF jsPDF (`src/suministro-reporte.js`, `pdfSuministro`): botón PDF en el editor (un proyecto) y en Cobertura (todos los que tienen programación). **Editor más limpio (24-nov-2026, Gerson: "mucho texto; esas cajotas no me interesan")**: se retiró el cuadro "¿Hasta cuándo estamos cubiertos?"; debajo de cada material solo "En obra N · en almacén M" (sin los comprometidos de otros: "almacén ya sabe que están comprometidas") y AL LADO de cada cajita del día lo que quedaría en almacén después de ese día (`almQueda`/`obraQueda` de `estadoPorDia`) o "faltan N" en rojo; la partida de la receta es un select discreto ("receta…") con "quedan N". Leyenda chica obra · almacén · falta en la Semana 1. El PDF va igual y cabe en UNA hoja (sin la tabla de cobertura). **Neftalí y respaldos (24-nov-2026, Gerson)**: acceso `neftali.gonzales` (gt-usuarios, rol `planificacion`, ficha mnthna5nsblgz). El rol ahora entra SOLO a GeoTeam (Mi RRHH), GeoSupply (Cobertura · Planificación — la única que edita — · Solicitudes y Cotizaciones de todos en lectura) y GeoInventory SOLO VER (todas las ubicaciones; `permisosDe` lo trata como visor); GeoCost ya no. **Respaldo**: `guardarProg` copia la versión anterior de una programación ya guardada a **`sp-programaciones-hist`** (`KEY_PROG_HIST`, `[{id, progId, projectCode, numero, reemplazadaAt, reemplazadaPor, version}]`, solo getCloud) ANTES de pisarla; si el respaldo no se confirma, no se guarda el cambio. En el editor, botón "Respaldos (N)": Ver (solo lectura, franja ámbar) y "Volver a esta" (la carga al borrador; al guardar, la actual también queda respaldada). Aurea (AUREA EDIFICIO CORPORATIVO 2DA ETAPA) Programación No. 1 cargada el 24-nov del Excel de Neftalí (jue 19 y jue 26 nov; el "faltante por entregar" va en la nota). **Emparejar por nombre (24-nov-2026)**: `itemDeMaterial` por palabras exige que el nombre corto traiga al menos 2 palabras ("Cemento" a secas ya no se amarra al "Cemento HE Argos": Aurea usa Cemento GU). En el editor, tocar el nombre de un material lo renombra (nombre y unidad) y suelta su `itemId`. **REGISTRO DEL DÍA + Cobertura plegable (25-nov-2026, Gerson: "con Neftalí todos los días vemos el conteo al final del día; que diga lo consumido, que se refleje en la planificación y que se ponga en verde si se entregó según la planificación")**: botón **Registrar el día** en el editor de la programación (admin y planificación) → `RegistroDiaImpl` (suministro.jsx): día (Hoy/Ayer/fecha), por material Programado · **Llegó** · **Quedó al cierre** · **Se usó** = lo que había (lo que quedó en el registro anterior, `quedoAntesDe`; si no hay, lo que decía GeoInventory al empezar ese día) + llegó − quedó (`consumoDia`). Key **`sp-cierres`** `[{id, projectCode, fecha, progId, materiales {matId: {nombre, unidad, itemId, programado, llego, quedo, antes, consumo}}, nota, por, porNombre, at, updatedAt, historial[]}]` (uno por proyecto y día; corregirlo guarda la versión anterior en `historial`). `registrarDia` (useSuministro) además deja GeoInventory al día: crea el artículo si no existe (MAT-…, materiales), suma como entrada lo que llegó y no estaba ya registrado (`movimientosProyecto(...).entradasDel`: salidas del almacén o entradas a `proy:<short>` ese día) y pone el conteo = quedó + lo que cambió DESPUÉS de esa fecha (`netoDespues`); si alguien contó después, no toca el stock. Esos movimientos llevan `deRegistroDia`. En la planificación, un día registrado muestra junto a la cajita "✓ llegó N" (verde cumplido · ámbar parcial · rojo no llegó · azul extra, `cumplimientoDia`) y "usó N". **Cobertura** rehecha: una línea de pastillas chicas (Todos · en rojo · en ámbar · sin conteo) y cada proyecto como FILA PLEGABLE (punto de color, residente, "Falta material desde el …"/"Cubierto", conteo; `gt-cob-abiertos` en localStorage); adentro, una línea por material (en obra · almacén · "se usaron N el …" · cubre/falta · mandar del almacén). **Editor como lo piensa Gerson (25-nov-2026: "con las 285 que amanecieron hace 2 pilotes y amanece con 45; ¿cuándo necesito más bolsas?")**: debajo de cada material "Proyecto N · Almacén N" + "El proyecto cubre todo" (verde) / "Mandar del almacén el …" (azul, primer día con `delAlmacen`) / "Comprar para el …" (rojo); al lado de cada día futuro "queda N" (lo que queda EN EL PROYECTO), "mandar N" o "comprar N" (tooltip: amanece con N, `estadoPorDia().amanece`); leyenda "lo cubre el proyecto · mandar del almacén · comprar". `coberturaProyecto({cierres})`: si HOY ya tiene cierre registrado, la proyección arranca MAÑANA (el stock ya es lo que quedó). El 25-nov se corrigió VSM en la nube: salida de 200 → lun 23, de 100 → mié 25 (`atOriginal`, `correccion`), registro del martes había 200 · llegó 0 · quedó 185 · usó 15, stock del proyecto 285. **PLANIFICACIÓN AUTOMÁTICA por uso diario (25-nov-2026, Gerson: "Allan necesita sí o sí 240 bolsas al día; la planificación debería ser automática, que nunca baje de 240; semana a semana vemos la anterior y programamos la siguiente")**: campo ADITIVO `material.usoDiario` ("+ uso por día" debajo del material). Con él, los días que vienen (lun–sáb de las semanas de la programación) se calculan SOLOS (`estadoConUso` en suministro-calc, con prueba): cada día tiene que AMANECER con al menos el uso; entrega = max(0, uso − amanece), primero del almacén (mandar) y lo que no hay ahí → comprar; queda = amanece + entrega − uso. HOY sin cierre arranca del stock actual; con cierre de hoy, arranca mañana con lo que quedó. La cajita es de solo lectura ("—" si no hace falta entregar) y "Guardar" se enciende cuando lo automático difiere de lo guardado (al guardar se escriben esas entregas en `dias`, para que el registro del día compare contra ellas). Sin `usoDiario` sigue el cálculo de antes (lo programado = consumo). VSM Cemento HE = 240/día. Cierre REAL del 25-nov (Allan, 2 pilotes): cemento había 185 + llegó 100 → quedó 115 (usó 170); grava y arena 12 → 0 (usó 12 c/u); FXL2 sin dato. Con eso la programación guardada quedó jue 125 (del almacén) · vie 240 (45 almacén + 195 comprar) · sáb 240 (comprar). **ENVÍOS DEL ALMACÉN automáticos (25-nov-2026, Gerson: "que a almacén le llegue automático que tiene que mandar para mañana esas 125 bolsas")**: `enviosPendientes({progs, items, cierres, hoy})` (suministro-calc, con prueba) = de la programación vigente de cada proyecto, lo que la cobertura dice MANDAR del almacén hoy o mañana. GeoSupply → Almacén lo muestra DENTRO del grupo del proyecto (pedidos al plantel o revisión; si el proyecto no tiene grupo, uno propio en naranja) como fila NARANJA "Mandar 125 Cemento HE · Automático · planificación · para el jue 26" + chip en la cabecera del grupo (Gerson: "dentro del proyecto que ya hay, en naranja"; `FilaEnvio`/`darSalidaEnvio` en suministro.jsx, lista `envios` en GeoSupplyModule) y "Ya lo mandé" (Almacén/Coordinador) da la salida almacén → proyecto en GeoInventory con `paraFecha` + `dePlanificacion`; el aviso se apaga solo porque el stock ya pasó al proyecto. `movimientosProyecto` cuenta una salida por su `paraFecha` (así el registro del día siguiente la toma como lo que llegó). Cuenta en el circulito de la pestaña Almacén y en el del panel (roles logistica y admin). Las ventanas de geocost-ui (`Modal`) van en un portal a <body> (el encabezado de GeoSupply se montaba encima). **ENVÍO PARCIAL (1-dic-2026, pedido de Óscar)**: cada fila trae "Mandé las N" (confirm) y **"Mandar parcial"**: cantidad menor a lo pedido + motivo obligatorio (`MOTIVOS_PARCIAL`: no cabe en el proyecto · el camión no aguanta · flete · no hay tanto en el almacén · otro, que exige texto) + comentario; el movimiento guarda `envioParcial {pedido, motivo, comentario}` y el motivo en `motivo`. Lo que falta NO se pierde: la cobertura lo vuelve a pedir y la fila dice "Falta mandar" con "Ya salieron N · parcial: <motivo>" (`yaSalieron`, de inv-mov del mes y el anterior). Fix: `resumenDias().mandar` contaba como "mandar del almacén" lo que cubría la obra (ahora `delAlmacen` por día). **ENVÍO DE MÁS (2-dic-2026, Óscar: "pedían 15 y mandé 50, no me dejaba")**: el botón "Mandar parcial" pasó a **"Mandar otra cantidad"** (`FilaEnvio`): menos de lo pedido = parcial (motivos `MOTIVOS_PARCIAL`), MÁS = `envioExtra {pedido, motivo, comentario}` en el movimiento (motivos `MOTIVOS_EXTRA`: lo pidió el proyecto · el camión iba con más · para adelantar los días que siguen · otro) con chip azul "Más de lo pedido · 50 de 15" en GeoInventory; `darSalidaEnvio` solo exige que el almacén tenga lo que sale. Las 50 de Villa San Miguel del 2-dic se registraron a mano ese 3-dic (Cemento HE America Estructural, para el 2-dic: proyecto 185 → 235, almacén 440 → 390).
  **OTRAS MARCAS (27-nov-2026, Gerson: entraron 640 bolsas de Cemento HE America Estructural)**: un material de la programación puede sumar otros artículos del inventario (`material.itemsExtra: [itemId]`, "+ otra marca" debajo del material en el editor, con ✕ para quitarla; `itemsDeMaterial`). Proyecto y almacén cuentan todos; los envíos automáticos se reparten empezando por la marca que más hay en el almacén (un envío por artículo, para que "Ya lo mandé" saque del correcto); el registro del día pone el conteo en el artículo principal descontando lo que las otras marcas ya tienen en el proyecto. VSM Cemento HE = Argos + America Estructural (puesto el 27-nov, con respaldo). **TABLERO DEL PROYECTO (2-dic-2026, Gerson: "este tipo de calendario no me gusta, me siento perdido; quiero ver cuánto stock hay en el proyecto, cuánto se ha mandado la semana actual, cuándo se queda sin cemento y un botón para registrar el día")**: Planificación ya NO abre el calendario. La lista ("Material en los proyectos") muestra una fila por material con lo que hay en el proyecto y "Se queda sin X hoy/mañana/el jue 3" en rojo/ámbar/verde; tocar el proyecto abre `TableroProyecto` (suministro.jsx): Registrar el día (naranja) · Editar programación (el calendario de siempre, `EditorProgramacion`) · PDF, y una `TarjetaMaterial` por material con 4 cifras (`Cifra`): En el proyecto (+ almacén) · Llegó esta semana (lun→hoy, con desglose) · Se usó esta semana · Se queda sin (`seQuedaSin`: primer día que lo del PROYECTO no alcanza, `f.obra.faltaDesde`, y hasta cuándo con el almacén), las acciones Mandar del almacén / Comprar (de `f.dias`) y "Últimos 7 días" en lista (Día · Llegó · Se usó · Quedó). `semanaMaterial` (suministro-calc, `tests/suministro-tablero.test.mjs`): el registro del día manda; un día sin registro toma lo que entró por GeoInventory (`movimientosProyecto().entradasDel`). Versiones anteriores y "Nueva versión" van al pie del tablero.
  **FALTA (fase 2)**: "Recibí" del residente con lo que llega de una compra (hoy se suma con Entrada o con la salida del almacén), alertas a Gerson/Ana/Christian/Óscar, botón "Pedir" desde Cobertura, que Neftalí cree solicitudes, consumo real desde los conteos y "pegar desde Excel". Kathleen NO participa (Gerson).
- **Accesos al sistema desde GeoTeam (2-oct-2026)**: pestaña **Accesos** (solo
  admin) en HRModule → key **`gt-usuarios`** `[{id, username, password, role,
  label (= fullName de la ficha), empId, proyectos:[shorts], activo,
  createdAt, createdBy, updatedAt, updatedBy}]`. `AccesoFormImpl` (a nivel de
  módulo): se elige el colaborador de hr-emps5, sugiere usuario
  "nombre.apellido" (`usernameSugerido`, sin acentos, único contra users.js y
  la nube) y clave `geoNNNN`, rol de `ROLES_ASIGNABLES` (users.js; admin NO se
  asigna desde ahí), proyectos como pills cuando es residente, toggle activo.
  Guardado getCloud → merge por id → set → verify. El login de App.jsx es
  ASYNC: primero USERS fijos, después `gt-usuarios` SOLO con getCloud
  (`activo !== false`); la sesión guarda `empId` y `proyectos`, que viajan en
  `moduleProps` (`userProyectos`, `userEmpId`). GeoSupply relee gt-usuarios
  al cargar, así un proyecto agregado hoy se ve sin re-loguear. La pestaña
  monta `<style>{GT_CSS}</style>` localmente para usar el vidrio (GeoTeam no
  está rediseñado). ⚠ El `useEffect` que lee gt-usuarios va ARRIBA del return
  de "Cargando…" (un hook después de un return condicional rompió el orden de
  hooks en la primera prueba).
- `GeoInventoryModule.jsx` (**GeoInventory — Inventario, ubicaciones y
  herramientas, 13-oct-2026**) + `geoinventory-calc.js` (lógica PURA,
  `tests/geoinventory-calc.test.mjs`) + `geoinventory-etiquetas.js` (PDF de
  etiquetas con QR local, paquete `qrcode`). Responde tres cosas por artículo:
  QUÉ es, DÓNDE está y CUÁNTO hay (o en qué ESTADO está). PRIMERO CELULAR
  (Óscar carga el Almacén Central caminando; Ana las oficinas; Gerson las
  herramientas de perforación). Misma estética que GeoSupply (GT_CSS, vidrio).
  **Dos tipos**: `cantidad` (cosas iguales: `stock {ubicacionId: n}`, unidad de
  las de GeoCost) e `individual` (código propio, `ubicacionId`, `estado`,
  `asignadoA` = empId de hr-emps5 + `asignadoNombre`, marca/modelo/serie; si es
  herramienta de perforación `herramienta {tipo broca|bucket|rompebolon,
  diametro}` y `maquinaId/maquinaNombre` de mq-machines cuando está en
  operación). "¿Cuántos iguales?" crea N individuales con la misma foto y
  datos, cada uno con su código. **Categorías** (6, con prefijo de código):
  materiales MAT · insumos_perforacion PER · herramientas_perforacion HER ·
  mobiliario ADM · computo TEC · otros OTR; códigos correlativos por prefijo
  asignados sobre la lista FRESCA de la nube (`siguientesCodigos`). **Estados**:
  herramientas Disponible/En operación (pide máquina)/Requiere trabajo; lo
  demás Bueno/Regular/Malo; un toque en la ficha. **Ubicaciones**
  (`ubicacionesDe`): fijas `almacen` (Almacén Central) · `vault` (GeoDrill
  Vault, sin migrar nada) · `taller` (Taller externo) + oficinas (`of:<id>`,
  las crean admin/tesorería/Ana desde Ubicaciones) + UNA POR PROYECTO
  automática (`proy:<short>`, de la lista unificada base+cp-projects); en
  `inv-ubicaciones` solo viven las oficinas y los ajustes (responsable =
  username, activa). **Historial automático**: TODO cambio pasa por
  `aplicarMovimiento(item, m)` (entrada · salida con destino/entregado a ·
  mover · ajuste · estado · asignar · editar · eliminar — valida, nunca deja
  stock negativo) y el movimiento se escribe en `inv-mov-AAAA-MM` (una key
  por mes, append con getCloud). **Guardado**: `guardarItems(fn)` aplica fn a
  la lista fresca (getCloud → set → verify por ids/updatedAt); la foto se sube
  ANTES a `cp-file-<id>` (canvas 800 px, JPEG 0.75, ~10-60 KB) y el artículo
  guarda `{fileId, name, size}`; `Foto` la carga perezosa con cache en memoria.
  **Pantallas**: Inicio (4 botones grandes Agregar/Buscar/Escanear/
  Ubicaciones + contadores + últimos movimientos) · **Agregar**
  (`AgregarFormImpl`, a nivel de módulo — ⚠ `PasoCaja` también a nivel de
  módulo: definida adentro se remontaba por tecla y el input perdía el foco):
  ubicación FIJA (localStorage `gt-inv-ubic-<user>`), foto con cámara
  (`capture="environment"`) o galería, nombre con **sugerencias contra
  duplicados** (`sugerirExistentes`: tocar "Sumar" convierte el form en
  entrada al existente; "Otro igual" copia datos y foto de un individual),
  tipo, categoría con iconos, cantidad+unidad o estado/asignado/iguales,
  botón pegajoso **"Guardar y agregar otro"** (conserva ubicación, categoría y
  unidad) · Buscar (nombre/código/serie/persona + ubicación, categoría,
  individuales, estado; Enter con un código abre la ficha — sirve para un
  lector USB/Bluetooth; botones Etiquetas (N) e Importar Excel) · Ubicaciones
  (grupos Almacén y bodegas / Oficinas / Proyectos, responsable y cuántos;
  click = Buscar filtrado; ✎ y "+ Nueva oficina" con permiso) · Herramientas
  (tablero por ubicación o tipo, pills de estado con conteo, tarjeta con foto,
  Ø, estado en color y máquina) · Movimientos (por día, buscador, "cargar un
  mes más atrás"). **Ficha** (`FichaImpl`): foto grande, código, QR (local),
  estado de un toque, ubicaciones/stock, asignado; acciones inline Entrada ·
  Salida (hacia otra ubicación y/o entregado a alguien) · Mover · Asignar/
  Devuelto · Ajustar (corrección, solo full) · Editar · Etiqueta · Eliminar
  (solo full, confirm; queda `eliminado:true` + movimiento). **QR**: la
  etiqueta codifica `<origen><BASE_URL>#inv=HER-0001`; App.jsx abre
  GeoInventory directo con ese hash (con sesión viva, o tras el login con
  rol permitido — `hashInventario`) y el módulo abre la ficha y limpia el
  hash; `EscanerImpl` usa `qr-scanner` (cámara) + campo manual. Etiquetas:
  carta, 3×8 de 2.5×1.25" (Avery 5160/8160): QR, código, nombre, ubicación.
  **Importar Excel** (`parseTabla` + `prepararImportacion`): CSV o celdas
  pegadas (tab), columnas nombre, categoria, tipo, cantidad, unidad,
  ubicacion, estado, marca, modelo, serie, asignado; resuelve ubicación y
  colaborador por nombre; plantilla descargable.
  **Permisos** (`permisosDe`, decisión de Gerson 13-oct): admin y tesorería
  TODO; `logistica` (Óscar) todo MENOS ajustar cantidades a mano (sí entradas,
  salidas, mover, asignar, estado, imprimir, importar) y, desde el 14-oct,
  SOLO en sus ubicaciones (ver ALCANCE de Óscar); `asistente_compras`
  (Ana) igual + crear oficinas; costos (Christian), compras_ops (Arturo),
  gerencia y visores SOLO VER; residentes sin acceso. `ROLES_INVENTARIO` es
  lo que usa MODULES en App.jsx.
  **GeoTeam**: `EquipoAsignadoInv` (a nivel de módulo en HRModule, lee
  inv-items SOLO con getCloud): sección "Equipo asignado (GeoInventory)" en
  Editar empleado y aviso ámbar en el form de BAJA si todavía tiene equipo.
  **Verificado el 13-oct** en viewport de celular montando el módulo con
  cada rol sobre la nube real (datos de prueba borrados después): Óscar fijó
  Almacén y cargó cemento con foto (MAT-0001, 11 KB), "cem" sugirió el
  existente y sumó 30 (150), creó una broca en VILLA SAN MIGUEL (HER-0001) y
  2 monitores iguales (TEC-0001/0002) con el primero asignado a Ana; salida de
  20 bolsas a AMICI, broca En operación en BG20H, mover y asignar, Ajustar
  oculto para Óscar; Ana creó "Oficina Operaciones" con responsable;
  Christian sin Agregar ni acciones; `#inv=HER-0001` abrió la ficha; etiqueta
  PDF generada; GeoTeam mostró el monitor en la ficha de Ana y el aviso en
  Baja. Pruebas Node: 8 (35 en total con `npm test`).
  **CAJAS Y ESTANTES (13-oct-2026, misma noche — Gerson: "las picas y
  portapicas SIEMPRE están en cajitas; necesito crear el estante, agregar las
  cajas con cuántas picas trae cada una, y que la salida se registre contra
  ESA caja leyendo su QR; son 4 estantes de 4 niveles; mañana rehago el
  inventario del Vault desde cero")**: tercer tipo de artículo `tipo:"caja"`
  — código propio **CAJ-0001** (`PREFIJO_CAJA`), `ubicacionId`, `estanteId` +
  `nivel`, y `caja {contenido (texto libre con datalist CONTENIDOS_CAJA: Pica,
  Portapica, Muela…), marca (MARCAS_CAJA), tamano jumbo|mediana|pequena,
  cantidad, capacidad}`; `nombre` = `nombreCaja()` ("Pica jumbo · Drill
  Master"). Stock de la caja = `caja.cantidad`; una caja VACÍA sigue "estando"
  en su estante (`estaEn`). `aplicarMovimiento` para cajas: **salida contra
  la caja** (cantidad ≤ lo que queda, `a` = proyecto/ubicación destino,
  `entregadoA`, guarda `contenido` en el movimiento: "−5 picas de GeoDrill
  Vault → AMICI"), entrada = rellenar (sube capacidad si se pasa), ajuste,
  mover (ubicación + estante + nivel; `deEstante/aEstante/deNivel/aNivel`).
  **Estantes** viven en `inv-ubicaciones` como `{id "est:<id>", tipo
  "estante", mueble, codigo EST-…, ubicacionId, nombre, niveles, orden, activa}` (`estantesDe`,
  `textoEstante` → "Estante A · Nivel 2"); se crean desde la pestaña
  **Estantes** ("+ Estante", prompt nombre + niveles; ✎ renombrar/niveles; ✕
  solo si no tiene cajas) o inline en Agregar ("+ Nuevo estante"). Pestaña
  **Estantes** (`renderEstantes`): selector de ubicación (Vault por defecto),
  chips de resumen por contenido (`resumenCajas`: "45 picas · 3 cajas (1
  vacía)"), "Etiquetas de las cajas (N)", y cada estante con sus niveles de
  arriba hacia abajo y las cajas como chips de color (verde llena · ámbar
  parcial · gris vacía: `nivelCaja`) — ⚠ esa pestaña se RETIRÓ el 14-oct (ver
  NAVEGACIÓN POR UBICACIONES más abajo) + "+ Caja" en cada nivel, que abre
  Agregar con ubicación, estante y nivel YA puestos (`setUltimo`). En Agregar
  la pill "Caja (picas, portapicas…)" muestra el paso "La caja": estante
  (pills) y nivel, marca, tamaño, "Cuántas trae cada caja" y "¿Cuántas cajas
  iguales?" → N cajas con código y QR propios ("Guardar 3 cajas y seguir").
  La sugerencia de una caja existente ofrece "Otra igual". La ficha de una
  caja muestra "10 de 15 picas en esta caja" en grande, el estante·nivel y
  las acciones **Salida de la caja** (cantidad, para qué proyecto, entregado
  a, nota) · **Rellenar** · **Mover** (ubicación, estante, nivel) · Ajustar
  (full) · Editar (contenido, marca, tamaño, capacidad) · Etiqueta. La
  etiqueta dice "Pica jumbo · Drill Master · 15" y "GeoDrill Vault · Estante
  A · Nivel 2". Importar Excel acepta `tipo caja` con columnas `cajas`,
  `estante` (por nombre, tiene que existir) y `nivel`. Buscar tiene la pill
  "Cajas"; Inicio suma el contador de cajas con las unidades por contenido.
  Verificado el 13-oct en celular (admin): "+ Estante" creó Estante A de 4
  niveles en el Vault; "+ Caja" del nivel 2 abrió Agregar con todo puesto y
  "Guardar 3 cajas y seguir" creó CAJ-0001..0003 (15 picas Drill Master
  jumbo, foto compartida); salida de 5 a AMICI con nota (10 de 15), rellenar
  (15), mover al nivel 3 — el tablero y la nube lo reflejaron; datos borrados
  después. ⚠ El ✕ de quitar estante lleva `aria-label="Quitar estante"` para
  no confundirse con el ✕ del modal.
  **NAVEGACIÓN POR UBICACIONES (14-oct-2026, Gerson: "la pestaña Estantes es
  ilógica; en Inicio cajitas de vidrio con las ubicaciones, pico adentro y veo
  su inventario; si tiene estantes, cajitas con los estantes, entro y salen
  los niveles, entro al nivel y salen las cajitas; cada estante, rack y nivel
  con su QR; las oficinas con un código para pegar el QR afuera")**: se
  RETIRÓ la pestaña Estantes. Pestañas: Inicio · Agregar · Buscar ·
  Ubicaciones · Herramientas · Movimientos. **Inicio** = `ruta {ubic, est,
  niv}` (estado; tocar "Inicio" estando en Inicio vuelve a la raíz):
  raíz con Escanear QR (azul) + Agregar + "Filtrar ubicaciones o escribir un
  código" (Enter con un código lo abre), tira compacta de contadores, "Tus
  ubicaciones" (donde `responsable === userKey`, resaltadas y NO repetidas
  abajo) y grupos de tarjetas `.gt-vidrio` (`tarjetaUbicacion`): Almacén y
  bodegas · Oficinas de plantel (+ Nueva oficina) · Proyectos con inventario
  (los demás tras "Ver los N proyectos sin inventario"). Todos los que entran
  al módulo ven todas (los visores también; los residentes siguen SIN
  acceso). `renderUbicacionVista` (migas, cabecera con chip del código/QR,
  Agregar aquí, + Estante / rack, Responsable; tarjetas de estantes/racks;
  "Fuera de estante" o el inventario por categoría; movimientos de aquí →
  Movimientos filtrado) → `renderEstanteVista` (tarjeta por NIVEL 1..N con
  lo que tiene, su código; Editar/Quitar; QR del estante y niveles) →
  `renderNivelVista` (cajas como `tarjetaCaja` con barra de llenado + otros
  artículos; pills para saltar de nivel; Agregar aquí con ubicación, estante
  y nivel puestos — en el Vault arranca en tipo Caja, fuera del Vault vuelve
  a Por cantidad). Proyectos y oficinas NO llevan sub-ubicaciones: todo cae
  en su inventario general (salvo que se les cree un estante).
  **Posición para TODO artículo** (`posicionDe`): individuales y cajas
  `estanteId` + `nivel`; por cantidad `posiciones {[ubicacionId]: {estanteId,
  nivel}}` (acción `ubicar` en la ficha: "Ubicar en estante"); `Mover` de
  individuales/cajas elige ubicación + estante + nivel (`PosicionPicker`).
  Helpers `itemsEnUbicacion/EnEstante/EnNivel/SinEstante`, `resumenDe`,
  `movimientosDe`. **Códigos y QR**: ubicaciones `UBI-0001` (oficina nueva lo
  recibe al crearse y se abre su QR de una; fijas y proyectos lo reciben BAJO
  DEMANDA con `asegurarCodigos` al pedir su QR — se guarda un registro
  `{id, tipo, codigo}` en inv-ubicaciones), estantes/racks `EST-0001` (al
  crearse; `mueble` estante|rack) y su NIVEL `EST-0001-N2` (`codigoNivel`).
  `resolverCodigo` + `abrirCodigo` llevan cualquier código escaneado/tipeado
  a la ficha, ubicación, estante o nivel; `#inv=` acepta todos (App.jsx no
  cambió). `QRImpl` (modal) muestra el QR grande + Imprimir etiqueta.
  **Etiquetas** (`generarEtiquetas({grandes, chicas})`, UN solo PDF —dos
  descargas seguidas las bloquea el navegador): GRANDES 4 por carta (2×2 de
  4.25×5.5", franja naranja, nombre, QR 2.6", código) para oficinas,
  bodegas y estantes; CHICAS Avery 3×8 para niveles, cajas y artículos.
  "QR de estantes y niveles" = grande del estante + chica por nivel.
  **Pestaña Ubicaciones** = administración: filas con responsable, artículos,
  estantes, chip del código/QR y ✎; "QR de almacén, bodegas y oficinas".
  **Movimientos**: filtro por ubicación (`movUbic`). **Agregar** (Gerson:
  "más compacto, aprovechemos el ancho, ese negro no me encanta"): a DOS
  COLUMNAS desde 1000 px (`dosColumnas`), tarjetas más bajas, número del paso
  en gris claro, `Segmentado` (control estilo iOS, pista gris y opción activa
  blanca) para tipo/herramienta/tamaño/nivel/mueble, foto como cuadro que
  abre la cámara + "o desde la galería", **unidad en MENÚ** (`UnidadSelect`
  con las 26 de GeoCost + "Otra…"), estante/nivel opcional para cualquier
  tipo (obligatorio para cajas si la ubicación tiene estantes) con "+
  Estante / rack" en línea. Se corrigió el placeholder que mostraba `24&quot;`.
  Verificado el 14-oct (escritorio y celular, admin y Óscar) sobre la nube
  real: Inicio con tarjetas; Vault › + Estante (EST-0001, 4 niveles) › Nivel
  2 › Agregar aquí › 2 cajas de 15 picas aparecen en el nivel; Oficina
  Operaciones nueva → UBI-0001 con su QR; Almacén › Rack A (3 niveles) ›
  cemento en nivel 3 con unidad Bolsa del menú; "EST-0001-N2" y "UBI-0001"
  tecleados abren su vista; QR del Vault generado bajo demanda (UBI-0002);
  Óscar ve "Tus ubicaciones" con el Almacén, puede Agregar y no ve Quitar;
  PDF de etiquetas revisado como imagen. Todo borrado después y el
  responsable real del Almacén (Óscar) quedó intacto.
  **HISTORIAL MÁS LEGIBLE (1-dic-2026, Gerson: "no me gusta la visibilidad del historial de envíos")**: `FilaMov` (a nivel de módulo) es la fila ÚNICA del historial en la pestaña Movimientos, en "Movimientos de aquí" de cada ubicación y en el historial de la ficha: la cantidad en grande a la izquierda con el tipo debajo (salida naranja · entrada/creado verde · conteo azul · ajuste ámbar), el artículo con su unidad, la ruta "Almacén Central → VILLA SAN MIGUEL → quien recibió", chips "Planificación · para el mié 2 dic", "Parcial · 120 de 240 · motivo" y "Registro del día", y el comentario en su cajita (el motivo automático de la planificación no se repite). En el celular la hora y quién van debajo. Movimientos suma pills Todo · Envíos y salidas · Entradas · Conteos y ajustes · Otros (`movTipo`) y, por día, el resumen "Salieron 200 Cemento HE America Estructural → VILLA SAN MIGUEL · en 3 envíos".
  **Segunda foto de la caja (20-oct-2026, Gerson)**: las cajas llevan `foto2`
  OPCIONAL (cómo se ve la caja con lo que trae). Se carga en Agregar (cuadro
  "Foto de la caja"), en Editar y "Otra igual" la copia. SOLO se ve en la ficha
  (al lado de la foto principal); tarjetas y listas siguen con `foto`.
  Se PRE-DECODIFICA en segundo plano al cargar (`precalentarFoto`) para que
  salga al instante.
  **9-nov-2026 — segunda foto para TODO artículo** (Gerson: "la impresora y
  la foto de su caja"): `foto2` ya no es solo de cajas — por cantidad e
  individuales también ("Segunda foto · ej. la caja o la placa con el número
  de serie"); "Otro igual" la copia, Editar la cambia o la quita
  (`quitarFoto2` → `foto2: null`). La portada sigue siendo `foto`. **Condición** (20-oct-2026): campo aditivo `condicion`
  nuevo | usado_bueno | usado_malo (`CONDICIONES`) en cajas, por cantidad y
  herramientas (los individuales comunes ya tienen Bueno/Regular/Malo); se
  elige al agregar (default Nuevo, se recuerda para el siguiente), chip en la
  ficha y editable en Editar. Los artículos viejos no la traen. **16-nov-2026**: también los individuales comunes (`llevaCondicion` = true para todos; caso microondas ADM-0001 de Aurea II, entregado nuevo) — su Bueno/Regular/Malo sigue siendo el estado de uso.
  **Dar salida (26-oct-2026)**: botón carbón junto a Agregar en Inicio →
  `SalidaPickerImpl` (escanear QR o buscar; solo lo que esa persona puede
  sacar) → abre la ficha con la salida ya desplegada (`accionInicial`;
  individuales abren Mover). "Tus ubicaciones" ya NO se excluyen de su grupo
  (el Vault sale en Almacén y bodegas aunque seas su responsable).
  **Grupos plegables (14-oct-2026)**: en Inicio, "Tus ubicaciones", "Almacén
  y bodegas", "Oficinas de plantel" y "Proyectos" se compactan tocando su
  título (chevron; `cerrados` en localStorage `gt-inv-grupos-cerrados`, es
  preferencia de pantalla); con el filtro escrito se abren todos. Cada grupo
  es una FILA DE VIDRIO grande (`cabeceraGrupo`: ícono, título 17.5px,
  resumen, conteo, chevron; "+ Nueva oficina" en la de oficinas) — Gerson:
  "más grandes; minimizados se veía el vacío feo". Al desplegar Proyectos
  salen TODOS (con inventario primero), sin botón "Ver los N sin
  inventario" (se retiró). Tarjetas sin alto mínimo (más compactas).
  **ALCANCE de Óscar (14-oct-2026, Gerson: "que Óscar sí pueda ver el
  inventario de todos los proyectos pero no manipularlo, y ubicaciones")**:
  `permisosDe("logistica").alcance = "propias"` → el módulo arma `editables`
  (Almacén Central + las ubicaciones donde `responsable === userKey`) y
  `puedeEn(ubicacionId)`. Fuera de ahí Óscar SOLO MIRA: Agregar e Importar
  solo ofrecen sus ubicaciones; en las vistas no salen "Agregar aquí", "+
  Estante / rack", Editar estante ni "Generar QR" (sí ve los códigos que ya
  existen) y sale el chip "Solo lectura"; la ficha (`FichaImpl` recibe
  `puedeEn`) apaga Mover/Asignar/Estado/Editar/Salida/Rellenar de lo que no es
  suyo y muestra "lo podés ver, pero lo maneja su responsable". Lo que SÍ
  hace: salida del Almacén HACIA un proyecto (el destino puede ser cualquiera)
  y entradas a sus ubicaciones; Ajustar sigue sin tenerlo. `asegurarCodigos`
  no genera códigos de ubicaciones ajenas. Admin, tesorería y Ana siguen con
  alcance "todo". Verificado el 14-oct con datos de prueba (borrados).
  **AYUDANTES por ubicación (9-nov-2026, Gerson: "Jonathan mete y saca
  inventario del Vault, el Almacén y el Taller")**: campo ADITIVO
  `ayudantes: [username]` en inv-ubicaciones (pills "También la manejan" en el
  form de ubicación, solo roles logistica/asistente_compras/residente/
  recepcion). `manejaUbicacion(u, username)` (calc) = responsable O ayudante;
  lo usan `editables` (alcance "propias") y "Tus ubicaciones"; las listas
  dicen "· también X". Datos del 9-nov: Jonathan Argueta (acceso
  `jonathan.argueta`, rol logistica, creado en gt-usuarios) es RESPONSABLE del
  Vault (antes Gerson) y AYUDANTE del Almacén y del Taller (Óscar sigue de
  responsable). ⚠ No tiene `marcaPropia` ni `ubicacion` (eso vive en users.js).
  **Panel**: GeoSafety, GeoDrill Vault y Mis Tareas llevan `oculto: true` en
  MODULES (14-oct, "de momento"): no salen en el panel; el código sigue y Mis
  Tareas se abre igual desde la tarjeta TO-DOS de la bienvenida.
  **Fuera de esta versión** (dejado preparado): historial de reparaciones,
  traslados con confirmación, aprobaciones, costos/stock mínimo, conexión con
  GeoSupply/GeoShopping, migración de GeoDrill Vault (sus 76 cajas de gdv-items
  tienen el mismo shape conceptual: contenido, marca, tamaño, estante, cantidad).
- `GeoDrillVault.jsx`, `projects.js` (base + helpers), `holidays.js`, `theme.js`,
  `gt-ui.js` (GT_CSS: tokens + clases gt-* del rediseño — lo montan App y los
  módulos rediseñados, cada quien con su propio <style>).

## Claves de datos (store = supabase.js)
`cp-purchases`, `cp-projects` (proyectos custom — GeoShopping es el dueño; HR
los lee vía resolveShortHR), `cp-providers`, `cp-file-<id>` (archivos),
`cp-prioridades` (cola de pago de Tesorería — GeoShopping es el dueño;
el ORDEN del array es la prioridad), `cp-cxp` (calendarización de pagos: acá
manda la FECHA, no el orden),
`mq-purchases`, `mq-machines`, `mq-prioridades` / `mq-cxp` (las colas de pago
de GeoMachinery, separadas de las de GeoShopping), `lg-despachos` (compartido compras/máquinas/
logística; vínculo: `sourcePurchaseId`), `hr-emps5`, `hr-atts2`, `hr-cuad`,
`hr-he` (horas extras), `hr-pays`, `hr-contracts`, etc. Jornales (nov 2026):
`hr-jornaleros` (fichas), `hr-jornal-<sábado de inicio del corte>` (asistencia) y
`hr-jornal-responsables` ({short: [username]}).
GeoLogistics (nov 2026): `lg-vehicles`, `lg-maintenances`, `lg-combustible`
(cargas de combustible), `lg-motoristas` (licencias / agregados a mano).
`gt-todos-<username>` (tareas personales — las comparten la tarjeta TO-DOS de
la bienvenida y el módulo Mis Tareas; nadie ve las de otro).
`gt-usuarios` (accesos creados desde GeoTeam → Accesos; el login los lee con
getCloud después de users.js). `hr-solicitudes` (hub de RRHH: vacaciones/permisos/
constancias/reportes que pide la gente; al aprobar alimenta hr-vacs/hr-lvs/
hr-cons) y `gt-vinculos` ({username: empId}). GeoSupply (oct 2026): `sp-solicitudes`,
`sp-cotizaciones`, `sp-config`, `sp-file-<id>`; campo aditivo `origenSupply`
en cp-purchases (borradores que vienen de una cotización aprobada).
GeoInventory (oct 2026): `inv-items`, `inv-ubicaciones`, `inv-mov-AAAA-MM`
(historial, una key por mes), fotos en `cp-file-<id>`.
GeoCost (sep 2026): `cc-config` ({tasa, historialTasa}), `cc-presupuestos`
(uno por projectCode), `cc-movilizaciones`, `cc-file-<id>` (comprobantes);
campos aditivos `partidaId` y `sobregiroJustificacion` en cp-/mq-purchases.
GeoClock (ago 2026): `gc-marks-<periodo>-<quincena>` (marcajes, ÚNICO
escritor GeoClock), `gc-firma-<markId>` (firma JPEG), `gc-foto-<markId>`
(foto automática de la tablet, 23-oct-2026), `gc-tardies`
(decisiones de RRHH sobre tardanzas, ÚNICO escritor HRModule) — ownership
separado a propósito para que tablet y RRHH nunca compitan por una key.

## Convenciones críticas
- **CELULAR = APP (3-nov-2026, Gerson: "que en el celular sea una app móvil,
  como la Apple Store, no la página de la computadora achicada")**: con
  pantalla < 768 px cada módulo cambia su encabezado + pestañas por
  `src/movil.jsx`: `BarraMovil` (☰ · ícono + nombre · iniciales), `MenuMovil`
  (cajón desde la izquierda con las secciones, un control extra como
  Subterra/Geotecnica o la tasa, Volver al panel y Cerrar sesión) y
  `TituloMovil` (título grande de la sección). El panel es `PanelMovil`
  (App.jsx, mosaicos de 2 columnas, cuenta en hoja desde abajo). Las
  ventanas (`Modal` de HR, Purchases y geocost-ui) suben como HOJA a todo el
  ancho. Solicitudes de GeoShopping/GeoMachinery = tarjetas en el celular.
  `index.html`: `maximum-scale=1` + campos a 16 px en el celular (con menos,
  el iPhone hacía zoom al tocar el login y la app quedaba corrida). Todo
  módulo o pantalla nueva tiene que verse bien a 390 px de ancho; la
  computadora NO cambia.
  **2ª pasada (3-nov-2026, "que parezca una app que fuéramos a vender;
  ordenada, que quepa sin tanto scroll")**: Inicio = `PanelMovil` con la barra
  ☰, saludo compacto, aviso "Instalá GeoCore" (Safari, se cierra) y módulos en
  LISTA AGRUPADA iOS (`.gm-grupo`/`.gm-item`); en el celular NO hay bienvenida
  animada. El ☰ de cualquier módulo trae "Otros módulos" (`AppMovilContext`
  que pone App). Login de app (marca al centro, campos agrupados). Carga =
  `PantallaCarga` (esqueleto). Patrón de pantalla compacta: `TiraMovil`
  (cifras en una fila deslizable), píldoras de vista, buscador + botón
  "Filtros" que abre `HojaMovil`, y lista/tarjetas. Aplicado a Solicitudes
  (GeoShopping/GeoMachinery), Mi RRHH, Flota y Rutas (GeoLogistics) y las
  tiras de GeoSupply (`.gm-tira`). Al abrir un módulo entra deslizando
  (`gmPush`).
  **3ª pasada (3-nov-2026, Gerson: "me encanta; el panel no, el hamburger
  queda mucho mejor; como la Apple Store con los menús abajo; los dashboards
  se miran abultados")**: `BarraInferior` (movil.jsx) = pastilla flotante
  Inicio + los 3 primeros módulos del rol (el abierto siempre se ve) + botón
  redondo aparte que abre el cajón con TODOS los módulos; vive en toda la
  app (`conBarra` en App.jsx, nunca para el kiosco `marcaje`; `.gm-con-barra`
  deja `--gm-inferior` libre abajo en el root del módulo). El Inicio
  (`PanelMovil`) es como "Products" de Apple: sin barra arriba, título grande
  con las iniciales (cuenta), módulos en mosaicos deslizables en fila,
  Pendientes como lista. `useIsMobile()` en App (no `window.innerWidth`
  suelto: al redimensionar quedaba pegado). Dashboard de GeoShopping/
  GeoMachinery en el celular: cabecera en una fila (mes · Global · PDF), UNA
  fila por proyecto con barra apilada carbón+naranja y montos en corto
  (`shortL`), dona de 150 px, barras de mes más bajas.
  **4ª pasada (3-nov-2026, Gerson: "estamos duplicando: dentro del módulo
  no quiero el hamburger arriba; que el circulito muestre chiquitos los
  otros módulos")**: dentro de un módulo la `BarraMovil` NO lleva ☰ (las
  iniciales abren `CuentaMovil`: nombre, rol, Cerrar sesión) y cada módulo
  renderiza su `<BarraInferior secciones activa onElegir principales extra
  guardia>`: la pastilla trae las SECCIONES del módulo (≤4; con más, 3 +
  "Más" → `HojaMovil` con todas, `extra` arriba; la activa siempre se ve;
  `principales` = ids que van primero) y el botón redondo abre una
  VENTANITA (`.gm-pop`) con Inicio + los otros módulos. Ícono de cada
  sección por su nombre (`IconoSeccion`, `TRAZOS_SECCION`). GeoTeam muestra
  Subterra/Geotecnica junto al título (`TituloMovil derecha`) y GeoCost la
  tasa. GeoClock pasa `guardia={conClave}`. `MenuMovil` (cajón) queda sin
  uso. App ya NO renderiza la barra en `conEntrada` (solo en `PanelMovil`).
  **6-nov-2026**: Registros de GeoClock en el celular = pills Hoy · Semana ·
  Mes + "Filtros" (`regHoja`: fechas, colaborador, proyecto, Marcaje manual,
  Excel, PDF), `TiraMovil` y una fila `gm-item` por persona (foto, entrada →
  salida, horas o estado). ⚠ La entrada `gmPush` va con `backwards`, NUNCA
  `both`: el transform que dejaba pegado convertía al root del módulo en
  bloque contenedor y la `BarraInferior` (position fixed) quedaba al final
  de la página en vez de flotar.
- **ESTILO ÚNICO DE REPORTES (26-oct-2026, Gerson: "todo reporte que
  exportemos, PDF o Excel, en estilo Apple")**: `src/reporte-estilo.js` es la
  ÚNICA fuente — reportes HTML para "Guardar PDF" (`reporteHTML` +
  `abrirReporte` + piezas `rKpis`/`rSeccion`/`rTabla`/`rChip`/`rBarra`/
  `rDona`), jsPDF (`PDF_TEMA`, `pdfCabecera`, `pdfPie`, `pdfKpi`, `latin1`) y
  Excel con exceljs (`libroExcel`, `hojaExcel`, `descargarExcel`; los CSV
  viejos pasaron a .xlsx). Blanco, carbón, UN naranja, grises; verde solo
  pagado/positivo, rojo solo negativo; empresas = carbón (Geotecnica) /
  naranja (Subterra); cero arcoíris y cero emojis. Convertidos: ejecutivos de
  materiales y maquinaria, Excel de máquinas, Acta de entrega, portada del
  Paquete de cierre, Ficha y Reporte de GeoCost, Planilla (PDF y Excel),
  Asistencia, Horas extras, Costos MO (+Excel), Costo ejecutivo MO,
  Movimientos (+Excel) y Registros de GeoClock (+Excel). A propósito NO: la
  constancia (calcada del Word), las etiquetas QR, GeoSafety/GeoDrill Vault
  (ocultos) y la plantilla CSV de importar de GeoInventory. Todo reporte
  nuevo usa este módulo.
  **14-nov-2026 — SIN LÍNEAS DE FIRMA (Gerson: "en todos los reportes, en vez de las tres líneas solas en la segunda página, abajo del cuadrito que solo diga elaborado por coordinador de operaciones, Lic. Gerson Trochez")**: `ELABORADO_POR` / `pdfElaborado(doc, x, y)` / `textoElaborado()` en reporte-estilo.js. Va pegado debajo del último cuadro (usa el espacio que queda; solo pasa de hoja si de verdad no cabe). Aplicado a horas extras, asistencia, altas y bajas, jornales (PDF y Excel), planilla (PDF y Excel), servicios eventuales y contratistas. Se quedan con su firma a propósito: el voucher ("Recibí conforme" del colaborador), el Acta de entrega y la constancia. Todo reporte nuevo termina así.
  **29-oct-2026 — HORIZONTAL, sin cortes y un PASTEL por proyecto** (Gerson:
  "cada proyecto es un color, pasteles bonitos; horizontales; que no se corte
  un proyecto a la mitad; todos los reportes así"): `reporteHTML` es apaisado
  por DEFAULT; `.rp-sec`, tablas-caja y KPIs llevan `break-inside: avoid` (una
  sección que cabe en una hoja pasa entera a la siguiente; una más larga que
  una hoja sí se parte, repitiendo el thead). La hoja se pide con MEDIDAS (`@page{size: 11in 8.5in}`), NO con
  "letter landscape": con esa palabra Chrome en Windows guardaba el PDF
  vertical con el contenido girado y al abrirlo salía de lado. `PASTEL_PROYECTOS` (2ª pasada del mismo día: 12 TONOS DISTINTOS —cielo,
  verde, violeta, turquesa, lima, magenta, café, gris, durazno, amarillo,
  índigo, oliva— porque los primeros se parecían entre sí; antes: 12 tonos,
  cada uno `{bg, base, tinta}`, sin rojos ni rosados; los primeros no se
  parecen a las celdas ámbar/azul/naranja de asistencia), `pastelesDe(shorts)`
  (un tono por proyecto en el orden del reporte), logo de Subterra más grande (62 px en HTML, 16 mm
  en jsPDF: es redondo y a 30 px no se leía), la barra del reporte avisa
  "En Destino elegí «Guardar como PDF» (no «Microsoft Print to PDF»)" (ese
  driver de Windows imprime en hoja vertical y gira el contenido), `rSeccionProyecto(pc, …)`
  (cabecera tintada) y `rProyecto(pc, texto)` (pastilla). Usados en Asistencia
  (secciones, resumen, celdas "1*" y leyenda; columnas de día de ancho fijo
  para que todas las tablas queden alineadas), Horas extras (+ tabla "Por
  proyecto" con barras), Costo MO, Costo ejecutivo MO (dona), Registros de
  GeoClock y los ejecutivos de materiales y maquinaria (dona + secciones).
  jsPDF: GeoCost Ficha/Reporte pasaron a A4 HORIZONTAL (todo es relativo a
  CW) y una categoría de partidas no se parte si cabe en una hoja; la
  Planilla (ya apaisada) no parte un grupo Permanentes/Temporales/Honorarios
  si cabe en una hoja.
  **30-oct-2026 — el PDF se BAJA DIRECTO, sin el diálogo de imprimir**
  (Gerson: "cada reporte que bajo viene así", de lado): con una impresora o
  "Microsoft Print to PDF" en vertical, Windows metía la hoja horizontal girada
  dentro de una vertical, y ni el @page con medidas ni el aviso alcanzaban.
  `abrirReporte` ahora llama `descargarReportePDF(w)`: html2canvas (ya venía
  con jsPDF) dibuja la página al ancho exacto del área imprimible y jsPDF arma
  el PDF carta en la orientación correcta (`body[data-hoja]` h|v). Los cortes
  los decide `cortesDePagina` (PURA, `tests/reporte-estilo.test.mjs`): entre
  filas o bloques, una sección que cabe pasa entera a la hoja siguiente, y una
  tabla que sigue en otra hoja REPITE su encabezado. Número "n / N" al pie. El
  PDF es imagen (JPEG ×2.4, ~0.3 MB por hoja). "Imprimir" queda como botón
  aparte; si html2canvas falla, ofrece el diálogo de imprimir. Se queda vertical a propósito: el Paquete de cierre
  (portada + facturas escaneadas), la constancia y las etiquetas.
- **Constancias desde GeoTeam (26-oct-2026)**: el "+ Generar" de Solicitudes
  → Constancias abría el `ConForm` VIEJO (texto para copiar). Ahora abre
  `GenerarConstanciaImpl` (rrhh-hub.jsx): colaborador, tipo (de trabajo solo
  si !hideSalary), vista previa calcada del Word y "Generar PDF" (guarda en
  hr-cons con `doc`). Cada registro tiene botón "PDF"
  (`pdfDeRegistroConstancia`: usa `doc`, el de su solicitud, o lo rearma con
  la ficha y la fecha de emisión).
- **Aviso de versión nueva (23-oct-2026)**: GitHub Pages cachea index.html 10
  min (`max-age=600`), así que tras publicar el navegador puede mostrar la
  versión vieja. `src/version.js` (`vigilarVersion`, iniciado en main.jsx)
  relee index.html sin caché cada 2 min y al volver a la pestaña; si el
  bundle cambió, la tablet kiosco (`marcaje`) se recarga sola y los demás
  ven la pastilla naranja "Hay una versión nueva del sistema · Actualizar".
- **SIN AMARILLO (9-dic-2026, Gerson: "no me gusta ese amarillo, no combina con el sistema")**: el tono de "pendiente / por revisar" (antes ámbar #FBEFC4 con texto #8A5A00, y los avisos viejos #FEF3C7 con borde #F59E0B) es ahora ARENA pastel: fondo `#F3E9DC`, texto `#7A5230`, avisos `#FAF5EE` con borde `#DCC9B0`. Se cambió en todo el sistema (C_AMARILLO de geocost-ui / PurchasesModule / lineas-presupuesto, TONO_H.ambar de GeoTeam, celdas INC y ½, avisos). Todo color nuevo de ese tipo usa la arena, nunca amarillo.
- **FECHAS: `hoyISO()` de `src/fechas.js`, NUNCA `new Date().toISOString().slice(0,10)`**
  (23-sep-2026, lo cazó Gerson). `toISOString()` es **UTC**: en Honduras (UTC-6)
  desde las **6:00 p.m.** ya devuelve el día SIGUIENTE. El caso: la Lic. Carolina
  registró el pago de INVERSIONES PINEDA el 22-sep a las 10:04 p.m. y el campo
  "Fecha del pago" venía pre-llenado con 23-sep, así que quedó fechado el 23 —
  y Supply Chain (que agrupa por `paymentDate`, correctamente) lo mostró el 23.
  El bug NO estaba en Supply Chain sino en el DEFAULT del form de pago. Estaba
  repetido en **18 lugares** (HRModule ×8, LogisticsModule ×6, GeoDrillVault ×2,
  PurchasesModule ×1, MachinesModule ×1) — todos migrados a `hoyISO()`, que usa
  `Intl` con `timeZone: "America/Tegucigalpa"` (no `toLocaleDateString` a secas:
  así da la fecha de Honduras aunque la laptop esté en otra zona, mismo criterio
  que `ahoraTegus()` de GeoClock). `diaHN(iso)` convierte cualquier timestamp al
  día de Honduras. ⚠ ÚNICA excepción legítima que quedó: la aritmética sobre una
  fecha PURA (`new Date(endDate).getTime() + 86400000` en ContractForm) — ahí
  UTC es correcto porque la entrada ya es medianoche UTC.
  **Datos históricos**: 133 pagos de cp-purchases (L 5.08M) quedaron fechados un
  día adelante. Se auditó: **ninguno cruza de mes**, así que los reportes
  mensuales y el cierre contable NO están distorsionados — solo el día exacto.
  NO se corrigieron en masa: es data contable y no se puede distinguir "el
  default la traicionó" de "eligió el día siguiente a propósito" (la
  transferencia puede aplicarse al otro día). Si hace falta, se corrigen una por
  una desde el propio form de pago.
- **Guardado robusto**: nunca fire-and-forget en datos importantes. Patrón:
  `const ok = await store.set(...)` → si falla, alert + mantener modal abierto.
- **Guardia anti-pisada del auto-refresh (20-ago-2026)** — la VERDADERA causa
  de "se confirma pero la tarjeta sigue ahí / se va a la segunda": los diálogos
  nativos (confirm/prompt) hacen blur+focus de la ventana; el focus dispara el
  auto-refresh EN PARALELO con el guardado, que lee la nube de ANTES del save
  y pisa el estado local con la foto vieja. Fix en los 3 módulos con despachos/
  compras: `lastLocalMutAtRef` se estampa en cada setPurchases/setDespachos
  (wrappers sobre `_setXRaw`); refreshFromCloud se salta (pre y post fetch) si
  hubo mutación local hace <8 s. OJO en tests E2E: interceptar confirm() oculta
  este bug — reproducirlo despachando `window.dispatchEvent(new Event("focus"))`
  tras el click.
- **Responsable de cierre contable con filtro (20-ago-2026)**: el campo
  `cierreResponsable` ahora es dropdown de USERS (form + select inline en las
  cards de "Por cerrar contable", guardado con updatePurchase + audit). El
  tablero conta se FILTRA: no-supervisores ven SUS compras + las sin asignar;
  supervisores (Purchases: admin/tesorería desde el 28-sep-2026 — antes
  admin/gerencia/visor_compras; Machines: admin/gerencia) ven todas + selector por responsable (`contaResp`,
  "__sin__" = sin asignar). Asignarle otra persona a una card la saca de tu
  vista al instante.
- **Verify SEMÁNTICO, no por count** (20-ago-2026): comparar
  `cloud.length !== light.length` post-save daba error FALSO cada vez que otro
  usuario creaba una solicitud durante los ~2 s del guardado — y el modal
  quedaba abierto, así que la compra parecía "trabada" aunque sí se había
  guardado (con 5 personas trabajando pasaba seguido). Ahora se verifica que
  TODOS los ids propios estén en la nube; si la nube trae de más, son de otro
  usuario y se incorporan al state (`setPurchases([...d, ...ajenas])`).
- **Escrituras full-array SIEMPRE con `store.getCloud`** (ago 2026, así se
  borraban solicitudes de pago de Fernando en GeoMachinery): `store.get` cae
  al cache local en timeout, y el merge contra una foto vieja escribe el
  array SIN lo que otros crearon — y el verify con `store.get` se auto-
  confirma. Regla: pre-fetch y verify con `getCloud`; si la nube no responde
  **abortar** con alert (no guardar). Aplicado en sP de GeoShopping/
  GeoMachinery + guardia si el guardado borraría >1 unidad, mergeById
  (cp-providers/cp-projects/mq-machines, clave `id||short`) y en los
  uploadFicha de GeoShopping/GeoLogistics. En `supabase.js`, el re-sync
  automático (cache local más nuevo) ya no sube el array tal cual: rescata
  las filas de la nube **creadas después** del cache (createdAt/fecha/date)
  — las más viejas que faltan son borrados propios pendientes y no reviven.
- **Grids/forms críticos** (patrón anti-pérdida de HE, jul 2026): los
  componentes definidos DENTRO de un módulo se remontan con cualquier
  re-render del padre (fotos cargando, resize) y pierden el estado local —
  así se guardó vacía una hoja de HE. HorasExtrasGrid usa `heDraftRef`
  y AttendanceGrid usa `attDraftRef` (espejo del estado en un ref del padre,
  restaurado al remontar si dirty; se descarta al cerrar; así se perdió
  también la asistencia de Subterra 30-jul). Guardados de arrays compartidos: merge por unidad
  contra `store.getCloud()` (lectura directa a nube, sin cache) + verify
  releyendo la nube + guardia anti-vaciado con confirm. No usar `store.get`
  para merges (puede devolver cache local viejo y dispara re-syncs).
- **NUNCA `store.set(k, null)`** — la columna `value` de app_data es NOT NULL:
  el upsert revienta con 400 y le sale al usuario el banner rojo "No se
  sincronizó a la nube" aunque la operación real haya funcionado (pasó al
  borrar una llegada tarde con firma, 19-ago-2026). Para borrar de verdad:
  `store.remove(k, { quiet })` (DELETE de la fila + limpia cache local;
  `quiet: true` no dispara el banner en borrados best-effort).
- **NUNCA `window.open()` después de un `await` (10-sep-2026, caso Arturo)**:
  las fichas de recibido "no se veían" porque `FileSlot.openFile` bajaba el
  `cp-file-*` de la nube (1-5 s) y DESPUÉS abría la pestaña — Safari/iPad
  bloquean ese popup siempre y Chrome cuando vence el gesto, y el `if (w)`
  se lo tragaba en silencio. Para ver un adjunto usar `<VisorArchivo archivo
  onClose>` de `src/visor-archivo.jsx` (portal a body, zIndex 10000 — por
  encima del banner de sync 9999 —, blob URL sin fetch, "Abrir en pestaña" /
  "Descargar" SÍNCRONOS dentro del click, Esc y click en el fondo cierran,
  foco al abrir). Migrados: FileSlot y constancia/proyectos/cerradas de
  GeoShopping y GeoMachinery, card del kanban de GeoLogistics, comprobante
  de GeoCost, adjuntos EPP de GeoSafety y FileSlot de GeoDrill Vault. Los
  `window.open("", "_blank")` síncronos de los reportes HTML sí funcionan y
  se dejaron.
- **Borrar siempre con confirm()** (las cuadrillas se perdieron una vez por un × sin confirm).
- **Proyectos**: lista unificada base+custom con `resolveShortHR` en HR
  (los shorts de compras GANAN sobre aliases legacy de projects.js — caso PLANTEL).
- **PDF (jsPDF)**: helvetica NO soporta emojis (salen como "&") — texto plano.
  Ficha = "Acta de Entrega y Recepción", 1 página, branding naranja
  #E8762D/carbón/beige + logo `public/brand/logo-color.png` vía BASE_URL.
- Estética app: naranja #E8762D, carbón #2C2A28, beige #FFFBF5/#DBD4C8,
  montos en verde #059669. Español hondureño (voseo) en UI y con el usuario.
- Commits: mensaje en español + `Co-Authored-By: Claude <modelo> <noreply@anthropic.com>`.

## Reglas de negocio clave
- Flujo compra: borrador → validado → pagado (solo Carolina/tesorería; admin+costos
  emergencia) → finalizado (comprobante) → coordinar (Ana/Fernando) → logística →
  entregado → ficha (Jorge) → lista. Máquinas puede "Cerrar sin logística".
- **Regla del "1 verde" (ago 2026, aprobada por Gerson)**: (1) ENTRADA marcada
  en GeoClock = "1" al abrir la hoja (la siembra es al ABRIR, no al marcar —
  ownership por key: la tablet nunca escribe hr-atts2). La SALIDA no gatea el
  "1" a propósito (se olvida seguido; sirve para horas laboradas en Registros).
  (2) Tarde = "1" sujeto a decisión de RRHH: aprobada día completo, denegada
  proporcional; **pendiente cuenta día COMPLETO** → PayrollGen avisa con
  confirm si hay pendientes de la quincena (getCloud fresco; si la nube no
  responde avisa "no se pudo verificar" y genera igual). Guard `chk`/`chkRef`:
  bloquea botón e inputs de periodo/quincena durante el chequeo (si no, cambiar
  el periodo a mitad del await guardaba líneas de la quincena vieja con el
  periodo nuevo). (3) Día cerrado sin entrada = el HUMANO confirma el 0 —
  banner "⏰ Posibles NSP según GeoClock" en el grid (`nspSugeridos`): solo
  asignados a PLANTEL/ADMINISTRACIÓN (`esProjClock`), solo días < hoyTegus()
  donde la tablet SÍ registró alguna entrada (`diasConMarcaje` — si nadie marcó
  no sugiere nada), celda vacía y día no bloqueado por alta/baja. El botón
  aplica los 0 al BORRADOR (setData); nada persiste hasta "Guardar asistencia".
  Se decide a mano porque una ausencia puede ser permiso, vacación, INC o que
  andaba en proyecto.
- **Semana Morazánica (15-oct-2026)**: `holidays.js` → `SEMANA_MORAZANICA[año]`
  reemplaza los fijos 3/12/21 de octubre por los días que fija el Gobierno
  (2026: 8, 9 y 10; el 7 arrancó a las 12 m. y queda como día regular). Cada
  año nuevo hay que agregarlo; sin entrada se usan los fijos. Solo cambia qué
  día es feriado: lo guardado en hr-atts2 (TF del 3, etc.) NO se toca.
- Asistencia: cuadrilla por quincena es la fuente de asignaciones; domingos/feriados
  auto "1" (descanso pagado). Ciclo día regular: ""→1→0→INC→V→"" (V=vacaciones,
  día pagado, teal). Días BLOQUEADOS por alta/baja NO cuentan en totales/costos
  aunque tengan valor guardado (fix Norman 30-jul). Hora de entrada payByHour
  hasta 11:00 (José Miguel). Resumen por proyecto: personas + NSP + INC + VAC.
  PDF: "1" regular sin color; celdas con * llevan el color del proyecto donde
  trabajó ese día (`PROJ_PALETTE` SIN rojos ni rosados desde el 30-sep-2026:
  el rojo es del NSP y un "1*" en vino —Villa San Miguel— se leía como
  inasistencia; frambuesa/vino/magenta → pizarra/café/petróleo); al final "RESUMEN PARA PLANILLA" (NSP/INC/V con días y total).
- **ÚLTIMO DÍA EN LA EMPRESA (30-sep-2026, pedido de Gerson; revierte el
  "día de baja" del 14-sep)**: el `endDate` de un empleado con status
  `inactive` es el **último día que estuvo en la empresa** = hasta ese día
  (inclusive) se le paga ("para que la Lic. Carolina sepa hasta cuándo se le
  paga"). Lo que viene DESPUÉS sale en gris, domingos y feriados INCLUIDOS (no
  se le paga el descanso posterior). Helper único `fueraPorBaja(e, dStr)` =
  `dStr > e.endDate` a nivel de módulo en HRModule, espejado en
  `geocost-calc.js` (`calcCostoMOPuro`) — **si cambia uno, cambiar el otro**.
  Rótulo único en BajaForm, edición de movimiento, ficha (empleado inactivo) y
  columna del reporte de Movimientos (tabla + HTML/PDF): **"Último día del
  colaborador en la empresa"**. El form de baja muestra "se le paga hasta el X;
  gris desde el X+1" (`diaSiguiente`). La conversión a permanencia ya
  registraba la baja del temporal el día anterior al efecto (= último día), así
  que ahora es consistente. ⚠ Bajas cargadas entre el 14-sep y el 30-sep (Luis
  Felipe 22-sep, Julia 26-sep, Luis Fernando 28-sep…) se tipearon con la regla
  "primer día fuera": con la regla nueva se les paga un día más. Gerson decidió
  NO corregirlas (1-oct-2026: "será de ahora en adelante") — no re-litigar.
  **Días ya pagados en la LIQUIDACIÓN (9-dic-2026, Gerson — caso Ariel Zambrano, último día 6-dic)**: casilla "Los días trabajados ya se le pagaron en la liquidación" en Registrar baja y en Editar movimiento (bajas) → `pagadoEnLiquidacion: true` en la ficha (hr-emps5) y en el movimiento; `entraEnPlanilla` deja FUERA a un inactivo con esa marca (no se le calcula la quincena de su baja). Prueba en `tests/planilla-calc.test.mjs`. Ariel se marcó en la nube el 9-dic.
  **Buscador de colaborador (29-oct-2026)**: en Registrar BAJA el `<select>`
  nativo salía en blanco con los nombres cortados en Chrome de Windows (un
  select de ~1,800 px de ancho dentro del modal `wide`). `BuscadorEmpleado`
  (a nivel de módulo en HRModule): escribís nombre/cargo/DNI, tocás, y queda
  la tarjeta con "Cambiar"; Enter con una sola coincidencia la elige. En Baja
  solo ofrece a los que NO están `inactive`. También en el form de
  Bonificación (el otro select a todo lo ancho).
  `EditMovForm` SINCRONIZA `emp.endDate` y la tabla de BAJAS marca con ⚠️ las
  filas cuya ficha quedó desfasada. Solo bloquea con status `inactive`: los
  temporales ACTIVOS traen un endDate de contrato que queda viejo al renovar.
- Costos MO (HR): costo diario = (salario + bonificación) / 30 × días pagados
  (DT×2, DT2/TF×3, INC=1, NSP=0). **calcCostoMO SUMA TAMBIÉN LAS HORAS EXTRAS**
  pagadas en esa quincena (quincena vencida) — auditado 19-ago-2026 contra la
  data cruda: Subterra ago-2026 = L 334,703.68 asistencia + L 29,308.00 HE (de
  2Q julio) = L 364,011.68 exacto. La tarjeta del Dashboard decía "real, por
  asistencia" (incompleto) → ahora "asistencia + horas extras pagadas". Reporte PDF/CSV por proyecto/quincena.
- Horas extras: hora base = salario/30/8 (SIN bonificación); 4-7pm +25%,
  7-10pm +50%, 10pm-12am +75%, domingo ×2 todas. SÁBADO: jornada hasta 11am,
  la 1ª banda (+25%) corre 11am-7pm (grid muestra "11-7"; mult 25/50/75 igual,
  solo domingo es ×2). PAGO QUINCENA VENCIDA: HE de 1Q se pagan fin de mes
  (2Q); HE de 2Q el 15 del mes siguiente. En Costos aparecen en la quincena
  en que se PAGAN (desembolso). Salario base de HE ajustable por colaborador
  (arreglos: cobran HE a salario mínimo, no al real) — mapa global
  `hr-he-salbase` {empId: salario}, overlay "⚙ Salario base de HE" en el grid,
  heHoraBase lo lee (aplica a Costos), marca "*". Se persiste con "Guardar HE"
  (el ajuste vive local en la grid para no remontarla a mitad de edición).
- Dashboard compras: mensual (selector "Mes de análisis"), dona = % gasto del mes
  por proyecto, tabla por pagar (Carolina)/pagado mes, "Suministro pendiente"
  (falta entregar por proyecto / Ana-Fernando sin coordinar / logística sin entregar).

## Usuarios (users.js — passwords en texto plano, deuda técnica conocida)
admin=administrador/1234geo · tesorería=carolina (ago 2026: GeoTeam COMPLETO
igual que admin + super de tardanzas) · costos=christian ·
coordinador_maquinas=fernando · asistente_compras=ana · recepcion=jorge
(GeoTeam solo-fotos + fichas) · logistica=oscarpaz (GeoTeam: SOLO aprobador
de llegadas tardías de su tablet) · marcaje="Marcaje de Asistencia" (tablet
de oficina/administración: SOLO GeoClock, kiosco) · compras_ops=arturo ·
gerencia (solo lectura). El horario 7–16 se llama "Campo" en UI (key
interna sigue siendo "plantel" por compatibilidad de fichas guardadas).

**Heydee Fonseca e Isaac Vásquez (16-nov-2026)**: trabajo parcial para cerrar con Contabilidad el atraso de facturas (factura original + validación fiscal + comprobante de transferencia; la constancia de pagos a cuenta ya viene en el paquete). Accesos `heydee.fonseca` / `isaac.vasquez` en gt-usuarios, rol PROPIO **`cierre_conta`** ("Cierre contable", sin ficha): en el panel solo GeoShopping y GeoMachinery, y adentro SOLO las pestañas **Accounting** (entran ahí) y **Proveedores** (`isCierreConta` en PurchasesModule; cuenta como `isVisorCompras` → solo lectura). En Accounting ven TODAS las compras por cerrar y cerradas (`veTodasConta` = admin, tesorería y visores) y bajan el Paquete PDF; no suben facturas, no cierran y el select "Cierra" está apagado. **Solo Heydee edita proveedores** (`esEditoraProveedores` por username: crear y editar, sin "Eliminar proveedor"; Gerson: "nos los va a actualizar"); Isaac solo los mira. **Rol al recargar (16-nov-2026)**: la sesión guarda el rol del login; ahora App.jsx RELEE de la nube (`getCloud gt-usuarios`) el acceso de quien no está en users.js al cargar la página: desactivado → sale; rol/nombre/ficha cambiados → se actualiza la sesión (si cambió el rol, vuelve al panel). Un cambio en Accesos se aplica con F5, sin cerrar sesión. **Jorge Castellanos (recepcion, 9-dic-2026)**: además de lo suyo, en Accounting ve TODAS las compras por cerrar y cerradas como Heydee e Isaac (`veTodasConta` incluye `isRecepcion`), en GeoShopping y GeoMachinery. En GeoTeam suma la pestaña Asistencia (hojas, cuadrillas, horas extras; llegadas tardías solo las mira), sin montos (`hideSalary`). **Ficha en campo (16-dic-2026)**: Jorge ve todas las fichas sin montos y en "Editar ficha" cambia SOLO la foto y los datos personales (identidad, sexo, nacimiento, teléfono, correo, `direccion` — campo nuevo): `src/ficha-campo.jsx` + `ficha-campo-calc.js` (`tests/ficha-campo.test.mjs`). En la pill Jornales (`verPago={false} soloCampo`) edita foto, identidad, teléfono y la identidad escaneada, sin ver el pago por día. Todo se guarda con `aplicarCampos` (solo los campos permitidos de esa persona sobre la nube fresca) y `store.set(k, v, { soloNube: true })`: sin señal no queda copia local que después pise a otros.

**Yaquelin Burgos — asistente administrativa de El Salvador (2-dic-2026, Gerson: "marca la asistencia en GeoTeam y carga los POs en GeoShopping")**: rol PROPIO **`asistente_sv`** (users.js `ROLE_LABEL`/`ROLES_ASIGNABLES`; sin ficha de GeoTeam no se puede asignar desde Accesos). Acceso `yaquelin.burgos` en gt-usuarios, `operaciones: ["sv"]`, amarrado a su ficha de hr-emps5@sv. **GeoTeam** (`isAsistenteSV` en HRModule): SOLO Asistencia y Mi RRHH, `hideSalary`; en Asistencia ve la caja **Contratistas** y en Mi RRHH "Asistencia de campo" (`ContratistasSV` con `soloAsistencia`, como el PM: marca días y horas extra, sin montos, ISR ni estimación de pago; `soloContratistasSV`/`veCampo`, solo en operación SV). **GeoShopping** (`isAsistenteSV`/`canDraft` en PurchasesModule, solo modo compras): ve SOLO la pestaña Solicitudes, crea solicitudes y edita las que sigan en BORRADOR (`canEditOps`), pero el form (`soloBorrador`) NO trae "Aprobar y enviar a Tesorería": otra persona (Gerson/Christian) las valida y las manda; no toca proyectos, pagos ni proveedores. **Retención de ISR 10 % en la solicitud (2-dic-2026, pedido de Yaquelin: "no se descuenta automáticamente")**: en `PurchaseFormImpl` con líneas a mano y SOLO en El Salvador, casilla "Retención de ISR 10 %" (campo aditivo `retencionIsr` + `retencionIsrMonto`): `totalDe(p, suma)` = subtotal × (1 + IVA si se suma) − 10 % del SUBTOTAL; el monto total (lo que paga Tesorería) sigue a esa cuenta mientras nadie lo toque, y el resumen dice "Subtotal · IVA · Retención ISR 10 % · Total a pagar" (cuadra con la cotización: 1,333.33 − 133.33 = 1,200.00). ⚠ Pendiente: el modo con receta (`LineasPresupuesto`) y el borrador que viene de GeoSupply no la traen; GeoCost reparte `amount` (ya neto) entre las partidas. Su clave se entregó a Gerson el 2-dic-2026; se cambia desde GeoTeam → Accesos.

Arturo (compras_ops) salió de la empresa: usuario retirado el 26-oct-2026
(`USUARIOS_DE_BAJA` en users.js: el login lo rechaza, una sesión abierta se
cierra al recargar y GeoTeam → Accesos no deja recrear ese usuario).

## Pendientes conocidos
- Duplicado Junior Josue Zambrano: RESUELTO (borrado por el usuario, ago 2026).
- GeoClock arrancó en plantel central (ago 2026) — falta cuadrilla 2Q 2026-08
  (el candado bloquea el marcaje hasta que RRHH la genere) y llenar sexo/
  horario en las fichas (KPI de género marca 0/32). Si funciona esta
  quincena, la siguiente se agrega a los proyectos.
- hr-pays: hasta el 16-oct-2026 solo tenía una planilla de prueba de
  Subterra (1Q ago, v2). La planilla real arranca con la 1Q oct-2026 que
  genere la Lic. Carolina desde el sistema.
- Ideas futuras: reasignación por día en grid HE, workflow Node 24 en
  deploy.yml, mover auth a Supabase, GeoClock como app móvil.
- **INVESTIGAR (24-sep-2026): botón "Proveedor" parece BORRAR una ficha ya
  subida.** Caso real: MAT-2026-0284 (Multitornillos, Retención-Aurea).
  Logística subió la ficha firmada el 7-sep (`delivery.fichaFile` con
  contenido). El 12-sep Ana marcó la compra como "La entrega el proveedor"
  desde Por coordinar (modal `entrega-directa`) — y `delivery.fichaFile`
  quedó en `null`, solo sobrevivió `fichaUploadedAt`. La compra quedó en
  Entregas de proveedor pidiendo una ficha que ya existía. Sospecha: el modal
  de entrega directa arma el objeto `delivery` desde cero (o con un shape que
  no preserva `fichaFile`) en vez de mergear sobre el `delivery` existente.
  Revisar el handler del modal `entrega-directa` en PurchasesModule.jsx
  (busca dónde se construye `delivery` con `entregaDirecta: true`) — debería
  hacer `{...(purchase.delivery||{}), entregaDirecta:true, arrivalAt, ...}`
  y NO pisar `fichaFile`/`fichaUploadedAt` si ya estaban. Pendiente de
  confirmar con más casos si es un patrón o fue aislado.

**Jorge en GeoSupply = igual que Ana (14-dic-2026, Gerson: "mismo acceso que Ana, igualito")**: el rol `recepcion` (solo Jorge Castellanos, `jorge` en users.js) entra a GeoSupply (MODULES en App.jsx), `rolSupply` lo trata como `"compras"` (mismas pestañas y permisos que Ana: cotizar, devueltas, etc.) y `contarPendientes` le cuenta lo mismo que a `asistente_compras` en el circulito del panel.
