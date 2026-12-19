import test from "node:test";
import assert from "node:assert/strict";
import { PLANTILLAS_BASE, evaluacionesVisibles, configEfectiva, cicloActivo, equiposDe, notaDe, pctDe, etiquetaNota, validarEnvio, nuevaEvaluacion, evaluacionDe,
  puedeVer, puedeEditar, esSobreMi, avanceEquipo, resumenCiclo, pendientesDe, plantillaDeMiembro, validarEquipo, validarPlantilla, calificacionesPorPersona, fechaLarga, diasParaLimite, textoLimite } from "../src/evaluaciones-calc.js";

const cfg = { equipos: [
  { id: "e1", habilitado: true, nombre: "Jefaturas de Operaciones", evaluador: "administrador", evaluadorNombre: "Lic. Gerson Trochez", plantillaId: "pl-jefaturas", miembros: [
    { id: "m1", tipo: "emp", empId: "ana", nombre: "Ana Vásquez", cargo: "RRHH", plantillaId: "pl-rrhh" },
    { id: "m2", tipo: "emp", empId: "fer", nombre: "Fernando Díaz", cargo: "Máquinas", plantillaId: "pl-maquinas" },
    { id: "m3", tipo: "emp", empId: "osc", nombre: "Oscar Paz", cargo: "Logística", plantillaId: "pl-logistica" }] },
  { id: "e2", habilitado: true, nombre: "Servicio técnico", evaluador: "fernando", evaluadorNombre: "Lic. Fernando Diaz", plantillaId: "pl-servicio", miembros: [
    { id: "m4", tipo: "emp", empId: "mag", nombre: "Magdiel Tercero", cargo: "Coordinador Mecánica" }] },
  { id: "e3", nombre: "Cabezas", evaluador: "raul.flores", evaluadorNombre: "Dr. Raúl Flores", plantillaId: "pl-jefaturas", miembros: [
    { id: "m5", tipo: "emp", empId: "ger", nombre: "Gerson Steve Trochez Cubas", cargo: "Coordinador de Operaciones" },
    { id: "m6", tipo: "libre", empId: null, nombre: "Ing. César Iglesias", cargo: "Director de Diseño" }] },
] };
const ciclo = cicloActivo(cfg);
const llena = (ev, n) => ({ ...ev, criterios: ev.criterios.map(k => ({ ...k, nota: n })), fortalezas: "Responsable", mejoras: "Delegar más" });

test("plantillas de arranque: todas con nombre, 8 criterios (5 del puesto + 3 estándar) y pesos válidos", () => {
  assert.ok(PLANTILLAS_BASE.length >= 10);
  // Los que evalúa la Lic. Carolina llevan 7: sin puntualidad (Gerson, 19-dic-2026).
  const DIRECCION = ["pl-operaciones", "pl-finanzas", "pl-maquinas-fondos"];
  for (const p of PLANTILLAS_BASE) {
    assert.equal(validarPlantilla(p), "", p.nombre);
    assert.equal(new Set(p.criterios.map(k => k.id)).size, p.criterios.length, p.nombre);
    if (p.id.startsWith("pl-gerencia")) { assert.equal(p.criterios.length, p.id === "pl-gerencia-diseno" ? 5 : 7, p.nombre); continue; }   // los del Dr. Flores
    if (DIRECCION.includes(p.id)) { assert.equal(p.criterios.length, 7, p.nombre); assert.deepEqual(p.criterios.slice(-2).map(k => k.id), ["presion", "actitud"], p.nombre); continue; }
    assert.equal(p.criterios.length, 8, p.nombre); assert.deepEqual(p.criterios.slice(-3).map(k => k.id), ["puntualidad", "presion", "actitud"], p.nombre);
  }
  for (const id of ["pl-rrhh", "pl-maquinas", "pl-logistica"]) { const p = PLANTILLAS_BASE.find(x => x.id === id); assert.equal(p.criterios.length, 8); assert.deepEqual(p.criterios.slice(-3).map(k => k.id), ["puntualidad", "presion", "actitud"]); }
});

test("sin nada guardado hay criterios y el ciclo del cierre 2026", () => {
  const c0 = configEfectiva(null);
  assert.equal(c0.equipos.length, 0); assert.equal(c0.plantillas, PLANTILLAS_BASE); assert.equal(cicloActivo(null).id, "cierre-2026");
});

test("cada quien ve solo los equipos que evalúa; cada miembro con SUS criterios", () => {
  assert.deepEqual(equiposDe(cfg, "fernando").map(e => e.id), ["e2"]);
  assert.deepEqual(equiposDe(cfg, "ana"), []);
  const e1 = cfg.equipos[0];
  assert.equal(plantillaDeMiembro(cfg, e1, e1.miembros[0]).id, "pl-rrhh");       // Ana no se evalúa como Fernando
  assert.equal(plantillaDeMiembro(cfg, e1, e1.miembros[1]).id, "pl-maquinas");
  assert.equal(plantillaDeMiembro(cfg, cfg.equipos[1], cfg.equipos[1].miembros[0]).id, "pl-servicio");   // hereda la del equipo
});

