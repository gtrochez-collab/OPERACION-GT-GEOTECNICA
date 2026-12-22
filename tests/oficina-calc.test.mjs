import { test } from "node:test";
import assert from "node:assert/strict";
import { hallazgosCompras, mismoMaterial, resumenCompras } from "../src/oficina-calc.js";

const ahora = "2026-12-22T15:00:00Z";
const sol = (folio, projectCode, lineas, extra = {}) => ({ id: folio, folio, projectCode, estado: "en_proceso", fechaEnvio: "2026-12-10T15:00:00Z", audit: [], lineas, ...extra });

test("mismoMaterial: cemento con cemento sí; cemento con arena no", () => {
  assert.equal(mismoMaterial("Cemento HE", "Cemento HE Estructural"), true);
  assert.equal(mismoMaterial("Cemento HE", "Arena"), false);
  assert.equal(mismoMaterial('Varilla No.5 (5/8"), grado 40', 'Varilla No.3 (3/8"), grado 40'), false);
});

test("lo que lleva días por cotizar y el duplicado del mismo proyecto", () => {
  const solicitudes = [
    sol("SUP-1", "VSM", [{ id: "a", estado: "por_cotizar", descripcion: "Cemento HE", cantidad: 200 }]),
    sol("SUP-2", "VSM", [{ id: "b", estado: "por_cotizar", descripcion: "Cemento HE Estructural", cantidad: 300 }], { fechaEnvio: "2026-12-22T14:00:00Z" }),
    sol("SUP-3", "ADOBE", [{ id: "c", estado: "por_cotizar", descripcion: "Cemento HE", cantidad: 10 }], { fechaEnvio: "2026-12-22T14:00:00Z" }),
  ];
  const h = hallazgosCompras({ solicitudes, ahora });
  assert.equal(h.filter(x => x.tipo === "espera").length, 1, "solo SUP-1 lleva 12 días");
  const dup = h.filter(x => x.tipo === "duplicado");
  assert.equal(dup.length, 1, "VSM duplicado; ADOBE es otro proyecto");
  assert.match(dup[0].folio, /SUP-1 · SUP-2/);
});

test("renglón de cotización que no dice el material (caso Presupuesto corto)", () => {
  const cotizaciones = [{ id: "c1", folio: "CTZ-1", estado: "enviada", provider: "SOGESA", enviadaAt: ahora,
    lineas: [{ requestLineId: "x", descripcion: "1.Presupuesto corto. 2.Se ha entregado en campo" }, { requestLineId: "y", descripcion: "Varilla No.3" }],
    evaluacion: { peor: "rojo", lineas: [{ requestLineId: "x", nombrePartida: 'Varilla No.5 (5/8"), grado 40' }, { requestLineId: "y", nombrePartida: 'Varilla No.3 (3/8"), grado 40' }] } }];
  const h = hallazgosCompras({ cotizaciones, ahora });
  assert.equal(h.filter(x => x.tipo === "texto").length, 1);
  assert.equal(h.find(x => x.tipo === "aprobar").nivel, "rojo");
});

test("borradores de GeoShopping: solo los de GeoSupply con 2+ días; resumen", () => {
  const purchases = [
    { id: "p1", status: "borrador", origenSupply: true, createdAt: "2026-12-10T10:00:00Z", codigo: "MAT-1" },
    { id: "p2", status: "borrador", origenSupply: true, createdAt: "2026-12-22T10:00:00Z", codigo: "MAT-2" },
    { id: "p3", status: "borrador", createdAt: "2026-12-01T10:00:00Z", codigo: "MAT-3" },
  ];
  const h = hallazgosCompras({ purchases, ahora });
  assert.deepEqual(h.map(x => x.folio), ["MAT-1"]);
  assert.equal(resumenCompras({ purchases }).borradores, 2);
});

import { correrAgentes, estadoAgente, keysOficina } from "../src/oficina-calc.js";

