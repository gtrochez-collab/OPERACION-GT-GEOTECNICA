import test from "node:test";
import assert from "node:assert/strict";
import { estadoServicio, horometroActual, horasPorDia, validarLectura, faltanReporte, alertasMaquina, proximoServicioSugerido, diasParaServicio, INTERVALO_HORAS_DEFAULT } from "../src/maquinaria-calc.js";

const lect = [
  { id: "a", machineId: "m1", fecha: "2026-12-01", horas: 1000 },
  { id: "b", machineId: "m1", fecha: "2026-12-02", horas: 1009 },
  { id: "c", machineId: "m1", fecha: "2026-12-03", horas: 1018 },
  { id: "x", machineId: "m1", fecha: "2026-12-03", horas: 5000, anulado: true },
  { id: "d", machineId: "m2", fecha: "2026-11-28", horas: 300 },
];

test("horómetro actual = la última lectura vigente (las anuladas no cuentan)", () => {
  assert.equal(horometroActual({ id: "m1" }, lect), 1018);
  assert.equal(horometroActual({ id: "m3", horometro: 77 }, lect), 77);
  assert.equal(horometroActual({ id: "m3" }, lect), null);
});

test("servicio: sin último servicio ni próximo → sin plan", () => {
  assert.equal(estadoServicio({ id: "m1" }, 1018).urgencia, "sin_plan");
});

test("servicio cada 250 h: último a las 800 → próximo 1050, a 1018 faltan 32 h (pronto)", () => {
  const e = estadoServicio({ id: "m1", ultimoServicioHoras: 800 }, 1018);
  assert.equal(e.intervalo, INTERVALO_HORAS_DEFAULT);
  assert.equal(e.prox, 1050);
  assert.equal(e.falta, 32);
  assert.equal(e.urgencia, "pronto");
  assert.ok(Math.abs(e.pct - 218 / 250) < 1e-9);
});

test("servicio: el próximo que escribió Fernando manda sobre el cálculo; pasado = vencido", () => {
  const e = estadoServicio({ id: "m1", ultimoServicioHoras: 800, proxServicioHoras: 1000 }, 1018);
  assert.equal(e.prox, 1000);
  assert.equal(e.falta, -18);
  assert.equal(e.urgencia, "vencido");
  assert.equal(estadoServicio({ id: "m1", ultimoServicioHoras: 900, mantIntervaloHoras: 500 }, 1018).urgencia, "ok");
});

test("ritmo: 18 h en 2 días = 9 h por día; faltan 32 h → 4 días", () => {
  const r = horasPorDia(lect, "m1", "2026-12-03");
  assert.equal(r, 9);
  assert.equal(diasParaServicio({ falta: 32 }, r), 4);
  assert.equal(horasPorDia(lect, "m2", "2026-12-03"), null);
});

test("validar: el horómetro no baja ni pasa a una lectura posterior; avisa saltos de más de 24 h por día", () => {
  assert.ok(validarLectura(lect, "m1", { fecha: "2026-12-04", horas: 1010 }).error);
  assert.ok(validarLectura(lect, "m1", { fecha: "2026-12-02", horas: 1020 }).error);
  const ok = validarLectura(lect, "m1", { fecha: "2026-12-04", horas: 1027 });
  assert.equal(ok.ok, true);
  assert.equal(ok.salto, 9);
  assert.equal(ok.aviso, "");
  assert.match(validarLectura(lect, "m1", { fecha: "2026-12-04", horas: 1100 }).aviso, /Subió 82 h/);
  assert.ok(validarLectura(lect, "m1", { fecha: "2026-12-04", horas: "" }).error);
  // corregir la misma lectura (se ignora a sí misma)
  assert.equal(validarLectura(lect, "m1", { fecha: "2026-12-03", horas: 1015 }, "c").ok, true);
});

test("faltan reporte hoy y alertas de la ficha", () => {
  const maqs = [{ id: "m1" }, { id: "m2" }, { id: "m3", estado: "fuera_servicio" }];
  assert.deepEqual(faltanReporte(maqs, lect, "2026-12-03").map(m => m.id), ["m2"]);
  const al = alertasMaquina({ id: "m2", ultimoServicioHoras: 10 }, lect, "2026-12-03");
  assert.ok(al.some(a => a.nivel === "vencido"));
  assert.ok(al.some(a => /Sin horómetro desde hace 5 días/.test(a.txt)));
  assert.equal(proximoServicioSugerido({ mantIntervaloHoras: 300 }, 1018), 1318);
});
