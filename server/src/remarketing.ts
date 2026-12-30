// Remarketing por e-mail da VF Shop (2026-12-16).
// Modelos editáveis no Admin em PT/EN/ES. Só sai para quem autorizou
// contato ou tem pedido legítimo relacionado; todo e-mail leva
// descadastro em 1 clique e identificação da loja. Nada aqui inventa
// desconto, estoque ou prazo: cupom/valor/link vêm dos dados reais.

export type RemarketingLocale = "pt" | "en" | "es";
export type RemarketingFlowId =
  | "pending"
  | "welcome"
  | "couponReminder"
  | "postPurchase"
  | "winback";

export interface RemarketingTemplate {
  subjectPt: string; subjectEn: string; subjectEs: string;
  bodyPt: string; bodyEn: string; bodyEs: string;
}
export interface RemarketingFlow extends RemarketingTemplate {
  enabled: boolean;
  delayHours: number;
}
export interface EmailRemarketingSettings {
  enabled: boolean;
  maxPerCustomer30Days: number;
  minDaysBetween: number;
  batchSize: number;
  flows: Record<RemarketingFlowId, RemarketingFlow>;
}

const flow = (
  delayHours: number,
  t: RemarketingTemplate,
): RemarketingFlow => ({ enabled: true, delayHours, ...t });

