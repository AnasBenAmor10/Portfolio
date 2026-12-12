// Vercel serverless function: turns a short voice recording (WAV, base64) into text with Gemini.
// Uses the same GEMINI_API_KEYS as api/chat.js. The audio is not stored.
const MODELS = ["gemini-transcribe-1", "gemini-3.5-transcribe", "gemini-3.1-flash-lite"];
const MAX_AUDIO_CHARS = 3 * 1024 * 1024; // about 70 s of 16 kHz mono WAV, under Vercel's 4.5 MB body limit
const MINUTE_LIMIT = 6;
const DAY_LIMIT = 40;

const hits = new Map();
let rotation = Math.floor(Math.random() * 1000);

function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 24 * 3600 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.filter((t) => now - t < 60 * 1000).length > MINUTE_LIMIT || recent.length > DAY_LIMIT;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const origin = req.headers.origin;
  if (origin) {
    let host = "";
    try { host = new URL(origin).hostname; } catch { /* ignore */ }
    const allowed = host === "localhost" || host === req.headers.host?.split(":")[0] || (host.endsWith(".vercel.app") && host.includes("anasbenamor"));
    if (!allowed) return res.status(403).json({ error: "Forbidden" });
  }
  const fwd = req.headers["x-forwarded-for"];
  const ip = String(fwd || "").split(",")[0].trim() || req.socket?.remoteAddress || "unknown";
  if (limited(ip)) return res.status(429).json({ error: "Too many recordings, please type your question." });

  const keys = (process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
  if (!keys.length) return res.status(500).json({ error: "Chatbot is not configured yet." });

  const audio = req.body?.audio;
  if (typeof audio !== "string" || !audio || audio.length > MAX_AUDIO_CHARS) return res.status(400).json({ error: "Recording is empty or too long." });

  const contents = [{ role: "user", parts: [
    { inlineData: { mimeType: "audio/wav", data: audio } },
    { text: "Transcribe this audio word for word in the language that is spoken. Do not translate, answer or comment. If there is no speech, return nothing." },
  ] }];
  const start = rotation++;
  for (const model of MODELS) {
    for (let i = 0; i < Math.min(keys.length, 2); i++) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": keys[(start + i) % keys.length] },
          body: JSON.stringify({ contents }),
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) { console.warn(`transcribe ${r.status} model=${model}: ${(await r.text()).slice(0, 200)}`); continue; }
        const data = await r.json();
        const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
        return res.status(200).json({ text, model });
      } catch (err) {
        console.warn(`transcribe ${err.name} model=${model}`);
      }
    }
  }
  return res.status(503).json({ error: "Could not transcribe right now, please type your question." });
};
