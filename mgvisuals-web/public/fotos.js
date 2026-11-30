/* Fotos del campeonato: subida (creador) y búsqueda de "mis fotos" por selfie/dorsal + descarga en ZIP (cliente). */
(function () {
  var st = { k: "" };
  function M() { return window.MGV; }
  function E(t, c, x) { return M().E(t, c, x); }
  function api(action, data) {
    return fetch("/api/galeria", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ action: action }, data || {})) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.error || "Error"); e.status = r.status; throw e; } return d; }); });
  }
  function note(t, bad) { var p = E("p", "note", t); p.style.textAlign = "left"; if (bad) p.style.color = "var(--bad)"; return p; }
  function btn(label, ghost, fn) { var b = E("button", "btn" + (ghost ? " ghost" : ""), label); b.type = "button"; b.style.cssText = "width:auto;margin:8px 8px 0 0;padding:10px 18px"; b.onclick = fn; return b; }
  window.MGVFotos = { tick: tick };
  function tick() {
    var m = M(); if (!m || m.view !== "gal") return;
    var c = m.camp(), box = document.getElementById("gfotos"); if (!c || !box) return;
    if (m.admin()) { if (st.k !== "a" + c.id) { st.k = "a" + c.id; renderAdmin(box, c); } return; }
    var mine = m.res().filter(function (r) { return r.tipo !== "prereserva" && (r.campId ? r.campId === c.id : r.camp === c.n) && r.estado === "pagada"; });
    var key = "c" + c.id + ":" + mine.map(function (r) { return r.code + (r.dorsal || "") + (r.dorsalOk ? 1 : 0); }).join(",");
    if (st.k !== key) { st.k = key; box.textContent = ""; mine.forEach(function (r) { box.appendChild(clientCard(c, r)); }); }
  }

  /* ---------------- CREADOR ---------------- */
  function renderAdmin(box, c) {
    box.textContent = "";
    var h = E("h3", "", "Fotos del campeonato"); h.style.margin = "0 0 6px"; box.appendChild(h);
    var info = E("p", "sub", "Cargando…"); box.appendChild(info);
    var cfg = E("div"), up = E("div"), prog = E("p", "note", ""), grid = E("div", "grid");
    prog.style.textAlign = "left"; box.appendChild(cfg); box.appendChild(up); box.appendChild(prog); box.appendChild(grid);
    var estado = null;
    function refresh() {
      return api("estado", { campId: c.id }).then(function (d) {
        estado = d;
        info.textContent = d.total + " fotos subidas · " + d.listas + " procesadas" + (d.errores ? " · " + d.errores + " con error" : "") + " · " + d.conCaras + " con caras indexadas · " + d.conDorsal + " con dorsal leído." +
          (d.dorsalesDisponible ? "" : " (La lectura de dorsales con Claude no está configurada.)");
        drawCfg();
      }).then(list).catch(function (e) { info.textContent = e.message; info.style.color = "var(--bad)"; });
    }
    function drawCfg() {
      cfg.textContent = "";
      var box2 = E("div", "rsv");
      box2.appendChild(E("b", "", "Reconocimiento facial (búsqueda por selfie)"));
      if (!estado.faceDisponible) { box2.appendChild(note("AWS Rekognition no está configurado en el servidor (ver README).")); cfg.appendChild(box2); return; }
      var warn = "Es un tratamiento de datos biométricos (RGPD). " + ((c.cats || []).indexOf("SUB 16") >= 0 ? "Este campeonato incluye la categoría SUB 16: hay menores. " : "") + "Actívalo solo si dispones de las autorizaciones necesarias.";
      box2.appendChild(note(warn));
      if (estado.faceOn) {
        box2.appendChild(note("Activado. Las fotos nuevas se indexan al procesarlas."));
        box2.appendChild(btn("Desactivar", true, function () { api("face", { campId: c.id, on: false }).then(refresh).catch(function (e) { prog.textContent = e.message; }); }));
        box2.appendChild(btn("Eliminar todos los datos faciales de este campeonato", true, function () {
          if (!confirm("Se borrarán los datos faciales de este campeonato y se desactivará la búsqueda por selfie. Las fotos NO se borran. ¿Continuar?")) return;
          api("facedelete", { campId: c.id }).then(refresh).catch(function (e) { prog.textContent = e.message; });
        }));
      } else {
        var lab = E("label", "check"), cb = E("input"); cb.type = "checkbox"; lab.appendChild(cb);
        lab.appendChild(E("span", "", "Confirmo que dispongo de las autorizaciones necesarias (organizador, deportistas y, en menores, sus tutores) para tratar datos biométricos."));
        box2.appendChild(lab);
        box2.appendChild(btn("Activar reconocimiento facial", false, function () {
          api("face", { campId: c.id, on: true, confirm: cb.checked }).then(refresh).catch(function (e) { prog.textContent = e.message; prog.style.color = "var(--bad)"; });
        }));
      }
      cfg.appendChild(box2);
    }
    // ---- subida
    var wrap = E("div", "rsv"); wrap.appendChild(E("b", "", "Subir fotos"));
    var sel = E("select"); sel.style.cssText = "margin-top:8px;max-width:360px";
    var o0 = E("option", "", "(sin prueba asignada)"); o0.value = ""; sel.appendChild(o0);
    (c.pruebas || []).forEach(function (p) { var o = E("option", "", p); o.value = p; sel.appendChild(o); });
    wrap.appendChild(sel);
    wrap.appendChild(note("Cada cliente solo recibirá las fotos de las pruebas de su reserva (con combinadas, todas). Elige la prueba antes de subir."));
    var fi = E("input"); fi.type = "file"; fi.multiple = true; fi.accept = "image/jpeg,image/png,image/webp"; fi.style.marginTop = "8px"; wrap.appendChild(fi);
    var go = btn("Subir y procesar", false, function () { run(Array.prototype.slice.call(fi.files || []), sel.value); });
    var pend = btn("Procesar pendientes", true, function () { procesar((estado && estado.pendientes) || []); });
    wrap.appendChild(go); wrap.appendChild(pend); up.appendChild(wrap);
    function pool(items, n, fn) { var i = 0, ok = 0, ko = 0; return Promise.all(Array.apply(null, Array(n)).map(function () { return (function next() { if (i >= items.length) return; var it = items[i++]; return fn(it).then(function () { ok++; }, function () { ko++; }).then(next); })(); })).then(function () { return { ok: ok, ko: ko }; }); }
    function procesar(ids) {
      if (!ids.length) { prog.textContent = "No hay fotos pendientes de procesar."; return Promise.resolve(); }
      var n = 0; prog.style.color = "";
      return pool(ids, 3, function (id) { return api("process", { campId: c.id, id: id }).then(function (r) { n++; prog.textContent = "Procesando fotos… " + n + " de " + ids.length; if (r.error) throw new Error(r.error); }); })
        .then(function (r) { prog.textContent = "Procesado: " + r.ok + " correctas" + (r.ko ? ", " + r.ko + " con error (puedes reintentar con «Procesar pendientes»)" : "") + "."; return refresh(); });
    }
    function run(files, prueba) {
      if (!files.length) { prog.textContent = "Selecciona al menos una foto."; return; }
      go.disabled = true; var done = 0, subidas = [];
      var lotes = []; for (var i = 0; i < files.length; i += 25) lotes.push(files.slice(i, i + 25));
      (function loop(k) {
        if (k >= lotes.length) { go.disabled = false; return procesar(subidas); }
        var lote = lotes[k];
        api("sign", { campId: c.id, prueba: prueba, files: lote.map(function (f) { return { name: f.name, type: f.type, size: f.size }; }) }).then(function (s) {
          var jobs = s.files.map(function (x, j) { return { x: x, f: lote[j] }; }).filter(function (j) { return j.x.url; });
          return pool(jobs, 4, function (j) {
            return fetch(j.x.url, { method: "PUT", headers: { "Content-Type": j.f.type }, body: j.f }).then(function (r) { if (!r.ok) throw new Error("PUT " + r.status); done++; prog.textContent = "Subiendo… " + done + " de " + files.length; });
          }).then(function () { return api("done", { campId: c.id, ids: jobs.map(function (j) { return j.x.id; }) }); }).then(function (d) { subidas = subidas.concat(d.ids); });
        }).then(function () { loop(k + 1); }).catch(function (e) { go.disabled = false; prog.textContent = "Error al subir: " + e.message; prog.style.color = "var(--bad)"; });
      })(0);
    }
    function list() {
      return api("list", { campId: c.id }).then(function (d) {
        grid.textContent = ""; grid.className = "grid";
        var sel2 = {};
        var bar = E("div", "fbar"); var del = btn("Eliminar seleccionadas", true, function () {
          var ids = Object.keys(sel2).filter(function (k) { return sel2[k]; }); if (!ids.length) return;
          if (!confirm("¿Eliminar " + ids.length + " foto(s) definitivamente?")) return;
          api("delete", { campId: c.id, ids: ids }).then(refresh);
        });
        d.fotos.forEach(function (f) {
          var fig = E("figure"); if (f.thumb) { var im = new Image(); im.src = f.thumb; im.alt = ""; im.loading = "lazy"; fig.appendChild(im); }
          var cap = E("figcaption", "", (f.prueba || "sin prueba") + " · " + (f.estado === "listo" ? "lista" : f.estado) + (f.dorsales.length ? " · dorsal " + f.dorsales.join(", ") : "") + (f.caras ? " · " + f.caras + " cara(s)" : "") + (f.error ? " · " + f.error : ""));
          var l = E("label", "check"), ck = E("input"); ck.type = "checkbox"; ck.onchange = function () { sel2[f.id] = ck.checked; }; l.appendChild(ck); l.appendChild(E("span", "", f.name)); l.style.margin = "6px 10px";
          fig.appendChild(cap); fig.appendChild(l); grid.appendChild(fig);
        });
        if (d.fotos.length) grid.parentNode.insertBefore(bar, grid), bar.appendChild(del);
      });
    }
    refresh();
  }

  /* ---------------- CLIENTE ---------------- */
  function clientCard(c, r) {
    var card = E("div", "rsv"); card.style.marginTop = "18px";
    var head = E("b", "", "Encuentra tus fotos · " + r.code); card.appendChild(head);
    var body = E("div"); card.appendChild(body);
    var msg = note(""), results = E("div");
    api("mias", { code: r.code }).then(function (d) { paint(d); }).catch(function (e) { if (e.status === 503) { card.remove(); return; } body.appendChild(note(e.message, true)); });
    return card;
    function paint(d) {
      body.textContent = "";
      if (!d.hayFotos) { body.appendChild(note("El fotógrafo todavía no ha subido las fotos de este campeonato. Vuelve más tarde.")); return; }
      // dorsal
      var dd = E("div"); dd.appendChild(E("p", "meta", d.dorsalOk ? "Tu dorsal: " + d.dorsal + " ✓ verificado" : (d.dorsal ? "Dorsal " + d.dorsal + ": pendiente de que el fotógrafo lo verifique" : "Indica tu dorsal para encontrar también las fotos donde no se ve tu cara.")));
      var di = E("input"); di.type = "text"; di.maxLength = 8; di.placeholder = "Tu dorsal"; di.value = d.dorsal || ""; di.style.cssText = "max-width:160px;display:inline-block;margin-right:8px";
      dd.appendChild(di); dd.appendChild(btn("Guardar dorsal", true, function () { api("dorsal", { code: r.code, dorsal: di.value }).then(function (x) { r.dorsal = x.dorsal; r.dorsalOk = x.dorsalOk; msg.textContent = "Dorsal guardado. " + (x.dorsalOk ? "" : "El fotógrafo lo verificará."); msg.style.color = ""; }).catch(function (e) { msg.textContent = e.message; msg.style.color = "var(--bad)"; }); }));
      body.appendChild(dd);
      // selfie
      if (d.face) {
        var lab = E("label", "check"), cb = E("input"); cb.type = "checkbox"; lab.appendChild(cb);
        lab.appendChild(E("span", "", "Acepto que se use mi selfie, solo de forma temporal, para buscar mis fotos mediante reconocimiento facial. La selfie no se guarda. Es una foto mía (o de mi hijo/a, de quien soy tutor)."));
        body.appendChild(lab);
        var fi = E("input"); fi.type = "file"; fi.accept = "image/*"; fi.setAttribute("capture", "user"); fi.style.display = "none";
        fi.onchange = function () { if (fi.files[0]) buscar(fi.files[0], cb.checked); fi.value = ""; };
        body.appendChild(fi);
        body.appendChild(btn("Hacer selfie y buscar mis fotos", false, function () { if (!cb.checked) { msg.textContent = "Marca la casilla de consentimiento para usar tu selfie."; msg.style.color = "var(--bad)"; return; } fi.click(); }));
      }
      if (d.dorsalOk) body.appendChild(btn("Buscar por mi dorsal", true, function () { buscar(null, false); }));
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
      msg.style.color = ""; msg.textContent = "Buscando tus fotos…"; results.textContent = "";
      (f ? selfie64(f) : Promise.resolve(null)).then(function (s) { return api("buscar", { code: r.code, selfie: s, consent: !!consent }); })
        .then(function (d) { msg.textContent = d.total ? "Hemos encontrado " + d.total + " foto(s) tuyas." : "No hemos encontrado fotos tuyas. Prueba con otra selfie (de frente y con buena luz) o añade tu dorsal."; show(d.fotos); })
        .catch(function (e) { msg.textContent = e.message; msg.style.color = "var(--bad)"; });
    }
    function show(fotos) {
      results.textContent = "";
      if (!fotos.length) return;
      var top = E("div", "fbar"); top.appendChild(btn("Descargar todas (ZIP)", false, function () { zipAll(r.code, top); })); results.appendChild(top);
      var g = E("div", "grid");
      fotos.forEach(function (f) {
        var fig = E("figure"), im = new Image(); im.src = f.thumb; im.alt = "Mi foto"; im.loading = "lazy"; fig.appendChild(im);
        fig.appendChild(E("figcaption", "", f.prueba || ""));
        var b = E("button", "del dl", "Descargar"); b.type = "button";
        b.onclick = function () { api("url", { code: r.code, id: f.id }).then(function (x) { var a = document.createElement("a"); a.href = x.url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }).catch(function (e) { msg.textContent = e.message; msg.style.color = "var(--bad)"; }); };
        fig.appendChild(b); g.appendChild(fig);
      });
      results.appendChild(g);
    }
  }

  /* ---------------- ZIP en el navegador (sin compresión: las fotos ya van comprimidas) ---------------- */
  var T = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipAll(code, host) {
    var info = E("span", "note", "Preparando descarga…"); info.style.marginLeft = "10px"; host.appendChild(info);
    api("urls", { code: code }).then(function (d) {
      var files = d.fotos, parts = [], central = [], offset = 0, used = {}, enc = new TextEncoder(), now = new Date();
      var dt = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dd = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      var i = 0;
      return (function next() {
        if (i >= files.length) return;
        var f = files[i++];
        return fetch(f.url).then(function (r) { if (!r.ok) throw new Error("No se pudo descargar " + f.name); return r.blob(); }).then(function (blob) {
          return blob.arrayBuffer().then(function (ab) {
            var u8 = new Uint8Array(ab), crc = crc32(u8), name = (f.prueba ? f.prueba.replace(/[\\/:*?"<>|]/g, "_") + "/" : "") + String(f.name || "foto.jpg").replace(/[\\/:*?"<>|]/g, "_");
            if (used[name]) { var dot = name.lastIndexOf("."); name = name.slice(0, dot > 0 ? dot : name.length) + "_" + (++used[name.toLowerCase()] || 2) + (dot > 0 ? name.slice(dot) : ""); }
            used[name] = used[name] || 1;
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
        a.href = url; a.download = "mis-fotos-" + code + ".zip"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        info.textContent = "Listo: " + files.length + " foto(s) en tu ZIP.";
      });
    }).catch(function (e) { info.textContent = e.message; info.style.color = "var(--bad)"; });
  }
})();
