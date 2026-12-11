/*
 * Envio de notificações (Firebase Cloud Messaging), usado pela /api/notify e pelo resumo do fim de semana.
 */
import { FieldValue } from "firebase-admin/firestore";

export const DEFAULT_PREFS = { avisos: true, compras: true, agenda: true, lista: false, tarefas: false, fimdesemana: true };
const ORIGIN_RE = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i;

/** Aparelhos dos moradores atuais da casa que querem receber `pref`, menos `skipUid`. */
export async function pushTargets(casaRef, memberUids, pref, fallbackOrigin, skipUid = null) {
  const targets = [];
  (await casaRef.collection("tokens").get()).forEach((t) => {
    if (t.id === skipUid || !memberUids.includes(t.id)) return;
    const v = t.data() || {};
    if (!{ ...DEFAULT_PREFS, ...(v.prefs || {}) }[pref]) return;
    const origin = typeof v.origin === "string" && ORIGIN_RE.test(v.origin) ? v.origin : fallbackOrigin;
    for (const token of Array.isArray(v.tokens) ? v.tokens : []) if (typeof token === "string" && token) targets.push({ ref: t.ref, token, origin });
  });
  return targets;
}

/** Manda a mesma notificação para todos os aparelhos e tira da lista os que não existem mais. */
export async function sendPush(fb, targets, { title, body, kind, hash }) {
  if (!targets.length) return { sent: 0, failed: 0 };
  const res = await fb.messaging.sendEach(targets.map((t) => ({
    token: t.token,
    notification: { title, body },
    data: { kind, hash },
    webpush: {
      notification: { icon: `${t.origin}/icons/icon-192.png`, badge: `${t.origin}/icons/badge-96.png`, tag: kind, renotify: true },
      fcmOptions: { link: `${t.origin}/#${hash}` },
    },
  })));
  const dead = new Map();
  res.responses.forEach((r, i) => {
    if (r.success) return;
    const code = r.error?.code;
    if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
      const t = targets[i];
      const e = dead.get(t.ref.path) || { ref: t.ref, tokens: [] };
      e.tokens.push(t.token); dead.set(t.ref.path, e);
    } else console.warn("Falha ao enviar", code, r.error?.message);
  });
  for (const { ref, tokens } of dead.values()) await ref.update({ tokens: FieldValue.arrayRemove(...tokens) }).catch(() => {});
  return { sent: res.successCount, failed: res.failureCount };
}