test("nota = promedio ponderado de lo calificado", () => {
  assert.equal(notaDe([{ nota: 5, peso: 1 }, { nota: 3, peso: 1 }]), 4);
  assert.equal(notaDe([{ nota: 5, peso: 3 }, { nota: 1, peso: 1 }]), 4);
  assert.equal(notaDe([{ nota: 4, peso: 1 }, { nota: null, peso: 1 }]), 4);
  assert.equal(notaDe([{ nota: null }]), null);
  assert.equal(pctDe(4), 80);
  assert.equal(etiquetaNota(4.6).texto, "Sobresaliente"); assert.equal(etiquetaNota(3).texto, "Cumple lo esperado"); assert.equal(etiquetaNota(2).tono, "arena"); assert.equal(etiquetaNota(null).tono, "gris");
});

test("no se envía incompleta ni con una nota baja sin explicar", () => {
  const e1 = cfg.equipos[0], m = e1.miembros[0];
  const ev = nuevaEvaluacion({ id: "x", ciclo, equipo: e1, miembro: m, plantilla: plantillaDeMiembro(cfg, e1, m), ahora: "2026-12-09T10:00:00Z" });
  assert.equal(ev.criterios.length, 8); assert.equal(ev.evaluador.username, "administrador"); assert.equal(ev.plantillaNombre, "Recursos Humanos y apoyo a compras");
  assert.match(validarEnvio(ev), /Falta calificar 8 criterios/);
  const ok = llena(ev, 4); assert.equal(validarEnvio(ok), "");
  const baja = { ...ok, criterios: ok.criterios.map((k, i) => i === 0 ? { ...k, nota: 2 } : k) };
  assert.match(validarEnvio(baja), /por qué calificaste bajo/);
  baja.criterios[0].comentario = "Tres planillas con errores"; assert.equal(validarEnvio(baja), "");
  assert.match(validarEnvio({ ...ok, fortalezas: "" }), /fortaleza/);
});

test("nadie ve su propia evaluación; el evaluador ve las de su equipo; Coordinación ve el resto", () => {
  const e3 = cfg.equipos[2], e2 = cfg.equipos[1];
  const mia = nuevaEvaluacion({ id: "a", ciclo, equipo: e3, miembro: e3.miembros[0], plantilla: plantillaDeMiembro(cfg, e3, e3.miembros[0]), ahora: "t" });
  const deMag = nuevaEvaluacion({ id: "b", ciclo, equipo: e2, miembro: e2.miembros[0], plantilla: plantillaDeMiembro(cfg, e2, e2.miembros[0]), ahora: "t" });
  const gerson = { username: "administrador", nombre: "Lic. Gerson Trochez", rol: "admin", empId: "ger" };
  const fer = { username: "fernando", nombre: "Lic. Fernando Diaz", rol: "coordinador_maquinas", empId: "fer" };
  const flores = { username: "raul.flores", nombre: "Dr. Raúl Flores", rol: "admin", empId: null };
  const ana = { username: "ana", nombre: "Ana Vasquez", rol: "asistente_compras", empId: "ana" };
  assert.equal(puedeVer(mia, gerson, cfg), false);       // la suya, aunque sea administrador
  assert.equal(puedeVer(mia, flores, cfg), true);
  assert.equal(puedeVer(deMag, gerson, cfg), true);
  assert.equal(puedeVer(deMag, fer, cfg), true);
  assert.equal(puedeVer(deMag, ana, cfg), false);
  // sin ficha: se reconoce por el nombre (el Ing. Iglesias no ve la suya)
  const deIgl = nuevaEvaluacion({ id: "c", ciclo, equipo: e3, miembro: e3.miembros[1], plantilla: plantillaDeMiembro(cfg, e3, e3.miembros[1]), ahora: "t" });
  assert.equal(esSobreMi(deIgl, { username: "cesar.iglesias", nombre: "Ing. César Iglesias", rol: "gerencia" }), true);
  assert.equal(esSobreMi(deMag, { username: "x", nombre: "Magdiel", rol: "motorista" }), false);   // un solo nombre no alcanza
  // enviada: el evaluador ya no la cambia; Coordinación sí; con el ciclo cerrado, nadie
  const enviada = { ...deMag, estado: "enviada" };
  assert.equal(puedeEditar(deMag, fer, cfg, ciclo), true);
  assert.equal(puedeEditar(enviada, fer, cfg, ciclo), false);
  assert.equal(puedeEditar(enviada, gerson, cfg, ciclo), true);
  assert.equal(puedeEditar(enviada, gerson, cfg, { ...ciclo, estado: "cerrado" }), false);
});

