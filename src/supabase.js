import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://bvwqtfhezfgafwjcgrpv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ2d3F0ZmhlemZnYWZ3amNncnB2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU4NDc5NjYsImV4cCI6MjA5MTQyMzk2Nn0.EYcJBnYRnQRCzFwidfsCkaEGHGlDEAAvlsX5BrYNPRU';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Operaciones (9-nov-2026): la data de El Salvador vive en sus propias filas
// (`hr-emps5@sv`…). Toda entrada al store pasa por `sufijoKey`; Honduras no
// lleva sufijo, así que sus keys quedan como siempre. Ver src/operacion.js.
import { sufijoKey, keyDe } from './operacion.js';

/**
 * Shared store backed by Supabase (replaces localStorage).
 * Uses a simple key-value table: app_data(key TEXT, value JSONB).
 * Falls back to localStorage if Supabase fails, so nothing is lost.
 */

// Estado global de sincronizacion
let syncListeners = new Set();
let lastSyncState = { ok: true, error: null, at: null };
const notifySync = (state) => {
  lastSyncState = { ...lastSyncState, ...state, at: new Date().toISOString() };
  syncListeners.forEach(fn => { try { fn(lastSyncState); } catch {} });
};
export const onSyncStateChange = (fn) => {
  syncListeners.add(fn);
  fn(lastSyncState);
  return () => syncListeners.delete(fn);
};
export const getSyncState = () => lastSyncState;

// Helpers internos para timestamp local. Guardamos el ts en una key paralela
// ${k}__ts para mantener backwards compat: el valor del item sigue siendo el
// JSON puro (sin wrappers). Codigo que lee localStorage directo no se rompe.
const TS_SUFFIX = '__ts';

// Limite por item: si un value es > este tamaño, NO se guarda en localStorage
// (vive solo en cloud). Esto evita que dataUrls de PDFs/fotos llenen el cache
// local hasta romperlo. Cloud (Supabase) los maneja sin problema.
const MAX_LOCAL_VALUE_BYTES = 200 * 1024; // 200 KB — bajamos para ser mas estrictos

// Prefijos que NUNCA se guardan en localStorage, sin importar tamaño.
// Estos viven SOLO en cloud (Supabase) — el cache local seria contraproducente
// porque se acumulan rapido (muchos archivos, muchos mensajes) y rompen quota.
const SKIP_LOCAL_PREFIXES = [
  'cp-file-',       // archivos PDF/foto de compras (cloud es source of truth)
  'cc-file-',       // comprobantes PDF/foto de GeoCost (cloud es source of truth, lectura on-demand)
  'sp-file-',       // PDFs de cotizaciones de GeoSupply (cloud es source of truth, lectura on-demand)
  'hr-contrat',     // Contratistas de El Salvador (13-nov-2026): hr-contratistas y hr-contrat-<periodo>-<Q>, solo getCloud
  'hr-eval',        // Evaluaciones por equipo (9-dic-2026): hr-eval-config y hr-evaluaciones, solo getCloud
  'hr-jornal',      // Jornales (10-nov-2026): hr-jornaleros y hr-jornal-<corte> SOLO se leen con getCloud
  'sp-solicitudes', // GeoSupply (26-oct-2026): SOLO se leen con getCloud; sin cache no hay re-sync posible
  'sp-cotizaciones',
  'fn-cajas',       // GeoFinance (27-nov-2026): cajas chicas, SOLO getCloud
  'sp-programaciones-hist', // respaldos de programaciones (24-nov-2026): solo getCloud
  'chat-channel-',  // mensajes de canales (cloud es source of truth)
  'chat-dm-',       // mensajes directos (cloud es source of truth)
  // GeoClock (ago 2026): las firmas pesan ~10KB c/u y se acumulan (2 marcajes
  // x 40 personas x dia llenan la quota de la tablet en semanas), y los
  // marcajes NUNCA deben quedar en cache local: un set() fallido dejaria el
  // array en localStorage y el proximo get() lo "resucitaria" a la nube,
  // reviviendo marcajes que el usuario cree NO registrados (duplicados).
  'gc-firma-',      // firmas de marcaje (cloud es source of truth, lectura on-demand)
  'gc-marks-',      // marcajes por quincena (cloud es la UNICA fuente de verdad)
];

