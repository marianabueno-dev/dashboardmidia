/* Painel de gestão do Mordomo: login Google (só e-mails autorizados) + números de /api/admin-stats. */
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut, connectAuthEmulator, signInWithCredential } from "firebase/auth";

const CFG = self.FIREBASE_CONFIG || {};
const app = initializeApp(CFG);
const auth = getAuth(app);
auth.languageCode = "pt";
// Só nos testes locais (localhost com ?emu): login falso do emulador.
if (["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("emu")) {
  connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
  window.__emuLogin = (email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email.replace(/\W/g, ""), email, email_verified: true })));
}
const $ = (s) => document.querySelector(s);
const main = $("#main");
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
const money = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "—");
const dmy = (ts) => (ts ? new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—");
const ago = (ts) => {
  if (!ts) return "—";
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 60) return `há ${Math.max(m, 1)} min`;
  if (m < 1440) return `há ${Math.floor(m / 60)} h`;
  return `há ${Math.floor(m / 1440)} d`;
};
const PLAN = { pagante: "Assinante", cortesia: "Cortesia", teste: "Em teste", gratis: "Grátis" };

function gate(msg, btn = true) {
  main.innerHTML = `<section class="gate card"><h1>Painel do Mordomo</h1><p>${msg}</p>
    ${btn ? `<button class="btn" id="login">Entrar com Google</button>` : ""}</section>`;
  $("#login")?.addEventListener("click", async () => {
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    try { await signInWithPopup(auth, p); } catch (e) { if (e.code === "auth/popup-blocked") await signInWithRedirect(auth, p); }
  });
}

async function load() {
  main.innerHTML = `<p class="muted center">Carregando os números…</p>`;
  try {
    const t = await auth.currentUser.getIdToken();
    const r = await fetch("/api/admin-stats", { headers: { authorization: `Bearer ${t}` } });
    const d = await r.json();
    if (!r.ok) { gate(esc(d.error || "Não deu para carregar."), false); addLogout(); return; }
    render(d);
  } catch (e) { gate("Não deu para carregar. Confira a internet e tente de novo.", false); addLogout(); }
}
function addLogout() {
  main.insertAdjacentHTML("beforeend", `<p class="center"><button class="link" id="out">Sair</button></p>`);
  $("#out").addEventListener("click", () => signOut(auth));
}

