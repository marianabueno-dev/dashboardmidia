/*
 * Backup semanal (função agendada do Netlify): copia o banco do Mordomo para o Netlify Blobs
 * (armazenamento privado do próprio site, store "backups"). Guarda as 8 últimas cópias (~2 meses).
 * Não tem endereço público. Para restaurar, veja SECURITY.md (scripts/restore-backup.mjs).
 *
 * Não copia os registros de log (eduzz_log, security_log) nem a dedupe de notificações.
 */
import { getStore } from "@netlify/blobs";
import { firebase, securityLog } from "../../server/admin.mjs";

export const KEEP = 8;
const ROOT = ["users", "codes", "casas", "subscriptions", "payments", "metrics"];
const HOUSE_SUB = ["events", "shopping", "chores", "notices", "tokens"];

/** {coleção: {id: dados}} com as subcoleções das casas em "casas/{id}/{sub}". */
export async function snapshot(db) {
  const data = {};
  for (const col of ROOT) {
    const snap = await db.collection(col).get();
    data[col] = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
    if (col !== "casas") continue;
    for (const d of snap.docs) for (const sub of HOUSE_SUB) {
      const s = await d.ref.collection(sub).get();
      if (!s.empty) data[`casas/${d.id}/${sub}`] = Object.fromEntries(s.docs.map((x) => [x.id, x.data()]));
    }
  }
  return data;
}

export default async () => {
  let fb;
  try { fb = firebase(); } catch (e) { console.error("backup", e.message); return; }
  if (!fb) return;
  try {
    const data = await snapshot(fb.db);
    const store = getStore("backups");
    const key = `firestore/${new Date().toISOString().slice(0, 10)}.json`;
    await store.setJSON(key, { version: 1, at: Date.now(), databaseId: fb.databaseId, data });
    const { blobs } = await store.list({ prefix: "firestore/" });
    const old = blobs.map((b) => b.key).sort().slice(0, -KEEP);
    for (const k of old) await store.delete(k);
    console.log("backup ok", key, { docs: Object.values(data).reduce((n, c) => n + Object.keys(c).length, 0), apagados: old.length });
  } catch (e) {
    console.error("backup: erro", e);
    await securityLog(fb, "backup: falhou", { error: String(e.message || e).slice(0, 200) });
  }
};

export const config = { schedule: "@weekly" };
