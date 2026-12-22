import { test } from "node:test";
import assert from "node:assert/strict";
import { propuestasLucia, ideasLucia, aplicarPropuestaEnSolicitud } from "../src/lucia.js";

const hoy = "2026-12-22";
const L = (id, descripcion, extra = {}) => ({ id, descripcion, cantidad: 10, unidad: "Bolsa", estado: "pendiente_coord", ...extra });
const S = (id, lineas, extra = {}) => ({ id, folio: "SUP-" + id, projectCode: "P1", residente: "yurien.cardona", estado: "enviada", fechaEnvio: "2026-12-20T12:00:00Z", lineas, audit: [], ...extra });
const cot = (desc, pu) => ({ id: "c-" + desc, folio: "CTZ-1", provider: "Lazarus", estado: "aprobada", aprobadoAt: "2026-12-18T12:00:00Z", lineas: [{ descripcion: desc, unidad: "Bolsa", puLps: pu }] });

test("lucía: ignora canceladas y aprueba lo que ya aprobaste antes", () => {
  const vieja = S("1", [L("a", "Amix Grout", { estado: "revision_almacen" })], { fechaEnvio: "2026-12-01T12:00:00Z", audit: [{ action: "aprobar_coord", lineaId: "a", at: "2026-12-02T12:00:00Z" }] });
  // Para no confundir con un duplicado, la vieja ya terminó.
  vieja.lineas[0].estado = "comprada";
  const cancelada = S("2", [L("b", "Cemento")], { estado: "cancelada" });
  const nueva = S("3", [L("c", "Amix Grout", { sinReceta: true, fueraPresupuesto: true })]);
  const P = propuestasLucia({ solicitudes: [vieja, cancelada, nueva], cotizaciones: [cot("Amix Grout", 511)] }, hoy);
  assert.equal(P.length, 1);
  assert.equal(P[0].accion, "aprobar");
  assert.equal(P[0].folio, "SUP-3");
  assert.ok(P[0].porque.some(t => /Ya le aprobaste esto antes \(SUP-1\)/.test(t)));
  assert.ok(P[0].porque.some(t => /Se compra con Lazarus/.test(t)));
  assert.equal(P[0].lineas[0].donde.proveedor, "Lazarus");
  assert.ok(P[0].porque.length <= 4 && P[0].porque.every(t => t.length < 120), "corto");
});

test("lucía: devuelve lo pedido dos veces y lo caro sin justificar; lo barato no se frena", () => {
  const primera = S("1", [L("a", "Varilla No.5 grado 40", { estado: "por_cotizar" })], { fechaEnvio: "2026-12-10T12:00:00Z" });
  const doble = S("2", [L("b", "Varilla No.5 grado 40")], { fechaEnvio: "2026-12-11T12:00:00Z" });
  // Otra cantidad = adicional: no se devuelve (22-dic, Gerson: "pueden ser 2 solicitudes distintas").
  const adicional = S("5", [L("e", "Varilla No.5 grado 40", { cantidad: 40 })]);
  const cara = S("3", [L("c", "Bomba sumergible", { fueraPresupuesto: true, unidad: "Unidad", cantidad: 1 })]);
  const barata = S("4", [L("d", "Clavos de 3 pulgadas", { fueraPresupuesto: true, unidad: "Libra" })]);
  const cots = [{ id: "x", provider: "Ferre", estado: "aprobada", aprobadoAt: "2026-12-01", lineas: [{ descripcion: "Bomba sumergible", unidad: "Unidad", puLps: 25000 }, { descripcion: "Clavos de 3 pulgadas", unidad: "Libra", puLps: 30 }] }];
  const P = propuestasLucia({ solicitudes: [primera, doble, adicional, cara, barata], cotizaciones: cots }, hoy);
  const de = (f) => P.find(p => p.folio === f);
  assert.equal(de("SUP-2").accion, "devolver");
  assert.match(de("SUP-2").motivo, /Parece repetido: la SUP-1/);
  assert.equal(de("SUP-5").accion, "aprobar");
  assert.ok(de("SUP-5").porque.some(t => /parece adicional/.test(t)));
  assert.equal(de("SUP-3").accion, "devolver");
  assert.match(de("SUP-3").motivo, /justificado/);
  assert.equal(de("SUP-4").accion, "aprobar");
  assert.ok(de("SUP-4").porque.some(t => /es poco/.test(t)));
});

