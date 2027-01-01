// Texto "fecha · lugar" de un campeonato: la fecha sale del selector (c.fecha) y el lugar es el texto libre (c.d).
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function meta(c) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((c && c.fecha) || "");
  const f = m ? +m[3] + " de " + MESES[+m[2] - 1] + " de " + m[1] : "";
  return [f, (c && c.d) || ""].filter(Boolean).join(" · ");
}
module.exports = { meta };
