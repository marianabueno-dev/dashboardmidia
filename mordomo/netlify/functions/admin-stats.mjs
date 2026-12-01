/*
 * GET /api/admin-stats — números do painel de gestão.
 * Só para os e-mails da variável ADMIN_EMAILS (separados por vírgula), com login Google verificado.
 * Não lê o conteúdo das casas (textos), só contagens, datas e plano. As casas aparecem sem nome.
 */
import { firebase, json } from "../../server/admin.mjs";

const env = (k) => globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "";
const DAY = 86400000;
const PRICE = 19.9;
const dayKey = (ts) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const inHouse = (ref) => ref.parent?.parent?.parent?.id === "casas"; // casas/{id}/{col}/{doc}

export default async (req) => {
  let fb;
  try { fb = firebase(); } catch (e) { return json({ error: e.message }, 500); }
  if (!fb) return json({ error: "Firebase não configurado" }, 503);
  const { db, auth } = fb;

  let user;
  try { user = await auth.verifyIdToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")); }
  catch { return json({ error: "Faça login." }, 401); }
  const admins = env("ADMIN_EMAILS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!user.email_verified || !admins.includes(String(user.email || "").toLowerCase())) return json({ error: "Acesso só para a administração do Mordomo." }, 403);

  const now = Date.now();
  const since7 = now - 7 * DAY;

  // Contas (Firebase Auth)
  const accounts = [];
  let page;
  do {
    const r = await auth.listUsers(1000, page);
    for (const u of r.users) {
      accounts.push({ uid: u.uid, created: Date.parse(u.metadata.creationTime) || 0, lastSignIn: Date.parse(u.metadata.lastSignInTime || "") || 0 });
    }
    page = r.pageToken;
  } while (page);

  const [usersSnap, casasSnap, tokensSnap, subsSnap] = await Promise.all([
    db.collection("users").get(),
    db.collection("casas").get(),
    db.collectionGroup("tokens").get(),
    db.collection("subscriptions").get(),
  ]);
  const users = new Map(usersSnap.docs.map((d) => [d.id, d.data()]));

  // Casas
  const houses = new Map();
  for (const d of casasSnap.docs) {
    const c = d.data();
    houses.set(d.id, {
      id: d.id, people: (c.memberUids || []).length, memberUids: c.memberUids || [],
      plan: c.plan === "completo" ? (c.paidBy ? "pagante" : "cortesia") : num(c.trialEndsAt) > now ? "teste" : "gratis",
      createdAt: num(c.createdAt), lastActiveAt: num(c.lastActiveAt), notif: 0, items7: 0,
    });
  }
  const memberOf = new Map();
  for (const h of houses.values()) for (const u of h.memberUids) memberOf.set(u, h.id);

  // Notificações ativas (pessoas com pelo menos um aparelho cadastrado, que ainda estão na casa)
  const notifPeople = new Set();
  for (const d of tokensSnap.docs) {
    if (!inHouse(d.ref)) continue;
    const casaId = d.ref.parent.parent.id, t = d.data().tokens;
    if (Array.isArray(t) && t.length && memberOf.get(d.id) === casaId) { notifPeople.add(d.id); const h = houses.get(casaId); if (h) h.notif++; }
  }

  // Uso nos últimos 7 dias (só datas, nunca o texto)
  const usage = { compromissos: 0, itensNaLista: 0, comprasFeitas: 0, tarefasFeitas: 0, avisos: 0 };
  for (const [col, key, extra] of [["events", "compromissos"], ["shopping", "itensNaLista", ["boughtAt", "comprasFeitas"]], ["chores", null, ["doneAt", "tarefasFeitas"]], ["notices", "avisos"]]) {
    const snap = await db.collectionGroup(col).select("createdAt", "boughtAt", "doneAt").get();
    for (const d of snap.docs) {
      if (!inHouse(d.ref)) continue;
      const v = d.data(), h = houses.get(d.ref.parent.parent.id);
      if (key && num(v.createdAt) >= since7) { usage[key]++; if (h) h.items7++; }
      if (extra && num(v[extra[0]]) >= since7) { usage[extra[1]]++; if (h) h.items7++; }
    }
  }

  // Atividade das pessoas: última abertura do app (users.lastSeenAt) ou último login
  const lastActive = (a) => Math.max(num(users.get(a.uid)?.lastSeenAt), a.lastSignIn);
  const activeWithin = (days) => accounts.filter((a) => lastActive(a) >= now - days * DAY).length;

  // Planos
  const plans = { pagante: 0, cortesia: 0, teste: 0, gratis: 0 };
  for (const h of houses.values()) plans[h.plan]++;
  const trialEnded = plans.pagante + plans.gratis;

  // Séries diárias (30 dias, horário de São Paulo)
  const days = [];
  for (let i = 29; i >= 0; i--) days.push(dayKey(now - i * DAY));
  const signupsByDay = Object.fromEntries(days.map((k) => [k, 0]));
  for (const a of accounts) { const k = dayKey(a.created); if (k in signupsByDay) signupsByDay[k]++; }
  const housesByDay = Object.fromEntries(days.map((k) => [k, 0]));
  for (const h of houses.values()) { const k = dayKey(h.createdAt); if (k in housesByDay) housesByDay[k]++; }
  const metricDocs = await db.getAll(...days.map((k) => db.collection("metrics").doc(`d-${k}`)));
  const visitsByDay = {}, totals = { lp_view: 0, lp_cta_start: 0, lp_cta_subscribe: 0, app_view: 0 };
  metricDocs.forEach((d, i) => { const m = d.exists ? d.data() : {}; visitsByDay[days[i]] = num(m.lp_view); for (const k in totals) totals[k] += num(m[k]); });
  const firstMetric = metricDocs.find((d) => d.exists)?.id?.slice(2) || null;

  const peopleInHouse = [...memberOf.keys()].length;
  return json({
    generatedAt: now,
    totals: {
      contas: accounts.length,
      contas7: accounts.filter((a) => a.created >= since7).length,
      casas: houses.size,
      casas7: [...houses.values()].filter((h) => h.createdAt >= since7).length,
      pessoasEmCasas: peopleInHouse,
      ativos1: activeWithin(1), ativos7: activeWithin(7), ativos30: activeWithin(30),
      casasAtivas7: [...houses.values()].filter((h) => h.lastActiveAt >= since7 || h.items7 > 0).length,
      notificacoesAtivas: notifPeople.size,
      assinaturasAtivas: subsSnap.docs.filter((d) => d.data().active).length,
      receitaMensal: Math.round(plans.pagante * PRICE * 100) / 100,
    },
    plans, trialConversion: trialEnded ? plans.pagante / trialEnded : null, trialEnded,
    funnelPeople: [
      { label: "Visitas à página de vendas", value: totals.lp_view, note: "últimos 30 dias" },
      { label: "Cliques em “Começar grátis”", value: totals.lp_cta_start, note: "últimos 30 dias" },
      { label: "Contas criadas", value: accounts.length },
      { label: "Pessoas em uma casa", value: peopleInHouse },
      { label: "Com notificações ativas", value: notifPeople.size },
    ],
    funnelHouses: [
      { label: "Casas criadas", value: houses.size },
      { label: "Com 2 pessoas ou mais", value: [...houses.values()].filter((h) => h.people >= 2).length },
      { label: "Usaram nos últimos 7 dias", value: [...houses.values()].filter((h) => h.lastActiveAt >= since7 || h.items7 > 0).length },
      { label: "Assinantes", value: plans.pagante },
    ],
    usage7: usage,
    series: { days, signups: days.map((k) => signupsByDay[k]), houses: days.map((k) => housesByDay[k]), visits: days.map((k) => visitsByDay[k] || 0) },
    clicksSubscribe: totals.lp_cta_subscribe, appViews: totals.app_view, trackingSince: firstMetric,
    houses: [...houses.values()]
      .sort((a, b) => Math.max(b.lastActiveAt, b.createdAt) - Math.max(a.lastActiveAt, a.createdAt))
      .slice(0, 60)
      .map((h) => ({ id: h.id.slice(0, 6).toUpperCase(), people: h.people, plan: h.plan, createdAt: h.createdAt, lastActiveAt: h.lastActiveAt, notif: h.notif, items7: h.items7 })),
  });
};

export const config = { path: "/api/admin-stats", method: "GET" };
