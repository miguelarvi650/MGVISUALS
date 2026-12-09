// Fotos del campeonato: subida a R2 (creador) y "ver mis fotos" por selfie / dorsal (cualquier persona con la contraseña).
const crypto = require("crypto");
const db = require("../lib/db");
const A = require("../lib/auth");
const mail = require("../lib/mail");
const storage = require("../lib/storage");
const faces = require("../lib/faces");
const bib = require("../lib/bib");
const img = require("../lib/img");
const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const rid = () => "p" + crypto.randomBytes(6).toString("hex");
const MAX = 40 * 1024 * 1024, TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const THRESHOLD = () => Number(process.env.FACE_THRESHOLD) || 92;
const fx = (campId) => "fx:" + campId;
const ipOf = (req) => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "0";
const hit = async (key, max, secs) => { const n = await db.redis.incr(key); if (n === 1) await db.redis.expire(key, secs); return n <= max; };
const pub = async (rec, motivo) => ({ id: rec.id, name: rec.name, ts: rec.ts, motivo: motivo || [], thumb: await storage.presignGet(rec.thumb || rec.key, null, 3600) });
const cleanDorsal = (v) => clip(v, 8).toUpperCase().replace(/[^A-Z0-9]/g, "");
// ---- contraseña de las fotos de cada campeonato (la crea el creador; se guarda cifrada para poder enviarla por correo)
const KEY = () => crypto.createHash("sha256").update((process.env.SESSION_SECRET || "") + ":fotopass").digest();
const enc = (txt) => {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", KEY(), iv);
  const d = Buffer.concat([c.update(txt, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), d].map((b) => b.toString("base64url")).join(".");
};
const dec = (s) => {
  try {
    const [iv, tag, d] = String(s).split(".").map((x) => Buffer.from(x, "base64url"));
    const c = crypto.createDecipheriv("aes-256-gcm", KEY(), iv); c.setAuthTag(tag);
    return Buffer.concat([c.update(d), c.final()]).toString("utf8");
  } catch (e) { return null; }
};
const fp = (pass) => crypto.createHash("sha256").update("fp:" + pass).digest("hex").slice(0, 10);
const cname = (campId) => "mgv_f_" + String(campId).replace(/[^a-zA-Z0-9]/g, "");
// Sesión de quien ya ha puesto la contraseña correcta (no necesita cuenta). Si el creador cambia la contraseña, caducan.
function fotoSession(req, camp) {
  const pass = camp.fotoPassEnc && dec(camp.fotoPassEnc);
  const t = A.readToken(A.cookies(req)[cname(camp.id)]);
  return t && pass && t.t === "foto" && t.c === camp.id && t.p === fp(pass) ? t : null;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const bad = (m, s) => res.status(s || 400).json({ error: m });
  try {
    if (req.method !== "POST") return bad("Método no permitido", 405);
    if (!String(req.headers["content-type"] || "").includes("application/json")) return bad("Formato no válido", 415);
    if (!storage.enabled()) return bad("El almacenamiento de fotos (R2) no está configurado.", 503);
    const b = req.body || {}, a = b.action;
    const campId = clip(b.campId, 60), camp = campId ? await db.get("camps", campId) : null;
    // ---------- creador ----------
    const ADMIN = ["estado", "sign", "done", "process", "list", "delete", "face", "facedelete", "clave", "enviar"];
    if (ADMIN.includes(a)) {
      if (!A.isAdmin(req)) return bad("No autorizado", 401);
      if (!camp) return bad("Campeonato no encontrado.", 404);
      const destinatarios = async () => {
        const rs = (await db.all("reservas")).filter((r) => r.tipo === "reserva" && r.estado === "pagada" && (r.campId ? r.campId === campId : r.camp === camp.n));
        return [...new Set(rs.map((r) => String(r.email || "").trim().toLowerCase()).filter(Boolean))];
      };
      switch (a) {
        case "estado": {
          const ps = await db.all(fx(campId));
          return res.status(200).json({ ok: true, faceOn: !!camp.faceOn, faceDisponible: faces.enabled(), dorsalesDisponible: bib.enabled(), total: ps.length,
            listas: ps.filter((p) => p.estado === "listo").length, errores: ps.filter((p) => p.estado === "error").length,
            pendientes: ps.filter((p) => p.estado === "subido" || p.estado === "error" || (p.estado === "listo" && camp.faceOn && faces.enabled() && !p.faceDone)).map((p) => p.id),
            conDorsal: ps.filter((p) => (p.dorsales || []).length).length, conCaras: ps.filter((p) => (p.faceIds || []).length).length,
            clave: camp.fotoPassEnc ? dec(camp.fotoPassEnc) : "", destinatarios: (await destinatarios()).length, envios: (camp.envios || []).slice(-10).reverse() });
        }
        case "clave": {
          const pw = clip(b.password, 40);
          if (b.quitar) { delete camp.fotoPassEnc; delete camp.fotoTs; }
          else if (pw) { if (pw.length < 4) return bad("La contraseña debe tener al menos 4 caracteres."); camp.fotoPassEnc = enc(pw); camp.fotoTs = Date.now(); }
          else return bad("Escribe la contraseña.");
          await db.put("camps", campId, camp);
          return res.status(200).json({ ok: true, clave: camp.fotoPassEnc ? dec(camp.fotoPassEnc) : "" });
        }
        case "enviar": {
          const to = await destinatarios();
          if (b.probar) return res.status(200).json({ ok: true, n: to.length });
          if (!camp.fotoPassEnc) return bad("Primero crea la contraseña de las fotos.");
          if (!to.length) return bad("Este campeonato no tiene reservas pagadas a las que avisar.");
          const site = process.env.SITE_URL || "https://" + req.headers.host, mensaje = clip(b.mensaje, 300);
          const o = { mensaje, link: site + "/campeonato/" + campId, password: dec(camp.fotoPassEnc) };
          try { for (let i = 0; i < to.length; i += 40) await mail.fotosListas(to.slice(i, i + 40), camp, o); }
          catch (e) { console.error("enviar fotos", e); return bad("No se pudieron enviar los correos. Inténtalo de nuevo.", 502); }
          camp.envios = (camp.envios || []).concat({ ts: Date.now(), n: to.length, msg: mensaje }).slice(-30);
          await db.put("camps", campId, camp);
          return res.status(200).json({ ok: true, n: to.length });
        }
        case "sign": {
          const files = (Array.isArray(b.files) ? b.files : []).slice(0, 50), out = [];
          for (const f of files) {
            const type = String(f.type || ""), ext = TYPES[type];
            if (!ext || !(Number(f.size) > 0 && Number(f.size) <= MAX)) { out.push({ error: "Formato o tamaño no válido (JPG, PNG o WebP, máx. 40 MB)", name: clip(f.name, 120) }); continue; }
            const id = rid(), key = "orig/" + campId + "/" + id + "." + ext;
            await db.put(fx(campId), id, { campId, prueba: "", name: clip(f.name, 120), key, type, size: Number(f.size), ts: Date.now(), estado: "subiendo" });
            out.push({ id, name: clip(f.name, 120), url: await storage.presignPut(key, type, 1800) });
          }
          return res.status(200).json({ ok: true, files: out });
        }
        case "done": {
          const okIds = [], missing = [];
          for (const id of (Array.isArray(b.ids) ? b.ids : []).slice(0, 100)) {
            const rec = await db.get(fx(campId), clip(id, 30));
            if (!rec) continue;
            const h = await storage.head(rec.key);
            if (!h || h.size > MAX) { missing.push(rec.id); if (h) await storage.del(rec.key); continue; }
            rec.estado = "subido"; rec.size = h.size; await db.put(fx(campId), rec.id, rec); okIds.push(rec.id);
          }
          return res.status(200).json({ ok: true, ids: okIds, faltan: missing });
        }
        case "process": {
          const id = clip(b.id, 30), rec = await db.get(fx(campId), id);
          if (!rec || !rec.key) return bad("Foto no encontrada.", 404);
          const wantFaces = !!camp.faceOn && faces.enabled();
          if (rec.estado === "listo" && !(wantFaces && !rec.faceDone)) return res.status(200).json({ ok: true, ya: true });
          const lock = "lock:px:" + id;
          if (!(await db.redis.set(lock, "1", { nx: true, ex: 120 }))) return res.status(200).json({ ok: true, ocupada: true });
          try {
            const buf = await storage.getBuffer(rec.key);
            if (!rec.thumb) {
              const th = await img.shrink(buf, 640, 72), tk = "thumb/" + campId + "/" + id + ".jpg";
              await storage.putBuffer(tk, th, "image/jpeg"); rec.thumb = tk;
            }
            if (wantFaces && !rec.faceDone) { rec.faceIds = await faces.index(campId, await img.shrink(buf, 2560, 85), id); rec.faceDone = true; }
            if (bib.enabled() && !rec.bibDone) { rec.dorsales = await bib.read(await img.shrink(buf, 1568, 80)); rec.bibDone = true; }
            rec.estado = "listo"; delete rec.error; rec.procesado = Date.now();
          } catch (e) {
            console.error("process", id, e);
            rec.estado = "error"; rec.error = clip(e && e.message, 200);
          } finally { await db.redis.del(lock); }
          await db.put(fx(campId), id, rec);
          return res.status(200).json({ ok: rec.estado === "listo", error: rec.error || null });
        }
        case "list": {
          const ps = (await db.all(fx(campId))).sort((x, y) => y.ts - x.ts).slice(0, 150), out = [];
          for (const p of ps) out.push({ id: p.id, name: p.name, estado: p.estado, error: p.error || "", dorsales: p.dorsales || [], caras: (p.faceIds || []).length,
            thumb: p.thumb ? await storage.presignGet(p.thumb, null, 3600) : null });
          return res.status(200).json({ ok: true, fotos: out });
        }
        case "delete": {
          let n = 0;
          for (const id of (Array.isArray(b.ids) ? b.ids : []).slice(0, 200)) {
            const rec = await db.get(fx(campId), clip(id, 30)); if (!rec) continue;
            try { if (faces.enabled() && (rec.faceIds || []).length) await faces.deleteFaces(campId, rec.faceIds); } catch (e) { console.error(e); }
            await storage.del(rec.key); if (rec.thumb) await storage.del(rec.thumb);
            await db.del(fx(campId), rec.id); n++;
          }
          return res.status(200).json({ ok: true, borradas: n });
        }
        case "face": {
          if (b.on) {
            if (b.confirm !== true) return bad("Debes confirmar que dispones de las autorizaciones necesarias.");
            if (!faces.enabled()) return bad("AWS Rekognition no está configurado.", 503);
            camp.faceOn = true; camp.faceTs = Date.now();
          } else camp.faceOn = false;
          await db.put("camps", campId, camp);
          return res.status(200).json({ ok: true, faceOn: !!camp.faceOn });
        }
        case "facedelete": {
          if (faces.enabled()) await faces.deleteCollection(campId);
          for (const p of await db.all(fx(campId))) if (p.faceDone || (p.faceIds || []).length) { p.faceIds = []; p.faceDone = false; await db.put(fx(campId), p.id, p); }
          camp.faceOn = false; await db.put("camps", campId, camp);
          return res.status(200).json({ ok: true });
        }
      }
    }
    // ---------- cualquier persona (con o sin cuenta): contraseña + selfie / dorsal ----------
    if (!["acceso", "entrar", "mias", "buscar", "url", "urls"].includes(a)) return bad("Acción no válida");
    if (!camp) return bad("Campeonato no encontrado.", 404);
    const ses = fotoSession(req, camp);
    if (a === "acceso") return res.status(200).json({ ok: true, fotosOn: !!camp.fotoPassEnc, entrado: !!ses });
    if (a === "entrar") {
      const real = camp.fotoPassEnc && dec(camp.fotoPassEnc);
      if (!real) return bad("Las fotos de este campeonato todavía no están disponibles.", 403);
      if (!(await hit("rl:fp:" + campId + ":" + ipOf(req), 10, 900))) return bad("Demasiados intentos. Espera unos minutos.", 429);
      if (!A.safeEq(clip(b.password, 40), real)) { await new Promise((r) => setTimeout(r, 400)); return bad("Contraseña incorrecta.", 401); }
      A.setNamedCookie(res, cname(campId), A.makePayloadToken({ t: "foto", c: campId, s: crypto.randomBytes(8).toString("hex"), p: fp(real) }, 30 * 864e5), 30 * 86400);
      return res.status(200).json({ ok: true });
    }
    if (!ses) return bad("Escribe la contraseña para ver tus fotos.", 401);
    const ekey = "ent2:" + campId + ":" + ses.s;
    const entRaw = async () => { const raw = await db.redis.get(ekey); const v = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : {}; return { d: v.d || "", f: v.f || {} }; };
    // Si se desactiva el reconocimiento facial, dejan de valer las coincidencias que eran solo por cara.
    const ent = async () => { const e = await entRaw(); return { d: e.d, f: Object.fromEntries(Object.entries(e.f).filter(([, m]) => m.includes("dorsal") || (m.includes("cara") && camp.faceOn))) }; };
    const recsOf = async (ids) => { const all = new Map((await db.all(fx(campId))).map((x) => [x.id, x])); return ids.map((i) => all.get(i)).filter((x) => x && x.estado === "listo"); };
    switch (a) {
      case "mias": {
        const e = await ent(), recs = (await recsOf(Object.keys(e.f))).sort((x, y) => x.ts - y.ts);
        return res.status(200).json({ ok: true, face: !!camp.faceOn && faces.enabled(), hayFotos: (await db.all(fx(campId))).some((x) => x.estado === "listo"),
          dorsal: e.d, fotos: await Promise.all(recs.map((x) => pub(x, e.f[x.id]))) });
      }
      case "buscar": {
        if (!(await hit("rl:bus:" + ses.s, 8, 3600)) || !(await hit("rl:busip:" + ipOf(req), 40, 3600))) return bad("Has hecho demasiadas búsquedas. Inténtalo en una hora.", 429);
        const prev = await entRaw(), dorsal = b.dorsal !== undefined ? cleanDorsal(b.dorsal) : prev.d;
        const why = {}, add = (id, m) => { (why[id] = why[id] || new Set()).add(m); };
        if (b.selfie) {
          if (!camp.faceOn || !faces.enabled()) return bad("La búsqueda por selfie no está activada en este campeonato.", 403);
          if (b.consent !== true) return bad("Debes aceptar el uso temporal de tu selfie para buscar tus fotos.");
          const m = String(b.selfie).match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
          if (!m || m[1].length > 5e6) return bad("La selfie no es válida o pesa demasiado.");
          const bytes = await img.shrink(Buffer.from(m[1], "base64"), 1024, 85);
          try { (await faces.search(campId, bytes, THRESHOLD())).forEach((i) => add(i, "cara")); }
          catch (e) {
            if (/no faces|InvalidParameter/i.test((e && (e.name + " " + e.message)) || "")) return bad("No se detecta ninguna cara en la selfie. Prueba con otra foto de frente y con buena luz.");
            console.error("search", e); return bad("No se pudo hacer la búsqueda. Inténtalo de nuevo.", 502);
          }
        } else if (camp.faceOn) {
          // una búsqueda solo por dorsal no borra las coincidencias por cara de antes
          Object.entries(prev.f).forEach(([id, m]) => { if (m.includes("cara")) add(id, "cara"); });
        }
        if (dorsal) (await db.all(fx(campId))).forEach((x) => { if ((x.dorsales || []).includes(dorsal)) add(x.id, "dorsal"); });
        if (!b.selfie && !dorsal) return bad("Haz una selfie o escribe tu dorsal para buscar tus fotos.");
        const recs = (await recsOf(Object.keys(why))).sort((x, y) => x.ts - y.ts).slice(0, 500), saved = {};
        recs.forEach((x) => { saved[x.id] = [...why[x.id]]; });
        await db.redis.set(ekey, JSON.stringify({ d: dorsal, f: saved }), { ex: 90 * 86400 });
        return res.status(200).json({ ok: true, total: recs.length, dorsal, fotos: await Promise.all(recs.map((x) => pub(x, saved[x.id]))) });
      }
      case "url": {
        const id = clip(b.id, 30);
        if (!Object.prototype.hasOwnProperty.call((await ent()).f, id)) return bad("Foto no disponible.", 403);
        const [rec] = await recsOf([id]); if (!rec) return bad("Foto no disponible.", 404);
        return res.status(200).json({ ok: true, url: await storage.presignGet(rec.key, rec.name, 300) });
      }
      case "urls": {
        if (!(await hit("rl:zip:" + ses.s, 10, 3600))) return bad("Demasiadas descargas. Inténtalo en una hora.", 429);
        const recs = (await recsOf(Object.keys((await ent()).f))).sort((x, y) => x.ts - y.ts);
        return res.status(200).json({ ok: true, fotos: await Promise.all(recs.map(async (x) => ({ id: x.id, name: x.name, url: await storage.presignGet(x.key, x.name, 1800) }))) });
      }
    }
  } catch (e) { console.error("galeria", e); return res.status(500).json({ error: "Error del servidor" }); }
};
