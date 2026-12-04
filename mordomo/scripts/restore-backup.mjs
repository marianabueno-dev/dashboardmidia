/*
 * Restaura um backup do Mordomo (feito pela função backup.mjs) no Firestore.
 *
 *   1. Baixe o backup:   npx netlify blobs:get backups firestore/AAAA-MM-DD.json --output backup.json
 *   2. Simule (padrão):  FIREBASE_SERVICE_ACCOUNT="$(cat chave.json)" node scripts/restore-backup.mjs backup.json
 *   3. Grave de verdade: ... node scripts/restore-backup.mjs backup.json --gravar [--so=casas/ID]
 *
 * Só escreve (set) os documentos do backup; não apaga o que existe hoje. Use --so para restaurar só
 * uma coleção ou uma casa. A chave do Firebase nunca vai para o repositório nem para o chat.
 */
import { readFile } from "node:fs/promises";
import { firebase } from "../server/admin.mjs";

const [file, ...flags] = process.argv.slice(2);
if (!file) { console.error("uso: node scripts/restore-backup.mjs backup.json [--gravar] [--so=prefixo]"); process.exit(1); }
const write = flags.includes("--gravar");
const only = (flags.find((f) => f.startsWith("--so=")) || "").slice(5);
const backup = JSON.parse(await readFile(file, "utf8"));
const fb = firebase();
if (!fb) { console.error("Defina FIREBASE_SERVICE_ACCOUNT"); process.exit(1); }
console.log(`Backup de ${new Date(backup.at).toLocaleString("pt-BR")} · banco ${backup.databaseId} · ${write ? "GRAVANDO" : "simulação"}`);
let n = 0;
for (const [path, docs] of Object.entries(backup.data)) {
  // --so=casas/ID restaura o documento da casa e as subcoleções dela; outro prefixo filtra pelo caminho.
  const oneHouse = /^casas\/[^/]+$/.test(only) ? only.slice(6) : null;
  if (only && !(oneHouse && path === "casas") && path !== only && !path.startsWith(only + "/")) continue;
  const entries = Object.entries(docs).filter(([id]) => !(oneHouse && path === "casas") || id === oneHouse);
  for (let i = 0; i < entries.length; i += 400) {
    const batch = fb.db.batch();
    for (const [id, data] of entries.slice(i, i + 400)) batch.set(fb.db.collection(path).doc(id), data);
    if (write) await batch.commit();
  }
  n += entries.length;
  console.log(`  ${path}: ${entries.length} documento(s)`);
}
console.log(`${n} documento(s) ${write ? "restaurados" : "seriam restaurados (use --gravar)"}.`);
process.exit(0);