test("oficina: cada agente reporta su estado y uno vacío queda al día", () => {
  const hoy = "2026-12-22";
  const r = correrAgentes({
    emps: [{ id: "e1", status: "active", fullName: "Ana Uno" }, { id: "e2", status: "inactive", fullName: "Se Fue" }],
    contratos: [
      { id: "c1", employeeId: "e1", status: "active", endDate: "2026-12-01" },
      { id: "c2", employeeId: "e2", status: "active", endDate: "2026-12-01" },
    ],
    solRRHH: [{ id: "s1", folio: "RH-2026-0001", tipo: "permiso", empNombre: "Ana Uno", estado: "pendiente", createdAt: "2026-12-22T10:00:00Z" }],
    jornaleros: [{ id: "j1", fullName: "Sin Identidad", status: "active" }, { id: "j2", fullName: "Con Identidad", status: "active", dniFrente: { fileId: "x" } }],
    solLog: [{ id: "l1", folio: "LOG-2026-0001", tipo: "material", estado: "pendiente", fecha: "2026-12-30" }, { id: "l2", estado: "completada" }],
  }, hoy);
  const de = (tid) => { const hs = r.flatMap(a => a.hallazgos).filter(h => h.tarea === tid); return { hallazgos: hs, estado: estadoAgente(hs) }; };
  assert.equal(r.length, 8);
  assert.equal(de("contratos").hallazgos.length, 1);          // el de la persona inactiva no cuenta
  assert.equal(de("contratos").estado, "te_necesita");
  assert.equal(de("solrrhh").estado, "atento");               // de hoy: ámbar
  assert.equal(de("jornales").hallazgos.length, 1);
  assert.equal(de("transporte").estado, "atento");
  assert.equal(de("envios").estado, "al_dia");
  assert.equal(r.find(a => a.id === "elena").tareas.find(x => x.id === "asistencia").proximamente, true);
  assert.ok(r.every(a => !a.error), r.filter(a => a.error).map(a => a.id + ": " + a.error).join(" | "));
});

test("oficina: estadoAgente y la key del corte de jornales", () => {
  assert.equal(estadoAgente([{ nivel: "ambar" }, { nivel: "rojo" }]), "te_necesita");
  assert.equal(estadoAgente([{ nivel: "info" }]), "atento");
  assert.equal(estadoAgente([]), "al_dia");
  assert.match(keysOficina("2026-12-22").corteActual, /^hr-jornal-\d{4}-\d{2}-\d{2}$/);
});

import { flotaPatio } from "../src/oficina-calc.js";
test("oficina: recepción, auditor y pedidos del campo", () => {
  const hoy = "2026-12-22";
  const sol = (id, estado, extra = {}) => ({ id, folio: "SUP-" + id, projectCode: "P1", residente: "Ing. X", fechaEnvio: "2026-12-15T12:00:00Z", lineas: [{ id: "l" + id, estado, cantidad: 4, unidad: "m3", descripcion: ["", "Arena", "Cemento", "Escritorio"][id], ...extra }] });
  const cot = (id, provider, pu, estado, at) => ({ id, folio: "CTZ-" + id, provider, estado, createdAt: at, enviadaAt: at, aprobadoAt: at, lineas: [{ descripcion: "Varilla No.5 grado 60", unidad: "Lance", puLps: pu }] });
  const r = correrAgentes({
    solicitudes: [sol("1", "pendiente_coord", { fueraPresupuesto: true }), sol("2", "revision_almacen"), sol("3", "plantel_pendiente")],
    cotizaciones: [cot("a", "FERRETERIA UNO", 100, "aprobada", "2026-11-20T12:00:00Z"), cot("b", "Ferretería Dos", 130, "enviada", "2026-12-22T12:00:00Z"), cot("c", "Ferretería Tres", 105, "enviada", "2026-12-22T12:00:00Z")],
  }, hoy);
  const de = (tid) => ({ hallazgos: r.flatMap(a => a.hallazgos).filter(h => h.tarea === tid) });
  assert.equal(de("recepcion").hallazgos.length, 1);
  assert.match(de("recepcion").hallazgos[0].detalle, /fuera del presupuesto.*sin justificación/);
  assert.equal(de("pedidos").hallazgos.length, 2);
  const caro = de("auditor").hallazgos.filter(h => h.id.startsWith("aud-"));
  assert.equal(caro.length, 1);                              // la de 130; la de 105 está dentro del 10 %
  assert.match(caro[0].detalle, /FERRETERIA UNO lo dio a L 100/);
  assert.ok(r.every(a => !a.error), r.filter(a => a.error).map(a => a.id + ": " + a.error).join(" | "));
});
test("oficina: la forma de cada vehículo del patio", () => {
  const f = flotaPatio([{ id: 1, type: "Camion / Cabezal", brand: "HYUNDAI", model: "HD65" }, { id: 2, type: "Pickup / Camioneta", brand: "NISSAN", model: "FRONTIER", color: "ROJO" }, { id: 3, type: "Motocicleta" }, { id: 4, type: "Camion / Cabezal", brand: "KIA", model: "K2700" }], "2026-12-22");
  assert.deepEqual(f.map(v => v.forma), ["camion", "pickup", "moto", "camioncito"]);
  assert.equal(f[1].color, "#D9483B");
});

