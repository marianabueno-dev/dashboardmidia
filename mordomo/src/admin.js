/* Painel de gestão do Mordomo. Login Google (só ADMIN_EMAILS) + dados de /api/admin-stats, recortados no navegador. */
import { initializeApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut,
  connectAuthEmulator, signInWithCredential,
} from "firebase/auth";

const app = initializeApp(self.FIREBASE_CONFIG || {});
const auth = getAuth(app);
auth.languageCode = "pt";
if (["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("emu")) {
  connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
  window.__emuLogin = (email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email.replace(/\W/g, ""), email, email_verified: true })));
}

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
const money = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct1 = (a, b) => (b ? (Math.round((a / b) * 1000) / 10).toLocaleString("pt-BR") + "%" : null);
const dm = (k) => `${k.slice(8)}/${k.slice(5, 7)}`;
const dmyTs = (ts) => (ts ? new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—");
const ago = (ts) => {
  if (!ts) return "—";
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 60) return `há ${Math.max(m, 1)} min`;
  if (m < 1440) return `há ${Math.floor(m / 60)} h`;
  return `há ${Math.floor(m / 1440)} d`;
};
const sum = (a) => a.reduce((x, y) => x + y, 0);
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const PLAN = { pagante: "Assinante", cortesia: "Cortesia", teste: "Em teste", gratis: "Grátis" };
const ICON = {
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  bars: '<path d="M5 20V11M10 20V5M15 20v-6M20 20V9M3 20h18"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><path d="M15.8 5.6a3 3 0 0 1 0 5.8M17.6 14.4a5 5 0 0 1 3 5.1"/>',
  funnel: '<path d="M4 5h16l-6 7v6l-4 2v-8z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  house: '<path d="M4 11 12 4l8 7v8.5H4z"/><path d="M10 19.5v-5h4v5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  view: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  chev: '<path d="m9.5 18 6-6-6-6"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
};
const ic = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const BELL_LOGO = '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><g fill="#fff"><circle cx="12" cy="7.3" r="1.35"/><rect x="11.35" y="7.6" width="1.3" height="2.4"/><path d="M4.6 17.2a7.4 7.4 0 0 1 14.8 0z"/><rect x="3.4" y="17" width="17.2" height="1.7" rx=".85"/><rect x="11" y="18.4" width="2" height="1.4"/><rect x="2.8" y="19.6" width="18.4" height="2.1" rx="1.05"/></g><path d="M12 1.6v2.2M6.3 3.7l1.5 1.4M17.7 3.7l-1.5 1.4" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/></svg>';

/* ---------- estado ---------- */
const SECTIONS = [
  { id: "visao-geral", label: "Visão geral", icon: "grid" },
  { group: "Vendas" }, { id: "faturamento", label: "Faturamento", icon: "bars" }, { id: "assinantes", label: "Assinantes", icon: "users" },
  { group: "Marketing" }, { id: "funil", label: "Funil", icon: "funnel" }, { id: "visitas", label: "Visitas", icon: "eye" },
  { group: "Produto" }, { id: "uso", label: "Uso do app", icon: "phone" }, { id: "casas", label: "Casas", icon: "house" },
  { group: "Configurações" }, { id: "integracoes", label: "Integrações", icon: "link" },
];
const PERIODS = [["hoje", "Hoje"], ["7d", "7 dias"], ["30d", "30 dias"], ["mes", "Mês atual"], ["mes-ant", "Mês anterior"]];
const S = { data: null, section: "visao-geral", period: lsGet("adm.period") || "30d", drawer: false, loading: false, error: "" };
const root = document.getElementById("root");

