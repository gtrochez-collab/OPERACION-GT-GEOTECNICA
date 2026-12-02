import test from "node:test";
import assert from "node:assert/strict";
import { semanaMaterial } from "../src/suministro-calc.js";

// Villa San Miguel, semana del lun 30-nov-2026 (corregida el 2-dic con Allan y Óscar).
const cierres = [
  { projectCode: "VSM", fecha: "2026-11-30", materiales: { cem: { llego: 100, quedo: 170, consumo: 5 } } },
  { projectCode: "VSM", fecha: "2026-12-01", materiales: { cem: { llego: 0, quedo: 85, consumo: 85 } } },
  { projectCode: "OTRO", fecha: "2026-12-01", materiales: { cem: { llego: 999, quedo: 1, consumo: 1 } } },
];

test("tablero: la semana suma lo registrado y, el día sin registro, lo que entró por GeoInventory", () => {
  const s = semanaMaterial({ cierres, short: "VSM", matId: "cem", desde: "2026-11-30", hasta: "2026-12-02", entradasDel: (f) => (f === "2026-12-02" ? 100 : f === "2026-11-30" ? 80 : 0) });
  assert.deepEqual(s.dias.map(d => d.fecha), ["2026-11-30", "2026-12-01", "2026-12-02"]);
  // el lunes manda el registro (100), no GeoInventory (80); el miércoles sin registro → 100 del inventario
  assert.deepEqual(s.dias.map(d => d.llego), [100, 0, 100]);
  assert.equal(s.llego, 200);
  assert.equal(s.usado, 90);
  assert.equal(s.dias[2].registrado, false);
  assert.equal(s.dias[2].usado, null);
  assert.equal(s.dias[1].quedo, 85);
});

test("tablero: sin registros ni inventario, todo en cero", () => {
  const s = semanaMaterial({ cierres: [], short: "VSM", matId: "cem", desde: "2026-12-07", hasta: "2026-12-07" });
  assert.equal(s.llego, 0);
  assert.equal(s.usado, 0);
  assert.equal(s.dias.length, 1);
});
