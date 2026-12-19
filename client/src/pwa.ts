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
 * Som curto e original de caixa registradora clássica ("cha-ching"),
 * sintetizado no aparelho (sem arquivo externo): tecla mecânica,
 * gaveta deslizando e batendo, um sino metálico único e moedas
 * tilintando. Nada de sequência de notas musicais, que soa eletrônica.
 * O botão de teste chama esta função diretamente no toque, sem
 * depender da volta do push. Push de pedido pago também toca com o
 * aplicativo aberto e áudio já liberado. Com o aplicativo fechado, o
 * Android decide o som da notificação (Web Push não aceita som
 * personalizado).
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

  // Ruído mecânico curto (tecla, trava, gaveta): sempre filtrado e com
  // envelope rápido, para soar como metal/madeira e não como chiado.
  const noiseBurst = (
    start: number,
    dur: number,
    gain: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 0.9,
  ) => {
    const frames = Math.max(1, Math.ceil(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i++) {
      // Ruído levemente "amassado" (média com a amostra anterior) tira
      // o brilho artificial de ruído branco puro.
      const white = Math.random() * 2 - 1;
      last = last * 0.35 + white * 0.65;
      channel[i] = last * (1 - i / frames);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, t + start);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      t + start + dur,
    );
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + start);
    g.gain.exponentialRampToValueAtTime(gain, t + start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
    source.connect(filter).connect(g).connect(master);
    source.start(t + start);
  };

  // Batida metálica única (sino ou moeda): parciais inarmônicos com
  // decaimentos diferentes, como metal de verdade. Um sino só, sem
  // arpejo — é o "ching" da caixa antiga.
  const metalStrike = (
    baseFreq: number,
    start: number,
    gain: number,
    decay: number,
  ) => {
    const partials: Array<[number, number, number]> = [
      // [razão da frequência, ganho relativo, fração do decaimento]
      [1, 1, 1],
      [2.02, 0.55, 0.72],
      [2.74, 0.42, 0.5],
      [3.76, 0.26, 0.34],
      [5.4, 0.13, 0.2],
    ];
    for (const [ratio, rel, frac] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * ratio, t + start);
      const dur = decay * frac;
      g.gain.setValueAtTime(0, t + start);
      g.gain.linearRampToValueAtTime(gain * rel, t + start + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
      osc.connect(g).connect(master);
      osc.start(t + start);
      osc.stop(t + start + dur + 0.05);
    }
    // Ataque do martelo no metal.
    noiseBurst(start, 0.03, gain * 0.5, "highpass", 3800, 5200, 0.7);
  };

  // 1) "Cha": tecla mecânica + trava soltando.
  noiseBurst(0, 0.05, 0.5, "bandpass", 1900, 900, 1.1);
  noiseBurst(0.035, 0.04, 0.34, "bandpass", 2600, 1300, 1.4);

  // 2) Gaveta deslizando para fora e batendo no fim do trilho.
  noiseBurst(0.06, 0.3, 0.2, "bandpass", 520, 1500, 0.7);
  noiseBurst(0.3, 0.09, 0.42, "lowpass", 700, 180, 0.8);
  noiseBurst(0.315, 0.05, 0.2, "bandpass", 1500, 700, 1.2);

  // 3) "Ching": sino único da caixa, bem no impacto da gaveta.
  metalStrike(1975, 0.31, 0.42, 0.85);

  // 4) Moedas tilintando na gaveta logo depois do sino.
  const coins: Array<[number, number, number]> = [
    // [início, frequência base, ganho]
    [0.44, 5230, 0.1],
    [0.5, 6110, 0.085],
    [0.55, 4680, 0.09],
    [0.63, 5740, 0.07],
    [0.7, 4920, 0.055],
  ];
  for (const [start, freq, gain] of coins) {
    metalStrike(freq, start, gain, 0.22);
  }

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
