// Códigos de descuento para clubes. Se guardan en la tabla "codigos" (la clave es el propio código, en mayúsculas).
// El descuento se calcula siempre en el servidor, en céntimos, y nunca supera el precio.
const norm = (v) => String(v == null ? "" : v).trim().toUpperCase().replace(/\s+/g, "");
const CODE_RE = /^[A-Z0-9_-]{3,30}$/;
const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const hoyMadrid = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

function discount(cod, precio) {
  const pc = Math.round(Number(precio) * 100);
  if (!cod || !(pc > 0)) return 0;
  const d = cod.tipo === "pct" ? Math.round((pc * Number(cod.valor)) / 100) : Math.round(Number(cod.valor) * 100);
  return Math.min(Math.max(d, 0), pc) / 100;
}

function clean(d, campIds) {
  const codigo = norm(d.codigo);
  if (!CODE_RE.test(codigo)) return { error: "El código debe tener de 3 a 30 caracteres: letras, números, guion o guion bajo." };
  const tipo = d.tipo === "eur" ? "eur" : "pct";
  const valor = Math.round(Number(String(d.valor == null ? "" : d.valor).replace(",", ".")) * 100) / 100;
  if (!(valor > 0)) return { error: "Pon el valor del descuento." };
  if (tipo === "pct" && valor > 100) return { error: "El porcentaje no puede pasar de 100." };
  if (tipo === "eur" && valor > 500) return { error: "El importe no puede pasar de 500 €." };
  const hasta = /^\d{4}-\d{2}-\d{2}$/.test(String(d.hasta || "")) ? String(d.hasta) : "";
  const max = Math.min(100000, Math.max(0, Math.floor(Number(d.max) || 0)));
  return { codigo, rec: { club: clip(d.club, 80), tipo, valor, camps: [...new Set((Array.isArray(d.camps) ? d.camps : []).filter((x) => campIds.includes(x)))], hasta, max, activo: d.activo !== false } };
}

async function find(db, raw) { const k = norm(raw); return CODE_RE.test(k) ? db.get("codigos", k) : null; }
async function usos(db, codigo) { return (await db.all("reservas")).filter((r) => r.codigo === codigo && r.tipo === "reserva").length; }
// Devuelve el motivo por el que NO se puede usar, o "" si vale.
function problem(cod, campId, nUsos) {
  if (!cod || !cod.activo) return "Código no válido.";
  if (cod.hasta && hoyMadrid() > cod.hasta) return "Este código ha caducado.";
  if (cod.camps && cod.camps.length && !cod.camps.includes(campId)) return "Este código no es válido para este campeonato.";
  if (cod.max > 0 && nUsos >= cod.max) return "Este código ya no tiene usos disponibles.";
  return "";
}
module.exports = { norm, discount, clean, find, usos, problem };