// Orden de evicción cuando localStorage se llena. Items con estos prefijos se
// borran primero porque son "regenerables" desde cloud o de bajo valor.
// Items que no matchean ningun prefijo (cp-purchases, hr-emps, lg-vehicles, etc)
// son CRITICOS y nunca se evictan automaticamente.
const EVICTION_PRIORITY_PREFIXES = [
  'cp-file-',       // archivos PDF/foto de compras (cloud es source of truth)
  'cc-file-',       // comprobantes PDF/foto de GeoCost (cloud es source of truth, lectura on-demand)
  'sp-file-',       // PDFs de cotizaciones de GeoSupply
  'chat-channel-',  // mensajes de canales (cloud es source of truth)
  'chat-dm-',       // mensajes directos (cloud es source of truth)
  'chat-read-',     // estado de lectura del chat (no critico)
];

// Liberar espacio borrando items por prefijo en orden de prioridad.
// Retorna bytes liberados.
const freeUpLocalSpace = (neededBytes) => {
  let freed = 0;
  try {
    const keys = Object.keys(localStorage);
    for (const prefix of EVICTION_PRIORITY_PREFIXES) {
      const matching = keys.filter(k => k.startsWith(prefix) && !k.endsWith(TS_SUFFIX));
      for (const k of matching) {
        try {
          const size = (localStorage.getItem(k) || '').length;
          localStorage.removeItem(k);
          try { localStorage.removeItem(k + TS_SUFFIX); } catch {}
          freed += size;
          if (freed >= neededBytes) return freed;
        } catch {}
      }
    }
  } catch (e) {
    console.warn('[store] error liberando espacio local', e);
  }
  return freed;
};

const readLocalWithTs = (k) => {
  let value = undefined, ts = null;
  try {
    const raw = localStorage.getItem(k);
    if (raw !== null) value = JSON.parse(raw);
  } catch (e) {
    console.warn(`[store] localStorage corrupto para ${k}, ignorando`, e);
  }
  try {
    ts = localStorage.getItem(k + TS_SUFFIX);
  } catch {}
  return { value, ts };
};

const writeLocalWithTs = (k, v, ts) => {
  // Skip total por prefijo: archivos y chat NUNCA tocan localStorage.
  // Viven solo en cloud sin importar el tamaño individual.
  if (SKIP_LOCAL_PREFIXES.some(p => k.startsWith(p))) {
    // Si habia version vieja del item por whatever razon, limpiarla
    try {
      localStorage.removeItem(k);
      localStorage.removeItem(k + TS_SUFFIX);
    } catch {}
    return;
  }

  let json;
  try {
    json = JSON.stringify(v);
  } catch (e) {
    console.error(`[store] no se pudo serializar ${k}`, e);
    return;
  }

  // Item demasiado grande: NO guardar en local. Vive solo en cloud.
  // Backup adicional al skip por prefijo arriba — si algun key nuevo grande
  // aparece, no llenamos el cache.
  if (json.length > MAX_LOCAL_VALUE_BYTES) {
    try {
      localStorage.removeItem(k);
      localStorage.removeItem(k + TS_SUFFIX);
    } catch {}
    return;
  }

  // Intento 1: write normal
  try {
    localStorage.setItem(k, json);
    localStorage.setItem(k + TS_SUFFIX, ts);
    return;
  } catch (e) {
    const isQuota = e?.name === 'QuotaExceededError' || e?.code === 22 || e?.code === 1014;
    if (!isQuota) {
      console.error(`[store] error inesperado guardando ${k}`, e);
      return;
    }
    // Quota lleno: liberar espacio y reintentar
    const freed = freeUpLocalSpace(json.length * 2);
    console.warn(`[store] localStorage lleno, liberados ${(freed/1024/1024).toFixed(2)}MB. Reintentando ${k}...`);
    try {
      localStorage.setItem(k, json);
      localStorage.setItem(k + TS_SUFFIX, ts);
      return;
    } catch (e2) {
      console.error(`[store] cache local saltado para ${k} tras liberar espacio — la nube tiene los datos.`, e2);
    }
  }
};

