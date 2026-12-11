/*
 * Testes de segurança do Mordomo (rode com `npm test`, que sobe os emuladores e o servidor local).
 * Cobrem: autenticação, controle de acesso entre casas, regras do banco, limites de tamanho, plano,
 * painel de gestão, exportação e exclusão de dados, Eduzz, retenção e backup.
 */
import "./env.mjs";
import { createHmac } from "node:crypto";

const BASE = "http://127.0.0.1:5055";
const FS = "http://127.0.0.1:8080/v1/projects/demo-casa/databases/(default)/documents";
const AUTH = "http://127.0.0.1:9099";
let fails = 0, total = 0;
const check = (ok, msg) => { total++; console.log(ok ? "✔" : "✘", msg); if (!ok) fails++; };

// ---------- ajudantes ----------
const sub = (e) => e.replace(/\W/g, "");
const sessions = new Map();
async function login(email) {
  if (sessions.has(email)) return sessions.get(email);
  const r = await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=x`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestUri: "http://localhost", returnSecureToken: true, postBody: "id_token=" + encodeURIComponent(JSON.stringify({ sub: sub(email), email, email_verified: true })) + "&providerId=google.com" }) })).json();
  const s = { token: r.idToken, uid: r.localId };
  sessions.set(email, s);
  return s;
}
async function api(email, action, data = {}) {
  const headers = { "content-type": "application/json" };
  if (email) headers.authorization = "Bearer " + (await login(email)).token;
  const r = await fetch(BASE + "/api/casa", { method: "POST", headers, body: JSON.stringify({ action, ...data }) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const val = (v) => v === null ? { nullValue: null } : typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
const fields = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)])) });
/** Chamada REST ao Firestore como uma pessoa (token) ou como o servidor ("owner"). Devolve o status. */
async function fs(method, path, who, body, mask) {
  const auth = who === "owner" ? "owner" : (await login(who)).token;
  const q = mask ? "?" + mask.map((f) => "updateMask.fieldPaths=" + f).join("&") : "";
  const r = await fetch(FS + path + q, { method, headers: { Authorization: "Bearer " + auth, "content-type": "application/json" }, body: body && JSON.stringify(fields(body)) });
  return r.status;
}
const getDoc = async (path) => (await fetch(FS + path, { headers: { Authorization: "Bearer owner" } })).json();
const exists = async (path) => !(await getDoc(path)).error;
const plan = async (id) => (await getDoc(`/casas/${id}`)).fields?.plan?.stringValue;
const eduzz = (f) => fetch(BASE + "/api/eduzz", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(f) });
const hook = (body, secret = "webhook-teste", signed = true) => {
  const raw = JSON.stringify(body), headers = { "content-type": "application/json" };
  if (signed) headers["x-signature"] = createHmac("sha256", secret).update(raw).digest("hex");
  return fetch(BASE + "/api/eduzz-webhook", { method: "POST", headers, body: raw });
};
const DAY = 86400000;

// ---------- A. autenticação e APIs ----------
check((await api(null, "me")).status === 401, "API da casa sem login: 401");
check((await fetch(BASE + "/api/casa", { method: "POST", headers: { authorization: "Bearer falso" }, body: '{"action":"me"}' })).status === 401, "API da casa com token falso: 401");
check((await fetch(BASE + "/api/admin-stats")).status === 401, "Painel sem login: 401");
const comum = await fetch(BASE + "/api/admin-stats", { headers: { authorization: "Bearer " + (await login("curioso@t.com")).token } });
check(comum.status === 403, "Painel com conta comum: 403");

// ---------- B. casas e códigos ----------
const ana = await api("ana@t.com", "create", { houseName: "Casa da Ana", name: "Ana" });
const casa = ana.body.casaId;
const code1 = (await getDoc(`/casas/${casa}`)).fields.code.stringValue;
check(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code1), "Código da casa: 6 caracteres sem letras ambíguas");
check((await api("beto@t.com", "join", { code: code1, name: "Beto" })).status === 200, "Beto entra com o código");
check((await api("caio@t.com", "join", { code: "ZZZZZZ", name: "Caio" })).status >= 400, "Código errado não entra");
const anaMemberId = (await login("ana@t.com")).uid;
check((await api("beto@t.com", "remove", { memberId: anaMemberId })).status === 403, "Quem não é admin não tira moradores");
check((await api("beto@t.com", "regen-code")).status === 403, "Quem não é admin não troca o código");
await api("ana@t.com", "regen-code");
check((await api("caio@t.com", "join", { code: code1, name: "Caio" })).status >= 400, "Código antigo para de valer depois de trocar");
const code2 = (await getDoc(`/casas/${casa}`)).fields.code.stringValue;
for (const p of ["caio", "duda", "eva"]) await api(`${p}@t.com`, "join", { code: code2, name: p });
check((await api("fabi@t.com", "join", { code: code2, name: "Fabi" })).status >= 400, "Sexta pessoa não entra (limite de 5)");

// ---------- C. regras do banco ----------
const beto = (await login("beto@t.com")).uid;
check(await fs("GET", `/casas/${casa}`, "intruso@t.com") === 403, "Outra pessoa não lê a casa");
check(await fs("GET", `/casas/${casa}/events`, "intruso@t.com") === 403, "Outra pessoa não lê a agenda da casa");
check(await fs("POST", `/casas/${casa}/events`, "intruso@t.com", { title: "x", uid: (await login("intruso@t.com")).uid }) === 403, "Outra pessoa não cria compromisso na casa");
check(await fs("PATCH", `/casas/${casa}`, "beto@t.com", { plan: "completo" }, ["plan"]) === 403, "Morador não muda o plano pelo celular");
check(await fs("POST", `/casas/${casa}/events`, "beto@t.com", { title: "x", uid: anaMemberId }) === 403, "Morador não cria compromisso em nome de outra pessoa");
check(await fs("POST", `/casas/${casa}/events`, "beto@t.com", { title: "Dentista do Beto", date: "2026-12-10", uid: beto, createdAt: Date.now() }) === 200, "Morador cria compromisso válido");
check(await fs("POST", `/casas/${casa}/events`, "beto@t.com", { title: "x".repeat(5000), uid: beto }) === 403, "Texto gigante é recusado (limite de tamanho)");
check(await fs("POST", `/casas/${casa}/events`, "beto@t.com", { title: "Visita da avó", date: "2026-12-10", home: true, uid: beto }) === 200, "Compromisso marcado como \"em casa\" é aceito");
check(await fs("POST", `/casas/${casa}/events`, "beto@t.com", { title: "x", home: "sim", uid: beto }) === 403, "Campo \"em casa\" só aceita sim/não (booleano)");
check(await fs("POST", `/casas/${casa}/notices`, "beto@t.com", { text: "y".repeat(1001), uid: beto }) === 403, "Aviso com mais de 1000 caracteres é recusado");
check(await fs("GET", `/casas/${casa}/tokens/${anaMemberId}`, "beto@t.com") === 403, "Morador não lê os aparelhos de outra pessoa");
check(await fs("PATCH", `/casas/${casa}/tokens/${beto}`, "beto@t.com", { tokens: Array.from({ length: 50 }, (_, i) => "t" + i) }) === 403, "Lista de aparelhos tem limite");
check(await fs("PATCH", `/casas/${casa}/tokens/${beto}`, "beto@t.com", { tokens: ["t1"], prefs: { avisos: true } }) === 200, "Morador salva o próprio aparelho");
for (const col of ["subscriptions", "payments", "access_log", "security_log", "metrics", "eduzz_log", "codes"]) {
  check(await fs("GET", `/${col}/x`, "beto@t.com") === 403, `Celular não lê ${col}`);
}
await fs("PATCH", `/casas/${casa}`, "owner", { trialEndsAt: 1 }, ["trialEndsAt"]);
check(await fs("POST", `/casas/${casa}/shopping`, "beto@t.com", { name: "Leite", uid: beto }) === 403, "Fim do teste: lista de compras bloqueada no banco");
check(await fs("POST", `/casas/${casa}/events`, "beto@t.com", { title: "Reunião", uid: beto }) === 200, "Fim do teste: agenda continua liberada");

// ---------- D. exportação e exclusão ----------
await api("beto@t.com", "me");
const exp = await api("beto@t.com", "export");
const titles = (exp.body.escritoPorVoce?.agenda || []).map((e) => e.titulo);
check(exp.status === 200 && exp.body.conta?.email === "beto@t.com", "Baixar meus dados: devolve a conta da própria pessoa");
check(titles.includes("Dentista do Beto") && exp.body.casa?.nome === "Casa da Ana", "…com o que ela escreveu e a casa");
check((exp.body.registrosDeAcesso || []).some((r) => r.ips.includes("203.0.113.7")), "…e os registros de acesso (IP e dia)");
check(!JSON.stringify(exp.body).includes("ana@t.com"), "…sem dados de outros moradores");
check((await api("intruso@t.com", "export")).body.casa === null, "Quem não tem casa recebe só os próprios dados");
check(await exists(`/access_log/${beto}_${new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}`), "Registro de acesso do dia gravado (Marco Civil)");
check((await api("beto@t.com", "delete-account")).status === 200, "Apagar conta: responde 200");
const metr = await (await fetch(`${FS}:runQuery`, { method: "POST", headers: { Authorization: "Bearer owner", "content-type": "application/json" }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "metrics" }], where: { fieldFilter: { field: { fieldPath: "activeUids" }, op: "ARRAY_CONTAINS", value: { stringValue: beto } } } } }) })).json();
check(!metr.some((r) => r.document), "Apagar conta: some das contagens de uso");
const accs = await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/demo-casa/accounts:query`, { method: "POST", headers: { Authorization: "Bearer owner", "content-type": "application/json" }, body: "{}" })).json();
check(!accs.userInfo.some((u) => u.localId === beto), "Apagar conta: login apagado");
check(!((await getDoc(`/casas/${casa}`)).fields.memberUids.arrayValue.values || []).some((v) => v.stringValue === beto) && await exists(`/casas/${casa}`), "Apagar conta: sai da casa e a casa continua");
check(!(await exists(`/casas/${casa}/tokens/${beto}`)), "Apagar conta: aparelhos apagados");

