// Servidor local de teste: serve public/ e roda as Netlify Functions contra os emuladores do Firebase.
import "./env.mjs";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 5055);
const fns = {};
for (const f of await readdir(join(ROOT, "netlify/functions"))) {
  const m = await import(join(ROOT, "netlify/functions", f));
  if (m.config?.path) fns[m.config.path] = m.default;
}
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json", ".css": "text/css", ".txt": "text/plain" };
createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/firebase-config.js") {
    res.writeHead(200, { "content-type": "application/javascript" });
    return res.end('self.FIREBASE_CONFIG={apiKey:"demo-key-123456",authDomain:"demo-casa.firebaseapp.com",projectId:"demo-casa",appId:"1:1:web:1",messagingSenderId:"1"};self.FIREBASE_VAPID_KEY="";');
  }
  if (fns[url.pathname]) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const headers = new Headers(req.headers); headers.set("x-nf-client-connection-ip", "203.0.113.7");
    const r = await fns[url.pathname](new Request(url, { method: req.method, headers, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }));
    res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
  }
  try {
    const p = url.pathname === "/" ? "/index.html" : url.pathname;
    const body = await readFile(join(ROOT, "public", p));
    res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }); res.end(body);
  } catch { res.writeHead(404); res.end("404"); }
}).listen(PORT, "127.0.0.1", () => console.log(`dev server em http://127.0.0.1:${PORT}`));