test("avance por equipo, resumen del ciclo y pendientes de cada evaluador", () => {
  const e1 = cfg.equipos[0];
  const base = (m) => nuevaEvaluacion({ id: "ev-" + m.id, ciclo, equipo: e1, miembro: m, plantilla: plantillaDeMiembro(cfg, e1, m), ahora: "t" });
  const a = { ...llena(base(e1.miembros[0]), 4), estado: "enviada", nota: 4 }, b = base(e1.miembros[1]);
  const evals = [a, b];
  assert.equal(evaluacionDe(evals, ciclo.id, "e1", "m2").id, "ev-m2");
  const av = avanceEquipo(e1, evals, ciclo.id);
  assert.deepEqual([av.total, av.enviadas, av.borradores, av.pendientes, av.promedio], [3, 1, 1, 1, 4]);
  const r = resumenCiclo(cfg, evals, ciclo.id);
  assert.deepEqual([r.total, r.enviadas, r.pendientes, r.promedio], [6, 1, 5, 4]);
  assert.equal(pendientesDe(cfg, evals, "administrador"), 2);
  assert.equal(pendientesDe(cfg, evals, "fernando"), 1);
  assert.equal(pendientesDe({ ...cfg, ciclos: [{ id: "cierre-2026", nombre: "x", estado: "cerrado" }] }, evals, "fernando"), 0);
});

test("calificación por persona: promedio de sus jefes y los jornales cuentan aparte", () => {
  const c = { equipos: [
    { id: "pmo", nombre: "PMO", evaluador: "edy.montalvan", plantillaId: "pl-control", miembros: [{ id: "a", tipo: "emp", empId: "nef", nombre: "Neftali Gonzales" }, { id: "b", tipo: "emp", empId: "kat", nombre: "Kathleen Andino" }] },
    { id: "dis", nombre: "Diseño", evaluador: "cesar.iglesias", plantillaId: "pl-diseno", miembros: [{ id: "c", tipo: "emp", empId: "nef", nombre: "Neftali Gonzales" }] },
    { id: "st", nombre: "Servicio técnico", evaluador: "fernando", plantillaId: "pl-servicio", miembros: [{ id: "d", tipo: "jornal", jornalId: "j1", nombre: "Redys Andrade" }] },
  ] };
  const ev = (equipoId, miembroId, nota, estado = "enviada") => ({ id: equipoId + miembroId, cicloId: "cierre-2026", equipoId, miembroId, nota, estado, criterios: [] });
  const r = calificacionesPorPersona(c, [ev("pmo", "a", 4), ev("dis", "c", 3), ev("st", "d", 5), ev("pmo", "b", 2, "borrador")], "cierre-2026");
  assert.deepEqual(r.map(p => [p.nombre, p.nota, p.completa]), [["Redys Andrade", 5, true], ["Neftali Gonzales", 3.5, true], ["Kathleen Andino", null, false]]);
  assert.equal(r[1].evaluaciones.length, 2); assert.equal(r[0].jornal, true); assert.equal(r[1].pct, 70);
  assert.match(validarEquipo({ nombre: "Servicio técnico", evaluador: "fernando", plantillaId: "pl-taller", miembros: [{ id: "1", jornalId: "j1", nombre: "Redys" }, { id: "2", jornalId: "j1", nombre: "Redys A." }] }), /dos veces/);
});

test("fecha límite: martes 22 de diciembre (movida el 19-dic)", () => {
  const c = cicloActivo(null);
  assert.equal(fechaLarga(c.fechaLimite), "martes 22 de diciembre");
  assert.equal(diasParaLimite(c, "2026-12-19"), 3); assert.equal(textoLimite(c, "2026-12-19"), "faltan 3 días");
  assert.equal(textoLimite(c, "2026-12-21"), "vence mañana"); assert.equal(textoLimite(c, "2026-12-22"), "vence hoy"); assert.equal(textoLimite(c, "2026-12-24"), "venció hace 2 días");
});

test("se abren equipo por equipo: uno sin habilitar no le sale a su evaluador", () => {
  const c = { equipos: [{ id: "a", evaluador: "oscarpaz", miembros: [] }, { id: "b", evaluador: "fernando", habilitado: true, miembros: [] }] };
  assert.deepEqual(equiposDe(c, "oscarpaz"), []);
  assert.deepEqual(equiposDe(c, "fernando").map(e => e.id), ["b"]);
  assert.equal(evaluacionesVisibles(c), true); assert.equal(evaluacionesVisibles({ equipos: [{ id: "a" }] }), false);
});

test("equipos: nombre, evaluador, criterios y nadie repetido", () => {
  assert.equal(validarEquipo(cfg.equipos[0]), "");
  assert.match(validarEquipo({ nombre: "Taller", plantillaId: "pl-taller", miembros: [] }), /quién evalúa/);
  assert.match(validarEquipo({ ...cfg.equipos[1], miembros: [...cfg.equipos[1].miembros, { id: "z", empId: "mag", nombre: "Magdiel Tercero" }] }), /dos veces/);
  assert.match(validarPlantilla({ nombre: "X y Z", criterios: [{ nombre: "a", peso: 1 }] }), /al menos 3/);
});
