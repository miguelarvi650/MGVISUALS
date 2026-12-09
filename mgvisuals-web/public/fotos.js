/* Fotos del campeonato: subida y avisos (creador) y "ver mis fotos" con contraseña, selfie y dorsal (cualquier persona). */
(function () {
  var st = { k: "", campId: "" };
  function M() { return window.MGV; }
  function E(t, c, x) { return M().E(t, c, x); }
  function api(action, data) {
    return fetch("/api/galeria", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ action: action, campId: st.campId }, data || {})) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.error || "Error"); e.status = r.status; throw e; } return d; }); });
  }
  function note(t, bad) { var p = E("p", "note", t); p.style.textAlign = "left"; if (bad) p.style.color = "var(--bad)"; return p; }
  function btn(label, ghost, fn) { var b = E("button", "btn" + (ghost ? " ghost" : ""), label); b.type = "button"; b.style.cssText = "width:auto;margin:8px 8px 0 0;padding:10px 18px"; b.onclick = fn; return b; }
  function field(type, ph, val, w) { var i = E("input"); i.type = type; i.placeholder = ph || ""; i.value = val || ""; i.style.cssText = "max-width:" + (w || 320) + "px;display:block;margin-top:8px"; return i; }
  window.MGVFotos = { tick: tick };
  function tick() {
    var m = M(); if (!m || m.view !== "gal") return;
    var c = m.camp(), box = document.getElementById("gfotos"); if (!c || !box) return;
    st.campId = c.id;
    var key = (m.admin() ? "a" : "c") + c.id;
    if (st.k !== key) { st.k = key; box.textContent = ""; if (m.admin()) renderAdmin(box, c); else box.appendChild(clientCard(c)); }
  }

  /* ---------------- CREADOR ---------------- */
  function renderAdmin(box, c) {
    var h = E("h3", "", "Fotos del campeonato"); h.style.margin = "0 0 6px"; box.appendChild(h);
    var info = E("p", "sub", "Cargando…"); box.appendChild(info);
    var acc = E("div"), env = E("div"), cfg = E("div"), up = E("div"), prog = E("p", "note", ""), grid = E("div", "grid");
    prog.style.textAlign = "left";
    [acc, env, cfg, up, prog, grid].forEach(function (x) { box.appendChild(x); });
    var estado = null, accSt = { t: "", bad: false }, envSt = { t: "", bad: false };
    function refresh() {
      return api("estado").then(function (d) {
        estado = d;
        info.textContent = d.total + " fotos subidas · " + d.listas + " procesadas" + (d.errores ? " · " + d.errores + " con error" : "") + " · " + d.conCaras + " con caras indexadas · " + d.conDorsal + " con dorsal leído." + (d.dorsalesDisponible ? "" : " (La lectura de dorsales con Claude no está configurada.)");
        drawAcc(); drawEnv(); drawCfg();
      }).then(list).catch(function (e) { info.textContent = e.message; info.style.color = "var(--bad)"; });
    }
    // ---- contraseña de acceso a las fotos
    function drawAcc() {
      acc.textContent = "";
      var b2 = E("div", "rsv"); b2.appendChild(E("b", "", "Contraseña para ver las fotos"));
      b2.appendChild(note("Los clientes entran en la página del campeonato, escriben esta contraseña y buscan sus fotos (no necesitan cuenta). Si la cambias, quien ya había entrado tendrá que escribir la nueva."));
      var pw = field("text", "Contraseña (mín. 4 caracteres)", estado.clave, 260); b2.appendChild(pw);
      var msg = note(accSt.t, accSt.bad);
      function say(t, bad) { accSt = { t: t, bad: !!bad }; msg.textContent = t; msg.style.color = bad ? "var(--bad)" : ""; }
      b2.appendChild(btn("Guardar contraseña", false, function () { api("clave", { password: pw.value }).then(function () { accSt = { t: "Contraseña guardada. La galería está abierta para quien la tenga.", bad: false }; return refresh(); }).catch(function (e) { say(e.message, true); }); }));
      b2.appendChild(btn("Generar una", true, function () { var a = new Uint8Array(6); crypto.getRandomValues(a); pw.value = Array.prototype.map.call(a, function (x) { return "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]; }).join(""); }));
      if (estado.clave) b2.appendChild(btn("Cerrar la galería (quitar contraseña)", true, function () { if (confirm("Nadie podrá ver las fotos hasta que crees otra contraseña. ¿Continuar?")) api("clave", { quitar: true }).then(refresh); }));
      b2.appendChild(msg); acc.appendChild(b2);
    }
    // ---- correo a los clientes (se pulsa a mano, tantas veces como haga falta)
    function drawEnv() {
      env.textContent = "";
      var b2 = E("div", "rsv"); b2.appendChild(E("b", "", "Avisar a los clientes de que las fotos están subidas"));
      b2.appendChild(note("Se envía un correo con el enlace de la galería y la contraseña a los clientes con reserva pagada de este campeonato (" + estado.destinatarios + " ahora). Puedes pulsar el botón varias veces, por ejemplo una vez por cada día."));
      var mi = field("text", "Mensaje opcional, por ejemplo: Ya están las fotos del sábado", "", 520); mi.style.maxWidth = "100%"; b2.appendChild(mi);
      var msg = note(envSt.t, envSt.bad);
      function say(t, bad) { envSt = { t: t, bad: !!bad }; msg.textContent = t; msg.style.color = bad ? "var(--bad)" : ""; }
      var go = btn("Enviar correo a los clientes", false, function () {
        if (!estado.clave) { say("Primero crea la contraseña de las fotos.", true); return; }
        if (!confirm("Se enviará un correo a " + estado.destinatarios + " cliente(s) con la contraseña. ¿Enviar ahora?")) return;
        go.disabled = true; say("Enviando…");
        api("enviar", { mensaje: mi.value }).then(function (d) { envSt = { t: "Correo enviado a " + d.n + " cliente(s).", bad: false }; return refresh(); }).catch(function (e) { say(e.message, true); go.disabled = false; });
      });
      b2.appendChild(go); b2.appendChild(msg);
      if (estado.envios.length) {
        var l = E("div", "meta"); l.style.marginTop = "10px"; l.appendChild(E("b", "", "Envíos anteriores"));
        estado.envios.forEach(function (x) { l.appendChild(E("div", "", new Date(x.ts).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " · " + x.n + " cliente(s)" + (x.msg ? " · «" + x.msg + "»" : ""))); });
        b2.appendChild(l);
      }
      env.appendChild(b2);
    }
    // ---- reconocimiento facial
    function drawCfg() {
      cfg.textContent = "";
      var b2 = E("div", "rsv"); b2.appendChild(E("b", "", "Reconocimiento facial (búsqueda por selfie)"));
      if (!estado.faceDisponible) { b2.appendChild(note("AWS Rekognition no está configurado en el servidor (ver README).")); cfg.appendChild(b2); return; }
      b2.appendChild(note("Es un tratamiento de datos biométricos (RGPD). " + ((c.cats || []).indexOf("SUB 16") >= 0 ? "Este campeonato incluye la categoría SUB 16: hay menores. " : "") + "Actívalo solo si dispones de las autorizaciones necesarias."));
      if (estado.faceOn) {
        b2.appendChild(note("Activado. Las fotos nuevas se indexan al procesarlas."));
        b2.appendChild(btn("Desactivar", true, function () { api("face", { on: false }).then(refresh).catch(function (e) { prog.textContent = e.message; }); }));
        b2.appendChild(btn("Eliminar todos los datos faciales de este campeonato", true, function () {
          if (!confirm("Se borrarán los datos faciales de este campeonato y se desactivará la búsqueda por selfie. Las fotos NO se borran. ¿Continuar?")) return;
          api("facedelete").then(refresh).catch(function (e) { prog.textContent = e.message; });
        }));
      } else {
        var lab = E("label", "check"), cb = E("input"); cb.type = "checkbox"; lab.appendChild(cb);
        lab.appendChild(E("span", "", "Confirmo que dispongo de las autorizaciones necesarias (organizador, deportistas y, en menores, sus tutores) para tratar datos biométricos."));
        b2.appendChild(lab);
        b2.appendChild(btn("Activar reconocimiento facial", false, function () { api("face", { on: true, confirm: cb.checked }).then(refresh).catch(function (e) { prog.textContent = e.message; prog.style.color = "var(--bad)"; }); }));
      }
      cfg.appendChild(b2);
    }
    // ---- subida (todas las fotos juntas, sin clasificar)
    var wrap = E("div", "rsv"); wrap.appendChild(E("b", "", "Subir fotos"));
    wrap.appendChild(note("Sube todas las fotos del campeonato juntas, sin clasificar. Cada cliente las encontrará con su cara o su dorsal."));
    var fi = E("input"); fi.type = "file"; fi.multiple = true; fi.accept = "image/jpeg,image/png,image/webp"; fi.style.marginTop = "8px"; wrap.appendChild(fi);
    var go = btn("Subir y procesar", false, function () { run(Array.prototype.slice.call(fi.files || [])); });
    var pend = btn("Procesar pendientes", true, function () { procesar((estado && estado.pendientes) || []); });
    wrap.appendChild(go); wrap.appendChild(pend); up.appendChild(wrap);
    function pool(items, n, fn) { var i = 0, ok = 0, ko = 0; return Promise.all(Array.apply(null, Array(n)).map(function () { return (function next() { if (i >= items.length) return; var it = items[i++]; return fn(it).then(function () { ok++; }, function () { ko++; }).then(next); })(); })).then(function () { return { ok: ok, ko: ko }; }); }
    function procesar(ids) {
      if (!ids.length) { prog.textContent = "No hay fotos pendientes de procesar."; return Promise.resolve(); }
      var n = 0; prog.style.color = "";
      return pool(ids, 3, function (id) { return api("process", { id: id }).then(function (r) { n++; prog.textContent = "Procesando fotos… " + n + " de " + ids.length; if (r.error) throw new Error(r.error); }); })
        .then(function (r) { prog.textContent = "Procesado: " + r.ok + " correctas" + (r.ko ? ", " + r.ko + " con error (puedes reintentar con «Procesar pendientes»)" : "") + "."; return refresh(); });
    }
    function run(files) {
      if (!files.length) { prog.textContent = "Selecciona al menos una foto."; return; }
      go.disabled = true; var done = 0, subidas = [];
      var lotes = []; for (var i = 0; i < files.length; i += 25) lotes.push(files.slice(i, i + 25));
      (function loop(k) {
        if (k >= lotes.length) { go.disabled = false; return procesar(subidas); }
        var lote = lotes[k];
        api("sign", { files: lote.map(function (f) { return { name: f.name, type: f.type, size: f.size }; }) }).then(function (s) {
          var jobs = s.files.map(function (x, j) { return { x: x, f: lote[j] }; }).filter(function (j) { return j.x.url; });
          return pool(jobs, 4, function (j) {
            return fetch(j.x.url, { method: "PUT", headers: { "Content-Type": j.f.type }, body: j.f }).then(function (r) { if (!r.ok) throw new Error("PUT " + r.status); done++; prog.textContent = "Subiendo… " + done + " de " + files.length; });
          }).then(function () { return api("done", { ids: jobs.map(function (j) { return j.x.id; }) }); }).then(function (d) { subidas = subidas.concat(d.ids); });
        }).then(function () { loop(k + 1); }).catch(function (e) { go.disabled = false; prog.textContent = "Error al subir: " + e.message; prog.style.color = "var(--bad)"; });
      })(0);
    }
    function list() {
      return api("list").then(function (d) {
        grid.textContent = ""; grid.className = "grid";
        var sel = {};
        if (grid.previousSibling && grid.previousSibling.className === "fbar") grid.previousSibling.remove();
        var bar = E("div", "fbar");
        d.fotos.forEach(function (f) {
          var fig = E("figure"); if (f.thumb) { var im = new Image(); im.src = f.thumb; im.alt = ""; im.loading = "lazy"; fig.appendChild(im); }
          fig.appendChild(E("figcaption", "", (f.estado === "listo" ? "lista" : f.estado) + (f.dorsales.length ? " · dorsal " + f.dorsales.join(", ") : "") + (f.caras ? " · " + f.caras + " cara(s)" : "") + (f.error ? " · " + f.error : "")));
          var l = E("label", "check"), ck = E("input"); ck.type = "checkbox"; ck.onchange = function () { sel[f.id] = ck.checked; }; l.appendChild(ck); l.appendChild(E("span", "", f.name)); l.style.margin = "6px 10px";
          fig.appendChild(l); grid.appendChild(fig);
        });
        if (d.fotos.length) {
          bar.appendChild(btn("Eliminar seleccionadas", true, function () {
            var ids = Object.keys(sel).filter(function (k) { return sel[k]; }); if (!ids.length) return;
            if (!confirm("¿Eliminar " + ids.length + " foto(s) definitivamente?")) return;
            api("delete", { ids: ids }).then(refresh);
          }));
          grid.parentNode.insertBefore(bar, grid);
        }
      });
    }
    refresh();
  }

  /* ---------------- CUALQUIER PERSONA: contraseña, selfie y dorsal ---------------- */
  var MOTIVO = { cara: "tu cara", dorsal: "tu dorsal" };
  function motivoTxt(m) { m = m || []; return m.length ? "Coincide por " + m.map(function (x) { return MOTIVO[x] || x; }).join(" y ") : ""; }
  function clientCard(c) {
    var card = E("div", "rsv"); card.style.marginTop = "8px";
    card.appendChild(E("b", "", "Encuentra tus fotos"));
    var body = E("div"); card.appendChild(body);
    var msg = note(""), results = E("div"), di = null;
    start();
    return card;
    function setMsg(t, bad) { msg.textContent = t; msg.style.color = bad ? "var(--bad)" : ""; }
    function start() {
      api("acceso").then(function (d) {
        body.textContent = "";
        if (!d.fotosOn) { body.appendChild(note("Las fotos de este campeonato todavía no están disponibles. Cuando estén subidas te avisaremos por correo.")); return; }
        if (!d.entrado) return gate();
        return api("mias").then(paint);
      }).catch(function (e) { if (e.status === 503) { card.remove(); return; } body.textContent = ""; body.appendChild(note(e.message, true)); });
    }
    function gate() {
      body.textContent = "";
      body.appendChild(note("Escribe la contraseña que te hemos enviado por correo para ver tus fotos."));
      var pw = field("password", "Contraseña", "", 260); pw.autocomplete = "off"; body.appendChild(pw);
      var m2 = note("");
      var go = function () { api("entrar", { password: pw.value }).then(start).catch(function (e) { m2.textContent = e.message; m2.style.color = "var(--bad)"; }); };
      pw.onkeydown = function (ev) { if (ev.key === "Enter") go(); };
      body.appendChild(btn("Ver mis fotos", false, go)); body.appendChild(m2);
    }
    function paint(d) {
      body.textContent = "";
      if (!d.hayFotos) { body.appendChild(note("El fotógrafo todavía no ha subido las fotos de este campeonato. Vuelve más tarde.")); return; }
      body.appendChild(note("Te buscamos por tu cara (con una selfie) y por tu dorsal, y en cada foto verás por qué coincide."));
      var lbl = E("label", "f", "Tu dorsal (opcional)"); lbl.style.marginTop = "8px"; body.appendChild(lbl);
      di = field("text", "Por ejemplo 65", d.dorsal, 200); di.maxLength = 8; di.style.marginTop = "0"; body.appendChild(di);
      if (d.face) {
        var lab = E("label", "check"), cb = E("input"); cb.type = "checkbox"; lab.appendChild(cb);
        lab.appendChild(E("span", "", "Acepto que se use mi selfie, solo de forma temporal, para buscar mis fotos mediante reconocimiento facial. La selfie no se guarda. Es una foto mía (o de mi hijo/a, de quien soy tutor)."));
        body.appendChild(lab);
        var fi = E("input"); fi.type = "file"; fi.accept = "image/*"; fi.setAttribute("capture", "user"); fi.style.display = "none";
        fi.onchange = function () { if (fi.files[0]) buscar(fi.files[0], cb.checked); fi.value = ""; };
        body.appendChild(fi);
        body.appendChild(btn("Hacer selfie y buscar mis fotos", false, function () { if (!cb.checked) { setMsg("Marca la casilla de consentimiento para usar tu selfie.", true); return; } fi.click(); }));
      }
      body.appendChild(btn("Buscar solo por mi dorsal", !!d.face, function () { if (!di.value.trim()) { setMsg("Escribe tu dorsal.", true); return; } buscar(null, false); }));
      body.appendChild(msg); body.appendChild(results);
      if (d.fotos.length) show(d.fotos);
    }
    function selfie64(f) {
      return new Promise(function (ok, ko) {
        if (f.type === "image/jpeg" && f.size < 1.5e6) { var rd = new FileReader(); rd.onload = function () { ok(rd.result); }; rd.onerror = ko; rd.readAsDataURL(f); return; }
        createImageBitmap(f).then(function (bm) { var s = Math.min(1, 1024 / Math.max(bm.width, bm.height)), cv = document.createElement("canvas"); cv.width = Math.round(bm.width * s); cv.height = Math.round(bm.height * s); cv.getContext("2d").drawImage(bm, 0, 0, cv.width, cv.height); ok(cv.toDataURL("image/jpeg", 0.85)); }, ko);
      });
    }
    function buscar(f, consent) {
      setMsg("Buscando tus fotos…"); results.textContent = "";
      (f ? selfie64(f) : Promise.resolve(null)).then(function (s) { return api("buscar", { selfie: s, consent: !!consent, dorsal: di ? di.value : undefined }); })
        .then(function (d) {
          var cara = d.fotos.filter(function (x) { return x.motivo.indexOf("cara") >= 0; }).length, dor = d.fotos.filter(function (x) { return x.motivo.indexOf("dorsal") >= 0; }).length;
          setMsg(d.total ? "Hemos encontrado " + d.total + " foto(s) tuyas: " + cara + " por tu cara y " + dor + " por tu dorsal (algunas pueden coincidir por las dos)." : "No hemos encontrado fotos tuyas. Prueba con otra selfie (de frente y con buena luz) o añade tu dorsal.");
          show(d.fotos);
        })
        .catch(function (e) { if (e.status === 401) { start(); return; } setMsg(e.message, true); });
    }
    function show(fotos) {
      results.textContent = "";
      if (!fotos.length) return;
      var top = E("div", "fbar"); top.appendChild(btn("Descargar todas (ZIP)", false, function () { zipAll(top); })); results.appendChild(top);
      var g = E("div", "grid");
      fotos.forEach(function (f) {
        var fig = E("figure"), im = new Image(); im.src = f.thumb; im.alt = "Mi foto"; im.loading = "lazy"; fig.appendChild(im);
        var cap = E("figcaption", "", motivoTxt(f.motivo)); cap.style.fontWeight = "700"; fig.appendChild(cap);
        var b = E("button", "del dl", "Descargar"); b.type = "button";
        b.onclick = function () { api("url", { id: f.id }).then(function (x) { var a = document.createElement("a"); a.href = x.url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }).catch(function (e) { setMsg(e.message, true); }); };
        fig.appendChild(b); g.appendChild(fig);
      });
      results.appendChild(g);
    }
  }

  /* ---------------- ZIP en el navegador (sin compresión: las fotos ya van comprimidas) ---------------- */
  var T = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipAll(host) {
    var info = E("span", "note", "Preparando descarga…"); info.style.marginLeft = "10px"; host.appendChild(info);
    api("urls").then(function (d) {
      var files = d.fotos, parts = [], central = [], offset = 0, used = {}, enc = new TextEncoder(), now = new Date();
      var dt = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dd = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      var i = 0;
      return (function next() {
        if (i >= files.length) return;
        var f = files[i++];
        return fetch(f.url).then(function (r) { if (!r.ok) throw new Error("No se pudo descargar " + f.name); return r.blob(); }).then(function (blob) {
          return blob.arrayBuffer().then(function (ab) {
            var u8 = new Uint8Array(ab), crc = crc32(u8), name = String(f.name || "foto.jpg").replace(/[\\/:*?"<>|]/g, "_");
            if (used[name.toLowerCase()]) { var dot = name.lastIndexOf("."), n0 = name; name = n0.slice(0, dot > 0 ? dot : n0.length) + "_" + (++used[n0.toLowerCase()]) + (dot > 0 ? n0.slice(dot) : ""); } else used[name.toLowerCase()] = 1;
            var nb = enc.encode(name), h = new DataView(new ArrayBuffer(30));
            h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
            h.setUint32(14, crc, true); h.setUint32(18, u8.length, true); h.setUint32(22, u8.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
            parts.push(h.buffer, nb, blob); central.push({ nb: nb, crc: crc, size: u8.length, off: offset }); offset += 30 + nb.length + u8.length;
            info.textContent = "Descargando " + i + " de " + files.length + "…";
          });
        }).then(next);
      })().then(function () {
        var cdStart = offset, cdSize = 0;
        central.forEach(function (e) {
          var h = new DataView(new ArrayBuffer(46));
          h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x0800, true); h.setUint16(10, 0, true); h.setUint16(12, dt, true); h.setUint16(14, dd, true);
          h.setUint32(16, e.crc, true); h.setUint32(20, e.size, true); h.setUint32(24, e.size, true); h.setUint16(28, e.nb.length, true); h.setUint32(42, e.off, true);
          parts.push(h.buffer, e.nb); cdSize += 46 + e.nb.length;
        });
        var end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true); end.setUint16(8, central.length, true); end.setUint16(10, central.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, cdStart, true);
        parts.push(end.buffer);
        var url = URL.createObjectURL(new Blob(parts, { type: "application/zip" })), a = document.createElement("a");
        a.href = url; a.download = "mis-fotos.zip"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        info.textContent = "Listo: " + files.length + " foto(s) en tu ZIP.";
      });
    }).catch(function (e) { info.textContent = e.message; info.style.color = "var(--bad)"; });
  }
})();