/* ---------- gráficos ---------- */
function tile(label, value, sub) {
  return `<div class="tile"><span class="t-label">${label}</span><span class="t-value">${value}</span>${sub ? `<span class="t-sub">${sub}</span>` : ""}</div>`;
}
function funnel(steps) {
  const top = Math.max(1, ...steps.map((s) => s.value));
  return `<ol class="funnel">${steps.map((s, i) => {
    const prev = i ? steps[i - 1].value : null;
    return `<li><div class="f-head"><span>${esc(s.label)}${s.note ? ` <em>${esc(s.note)}</em>` : ""}</span><b>${fmt(s.value)}</b></div>
      <div class="f-track"><i style="width:${Math.max(s.value ? 1.5 : 0, (s.value / top) * 100)}%"></i></div>
      ${prev === null ? "" : s.value > prev ? `<span class="f-conv">inclui quem chegou por outros caminhos (link direto, WhatsApp)</span>` : `<span class="f-conv">${pct(s.value, prev)} da etapa anterior</span>`}</li>`;
  }).join("")}</ol>`;
}
function columns(id, days, values, unit, W = 720, H = 220) {
  const padL = 34, padB = 26, padT = 12;
  const max = Math.max(1, ...values);
  const step = Math.max(1, Math.ceil(max / 4));
  const yMax = step * 4;
  const bw = (W - padL) / values.length;
  const y = (v) => padT + (H - padT - padB) * (1 - v / yMax);
  let g = "";
  for (let v = 0; v <= yMax; v += step) g += `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${padL - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`;
  let bars = "", hits = "", labels = "";
  values.forEach((v, i) => {
    const x = padL + i * bw + 1, w = Math.max(2, bw - 2), top = y(v), base = y(0), r = Math.min(4, w / 2, base - top);
    if (v > 0) bars += `<path class="bar" d="M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z"/>`;
    hits += `<rect class="hit" x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT - padB}" data-i="${i}"/>`;
    const every = W < 500 ? 7 : 5, last = i === values.length - 1;
    if ((i % every === 0 && values.length - 1 - i >= every / 2) || last) labels += `<text x="${last ? W : padL + i * bw + bw / 2}" y="${H - 8}" class="ax" text-anchor="${last ? "end" : "middle"}">${days[i].slice(8)}/${days[i].slice(5, 7)}</text>`;
  });
  return `<div class="chart" id="${id}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${unit} por dia nos últimos 30 dias">${g}${bars}${labels}${hits}</svg><div class="tip" hidden></div></div>
    <details class="tbl"><summary>Ver tabela</summary><table><thead><tr><th>Dia</th><th>${unit}</th></tr></thead><tbody>${days.map((d, i) => `<tr><td>${d.slice(8)}/${d.slice(5, 7)}</td><td>${values[i]}</td></tr>`).join("")}</tbody></table></details>`;
}
function wireColumns(id, days, values, unit) {
  const el = $("#" + id), tip = el.querySelector(".tip");
  el.querySelectorAll(".hit").forEach((h) => {
    const show = () => {
      const i = +h.dataset.i, box = el.getBoundingClientRect(), hb = h.getBoundingClientRect();
      tip.innerHTML = `<b>${days[i].slice(8)}/${days[i].slice(5, 7)}</b> ${fmt(values[i])} ${unit.toLowerCase()}`;
      tip.hidden = false;
      tip.style.left = Math.min(box.width - 150, Math.max(0, hb.left - box.left + hb.width / 2 - 70)) + "px";
      el.querySelectorAll(".hit").forEach((x) => x.classList.toggle("on", x === h));
    };
    h.addEventListener("mouseenter", show); h.addEventListener("click", show);
  });
  el.addEventListener("mouseleave", () => { tip.hidden = true; el.querySelectorAll(".hit").forEach((x) => x.classList.remove("on")); });
}
function hbars(items) {
  const max = Math.max(1, ...items.map((i) => i[1]));
  return `<ul class="hbars">${items.map(([l, v]) => `<li><span>${esc(l)}</span><div class="f-track"><i style="width:${Math.max(v ? 1.5 : 0, (v / max) * 100)}%"></i></div><b>${fmt(v)}</b></li>`).join("")}</ul>`;
}

