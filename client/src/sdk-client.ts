// Substituto local do `@hatch/space-sdk/client` — versão standalone.
//
// No Muse, `createActionClient` postava `{action, args}` no endpoint
// `./actions` do artefato e `spaceQueryClient` era o QueryClient
// compartilhado do SDK. Aqui o cliente faz a mesma coisa contra o nosso
// servidor: POST `/api/actions` com `{action, args}` e resposta JSON
// direta (ou `{error: {message, issues}}` com HTTP 4xx/5xx).
// `fileToBase64`/`bytesToBase64` são a mesma lógica do SDK (encode em
// blocos de 32 KB para não estourar a pilha em fotos de celular).

import { QueryClient } from "@tanstack/react-query";
import type { input as ZodInput, ZodType } from "zod";

/** Erro de uma action, com o status HTTP e as issues de validação. */
export class SpaceActionError extends Error {
  readonly status: number;
  readonly retryAfterMs?: number | undefined;
  readonly retrySafe: boolean;
  readonly code?: string | undefined;
  readonly issues: readonly { path?: string; message: string }[];
  readonly detail: string;
  constructor(
    message: string,
    status: number,
    retryAfterMs?: number,
    retrySafe = false,
    code?: string,
    issues: readonly { path?: string; message: string }[] = [],
    detail: string = message,
  ) {
    super(message);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.retrySafe = retrySafe;
    this.code = code;
    this.issues = issues;
    this.detail = detail;
    this.name = "SpaceActionError";
  }
}

export const PERMANENT_ACTION_STATUSES = new Set([
  400, 401, 403, 404, 409, 413, 415, 422,
]);
export const MAX_ACTION_RETRIES = 3;
const RETRY_BASE_MS = 1_000;
const RETRY_CAP_MS = 30_000;

export function shouldRetryAction(
  failureCount: number,
  error: unknown,
): boolean {
  if (
    error instanceof SpaceActionError &&
    PERMANENT_ACTION_STATUSES.has(error.status)
  ) {
    return false;
  }
  return (
    error instanceof SpaceActionError &&
    error.retrySafe &&
    failureCount < MAX_ACTION_RETRIES
  );
}

export function actionRetryDelay(failureCount: number, error: unknown): number {
  const ceiling = Math.min(RETRY_CAP_MS, RETRY_BASE_MS * 2 ** failureCount);
  const floor =
    error instanceof SpaceActionError && error.retryAfterMs != null
      ? Math.min(RETRY_CAP_MS, Math.max(0, error.retryAfterMs))
      : 0;
  return floor + Math.random() * ceiling;
}

/** QueryClient da loja, com os mesmos defaults conservadores do SDK. */
export const spaceQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetryAction,
      retryDelay: actionRetryDelay,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

export type ApiRequest<
  C extends Record<string, (args: never) => Promise<unknown>>,
  K extends keyof C,
> = Parameters<C[K]>[0];

export type ApiResponse<
  C extends Record<string, (args: never) => Promise<unknown>>,
  K extends keyof C,
> = Awaited<ReturnType<C[K]>>;

type ClientActionShape = {
  request: ZodType;
  response: ZodType;
};

export type ActionClient<A extends Record<string, ClientActionShape>> = {
  [K in keyof A]: (
    args: ZodInput<A[K]["request"]>,
  ) => Promise<import("zod").output<A[K]["response"]>>;
};

interface ClientOptions {
  endpoint?: string;
  fetch?: typeof globalThis.fetch;
}

export function createActionClient<
  A extends Record<string, ClientActionShape>,
>(options?: ClientOptions): ActionClient<A> {
  const endpoint = options?.endpoint ?? "/api/actions";
  const doFetch = options?.fetch ?? globalThis.fetch;
  const call = async (action: string, args: unknown): Promise<unknown> => {
    let res: Response;
    try {
      res = await doFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, args: args ?? {} }),
      });
    } catch {
      throw new SpaceActionError(
        "Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.",
        0,
        undefined,
        true,
      );
    }
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string; issues?: { path?: string; message: string }[]; code?: string };
    };
    if (!res.ok) {
      const message =
        body.error?.message ?? `O servidor respondeu HTTP ${res.status}.`;
      throw new SpaceActionError(
        message,
        res.status,
        undefined,
        res.status >= 500,
        body.error?.code,
        body.error?.issues ?? [],
        `${action}: ${message}`,
      );
    }
    return body;
  };
  return new Proxy({} as ActionClient<A>, {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      return (args: unknown) => call(prop, args);
    },
  });
}

// ---------------------------------------------------------------------------
// Base64 para uploads (mesma lógica do SDK).
// ---------------------------------------------------------------------------

export function bytesToBase64(bytes: Uint8Array): string {
  const native = bytes as Uint8Array & { toBase64?: () => string };
  if (typeof native.toBase64 === "function") {
    return native.toBase64();
  }
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

export async function fileToBase64(file: File | Blob): Promise<{
  dataBase64: string;
  mimeType: string;
}> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    dataBase64: bytesToBase64(bytes),
    mimeType: file.type || "application/octet-stream",
  };
}
