// Rascunho da navegação da loja neste aparelho (localStorage, 7 dias).
//
// Além do rascunho do checkout, a loja inteira continua de onde o
// cliente parou: última página pública (inicial, categoria, busca,
// produto ou checkout), rolagem, termo buscado, sacola, quantidade/
// kit, variação e foto escolhida de cada produto. Se ele fechar a
// aba/aplicativo e voltar pela raiz, retoma a mesma página.
//
// Segurança e mercados:
// - NUNCA entram aqui CPF/documento, cartão, CVV ou senha.
// - A sacola guarda o mercado ("br" ou "intl") em que foi montada e
//   só é mostrada/restaurada nesse mercado; adicionar produto de
//   outro mercado substitui a sacola, sem misturar Brasil/gringa.
// - Rotas privadas (Admin, afiliado, vitrine, rastreio, pedido e
//   checkout assistido) nunca são retomadas automaticamente.

export type DraftMarket = "br" | "intl";

export type BagDraft = {
  slug: string; // "" = escova oficial (mesma convenção do checkout)
  qty: number;
  variations: { name: string; option: string }[];
  market: DraftMarket;
  savedAt: number;
};

export type ProductChoiceDraft = {
  qty: number;
  selectedVariation: Record<string, string>;
  photoIdx: number;
  savedAt: number;
};

type StoreDraft = {
  savedAt: number;
  route: string;
  scrollByRoute: Record<string, number>;
  search: string;
  bag: BagDraft | null;
  choices: Record<string, ProductChoiceDraft>;
};

const KEY = "vf-store-draft-v1";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

const PUBLIC_ROUTE =
  /^#\/(?:$|\?|ofertas(?:[/?]|$)|categoria\/[^/?#]+|busca(?:\?|$)|escova(?:[/?]|$)|produto\/[^/?#]+|checkout(?:[/?]|$))/;

export function isPublicDraftRoute(route: string): boolean {
  return PUBLIC_ROUTE.test(route || "#/");
}

function fresh(): StoreDraft {
  return { savedAt: Date.now(), route: "#/", scrollByRoute: {}, search: "", bag: null, choices: {} };
}

function cleanVariations(v: unknown): { name: string; option: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (x): x is { name: string; option: string } =>
        typeof x === "object" && x !== null &&
        typeof (x as { name?: unknown }).name === "string" &&
        typeof (x as { option?: unknown }).option === "string",
    )
    .map((x) => ({ name: x.name.slice(0, 80), option: x.option.slice(0, 120) }))
    .slice(0, 10);
}

export function readStoreDraft(): StoreDraft {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw) as Partial<StoreDraft>;
    const now = Date.now();
    if (!d || typeof d.savedAt !== "number" || now - d.savedAt > TTL_MS) {
      localStorage.removeItem(KEY);
      return fresh();
    }
    const route = typeof d.route === "string" && isPublicDraftRoute(d.route) ? d.route : "#/";
    const scrollByRoute: Record<string, number> = {};
    if (d.scrollByRoute && typeof d.scrollByRoute === "object") {
      for (const [k, v] of Object.entries(d.scrollByRoute).slice(0, 30)) {
        if (isPublicDraftRoute(k) && typeof v === "number" && Number.isFinite(v)) {
          scrollByRoute[k] = Math.min(200000, Math.max(0, Math.floor(v)));
        }
      }
    }
    let bag: BagDraft | null = null;
    if (
      d.bag && typeof d.bag === "object" &&
      typeof d.bag.savedAt === "number" && now - d.bag.savedAt <= TTL_MS &&
      (d.bag.market === "br" || d.bag.market === "intl")
    ) {
      bag = {
        slug: typeof d.bag.slug === "string" ? d.bag.slug.slice(0, 120) : "",
        qty: Math.min(20, Math.max(1, Math.floor(Number(d.bag.qty) || 1))),
        variations: cleanVariations(d.bag.variations),
        market: d.bag.market,
        savedAt: d.bag.savedAt,
      };
    }
    const choices: Record<string, ProductChoiceDraft> = {};
    if (d.choices && typeof d.choices === "object") {
      for (const [slug, c] of Object.entries(d.choices).slice(0, 60)) {
        if (!c || typeof c !== "object" || typeof c.savedAt !== "number" || now - c.savedAt > TTL_MS) continue;
        const selectedVariation: Record<string, string> = {};
        if (c.selectedVariation && typeof c.selectedVariation === "object") {
          for (const [name, option] of Object.entries(c.selectedVariation).slice(0, 10)) {
            if (typeof option === "string") selectedVariation[name.slice(0, 80)] = option.slice(0, 120);
          }
        }
        choices[slug.slice(0, 120)] = {
          qty: Math.min(20, Math.max(1, Math.floor(Number(c.qty) || 1))),
          selectedVariation,
          photoIdx: Math.min(50, Math.max(0, Math.floor(Number(c.photoIdx) || 0))),
          savedAt: c.savedAt,
        };
      }
    }
    return {
      savedAt: d.savedAt,
      route,
      scrollByRoute,
      search: typeof d.search === "string" ? d.search.slice(0, 120) : "",
      bag,
      choices,
    };
  } catch {
    return fresh();
  }
}

