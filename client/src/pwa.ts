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
let cashSoundBuffer: AudioBuffer | null = null;
let cashSoundBufferPromise: Promise<AudioBuffer | null> | null = null;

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
    void loadCashRegisterBuffer(ctx);
    return true;
  } catch {
    return false;
  }
}

/**
 * Som padrão da VF Shop: arquivo de caixa registradora enviado pelo
 * Flavio, só com o silêncio do começo/fim cortado (timbre intacto).
 * O botão de teste chama esta função diretamente no toque, sem
 * depender da volta do push. Push de pedido/venda paga também toca
 * com o aplicativo aberto e áudio já liberado. Com o aplicativo
 * fechado, o Android decide o som da notificação (Web Push não
 * aceita som personalizado).
 */
async function loadCashRegisterBuffer(
  ctx: AudioContext,
): Promise<AudioBuffer | null> {
  if (cashSoundBuffer) return cashSoundBuffer;
  cashSoundBufferPromise ??= (async () => {
    try {
      const url = new URL("/cash-register.mp3", window.location.href).href;
      const response = await fetch(url);
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      cashSoundBuffer = await ctx.decodeAudioData(bytes);
      return cashSoundBuffer;
    } catch {
      return null;
    } finally {
      cashSoundBufferPromise = null;
    }
  })();
  return cashSoundBufferPromise;
}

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
  const buffer = await loadCashRegisterBuffer(ctx);
  if (!buffer) return false;
  lastCashSoundAt = Date.now();
  if (options?.suppressPushMs) {
    suppressPushCashSoundUntil = Date.now() + options.suppressPushMs;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = 1;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-18, ctx.currentTime);
  compressor.knee.setValueAtTime(18, ctx.currentTime);
  compressor.ratio.setValueAtTime(10, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.18, ctx.currentTime);
  source.connect(gain).connect(compressor).connect(ctx.destination);
  source.start();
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

/**
 * Preferência de notificação deste aparelho, salva no navegador:
 * "on" = quer receber (padrão), "off" = desativou de propósito.
 * Sem preferência salva vale o padrão ligado: depois da primeira
 * permissão do Android/navegador, a inscrição é refeita e regravada
 * sozinha a cada abertura do painel e a cada atualização da loja,
 * sem precisar ativar de novo. Só volta a pedir toque se a pessoa
 * desativar aqui ou revogar a permissão nas configurações do aparelho.
 */
export type PushPreference = "on" | "off";

export function pushPreference(scope: string): PushPreference {
  try {
    return window.localStorage.getItem(`vf-push-pref-${scope}`) === "off"
      ? "off"
      : "on";
  } catch {
    return "on";
  }
}

export function setPushPreference(scope: string, pref: PushPreference): void {
  try {
    window.localStorage.setItem(`vf-push-pref-${scope}`, pref);
  } catch {
    // Sem armazenamento, a preferência vale só nesta sessão.
  }
}

/** Permissão atual do navegador, sem pedir nada. */
export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!pushSupported()) return "unsupported";
  return Notification.permission;
}

/** Inscrição atual deste aparelho, se já existir. */
export async function currentPushSubscription(): Promise<PushSubscriptionJson | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub ? subscriptionJson(sub) : null;
}

/**
 * Cria ou reaproveita a inscrição de push deste aparelho SEM pedir
 * permissão: só funciona se ela já foi concedida antes. É o caminho
 * automático depois de atualização da loja/service worker ou troca
 * de inscrição pelo navegador — nenhum toque novo é necessário.
 * Devolve null quando ainda falta a primeira permissão.
 */
export async function ensurePushSubscription(
  publicKey: string,
): Promise<PushSubscriptionJson | null> {
  if (!pushSupported() || Notification.permission !== "granted") return null;
  const reg = await navigator.serviceWorker.ready;
  const wantedKey = urlBase64ToUint8Array(publicKey);
  let existing = await reg.pushManager.getSubscription();
  if (existing) {
    // Inscrição criada com outra chave VAPID (chave trocada/regenerada
    // no servidor) nunca recebe push do servidor atual: o serviço de
    // push recusa em silêncio para o cliente. Nesse caso, cancela a
    // inscrição velha e cria outra com a chave certa.
    const currentKey = existing.options?.applicationServerKey
      ? new Uint8Array(existing.options.applicationServerKey as ArrayBuffer)
      : null;
    // Chave ilegível (currentKey null) NÃO é prova de chave trocada:
    // cancelar a inscrição nesse caso derrubava um aparelho que estava
    // recebendo e, se a reinscrição falhasse, ele ficava sem nada.
    // Só cancela quando a chave lida é comprovadamente outra.
    const differentKey =
      currentKey !== null &&
      (currentKey.length !== wantedKey.length ||
        !currentKey.every((byte, i) => byte === wantedKey[i]));
    if (differentKey) {
      await existing.unsubscribe().catch(() => false);
      existing = null;
    }
  }
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: wantedKey as BufferSource,
    }));
  const json = subscriptionJson(sub);
  if (!json) throw new Error("Não foi possível criar a inscrição neste aparelho.");
  return json;
}

/**
 * Pede a permissão (primeira vez, precisa do toque da pessoa por
 * regra do Android/navegador) e cria a inscrição deste aparelho.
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
  const sub = await ensurePushSubscription(publicKey);
  if (!sub) throw new Error("Não foi possível criar a inscrição neste aparelho.");
  return sub;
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

/**
 * Auto-reparo da inscrição com novas tentativas: a loja acorda devagar
 * (Render grátis dorme) e uma única tentativa na abertura do painel
 * falhava em silêncio, fazendo o painel mostrar "não está recebendo"
 * e o Flavio reativar toda vez. Aqui tenta por até ~1 minuto; o
 * painel também chama de novo ao voltar para a tela / recuperar rede.
 * Só age com preferência ligada e permissão já concedida.
 */
export async function autoRepairPushSubscription(options: {
  scope: string;
  getPublicKey: () => Promise<string>;
  save: (sub: PushSubscriptionJson) => Promise<void>;
}): Promise<PushSubscriptionJson | null> {
  if (!pushSupported()) return null;
  if (pushPreference(options.scope) === "off") return null;
  if (Notification.permission !== "granted") return null;
  const delaysMs = [0, 4000, 12000, 30000];
  for (const delay of delaysMs) {
    if (delay > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, delay));
      if (pushPreference(options.scope) === "off") return null;
    }
    try {
      const publicKey = await options.getPublicKey();
      const sub = await ensurePushSubscription(publicKey);
      if (!sub) return null;
      await options.save(sub);
      return sub;
    } catch {
      // Erro temporário (loja acordando, rede): tenta de novo.
    }
  }
  return null;
}
