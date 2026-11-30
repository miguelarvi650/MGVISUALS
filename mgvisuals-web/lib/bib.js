// Lectura de dorsales con Claude (visión). Solo extrae los NÚMEROS impresos; no identifica personas.
const enabled = () => !!process.env.ANTHROPIC_API_KEY;
const PROMPT = 'Mira esta foto de una prueba deportiva. Devuelve SOLO un JSON con este formato: {"dorsales":["123"]}. ' +
  "Incluye únicamente los números de dorsal (los números impresos en los petos o dorsales) que se leen con claridad. " +
  "No incluyas nombres ni textos, no describas a las personas y no intentes identificarlas. " +
  'Si no hay ningún dorsal legible devuelve {"dorsales":[]}.';
async function read(jpegBuffer) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.BIB_MODEL || "claude-haiku-5-5", max_tokens: 200,
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpegBuffer.toString("base64") } },
        { type: "text", text: PROMPT }] }],
    }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error((d.error && d.error.message) || "Error de Anthropic");
  const txt = ((d.content || []).find((x) => x.type === "text") || {}).text || "";
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) return [];
  try { return [...new Set((JSON.parse(m[0]).dorsales || []).map((x) => String(x).trim().toUpperCase()).filter((x) => /^[A-Z0-9]{1,6}$/.test(x)))]; }
  catch (e) { return []; }
}
module.exports = { enabled, read };
