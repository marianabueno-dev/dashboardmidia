/* Mordomo: agenda, lista de compras, tarefas e mural de avisos, com Firebase. */
import { initializeApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut, connectAuthEmulator, signInWithCredential,
} from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  doc, collection, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc, arrayUnion, arrayRemove,
} from "firebase/firestore";
import { getMessaging, getToken, deleteToken, onMessage, isSupported } from "firebase/messaging";

const PALETTE = ["#8C6BE6", "#D9568F", "#3A8FCB", "#DD8231", "#2B9C70", "#C2405A", "#5B6BDB", "#8E7048"];
const VIEWS = ["inicio", "agenda", "lista", "tarefas", "avisos"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DIAS_L = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const FREQ = { diaria: "Diária", semanal: "Semanal", unica: "Uma vez" };
const PREFS = [
  ["avisos", "Novo aviso no mural"],
  ["compras", "Alguém comprou um item da lista"],
  ["lista", "Item novo na lista de compras"],
  ["agenda", "Novo compromisso na agenda"],
  ["tarefas", "Alguém concluiu uma tarefa"],
  ["fimdesemana", "Resumo do fim de semana (sexta, 8h)"],
];
const DEFAULT_PREFS = { avisos: true, compras: true, agenda: true, lista: false, tarefas: false, fimdesemana: true };
const COLS = ["events", "shopping", "chores", "notices"];
const PAID_COLS = ["shopping", "chores", "notices"];
const PAID_VIEWS = ["lista", "tarefas", "avisos"];
const PRICE = "R$ 19,90";
const MAX_MEMBERS = 5;

const ICONS = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5A1.5 1.5 0 0 1 3.5 19z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  cart: '<path d="M3 4h2.2l2.1 10a1.6 1.6 0 0 0 1.6 1.3h8.3a1.6 1.6 0 0 0 1.6-1.2L20.5 8H6.1"/><circle cx="9.5" cy="19.6" r="1.3"/><circle cx="17" cy="19.6" r="1.3"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
  mega: '<path d="M4 10.2v3.6c0 .6.4 1 1 1h2l6 4.2V5L7 9.2H5c-.6 0-1 .4-1 1z"/><path d="M16.8 9.2a4 4 0 0 1 0 5.6M19 7a7 7 0 0 1 0 10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><path d="M15.8 5.6a3 3 0 0 1 0 5.8M17.6 14.4a5 5 0 0 1 3 5.1"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  chevL: '<path d="m14.5 18-6-6 6-6"/>',
  chevR: '<path d="m9.5 18 6-6-6-6"/>',
  pin: '<path d="M12 16.5V21M8.5 3.5h7l-1 5.5 3 3v2h-11v-2l3-3z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  tick: '<path d="m5.5 12.5 4 4L18.5 7.5"/>',
  house: '<path d="M4 11 12 4l8 7v8.5H4z"/><path d="M10 19.5v-5h4v5"/>',
  mordomo: '<g fill="currentColor" stroke="none"><circle cx="12" cy="7.3" r="1.35"/><rect x="11.35" y="7.6" width="1.3" height="2.4"/><path d="M4.6 17.2a7.4 7.4 0 0 1 14.8 0z"/><rect x="3.4" y="17" width="17.2" height="1.7" rx=".85"/><rect x="11" y="18.4" width="2" height="1.4"/><rect x="2.8" y="19.6" width="18.4" height="2.1" rx="1.05"/></g><path d="M12 1.6v2.2M6.3 3.7l1.5 1.4M17.7 3.7l-1.5 1.4"/><path d="M7.6 13.6a4.9 4.9 0 0 1 2.3-2.9" style="stroke:var(--hero-b);stroke-width:1.1"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  star: '<path d="m12 3.8 2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/>',
  pencil: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 7.5 3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  share: '<path d="M12 3.5v11M8 7l4-3.5L16 7"/><path d="M6.5 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5h-1"/>',
};
const ic = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const str = (v, max = 400) => (typeof v === "string" ? v : "").slice(0, max);
const okColor = (c) => (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c : null);
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const isYmd = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isHm = (s) => typeof s === "string" && /^\d{2}:\d{2}$/.test(s);
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

/* ---------- Firebase ---------- */
const CFG = self.FIREBASE_CONFIG || {};
const VAPID = self.FIREBASE_VAPID_KEY || "";
// Aviso geral para todo mundo (ex.: comunicado de incidente). Vem da variável MORDOMO_AVISO no Netlify.
const NOTICE = typeof self.MORDOMO_NOTICE === "string" ? self.MORDOMO_NOTICE.slice(0, 600) : "";
const CHECKOUT = typeof self.MORDOMO_CHECKOUT_URL === "string" && self.MORDOMO_CHECKOUT_URL.startsWith("https://") ? self.MORDOMO_CHECKOUT_URL : "";
const DB_ID = typeof CFG.databaseId === "string" && CFG.databaseId ? CFG.databaseId : "(default)";
const CONFIGURED = typeof CFG.apiKey === "string" && CFG.apiKey.length > 10 && !CFG.apiKey.startsWith("COLE");
const EMU = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("emu");
let app, auth, db, swReg = null, messaging = null;
if (CONFIGURED) {
  app = initializeApp(CFG);
  auth = getAuth(app);
  auth.languageCode = "pt";
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }, DB_ID);
  } catch {
    db = initializeFirestore(app, {}, DB_ID);
  }
  if (EMU) {
    connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, location.hostname, 8080);
    // Só nos testes locais: entra como uma conta Google falsa do emulador.
    window.__emuLogin = (email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email.replace(/\W/g, ""), email, email_verified: true, name: email.split("@")[0] })));
  }
}

/* ---------- estado ---------- */
const S = {
  phase: CONFIGURED ? "boot" : "setup", // setup | boot | signedout | checking | onboard | error | app
  user: null, members: [], admins: [], casaId: null, onboard: "choose", busy: false, err: "",
  casa: { name: "", code: "", plan: "gratis", trialEndsAt: 0 },
  events: [], shopping: [], chores: [], notices: [],
  loaded: new Set(), prefs: { ...DEFAULT_PREFS }, myTokens: [],
  view: "inicio", who: "all", cfilter: "todas", cal: null, sel: null, sheet: null, armed: null,
  push: { support: "checking", permission: typeof Notification !== "undefined" ? Notification.permission : "default", token: lsGet("casa.token"), busy: false },
  installEvt: null, offline: !navigator.onLine,
};
const now0 = new Date();
S.cal = { y: now0.getFullYear(), m: now0.getMonth() };
S.sel = ymd(now0);
let armT = null, toastT = null, unsubs = [], casaUnsub = null, dataStarted = false, houseErrors = 0;
const main = document.getElementById("main");

const myUid = () => (S.user ? S.user.uid : "");
const isAdmin = () => S.admins.includes(myUid());
// Plano completo, ou ainda dentro do teste grátis.
const isPaid = () => S.casa.plan === "completo" || Date.now() < (S.casa.trialEndsAt || 0);
const trialDaysLeft = () => (S.casa.plan === "completo" ? 0 : Math.max(0, Math.ceil(((S.casa.trialEndsAt || 0) - Date.now()) / 86400000)));
const activeCols = () => (isPaid() ? COLS : ["events"]);
const fmtCode = (c) => (c && c.length === 6 ? `${c.slice(0, 3)}-${c.slice(3)}` : c || "");

/* ---------- pessoas ---------- */
const member = (id) => S.members.find((m) => m.id === id) || null;
const meMember = () => S.members.find((m) => m.uid && m.uid === myUid()) || null;
const meId = () => (meMember() ? meMember().id : "");
const nameOf = (id) => (id === "casa" ? "Casa toda" : member(id)?.name || "Alguém");
const colorOf = (id) => (id === "casa" ? "var(--lilac)" : okColor(member(id)?.color) || "var(--faint)");
const avatar = (id, cls = "") => {
  if (id === "casa") return `<span class="av ${cls}" style="--c:var(--lilac)">${ic("house")}</span>`;
  const m = member(id);
  const ch = m ? esc(m.name.trim().charAt(0).toUpperCase() || "?") : "?";
  return `<span class="av ${cls}" style="--c:${colorOf(id)}">${ch}</span>`;
};

/* ---------- datas ---------- */
const longDate = (s) => { const d = parseYmd(s); return `${DIAS_L[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; };
const shortWhen = (s) => {
  const t = ymd(new Date()); const tm = new Date(); tm.setDate(tm.getDate() + 1);
  if (s === t) return "Hoje";
  if (s === ymd(tm)) return "Amanhã";
  const d = parseYmd(s); return `${DIAS[d.getDay()]}, ${d.getDate()}/${pad(d.getMonth() + 1)}`;
};
const relTime = (ts) => {
  if (typeof ts !== "number") return "";
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  if (m < 1440) return `há ${Math.floor(m / 60)} h`;
  if (m < 2880) return "ontem";
  const d = new Date(ts); return `${d.getDate()}/${pad(d.getMonth() + 1)}`;
};
// Compromissos podem durar vários dias (date → endDate) e ter várias pessoas (people).
const evEnd = (e) => (e.endDate && e.endDate > e.date ? e.endDate : e.date);
const isMulti = (e) => evEnd(e) !== e.date;
const onDay = (e, k) => e.date <= k && k <= evEnd(e);
const dayDiff = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
const dm = (s) => { const d = parseYmd(s); return `${d.getDate()}/${pad(d.getMonth() + 1)}`; };
const sortEv = (a, b) => (a.date + (a.time || "99")).localeCompare(b.date + (b.time || "99"));
const peopleNames = (ids) => {
  const n = ids.map((id) => nameOf(id));
  return n.length <= 1 ? n[0] || "Casa toda" : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`;
};
const avatars = (ids, cls = "") => (ids.length <= 1 ? avatar(ids[0] || "casa", cls)
  : `<span class="av-stack ${cls}">${ids.slice(0, 3).map((id) => avatar(id, cls)).join("")}${ids.length > 3 ? `<span class="av ${cls} more">+${ids.length - 3}</span>` : ""}</span>`);
