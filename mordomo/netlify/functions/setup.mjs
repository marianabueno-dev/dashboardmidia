/*
 * GET /api/setup — confere e arruma a configuração do Firebase do Mordomo:
 *   banco Firestore, regras de segurança, app da Web, login com Google e domínio autorizado.
 * Cada passo é idempotente: rodar de novo não estraga nada.
 */
import { getSecurityRules } from "firebase-admin/security-rules";
import { firebase, gapi, webConfig, json } from "../../server/admin.mjs";
import RULES from "../../server/rules.mjs";

const LOCATION = "southamerica-east1";

export default async (req) => {
  const out = { steps: {} };
  const step = (k, ok, detail) => { out.steps[k] = { ok, detail }; };
  let fb;
  try { fb = firebase(); } catch (e) { step("chave", false, e.message); return json(out); }
  if (!fb) { step("chave", false, "Falta a variável FIREBASE_SERVICE_ACCOUNT no Netlify."); return json(out); }
  out.projeto = fb.projectId;
  step("chave", true, fb.clientEmail);

  // App da Web (apiKey etc.)
  try {
    const w = await webConfig(fb, { create: true });
    step("appWeb", !!w.config, w.config ? `ok (${w.source})` : w.error);
  } catch (e) { step("appWeb", false, e.message); }

  // Banco Firestore
  const dbUrl = `https://firestore.googleapis.com/v1/projects/${fb.projectId}/databases/(default)`;
  let dbOk = false;
  const got = await gapi(fb, "GET", dbUrl);
  if (got.ok) { dbOk = true; step("banco", true, `já existe (${got.data.locationId})`); }
  else if (got.status === 404) {
    const made = await gapi(fb, "POST", `https://firestore.googleapis.com/v1/projects/${fb.projectId}/databases?databaseId=(default)`, { locationId: LOCATION, type: "FIRESTORE_NATIVE" });
    if (made.ok) {
      for (let i = 0; i < 20 && !dbOk; i++) { await new Promise((r) => setTimeout(r, 2000)); dbOk = (await gapi(fb, "GET", dbUrl)).ok; }
      step("banco", dbOk, dbOk ? `criado em ${LOCATION}` : "criação em andamento; rode de novo em 1 minuto");
    } else step("banco", false, `${made.status} ${made.data?.error?.message || ""}`);
  } else if (/has not been used|is disabled|SERVICE_DISABLED/i.test(JSON.stringify(got.data || ""))) {
    step("banco", false, "Crie o banco no console: Firestore Database › Criar banco de dados › local southamerica-east1 (São Paulo) › modo produção. Depois abra esta página de novo.");
  } else step("banco", false, `${got.status} ${got.data?.error?.message || ""}`);

  // Regras de segurança
  if (dbOk) {
    try {
      const rules = getSecurityRules(fb.app);
      let current = null;
      try { current = await rules.getFirestoreRuleset(); } catch {}
      const same = current && current.source?.[0]?.content?.trim() === RULES.trim();
      if (same) step("regras", true, "já publicadas");
      else { await rules.releaseFirestoreRulesetFromSource(RULES); step("regras", true, "publicadas"); }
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

  out.tudoPronto = Object.values(out.steps).every((s) => s.ok);
  return json(out);
};

export const config = {
  path: "/api/setup",
  method: "GET",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
