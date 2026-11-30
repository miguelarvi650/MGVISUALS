// Fotos del campeonato: subida a R2 (creador) y búsqueda de "mis fotos" por selfie / dorsal (cliente).
const crypto = require("crypto");
const db = require("../lib/db");
const A = require("../lib/auth");
const U = require("../lib/users");
const storage = require("../lib/storage");
const faces = require("../lib/faces");
const bib = require("../lib/bib");
const img = require("../lib/img");
const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const rid = () => "p" + crypto.randomBytes(6).toString("hex");
const MAX = 40 * 1024 * 1024, TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const THRESHOLD = () => Number(process.env.FACE_THRESHOLD) || 92;
const fx = (campId) => "fx:" + campId;
const hit = async (key, max, secs) => { const n = await db.redis.incr(key); if (n === 1) await db.redis.expire(key, secs); return n <= max; };
async function sessionUser(req) {
  const t = A.userCookie(req);
  if (!t || t.t !== "user") return null;
  const u = await db.get("users", t.e);
  return u && u.verified && String(u.hash).slice(0, 10) === t.p ? u : null;
}
const allowed = (r, rec) => { const ps = r.pruebas || []; return !ps.length || (!!rec.prueba && ps.includes(rec.prueba)); };
const pub = async (rec) => ({ id: rec.id, name: rec.name, prueba: rec.prueba || "", ts: rec.ts, thumb: await storage.presignGet(rec.thumb || rec.key, null, 3600) });
const cleanDorsal = (v) => clip(v, 8).toUpperCase().replace(/[^A-Z0-9]/g, "");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const bad = (m, s) => res.status(s || 400).json({ error: m });
  try {
    if (req.method !== "POST") return bad("Método no permitido", 405);
    if (!String(req.headers["content-type"] || "").includes("application/json")) return bad("Formato no válido", 415);
    if (!storage.enabled()) return bad("El almacenamiento de fotos (R2) no está configurado.", 503);
    const b = req.body || {}, a = b.action;
    // ---------- creador ----------
    if (A.isAdmin(req)) {
      const campId = clip(b.campId, 60);
      const camp = campId ? await db.get("camps", campId) : null;
      const need = () => (camp ? null : bad("Campeonato no encontrado.", 404));
      switch (a) {
        case "estado": {
          if (need()) return;
          const ps = await db.all(fx(campId));
          return res.status(200).json({ ok: true, faceOn: !!camp.faceOn, faceDisponible: faces.enabled(), dorsalesDisponible: bib.enabled(), total: ps.length,
            listas: ps.filter((p) => p.estado === "listo").length, errores: ps.filter((p) => p.estado === "error").length,
            pendientes: ps.filter((p) => p.estado === "subido" || p.estado === "error" || (p.estado === "listo" && camp.faceOn && faces.enabled() && !p.faceDone)).map((p) => p.id),
            conDorsal: ps.filter((p) => (p.dorsales || []).length).length, conCaras: ps.filter((p) => (p.faceIds || []).length).length });
        }
        case "sign": {
          if (need()) return;
          const files = (Array.isArray(b.files) ? b.files : []).slice(0, 50), out = [];
          const prueba = (camp.pruebas || []).includes(b.prueba) ? b.prueba : "";
          for (const f of files) {
            const type = String(f.type || ""), ext = TYPES[type];
            if (!ext || !(Number(f.size) > 0 && Number(f.size) <= MAX)) { out.push({ error: "Formato o tamaño no válido (JPG, PNG o WebP, máx. 40 MB)", name: clip(f.name, 120) }); continue; }
            const id = rid(), key = "orig/" + campId + "/" + id + "." + ext;
            await db.put(fx(campId), id, { campId, prueba, name: clip(f.name, 120), key, type, size: Number(f.size), ts: Date.now(), estado: "subiendo" });
            out.push({ id, name: clip(f.name, 120), url: await storage.presignPut(key, type, 1800) });
          }
          return res.status(200).json({ ok: true, files: out });
        }
        case "done": {
          if (need()) return;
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
          if (need()) return;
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
            if (wantFaces && !rec.faceDone) {
              rec.faceIds = await faces.index(campId, await img.shrink(buf, 2560, 85), id); rec.faceDone = true;
            }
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
          if (need()) return;
          const ps = (await db.all(fx(campId))).sort((x, y) => y.ts - x.ts).slice(0, 150);
          const out = [];
          for (const p of ps) out.push({ id: p.id, name: p.name, prueba: p.prueba || "", estado: p.estado, error: p.error || "", dorsales: p.dorsales || [], caras: (p.faceIds || []).length,
            thumb: p.thumb ? await storage.presignGet(p.thumb, null, 3600) : null });
          return res.status(200).json({ ok: true, fotos: out });
        }
        case "delete": {
          if (need()) return;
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
          if (need()) return;
          if (b.on) {
            if (b.confirm !== true) return bad("Debes confirmar que dispones de las autorizaciones necesarias.");
            if (!faces.enabled()) return bad("AWS Rekognition no está configurado.", 503);
            camp.faceOn = true; camp.faceTs = Date.now();
          } else camp.faceOn = false;
          await db.put("camps", campId, camp);
          return res.status(200).json({ ok: true, faceOn: !!camp.faceOn });
        }
        case "facedelete": {
          if (need()) return;
          if (faces.enabled()) await faces.deleteCollection(campId);
          for (const p of await db.all(fx(campId))) if (p.faceDone || (p.faceIds || []).length) { p.faceIds = []; p.faceDone = false; await db.put(fx(campId), p.id, p); }
          camp.faceOn = false; await db.put("camps", campId, camp);
          return res.status(200).json({ ok: true });
        }
        default: if (!["mias", "buscar", "dorsal", "url", "urls"].includes(a)) return bad("Acción no válida");
      }
    }
    // ---------- cliente ----------
    const u = await sessionUser(req);
    if (!u) return bad("Inicia sesión para ver tus fotos.", 401);
    const code = clip(b.code, 40), r = await db.get("reservas", code);
    if (!r || U.norm(r.email) !== u.id || r.tipo !== "reserva") return bad("Reserva no encontrada.", 404);
    if (r.estado !== "pagada") return bad("Tu reserva aún no está pagada.", 403);
    const camp = await db.get("camps", r.campId);
    if (!camp) return bad("Campeonato no encontrado.", 404);
    const ent = async () => { const raw = await db.redis.get("ent:" + code); return raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : []; };
    const recsOf = async (ids) => { const all = new Map((await db.all(fx(r.campId))).map((x) => [x.id, x])); return ids.map((i) => all.get(i)).filter((x) => x && x.estado === "listo" && allowed(r, x)); };
    switch (a) {
      case "mias": {
        const recs = (await recsOf(await ent())).sort((x, y) => x.ts - y.ts);
        return res.status(200).json({ ok: true, face: !!camp.faceOn && faces.enabled(), hayFotos: (await db.all(fx(r.campId))).some((x) => x.estado === "listo"),
          dorsal: r.dorsal || "", dorsalOk: !!r.dorsalOk, fotos: await Promise.all(recs.map(pub)) });
      }
      case "dorsal": {
        const d = cleanDorsal(b.dorsal);
        if (d !== (r.dorsal || "")) { r.dorsal = d; r.dorsalOk = false; await db.put("reservas", code, r); }
        return res.status(200).json({ ok: true, dorsal: r.dorsal || "", dorsalOk: !!r.dorsalOk });
      }
      case "buscar": {
        if (!(await hit("rl:bus:" + code, 6, 3600))) return bad("Has hecho demasiadas búsquedas. Inténtalo en una hora.", 429);
        let ids = new Set(), selfieBytes = null;
        if (b.selfie) {
          if (!camp.faceOn || !faces.enabled()) return bad("La búsqueda por selfie no está activada en este campeonato.", 403);
          if (b.consent !== true) return bad("Debes aceptar el uso temporal de tu selfie para buscar tus fotos.");
          const m = String(b.selfie).match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
          if (!m || m[1].length > 5e6) return bad("La selfie no es válida o pesa demasiado.");
          selfieBytes = await img.shrink(Buffer.from(m[1], "base64"), 1024, 85);
          try { (await faces.search(r.campId, selfieBytes, THRESHOLD())).forEach((i) => ids.add(i)); }
          catch (e) {
            if (/no faces|InvalidParameter/i.test((e && (e.name + " " + e.message)) || "")) return bad("No se detecta ninguna cara en la selfie. Prueba con otra foto de frente y con buena luz.");
            console.error("search", e); return bad("No se pudo hacer la búsqueda. Inténtalo de nuevo.", 502);
          }
          selfieBytes = null; r.consentFaceTs = Date.now();
        }
        if (r.dorsalOk && r.dorsal) (await db.all(fx(r.campId))).forEach((x) => { if ((x.dorsales || []).includes(r.dorsal)) ids.add(x.id); });
        if (!selfieBytes && !b.selfie && !(r.dorsalOk && r.dorsal)) return bad("Haz una selfie o espera a que el fotógrafo verifique tu dorsal.");
        const recs = (await recsOf([...ids])).sort((x, y) => x.ts - y.ts).slice(0, 500);
        await db.redis.set("ent:" + code, JSON.stringify(recs.map((x) => x.id)), { ex: 90 * 86400 });
        r.busquedas = (r.busquedas || 0) + 1; r.ultimaBusqueda = Date.now(); await db.put("reservas", code, r);
        return res.status(200).json({ ok: true, total: recs.length, fotos: await Promise.all(recs.map(pub)) });
      }
      case "url": {
        const id = clip(b.id, 30);
        if (!(await ent()).includes(id)) return bad("Foto no disponible.", 403);
        const [rec] = await recsOf([id]); if (!rec) return bad("Foto no disponible.", 404);
        return res.status(200).json({ ok: true, url: await storage.presignGet(rec.key, rec.name, 300) });
      }
      case "urls": {
        if (!(await hit("rl:zip:" + code, 10, 3600))) return bad("Demasiadas descargas. Inténtalo en una hora.", 429);
        const recs = (await recsOf(await ent())).sort((x, y) => x.ts - y.ts);
        return res.status(200).json({ ok: true, fotos: await Promise.all(recs.map(async (x) => ({ id: x.id, name: x.name, prueba: x.prueba || "", url: await storage.presignGet(x.key, x.name, 1800) }))) });
      }
      default: return bad("Acción no válida");
    }
  } catch (e) { console.error("galeria", e); return res.status(500).json({ error: "Error del servidor" }); }
};