/** Onde é o compromisso: selo "Em casa" ou o lugar digitado (HTML já escapado). */
const whereHtml = (e) => (e.home ? ` · <em class="at-home">${ic("home", 12)}Em casa</em>` : e.place ? " · " + esc(e.place) : "");
const evMatches = (e, who) => who === "all" || e.people.includes(who) || e.people.includes("casa");

/* ---------- limpeza dos dados lidos ---------- */
const num = (v) => (typeof v === "number" ? v : 0);
const clean = {
  members: (a) => (Array.isArray(a) ? a : []).filter((m) => m && typeof m.id === "string" && typeof m.name === "string")
    .map((m) => ({ id: m.id.slice(0, 128), uid: typeof m.uid === "string" ? m.uid.slice(0, 128) : null, name: m.name.slice(0, 40), color: okColor(m.color) || PALETTE[0] })),
  events: (d) => {
    const people = (Array.isArray(d.people) ? d.people : [d.who]).filter((x) => typeof x === "string" && x).map((x) => x.slice(0, 128)).slice(0, 12);
    return { id: d.id, title: str(d.title, 120), date: isYmd(d.date) ? d.date : "", endDate: isYmd(d.endDate) ? d.endDate : "",
      time: isHm(d.time) ? d.time : "", people: people.length ? people : ["casa"], place: str(d.place, 120), home: d.home === true };
  },
  shopping: (d) => ({ id: d.id, name: str(d.name, 80), qty: str(d.qty, 20), done: d.done === true, by: str(d.by, 40), createdAt: num(d.createdAt) }),
  chores: (d) => ({ id: d.id, title: str(d.title, 120), who: str(d.who, 40) || "casa", freq: FREQ[d.freq] ? d.freq : "semanal", done: d.done === true, doneBy: str(d.doneBy, 40), createdAt: num(d.createdAt) }),
  notices: (d) => ({ id: d.id, text: str(d.text, 1000), by: str(d.by, 40), pinned: d.pinned === true, createdAt: num(d.createdAt) }),
};

/* ---------- gravação ---------- */
function fail(e) {
  const code = e && e.code;
  if (code === "permission-denied") toast(isPaid() ? "Sem permissão para isso. Feche e abra o app de novo." : "Isso faz parte do plano completo.");
  else if (code === "resource-exhausted") toast("Muitas alterações de uma vez. Espere um pouco e tente de novo.");
  else toast("Não deu para salvar. Confira a internet e tente de novo.");
  console.error(e);
}
// O Firestore mostra a mudança na hora e sincroniza depois (funciona até sem internet),
// então não esperamos a confirmação do servidor para seguir.
const run = (p) => { p.catch(fail); return true; };
const uid = () => auth.currentUser.uid;
// Depois que o servidor confirma, pede para o Netlify avisar os outros moradores.
async function ping(kind, id) {
  if (!kind || EMU) return;
  try {
    const t = await auth.currentUser.getIdToken();
    await fetch("/api/notify", { method: "POST", keepalive: true, headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify({ kind, id, casaId: S.casaId }) });
  } catch (e) { console.warn("notify", e); }
}
// Tudo fica dentro da casa: casas/{casaId}/{coleção}
const cref = (col) => collection(db, "casas", S.casaId, col);
const dref = (col, id) => doc(db, "casas", S.casaId, col, id);
const tokRef = () => doc(db, "casas", S.casaId, "tokens", uid());
const add = (col, data, kind) => run(addDoc(cref(col), { ...data, uid: uid(), updatedBy: uid(), createdAt: Date.now() }).then((ref) => ping(kind, ref.id)));
const patch = (col, id, p, kind) => run(updateDoc(dref(col, id), { ...p, updatedBy: uid() }).then(() => ping(kind, id)));
const remove = (col, id) => run(deleteDoc(dref(col, id)));

// Criar casa, entrar com código, sair etc. passam pelo servidor (/api/casa).
async function api(action, data = {}) {
  const t = await auth.currentUser.getIdToken();
  let res;
  try {
    res = await fetch("/api/casa", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify({ action, ...data }) });
  } catch { throw new Error("Sem conexão. Confira a internet e tente de novo."); }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || "Não deu certo. Tente de novo.");
  return out;
}
async function doApi(action, data, okMsg) {
  S.busy = true; rerender();
  try { const r = await api(action, data); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(e.message); return null; }
  finally { S.busy = false; rerender(); }
}

