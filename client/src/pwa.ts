// Aplicativo instalável (PWA) — lado do cliente.
//
// Registra o service worker (casca da loja rápida + tela sem internet;
// preço/pedido/checkout sempre da rede, ver server/src/pwa.ts) e guarda
// o convite de instalação do Android/Chrome para o botão discreto
// "Instalar aplicativo" do rodapé poder abrir a instalação de verdade.
// Nada de popup cobrindo a compra.

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function onInstallAvailabilityChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function canInstallWithPrompt(): boolean {
  return deferredPrompt !== null;
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const prompt = deferredPrompt;
  deferredPrompt = null;
  notify();
  await prompt.prompt();
  const choice = await prompt.userChoice.catch(() => null);
  return choice?.outcome === "accepted";
}

/** Já aberto pelo ícone do aplicativo (sem barra do navegador). */
export function isStandaloneApp(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    nav.standalone === true
  );
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    // iPad recente se apresenta como Mac com toque.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

let initialized = false;

export function initPwa(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });

  if ("serviceWorker" in navigator) {
    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          // Força conferir service worker novo ao abrir/voltar ao
          // aplicativo: push usa o SW ativo, então sem update o
          // celular pode continuar com notificação antiga por dias.
          const check = () => reg.update().catch(() => {});
          check();
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") check();
          });
          window.addEventListener("focus", check);
          reg.addEventListener("updatefound", () => {
            const worker = reg.installing;
            worker?.addEventListener("statechange", () => {
              if (worker.state === "installed" && navigator.serviceWorker.controller) {
                worker.postMessage({ type: "SKIP_WAITING" });
              }
            });
          });
        })
        .catch(() => {
          // Sem service worker a loja continua normal no navegador.
        });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }
}

// ---------------------------------------------------------------------------
// Notificações push de vendas (Admin)
// ---------------------------------------------------------------------------

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export type PushSubscriptionJson = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

function subscriptionJson(sub: PushSubscription): PushSubscriptionJson | null {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
  return { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth };
}

/** Inscrição atual deste aparelho, se já existir. */
export async function currentPushSubscription(): Promise<PushSubscriptionJson | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub ? subscriptionJson(sub) : null;
}

/**
 * Pede a permissão e cria a inscrição de push deste aparelho.
 * Devolve a inscrição para guardar no servidor, ou lança erro com
 * mensagem pronta para mostrar no Admin.
 */
export async function subscribeToPush(
  publicKey: string,
): Promise<PushSubscriptionJson> {
  if (!pushSupported()) {
    throw new Error(
      "Este navegador não suporta notificações. No iPhone, instale a VF Shop na tela de início primeiro e abra pelo ícone.",
    );
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      "Permissão de notificação negada. Libere as notificações da VF Shop nas configurações do aparelho e tente de novo.",
    );
  }
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    }));
  const json = subscriptionJson(sub);
  if (!json) throw new Error("Não foi possível criar a inscrição neste aparelho.");
  return json;
}

export async function unsubscribeFromPush(): Promise<string | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return null;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => false);
  return endpoint;
}
