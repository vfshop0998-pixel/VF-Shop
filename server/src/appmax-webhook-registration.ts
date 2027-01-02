// Cadastro do webhook da Appmax pelo servidor da VF Shop.
//
// A documentação oficial da Appmax descreve o cadastro dos webhooks do
// painel pela tela API > Webhooks. Esta rotina tenta o mesmo cadastro
// pela API transacional usando somente a configuração já salva no
// banco da loja: nenhuma credencial, token ou URL completa sai daqui
// para log, resposta HTTP ou relatório. Se a API não expuser esse
// cadastro para as credenciais da loja, o diagnóstico guarda apenas o
// status HTTP e a mensagem sanitizada da Appmax.

import { Pool } from "pg";

type RegistrationStatus = {
  state: "pending" | "registered" | "already-registered" | "not-configured" | "error";
  checkedAt: string | null;
  message: string;
  events: string[];
};

const ORDER_AND_PAYMENT_EVENTS = [
  "OrderApproved",
  "OrderAuthorized",
  "OrderAuthorizedWithDelay",
  "OrderIntegrated",
  "OrderPendingIntegration",
  "OrderPaid",
  "OrderRefund",
  "OrderPartialRefund",
  "OrderUpSold",
  "OrderRefusedByRisk",
  "OrderPixCreated",
  "OrderPaidByPix",
  "OrderPixExpired",
  "OrderBilletCreated",
  "OrderBilletOverdue",
  "PaymentNotAuthorized",
  "PaymentNotAuthorizedWithDelay",
  "OrderChargeBackInTreatment",
  "OrderChargeBackGain",
];

let status: RegistrationStatus = {
  state: "pending",
  checkedAt: null,
  message: "Cadastro do webhook da Appmax ainda não conferido neste processo.",
  events: ORDER_AND_PAYMENT_EVENTS,
};
let running: Promise<RegistrationStatus> | null = null;

export function appmaxWebhookRegistrationStatus(): RegistrationStatus {
  return { ...status, events: [...status.events] };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function sanitize(message: string, secrets: string[]): string {
  let clean = message;
  for (const secret of secrets) {
    if (secret) clean = clean.split(secret).join("[oculto]");
  }
  clean = clean
    .replace(/https:\/\/[^\s"']+\/webhooks\/appmax\/[^\s"']+/gi, "[url do webhook oculta]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [oculto]")
    .replace(/\(hashed with SHA-256 and encoded with Base64\):\s*'[^']*'/gi, "(hash oculto)")
    .slice(0, 500);
  return clean || "sem mensagem da Appmax";
}

function errorMessage(data: Record<string, unknown>, httpStatus: number, secrets: string[]): string {
  const error = asRecord(data.error);
  const errors = asRecord(data.errors);
  const raw =
    asString(error.message) ||
    asString(data.message) ||
    (typeof errors.message === "string" ? errors.message : "") ||
    JSON.stringify(errors.message ?? "");
  return sanitize(raw && raw !== '""' ? raw : `HTTP ${httpStatus}`, secrets);
}

function containsWebhookUrl(value: unknown, webhookUrl: string): boolean {
  if (typeof value === "string") return value === webhookUrl;
  if (Array.isArray(value)) return value.some((item) => containsWebhookUrl(item, webhookUrl));
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((item) =>
      containsWebhookUrl(item, webhookUrl),
    );
  }
  return false;
}

async function fetchJson(
  url: string,
  init: RequestInit,
): Promise<{ ok: boolean; httpStatus: number; data: Record<string, unknown> }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const data = asRecord(await res.json().catch(() => ({})));
    return { ok: res.ok, httpStatus: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

async function loadAppmaxSettings(): Promise<Record<string, unknown> | null> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) return null;
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes("neon.tech") || databaseUrl.includes("sslmode=require")
        ? { rejectUnauthorized: false }
        : undefined,
    max: 1,
  });
  try {
    const result = await pool.query<{ data: string }>(
      "SELECT data FROM settings WHERE id = 1 LIMIT 1",
    );
    const raw = result.rows[0]?.data;
    return raw ? asRecord(JSON.parse(raw)) : null;
  } finally {
    await pool.end();
  }
}

