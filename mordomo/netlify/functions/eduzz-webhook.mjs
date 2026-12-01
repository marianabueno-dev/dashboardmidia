/*
 * POST /api/eduzz-webhook — Webhook da Eduzz (Developer Hub), reforço para cancelamentos e pagamentos.
 *
 * Mensagens assinadas: cabeçalho x-signature = HMAC-SHA256(chave secreta, corpo da requisição).
 * A chave fica na variável EDUZZ_WEBHOOK_SECRET no Netlify.
 * Documentação: https://github.com/eduzz/eduzz-webhook-docs
 *
 * Só age quando o evento é claro. O resto fica registrado no log das funções do Netlify.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { firebase } from "../../server/admin.mjs";
import { applySubscription, normEmail, recordPayment } from "../../server/billing.mjs";

const env = (k) => globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "";
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const ON_CONTRACT = new Set(["uptodate", "trial", "active"]);
const OFF_CONTRACT = new Set(["canceled", "cancelled", "suspended", "late", "overdue", "defaulted", "finished", "expired"]);

function validSignature(raw, header, secret) {
  if (!header || !secret) return false;
  const mac = createHmac("sha256", secret).update(raw);
  const digest = mac.digest();
  const given = String(header).trim().replace(/^sha256=/i, "");
  for (const enc of ["hex", "base64"]) {
    const expected = Buffer.from(digest.toString(enc));
    const got = Buffer.from(given);
    if (expected.length === got.length && timingSafeEqual(expected, got)) return true;
  }
  return false;
}

export default async (req) => {
  if (req.method !== "POST") return json({ ok: true, service: "Mordomo webhook Eduzz" });
  const raw = await req.text();
  let msg = {};
  try { msg = JSON.parse(raw); } catch { return json({ error: "JSON inválido" }, 400); }
  const event = String(msg.event || "").toLowerCase();

  // "Verificar URL" e o ping de ativação só precisam de uma resposta 200.
  if (!event || event.includes("ping")) return json({ ok: true });

  const secret = env("EDUZZ_WEBHOOK_SECRET");
  if (!secret) { console.error("EDUZZ_WEBHOOK_SECRET não configurada"); return json({ error: "não configurado" }, 503); }
  if (!validSignature(raw, req.headers.get("x-signature"), secret)) { console.warn("eduzz-webhook: assinatura inválida", event); return json({ error: "assinatura inválida" }, 401); }

  const d = msg.data || {};
  const email = normEmail(d.customer?.email || d.buyer?.email || d.client?.email);
  const name = event.split(".").pop();
  let active = null;
  if (name === "invoice_paid") active = true;
  else if (name === "invoice_refunded" || name === "invoice_waiting_refund") active = false;
  else if (name === "contract_created" || name === "contract_updated") {
    const st = String(d.contract?.status || "").toLowerCase();
    if (ON_CONTRACT.has(st)) active = true;
    else if (OFF_CONTRACT.has(st)) active = false;
  }
  if (active === null || !email) {
    console.log("eduzz-webhook: evento registrado sem ação", { event, status: d.contract?.status, temEmail: !!email });
    return json({ ok: true, action: "nenhuma" });
  }

  let fb;
  try { fb = firebase(); } catch (e) { return json({ error: e.message }, 500); }
  if (!fb) return json({ error: "Firebase não configurado" }, 503);
  try {
    const r = await applySubscription(fb, email, active, { source: "eduzz-webhook", event: name, contract: String(d.contract?.id || ""), contractStatus: d.contract?.status || null });
    if (name === "invoice_paid") {
      const inv = d.invoice?.id || d.id || msg.id;
      const val = d.paid?.value ?? d.price?.value ?? d.invoice?.price?.value ?? d.products?.[0]?.price?.value;
      await recordPayment(fb.db, { invoice: `fat-${inv}`, value: val, email, source: "eduzz-webhook" });
    }
    console.log("eduzz-webhook", { event: name, active, ...r });
    return json({ ok: true, ...r });
  } catch (e) {
    console.error("eduzz-webhook: erro", e);
    return json({ error: "erro" }, 500);
  }
};

export const config = { path: "/api/eduzz-webhook", rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] } };