// ── Migracion automatica al cargar el modulo ──
// Limpia TODO item con prefijo en SKIP_LOCAL_PREFIXES + chat-read-* del
// localStorage. Estos items son regenerables desde cloud, asi que no se pierde
// nada — solo se libera espacio para data critica como cp-purchases.
// Se ejecuta UNA vez por sesion (cuando se importa el modulo).
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    let cleaned = 0;
    let freed = 0;
    const cleanupPrefixes = [...SKIP_LOCAL_PREFIXES, 'chat-read-'];
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (k.endsWith(TS_SUFFIX)) continue; // los ts los borramos con su key principal
      if (cleanupPrefixes.some(p => k.startsWith(p))) {
        try {
          freed += (localStorage.getItem(k) || '').length;
          localStorage.removeItem(k);
          try { localStorage.removeItem(k + TS_SUFFIX); } catch {}
          cleaned++;
        } catch {}
      }
    }
    if (cleaned > 0) {
      console.info(`[store] migracion: limpiados ${cleaned} items del cache local (${(freed/1024/1024).toFixed(2)}MB liberados). Esos items viven en cloud.`);
    }
  }
} catch {}

// Timeout defensivo para queries. Si la query no responde nunca (caso edge
// raro: conexion colgada sin recibir error de Postgres), abortamos. Cosechamos
// 30s porque archivos JSONB grandes pueden tardar legit varios segundos en
// devolver. Si el caller ve timeout, lo reintenta. Para reads on-demand de
// click "Ver / Descargar" 30s es mas que suficiente.
const getWithTimeout = (promise, ms = 30000) => {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout ${ms}ms — la query a Supabase no respondio`)), ms)),
  ]);
};

export const store = {
  async get(k) {
    k = sufijoKey(k);
    // 1) Leer ambos: cloud (con su updated_at) y local (con su ts).
    let cloudValue = undefined;
    let cloudTs = null;
    try {
      const queryPromise = supabase
        .from('app_data')
        .select('value, updated_at')
        .eq('key', k)
        .maybeSingle();
      // Timeout defensivo 30s para todas las keys. Antes era 8s solo para
      // cp-file-* lo cual mataba clicks interactivos en archivos grandes.
      const { data, error } = await getWithTimeout(queryPromise, 30000);
      if (!error && data) {
        cloudValue = data.value;
        cloudTs = data.updated_at || null;
      } else if (error && error.code !== 'PGRST116') {
        console.warn('Supabase get warning for', k, error);
      } else if (!data && !error) {
        // Sin error pero sin data tampoco — la fila no existe en la tabla.
        console.info(`[store] key "${k}" no encontrada en cloud (no fila en app_data).`);
      }
    } catch (e) {
      console.warn('Supabase get network/timeout error for', k, e?.message || e);
    }
    const { value: localValue, ts: localTs } = readLocalWithTs(k);

    // 2) Resolucion de cual usar:
    //    - Si tenemos cloud Y local con ambos timestamps, comparar y usar el mas reciente.
    //      Esto es CRITICO: si un set local fallo en sincronizar a la nube, el local quedo
    //      mas nuevo. Sin esta comparacion, sobrescribiriamos el local con el cloud viejo y
    //      perderiamos los cambios. Bug clasico reportado por el usuario: "no se guardan las
    //      solicitudes despues de refrescar".
    //    - Si solo hay cloud, usar cloud (y refrescar cache local).
    //    - Si solo hay local, usar local.
    if (cloudValue !== undefined && cloudValue !== null) {
      if (localValue !== undefined && localValue !== null && localTs && cloudTs) {
        const localDate = new Date(localTs);
        const cloudDate = new Date(cloudTs);
        if (!isNaN(localDate) && !isNaN(cloudDate) && localDate > cloudDate) {
          console.warn(`[store] cache local mas reciente que nube para "${k}" (local=${localTs} vs nube=${cloudTs}). Usando local. Probable sync fallido previamente — intentando re-sincronizar en background.`);
          // ARRAYS de objetos con id: el cache de este navegador puede no
          // tener filas que OTROS crearon despues de nuestro ultimo set — un
          // re-sync "tal cual" las BORRA de la nube (asi se perdian
          // solicitudes de pago en GeoMachinery, ago 2026). Rescatamos esas
          // filas, pero SOLO las que nacieron DESPUES de nuestra copia local:
          // una fila mas vieja que falta en el local es un BORRADO nuestro
          // que todavia no llego a la nube — resucitarla romperia el delete
          // (y sin fecha utilizable no se puede distinguir, asi que no se
          // rescata: se conserva el comportamiento anterior).
          if (Array.isArray(localValue) && Array.isArray(cloudValue)
            && localValue.every(x => x && x.id) && cloudValue.every(x => x && x.id)) {
            const localMs = localDate.getTime();
            const nacio = (x) => {
              const t = Date.parse(x.createdAt || x.fecha || x.date || x.updatedAt || "");
              return isNaN(t) ? null : t;
            };
            const ids = new Set(localValue.map(x => x.id));
            const faltantes = cloudValue.filter(x => !ids.has(x.id));
            // Solo las creadas despues de nuestro snapshot local.
            const nuevasDeOtros = faltantes.filter(x => { const t = nacio(x); return t !== null && t > localMs; });
            const noRescatadas = faltantes.length - nuevasDeOtros.length;
            if (noRescatadas > 0) console.warn(`[store] "${k}": ${noRescatadas} fila(s) de la nube NO se rescatan (son previas a este cache — probablemente borradas acá y el borrado aún no había sincronizado).`);
            if (nuevasDeOtros.length) {
              // Van al final: por ser posteriores al snapshot, respeta el
              // orden cronologico de los arrays que se guardan por append.
              const union = [...localValue, ...nuevasDeOtros];
              console.warn(`[store] re-sync de "${k}": rescatadas ${nuevasDeOtros.length} fila(s) creadas por otro usuario que este cache no tenia.`);
              this.set(k, union).catch(() => {});
              return union;
            }
          }
          // Disparar un re-sync en background (sin bloquear el get). Si la nube esta otra vez
          // disponible, se pondra al dia. No esperamos el resultado.
          this.set(k, localValue).catch(() => {});
          return localValue;
        }
      }
      // Cloud gana — refrescar cache local con el cloud value Y su ts.
      writeLocalWithTs(k, cloudValue, cloudTs || new Date().toISOString());
      return cloudValue;
    }

    // Solo local disponible
    if (localValue !== undefined && localValue !== null) {
      console.info(`[store] usando cache local para ${k} (nube sin datos)`);
      return localValue;
    }
    return null;
  },

  // Lectura DIRECTA de la nube — sin cache local, sin re-sync en background.
  // Para operaciones criticas que necesitan la verdad de Supabase (ej: merge
  // y verificacion del guardado de horas extras). LANZA si la nube no
  // responde (el caller decide el fallback); devuelve null si la key no existe.
  async getCloud(k) {
    k = sufijoKey(k);
    const { data, error } = await getWithTimeout(
      supabase.from('app_data').select('value').eq('key', k).maybeSingle(),
      15000
    );
    if (error && error.code !== 'PGRST116') throw error;
    return data ? data.value : null;
  },

  // Lectura directa de la nube en OTRA operación (el mapa "¿Dónde vas a
  // trabajar hoy?" cuenta los colaboradores de cada país antes de entrar).
  async getCloudDe(k, op) {
    const { data, error } = await getWithTimeout(
      supabase.from('app_data').select('value').eq('key', keyDe(k, op)).maybeSingle(),
      15000
    );
    if (error && error.code !== 'PGRST116') throw error;
    return data ? data.value : null;
  },

  // soloNube (16-dic-2026, fotos en los proyectos): si la nube falla NO queda
  // copia local "más nueva" — si no, al volver la señal ese teléfono re-subía
  // la lista entera vieja y pisaba lo que otros editaron mientras tanto.
  async set(k, v, { soloNube = false } = {}) {
    k = sufijoKey(k);
    const ts = new Date().toISOString();
    // 1) Guardar SIEMPRE en localStorage primero (red de seguridad), con timestamp.
    if (!soloNube) writeLocalWithTs(k, v, ts);

    // 2) Intentar Supabase con retry-with-backoff (3 intentos: 0ms, 600ms, 1800ms)
    // Esto absorbe glitches de red intermitentes (WiFi inestable, throttling, etc.)
    // sin tener que mostrarle un error feo al usuario.
    const delays = [0, 600, 1800];
    let lastError = null;
    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt] > 0) await new Promise(r => setTimeout(r, delays[attempt]));
      try {
        const { error } = await supabase
          .from('app_data')
          .upsert({ key: k, value: v, updated_at: ts }, { onConflict: 'key' });
        if (error) throw error;
        if (soloNube) writeLocalWithTs(k, v, ts);
        if (attempt > 0) console.info(`[store] sincronizado tras ${attempt + 1} intentos: ${k}`);
        notifySync({ ok: true, error: null, lastKey: k });
        return true;
      } catch (e) {
        lastError = e;
        console.warn(`[store] intento ${attempt + 1}/3 fallo para ${k}:`, e.message || e);
      }
    }
    // Todos los retries fallaron. El local ya quedo guardado con su ts, asi que
    // store.get() lo va a preferir sobre el cloud viejo. Cuando recupere conexion,
    // el proximo get(k) va a disparar un re-sync automatico en background.
    const errMsg = lastError?.message || String(lastError);
    console.error(`[store] NO se sincronizo a la nube tras 3 intentos: ${k}`, lastError);
    notifySync({ ok: false, error: { key: k, message: errMsg }, lastKey: k });
    return false;
  },

  // BORRAR una key: elimina la fila de app_data y limpia el cache local.
  //
  // Para datos que deben DESAPARECER (ej: la firma de un marcaje eliminado).
  // NUNCA usar `set(k, null)` para esto: la columna `value` es NOT NULL, el
  // upsert revienta con 400 y el banner rojo "No se sincronizo a la nube"
  // le aparece al usuario aunque el borrado real haya funcionado (asi salia
  // al borrar una llegada tarde con firma — ago 2026).
  //
  // quiet: true → no dispara el banner global si falla (para borrados
  // best-effort donde la operacion principal ya se completo y verifico).
  async remove(k, { quiet = false } = {}) {
    k = sufijoKey(k);
    try { localStorage.removeItem(k); localStorage.removeItem(k + TS_SUFFIX); } catch { /* quota/privado */ }
    try {
      const { error } = await supabase.from('app_data').delete().eq('key', k);
      if (error) throw error;
      return true;
    } catch (e) {
      const errMsg = e?.message || String(e);
      console.warn(`[store] no se pudo borrar ${k}:`, errMsg);
      if (!quiet) notifySync({ ok: false, error: { key: k, message: errMsg }, lastKey: k });
      return false;
    }
  },

  // Exponer el ultimo error para que la UI pueda mostrarlo
  getLastError: () => lastSyncState.error,
};
