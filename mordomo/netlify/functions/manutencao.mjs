/*
 * Manutenção diária (função agendada do Netlify): aplica os prazos de guarda de dados da política de
 * privacidade. Não tem endereço público.
 *
 *   access_log (IP e data)         → 6 meses (Marco Civil da Internet, art. 15)
 *   eduzz_log                      → 90 dias
 *   security_log                   → 180 dias
 *   casas/{id}/notified            → 30 dias (só serve para não repetir notificação)
 *   metrics/d-* (pessoas ativas)   → a lista de quem abriu o app some depois de 100 dias; ficam só os totais
 *   contas sem casa e sem acesso   → apagadas depois de 24 meses (menos quem tem assinatura ativa)
 *
 * Pagamentos e histórico de assinatura ficam 5 anos (obrigação fiscal) e não são apagados aqui.
 */
import { FieldValue } from "firebase-admin/firestore";
import { firebase, securityLog } from "../../server/admin.mjs";

const DAY = 86400000;
export const RETENTION = { accessLog: 183, eduzzLog: 90, securityLog: 180, notified: 30, activeUids: 100, idleAccountMonths: 24 };

async function deleteQuery(q) {
  let n = 0;
  for (;;) {
    const snap = await q.limit(400).get();
    if (snap.empty) return n;
    const batch = q.firestore.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    n += snap.size;
    if (snap.size < 400) return n;
  }
}

export async function runMaintenance(fb, now = Date.now()) {
  const { db, auth } = fb;
  const out = {};
  out.accessLog = await deleteQuery(db.collection("access_log").where("at", "<", now - RETENTION.accessLog * DAY));
  out.eduzzLog = await deleteQuery(db.collection("eduzz_log").where("at", "<", now - RETENTION.eduzzLog * DAY));
  out.securityLog = await deleteQuery(db.collection("security_log").where("at", "<", now - RETENTION.securityLog * DAY));
  // Casa por casa (consulta em grupo de coleções exigiria um índice extra no Firestore).
  out.notified = 0;
  for (const c of (await db.collection("casas").select().get()).docs) {
    out.notified += await deleteQuery(c.ref.collection("notified").where("at", "<", now - RETENTION.notified * DAY));
  }

  // Totais diários ficam; a lista de ids de quem abriu o app, não.
  const cutoff = new Date(now - RETENTION.activeUids * DAY).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const old = await db.collection("metrics").where("day", "<", cutoff).get();
  out.metrics = 0;
  for (const d of old.docs) {
    const ids = d.data().activeUids;
    if (!Array.isArray(ids)) continue;
    await d.ref.update({ activeUids: FieldValue.delete(), activeCount: ids.length });
    out.metrics++;
  }

  // Contas paradas: sem casa, sem login há 24 meses e sem assinatura ativa.
  const idle = now - RETENTION.idleAccountMonths * 30 * DAY;
  const users = new Map((await db.collection("users").get()).docs.map((d) => [d.id, d.data()]));
  out.idleAccounts = 0;
  let page;
  do {
    const r = await auth.listUsers(1000, page);
    for (const u of r.users) {
      const last = Math.max(Date.parse(u.metadata.lastSignInTime || "") || 0, Date.parse(u.metadata.creationTime) || 0, users.get(u.uid)?.lastSeenAt || 0);
      if (last > idle || users.get(u.uid)?.casaId) continue;
      if (u.email && (await db.collection("subscriptions").doc(u.email.toLowerCase()).get()).data()?.active) continue;
      await db.collection("users").doc(u.uid).delete().catch(() => {});
      await auth.deleteUser(u.uid).catch(() => {});
      out.idleAccounts++;
    }
    page = r.pageToken;
  } while (page);
  return out;
}

export default async () => {
  let fb;
  try { fb = firebase(); } catch (e) { console.error("manutencao", e.message); return; }
  if (!fb) return;
  try {
    const r = await runMaintenance(fb);
    console.log("manutencao", r);
  } catch (e) {
    console.error("manutencao: erro", e);
    await securityLog(fb, "manutenção: falhou", { error: String(e.message || e).slice(0, 200) });
  }
};

export const config = { schedule: "@daily" };
