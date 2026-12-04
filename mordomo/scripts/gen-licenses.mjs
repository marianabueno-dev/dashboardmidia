/*
 * Gera public/licencas.txt: os pacotes de código aberto usados pelo app e pelo servidor (os que
 * vão para o site ou rodam nas funções) e as fontes, com a licença de cada um. Roda no build.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const ROOTS = ["firebase", "firebase-admin", "@netlify/blobs"];
const seen = new Map();
function resolve(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const p = join(dir, "node_modules", name, "package.json");
    if (existsSync(p)) return p;
    if (dir === dirname(dir)) return null;
  }
}
function walk(name, from) {
  const p = resolve(name, from);
  if (!p) return;
  const pkg = JSON.parse(readFileSync(p, "utf8"));
  const key = `${pkg.name}@${pkg.version}`;
  if (seen.has(key)) return;
  const lic = typeof pkg.license === "string" ? pkg.license : pkg.license?.type || (pkg.licenses || []).map((l) => l.type || l).join(" OR ") || (name === "callsite" ? "MIT (no Readme)" : "ver o pacote");
  const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url || pkg.homepage || "";
  seen.set(key, { name: pkg.name, version: pkg.version, lic, repo: repo.replace(/^git\+/, "").replace(/\.git$/, "") });
  for (const d of Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })) walk(d, dirname(p));
}
for (const r of ROOTS) walk(r, process.cwd());

const rows = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
const out = [
  "Mordomo · Licenças de software de terceiros",
  "",
  "O Mordomo usa estes componentes de código aberto, cada um sob a sua licença.",
  "Os textos completos das licenças estão nos repositórios indicados.",
  "",
  "Fontes",
  "  Outfit · SIL Open Font License 1.1 · https://fonts.google.com/specimen/Outfit",
  "  Manrope · SIL Open Font License 1.1 · https://fonts.google.com/specimen/Manrope",
  "",
  `Pacotes (${rows.length})`,
  ...rows.map((r) => `  ${r.name} ${r.version} · ${r.lic}${r.repo ? " · " + r.repo : ""}`),
  "",
];
writeFileSync("public/licencas.txt", out.join("\n"));
const byLic = rows.reduce((m, r) => ((m[r.lic] = (m[r.lic] || 0) + 1), m), {});
console.log(`licencas.txt: ${rows.length} pacotes`, byLic);
