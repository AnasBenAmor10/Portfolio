// Sends a recruiter message to Anas by email through Resend (https://resend.com).
// Vercel env vars: RESEND_API_KEY, CONTACT_TO (where to receive it), CONTACT_FROM (optional, default onboarding@resend.dev)
// If not configured it answers 501 and the site falls back to a mailto: link.
const hits = new Map();
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const b = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body || {};
  if (b.website) return res.status(200).json({ ok: true }); // honeypot
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "x").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600 * 1000);
  recent.push(now); hits.set(ip, recent);
  if (recent.length > 5) return res.status(429).json({ error: "Too many messages, please try later." });

  const name = String(b.name || "").trim().slice(0, 100);
  const email = String(b.email || "").trim().slice(0, 150);
  const company = String(b.company || "").trim().slice(0, 100);
  const message = String(b.message || "").trim().slice(0, 2000);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 5) return res.status(400).json({ error: "Please fill name, a valid email and a message." });

  const key = process.env.RESEND_API_KEY, to = process.env.CONTACT_TO;
  if (!key || !to) return res.status(501).json({ error: "Contact form not configured." });
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM || "Portfolio <onboarding@resend.dev>",
        to: [to], reply_to: email,
        subject: `Portfolio message from ${name}${company ? ` (${company})` : ""}`,
        html: `<p><b>${esc(name)}</b>${company ? ` - ${esc(company)}` : ""}<br>${esc(email)}</p><p>${esc(message).replace(/\n/g, "<br>")}</p>`,
      }),
    });
    if (!r.ok) { console.warn("resend", r.status); return res.status(502).json({ error: "Could not send the message." }); }
    return res.status(200).json({ ok: true });
  } catch { return res.status(502).json({ error: "Could not send the message." }); }
};
