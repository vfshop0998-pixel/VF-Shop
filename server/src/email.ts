// E-mail automático de pedido/pagamento da VF Shop.
//
// Quando o cliente finaliza o pedido no checkout, a loja manda um e-mail
// do suporte (suporte.vfshop@gmail.com por padrão) com a cobrança gerada —
// Pix (QR + copia e cola), boleto (link) ou cartão (link do Mercado Pago)
// — como a Shopee e o Mercado Livre fazem. O Mercado Pago também manda
// o e-mail dele, mas este é o e-mail da própria loja.
//
// Sem dependências externas: o cliente SMTP é implementado aqui com
// `node:net` / `node:tls` (porta 465 = TLS implícito, 587/25 = STARTTLS,
// AUTH LOGIN ou AUTH PLAIN). O envio é assíncrono e nunca quebra o
// pedido: se o e-mail estiver desligado, sem configuração ou falhar, o
// pedido continua normal e o erro só fica no log do servidor — sem
// expor senha, token ou qualquer dado sensível.

import { connect as netConnect, type Socket } from "node:net";
import { connect as tlsConnect } from "node:tls";

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

export interface OrderEmailPart {
  method: string;
  amountCents: number;
  status: string;
  copyPaste: string;
  payUrl: string;
  qrCodeBase64: string;
}

export interface OrderEmailData {
  code: string;
  customerName: string;
  email: string;
  productTitle: string;
  /** Foto do produto guardada no pedido (URL, caminho da loja ou asset:). */
  productImage?: string;
  quantity: number;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  shippingName: string;
  orderBumpCents: number;
  orderBumpTitle: string;
  totalCents: number;
  couponCode: string;
  /** Método guardado no pedido: "pix" | "boleto" | "cartao" | "paypal" | "dividido". */
  paymentMethod: string;
  /** "aprovado" | "aguardando" | "erro" */
  paymentStatus: string;
  /** null = pagamento único; lista = pagamento dividido em 2 partes. */
  parts: OrderEmailPart[] | null;
  /** Dados do pagamento único (ignorado quando há partes). */
  single: { copyPaste: string; payUrl: string; qrCodeBase64: string };
  market: "br" | "intl";
  usdRate: number;
  /** Euros por US$ 1 e moeda do pedido (BRL/USD/EUR). */
  eurPerUsd?: number;
  currency?: "BRL" | "USD" | "EUR";
  locale: "pt" | "en" | "es";
}

const TRACKING_URL = "https://vf-shop-zmeb.onrender.com/#/rastrear";
const SUPPORT_WHATSAPP_DISPLAY = "(87) 99154-5250";
const SUPPORT_WHATSAPP_URL = "https://wa.me/message/54QPUFUTYUZAE1";
const STORE_URL = "https://vf-shop-zmeb.onrender.com";
const EMAIL_LOGO_URL = `${STORE_URL}/email-logo.jpg`;
const SUPPORT_EMAIL = "suporte.vfshop@gmail.com";

/** Foto do pedido em endereço absoluto, para o cliente de e-mail abrir. */
function productImageUrl(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("/")) return `${STORE_URL}${v}`;
  if (v === "asset:hero") return `${STORE_URL}/media-en/product-video-pt-v3-poster.jpg`;
  return "";
}