// ---------- E. painel de gestão ----------
const sec = await (await fetch(`${FS}:runQuery`, { method: "POST", headers: { Authorization: "Bearer owner", "content-type": "application/json" }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "security_log" }] } }) })).json();
check(sec.some((r) => r.document?.fields?.kind?.stringValue === "painel: acesso negado" && r.document.fields.email.stringValue.includes("•")), "Tentativa no painel fica registrada, com e-mail mascarado");

// ---------- F. Eduzz ----------
const base = { edz_cli_email: "ana@t.com", edz_fat_cod: "7001", edz_fat_status: "3", type: "create" };
check((await eduzz({ ...base, edz_cli_origin_secret: "errada" })).status === 200 && (await plan(casa)) === "gratis", "Entrega com chave de origem errada: 200 e nada muda");
await eduzz({ ...base, edz_cli_origin_secret: "segredo-teste" });
check((await plan(casa)) === "completo", "Entrega com a chave certa: libera o plano");
check((await hook({ event: "myeduzz.invoice_refunded", data: { customer: { email: "ana@t.com" } } }, "x", false)).status === 200 && (await plan(casa)) === "completo", "Webhook sem assinatura: 200 e nada muda");
await hook({ event: "myeduzz.invoice_paid", data: { id: "999", customer: { email: "falso@eduzz.com" } } });
check(!(await exists("/payments/fat-999")) && !(await exists("/subscriptions/falso@eduzz.com")), "Webhook de teste com e-mail fictício: não cria pagamento nem assinatura");
await hook({ event: "myeduzz.invoice_refunded", data: { customer: { email: "ana@t.com" } } });
check((await plan(casa)) === "gratis", "Webhook assinado de reembolso: volta para o grátis");
const adm = await (await fetch(BASE + "/api/admin-stats", { headers: { authorization: "Bearer " + (await login("admin@t.com")).token } })).json();
check(Array.isArray(adm.subs) && adm.subs.every((s) => s.email.includes("•")) && adm.payments.every((p) => p.email.includes("•") || p.email === "—"), "Painel: e-mails de assinantes sempre mascarados");
check(!JSON.stringify(adm).includes("Casa da Ana") && !JSON.stringify(adm).includes("Dentista"), "Painel: sem nomes de casas nem conteúdo");
check(adm.alerts.some((a) => /sem permissão/.test(a.title)), "Painel: alerta de tentativa de acesso");

