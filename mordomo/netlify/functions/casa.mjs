/*
 * POST /api/casa  {action, ...}  com  Authorization: Bearer <token do Firebase>
 *
 * Tudo o que mexe em quem pertence a qual casa passa por aqui (o celular não pode fazer isso sozinho):
 *   me            → em que casa estou (e faz a migração da casa antiga, se for o caso)
 *   create        → cria uma casa nova  {houseName, name}
 *   join          → entra numa casa pelo código  {code, name}
 *   leave         → sai da casa
 *   remove        → (admin) tira um morador  {memberId}
 *   admin         → (admin) dá ou tira o papel de admin  {memberId}
 *   regen-code    → (admin) troca o código da casa
 *   rename        → (admin) muda o nome da casa  {houseName}
 *   export        → baixa os dados da pessoa (direito de acesso e portabilidade, LGPD art. 18)
 *   delete-account→ sai da casa e apaga a conta
 */
import { randomInt } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
const dayKey = (ts = Date.now()) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
import { firebase, json } from "../../server/admin.mjs";
import { applyPendingSubscription, releaseHouseOnLeave } from "../../server/billing.mjs";

export const MAX_MEMBERS = 5;
export const TRIAL_DAYS = 7;
const PALETTE = ["#8C6BE6", "#D9568F", "#3A8FCB", "#DD8231", "#2B9C70", "#C2405A", "#5B6BDB", "#8E7048"];
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0/O, 1/I/L
const DATA_COLS = ["events", "shopping", "chores", "notices", "tokens", "notified"];

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const cleanName = (s, max = 40) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);
const normCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

function newCode() {
  let c = "";
  for (let i = 0; i < 6; i++) c += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return c;
}
async function reserveCode(db, casaId) {
  for (let i = 0; i < 20; i++) {
    const code = newCode();
    try { await db.collection("codes").doc(code).create({ casaId, createdAt: Date.now() }); return code; } catch {}
  }
  throw new Fail(500, "Não consegui gerar um código. Tente de novo.");
}
const pickColor = (members) => PALETTE.find((c) => !members.some((m) => m.color === c)) || PALETTE[members.length % PALETTE.length];

async function deleteCollection(ref) {
  for (;;) {
    const snap = await ref.limit(300).get();
    if (snap.empty) return;
    const batch = ref.firestore.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}
async function deleteHouse(db, casaId, code) {
  const ref = db.collection("casas").doc(casaId);
  for (const c of DATA_COLS) await deleteCollection(ref.collection(c));
  if (code) await db.collection("codes").doc(code).delete().catch(() => {});
  await ref.delete();
}

/** Tira uma pessoa (pelo uid) da casa. Apaga a casa se ela era a última. */
async function removeFromHouse(db, casaId, targetUid) {
  await releaseHouseOnLeave(db, casaId, targetUid);
  const ref = db.collection("casas").doc(casaId);
  let deleteAfter = null;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const c = snap.data();
    const memberUids = (c.memberUids || []).filter((u) => u !== targetUid);
    const members = (c.members || []).filter((m) => m.uid !== targetUid);
    let admins = (c.admins || []).filter((u) => u !== targetUid);
    if (!memberUids.length) { deleteAfter = c.code; return; }
    if (!admins.length) admins = [memberUids[0]]; // a casa nunca fica sem admin
    tx.update(ref, { memberUids, members, admins, updatedAt: Date.now() });
  });
  await db.collection("users").doc(targetUid).delete().catch(() => {});
  await ref.collection("tokens").doc(targetUid).delete().catch(() => {});
  if (deleteAfter !== null) await deleteHouse(db, casaId, deleteAfter);
}