/* ---------- períodos ---------- */
function range() {
  const days = S.data.days, last = days.length - 1, today = days[last];
  const monthStart = (k) => days.findIndex((d) => d.slice(0, 7) === k.slice(0, 7));
  let a, b, label;
  if (S.period === "hoje") { a = b = last; label = "dia anterior"; }
  else if (S.period === "7d") { a = last - 6; b = last; label = "7 dias anteriores"; }
  else if (S.period === "30d") { a = last - 29; b = last; label = "30 dias anteriores"; }
  else if (S.period === "mes") { a = monthStart(today); b = last; label = "mesmo número de dias do mês anterior"; }
  else {
    const prevMonthDay = days[monthStart(today) - 1];
    a = monthStart(prevMonthDay); b = monthStart(today) - 1; label = "mês antes dele";
  }
  const len = b - a + 1;
  let pa = a - len, pb = a - 1;
  if (S.period === "mes-ant") { const pm = days[a - 1]; if (pm) { pa = monthStart(pm); pb = a - 1; } }
  if (S.period === "mes") { const pm = days[a - 1]; if (pm) { pa = monthStart(pm); pb = Math.min(pa + len - 1, a - 1); } }
  return { a: Math.max(0, a), b, pa: Math.max(0, pa), pb: Math.max(-1, pb), label, partial: pa < 0, untilNow: b === last };
}
const slice = (arr, a, b) => (b < a ? [] : arr.slice(a, b + 1));
const inPeriod = (ts, R) => { const k = new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }); return k >= S.data.days[R.a] && k <= S.data.days[R.b]; };
const inPrev = (ts, R) => { if (R.pb < R.pa) return false; const k = new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }); return k >= S.data.days[R.pa] && k <= S.data.days[R.pb]; };
const uniqueActive = (a, b) => { const s = new Set(); for (let i = a; i <= b; i++) for (const x of S.data.activeIdx[i] || []) s.add(x); return s.size; };

/* ---------- componentes ---------- */
function delta(cur, prev, { money: isMoney = false, invert = false } = {}) {
  const d = cur - prev;
  if (!d) return `<span class="chip eq">= igual ao período anterior</span>`;
  const good = invert ? d < 0 : d > 0;
  return `<span class="chip ${good ? "up" : "down"}">${d > 0 ? "▲ +" : "▼ −"}${isMoney ? money(Math.abs(d)) : fmt(Math.abs(d))}</span>`;
}
function spark(values) {
  if (!values.length || values.every((v) => !v)) return `<div class="spark empty"></div>`;
  const W = 220, H = 48, max = Math.max(...values, 1), n = Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => [(i / n) * W, H - 4 - (v / max) * (H - 10)]);
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join("");
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="sp-area" d="${line}L${W},${H}L0,${H}Z"/><path class="sp-line" d="${line}"/></svg>`;
}
function card(label, value, opts = {}) {
  return `<article class="kpi"><span class="k-label">${label}</span><span class="k-value">${value}</span>${opts.chip || ""}${opts.sub ? `<span class="k-sub">${opts.sub}</span>` : ""}${opts.spark || ""}</article>`;
}
function columns(id, R, values, unit, { isMoney = false, empty = "Nada no período." } = {}) {
  const days = slice(S.data.days, R.a, R.b), vals = slice(values, R.a, R.b);
  if (!vals.some((v) => v)) return `<div class="empty-box">${esc(empty)}</div>`;
  return `<div class="chart" id="${id}" data-unit="${esc(unit)}" data-money="${isMoney ? 1 : ""}" data-days="${days.join(",")}" data-values="${vals.join(",")}"></div>
    <details class="tbl"><summary>Ver tabela</summary><div class="tbl-wrap"><table><thead><tr><th>Dia</th><th>${esc(unit)}</th></tr></thead><tbody>${days.map((d, i) => `<tr><td>${dm(d)}</td><td>${isMoney ? money(vals[i]) : fmt(vals[i])}</td></tr>`).join("")}</tbody></table></div></details>`;
}
function drawCharts() {
  document.querySelectorAll(".chart").forEach((el) => {
    const days = el.dataset.days.split(","), vals = el.dataset.values.split(",").map(Number), unit = el.dataset.unit, isMoney = !!el.dataset.money;
    const W = Math.max(280, Math.round(el.clientWidth)), H = W < 520 ? 190 : 230, padL = isMoney ? 64 : 34, padB = 26, padT = 10;
    const max = Math.max(...vals, 1), rawStep = max / 4, mag = Math.pow(10, Math.floor(Math.log10(rawStep || 1)));
    const step = Math.max(isMoney ? 1 : 1, Math.ceil(rawStep / mag) * mag), yMax = step * 4;
    const bw = (W - padL) / vals.length, y = (v) => padT + (H - padT - padB) * (1 - v / yMax);
    let g = "", bars = "", hits = "", labels = "";
    for (let v = 0; v <= yMax + 1e-9; v += step) g += `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${padL - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${isMoney ? "R$ " + fmt(v) : fmt(v)}</text>`;
    const every = Math.max(1, Math.ceil(vals.length / (W < 520 ? 5 : 8)));
    vals.forEach((v, i) => {
      const x = padL + i * bw + 1, w = Math.max(2, bw - 2), top = y(v), base = y(0), r = Math.min(4, w / 2, base - top);
      if (v > 0) bars += `<path class="bar" d="M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z"/>`;
      hits += `<rect class="hit" x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT - padB}" data-i="${i}"/>`;
      const last = i === vals.length - 1;
      if ((i % every === 0 && vals.length - 1 - i >= every / 2) || last) labels += `<text x="${last ? W : padL + i * bw + bw / 2}" y="${H - 7}" class="ax" text-anchor="${last ? "end" : "middle"}">${dm(days[i])}</text>`;
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(unit)} por dia">${g}${bars}${labels}${hits}</svg><div class="tip" hidden></div>`;
    const tip = el.querySelector(".tip");
    el.querySelectorAll(".hit").forEach((h) => {
      const show = () => {
        const i = +h.dataset.i, box = el.getBoundingClientRect(), hb = h.getBoundingClientRect();
        tip.innerHTML = `<b>${dm(days[i])}</b> · ${isMoney ? money(vals[i]) : fmt(vals[i]) + " " + esc(unit.toLowerCase())}`;
        tip.hidden = false;
        tip.style.left = Math.min(box.width - 170, Math.max(0, hb.left - box.left + hb.width / 2 - 80)) + "px";
        el.querySelectorAll(".hit").forEach((x) => x.classList.toggle("on", x === h));
      };
      h.addEventListener("mouseenter", show); h.addEventListener("click", show);
    });
    el.addEventListener("mouseleave", () => { tip.hidden = true; el.querySelectorAll(".hit").forEach((x) => x.classList.remove("on")); });
  });
}
function funnel(steps) {
  const top = steps[0].value;
  const max = Math.max(1, ...steps.map((s) => s.value));
  return `<ol class="funnel">${steps.map((s, i) => {
    const prev = i ? steps[i - 1].value : null;
    let note = "topo do funil";
    if (i) note = prev === 0 ? "sem base (etapa anterior zerada)" : s.value > prev ? "inclui quem chegou por outros caminhos" : `${pct1(s.value, prev)} da anterior${top ? ` · ${pct1(s.value, top)} do topo` : ""}`;
    return `<li><div class="f-head"><span>${esc(s.label)}${s.hint ? `<em>${esc(s.hint)}</em>` : ""}</span><b>${fmt(s.value)}</b></div>
      <div class="f-track"><i style="width:${s.value ? Math.max(1.2, (s.value / max) * 100) : 0}%"></i></div><span class="f-note">${note}</span></li>`;
  }).join("")}</ol>`;
}
function hbars(items) {
  const max = Math.max(1, ...items.map((i) => i[1]));
  return `<ul class="hbars">${items.map(([l, v]) => `<li><span>${esc(l)}</span><div class="f-track"><i style="width:${v ? Math.max(1.2, (v / max) * 100) : 0}%"></i></div><b>${fmt(v)}</b></li>`).join("")}</ul>`;
}
function table(cols, rows, empty) {
  return `<div class="tbl-wrap"><table class="data"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.join("") : `<tr><td colspan="${cols.length}" class="muted">${esc(empty)}</td></tr>`}</tbody></table></div>`;
}
const panel = (title, body, right = "") => `<section class="panel"><div class="p-head"><h2>${title}</h2>${right ? `<span class="muted">${right}</span>` : ""}</div>${body}</section>`;

