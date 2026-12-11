// Logs a thumbs up/down on a chatbot answer (visible in Vercel > Logs). No personal data is stored.
module.exports = (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const b = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body || {};
  const rating = b.rating === "up" ? "up" : b.rating === "down" ? "down" : null;
  if (!rating) return res.status(400).json({ error: "Bad rating" });
  console.log("CHAT_FEEDBACK", JSON.stringify({ rating, q: String(b.question || "").slice(0, 300), a: String(b.answer || "").slice(0, 300) }));
  return res.status(200).json({ ok: true });
};
