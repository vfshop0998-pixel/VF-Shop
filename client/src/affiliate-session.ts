// Sessao privada do painel da afiliada, guardada so neste aparelho.
// O codigo publico de venda (?ref=) nao abre o painel: sem esta sessao,
// o servidor nao devolve nome, metricas, pedidos nem comissao.
const KEY = "vf-affiliate-session";

export function affiliateSession(): { code: string; token: string } {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { code: "", token: "" };
    const parsed = JSON.parse(raw) as { code?: string; token?: string };
    return { code: parsed.code ?? "", token: parsed.token ?? "" };
  } catch {
    return { code: "", token: "" };
  }
}

export function affiliateSessionToken(): string {
  return affiliateSession().token;
}

export function saveAffiliateSession(code: string, token: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, token }));
  } catch {
    /* aparelho sem armazenamento: a sessao vale so nesta visita */
  }
}

export function clearAffiliateSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada a limpar */
  }
}