/* ---------- seções ---------- */
function rangeText(R) {
  const d = S.data.days;
  const main = R.a === R.b ? dm(d[R.a]) : `${dm(d[R.a])} a ${dm(d[R.b])}`;
  return `${main}${R.untilNow ? ", até agora" : ""}, comparado com ${R.label}${R.partial ? " (dados anteriores parciais)" : ""}`;
}
const per = (arr, R) => sum(slice(arr, R.a, R.b));
const perPrev = (arr, R) => sum(slice(arr, R.pa, R.pb));

function secOverview(R) {
  const D = S.data.daily, activeSubs = S.data.subs.filter((s) => s.active).length;
  const rev = per(D.revenue, R), revP = perPrev(D.revenue, R);
  const subsDelta = per(D.newSubs, R) - per(D.cancels, R);
  const act = uniqueActive(R.a, R.b), actP = R.pb >= R.pa ? uniqueActive(R.pa, R.pb) : 0;
  const pagantes = S.data.houses.filter((h) => h.plan === "pagante").length;
  const alerts = S.data.alerts;
  return `<div class="kpis">
      ${card("Faturamento do período", money(rev), { chip: delta(rev, revP, { money: true }), spark: spark(slice(D.revenue, R.a, R.b)) })}
      ${card("Assinantes ativos", fmt(activeSubs), { chip: subsDelta ? delta(subsDelta, 0) : `<span class="chip eq">nenhuma mudança no período</span>`, sub: `${money(pagantes * S.data.price)} por mês recorrente` })}
      ${card("Cadastros", fmt(per(D.signups, R)), { chip: delta(per(D.signups, R), perPrev(D.signups, R)), spark: spark(slice(D.signups, R.a, R.b)) })}
      ${card("Casas criadas", fmt(per(D.housesCreated, R)), { chip: delta(per(D.housesCreated, R), perPrev(D.housesCreated, R)), spark: spark(slice(D.housesCreated, R.a, R.b)) })}
      ${card("Pessoas ativas", fmt(act), { chip: delta(act, actP), sub: "abriram o app no período", spark: spark(slice(S.data.activeIdx.map((x) => x.length), R.a, R.b)) })}
      ${card("Visitas à página de vendas", fmt(per(D.visits, R)), { chip: delta(per(D.visits, R), perPrev(D.visits, R)), spark: spark(slice(D.visits, R.a, R.b)) })}
    </div>
    ${panel("Faturamento por dia", columns("ch-rev", R, D.revenue, "Faturamento", { isMoney: true, empty: "Nenhum pagamento recebido no período." }), money(rev))}
    ${panel(`O que precisa da sua atenção`, alerts.length ? `<ul class="alerts">${alerts.map((a) => `<li class="al-${esc(a.level)}"><div><b>${esc(a.title)}</b><p>${esc(a.text)}</p></div>${a.badge ? `<span class="badge">${esc(a.badge)}</span>` : ""}</li>`).join("")}</ul>` : `<div class="empty-box">Tudo em dia por aqui.</div>`, String(alerts.length))}
    <h3 class="more-h">Ver mais</h3>
    <div class="more">${SECTIONS.filter((s) => s.id && s.id !== "visao-geral").map((s) => `<a href="#${s.id}" class="more-item">${ic(s.icon)}<span>${s.label}</span>${ic("chev", 18)}</a>`).join("")}</div>`;
}
function secRevenue(R) {
  const D = S.data.daily, rev = per(D.revenue, R), pays = S.data.payments.filter((p) => inPeriod(p.at, R));
  const pagantes = S.data.houses.filter((h) => h.plan === "pagante").length;
  return `<div class="kpis">
      ${card("Faturamento do período", money(rev), { chip: delta(rev, perPrev(D.revenue, R), { money: true }), spark: spark(slice(D.revenue, R.a, R.b)) })}
      ${card("Receita recorrente (MRR)", money(pagantes * S.data.price), { sub: `${fmt(pagantes)} casa(s) × ${money(S.data.price)}` })}
      ${card("Pagamentos", fmt(pays.length), { chip: delta(pays.length, S.data.payments.filter((p) => inPrev(p.at, R)).length) })}
      ${card("Ticket médio", pays.length ? money(rev / pays.length) : "—", { sub: "por pagamento no período" })}
    </div>
    ${panel("Faturamento por dia", columns("ch-rev", R, D.revenue, "Faturamento", { isMoney: true, empty: "Nenhum pagamento recebido no período." }), money(rev))}
    ${panel("Pagamentos", table(["Data", "Valor", "Cliente", "Origem"], pays.map((p) => `<tr><td>${dmyTs(p.at)}</td><td>${money(p.value)}</td><td class="mono">${esc(p.email)}</td><td>${p.source === "eduzz-webhook" ? "Webhook" : "Entrega Eduzz"}</td></tr>`), "Nenhum pagamento no período."), "e-mails mascarados")}`;
}
function secSubs(R) {
  const D = S.data.daily, subs = S.data.subs, active = subs.filter((s) => s.active).length;
  const plans = S.data.houses.reduce((o, h) => ((o[h.plan] = (o[h.plan] || 0) + 1), o), {});
  const ended = (plans.pagante || 0) + (plans.gratis || 0);
  return `<div class="kpis">
      ${card("Assinantes ativos", fmt(active), { sub: `${fmt(subs.length)} assinatura(s) já registradas` })}
      ${card("Novas assinaturas", fmt(per(D.newSubs, R)), { chip: delta(per(D.newSubs, R), perPrev(D.newSubs, R)), spark: spark(slice(D.newSubs, R.a, R.b)) })}
      ${card("Cancelamentos e atrasos", fmt(per(D.cancels, R)), { chip: delta(per(D.cancels, R), perPrev(D.cancels, R), { invert: true }) })}
      ${card("Conversão do teste", ended ? pct1(plans.pagante || 0, ended) : "—", { sub: ended ? `${fmt(plans.pagante || 0)} de ${fmt(ended)} casas que terminaram o teste` : "nenhum teste terminou ainda" })}
    </div>
    ${panel("Casas por plano", hbars([["Assinantes", plans.pagante || 0], ["Em teste", plans.teste || 0], ["Grátis (teste acabou)", plans.gratis || 0], ["Cortesia", plans.cortesia || 0]]))}
    ${panel("Assinaturas", table(["Cliente", "Situação", "Desde", "Última mudança", "Casa no app"], subs.map((s) => `<tr><td class="mono">${esc(s.email)}</td><td><span class="pill ${s.active ? "p-on" : "p-off"}">${s.active ? "Ativa" : "Encerrada"}</span></td><td>${dmyTs(s.since)}</td><td>${dmyTs(s.updated)}</td><td>${s.hasHouse ? "Sim" : `<span class="warn-t">Ainda não</span>`}</td></tr>`), "Nenhuma assinatura ainda."), "e-mails mascarados")}`;
}
function secFunnel(R) {
  const D = S.data.daily, acc = S.data.accounts.filter((a) => inPeriod(a.c, R));
  const hs = S.data.houses.filter((h) => inPeriod(h.created, R));
  const now = Date.now();
  return `<div class="kpis">
      ${card("Visitas à página", fmt(per(D.visits, R)), { sub: "página /conheca" })}
      ${card("Cadastros", fmt(acc.length), { sub: "contas criadas no período" })}
      ${card("Casas criadas", fmt(hs.length), { sub: `${fmt(hs.filter((h) => h.people >= 2).length)} com 2+ pessoas` })}
      ${card("Assinantes vindos dessas casas", fmt(hs.filter((h) => h.plan === "pagante").length), { sub: pct1(hs.filter((h) => h.plan === "pagante").length, hs.length) ? `${pct1(hs.filter((h) => h.plan === "pagante").length, hs.length)} das casas` : "—" })}
    </div>
    ${panel("Pessoas", funnel([
      { label: "Visitas à página de vendas", value: per(D.visits, R) },
      { label: "Cliques em “Começar grátis”", value: per(D.clicksStart, R) },
      { label: "Contas criadas", value: acc.length },
      { label: "Entraram em uma casa", value: acc.filter((a) => a.h).length },
      { label: "Ativaram as notificações", value: acc.filter((a) => a.n).length },
    ]), "da visita às notificações")}
    ${(() => {
      // Cada etapa é contada dentro da anterior.
      const used = hs.filter((h) => h.lastActive >= now - 7 * 86400000 || h.items7 > 0);
      const family = used.filter((h) => h.people >= 2);
      return panel("Casas", funnel([
        { label: "Casas criadas", value: hs.length },
        { label: "Usaram nos últimos 7 dias", value: used.length },
        { label: "Com 2 pessoas ou mais", value: family.length },
        { label: "Assinaram", value: family.filter((h) => h.plan === "pagante").length },
      ]), "da casa criada à assinatura");
    })()}
    ${S.data.trackingSince ? "" : `<p class="muted small">As visitas e os cliques começaram a ser contados agora; o funil fica mais preciso com o tempo.</p>`}`;
}
function secVisits(R) {
  const D = S.data.daily, v = per(D.visits, R), c = per(D.clicksStart, R), cs = per(D.clicksSubscribe, R);
  return `<div class="kpis">
      ${card("Visitas à página de vendas", fmt(v), { chip: delta(v, perPrev(D.visits, R)), spark: spark(slice(D.visits, R.a, R.b)) })}
      ${card("Cliques em “Começar grátis”", fmt(c), { chip: delta(c, perPrev(D.clicksStart, R)), sub: v ? `${pct1(c, v)} das visitas` : "" })}
      ${card("Cliques em “Assinar”", fmt(cs), { chip: delta(cs, perPrev(D.clicksSubscribe, R)), sub: v ? `${pct1(cs, v)} das visitas` : "" })}
      ${card("Aberturas da tela de entrada", fmt(per(D.appViews, R)), { chip: delta(per(D.appViews, R), perPrev(D.appViews, R)), sub: "pessoas ainda sem login no app" })}
    </div>
    ${panel("Visitas por dia", columns("ch-vis", R, D.visits, "Visitas", { empty: "Nenhuma visita registrada no período." }), fmt(v))}
    ${panel("Cliques em “Começar grátis” por dia", columns("ch-clk", R, D.clicksStart, "Cliques", { empty: "Nenhum clique registrado no período." }), fmt(c))}
    <p class="muted small">Contagem anônima, sem cookies. ${S.data.trackingSince ? `Desde ${dm(S.data.trackingSince)}.` : "Começou a contar agora."}</p>`;
}
function secUsage(R) {
  const D = S.data.daily, last = S.data.days.length - 1;
  const acc = S.data.accounts, inHouse = acc.filter((a) => a.h).length, withN = acc.filter((a) => a.n).length;
  const actions = D.events.map((_, i) => D.events[i] + D.items[i] + D.bought[i] + D.choresDone[i] + D.notices[i]);
  return `<div class="kpis">
      ${card("Ativas hoje", fmt(uniqueActive(last, last)), { sub: "abriram o app" })}
      ${card("Ativas em 7 dias", fmt(uniqueActive(Math.max(0, last - 6), last)))}
      ${card("Ativas em 30 dias", fmt(uniqueActive(Math.max(0, last - 29), last)))}
      ${card("Com notificações ativas", fmt(withN), { sub: inHouse ? `${pct1(withN, inHouse)} de quem está numa casa` : "" })}
    </div>
    ${panel("Pessoas ativas por dia", columns("ch-act", R, S.data.activeIdx.map((x) => x.length), "Pessoas", { empty: "Ninguém abriu o app no período (ou ainda não estava sendo contado)." }))}
    ${panel("O que foi feito no período", hbars([["Compromissos criados", per(D.events, R)], ["Itens colocados na lista", per(D.items, R)], ["Compras marcadas", per(D.bought, R)], ["Tarefas concluídas", per(D.choresDone, R)], ["Avisos publicados", per(D.notices, R)]]), `${fmt(per(actions, R))} ações`)}
    ${panel("Ações por dia", columns("ch-use", R, actions, "Ações", { empty: "Nenhuma ação no período." }))}`;
}
function secHouses() {
  const hs = [...S.data.houses].sort((a, b) => Math.max(b.lastActive, b.created) - Math.max(a.lastActive, a.created));
  return panel("Casas", table(["Casa", "Pessoas", "Plano", "Criada", "Última atividade", "Com notificação", "Ações em 7 dias"],
    hs.map((h) => `<tr><td class="mono">#${esc(h.id)}</td><td>${h.people}</td><td><span class="pill p-${esc(h.plan)}">${PLAN[h.plan] || esc(h.plan)}</span></td><td>${dmyTs(h.created)}</td><td>${ago(h.lastActive)}</td><td>${h.notif} de ${h.people}</td><td>${h.items7}</td></tr>`),
    "Nenhuma casa ainda."), "sem nomes nem conteúdo · mais recentes primeiro");
}
function secIntegrations() {
  const C = S.data.config;
  const row = (ok, t, d) => `<li class="${ok ? "al-ok" : "al-todo"}"><div><b>${t}</b><p>${d}</p></div><span class="badge ${ok ? "ok" : ""}">${ok ? "Ligado" : "Falta ligar"}</span></li>`;
  return panel("Integrações", `<ul class="alerts">
    ${row(C.originSecret, "Eduzz · entrega customizada", "Libera e bloqueia o plano conforme as vendas. Chave EDUZZ_ORIGIN_SECRET no Netlify.")}
    ${row(C.checkout, "Eduzz · link de checkout", "Usado no botão “Assinar” do app e da página de vendas.")}
    ${row(C.webhook, "Eduzz · webhook de reforço", "Opcional. Confirma cancelamentos e pagamentos recorrentes. Chave EDUZZ_WEBHOOK_SECRET.")}
    ${row(true, "Firebase", "Login, banco de dados e notificações.")}
    ${row(true, "Netlify", "Site, funções e este painel.")}
  </ul>`) + panel("Firebase · conferir e publicar", `<p class="muted">Confere a chave, o login com Google e o domínio, e publica as regras de segurança do banco que estão no código. Use depois de cada atualização que mexe nas regras.</p>
    <button class="btn" data-act="setup" ${S.setupBusy ? "disabled" : ""}>${S.setupBusy ? "Conferindo…" : "Conferir e publicar"}</button>
    ${S.setup ? `<ul class="alerts">${Object.entries(S.setup.steps || {}).map(([k, v]) => `<li class="${v.ok ? "al-ok" : "al-todo"}"><div><b>${esc(SETUP_NAMES[k] || k)}</b><p>${esc(v.detail || "")}</p></div><span class="badge ${v.ok ? "ok" : ""}">${v.ok ? "Ok" : "Ver"}</span></li>`).join("")}</ul>
      <p class="${S.setup.tudoPronto ? "" : "muted"}"><b>${S.setup.tudoPronto ? "Tudo pronto." : esc(S.setup.error || "Algum passo precisa de atenção.")}</b></p>` : ""}`);
}
const SETUP_NAMES = { chave: "Chave do servidor", appWeb: "App da Web", banco: "Banco de dados", regras: "Regras de segurança", loginGoogle: "Login com Google", dominio: "Domínio autorizado", eduzzChaveDeOrigem: "Eduzz · chave de origem", eduzzCheckout: "Eduzz · checkout" };