export const DEFAULT_EMAIL_REMARKETING: EmailRemarketingSettings = {
  // Nasce desligado: o dono liga no Admin depois de configurar o SMTP
  // e enviar o e-mail de teste. Sem SMTP, nada é tentado.
  enabled: false,
  maxPerCustomer30Days: 4,
  minDaysBetween: 3,
  batchSize: 50,
  flows: {
    pending: flow(4, {
      subjectPt: "Seu pedido {codigo} está aguardando pagamento",
      subjectEn: "Your order {codigo} is waiting for payment",
      subjectEs: "Tu pedido {codigo} está esperando el pago",
      bodyPt: "Olá, {nome}!\n\nSeu pedido {codigo} de {produto} ({valor}) ficou aguardando pagamento. Para finalizar, é só abrir o link seguro abaixo e concluir no seu celular:\n{link}\n\nVocê pode pagar com Pix, boleto ou cartão de crédito em até 12x no checkout seguro da loja. Se já pagou, desconsidere esta mensagem. Qualquer dúvida, responda este e-mail ou fale com o suporte da VF Shop.",
      bodyEn: "Hello, {nome}!\n\nYour order {codigo} for {produto} ({valor}) is waiting for payment. To finish, just open the secure link below and complete it on your phone:\n{link}\n\nIf you already paid, please ignore this message. Questions? Reply to this email or contact VF Shop support.",
      bodyEs: "¡Hola, {nome}!\n\nTu pedido {codigo} de {produto} ({valor}) quedó esperando el pago. Para finalizar, abre el enlace seguro de abajo y complétalo en tu celular:\n{link}\n\nSi ya pagaste, ignora este mensaje. ¿Dudas? Responde este e-mail o habla con el soporte de VF Shop.",
    }),
    welcome: flow(1, {
      subjectPt: "Bem-vindo(a) à VF Shop — seu cupom {cupom}",
      subjectEn: "Welcome to VF Shop — your coupon {cupom}",
      subjectEs: "Bienvenido(a) a VF Shop — tu cupón {cupom}",
      bodyPt: "Olá, {nome}!\n\nObrigado por se cadastrar na VF Shop. Seu cupom {cupom} vale na primeira compra: é só informar o código no checkout.\n\nVeja a loja aqui: {link}\n\nNo Brasil, a Entrega Padrão tem frete grátis e prazo de 3 a 5 dias úteis, podendo variar conforme a cidade. Você paga com Pix, boleto ou cartão em até 12x. Qualquer dúvida, responda este e-mail.",
      bodyEn: "Hello, {nome}!\n\nThanks for signing up at VF Shop. Your coupon {cupom} works on your first purchase: just enter the code at checkout.\n\nVisit the store here: {link}\n\nQuestions? Just reply to this email.",
      bodyEs: "¡Hola, {nome}!\n\nGracias por registrarte en VF Shop. Tu cupón {cupom} vale en la primera compra: solo informa el código al pagar.\n\nMira la tienda aquí: {link}\n\n¿Dudas? Responde este e-mail.",
    }),
    couponReminder: flow(72, {
      subjectPt: "Seu cupom {cupom} ainda está valendo",
      subjectEn: "Your coupon {cupom} is still valid",
      subjectEs: "Tu cupón {cupom} todavía está vigente",
      bodyPt: "Olá, {nome}!\n\nPassando para lembrar: seu cupom {cupom} de primeira compra continua valendo na VF Shop. Use o código no checkout quando for comprar.\n\nLoja: {link}\n\nFrete grátis na Entrega Padrão, prazo de 3 a 5 dias úteis. Pix, boleto ou cartão em até 12x.",
      bodyEn: "Hello, {nome}!\n\nA quick reminder: your first-purchase coupon {cupom} is still valid at VF Shop. Use the code at checkout when you shop.\n\nStore: {link}",
      bodyEs: "¡Hola, {nome}!\n\nSolo para recordar: tu cupón {cupom} de primera compra sigue vigente en VF Shop. Usa el código al pagar cuando compres.\n\nTienda: {link}",
    }),
    postPurchase: flow(72, {
      subjectPt: "Seu pedido {codigo} chegou? Conte para a gente",
      subjectEn: "Did your order {codigo} arrive? Tell us",
      subjectEs: "¿Llegó tu pedido {codigo}? Cuéntanos",
      bodyPt: "Olá, {nome}!\n\nSeu pedido {codigo} de {produto} foi entregue. Esperamos que esteja gostando!\n\nSe puder, deixe uma avaliação real na página do produto — ajuda a VF Shop e outros clientes: {link}\n\nQualquer problema com o produto ou a entrega, responda este e-mail que a gente resolve.",
      bodyEn: "Hello, {nome}!\n\nYour order {codigo} for {produto} was delivered. We hope you are enjoying it!\n\nIf you can, leave a real review on the product page — it helps VF Shop and other customers: {link}\n\nAny problem with the product or delivery, reply to this email and we will sort it out.",
      bodyEs: "¡Hola, {nome}!\n\nTu pedido {codigo} de {produto} fue entregado. ¡Esperamos que te esté gustando!\n\nSi puedes, deja una evaluación real en la página del producto: ayuda a VF Shop y a otros clientes: {link}\n\nCualquier problema con el producto o la entrega, responde este e-mail y lo resolvemos.",
    }),
    winback: flow(720, {
      subjectPt: "Sentimos sua falta na VF Shop, {nome}",
      subjectEn: "We miss you at VF Shop, {nome}",
      subjectEs: "Te extrañamos en VF Shop, {nome}",
      bodyPt: "Olá, {nome}!\n\nFaz um tempo que você não compra na VF Shop. A loja ganhou produtos novos e ofertas do dia — dá uma olhada quando puder: {link}\n\n{cupom_linha}",
      bodyEn: "Hello, {nome}!\n\nIt has been a while since your last VF Shop order. The store has new products and daily deals — take a look when you can: {link}\n\n{cupom_linha}",
      bodyEs: "¡Hola, {nome}!\n\nHace un tiempo que no compras en VF Shop. La tienda tiene productos nuevos y ofertas del día: échale un vistazo cuando puedas: {link}\n\n{cupom_linha}",
    }),
  },
};

export const REMARKETING_FLOW_LABELS: Record<RemarketingFlowId, string> = {
  pending: "Carrinho / pedido pendente",
  welcome: "Boas-vindas do cadastro com cupom",
  couponReminder: "Lembrete do cupom sem compra",
  postPurchase: "Pós-compra e pedido de avaliação",
  winback: "Recuperação de cliente antigo",
};

