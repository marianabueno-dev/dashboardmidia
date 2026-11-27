/**
 * Mordomo: notificações push.
 *
 * Cada função escuta uma coleção do Firestore e manda uma notificação para os
 * celulares dos moradores (menos para quem fez a ação), respeitando o que cada
 * pessoa escolheu receber na tela "Notificações" do app.
 *
 * IMPORTANTE: REGION precisa ser a mesma região do banco Firestore.
 * O guia (README.md) recomenda criar o banco em São Paulo (southamerica-east1).
 */
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { setGlobalOptions } = require("firebase-functions/v2");
const logger = require("firebase-functions/logger");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

const REGION = process.env.FUNCTIONS_REGION || "southamerica-east1";
setGlobalOptions({ region: REGION, maxInstances: 3, memory: "256MiB" });

initializeApp();
const db = getFirestore();

/** O que cada pessoa recebe quando ainda não mexeu nas preferências. */
const DEFAULT_PREFS = { avisos: true, compras: true, agenda: true, lista: false, tarefas: false };

function projectId() {
  if (process.env.GCLOUD_PROJECT) return process.env.GCLOUD_PROJECT;
  try { return JSON.parse(process.env.FIREBASE_CONFIG || "{}").projectId; } catch { return ""; }
}
const APP_URL = (process.env.APP_URL || `https://${projectId()}.web.app`).replace(/\/$/, "");

const clip = (s, n) => {
  s = String(s || "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
};

async function loadConfig() {
  const snap = await db.doc("casa/config").get();
  const cfg = snap.exists ? snap.data() : {};
  return {
    members: Array.isArray(cfg.members) ? cfg.members : [],
    emails: Array.isArray(cfg.emails) ? cfg.emails.map((e) => String(e).toLowerCase()) : [],
  };
}
function nameOf(cfg, memberId) {
  if (memberId === "casa") return "Casa toda";
  const m = cfg.members.find((x) => x.id === memberId);
  return (m && m.name) || "Alguém";
}

/**
 * Envia para todos os aparelhos cadastrados em tokens/{uid}, exceto os de quem fez a ação.
 * Remove tokens que o FCM diz que não valem mais.
 */
async function notify({ kind, actorUid, title, body, hash, cfg }) {
  const tokensSnap = await db.collection("tokens").get();
  const targets = [];
  tokensSnap.forEach((d) => {
    if (d.id === actorUid) return;
    const v = d.data() || {};
    if (!v.email || !cfg.emails.includes(String(v.email).toLowerCase())) return; // só moradores atuais
    const prefs = { ...DEFAULT_PREFS, ...(v.prefs || {}) };
    if (!prefs[kind]) return;
    // Endereço onde a pessoa usa o app (Netlify, Firebase Hosting…), para o toque na notificação abrir o app certo.
    const origin = typeof v.origin === "string" && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(v.origin) ? v.origin : APP_URL;
    for (const token of Array.isArray(v.tokens) ? v.tokens : []) {
      if (typeof token === "string" && token) targets.push({ ref: d.ref, token, origin });
    }
  });
  if (!targets.length) return;

  const messages = targets.map((t) => ({
    token: t.token,
    notification: { title, body },
    data: { kind, hash },
    webpush: {
      notification: {
        icon: `${t.origin}/icons/icon-192.png`,
        badge: `${t.origin}/icons/badge-96.png`,
        tag: kind,
        renotify: true,
      },
      fcmOptions: { link: `${t.origin}/#${hash}` },
    },
  }));

  const dead = new Map(); // ref.path -> {ref, tokens[]}
  for (let i = 0; i < messages.length; i += 500) {
    const chunk = messages.slice(i, i + 500);
    let res;
    try {
      res = await getMessaging().sendEach(chunk);
    } catch (e) {
      logger.error("FCM recusou o envio", { message: e.message });
      return;
    }
    res.responses.forEach((r, j) => {
      if (r.success) return;
      const code = r.error && r.error.code;
      if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
        const t = targets[i + j];
        const entry = dead.get(t.ref.path) || { ref: t.ref, tokens: [] };
        entry.tokens.push(t.token);
        dead.set(t.ref.path, entry);
      } else {
        logger.warn("Falha ao enviar notificação", { code, message: r.error && r.error.message });
      }
    });
  }
  for (const { ref, tokens } of dead.values()) {
    await ref.update({ tokens: FieldValue.arrayRemove(...tokens) }).catch(() => {});
  }
  logger.info("Notificação enviada", { kind, devices: messages.length, removed: [...dead.values()].reduce((n, e) => n + e.tokens.length, 0) });
}

function formatDate(ymd, time) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const dias = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  return `${dias[d.getUTCDay()]}, ${m[3]}/${m[2]}${/^\d{2}:\d{2}$/.test(time || "") ? ` às ${time}` : ""}`;
}

/* ---------------- gatilhos ---------------- */

// Novo aviso no mural
exports.avisoNovo = onDocumentCreated("notices/{id}", async (event) => {
  const n = event.data && event.data.data();
  if (!n) return;
  const cfg = await loadConfig();
  await notify({
    cfg,
    kind: "avisos",
    actorUid: n.uid,
    title: `${n.pinned ? "📌 Aviso importante" : "📢 Novo aviso"} de ${nameOf(cfg, n.by)}`,
    body: clip(n.text, 180),
    hash: "avisos",
  });
});

// Alguém marcou um item da lista como comprado
exports.itemComprado = onDocumentUpdated("shopping/{id}", async (event) => {
  const before = event.data.before.data() || {};
  const after = event.data.after.data() || {};
  if (before.done || !after.done) return;
  const cfg = await loadConfig();
  await notify({
    cfg,
    kind: "compras",
    actorUid: after.updatedBy,
    title: `🛒 ${nameOf(cfg, after.boughtBy)} comprou`,
    body: clip(`${after.name}${after.qty ? ` (${after.qty})` : ""}`, 120),
    hash: "lista",
  });
});

// Item novo na lista de compras (desligado por padrão)
exports.itemNaLista = onDocumentCreated("shopping/{id}", async (event) => {
  const it = event.data && event.data.data();
  if (!it) return;
  const cfg = await loadConfig();
  await notify({
    cfg,
    kind: "lista",
    actorUid: it.uid,
    title: `📝 ${nameOf(cfg, it.by)} colocou na lista`,
    body: clip(`${it.name}${it.qty ? ` (${it.qty})` : ""}`, 120),
    hash: "lista",
  });
});

// Novo compromisso na agenda
exports.compromissoNovo = onDocumentCreated("events/{id}", async (event) => {
  const e = event.data && event.data.data();
  if (!e) return;
  const cfg = await loadConfig();
  const quando = formatDate(e.date, e.time);
  await notify({
    cfg,
    kind: "agenda",
    actorUid: e.uid,
    title: "📅 Novo compromisso na agenda",
    body: clip(`${e.title}${quando ? ` · ${quando}` : ""} · ${nameOf(cfg, e.who)}`, 160),
    hash: "agenda",
  });
});

// Tarefa da casa concluída (desligado por padrão)
exports.tarefaFeita = onDocumentUpdated("chores/{id}", async (event) => {
  const before = event.data.before.data() || {};
  const after = event.data.after.data() || {};
  if (before.done || !after.done) return;
  const cfg = await loadConfig();
  await notify({
    cfg,
    kind: "tarefas",
    actorUid: after.updatedBy,
    title: `✅ ${nameOf(cfg, after.doneBy)} fez uma tarefa`,
    body: clip(after.title, 120),
    hash: "tarefas",
  });
});
