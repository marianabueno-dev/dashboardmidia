/*
 * GET /api/setup — confere e arruma a configuração do Firebase do Mordomo:
 *   banco Firestore, regras de segurança, app da Web, login com Google e domínio autorizado.
 * Cada passo é idempotente: rodar de novo não estraga nada.
 */
import { firebase, gapi, webConfig, json, requireAdmin } from "../../server/admin.mjs";
import RULES from "../../server/rules.mjs";

export default async (req) => {
  const out = { steps: {} };
  const step = (k, ok, detail) => { out.steps[k] = { ok, detail }; };
  let fb;
  try { fb = firebase(); } catch (e) { step("chave", false, e.message); return json(out); }
  if (!fb) { step("chave", false, "Falta a variável FIREBASE_SERVICE_ACCOUNT no Netlify."); return json(out); }
  const auth = await requireAdmin(fb, req);
  if (auth.res) return auth.res;
  out.projeto = fb.projectId;
  step("chave", true, fb.clientEmail);

  // App da Web (apiKey etc.)
  try {
    const w = await webConfig(fb, { create: true });
    step("appWeb", !!w.config, w.config ? `ok (${w.source})` : w.error);
  } catch (e) { step("appWeb", false, e.message); }

  // Banco Firestore (lido com a chave do servidor, que ignora as regras)
  let dbOk = false;
  try {
    await fb.db.doc("casa/_ping").get();
    dbOk = true;
    step("banco", true, `banco "${fb.databaseId}" encontrado`);
  } catch (e) {
    step("banco", false, /NOT_FOUND|does not exist/i.test(e.message)
      ? `O banco "${fb.databaseId}" não existe. Crie em Firestore Database › Criar banco de dados (ID: ${fb.databaseId}, modo produção).`
      : e.message);
  }

  // Regras de segurança, publicadas no banco do app
  if (dbOk) {
    try {
      const api = `https://firebaserules.googleapis.com/v1/projects/${fb.projectId}`;
      const releaseName = `projects/${fb.projectId}/releases/cloud.firestore${fb.databaseId === "(default)" ? "" : "/" + fb.databaseId}`;
      const cur = await gapi(fb, "GET", `https://firebaserules.googleapis.com/v1/${releaseName}`);
      let same = false;
      if (cur.ok && cur.data?.rulesetName) {
        const rs = await gapi(fb, "GET", `https://firebaserules.googleapis.com/v1/${cur.data.rulesetName}`);
        same = rs.ok && rs.data?.source?.files?.[0]?.content?.trim() === RULES.trim();
      }
      if (same) step("regras", true, "já publicadas");
      else {
        const made = await gapi(fb, "POST", `${api}/rulesets`, { source: { files: [{ name: "firestore.rules", content: RULES }] } });
        if (!made.ok) throw new Error(`criar regras: ${made.status} ${made.data?.error?.message || ""}`);
        const rel = cur.ok
          ? await gapi(fb, "PATCH", `https://firebaserules.googleapis.com/v1/${releaseName}`, { release: { name: releaseName, rulesetName: made.data.name } })
          : await gapi(fb, "POST", `${api}/releases`, { name: releaseName, rulesetName: made.data.name });
        if (!rel.ok) throw new Error(`publicar regras: ${rel.status} ${rel.data?.error?.message || ""}`);
        step("regras", true, "publicadas");
      }
    } catch (e) { step("regras", false, e.message); }
  } else step("regras", false, "precisa do banco primeiro");

  // Login com Google + domínio autorizado
  const authBase = `https://identitytoolkit.googleapis.com/admin/v2/projects/${fb.projectId}`;
  const google = await gapi(fb, "GET", `${authBase}/defaultSupportedIdpConfigs/google.com`);
  step("loginGoogle", google.ok && google.data?.enabled === true,
    google.ok && google.data?.enabled ? "ativado" : "No console: Authentication › Vamos começar › Google › Ativar › Salvar.");
  const host = new URL(req.url).hostname;
  const conf = await gapi(fb, "GET", `${authBase}/config`);
  if (conf.ok) {
    const domains = conf.data.authorizedDomains || [];
    if (domains.includes(host)) step("dominio", true, `${host} já autorizado`);
    else {
      const upd = await gapi(fb, "PATCH", `${authBase}/config?updateMask=authorizedDomains`, { authorizedDomains: [...domains, host] });
      step("dominio", upd.ok, upd.ok ? `${host} autorizado` : `${upd.status} ${upd.data?.error?.message || ""}`);
    }
  } else step("dominio", false, `${conf.status} ${conf.data?.error?.message || ""}`);

  // Eduzz: só diz se as variáveis existem, nunca o valor.
  const has = (k) => !!(globalThis.Netlify?.env?.get(k) ?? process.env[k]);
  step("eduzzChaveDeOrigem", has("EDUZZ_ORIGIN_SECRET"), has("EDUZZ_ORIGIN_SECRET") ? "configurada" : "Falta EDUZZ_ORIGIN_SECRET no Netlify (chave de origem da Eduzz)");
  step("eduzzCheckout", has("EDUZZ_CHECKOUT_URL"), has("EDUZZ_CHECKOUT_URL") ? "configurado" : "Falta EDUZZ_CHECKOUT_URL no Netlify");
  out.eduzzWebhook = has("EDUZZ_WEBHOOK_SECRET") ? "configurado" : "opcional, não configurado";

  out.tudoPronto = Object.values(out.steps).every((s) => s.ok);
  return json(out);
};

export const config = {
  path: "/api/setup",
  method: "GET",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
