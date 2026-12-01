/*
 * POST /api/eduzz — "Entrega customizada" da Eduzz.
 *
 * A Eduzz chama este endereço quando a venda é aprovada (type = "create") e quando a pessoa
 * perde o acesso (type = "remove": reembolso, atraso da assinatura etc.).
 * Origem conferida pelo campo edz_cli_origin_secret, que precisa ser igual à variável
 * EDUZZ_ORIGIN_SECRET no Netlify (a "chave de origem" das chaves de API da Eduzz).
 * Documentação: https://github.com/eduzz/custom-delivery
 */
import { timingSafeEqual } from "node:crypto";
import { firebase } from "../../server/admin.mjs";
import { applySubscription, normEmail, recordPayment } from "../../server/billing.mjs";

const env = (k) => globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "";
const text = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

// Fatura: 3 = paga. Contrato: 1 = em dia, 10 = trial. Contrato: 3 suspenso, 4 cancelado, 7 atrasado, 9 finalizado, 11 inadimplente.
const CONTRACT_OFF = new Set([3, 4, 7, 9, 11]);
const INVOICE_OFF = new Set([4, 6, 7]);

function sameSecret(a, b) {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}

async function readFields(req) {
  const type = req.headers.get("content-type") || "";
  const raw = await req.text();
  if (type.includes("application/json") || raw.trim().startsWith("{")) {
    try { return JSON.parse(raw); } catch { return {}; }
  }
  if (type.includes("multipart/form-data")) {
    try { return Object.fromEntries(await new Request("http://x", { method: "POST", headers: { "content-type": type }, body: raw }).formData()); } catch { return {}; }
  }
  return Object.fromEntries(new URLSearchParams(raw));
}

export default async (req) => {
  // A Eduzz (ou quem cadastra) pode abrir o endereço só para testar: responde que está no ar.
  if (req.method !== "POST") return text("Mordomo: entrega customizada da Eduzz no ar.");

  const f = await readFields(req);
  let fb;
  try { fb = firebase(); } catch (e) { return text(e.message, 500); }
  if (!fb) return text("Firebase não configurado", 503);

  // Sem a chave de origem certa (ex.: o envio de teste do "Validar URL" da Eduzz), responde 200
  // para a validação passar, mas NÃO muda nenhum plano. Fica registrado em eduzz_log para conferência.
  const secret = env("EDUZZ_ORIGIN_SECRET");
  if (!secret || !sameSecret(f.edz_cli_origin_secret, secret)) {
    const reason = secret ? "chave de origem diferente" : "EDUZZ_ORIGIN_SECRET não configurada";
    console.warn("eduzz: ignorado", reason);
    await fb.db.collection("eduzz_log").add({
      at: Date.now(), ignored: true, reason,
      type: String(f.type || ""), invoice: String(f.edz_fat_cod || ""), email: normEmail(f.edz_cli_email),
      invoiceStatus: String(f.edz_fat_status || ""), contractStatus: String(f.edz_con_status_cod || ""),
    }).catch(() => {});
    return text("recebido");
  }

  const email = normEmail(f.edz_cli_email);
  const kind = String(f.type || "create").toLowerCase();
  const fat = Number(f.edz_fat_status), con = Number(f.edz_con_status_cod);
  let active;
  if (kind === "remove") active = false;
  else if (CONTRACT_OFF.has(con) || INVOICE_OFF.has(fat)) active = false;
  else if (fat === 3 || con === 1 || con === 10 || !f.edz_fat_status) active = true;
  else {
    console.log("eduzz: nada a fazer", { kind, fat, con });
    return text("ok");
  }

  const info = {
    source: "eduzz-entrega",
    invoice: String(f.edz_fat_cod || ""),
    contract: String(f.edz_con_cod || ""),
    contractStatus: Number.isFinite(con) ? con : null,
    invoiceStatus: Number.isFinite(fat) ? fat : null,
    product: String(f.edz_cnt_cod || ""),
    productName: String(f.edz_cnt_titulo || "").slice(0, 120),
  };
  try {
    const r = await applySubscription(fb, email, active, info);
    if (active && fat === 3) await recordPayment(fb.db, { invoice: `fat-${f.edz_fat_cod}`, value: f.edz_valorpago, email, source: "eduzz-entrega" });
    console.log("eduzz", { kind, active, ...r });
    return text("ok");
  } catch (e) {
    console.error("eduzz: erro", e);
    return text("erro", 500); // a Eduzz tenta de novo
  }
};

export const config = { path: "/api/eduzz", rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] } };
