/*
 * POST /api/track  {e}  — contador anônimo de eventos da landing e do app (sem dados pessoais).
 * Soma 1 no campo do evento em metrics/d-AAAA-MM-DD (dia de São Paulo).
 */
import { FieldValue } from "firebase-admin/firestore";
import { firebase } from "../../server/admin.mjs";

const EVENTS = new Set(["lp_view", "lp_cta_start", "lp_cta_subscribe", "app_view"]);
export const dayKey = (ts = Date.now()) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export default async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 204 });
  let e = "";
  try { e = String((JSON.parse(await req.text()) || {}).e || ""); } catch {}
  if (!EVENTS.has(e)) return new Response(null, { status: 204 });
  try {
    const fb = firebase();
    if (fb) await fb.db.collection("metrics").doc(`d-${dayKey()}`).set({ [e]: FieldValue.increment(1), day: dayKey() }, { merge: true });
  } catch (err) { console.warn("track", err.message); }
  return new Response(null, { status: 204 });
};

export const config = { path: "/api/track", method: ["POST"], rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] } };
