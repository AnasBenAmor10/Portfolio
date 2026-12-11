// Local test server: serves the site and /api/chat, reading keys from .env
// Run: node dev-server.js   then open http://localhost:3000
const fs = require("fs");
const path = require("path");
const http = require("http");

try {
  for (const line of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith("#")) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch { console.warn("No .env found"); }

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".pdf": "application/pdf" };

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  const apiMatch = url.match(/^\/api\/([a-z]+)$/);
  if (apiMatch && fs.existsSync(path.join(__dirname, "api", `${apiMatch[1]}.js`))) {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
      require(`./api/${apiMatch[1]}.js`)(req, res);
    });
    return;
  }
  const file = path.join(__dirname, url === "/" ? "index.html" : url);
  if (!file.startsWith(__dirname) || /[\\/](\.env|api|knowledge)[\\/]?/.test(url) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.statusCode = 404; return res.end("Not found");
  }
  res.setHeader("Content-Type", types[path.extname(file).toLowerCase()] || "application/octet-stream");
  fs.createReadStream(file).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log("http://localhost:" + (process.env.PORT || 3000) + "  (keys loaded: " + (process.env.GEMINI_API_KEYS || "").split(",").filter(Boolean).length + ")"));
