const crypto = require("crypto");
const scrypt = (pw, salt) => new Promise((ok, ko) => crypto.scrypt(pw, salt, 64, (e, k) => (e ? ko(e) : ok(k))));
async function hashPw(pw) {
  const salt = crypto.randomBytes(16), k = await scrypt(pw, salt);
  return { salt: salt.toString("hex"), hash: k.toString("hex") };
}
async function checkPw(pw, u) {
  if (!u || !u.salt || !u.hash) { await hashPw("x"); return false; }
  const k = await scrypt(pw, Buffer.from(u.salt, "hex")), a = Buffer.from(u.hash, "hex");
  return a.length === k.length && crypto.timingSafeEqual(a, k);
}
const norm = (e) => String(e || "").trim().toLowerCase();
// Categorías: las define el creador por año de nacimiento (desde / hasta, ambos incluidos; vacío = sin límite).
// Gana la primera de la lista que encaje. La categoría de cada atleta NO se guarda: se calcula siempre
// con su fecha de nacimiento y las categorías actuales, así que al cambiar los años se actualiza sola.
const DEFAULT_CATS = [
  { id: "SUB 16", nombre: "SUB 16", desde: 2011, hasta: null },
  { id: "SUB 20", nombre: "SUB 20", desde: 2007, hasta: 2010 },
  { id: "SUB 23", nombre: "SUB 23", desde: 2004, hasta: 2006 },
  { id: "Absoluta", nombre: "Absoluta", desde: null, hasta: 2003 },
];
const catList = (cats) => (Array.isArray(cats) ? cats : DEFAULT_CATS);
const DOB = /^(\d{4})-(\d{2})-(\d{2})$/;
function validDob(v) {
  const m = DOB.exec(String(v || ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1900 && d.getTime() <= Date.now();
}
function ageOf(v) {
  const m = DOB.exec(String(v || "")); if (!m) return null;
  const n = new Date(); let a = n.getUTCFullYear() - +m[1];
  if (n.getUTCMonth() + 1 < +m[2] || (n.getUTCMonth() + 1 === +m[2] && n.getUTCDate() < +m[3])) a--;
  return a;
}
function catOf(u, cats) {
  const list = catList(cats), m = DOB.exec(String(u.nacimiento || ""));
  if (m) { const y = +m[1]; return list.find((c) => (c.desde == null || y >= c.desde) && (c.hasta == null || y <= c.hasta)) || null; }
  if (u.cat) return list.find((c) => c.id === u.cat || c.nombre === u.cat) || null; // cuentas antiguas, sin fecha de nacimiento
  return null;
}
function cleanCats(arr) {
  if (!Array.isArray(arr)) return { error: "Categorías no válidas." };
  const out = [], names = new Set();
  for (const x of arr.slice(0, 12)) {
    const nombre = String((x && x.nombre) || "").trim().slice(0, 30);
    if (!nombre) continue;
    if (names.has(nombre.toLowerCase())) return { error: "Hay dos categorías con el nombre «" + nombre + "»." };
    names.add(nombre.toLowerCase());
    const yr = (v) => { const t = String(v == null ? "" : v).trim(); if (!t) return null; const n = Number(t); return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : NaN; };
    const desde = yr(x.desde), hasta = yr(x.hasta);
    if (Number.isNaN(desde) || Number.isNaN(hasta)) return { error: "Los años de «" + nombre + "» no son válidos (usa 4 cifras, p. ej. 2008)." };
    if (desde != null && hasta != null && desde > hasta) return { error: "En «" + nombre + "» el año «desde» no puede ser mayor que «hasta»." };
    let id = String(x.id || "").trim().slice(0, 30);
    if (!/^[\w .-]{1,30}$/.test(id) || out.some((o) => o.id === id)) id = crypto.randomBytes(4).toString("hex");
    out.push({ id, nombre, desde, hasta });
  }
  return { cats: out };
}
const pub = (u, cats) => { const c = catOf(u, cats); return { email: u.id, nombre: u.nombre, sexo: u.sexo, tel: u.tel, ig: u.ig, nacimiento: u.nacimiento || "", cat: c ? c.nombre : "", catId: c ? c.id : "", avisos: !!u.avisos, tutor: !!u.tutor }; };
module.exports = { hashPw, checkPw, norm, DEFAULT_CATS, catList, validDob, ageOf, catOf, cleanCats, pub };