/* ---------- CSV ---------- */
function csv() {
  const R = range(), D = S.data.daily, rows = [];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  let name = "mordomo";
  if (S.section === "casas") {
    rows.push(["casa", "pessoas", "plano", "criada", "ultima_atividade", "com_notificacao", "acoes_7d"]);
    for (const h of S.data.houses) rows.push([h.id, h.people, PLAN[h.plan], dmyTs(h.created), h.lastActive ? new Date(h.lastActive).toISOString() : "", h.notif, h.items7]);
    name += "-casas";
  } else if (S.section === "faturamento") {
    rows.push(["data", "valor", "cliente", "origem"]);
    for (const p of S.data.payments.filter((p) => inPeriod(p.at, R))) rows.push([new Date(p.at).toISOString(), String(p.value).replace(".", ","), p.email, p.source]);
    name += "-pagamentos";
  } else if (S.section === "assinantes") {
    rows.push(["cliente", "ativa", "desde", "ultima_mudanca", "casa_no_app"]);
    for (const s of S.data.subs) rows.push([s.email, s.active ? "sim" : "nao", dmyTs(s.since), dmyTs(s.updated), s.hasHouse ? "sim" : "nao"]);
    name += "-assinaturas";
  } else {
    const keys = [["signups", "cadastros"], ["housesCreated", "casas_criadas"], ["visits", "visitas"], ["clicksStart", "cliques_comecar"], ["clicksSubscribe", "cliques_assinar"], ["revenue", "faturamento"], ["newSubs", "novas_assinaturas"], ["cancels", "cancelamentos"], ["events", "compromissos"], ["items", "itens_lista"], ["bought", "compras"], ["choresDone", "tarefas_feitas"], ["notices", "avisos"]];
    rows.push(["dia", ...keys.map((k) => k[1]), "pessoas_ativas"]);
    for (let i = R.a; i <= R.b; i++) rows.push([S.data.days[i], ...keys.map((k) => String(D[k[0]][i]).replace(".", ",")), S.data.activeIdx[i].length]);
    name += "-diario";
  }
  const blob = new Blob(["﻿" + rows.map((r) => r.map(q).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `${name}-${S.data.days[R.a]}-a-${S.data.days[R.b]}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- moldura ---------- */
const TITLES = {
  "visao-geral": ["Visão geral", "Os números do período e o que precisa da sua atenção."],
  faturamento: ["Faturamento", "Pagamentos recebidos pela Eduzz."], assinantes: ["Assinantes", "Quem assina o plano completo."],
  funil: ["Funil", "Da visita à assinatura."], visitas: ["Visitas", "A página de vendas e os cliques."],
  uso: ["Uso do app", "Quem está usando e o que está fazendo."], casas: ["Casas", "Todas as casas, sem nomes nem conteúdo."],
  integracoes: ["Integrações", "O que está ligado e o que falta."],
};
const NO_PERIOD = new Set(["casas", "integracoes"]);
function nav() {
  return SECTIONS.map((s) => s.group ? `<div class="nav-g">${s.group}</div>` : `<a href="#${s.id}" class="nav-i ${S.section === s.id ? "on" : ""}">${ic(s.icon)}<span>${s.label}</span></a>`).join("");
}
function render() {
  const u = auth.currentUser;
  const initials = (u?.displayName || u?.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const theme = document.documentElement.dataset.theme;
  const top = `<header class="topbar">
      <button class="tb-btn menu-btn" data-act="menu" aria-label="Abrir menu">${ic("menu")}<span>Menu</span></button>
      <div class="brand"><span class="logo">${BELL_LOGO}</span><div><b>Mordomo</b><small>Administração</small></div></div>
      <div class="tb-right"><button class="tb-btn round" data-act="theme" aria-label="Trocar tema">${ic(theme === "light" ? "moon" : "sun")}</button>${u ? `<button class="avatar" data-act="logout" title="Sair (${esc(u.email)})">${esc(initials)}</button>` : ""}</div>
    </header>`;
  const drawer = `<div class="scrim" ${S.drawer ? "" : "hidden"} data-act="close-menu"></div>
    <aside class="drawer ${S.drawer ? "open" : ""}" aria-label="Seções"><div class="drawer-h"><div class="brand"><span class="logo">${BELL_LOGO}</span><div><b>Mordomo</b><small>Administração</small></div></div><button class="tb-btn round" data-act="close-menu" aria-label="Fechar menu">${ic("x")}</button></div><nav>${nav()}</nav></aside>`;
  if (!S.data) { root.innerHTML = top + drawer + `<main class="page">${S.loading ? `<p class="muted center pad">Carregando os números…</p>` : ""}${S.error ? `<section class="panel gate"><h1>Painel do Mordomo</h1><p>${esc(S.error)}</p>${u ? `<button class="btn" data-act="logout">Sair</button>` : `<button class="btn" data-act="login">Entrar com Google</button>`}</section>` : ""}</main>`; return; }
  const R = range();
  const [title, sub] = TITLES[S.section] || TITLES["visao-geral"];
  const body = { "visao-geral": secOverview, faturamento: secRevenue, assinantes: secSubs, funil: secFunnel, visitas: secVisits, uso: secUsage, casas: secHouses, integracoes: secIntegrations }[S.section](R);
  root.innerHTML = top + drawer + `<div class="layout"><aside class="side"><nav>${nav()}</nav></aside><main class="page">
    <h1 class="title">${title}</h1><p class="subtitle">${sub}</p>
    <div class="actions"><span class="ro">${ic("view", 18)} Só para consulta</span><button class="btn ghost" data-act="csv">${ic("download", 18)} Baixar CSV</button><button class="btn ghost" data-act="reload">${ic("refresh", 18)} Atualizar</button></div>
    ${NO_PERIOD.has(S.section) ? "" : `<div class="seg" role="tablist" aria-label="Período">${PERIODS.map(([k, l]) => `<button role="tab" aria-selected="${S.period === k}" data-act="period" data-v="${k}">${l}</button>`).join("")}</div><p class="range">${rangeText(R)}</p>`}
    ${body}
    <p class="foot muted small">Atualizado ${new Date(S.data.generatedAt).toLocaleString("pt-BR")} · horário de Brasília</p>
  </main></div>`;
  drawCharts();
}

/* ---------- dados e eventos ---------- */
async function load() {
  S.loading = true; S.error = ""; render();
  try {
    const t = await auth.currentUser.getIdToken();
    const r = await fetch("/api/admin-stats", { headers: { authorization: `Bearer ${t}` } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { S.data = null; S.error = d.error || "Não deu para carregar."; }
    else S.data = d;
  } catch { S.error = "Não deu para carregar. Confira a internet e tente de novo."; }
  S.loading = false; render();
}
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-act]"); if (!t) return;
  const a = t.dataset.act;
  if (a === "menu") { S.drawer = true; render(); }
  else if (a === "close-menu") { S.drawer = false; render(); }
  else if (a === "period") { S.period = t.dataset.v; lsSet("adm.period", S.period); render(); }
  else if (a === "reload") load();
  else if (a === "setup") {
    S.setupBusy = true; render();
    try {
      const r = await fetch("/api/setup", { headers: { authorization: `Bearer ${await auth.currentUser.getIdToken()}` } });
      S.setup = await r.json().catch(() => ({}));
      if (!r.ok) S.setup = { steps: {}, error: S.setup.error || "Não deu para conferir." };
    } catch { S.setup = { steps: {}, error: "Não deu para conferir. Confira a internet." }; }
    S.setupBusy = false; render();
  }
  else if (a === "csv") csv();
  else if (a === "theme") { const n = document.documentElement.dataset.theme === "light" ? "dark" : "light"; document.documentElement.dataset.theme = n; lsSet("adm.theme", n); render(); }
  else if (a === "logout") { await signOut(auth); }
  else if (a === "login") {
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    try { await signInWithPopup(auth, p); } catch (err) { if (err.code === "auth/popup-blocked") await signInWithRedirect(auth, p); }
  }
});
function route() { const h = location.hash.slice(1); S.section = TITLES[h] ? h : "visao-geral"; S.drawer = false; render(); window.scrollTo(0, 0); }
window.addEventListener("hashchange", route);
let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => S.data && drawCharts(), 150); });
document.documentElement.dataset.theme = lsGet("adm.theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
route();
getRedirectResult(auth).catch(() => {});
onAuthStateChanged(auth, (u) => {
  if (u) load();
  else { S.data = null; S.loading = false; S.error = "Entre com a conta Google autorizada para ver os números."; render(); }
});
