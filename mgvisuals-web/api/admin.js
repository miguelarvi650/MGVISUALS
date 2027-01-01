const db = require("../lib/db");
const mail = require("../lib/mail");
const { isAdmin } = require("../lib/auth");
const U = require("../lib/users");
const C = require("../lib/codes");
const IDRE = /^[a-z0-9-]{4,40}$/i;
const BLOB = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;
const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? "" : Number(v));
function cleanCamp(d, catIds) {
  const fases = (Array.isArray(d.fases) ? d.fases : []).slice(0, 3).map((f) => ({ p1: num(f.p1), p2: num(f.p2), p3: num(f.p3), pc: num(f.pc), q1: num(f.q1), qc: num(f.qc) }));
  const s = ["open", "soon", "done", "closed"].includes(d.s) ? d.s : "open";
  return { n: clip(d.n, 120), d: clip(d.d, 120), fecha: /^\d{4}-\d{2}-\d{2}$/.test(d.fecha || "") ? d.fecha : "", s, fase: Math.max(0, Math.min(Number(d.fase) || 0, Math.max(fases.length - 1, 0))), fases,
    pruebas: (Array.isArray(d.pruebas) ? d.pruebas : []).slice(0, 60).map((x) => clip(x, 60)).filter(Boolean),
    cats: [...new Set((Array.isArray(d.cats) ? d.cats : []).filter((x) => catIds.includes(x)))],
    abre: s === "soon" && Number(d.abre) > 0 ? Number(d.abre) : 0, ts: Number(d.ts) || Date.now() };
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isAdmin(req)) return res.status(401).json({ error: "No autorizado" });
  try {
    if (req.method === "GET") {
      const cats = U.catList(((await db.getKey("ajustes")) || {}).categorias), users = await db.all("users"), por = {};
      let sin = 0;
      users.forEach((u) => { if (!u.verified) return; const k = U.catOf(u, cats); if (k) por[k.nombre] = (por[k.nombre] || 0) + 1; else sin++; });
      return res.status(200).json({ reservas: await db.all("reservas"), codigos: await db.all("codigos"),
        cuentas: { total: users.length, verificadas: users.filter((u) => u.verified).length, avisos: users.filter((u) => u.verified && u.avisos).length, porCategoria: por, sinCategoria: sin } });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
    if (!String(req.headers["content-type"] || "").includes("application/json")) return res.status(415).json({ error: "Formato no válido" });
    const b = req.body || {}, id = clip(b.id, 40), bad = (m) => res.status(400).json({ error: m });
    switch (b.action) {
      case "camp:set": {
        if (!IDRE.test(id)) return bad("Identificador no válido");
        const cats = U.catList(((await db.getKey("ajustes")) || {}).categorias);
        const c = cleanCamp(b.data || {}, cats.map((x) => x.id));
        if (!c.n) return bad("Pon un nombre al campeonato.");
        const prev = await db.get("camps", id);
        if (prev && prev.avisado) c.avisado = prev.avisado;
        if (prev && Array.isArray(prev.bloqueadas)) { const bq = prev.bloqueadas.filter((x) => x === "Combinadas" || c.pruebas.includes(x)); if (bq.length) c.bloqueadas = bq; }
        if (prev && prev.faceOn) { c.faceOn = true; c.faceTs = prev.faceTs; }
        if (prev && prev.fotoPassEnc) { c.fotoPassEnc = prev.fotoPassEnc; c.fotoTs = prev.fotoTs; }
        if (prev && prev.envios) c.envios = prev.envios;
        let avisados = null, avisoError = false;
        if (b.data && b.data.avisar && c.cats.length && (c.s === "soon" || c.s === "open")) {
          try {
            const to = (await db.all("users")).filter((u) => { const k = u.verified && u.avisos ? U.catOf(u, cats) : null; return k && c.cats.includes(k.id); }).map((u) => u.id);
            const nombres = c.cats.map((id) => (cats.find((x) => x.id === id) || {}).nombre).filter(Boolean);
            const site = process.env.SITE_URL || "https://" + req.headers.host;
            for (let i = 0; i < to.length; i += 40) await mail.nuevoCampeonato(to.slice(i, i + 40), { ...c, cats: nombres }, site);
            avisados = to.length; if (to.length) c.avisado = Date.now();
          } catch (e) { console.error("aviso campeonato", e); avisoError = true; }
        }
        await db.put("camps", id, c);
        return res.status(200).json({ ok: true, avisados, avisoError });
      }
      case "camp:bloquear": {
        // Marca una prueba como completa (o la reabre). Usa el mismo candado que las reservas para no pisar el stock.
        if (!IDRE.test(id)) return bad("Identificador no válido");
        const d = b.data || {}, prueba = clip(d.prueba, 60);
        const lock = "lock:" + id; let got = null;
        for (let i = 0; i < 20 && !got; i++) { got = await db.redis.set(lock, "1", { nx: true, ex: 10 }); if (!got) await new Promise((r) => setTimeout(r, 150)); }
        if (!got) return res.status(503).json({ error: "Hay reservas en curso, inténtalo de nuevo en unos segundos." });
        try {
          const c = await db.get("camps", id);
          if (!c) return bad("Campeonato no encontrado");
          if (prueba !== "Combinadas" && !(c.pruebas || []).includes(prueba)) return bad("Esa prueba no existe en este campeonato.");
          const set = new Set(c.bloqueadas || []);
          if (d.bloqueada) set.add(prueba); else set.delete(prueba);
          c.bloqueadas = [...set].filter((x) => x === "Combinadas" || c.pruebas.includes(x));
          if (!c.bloqueadas.length) delete c.bloqueadas;
          await db.put("camps", id, c);
          return res.status(200).json({ ok: true, bloqueadas: c.bloqueadas || [] });
        } finally { await db.redis.del(lock); }
      }
      case "camp:delete":
        if (!IDRE.test(id)) return bad("Identificador no válido");
        // Primero se limpia el almacenamiento (fotos y miniaturas en R2, caras en Rekognition). Si no da tiempo o algo falla,
        // el campeonato NO se borra y se puede volver a pulsar Eliminar para continuar.
        {
          const storage = require("../lib/storage");
          if (storage.enabled()) {
            const hasta = Date.now() + 45000;
            try { const faces = require("../lib/faces"); if (faces.enabled()) await faces.deleteCollection(id); } catch (e) { console.error(e); }
            for (const pre of ["orig/" + id + "/", "thumb/" + id + "/"]) {
              let r;
              try { r = await storage.purge(pre, hasta); }
              catch (e) { console.error(e); return res.status(502).json({ error: "No se pudo limpiar el almacenamiento de fotos (Cloudflare R2). El campeonato NO se ha eliminado; revisa las claves de R2 y vuelve a intentarlo." }); }
              if (!r.completo) return res.status(409).json({ error: "Se han borrado parte de las fotos, pero quedan más. El campeonato NO se ha eliminado todavía: pulsa Eliminar otra vez para continuar." });
            }
          }
        }
        await db.redis.del("fx:" + id);
        await db.del("camps", id); await db.redis.del("pre:" + id);
        return res.status(200).json({ ok: true });
      case "foto:set": {
        const d = b.data || {};
        if (!IDRE.test(id) || !BLOB.test(String(d.url || ""))) return bad("Foto no válida");
        await db.put("fotos", id, { assetId: clip(d.assetId, 400), url: clip(d.url, 400), champ: clip(d.champ, 120), name: clip(d.name, 120), ts: Number(d.ts) || Date.now() });
        return res.status(200).json({ ok: true });
      }
      case "foto:delete":
        if (!IDRE.test(id)) return bad("Identificador no válido");
        await db.del("fotos", id); return res.status(200).json({ ok: true });
      case "ajustes:set": {
        // Solo se cambia lo que se envía: lo demás se conserva tal cual.
        const d = b.data || {};
        const out = { ...((await db.getKey("ajustes")) || {}) };
        if (d.categorias !== undefined) { const r = U.cleanCats(d.categorias); if (r.error) return bad(r.error); out.categorias = r.cats; }
        if (d.email !== undefined) out.email = clip(d.email, 120);
        if (d.ig !== undefined) out.ig = clip(d.ig, 60).replace(/^@/, "");
        if (d.pago !== undefined) out.pago = clip(d.pago, 1000);
        if (d.gestion !== undefined) {
          const gd = d.gestion || {}, lim = (v, max) => Math.min(max, Math.max(0, Number(String(v).replace(",", ".")) || 0));
          out.gestion = { on: !!gd.on, pct: lim(gd.pct, 10), fijo: lim(gd.fijo, 5) };
        }
        await db.setKey("ajustes", out);
        return res.status(200).json({ ok: true });
      }
      case "reserva:update": {
        const r = await db.get("reservas", id);
        if (!r) return res.status(404).json({ error: "Reserva no encontrada" });
        const d = b.data || {};
        let emailOk = null, est = r.estado;
        const was = r.estado;
        if ("estado" in d) {
          est = clip(d.estado, 20);
          if (!["pendiente", "pagada", "prereserva"].includes(est)) return bad("Estado no válido");
          r.estado = est;
          if (est === "pagada") r.pagadaTs = Date.now();
        }
        await db.put("reservas", id, r);
        if ("estado" in d && est === "pagada" && was !== "pagada" && r.tipo !== "prereserva") {
          try { await mail.confirmada(r, (await db.getKey("ajustes")) || {}); emailOk = true; } catch (e) { console.error("email confirmada", e); emailOk = false; }
        }
        return res.status(200).json({ ok: true, emailOk });
      }
      case "codigo:set": {
        const d = b.data || {};
        const r = C.clean({ ...d, codigo: id }, (await db.all("camps")).map((x) => x.id));
        if (r.error) return bad(r.error);
        const prev = await db.get("codigos", r.codigo);
        if (d.nuevo && prev) return bad("Ya existe un código con ese nombre.");
        await db.put("codigos", r.codigo, { ...r.rec, ts: prev ? prev.ts : Date.now() });
        return res.status(200).json({ ok: true, codigo: r.codigo });
      }
      case "codigo:delete": {
        const k = C.norm(id); if (!k) return bad("Código no válido");
        await db.del("codigos", k); return res.status(200).json({ ok: true });
      }
      case "reserva:delete":
        await db.del("reservas", id); return res.status(200).json({ ok: true });
      default: return bad("Acción no válida");
    }
  } catch (e) { console.error(e); return res.status(500).json({ error: "Error del servidor" }); }
};
