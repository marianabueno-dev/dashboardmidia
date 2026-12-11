/*
 * Resumo do fim de semana (função agendada do Netlify, sem endereço público).
 *
 * Toda sexta às 8h (horário de Brasília) cada casa que tem compromisso no sábado ou no domingo
 * recebe uma notificação com a lista. Vai para todos os moradores (inclusive quem marcou), em
 * todos os planos, para quem deixou ligado "Resumo do fim de semana" nas notificações.
 * Casa sem nada marcado não recebe nada.
 */
import { firebase, securityLog } from "../../server/admin.mjs";
import { pushTargets, sendPush } from "../../server/push.mjs";

const DAY = 86400000;
const MAX_DAYS = 92; // um compromisso dura no máximo 3 meses (mesmo limite do app)
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{2}:\d{2}$/;

const spToday = (now) => new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const addDays = (ymd, n) => new Date(Date.parse(ymd + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
const dow = (ymd) => new Date(ymd + "T12:00:00Z").getUTCDay();
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

/** Sábado e domingo do próximo fim de semana (na sexta: amanhã e depois). */
export function nextWeekend(now = Date.now()) {
  const today = spToday(now);
  const sat = addDays(today, ((6 - dow(today) + 7) % 7) || 7);
  return { sat, sun: addDays(sat, 1) };
}

/** Compromissos da casa que tocam o sábado ou o domingo, em ordem. */
export async function weekendEvents(casaRef, { sat, sun }) {
  const snap = await casaRef.collection("events").where("date", ">=", addDays(sat, -MAX_DAYS)).where("date", "<=", sun).get();
  return snap.docs.map((d) => d.data())
    .filter((e) => typeof e.title === "string" && YMD.test(e.date || "") && (YMD.test(e.endDate || "") && e.endDate > e.date ? e.endDate : e.date) >= sat)
    .sort((a, b) => (a.date + (HM.test(a.time || "") ? a.time : "00:00")).localeCompare(b.date + (HM.test(b.time || "") ? b.time : "00:00")));
}

/** Uma linha por compromisso: "Sáb 12:00 · Almoço na vovó · em casa". */
export function eventLine(e, { sat, sun }) {
  const end = YMD.test(e.endDate || "") && e.endDate > e.date ? e.endDate : e.date;
  let when;
  if (e.date <= sat && end >= sun) when = "Sáb e dom";
  else if (e.date < sat) when = "Sáb"; // começou antes e termina no sábado
  else when = e.date === sat ? "Sáb" : "Dom";
  if (e.date >= sat && end === e.date && HM.test(e.time || "")) when += ` ${e.time}`;
  const where = e.home === true ? "em casa" : clip(e.place, 30);
  return `${when} · ${clip(e.title, 50)}${where ? ` · ${where}` : ""}`;
}

export function digestText(events, wk) {
  const n = events.length;
  const lines = events.slice(0, 4).map((e) => eventLine(e, wk));
  if (n > 4) lines.push(`e mais ${n - 4} na agenda`);
  const [, m1, d1] = wk.sat.split("-"), [, m2, d2] = wk.sun.split("-");
  return {
    title: `📅 Fim de semana (${d1}/${m1} e ${d2}/${m2}): ${n} compromisso${n > 1 ? "s" : ""}`,
    body: lines.join("\n"),
  };
}

/**
 * Monta e manda o resumo para todas as casas. `send` pode ser trocado nos testes.
 * Devolve quantas casas tinham compromisso e quantas notificações saíram.
 */
export async function weekendDigest(fb, now = Date.now(), send = sendPush) {
  const wk = nextWeekend(now);
  const origin = /^https:\/\//.test(process.env.URL || "") ? process.env.URL : "https://mordomoapp.netlify.app";
  const out = { sat: wk.sat, houses: 0, sent: 0, failed: 0 };
  for (const c of (await fb.db.collection("casas").get()).docs) {
    const casa = c.data() || {};
    const memberUids = Array.isArray(casa.memberUids) ? casa.memberUids : [];
    if (!memberUids.length) continue;
    const events = await weekendEvents(c.ref, wk);
    if (!events.length) continue;
    // Uma vez por fim de semana, mesmo se a função rodar de novo.
    try { await c.ref.collection("notified").doc(`fimdesemana_${wk.sat}`).create({ at: now, by: "agenda" }); } catch { continue; }
    out.houses++;
    const targets = await pushTargets(c.ref, memberUids, "fimdesemana", origin);
    const r = await send(fb, targets, { ...digestText(events, wk), kind: "fimdesemana", hash: "agenda" });
    out.sent += r.sent; out.failed += r.failed;
  }
  return out;
}

export default async () => {
  let fb;
  try { fb = firebase(); } catch (e) { console.error("fim-de-semana", e.message); return; }
  if (!fb) return;
  try {
    console.log("fim-de-semana", JSON.stringify(await weekendDigest(fb)));
  } catch (e) {
    console.error("fim-de-semana", e);
    await securityLog(fb, "resumo do fim de semana: falhou", { error: String(e.message || e).slice(0, 200) });
  }
};

// Sexta às 11h UTC = 8h em Brasília.
export const config = { schedule: "0 11 * * 5" };
