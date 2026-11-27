/* GET /firebase-config.js — entrega ao app (e ao service worker) a configuração Web do Firebase. */
import { firebase, webConfig } from "../../server/admin.mjs";

export default async () => {
  let cfg = null;
  let fb = null;
  try { fb = firebase(); } catch (e) { console.warn("config", e.message); }
  try { cfg = (await webConfig(fb)).config; } catch (e) { console.warn("config", e.message); }
  const js = `self.FIREBASE_CONFIG = ${JSON.stringify(cfg || {}).replace(/</g, "\\u003c")};\nself.FIREBASE_VAPID_KEY = ${JSON.stringify(globalThis.Netlify?.env?.get("FIREBASE_VAPID_KEY") || "")};\n`;
  return new Response(js, {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": cfg ? "public, max-age=300" : "no-store",
    },
  });
};

export const config = { path: "/firebase-config.js" };
