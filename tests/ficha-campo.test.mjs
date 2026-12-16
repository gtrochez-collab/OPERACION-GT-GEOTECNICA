import test from "node:test";
import assert from "node:assert/strict";
import { validarPersonales, aplicarCampos, formatoTelefono, CAMPOS_PERSONALES } from "../src/ficha-campo-calc.js";
const L = [{ id: "a", fullName: "Ana", status: "active", dni: "0801-1990-12345", salary: 100, position: "Cargo nuevo" }, { id: "b", fullName: "Beto", status: "active", dni: "0801-1991-00001", salary: 200 }];
test("solo toca los campos permitidos de esa persona", () => {
  const r = aplicarCampos(L, "a", { phone: "9999-1111", salary: 1, position: "X" }, CAMPOS_PERSONALES);
  assert.deepEqual(r[0], { ...L[0], phone: "9999-1111" }); assert.equal(r[1], L[1]);
  assert.equal(aplicarCampos(L, "z", { phone: "1" }, CAMPOS_PERSONALES), null);
  assert.equal(aplicarCampos(null, "a", {}, CAMPOS_PERSONALES), null);
});
test("valida solo lo que cambió", () => {
  assert.equal(validarPersonales({}, "a", L), null);
  assert.match(validarPersonales({ dni: "0801-1990" }, "a", L), /13 dígitos/);
  assert.match(validarPersonales({ dni: "0801199100001" }, "a", L), /Beto/);
  assert.match(validarPersonales({ fechaNacimiento: "2025-01-01" }, "a", L), /año/);
  assert.match(validarPersonales({ email: "ana" }, "a", L), /correo/);
  assert.equal(validarPersonales({ dni: "0801-1990-54321", phone: "9999-1111", email: "a@b.hn", fechaNacimiento: "1990-05-01" }, "a", L), null);
});
test("teléfono", () => { assert.equal(formatoTelefono("99991111"), "9999-1111"); assert.equal(formatoTelefono("+504 99991111"), "+504 99991111"); });