test("lucía: lo que le dijiste que no baja su confianza", () => {
  const s = S("1", [L("a", "Amix Grout", { sinReceta: true, fueraPresupuesto: true })]);
  const P = propuestasLucia({ solicitudes: [s], decisiones: [{ agente: "lucia", decision: "descartada", accion: "aprobar", proyecto: "P1", material: "Amix Grout", motivo: "esperar a la receta" }] }, hoy);
  assert.equal(P[0].confianza, "baja");
  assert.match(P[0].porque[0], /me dijiste que no.*esperar a la receta/);
});

test("lucía: aplicar la propuesta usa la misma transición de GeoSupply y no pisa lo ya trabajado", () => {
  const s = S("1", [L("a", "Amix Grout"), L("b", "Curador", { estado: "revision_almacen" })]);
  const prop = { solId: "1", accion: "aprobar", lineas: [{ id: "a" }, { id: "b" }] };
  const r = aplicarPropuestaEnSolicitud(s, prop, { por: "Lic. Gerson Trochez", rol: "admin", at: "2026-12-22T15:00:00Z" });
  assert.equal(r.ok, true); assert.equal(r.hechas, 1);
  assert.equal(r.sol.lineas[0].estado, "revision_almacen");
  assert.equal(r.sol.lineas[1].estado, "revision_almacen");
  assert.match(r.sol.audit[0].note, /propuesta de Lucía/);
  const dev = aplicarPropuestaEnSolicitud(s, { ...prop, accion: "devolver" }, { motivo: "" });
  assert.equal(dev.ok, false);
  const otra = aplicarPropuestaEnSolicitud({ ...s, estado: "cancelada" }, prop, {});
  assert.equal(otra.ok, false);
});

test("lucía: ideas — receta y cotizar junto", () => {
  const mats = ["Curador", "Amix Grout", "Adherente epoxico", "Varilla No.5", "Alambre de amarre"];
  const sols = [S("1", mats.map((m, i) => L("r" + i, m, { sinReceta: true, fueraPresupuesto: true, estado: "comprada" }))), S("2", [L("x", "Poliducto negro 3/4", { estado: "por_cotizar" })], { projectCode: "P2" }), S("3", [L("y", "Poliducto negro 3/4", { estado: "por_cotizar" })], { projectCode: "P3" })];
  const I = ideasLucia({ solicitudes: sols }, hoy);
  assert.ok(I.some(i => /receta de P1/.test(i.titulo)));
  assert.ok(I.some(i => /Cotizar junto: Poliducto/.test(i.titulo)));
});

import { responderManual, dondeEsta } from "../src/lucia-sabe.js";
test("lucía sabe cómo funciona el sistema y dónde está una solicitud", () => {
  assert.match(responderManual("¿cómo funciona una compra?").texto, /Óscar.*Ana.*Christian.*Carolina/s);
  assert.match(responderManual("qué hace finanzas").texto, /Christian/);
  const sol = { id: "x", folio: "SUP-2026-0055", projectCode: "CAT", residente: "yurien.cardona", fechaEnvio: "2026-11-24T12:00:00Z", estado: "en_proceso",
    lineas: [{ id: "a", descripcion: "Varilla #10", estado: "por_cotizar" }], audit: [{ lineaId: "a", at: "2026-11-25T12:00:00Z", a: "por_cotizar" }] };
  const r = responderManual("¿dónde está la SUP-0055?", { solicitudes: [sol] }).texto;
  assert.match(r, /SUP-2026-0055 · CAT/); assert.match(r, /Varilla #10: por cotizar desde el 25\/11 — la tiene Compras \(Ana\)/);
  assert.equal(responderManual("quién vende cemento"), null, "eso lo contesta la guía");
  assert.match(dondeEsta("99", [sol]).texto, /No encuentro/);
});
test("las preguntas de proveedor no se las come el manual", () => {
  assert.equal(responderManual("¿dónde cotizo varilla #5?"), null);
  assert.equal(responderManual("precio del alambre"), null);
  assert.match(responderManual("¿quién hace qué en compras?").texto, /Neftalí/);
});
