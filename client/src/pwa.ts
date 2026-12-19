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
let suppressPushCashSoundUntil = 0;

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
 * Desbloqueia o áudio dentro do toque do usuário. No Android/Chrome,
 * criar o AudioContext ou chamar resume() sem aguardar não basta: ele
 * pode continuar "suspended" e o push que chega depois (fora do toque)
 * fica mudo. O buffer silencioso confirma a liberação neste aparelho.
 */
export async function unlockCashRegisterSound(): Promise<boolean> {
  const ctx = ensureAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state !== "running") {
      await Promise.race([
        ctx.resume(),
        new Promise((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    }
    if (ctx.state !== "running") return false;
    const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = silent;
    source.connect(ctx.destination);
    source.start();
    return true;
  } catch {
    return false;
  }
}

/**
 * Som curto e original de caixa registradora, sintetizado no aparelho
 * (sem arquivo externo): sino metálico + moedas + gaveta. O botão de
 * teste chama esta função diretamente no toque, sem depender da volta
 * do push. Push de pedido pago também toca com o aplicativo aberto e
 * áudio já liberado. Com o aplicativo fechado, o Android decide o som
 * da notificação (Web Push não aceita som personalizado).
 */
export async function playCashRegisterSound(options?: {
  force?: boolean;
  suppressPushMs?: number;
}): Promise<boolean> {
  const nowMs = Date.now();
  if (!options?.force && nowMs < suppressPushCashSoundUntil) return false;
  if (nowMs - lastCashSoundAt < 900) return false;
  const unlocked = await unlockCashRegisterSound();
  if (!unlocked) return false;
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== "running") return false;
  lastCashSoundAt = Date.now();
  if (options?.suppressPushMs) {
    suppressPushCashSoundUntil = Date.now() + options.suppressPushMs;
  }
  const t = ctx.currentTime + 0.03;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.95, t);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-18, t);
  compressor.knee.setValueAtTime(18, t);
  compressor.ratio.setValueAtTime(10, t);
  compressor.attack.setValueAtTime(0.003, t);
  compressor.release.setValueAtTime(0.18, t);
  master.connect(compressor).connect(ctx.destination);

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

  // Frequências audíveis no alto-falante do celular + sino da caixa.
  tone(1318, 0, 0.6, 0.34, "triangle");
  tone(1760, 0.08, 0.7, 0.32, "triangle");
  tone(2093, 0.18, 0.45, 0.2);
  tone(2637, 0.27, 0.36, 0.14);
  tone(3136, 0.36, 0.28, 0.09);

  // Gaveta abrindo: ruído curto filtrado.
  const noiseDur = 0.3;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * noiseDur), ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < channel.length; i++) {
    channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(850, t + 0.1);
  filter.frequency.exponentialRampToValueAtTime(2200, t + 0.34);
  filter.Q.value = 0.8;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, t + 0.1);
  noiseGain.gain.exponentialRampToValueAtTime(0.22, t + 0.17);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1 + noiseDur);
  noise.connect(filter).connect(noiseGain).connect(master);
  noise.start(t + 0.1);
  return true;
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
    void unlockCashRegisterSound();
  };
  window.addEventListener("pointerdown", primeAudio, { passive: true });
  window.addEventListener("touchend", primeAudio, { passive: true });
  window.addEventListener("click", primeAudio, { passive: true });
  window.addEventListener("keydown", primeAudio);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") primeAudio();
  });
  window.addEventListener("focus", primeAudio);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type === "VF_CASH_REGISTER_SOUND") {
        void playCashRegisterSound();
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