function write(d: StoreDraft) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    /* storage cheio/indisponível: a loja segue normal */
  }
}

function patch(fn: (d: StoreDraft) => void) {
  const d = readStoreDraft();
  fn(d);
  write(d);
}

/** Rota pública para retomar ao abrir a loja pela raiz, ou null. */
export function resumeRoute(): string | null {
  const d = readStoreDraft();
  return d.route && d.route !== "#/" ? d.route : null;
}

export function saveNavDraft(route: string, scrollY?: number) {
  if (!isPublicDraftRoute(route)) return;
  patch((d) => {
    d.route = route;
    if (typeof scrollY === "number" && Number.isFinite(scrollY)) {
      d.scrollByRoute[route] = Math.min(200000, Math.max(0, Math.floor(scrollY)));
    }
  });
}

export function savedScroll(route: string): number {
  return readStoreDraft().scrollByRoute[route] ?? 0;
}

export function saveSearchDraft(search: string) {
  patch((d) => {
    d.search = search.slice(0, 120);
  });
}

export function savedSearch(): string {
  return readStoreDraft().search;
}

export function saveBagDraft(bag: Omit<BagDraft, "savedAt">) {
  const value: BagDraft = {
    slug: bag.slug.slice(0, 120),
    qty: Math.min(20, Math.max(1, Math.floor(bag.qty || 1))),
    variations: cleanVariations(bag.variations),
    market: bag.market,
    savedAt: Date.now(),
  };
  patch((d) => {
    d.bag = value;
  });
  // Espelho na sessão: checkout e selos antigos leem estas chaves.
  try {
    sessionStorage.setItem("vf-qty", String(value.qty));
    if (value.slug) sessionStorage.setItem("vf-product-slug", value.slug);
    else sessionStorage.removeItem("vf-product-slug");
    if (value.variations.length) sessionStorage.setItem("vf-variation", JSON.stringify(value.variations));
    else sessionStorage.removeItem("vf-variation");
    window.dispatchEvent(new Event("vf-bag-updated"));
  } catch {
    /* sem sessão: o rascunho local continua valendo */
  }
  return value;
}

export function readBagDraft(market?: DraftMarket): BagDraft | null {
  const bag = readStoreDraft().bag;
  if (!bag) return null;
  if (market && bag.market !== market) return null;
  return bag;
}

export function clearBagDraft() {
  patch((d) => {
    d.bag = null;
    if (d.route.startsWith("#/checkout")) d.route = "#/";
  });
  try {
    sessionStorage.removeItem("vf-qty");
    sessionStorage.removeItem("vf-product-slug");
    sessionStorage.removeItem("vf-variation");
    window.dispatchEvent(new Event("vf-bag-updated"));
  } catch {
    /* sem sessão */
  }
}

/** Ao abrir a loja, devolve a sacola salva para a sessão do navegador
 *  (selos, gaveta e checkout leem da sessão). Não sobrescreve uma
 *  sacola já montada nesta sessão. */
export function hydrateBagSession() {
  try {
    if (sessionStorage.getItem("vf-qty")) return;
    const bag = readBagDraft();
    if (!bag) return;
    sessionStorage.setItem("vf-qty", String(bag.qty));
    if (bag.slug) sessionStorage.setItem("vf-product-slug", bag.slug);
    if (bag.variations.length) sessionStorage.setItem("vf-variation", JSON.stringify(bag.variations));
  } catch {
    /* sem storage */
  }
}

export function saveProductChoice(slug: string, choice: Omit<ProductChoiceDraft, "savedAt">) {
  if (!slug) return;
  patch((d) => {
    d.choices[slug.slice(0, 120)] = {
      qty: Math.min(20, Math.max(1, Math.floor(choice.qty || 1))),
      selectedVariation: Object.fromEntries(
        Object.entries(choice.selectedVariation).slice(0, 10).map(([k, v]) => [k.slice(0, 80), String(v).slice(0, 120)]),
      ),
      photoIdx: Math.min(50, Math.max(0, Math.floor(choice.photoIdx || 0))),
      savedAt: Date.now(),
    };
    // Mantém o rascunho enxuto: só as escolhas mais recentes.
    const entries = Object.entries(d.choices).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, 60);
    d.choices = Object.fromEntries(entries);
  });
}

export function readProductChoice(slug: string): ProductChoiceDraft | null {
  return readStoreDraft().choices[slug] ?? null;
}
