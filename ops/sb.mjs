// Acceso directo a la base de GeoCore (Supabase, tabla key-value `app_data`)
// para trabajo de operación desde Node: leer, respaldar, corregir y verificar.
// ⚠ Es PRODUCCIÓN. Patrón obligatorio: get fresco → respaldar() → cambio →
// put() → verificar releyendo. Las credenciales se leen de src/supabase.js
// (las mismas que usa la app), así este archivo no guarda ninguna.
//   import { get, put, keys, respaldar } from "./ops/sb.mjs";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(RAIZ, "src/supabase.js"), "utf8");
const URL_ = src.match(/SUPABASE_URL = '([^']+)'/)[1];
const K = src.match(/SUPABASE_ANON_KEY = '([^']+)'/)[1];
const H = { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };

/** Valor de una key (null si no existe). */
export async function get(k) {
  const r = await fetch(`${URL_}/rest/v1/app_data?key=eq.${encodeURIComponent(k)}&select=value`, { headers: H });
  if (!r.ok) throw new Error(`get ${k}: ${r.status}`);
  const d = await r.json();
  return d[0]?.value ?? null;
}
/** Escribe (crea o reemplaza) una key completa. */
export async function put(k, v) {
  const r = await fetch(`${URL_}/rest/v1/app_data?on_conflict=key`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ key: k, value: v }) });
  if (!r.ok) throw new Error(`put ${k}: ${r.status} ${await r.text()}`);
}
/** Keys que calzan con un patrón LIKE (ej. "hr-jornal-2026-12%"). */
export async function keys(patron) {
  const r = await fetch(`${URL_}/rest/v1/app_data?key=like.${encodeURIComponent(patron)}&select=key`, { headers: H });
  if (!r.ok) throw new Error(`keys ${patron}: ${r.status}`);
  return (await r.json()).map(x => x.key);
}
/** Guarda una copia de la key en ops/respaldos/ (NO se sube a git) y la devuelve. */
export async function respaldar(k) {
  const v = await get(k);
  const dir = path.join(RAIZ, "ops/respaldos");
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${k.replace(/[^\w@.-]+/g, "_")}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
