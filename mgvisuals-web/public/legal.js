/* ============================================================================
   DATOS DE LOS TEXTOS LEGALES (Términos y Condiciones + Política de Privacidad)
   Completa aquí tus datos. Se rellenan solos en las dos páginas.
   Lo que empiece por "COMPLETAR" aparece resaltado en amarillo y con un aviso
   rojo arriba hasta que lo cambies. Guarda el archivo y vuelve a desplegar.
   ============================================================================ */
var MGV_LEGAL = {
  // --- Tus datos (obligatorios por la LSSI y el RGPD) ---
  nombre:    "COMPLETAR: tu nombre y apellidos",
  nif:       "COMPLETAR: tu NIF",
  domicilio: "COMPLETAR: tu dirección postal completa",
  email:     "COMPLETAR: tu email de contacto",
  telefono:  "",                 // opcional: déjalo vacío si no quieres ponerlo
  instagram: "",                 // opcional, por ejemplo "@tuusuario"

  // --- Datos de la web ---
  marca: "MG Visuals Media",
  web:   "https://mgvisualsmedia.com",
  fecha: "25 de diciembre de 2026",   // fecha de la última actualización de los textos

  // --- Condiciones que TÚ decides (revísalas: son compromisos que adquieres) ---
  iva:             "Los precios indicados incluyen IVA.",
  cancelacionDias: "7",   // hasta cuántos días antes del campeonato se puede cancelar con devolución íntegra
  entregaDias:     "30",  // plazo aproximado (en días) para entregar las fotos tras el campeonato
  galeriaMeses:    "12",  // meses que la galería de fotos estará disponible

  // --- Funciones que usas realmente (true = se explican en los textos) ---
  galeria: true,   // galería de fotos con contraseña
  ia:      true,   // lectura automática del dorsal de las fotos con un servicio de IA
  facial:  false   // búsqueda de fotos por reconocimiento facial (datos biométricos: ver aviso del README)
};

(function () {
  var L = MGV_LEGAL, pendientes = 0;
  function pend(v) { return String(v).indexOf("COMPLETAR") === 0; }
  document.querySelectorAll("[data-l]").forEach(function (e) {
    var v = L[e.getAttribute("data-l")]; if (v == null) v = "";
    e.textContent = v; if (pend(v)) { e.className += " pend"; pendientes++; }
  });
  document.querySelectorAll("[data-mail]").forEach(function (e) {
    var v = L[e.getAttribute("data-mail")] || ""; e.textContent = v;
    if (pend(v)) { e.className += " pend"; pendientes++; } else e.href = "mailto:" + v;
  });
  document.querySelectorAll("[data-opt]").forEach(function (e) { e.hidden = !L[e.getAttribute("data-opt")]; });
  document.querySelectorAll("[data-if]").forEach(function (e) { e.hidden = !L[e.getAttribute("data-if")]; });
  if (pendientes) {
    var a = document.getElementById("aviso");
    if (a) a.hidden = false;
  }
  // numeración e índice automáticos (solo con los apartados visibles)
  var hs = Array.prototype.filter.call(document.querySelectorAll("main h2"), function (h) { return !h.closest("[hidden]"); });
  var ol = document.querySelector("#toc ol");
  hs.forEach(function (h, i) {
    h.textContent = h.textContent.replace(/^\d+\.\s*/, (i + 1) + ". ");
    h.id = "s" + (i + 1);
    if (ol) { var li = document.createElement("li"), a = document.createElement("a"); a.href = "#" + h.id; a.textContent = h.textContent.replace(/^\d+\.\s*/, ""); li.appendChild(a); ol.appendChild(li); }
  });
  var y = document.getElementById("anio"); if (y) y.textContent = new Date().getFullYear();
})();
