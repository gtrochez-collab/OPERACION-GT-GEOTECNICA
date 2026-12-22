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
