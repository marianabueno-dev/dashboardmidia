/* GET /firebase-config.js — entrega ao app (e ao service worker) a configuração Web do Firebase. */
import BUNDLED from "../../server/web-config.mjs";

const env = (k) => globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "";

export default async () => {
  let cfg = BUNDLED;
  const fromEnv = env("FIREBASE_WEB_CONFIG");
  if (fromEnv) { try { cfg = JSON.parse(fromEnv); } catch {} }
  const js = `self.FIREBASE_CONFIG = ${JSON.stringify(cfg || {}).replace(/</g, "\\u003c")};\nself.FIREBASE_VAPID_KEY = ${JSON.stringify(env("FIREBASE_VAPID_KEY"))};\nself.MORDOMO_CHECKOUT_URL = ${JSON.stringify(/^https:\/\//.test(env("EDUZZ_CHECKOUT_URL")) ? env("EDUZZ_CHECKOUT_URL") : "").replace(/</g, "\\u003c")};\nself.MORDOMO_NOTICE = ${JSON.stringify(env("MORDOMO_AVISO").slice(0, 600)).replace(/</g, "\\u003c")};\n`;
  return new Response(js, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=60" } });
};

export const config = { path: "/firebase-config.js" };