async function registerOnce(): Promise<RegistrationStatus> {
  const checkedAt = new Date().toISOString();
  try {
    const settings = await loadAppmaxSettings();
    if (!settings) {
      status = {
        state: "not-configured",
        checkedAt,
        message: "Configuração da loja não encontrada no banco ao vivo.",
        events: ORDER_AND_PAYMENT_EVENTS,
      };
      return appmaxWebhookRegistrationStatus();
    }

    const enabled = settings.appmaxEnabled === true;
    const env = settings.appmaxEnv === "sandbox" ? "sandbox" : "production";
    const clientId = asString(settings.appmaxClientId).trim();
    const clientSecret = asString(settings.appmaxClientSecret).trim();
    const externalId = asString(settings.appmaxExternalId).trim();
    const webhookToken = asString(settings.appmaxWebhookToken).trim();
    if (!enabled || !clientId || !clientSecret || !webhookToken) {
      status = {
        state: "not-configured",
        checkedAt,
        message: "Appmax ainda não está completa no Admin para cadastrar o webhook.",
        events: ORDER_AND_PAYMENT_EVENTS,
      };
      return appmaxWebhookRegistrationStatus();
    }

    const webhookUrl = `https://vf-shop-zmeb.onrender.com/webhooks/appmax/${encodeURIComponent(webhookToken)}`;
    const secrets = [clientId, clientSecret, externalId, webhookToken, webhookUrl];
    const authUrl =
      env === "sandbox"
        ? "https://auth.sandboxappmax.com.br/oauth2/token"
        : "https://auth.appmax.com.br/oauth2/token";
    const apiUrl =
      env === "sandbox" ? "https://api.sandboxappmax.com.br" : "https://api.appmax.com.br";

    const auth = await fetchJson(authUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    });
    const accessToken = asString(auth.data.access_token);
    if (!auth.ok || !accessToken) {
      status = {
        state: "error",
        checkedAt,
        message: `Autenticação na Appmax recusada: HTTP ${auth.httpStatus} — ${errorMessage(auth.data, auth.httpStatus, secrets)}`,
        events: ORDER_AND_PAYMENT_EVENTS,
      };
      return appmaxWebhookRegistrationStatus();
    }
    secrets.push(accessToken);
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    const existing = await fetchJson(`${apiUrl}/v1/webhooks`, { method: "GET", headers });
    if (existing.ok && containsWebhookUrl(existing.data, webhookUrl)) {
      status = {
        state: "already-registered",
        checkedAt,
        message: "Webhook da VF Shop já estava cadastrado na Appmax; nenhum duplicado foi criado.",
        events: ORDER_AND_PAYMENT_EVENTS,
      };
      return appmaxWebhookRegistrationStatus();
    }

    const created = await fetchJson(`${apiUrl}/v1/webhooks`, {
      method: "POST",
      headers,
      body: JSON.stringify({ url: webhookUrl, events: ORDER_AND_PAYMENT_EVENTS }),
    });
    if (!created.ok) {
      status = {
        state: "error",
        checkedAt,
        message:
          `A API transacional da Appmax não cadastrou o webhook para estas credenciais ` +
          `(consulta HTTP ${existing.httpStatus}, cadastro HTTP ${created.httpStatus}: ` +
          `${errorMessage(created.data, created.httpStatus, secrets)}). ` +
          `O cadastro que vale é o do painel da Appmax em API > Webhooks: confira se a URL ` +
          `mostrada no Admin da loja está cadastrada lá com os eventos de Pedidos e Pagamentos ` +
          `(OrderPaid e OrderPaidByPix inclusos). Enquanto isso, a reconciliação do servidor ` +
          `reconsulta a Appmax e aprova pedido pago mesmo sem webhook.`,
        events: ORDER_AND_PAYMENT_EVENTS,
      };
      return appmaxWebhookRegistrationStatus();
    }

    const verified = await fetchJson(`${apiUrl}/v1/webhooks`, { method: "GET", headers });
    const confirmed =
      containsWebhookUrl(created.data, webhookUrl) ||
      (verified.ok && containsWebhookUrl(verified.data, webhookUrl));
    status = {
      state: confirmed ? "registered" : "error",
      checkedAt,
      message: confirmed
        ? "Webhook da VF Shop cadastrado e confirmado na Appmax para eventos de Pedidos e Pagamentos."
        : `A Appmax aceitou o cadastro (HTTP ${created.httpStatus}), mas a consulta seguinte não confirmou a URL da VF Shop (HTTP ${verified.httpStatus}).`,
      events: ORDER_AND_PAYMENT_EVENTS,
    };
    return appmaxWebhookRegistrationStatus();
  } catch (error) {
    status = {
      state: "error",
      checkedAt,
      message: sanitize(
        error instanceof Error ? error.message : "Erro inesperado ao cadastrar o webhook da Appmax.",
        [],
      ),
      events: ORDER_AND_PAYMENT_EVENTS,
    };
    return appmaxWebhookRegistrationStatus();
  }
}

export function ensureAppmaxWebhookRegistration(): Promise<RegistrationStatus> {
  if (!running) {
    running = registerOnce().finally(() => {
      running = null;
    });
  }
  return running;
}
