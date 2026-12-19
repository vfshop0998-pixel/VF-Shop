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
let audioCtx: AudioContext | null = null;
let lastCashSoundAt = 0;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  audioCtx ??= new Ctor();
  return audioCtx;
}

/**
 * Som curto e original de caixa registradora, sintetizado no aparelho
 * (sem arquivo externo): sino metálico + moedas + gaveta. Toca quando
 * o push de pedido pago/teste chega com o aplicativo aberto. Com o
 * aplicativo fechado, o Android decide o som da notificação.
 */
export function playCashRegisterSound(): void {
  const nowMs = Date.now();
  if (nowMs - lastCashSoundAt < 1200) return;
  lastCashSoundAt = nowMs;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  void ctx.resume().catch(() => {});
  const t = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.9, t);
  master.connect(ctx.destination);

  const tone = (
    freq: number,
    start: number,
    dur: number,
    gain: number,
    type: OscillatorType = "sine",
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t + start);
    g.gain.setValueAtTime(0, t + start);
    g.gain.linearRampToValueAtTime(gain, t + start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
    osc.connect(g).connect(master);
    osc.start(t + start);
    osc.stop(t + start + dur + 0.05);
  };

  // Sino da caixa (duas notas metálicas) + tilintar de moedas.
  tone(1568, 0, 0.55, 0.22, "triangle");
  tone(2093, 0.07, 0.65, 0.2, "triangle");
  tone(2637, 0.16, 0.35, 0.1);
  tone(3136, 0.24, 0.3, 0.08);
  tone(4186, 0.31, 0.22, 0.05);

  // Gaveta abrindo: ruído curto filtrado.
  const noiseDur = 0.28;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * noiseDur), ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < channel.length; i++) {
    channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(900, t + 0.1);
  filter.frequency.exponentialRampToValueAtTime(2400, t + 0.32);
  filter.Q.value = 0.8;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, t + 0.1);
  noiseGain.gain.exponentialRampToValueAtTime(0.16, t + 0.16);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1 + noiseDur);
  noise.connect(filter).connect(noiseGain).connect(master);
  noise.start(t + 0.1);
}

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

  // Libera o áudio no primeiro toque/clique (regra dos navegadores),
  // para o som de venda poder tocar quando o push chegar depois.
  const primeAudio = () => {
    const ctx = ensureAudioContext();
    void ctx?.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", primeAudio, { passive: true });
  window.addEventListener("keydown", primeAudio);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type === "VF_CASH_REGISTER_SOUND") {
        playCashRegisterSound();
      }
    });
  }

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