/** Migração única da casa antiga (casa/config + coleções na raiz) para casas/{id}, com plano completo. */
async function migrateLegacy(fb, email) {
  const { db, auth } = fb;
  const legacyRef = db.doc("casa/config");
  const casaRef = db.collection("casas").doc();
  let legacy = null;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(legacyRef);
    if (!snap.exists) return;
    const d = snap.data();
    if (d.migratedTo || d.migrating) return;
    const emails = (d.emails || []).map((e) => String(e).toLowerCase());
    if (!emails.includes(email)) return;
    legacy = d;
    tx.update(legacyRef, { migrating: casaRef.id });
  });
  if (!legacy) return null;

  const legacyAdmins = (legacy.admins || []).map((e) => String(e).toLowerCase());
  const members = [], memberUids = [], admins = [], pendingEmails = [];
  for (const m of legacy.members || []) {
    const mEmail = String(m.email || "").toLowerCase();
    let uid = null;
    try { uid = (await auth.getUserByEmail(mEmail)).uid; } catch {}
    if (uid) { members.push({ id: m.id, uid, name: m.name, color: m.color }); memberUids.push(uid); if (legacyAdmins.includes(mEmail)) admins.push(uid); }
    else { members.push({ id: m.id, uid: null, name: m.name, color: m.color, email: mEmail }); pendingEmails.push(mEmail); }
  }
  if (!admins.length && memberUids.length) admins.push(memberUids[0]);
  const code = await reserveCode(db, casaRef.id);
  await casaRef.set({
    name: "Nossa casa", code, plan: "completo", trialEndsAt: 0,
    members, memberUids, admins, pendingEmails, createdAt: Date.now(), migratedFrom: "casa/config",
  });
  for (const col of ["events", "shopping", "chores", "notices", "tokens"]) {
    const snap = await db.collection(col).get();
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = db.batch();
      snap.docs.slice(i, i + 400).forEach((d) => batch.set(casaRef.collection(col).doc(d.id), d.data()));
      await batch.commit();
    }
  }
  for (const uid of memberUids) await db.collection("users").doc(uid).set({ casaId: casaRef.id, joinedAt: Date.now() });
  await legacyRef.update({ migratedTo: casaRef.id, migrating: FieldValue.delete() });
  return casaRef.id;
}

/** Se o e-mail da pessoa estava cadastrado (casa migrada) e ela ainda não tinha entrado, coloca ela na casa. */
async function claimPending(db, uid, email) {
  const q = await db.collection("casas").where("pendingEmails", "array-contains", email).limit(1).get();
  if (q.empty) return null;
  const ref = q.docs[0].ref;
  await db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data();
    const members = (c.members || []).map((m) => (m.email === email && !m.uid ? { id: m.id, uid, name: m.name, color: m.color } : m));
    tx.update(ref, { members, memberUids: FieldValue.arrayUnion(uid), pendingEmails: FieldValue.arrayRemove(email) });
  });
  await db.collection("users").doc(uid).set({ casaId: ref.id, joinedAt: Date.now() });
  return ref.id;
}

/** Tira o uid das contagens diárias de pessoas ativas (os números do painel continuam, sem a pessoa). */
async function forgetUsage(db, uid) {
  const snap = await db.collection("metrics").where("activeUids", "array-contains", uid).get().catch(() => null);
  if (!snap) return;
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = db.batch();
    snap.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { activeUids: FieldValue.arrayRemove(uid) }));
    await batch.commit().catch(() => {});
  }
}

/** Tudo o que o Mordomo guarda sobre a pessoa, num JSON legível (LGPD art. 18, II e V). */
async function exportData(fb, uid, email, house) {
  const { db, auth } = fb;
  const iso = (ts) => (typeof ts === "number" && ts > 0 ? new Date(ts).toISOString() : null);
  const rec = await auth.getUser(uid).catch(() => null);
  const userDoc = (await db.collection("users").doc(uid).get()).data() || {};
  const out = {
    geradoEm: new Date().toISOString(),
    sobre: "Dados do Mordomo (mordomoapp.netlify.app) ligados à sua conta. Detalhes em /privacidade.html.",
    conta: {
      id: uid, email: rec?.email || email || null, nomeNoGoogle: rec?.displayName || null,
      criadaEm: rec?.metadata?.creationTime || null, ultimoLogin: rec?.metadata?.lastSignInTime || null,
      ultimaVezNoApp: iso(userDoc.lastSeenAt), entrouNaCasaEm: iso(userDoc.joinedAt),
    },
    casa: null, escritoPorVoce: {}, notificacoes: null, assinatura: null, pagamentos: [],
  };
  if (house) {
    const c = house.data, me = (c.members || []).find((m) => m.uid === uid) || {};
    out.casa = { nome: c.name, comoTeChamam: me.name || null, administradora: (c.admins || []).includes(uid), moradores: (c.memberUids || []).length, plano: c.plan, criadaEm: iso(c.createdAt) };
    const pick = {
      events: (d) => ({ titulo: d.title, data: d.date, ate: d.endDate || null, hora: d.time || null, local: d.place || null }),
      shopping: (d) => ({ item: d.name, quantidade: d.qty || null, comprado: !!d.done }),
      chores: (d) => ({ tarefa: d.title, frequencia: d.freq || null, feita: !!d.done }),
      notices: (d) => ({ aviso: d.text, fixado: !!d.pinned }),
    };
    const names = { events: "agenda", shopping: "listaDeCompras", chores: "tarefas", notices: "mural" };
    for (const col of Object.keys(pick)) {
      const snap = await house.ref.collection(col).where("uid", "==", uid).get();
      out.escritoPorVoce[names[col]] = snap.docs.map((d) => ({ ...pick[col](d.data()), criadoEm: iso(d.data().createdAt) }));
    }
    const tok = (await house.ref.collection("tokens").doc(uid).get()).data();
    if (tok) out.notificacoes = { aparelhosComNotificacao: (tok.tokens || []).length, preferencias: tok.prefs || {} };
  }
  if (email) {
    const sub = (await db.collection("subscriptions").doc(email).get()).data();
    if (sub) out.assinatura = { ativa: !!sub.active, atualizadaEm: iso(sub.updatedAt), historico: (sub.history || []).map((h) => ({ ativa: !!h.active, em: iso(h.at), origem: h.source || null })) };
    const pays = await db.collection("payments").where("email", "==", email).get();
    out.pagamentos = pays.docs.map((d) => ({ em: iso(d.data().at), valor: d.data().value }));
  }
  const acc = await db.collection("access_log").where("uid", "==", uid).get();
  out.registrosDeAcesso = acc.docs.map((d) => ({ dia: d.data().day, ips: d.data().ips || [] })).sort((a, b) => (a.dia < b.dia ? 1 : -1));
  return out;
}