const FOOTER: Record<RemarketingLocale, { why: string; unsub: string; contact: string }> = {
  pt: {
    why: "Você recebeu este e-mail porque autorizou contato da VF Shop ou fez um pedido na loja.",
    unsub: "Não quero mais receber e-mails de ofertas",
    contact: "VF Shop — suporte: suporte.vfshop@gmail.com · WhatsApp (87) 99154-5250",
  },
  en: {
    why: "You received this email because you agreed to hear from VF Shop or placed an order with us.",
    unsub: "Unsubscribe from offer emails",
    contact: "VF Shop — support: suporte.vfshop@gmail.com · WhatsApp +55 87 99154-5250",
  },
  es: {
    why: "Recibiste este e-mail porque autorizaste contacto de VF Shop o hiciste un pedido en la tienda.",
    unsub: "No quiero recibir más e-mails de ofertas",
    contact: "VF Shop — soporte: suporte.vfshop@gmail.com · WhatsApp +55 87 99154-5250",
  },
};

function esc(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export interface RemarketingVars {
  nome: string;
  produto: string;
  valor: string;
  cupom: string;
  codigo: string;
  link: string;
}

function fill(text: string, vars: RemarketingVars, locale: RemarketingLocale): string {
  const couponLine = vars.cupom
    ? locale === "en"
      ? `Use coupon ${vars.cupom} at checkout.`
      : locale === "es"
        ? `Usa el cupón ${vars.cupom} al pagar.`
        : `Use o cupom ${vars.cupom} no checkout.`
    : "";
  return text
    .replaceAll("{nome}", vars.nome || (locale === "en" ? "there" : locale === "es" ? "hola" : "tudo bem"))
    .replaceAll("{produto}", vars.produto)
    .replaceAll("{valor}", vars.valor)
    .replaceAll("{cupom}", vars.cupom)
    .replaceAll("{cupom_linha}", couponLine)
    .replaceAll("{codigo}", vars.codigo)
    .replaceAll("{link}", vars.link)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function renderRemarketingEmail(
  template: RemarketingTemplate,
  locale: RemarketingLocale,
  vars: RemarketingVars,
  unsubscribeUrl: string,
): { subject: string; text: string; html: string } {
  const subjectRaw =
    locale === "en" ? template.subjectEn : locale === "es" ? template.subjectEs : template.subjectPt;
  const bodyRaw = locale === "en" ? template.bodyEn : locale === "es" ? template.bodyEs : template.bodyPt;
  const subject = fill(subjectRaw, vars, locale);
  const body = fill(bodyRaw, vars, locale);
  const f = FOOTER[locale];
  const text = [body, "", "—", f.why, `${f.unsub}: ${unsubscribeUrl}`, f.contact, "https://vf-shop-zmeb.onrender.com"].join("\n");
  const htmlBody = body
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br/>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`)
    .join("");
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1e293b;line-height:1.55;max-width:600px;margin:0 auto;padding:16px">
<h2 style="color:#0b7ab8">VF Shop</h2>
${htmlBody}
<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px"/>
<p style="font-size:12px;color:#64748b">${esc(f.why)}<br/><a href="${esc(unsubscribeUrl)}">${esc(f.unsub)}</a><br/>${esc(f.contact)}<br/><a href="https://vf-shop-zmeb.onrender.com">vf-shop-zmeb.onrender.com</a></p>
</body></html>`;
  return { subject, text, html };
}

export function mergeRemarketingSettings(
  raw: Partial<EmailRemarketingSettings> | undefined | null,
): EmailRemarketingSettings {
  const d = DEFAULT_EMAIL_REMARKETING;
  const flows = { ...d.flows };
  for (const id of Object.keys(d.flows) as RemarketingFlowId[]) {
    flows[id] = { ...d.flows[id], ...(raw?.flows?.[id] ?? {}) };
    // Prazo novo pedido pelo dono: frete grátis de 3 a 5 dias úteis.
    flows[id].bodyPt = flows[id].bodyPt.replaceAll(
      "prazo de 3 a 8 dias úteis",
      "prazo de 3 a 5 dias úteis",
    );
  }
  return {
    enabled: raw?.enabled === true,
    maxPerCustomer30Days: Math.min(30, Math.max(1, raw?.maxPerCustomer30Days ?? d.maxPerCustomer30Days)),
    minDaysBetween: Math.min(90, Math.max(0, raw?.minDaysBetween ?? d.minDaysBetween)),
    batchSize: Math.min(200, Math.max(1, raw?.batchSize ?? d.batchSize)),
    flows,
  };
}
