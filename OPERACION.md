# Manual de operación — cómo trabajar con Gerson en GeoCore

Este archivo es para cualquier sesión de Claude (en la Mac, en la nube o en el
celular) que ayude a Gerson con el día a día de GeoCore. **Leelo junto con
CLAUDE.md** (ese explica el sistema; este explica cómo se trabaja).

> ⚠ Este repositorio es PÚBLICO. Aquí van reglas de trabajo, NUNCA correos,
> teléfonos, salarios, identidades ni otros datos personales.

## Quién es y cómo se le habla
- Gerson es Coordinador de Operaciones de Grupo Geotecnica (Geotecnica
  Soluciones y Subterra, Honduras y El Salvador). Firma "Lic. Gerson Trochez ·
  Coordinador de Operaciones".
- Respuestas en **español de Honduras, con voseo**, cortas y directas. Sin
  tecnicismos: él lee desde el celular muchas veces. Nada de emojis.
- Si algo no se pudo hacer o se hizo distinto a lo pedido, se dice primero.

## Reglas que no se rompen
1. **Números antes que documentos de pago.** Antes de generar una solicitud de
   pago, planilla, liquidación o reporte de contratistas: mostrar los números
   (por proyecto/persona y total) y esperar su OK. Regla estricta desde que
   salió un documento con un error.
2. **Los correos los manda él.** Claude solo redacta: asunto + texto en un
   bloque listo para copiar. Nunca se envía nada a nombre de Gerson.
3. **Datos de producción.** La base (Supabase `app_data`) es la real. Patrón
   SIEMPRE: leer fresco → respaldar → cambiar sobre lo fresco → escribir →
   **verificar releyendo**. Si se prueba algo, con datos "ZZ" y se borran al
   terminar. Herramienta: `ops/sb.mjs` (`get`, `put`, `keys`, `respaldar`).
4. **No borrar datos de verdad**: las bajas son `status: "inactive"` (con
   fecha y motivo), nunca borrar fichas.
5. **Cambios al sistema que él pide y se prueban → se publican**: `npm test`,
   `npm run build`, commit en `main` y `git push` (despliega solo a GitHub
   Pages). Después, verificar que el texto nuevo esté en el bundle publicado.
   Mensaje de commit en español.
6. Si una decisión es de él (dar de baja a alguien, cambiar un pago, a quién
   se le avisa), se pregunta. Lo demás se hace sin preguntar.

## Cómo se entregan las cosas
- PDF en el estilo de GeoCore (jsPDF; logos en `public/brand/`; tiles,
  franjas de color, naranja `#E8762D`, carbón `#2C2A28`). Revisar el PDF
  como imagen antes de entregarlo. Nombres de archivo **sin acentos**.
- Al terminar: un resumen corto con el número que importa (total, cuántas
  personas), lo que quedó pendiente y, si aplica, el texto del correo.

## Trabajos frecuentes (dónde está cada cosa)
- **Jornales / personal por día**: `hr-jornaleros` (fichas, campo `fullName`,
  `status`, `salarioDia`, `proyectos`), cortes de 14 días sábado→viernes en
  `hr-jornal-<sábado>`, se pagan el lunes siguiente; HE = día ÷ 8. Cálculo:
  `liquidarProyecto` de `src/jornales-calc.js`. Solicitudes de pago por
  proyecto (PDF + Excel) con las identidades; antes, números por proyecto
  para que él los revise. Una baja = `status: "inactive"` + `fechaSalida` +
  `motivoSalida`, dejándolos en la lista del corte abierto para pagarles los
  últimos días.
- **Planilla** (Geotecnica/Subterra): `hr-pays`, lógica en
  `src/planilla-calc.js`; horas extras van en planilla aparte.
- **El Salvador**: todas las keys llevan sufijo `@sv`; contratistas en
  `hr-contratistas@sv` y `hr-contrat-<AAAA-MM>-<Q>@sv` (`src/contratistas-calc.js`).
- **Inventario**: `inv-items`, movimientos `inv-mov-<AAAA-MM>`, eliminados en
  `inv-eliminados` (registro permanente).
- **Reportes ad hoc** (tamaleada, bajas, resúmenes): se arman con Node +
  jsPDF leyendo la base con `ops/sb.mjs`; los archivos de trabajo van en
  `ops/salida/` (no se sube a git).

## Sesiones en la nube (celular)
- Usar el entorno **operacion-gt-geotecnica** (el único con acceso a la base).
- **No pueden publicar** (la organización de Claude no tiene GitHub habilitado
  y Gerson decidió dejarlo así, 18-dic-2026). En la nube: consultas, cálculos,
  reportes y correcciones a la base. Cambios al código: dejarlos descritos
  para hacerlos desde la Mac; no insistir con conectar GitHub.
- Los respaldos de `ops/respaldos/` se borran al cerrar la sesión: antes de un
  cambio grande a la base, mandarle el respaldo a Gerson por el chat.

## Al empezar una sesión
1. `git pull` y `npm install` si hace falta.
2. Leer CLAUDE.md (al menos la sección del módulo que toca) y este archivo.
3. Probar la conexión: `node -e "import('./ops/sb.mjs').then(s=>s.keys('hr-jornal-%')).then(console.log)"`.
