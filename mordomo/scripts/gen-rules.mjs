// Copia firestore.rules para um módulo JS que a função /api/setup publica no Firebase.
import { readFileSync, writeFileSync } from "node:fs";
const src = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
writeFileSync(new URL("../server/rules.mjs", import.meta.url), `// Gerado por scripts/gen-rules.mjs a partir de firestore.rules. Não edite aqui.\nexport default ${JSON.stringify(src)};\n`);
