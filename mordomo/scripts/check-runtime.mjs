/*
 * Confere se todas as funções carregam no runtime do Netlify, que não aceita require() de módulos ESM
 * (o node local aceita e esconde o problema). Roda no build com --no-experimental-require-module:
 * se falhar, o deploy para antes de publicar e o site no ar continua como estava.
 */
import { readdir } from "node:fs/promises";
const dir = new URL("../netlify/functions/", import.meta.url);
let bad = 0;
for (const f of await readdir(dir)) {
  try { await import(new URL(f, dir)); }
  catch (e) { bad++; console.error(`✘ ${f}: ${e.code || ""} ${e.message.split("\n")[0]}`); }
}
if (bad) { console.error(`${bad} função(ões) não carregam no runtime do Netlify. Deploy interrompido.`); process.exit(1); }
console.log("Funções carregam no runtime do Netlify.");
