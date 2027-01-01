const crypto = require("crypto");
const db = require("../lib/db");
const mail = require("../lib/mail");
const S = require("../lib/stripe");
const F = require("../lib/fee");
const C = require("../lib/codes");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
const fail = (status, msg) => { const e = new Error(msg); e.status = status; throw e; };
async function limit(key, max, secs) { const n = await db.redis.incr(key); if (n === 1) await db.redis.expire(key, secs); return n > max; }

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  let r, aj, cLock = null;
  try {
    const b = req.body || {};
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "0";
    if (b.action === "codigo") {
      // Comprobar un código de descuento (no reserva nada). Límites propios para que nadie pueda adivinar códigos.
      if (await limit("rl:cod:" + ip, 60, 3600)) fail(429, "Demasiados intentos. Inténtalo más tarde.");
      if ((Number(await db.redis.get("rl:codfail:" + ip)) || 0) >= 10) fail(429, "Demasiados códigos incorrectos. Inténtalo dentro de unos minutos.");
      const c0 = await db.get("camps", clip(b.campId, 60));
      if (!c0) fail(404, "Campeonato no encontrado.");
      if (c0.s === "soon" && !(c0.abre && Date.now() >= c0.abre - 864e5)) fail(409, "Los códigos de descuento se usan al reservar, cuando el campeonato abre sus reservas.");
      const cod = await C.find(db, b.codigo);
      const err = !cod ? "Código no válido." : C.problem(cod, c0.id, await C.usos(db, cod.id));
      if (err) { await limit("rl:codfail:" + ip, 1e9, 900); fail(400, err); }
      return res.status(200).json({ ok: true, codigo: cod.id, club: cod.club, tipo: cod.tipo, valor: cod.valor });
    }
    if (await limit("rl:res:" + ip, 15, 3600)) fail(429, "Demasiados intentos. Inténtalo más tarde.");
    const nombre = clip(b.nombre, 100), sexo = clip(b.sexo, 30), email = clip(b.email, 120).toLowerCase();
    if (!nombre || !sexo || !EMAIL.test(email)) fail(400, "Completa nombre, sexo y un email válido.");
    const campId = clip(b.campId, 60);
    aj = (await db.getKey("ajustes")) || {};
    const lock = "lock:" + campId;
    let got = null;
    for (let i = 0; i < 20 && !got; i++) {
      got = await db.redis.set(lock, "1", { nx: true, ex: 10 });
      if (!got) await new Promise((s) => setTimeout(s, 150));
    }
    if (!got) fail(503, "Servidor ocupado, inténtalo de nuevo.");
    try {
      const c = await db.get("camps", campId);
      if (!c) fail(404, "Campeonato no encontrado.");
      const now = Date.now();
      let estado = c.s;
      if (c.s === "soon" && c.abre) {
        if (now >= c.abre) estado = "open";
        else if (now >= c.abre - 864e5 && (await db.redis.sismember("pre:" + c.id, email))) estado = "open";
      }
      const pre = estado === "soon";
      if (!pre && estado !== "open") fail(409, "Este campeonato no admite reservas ahora.");
      const list = c.pruebas || [];
      const sel = [...new Set((Array.isArray(b.pruebas) ? b.pruebas : []).map((x) => clip(x, 60)).filter((x) => list.includes(x)))];
      const blq = Array.isArray(c.bloqueadas) ? c.bloqueadas : [];
      const lleno = sel.filter((x) => blq.includes(x));
      if (lleno.length) fail(409, lleno.length === 1 ? "La prueba «" + lleno[0] + "» ya está completa. Quítala de tu selección para continuar." : "Estas pruebas ya están completas: " + lleno.join(", ") + ".");
      if (b.key === "pc" && blq.includes("Combinadas") && !pre) fail(409, "El pack Combinadas ya está completo.");
      let pack = "Prereserva", precio = null, ch = sel, gestion = 0, total = null, precioLista = null, descuento = 0, codigo = "", club = "";
      if (pre) {
        if (list.length && !sel.length) fail(400, "Elige al menos una prueba.");
      } else {
        const f = (c.fases || [])[c.fase || 0];
        if (!f) fail(409, "Todavía no hay precios disponibles.");
        let key;
        if (b.key === "pc") { key = "pc"; ch = []; }
        else if (list.length) { if (sel.length < 1 || sel.length > 3) fail(400, "Elige entre 1 y 3 pruebas."); key = "p" + sel.length; }
        else { key = ["p1", "p2", "p3"].includes(b.key) ? b.key : null; if (!key) fail(400, "Elige un pack de fotos."); ch = []; }
        precio = num(f[key]);
        if (precio === null) fail(400, "Ese pack no está disponible en esta fase.");
        precioLista = precio;
        const raw = C.norm(b.codigo);
        if (raw) {
          // un código se puede usar a la vez desde varios campeonatos: se bloquea también por código para contar bien los usos
          cLock = "lock:cod:" + raw; let g2 = null;
          for (let i = 0; i < 20 && !g2; i++) { g2 = await db.redis.set(cLock, "1", { nx: true, ex: 10 }); if (!g2) await new Promise((s2) => setTimeout(s2, 150)); }
          if (!g2) { cLock = null; fail(503, "Servidor ocupado, inténtalo de nuevo."); }
          const cod = await C.find(db, raw);
          const err = !cod ? "Código no válido." : C.problem(cod, c.id, await C.usos(db, cod.id));
          if (err) fail(400, err);
          descuento = C.discount(cod, precioLista); codigo = cod.id; club = cod.club;
          precio = (Math.round(precioLista * 100) - Math.round(descuento * 100)) / 100;
          if (precio > 0 && precio < 0.5) fail(400, "Con ese código el importe queda por debajo de 0,50 €, el mínimo para pagar con tarjeta.");
        }
        const g = F.calc(precio, aj.gestion); gestion = g.fee; total = g.total;
        const qk = key === "pc" ? "qc" : "q1", q = num(f[qk]);
        if (q !== null && q <= 0) fail(409, "Plazas agotadas en esta fase.");
        if (q !== null) f[qk] = q - 1;
        const tracked = [num(f.q1), num(f.qc)].filter((x) => x !== null);
        if (tracked.length && tracked.every((x) => x <= 0) && (c.fases || [])[(c.fase || 0) + 1]) c.fase = (c.fase || 0) + 1;
        pack = key === "pc" ? "Combinadas · " + precio + "€" : { p1: "1 prueba", p2: "2 pruebas", p3: "3 pruebas" }[key] + " · " + precio + "€";
        await db.put("camps", c.id, c);
      }
      const code = (pre ? "PRE-" : "MGV-") + Date.now().toString(36).toUpperCase().slice(-6) + crypto.randomBytes(2).toString("hex").toUpperCase();
      r = { code, tipo: pre ? "prereserva" : "reserva", abre: c.abre || 0, camp: c.n, campId: c.id, fecha: require("../lib/campinfo").meta(c), nombre, sexo, email,
        tel: clip(b.tel, 40), ig: clip(b.ig, 60), pack, pruebas: ch, precioLista, descuento, codigo, club, precio, gestion, total: total === null ? precio : total,
        estado: pre ? "prereserva" : (total === 0 ? "pagada" : "pendiente"), ts: now };
      if (r.estado === "pagada") { r.pagadaTs = now; r.pagadoPor = "codigo"; }
      await db.put("reservas", code, r);
      if (pre) await db.redis.sadd("pre:" + c.id, email);
    } finally { await db.redis.del(lock); if (cLock) await db.redis.del(cLock); }
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: "Error del servidor. Inténtalo de nuevo." });
  }
  const site = process.env.SITE_URL || "https://" + req.headers.host;
  const pagoUrl = r.tipo === "reserva" && Number(r.precio) > 0 && S.enabled() ? S.payUrl(site, r.code) : null;
  let emailOk = true;
  try { await (r.tipo === "prereserva" ? mail.prereserva(r, aj) : r.estado === "pagada" ? mail.confirmada(r, aj) : mail.recibida(r, aj, pagoUrl)); } catch (e) { emailOk = false; console.error("email cliente", e); }
  try { await mail.aviso(r); } catch (e) { console.error("email aviso", e); }
  res.status(200).json({ reserva: r, emailOk, pagoUrl });
};