/* ---------- telas fora do app ---------- */
function screen(inner) {
  return `<section class="gate"><div class="gate-hero"><div class="gate-logo">${ic("mordomo", 38)}</div><h1>Mordomo</h1><p>Agenda, compras, tarefas e avisos de todo mundo que mora na sua casa.</p></div><div class="card gate-card">${inner}</div><div class="gate-links"><a class="text-btn" href="/conheca">Como funciona</a><a class="text-btn" href="/privacidade.html">Privacidade</a><a class="text-btn" href="/termos.html">Termos</a></div></section>`;
}
function viewGate() {
  const p = S.phase;
  if (p === "setup") return screen(`<h2>Quase lá</h2><p>O Mordomo ainda está sendo ligado ao Firebase. Tente de novo em alguns minutos.</p><button class="btn" data-act="reload">Tentar de novo</button>`);
  if (p === "boot" || p === "checking") return screen(`<p class="center muted">Abrindo a sua casa…</p>`);
  if (p === "signedout") return screen(`<h2>Entrar</h2><p>Use a sua conta Google. Depois você cria a sua casa ou entra na casa de alguém com um código.</p>
    <button class="btn google" data-act="login">${googleG()} Entrar com Google</button>
    <p class="small muted center">Ao entrar, você concorda com os <a href="/termos.html">Termos de uso</a> e com a <a href="/privacidade.html">Política de privacidade</a>.</p>`);
  if (p === "error") return screen(`<h2>Não deu para abrir</h2><p>${esc(S.err || "Algo deu errado.")}</p>
    <div class="actions"><button class="btn ghost" data-act="logout">Sair</button><button class="btn" data-act="retry">Tentar de novo</button></div>`);
  if (p === "onboard") {
    const first = esc((S.user?.displayName || "").split(" ")[0]);
    const busy = S.busy ? "disabled" : "";
    if (S.onboard === "create") return screen(`<h2>Criar uma casa</h2><p>Você vai administrar a casa e receber um código para chamar quem mora com você.</p>
      <form data-form="create" class="stack" autocomplete="off">
        <label class="field"><span>NOME DA CASA</span><input name="houseName" maxlength="50" placeholder="Ex.: Reinado da Ana" required></label>
        <label class="field"><span>COMO TE CHAMAM EM CASA</span><input name="name" maxlength="40" value="${first}" required></label>
        <button class="btn" ${busy}>${S.busy ? "Criando…" : "Criar a casa"}</button></form>
      <button class="text-btn" data-act="onboard" data-v="choose">Voltar</button>`);
    if (S.onboard === "join") return screen(`<h2>Entrar com código</h2><p>Peça o código para quem administra a casa. Ele aparece no app dela, em Moradores.</p>
      <form data-form="join" class="stack" autocomplete="off">
        <label class="field"><span>CÓDIGO DA CASA</span><input name="code" maxlength="9" placeholder="ABC-123" autocapitalize="characters" required class="code-input"></label>
        <label class="field"><span>COMO TE CHAMAM EM CASA</span><input name="name" maxlength="40" value="${first}" required></label>
        <button class="btn" ${busy}>${S.busy ? "Entrando…" : "Entrar na casa"}</button></form>
      <button class="text-btn" data-act="onboard" data-v="choose">Voltar</button>`);
    return screen(`<h2>Olá${first ? ", " + first : ""}!</h2><p>Você ainda não está em nenhuma casa.</p>
      <button class="btn" data-act="onboard" data-v="create">${ic("plus", 18)} Criar uma casa</button>
      <button class="btn ghost" data-act="onboard" data-v="join">Tenho um código</button>
      <button class="text-btn" data-act="logout">Usar outra conta</button>`);
  }
  return "";
}
const googleG = () => `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;

/* ---------- views do app ---------- */
function statusBar() {
  const out = [];
  if (S.offline) out.push(`<div class="notice-bar">${ic("info", 18)}<div>Sem internet. Você pode continuar usando; as mudanças sobem quando a conexão voltar.</div></div>`);
  else if (S.loaded.size < activeCols().length) out.push(`<div class="notice-bar">${ic("info", 18)}<div>Carregando a casa…</div></div>`);
  return out.join("");
}
const pushOn = () => S.push.permission === "granted" && !!S.push.token && S.myTokens.includes(S.push.token);
function bellBtn() {
  const dot = !pushOn() && S.push.support !== "unsupported";
  return `<button class="round" data-act="notif" aria-label="Notificações">${ic("bell")}${dot ? '<i class="badge-dot"></i>' : ""}</button>`;
}
function topBar(title, sub) {
  return `<header class="top"><div class="grow"><h1>${title}</h1>${sub ? `<div class="view-sub">${sub}</div>` : ""}</div>${bellBtn()}</header>`;
}
function delBtn(col, id, label) {
  const key = `${col}:${id}`, armed = S.armed === key;
  return `<button class="icon-btn ${armed ? "armed" : ""}" data-act="del" data-col="${col}" data-id="${esc(id)}" aria-label="${armed ? "Confirmar: apagar" : "Apagar " + esc(label)}">${armed ? "Apagar?" : ic("trash", 18)}</button>`;
}

function viewHome() {
  const today = ymd(new Date()), n = new Date(), nowKey = `${today} ${pad(n.getHours())}:${pad(n.getMinutes())}`;
  const ev = S.events.filter((e) => e.date);
  const todays = ev.filter((e) => onDay(e, today));
  const nowHm = `${pad(n.getHours())}:${pad(n.getMinutes())}`;
  // Próximos: tudo que ainda não acabou (inclui o que já começou e dura vários dias).
  const startKey = (e) => `${e.date < today ? today : e.date} ${e.date < today ? "00:00" : e.time || "00:00"}`;
  const upcoming = ev.filter((e) => evEnd(e) > today || (evEnd(e) === today && (isMulti(e) || !e.time || e.time >= nowHm)))
    .sort((a, b) => startKey(a).localeCompare(startKey(b))).slice(0, 3);
  const pend = S.shopping.filter((i) => !i.done).sort((a, b) => b.createdAt - a.createdAt);
  const doneC = S.chores.filter((c) => c.done).length, totalC = S.chores.length;
  const notices = [...S.notices].sort((a, b) => b.pinned - a.pinned || b.createdAt - a.createdAt);
  const top = notices[0];
  const me = meMember();
  const h = n.getHours(), hello = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const mine = me ? S.chores.filter((c) => c.who === me.id && !c.done).length : 0;

  let html = `<header class="top">
    <button data-act="members" aria-label="Moradores da casa">${me ? avatar(me.id) : `<span class="av" style="--c:var(--lilac)">${ic("house")}</span>`}</button>
    <div class="grow"><small>${S.casa.name ? `<b class="house-name">${esc(S.casa.name)}</b> · ` : ""}${esc(cap(longDate(today)))}</small><h1>${hello}${me ? ", " + esc(me.name) : "!"}</h1></div>
    ${bellBtn()}</header>`;
  html += statusBar();

  if (!pushOn() && S.push.support !== "unsupported" && S.push.permission !== "denied" && lsGet("casa.pushHint") !== "no") {
    html += `<section class="card push-card"><div class="push-ico">${ic("bell", 22)}</div><div class="grow"><b>Receba os avisos no celular</b><span>Novo aviso no mural, alguém comprou algo da lista…</span></div>
      <div class="push-actions"><button class="btn sm" data-act="notif">Ativar</button><a class="text-btn" href="/conheca#notificacoes">Ver como ativar</a><button class="text-btn" data-act="hide-push-hint" aria-label="Agora não">Agora não</button></div></section>`;
  }
  if (S.casa.plan !== "completo" && isPaid()) {
    const d = trialDaysLeft();
    html += `<button class="card trial-bar" data-act="plano">${ic("star", 18)}<span><b>Teste grátis do plano completo</b> · ${d === 1 ? "falta 1 dia" : `faltam ${d} dias`}</span>${ic("chevR", 16)}</button>`;
  }
  if (isAdmin() && S.members.length < 2) {
    html += `<section class="card onboard"><span class="label">${ic("users", 16)} Próximo passo</span><h2>Chame quem mora com você</h2>
      <p>Mande o código da casa. A pessoa entra com o Google, toca em "Tenho um código" e pronto.</p>
      <div class="code-box">${esc(fmtCode(S.casa.code))}</div>
      <div class="row-btns"><button class="btn" data-act="share-code">Enviar o código</button><button class="btn ghost" data-act="copy-code">${ic("copy", 16)} Copiar</button></div></section>`;
  }

  html += `<section class="hero" aria-label="Agenda">
    <div class="hero-top"><div><span class="glass">${ic("cal", 14)} Agenda da casa</span>
      <h2>${todays.length ? `${todays.length} compromisso${todays.length > 1 ? "s" : ""} hoje` : "Dia livre hoje"}</h2></div>
      ${heroArt()}</div>
    <div class="hero-panel">
      ${upcoming.length ? upcoming.map((e) => `<div class="up-row">${avatars(e.people, "sm")}<div class="t"><b>${esc(e.title)}</b><span>${esc(peopleNames(e.people))}${whereHtml(e)}</span></div><div class="when">${isMulti(e)
        ? `<b>${e.date <= today ? "Até " + esc(dm(evEnd(e))) : esc(shortWhen(e.date))}</b>${e.date <= today ? "em andamento" : "até " + esc(dm(evEnd(e)))}`
        : `<b>${e.time ? esc(e.time) : "Dia todo"}</b>${esc(shortWhen(e.date))}`}</div></div>`).join("")
        : `<div class="hero-empty">Nada marcado pelos próximos dias. Toque em + para adicionar um compromisso.</div>`}
      <div class="hero-actions"><span>${ev.filter((e) => evEnd(e) >= today).length} pela frente</span><a class="btn-ink" href="#agenda">Ver agenda ${ic("arrow", 16)}</a></div>
    </div></section>`;

  if (!isPaid()) html += lockedTiles();
  else html += `<div class="pair">
    <a class="card tile" href="#lista"><span class="label">${ic("cart", 16)} Lista</span>
      <div class="big">${pend.length}</div><div class="cap">${pend.length === 1 ? "item para comprar" : "itens para comprar"}</div>
      ${pend.length ? `<ul>${pend.slice(0, 3).map((i) => `<li><span>${esc(i.name)}</span></li>`).join("")}</ul>${pend.length > 3 ? `<span class="more">+${pend.length - 3} na lista</span>` : ""}` : `<span class="more">Nada faltando.</span>`}
    </a>
    <a class="card tile dark" href="#tarefas"><span class="label">${ic("tasks", 16)} Tarefas</span>
      <div class="big">${doneC}<span class="dim">/${totalC}</span></div><div class="cap">feitas</div>
      <div class="bar"><i style="width:${totalC ? Math.round((doneC / totalC) * 100) : 0}%"></i></div>
      <span class="more">${me ? (mine ? `Você tem ${mine} pendente${mine > 1 ? "s" : ""}` : "Suas tarefas estão em dia") : totalC - doneC + " pendentes"}</span>
    </a></div>`;

  if (isPaid()) html += `<a class="card notice-tile" href="#avisos"><div class="head"><span class="label">${ic("mega", 16)} Mural de avisos</span>${top && top.pinned ? `<span class="pill imp">${ic("pin", 12)} Fixado</span>` : `<span class="go">${notices.length} ${ic("chevR", 14)}</span>`}</div>
    ${top ? `<div class="quote">${esc(top.text)}</div><div class="by">${avatar(top.by, "xs")} ${esc(nameOf(top.by))} · ${relTime(top.createdAt)}</div>` : `<div class="quote muted">Nenhum aviso por enquanto.</div>`}
  </a>`;

  if (isPaid() && S.members.length && S.chores.length) {
    html += `<div class="section-h"><h2>Quem está em dia</h2><span>tarefas feitas</span></div><div class="balance">` +
      S.members.map((m) => {
        const as = S.chores.filter((c) => c.who === m.id), d = as.filter((c) => c.done).length;
        const p = as.length ? d / as.length : 0, C = 2 * Math.PI * 23;
        return `<div class="card bal"><div class="ring"><svg width="52" height="52" viewBox="0 0 52 52"><circle cx="26" cy="26" r="23" fill="none" stroke="var(--line)" stroke-width="4"/><circle cx="26" cy="26" r="23" fill="none" stroke="${okColor(m.color)}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(p * C).toFixed(1)} ${C.toFixed(1)}"/></svg>${avatar(m.id)}</div><b>${esc(m.name)}</b><small>${as.length ? `${d} de ${as.length}` : "sem tarefas"}</small></div>`;
      }).join("") + `</div>`;
  }
  return html;
}
function lockedTiles() {
  return `<button class="card locked-card" data-act="plano">
    <div class="locked-head"><span class="lock-ico">${ic("lock", 20)}</span><div><b>Plano completo</b><span>Lista de compras, tarefas, mural de avisos e as notificações de "fulano comprou".</span></div></div>
    <div class="locked-feats"><span>${ic("cart", 16)} Lista</span><span>${ic("tasks", 16)} Tarefas</span><span>${ic("mega", 16)} Avisos</span></div>
    <span class="btn sm">Conhecer o plano · ${PRICE}/mês</span></button>`;
}
function viewLocked(title, icon, text) {
  return topBar(title, "Plano completo") + `<section class="card paywall">
    <span class="lock-ico big">${ic(icon, 28)}</span><h2>${title}</h2><p>${text}</p>
    <ul class="feat-list"><li>${ic("tick", 16)} Lista de compras com aviso de "fulano comprou"</li><li>${ic("tick", 16)} Tarefas da casa em checklist</li><li>${ic("tick", 16)} Mural de avisos com notificação</li><li>${ic("tick", 16)} Até ${MAX_MEMBERS} pessoas na casa</li></ul>
    <button class="btn" data-act="plano">Ver o plano · ${PRICE}/mês</button></section>`;
}
function heroArt() {
  return `<svg class="hero-art" viewBox="0 0 92 92" aria-hidden="true">
    <rect x="6" y="12" width="70" height="66" rx="16" style="fill:rgba(255,255,255,.92)"/>
    <path d="M6 28a16 16 0 0 1 16-16h38a16 16 0 0 1 16 16v4H6z" style="fill:var(--lilac-deep)"/>
    <rect x="22" y="5" width="7" height="16" rx="3.5" style="fill:#fff"/><rect x="53" y="5" width="7" height="16" rx="3.5" style="fill:#fff"/>
    <g style="fill:var(--lilac-soft)"><rect x="17" y="42" width="11" height="9" rx="3"/><rect x="35" y="42" width="11" height="9" rx="3"/><rect x="53" y="42" width="11" height="9" rx="3"/><rect x="17" y="58" width="11" height="9" rx="3"/><rect x="35" y="58" width="11" height="9" rx="3"/></g>
    <circle cx="68" cy="68" r="18" style="fill:var(--contrast-bg)"/><path d="M68 59v9l6 4" style="fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round"/></svg>`;
}

function viewAgenda() {
  const { y, m } = S.cal, today = ymd(new Date());
  const evs = S.events.filter((e) => e.date && evMatches(e, S.who));
  const off = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  let cells = "";
  for (let i = 0; i < off; i++) cells += "<span></span>";
  for (let d = 1; d <= days; d++) {
    const k = ymd(new Date(y, m, d)), de = evs.filter((e) => onDay(e, k)).sort(sortEv);
    cells += `<button class="day ${k === today ? "today" : ""}" data-act="pick-day" data-d="${k}" aria-pressed="${k === S.sel}" aria-label="${d} de ${MESES[m]}${de.length ? `, ${de.length} compromisso${de.length > 1 ? "s" : ""}` : ""}"><span>${d}</span><b class="dots">${[...new Set(de.flatMap((e) => e.people))].slice(0, 3).map((id) => `<i style="--c:${colorOf(id)}"></i>`).join("")}</b></button>`;
  }
  const list = evs.filter((e) => onDay(e, S.sel)).sort(sortEv);
  return topBar("Agenda", "Compromissos de todo mundo") + statusBar() + `
    <div class="chips" role="group" aria-label="Filtrar por pessoa">
      <button class="chip plain" data-act="who" data-v="all" aria-pressed="${S.who === "all"}">Todos</button>
      ${S.members.map((mm) => `<button class="chip" data-act="who" data-v="${esc(mm.id)}" aria-pressed="${S.who === mm.id}" style="--c:${colorOf(mm.id)}"><span class="dot"></span>${esc(mm.name)}</button>`).join("")}
    </div>
    <section class="card cal">
      <div class="cal-head">
        <div class="month"><button data-act="cal-prev" aria-label="Mês anterior">${ic("chevL", 18)}</button><span>${cap(MESES[m])} ${y}</span><button data-act="cal-next" aria-label="Próximo mês">${ic("chevR", 18)}</button></div>
        ${S.sel !== today ? `<button class="small-btn" data-act="go-today">Hoje</button>` : ""}
      </div>
      <div class="wk">${DIAS.map((d) => `<span>${d}</span>`).join("")}</div>
      <div class="grid">${cells}</div>
    </section>
    <div class="day-h"><h2>${esc(cap(longDate(S.sel)))}</h2><span>${list.length ? `${list.length} compromisso${list.length > 1 ? "s" : ""}` : ""}</span></div>
    <div class="stack">${list.length ? list.map((e) => {
      const multi = isMulti(e), total = dayDiff(e.date, evEnd(e)) + 1, nth = dayDiff(e.date, S.sel) + 1;
      return `<div class="card ev">${avatars(e.people, "sm")}<div class="t"><b>${esc(e.title)}</b><span>${esc(peopleNames(e.people))}${whereHtml(e)}</span>
        ${multi ? `<span class="range">${esc(dm(e.date))} → ${esc(dm(evEnd(e)))} · dia ${nth} de ${total}</span>` : ""}</div>
        <div class="when">${e.time && (!multi || nth === 1) ? esc(e.time) : "Dia todo"}</div>${delBtn("events", e.id, e.title)}</div>`;
    }).join("")
      : `<div class="empty">Nada marcado neste dia.</div>`}
    <button class="add-row" data-act="new" data-kind="event">${ic("plus", 18)} Adicionar compromisso</button></div>`;
}

function shopItem(i) {
  return `<li class="card ci ${i.done ? "done" : ""}">
    <button class="check" data-act="toggle-shop" data-id="${esc(i.id)}" aria-pressed="${i.done}" aria-label="${i.done ? "Voltar para a lista" : "Marcar como comprado"}: ${esc(i.name)}">${ic("tick", 16)}</button>
    <div class="m"><span class="tt">${esc(i.name)}</span><span class="mt">${i.qty ? `<span class="tag">${esc(i.qty)}</span>` : ""}${i.by ? `${avatar(i.by, "xs")} ${esc(nameOf(i.by))}` : ""}</span></div>
    ${delBtn("shopping", i.id, i.name)}</li>`;
}
function viewLista() {
  if (!isPaid()) return viewLocked("Lista de compras", "cart", "Todo mundo vê o que está faltando e recebe aviso quando alguém compra.");
  const pend = S.shopping.filter((i) => !i.done).sort((a, b) => b.createdAt - a.createdAt);
  const got = S.shopping.filter((i) => i.done).sort((a, b) => b.createdAt - a.createdAt);
  return topBar("Lista de compras", pend.length ? `${pend.length} ${pend.length === 1 ? "item" : "itens"} para comprar` : "Nada faltando por enquanto") + statusBar() +
    `<form class="card addbar" data-form="shop" autocomplete="off"><input id="shop-name" name="name" maxlength="80" placeholder="O que está faltando?" aria-label="Item"><input id="shop-qty" class="qty" name="qty" maxlength="20" placeholder="Qtd" aria-label="Quantidade"><button aria-label="Adicionar à lista">${ic("plus", 22)}</button></form>` +
    (pend.length ? `<ul class="checklist">${pend.map(shopItem).join("")}</ul>` : `<div class="empty">A lista está vazia. Escreva acima o que acabou em casa.</div>`) +
    (got.length ? `<div class="sub-h"><span>No carrinho · ${got.length}</span><button class="text-btn ${S.armed === "clear" ? "armed" : ""}" data-act="clear-bought">${S.armed === "clear" ? "Confirmar limpeza" : "Limpar comprados"}</button></div><ul class="checklist">${got.map(shopItem).join("")}</ul>` : "");
}

function viewTarefas() {
  if (!isPaid()) return viewLocked("Tarefas da casa", "tasks", "Divida as tarefas e veja quem já fez a sua parte.");
  const me = meMember();
  let list = [...S.chores].sort((a, b) => a.done - b.done || a.createdAt - b.createdAt);
  if (S.cfilter === "minhas" && me) list = list.filter((c) => c.who === me.id || c.who === "casa");
  if (S.cfilter === "pendentes") list = list.filter((c) => !c.done);
  const d = S.chores.filter((c) => c.done).length, t = S.chores.length;
  return topBar("Tarefas da casa", "Marque quando terminar") + statusBar() + `
    <section class="card tile dark prog"><div class="big">${d}<span class="dim">/${t}</span></div>
      <div class="grow"><span class="cap">${t ? (d === t ? "Tudo feito. A casa agradece!" : `${t - d} ainda por fazer`) : "Nenhuma tarefa cadastrada"}</span><div class="bar"><i style="width:${t ? Math.round((d / t) * 100) : 0}%"></i></div></div></section>
    <div class="chips" role="group" aria-label="Filtrar tarefas">
      ${[["todas", "Todas"], ["minhas", "Minhas"], ["pendentes", "Pendentes"]].filter(([k]) => k !== "minhas" || me).map(([k, l]) => `<button class="chip plain" data-act="cfilter" data-v="${k}" aria-pressed="${S.cfilter === k}">${l}</button>`).join("")}
    </div>
    ${list.length ? `<ul class="checklist">${list.map((c) => `<li class="card ci ${c.done ? "done" : ""}">
      <button class="check" data-act="toggle-chore" data-id="${esc(c.id)}" aria-pressed="${c.done}" aria-label="${c.done ? "Desmarcar" : "Marcar como feita"}: ${esc(c.title)}">${ic("tick", 16)}</button>
      <div class="m"><span class="tt">${esc(c.title)}</span><span class="mt">${avatar(c.who, "xs")} ${esc(nameOf(c.who))} <span class="tag">${FREQ[c.freq]}</span>${c.done && c.doneBy ? ` · feita por ${esc(nameOf(c.doneBy))}` : ""}</span></div>
      ${delBtn("chores", c.id, c.title)}</li>`).join("")}</ul>`
      : `<div class="empty">${t ? "Nenhuma tarefa neste filtro." : "Cadastre as tarefas da casa: louça, lixo, banheiro, plantas…"}</div>`}
    <button class="add-row" data-act="new" data-kind="chore">${ic("plus", 18)} Nova tarefa</button>
    ${d ? `<button class="text-btn center-self ${S.armed === "reset" ? "armed" : ""}" data-act="reset-week">${S.armed === "reset" ? "Toque de novo para desmarcar todas" : "Recomeçar a semana (desmarcar todas)"}</button>` : ""}`;
}

function viewAvisos() {
  if (!isPaid()) return viewLocked("Mural de avisos", "mega", "Recados que chegam no celular de todo mundo da casa.");
  const list = [...S.notices].sort((a, b) => b.pinned - a.pinned || b.createdAt - a.createdAt);
  return topBar("Mural de avisos", "Recados para todo mundo ver") + statusBar() +
    `<form class="card compose" data-form="notice"><textarea id="notice-text" name="text" maxlength="1000" placeholder="Escreva um aviso para a casa…" aria-label="Aviso"></textarea>
      <div class="row"><label class="toggle"><input type="checkbox" id="notice-pin" name="pinned"> Importante (fixar no topo)</label><button class="btn">Publicar</button></div></form>` +
    `<div class="stack">${list.length ? list.map((n) => `<article class="card post ${n.pinned ? "imp" : ""}">
      ${n.pinned ? `<span class="pill imp self-start">${ic("pin", 12)} Importante</span>` : ""}
      <p>${esc(n.text)}</p>
      <div class="foot"><div class="by">${avatar(n.by, "xs")} ${esc(nameOf(n.by))} · ${relTime(n.createdAt)}</div>
      <button class="icon-btn ${n.pinned ? "on" : ""}" data-act="pin" data-id="${esc(n.id)}" aria-pressed="${n.pinned}" aria-label="${n.pinned ? "Desafixar" : "Fixar no topo"}">${ic("pin", 18)}</button>
      ${delBtn("notices", n.id, "aviso")}</div></article>`).join("")
      : `<div class="empty">Nenhum aviso ainda. Use o mural para recados como "vai faltar água amanhã".</div>`}</div>`;
}

function renderNav() {
  const show = S.phase === "app";
  document.getElementById("navwrap").hidden = !show;
  if (!show) return;
  const tabs = [["inicio", "Início", "home"], ["agenda", "Agenda", "cal"], ["lista", "Lista", "cart"], ["tarefas", "Tarefas", "tasks"], ["avisos", "Avisos", "mega"]];
  document.getElementById("nav").innerHTML = tabs.map(([k, l, i]) => `<a href="#${k}" ${S.view === k ? 'aria-current="page"' : ""}>${ic(i, 20)}<span>${l}</span></a>`).join("");
  document.getElementById("fab").innerHTML = ic("plus", 26);
}
function render() {
  const act = document.activeElement;
  const fid = act && act.id && main.contains(act) ? act.id : null;
  let sel = null; try { if (fid && act.selectionStart != null) sel = [act.selectionStart, act.selectionEnd]; } catch {}
  const vals = {};
  main.querySelectorAll("input[id],textarea[id]").forEach((el) => { vals[el.id] = el.type === "checkbox" ? el.checked : el.value; });
  main.innerHTML = (NOTICE ? `<div class="notice-bar global-notice" role="status">${ic("info", 18)}<div>${esc(NOTICE)}</div></div>` : "") + (S.phase === "app"
    ? { inicio: viewHome, agenda: viewAgenda, lista: viewLista, tarefas: viewTarefas, avisos: viewAvisos }[S.view]()
    : viewGate());
  for (const [id, v] of Object.entries(vals)) { const el = document.getElementById(id); if (el && main.contains(el)) { if (el.type === "checkbox") el.checked = v; else el.value = v; } }
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus({ preventScroll: true }); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch {} } }
  renderNav();
}
function rerender() { render(); if (["members", "notif", "plano"].includes(S.sheet)) renderSheet(); }

/* ---------- painéis ---------- */
function peoplePicks(def) {
  const opts = [{ id: "casa" }].concat(S.members);
  return `<div class="picks">${opts.map((o) => `<label class="pick"><input type="checkbox" name="people" value="${esc(o.id)}" ${o.id === def ? "checked" : ""}><span>${avatar(o.id, "xs")} ${esc(nameOf(o.id))}</span></label>`).join("")}</div>`;
}
function whoPicks(name, def) {
  const opts = [{ id: "casa" }].concat(S.members);
  return `<div class="picks">${opts.map((o) => `<label class="pick"><input type="radio" name="${name}" value="${esc(o.id)}" ${o.id === def ? "checked" : ""}><span>${avatar(o.id, "xs")} ${esc(nameOf(o.id))}</span></label>`).join("")}</div>`;
}
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function notifSheet() {
  const sup = S.push.support, perm = S.push.permission;
  let status;
  if (sup === "checking") status = `<div class="notice-bar">${ic("info", 18)}<div>Verificando o aparelho…</div></div>`;
  else if (sup === "ios-install") status = `<div class="notice-bar">${ic("info", 18)}<div><b>No iPhone, instale o app primeiro.</b> No Safari, toque em ${ic("share", 16)} <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>. Abra o Mordomo pelo ícone e volte aqui. (Precisa do iOS 16.4 ou mais novo.)</div></div>`;
  else if (sup === "unsupported") status = `<div class="notice-bar warn">${ic("info", 18)}<div>Este navegador não recebe notificações. No Android, use o Chrome. No iPhone, use o Safari e instale o app na Tela de Início.</div></div>`;
  else if (perm === "denied") status = `<div class="notice-bar warn">${ic("info", 18)}<div>As notificações foram bloqueadas neste aparelho. Libere nas configurações do navegador (ou do iPhone, em Ajustes › Notificações › Mordomo) e volte aqui.</div></div>`;
  else if (pushOn()) status = `<div class="notice-bar ok">${ic("tick", 18)}<div><b>Ativadas neste aparelho.</b> Você recebe o que estiver ligado abaixo.</div></div>`;
  else status = `<div class="notice-bar">${ic("bell", 18)}<div>Ative para receber avisos neste celular, mesmo com o app fechado.</div></div>`;

  const canEnable = sup === "ok" && perm !== "denied" && !pushOn();
  return `<h3>Notificações</h3>${status}
    ${canEnable ? `<button class="btn" data-act="push-enable" ${S.push.busy ? "disabled" : ""}>${S.push.busy ? "Ativando…" : "Ativar notificações neste aparelho"}</button>` : ""}
    <div class="field"><span>O QUE VOCÊ QUER RECEBER</span>
      <div class="prefs">${PREFS.map(([k, l]) => `<label class="switch"><span>${l}</span><input type="checkbox" role="switch" data-pref="${k}" ${S.prefs[k] ? "checked" : ""}><i></i></label>`).join("")}</div>
      <span class="small muted">Vale para todos os seus aparelhos. Você não recebe aviso do que você mesmo fez. O resumo do fim de semana vai para todos.</span></div>
    ${pushOn() ? `<button class="text-btn self-start" data-act="push-disable">Desligar neste aparelho</button>` : ""}
    ${S.installEvt ? `<button class="btn ghost" data-act="install">Instalar o app na tela inicial</button>` : ""}
    ${pushOn() ? "" : `<a class="text-btn self-start" href="/conheca#notificacoes">Ver o passo a passo com vídeo</a>`}
    <div class="actions"><button type="button" class="btn ghost" data-act="close">Fechar</button></div>`;
}
function membersSheet() {
  const admin = isAdmin(), code = fmtCode(S.casa.code), busy = S.busy ? "disabled" : "";
  return `${S.renaming
      ? `<form data-form="rename" class="stack" autocomplete="off"><label class="field"><span>NOME DA CASA</span><input name="houseName" maxlength="50" value="${esc(S.casa.name)}" required></label>
        <span class="small muted">Solte a criatividade: "Reinado da Ana", "QG dos Silva", "Toca do Beto"…</span>
        <div class="row-btns"><button class="btn sm" ${busy}>Salvar nome</button><button type="button" class="text-btn" data-act="rename-cancel">Cancelar</button></div></form>`
      : `<div class="house-title"><h3>${esc(S.casa.name || "Minha casa")}</h3>${admin ? `<button class="small-btn" data-act="rename">${ic("pencil", 14)} Renomear</button>` : ""}</div>`}
    <div class="field"><span>CÓDIGO DA CASA</span>
      <div class="code-box">${esc(code)}</div>
      <div class="row-btns"><button class="btn sm" data-act="share-code">Enviar o código</button><button class="btn sm ghost" data-act="copy-code">${ic("copy", 16)} Copiar</button>
      ${admin ? `<button class="text-btn ${S.armed === "regen" ? "armed" : ""}" data-act="regen-code" ${busy}>${S.armed === "regen" ? "Confirmar: o código atual para de valer" : "Gerar novo código"}</button>` : ""}</div>
      <span class="small muted">Quem tiver o código entra com o Google e toca em "Tenho um código".</span></div>
    <div class="field"><span>MORADORES · ${S.members.length} DE ${MAX_MEMBERS}</span><div>${S.members.map((m) => {
      const isMe = m.uid && m.uid === myUid(), adm = m.uid && S.admins.includes(m.uid);
      return `<div class="mem">${avatar(m.id, "sm")}<div class="grow"><b>${esc(m.name)}${isMe ? ' <span class="me-tag">Você</span>' : ""}${adm ? ' <span class="tag">admin</span>' : ""}</b>${m.uid ? "" : '<small>ainda não entrou no app novo</small>'}</div>
        ${admin && !isMe ? `${m.uid ? `<button class="small-btn" data-act="toggle-admin" data-id="${esc(m.id)}" ${busy}>${adm ? "Tirar admin" : "Tornar admin"}</button>` : ""}
        <button class="icon-btn ${S.armed === "m:" + m.id ? "armed" : ""}" data-act="del-member" data-id="${esc(m.id)}" aria-label="Remover ${esc(m.name)}" ${busy}>${S.armed === "m:" + m.id ? "Remover?" : ic("trash", 18)}</button>` : ""}</div>`;
    }).join("")}</div></div>
    <button class="plan-row" data-act="plano">${ic("star", 18)}<span>${S.casa.plan === "completo" ? "Plano completo" : isPaid() ? `Teste grátis · ${trialDaysLeft()} dia${trialDaysLeft() === 1 ? "" : "s"}` : "Plano grátis (só agenda)"}</span>${ic("chevR", 16)}</button>
    <div class="field"><span>SUA CONTA</span>
      <div class="account-btns">
        <button class="text-btn self-start" data-act="logout">Sair da conta neste aparelho</button>
        <button class="text-btn self-start ${S.armed === "leave" ? "armed" : ""}" data-act="leave" ${busy}>${S.armed === "leave" ? (S.members.length === 1 ? "Confirmar: a casa e tudo nela serão apagados" : "Confirmar: sair da casa") : "Sair da casa"}</button>
        <button class="text-btn self-start" data-act="export" ${busy}>Baixar uma cópia dos meus dados</button>
        <a class="text-btn self-start" href="/privacidade.html">Privacidade e dados</a>
        <a class="text-btn self-start" href="/termos.html">Termos de uso, cancelamento e reembolso</a>
        <button class="text-btn self-start danger ${S.armed === "delacc" ? "armed" : ""}" data-act="delete-account" ${busy}>${S.armed === "delacc" ? "Confirmar: apagar minha conta" : "Apagar minha conta e meus dados"}</button>
      </div></div>
    <div class="actions"><button type="button" class="btn ghost" data-act="close">Fechar</button></div>`;
}
function planSheet() {
  const st = S.casa.plan === "completo" ? `<div class="notice-bar ok">${ic("tick", 18)}<div><b>Sua casa está no plano completo.</b></div></div>`
    : isPaid() ? `<div class="notice-bar">${ic("star", 18)}<div><b>Teste grátis:</b> ${trialDaysLeft() === 1 ? "falta 1 dia" : `faltam ${trialDaysLeft()} dias`}. Depois, a agenda continua grátis.</div></div>`
    : `<div class="notice-bar">${ic("info", 18)}<div>Sua casa está no <b>plano grátis</b>: só a agenda.</div></div>`;
  return `<h3>Planos do Mordomo</h3>${st}
    <div class="plans">
      <div class="plan"><b>Grátis</b><span class="price">R$ 0</span><ul><li>${ic("tick", 14)} Agenda da casa</li><li>${ic("tick", 14)} Até ${MAX_MEMBERS} pessoas</li></ul></div>
      <div class="plan best"><b>Completo</b><span class="price">${PRICE}<small>/mês</small></span><ul><li>${ic("tick", 14)} Tudo do grátis</li><li>${ic("tick", 14)} Lista de compras</li><li>${ic("tick", 14)} Tarefas da casa</li><li>${ic("tick", 14)} Mural de avisos</li><li>${ic("tick", 14)} Notificações no celular</li></ul></div>
    </div>
    ${S.casa.plan === "completo" ? "" : CHECKOUT
      ? `<a class="btn" href="${esc(CHECKOUT)}" target="_blank" rel="noopener">Assinar o plano completo</a>
         <div class="notice-bar">${ic("info", 18)}<div>Na compra, use <b>o mesmo e-mail da sua conta Google</b>${S.user?.email ? `: <b>${esc(S.user.email)}</b>` : ""}. Assim que o pagamento for aprovado, o plano é liberado na sua casa sozinho.</div></div>`
      : `<button class="btn" data-act="subscribe">Assinar o plano completo</button>`}
    <p class="small muted">${PRICE} por mês por casa, cobrados pela Eduzz no cartão, Pix ou boleto. A assinatura renova sozinha todo mês até você cancelar, sem fidelidade nem multa. Desistiu nos primeiros 7 dias? Devolvemos o valor inteiro. Como cancelar e pedir reembolso: <a href="/termos.html#cancelamento">Termos de uso</a>.</p>
    <div class="actions"><button type="button" class="btn ghost" data-act="close">Fechar</button></div>`;
}
function renderSheet() {
  const p = document.getElementById("panel"), k = S.sheet, def = meId() || "casa";
  const lockedKind = (kind) => (isPaid() ? `data-act="new" data-kind="${kind}"` : `data-act="plano"`);
  const lk = isPaid() ? "" : `<i class="mini-lock">${ic("lock", 14)}</i>`;
  let h = '<div class="grab"></div>';
  if (k === "choose") {
    h += `<h3>Adicionar</h3><div class="choose">
      <button data-act="new" data-kind="event"><span class="ico">${ic("cal")}</span>Compromisso</button>
      <button ${lockedKind("shop")}><span class="ico">${ic("cart")}</span>Item de compra${lk}</button>
      <button ${lockedKind("chore")}><span class="ico">${ic("tasks")}</span>Tarefa${lk}</button>
      <button ${lockedKind("notice")}><span class="ico">${ic("mega")}</span>Aviso${lk}</button></div>`;
  } else if (k === "event") {
    h += `<h3>Novo compromisso</h3><form data-form="event" class="stack" autocomplete="off">
      <label class="field"><span>O QUÊ</span><input name="title" required maxlength="120" placeholder="Ex.: Dentista, reunião da escola"></label>
      <div class="opt-row">
        <label class="toggle"><input type="checkbox" name="allDay" data-toggle="time-wrap" data-invert="1"> Dia inteiro</label>
        <label class="toggle"><input type="checkbox" name="multi" data-toggle="end-wrap"> Mais de um dia</label>
        <label class="toggle"><input type="checkbox" name="home" data-toggle="place-wrap" data-invert="1"> Acontece aqui em casa</label>
      </div>
      <div class="two"><label class="field"><span>COMEÇA NO DIA</span><input type="date" name="date" required value="${S.sel}"></label>
      <label class="field" id="time-wrap"><span>HORA</span><input type="time" name="time"></label>
      <label class="field" id="end-wrap" hidden><span>TERMINA NO DIA</span><input type="date" name="endDate" min="${S.sel}"></label></div>
      <div class="field"><span>QUEM VAI · PODE MARCAR VÁRIAS PESSOAS</span>${peoplePicks(def)}</div>
      <label class="field" id="place-wrap"><span>ONDE (opcional)</span><input name="place" maxlength="120" placeholder="Ex.: Clínica do centro"></label>
      <div class="actions"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button class="btn">Salvar</button></div></form>`;
  } else if (k === "chore") {
    h += `<h3>Nova tarefa</h3><form data-form="chore" class="stack" autocomplete="off">
      <label class="field"><span>TAREFA</span><input name="title" required maxlength="120" placeholder="Ex.: Tirar o lixo"></label>
      <div class="field"><span>RESPONSÁVEL</span>${whoPicks("who", "casa")}</div>
      <div class="field"><span>FREQUÊNCIA</span><div class="picks">${Object.entries(FREQ).map(([v, l]) => `<label class="pick"><input type="radio" name="freq" value="${v}" ${v === "semanal" ? "checked" : ""}><span class="plain">${l}</span></label>`).join("")}</div></div>
      <div class="actions"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button class="btn">Salvar</button></div></form>`;
  } else if (k === "shop") {
    h += `<h3>Item de compra</h3><form data-form="shop" class="stack" autocomplete="off">
      <div class="two wide-first"><label class="field"><span>ITEM</span><input name="name" required maxlength="80" placeholder="Ex.: Leite"></label>
      <label class="field"><span>QTD</span><input name="qty" maxlength="20" placeholder="2 L"></label></div>
      <div class="actions"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button class="btn">Adicionar</button></div></form>`;
  } else if (k === "notice") {
    h += `<h3>Novo aviso</h3><form data-form="notice" class="stack">
      <label class="field"><span>AVISO</span><textarea name="text" required maxlength="1000" rows="4" placeholder="Escreva um aviso para a casa…"></textarea></label>
      <label class="toggle"><input type="checkbox" name="pinned"> Importante (fixar no topo)</label>
      <div class="actions"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button class="btn">Publicar</button></div></form>`;
  } else if (k === "members") h += membersSheet();
  else if (k === "notif") h += notifSheet();
  else if (k === "plano") h += planSheet();

  const focusedName = p.contains(document.activeElement) ? document.activeElement.name : null;
  const keep = {};
  p.querySelectorAll("input[name]:not([type=radio]):not([type=checkbox])").forEach((i) => { keep[i.name] = i.value; });
  p.innerHTML = h;
  if (k === "members") for (const [n, v] of Object.entries(keep)) { const i = p.querySelector(`input[name="${n}"]`); if (i) i.value = v; }
  if (focusedName) p.querySelector(`[name="${focusedName}"]`)?.focus();
}
function openSheet(k) {
  S.sheet = k; renderSheet();
  document.getElementById("sheet").hidden = false;
  if (!["members", "notif", "plano", "choose"].includes(k)) setTimeout(() => document.querySelector("#panel input:not([type=radio]):not([type=checkbox]), #panel textarea")?.focus(), 60);
}
function closeSheet() { S.sheet = null; S.renaming = false; document.getElementById("sheet").hidden = true; }

function toast(msg) {
  const t = document.getElementById("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3600);
}
function arm(key) {
  if (S.armed === key) { S.armed = null; clearTimeout(armT); return true; }
  S.armed = key; clearTimeout(armT); armT = setTimeout(() => { S.armed = null; rerender(); }, 3500); rerender(); return false;
}

/* ---------- notificações ---------- */
async function detectPush() {
  let sup = "unsupported";
  try {
    if (CONFIGURED && "serviceWorker" in navigator && "Notification" in window && (await isSupported())) sup = "ok";
    else if (isIOS() && !isStandalone()) sup = "ios-install";
  } catch {}
  S.push.support = sup;
  if (sup === "ok") messaging = getMessaging(app);
  rerender();
}
async function swRegistration() {
  if (swReg) return swReg;
  swReg = await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return swReg;
}
// Sem chave VAPID própria, o Firebase usa a chave padrão dele.
const tokenOpts = (reg) => (VAPID && !VAPID.startsWith("COLE") ? { vapidKey: VAPID, serviceWorkerRegistration: reg } : { serviceWorkerRegistration: reg });
async function saveToken(token) {
  S.push.token = token; lsSet("casa.token", token);
  await setDoc(tokRef(), { tokens: arrayUnion(token), origin: location.origin, updatedAt: Date.now() }, { merge: true });
}
async function enablePush() {
  if (S.push.busy) return;
  S.push.busy = true; rerender();
  try {
    const perm = await Notification.requestPermission();
    S.push.permission = perm;
    if (perm !== "granted") { toast(perm === "denied" ? "Notificações bloqueadas neste aparelho." : "Notificações não ativadas."); return; }
    const reg = await swRegistration();
    const token = await getToken(messaging, tokenOpts(reg));
    if (!token) throw new Error("sem token");
    await saveToken(token);
    toast("Notificações ativadas neste aparelho!");
  } catch (e) {
    console.error(e);
    toast("Não deu para ativar as notificações. Tente de novo.");
  } finally { S.push.busy = false; rerender(); }
}
async function disablePush() {
  const t = S.push.token;
  try { if (messaging) await deleteToken(messaging); } catch {}
  if (t && S.casaId) run(setDoc(tokRef(), { tokens: arrayRemove(t) }, { merge: true }));
  S.push.token = null; lsSet("casa.token", null); rerender();
  toast("Notificações desligadas neste aparelho.");
}
// Ao abrir o app com permissão já dada, confirma o token (ele pode mudar com o tempo).
async function refreshPush() {
  if (S.push.support !== "ok" || Notification.permission !== "granted") return;
  try {
    const reg = await swRegistration();
    const token = await getToken(messaging, tokenOpts(reg));
    if (token && (token !== S.push.token || !S.myTokens.includes(token))) {
      const old = S.push.token;
      await saveToken(token);
      if (old && old !== token) run(setDoc(tokRef(), { tokens: arrayRemove(old) }, { merge: true }));
    }
  } catch (e) { console.warn("refreshPush", e); }
}

/* ---------- sincronização ---------- */
function stopData() { unsubs.forEach((u) => u()); unsubs = []; dataStarted = false; S.loaded = new Set(); }
function leaveLocal() {
  if (casaUnsub) { casaUnsub(); casaUnsub = null; }
  stopData(); S.casaId = null; S.members = []; S.admins = []; COLS.forEach((c) => { S[c] = []; });
  S.casa = { name: "", code: "", plan: "gratis", trialEndsAt: 0 };
}
function stopAll() { leaveLocal(); }
// Pergunta ao servidor em que casa a pessoa está (e migra a casa antiga, se for o caso).
async function resolveHouse() {
  S.phase = "checking"; rerender();
  try {
    const r = await api("me");
    if (r.casaId) { if (r.migrated) toast("Sua casa foi levada para a nova versão do Mordomo."); watchHouse(r.casaId); }
    else { leaveLocal(); S.phase = "onboard"; S.onboard = "choose"; rerender(); }
  } catch (e) { S.phase = "error"; S.err = e.message; rerender(); }
}
function watchHouse(casaId) {
  leaveLocal();
  S.casaId = casaId;
  casaUnsub = onSnapshot(doc(db, "casas", casaId), (snap) => {
    if (!snap.exists() || !(snap.data().memberUids || []).includes(myUid())) {
      if (snap.metadata.fromCache) return;
      leaveLocal(); resolveHouse(); return;
    }
    houseErrors = 0;
    const d = snap.data();
    const wasPaid = isPaid();
    S.members = clean.members(d.members);
    S.admins = Array.isArray(d.admins) ? d.admins : [];
    S.casa = { name: str(d.name, 50), code: str(d.code, 12), plan: d.plan === "completo" ? "completo" : "gratis", trialEndsAt: num(d.trialEndsAt) };
    S.phase = "app";
    if (dataStarted && wasPaid !== isPaid()) stopData(); // mudou o plano: reabre as listas certas
    startData();
    rerender();
  }, (err) => {
    console.warn("casa", err);
    leaveLocal();
    if (++houseErrors > 2) { S.phase = "error"; S.err = "Não consegui abrir a sua casa. Confira a internet e tente de novo."; rerender(); }
    else setTimeout(resolveHouse, 1500 * houseErrors);
  });
}
function listenCol(col, attempt = 0) {
  const un = onSnapshot(cref(col), (snap) => {
    S[col] = snap.docs.map((d) => clean[col]({ ...d.data(), id: d.id }));
    S.loaded.add(col); rerender();
  }, (err) => {
    console.warn(col, err);
    // Logo depois de entrar na casa o servidor pode demorar um instante: tenta de novo algumas vezes.
    if (dataStarted && err.code === "permission-denied" && attempt < 6) setTimeout(() => { if (dataStarted) listenCol(col, attempt + 1); }, 1500 * (attempt + 1));
    else { S.loaded.add(col); rerender(); }
  });
  unsubs.push(un);
}
let onMessageSet = false;
function startData() {
  if (dataStarted) return;
  dataStarted = true;
  for (const col of activeCols()) listenCol(col);
  unsubs.push(onSnapshot(tokRef(), (snap) => {
    const d = snap.exists() ? snap.data() : {};
    S.prefs = { ...DEFAULT_PREFS, ...(d.prefs || {}) };
    S.myTokens = Array.isArray(d.tokens) ? d.tokens : [];
    rerender();
  }, () => {}));
  refreshPush();
  if (messaging && !onMessageSet) {
    onMessageSet = true;
    onMessage(messaging, (payload) => {
      const n = payload.notification || {};
      toast([n.title, n.body].filter(Boolean).join(": "));
    });
  }
}

/* ---------- eventos ---------- */
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-act]"); if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (a === "close") return closeSheet();
  if (a === "login") {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try { await signInWithPopup(auth, provider); }
    catch (err) {
      if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment", "auth/cancelled-popup-request"].includes(err.code)) await signInWithRedirect(auth, provider);
      else if (err.code !== "auth/popup-closed-by-user") toast("Não deu para entrar. Tente de novo.");
    }
    return;
  }
  if (a === "logout") {
    closeSheet();
    if (S.push.token && auth.currentUser && S.casaId) { try { await setDoc(tokRef(), { tokens: arrayRemove(S.push.token) }, { merge: true }); } catch {} }
    try { if (messaging) await deleteToken(messaging); } catch {}
    S.push.token = null; lsSet("casa.token", null);
    stopAll(); await signOut(auth); return;
  }
  if (a === "retry") { houseErrors = 0; resolveHouse(); return; }
  if (a === "onboard") { S.onboard = t.dataset.v; return render(); }
  if (a === "plano") return openSheet("plano");
  if (a === "rename") { S.renaming = true; renderSheet(); setTimeout(() => document.querySelector('#panel input[name="houseName"]')?.select(), 30); return; }
  if (a === "rename-cancel") { S.renaming = false; renderSheet(); return; }
  if (a === "subscribe") { toast("A assinatura pelo app chega em breve. Por enquanto, fale com quem te indicou o Mordomo."); return; }
  if (a === "copy-code" || a === "share-code") {
    const code = fmtCode(S.casa.code);
    const text = `Entra na nossa casa no Mordomo! Abra ${location.origin}, entre com o Google, toque em "Tenho um código" e use o código ${code}`;
    if (a === "share-code" && navigator.share) { try { await navigator.share({ title: "Mordomo", text }); return; } catch (err) { if (err && err.name === "AbortError") return; } }
    if (a === "share-code") { window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener"); return; }
    try { await navigator.clipboard.writeText(code); toast(`Código ${code} copiado`); } catch { toast(`O código é ${code}`); }
    return;
  }
  if (a === "regen-code") { if (isAdmin() && arm("regen")) { const r = await doApi("regen-code"); if (r) toast(`Novo código: ${fmtCode(r.code)}`); } return; }
  if (a === "leave") {
    if (!arm("leave")) return;
    const r = await doApi("leave"); if (!r) return;
    closeSheet(); leaveLocal(); toast("Você saiu da casa."); resolveHouse(); return;
  }
  if (a === "delete-account") {
    if (!arm("delacc")) return;
    const r = await doApi("delete-account"); if (!r) return;
    closeSheet(); leaveLocal();
    try { if (messaging) await deleteToken(messaging); } catch {}
    S.push.token = null; lsSet("casa.token", null);
    await signOut(auth).catch(() => {}); toast("Sua conta e seus dados foram apagados."); return;
  }
  if (a === "reload") { location.reload(); return; }
  if (a === "export") {
    const r = await doApi("export"); if (!r) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `mordomo-meus-dados-${ymd(new Date())}.json` });
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast("Pronto: o arquivo com os seus dados foi baixado."); return;
  }
  if (a === "members") return openSheet("members");
  if (a === "notif") return openSheet("notif");
  if (a === "hide-push-hint") { lsSet("casa.pushHint", "no"); return render(); }
  if (a === "push-enable") return enablePush();
  if (a === "push-disable") return disablePush();
  if (a === "install") { const ev = S.installEvt; S.installEvt = null; if (ev) { ev.prompt(); await ev.userChoice.catch(() => {}); } return rerender(); }
  if (a === "fab") {
    if (PAID_VIEWS.includes(S.view) && !isPaid()) return openSheet("plano");
    if (S.view === "lista") { document.getElementById("shop-name")?.focus(); return; }
    if (S.view === "avisos") { document.getElementById("notice-text")?.focus(); return; }
    return openSheet({ inicio: "choose", agenda: "event", tarefas: "chore" }[S.view]);
  }
  if (a === "new") return openSheet(["shop", "chore", "notice"].includes(t.dataset.kind) && !isPaid() ? "plano" : t.dataset.kind);
  if (a === "cal-prev" || a === "cal-next") { let { y, m } = S.cal; m += a === "cal-next" ? 1 : -1; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } S.cal = { y, m }; return render(); }
  if (a === "go-today") { const n = new Date(); S.sel = ymd(n); S.cal = { y: n.getFullYear(), m: n.getMonth() }; return render(); }
  if (a === "pick-day") { S.sel = t.dataset.d; return render(); }
  if (a === "who") { S.who = t.dataset.v; return render(); }
  if (a === "cfilter") { S.cfilter = t.dataset.v; return render(); }
  if (a === "toggle-shop") { const it = S.shopping.find((x) => x.id === id); if (it) patch("shopping", id, it.done ? { done: false, boughtBy: "" } : { done: true, boughtBy: meId(), boughtAt: Date.now() }, it.done ? null : "compras"); return; }
  if (a === "toggle-chore") { const c = S.chores.find((x) => x.id === id); if (c) patch("chores", id, c.done ? { done: false, doneBy: "", doneAt: null } : { done: true, doneBy: meId(), doneAt: Date.now() }, c.done ? null : "tarefas"); return; }
  if (a === "pin") { const n = S.notices.find((x) => x.id === id); if (n) patch("notices", id, { pinned: !n.pinned }); return; }
  if (a === "del") { const col = t.dataset.col; if (COLS.includes(col) && arm(`${col}:${id}`)) remove(col, id); return; }
  if (a === "clear-bought") { if (arm("clear")) { S.shopping.filter((x) => x.done).forEach((i) => remove("shopping", i.id)); toast("Lista limpa"); } return; }
  if (a === "reset-week") { if (arm("reset")) { S.chores.filter((x) => x.done).forEach((c) => patch("chores", c.id, { done: false, doneBy: "", doneAt: null })); toast("Tarefas desmarcadas. Boa semana!"); } return; }
  if (a === "del-member") { if (isAdmin() && arm("m:" + id)) await doApi("remove", { memberId: id }, "Morador removido."); return; }
  if (a === "toggle-admin") { if (isAdmin()) await doApi("admin", { memberId: id }); return; }
});

document.addEventListener("change", (e) => {
  const tg = e.target.closest("[data-toggle]");
  if (tg) {
    const box = document.getElementById(tg.dataset.toggle);
    if (box) box.hidden = tg.dataset.invert ? tg.checked : !tg.checked;
    if (tg.name === "multi" && tg.checked) {
      const f = tg.form, start = f.elements.date.value, end = f.elements.endDate;
      end.min = start;
      if (!end.value || end.value <= start) { const d = parseYmd(start); d.setDate(d.getDate() + 1); end.value = ymd(d); }
    }
    return;
  }
  if (e.target.name === "date" && e.target.form?.elements?.endDate) e.target.form.elements.endDate.min = e.target.value;
  if (e.target.name === "people") {
    const boxes = [...e.target.form.querySelectorAll('input[name="people"]')];
    if (e.target.value === "casa" && e.target.checked) boxes.forEach((b) => { if (b.value !== "casa") b.checked = false; });
    else if (e.target.checked) boxes.forEach((b) => { if (b.value === "casa") b.checked = false; });
    return;
  }
  const el = e.target.closest("[data-pref]"); if (!el) return;
  const k = el.dataset.pref;
  S.prefs = { ...S.prefs, [k]: el.checked };
  if (S.casaId) run(setDoc(tokRef(), { prefs: { [k]: el.checked }, updatedAt: Date.now() }, { merge: true }));
});

document.addEventListener("submit", (e) => {
  const f = e.target.closest("form[data-form]"); if (!f) return;
  e.preventDefault();
  const k = f.dataset.form, fd = new FormData(f), g = (n) => String(fd.get(n) || "").trim();
  const by = meId();
  const inSheet = f.closest("#panel");
  if (k === "rename") {
    const houseName = g("houseName"); if (!houseName || S.busy) return;
    doApi("rename", { houseName }, "Nome da casa atualizado!").then((r) => { if (r) { S.renaming = false; renderSheet(); } });
    return;
  }
  if (k === "create" || k === "join") {
    if (S.busy) return;
    const data = k === "create" ? { houseName: g("houseName"), name: g("name") } : { code: g("code"), name: g("name") };
    doApi(k, data).then((r) => { if (r && r.casaId) { S.phase = "checking"; watchHouse(r.casaId); toast(k === "create" ? "Casa criada!" : "Você entrou na casa!"); } });
    return;
  } else if (k === "shop") {
    const name = g("name").slice(0, 80); if (!name) return;
    f.reset();
    add("shopping", { name, qty: g("qty").slice(0, 20), done: false, by, boughtBy: "" }, "lista");
    if (inSheet) { closeSheet(); toast("Adicionado à lista"); } else document.getElementById("shop-name")?.focus();
  } else if (k === "event") {
    const title = g("title").slice(0, 120), date = g("date"); if (!title || !isYmd(date)) return;
    const time = fd.get("allDay") === "on" || !isHm(g("time")) ? "" : g("time");
    let endDate = "";
    if (fd.get("multi") === "on") {
      endDate = g("endDate");
      if (!isYmd(endDate) || endDate <= date) { toast("Escolha um dia de término depois do dia de início."); return; }
      if (dayDiff(date, endDate) > 92) { toast("Um compromisso pode durar no máximo 3 meses."); return; }
    }
    let people = fd.getAll("people").map(String).filter((x) => x === "casa" || member(x));
    if (!people.length || people.includes("casa")) people = ["casa"];
    const home = fd.get("home") === "on";
    add("events", { title, date, endDate, time, people, who: people[0], place: home ? "" : g("place").slice(0, 120), home, by }, "agenda");
    closeSheet(); S.sel = date; const d = parseYmd(date); S.cal = { y: d.getFullYear(), m: d.getMonth() }; render(); toast("Compromisso salvo");
  } else if (k === "chore") {
    const title = g("title").slice(0, 120); if (!title) return;
    add("chores", { title, who: g("who") || "casa", freq: FREQ[g("freq")] ? g("freq") : "semanal", done: false, doneBy: "", doneAt: null, by });
    closeSheet(); toast("Tarefa criada");
  } else if (k === "notice") {
    const text = g("text").slice(0, 1000); if (!text) return;
    const pinned = fd.get("pinned") === "on";
    f.reset();
    add("notices", { text, pinned, by }, "avisos");
    if (inSheet) closeSheet(); toast("Aviso publicado");
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.sheet) closeSheet(); });
function route() { const v = location.hash.slice(1); S.view = VIEWS.includes(v) ? v : "inicio"; S.armed = null; render(); window.scrollTo(0, 0); }
window.addEventListener("hashchange", route);
window.addEventListener("online", () => { S.offline = false; rerender(); });
window.addEventListener("offline", () => { S.offline = true; rerender(); });
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); S.installEvt = e; rerender(); });
setInterval(() => { if (S.phase === "app" && S.view === "inicio" && !S.sheet && !main.contains(document.activeElement)) render(); }, 60000);

/* ---------- início ---------- */
route();
if (CONFIGURED) {
  detectPush();
  if ("serviceWorker" in navigator && !EMU) swRegistration().catch(() => {});
  getRedirectResult(auth).catch((err) => { if (err && err.code !== "auth/no-auth-event") toast("Não deu para entrar. Tente de novo."); });
  onAuthStateChanged(auth, (user) => {
    S.user = user;
    if (!user) {
      stopAll(); S.phase = "signedout"; closeSheet(); rerender();
      // Contador anônimo para o painel de gestão (quantas vezes a tela de entrada foi aberta).
      if (!EMU && !window.__appViewSent) { window.__appViewSent = true; try { navigator.sendBeacon("/api/track", new Blob([JSON.stringify({ e: "app_view" })], { type: "application/json" })); } catch {} }
      return;
    }
    resolveHouse();
  });
}