async function currentHouse(db, uid) {
  const u = await db.collection("users").doc(uid).get();
  const casaId = u.exists ? u.data().casaId : null;
  if (!casaId) return null;
  const c = await db.collection("casas").doc(casaId).get();
  if (!c.exists || !(c.data().memberUids || []).includes(uid)) { await u.ref.delete().catch(() => {}); return null; }
  return { id: casaId, ref: c.ref, data: c.data() };
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "use POST" }, 405);
  let fb;
  try { fb = firebase(); } catch (e) { return json({ error: e.message }, 500); }
  if (!fb) return json({ error: "Firebase ainda não configurado" }, 503);
  const { db, auth } = fb;

  let user;
  try { user = await auth.verifyIdToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")); }
  catch { return json({ error: "Faça login de novo." }, 401); }
  const uid = user.uid;
  const email = String(user.email || "").toLowerCase();
  const body = await req.json().catch(() => ({}));

  try {
    const house = await currentHouse(db, uid);
    const isAdmin = house && (house.data.admins || []).includes(uid);
    const needHouse = () => { if (!house) throw new Fail(409, "Você não está em nenhuma casa."); };
    const needAdmin = () => { needHouse(); if (!isAdmin) throw new Fail(403, "Só quem administra a casa pode fazer isso."); };

    switch (body.action) {
      case "me": {
        // Para o painel de gestão: quando a pessoa (e a casa) abriu o app pela última vez.
        const seen = Date.now();
        await db.collection("users").doc(uid).set({ lastSeenAt: seen }, { merge: true }).catch(() => {});
        await db.collection("metrics").doc(`d-${dayKey(seen)}`).set({ activeUids: FieldValue.arrayUnion(uid), day: dayKey(seen) }, { merge: true }).catch(() => {});
        // Registro de acesso exigido pelo Marco Civil da Internet (art. 15): IP e data/hora, guardados 6 meses.
        const ip = req.headers.get("x-nf-client-connection-ip") || "";
        await db.collection("access_log").doc(`${uid}_${dayKey(seen)}`).set({ uid, day: dayKey(seen), at: seen, ips: FieldValue.arrayUnion(ip.slice(0, 45)) }, { merge: true }).catch(() => {});
        if (house) {
          await house.ref.update({ lastActiveAt: seen }).catch(() => {});
          return json({ casaId: house.id });
        }
        if (user.email_verified && email) {
          const pending = await claimPending(db, uid, email);
          if (pending) return json({ casaId: pending });
          const migrated = await migrateLegacy(fb, email);
          if (migrated) return json({ casaId: migrated, migrated: true });
        }
        return json({ casaId: null });
      }

      case "create": {
        if (house) throw new Fail(409, "Você já está numa casa. Saia dela antes de criar outra.");
        const houseName = cleanName(body.houseName, 50) || "Minha casa";
        const name = cleanName(body.name);
        if (!name) throw new Fail(400, "Diga como te chamam em casa.");
        const ref = db.collection("casas").doc();
        const code = await reserveCode(db, ref.id);
        const now = Date.now();
        await ref.set({
          name: houseName, code, plan: "gratis", trialEndsAt: now + TRIAL_DAYS * 86400000,
          members: [{ id: uid, uid, name, color: PALETTE[0] }], memberUids: [uid], admins: [uid],
          pendingEmails: [], ownerUid: uid, createdAt: now,
        });
        await db.collection("users").doc(uid).set({ casaId: ref.id, joinedAt: now });
        if (user.email_verified) await applyPendingSubscription(db, ref.id, email, uid).catch((e) => console.warn("assinatura", e));
        return json({ casaId: ref.id });
      }

      case "join": {
        if (house) throw new Fail(409, "Você já está numa casa. Saia dela antes de entrar em outra.");
        const name = cleanName(body.name);
        if (!name) throw new Fail(400, "Diga como te chamam em casa.");
        const code = normCode(body.code);
        const codeDoc = code.length === 6 ? await db.collection("codes").doc(code).get() : null;
        if (!codeDoc || !codeDoc.exists) throw new Fail(404, "Código não encontrado. Confira com quem te mandou.");
        const ref = db.collection("casas").doc(codeDoc.data().casaId);
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists || snap.data().code !== code) throw new Fail(404, "Esse código não vale mais. Peça o novo para quem administra a casa.");
          const c = snap.data();
          if ((c.memberUids || []).includes(uid)) return;
          if ((c.members || []).length >= MAX_MEMBERS) throw new Fail(409, `Essa casa já tem ${MAX_MEMBERS} pessoas, o máximo do plano.`);
          tx.update(ref, {
            members: FieldValue.arrayUnion({ id: uid, uid, name, color: pickColor(c.members || []) }),
            memberUids: FieldValue.arrayUnion(uid), updatedAt: Date.now(),
          });
        });
        await db.collection("users").doc(uid).set({ casaId: ref.id, joinedAt: Date.now() });
        const joined = (await ref.get()).data();
        if (joined.plan !== "completo" && user.email_verified) await applyPendingSubscription(db, ref.id, email, uid).catch((e) => console.warn("assinatura", e));
        return json({ casaId: ref.id });
      }

      case "leave": {
        needHouse();
        await removeFromHouse(db, house.id, uid);
        return json({ ok: true });
      }

      case "remove": {
        needAdmin();
        const m = (house.data.members || []).find((x) => x.id === body.memberId);
        if (!m) throw new Fail(404, "Morador não encontrado.");
        if (m.uid === uid) throw new Fail(400, "Para sair da casa, use \"Sair da casa\".");
        if (m.uid) await removeFromHouse(db, house.id, m.uid);
        else await house.ref.update({ members: (house.data.members || []).filter((x) => x.id !== m.id), pendingEmails: FieldValue.arrayRemove(m.email || "") });
        return json({ ok: true });
      }

      case "admin": {
        needAdmin();
        const m = (house.data.members || []).find((x) => x.id === body.memberId);
        if (!m || !m.uid) throw new Fail(404, "Essa pessoa ainda não entrou no app.");
        const admins = house.data.admins || [];
        if (admins.includes(m.uid)) {
          if (admins.length === 1) throw new Fail(400, "A casa precisa de pelo menos uma pessoa administradora.");
          await house.ref.update({ admins: FieldValue.arrayRemove(m.uid) });
        } else await house.ref.update({ admins: FieldValue.arrayUnion(m.uid) });
        return json({ ok: true });
      }

      case "regen-code": {
        needAdmin();
        const code = await reserveCode(db, house.id);
        await house.ref.update({ code });
        if (house.data.code) await db.collection("codes").doc(house.data.code).delete().catch(() => {});
        return json({ code });
      }

      case "rename": {
        needAdmin();
        const houseName = cleanName(body.houseName, 50);
        if (!houseName) throw new Fail(400, "Escreva um nome para a casa.");
        await house.ref.update({ name: houseName });
        return json({ ok: true });
      }

      case "export": {
        return json(await exportData(fb, uid, email, house));
      }

      case "delete-account": {
        if (house) await removeFromHouse(db, house.id, uid);
        await db.collection("users").doc(uid).delete().catch(() => {});
        await forgetUsage(db, uid);
        await auth.deleteUser(uid).catch(() => {});
        return json({ ok: true });
      }

      default:
        throw new Fail(400, "Ação desconhecida.");
    }
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Algo deu errado. Tente de novo." }, 500);
  }
};

export const config = { path: "/api/casa", method: "POST", rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ["ip", "domain"] } };