// ---------- G. contadores e CSP ----------
check((await fetch(BASE + "/api/track", { method: "POST", body: '{"e":"qualquer"}' })).status === 204, "Contador ignora eventos desconhecidos");
check((await fetch(BASE + "/api/csp-report", { method: "POST", body: JSON.stringify({ "csp-report": { "blocked-uri": "https://mal.example/x.js", "effective-directive": "script-src", "document-uri": "https://mordomoapp.netlify.app/" } }) })).status === 204, "Relatório de CSP recebido");

// ---------- H. retenção e backup ----------
const { firebase } = await import("../server/admin.mjs");
const { runMaintenance } = await import("../netlify/functions/manutencao.mjs");
const { snapshot } = await import("../netlify/functions/backup.mjs");
const fb = firebase();
const now = Date.now();
await fs("PATCH", "/eduzz_log/velho", "owner", { at: now - 100 * DAY });
await fs("PATCH", "/eduzz_log/novo", "owner", { at: now - 1 * DAY });
await fs("PATCH", "/access_log/velho", "owner", { at: now - 200 * DAY, uid: "x" });
await fs("PATCH", "/security_log/velho", "owner", { at: now - 200 * DAY });
await fs("PATCH", "/metrics/d-2020-01-01", "owner", { day: "2020-01-01", activeUids: ["a", "b"], lp_view: 3 });
await fs("PATCH", `/casas/${casa}/notified/velho`, "owner", { at: now - 40 * DAY });
await fs("PATCH", `/casas/${casa}/notified/novo`, "owner", { at: now });
const r = await runMaintenance(fb, now);
check(!(await exists("/eduzz_log/velho")) && await exists("/eduzz_log/novo"), "Manutenção: log da Eduzz com mais de 90 dias apagado, recente mantido");
check(!(await exists("/access_log/velho")) && !(await exists("/security_log/velho")), "Manutenção: registros de acesso (6 meses) e de segurança (180 dias) vencidos apagados");
const m = (await getDoc("/metrics/d-2020-01-01")).fields;
check(!m.activeUids && m.activeCount?.integerValue === "2" && m.lp_view, "Manutenção: lista de pessoas ativas antiga vira só o total");
check(!(await exists(`/casas/${casa}/notified/velho`)) && await exists(`/casas/${casa}/notified/novo`), "Manutenção: controle de notificações com mais de 30 dias apagado");
const snap = await snapshot(fb.db);
check(snap.casas?.[casa] && snap[`casas/${casa}/events`] && !snap.eduzz_log, "Backup: copia casas e subcoleções, sem os logs");
// Resumo do fim de semana (sexta, 11/12/2026, 8h em Brasília)
const { weekendDigest, nextWeekend } = await import("../netlify/functions/fim-de-semana.mjs");
const friday = Date.parse("2026-12-11T11:00:00Z");
check(JSON.stringify(nextWeekend(friday)) === '{"sat":"2026-12-12","sun":"2026-12-13"}', "Fim de semana: sexta aponta para o sábado e o domingo seguintes");
await fs("PATCH", `/casas/${casa}/events/fds-a`, "owner", { title: "Almoço na vovó", date: "2026-12-13", time: "12:00", home: true, uid: beto });
await fs("PATCH", `/casas/${casa}/events/fds-b`, "owner", { title: "Viagem à praia", date: "2026-12-10", endDate: "2026-12-14", uid: beto });
await fs("PATCH", `/casas/${casa}/events/fds-c`, "owner", { title: "Festa da Lia", date: "2026-12-12", time: "20:00", place: "Salão do prédio", uid: beto });
await fs("PATCH", `/casas/${casa}/events/fds-d`, "owner", { title: "Feira", date: "2026-12-19", uid: beto });
await fs("PATCH", `/casas/${casa}/tokens/${anaMemberId}`, "owner", { tokens: ["tok-ana"] });
await fs("PATCH", `/casas/${casa}/tokens/${beto}`, "owner", { tokens: ["tok-beto"], prefs: { fimdesemana: false } });
const sent = [];
const fake = async (_fb, targets, msg) => { sent.push({ tokens: targets.map((t) => t.token), ...msg }); return { sent: targets.length, failed: 0 }; };
await weekendDigest(fb, friday, fake);
const msg = sent.find((x) => x.tokens.includes("tok-ana"));
check(msg && msg.body === "Sáb e dom · Viagem à praia\nSáb 20:00 · Festa da Lia · Salão do prédio\nDom 12:00 · Almoço na vovó · em casa" && /3 compromissos/.test(msg.title),
  "Fim de semana: lista só o sábado e o domingo, em ordem, com \"em casa\"" + (msg ? "" : " (nada enviado)"));
check(!sent.some((x) => x.tokens.includes("tok-beto")), "Fim de semana: quem desligou o resumo não recebe");
const before = sent.length;
await weekendDigest(fb, friday + 3600000, fake);
check(sent.length === before, "Fim de semana: não manda duas vezes no mesmo fim de semana");
const intrusoUid = (await login("intruso@t.com")).uid;
await runMaintenance(fb, now + 800 * DAY);
const accs2 = await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/demo-casa/accounts:query`, { method: "POST", headers: { Authorization: "Bearer owner", "content-type": "application/json" }, body: "{}" })).json();
check(!accs2.userInfo.some((u) => u.localId === intrusoUid) && accs2.userInfo.some((u) => u.localId === anaMemberId), "Manutenção: conta parada há 24 meses sem casa é apagada; quem tem casa fica");

console.log(`\n${total - fails} de ${total} verificações passaram.`, r ? "" : "");
process.exit(fails ? 1 : 0);
