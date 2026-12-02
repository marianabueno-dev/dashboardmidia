/*
 * POST /api/eduzz-webhook — Webhook da Eduzz (Developer Hub), reforço para cancelamentos e pagamentos.
 *
 * Mensagens assinadas: cabeçalho x-signature = HMAC-SHA256(chave secreta, corpo da requisição).
 * A chave fica na variável EDUZZ_WEBHOOK_SECRET no Netlify.
 * Documentação: https://github.com/eduzz/eduzz-webhook-docs
 *
 * Só age quando o evento é claro, a assinatura confere e o e-mail já é conhecido. O resto responde 200
 * sem mudar nada e fica registrado em eduzz_log (a Eduzz só ativa o webhook se a URL responder 200).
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

// Registra o que chegou (só o servidor lê eduzz_log). Nunca guarda o corpo inteiro.
async function logEvent(fb, entry) {
  if (!fb) return;
  await fb.db.collection("eduzz_log").add({ at: Date.now(), source: "webhook", ...entry }).catch(() => {});
}

// Só age em e-mails que já conhecemos: uma assinatura vinda da entrega customizada ou uma conta
// Google no app. Os eventos de teste da ativação na Eduzz vêm com dados fictícios e ficam só no log.
async function knownEmail(fb, email) {
  if ((await fb.db.collection("subscriptions").doc(email).get()).exists) return true;
  try { await fb.auth.getUserByEmail(email); return true; } catch { return false; }
}

export default async (req) => {
  if (req.method !== "POST") return json({ ok: true, service: "Mordomo webhook Eduzz" });
  const raw = await req.text();
  let msg = {};
  try { msg = JSON.parse(raw); } catch { return json({ ok: true, action: "nenhuma" }); }
  const event = String(msg.event || "").toLowerCase();

  // "Verificar URL" e o ping de ativação só precisam de uma resposta 200.
  if (!event || event.includes("ping")) return json({ ok: true });

  let fb = null;
  try { fb = firebase(); } catch (e) { console.error("eduzz-webhook: firebase", e.message); }

  // Sem a chave certa, responde 200 (a Eduzz exige isso para ativar), mas NÃO muda nenhum plano.
  const secret = env("EDUZZ_WEBHOOK_SECRET");
  const signed = !!secret && validSignature(raw, req.headers.get("x-signature"), secret);
  if (!signed) {
    const reason = secret ? "assinatura inválida" : "EDUZZ_WEBHOOK_SECRET não configurada";
    console.warn("eduzz-webhook: ignorado", reason, event);
    await logEvent(fb, { ignored: true, reason, event });
    return json({ ok: true, action: "nenhuma" });
  }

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
  if (active === null || !email || !fb) {
    console.log("eduzz-webhook: evento registrado sem ação", { event, status: d.contract?.status, temEmail: !!email });
    await logEvent(fb, { ignored: true, reason: "evento sem ação", event, contractStatus: d.contract?.status || null });
    return json({ ok: true, action: "nenhuma" });
  }

  try {
    if (!(await knownEmail(fb, email))) {
      console.log("eduzz-webhook: e-mail desconhecido, sem ação", event);
      await logEvent(fb, { ignored: true, reason: "e-mail desconhecido (teste?)", event });
      return json({ ok: true, action: "nenhuma" });
    }
    const r = await applySubscription(fb, email, active, { source: "eduzz-webhook", event: name, contract: String(d.contract?.id || ""), contractStatus: d.contract?.status || null });
    if (name === "invoice_paid") {
      const inv = d.invoice?.id || d.id || msg.id;
      const val = d.paid?.value ?? d.price?.value ?? d.invoice?.price?.value ?? d.products?.[0]?.price?.value;
      if (inv) await recordPayment(fb.db, { invoice: `fat-${inv}`, value: val, email, source: "eduzz-webhook" });
    }
    await logEvent(fb, { ignored: false, event, active });
    console.log("eduzz-webhook", { event: name, active, ...r });
    return json({ ok: true, ...r });
  } catch (e) {
    // Erro nosso: 500 para a Eduzz tentar de novo mais tarde.
    console.error("eduzz-webhook: erro", e);
    return json({ error: "erro" }, 500);
  }
};

export const config = { path: "/api/eduzz-webhook", rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] } };
