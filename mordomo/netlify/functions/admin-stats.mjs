/*
 * GET /api/admin-stats — dados do painel de gestão (só para ADMIN_EMAILS, login Google verificado).
 *
 * Devolve séries diárias dos últimos 100 dias (horário de São Paulo) para o painel recortar qualquer
 * período e comparar com o anterior, mais listas e alertas. Nunca devolve o conteúdo das casas
 * (textos de avisos, nomes de itens etc.) nem nomes de casas ou pessoas. E-mails de quem pagou
 * aparecem mascarados.
 */
import { firebase, json, requireAdmin } from "../../server/admin.mjs";

const env = (k) => globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "";
const DAY = 86400000;
const N_DAYS = 100;
const PRICE = 19.9;
const dayKey = (ts) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const inHouse = (ref) => ref.parent?.parent?.parent?.id === "casas"; // casas/{id}/{col}/{doc}
const mask = (e) => {
  const [u, d] = String(e || "").split("@");
  if (!d) return "—";
  return `${u.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(6, u.length - 2)))}@${d}`;
};

export default async (req) => {
  let fb;
  try { fb = firebase(); } catch (e) { return json({ error: e.message }, 500); }
  if (!fb) return json({ error: "Firebase não configurado" }, 503);
  const auth0 = await requireAdmin(fb, req);
  if (auth0.res) return auth0.res;
  const { db, auth } = fb;
  const now = Date.now();
  const days = [];
  for (let i = N_DAYS - 1; i >= 0; i--) days.push(dayKey(now - i * DAY));
  const idx = new Map(days.map((d, i) => [d, i]));
  const zeros = () => new Array(N_DAYS).fill(0);
  const bump = (arr, ts, by = 1) => { const i = idx.get(dayKey(ts)); if (i !== undefined && ts) arr[i] += by; };

  // Contas
  const accounts = [];
  let page;
  do {
    const r = await auth.listUsers(1000, page);
    for (const u of r.users) accounts.push({ uid: u.uid, created: Date.parse(u.metadata.creationTime) || 0, lastSignIn: Date.parse(u.metadata.lastSignInTime || "") || 0 });
    page = r.pageToken;
  } while (page);

  const [usersSnap, casasSnap, tokensSnap, subsSnap, paySnap, logSnap, secSnap] = await Promise.all([
    db.collection("users").get(),
    db.collection("casas").get(),
    db.collectionGroup("tokens").get(),
    db.collection("subscriptions").get(),
    db.collection("payments").get(),
    db.collection("eduzz_log").where("at", ">=", now - 7 * DAY).get(),
    db.collection("security_log").where("at", ">=", now - 7 * DAY).get(),
  ]);
  const users = new Map(usersSnap.docs.map((d) => [d.id, d.data()]));

  // Casas
  const houses = new Map();
  for (const d of casasSnap.docs) {
    const c = d.data();
    houses.set(d.id, {
      id: d.id.slice(0, 6).toUpperCase(), key: d.id, members: c.memberUids || [], people: (c.memberUids || []).length,
      plan: c.plan === "completo" ? (c.paidBy ? "pagante" : "cortesia") : num(c.trialEndsAt) > now ? "teste" : "gratis",
      created: num(c.createdAt), lastActive: num(c.lastActiveAt), trialEnds: num(c.trialEndsAt), paidSince: num(c.paidBy?.since),
      notif: 0, items7: 0,
    });
  }
  const memberOf = new Map();
  for (const h of houses.values()) for (const u of h.members) memberOf.set(u, h.key);

  const notifPeople = new Set();
  for (const d of tokensSnap.docs) {
    if (!inHouse(d.ref)) continue;
    const casaId = d.ref.parent.parent.id, t = d.data().tokens;
    if (Array.isArray(t) && t.length && memberOf.get(d.id) === casaId) { notifPeople.add(d.id); const h = houses.get(casaId); if (h) h.notif++; }
  }

  // Uso por dia (só datas)
  const usage = { events: zeros(), items: zeros(), bought: zeros(), choresDone: zeros(), notices: zeros() };
  for (const [col, created, extra] of [["events", "events"], ["shopping", "items", ["boughtAt", "bought"]], ["chores", null, ["doneAt", "choresDone"]], ["notices", "notices"]]) {
    const snap = await db.collectionGroup(col).select("createdAt", "boughtAt", "doneAt").get();
    for (const d of snap.docs) {
      if (!inHouse(d.ref)) continue;
      const v = d.data(), h = houses.get(d.ref.parent.parent.id);
      if (created && num(v.createdAt)) { bump(usage[created], v.createdAt); if (h && v.createdAt >= now - 7 * DAY) h.items7++; }
      if (extra && num(v[extra[0]])) { bump(usage[extra[1]], v[extra[0]]); if (h && v[extra[0]] >= now - 7 * DAY) h.items7++; }
    }
  }

  // Séries de cadastro, casas, pagamentos, assinaturas
  const signups = zeros(), housesCreated = zeros(), revenue = zeros(), newSubs = zeros(), cancels = zeros();
  for (const a of accounts) bump(signups, a.created);
  for (const h of houses.values()) bump(housesCreated, h.created);
  const payments = paySnap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => num(b.at) - num(a.at));
  for (const p of payments) bump(revenue, num(p.at), num(p.value));
  const subs = [];
  for (const d of subsSnap.docs) {
    const s = d.data(), hist = Array.isArray(s.history) ? s.history : [];
    let prev = null;
    for (const h of hist) {
      if (h.active && prev !== true) bump(newSubs, num(h.at));
      if (!h.active && prev === true) bump(cancels, num(h.at));
      prev = !!h.active;
    }
    let hasHouse = false;
    try { const u = await auth.getUserByEmail(d.id); hasHouse = memberOf.has(u.uid); } catch {}
    subs.push({ email: mask(d.id), active: !!s.active, since: num(hist.find((h) => h.active)?.at), updated: num(s.updatedAt), hasHouse, status: s.contractStatus ?? s.invoiceStatus ?? null });
  }

  // Métricas diárias (visitas, cliques, pessoas ativas)
  const metricDocs = await db.getAll(...days.map((k) => db.collection("metrics").doc(`d-${k}`)));
  const visits = zeros(), clicksStart = zeros(), clicksSubscribe = zeros(), appViews = zeros();
  const uidIndex = new Map(accounts.map((a, i) => [a.uid, i]));
  const activeIdx = days.map(() => []);
  metricDocs.forEach((d, i) => {
    if (!d.exists) return;
    const m = d.data();
    visits[i] = num(m.lp_view); clicksStart[i] = num(m.lp_cta_start); clicksSubscribe[i] = num(m.lp_cta_subscribe); appViews[i] = num(m.app_view);
    activeIdx[i] = (m.activeUids || []).map((u) => uidIndex.get(u)).filter((x) => x !== undefined);
  });
  const trackingSince = metricDocs.find((d) => d.exists)?.id?.slice(2) || null;

  // O que precisa de atenção
  const alerts = [];
  const endingSoon = [...houses.values()].filter((h) => h.plan === "teste" && h.trialEnds - now < 2 * DAY);
  if (endingSoon.length) alerts.push({ level: "info", title: `${endingSoon.length} casa(s) terminam o teste em até 2 dias`, text: "Bom momento para lembrar do plano completo." });
  const paidNoHouse = subs.filter((s) => s.active && !s.hasHouse);
  if (paidNoHouse.length) alerts.push({ level: "warn", title: `${paidNoHouse.length} assinatura(s) sem casa no app`, text: `Pagaram, mas ainda não há casa com esse e-mail Google: ${paidNoHouse.map((s) => s.email).join(", ")}. Vale chamar para criar a casa com o mesmo e-mail da compra.` });
  // Só conta envios com número de fatura de verdade (testes de URL e de segurança vêm sem fatura).
  const ignored = logSnap.docs.filter((d) => { const v = d.data(); return v.reason === "chave de origem diferente" && v.invoice && v.invoice !== "0"; }).length;
  if (ignored) alerts.push({ level: "warn", title: `${ignored} envio(s) da Eduzz recusados na semana`, text: "Chegaram com uma chave de origem diferente da configurada. Se não foi um teste, confira a EDUZZ_ORIGIN_SECRET no Netlify." });
  const badSig = logSnap.docs.filter((d) => { const v = d.data(); return v.source === "webhook" && v.reason === "assinatura inválida"; }).length;
  if (badSig) alerts.push({ level: "warn", title: `${badSig} evento(s) do webhook da Eduzz com assinatura inválida na semana`, text: "Foram ignorados. Confira se a EDUZZ_WEBHOOK_SECRET no Netlify é a mesma chave secreta mostrada na configuração do webhook na Eduzz e publique de novo." });
  if (!env("EDUZZ_WEBHOOK_SECRET")) alerts.push({ level: "todo", title: "Webhook de reforço da Eduzz (opcional)", text: "A entrega customizada já libera e bloqueia o plano. O webhook é uma segunda garantia para cancelamentos.", badge: "Falta ligar" });
  const denied = secSnap.docs.filter((d) => d.data().kind === "painel: acesso negado");
  if (denied.length) alerts.push({ level: "warn", title: `${denied.length} tentativa(s) de abrir o painel sem permissão na semana`, text: `Contas: ${[...new Set(denied.map((d) => d.data().email))].join(", ")}. O acesso foi negado. Se não reconhece, confira quem tem o link e mantenha a verificação em duas etapas ligada no Google e no Netlify.` });
  const backups = secSnap.docs.filter((d) => d.data().kind === "backup: falhou");
  if (backups.length) alerts.push({ level: "warn", title: "O backup semanal falhou", text: "Veja o log da função backup no Netlify." });
  const silent = [...houses.values()].filter((h) => h.people && !h.notif);
  if (silent.length) alerts.push({ level: "info", title: `${silent.length} casa(s) sem ninguém com notificação ativa`, text: "O app já mostra um lembrete na tela inicial. Para reforçar, mande no grupo da família ou das clientes o passo a passo com vídeo: mordomoapp.netlify.app/conheca#notificacoes" });

  return json({
    generatedAt: now, price: PRICE, days, trackingSince,
    daily: { signups, housesCreated, visits, clicksStart, clicksSubscribe, appViews, revenue, newSubs, cancels, ...usage },
    activeIdx,
    accounts: accounts.map((a) => ({ c: a.created, h: memberOf.has(a.uid) ? 1 : 0, n: notifPeople.has(a.uid) ? 1 : 0, s: Math.max(num(users.get(a.uid)?.lastSeenAt), a.lastSignIn) })),
    houses: [...houses.values()].map(({ key, members, ...h }) => h),
    subs: subs.sort((a, b) => b.updated - a.updated),
    payments: payments.slice(0, 200).map((p) => ({ at: num(p.at), value: num(p.value), email: mask(p.email), source: p.source })),
    alerts,
    config: { webhook: !!env("EDUZZ_WEBHOOK_SECRET"), checkout: !!env("EDUZZ_CHECKOUT_URL"), originSecret: !!env("EDUZZ_ORIGIN_SECRET") },
  });
};

export const config = { path: "/api/admin-stats", method: "GET", rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] } };
