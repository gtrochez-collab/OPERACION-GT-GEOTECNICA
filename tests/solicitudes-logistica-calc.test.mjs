import { test } from "node:test";
import assert from "node:assert/strict";
import { validarSolLog, siguienteFolioLog, choques, accionSolLog, ordenarSolLog, resumenSolLog, puedePedirLog, atiendeLog } from "../src/solicitudes-logistica-calc.js";

const base = { tipo: "combustible", motivo: "Comprar diésel para la perforadora", fecha: "2026-12-11", hora: "8:00", destino: "Gasolinera Puma", conMotorista: false };

test("validar: lo mínimo, fechas y horas, personal y material", () => {
  assert.equal(validarSolLog(base, "2026-12-10"), "");
  assert.match(validarSolLog({ ...base, fecha: "2026-12-09" }, "2026-12-10"), /ya pasó/);
  assert.match(validarSolLog({ ...base, hora: "25:00" }, "2026-12-10"), /hora/);
  assert.match(validarSolLog({ ...base, horaRegreso: "7:00" }, "2026-12-10"), /después/);
  assert.match(validarSolLog({ ...base, tipo: "personal" }, "2026-12-10"), /personas/);
  assert.match(validarSolLog({ ...base, tipo: "material", carga: "" }, "2026-12-10"), /llevar/);
  assert.match(validarSolLog({ ...base, motivo: "x" }, "2026-12-10"), /motivo/);
  assert.match(validarSolLog({ ...base, tipo: "maquina", carga: "" }, "2026-12-10"), /máquina/);
  assert.equal(validarSolLog({ ...base, tipo: "maquina", carga: "Compresor 185", origen: "Villa San Miguel", destino: "Torre Adobe" }, "2026-12-10"), "");
});

test("folio correlativo por año", () => {
  assert.equal(siguienteFolioLog([], 2026), "LOG-2026-0001");
  assert.equal(siguienteFolioLog([{ folio: "LOG-2026-0007" }, { folio: "LOG-2025-0099" }], 2026), "LOG-2026-0008");
});

test("choques: mismo carro o motorista a la misma hora", () => {
  const p = { id: "a", estado: "programada", fecha: "2026-12-11", hora: "8:00", horaRegreso: "10:00", asignacion: { vehicleId: "v1", motoristaEmpId: "m1", hora: "8:00" } };
  assert.equal(choques([p], { id: "b", fecha: "2026-12-11", hora: "9:00", vehicleId: "v1" }).length, 1);
  assert.equal(choques([p], { id: "b", fecha: "2026-12-11", hora: "10:00", vehicleId: "v1" }).length, 0);
  assert.equal(choques([p], { id: "b", fecha: "2026-12-11", hora: "9:30", vehicleId: "v2", motoristaEmpId: "m1" }).length, 1);
  assert.equal(choques([p], { id: "b", fecha: "2026-12-12", hora: "9:00", vehicleId: "v1" }).length, 0);
});

test("acciones: programa logística, cancela quien pidió, nadie salta estados", () => {
  const sol = { ...base, id: "s1", estado: "pendiente", solicitante: { username: "allan.oyuela" }, historial: [] };
  const oscar = { username: "oscarpaz", nombre: "Oscar Paz", rol: "logistica" };
  assert.match(accionSolLog(sol, "programar", { vehicleId: "v1" }, { username: "allan.oyuela", rol: "residente" }).error, /permiso/);
  const r = accionSolLog(sol, "programar", { vehicleId: "v1", plate: "HDA5248", hora: "7:30" }, oscar);
  assert.equal(r.sol.estado, "programada"); assert.equal(r.sol.asignacion.hora, "7:30"); assert.equal(r.sol.historial[0].accion, "Programada");
  assert.equal(accionSolLog(r.sol, "programar", { vehicleId: "v2" }, oscar).sol.historial[1].accion, "Reprogramada");
  assert.match(accionSolLog(r.sol, "rechazar", { nota: "no" }, oscar).error, /por qué/);
  const c = accionSolLog(r.sol, "cancelar", {}, { username: "allan.oyuela", rol: "residente" });
  assert.equal(c.sol.estado, "cancelada");
  assert.match(accionSolLog(c.sol, "completar", {}, oscar).error, /cancelada/);
  assert.equal(accionSolLog(c.sol, "reabrir", {}, oscar).sol.estado, "pendiente");
});

test("orden y resumen; quién pide y quién atiende", () => {
  const l = [
    { id: "1", estado: "completada", fecha: "2026-12-09", hora: "8:00", updatedAt: "2026-12-09" },
    { id: "2", estado: "pendiente", fecha: "2026-12-11", hora: "9:00" },
    { id: "3", estado: "programada", fecha: "2026-12-10", hora: "14:00", asignacion: { hora: "14:00" } },
    { id: "4", estado: "pendiente", fecha: "2026-12-11", hora: "10:00", urgente: true },
  ];
  assert.deepEqual(ordenarSolLog(l).map(s => s.id), ["3", "4", "2", "1"]);
  assert.deepEqual(resumenSolLog(l, "2026-12-10"), { pendientes: 2, hoy: 1, programadas: 1, atrasadas: 0 });
  assert.ok(puedePedirLog("residente") && puedePedirLog("asistente_compras") && !puedePedirLog("motorista"));
  assert.ok(atiendeLog("logistica") && !atiendeLog("coordinador_maquinas"));
});
