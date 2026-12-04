/* Acesso ao Firebase (Admin SDK) a partir das Netlify Functions do Mordomo. */
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import BUNDLED_WEB_CONFIG from "./web-config.mjs";

const env = (k) => (globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "");
/** Banco Firestore usado pelo app (o console permite criar com outro nome além de "(default)"). */
export const DATABASE_ID = env("FIRESTORE_DATABASE_ID") || BUNDLED_WEB_CONFIG.databaseId || "(default)";

let cached = null;
/** Retorna {app, auth, db, messaging, projectId, token()} ou null se a chave do Firebase ainda não foi configurada. */
export function firebase() {
  if (cached) return cached;
  const raw = env("FIREBASE_SERVICE_ACCOUNT");
  if (!raw) return null;
  let sa;
  try { sa = JSON.parse(raw); } catch { throw new Error("FIREBASE_SERVICE_ACCOUNT não é um JSON válido"); }
  const app = getApps()[0] || initializeApp({ credential: cert(sa), projectId: sa.project_id });
  const credential = app.options.credential;
  cached = {
    app,
    projectId: sa.project_id,
    clientEmail: sa.client_email,
    auth: getAuth(app),
    databaseId: DATABASE_ID,
    db: getFirestore(app, DATABASE_ID),
    messaging: getMessaging(app),
    async token() { return (await credential.getAccessToken()).access_token; },
  };
  return cached;
}

/** Chamada autenticada às APIs REST do Google com a conta de serviço. */
export async function gapi(fb, method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${await fb.token()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 300) }; }
  return { status: res.status, ok: res.ok, data };
}

/** Configuração Web do Firebase (apiKey, appId…): variável FIREBASE_WEB_CONFIG, ou a do arquivo web-config.mjs, ou buscada/criada pela API. */
let webConfigCache = null;
export async function webConfig(fb, { create = false } = {}) {
  const fromEnv = env("FIREBASE_WEB_CONFIG");
  if (fromEnv) { try { return { config: JSON.parse(fromEnv), source: "env" }; } catch {} }
  if (BUNDLED_WEB_CONFIG?.apiKey) return { config: BUNDLED_WEB_CONFIG, source: "arquivo" };
  if (webConfigCache) return { config: webConfigCache, source: "api" };
  if (!fb) return { config: null, source: "none", error: "sem chave do Firebase" };
  const base = `https://firebase.googleapis.com/v1beta1/projects/${fb.projectId}`;
  const list = await gapi(fb, "GET", `${base}/webApps`);
  if (!list.ok) return { config: null, source: "api", error: `listar apps: ${list.status} ${list.data?.error?.message || ""}` };
  let apps = (list.data?.apps || []).filter((a) => a.state !== "DELETED");
  if (!apps.length && create) {
    const op = await gapi(fb, "POST", `${base}/webApps`, { displayName: "Mordomo" });
    if (!op.ok) return { config: null, source: "api", error: `criar app: ${op.status} ${op.data?.error?.message || ""}` };
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const again = await gapi(fb, "GET", `${base}/webApps`);
      apps = (again.data?.apps || []).filter((a) => a.state !== "DELETED");
      if (apps.length) break;
    }
  }
  if (!apps.length) return { config: null, source: "api", error: "nenhum app da Web no projeto" };
  const app = apps.find((a) => /mordomo/i.test(a.displayName || "")) || apps[0];
  const cfg = await gapi(fb, "GET", `https://firebase.googleapis.com/v1beta1/${app.name}/config`);
  if (!cfg.ok) return { config: null, source: "api", error: `ler config: ${cfg.status} ${cfg.data?.error?.message || ""}` };
  const { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId } = cfg.data;
  webConfigCache = { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId };
  return { config: webConfigCache, source: "api" };
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });

/** Confere o login Google e se o e-mail está em ADMIN_EMAILS. Retorna {user} ou {res} com o erro pronto. */
export async function requireAdmin(fb, req) {
  let user;
  try { user = await fb.auth.verifyIdToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""), true); }
  catch { return { res: json({ error: "Faça login." }, 401) }; }
  const admins = env("ADMIN_EMAILS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!user.email_verified || !admins.includes(String(user.email || "").toLowerCase())) {
    // Conta Google válida tentando abrir o painel: fica registrado (e-mail mascarado) para o alerta do painel.
    await securityLog(fb, "painel: acesso negado", { email: maskEmail(user.email), path: new URL(req.url).pathname });
    return { res: json({ error: "Acesso só para a administração do Mordomo." }, 403) };
  }
  return { user };
}

/** "ma•••••@gmail.com" — para logs e painel, nunca o e-mail inteiro. */
export const maskEmail = (e) => {
  const [u, d] = String(e || "").split("@");
  if (!d) return "—";
  return `${u.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(6, u.length - 2)))}@${d}`;
};

/** Registro de eventos de segurança (só o servidor lê). Apagado depois de 180 dias pela manutenção. */
export async function securityLog(fb, kind, info = {}) {
  console.warn("segurança:", kind);
  await fb?.db.collection("security_log").add({ at: Date.now(), kind, ...info }).catch(() => {});
}
