// Gastos de gestión de la reserva: importe que, tras restarle una comisión del tipo "% + fijo",
// deja al creador el precio exacto. Se calcula en céntimos y se redondea hacia arriba.
function calc(precio, g) {
  const p = Number(precio);
  if (!g || !g.on || !(p > 0)) return { fee: 0, total: p };
  const a = (Number(g.pct) || 0) / 100, b = Math.round((Number(g.fijo) || 0) * 100), pc = Math.round(p * 100);
  if (a < 0 || a >= 0.5 || b < 0) return { fee: 0, total: p };
  const t = Math.ceil((pc + b) / (1 - a) - 1e-9);
  return { fee: (t - pc) / 100, total: t / 100 };
}
module.exports = { calc };
