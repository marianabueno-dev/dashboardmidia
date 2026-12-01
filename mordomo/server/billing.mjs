/*
 * Assinaturas do plano completo (vendidas pela Eduzz).
 *
 * A assinatura fica guardada por e-mail em subscriptions/{email} (só o servidor lê e escreve).
 * O plano vale para a casa de quem comprou: o e-mail da compra precisa ser o mesmo da conta
 * Google usada no Mordomo. Se a pessoa ainda não tem conta ou casa, o plano é aplicado quando
 * ela criar (ou entrar em) uma casa.
 */
import { FieldValue } from "firebase-admin/firestore";

export const normEmail = (e) => String(e || "").trim().toLowerCase();

/** Registra um pagamento aprovado (uma vez por fatura) para o painel de faturamento. */
export async function recordPayment(db, { invoice, value, email, source }) {
  const id = String(invoice || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60);
  if (!id) return;
  const v = Number(String(value ?? "").replace(",", "."));
  await db.collection("payments").doc(id).create({
    at: Date.now(), value: Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 19.9, email: normEmail(email), source,
  }).catch(() => {}); // já registrado
}

/** Guarda o estado da assinatura e aplica (ou retira) o plano da casa da pessoa. */
export async function applySubscription(fb, email, active, info = {}) {
  const { db, auth } = fb;
  email = normEmail(email);
  if (!email || !email.includes("@") || email.includes("/")) return { applied: false, reason: "e-mail inválido" };
  await db.collection("subscriptions").doc(email).set(
    { email, active, ...info, updatedAt: Date.now(), history: FieldValue.arrayUnion({ at: Date.now(), active, source: info.source || "" }) },
    { merge: true },
  );
  let uid;
  try { uid = (await auth.getUserByEmail(email)).uid; } catch { return { applied: false, reason: "ainda não tem conta no app" }; }
  const user = await db.collection("users").doc(uid).get();
  const casaId = user.exists ? user.data().casaId : null;
  if (!casaId) return { applied: false, reason: "ainda não tem casa" };
  return setHousePlan(db, casaId, email, uid, active);
}

/** Liga ou desliga o plano de uma casa. Só desliga se a casa foi paga por essa mesma pessoa. */
export async function setHousePlan(db, casaId, email, uid, active) {
  const ref = db.collection("casas").doc(casaId);
  const snap = await ref.get();
  if (!snap.exists) return { applied: false, reason: "casa não encontrada" };
  const c = snap.data();
  if (active) {
    // Guarda só o uid de quem paga (os moradores leem a casa; o e-mail fica só em subscriptions).
    await ref.update({ plan: "completo", paidBy: { uid, since: Date.now(), source: "eduzz" } });
    return { applied: true, casaId, plan: "completo" };
  }
  if (c.paidBy && c.paidBy.uid === uid) {
    await ref.update({ plan: "gratis", paidBy: FieldValue.delete() });
    return { applied: true, casaId, plan: "gratis" };
  }
  return { applied: false, reason: "essa casa não foi paga por essa pessoa" };
}

/** Na criação de casa (ou ao entrar numa), aplica uma assinatura já paga com o e-mail da pessoa. */
export async function applyPendingSubscription(db, casaId, email, uid) {
  email = normEmail(email);
  if (!email) return false;
  const sub = await db.collection("subscriptions").doc(email).get();
  if (!sub.exists || !sub.data().active) return false;
  const r = await setHousePlan(db, casaId, email, uid, true);
  return r.applied;
}

/** Quando quem paga sai da casa, a casa volta para o plano grátis (a assinatura segue a pessoa). */
export async function releaseHouseOnLeave(db, casaId, uid) {
  const ref = db.collection("casas").doc(casaId);
  const snap = await ref.get();
  if (snap.exists && snap.data().paidBy && snap.data().paidBy.uid === uid) {
    await ref.update({ plan: "gratis", paidBy: FieldValue.delete() });
  }
}
