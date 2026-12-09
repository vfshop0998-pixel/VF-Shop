// Mercado Pago no navegador — checkout próprio de cartão dentro da loja.
//
// O cliente digita os dados do cartão no checkout da VF Shop e o navegador
// tokeniza o cartão com a Public Key (MercadoPago.js, script oficial em
// https://sdk.mercadopago.com/js/v2). Para o servidor da loja vai SÓ o
// token do cartão, as parcelas escolhidas e a bandeira — os dados do
// cartão nunca passam pelo nosso servidor nem são salvos em lugar nenhum.
// O token vale 7 dias e só pode ser usado uma vez; por isso ele é criado
// na hora de confirmar o pedido, não antes.

type MpInstance = {
  fields: {
    createCardToken: (args: Record<string, unknown>) => Promise<{ id: string }>;
  };
  getPaymentMethods: (args: {
    bin: string;
  }) => Promise<{ results?: Array<{ id: string }> }>;
};

type MpConstructor = new (
  publicKey: string,
  opts?: { locale?: string },
) => MpInstance;

declare global {
  interface Window {
    MercadoPago?: MpConstructor;
  }
}

let sdkPromise: Promise<MpConstructor> | null = null;

/** Carrega o SDK oficial do Mercado Pago (uma vez por sessão). */
export function loadMercadoPagoSdk(): Promise<MpConstructor> {
  if (typeof window !== "undefined" && window.MercadoPago) {
    return Promise.resolve(window.MercadoPago);
  }
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<MpConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.mercadopago.com/js/v2";
    script.async = true;
    script.onload = () => {
      if (window.MercadoPago) resolve(window.MercadoPago);
      else reject(new Error("sdk"));
    };
    script.onerror = () => reject(new Error("sdk"));
    document.head.appendChild(script);
  });
  return sdkPromise;
}

/** Bandeira pelo BIN (primeiros dígitos) — usada para mostrar a bandeira
 *  enquanto o cliente digita e como reserva; na hora de tokenizar, o
 *  próprio Mercado Pago confirma a bandeira pelo BIN. */
export function detectCardBrand(digits: string): string {
  const d = digits.replace(/\D/g, "");
  if (/^4/.test(d)) return "visa";
  if (/^3[47]/.test(d)) return "amex";
  if (/^3(0[0-5]|[68])/.test(d)) return "diners";
  if (/^(6011|65|64[4-9])/.test(d)) return "discover";
  if (/^35/.test(d)) return "jcb";
  if (/^(606282|3841)/.test(d)) return "hipercard";
  // Elo antes de Mastercard: vários BINs Elo começam com 50 (506699,
  // 5067, 504175, 509...), que também cairiam no 50 da Mastercard.
  if (
    /^(4011(78|79)|431274|438935|451416|457393|45763[12]|504175|506(699|7)|509|627780|636297|636368|65(0|1|5))/.test(
      d,
    )
  )
    return "elo";
  if (/^(5[0-5]|2[2-7])/.test(d)) return "master";
  return "";
}

export const CARD_BRAND_LABELS: Record<string, string> = {
  visa: "Visa",
  master: "Mastercard",
  amex: "American Express",
  elo: "Elo",
  hipercard: "Hipercard",
  diners: "Diners Club",
  discover: "Discover",
  jcb: "JCB",
};

/** Algoritmo de Luhn — confere se o número do cartão é plausível. */
export function luhnValid(digits: string): boolean {
  const d = digits.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Máscara do número: grupos de 4 (Amex 4-6-5). */
export function maskCardNumber(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 19);
  const amex = /^3[47]/.test(d);
  if (amex) {
    const parts = [d.slice(0, 4), d.slice(4, 10), d.slice(10, 15)].filter(Boolean);
    return parts.join(" ");
  }
  return d.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

/** Máscara da validade: MM/AA. */
export function maskCardExpiry(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 4);
  if (d.length <= 2) return d;
  return `${d.slice(0, 2)}/${d.slice(2)}`;
}

/** Validade MM/AA no futuro (mês 01-12, ano não passado). */
export function expiryValid(v: string): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const end = new Date(year, month, 0, 23, 59, 59);
  return end.getTime() >= now.getTime();
}

/** Valor de cada parcela (centavos), arredondado. */
export function installmentPerCents(chargeCents: number, n: number): number {
  return Math.round(chargeCents / Math.max(1, n));
}

export type CardTokenInput = {
  cardNumber: string;
  cardholderName: string;
  expiry: string;
  securityCode: string;
  cpf: string;
};

/**
 * Tokeniza o cartão no Mercado Pago e devolve o token + a bandeira.
 * Lança erro quando a bandeira não é reconhecida ou o Mercado Pago
 * recusa os dados — o cliente corrige na hora, sem criar pedido.
 */
export async function tokenizeCard(
  publicKey: string,
  input: CardTokenInput,
): Promise<{ token: string; paymentMethodId: string }> {
  const MP = await loadMercadoPagoSdk();
  const mp = new MP(publicKey, { locale: "pt-BR" });
  const digits = input.cardNumber.replace(/\D/g, "");
  const [mm, yy] = input.expiry.split("/");
  let paymentMethodId = detectCardBrand(digits);
  try {
    const res = await mp.getPaymentMethods({ bin: digits.slice(0, 6) });
    const first = res?.results?.[0];
    if (first?.id) paymentMethodId = first.id;
  } catch {
    // Sem resposta do Mercado Pago, vale a detecção local pelo BIN.
  }
  if (!paymentMethodId) throw new Error("brand");
  const tokenRes = await mp.fields.createCardToken({
    cardNumber: digits,
    cardholderName: input.cardholderName.trim(),
    cardExpirationMonth: mm,
    cardExpirationYear: `20${yy}`,
    securityCode: input.securityCode.replace(/\D/g, ""),
    identificationType: "CPF",
    identificationNumber: input.cpf.replace(/\D/g, ""),
  });
  if (!tokenRes?.id) throw new Error("token");
  return { token: tokenRes.id, paymentMethodId };
}
