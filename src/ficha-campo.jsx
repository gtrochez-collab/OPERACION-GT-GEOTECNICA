// FICHA EN CAMPO (16-dic-2026, Gerson): Jorge va a los proyectos a tomar la
// foto y a completar los datos personales de la gente. Acá NO salen salario,
// banco, cargo ni contrato, y se guardan SOLO estos campos sobre la ficha
// FRESCA de la nube: lo que otro esté editando a la vez no se pisa.
import { useState } from "react";
import { Input, Select, Btn, ORANGE_DARK, CHARCOAL, useIsMobile } from "./geocost-ui.jsx";
import { CampoFoto } from "./jornales.jsx";
import { formatoDni } from "./jornales-calc.js";
import { DOC_ID, esSV } from "./operacion.js";
import { CAMPOS_PERSONALES, validarPersonales, formatoTelefono } from "./ficha-campo-calc.js";

export function FichaCampoImpl({ emp, todos, onGuardar, onClose }) {
  const isMobile = useIsMobile();
  const [base, setBase] = useState(emp);                 // lo último guardado
  const [f, setF] = useState(() => Object.fromEntries(CAMPOS_PERSONALES.map(k => [k, emp[k] || ""])));
  const [foto, setFoto] = useState(emp.photo || null);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");
  const u = (k, v) => { setMsg(""); setF(p => ({ ...p, [k]: v })); };
  const cambios = Object.fromEntries(CAMPOS_PERSONALES.filter(k => String(f[k] || "").trim() !== String(base[k] || "")).map(k => [k, String(f[k] || "").trim()]));
  const hay = Object.keys(cambios).length > 0;
  const mandar = async (campos, ok) => {
    setGuardando(true);
    try { if (!(await onGuardar(emp.id, campos))) return false; setBase(b => ({ ...b, ...campos })); setMsg(ok); return true; }
    finally { setGuardando(false); }
  };
  const guardar = async () => {
    const err = validarPersonales(cambios, emp.id, todos, esSV); if (err) return alert(err);
    if (await mandar(cambios, "Datos guardados")) setF(p => ({ ...p, ...cambios }));
  };
  const cerrar = () => { if (hay && !confirm("Hay datos sin guardar. ¿Cerrar igual?")) return; onClose(); };
  return <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <div style={{ display: "grid", gridTemplateColumns: "120px minmax(0,1fr)", gap: 16, alignItems: "center" }}>
      <CampoFoto titulo="Foto" sub="Tomar o subir" valor={foto} MAX={600} alto={130}
        onCambio={async (v) => { if (await mandar({ photo: v }, "Foto guardada")) setFoto(v); }} />
      <div style={{ minWidth: 0 }}>
        <div style={{ font: "800 18px/1.25 var(--display)", color: CHARCOAL }}>{emp.fullName}</div>
        <div style={{ fontSize: 13, color: "#6E6862", marginTop: 4 }}>{emp.position || "Sin cargo"}</div>
        <div style={{ fontSize: 12, color: "#8A847D", marginTop: 8 }}>La foto se guarda sola.</div>
      </div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1fr)", gap: 12 }}>
      <Input label={DOC_ID} value={f.dni} onChange={e => u("dni", !esSV && /^[\d-]*$/.test(e.target.value) ? formatoDni(e.target.value) : e.target.value)} />
      <Select label="Sexo" options={[{ value: "masculino", label: "Masculino" }, { value: "femenino", label: "Femenino" }]} value={f.sexo} onChange={e => u("sexo", e.target.value)} />
      <Input label="Fecha de nacimiento" type="date" value={f.fechaNacimiento} onChange={e => u("fechaNacimiento", e.target.value)} />
      <Input label="Teléfono" inputMode="tel" value={f.phone} onChange={e => u("phone", formatoTelefono(e.target.value))} placeholder="9999-9999" />
      <Input label="Correo" type="email" value={f.email} onChange={e => u("email", e.target.value)} placeholder="nombre@correo.com" />
      <Input label="Dirección" value={f.direccion} onChange={e => u("direccion", e.target.value)} placeholder="Colonia, ciudad" />
    </div>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
      <span role="status" style={{ flex: isMobile ? "1 1 100%" : 1, fontSize: 13, fontWeight: 700, color: hay ? ORANGE_DARK : "#177243" }}>{guardando ? "Guardando…" : hay ? "Datos sin guardar" : msg}</span>
      <Btn variant="ghost" onClick={cerrar} disabled={guardando}>Cerrar</Btn>
      <Btn onClick={guardar} disabled={guardando || !hay}>Guardar datos</Btn>
    </div>
  </div>;
}