import { responderAgente } from "../src/oficina-calc.js";
test("oficina: el chat entiende saludos, urgencias y búsquedas", () => {
  const a = { persona: "Lucía", nombre: "Recepción", oficio: "Recibe lo que piden.", estado: "te_necesita", hallazgos: [
    { nivel: "rojo", titulo: "SUP-2026-0064 · TORRE ADOBE", detalle: "6 líneas esperan · hace 21 días", folio: "SUP-2026-0064", modulo: "geosupply" },
    { nivel: "ambar", titulo: "SUP-2026-0071 · CATALEYA", detalle: "4 líneas · hace 19 días", folio: "SUP-2026-0071", modulo: "geosupply" }] };
  assert.match(responderAgente(a, "Hola").texto, /Lucía.*2 cosas.*1 urgentes/);
  assert.match(responderAgente(a, "¿qué es lo más urgente?").texto, /TORRE ADOBE/);
  assert.doesNotMatch(responderAgente(a, "lo más urgente").texto, /CATALEYA/);
  assert.match(responderAgente(a, "cataleya").texto, /Encontré 1/);
  assert.match(responderAgente(a, "lo más viejo").texto, /^Lo que más lleva esperando:\n• SUP-2026-0064/);
  assert.equal(responderAgente(a, "abrí el módulo").abrir, "geosupply");
  assert.match(responderAgente(a, "presa").texto, /No tengo nada/);
});

import { responderTodos } from "../src/oficina-calc.js";
test("oficina: hablarle a todos junta lo de cada agente", () => {
  const ags = [
    { id: "lucia", persona: "Lucía", nombre: "Recepción", estado: "te_necesita", hallazgos: [{ nivel: "rojo", titulo: "SUP-0064 · TORRE ADOBE", detalle: "hace 21 días", folio: "" }] },
    { id: "flota", persona: "Diego", nombre: "Flota", estado: "atento", hallazgos: [{ nivel: "ambar", titulo: "HAS6969 · Toyota", detalle: "servicio pronto · TORRE ADOBE", folio: "" }] },
    { id: "envios", persona: "Julia", nombre: "Envíos", estado: "al_dia", hallazgos: [] },
    { id: "asistencia", persona: "Elena", nombre: "Asistencia", estado: "proximamente", hallazgos: [] },
    { id: "inventario", nombre: "Inventario", sinPuesto: true, estado: "al_dia", hallazgos: [{ nivel: "info", titulo: "TORRE ADOBE", detalle: "", folio: "" }] }];
  const r = responderTodos(ags, "Hola equipo");
  assert.equal(r.partes.length, 2); assert.equal(r.partes[0].persona, "Lucía"); assert.match(r.texto, /Julia está al día/);
  const u = responderTodos(ags, "¿qué es lo más urgente?");
  assert.deepEqual(u.partes.map(p => p.persona), ["Lucía"]);
  const b = responderTodos(ags, "torre adobe");
  assert.deepEqual(b.partes.map(p => p.persona).sort(), ["Diego", "Lucía"]);
  assert.match(responderTodos(ags, "presa").texto, /Nadie/);
});
