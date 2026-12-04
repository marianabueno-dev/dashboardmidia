/*
 * POST /api/csp-report — recebe avisos da Política de Segurança de Conteúdo (CSP) dos navegadores.
 * Só registra a regra e o endereço bloqueado (sem dados da pessoa) no log das funções do Netlify,
 * para ajustar a política antes de deixá-la obrigatória.
 */
const host = (u) => { try { return new URL(u).host || String(u).slice(0, 40); } catch { return String(u || "").slice(0, 40); } };

export default async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 204 });
  let body = null;
  try { body = JSON.parse((await req.text()).slice(0, 20000)); } catch {}
  const list = Array.isArray(body) ? body.map((r) => r.body || {}) : [body?.["csp-report"] || {}];
  for (const r of list.slice(0, 10)) {
    const directive = r["effective-directive"] || r.effectiveDirective || r["violated-directive"] || "?";
    const blocked = host(r["blocked-uri"] || r.blockedURL || "");
    const page = (() => { try { return new URL(r["document-uri"] || r.documentURL).pathname; } catch { return "?"; } })();
    console.warn("csp", JSON.stringify({ directive, blocked, page }));
  }
  return new Response(null, { status: 204 });
};

export const config = { path: "/api/csp-report", method: ["POST"], rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] } };