function escHtml(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtMoney(
  cents: number,
  market: "br" | "intl",
  usdRate: number,
  currency: "BRL" | "USD" | "EUR" = market === "intl" ? "USD" : "BRL",
  eurPerUsd = 0.92,
): string {
  if (market === "intl" || currency !== "BRL") {
    const usd = cents / 100 / (usdRate > 0 ? usdRate : 5);
    if (currency === "EUR") {
      const eur = usd * (eurPerUsd > 0 ? eurPerUsd : 0.92);
      return `€ ${eur.toFixed(2).replace(".", ",")}`;
    }
    return `US$ ${usd.toFixed(2)}`;
  }
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

const METHOD_LABEL: Record<string, Record<"pt" | "en" | "es", string>> = {
  pix: { pt: "Pix", en: "Pix", es: "Pix" },
  boleto: { pt: "Boleto bancário", en: "Bank slip", es: "Boleto bancario" },
  cartao: { pt: "Cartão de crédito", en: "Credit card", es: "Tarjeta de crédito" },
  paypal: { pt: "PayPal", en: "PayPal", es: "PayPal" },
};

function methodLabel(method: string, locale: "pt" | "en" | "es"): string {
  return METHOD_LABEL[method]?.[locale] ?? method;
}

const STRINGS: Record<
  "pt" | "en" | "es",
  {
    pendingSubject: (code: string) => string;
    confirmedSubject: (code: string) => string;
    errorSubject: (code: string) => string;
    hello: (name: string) => string;
    pendingIntro: string;
    confirmedIntro: string;
    errorIntro: string;
    orderTitle: string;
    product: string;
    subtotal: string;
    discount: string;
    shipping: string;
    bump: string;
    total: string;
    paymentMethod: string;
    howToPay: string;
    pixTitle: string;
    pixText: string;
    pixCopy: string;
    boletoTitle: string;
    boletoText: string;
    boletoButton: string;
    cardTitle: string;
    cardText: string;
    cardButton: string;
    paypalButton: string;
    splitPart: (n: number) => string;
    trackText: string;
    trackButton: string;
    support: string;
    thanks: string;
    freeShipping: string;
  }
> = {
  pt: {
    pendingSubject: (code) => `Seu pedido VF Shop ${code} — finalize o pagamento`,
    confirmedSubject: (code) => `Seu pedido VF Shop ${code} foi confirmado`,
    errorSubject: (code) => `Seu pedido VF Shop ${code} — pagamento não gerado`,
    hello: (name) => `Olá, ${name}!`,
    pendingIntro:
      "Seu pedido foi registrado. Para finalizar a compra, conclua o pagamento abaixo — enquanto isso, seu pedido fica pendente.",
    confirmedIntro:
      "Pagamento aprovado! Seu pedido foi confirmado e já entrou em preparação. Acompanhe a entrega pelo link abaixo.",
    errorIntro:
      "Seu pedido foi registrado, mas não foi possível gerar a cobrança agora. Fale com a gente no WhatsApp de suporte para concluir o pagamento.",
    orderTitle: "Seu pedido",
    product: "Produto",
    subtotal: "Subtotal",
    discount: "Desconto",
    shipping: "Frete",
    bump: "Produto extra",
    total: "Total",
    paymentMethod: "Forma de pagamento",
    howToPay: "Como concluir o pagamento",
    pixTitle: "Pagar com Pix",
    pixText:
      "Escaneie o QR Code abaixo com o aplicativo do seu banco ou copie o código Pix copia e cola e cole no aplicativo. A confirmação é automática.",
    pixCopy: "Código Pix copia e cola",
    boletoTitle: "Pagar com boleto",
    boletoText:
      "Abra o boleto no botão abaixo e pague em qualquer banco ou lotérica. A compensação leva de 1 a 3 dias úteis.",
    boletoButton: "Abrir boleto",
    cardTitle: "Pagar com cartão de crédito",
    cardText:
      "Conclua o pagamento com cartão na página segura do Mercado Pago — seus dados não passam pela loja. Parcelamento em até 12x.",
    cardButton: "Pagar com cartão",
    paypalButton: "Pagar com PayPal",
    splitPart: (n) => `Parte ${n} de 2`,
    trackText: "Acompanhe seu pedido com o código abaixo:",
    trackButton: "Acompanhar pedido",
    support: "Precisa de ajuda? Fale com o suporte da VF Shop no WhatsApp:",
    thanks: "Obrigado por comprar na VF Shop!",
    freeShipping: "Frete grátis",
  },
  en: {
    pendingSubject: (code) => `Your VF Shop order ${code} — complete your payment`,
    confirmedSubject: (code) => `Your VF Shop order ${code} is confirmed`,
    errorSubject: (code) => `Your VF Shop order ${code} — payment not generated`,
    hello: (name) => `Hello, ${name}!`,
    pendingIntro:
      "Your order was registered. To finish your purchase, complete the payment below — until then, your order stays pending.",
    confirmedIntro:
      "Payment approved! Your order is confirmed and already being prepared. Track your delivery with the link below.",
    errorIntro:
      "Your order was registered, but we could not generate the charge right now. Contact our support on WhatsApp to complete the payment.",
    orderTitle: "Your order",
    product: "Product",
    subtotal: "Subtotal",
    discount: "Discount",
    shipping: "Shipping",
    bump: "Extra product",
    total: "Total",
    paymentMethod: "Payment method",
    howToPay: "How to complete your payment",
    pixTitle: "Pay with Pix",
    pixText:
      "Scan the QR Code below with your bank app or copy the Pix code and paste it in the app. Confirmation is automatic.",
    pixCopy: "Pix copy-and-paste code",
    boletoTitle: "Pay with bank slip",
    boletoText:
      "Open the bank slip with the button below and pay at any bank or lottery shop. Clearing takes 1 to 3 business days.",
    boletoButton: "Open bank slip",
    cardTitle: "Pay with credit card",
    cardText:
      "Complete your card payment on Mercado Pago's secure page — your card data never passes through the store. Up to 12 installments.",
    cardButton: "Pay with card",
    paypalButton: "Pay with PayPal",
    splitPart: (n) => `Part ${n} of 2`,
    trackText: "Track your order with the code below:",
    trackButton: "Track order",
    support: "Need help? Contact VF Shop support on WhatsApp:",
    thanks: "Thank you for shopping at VF Shop!",
    freeShipping: "Free shipping",
  },
  es: {
    pendingSubject: (code) => `Tu pedido VF Shop ${code} — completa el pago`,
    confirmedSubject: (code) => `Tu pedido VF Shop ${code} fue confirmado`,
    errorSubject: (code) => `Tu pedido VF Shop ${code} — pago no generado`,
    hello: (name) => `¡Hola, ${name}!`,
    pendingIntro:
      "Tu pedido fue registrado. Para finalizar la compra, completa el pago abajo — mientras tanto, tu pedido queda pendiente.",
    confirmedIntro:
      "¡Pago aprobado! Tu pedido fue confirmado y ya está en preparación. Sigue la entrega con el enlace de abajo.",
    errorIntro:
      "Tu pedido fue registrado, pero no pudimos generar el cobro ahora. Habla con nuestro soporte por WhatsApp para completar el pago.",
    orderTitle: "Tu pedido",
    product: "Producto",
    subtotal: "Subtotal",
    discount: "Descuento",
    shipping: "Envío",
    bump: "Producto extra",
    total: "Total",
    paymentMethod: "Forma de pago",
    howToPay: "Cómo completar el pago",
    pixTitle: "Pagar con Pix",
    pixText:
      "Escanea el código QR de abajo con la app de tu banco o copia el código Pix y pégalo en la app. La confirmación es automática.",
    pixCopy: "Código Pix copia y pega",
    boletoTitle: "Pagar con boleto",
    boletoText:
      "Abre el boleto con el botón de abajo y paga en cualquier banco o lotería. La compensación tarda de 1 a 3 días hábiles.",
    boletoButton: "Abrir boleto",
    cardTitle: "Pagar con tarjeta de crédito",
    cardText:
      "Completa el pago con tarjeta en la página segura de Mercado Pago — tus datos no pasan por la tienda. Hasta 12 cuotas.",
    cardButton: "Pagar con tarjeta",
    paypalButton: "Pagar con PayPal",
    splitPart: (n) => `Parte ${n} de 2`,
    trackText: "Sigue tu pedido con el código de abajo:",
    trackButton: "Seguir pedido",
    support: "¿Necesitas ayuda? Habla con el soporte de VF Shop por WhatsApp:",
    thanks: "¡Gracias por comprar en VF Shop!",
    freeShipping: "Envío gratis",
  },
};

/** Instruções de pagamento de UMA parte (único ou parte do dividido). */
function partInstructions(
  s: (typeof STRINGS)["pt"],
  part: OrderEmailPart,
  money: (cents: number) => string,
  locale: "pt" | "en" | "es",
): { text: string; html: string } {
  const label = methodLabel(part.method, locale);
  const amount = money(part.amountCents);
  if (part.method === "pix") {
    const text = part.copyPaste
      ? `${label} — ${amount}\n${s.pixText}\n${s.pixCopy}: ${part.copyPaste}`
      : `${label} — ${amount}\n${s.pixText}`;
    const html = `<div style="border:2px solid #16a34a;border-radius:16px;padding:18px;text-align:center;background:#f0fdf4"><p style="margin:0 0 6px;font-size:18px"><strong>${escHtml(label)} — ${escHtml(amount)}</strong></p><p style="margin:0 0 14px">${escHtml(s.pixText)}</p>${
      part.qrCodeBase64
        ? `<p style="margin:0 0 14px"><img src="data:image/png;base64,${part.qrCodeBase64}" alt="QR Code Pix" width="240" height="240" style="width:240px;max-width:80%;height:auto;background:#fff;padding:10px;border-radius:12px" /></p>`
        : ""
    }${
      part.copyPaste
        ? `<p style="margin:0 0 8px;font-weight:bold">${escHtml(s.pixCopy)}:</p><p style="word-break:break-all;background:#fff;border:1px dashed #16a34a;padding:12px;border-radius:10px;font-family:monospace;font-size:12px;text-align:left;margin:0">${escHtml(part.copyPaste)}</p><p style="margin:8px 0 0;font-size:13px;color:#475569">Toque e segure no código acima para copiar.</p>`
        : ""
    }</div>`;
    return { text, html };
  }
  if (part.method === "boleto") {
    // A linha digitável (copyPaste) existe no boleto de demonstração e
    // em alguns retornos do Mercado Pago: sem ela, o cliente não tem
    // como pagar quando não há link. Com link, o botão é o principal.
    const text = part.payUrl
      ? `${label} — ${amount}\n${s.boletoText}\n${s.boletoButton}: ${part.payUrl}${part.copyPaste ? `\nLinha digitável: ${part.copyPaste}` : ""}`
      : part.copyPaste
        ? `${label} — ${amount}\n${s.boletoText}\nLinha digitável: ${part.copyPaste}`
        : `${label} — ${amount}\n${s.boletoText}`;
    const html = `<p><strong>${escHtml(label)} — ${escHtml(amount)}</strong></p><p>${escHtml(s.boletoText)}</p>${
      part.payUrl
        ? `<p><a href="${escHtml(part.payUrl)}" style="display:inline-block;background:#0b7ab8;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">${escHtml(s.boletoButton)}</a></p>`
        : ""
    }${
      part.copyPaste
        ? `<p>Linha digitável:</p><p style="word-break:break-all;background:#f1f5f9;padding:10px;border-radius:8px;font-family:monospace;font-size:12px">${escHtml(part.copyPaste)}</p>`
        : ""
    }`;
    return { text, html };
  }
  const button = part.method === "paypal" ? s.paypalButton : s.cardButton;
  const text = part.payUrl
    ? `${label} — ${amount}\n${s.cardText}\n${button}: ${part.payUrl}`
    : `${label} — ${amount}\n${s.cardText}`;
  const html = `<p><strong>${escHtml(label)} — ${escHtml(amount)}</strong></p><p>${escHtml(s.cardText)}</p>${
    part.payUrl
      ? `<p><a href="${escHtml(part.payUrl)}" style="display:inline-block;background:#0b7ab8;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">${escHtml(button)}</a></p>`
      : ""
  }`;
  return { text, html };
}

export function buildOrderEmail(data: OrderEmailData): {
  subject: string;
  text: string;
  html: string;
} {
  const s = STRINGS[data.locale];
  const money = (cents: number) => fmtMoney(cents, data.market, data.usdRate, data.currency, data.eurPerUsd);
  const firstName = data.customerName.trim().split(/\s+/)[0] ?? "";
  const approved = data.paymentStatus === "aprovado";
  const errored = data.paymentStatus === "erro";
  const subject = approved
    ? s.confirmedSubject(data.code)
    : errored
      ? s.errorSubject(data.code)
      : s.pendingSubject(data.code);
  const intro = approved ? s.confirmedIntro : errored ? s.errorIntro : s.pendingIntro;

  const lines: string[] = [
    `${s.product}: ${data.productTitle} x ${data.quantity}`,
    `${s.subtotal}: ${money(data.subtotalCents)}`,
  ];
  if (data.discountCents > 0) lines.push(`${s.discount}: -${money(data.discountCents)}`);
  lines.push(
    `${s.shipping} (${data.shippingName}): ${data.shippingCents === 0 ? s.freeShipping : money(data.shippingCents)}`,
  );
  if (data.orderBumpCents > 0) {
    lines.push(`${s.bump} (${data.orderBumpTitle}): ${money(data.orderBumpCents)}`);
  }
  lines.push(`${s.total}: ${money(data.totalCents)}`);
  const methodText =
    data.paymentMethod === "dividido"
      ? data.parts
          ?.map((p) => `${methodLabel(p.method, data.locale)} — ${money(p.amountCents)}`)
          .join(" + ") ?? "dividido"
      : methodLabel(data.paymentMethod, data.locale);
  lines.push(`${s.paymentMethod}: ${methodText}`);

  // Instruções de pagamento.
  const paySections: { text: string; html: string }[] = [];
  if (!approved && !errored) {
    if (data.parts) {
      data.parts.forEach((part, i) => {
        const ins = partInstructions(s, part, money, data.locale);
        paySections.push({
          text: `${s.splitPart(i + 1)}\n${ins.text}`,
          html: `<h3>${escHtml(s.splitPart(i + 1))}</h3>${ins.html}`,
        });
      });
    } else {
      const ins = partInstructions(
        s,
        {
          method: data.paymentMethod,
          amountCents: data.totalCents,
          status: data.paymentStatus,
          copyPaste: data.single.copyPaste,
          payUrl: data.single.payUrl,
          qrCodeBase64: data.single.qrCodeBase64,
        },
        money,
        data.locale,
      );
      paySections.push(ins);
    }
  }

  const text = [
    s.hello(firstName),
    "",
    intro,
    "",
    `${s.orderTitle} ${data.code}`,
    ...lines,
    "",
    ...(paySections.length > 0 ? [s.howToPay, "", ...paySections.map((p) => p.text), ""] : []),
    `${s.trackText} ${data.code}`,
    `${s.trackButton}: ${TRACKING_URL}`,
    "",
    `${s.support} ${SUPPORT_WHATSAPP_DISPLAY} (${SUPPORT_WHATSAPP_URL})`,
    "",
    s.thanks,
    "VF Shop",
    STORE_URL,
  ].join("\n");

  const imgUrl = productImageUrl(data.productImage);
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#1e293b;line-height:1.5">
<div style="max-width:600px;margin:0 auto;padding:16px">
<div style="background:#fff;border-radius:18px;padding:24px;box-shadow:0 2px 10px rgba(15,23,42,.08)">
<p style="text-align:center;margin:0 0 18px"><a href="${STORE_URL}"><img src="${EMAIL_LOGO_URL}" alt="VF Shop" width="300" style="width:300px;max-width:85%;height:auto" /></a></p>
<p>${escHtml(s.hello(firstName))}</p>
<p>${escHtml(intro)}</p>
<h3 style="margin:20px 0 10px">${escHtml(s.orderTitle)} ${escHtml(data.code)}</h3>
<table role="presentation" style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:14px">
<tr>
${imgUrl ? `<td style="width:112px;padding:12px;vertical-align:top"><img src="${escHtml(imgUrl)}" alt="${escHtml(data.productTitle)}" width="96" height="96" style="width:96px;height:96px;object-fit:cover;border-radius:12px;display:block" /></td>` : ""}
<td style="padding:12px;vertical-align:top"><strong>${escHtml(data.productTitle)}</strong><br/><span style="color:#475569">${escHtml(s.product)} x ${data.quantity}</span><br/><strong style="font-size:18px;color:#0b7ab8">${escHtml(s.total)}: ${escHtml(money(data.totalCents))}</strong></td>
</tr>
</table>
<table style="width:100%;border-collapse:collapse;margin-top:10px">
${lines.map((l) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0">${escHtml(l)}</td></tr>`).join("")}
</table>
${
  paySections.length > 0
    ? `<h3 style="margin:22px 0 10px">${escHtml(s.howToPay)}</h3>${paySections.map((p) => p.html).join("")}`
    : ""
}
<p>${escHtml(s.trackText)} <strong>${escHtml(data.code)}</strong></p>
<p><a href="${TRACKING_URL}" style="display:inline-block;background:#16a34a;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">${escHtml(s.trackButton)}</a></p>
<p>${escHtml(s.support)} <a href="${SUPPORT_WHATSAPP_URL}">${escHtml(SUPPORT_WHATSAPP_DISPLAY)}</a><br/>E-mail: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
<p>${escHtml(s.thanks)}<br/>VF Shop — <a href="${STORE_URL}">${STORE_URL}</a></p>
</div>
</div>
</body></html>`;

  return { subject, text, html };
}

// ---------------------------------------------------------------------------
// Cliente SMTP mínimo (sem dependências)
// ---------------------------------------------------------------------------

function encodeSubject(subject: string): string {
  if (/^[\x20-\x7e]*$/.test(subject)) return subject;
  return `=?UTF-8?B?${Buffer.from(subject, "utf-8").toString("base64")}?=`;
}

class SmtpClient {
  private socket: Socket | null = null;
  private buffer = "";
  /** Linhas já recebidas e ainda não consumidas: o servidor pode mandar
      várias linhas num único pacote (ex.: a resposta multilinha do EHLO)
      e nenhuma pode ser descartada por não haver um leitor esperando. */
  private lines: string[] = [];
  private waiters: Array<(line: string) => void> = [];
  private closed = false;

  private onData = (chunk: Buffer) => {
    this.buffer += chunk.toString("utf-8");
    let idx: number;
    while ((idx = this.buffer.indexOf("\r\n")) >= 0) {
      const line = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 2);
      const waiter = this.waiters.shift();
      if (waiter) waiter(line);
      else this.lines.push(line);
    }
  };

  private onClose = () => {
    this.closed = true;
    const err = new Error("Conexão SMTP fechada pelo servidor.");
    for (const w of this.waiters.splice(0)) w(`__CLOSED__ ${err.message}`);
  };

  private readLine(timeoutMs: number): Promise<string> {
    const queued = this.lines.shift();
    if (queued !== undefined) return Promise.resolve(queued);
    return new Promise((resolve, reject) => {
      if (this.closed) return reject(new Error("Conexão SMTP fechada."));
      const timer = setTimeout(() => {
        const i = this.waiters.indexOf(onLine);
        if (i >= 0) this.waiters.splice(i, 1);
        reject(new Error("Tempo esgotado aguardando resposta do servidor SMTP."));
      }, timeoutMs);
      const onLine = (line: string) => {
        clearTimeout(timer);
        if (line.startsWith("__CLOSED__")) reject(new Error(line.slice(11)));
        else resolve(line);
      };
      this.waiters.push(onLine);
    });
  }

  /** Lê uma resposta SMTP completa (respostas multilinha terminam em "NNN "). */
  private async readResponse(timeoutMs = 20000): Promise<{ code: number; text: string }> {
    let last = await this.readLine(timeoutMs);
    const code = Number(last.slice(0, 3));
    let text = last.slice(4);
    while (last.charAt(3) === "-" && !Number.isNaN(code)) {
      last = await this.readLine(timeoutMs);
      text += `\n${last.slice(4)}`;
    }
    return { code, text };
  }

  private write(data: string): void {
    this.socket?.write(data);
  }

  private async command(cmd: string, expectCode: number): Promise<{ code: number; text: string }> {
    this.write(`${cmd}\r\n`);
    const res = await this.readResponse();
    if (res.code !== expectCode) {
      throw new Error(`SMTP ${cmd.split(" ")[0]} devolveu ${res.code}: ${res.text}`);
    }
    return res;
  }

  async connect(cfg: SmtpConfig): Promise<void> {
    const useTls = cfg.port === 465;
    const socket: Socket = useTls
      ? tlsConnect({ host: cfg.host, port: cfg.port, servername: cfg.host })
      : netConnect({ host: cfg.host, port: cfg.port });
    this.socket = socket;
    socket.setTimeout(20000, () => socket.destroy(new Error("Tempo esgotado na conexão SMTP.")));
    socket.on("data", this.onData);
    socket.on("close", this.onClose);
    socket.on("error", () => {
      /* o onClose trata o fechamento; o erro é devolvido via readLine */
    });
    const greeting = await this.readResponse();
    if (greeting.code !== 220) {
      throw new Error(`Servidor SMTP devolveu ${greeting.code} na saudação.`);
    }
    let ehlo = await this.command("EHLO vf-shop", 250);
    const supportsStartTls = /STARTTLS/i.test(ehlo.text);
    if (!useTls && supportsStartTls) {
      await this.command("STARTTLS", 220);
      const upgraded = tlsConnect({ socket, servername: cfg.host });
      this.socket = upgraded;
      upgraded.setTimeout(20000, () => upgraded.destroy(new Error("Tempo esgotado na conexão SMTP.")));
      upgraded.on("data", this.onData);
      upgraded.on("close", this.onClose);
      upgraded.on("error", () => {});
      ehlo = await this.command("EHLO vf-shop", 250);
    }
    if (cfg.user && cfg.pass) {
      if (/AUTH.*LOGIN/i.test(ehlo.text)) {
        await this.command("AUTH LOGIN", 334);
        await this.command(Buffer.from(cfg.user, "utf-8").toString("base64"), 334);
        await this.command(Buffer.from(cfg.pass, "utf-8").toString("base64"), 235);
      } else if (/AUTH/i.test(ehlo.text)) {
        const token = Buffer.from(`\0${cfg.user}\0${cfg.pass}`, "utf-8").toString("base64");
        await this.command(`AUTH PLAIN ${token}`, 235);
      }
    }
  }

  async send(cfg: SmtpConfig, mail: { from: string; to: string; subject: string; text: string; html: string; listUnsubscribeUrl?: string }): Promise<void> {
    await this.command(`MAIL FROM:<${cfg.from}>`, 250);
    await this.command(`RCPT TO:<${mail.to}>`, 250);
    await this.command("DATA", 354);
    const boundary = `vfshop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const dotStuff = (body: string) =>
      body
        .split(/\r?\n/)
        .map((l) => (l.startsWith(".") ? `.${l}` : l))
        .join("\r\n");
    const message = [
      `From: VF Shop <${cfg.from}>`,
      `To: ${mail.to}`,
      `Subject: ${encodeSubject(mail.subject)}`,
      ...(mail.listUnsubscribeUrl
        ? [`List-Unsubscribe: <${mail.listUnsubscribeUrl}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"]
        : []),
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      dotStuff(mail.text),
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      dotStuff(mail.html),
      `--${boundary}--`,
      "",
    ].join("\r\n");
    this.write(`${message}\r\n.\r\n`);
    const res = await this.readResponse();
    if (res.code !== 250) throw new Error(`SMTP DATA devolveu ${res.code}: ${res.text}`);
    try {
      await this.command("QUIT", 221);
    } catch {
      /* o e-mail já foi aceito; ignorar erro no QUIT */
    }
  }

  close(): void {
    try {
      this.socket?.destroy();
    } catch {
      /* ignorar */
    }
    this.socket = null;
  }
}

export async function sendMailSmtp(
  cfg: SmtpConfig,
  mail: { from: string; to: string; subject: string; text: string; html: string; listUnsubscribeUrl?: string },
): Promise<void> {
  const client = new SmtpClient();
  try {
    await client.connect(cfg);
    await client.send(cfg, mail);
  } finally {
    client.close();
  }
}

export interface OrderEmailSettings {
  emailEnabled: boolean;
  emailFrom: string;
  emailSmtpHost: string;
  emailSmtpPort: number;
  emailSmtpUser: string;
  emailSmtpPass: string;
}

export function orderEmailConfigured(s: OrderEmailSettings): boolean {
  return (
    s.emailEnabled &&
    s.emailFrom.trim().length > 0 &&
    s.emailSmtpHost.trim().length > 0 &&
    s.emailSmtpUser.trim().length > 0 &&
    s.emailSmtpPass.trim().length > 0
  );
}

/**
 * Envia o e-mail do pedido. Nunca lança erro: sem configuração, com o
 * envio desligado ou se o SMTP falhar, só registra no log do servidor
 * (sem dados sensíveis) e o pedido segue normal. Retorna true quando o
 * e-mail foi aceito pelo servidor SMTP.
 */
export async function sendOrderEmail(
  settings: OrderEmailSettings,
  data: OrderEmailData,
): Promise<boolean> {
  if (!orderEmailConfigured(settings)) return false;
  const mail = buildOrderEmail(data);
  try {
    await sendMailSmtp(
      {
        host: settings.emailSmtpHost.trim(),
        port: settings.emailSmtpPort,
        user: settings.emailSmtpUser.trim(),
        pass: settings.emailSmtpPass,
        from: settings.emailFrom.trim(),
      },
      { from: settings.emailFrom.trim(), to: data.email, subject: mail.subject, text: mail.text, html: mail.html },
    );
    return true;
  } catch (e) {
    // Nunca quebrar o pedido por causa do e-mail — e nunca registrar
    // senha, token ou o conteúdo do e-mail no log.
    console.error(
      `[order-email] Falha ao enviar e-mail do pedido ${data.code} para ${data.email}: ${e instanceof Error ? e.message : "erro desconhecido"}`,
    );
    return false;
  }
}
