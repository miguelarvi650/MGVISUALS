// Recordatorio de acceso anticipado: cuando llega la hora (1 día antes de abrir las reservas), avisa por correo
// a quien hizo una prereserva, con el enlace directo a reservar. Cada persona lo recibe una sola vez por apertura.
// Hay que llamarlo cada pocos minutos (ver README): con una tarea programada de Vercel (plan Pro) o con un
// servicio gratuito como cron-job.org. Requiere la variable CRON_SECRET (o haber entrado como creador).
const crypto = require("crypto");
const db = require("../lib/db");
const mail = require("../lib/mail");
const U = require("../lib/users");
const { isAdmin } = require("../lib/auth");
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const HORA = 36e5, ANTES = 24 * HORA; // el acceso anticipado empieza 1 día antes de la apertura

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  const secret = process.env.CRON_SECRET || "", q = req.query || {};
  const cronOk = secret.length >= 16 && (same(String(req.headers.authorization || ""), "Bearer " + secret) || (q.key && same(q.key, secret)));
  if (!cronOk && !isAdmin(req)) return res.status(401).json({ error: "No autorizado" });
  const dry = q.dry === "1";
  const now = Date.now(), site = process.env.SITE_URL || "https://" + req.headers.host;
  // Lo habitual es que no haya nada que avisar: en ese caso la llamada hace una sola lectura y termina.
  const want = q.camp ? String(q.camp) : null;
  const cand = (await db.all("camps")).filter((c) => c.s === "soon" && c.abre > 0 && (!want || c.id === want));
  if (want && !cand.length) return res.status(200).json({ ok: true, dry, total: 0, campeonatos: [], mensaje: "Ese campeonato no está en «Abren pronto» con una hora de apertura." });
  const camps = cand.filter((c) => now >= c.abre - ANTES && now < c.abre + 24 * HORA);
  if (!camps.length) {
    const c = cand[0], fuera = want && c ? (now < c.abre - ANTES ? { empieza: c.abre - ANTES, mensaje: "Todavía no es la hora: el acceso anticipado empieza 1 día antes de la apertura." } : { mensaje: "Ya han pasado más de 24 horas desde la apertura: no se envían más recordatorios." }) : {};
    return res.status(200).json({ ok: true, dry, total: 0, campeonatos: [], ...fuera });
  }
  if (!dry && !(await db.redis.set("lock:recordatorios", "1", { nx: true, ex: 120 }))) return res.status(200).json({ ok: true, ocupado: true });
  try {
    const reservas = await db.all("reservas");
    const out = []; let total = 0;
    for (const c of camps) {
      const yaReservaron = new Set(reservas.filter((r) => r.tipo === "reserva" && r.campId === c.id).map((r) => U.norm(r.email)));
      const pend = reservas.filter((r) => r.tipo === "prereserva" && r.campId === c.id && r.email && r.recordadoAbre !== c.abre && !yaReservaron.has(U.norm(r.email)));
      const emails = [...new Set(pend.map((r) => U.norm(r.email)))];
      if (!emails.length) continue;
      if (dry) { out.push({ campeonato: c.n, destinatarios: emails.length }); continue; }
      const link = site + "/?reservar=" + encodeURIComponent(c.id) + "#reservas";
      let enviados = 0;
      for (let i = 0; i < emails.length; i += 40) {
        const chunk = emails.slice(i, i + 40), set = new Set(chunk);
        await mail.recordatorioPrereserva(chunk, c, link, now >= c.abre);
        for (const r of pend) if (set.has(U.norm(r.email))) { r.recordadoAbre = c.abre; r.recordadoTs = now; await db.put("reservas", r.id, r); }
        enviados += chunk.length;
      }
      total += enviados; out.push({ campeonato: c.n, enviados });
    }
    return res.status(200).json({ ok: true, dry, total, campeonatos: out });
  } catch (e) {
    console.error("recordatorios", e);
    return res.status(500).json({ error: "No se pudieron enviar los recordatorios." });
  } finally {
    if (!dry) { try { await db.redis.del("lock:recordatorios"); } catch (e) {} }
  }
};