function render(d) {
  const T = d.totals, s = d.series;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  main.innerHTML = `
  <header class="head"><div><h1>Painel do Mordomo</h1><p class="muted">Atualizado ${new Date(d.generatedAt).toLocaleString("pt-BR")}</p></div>
    <div class="head-actions"><button class="btn ghost" id="reload">Atualizar</button><button class="link" id="out">Sair</button></div></header>

  <section class="tiles">
    ${tile("Contas criadas", fmt(T.contas), `+${fmt(T.contas7)} nos últimos 7 dias`)}
    ${tile("Casas", fmt(T.casas), `+${fmt(T.casas7)} nos últimos 7 dias · ${fmt(T.pessoasEmCasas)} pessoas`)}
    ${tile("Pessoas ativas na semana", fmt(T.ativos7), `${fmt(T.ativos1)} hoje · ${fmt(T.ativos30)} no mês`)}
    ${tile("Casas ativas na semana", fmt(T.casasAtivas7), `de ${fmt(T.casas)} casas`)}
    ${tile("Assinantes", fmt(d.plans.pagante), `${money(T.receitaMensal)} por mês`)}
    ${tile("Casas em teste", fmt(d.plans.teste), d.trialConversion === null ? "nenhum teste terminou ainda" : `${pct(d.plans.pagante, d.trialEnded)} assinam ao fim do teste`)}
  </section>

  <section class="grid2">
    <div class="card"><h2>Funil de pessoas</h2><p class="muted small">De quem visita a página até quem ativa as notificações.${d.trackingSince ? "" : " As visitas começam a ser contadas a partir de hoje."}</p>${funnel(d.funnelPeople)}</div>
    <div class="card"><h2>Funil de casas</h2><p class="muted small">Da casa criada até a assinatura.</p>${funnel(d.funnelHouses)}
      <div class="plans">${["pagante", "teste", "gratis", "cortesia"].map((k) => `<span class="plan-chip"><b>${fmt(d.plans[k])}</b> ${PLAN[k]}</span>`).join("")}</div></div>
  </section>

  <section class="card"><div class="card-h"><h2>Novas contas por dia</h2><span class="muted small">${fmt(sum(s.signups))} nos últimos 30 dias</span></div><div class="chart-slot" data-chart="signups"></div></section>
  <section class="grid2">
    <div class="card"><div class="card-h"><h2>Visitas à página de vendas</h2><span class="muted small">${fmt(sum(s.visits))} em 30 dias</span></div><div class="chart-slot" data-chart="visits"></div>
      <p class="muted small">Cliques em “Assinar” na página: <b>${fmt(d.clicksSubscribe)}</b> · Aberturas da tela de entrada do app: <b>${fmt(d.appViews)}</b></p></div>
    <div class="card"><h2>Uso nos últimos 7 dias</h2><p class="muted small">Tudo que foi criado ou concluído em todas as casas.</p>
      ${hbars([["Compromissos criados", d.usage7.compromissos], ["Itens colocados na lista", d.usage7.itensNaLista], ["Compras marcadas", d.usage7.comprasFeitas], ["Tarefas concluídas", d.usage7.tarefasFeitas], ["Avisos publicados", d.usage7.avisos]])}</div>
  </section>

  <section class="card"><div class="card-h"><h2>Casas</h2><span class="muted small">Sem nomes nem conteúdo, só números · mais recentes primeiro</span></div>
    <div class="table-wrap"><table class="houses"><thead><tr><th>Casa</th><th>Pessoas</th><th>Plano</th><th>Criada</th><th>Última atividade</th><th>Com notificação</th><th>Ações em 7 dias</th></tr></thead>
    <tbody>${d.houses.map((h) => `<tr><td class="mono">#${esc(h.id)}</td><td>${h.people}</td><td><span class="pill p-${esc(h.plan)}">${PLAN[h.plan] || esc(h.plan)}</span></td><td>${dmy(h.createdAt)}</td><td>${ago(h.lastActiveAt)}</td><td>${h.notif} de ${h.people}</td><td>${h.items7}</td></tr>`).join("") || `<tr><td colspan="7" class="muted">Nenhuma casa ainda.</td></tr>`}</tbody></table></div>
  </section>
  <p class="muted small center">“Ativa” = abriu o app ou fez login no período. Visitas e cliques da página de vendas são contados sem dados pessoais.</p>`;
  const charts = { signups: ["c-signups", s.signups, "Contas"], visits: ["c-visits", s.visits, "Visitas"] };
  const draw = () => document.querySelectorAll(".chart-slot").forEach((slot) => {
    const [id, vals, unit] = charts[slot.dataset.chart];
    const w = Math.max(280, Math.round(slot.clientWidth));
    slot.innerHTML = columns(id, s.days, vals, unit, w, w < 500 ? 200 : 240);
    wireColumns(id, s.days, vals, unit);
  });
  draw();
  let rt; window.onresize = () => { clearTimeout(rt); rt = setTimeout(draw, 150); };
  $("#reload").addEventListener("click", load);
  $("#out").addEventListener("click", () => signOut(auth));
}

getRedirectResult(auth).catch(() => {});
onAuthStateChanged(auth, (u) => { if (u) load(); else gate("Entre com a conta Google autorizada para ver os números."); });
