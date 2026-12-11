/*
 * POST /api/notify  {kind, id, casaId}  com  Authorization: Bearer <token do Firebase>
 *
 * O app chama isto depois de salvar algo. A função confere quem chamou, lê o
 * registro no Firestore (não confia no texto enviado pelo celular), evita
 * notificação repetida e manda o push para os outros moradores.
 */
import { firebase, json } from "../../server/admin.mjs";
import { pushTargets, sendPush } from "../../server/push.mjs";

const KINDS = {
  avisos: "notices",
  lista: "shopping",
  compras: "shopping",
  agenda: "events",
  tarefas: "chores",
};
const PAID_KINDS = new Set(["avisos", "lista", "compras", "tarefas"]);

const clip = (s, n) => {
  s = String(s || "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
};
function formatDate(ymd, time) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const dias = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  return `${dias[d.getUTCDay()]}, ${m[3]}/${m[2]}${/^\d{2}:\d{2}$/.test(time || "") ? ` às ${time}` : ""}`;
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "use POST" }, 405);
  const fb = firebase();
  if (!fb) return json({ error: "Firebase ainda não configurado" }, 503);

  // 1. Quem está chamando
  const idToken = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  let user;
  try { user = await fb.auth.verifyIdToken(idToken); } catch { return json({ error: "login inválido" }, 401); }

  const body = await req.json().catch(() => ({}));
  const kind = body.kind, id = body.id, casaId = body.casaId;
  const col = KINDS[kind];
  const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  if (!col || typeof id !== "string" || !ID_RE.test(id) || typeof casaId !== "string" || !ID_RE.test(casaId)) return json({ error: "pedido inválido" }, 400);

  const casaRef = fb.db.collection("casas").doc(casaId);
  const casaSnap = await casaRef.get();
  const casa = casaSnap.exists ? casaSnap.data() : {};
  const memberUids = casa.memberUids || [];
  const members = Array.isArray(casa.members) ? casa.members : [];
  if (!memberUids.includes(user.uid)) return json({ error: "não é morador" }, 403);
  const paid = casa.plan === "completo" || (typeof casa.trialEndsAt === "number" && Date.now() < casa.trialEndsAt);
  if (PAID_KINDS.has(kind) && !paid) return json({ ok: true, skipped: "plano grátis" });
  const nameOf = (mid) => (mid === "casa" ? "Casa toda" : members.find((m) => m.id === mid)?.name || "Alguém");

  // 2. O registro precisa existir e ter sido mexido por essa pessoa
  const snap = await casaRef.collection(col).doc(id).get();
  if (!snap.exists) return json({ error: "registro não encontrado" }, 404);
  const d = snap.data();
  const isToggle = kind === "compras" || kind === "tarefas";
  if (isToggle ? !(d.done && d.updatedBy === user.uid) : d.uid !== user.uid) return json({ ok: true, skipped: "nada a avisar" });

  // 3. Uma notificação por acontecimento
  const stamp = isToggle ? String(d.doneAt || d.boughtAt || "") : "";
  try {
    await casaRef.collection("notified").doc(`${kind}_${id}${stamp ? "_" + stamp : ""}`).create({ at: Date.now(), by: user.uid });
  } catch {
    return json({ ok: true, skipped: "já avisado" });
  }

  // 4. Texto
  let title, text, hash;
  if (kind === "avisos") { title = `${d.pinned ? "📌 Aviso importante" : "📢 Novo aviso"} de ${nameOf(d.by)}`; text = clip(d.text, 180); hash = "avisos"; }
  else if (kind === "compras") { title = `🛒 ${nameOf(d.boughtBy)} comprou`; text = clip(`${d.name}${d.qty ? ` (${d.qty})` : ""}`, 120); hash = "lista"; }
  else if (kind === "lista") { title = `📝 ${nameOf(d.by)} colocou na lista`; text = clip(`${d.name}${d.qty ? ` (${d.qty})` : ""}`, 120); hash = "lista"; }
  else if (kind === "agenda") {
    const people = (Array.isArray(d.people) && d.people.length ? d.people : [d.who || "casa"]).map(nameOf);
    const who = people.length <= 1 ? people[0] : `${people.slice(0, -1).join(", ")} e ${people[people.length - 1]}`;
    const ddmm = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? `${m[3]}/${m[2]}` : ""; };
    const q = d.endDate && d.endDate > d.date ? `de ${ddmm(d.date)} a ${ddmm(d.endDate)}` : formatDate(d.date, d.time);
    const where = d.home === true ? " · 🏠 em casa" : d.place ? ` · ${clip(d.place, 40)}` : "";
    title = d.home === true ? "🏠 Novo compromisso em casa" : "📅 Novo compromisso na agenda"; text = clip(`${d.title}${q ? ` · ${q}` : ""} · ${who}${where}`, 180); hash = "agenda";
  }
  else { title = `✅ ${nameOf(d.doneBy)} fez uma tarefa`; text = clip(d.title, 120); hash = "tarefas"; }

  // 5. Para quem e 6. envio
  const targets = await pushTargets(casaRef, memberUids, kind, new URL(req.url).origin, user.uid);
  if (!targets.length) return json({ ok: true, sent: 0 });
  const res = await sendPush(fb, targets, { title, body: text, kind, hash });
  return json({ ok: true, ...res });
};

export const config = { path: "/api/notify", method: "POST", rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] } };
