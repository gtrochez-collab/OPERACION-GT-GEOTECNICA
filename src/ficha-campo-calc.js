// Datos personales que se completan en campo (Jorge). PURO, con pruebas.
import { hoyISO } from "./fechas.js";
export const CAMPOS_PERSONALES = ["dni", "sexo", "fechaNacimiento", "phone", "email", "direccion"];
export const CAMPOS_JORNAL_CAMPO = ["photo", "dni", "phone", "dniFrente", "dniReverso"];
const soloDig = (v) => String(v || "").replace(/\D/g, "");

/** 8 dígitos seguidos → 9999-9999; con código de país u otra cosa se deja tal cual. */
export const formatoTelefono = (v) => { const s = String(v || ""); return /^[\d-]*$/.test(s) && soloDig(s).length <= 8 ? (soloDig(s).length > 4 ? `${soloDig(s).slice(0, 4)}-${soloDig(s).slice(4)}` : soloDig(s)) : s; };

/** Revisa SOLO lo que cambió. null = bien. */
export function validarPersonales(cambios, id, todos = [], sv = false) {
  if ("dni" in cambios) {
    const d = soloDig(cambios.dni);
    if (!d) return "La identidad no puede quedar vacía.";
    if (d.length !== (sv ? 9 : 13)) return sv ? "El DUI lleva 9 dígitos." : "La identidad lleva 13 dígitos (0801-1990-12345).";
    const otro = todos.find(x => x.id !== id && x.status === "active" && soloDig(x.dni) === d);
    if (otro) return `Esa identidad ya la tiene ${otro.fullName}.`;
  }
  if (cambios.fechaNacimiento) {
    const edad = Number(hoyISO().slice(0, 4)) - Number(cambios.fechaNacimiento.slice(0, 4));
    if (!(edad >= 14 && edad <= 95)) return "Revisá el año de nacimiento.";
  }
  if (cambios.phone && soloDig(cambios.phone).length < 8) return "El teléfono lleva al menos 8 dígitos.";
  if (cambios.email && !/^\S+@\S+\.\S+$/.test(cambios.email)) return "Revisá el correo: le falta algo.";
  return null;
}

/** Aplica SOLO los campos permitidos a una persona de la lista. null = ya no está. */
export function aplicarCampos(lista, id, campos, permitidos) {
  if (!Array.isArray(lista) || !lista.some(x => x.id === id)) return null;
  const c = Object.fromEntries(Object.entries(campos).filter(([k, v]) => permitidos.includes(k) && v !== undefined));
  return lista.map(x => x.id === id ? { ...x, ...c } : x);
}
