// VF Shop — server actions.
//
// Data model:
// - settings: one JSON document (id=1) with product, prices, media URLs,
//   description blocks, coupons, shipping options, countdown, WhatsApp,
//   Mercado Pago credentials and the admin PIN. Seeded once from the
//   owner's supplied product facts; everything is editable in Admin.
// - reviews: rows managed in Admin; the owner-supplied delivery photos were
//   attached to customer reviews once via `seedLaunchContent` at the owner's
//   explicit request.
// - orders: placed orders with Shopee-style status + stage timestamps.
//
// Payments go through the `createPayment` service below. When a Mercado
// Pago Access Token is saved in Admin, it creates real charges through the
// Mercado Pago API (Pix and boleto via POST /v1/payments; credit card
// charged INSIDE the store's own checkout via POST /v1/payments with the
// card token the browser created with the Public Key — the customer picks
// installments (1-12x) right in the store and never leaves for the
// Mercado Pago page; raw card data never reaches this server. Without a
// card token (old client, no Public Key saved) the card falls back to a
// card-only Checkout Pro preference at POST /checkout/preferences).
// Without a token it runs in a clearly-labeled demo mode so the whole
// checkout/tracking flow works end to end.

import { defineAction, z, type ActionsModule, type Ctx } from "./sdk";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { REVIEWS_143, REVIEWS_143_SENTINEL } from "./reviews143";
import { REVIEW_TRANSLATIONS_EN } from "./reviews-en";
import { REVIEW_TRANSLATIONS_ES } from "./reviews-es";
import { BUMP_REVIEW_TRANSLATIONS } from "./bump-reviews-i18n";
import { CATALOG_ES, CATALOG_EN_FIXES } from "./catalog-es";
import { CATALOG_REVIEW_TRANSLATIONS } from "./catalog-review-translations";
import { CATALOG_PHOTOS_EN, CATALOG_PHOTOS_ES, DESCRIPTION_IMAGE_REPLACEMENTS, CLEAN_PHOTO_URL_REPLACEMENTS } from "./catalog-photos-i18n";
import { BULK_PRODUCTS, BULK_CATALOG_VERSION, BULK_BEFORE_AFTER_FIXES, BULK_PHOTO_FIXES, BULK_COLOR_FIXES, NEW_PRODUCTS_2026_12_26, NEW_PRODUCT_WAP_W3_2026_12_31, DEPILADOR_4EM1_UPDATE_2026_12_27, DEPILADOR_4EM1_GIF, DUPLICATE_PRODUCTS_TO_UNPUBLISH, type BulkProduct } from "./bulk-products";
import { BULK_PHOTO_REVIEW_FIXES } from "./bulk-photo-review-fixes";
import { CJ_PRODUCTS, CJ_CATALOG_VERSION, type CjProduct } from "./cj-products";
import { CJ_SEASONAL_PRODUCTS, CJ_SEASONAL_VERSION } from "./cj-seasonal-products";
import { CJ_NEW_PRODUCTS, CJ_NEW_VERSION } from "./cj-new-products";
import { CJ_WAREHOUSE_PRODUCTS, CJ_WAREHOUSE_VERSION } from "./cj-warehouse-products";
import {
  buildOrderEmail,
  orderEmailConfigured,
  sendMailSmtp,
  sendOrderEmail,
  type OrderEmailData,
  type OrderEmailPart,
} from "./email";
import {
  DEFAULT_EMAIL_REMARKETING,
  mergeRemarketingSettings,
  renderRemarketingEmail,
  type RemarketingFlowId,
  type RemarketingLocale,
} from "./remarketing";
import {
  generateVapidKeys,
  sendWebPush,
  vapidPublicFromPrivate,
  vapidPublicMatches,
  type PushPayload,
  type VapidKeys,
} from "./push";

// ---------------------------------------------------------------------------
// Settings shape
// ---------------------------------------------------------------------------

const descBlock = z.object({
  type: z.enum(["heading", "text", "image", "video"]),
  content: z.string().max(4000),
});
const coupon = z.object({
  code: z.string().min(1).max(30),
  percent: z.number().int().min(1).max(90),
  // Cupom ativo? Desligado = não vale no checkout. Escopo: "" = toda
  // a loja; slug de um produto = só vale naquele produto. Código de
  // afiliado: "" = cupom da loja; código = cupom personalizado daquele
  // afiliado, só vale em pedidos com o ref dele.
  active: z.boolean().default(true),
  productSlug: z.string().max(80).default(""),
  affiliateCode: z.string().max(40).default(""),
});
const shippingOption = z.object({
  id: z.string().min(1).max(30),
  name: z.string().min(1).max(80),
  priceCents: z.number().int().min(0).max(100000),
  eta: z.string().min(1).max(80),
});
const quantityTier = z.object({
  minQty: z.number().int().min(1).max(99),
  percent: z.number().int().min(0).max(90),
});
// Pixels de anúncio (Admin > Anúncios / Pixels). Todos opcionais e
// vazios por padrão: sem ID, nenhum script é carregado. Regras de
// formato (mesmas do cliente em client/src/pixels.ts):
// - Meta Pixel: só números (ex.: 123456789012345).
// - Google Ads / Google Tag: AW- + dígitos (ex.: AW-123456789) ou
//   G- + letras/dígitos (ex.: G-ABC1234567).
// - TikTok Pixel: letras e dígitos (ex.: C1234567890123456).
const adPixelsSchema = z.object({
  metaPixelId: z.string().max(30).default(""),
  googleAdsId: z.string().max(30).default(""),
  tiktokPixelId: z.string().max(30).default(""),
});
const DEFAULT_AD_PIXELS: z.infer<typeof adPixelsSchema> = {
  metaPixelId: "",
  googleAdsId: "",
  tiktokPixelId: "",
};
export function validateAdPixels(p: z.infer<typeof adPixelsSchema>): string | null {
  const meta = p.metaPixelId.trim();
  if (meta && !/^\d{5,20}$/.test(meta)) {
    return "ID do Meta Pixel inválido: use só números (ex.: 123456789012345).";
  }
  const g = p.googleAdsId.trim();
  if (g && !/^(AW-\d{5,12}|G-[A-Z0-9]{5,15})$/i.test(g)) {
    return "ID do Google Ads inválido: use AW- seguido de números (ex.: AW-123456789) ou G- seguido de letras e números (ex.: G-ABC1234567).";
  }
  const tt = p.tiktokPixelId.trim();
  if (tt && !/^[A-Za-z0-9]{8,32}$/.test(tt)) {
    return "ID do Pixel do TikTok inválido: use letras e números (ex.: C1234567890123456).";
  }
  return null;
}
// Order bump (Admin > Order bump): produto extra oferecido no checkout.
// Desligado por padrão. Quando ligado e o cliente marca a caixinha, o
// preço é somado ao total do pedido. Regra documentada: o desconto de
// cupom e o desconto progressivo por quantidade valem SÓ para o produto
// principal, nunca para o order bump; o order bump também não tem
// desconto Pix nem entra na comissão do afiliado — o valor vai integral
// para a loja (o dono vê isso no pedido, em orderBumpCents).
const orderBumpSchema = z.object({
  enabled: z.boolean().default(false),
  title: z.string().max(120).default(""),
  titleEn: z.string().max(120).default(""),
  titleEs: z.string().max(120).default(""),
  description: z.string().max(300).default(""),
  descriptionEn: z.string().max(300).default(""),
  descriptionEs: z.string().max(300).default(""),
  priceCents: z.number().int().min(0).max(100000000).default(0),
  imageUrl: z.string().max(2000).default(""),
  // Carrossel de produtos relacionados da vitrine no checkout.
  // Ligado por padrão; productSlugs vazio = seleção automática por
  // nicho/palavras do produto principal. Com slugs, só eles aparecem
  // (na ordem da lista), sempre excluindo o produto já comprado.
  carouselEnabled: z.boolean().default(true),
  productSlugs: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
});
const DEFAULT_ORDER_BUMP: z.infer<typeof orderBumpSchema> = {
  enabled: false,
  title: "",
  titleEn: "",
  titleEs: "",
  description: "",
  descriptionEn: "",
  descriptionEs: "",
  priceCents: 0,
  imageUrl: "",
  carouselEnabled: true,
  productSlugs: [],
};

// Categorias de nicho da loja grande (2026-12-15): criadas
// automaticamente, editáveis no Admin (nome PT/EN/ES, ícone, imagem,
// ordem, ligar/desligar). O produto guarda o slug da categoria no
// campo category que já existia; texto livre antigo é normalizado
// para o slug do nicho mais próximo na leitura do catálogo público.
const storeCategory = z.object({
  slug: z.string().min(1).max(60),
  namePt: z.string().min(1).max(80),
  nameEn: z.string().min(1).max(80),
  nameEs: z.string().min(1).max(80),
  icon: z.string().max(40).default("layout-grid"),
  imageUrl: z.string().max(2000).default(""),
  sortOrder: z.number().int().min(0).max(999).default(0),
  enabled: z.boolean().default(true),
});
type StoreCategory = z.infer<typeof storeCategory>;
const DEFAULT_CATEGORIES: StoreCategory[] = [
  { slug: "utensilios-de-cozinha", namePt: "Utensílios de Cozinha", nameEn: "Kitchen Utensils", nameEs: "Utensilios de Cocina", icon: "chef-hat", imageUrl: "", sortOrder: 10, enabled: true },
  { slug: "eletronicos", namePt: "Eletrônicos", nameEn: "Electronics", nameEs: "Electrónica", icon: "smartphone", imageUrl: "", sortOrder: 20, enabled: true },
  { slug: "casa-e-decoracao", namePt: "Casa e Decoração", nameEn: "Home & Decor", nameEs: "Hogar y Decoración", icon: "sofa", imageUrl: "", sortOrder: 30, enabled: true },
  { slug: "pet", namePt: "Pet", nameEn: "Pet", nameEs: "Mascotas", icon: "paw-print", imageUrl: "", sortOrder: 40, enabled: true },
  { slug: "beleza-e-cuidados", namePt: "Beleza e Cuidados", nameEn: "Beauty & Care", nameEs: "Belleza y Cuidado", icon: "sparkles", imageUrl: "", sortOrder: 50, enabled: true },
  { slug: "ferramentas-e-utilidades", namePt: "Ferramentas e Utilidades", nameEn: "Tools & Utilities", nameEs: "Herramientas y Utilidades", icon: "wrench", imageUrl: "", sortOrder: 60, enabled: true },
  { slug: "esporte-e-lazer", namePt: "Esporte e Lazer", nameEn: "Sports & Leisure", nameEs: "Deporte y Ocio", icon: "dumbbell", imageUrl: "", sortOrder: 70, enabled: true },
  { slug: "infantil", namePt: "Infantil", nameEn: "Kids", nameEs: "Infantil", icon: "baby", imageUrl: "", sortOrder: 80, enabled: true },
  { slug: "moda-e-vestuario", namePt: "Moda e Vestuário", nameEn: "Fashion & Clothing", nameEs: "Moda y Ropa", icon: "shirt", imageUrl: "", sortOrder: 90, enabled: true },
];
const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "utensilios-de-cozinha": ["cozinha","kitchen","cocina","panela","frigideira","faca","talher","garfo","colher","copo","garrafa termica","air fryer","liquidificador","cafeteira","utensilio","cookware","knife","pan ","pot ","blender","coffee maker","espatula","tabua de corte","churrasco","fogao"],
  "eletronicos": ["eletronico","electronic","electronica","celular","smartphone","fone","headphone","earbud","carregador","charger","usb","bluetooth","smartwatch","relogio inteligente","camera","drone","teclado","mouse","notebook","tablet","caixa de som","speaker","led ","lampada inteligente","power bank","cabo usb","adaptador"],
  "casa-e-decoracao": ["casa","decoracao","home decor","hogar","decoracion","sofa","almofada","cortina","tapete","luminaria","abajur","quadro","vaso","organizador","limpeza","escova de limpeza","aspirador","mop","banheiro","quarto","sala","moveis","furniture","bedding","lençol","lencol","toalha"],
  "pet": ["pet","cachorro","gato","dog","cat","mascota","perro","coleira","racao","comedouro","bebedouro pet","arranhador","aquario","hamster","passaro","veterinario","brinquedo para cachorro","brinquedo para gato"],
  "beleza-e-cuidados": ["beleza","beauty","belleza","maquiagem","makeup","skincare","pele","cabelo","hair","depilador","shaver","trimmer","barbeador","secador","chapinha","perfume","cosmetico","unha","massageador","cuidados pessoais","personal care","escova de dente eletrica"],
  "ferramentas-e-utilidades": ["ferramenta","tool","herramienta","furadeira","parafusadeira","chave de fenda","alicate","martelo","trena","utilidade","utility","organizacao","suporte","gancho","fita adesiva","cola","jardim","garden","mangueira","lanterna","flashlight"],
  "esporte-e-lazer": ["esporte","sport","deporte","fitness","academia","gym","yoga","bicicleta","bike","camping","acampamento","pesca","fishing","futebol","corrida","running","halter","dumbbell","treino","workout","lazer","leisure","praia","beach"],
  "infantil": ["infantil","kids","crianca","bebe","baby","bebe","brinquedo","toy","juguete","escolar","mamadeira","fralda","carrinho de bebe","pelucia","plush","boneca","doll"],
  "moda-e-vestuario": ["roupa","moda","vestuario","clothing","fashion","ropa","leggings","dress","vestido","jacket","jaqueta","swimwear","biquini","kimono","thermal","termica","fleece","pajamas","pijama","shorts","tights","meia-calca"],
};
function normalizeCategoryText(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
/** Sugere o nicho pelo título/descrição/categoria de origem (PT/EN/ES).
 *  Sem sinal claro devolve "" — nunca inventa categoria. */
export function suggestCategorySlug(...parts: string[]): string {
  const text = normalizeCategoryText(parts.filter(Boolean).join(" \n "));
  if (!text.trim()) return "";
  let best = ""; let bestScore = 0;
  for (const [slug, words] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;
    for (const w of words) if (text.includes(normalizeCategoryText(w))) score += w.length > 6 ? 2 : 1;
    if (score > bestScore) { bestScore = score; best = slug; }
  }
  return bestScore > 0 ? best : "";
}
/** Normaliza o campo category (slug novo ou texto livre antigo) para o
 *  slug de um nicho existente; "" quando não dá para saber. */
function categorySlugOf(raw: string, categories: StoreCategory[], hint = ""): string {
  const v = normalizeCategoryText((raw ?? "").trim());
  if (v) {
    const exact = categories.find((c) => c.slug === v || normalizeCategoryText(c.namePt) === v || normalizeCategoryText(c.nameEn) === v || normalizeCategoryText(c.nameEs) === v);
    if (exact) return exact.slug;
    const byText = suggestCategorySlug(raw);
    if (byText && categories.some((c) => c.slug === byText)) return byText;
  }
  const byHint = suggestCategorySlug(hint);
  return byHint && categories.some((c) => c.slug === byHint) ? byHint : "";
}

const supplierCred = z.object({
  enabled: z.boolean(),
  apiKey: z.string().max(500),
  apiSecret: z.string().max(500),
  storeId: z.string().max(200),
});
const suppliersSchema = z.object({
  aliexpress: supplierCred,
  cj: supplierCred,
  dropi: supplierCred,
});
type Suppliers = z.infer<typeof suppliersSchema>;

const EMPTY_SUPPLIER: Suppliers["aliexpress"] = {
  enabled: false,
  apiKey: "",
  apiSecret: "",
  storeId: "",
};

// Ofertas da loja (Admin > Configurações > Ofertas): nome da oferta,
// itens do "ledzinho" (faixinha rolante do topo), ligar/desligar as
// faixas e o cronômetro — tudo editável sem mexer em código.
// Padrão desde 2026-12-15 (pedido do Flavio): OFERTA DO DIA, com o
// relógio contando só até o fim do dia (23:59 America/Sao_Paulo) e
// reiniciando no dia seguinte. Configuração antiga salva no banco não
// tem este campo, então ganha este padrão na leitura (loadSettings) —
// é assim que a troca sai da Oferta de Natal no site no ar sem apagar
// nenhuma outra configuração do dono.
const offerText = z.string().max(120);
const offerSchema = z.object({
  // Ledzinho + cronômetro do topo: desligado por padrão desde
  // 2026-12-18 (pedido do Flavio). Ofertas dentro da página seguem.
  topBarEnabled: z.boolean().default(false),
  showMarquee: z.boolean().default(true),
  showOfferBar: z.boolean().default(true),
  namePt: offerText.default("OFERTA DO DIA"),
  nameEn: offerText.default("DEAL OF THE DAY"),
  nameEs: offerText.default("OFERTA DEL DÍA"),
  subtitlePt: z.string().max(200).default("Preços especiais só hoje — aproveite!"),
  subtitleEn: z.string().max(200).default("Special prices today only — don't miss out!"),
  subtitleEs: z.string().max(200).default("Precios especiales solo hoy — ¡aprovecha!"),
  marqueePt: z.array(z.string().max(120)).max(10).default([]),
  marqueeEn: z.array(z.string().max(120)).max(10).default([]),
  marqueeEs: z.array(z.string().max(120)).max(10).default([]),
  countdownMode: z.enum(["endOfDay", "fixed", "minutes"]).default("minutes"),
  // Data/hora fixa de expiração no modo "fixed", como digitada no
  // Admin (datetime-local, horário de Brasília): "2026-12-20T23:59".
  countdownEndsAt: z.string().max(40).default(""),
});
type StoreOffer = z.infer<typeof offerSchema>;
const DEFAULT_OFFER: StoreOffer = {
  topBarEnabled: false,
  showMarquee: true,
  showOfferBar: true,
  namePt: "OFERTA DO DIA",
  nameEn: "DEAL OF THE DAY",
  nameEs: "OFERTA DEL DÍA",
  subtitlePt: "Preços especiais só hoje — aproveite!",
  subtitleEn: "Special prices today only — don't miss out!",
  subtitleEs: "Precios especiales solo hoy — ¡aprovecha!",
  marqueePt: [
    "OFERTA DO DIA",
    "10% OFF na primeira compra",
    "Use o cupom VFSHOP10 no checkout",
    "Leve 2 ou 3 unidades e economize ainda mais",
    "Frete grátis na Entrega Padrão",
  ],
  marqueeEn: [
    "DEAL OF THE DAY",
    "10% OFF your first purchase",
    "Use coupon VFSHOP10 at checkout",
    "Take 2 or 3 units and save even more",
    "INTERNATIONAL DELIVERY — US$ 9.98",
  ],
  marqueeEs: [
    "OFERTA DEL DÍA",
    "10% OFF en tu primera compra",
    "Usa el cupón VFSHOP10 al pagar",
    "Lleva 2 o 3 unidades y ahorra aún más",
    "ENTREGA INTERNACIONAL — US$ 9,98",
  ],
  countdownMode: "minutes",
  countdownEndsAt: "",
};

// Mensagens prontas de WhatsApp (Admin > WhatsApp / Atendimento,
// pedido do dono em 2026-12-15): modelos editáveis para ele copiar e
// colar quando o cliente chamar no WhatsApp. A loja NÃO lê nem
// responde o WhatsApp dele sozinha. Variáveis entre chaves são
// preenchidas na tela do Admin: {nome} {produto} {preco} {cupom}
// {link_loja} {link_produto} {link_pedido} {link_rastreio} {codigo_pedido}.
const whatsappTemplate = z.object({
  id: z.string().min(1).max(60),
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(2000),
});
type WhatsAppTemplate = z.infer<typeof whatsappTemplate>;
const DEFAULT_WHATSAPP_WELCOME =
  "Olá! Preciso de ajuda com minha compra na VF Shop.";
const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  { id: "boas-vindas", title: "Boas-vindas e apresentação", body: "Olá, {nome}! Seja bem-vindo(a) à VF Shop. Aqui você encontra produtos selecionados com frete grátis na Entrega Padrão e compra garantida. Me conta: o que você está procurando hoje? Se quiser, veja a loja aqui: {link_loja}" },
  { id: "preco-oferta", title: "Preço e oferta do dia com cupom", body: "Oi, {nome}! O {produto} está na oferta do dia por {preco}. E tem cupom: usando {cupom} no checkout você ganha desconto na primeira compra. A oferta é só hoje, tá? Garanta o seu aqui: {link_produto}" },
  { id: "como-comprar", title: "Como comprar passo a passo", body: "É rapidinho, {nome}: 1) Abra a página do produto: {link_produto} 2) Toque em Comprar Agora. 3) Preencha seus dados e o endereço de entrega. 4) Escolha como pagar (Pix com desconto ou cartão em até 12x) e finalize. Pronto! Você recebe o código do pedido para acompanhar. Qualquer dúvida, me chama aqui." },
  { id: "pagamento", title: "Formas de pagamento", body: "Oi, {nome}! Na VF Shop você paga do jeito que preferir: Pix (com desconto), cartão de crédito em até 12x. Para finalizar a compra do {produto}, abra a página dele e toque em Comprar Agora: {link_produto}" },
  { id: "prazo-frete", title: "Prazo e frete grátis", body: "Oi, {nome}! A Entrega Padrão é com frete grátis e o prazo é de 3 a 5 dias úteis, podendo haver variações conforme a sua cidade. Para ver a data estimada certinha para o seu endereço, abra a página do {produto} e toque em Comprar Agora: {link_produto}" },
  { id: "rastreio", title: "Rastreio do pedido", body: "Oi, {nome}! Para acompanhar seu pedido {codigo_pedido}, é só abrir este link e ver o andamento e, se ainda estiver aguardando pagamento, finalizar por lá: {link_pedido} Assim que o pagamento é confirmado, o pedido entra em preparação e depois sai para entrega." },
  { id: "esgotado", title: "Produto esgotado / volto já", body: "Oi, {nome}! O {produto} esgotou no momento, mas já estamos repondo. Quer que eu te avise aqui assim que voltar? Enquanto isso, dá uma olhada nas outras ofertas da loja: {link_loja}" },
  { id: "pos-venda", title: "Pós-venda e pedido de avaliação", body: "Oi, {nome}! Seu pedido {codigo_pedido} chegou direitinho? Espero que esteja gostando do {produto}. Se puder, deixa uma avaliação na página do produto: {link_produto} — ajuda muito a VF Shop e outros clientes. Qualquer problema, me chama aqui que a gente resolve." },
  { id: "afiliado", title: "Convite para afiliado", body: "Oi, {nome}! Você sabia que dá para ganhar comissão vendendo os produtos da VF Shop, sem estoque e sem investir nada? Você se cadastra, pega seu link de divulgação e ganha por cada venda. Cadastro grátis aqui: {link_loja}#/afiliado/cadastro" },
  { id: "carrinho", title: "Recuperação de carrinho abandonado", body: "Oi, {nome}! Vi que você quase finalizou a compra do {produto} por {preco} e parou no caminho. A oferta do dia ainda está valendo e o cupom {cupom} continua ativo para você. Volta direto para a página dele e finaliza rapidinho: {link_produto} Se travou em alguma parte, me conta que eu te ajudo." },
];

// Textos/cor dos botões de compra (editáveis no Admin; afiliado pode
// ter os dele só no link dele). Vazio = texto padrão da loja.
const buttonsSchema = z.object({
  buyNowPt: z.string().max(40).default(""),
  buyNowEn: z.string().max(40).default(""),
  buyNowEs: z.string().max(40).default(""),
  addToBagPt: z.string().max(40).default(""),
  addToBagEn: z.string().max(40).default(""),
  addToBagEs: z.string().max(40).default(""),
  // Cor do botão Comprar Agora (hex seguro; vazio = azul da loja).
  color: z.string().max(7).default(""),
});
type StoreButtons = z.infer<typeof buttonsSchema>;
const DEFAULT_BUTTONS: StoreButtons = {
  buyNowPt: "", buyNowEn: "", buyNowEs: "",
  addToBagPt: "", addToBagEn: "", addToBagEs: "", color: "",
};

// Banners promocionais rotativos (trocam todo dia sozinhos; Admin pode
// fixar um tema ou editar textos PT/EN/ES de cada tema).
const bannerOverride = z.object({
  titlePt: z.string().max(90).default(""), titleEn: z.string().max(90).default(""), titleEs: z.string().max(90).default(""),
  subtitlePt: z.string().max(160).default(""), subtitleEn: z.string().max(160).default(""), subtitleEs: z.string().max(160).default(""),
  buttonPt: z.string().max(40).default(""), buttonEn: z.string().max(40).default(""), buttonEs: z.string().max(40).default(""),
  link: z.string().max(200).default(""),
});
const bannersSchema = z.object({
  enabled: z.boolean().default(true),
  // "" = automático (troca todo dia); tema fixo escolhido no Admin.
  manualTheme: z.string().max(30).default(""),
  overrides: z.record(z.string(), bannerOverride).default({}),
});
type StoreBanners = z.infer<typeof bannersSchema>;
const DEFAULT_BANNERS: StoreBanners = { enabled: true, manualTheme: "", overrides: {} };

const remarketingFlowSchema = z.object({
  enabled: z.boolean().default(true),
  delayHours: z.number().int().min(0).max(24 * 365).default(24),
  subjectPt: z.string().max(200).default(""), subjectEn: z.string().max(200).default(""), subjectEs: z.string().max(200).default(""),
  bodyPt: z.string().max(4000).default(""), bodyEn: z.string().max(4000).default(""), bodyEs: z.string().max(4000).default(""),
});
const emailRemarketingSchema = z.object({
  enabled: z.boolean().default(false),
  maxPerCustomer30Days: z.number().int().min(1).max(30).default(4),
  minDaysBetween: z.number().int().min(0).max(90).default(3),
  batchSize: z.number().int().min(1).max(200).default(50),
  flows: z.object({
    pending: remarketingFlowSchema, welcome: remarketingFlowSchema,
    couponReminder: remarketingFlowSchema, postPurchase: remarketingFlowSchema,
    winback: remarketingFlowSchema,
  }),
}).default(DEFAULT_EMAIL_REMARKETING);

const settingsSchema = z.object({
  productTitle: z.string().min(1).max(200),
  productSubtitle: z.string().max(300),
  // Escova oficial em inglês/espanhol: visitante de fora vê título,
  // subtítulo e descrição no idioma dele (Portugal continua PT+€).
  productTitleEn: z.string().max(200).default(""),
  productSubtitleEn: z.string().max(300).default(""),
  productTitleEs: z.string().max(200).default(""),
  productSubtitleEs: z.string().max(300).default(""),
  priceCents: z.number().int().min(0).max(100000000),
  compareAtCents: z.number().int().min(0).max(100000000),
  pixDiscountPercent: z.number().int().min(0).max(90),
  photos: z.array(z.string().max(2000)).max(20),
  beforeUrl: z.string().max(2000),
  afterUrl: z.string().max(2000),
  descriptionBlocks: z.array(descBlock).max(60),
  descriptionBlocksEn: z.array(descBlock).max(60).default([]),
  descriptionBlocksEs: z.array(descBlock).max(60).default([]),
  countdownMinutes: z.number().int().min(1).max(240),
  stockLeft: z.number().int().min(0).max(100000),
  coupons: z.array(coupon).max(20),
  quantityTiers: z.array(quantityTier).max(10),
  // Pixels de anúncio e order bump (Admin, editáveis sem mexer em código).
  adPixels: adPixelsSchema.default({ ...DEFAULT_AD_PIXELS }),
  orderBump: orderBumpSchema.default({ ...DEFAULT_ORDER_BUMP }),
  // Categorias de nicho da loja grande (editáveis no Admin).
  storeCategories: z.array(storeCategory).max(40).default(DEFAULT_CATEGORIES),
  // Ofertas editáveis (faixinha rolante, faixa da oferta, cronômetro).
  offer: offerSchema.default({ ...DEFAULT_OFFER }),
  buttons: buttonsSchema.default({ ...DEFAULT_BUTTONS }),
  banners: bannersSchema.default({ ...DEFAULT_BANNERS }),
  // Saque do afiliado: valor mínimo (0 = sem mínimo) e texto de regra/prazo.
  withdrawalMinCents: z.number().int().min(0).max(100000000).default(0),
  withdrawalNote: z.string().max(300).default(""),
  shippingOptions: z.array(shippingOption).min(1).max(10),
  // Frete internacional (em centavos de real; exibido em US$ na loja
  // internacional e cobrado via PayPal). Editável no Admin, na seção
  // Mercado Internacional.
  intlShippingCents: z.number().int().min(0).max(100000000).default(4990),
  // Escova fora do Brasil com frete incluso no preço (pedido do dono
  // em 2026-12-22): preço único + frete grátis no checkout, mesmo
  // total de antes (preço + um frete por pedido). Editável no Admin
  // (Mercado Internacional); desligar volta ao frete separado.
  brushIntlShippingIncluded: z.boolean().default(true),
  whatsapp: z.string().max(30),
  locale: z.string().max(10),
  currency: z.string().max(5),
  // Idioma padrão da loja (Admin > Configurações, seção Mercado
  // Internacional): usado quando a detecção automática não consegue
  // decidir o idioma do visitante (sem idioma de navegador nem fuso).
  // O cliente não vê nenhum botão de troca de idioma/moeda.
  defaultLocale: z.enum(["pt", "en", "es"]).default("pt"),
  // Rodapé azul + selos de confiança (editáveis no Admin) e bolinha Stories.
  footerCnpj: z.string().max(30).default(""),
  footerAddress: z.string().max(160).default(""),
  footerShowReclameAqui: z.boolean().default(false),
  footerShowGoogleSafe: z.boolean().default(false),
  footerShowNorton: z.boolean().default(false),
  showStoryBubble: z.boolean().default(true),
  // Popup de boas-vindas com cupom (Admin > Configurações, seção Rodapé):
  // desligado por padrão a pedido do dono — o card "Cadastre-se e ganhe
  // um cupom de desconto" só aparece para o cliente quando ele liga o
  // interruptor no Admin. Os leads já cadastrados não são apagados.
  showWelcomePopup: z.boolean().default(true),
  // Esquema de cupons (2026-12-15, pedido do dono): pré-cadastro na
  // loja ganha VF15 (15% padrão) e instalar o aplicativo ganha
  // VFAPP20 (20% padrão). Interruptores e porcentagens editáveis no
  // Admin (Configurações > Cupons de cadastro e aplicativo), ligados
  // por padrão. Os cupons são reais na lista de cupons da loja,
  // valem só na primeira compra e não acumulam um com o outro
  // (o checkout aceita um cupom por pedido).
  signupCouponPercent: z.number().int().min(1).max(90).default(15),
  // Atraso do popup de cadastro (segundos depois que a página
  // carrega; padrão 20, pedido do dono em 2026-12-28 — não abrir de
  // cara). Editável no Admin junto do popup.
  welcomePopupDelaySeconds: z.number().int().min(0).max(120).default(20),
  appCouponEnabled: z.boolean().default(true),
  appCouponPercent: z.number().int().min(1).max(90).default(20),
  // Aviso de saída do checkout (estilo Mercado Livre): ao tentar
  // voltar/sair, mostra a economia real do pedido. Ligado por
  // padrão; interruptor no Admin.
  checkoutExitOfferEnabled: z.boolean().default(true),
  // BRL per 1 USD, used to display prices in USD (EN-US storefront) and to
  // charge PayPal orders. Editable in Admin.
  usdRate: z.number().min(0.5).max(100),
  // Euros por US$ 1 (ex.: 0,92 = US$ 1 vale € 0,92), usado para exibir
  // e cobrar via PayPal na zona do euro. Editável no Admin.
  eurPerUsd: z.number().min(0.1).max(10).default(0.92),
  // Taxa (%) descontada de cada venda feita por afiliado (taxa de
  // gateway/plataforma), configurável no Admin. É descontada do ganho
  // do afiliado; o restante do preço base é o lucro do dono.
  feePercent: z.number().min(0).max(90).default(5),
  // Marcador interno da migração do PayPal para produção (não aparece
  // no Admin): true depois que uma configuração antiga ainda em
  // "sandbox" foi migrada uma única vez para "live".
  paypalEnvMigrated: z.boolean().default(false),
  // Marcador interno do cadastro em massa de produtos (2026-12-15):
  // versão já semeada no banco. Depois de semear, produto apagado
  // pelo dono NÃO volta em redeploy. Não aparece no Admin.
  bulkCatalogSeedVersion: z.number().int().min(0).max(1000).default(0),
  cjCatalogSeedVersion: z.number().int().min(0).max(1000).default(0),
  cjSeasonalSeedVersion: z.number().int().min(0).max(1000).default(0),
  cjNewSeedVersion: z.number().int().min(0).max(1000).default(0),
  cjWarehouseSeedVersion: z.number().int().min(0).max(1000).default(0),
  // Última importação automática de avaliações reais da CJ (epoch ms).
  // Marcador interno: com chave salva e fornecedor ligado, o servidor
  // importa no máximo 1x por dia, sem duplicar avaliação.
  cjReviewsLastAutoImportAt: z.number().int().min(0).default(0),
  // Marcador interno da troca do cronômetro para ciclo de 30 minutos
  // (pedido do dono em 2026-12-16): migra uma única vez e depois
  // respeita qualquer edição futura no Admin.
  offerCountdown30Migrated: z.boolean().default(false),
  // Marcador interno da correção de 2026-12-17: comissão padrão dos
  // afiliados/parcerias em 30% para existentes e futuros. Depois da
  // migração única, edição futura no Admin manda.
  affiliateCommission30Migrated: z.boolean().default(false),
  brushPrice12990Migrated20261230: z.boolean().default(false),
  // Mensagens prontas de WhatsApp (Admin > WhatsApp / Atendimento).
  // Os modelos NÃO vão para o cliente público (ver getStore); só a
  // mensagem de boas-vindas do botão de suporte é pública.
  whatsappTemplates: z.array(whatsappTemplate).max(30).default(DEFAULT_WHATSAPP_TEMPLATES),
  whatsappWelcomeMessage: z.string().max(500).default(DEFAULT_WHATSAPP_WELCOME),
  // Clientes do afiliado: interruptor geral do dono + modelos de
  // mensagem de WhatsApp do afiliado (editáveis no Admin). Não vão
  // para o cliente público.
  affiliateCustomerAccessEnabled: z.boolean().default(true),
  affiliateCustomerMsgPending: z.string().max(600).default("Olá, {nome}! Aqui é da VF Shop. Vi que seu pedido {codigo} de {produto} ({valor}) ficou aguardando pagamento. Quer ajuda para finalizar? É só abrir este link seguro e concluir no seu celular: {link} Se já pagou, desconsidere. Para não receber mais mensagens, responda SAIR."),
  affiliateCustomerMsgLead: z.string().max(600).default("Olá, {nome}! Aqui é da VF Shop. Você se cadastrou e ganhou cupom. Quer ajuda para escolher e finalizar sua compra? Abra este link seguro e conclua no seu celular: {link} Para não receber mais mensagens, responda SAIR."),
  // Remarketing por e-mail (Admin > Configurações > Remarketing por
  // e-mail): modelos PT/EN/ES e fluxos. Não vai para o cliente público.
  emailRemarketing: emailRemarketingSchema,
});

type StoreSettings = z.infer<typeof settingsSchema> & {
  pendingProductReviews?: Array<{id:string;slug:string;productTitle:string;name:string;rating:number;body:string;date:string}>;
  adminPin: string;
  mpPublicKey: string;
  mpAccessToken: string;
  // Appmax (gateway principal do Brasil quando brGateway="appmax"):
  // credenciais do merchant geradas no painel da Appmax (tela API).
  // clientSecret nunca vai para o cliente público nem para log.
  brGateway: "mercadopago" | "appmax" | "pagarme";
  // Pagar.me (gateway do Brasil quando brGateway="pagarme"): chave
  // secreta sk_live/sk_test (nunca vai ao cliente público nem a log) e
  // chave pública pk_live/pk_test (tokenização do cartão no navegador).
  pagarmeEnabled: boolean;
  pagarmeEnv: "sandbox" | "production";
  pagarmeSecretKey: string;
  pagarmePublicKey: string;
  pagarmeStatementDescriptor: string;
  pagarmeMaxInstallments: number;
  pagarmeWebhookToken: string;
  appmaxEnabled: boolean;
  appmaxEnv: "sandbox" | "production";
  appmaxClientId: string;
  appmaxClientSecret: string;
  appmaxExternalId: string;
  appmaxStoreName: string;
  appmaxMaxInstallments: number;
  appmaxWebhookToken: string;
  paypalClientId: string;
  paypalSecret: string;
  paypalEnv: "sandbox" | "live";
  // Stripe (checkout internacional com cartão USD/EUR, ao lado do
  // PayPal): chave secreta e segredo do webhook nunca vão ao cliente
  // público nem a log; só a chave publicável é pública.
  stripeEnabled: boolean;
  stripeEnv: "sandbox" | "production";
  stripePublishableKey: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  stripeStatementDescriptor: string;
  suppliers: Suppliers;
  defaultCommissionPercent: number;
  // E-mail automático de pedido/pagamento (Admin > Configurações,
  // seção "E-mail de pedidos"): remetente e SMTP do e-mail de suporte.
  // A senha fica aqui como os outros segredos (nunca vai para o
  // cliente público — ver getStore) e nunca aparece em log.
  emailEnabled: boolean;
  emailFrom: string;
  emailSmtpHost: string;
  emailSmtpPort: number;
  emailSmtpUser: string;
  emailSmtpPass: string;
};

const DEFAULT_SETTINGS: StoreSettings = {
  productTitle:
    "Escova de Limpeza Elétrica Giratória 9 em 1 — Recarregável, 2 Velocidades, Cabo Ajustável",
  productSubtitle:
    "Limpeza pesada sem esforço: banheiro, cozinha, carro, azulejos e vidros com 9 cabeças intercambiáveis.",
  productTitleEn:
    "9-in-1 Electric Spin Scrubber — Rechargeable, 2 Speeds, Adjustable Handle",
  productSubtitleEn:
    "Heavy cleaning without the effort: bathroom, kitchen, car, tiles and glass with 9 interchangeable heads.",
  productTitleEs:
    "Cepillo de limpieza eléctrico giratorio 9 en 1 — Recargable, 2 velocidades, mango ajustable",
  productSubtitleEs:
    "Limpieza pesada sin esfuerzo: baño, cocina, coche, azulejos y vidrios con 9 cabezales intercambiables.",
  priceCents: 12990,
  compareAtCents: 24990,
  pixDiscountPercent: 5,
  photos: [],
  beforeUrl: "",
  afterUrl: "",
  descriptionBlocks: [
    {
      type: "heading",
      content: "Fácil e economiza tempo",
    },
    {
      type: "text",
      content:
        "Diga adeus aos longos dias de limpeza. A escova elétrica giratória 9 em 1 faz o trabalho pesado por você: é só encaixar a cabeça ideal, ligar e deslizar. Sem esfregar, sem dor nos braços e nas costas.",
    },
    { type: "heading", content: "Veja a escova em ação" },
    {
      type: "text",
      content:
        "A cabeça giratória remove a sujeira incrustada sem esforço — é só encostar e deslizar:",
    },
    { type: "image", content: "asset:demo-gif" },
    { type: "heading", content: "Duas velocidades ajustáveis" },
    {
      type: "text",
      content:
        "300 RPM para limpezas delicadas e 400 RPM para sujeiras incrustadas. Mais compatível com diferentes cenários e materiais.",
    },
    { type: "image", content: "asset:speeds" },
    { type: "heading", content: "Bateria que dura a faxina inteira" },
    {
      type: "text",
      content:
        "Bateria recarregável de 2000–2500mAh via USB: 3 horas de carga para até 90 minutos de uso contínuo. Carregue totalmente no primeiro uso.",
    },
    { type: "image", content: "asset:battery" },
    { type: "heading", content: "9 cabeças para todas as suas necessidades" },
    {
      type: "text",
      content:
        "Escova pontiaguda, escova pequena e grande de cabeça plana, escova semicircular, escova macia de polimento, bucha de limpeza, escova de esponja, escova de flanela e escova de fibra grossa — para banheira, rejuntes e cantos, cozinha, carro, azulejo, janela e vidro do box, pia e áreas gordurosas.",
    },
    { type: "image", content: "asset:heads" },
    { type: "heading", content: "Ajustável em três tamanhos" },
    {
      type: "text",
      content:
        "Cabo extensível em 3 tamanhos — 51.2\", 40.6\" e 11.4\" — adequado para diferentes cenários: do chão ao teto, sem escada e sem se abaixar.",
    },
  ],
  descriptionBlocksEn: [
    { type: "heading", content: "Easy and time-saving" },
    { type: "text", content: "Say goodbye to long cleaning days. The 9-in-1 electric spin scrubber does the heavy work for you: just fit the right head, switch it on and glide. No scrubbing, no sore arms or back." },
    { type: "heading", content: "See the scrubber in action" },
    { type: "text", content: "The rotating head removes built-up dirt effortlessly — just touch and glide:" },
    { type: "image", content: "asset:demo-gif" },
    { type: "heading", content: "Two adjustable speeds" },
    { type: "text", content: "300 RPM for delicate cleaning and 400 RPM for stubborn dirt. Suits different surfaces and materials." },
    { type: "image", content: "asset:speeds" },
    { type: "heading", content: "Battery that lasts the whole clean" },
    { type: "text", content: "USB rechargeable battery: 3 hours of charging for up to 90 minutes of continuous use. Charge fully before first use." },
    { type: "image", content: "asset:battery" },
    { type: "heading", content: "9 heads for every need" },
    { type: "text", content: "Pointed brush, small and large flat brushes, semicircular brush, soft polishing brush, scouring pad, sponge brush, flannel brush and coarse fibre brush — for bathtub, grout and corners, kitchen, car, tiles, windows and shower glass, sink and greasy areas." },
    { type: "image", content: "asset:heads" },
    { type: "heading", content: "Adjustable in three sizes" },
    { type: "text", content: "Extendable handle in 3 sizes — 51.2\", 40.6\" and 11.4\" — for every scenario: floor to ceiling, no ladder and no bending down." },
  ],
  descriptionBlocksEs: [
    { type: "heading", content: "Fácil y ahorra tiempo" },
    { type: "text", content: "Di adiós a los largos días de limpieza. El cepillo eléctrico giratorio 9 en 1 hace el trabajo pesado por ti: solo encaja el cabezal ideal, enciéndelo y desliza. Sin fregar, sin dolor en brazos ni espalda." },
    { type: "heading", content: "Mira el cepillo en acción" },
    { type: "text", content: "El cabezal giratorio quita la suciedad incrustada sin esfuerzo: solo toca y desliza:" },
    { type: "image", content: "asset:demo-gif" },
    { type: "heading", content: "Dos velocidades ajustables" },
    { type: "text", content: "300 RPM para limpiezas delicadas y 400 RPM para suciedad incrustada. Compatible con diferentes superficies y materiales." },
    { type: "image", content: "asset:speeds" },
    { type: "heading", content: "Batería para toda la limpieza" },
    { type: "text", content: "Batería recargable por USB: 3 horas de carga para hasta 90 minutos de uso continuo. Cárgala por completo antes del primer uso." },
    { type: "image", content: "asset:battery" },
    { type: "heading", content: "9 cabezales para cada necesidad" },
    { type: "text", content: "Cepillo puntiagudo, cepillos planos pequeño y grande, cepillo semicircular, cepillo suave de pulido, estropajo, cepillo de esponja, cepillo de franela y cepillo de fibra gruesa: para bañera, juntas y rincones, cocina, coche, azulejos, ventanas y vidrio de la ducha, fregadero y zonas con grasa." },
    { type: "image", content: "asset:heads" },
    { type: "heading", content: "Ajustable en tres tamaños" },
    { type: "text", content: "Mango extensible en 3 tamaños — 51.2\", 40.6\" y 11.4\" — para cada escenario: del suelo al techo, sin escalera y sin agacharte." },
  ],
  countdownMinutes: 30,
  stockLeft: 17,
  coupons: [
    {
      code: "VFSHOP10",
      percent: 10,
      active: true,
      productSlug: "",
      affiliateCode: "",
    },
    {
      code: "VF15",
      percent: 15,
      active: true,
      productSlug: "",
      affiliateCode: "",
    },
    {
      code: "VFAPP20",
      percent: 20,
      active: true,
      productSlug: "",
      affiliateCode: "",
    },
  ],
  adPixels: { ...DEFAULT_AD_PIXELS },
  orderBump: { ...DEFAULT_ORDER_BUMP },
  storeCategories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
  buttons: { ...DEFAULT_BUTTONS },
  banners: { ...DEFAULT_BANNERS, overrides: {} },
  withdrawalMinCents: 0,
  withdrawalNote: "",
  offer: {
    ...DEFAULT_OFFER,
    marqueePt: [...DEFAULT_OFFER.marqueePt],
    marqueeEn: [...DEFAULT_OFFER.marqueeEn],
    marqueeEs: [...DEFAULT_OFFER.marqueeEs],
  },
  quantityTiers: [
    { minQty: 1, percent: 0 },
    { minQty: 2, percent: 10 },
    { minQty: 3, percent: 20 },
  ],
  shippingOptions: [
    { id: "padrao", name: "Entrega Padrão", priceCents: 0, eta: "3 a 5 dias úteis" },
    { id: "expressa", name: "Entrega Expressa", priceCents: 1990, eta: "2 a 3 dias úteis" },
  ],
  intlShippingCents: 4990,
  brushIntlShippingIncluded: true,
  whatsapp: "",
  locale: "pt-BR",
  currency: "BRL",
  defaultLocale: "pt",
  footerCnpj: "",
  footerAddress: "",
  footerShowReclameAqui: false,
  footerShowGoogleSafe: false,
  footerShowNorton: false,
  showStoryBubble: true,
  showWelcomePopup: true,
  signupCouponPercent: 15,
  welcomePopupDelaySeconds: 20,
  appCouponEnabled: true,
  appCouponPercent: 20,
  checkoutExitOfferEnabled: true,
  usdRate: 5.0,
  eurPerUsd: 0.92,
  feePercent: 5,
  paypalEnvMigrated: false,
  bulkCatalogSeedVersion: 0,
  cjCatalogSeedVersion: 0,
  cjSeasonalSeedVersion: 0,
  cjNewSeedVersion: 0,
  cjWarehouseSeedVersion: 0,
  cjReviewsLastAutoImportAt: 0,
  offerCountdown30Migrated: false,
  affiliateCommission30Migrated: false,
  brushPrice12990Migrated20261230: false,
  whatsappTemplates: DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({ ...t })),
  whatsappWelcomeMessage: DEFAULT_WHATSAPP_WELCOME,
  affiliateCustomerAccessEnabled: true,
  affiliateCustomerMsgPending: "Olá, {nome}! Aqui é da VF Shop. Vi que seu pedido {codigo} de {produto} ({valor}) ficou aguardando pagamento. Quer ajuda para finalizar? É só abrir este link seguro e concluir no seu celular: {link} Se já pagou, desconsidere. Para não receber mais mensagens, responda SAIR.",
  affiliateCustomerMsgLead: "Olá, {nome}! Aqui é da VF Shop. Você se cadastrou e ganhou cupom. Quer ajuda para escolher e finalizar sua compra? Abra este link seguro e conclua no seu celular: {link} Para não receber mais mensagens, responda SAIR.",
  emailRemarketing: structuredClone(DEFAULT_EMAIL_REMARKETING),
  adminPin: "1234",
  mpPublicKey: "",
  mpAccessToken: "",
  brGateway: "mercadopago",
  pagarmeEnabled: false,
  pagarmeEnv: "production",
  pagarmeSecretKey: "",
  pagarmePublicKey: "",
  pagarmeStatementDescriptor: "VF SHOP",
  pagarmeMaxInstallments: 12,
  pagarmeWebhookToken: "",
  appmaxEnabled: false,
  appmaxEnv: "production",
  appmaxClientId: "",
  appmaxClientSecret: "",
  appmaxExternalId: "",
  appmaxStoreName: "VF Shop",
  appmaxMaxInstallments: 12,
  appmaxWebhookToken: "",
  paypalClientId: "",
  paypalSecret: "",
  // Produção por padrão: o seletor no Admin continua existindo, mas a
  // loja nasce em "live" — credenciais de sandbox não cobram de verdade.
  paypalEnv: "live",
  stripeEnabled: false,
  stripeEnv: "production",
  stripePublishableKey: "",
  stripeSecretKey: "",
  stripeWebhookSecret: "",
  stripeStatementDescriptor: "VF SHOP",
  // E-mail de pedidos desligado por padrão: sem SMTP configurado o
  // pedido funciona normal e nenhum e-mail é tentado. O dono liga e
  // preenche o SMTP no Admin (Configurações > E-mail de pedidos).
  emailEnabled: false,
  emailFrom: "suporte.vfshop@gmail.com",
  emailSmtpHost: "",
  emailSmtpPort: 587,
  emailSmtpUser: "",
  emailSmtpPass: "",
  suppliers: {
    aliexpress: { ...EMPTY_SUPPLIER },
    cj: { ...EMPTY_SUPPLIER },
    dropi: { ...EMPTY_SUPPLIER },
  },
  defaultCommissionPercent: 30,
};

// Cupons do esquema cadastro/aplicativo: sempre presentes na lista de
// cupons da loja, com a porcentagem e o liga/desliga vindos dos campos
// do Admin. VF15 = pré-cadastro no popup; VFAPP20 = instalar o app.
export const SIGNUP_COUPON_CODE = "VF15";
export const APP_COUPON_CODE = "VFAPP20";
type CouponRow = StoreSettings["coupons"][number];
function ensurePromoCoupons(s: StoreSettings): CouponRow[] {
  const wanted: Array<{ code: string; percent: number; active: boolean }> = [
    {
      code: SIGNUP_COUPON_CODE,
      percent: s.signupCouponPercent,
      active: s.showWelcomePopup,
    },
    {
      code: APP_COUPON_CODE,
      percent: s.appCouponPercent,
      active: s.appCouponEnabled,
    },
  ];
  const out = [...s.coupons];
  for (const w of wanted) {
    const i = out.findIndex((c) => c.code.trim().toUpperCase() === w.code);
    const row: CouponRow = {
      code: w.code,
      percent: w.percent,
      active: w.active,
      productSlug: "",
      affiliateCode: "",
    };
    if (i >= 0) out[i] = row;
    else out.push(row);
  }
  return out;
}
function isFirstPurchaseCoupon(code: string): boolean {
  const c = code.trim().toUpperCase();
  return c === SIGNUP_COUPON_CODE || c === APP_COUPON_CODE;
}

async function loadSettings(ctx: Ctx): Promise<StoreSettings> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.id, 1));
  const row = rows[0];
  if (!row) {
    await db
      .insert(schema.settings)
      .values({ id: 1, data: JSON.stringify(DEFAULT_SETTINGS) });
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const parsed = JSON.parse(row.data) as StoreSettings;
    const merged: StoreSettings = { ...DEFAULT_SETTINGS, ...parsed };
    // Deep-merge supplier credentials so older stored settings (saved
    // before the suppliers module existed) still get every field.
    merged.suppliers = {
      aliexpress: { ...EMPTY_SUPPLIER, ...(parsed.suppliers?.aliexpress ?? {}) },
      cj: { ...EMPTY_SUPPLIER, ...(parsed.suppliers?.cj ?? {}) },
      dropi: { ...EMPTY_SUPPLIER, ...(parsed.suppliers?.dropi ?? {}) },
    };
    // Mesma ideia para pixels e order bump: configurações salvas antes
    // deles existirem ganham os campos padrão sem apagar o que já tem.
    merged.adPixels = {
      ...DEFAULT_AD_PIXELS,
      ...(parsed.adPixels ?? {}),
    };
    // Pixel escolhido pelo dono em 2026-12-22: o "Pixel Joelheira" que
    // ele já usa para tudo entra na loja quando o campo ainda está
    // vazio. Se ele trocar o ID no Admin, a edição dele é preservada.
    if (!merged.adPixels.metaPixelId?.trim()) {
      merged.adPixels.metaPixelId = "1406074531319398";
    }
    merged.orderBump = {
      ...DEFAULT_ORDER_BUMP,
      ...(parsed.orderBump ?? {}),
    };
    // Loja grande: configurações antigas (sem categorias) ganham os
    // nichos padrão automaticamente; edição do dono é preservada.
    if (!Array.isArray(parsed.storeCategories) || parsed.storeCategories.length === 0) {
      merged.storeCategories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    } else {
      // Categoria padrão nova (ex.: Moda e Vestuário, 2026-12-16)
      // entra sozinha sem apagar edição/ordem do dono.
      const have = new Set(merged.storeCategories.map((c) => c.slug));
      for (const c of DEFAULT_CATEGORIES) {
        if (!have.has(c.slug)) merged.storeCategories.push({ ...c });
      }
    }
    // Ofertas: configuração antiga (sem o campo) ganha o padrão novo
    // OFERTA DO DIA; edição já feita pelo dono é preservada campo a
    // campo, e lista de itens vazia volta para os itens padrão.
    merged.offer = { ...DEFAULT_OFFER, ...(parsed.offer ?? {}) };
    merged.buttons = { ...DEFAULT_BUTTONS, ...(parsed.buttons ?? {}) };
    // Escova em EN/ES: configuração antiga ganha os textos traduzidos
    // padrão; edição do dono (campo preenchido) é preservada.
    if (!merged.productTitleEn?.trim()) merged.productTitleEn = DEFAULT_SETTINGS.productTitleEn;
    if (!merged.productSubtitleEn?.trim()) merged.productSubtitleEn = DEFAULT_SETTINGS.productSubtitleEn;
    if (!merged.productTitleEs?.trim()) merged.productTitleEs = DEFAULT_SETTINGS.productTitleEs;
    if (!merged.productSubtitleEs?.trim()) merged.productSubtitleEs = DEFAULT_SETTINGS.productSubtitleEs;
    if (!Array.isArray(merged.descriptionBlocksEn) || merged.descriptionBlocksEn.length === 0) merged.descriptionBlocksEn = DEFAULT_SETTINGS.descriptionBlocksEn;
    if (!Array.isArray(merged.descriptionBlocksEs) || merged.descriptionBlocksEs.length === 0) merged.descriptionBlocksEs = DEFAULT_SETTINGS.descriptionBlocksEs;
    // Especificação padronizada na gringa (decisão do dono em
    // 2026-12-22): 2 velocidades 300/400 RPM e sem número de mAh nas
    // descrições EN/ES já salvas. Só as frases conhecidas são
    // trocadas. No Brasil, só a frase contraditória das três rotações
    // sai (o título e o destaque dizem 2 velocidades, 300/400 RPM);
    // bateria e imagens brasileiras ficam como estão até a conferência
    // do produto/caixa/manual pelo dono.
    const fixIntlSpec = (blocks: typeof merged.descriptionBlocksEn) =>
      (blocks ?? []).map((b) => ({
        ...b,
        content: b.content
          .replace(" — with 280, 380 and 440 RPM rotation modes depending on how you use it", "")
          .replace(", con modos de rotación de 280, 380 y 440 RPM según el uso", "")
          .replace("2000–2500mAh rechargeable battery via USB:", "USB rechargeable battery:")
          .replace("Batería recargable de 2000–2500 mAh por USB:", "Batería recargable por USB:"),
      }));
    merged.descriptionBlocksEn = fixIntlSpec(merged.descriptionBlocksEn);
    merged.descriptionBlocksEs = fixIntlSpec(merged.descriptionBlocksEs);
    merged.descriptionBlocks = (merged.descriptionBlocks ?? []).map((b) => ({
      ...b,
      content: b.content.replace(
        " — com modos de rotação de 280, 380 e 440 RPM/Min conforme o modelo de uso",
        "",
      ),
    }));
    merged.banners = { ...DEFAULT_BANNERS, ...(parsed.banners ?? {}), overrides: parsed.banners?.overrides ?? {} };
    // Selos genéricos de terceiros sem comprovação foram removidos do
    // rodapé em 2026-12-23. Configuração antiga salva ligada não pode
    // reativá-los; o cliente não os renderiza e o Admin não os oferece.
    merged.footerShowReclameAqui = false;
    merged.footerShowGoogleSafe = false;
    merged.footerShowNorton = false;
    merged.emailRemarketing = mergeRemarketingSettings(parsed.emailRemarketing);
    // Remetente definido pelo dono em 2026-12-16: suporte.vfshop@gmail.com.
    // Configuração antiga ainda no padrão anterior migra; edição dele fica.
    if (!merged.emailFrom?.trim() || merged.emailFrom.trim().toLowerCase() === "vfshop0998@gmail.com") merged.emailFrom = "suporte.vfshop@gmail.com";
    if (!/^#[0-9a-fA-F]{6}$/.test(merged.buttons.color)) merged.buttons.color = "";
    for (const key of ["marqueePt", "marqueeEn", "marqueeEs"] as const) {
      const items = (merged.offer[key] ?? []).map((x) => String(x).trim()).filter(Boolean);
      merged.offer[key] = items.length > 0 ? items : [...DEFAULT_OFFER[key]];
    }
    if (!["endOfDay", "fixed", "minutes"].includes(merged.offer.countdownMode)) {
      merged.offer.countdownMode = "minutes";
    }
    // Cronômetro de 30 minutos em ciclo (pedido do dono em
    // 2026-12-16): migra a configuração vigente uma única vez para
    // o modo minutos/30, sem o dono precisar entrar no Admin. O
    // marcador é persistido; edição futura dele no Admin manda.
    if (!parsed.offerCountdown30Migrated) {
      merged.offer.countdownMode = "minutes";
      merged.countdownMinutes = 30;
      merged.offerCountdown30Migrated = true;
      await db
        .update(schema.settings)
        .set({ data: JSON.stringify(merged) })
        .where(eq(schema.settings.id, 1));
    }
    // Cupons antigos (salvos antes de existir ativo/escopo) ganham os
    // padrões sem apagar o que já tem: ativo e valendo para a loja toda.
    if (Array.isArray(parsed.coupons)) {
      merged.coupons = parsed.coupons.map((c) => ({
        code: c.code,
        percent: c.percent,
        active: (c as { active?: boolean }).active !== false,
        productSlug: (c as { productSlug?: string }).productSlug ?? "",
        affiliateCode: (c as { affiliateCode?: string }).affiliateCode ?? "",
      }));
      // Cupom da criadora Lar de Rica foi criado no Admin em
      // 2026-12-31 sem o vínculo com o código dela; sem isso o
      // checkout não sabia que LARDERICA10 é dela e empurrava o
      // VFSHOP10 por cima. Vínculo reparado na leitura (correção
      // autorizada em 2027-01-02); se o dono editar no Admin, a
      // edição dele manda porque só preenche quando está vazio.
      for (const c of merged.coupons) {
        if (c.code.trim().toUpperCase() === "LARDERICA10" && !c.affiliateCode.trim()) {
          c.affiliateCode = "SAMILLAHANT3RP";
        }
      }
    }
    if (typeof merged.defaultCommissionPercent !== "number") {
      merged.defaultCommissionPercent = DEFAULT_SETTINGS.defaultCommissionPercent;
    }
    // Correção autorizada em 2026-12-17: a comissão padrão prometida
    // às criadoras/afiliados é 30%. Configuração antiga salva no Neon
    // (10% ou outro valor anterior à correção) migra uma única vez:
    // padrão vira 30% e todos os afiliados existentes passam a 30%.
    // Comissão própria definida num produto continua vencendo a geral
    // naquele produto. Depois do marcador, o Admin pode mudar de novo.
    if (!parsed.affiliateCommission30Migrated) {
      merged.defaultCommissionPercent = 30;
      merged.affiliateCommission30Migrated = true;
      await db
        .update(schema.affiliates)
        .set({ commissionPercent: 30 });
      await db
        .update(schema.settings)
        .set({ data: JSON.stringify(merged) })
        .where(eq(schema.settings.id, 1));
    }
    // Preço da escova pedido pelo dono em 2026-12-30: volta para
    // R$ 129,90 (estava R$ 97,90) para sobrar lucro depois da
    // comissão de 40% das criadoras e do custo do produto.
    // Migração única; edição futura no Admin manda. Pix, parcela,
    // kits e cupom recalculam sozinhos a partir do preço.
    if (!parsed.brushPrice12990Migrated20261230) {
      if (merged.priceCents === 9790) merged.priceCents = 12990;
      const fixPriceText = (v: unknown): unknown =>
        typeof v === "string"
          ? v.replaceAll("R$ 97,90", "R$ 129,90").replaceAll("97,90", "129,90")
          : Array.isArray(v)
            ? v.map(fixPriceText)
            : v && typeof v === "object"
              ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, fixPriceText(x)]))
              : v;
      merged.banners = fixPriceText(merged.banners) as typeof merged.banners;
      merged.offer = fixPriceText(merged.offer) as typeof merged.offer;
      merged.brushPrice12990Migrated20261230 = true;
      await db
        .update(schema.settings)
        .set({ data: JSON.stringify(merged) })
        .where(eq(schema.settings.id, 1));
    }
    // O PayPal nasce em produção ("live"): valores ausentes ou inválidos
    // viram "live". E configurações antigas ainda em "sandbox" (o padrão
    // antigo, semeado antes da mudança) migram uma única vez para "live"
    // — o marcador é persistido, então se o dono depois escolher sandbox
    // de propósito no seletor do Admin, a escolha é respeitada.
    if (merged.paypalEnv !== "sandbox" && merged.paypalEnv !== "live") {
      merged.paypalEnv = "live";
    }
    if (merged.paypalEnv === "sandbox" && !parsed.paypalEnvMigrated) {
      merged.paypalEnv = "live";
      merged.paypalEnvMigrated = true;
      await db
        .update(schema.settings)
        .set({ data: JSON.stringify(merged) })
        .where(eq(schema.settings.id, 1));
    }
    if (typeof merged.usdRate !== "number" || merged.usdRate <= 0) {
      merged.usdRate = DEFAULT_SETTINGS.usdRate;
    }
    if (typeof merged.eurPerUsd !== "number" || merged.eurPerUsd <= 0) {
      merged.eurPerUsd = DEFAULT_SETTINGS.eurPerUsd;
    }
    if (
      typeof merged.emailSmtpPort !== "number" ||
      !Number.isInteger(merged.emailSmtpPort) ||
      merged.emailSmtpPort < 1 ||
      merged.emailSmtpPort > 65535
    ) {
      merged.emailSmtpPort = DEFAULT_SETTINGS.emailSmtpPort;
    }
    if (typeof merged.feePercent !== "number" || merged.feePercent < 0) {
      merged.feePercent = DEFAULT_SETTINGS.feePercent;
    }
    // Migração do prazo padrão antigo: o frete grátis era "5 a 8" e
    // depois "3 a 8 dias úteis"; o dono pediu 3 a 5 dias úteis no
    // frete grátis e 2 a 3 dias úteis no frete pago. Quem já tinha o
    // valor antigo salvo passa a ver o novo; outro prazo configurado
    // no Admin continua como está.
    for (const opt of merged.shippingOptions ?? []) {
      if (
        opt.id === "padrao" &&
        (opt.eta === "5 a 8 dias úteis" || opt.eta === "3 a 8 dias úteis")
      ) {
        opt.eta = "3 a 5 dias úteis";
      }
    }
    // Esquema de cupons cadastro/aplicativo (2026-12-15): configuração
    // antiga, sem os campos novos, reativa o popup de cadastro uma
    // única vez (o dono pediu o esquema de volta, ligado por padrão)
    // e ganha VF15/VFAPP20 na lista de cupons. Depois disso, o
    // liga/desliga e as porcentagens do Admin mandam.
    const promoFirstTime =
      (parsed as { signupCouponPercent?: number }).signupCouponPercent ===
      undefined;
    if (promoFirstTime) {
      merged.showWelcomePopup = true;
      merged.signupCouponPercent = DEFAULT_SETTINGS.signupCouponPercent;
      merged.appCouponEnabled = true;
      merged.appCouponPercent = DEFAULT_SETTINGS.appCouponPercent;
      merged.checkoutExitOfferEnabled = true;
    }
    if (
      typeof merged.welcomePopupDelaySeconds !== "number" ||
      merged.welcomePopupDelaySeconds < 0 ||
      merged.welcomePopupDelaySeconds > 120 ||
      merged.welcomePopupDelaySeconds === 8
    ) {
      // 2026-12-28: dono trocou o atraso padrão de 8 para 20 segundos.
      merged.welcomePopupDelaySeconds = DEFAULT_SETTINGS.welcomePopupDelaySeconds;
    }
    if (
      typeof merged.signupCouponPercent !== "number" ||
      merged.signupCouponPercent < 1 ||
      merged.signupCouponPercent > 90
    ) {
      merged.signupCouponPercent = DEFAULT_SETTINGS.signupCouponPercent;
    }
    if (
      typeof merged.appCouponPercent !== "number" ||
      merged.appCouponPercent < 1 ||
      merged.appCouponPercent > 90
    ) {
      merged.appCouponPercent = DEFAULT_SETTINGS.appCouponPercent;
    }
    if (!Array.isArray(merged.whatsappTemplates) || merged.whatsappTemplates.length === 0) {
      merged.whatsappTemplates = DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({ ...t }));
    } else {
      // Correção pedida pelo dono: recuperação/pagamento/prazo levam ao
      // produto abandonado, não à vitrine genérica; rastreio leva ao
      // pedido. Boleto está desativado e sai dos modelos antigos.
      const productLinkTemplates = new Set([
        "preco-oferta",
        "como-comprar",
        "pagamento",
        "prazo-frete",
        "carrinho",
        "pos-venda",
      ]);
      merged.whatsappTemplates = merged.whatsappTemplates.map((t) => {
        let body = t.body
          .replaceAll("Pix, cartão em até 12x ou boleto", "Pix com desconto ou cartão em até 12x")
          .replaceAll("cartão de crédito em até 12x ou boleto", "cartão de crédito em até 12x");
        if (productLinkTemplates.has(t.id)) {
          body = body.replaceAll("{link_loja}", "{link_produto}");
        }
        if (t.id === "prazo-frete") {
          body = body.replaceAll(
            "prazo é de 3 a 8 dias úteis",
            "prazo é de 3 a 5 dias úteis",
          );
        }
        if (t.id === "rastreio") {
          body = body.replaceAll("{link_rastreio}", "{link_pedido}");
        }
        return body === t.body ? t : { ...t, body };
      });
    }
    if (typeof merged.whatsappWelcomeMessage !== "string" || !merged.whatsappWelcomeMessage.trim()) {
      merged.whatsappWelcomeMessage = DEFAULT_WHATSAPP_WELCOME;
    }
    merged.appCouponEnabled = merged.appCouponEnabled !== false;
    merged.checkoutExitOfferEnabled =
      merged.checkoutExitOfferEnabled !== false;
    if (merged.brGateway !== "appmax" && merged.brGateway !== "pagarme") merged.brGateway = "mercadopago";
    if (merged.pagarmeEnv !== "sandbox") merged.pagarmeEnv = "production";
    merged.pagarmeEnabled = merged.pagarmeEnabled === true;
    if (typeof merged.pagarmeStatementDescriptor !== "string" || !merged.pagarmeStatementDescriptor.trim()) merged.pagarmeStatementDescriptor = "VF SHOP";
    if (typeof merged.pagarmeMaxInstallments !== "number" || merged.pagarmeMaxInstallments < 1 || merged.pagarmeMaxInstallments > 12) merged.pagarmeMaxInstallments = 12;
    if (merged.stripeEnv !== "sandbox") merged.stripeEnv = "production";
    merged.stripeEnabled = merged.stripeEnabled === true;
    if (typeof merged.stripeStatementDescriptor !== "string" || !merged.stripeStatementDescriptor.trim()) merged.stripeStatementDescriptor = "VF SHOP";
    if (merged.appmaxEnv !== "sandbox") merged.appmaxEnv = "production";
    merged.appmaxEnabled = merged.appmaxEnabled === true;
    if (typeof merged.appmaxStoreName !== "string" || !merged.appmaxStoreName.trim()) merged.appmaxStoreName = "VF Shop";
    if (typeof merged.appmaxMaxInstallments !== "number" || merged.appmaxMaxInstallments < 1 || merged.appmaxMaxInstallments > 12) merged.appmaxMaxInstallments = 12;
    const couponsBefore = JSON.stringify(merged.coupons);
    merged.coupons = ensurePromoCoupons(merged);
    if (promoFirstTime || JSON.stringify(merged.coupons) !== couponsBefore) {
      await db
        .update(schema.settings)
        .set({ data: JSON.stringify(merged) })
        .where(eq(schema.settings.id, 1));
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function saveSettings(ctx: Ctx, s: StoreSettings) {
  const db = ctx.db<typeof schema>();
  await db
    .insert(schema.settings)
    .values({ id: 1, data: JSON.stringify(s) })
    .onConflictDoUpdate({
      target: schema.settings.id,
      set: { data: JSON.stringify(s) },
    });
}

function assertAdmin(s: StoreSettings, pin: string) {
  if (!pin || pin !== s.adminPin) {
    throw new Error("PIN de administrador incorreto.");
  }
}

// ---------------------------------------------------------------------------
// Painel privado da afiliada (2027-01-02)
// O codigo publico de venda (?ref=CODIGO) e publico por natureza: ele vai
// no post. Ele NUNCA abre o painel. O painel exige sessao privada criada
// com a senha da propria afiliada (cadastro novo) ou por link de ativacao
// de uso unico gerado no Admin (afiliadas ja aprovadas). Senha e tokens
// ficam no banco so como hash.
// ---------------------------------------------------------------------------
const AFFILIATE_PRIVATE_ERROR =
  "Acesso privado necessário. Entre com seu e-mail ou código e sua senha, ou use o link privado de ativação enviado pela VF Shop.";

function hashAffiliatePassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function verifyAffiliatePassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
const hashAccessToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

async function createAffiliateSession(ctx: Ctx, code: string): Promise<string> {
  const db = ctx.db<typeof schema>();
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.affiliateSessions).values({
    tokenHash: hashAccessToken(token),
    affiliateCode: code,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });
  return token;
}

async function requireAffiliateSession(
  ctx: Ctx,
  rawCode: string,
  sessionToken: string,
) {
  const code = (rawCode ?? "").trim().toUpperCase();
  const token = (sessionToken ?? "").trim();
  if (!code || token.length < 20) throw new Error(AFFILIATE_PRIVATE_ERROR);
  const db = ctx.db<typeof schema>();
  const sessions = await db
    .select()
    .from(schema.affiliateSessions)
    .where(eq(schema.affiliateSessions.tokenHash, hashAccessToken(token)))
    .limit(1);
  const session = sessions[0];
  if (!session || session.affiliateCode !== code || session.expiresAt.getTime() <= Date.now()) {
    throw new Error(AFFILIATE_PRIVATE_ERROR);
  }
  const rows = await db
    .select()
    .from(schema.affiliates)
    .where(eq(schema.affiliates.code, code))
    .limit(1);
  const aff = rows[0];
  if (!aff || aff.approved !== 1) {
    throw new Error(AFFILIATE_PRIVATE_ERROR);
  }
  return aff;
}


// ---------------------------------------------------------------------------
// Avaliações reais da CJ Dropshipping (API oficial)
// ---------------------------------------------------------------------------
// Usado pelo botão do Admin e pela rotina automática diária do servidor.
// Só entra avaliação real devolvida pela API; avaliação existente no
// produto é preservada e duplicada (mesmo autor+data+texto) não entra
// de novo. Avaliação que cita o fornecedor é descartada para o cliente
// nunca ver nome de fornecedor na página.
type CjReviewImportResult = {
  status: "empty" | "ok" | "invalid" | "error" | "skipped";
  message: string;
  productsUpdated: number;
  reviewsImported: number;
};

async function importCjReviewsInternal(
  ctx: Ctx,
  s: StoreSettings,
): Promise<CjReviewImportResult> {
  const cred = s.suppliers.cj;
  const apiKey = cred.apiKey.trim();
  const email = cred.storeId.trim();
  if (!apiKey || !email) {
    return {
      status: "empty",
      productsUpdated: 0,
      reviewsImported: 0,
      message:
        "Falta a chave da API da CJ e/ou o e-mail da conta CJ. Na CJ: My CJ > Authorization > API > Add API (tipo API Key). Depois salve a chave e o e-mail aqui em Admin > Produto & Loja > Fornecedores > CJ Dropshipping, ligue o fornecedor, salve e aperte este botão de novo. Nunca mande a chave no chat.",
    };
  }
  try {
    const authRes = await fetch(
      "https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, apiKey }),
      },
    );
    const auth = (await authRes.json().catch(() => ({}))) as Record<string, unknown>;
    const token = asString(asRecord(auth.data).accessToken);
    if (!token) {
      return {
        status: "invalid",
        productsUpdated: 0,
        reviewsImported: 0,
        message: `A CJ recusou a autenticação (${asString(auth.message) || authRes.status}). Confira se a chave é do tipo API Key, se o e-mail salvo é o da conta CJ e se o aplicativo API está instalado na CJ (Apps > Install App > API).`,
      };
    }
    const db = ctx.db<typeof schema>();
    const rows = await db.select().from(schema.catalogProducts);
    const cjRows = rows.filter((r) => /cjdropshipping\.com/i.test(r.sourceUrl ?? ""));
    let productsUpdated = 0;
    let reviewsImported = 0;
    for (const row of cjRows) {
      const pid = (row.sourceUrl ?? "").match(/-p-([A-Za-z0-9-]+)\.html/i)?.[1] ?? "";
      if (!pid) continue;
      const url = `https://developers.cjdropshipping.com/api2.0/v1/product/productComments?pid=${encodeURIComponent(pid)}&pageNum=1&pageSize=50`;
      const res = await fetch(url, { headers: { "CJ-Access-Token": token } });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const listRaw = asRecord(data.data).list ?? data.data;
      const list = Array.isArray(listRaw) ? listRaw : [];
      const fetched = list
        .map((item) => {
          const r = asRecord(item);
          const urls = Array.isArray(r.commentUrls)
            ? r.commentUrls.map((u) => asString(u)).filter(Boolean)
            : [];
          return {
            name: asString(r.commentUser) || "Customer",
            rating: Math.min(5, Math.max(1, Number(r.score) || 5)),
            body: asString(r.comment),
            photoUrl: urls[0] ?? "",
            videoUrl: "",
            date: asString(r.commentDate),
          };
        })
        .filter(
          (r) =>
            r.body.trim().length > 0 &&
            !/cjdropshipping|CJ Dropshipping/i.test(r.body),
        )
        .slice(0, 50);
      if (fetched.length > 0) {
        let existing: typeof fetched = [];
        try {
          const parsed = JSON.parse(row.importedReviews || "[]") as unknown;
          if (Array.isArray(parsed)) {
            existing = parsed
              .map((item) => {
                const r = asRecord(item);
                return {
                  name: asString(r.name) || "Customer",
                  rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
                  body: asString(r.body),
                  photoUrl: asString(r.photoUrl),
                  videoUrl: asString(r.videoUrl),
                  date: asString(r.date),
                };
              })
              .filter((r) => r.body.trim().length > 0);
          }
        } catch {
          existing = [];
        }
        const keyOf = (r: (typeof fetched)[number]) =>
          `${r.name.trim().toLowerCase()}|${r.date.trim()}|${r.body.trim().toLowerCase()}`;
        const seen = new Set(existing.map(keyOf));
        const fresh = fetched.filter((r) => !seen.has(keyOf(r)));
        if (fresh.length > 0) {
          const merged = [...fresh, ...existing].slice(0, 100);
          const avg = merged.reduce((a, r) => a + r.rating, 0) / merged.length;
          await db
            .update(schema.catalogProducts)
            .set({
              importedReviews: JSON.stringify(merged),
              rating: avg.toFixed(1),
              reviewsCount: merged.length,
            })
            .where(eq(schema.catalogProducts.id, row.id));
          productsUpdated += 1;
          reviewsImported += fresh.length;
        }
      }
      // CJ limita ~1 requisição por segundo.
      await new Promise((resolve) => setTimeout(resolve, 1100));
    }
    return {
      status: "ok",
      productsUpdated,
      reviewsImported,
      message:
        reviewsImported > 0
          ? `Avaliações reais da CJ importadas: ${reviewsImported} nova(s) em ${productsUpdated} produto(s), sem duplicar as que já estavam. Confira na página internacional do produto.`
          : "A CJ autenticou, mas não devolveu avaliação nova para os produtos CJ da loja (produto sem avaliação na CJ ou avaliações já importadas). Nada foi inventado.",
    };
  } catch (e) {
    return {
      status: "error",
      productsUpdated: 0,
      reviewsImported: 0,
      message: `Sem resposta da CJ (${e instanceof Error ? e.message : "erro"}). Tente de novo em alguns minutos.`,
    };
  }
}

/**
 * Rotina automática: com a chave salva e o fornecedor CJ ligado no
 * Admin, importa avaliações reais novas no máximo 1x por dia. Sem
 * chave/e-mail ou desligado, não faz nada. Nunca lança erro para o
 * servidor (falha de importação não pode derrubar a loja).
 */
export async function runCjReviewsAutoImport(ctx: Ctx): Promise<void> {
  try {
    const s = await loadSettings(ctx);
    const cred = s.suppliers.cj;
    if (!cred.enabled || !cred.apiKey.trim() || !cred.storeId.trim()) return;
    const now = Date.now();
    const last = s.cjReviewsLastAutoImportAt ?? 0;
    if (now - last < 24 * 60 * 60 * 1000) return;
    // Marca antes de importar: duas rotinas ao mesmo tempo não rodam
    // juntas e uma falha não vira tentativa a cada reinício.
    await saveSettings(ctx, { ...s, cjReviewsLastAutoImportAt: now });
    const r = await importCjReviewsInternal(ctx, s);
    console.log(
      `[vf-shop] Avaliações CJ (automático): ${r.status}, ${r.reviewsImported} nova(s) em ${r.productsUpdated} produto(s).`,
    );
  } catch (e) {
    console.error(
      "[vf-shop] Importação automática de avaliações CJ falhou:",
      e instanceof Error ? e.message : e,
    );
  }
}

// ---------------------------------------------------------------------------
// Payment service — Mercado Pago
// ---------------------------------------------------------------------------
//
// With an Access Token saved in Admin this creates REAL charges through the
// Mercado Pago API (https://api.mercadopago.com):
// - Pix: POST /v1/payments with payment_method_id "pix" — returns the QR
//   Code image (base64) and the copia-e-cola code.
// - Boleto: POST /v1/payments with payment_method_id "bolbradesco" —
//   returns the printable boleto URL (external_resource_url).
// - Credit card: charged INSIDE the store's own checkout — the browser
//   tokenizes the card with the Public Key (MercadoPago.js) and sends
//   only the token; the server creates the charge at POST /v1/payments
//   with the token, the installments the customer chose (1-12x) and the
//   card brand. Raw card data never touches this server. Without a card
//   token it falls back to a card-only Checkout Pro preference at POST
//   /checkout/preferences (old client / no Public Key saved).
// The order code is the external_reference and the idempotency key, so a
// retried submit never duplicates a charge. Without a token the service
// runs in demo mode and says so clearly in the payment note.

type PaymentResult = { status: string; info: string };

/**
 * Card charge data from the store's own card checkout: only the Mercado
 * Pago card token (created in the browser with the Public Key), the
 * installments the customer chose (1-12) and the card brand id. Raw card
 * data NEVER reaches this server.
 */
type CardPaymentInput = {
  token: string;
  installments: number;
  paymentMethodId: string;
  holderName?: string;
};

/** Card brands accepted by Mercado Pago /v1/payments here. */
const CARD_BRANDS = [
  "visa",
  "master",
  "amex",
  "elo",
  "hipercard",
  "diners",
  "discover",
  "jcb",
] as const;

const CARD_BRAND_LABELS: Record<string, string> = {
  visa: "Visa",
  master: "Mastercard",
  amex: "American Express",
  elo: "Elo",
  hipercard: "Hipercard",
  diners: "Diners Club",
  discover: "Discover",
  jcb: "JCB",
};

/** Friendly reason for a card declined by Mercado Pago (status_detail). */
const CARD_REFUSAL_REASONS: Record<string, string> = {
  cc_rejected_insufficient_amount: "saldo insuficiente no cartão",
  cc_rejected_bad_filled_card_number: "número do cartão inválido",
  cc_rejected_bad_filled_date: "data de validade inválida",
  cc_rejected_bad_filled_security_code: "código de segurança (CVV) inválido",
  cc_rejected_bad_filled_other: "dados do cartão inválidos",
  cc_rejected_call_for_authorize:
    "o banco emissor não autorizou — fale com o banco ou use outro cartão",
  cc_rejected_card_disabled: "cartão desativado — use outro cartão",
  cc_rejected_duplicate_payment: "pagamento duplicado",
  cc_rejected_high_risk: "pagamento não autorizado por segurança",
  cc_rejected_max_attempts: "muitas tentativas — aguarde e tente de novo",
  cc_rejected_blacklist: "cartão não aceito",
  cc_rejected_other_reason: "cartão recusado pelo Mercado Pago",
};

function formatBRL(amount: number): string {
  return `R$ ${amount.toFixed(2).replace(".", ",")}`;
}

type BuyerInfo = {
  name: string;
  email: string;
  cpf: string;
  phone: string;
  complement: string;
  ip: string;
  cep: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  uf: string;
};

function demoPayment(
  method: string,
  orderCode: string,
  totalCents: number,
): PaymentResult {
  if (method === "pix") {
    return {
      status: "aguardando",
      info: JSON.stringify({
        mode: "demo",
        method,
        copyPaste: `00020126demo-vfshop-${orderCode.toLowerCase()}-valor-${totalCents}`,
        note: "Código Pix de demonstração — conecte o Mercado Pago no Admin para gerar cobranças reais.",
      }),
    };
  }
  if (method === "boleto") {
    return {
      status: "aguardando",
      info: JSON.stringify({
        mode: "demo",
        method,
        copyPaste: `23793.38128 60007.827136 95000.063305 9 ${orderCode.replace(/\D/g, "").padEnd(4, "0").slice(0, 4)}${String(totalCents).padStart(8, "0")}`,
        note: "Linha digitável de demonstração — conecte o Mercado Pago no Admin para gerar boletos reais.",
      }),
    };
  }
  return {
    status: "aguardando",
    info: JSON.stringify({
      mode: "demo",
      method,
      copyPaste: "",
      note: "Cartão em modo de demonstração — conecte o Mercado Pago no Admin para processar pagamentos reais.",
    }),
  };
}

function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null
    ? (v as Record<string, unknown>)
    : {};
}
function asString(v: unknown): string {
  return typeof v === "string" ? v : "";
}

type MpResponse = { ok: boolean; httpStatus: number; data: Record<string, unknown> };

async function mpPostOnce(
  token: string,
  path: string,
  body: unknown,
  idempotencyKey: string,
): Promise<MpResponse> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`https://api.mercadopago.com${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    let data: Record<string, unknown> = {};
    try {
      data = asRecord(await res.json());
    } catch {
      data = {};
    }
    return { ok: res.ok, httpStatus: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * POST to Mercado Pago, token only in the Authorization header
 * (never in a URL, where it would leak into logs and proxies). A 401
 * from Mercado Pago means the saved Access Token itself is not
 * accepted; createPayment surfaces that to the owner with guidance.
 */
async function mpPost(
  token: string,
  path: string,
  body: unknown,
  idempotencyKey: string,
): Promise<MpResponse> {
  return mpPostOnce(token, path, body, idempotencyKey);
}

/** Full Mercado Pago error detail: top-level message + per-cause descriptions. */
function mpErrorDetail(data: Record<string, unknown>, httpStatus: number): string {
  const parts: string[] = [];
  const msg = asString(data.message);
  if (msg) parts.push(msg);
  const causes = Array.isArray(data.cause) ? data.cause : [];
  for (const c of causes) {
    const d = asString(asRecord(c).description);
    if (d && !parts.includes(d)) parts.push(d);
  }
  return parts.length > 0 ? parts.join(" — ") : `HTTP ${httpStatus}`;
}

/**
 * Normalizes a Mercado Pago Access Token pasted into Admin: trims
 * outer whitespace, drops an accidental "Bearer " prefix, surrounding
 * quotes and any inner whitespace/newlines from a multi-line paste.
 */
function normalizeMpToken(raw: string): string {
  return raw
    .trim()
    .replace(/^Bearer\s+/i, "")
    .replace(/["'\s]+/g, "");
}

type MpTokenKind = "none" | "test" | "access" | "public_key" | "unknown";

/**
 * Classifica o que foi salvo no campo do Access Token SEM expor o
 * valor: só o tipo (pelo prefixo/formato), o tamanho e se tem espaços.
 * - Access Token de produção: APP_USR- + id numérico do usuário.
 * - Token de teste: começa com TEST- (ex.: TEST-APP_USR-...).
 * - Public Key: APP_USR- + UUID (8-4-4-4-12 hex) — é a chave pública,
 *   que NÃO serve como Access Token e dá 401 quando usada como tal.
 * A Public Key e o Access Token começam iguais (APP_USR-); o que os
 * distingue é o que vem depois do prefixo.
 */
function classifyMpToken(raw: string): {
  kind: MpTokenKind;
  hasSpaces: boolean;
  length: number;
  normalized: string;
} {
  const normalized = normalizeMpToken(raw);
  const hasSpaces = /\s/.test(raw);
  if (!normalized) {
    return { kind: "none", hasSpaces, length: 0, normalized };
  }
  if (/^TEST-/i.test(normalized)) {
    return { kind: "test", hasSpaces, length: normalized.length, normalized };
  }
  if (
    /^APP_USR-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(
      normalized,
    )
  ) {
    return {
      kind: "public_key",
      hasSpaces,
      length: normalized.length,
      normalized,
    };
  }
  if (/^APP_USR-\d{6,}/.test(normalized)) {
    return {
      kind: "access",
      hasSpaces,
      length: normalized.length,
      normalized,
    };
  }
  return { kind: "unknown", hasSpaces, length: normalized.length, normalized };
}

// ---------------------------------------------------------------------------
// PayPal — international gateway (USD). With Client ID + Secret saved in
// Admin it creates a real order through the PayPal Orders API v2 and
// returns the approval link; the buyer pays on PayPal's page. Without
// credentials it runs in a clearly-labeled demo mode, like Mercado Pago.
// ---------------------------------------------------------------------------

function paypalBaseUrl(s: StoreSettings): string {
  return s.paypalEnv === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

// Detalhe útil do erro do PayPal: a mensagem genérica ("semantically
// incorrect, or failed business validation") não diz a causa — quem diz
// é details[].issue/description. Sem isso o diagnóstico fica cego.
function paypalErrorDetail(data: Record<string, unknown>, httpStatus: number): string {
  const details = Array.isArray(data.details) ? data.details : [];
  const parts = details
    .map((d) => {
      const r = asRecord(d);
      const issue = asString(r.issue);
      const description = asString(r.description);
      const field = asString(r.field);
      return [issue, description, field].filter(Boolean).join(" — ");
    })
    .filter(Boolean);
  const debugId = asString(data.debug_id);
  const base = parts.join("; ") || asString(data.message) || asString(data.error_description) || `HTTP ${httpStatus}`;
  return debugId ? `${base} (debug_id ${debugId})` : base;
}

async function paypalAccessToken(
  s: StoreSettings,
  signal?: AbortSignal,
): Promise<{ token: string; error: string }> {
  const clientId = s.paypalClientId.trim();
  const secret = s.paypalSecret.trim();
  if (!clientId || !secret) return { token: "", error: "sem credenciais" };
  const basic = Buffer.from(`${clientId}:${secret}`).toString("base64");
  const res = await fetch(`${paypalBaseUrl(s)}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal,
  });
  const data = asRecord(await res.json().catch(() => ({})));
  const token = asString(data.access_token);
  if (!res.ok || !token) {
    return { token: "", error: paypalErrorDetail(data, res.status) };
  }
  return { token, error: "" };
}

async function paypalApi(
  s: StoreSettings,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  requestId?: string,
): Promise<{ ok: boolean; httpStatus: number; data: Record<string, unknown> }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const auth = await paypalAccessToken(s, ctrl.signal);
    if (!auth.token) return { ok: false, httpStatus: 401, data: { message: auth.error } };
    const res = await fetch(`${paypalBaseUrl(s)}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${auth.token}`,
        "Content-Type": "application/json",
        ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = asRecord(await res.json().catch(() => ({})));
    return { ok: res.ok, httpStatus: res.status, data };
  } catch (e) {
    return {
      ok: false,
      httpStatus: 0,
      data: { message: e instanceof Error ? e.message : "sem resposta do PayPal" },
    };
  } finally {
    clearTimeout(timer);
  }
}

async function createPayPalPayment(
  s: StoreSettings,
  orderCode: string,
  totalBrlCents: number,
  keySuffix = "",
  currency: "USD" | "EUR" = "USD",
  locale: "pt" | "en" | "es" = "en",
): Promise<PaymentResult> {
  const clientId = s.paypalClientId.trim();
  const secret = s.paypalSecret.trim();
  // O valor cobrado é o mesmo que o cliente viu na loja: dólar nos
  // países em dólar, euro na zona do euro (taxa do Admin).
  const usdAmount = totalBrlCents / 100 / (s.usdRate > 0 ? s.usdRate : 5);
  const amountValue = (
    currency === "EUR" ? usdAmount * (s.eurPerUsd > 0 ? s.eurPerUsd : 0.92) : usdAmount
  ).toFixed(2);
  const amountLabel = currency === "EUR" ? `€ ${amountValue}` : `US$ ${amountValue}`;
  if (!clientId || !secret) {
    return {
      status: "aguardando",
      info: JSON.stringify({
        mode: "demo",
        method: "paypal",
        copyPaste: "",
        payUrl: "",
        amountUsd: amountValue,
        currency,
        note:
          locale === "es"
            ? "PayPal está en modo de demostración hasta que la tienda active los pagos reales. Tu pedido quedó registrado."
            : locale === "pt"
              ? "PayPal em modo de demonstração até a loja ativar os pagamentos reais. Seu pedido foi registrado."
              : "PayPal is in demo mode until the store enables real payments. Your order was registered.",
      }),
    };
  }
  const fail = (detail: string): PaymentResult => {
    return {
    status: "erro",
    info: JSON.stringify({
      mode: "paypal",
      method: "paypal",
      copyPaste: "",
      payUrl: "",
      amountUsd: amountValue,
      currency,
      // Detalhe técnico do erro (ex.: PAYEE_ACCOUNT_RESTRICTED) para
        // o Admin diagnosticar; toOrder remove antes de expor ao
        // cliente. Sem isso a falha era invisível fora do log.
      errorDetail: detail.slice(0, 500),
      // Mensagem clara para o cliente, sem código técnico: o detalhe
      // do erro (ex.: PAYEE_ACCOUNT_RESTRICTED) fica no log do
      // servidor. Nada foi cobrado e o pedido continua pendente,
      // com botão para voltar à loja na página do pedido.
      note:
        locale === "es"
          ? "PayPal no pudo iniciar el pago en este momento y no se cobró nada. Tu pedido quedó registrado y pendiente: inténtalo de nuevo en unos minutos o habla con la tienda para concluirlo."
          : locale === "pt"
            ? "O PayPal não conseguiu iniciar o pagamento agora e nada foi cobrado. Seu pedido foi registrado e continua pendente: tente de novo em alguns minutos ou fale com a loja para concluir."
            : "PayPal could not start the payment right now and nothing was charged. Your order was registered and is still pending: please try again in a few minutes or contact the store to finish it.",
    }),
    };
  };
  try {
    // Volta para a página do pedido na loja: é lá que a captura é
    // confirmada no servidor (action capturePayPalOrder) e o pedido
    // muda de pendente para pago. Sem return_url o cliente aprovava
    // no PayPal e nada capturava o pagamento.
    // Sem cerquilha na URL de retorno: com "#/pedido/..." o PayPal
    // acrescenta parâmetros depois do hash, o código do pedido vinha
    // grudado no "?paypal=cancel" e o cliente caía em "pedido não
    // encontrado", sem conseguir voltar. A loja converte
    // /paypal/return|cancel?code=... para a página do pedido.
    const orderPage = `https://vf-shop-zmeb.onrender.com/paypal`;
    const orderRes = await paypalApi(
      s,
      "POST",
      "/v2/checkout/orders",
      {
        intent: "CAPTURE",
        payment_source: {
          paypal: {
            experience_context: {
              brand_name: "VF Shop",
              locale: locale === "es" ? "es-ES" : locale === "pt" ? "pt-BR" : "en-US",
              landing_page: "LOGIN",
              shipping_preference: "NO_SHIPPING",
              user_action: "PAY_NOW",
              return_url: `${orderPage}/return?code=${encodeURIComponent(orderCode)}`,
              cancel_url: `${orderPage}/cancel?code=${encodeURIComponent(orderCode)}`,
            },
          },
        },
        purchase_units: [
          {
            reference_id: orderCode,
            custom_id: orderCode,
            description: s.productTitle.slice(0, 127),
            soft_descriptor: "VF SHOP",
            amount: { currency_code: currency, value: amountValue },
          },
        ],
      },
      `${orderCode}${keySuffix}`,
    );
    const orderData = orderRes.data;
    if (!orderRes.ok) {
      const detail = paypalErrorDetail(orderData, orderRes.httpStatus);
      console.error(
        `[paypal] criar ordem ${orderCode} ${currency} ${amountValue}: HTTP ${orderRes.httpStatus} ${detail}`,
      );
      return fail(detail);
    }
    const links = Array.isArray(orderData.links) ? orderData.links : [];
    let payUrl = "";
    for (const l of links) {
      const link = asRecord(l);
      if (link.rel === "approve" || link.rel === "payer-action") {
        payUrl = asString(link.href);
        break;
      }
    }
    if (!payUrl) return fail(locale === "en" ? "approval link not returned" : "link de aprovação não retornado");
    return {
      status: "aguardando",
      info: JSON.stringify({
        mode: "paypal",
        method: "paypal",
        copyPaste: "",
        payUrl,
        paymentId: asString(orderData.id),
        paypalOrderStatus: asString(orderData.status),
        amountUsd: amountValue,
        currency,
        note:
          locale === "es"
            ? `Toca el botón de abajo para pagar ${amountLabel} con PayPal: concluyes el pago en la página segura de PayPal.`
            : locale === "pt"
              ? `Toque no botão abaixo para pagar ${amountLabel} com PayPal — você conclui o pagamento na página segura do PayPal.`
              : `Tap below to pay ${amountLabel} with PayPal — you finish payment on PayPal's secure page.`,
      }),
    };
  } catch {
    return fail("sem resposta do PayPal");
  }
}



// Captura do PayPal depois que o cliente aprova na página do PayPal.
// Criar a ordem NÃO cobra: sem esta captura o dinheiro não entra e o
// pedido fica pendente para sempre. Idempotente: pedido já aprovado ou
// captura já feita não cobra de novo. Nunca aprova só pela palavra do
// navegador — reconsulta a ordem/captura na API com as credenciais da
// loja e confere valor, moeda e código do pedido.
async function capturePayPalForOrder(
  ctx: Ctx,
  code: string,
): Promise<{ row: OrderRow | null; message: string }> {
  const s = await loadSettings(ctx);
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.code, code.trim().toUpperCase()))
    .limit(1);
  const row = rows[0];
  if (!row) return { row: null, message: "pedido nao encontrado" };
  if (row.paymentStatus === "aprovado") return { row, message: "ja aprovado" };
  if (!s.paypalClientId.trim() || !s.paypalSecret.trim()) {
    return { row, message: "paypal nao configurado" };
  }
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(row.paymentInfo) as Record<string, unknown>;
  } catch {
    return { row, message: "paymentInfo invalido" };
  }
  const isSplit = parsed.split === true && Array.isArray(parsed.parts);
  const parts = isSplit ? (parsed.parts as Array<Record<string, unknown>>) : null;
  const infos: Array<Record<string, unknown>> = parts
    ? parts.map((p) => asRecord(p.info))
    : [parsed];
  let changed = false;
  let lastMessage = "sem ordem PayPal para capturar";
  for (let i = 0; i < infos.length; i++) {
    const info = infos[i]!;
    const part = parts?.[i];
    if (part && part.status === "aprovado") continue;
    if (info.mode !== "paypal" && info.method !== "paypal") continue;
    const paypalOrderId = asString(info.paymentId);
    if (!paypalOrderId) continue;
    const check = await paypalApi(
      s,
      "GET",
      `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`,
    );
    if (!check.ok) {
      lastMessage = `reconsulta falhou: ${paypalErrorDetail(check.data, check.httpStatus)}`;
      console.error(`[paypal] reconsultar ordem ${row.code}: ${lastMessage}`);
      continue;
    }
    let orderData = check.data;
    let status = asString(orderData.status);
    if (status === "APPROVED") {
      const capture = await paypalApi(
        s,
        "POST",
        `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
        {},
        `capture-${paypalOrderId}`,
      );
      if (!capture.ok) {
        const detail = paypalErrorDetail(capture.data, capture.httpStatus);
        // Já capturada numa tentativa anterior: reconsulta e segue.
        if (!/ORDER_ALREADY_CAPTURED|already captured/i.test(detail)) {
          lastMessage = `captura falhou: ${detail}`;
          console.error(`[paypal] capturar ordem ${row.code}: ${lastMessage}`);
          continue;
        }
        const again = await paypalApi(
          s,
          "GET",
          `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`,
        );
        if (!again.ok) continue;
        orderData = again.data;
        status = asString(orderData.status);
      } else {
        orderData = capture.data;
        status = asString(orderData.status);
      }
    }
    if (status !== "COMPLETED") {
      lastMessage = `ordem PayPal ainda nao aprovada pelo cliente (status ${status || "desconhecido"})`;
      info.paypalOrderStatus = status;
      changed = true;
      continue;
    }
    const unit = asRecord(
      (Array.isArray(orderData.purchase_units) ? orderData.purchase_units : [])[0],
    );
    const captures = asRecord(unit.payments).captures;
    const capture = asRecord(Array.isArray(captures) ? captures[0] : undefined);
    const captureStatus = asString(capture.status);
    const amount = asRecord(capture.amount);
    const expectedValue = asString(info.amountUsd);
    const expectedCurrency = asString(info.currency);
    const customId = asString(capture.custom_id) || asString(unit.custom_id);
    if (captureStatus && captureStatus !== "COMPLETED") {
      lastMessage = `captura PayPal nao concluida (status ${captureStatus})`;
      continue;
    }
    if (
      (expectedValue && asString(amount.value) && asString(amount.value) !== expectedValue) ||
      (expectedCurrency && asString(amount.currency_code) && asString(amount.currency_code) !== expectedCurrency) ||
      (customId && customId !== row.code)
    ) {
      lastMessage = "captura PayPal com valor/moeda/pedido diferente do esperado; nao aprovado";
      console.error(`[paypal] ${row.code}: ${lastMessage}`);
      continue;
    }
    info.paypalOrderStatus = "COMPLETED";
    info.captureId = asString(capture.id);
    info.captureStatus = captureStatus || "COMPLETED";
    // Fonte do pagamento que o PayPal devolve na ordem capturada:
    // payment_source.card = cliente pagou com cartão (PayPal Card
    // na notificação); payment_source.paypal = conta/saldo PayPal.
    // Antes da captura não dá para saber, então o pedido gerado
    // diz só "PayPal".
    const paymentSource = asRecord(orderData.payment_source);
    if (paymentSource.card) info.paypalFunding = "card";
    else if (paymentSource.paypal) info.paypalFunding = "paypal";
    info.note =
      row.locale === "es"
        ? "Pago confirmado por PayPal. ¡Gracias por tu compra!"
        : row.locale === "pt"
          ? "Pagamento confirmado pelo PayPal. Obrigado pela compra!"
          : "Payment confirmed via PayPal. Thank you for your purchase!";
    if (part) part.status = "aprovado";
    changed = true;
    lastMessage = "pagamento PayPal capturado";
  }
  const allPaid = parts
    ? parts.every((p) => p.status === "aprovado")
    : infos.some((info) => info.captureStatus === "COMPLETED");
  if (!changed && !allPaid) return { row, message: lastMessage };
  const paymentInfo = JSON.stringify(parsed);
  const now = new Date();
  let stages: Record<string, string> = {};
  try {
    stages = JSON.parse(row.stageTimestamps || "{}") as Record<string, string>;
  } catch {
    stages = {};
  }
  if (allPaid && !stages.confirmado) stages.confirmado = now.toISOString();
  await db
    .update(schema.orders)
    .set({
      paymentInfo,
      paymentStatus: allPaid ? "aprovado" : row.paymentStatus,
      status: allPaid && row.status === "pendente" ? "confirmado" : row.status,
      stageTimestamps: JSON.stringify(stages),
    })
    .where(eq(schema.orders.id, row.id));
  const updated = {
    ...row,
    paymentInfo,
    paymentStatus: allPaid ? "aprovado" : row.paymentStatus,
    status: allPaid && row.status === "pendente" ? "confirmado" : row.status,
    stageTimestamps: JSON.stringify(stages),
  } as OrderRow;
  if (allPaid) {
    await recordPurchaseFunnelEvent(ctx, updated, s);
    notifyOrderPush(ctx, "paid", toOrder(updated));
    void sendOrderEmail(s, {
      code: row.code,
      customerName: row.customerName,
      email: row.email,
      productTitle: row.productTitle,
      productImage: row.productImage,
      quantity: row.quantity,
      subtotalCents: row.subtotalCents,
      discountCents: row.discountCents,
      shippingCents: row.shippingCents,
      shippingName: row.shippingName,
      orderBumpCents: row.orderBumpCents,
      orderBumpTitle: row.orderBumpTitle,
      totalCents: row.totalCents,
      couponCode: row.couponCode,
      paymentMethod: row.paymentMethod,
      paymentStatus: "aprovado",
      parts: null,
      single: { copyPaste: "", payUrl: "", qrCodeBase64: "" },
      market: row.market === "intl" ? "intl" : "br",
      usdRate: s.usdRate,
      eurPerUsd: s.eurPerUsd,
      currency: row.currency === "EUR" ? "EUR" : row.currency === "USD" ? "USD" : "BRL",
      locale: row.locale === "es" ? "es" : row.locale === "en" ? "en" : "pt",
    });
  }
  ctx.invalidateQueries();
  return { row: updated, message: allPaid ? "pedido aprovado" : lastMessage };
}

// Webhook do PayPal (POST /webhooks/paypal, ver server.ts). Proteção:
// nunca aprovar pelo corpo do evento — reconsulta ordem/captura na API
// com as credenciais da loja (capturePayPalForOrder) antes de aprovar.
// Idempotente: evento repetido de pedido já aprovado não faz nada.
export async function handlePayPalWebhook(
  ctx: Ctx,
  body: unknown,
): Promise<{ ok: boolean; message: string }> {
  const payload = asRecord(body);
  const eventType = asString(payload.event_type);
  const resource = asRecord(payload.resource);
  const customId = asString(resource.custom_id);
  const relatedOrderId = asString(
    asRecord(asRecord(resource.supplementary_data).related_ids).order_id,
  );
  const captureId = asString(resource.id);
  let code = customId;
  if (!code && (relatedOrderId || captureId)) {
    const db = ctx.db<typeof schema>();
    const rows = await db
      .select()
      .from(schema.orders)
      .orderBy(desc(schema.orders.id))
      .limit(500);
    const found = rows.find(
      (r) =>
        (relatedOrderId && r.paymentInfo.includes(relatedOrderId)) ||
        (captureId && r.paymentInfo.includes(captureId)),
    );
    code = found?.code ?? "";
  }
  if (!code) return { ok: true, message: "sem codigo do pedido; ignorado" };
  if (
    eventType &&
    !["PAYMENT.CAPTURE.COMPLETED", "CHECKOUT.ORDER.APPROVED", "CHECKOUT.ORDER.COMPLETED"].includes(eventType)
  ) {
    return { ok: true, message: `evento ${eventType}; sem aprovacao` };
  }
  const result = await capturePayPalForOrder(ctx, code);
  return { ok: true, message: result.message };
}

// ---------------------------------------------------------------------------
// Stripe — checkout internacional com cartão (USD/EUR), ao lado do
// PayPal. Hosted Checkout: o cliente paga na página segura da Stripe;
// nenhum dado de cartão passa pela loja. Sem chave salva/ligada, o
// método nem aparece como configurado e o PayPal continua valendo.
// ---------------------------------------------------------------------------
export function stripeConfigured(s: StoreSettings): boolean {
  return s.stripeEnabled && s.stripeSecretKey.trim().length > 0;
}
async function stripeApi(s: StoreSettings, method: string, path: string, form?: URLSearchParams) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(`https://api.stripe.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${s.stripeSecretKey.trim()}`,
        ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      },
      body: form?.toString(),
      signal: ctrl.signal,
    });
    const data = asRecord(await res.json().catch(() => ({})));
    return { ok: res.ok, httpStatus: res.status, data };
  } finally { clearTimeout(timer); }
}
async function createStripePayment(s: StoreSettings, orderCode: string, totalBrlCents: number, buyer: BuyerInfo, _keySuffix = "", currency: "USD" | "EUR" = "USD", locale: "pt" | "en" | "es" = "en"): Promise<PaymentResult> {
  const usdAmount = totalBrlCents / 100 / (s.usdRate > 0 ? s.usdRate : 5);
  const amountValue = (currency === "EUR" ? usdAmount * (s.eurPerUsd > 0 ? s.eurPerUsd : 0.92) : usdAmount).toFixed(2);
  const amountLabel = currency === "EUR" ? `€ ${amountValue}` : `US$ ${amountValue}`;
  const fail = (detail: string): PaymentResult => ({ status: "erro", info: JSON.stringify({ mode: "stripe", method: "stripe", copyPaste: "", payUrl: "", amountUsd: amountValue, currency, note: locale === "es" ? `No fue posible iniciar el pago con tarjeta vía Stripe${detail ? ` (${detail})` : ""}. Tu pedido quedó registrado, pero el pago está pendiente.` : locale === "pt" ? `Não foi possível iniciar o pagamento com cartão via Stripe${detail ? ` (${detail})` : ""}. Seu pedido foi registrado, mas o pagamento ficou pendente.` : `We could not start the Stripe card payment${detail ? ` (${detail})` : ""}. Your order was registered, but payment is pending.` }) });
  if (!stripeConfigured(s)) return fail(locale === "en" ? "Stripe is not configured yet" : "Stripe ainda não configurada");
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("client_reference_id", orderCode);
  form.set("customer_email", buyer.email);
  form.set("success_url", `https://vf-shop-zmeb.onrender.com/rastrear?code=${encodeURIComponent(orderCode)}`);
  form.set("cancel_url", `https://vf-shop-zmeb.onrender.com/rastrear?code=${encodeURIComponent(orderCode)}`);
  form.set("payment_method_types[0]", "card");
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price_data][currency]", currency.toLowerCase());
  form.set("line_items[0][price_data][unit_amount]", String(Math.round(Number(amountValue) * 100)));
  form.set("line_items[0][price_data][product_data][name]", s.productTitle.slice(0, 120) || "VF Shop");
  form.set("metadata[order_code]", orderCode);
  form.set("payment_intent_data[metadata][order_code]", orderCode);
  const descriptor = (s.stripeStatementDescriptor || "VF SHOP").trim().slice(0, 22);
  if (descriptor) form.set("payment_intent_data[statement_descriptor]", descriptor);
  try {
    const r = await stripeApi(s, "POST", "/v1/checkout/sessions", form);
    if (!r.ok) return fail(asString(asRecord(r.data.error).message) || `HTTP ${r.httpStatus}`);
    const payUrl = asString(r.data.url);
    if (!payUrl) return fail("checkout link not returned");
    return { status: "aguardando", info: JSON.stringify({ mode: "stripe", method: "stripe", copyPaste: "", payUrl, paymentId: asString(r.data.id), stripeSessionId: asString(r.data.id), amountUsd: amountValue, currency, note: locale === "es" ? `Toca el botón de abajo para pagar ${amountLabel} con tarjeta en la página segura de Stripe.` : locale === "pt" ? `Toque no botão abaixo para pagar ${amountLabel} com cartão na página segura da Stripe.` : `Tap below to pay ${amountLabel} by card on Stripe's secure page.` }) };
  } catch { return fail("sem resposta da Stripe"); }
}

// ---------------------------------------------------------------------------
// Appmax — gateway principal do Brasil (quando ligado no Admin).
// Doc oficial (docs.appmax.com.br, lida em 2026-12-16): OAuth2
// client_credentials (client_id/secret do merchant, tela API do painel),
// POST /v1/customers -> POST /v1/orders -> POST /v1/payments/pix|boleto|
// credit-card. Cartão tokenizado no navegador pelo Appmax JS
// (external_id); dado cru de cartão nunca chega aqui. Webhook do painel
// NÃO é assinado: a confirmação reconsulta GET /v1/orders/{id}.
// Sem credencial salva, o checkout continua no Mercado Pago.
// ---------------------------------------------------------------------------

export function appmaxConfigured(s: StoreSettings): boolean {
  return (
    s.appmaxEnabled &&
    s.appmaxClientId.trim().length > 0 &&
    s.appmaxClientSecret.trim().length > 0
  );
}
function appmaxUrls(s: StoreSettings) {
  return s.appmaxEnv === "sandbox"
    ? { api: "https://api.sandboxappmax.com.br", auth: "https://auth.sandboxappmax.com.br/oauth2/token" }
    : { api: "https://api.appmax.com.br", auth: "https://auth.appmax.com.br/oauth2/token" };
}
let appmaxTokenCache: { key: string; token: string; expiresAt: number } | null = null;
async function appmaxAccessToken(s: StoreSettings): Promise<string> {
  const key = `${s.appmaxEnv}:${s.appmaxClientId.trim()}`;
  if (appmaxTokenCache && appmaxTokenCache.key === key && appmaxTokenCache.expiresAt > Date.now() + 60_000) {
    return appmaxTokenCache.token;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(appmaxUrls(s).auth, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: s.appmaxClientId.trim(),
        client_secret: s.appmaxClientSecret.trim(),
      }).toString(),
      signal: ctrl.signal,
    });
    const data = asRecord(await res.json().catch(() => ({})));
    const token = asString(data.access_token);
    if (!res.ok || !token) throw new Error(`autenticação Appmax HTTP ${res.status}`);
    const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 3600;
    appmaxTokenCache = { key, token, expiresAt: Date.now() + expiresIn * 1000 };
    return token;
  } finally {
    clearTimeout(timer);
  }
}
async function appmaxApi(
  s: StoreSettings,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  idempotencyKey?: string,
): Promise<MpResponse> {
  const call = async (): Promise<MpResponse> => {
    const token = await appmaxAccessToken(s);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25_000);
    try {
      const res = await fetch(`${appmaxUrls(s).api}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, 255) } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
      const data = asRecord(await res.json().catch(() => ({})));
      return { ok: res.ok, httpStatus: res.status, data };
    } finally {
      clearTimeout(timer);
    }
  };
  const first = await call();
  // Token em cache recusado (expirado/revogado antes do prazo):
  // limpa e tenta uma única vez com token novo, para a reconsulta
  // de pedido pago não ficar falhando até o cache vencer sozinho.
  if (first.httpStatus === 401) {
    appmaxTokenCache = null;
    return call();
  }
  return first;
}
function appmaxErrorDetail(data: Record<string, unknown>, httpStatus: number): string {
  const err = asRecord(data.error);
  const errs = asRecord(data.errors);
  const msg =
    asString(err.message) ||
    asString(data.message) ||
    (typeof errs.message === "string" ? errs.message : "") ||
    JSON.stringify(errs.message ?? "").slice(0, 300);
  return msg && msg !== '""' ? msg : `HTTP ${httpStatus}`;
}
/** Status Appmax -> status interno. autorizado = antifraude (aguardando). */
export function appmaxStatusToInternal(status: string): string {
  const normalized = status.trim().toLowerCase();
  if (["aprovado", "pago", "paid", "integrado", "pendente_integracao", "pendente_integracao_em_analise"].includes(normalized)) return "aprovado";
  if (["cancelado", "recusado_por_risco", "estornado", "chargeback_perdido"].includes(normalized)) return "recusado";
  return "aguardando";
}

/**
 * O pedido da Appmax está pago? Além do status, `paid_at` preenchido
 * na reconsulta oficial prova o pagamento mesmo se o status vier com
 * um nome fora do mapa acima — exceto estorno/cancelamento/chargeback
 * perdido, que nunca aprovam.
 */
export function appmaxOrderIsPaid(order: Record<string, unknown>): boolean {
  const status = asString(order.status).trim().toLowerCase();
  if (appmaxStatusToInternal(status) === "aprovado") return true;
  if (appmaxStatusToInternal(status) === "recusado") return false;
  const paidAt = order.paid_at;
  return typeof paidAt === "string" ? paidAt.trim().length > 0 : paidAt != null && paidAt !== "";
}

async function createAppmaxPayment(
  s: StoreSettings,
  method: string,
  orderCode: string,
  totalCents: number,
  buyer: BuyerInfo,
  keySuffix = "",
  card?: CardPaymentInput,
): Promise<PaymentResult> {
  const storeName = (s.appmaxStoreName || "VF Shop").trim();
  const fail = (detail: string, status = "erro"): PaymentResult => ({
    status,
    info: JSON.stringify({
      mode: "appmax", method, copyPaste: "", payUrl: "",
      note: status === "recusado"
        ? `Cartão recusado pela Appmax (${detail}). Verifique os dados do cartão ou use outro cartão ou outra forma de pagamento.`
        : `Não foi possível gerar a cobrança na Appmax${detail ? ` (${detail})` : ""}. Seu pedido foi registrado, mas o pagamento ficou pendente — fale com a loja para concluir o pagamento.`,
    }),
  });
  try {
    const nameParts = buyer.name.trim().split(/\s+/).filter(Boolean);
    const cust = await appmaxApi(s, "POST", "/v1/customers", {
      first_name: nameParts[0] ?? "Cliente",
      last_name: nameParts.slice(1).join(" ") || "-",
      email: buyer.email,
      phone: buyer.phone.replace(/\D/g, ""),
      ip: buyer.ip || (s.appmaxEnv === "sandbox" ? "127.0.0.1" : ""),
      document_number: buyer.cpf.replace(/\D/g, ""),
      address: {
        postcode: buyer.cep.replace(/\D/g, ""),
        street: buyer.street,
        number: buyer.number,
        complement: buyer.complement,
        district: buyer.neighborhood,
        city: buyer.city,
        state: buyer.uf.toUpperCase(),
      },
    });
    const customerId = asRecord(asRecord(cust.data.data).customer).id;
    if (!cust.ok || typeof customerId !== "number") return fail(appmaxErrorDetail(cust.data, cust.httpStatus));
    const ord = await appmaxApi(s, "POST", "/v1/orders", {
      customer_id: customerId,
      products: [{
        sku: `${orderCode}${keySuffix}`.slice(0, 60),
        name: `Pedido ${orderCode} — ${storeName}`.slice(0, 120),
        quantity: 1,
        unit_value: totalCents,
        type: "physical",
      }],
      shipping_value: 0,
      discount_value: 0,
      metadata: { vf_order_code: orderCode, vf_part: keySuffix || "unico" },
    }, `vf-${orderCode}${keySuffix}-order`);
    const appmaxOrderId = asRecord(asRecord(ord.data.data).order).id;
    if (!ord.ok || typeof appmaxOrderId !== "number") return fail(appmaxErrorDetail(ord.data, ord.httpStatus));
    const base = { mode: "appmax", method, paymentId: String(appmaxOrderId), appmaxOrderId };
    if (method === "pix") {
      const pay = await appmaxApi(s, "POST", "/v1/payments/pix", {
        order_id: appmaxOrderId,
        payment_data: { pix: { document_number: buyer.cpf.replace(/\D/g, "") } },
        metadata: { vf_order_code: orderCode },
      }, `vf-${orderCode}${keySuffix}-pix`);
      const payment = asRecord(asRecord(pay.data.data).payment);
      if (!pay.ok || !asString(payment.pix_emv)) return fail(appmaxErrorDetail(pay.data, pay.httpStatus));
      return { status: "aguardando", info: JSON.stringify({ ...base, copyPaste: asString(payment.pix_emv), qrCodeBase64: asString(payment.pix_qrcode), payUrl: "", pixExpirationDate: asString(payment.pix_expiration_date), note: "Pague com o QR Code ou com o código Pix copia e cola abaixo. A confirmação é automática." }) };
    }
    if (method === "boleto") {
      const pay = await appmaxApi(s, "POST", "/v1/payments/boleto", {
        order_id: appmaxOrderId,
        payment_data: { boleto: { document_number: buyer.cpf.replace(/\D/g, "") } },
        metadata: { vf_order_code: orderCode },
      }, `vf-${orderCode}${keySuffix}-boleto`);
      const boleto = asRecord(asRecord(pay.data.data).boleto);
      if (!pay.ok || !asString(boleto.pdf_url)) return fail(appmaxErrorDetail(pay.data, pay.httpStatus));
      return { status: "aguardando", info: JSON.stringify({ ...base, copyPaste: asString(boleto.digitable_line), payUrl: asString(boleto.pdf_url), dueDate: asString(boleto.due_date), note: "Boleto gerado. Toque no botão abaixo para abrir o boleto e pagar em qualquer banco ou lotérica. Compensação em 1 a 3 dias úteis." }) };
    }
    // Cartão: token do Appmax JS (navegador). Sem token não há cobrança
    // — nunca cair para outro gateway no meio do pedido.
    if (!card?.token) return fail("cartão não tokenizado — confira o External ID da Appmax no Admin");
    const installments = Math.min(s.appmaxMaxInstallments || 12, 12, Math.max(1, Math.floor(card.installments || 1)));
    const pay = await appmaxApi(s, "POST", "/v1/payments/credit-card", {
      order_id: appmaxOrderId,
      customer_id: customerId,
      payment_data: { credit_card: {
        token: card.token,
        holder_document_number: buyer.cpf.replace(/\D/g, ""),
        holder_name: (card.holderName || buyer.name).trim(),
        installments,
        soft_descriptor: storeName.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 22) || "VF SHOP",
      } },
      metadata: { vf_order_code: orderCode },
    }, `vf-${orderCode}${keySuffix}-card`);
    if (!pay.ok) {
      const detail = appmaxErrorDetail(pay.data, pay.httpStatus);
      const refused = /not authorized|recus|declin|negad/i.test(detail);
      return fail(detail, refused ? "recusado" : "erro");
    }
    const orderStatus = asString(asRecord(asRecord(pay.data.data).order).status);
    const status = appmaxStatusToInternal(orderStatus);
    const instLabel = installments > 1 ? ` em ${installments}x de ${formatBRL(totalCents / 100 / installments)}` : " à vista";
    return { status, info: JSON.stringify({ ...base, copyPaste: "", payUrl: "", installments, appmaxStatus: orderStatus, note: status === "aprovado" ? `Pagamento aprovado no cartão${instLabel}.` : `Pagamento com cartão${instLabel} em análise — a confirmação é automática.` }) };
  } catch (e) {
    return fail(e instanceof Error ? e.message : "sem resposta da Appmax");
  }
}


// ---------------------------------------------------------------------------
// Pagar.me — gateway do Brasil (quando ligado no Admin).
// Doc oficial (docs.pagar.me, API v5, lida em 2026-12-18):
// - Base produção https://api.pagar.me/core/v5; teste
//   https://sdx-api.pagar.me/core/v5. Autenticação HTTP Basic com a
//   chave secreta (sk_live_/sk_test_) como usuário e senha vazia.
// - POST /orders com items/customer/payments (amount em centavos):
//   Pix (pix.expires_in obrigatório; resposta charges[].last_transaction
//   .qr_code/qr_code_url), boleto (boleto.bank/instructions/due_at) e
//   cartão (credit_card.card_token + installments +
//   statement_descriptor, nome na fatura, máx. 13 caracteres).
// - Cartão tokenizado no navegador pelo tokenizecard.js com a chave
//   pública (pk_live_/pk_test_); dado cru nunca chega aqui. O domínio
//   da loja precisa estar liberado no dashboard da Pagar.me.
// - Webhook (order.paid/charge.paid etc.): a confirmação reconsulta
//   GET /orders/{id} ou /charges/{id} antes de aprovar (idempotente).
// Sem credencial salva, o checkout segue no gateway atual (Appmax se
// configurada, senão Mercado Pago), sem quebrar para o cliente.
// ---------------------------------------------------------------------------

export function pagarmeConfigured(s: StoreSettings): boolean {
  return s.pagarmeEnabled && s.pagarmeSecretKey.trim().length > 0;
}
function pagarmeBase(s: StoreSettings): string {
  return s.pagarmeEnv === "sandbox"
    ? "https://sdx-api.pagar.me/core/v5"
    : "https://api.pagar.me/core/v5";
}
async function pagarmeApi(
  s: StoreSettings,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  idempotencyKey?: string,
): Promise<MpResponse> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const basic = Buffer.from(`${s.pagarmeSecretKey.trim()}:`).toString("base64");
    const res = await fetch(`${pagarmeBase(s)}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${basic}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, 255) } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = asRecord(await res.json().catch(() => ({})));
    return { ok: res.ok, httpStatus: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}
function pagarmeErrorDetail(data: Record<string, unknown>, httpStatus: number): string {
  const parts: string[] = [];
  const msg = asString(data.message);
  if (msg) parts.push(msg);
  const errs = data.errors;
  if (Array.isArray(errs)) {
    for (const e of errs) {
      const r = asRecord(e);
      const d = asString(r.message) || asString(r.description);
      if (d && !parts.includes(d)) parts.push(d);
    }
  } else if (errs && typeof errs === "object") {
    for (const v of Object.values(errs as Record<string, unknown>)) {
      const d = Array.isArray(v) ? v.map((x) => asString(x)).filter(Boolean).join(", ") : asString(v);
      if (d && !parts.includes(d)) parts.push(d);
    }
  }
  return parts.length > 0 ? parts.join(" — ").slice(0, 400) : `HTTP ${httpStatus}`;
}
/** Status Pagar.me (pedido/cobrança/transação) -> status interno. */
export function pagarmeStatusToInternal(status: string): string {
  const st = status.trim().toLowerCase();
  if (["paid", "overpaid"].includes(st)) return "aprovado";
  if (["failed", "canceled", "cancelled", "refunded", "chargedback"].includes(st)) return "recusado";
  return "aguardando";
}
function pagarmeDescriptor(s: StoreSettings): string {
  const clean = (s.pagarmeStatementDescriptor || "VF SHOP")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  return (clean || "VF SHOP").slice(0, 13);
}

async function createPagarmePayment(
  s: StoreSettings,
  method: string,
  orderCode: string,
  totalCents: number,
  buyer: BuyerInfo,
  keySuffix = "",
  card?: CardPaymentInput,
): Promise<PaymentResult> {
  const fail = (detail: string, status = "erro"): PaymentResult => ({
    status,
    info: JSON.stringify({
      mode: "pagarme", method, copyPaste: "", payUrl: "",
      note: status === "recusado"
        ? `Cartão recusado pela Pagar.me (${detail}). Verifique os dados do cartão ou use outro cartão ou outra forma de pagamento.`
        : `Não foi possível gerar a cobrança na Pagar.me${detail ? ` (${detail})` : ""}. Seu pedido foi registrado, mas o pagamento ficou pendente — fale com a loja para concluir o pagamento.`,
    }),
  });
  try {
    const doc = buyer.cpf.replace(/\D/g, "");
    const phoneDigits = buyer.phone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    const address = {
      line_1: `${buyer.number}, ${buyer.street}, ${buyer.neighborhood}`.slice(0, 256),
      line_2: buyer.complement.slice(0, 256),
      zip_code: buyer.cep.replace(/\D/g, ""),
      city: buyer.city,
      state: buyer.uf.toUpperCase(),
      country: "BR",
    };
    let payment: Record<string, unknown>;
    let installments = 1;
    if (method === "pix") {
      payment = {
        amount: totalCents,
        payment_method: "pix",
        pix: {
          expires_in: 86400,
          additional_information: [
            { name: "Pedido", value: orderCode },
            { name: "Loja", value: "VF Shop" },
          ],
        },
      };
    } else if (method === "boleto") {
      const due = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      payment = {
        amount: totalCents,
        payment_method: "boleto",
        boleto: {
          bank: "198",
          instructions: `Pedido ${orderCode} — VF Shop. Pagar até o vencimento.`,
          due_at: due.toISOString(),
          type: "DM",
          document_number: orderCode.replace(/[^A-Za-z0-9]/g, "").slice(0, 16),
        },
      };
    } else {
      // Cartão: token do tokenizecard.js (navegador, chave pública).
      // Sem token não há cobrança — nunca cair para outro gateway no
      // meio do pedido.
      if (!card?.token) return fail("cartão não tokenizado — confira a chave pública da Pagar.me e o domínio liberado no dashboard");
      installments = Math.min(s.pagarmeMaxInstallments || 12, 12, Math.max(1, Math.floor(card.installments || 1)));
      payment = {
        amount: totalCents,
        payment_method: "credit_card",
        credit_card: {
          installments,
          statement_descriptor: pagarmeDescriptor(s),
          card_token: card.token,
          capture: true,
        },
      };
    }
    const r = await pagarmeApi(s, "POST", "/orders", {
      code: `${orderCode}${keySuffix}`.slice(0, 64),
      closed: true,
      items: [{
        amount: totalCents,
        description: `Pedido ${orderCode} — VF Shop`.slice(0, 256),
        quantity: 1,
        code: `${orderCode}${keySuffix}`.slice(0, 64),
      }],
      customer: {
        name: buyer.name.trim(),
        email: buyer.email,
        type: "individual",
        document: doc,
        document_type: doc.length > 11 ? "cnpj" : "cpf",
        phones: phoneDigits.length >= 10 ? {
          mobile_phone: {
            country_code: "55",
            area_code: phoneDigits.slice(0, 2),
            number: phoneDigits.slice(2),
          },
        } : {},
        address,
      },
      payments: [payment],
      metadata: { vf_order_code: orderCode, vf_part: keySuffix || "unico" },
    }, `vf-${orderCode}${keySuffix}-${method}`);
    if (!r.ok) {
      const detail = pagarmeErrorDetail(r.data, r.httpStatus);
      const refused = method === "cartao" && /declin|recus|negad|not authorized|failed/i.test(detail);
      return fail(detail, refused ? "recusado" : "erro");
    }
    const pagarmeOrderId = asString(r.data.id);
    const charges = Array.isArray(r.data.charges) ? r.data.charges : [];
    const charge = asRecord(charges[0]);
    const chargeId = asString(charge.id);
    const lastTx = asRecord(charge.last_transaction);
    const remoteStatus = asString(charge.status) || asString(r.data.status) || asString(lastTx.status);
    const status = pagarmeStatusToInternal(remoteStatus);
    const base = {
      mode: "pagarme", method,
      paymentId: chargeId || pagarmeOrderId,
      pagarmeOrderId, pagarmeChargeId: chargeId, pagarmeStatus: remoteStatus,
    };
    if (method === "pix") {
      const copyPaste = asString(lastTx.qr_code);
      if (!copyPaste) return fail("QR Code Pix não retornado pela Pagar.me");
      return { status: status === "aprovado" ? "aprovado" : "aguardando", info: JSON.stringify({ ...base, copyPaste, qrCodeUrl: asString(lastTx.qr_code_url), payUrl: "", pixExpirationDate: asString(lastTx.expires_at), note: "Pague com o QR Code ou com o código Pix copia e cola abaixo. A confirmação é automática." }) };
    }
    if (method === "boleto") {
      const payUrl = asString(lastTx.pdf) || asString(lastTx.url) || asString(lastTx.boleto_url);
      const copyPaste = asString(lastTx.line) || asString(lastTx.barcode) || asString(lastTx.boleto_barcode);
      if (!payUrl && !copyPaste) return fail("boleto não retornado pela Pagar.me");
      return { status: status === "aprovado" ? "aprovado" : "aguardando", info: JSON.stringify({ ...base, copyPaste, payUrl, dueDate: asString(charge.due_at) || asString(lastTx.due_at), note: "Boleto gerado. Toque no botão abaixo para abrir o boleto e pagar em qualquer banco ou lotérica. Compensação em 1 a 3 dias úteis." }) };
    }
    const instLabel = installments > 1 ? ` em ${installments}x de ${formatBRL(totalCents / 100 / installments)}` : " à vista";
    if (status === "recusado") {
      const detail = asString(lastTx.acquirer_message) || asString(asRecord(lastTx.gateway_response).message) || remoteStatus || "recusado";
      return { status, info: JSON.stringify({ ...base, copyPaste: "", payUrl: "", installments, note: `Cartão recusado pela Pagar.me (${detail}). Verifique os dados do cartão ou use outro cartão ou outra forma de pagamento.` }) };
    }
    return { status, info: JSON.stringify({ ...base, copyPaste: "", payUrl: "", installments, note: status === "aprovado" ? `Pagamento aprovado no cartão${instLabel}.` : `Pagamento com cartão${instLabel} em análise — a confirmação é automática.` }) };
  } catch (e) {
    return fail(e instanceof Error ? e.message : "sem resposta da Pagar.me");
  }
}

async function createPayment(
  s: StoreSettings,
  method: string,
  orderCode: string,
  totalCents: number,
  buyer: BuyerInfo,
  keySuffix = "",
  card?: CardPaymentInput,
  currency: "USD" | "EUR" = "USD",
  locale: "pt" | "en" | "es" = "en",
): Promise<PaymentResult> {
  if (method === "paypal") {
    return createPayPalPayment(s, orderCode, totalCents, keySuffix, currency, locale);
  }
  if (method === "stripe") {
    return createStripePayment(s, orderCode, totalCents, buyer, keySuffix, currency, locale);
  }
  // Pagar.me principal do Brasil (Admin): Pix/boleto/cartão por ela.
  // Sem credencial completa, segue no gateway atual (Appmax se
  // configurada, senão Mercado Pago), sem quebrar para o cliente.
  if (s.brGateway === "pagarme" && pagarmeConfigured(s)) {
    return createPagarmePayment(s, method, orderCode, totalCents, buyer, keySuffix, card);
  }
  // Appmax principal do Brasil (Admin): Pix/boleto/cartão por ela.
  // Sem credencial completa, segue no Mercado Pago como hoje.
  if ((s.brGateway === "appmax" || s.brGateway === "pagarme") && appmaxConfigured(s)) {
    return createAppmaxPayment(s, method, orderCode, totalCents, buyer, keySuffix, card);
  }
  const idemKey = `${orderCode}${keySuffix}`;
  const token = normalizeMpToken(s.mpAccessToken);
  if (!token) return demoPayment(method, orderCode, totalCents);

  // O Mercado Pago NÃO tem modo sandbox no código: a API chamada é
  // sempre a de produção (api.mercadopago.com). O que define teste ou
  // produção é o token salvo. Um token de teste (TEST-) até seria aceito
  // pela API em modo de simulação, mas nunca gera cobrança real — por
  // isso o checkout nem tenta cobrar com ele: devolve um erro claro de
  // configuração, sem expor o token, em vez de fingir que cobrou.
  if (classifyMpToken(s.mpAccessToken).kind === "test") {
    return {
      status: "erro",
      info: JSON.stringify({
        mode: "mercadopago",
        method,
        copyPaste: "",
        payUrl: "",
        note: "Não foi possível gerar a cobrança no Mercado Pago: a loja está com uma credencial de TESTE do Mercado Pago salva, e token de teste não gera cobrança real. Seu pedido foi registrado, mas o pagamento ficou pendente — fale com a loja para concluir o pagamento.",
      }),
    };
  }

  const amount = Number((totalCents / 100).toFixed(2));
  const fail = (detail: string): PaymentResult => {
    // Authorization failures mean Mercado Pago did not accept the
    // Access Token saved in Admin (wrong/expired token, or the Public
    // Key pasted in its place) — say exactly that so the owner can fix
    // it in one step instead of guessing.
    const authHint =
      /authorization|unauthorized/i.test(detail)
        ? " O Mercado Pago não aceitou o Access Token salvo no Admin — confira no painel do Mercado Pago (Suas integrações → Credenciais de produção) e salve novamente o Access Token de produção no Admin da loja (não é a Public Key)."
        : "";
    return {
      status: "erro",
      info: JSON.stringify({
        mode: "mercadopago",
        method,
        copyPaste: "",
        payUrl: "",
        note: `Não foi possível gerar a cobrança no Mercado Pago${detail ? ` (${detail})` : ""}. Seu pedido foi registrado, mas o pagamento ficou pendente — fale com a loja para concluir o pagamento.${authHint}`,
      }),
    };
  };

  try {
    if (method === "cartao") {
      // Checkout próprio de cartão dentro da loja: o cliente digitou os
      // dados no checkout da VF Shop e o navegador tokenizou o cartão
      // com a Public Key (MercadoPago.js) — aqui chega só o token, nunca
      // os dados do cartão. A cobrança é criada direto em POST
      // /v1/payments com as parcelas escolhidas, então o cliente divide
      // o cartão sem sair da loja. Sem token (cliente antigo, sem Public
      // Key salva), cai no fluxo anterior: preferência do Checkout Pro.
      if (card?.token) {
        const installments = Math.min(12, Math.max(1, Math.floor(card.installments || 1)));
        const brand = card.paymentMethodId.toLowerCase();
        if (!(CARD_BRANDS as readonly string[]).includes(brand)) {
          return fail("bandeira do cartão não reconhecida");
        }
        const nameParts = buyer.name.trim().split(/\s+/).filter(Boolean);
        const { ok, httpStatus, data } = await mpPost(
          token,
          "/v1/payments",
          {
            token: card.token,
            transaction_amount: amount,
            installments,
            payment_method_id: brand,
            description: `Pedido ${orderCode} — VF Shop`,
            external_reference: orderCode,
            payer: {
              email: buyer.email,
              first_name: nameParts[0] ?? "",
              last_name: nameParts.slice(1).join(" "),
              identification: { type: "CPF", number: buyer.cpf.replace(/\D/g, "") },
            },
          },
          idemKey,
        );
        if (!ok) {
          return fail(mpErrorDetail(data, httpStatus));
        }
        const mpStatus = asString(data.status);
        const statusDetail = asString(data.status_detail);
        const status =
          mpStatus === "approved"
            ? "aprovado"
            : mpStatus === "rejected" || mpStatus === "cancelled"
              ? "recusado"
              : "aguardando";
        const paymentId =
          typeof data.id === "number" || typeof data.id === "string"
            ? String(data.id)
            : "";
        const brandLabel = CARD_BRAND_LABELS[brand] ?? "Cartão";
        const instLabel =
          installments > 1
            ? ` em ${installments}x de ${formatBRL(amount / installments)}`
            : " à vista";
        const note =
          status === "aprovado"
            ? `Pagamento aprovado no cartão ${brandLabel}${instLabel}.`
            : status === "recusado"
              ? `Cartão recusado pelo Mercado Pago (${CARD_REFUSAL_REASONS[statusDetail] ?? "cartão recusado pelo Mercado Pago"}). Verifique os dados do cartão ou use outro cartão ou outra forma de pagamento.`
              : `Pagamento com cartão ${brandLabel}${instLabel} aguardando confirmação do Mercado Pago.`;
        return {
          status,
          info: JSON.stringify({
            mode: "mercadopago",
            method,
            copyPaste: "",
            payUrl: "",
            paymentId,
            installments,
            paymentMethodId: brand,
            note,
          }),
        };
      }
      // Fallback sem token: preferência do Checkout Pro — o cliente
      // paga na página segura do Mercado Pago (init_point).
      const { ok, httpStatus, data } = await mpPost(
        token,
        "/checkout/preferences",
        {
          items: [
            {
              title: s.productTitle.slice(0, 250),
              quantity: 1,
              currency_id: "BRL",
              unit_price: amount,
            },
          ],
          payer: { email: buyer.email },
          external_reference: orderCode,
          payment_methods: {
            excluded_payment_types: [
              { id: "ticket" },
              { id: "bank_transfer" },
              { id: "atm" },
            ],
            installments: 12,
          },
        },
        idemKey,
      );
      const payUrl = asString(data.init_point);
      if (!ok || !payUrl) {
        return fail(mpErrorDetail(data, httpStatus));
      }
      return {
        status: "aguardando",
        info: JSON.stringify({
          mode: "mercadopago",
          method,
          copyPaste: "",
          payUrl,
          paymentId: asString(data.id),
          note: "Toque no botão abaixo para pagar com cartão de crédito no ambiente seguro do Mercado Pago, em até 12x.",
        }),
      };
    }

    const nameParts = buyer.name.trim().split(/\s+/).filter(Boolean);
    const payer: Record<string, unknown> = {
      email: buyer.email,
      first_name: nameParts[0] ?? "",
      last_name: nameParts.slice(1).join(" "),
      identification: { type: "CPF", number: buyer.cpf.replace(/\D/g, "") },
    };
    if (method === "boleto") {
      payer.address = {
        zip_code: buyer.cep.replace(/\D/g, ""),
        street_name: buyer.street,
        street_number: buyer.number,
        neighborhood: buyer.neighborhood,
        city: buyer.city,
        federal_unit: buyer.uf.toUpperCase(),
      };
    }
    const { ok, httpStatus, data } = await mpPost(
      token,
      "/v1/payments",
      {
        transaction_amount: amount,
        description: `Pedido ${orderCode} — VF Shop`,
        payment_method_id: method === "pix" ? "pix" : "bolbradesco",
        external_reference: orderCode,
        payer,
      },
      idemKey,
    );
    if (!ok) {
      return fail(mpErrorDetail(data, httpStatus));
    }
    const mpStatus = asString(data.status);
    const status =
      mpStatus === "approved"
        ? "aprovado"
        : mpStatus === "rejected" || mpStatus === "cancelled"
          ? "recusado"
          : "aguardando";
    const paymentId =
      typeof data.id === "number" || typeof data.id === "string"
        ? String(data.id)
        : "";
    if (method === "pix") {
      const td = asRecord(asRecord(data.point_of_interaction).transaction_data);
      return {
        status,
        info: JSON.stringify({
          mode: "mercadopago",
          method,
          copyPaste: asString(td.qr_code),
          qrCodeBase64: asString(td.qr_code_base64),
          payUrl: asString(td.ticket_url),
          paymentId,
          note: "Pague com o QR Code ou com o código Pix copia e cola abaixo. A confirmação do Mercado Pago é automática.",
        }),
      };
    }
    return {
      status,
      info: JSON.stringify({
        mode: "mercadopago",
        method,
        copyPaste: "",
        payUrl: asString(asRecord(data.transaction_details).external_resource_url),
        paymentId,
        note: "Boleto gerado pelo Mercado Pago. Toque no botão abaixo para abrir o boleto e pagar em qualquer banco ou lotérica. Compensação em 1 a 3 dias úteis.",
      }),
    };
  } catch {
    return fail("sem resposta do Mercado Pago");
  }
}

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------

const publicSettings = settingsSchema.omit({ whatsappTemplates: true, affiliateCustomerAccessEnabled: true, affiliateCustomerMsgPending: true, affiliateCustomerMsgLead: true, emailRemarketing: true, affiliateCommission30Migrated: true }).extend({
  defaultCommissionPercent: z.number(),
  mpConfigured: z.boolean(),
  paypalConfigured: z.boolean(),
  stripeConfigured: z.boolean(),
  stripePublishableKey: z.string(),
  stripeEnv: z.enum(["sandbox", "production"]),
  brGateway: z.enum(["mercadopago", "appmax", "pagarme"]),
  pagarmeConfigured: z.boolean(),
  pagarmePublicKey: z.string(),
  pagarmeEnv: z.enum(["sandbox", "production"]),
  pagarmeMaxInstallments: z.number(),
  pagarmeStatementDescriptor: z.string(),
  appmaxConfigured: z.boolean(),
  appmaxExternalId: z.string(),
  appmaxEnv: z.enum(["sandbox", "production"]),
  appmaxMaxInstallments: z.number(),
  appmaxStoreName: z.string(),
  // Public Key do Mercado Pago: é a chave DO FRONTEND, feita para ficar
  // pública — o navegador usa ela para tokenizar o cartão (MercadoPago.js)
  // no checkout próprio da loja. O Access Token (secreto) nunca vem aqui.
  mpPublicKey: z.string(),
});

const reviewShape = z.object({
  id: z.number(),
  name: z.string(),
  rating: z.number(),
  title: z.string(),
  body: z.string(),
  titleEn: z.string().default(""),
  bodyEn: z.string().default(""),
  titleEs: z.string().default(""),
  bodyEs: z.string().default(""),
  photoUrl: z.string(),
  videoUrl: z.string(),
  verified: z.boolean(),
  createdAt: z.string(),
});

const orderShape = z.object({
  id: z.number(),
  code: z.string(),
  customerName: z.string(),
  email: z.string(),
  cpf: z.string(),
  phone: z.string(),
  cep: z.string(),
  street: z.string(),
  number: z.string(),
  complement: z.string(),
  neighborhood: z.string(),
  city: z.string(),
  uf: z.string(),
  productTitle: z.string(),
  productImage: z.string(),
  productSlug: z.string(),
  // Variação escolhida (ex.: "Cor: Branco") — vazia quando o produto
  // não tem variações.
  variation: z.string(),
  baseUnitPriceCents: z.number(),
  affiliateGainCents: z.number(),
  feeCents: z.number(),
  ownerProfitCents: z.number(),
  quantity: z.number(),
  unitPriceCents: z.number(),
  subtotalCents: z.number(),
  orderBumpCents: z.number(),
  orderBumpTitle: z.string(),
  shippingCents: z.number(),
  discountCents: z.number(),
  totalCents: z.number(),
  couponCode: z.string(),
  shippingName: z.string(),
  paymentMethod: z.string(),
  paymentStatus: z.string(),
  paymentInfo: z.string(),
  utmSource: z.string(),
  utmMedium: z.string(),
  utmCampaign: z.string(),
  utmContent: z.string(),
  referrer: z.string(),
  landingPage: z.string(),
  affiliateCode: z.string(),
  market: z.string(),
  locale: z.string(),
  currency: z.string(),
  status: z.string(),
  trackingCode: z.string(),
  stageTimestamps: z.record(z.string(), z.string()),
  createdAt: z.string(),
});

type OrderRow = typeof schema.orders.$inferSelect;

function toOrder(
  row: OrderRow,
  keepPaymentError = false,
): z.infer<typeof orderShape> {
  // O detalhe técnico de erro do gateway é só para o Admin (listOrders
  // e dashboard passam keepPaymentError); página pública do pedido e
  // rastreio nunca mostram código interno do PayPal/Appmax.
  let publicPaymentInfo = row.paymentInfo;
  if (!keepPaymentError && publicPaymentInfo.includes("errorDetail")) {
    try {
      const parsedInfo = JSON.parse(publicPaymentInfo) as Record<string, unknown>;
      const scrub = (o: Record<string, unknown>) => {
        delete o.errorDetail;
        if (Array.isArray(o.parts))
          for (const part of o.parts) {
            const info = asRecord(asRecord(part).info);
            if (info) delete info.errorDetail;
          }
      };
      scrub(parsedInfo);
      publicPaymentInfo = JSON.stringify(parsedInfo);
    } catch {
      /* mantém como está */
    }
  }
  let stages: Record<string, string> = {};
  try {
    stages = JSON.parse(row.stageTimestamps) as Record<string, string>;
  } catch {
    stages = {};
  }
  return {
    id: row.id,
    code: row.code,
    customerName: row.customerName,
    email: row.email,
    cpf: row.cpf,
    phone: row.phone,
    cep: row.cep,
    street: row.street,
    number: row.number,
    complement: row.complement,
    neighborhood: row.neighborhood,
    city: row.city,
    uf: row.uf,
    productTitle: row.productTitle,
    productImage: row.productImage,
    productSlug: row.productSlug,
    variation: row.variation ?? "",
    baseUnitPriceCents: row.baseUnitPriceCents,
    affiliateGainCents: row.affiliateGainCents,
    feeCents: row.feeCents,
    ownerProfitCents: row.ownerProfitCents,
    quantity: row.quantity,
    unitPriceCents: row.unitPriceCents,
    subtotalCents: row.subtotalCents,
    orderBumpCents: row.orderBumpCents,
    orderBumpTitle: row.orderBumpTitle,
    shippingCents: row.shippingCents,
    discountCents: row.discountCents,
    totalCents: row.totalCents,
    couponCode: row.couponCode,
    shippingName: row.shippingName,
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentStatus,
    paymentInfo: publicPaymentInfo,
    utmSource: row.utmSource ?? "",
    utmMedium: row.utmMedium ?? "",
    utmCampaign: row.utmCampaign ?? "",
    utmContent: row.utmContent ?? "",
    referrer: row.referrer ?? "",
    landingPage: row.landingPage ?? "",
    affiliateCode: row.affiliateCode,
    market: row.market ?? "br",
    locale: row.locale ?? "pt",
    currency: row.currency ?? "BRL",
    status: row.status,
    trackingCode: row.trackingCode,
    stageTimestamps: stages,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Progressive quantity discount: best (highest) percent whose minQty the quantity reaches. */
function tierPercentFor(s: StoreSettings, qty: number): number {
  return tierPercentForTiers(s.quantityTiers, qty);
}

/** Desconto por quantidade de UMA lista de faixas (a do produto, quando
 * ele tem faixas próprias, ou a global da loja): o maior % cuja
 * quantidade mínima foi atingida. */
function tierPercentForTiers(
  tiers: Array<{ minQty: number; percent: number }>,
  qty: number,
): number {
  let best = 0;
  for (const t of tiers) {
    if (qty >= t.minQty && t.percent > best) best = t.percent;
  }
  return best;
}

function makeOrderCode(): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `VF${Date.now().toString(36).toUpperCase()}${rand}`;
}

const okResponse = z.object({ ok: z.literal(true) });

// ---------------------------------------------------------------------------
// Notificações push de vendas (aplicativo instalável)
// ---------------------------------------------------------------------------
// Chaves VAPID nascem no servidor e ficam no banco (push_config); só a
// pública vai ao navegador do Admin. Inscrições ficam em
// push_subscriptions. Sem inscrição ativa, nada muda na loja; falha de
// push nunca quebra pedido (tudo aqui é fire-and-forget com try/catch).

async function ensureVapidKeys(ctx: Ctx): Promise<VapidKeys> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.pushConfig)
    .where(eq(schema.pushConfig.id, 1))
    .limit(1);
  const row = rows[0];
  if (row) {
    const keys: VapidKeys = {
      publicKey: row.publicKey,
      privateJwk: JSON.parse(row.privateJwk) as VapidKeys["privateJwk"],
    };
    // Se a pública guardada não combina com a privada, o navegador
    // inscreve com uma chave e o servidor assina com outra: o serviço
    // de push recusa tudo e o aparelho parece "desativado" para sempre.
    // Corrige a pública a partir da privada (sem trocar o par, para as
    // inscrições boas continuarem valendo) e grava a correção.
    if (!vapidPublicMatches(keys)) {
      try {
        keys.publicKey = vapidPublicFromPrivate(keys.privateJwk);
        await db
          .update(schema.pushConfig)
          .set({ publicKey: keys.publicKey })
          .where(eq(schema.pushConfig.id, 1));
        console.error("[push] chave pública VAPID corrigida a partir da privada");
      } catch (e) {
        console.error("[push] falha ao corrigir VAPID:", e instanceof Error ? e.message : e);
      }
    }
    return keys;
  }
  const keys = generateVapidKeys();
  await db
    .insert(schema.pushConfig)
    .values({ id: 1, publicKey: keys.publicKey, privateJwk: JSON.stringify(keys.privateJwk) })
    .onConflictDoNothing();
  const again = await db
    .select()
    .from(schema.pushConfig)
    .where(eq(schema.pushConfig.id, 1))
    .limit(1);
  const saved = again[0];
  if (saved) {
    return {
      publicKey: saved.publicKey,
      privateJwk: JSON.parse(saved.privateJwk) as VapidKeys["privateJwk"],
    };
  }
  return keys;
}


/**
 * Dispara push só para os aparelhos do dono certo: affiliateCode ""
 * (padrão) = aparelhos do Admin; código = aparelhos daquele afiliado.
 * Nunca mistura: venda de um afiliado não avisa outro, e aparelho de
 * afiliado não recebe venda da loja sem ele. Limpa inscrição morta.
 */
async function notifySalePush(
  ctx: Ctx,
  payload: PushPayload,
  affiliateCode = "",
): Promise<{ sent: number; failed: number }> {
  try {
    const db = ctx.db<typeof schema>();
    const subs = await db
      .select()
      .from(schema.pushSubscriptions)
      .where(eq(schema.pushSubscriptions.affiliateCode, affiliateCode));
    if (subs.length === 0) return { sent: 0, failed: 0 };
    const keys = await ensureVapidKeys(ctx);
    let sent = 0;
    let failed = 0;
    for (const sub of subs) {
      const result = await sendWebPush(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
        payload,
        keys,
      );
      if (result.ok) sent++;
      else {
        failed++;
        console.error("[push] envio recusado, status", result.status);
        if (result.gone) {
          // Só apaga se a linha ainda é o MESMO endereço recusado: se o
          // aparelho renovou a inscrição nesse meio-tempo, a linha já
          // aponta para o endereço novo e não pode ser apagada.
          await db
            .delete(schema.pushSubscriptions)
            .where(
              and(
                eq(schema.pushSubscriptions.id, sub.id),
                eq(schema.pushSubscriptions.endpoint, sub.endpoint),
              ),
            );
        }
      }
    }
    return { sent, failed };
  } catch (e) {
    console.error("[push] notifySalePush:", e instanceof Error ? e.message : e);
    return { sent: 0, failed: 0 };
  }
}

/**
 * Valor da notificação na moeda do pedido. totalCents é SEMPRE em
 * centavos de real (500 = R$ 5,00 internos), mesmo fora do Brasil:
 * formatar 500 como US$ mostrava US$ 5,00 num teste de US$ 1,00.
 * O valor certo é o amountUsd gravado na cobrança (o que o PayPal/
 * Stripe cobra); a comissão do afiliado escala na mesma proporção.
 */
function pushOrderMoney(
  order: { totalCents: number; paymentInfo?: string; currency?: string },
  cents: number,
): string {
  const currency = order.currency ?? "BRL";
  if (currency !== "USD" && currency !== "EUR")
    return pushMoney(cents, currency);
  let charged = 0;
  try {
    const info = JSON.parse(order.paymentInfo ?? "{}") as Record<string, unknown>;
    const parts = Array.isArray(info.parts) ? info.parts : [];
    if (parts.length > 0) {
      for (const part of parts) {
        const pInfo = asRecord(asRecord(part).info);
        charged += Number(asString(pInfo?.amountUsd)) || 0;
      }
    } else {
      charged = Number(asString(info.amountUsd)) || 0;
    }
  } catch {
    charged = 0;
  }
  if (charged > 0 && order.totalCents > 0) {
    const value = (charged * cents) / order.totalCents;
    return pushMoney(Math.round(value * 100), currency);
  }
  return pushMoney(cents, currency);
}

function pushMoney(cents: number, currency = "BRL"): string {
  const cur = ["BRL", "USD", "EUR"].includes(currency) ? currency : "BRL";
  // pt-BR nos três: R$ 129,90 / US$ 35,96 / € 33,08 — moeda clara
  // para o Flavio ler a notificação de venda internacional.
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: cur,
  });
}

/** Nome curto do método para a notificação (Pix, cartão, PayPal). */
function pushMethodName(method = ""): string {
  if (method === "pix") return "Pix";
  if (method === "boleto") return "boleto";
  if (method === "cartao" || method === "stripe") return "cartão";
  if (method === "paypal") return "PayPal";
  if (method === "paypal_card") return "PayPal Card";
  return "";
}

/**
 * Métodos do pedido para o texto da notificação. Cartão internacional
 * cobrado na página do PayPal guarda paymentMethod "cartao" e o
 * mode "paypal" no paymentInfo — para o Flavio isso é venda no
 * PayPal. No dividido, lê as partes e nomeia cada método (Pix e
 * cartão), sem chamar aprovação parcial de venda aprovada.
 * "PayPal Card" só na venda aprovada e só quando a captura indicou
 * cartão (paypalFunding "card"); no pedido gerado ainda não dá
 * para saber se dentro do PayPal será saldo ou cartão.
 */
function pushOrderMethods(
  order: {
    paymentMethod?: string;
    paymentInfo?: string;
  },
  approved = false,
): string[] {
  let info: Record<string, unknown> = {};
  try {
    info = JSON.parse(order.paymentInfo ?? "{}") as Record<string, unknown>;
  } catch {
    info = {};
  }
  if (order.paymentMethod === "dividido" || info.split === true) {
    const parts = Array.isArray(info.parts) ? info.parts : [];
    const names: string[] = [];
    for (const part of parts) {
      const p = (part ?? {}) as Record<string, unknown>;
      const partInfo = (p.info ?? {}) as Record<string, unknown>;
      const partMode =
        typeof partInfo.mode === "string" ? partInfo.mode : "";
      const partMethod =
        typeof partInfo.method === "string" && partInfo.method
          ? partInfo.method
          : typeof p.method === "string"
            ? p.method
            : "";
      // Gateways brasileiros gravam mode com o nome do gateway
      // (appmax/mercadopago/pagarme) e method com Pix/cartão. Para
      // a notificação vale o método; PayPal continua PayPal mesmo
      // quando o pedido guarda paymentMethod "cartao".
      const rawMode =
        partMode === "paypal"
          ? "paypal"
          : partMethod || partMode;
      const raw =
        approved && rawMode === "paypal" && partInfo.paypalFunding === "card"
          ? "paypal_card"
          : rawMode;
      const name = pushMethodName(raw);
      if (name && !names.includes(name)) names.push(name);
    }
    return names.length > 0 ? names : ["pagamento dividido"];
  }
  const mode = typeof info.mode === "string" ? info.mode : "";
  const infoMethod = typeof info.method === "string" ? info.method : "";
  const raw =
    mode === "paypal"
      ? "paypal"
      : infoMethod || order.paymentMethod || mode;
  const name = pushMethodName(
    approved && raw === "paypal" && info.paypalFunding === "card"
      ? "paypal_card"
      : raw,
  );
  return name ? [name] : [];
}

/** "no Pix" / "no cartão" / "no PayPal" / "em Pix e cartão". */
function pushMethodPhrase(methods: string[]): string {
  if (methods.length === 0) return "";
  if (methods.length > 1) return `em ${methods.join(" e ")}`;
  const name = methods[0] ?? "";
  return name === "pagamento dividido"
    ? "no pagamento dividido"
    : `no ${name}`;
}

/**
 * Textos definidos pelo Flavio: pedido gerado ainda não pago diz
 * "Pedido gerado" deixando claro que não foi pago. Venda aprovada
 * no Pix (2027-01-02) é igual à notificação da Appmax: título
 * "Venda por Pix realizada!" e corpo "Valor do pedido R$ …",
 * sem emoji nem texto extra. Os outros métodos aprovados mantêm
 * "Venda Aprovada no cartão/PayPal! 🎉" com o total do pedido
 * (e a moeda, fora do Brasil). Som de caixa no pedido gerado,
 * na venda aprovada e no teste.
 */
function salePushPayload(
  kind: "created" | "paid" | "test",
  order: {
    code: string;
    totalCents: number;
    paymentMethod?: string;
    paymentInfo?: string;
    currency?: string;
    productTitle?: string;
    productSlug?: string;
    quantity?: number;
  },
): PushPayload {
  if (kind === "test") {
    return {
      title: "VF Shop — teste",
      body: "Notificações ativadas neste aparelho.",
      url: "/#/admin",
      tag: `vf-shop-teste-${Date.now()}`,
      sound: "cash-register",
    };
  }
  const total = pushOrderMoney(order, order.totalCents);
  const methods = pushOrderMethods(order, kind === "paid");
  const phrase = pushMethodPhrase(methods);
  // Pix aprovado igual à Appmax (pedido do Flavio em 2027-01-02):
  // só Pix puro em reais; dividido com Pix, cartão e PayPal
  // continuam no texto anterior, sem dizer "por Pix" errado.
  const pixApproved =
    kind === "paid" &&
    methods.length === 1 &&
    methods[0] === "Pix" &&
    (order.currency ?? "BRL") === "BRL";
  return kind === "paid"
    ? pixApproved
      ? {
          title: "Venda por Pix realizada!",
          body: `Valor do pedido ${total}`,
          url: "/#/admin",
          tag: `vf-shop-pago-${order.code}`,
          sound: "cash-register",
        }
      : {
          // Título curto para o 🎉 ficar ao lado do método no celular,
          // sem quebrar para a linha de baixo.
          title: phrase
            ? `Venda Aprovada ${phrase.replace("cartão", "Cartão")}! 🎉`
            : "Venda Aprovada! 🎉",
          body: `Valor total: ${total} · Pagamento aprovado com sucesso`,
          url: "/#/admin",
          tag: `vf-shop-pago-${order.code}`,
          sound: "cash-register",
        }
    : {
        // Curto, como o Flavio pediu ao ver a notificação: método só
        // no título, corpo só total e aguardando pagamento.
        // Sem o "Novo" para o 🎉 caber ao lado do método
        // (PayPal/Pix/Cartão) sem quebrar para a linha de baixo.
        title: phrase
          ? `${phrase
              .replace(/^no /, "")
              .replace(/^em /, "")
              .replace("cartão", "Cartão")} gerado! ⏳`
          : "Pedido gerado! ⏳",
        body: `Valor total: ${total} · Aguardando pagamento`,
        url: "/#/admin",
        tag: `vf-shop-pedido-${order.code}`,
        sound: "cash-register",
      };
}

/** Push para o afiliado: só venda dele, curto, com a comissão dele. */
function affiliateSalePushPayload(
  kind: "created" | "paid" | "test",
  order: {
    code: string;
    totalCents: number;
    affiliateGainCents: number;
    paymentMethod?: string;
    paymentInfo?: string;
    currency?: string;
    productTitle?: string;
    productSlug?: string;
    quantity?: number;
  },
): PushPayload {
  if (kind === "test") {
    return {
      title: "VF Shop — teste",
      body: "Notificações das suas vendas ativadas neste aparelho.",
      url: "/#/afiliado",
      tag: `vf-shop-afiliado-teste-${Date.now()}`,
      sound: "cash-register",
    };
  }
  const phrase = pushMethodPhrase(pushOrderMethods(order, kind === "paid"));
  const commission = pushOrderMoney(order, order.affiliateGainCents);
  return kind === "paid"
    ? {
        // Afiliado vê só a comissão dele, nunca o total do pedido.
        title: phrase
          ? `Venda Aprovada ${phrase.replace("cartão", "Cartão")}! 🎉`
          : "Venda Aprovada! 🎉",
        body: `Valor total da sua comissão: ${commission} · Pagamento aprovado com sucesso`,
        url: "/#/afiliado",
        tag: `vf-shop-afiliado-pago-${order.code}`,
        sound: "cash-register",
      }
    : {
        title: phrase
          ? `${phrase
              .replace(/^no /, "")
              .replace(/^em /, "")
              .replace("cartão", "Cartão")} gerado! ⏳`
          : "Pedido gerado! ⏳",
        body: `Comissão prevista: ${commission} · Aguardando pagamento`,
        url: "/#/afiliado",
        tag: `vf-shop-afiliado-pedido-${order.code}`,
        sound: "cash-register",
      };
}

/** Avisa Admin e, se a venda é de um afiliado, só aquele afiliado.
 *  Trava de segurança: "venda aprovada" só sai com pagamento
 *  aprovado de verdade — pedido pendente, dividido com uma parte
 *  só aprovada ou confirmação manual de status sem pagamento
 *  confirmado nunca viram venda aprovada na notificação. */
// ---------------------------------------------------------------------------
// Purchase do funil/Admin registrado no SERVIDOR na aprovação do
// pagamento (2027-01-02). Antes o Purchase só nascia no navegador, na
// página do pedido pago: quem pagava o Pix no banco e não voltava para
// a loja nunca contava, e o funil mostrava Purchase = 0 com venda paga
// no Dashboard. Agora webhook, reconciliação, captura e checkout já
// aprovado registram aqui, uma única vez por pedido (índice único
// event+order_code + onConflictDoNothing). Pedido aguardando, teste,
// cancelado ou recusado nunca vira Purchase.
// ---------------------------------------------------------------------------
export async function recordPurchaseFunnelEvent(
  ctx: Ctx,
  order: OrderRow,
  s?: StoreSettings,
  at?: Date,
): Promise<boolean> {
  try {
    if (order.paymentStatus !== "aprovado") return false;
    if (HIDDEN_TEST_SLUGS.has(order.productSlug)) return false;
    const db = ctx.db<typeof schema>();
    let referrerHost = "";
    try {
      if (order.referrer) referrerHost = new URL(order.referrer).hostname.replace(/^www\./, "");
    } catch { /* origem ilegível fica vazia, nunca inventada */ }
    const hasUtm = !!(order.utmSource || order.utmMedium || order.utmCampaign || order.utmContent);
    const sourceType = order.clickId || hasUtm ? "anuncio" : "organico";
    // Valor/moeda como o cliente pagou, igual à página do pedido:
    // totalCents guarda centavos de BRL; fora do Brasil converte.
    const currency = order.currency === "EUR" ? "EUR" : order.currency === "USD" || order.market === "intl" ? "USD" : "BRL";
    const usdRate = s?.usdRate || 5;
    const valueCents = currency === "EUR"
      ? Math.round((order.totalCents / usdRate) * (s?.eurPerUsd ?? 0.92))
      : currency === "USD"
        ? Math.round(order.totalCents / usdRate)
        : order.totalCents;
    let when = at;
    if (!when) {
      try {
        const stages = JSON.parse(order.stageTimestamps || "{}") as Record<string, string>;
        const parsed = stages.confirmado ? new Date(stages.confirmado) : null;
        if (parsed && Number.isFinite(parsed.getTime())) when = parsed;
      } catch { /* sem carimbo, usa agora */ }
    }
    const inserted = await db
      .insert(schema.funnelEvents)
      .values({
        event: "Purchase",
        contentId: order.productSlug,
        contentName: order.productTitle,
        valueCents,
        currency,
        sourceType,
        utmSource: order.utmSource,
        utmMedium: order.utmMedium,
        utmCampaign: order.utmCampaign,
        utmContent: order.utmContent,
        hasClickId: order.clickId ? 1 : 0,
        referrerHost,
        landingPage: order.landingPage,
        orderCode: order.code,
        affiliateCode: order.affiliateCode,
        couponCode: order.couponCode,
        createdAt: when ?? new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: schema.funnelEvents.id });
    return inserted.length > 0;
  } catch (e) {
    // Medição nunca pode derrubar aprovação de pagamento.
    console.error("[purchase funnel]", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Backfill idempotente: venda paga antiga sem Purchase no funil
 *  (ex.: a primeira venda Pix, paga fora da página do pedido) ganha o
 *  evento com a data da confirmação, sem inventar clique/sessão/
 *  sacola/checkout que não existiram. Rodar de novo não duplica. */
export async function ensurePurchaseFunnelEvents(
  ctx: Ctx,
  orders: OrderRow[],
  s?: StoreSettings,
): Promise<number> {
  let created = 0;
  for (const order of orders) {
    if (order.paymentStatus !== "aprovado") continue;
    let at: Date | undefined;
    try {
      const stages = JSON.parse(order.stageTimestamps || "{}") as Record<string, string>;
      const parsed = stages.confirmado ? new Date(stages.confirmado) : null;
      if (parsed && Number.isFinite(parsed.getTime())) at = parsed;
    } catch { /* usa a criação do pedido */ }
    if (!at) {
      const createdAt = order.createdAt instanceof Date ? order.createdAt : new Date(order.createdAt);
      if (Number.isFinite(createdAt.getTime())) at = createdAt;
    }
    if (await recordPurchaseFunnelEvent(ctx, order, s, at)) created += 1;
  }
  return created;
}

function notifyOrderPush(
  ctx: Ctx,
  kind: "created" | "paid",
  order: z.infer<typeof orderShape>,
): void {
  if (kind === "paid" && order.paymentStatus !== "aprovado") return;
  void notifySalePush(ctx, salePushPayload(kind, order));
  if (order.affiliateCode) {
    void notifySalePush(
      ctx,
      affiliateSalePushPayload(kind, order),
      order.affiliateCode,
    );
  }
}

const affiliateAdminShape = z.object({
  id: z.number(),
  code: z.string(),
  name: z.string(),
  email: z.string(),
  whatsapp: z.string(),
  // Fontes de tráfego que a pessoa informou no cadastro (ids), o @ ou
  // link principal dela e o texto de "outra". Vazio nos cadastros antigos.
  trafficSources: z.array(z.string()),
  trafficProfile: z.string(),
  trafficOther: z.string(),
  commissionPercent: z.number(),
  clicks: z.number(),
  active: z.boolean(),
  // Pendente = cadastrou-se sozinho em #/afiliado/cadastro e ainda não
  // foi aprovado pelo Flavio no Admin. Pendente aparece como "Pendente"
  // na lista; ativo/pausado são os já aprovados.
  pending: z.boolean(),
  hasPrivateAccess: z.boolean(),
  customerAccess: z.boolean(),
  // Venda, receita e comissão contam SOMENTE pedido com pagamento
  // aprovado. Pedido gerado aguardando pagamento fica separado abaixo
  // e nunca entra como venda nem como comissão a receber.
  salesCount: z.number(),
  generatedPendingCount: z.number(),
  generatedPendingCommissionCents: z.number(),
  revenueCents: z.number(),
  commissionCents: z.number(),
  // Comissão a receber (pedidos pagos, ainda não marcados como pagos) e
  // já paga (marcada pelo dono aqui no Admin) — o afiliado vê o mesmo
  // no painel dele.
  commissionPendingCents: z.number(),
  commissionPaidCents: z.number(),
  createdAt: z.string(),
});

const specShape = z.object({ label: z.string(), value: z.string() });
/** URL de mídia aceita no Admin: link http(s) colado, caminho relativo
 * da loja (ex.: /blobs/uploads/… devolvido pelo upload do Admin) ou
 * atalho asset:… das fotos que já estão no Git. O `.url()` do zod
 * rejeitaria os caminhos /blobs/…, então a validação é esta. */
const mediaUrl = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (v) =>
      v === "" ||
      v.startsWith("asset:") ||
      v.startsWith("/") ||
      /^https?:\/\//i.test(v),
    {
      message:
        "Informe um link https://, um caminho /blobs/… ou um atalho asset:…",
    },
  );
/** Variação do produto (cor, voltagem, modelo, kit): cada opção pode
 * mudar o preço (acréscimo em centavos, 0 = mesmo preço) e ter foto
 * própria. A opção escolhida é validada no checkout. */
const variationOptionShape = z.object({
  label: z.string(),
  priceDeltaCents: z.number(),
  photo: z.string(),
});
const variationShape = z.object({
  name: z.string(),
  options: z.array(variationOptionShape),
});
type Variation = z.infer<typeof variationShape>;
const importedReviewShape = z.object({
  name: z.string(),
  rating: z.number(),
  title: z.string().default(""),
  body: z.string(),
  titleEn: z.string().default(""),
  bodyEn: z.string().default(""),
  titleEs: z.string().default(""),
  bodyEs: z.string().default(""),
  photoUrl: z.string(),
  videoUrl: z.string(),
  date: z.string(),
});
const beforeAfterShape = z.object({ before: z.string(), after: z.string() });

type SpecItem = z.infer<typeof specShape>;
type ImportedReview = z.infer<typeof importedReviewShape>;
type BeforeAfter = z.infer<typeof beforeAfterShape>;

/** Lê um JSON de lista do banco; qualquer coisa inválida vira []. */
function parseJsonList<T>(raw: string, check: (v: unknown) => v is T): T[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed.filter(check);
  } catch {
    /* JSON inválido vira lista vazia */
  }
  return [];
}

const isSpecItem = (v: unknown): v is SpecItem =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as { label?: unknown }).label === "string" &&
  typeof (v as { value?: unknown }).value === "string";

const isImportedReview = (v: unknown): v is ImportedReview =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as { name?: unknown }).name === "string" &&
  typeof (v as { body?: unknown }).body === "string";

/** Avaliações gravadas antes dos campos EN ganham title/titleEn/bodyEn
 * vazios na leitura — nunca quebra resposta nem apaga o original. */
function parseImportedReviews(raw: string): ImportedReview[] {
  return parseJsonList(raw, isImportedReview).map((r) => ({
    name: r.name ?? "",
    rating: r.rating ?? 5,
    title: r.title ?? "",
    body: r.body ?? "",
    titleEn: r.titleEn ?? "",
    // Avaliação real de order bump já traduzida (bump-reviews-i18n):
    // preenche só quando o Admin ainda não tem tradução própria.
    bodyEn: r.bodyEn || BUMP_REVIEW_TRANSLATIONS[r.body ?? ""]?.bodyEn || CATALOG_REVIEW_TRANSLATIONS[r.body ?? ""]?.bodyEn || "",
    titleEs: r.titleEs ?? "",
    bodyEs: r.bodyEs || BUMP_REVIEW_TRANSLATIONS[r.body ?? ""]?.bodyEs || CATALOG_REVIEW_TRANSLATIONS[r.body ?? ""]?.bodyEs || "",
    photoUrl: r.photoUrl ?? "",
    videoUrl: r.videoUrl ?? "",
    date: r.date ?? "",
  }));
}

const isVariation = (v: unknown): v is Variation =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as { name?: unknown }).name === "string" &&
  Array.isArray((v as { options?: unknown }).options) &&
  ((v as { options: unknown[] }).options.every(
    (o) =>
      typeof o === "object" &&
      o !== null &&
      typeof (o as { label?: unknown }).label === "string" &&
      typeof (o as { priceDeltaCents?: unknown }).priceDeltaCents === "number" &&
      typeof (o as { photo?: unknown }).photo === "string",
  ));

const isTier = (v: unknown): v is z.infer<typeof quantityTier> =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as { minQty?: unknown }).minQty === "number" &&
  typeof (v as { percent?: unknown }).percent === "number";

const isDescBlock = (v: unknown): v is z.infer<typeof descBlock> =>
  typeof v === "object" &&
  v !== null &&
  ["heading", "text", "image", "video"].includes(
    (v as { type?: unknown }).type as string,
  ) &&
  typeof (v as { content?: unknown }).content === "string";

function parseStringList(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((p): p is string => typeof p === "string");
    }
  } catch {
    /* inválido vira lista vazia */
  }
  return [];
}

function parseBeforeAfter(raw: string): BeforeAfter | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as { before?: unknown }).before === "string" &&
      typeof (parsed as { after?: unknown }).after === "string"
    ) {
      return {
        before: (parsed as { before: string }).before,
        after: (parsed as { after: string }).after,
      };
    }
  } catch {
    /* inválido = sem Antes/Depois */
  }
  return null;
}

// Conteúdo em inglês do produto importado/clonado (2026-12-14): a página
// de vendas para a gringa nasce junto na importação — título, subtítulo,
// descrição, características, variações e blocos em inglês, mais o preço
// próprio em dólar (centavos de US$; 0 = converter do R$ pela taxa do
// Admin). Tudo editável no Admin; republicar não apaga edição manual.
const englishShapeFields = {
  titleEn: z.string(),
  subtitleEn: z.string(),
  descriptionEn: z.string(),
  specsEn: z.array(specShape),
  variationsEn: z.array(variationShape),
  descriptionBlocksEn: z.array(descBlock),
  priceUsdCents: z.number(),
  compareAtUsdCents: z.number(),
};
// Conteúdo em espanhol do catálogo (2026-12-22, loja toda): o banco
// só tinha PT/EN; o ES vive na sobreposição catalog-es.ts por slug e
// fotos por idioma em catalog-photos-i18n.ts. Visitante em espanhol
// vê ES, com EN de reserva e nunca português; Brasil não usa nada.
const spanishShapeFields = {
  titleEs: z.string(),
  subtitleEs: z.string(),
  descriptionEs: z.string(),
  specsEs: z.array(specShape),
  variationsEs: z.array(variationShape),
  descriptionBlocksEs: z.array(descBlock),
  photosEn: z.array(z.string()),
  photosEs: z.array(z.string()),
};
type SpanishContent = {
  titleEs: string;
  subtitleEs: string;
  descriptionEs: string;
  specsEs: SpecItem[];
  variationsEs: Variation[];
  descriptionBlocksEs: z.infer<typeof descBlock>[];
  photosEn: string[];
  photosEs: string[];
};
const EMPTY_SPANISH: SpanishContent = {
  titleEs: "", subtitleEs: "", descriptionEs: "",
  specsEs: [], variationsEs: [], descriptionBlocksEs: [],
  photosEn: [], photosEs: [],
};
/** Nome de fornecedor nunca vai ao cliente da gringa: limpa menções
 * herdadas da importação ("on CJ", "en CJ") dos textos EN/ES. */
function cleanSupplierText(v: string): string {
  return v
    .replace(/\s+(?:on|en|na|no)\s+CJ\b/g, "")
    .replace(/\bCJ Dropshipping\b/g, "VF Shop")
    .replace(/\bAliExpress\b/g, "VF Shop")
    .replace(/\bShopee\b/g, "VF Shop");
}
function cleanBlocks<T extends { type: string; content: string }>(blocks: T[]): T[] {
  return blocks.map((b) =>
    b.type === "image" || b.type === "video" ? b : { ...b, content: cleanSupplierText(b.content) },
  );
}
/** Troca/remove imagem de bloco de descrição por idioma (leva de
 * imagens internacionais): infográfico EN vira ES, logomarca de
 * outra loja e placeholder saem da gringa. Brasil não usa. */
function replaceDescriptionImages<T extends { type: string; content: string }>(
  slug: string,
  blocks: T[],
  lang: "en" | "es",
): T[] {
  const map = DESCRIPTION_IMAGE_REPLACEMENTS[slug];
  if (!map) return blocks;
  const out: T[] = [];
  for (const b of blocks) {
    if (b.type !== "image" || !(b.content in map)) {
      out.push(b);
      continue;
    }
    const replacement = map[b.content]?.[lang];
    if (replacement === undefined) out.push(b);
    else if (replacement !== null) out.push({ ...b, content: replacement });
  }
  return out;
}
function spanishOfSlug(slug: string): SpanishContent {
  const es = CATALOG_ES[slug];
  return {
    titleEs: cleanSupplierText(es?.titleEs ?? ""),
    subtitleEs: cleanSupplierText(es?.subtitleEs ?? ""),
    descriptionEs: cleanSupplierText(es?.descriptionEs ?? ""),
    specsEs: (es?.specsEs ?? []).map((x) => ({ label: cleanSupplierText(x.label), value: cleanSupplierText(x.value) })),
    variationsEs: es?.variationsEs ?? [],
    descriptionBlocksEs: replaceDescriptionImages(slug, cleanBlocks(es?.descriptionBlocksEs ?? []), "es"),
    photosEn: CATALOG_PHOTOS_EN[slug] ?? [],
    photosEs: CATALOG_PHOTOS_ES[slug] ?? [],
  };
}
type EnglishContent = {
  titleEn: string;
  subtitleEn: string;
  descriptionEn: string;
  specsEn: SpecItem[];
  variationsEn: Variation[];
  descriptionBlocksEn: z.infer<typeof descBlock>[];
  priceUsdCents: number;
  compareAtUsdCents: number;
};
const EMPTY_ENGLISH: EnglishContent = {
  titleEn: "",
  subtitleEn: "",
  descriptionEn: "",
  specsEn: [],
  variationsEn: [],
  descriptionBlocksEn: [],
  priceUsdCents: 0,
  compareAtUsdCents: 0,
};
/** Lê os campos em inglês de uma linha do banco (importado, catálogo ou
 * importação do afiliado — as três tabelas têm as mesmas colunas). */
function englishOfRow(row: {
  titleEn?: string | null;
  subtitleEn?: string | null;
  descriptionEn?: string | null;
  specsEn?: string | null;
  variationsEn?: string | null;
  descriptionBlocksEn?: string | null;
  priceUsdCents?: number | null;
  compareAtUsdCents?: number | null;
}): EnglishContent {
  return {
    titleEn: row.titleEn ?? "",
    subtitleEn: row.subtitleEn ?? "",
    descriptionEn: row.descriptionEn ?? "",
    specsEn: parseJsonList(row.specsEn ?? "[]", isSpecItem),
    variationsEn: parseJsonList(row.variationsEn ?? "[]", isVariation),
    descriptionBlocksEn: parseJsonList(row.descriptionBlocksEn ?? "[]", isDescBlock),
    priceUsdCents: row.priceUsdCents ?? 0,
    compareAtUsdCents: row.compareAtUsdCents ?? 0,
  };
}

const importedShape = z.object({
  id: z.number(),
  supplier: z.string(),
  sourceUrl: z.string(),
  title: z.string(),
  priceCents: z.number(),
  compareAtCents: z.number(),
  description: z.string(),
  photos: z.array(z.string()),
  rating: z.string(),
  reviewsCount: z.number(),
  status: z.string(),
  note: z.string(),
  // Mercado ("br" | "intl" | "both") e idioma da página ("auto" | "en" | "es").
  market: z.string(),
  language: z.string(),
  createdAt: z.string(),
  // Importação completa: características, imagem de descrição,
  // Antes/Depois e avaliações individuais do fornecedor.
  specs: z.array(specShape),
  descriptionImage: z.string(),
  beforeAfter: beforeAfterShape.nullable(),
  importedReviews: z.array(importedReviewShape),
  // Clone de página de vendas de qualquer link (2026-12-13): subtítulo,
  // categoria, vídeo, variações e descrição em blocos da página de
  // origem — a página clonada sai no design da VF Shop.
  subtitle: z.string(),
  category: z.string(),
  videoUrl: z.string(),
  variations: z.array(variationShape),
  descriptionBlocks: z.array(descBlock),
  // Editor visual (2026-12-15): selos, desconto por quantidade e frete
  // grátis editáveis clicando já no rascunho/clone.
  badges: z.array(z.string()),
  quantityTiers: z.array(quantityTier),
  freeShipping: z.boolean(),
  ...englishShapeFields,
});

type AffiliateRow = typeof schema.affiliates.$inferSelect;
type ImportedRow = typeof schema.importedProducts.$inferSelect;

function toImported(row: ImportedRow): z.infer<typeof importedShape> {
  let photos: string[] = [];
  try {
    const parsed = JSON.parse(row.photos) as unknown;
    if (Array.isArray(parsed)) {
      photos = parsed.filter((p): p is string => typeof p === "string");
    }
  } catch {
    photos = [];
  }
  return {
    id: row.id,
    supplier: row.supplier,
    sourceUrl: row.sourceUrl,
    title: row.title,
    priceCents: row.priceCents,
    compareAtCents: row.compareAtCents,
    description: row.description,
    photos,
    rating: row.rating,
    reviewsCount: row.reviewsCount,
    status: row.status,
    note: row.note,
    market: row.market || "br",
    language: row.language || "auto",
    createdAt: row.createdAt.toISOString(),
    specs: parseJsonList(row.specs ?? "[]", isSpecItem),
    descriptionImage: row.descriptionImage ?? "",
    beforeAfter: parseBeforeAfter(row.beforeAfter ?? ""),
    importedReviews: parseImportedReviews(row.importedReviews ?? "[]"),
    subtitle: row.subtitle ?? "",
    category: row.category ?? "",
    videoUrl: row.videoUrl ?? "",
    variations: parseJsonList(row.variations ?? "[]", isVariation),
    descriptionBlocks: parseJsonList(row.descriptionBlocks ?? "[]", isDescBlock),
    badges: parseStringList(row.badges ?? "[]"),
    quantityTiers: parseJsonList(row.quantityTiers ?? "[]", isTier),
    freeShipping: row.freeShipping === 1,
    ...englishOfRow(row),
  };
}

// Produto importado PELO AFILIADO no painel dele: a mesma forma do
// importado do Admin, mais o slug da página dele e o código do afiliado
// dono. A linha JÁ É a cópia dele — o preço/título/descrição/fotos
// dela são editados por ele no painel dele, sem tabela de override.
const affiliateImportShape = importedShape.extend({
  slug: z.string(),
  affiliateCode: z.string(),
});

type AffiliateImportRow = typeof schema.affiliateImports.$inferSelect;

function toAffiliateImport(
  row: AffiliateImportRow,
): z.infer<typeof affiliateImportShape> {
  return {
    ...toImported({
      ...row,
      status: "importado",
    } as ImportedRow),
    slug: row.slug,
    affiliateCode: row.affiliateCode,
  };
}

/** Slug único da página do produto importado PELO AFILIADO: só precisa
 * ser único entre os produtos importados DELE (a página só resolve com
 * o ?ref=CÓDIGO dele). */
async function uniqueAffiliateImportSlug(
  ctx: Ctx,
  affiliateCode: string,
  title: string,
): Promise<string> {
  const db = ctx.db<typeof schema>();
  const base = slugifyTitle(title) || "produto-importado";
  let slug = base;
  for (let attempt = 0; attempt < 6; attempt++) {
    const clash = await db
      .select({ id: schema.affiliateImports.id })
      .from(schema.affiliateImports)
      .where(
        and(
          eq(schema.affiliateImports.affiliateCode, affiliateCode),
          eq(schema.affiliateImports.slug, slug),
        ),
      )
      .limit(1);
    if (!clash[0]) return slug;
    slug = `${base.slice(0, 50)}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return slug;
}

// ---------------------------------------------------------------------------
// Vitrine (loja completa) — cada produto importado tem sua própria página
// de vendas (#/produto/<slug>), sem nunca tocar no produto principal (a
// escova, que vive nas settings). A vitrine em si (#/vitrine) só abre
// para o dono (PIN do Admin) e para afiliados ativos.
// ---------------------------------------------------------------------------

/** Slug da página individual do produto principal (a escova). */
const MAIN_PRODUCT_SLUG = "escova";
// Produtinhos de teste do PayPal (centavos): fora da vitrine pública e
// da vitrine de afiliados. Só o de checkout continua acessível por link
// direto, para o teste pequeno do dono; os outros foram despublicados.
const PAYPAL_TEST_SLUG = "international-test-product-us-0-11-checkout";
// Produto oculto de teste do PayPal de US$ 1,00 (pedido do dono em
// 2026-12-31): fora da vitrine pública e da de afiliados, só por
// link direto, frete zero e total exato de US$ 1,00 no PayPal.
const PAYPAL_TEST_1USD_SLUG = "international-test-product-us-1-00-checkout";
// Produto de teste interno da Appmax (Brasil): fora da vitrine pública
// e da vitrine de afiliados, acessível só por link direto. O preço de
// R$ 5,26 fecha R$ 5,00 no Pix com o desconto de 5% da loja
// (526 × 0,95 = 499,7 → 500 centavos), com frete padrão grátis.
const APPMAX_TEST_SLUG = "produto-de-teste-interno-appmax-pix-5";
const RETIRED_TEST_SLUGS = new Set([
  "produto-de-teste-internacional-us-0-11",
  "produto-de-teste-internacional-us-0-11-8gx1",
  "international-test-product-us-0-11",
]);
const HIDDEN_TEST_SLUGS = new Set([
  PAYPAL_TEST_SLUG,
  PAYPAL_TEST_1USD_SLUG,
  APPMAX_TEST_SLUG,
  ...RETIRED_TEST_SLUGS,
]);

let appmaxTestSeeding: Promise<void> | null = null;

/**
 * Garante o produto oculto de teste da Appmax no catálogo, com os
 * campos exatos do teste: Brasil, ativo só por link direto, R$ 5,26,
 * frete grátis, sem variações, sem desconto por quantidade, sem
 * avaliações e sem comissão. Idempotente: insere se não existe e
 * corrige os campos do teste se a linha já existir divergente.
 */
async function ensureAppmaxTestProduct(ctx: Ctx): Promise<void> {
  if (appmaxTestSeeding) {
    await appmaxTestSeeding;
    return;
  }
  appmaxTestSeeding = (async () => {
    const db = ctx.db<typeof schema>();
    const s = await loadSettings(ctx);
    const pixDiscountPercent = Math.min(90, Math.max(0, s.pixDiscountPercent || 0));
    // Com o desconto Pix vigente (5% hoje), o preço fecha R$ 5,00:
    // 500 / 0,95 = 526,31 → R$ 5,26; 526 × 0,95 = 499,7 → R$ 5,00.
    const priceCents = Math.round(500 / (1 - pixDiscountPercent / 100));
    const values = {
      slug: APPMAX_TEST_SLUG,
      supplier: "",
      sourceUrl: "",
      title: "Produto de teste interno — Appmax Pix R$ 5,00",
      subtitle:
        "Teste interno da VF Shop para conferir o Pix da Appmax. Não é produto para venda ao público.",
      priceCents,
      compareAtCents: 0,
      costCents: 0,
      description:
        "Produto interno de teste da VF Shop. Use somente para conferir o pagamento Pix da Appmax: o total no Pix é R$ 5,00, com frete padrão grátis, sem cupom e sem produto extra.",
      photos: JSON.stringify(["/icons/icon-512-vf5.png"]),
      rating: "",
      reviewsCount: 0,
      active: 1,
      specs: JSON.stringify([
        { label: "Uso", value: "Teste interno" },
        { label: "Pagamento", value: "Pix via Appmax" },
        { label: "Total no Pix", value: "R$ 5,00" },
      ]),
      descriptionImage: "",
      beforeAfter: "",
      importedReviews: "[]",
      market: "br",
      language: "auto",
      sortOrder: 999999,
      badges: JSON.stringify(["Teste interno"]),
      category: "",
      variations: "[]",
      quantityTiers: JSON.stringify([{ minQty: 1, percent: 0 }]),
      freeShipping: 1,
      videoUrl: "",
      descriptionBlocks: JSON.stringify([
        { type: "heading", content: "Teste interno da Appmax" },
        {
          type: "text",
          content:
            "Este produto existe só para o teste pequeno do Pix da Appmax. Confira o nome do recebedor no aplicativo do banco antes de confirmar o pagamento.",
        },
      ]),
      commissionType: "percent",
      commissionValue: 0,
      titleEn: "",
      subtitleEn: "",
      descriptionEn: "",
      specsEn: "[]",
      variationsEn: "[]",
      descriptionBlocksEn: "[]",
      priceUsdCents: 0,
      compareAtUsdCents: 0,
    };
    const existing = await db
      .select({ id: schema.catalogProducts.id })
      .from(schema.catalogProducts)
      .where(eq(schema.catalogProducts.slug, APPMAX_TEST_SLUG))
      .limit(1);
    if (existing[0]) {
      await db
        .update(schema.catalogProducts)
        .set(values)
        .where(eq(schema.catalogProducts.id, existing[0].id));
    } else {
      await db.insert(schema.catalogProducts).values(values);
    }
  })();
  try {
    await appmaxTestSeeding;
  } catch {
    // A semeadura do teste nunca pode derrubar a loja: na próxima
    // leitura ela tenta de novo.
    appmaxTestSeeding = null;
  }
}

let paypalTest1UsdSeeding: Promise<void> | null = null;

/**
 * Garante o produto oculto de teste do PayPal de US$ 1,00 no
 * catálogo: internacional, ativo só por link direto, preço próprio
 * de US$ 1,00, frete grátis, sem variações, sem desconto por
 * quantidade, sem avaliações e sem comissão. Idempotente.
 */
async function ensurePaypalTest1UsdProduct(ctx: Ctx): Promise<void> {
  if (paypalTest1UsdSeeding) {
    await paypalTest1UsdSeeding;
    return;
  }
  paypalTest1UsdSeeding = (async () => {
    const db = ctx.db<typeof schema>();
    const s = await loadSettings(ctx);
    const values = {
      slug: PAYPAL_TEST_1USD_SLUG,
      supplier: "",
      sourceUrl: "",
      title: "Produto de teste interno — PayPal US$ 1,00",
      subtitle:
        "Teste interno da VF Shop para conferir o PayPal internacional. Não é produto para venda ao público.",
      // Preço em R$ só para o catálogo/checkout aceitarem o produto;
      // quem manda no total internacional é o US$ 1,00 abaixo.
      priceCents: Math.max(100, Math.round(100 * (s.usdRate || 5))),
      compareAtCents: 0,
      costCents: 0,
      description:
        "Produto interno de teste da VF Shop. Use somente para conferir o pagamento internacional pelo PayPal: o total é US$ 1,00, com frete grátis, sem cupom e sem produto extra.",
      photos: JSON.stringify(["/icons/icon-512-vf5.png"]),
      rating: "",
      reviewsCount: 0,
      active: 1,
      specs: JSON.stringify([
        { label: "Uso", value: "Teste interno" },
        { label: "Pagamento", value: "PayPal internacional" },
        { label: "Total", value: "US$ 1,00" },
      ]),
      descriptionImage: "",
      beforeAfter: "",
      importedReviews: "[]",
      market: "intl",
      language: "en",
      sortOrder: 999999,
      badges: JSON.stringify(["Internal test"]),
      category: "",
      variations: "[]",
      quantityTiers: JSON.stringify([{ minQty: 1, percent: 0 }]),
      freeShipping: 1,
      videoUrl: "",
      descriptionBlocks: JSON.stringify([
        { type: "heading", content: "Teste interno do PayPal" },
        {
          type: "text",
          content:
            "Este produto existe só para o teste pequeno do PayPal internacional, no total de US$ 1,00.",
        },
      ]),
      commissionType: "percent",
      commissionValue: 0,
      titleEn: "Internal test product — PayPal US$1.00",
      subtitleEn:
        "VF Shop internal test to check international PayPal payment. Not a product for public sale.",
      descriptionEn:
        "VF Shop internal test product. Use it only to check international PayPal payment: the total is US$1.00, with free shipping, no coupon and no extra product.",
      specsEn: JSON.stringify([
        { label: "Use", value: "Internal test" },
        { label: "Payment", value: "International PayPal" },
        { label: "Total", value: "US$1.00" },
      ]),
      variationsEn: "[]",
      descriptionBlocksEn: JSON.stringify([
        { type: "heading", content: "Internal PayPal test" },
        {
          type: "text",
          content:
            "This product exists only for the small international PayPal test, for a total of US$1.00.",
        },
      ]),
      priceUsdCents: 100,
      compareAtUsdCents: 0,
    };
    const existing = await db
      .select({ id: schema.catalogProducts.id })
      .from(schema.catalogProducts)
      .where(eq(schema.catalogProducts.slug, PAYPAL_TEST_1USD_SLUG))
      .limit(1);
    if (existing[0]) {
      await db
        .update(schema.catalogProducts)
        .set(values)
        .where(eq(schema.catalogProducts.id, existing[0].id));
    } else {
      await db.insert(schema.catalogProducts).values(values);
    }
  })();
  try {
    await paypalTest1UsdSeeding;
  } catch {
    paypalTest1UsdSeeding = null;
  }
}

function slugifyTitle(title: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base || "produto";
}

const catalogShape = z.object({
  id: z.number(),
  slug: z.string(),
  supplier: z.string(),
  title: z.string(),
  subtitle: z.string(),
  priceCents: z.number(),
  compareAtCents: z.number(),
  costCents: z.number(),
  description: z.string(),
  photos: z.array(z.string()),
  rating: z.string(),
  reviewsCount: z.number(),
  active: z.boolean(),
  sortOrder: z.number(),
  // Mercado ("br" | "intl" | "both") e idioma da página ("auto" | "en" | "es").
  market: z.string(),
  language: z.string(),
  createdAt: z.string(),
  // Importação completa: características, imagem de descrição,
  // Antes/Depois e avaliações individuais do fornecedor.
  specs: z.array(specShape),
  descriptionImage: z.string(),
  beforeAfter: beforeAfterShape.nullable(),
  importedReviews: z.array(importedReviewShape),
  // Edição manual completa: selos/badges, categoria, variações,
  // desconto por quantidade próprio, frete grátis, vídeo e descrição
  // em blocos; comissão do afiliado neste produto (fixa ou %).
  badges: z.array(z.string()),
  category: z.string(),
  variations: z.array(variationShape),
  quantityTiers: z.array(quantityTier),
  freeShipping: z.boolean(),
  videoUrl: z.string(),
  descriptionBlocks: z.array(descBlock),
  ...englishShapeFields,
  commissionType: z.string(),
  commissionValue: z.number(),
});

type CatalogRow = typeof schema.catalogProducts.$inferSelect;

function parsePhotosJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((p): p is string => typeof p === "string");
    }
  } catch {
    /* fotos inválidas viram lista vazia */
  }
  return [];
}

function toCatalog(row: CatalogRow): z.infer<typeof catalogShape> {
  return {
    id: row.id,
    slug: row.slug,
    supplier: row.supplier,
    title: row.title,
    subtitle: row.subtitle,
    priceCents: row.priceCents,
    compareAtCents: row.compareAtCents,
    costCents: row.costCents,
    description: row.description,
    photos: parsePhotosJson(row.photos),
    rating: row.rating,
    reviewsCount: row.reviewsCount,
    active: row.active === 1,
    sortOrder: row.sortOrder,
    market: row.market || "br",
    language: row.language || "auto",
    createdAt: row.createdAt.toISOString(),
    specs: parseJsonList(row.specs ?? "[]", isSpecItem),
    descriptionImage: row.descriptionImage ?? "",
    beforeAfter: parseBeforeAfter(row.beforeAfter ?? ""),
    importedReviews: parseImportedReviews(row.importedReviews ?? "[]"),
    badges: parseStringList(row.badges ?? "[]"),
    category: row.category ?? "",
    variations: parseJsonList(row.variations ?? "[]", isVariation),
    quantityTiers: parseJsonList(row.quantityTiers ?? "[]", isTier),
    freeShipping: row.freeShipping === 1,
    videoUrl: row.videoUrl ?? "",
    descriptionBlocks: parseJsonList(row.descriptionBlocks ?? "[]", isDescBlock),
    ...englishOfRow(row),
    commissionType:
      row.commissionType === "fixed" ? "fixed" : "percent",
    commissionValue: row.commissionValue ?? 0,
  };
}

/** Monta o produto vendável a partir da linha do catálogo (vitrine):
 * usado pela vitrine, pela página do produto e pelo checkout — sempre
 * os mesmos campos, incluindo a edição manual completa. */
function catalogRowToSellable(row: CatalogRow): SellableProduct {
  const en = englishOfRow(row);
  const fix = CATALOG_EN_FIXES[row.slug];
  const es = spanishOfSlug(row.slug);
  return {
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    basePriceCents: row.priceCents,
    compareAtCents: row.compareAtCents,
    description: row.description,
    photos: parsePhotosJson(row.photos).map((u) => CLEAN_PHOTO_URL_REPLACEMENTS[u] ?? u),
    supplier: row.supplier,
    rating: row.rating,
    reviewsCount: row.reviewsCount,
    market: row.market || "br",
    // Com conteúdo ES pronto, o idioma volta a seguir o visitante:
    // produto CJ com idioma fixo "en" não força mais inglês para a
    // Espanha. Sem ES, mantém o idioma gravado no produto.
    language: es.titleEs ? "auto" : row.language || "auto",
    specs: parseJsonList(row.specs ?? "[]", isSpecItem),
    descriptionImage: row.descriptionImage ?? "",
    beforeAfter: parseBeforeAfter(row.beforeAfter ?? ""),
    importedReviews: parseImportedReviews(row.importedReviews ?? "[]"),
    badges: parseStringList(row.badges ?? "[]"),
    category: row.category ?? "",
    variations: parseJsonList(row.variations ?? "[]", isVariation),
    quantityTiers: parseJsonList(row.quantityTiers ?? "[]", isTier),
    freeShipping: row.freeShipping === 1,
    videoUrl: row.videoUrl ?? "",
    descriptionBlocks: parseJsonList(row.descriptionBlocks ?? "[]", isDescBlock).map((b) => b.type === "image" && CLEAN_PHOTO_URL_REPLACEMENTS[b.content] ? { ...b, content: CLEAN_PHOTO_URL_REPLACEMENTS[b.content] as string } : b),
    ...en,
    // Correções EN da auditoria da loja toda: só preenchem campo
    // vazio ou variação com português; conteúdo do Admin manda.
    titleEn: cleanSupplierText(en.titleEn),
    subtitleEn: cleanSupplierText(en.subtitleEn || fix?.subtitleEn || ""),
    descriptionEn: cleanSupplierText(en.descriptionEn || fix?.descriptionEn || ""),
    specsEn: en.specsEn.map((x) => ({ label: cleanSupplierText(x.label), value: cleanSupplierText(x.value) })),
    variationsEn: fix?.variationsEn ?? en.variationsEn,
    // Fix com blocos substitui os do banco só nos produtos cuja
    // imagem de descrição tinha texto em português (auditoria);
    // nos demais, bloco do Admin/banco manda.
    descriptionBlocksEn: replaceDescriptionImages(row.slug, cleanBlocks(fix?.descriptionBlocksEn ?? en.descriptionBlocksEn), "en"),
    ...es,
    commissionType: row.commissionType === "fixed" ? "fixed" : "percent",
    commissionValue: row.commissionValue ?? 0,
  };
}

/** Produto principal (escova) como vendável, com os campos da edição
 * manual completa nos padrões (a escova não tem variações, selos nem
 * comissão por produto — usa as regras globais da loja). */
function mainProductToSellable(s: StoreSettings): SellableProduct {
  return {
    slug: MAIN_PRODUCT_SLUG,
    title: s.productTitle,
    subtitle: s.productSubtitle,
    basePriceCents: s.priceCents,
    compareAtCents: s.compareAtCents,
    description: "",
    photos: s.photos.length > 0 ? (s.photos.includes("asset:heads") && !s.photos.includes("asset:included") ? [...s.photos.slice(0, Math.max(1, s.photos.indexOf("asset:hero") + 1)), "asset:included", ...s.photos.slice(Math.max(1, s.photos.indexOf("asset:hero") + 1))] : s.photos) : ["asset:hero","asset:included","asset:heads","asset:speeds","asset:battery","asset:sizes","asset:rotation","asset:uses","asset:specs"],
    supplier: "",
    rating: "",
    reviewsCount: 0,
    market: "both",
    language: "auto",
    specs: [],
    descriptionImage: "",
    beforeAfter: s.beforeUrl.trim() || s.afterUrl.trim() ? { before: s.beforeUrl.trim(), after: s.afterUrl.trim() } : null,
    importedReviews: [],
    badges: [],
    category: "casa-e-decoracao",
    variations: [],
    quantityTiers: s.quantityTiers,
    freeShipping: true,
    videoUrl: "asset:demo-video",
    descriptionBlocks: s.descriptionBlocks,
    ...EMPTY_ENGLISH,
    ...EMPTY_SPANISH,
    titleEs: s.productTitleEs ?? "",
    subtitleEs: s.productSubtitleEs ?? "",
    descriptionBlocksEs: s.descriptionBlocksEs ?? [],
    priceUsdCents: Math.round(s.priceCents / (s.usdRate || 5)),
    compareAtUsdCents: Math.round(s.compareAtCents / (s.usdRate || 5)),
    commissionType: "percent",
    commissionValue: 0,
  };
}

/**
 * Economia de UMA venda de afiliado, sobre o preço de venda do afiliado:
 * - comissão = commissionPercent% do preço de venda (definida no Admin);
 * - taxa = feePercent% do preço de venda (configurável no Admin),
 *   descontada do ganho do afiliado;
 * - adicional = preço do afiliado − preço base da loja (o afiliado fica
 *   com o adicional inteiro, é o lucro que ele coloca em cima);
 * - ganho do afiliado = adicional + comissão − taxa;
 * - lucro do dono = preço base − comissão (o adicional é do afiliado e
 *   a taxa sai do ganho dele, então dono + afiliado + taxa = preço de
 *   venda).
 */
function affiliateEconomics(opts: {
  baseCents: number;
  saleCents: number;
  commissionPercent: number;
  feePercent: number;
  // Comissão por produto (definida no Admin ou no painel do afiliado):
  // vale mais que a % geral do afiliado. "fixed" = valor em centavos
  // por unidade; "percent" = % da venda. Sem ela, vale a % geral.
  productCommission?: { type: "percent" | "fixed"; value: number };
}) {
  const commissionCents =
    opts.productCommission && opts.productCommission.value > 0
      ? opts.productCommission.type === "fixed"
        ? opts.productCommission.value
        : Math.round((opts.saleCents * opts.productCommission.value) / 100)
      : Math.round((opts.saleCents * opts.commissionPercent) / 100);
  const feeCents = Math.round((opts.saleCents * opts.feePercent) / 100);
  const markupCents = opts.saleCents - opts.baseCents;
  const gainCents = Math.max(0, markupCents + commissionCents - feeCents);
  const ownerProfitCents = opts.saleCents - feeCents - gainCents;
  // Estimativa honesta com cupom típico de 10% (cupom próprio da
  // criadora/afiliado): comissão e taxa incidem sobre o valor já com
  // desconto, igual ao pedido. É este líquido que deve ser prometido,
  // nunca a comissão bruta sem cupom/taxa.
  const typicalCouponPercent = 10;
  const saleWithCouponCents = Math.round(
    (opts.saleCents * (100 - typicalCouponPercent)) / 100,
  );
  const commissionWithCouponCents =
    opts.productCommission && opts.productCommission.value > 0
      ? opts.productCommission.type === "fixed"
        ? opts.productCommission.value
        : Math.round((saleWithCouponCents * opts.productCommission.value) / 100)
      : Math.round((saleWithCouponCents * opts.commissionPercent) / 100);
  const feeWithCouponCents = Math.round(
    (saleWithCouponCents * opts.feePercent) / 100,
  );
  const gainWithCouponCents = Math.max(
    0,
    markupCents + commissionWithCouponCents - feeWithCouponCents,
  );
  return {
    commissionCents,
    feeCents,
    markupCents,
    gainCents,
    ownerProfitCents,
    typicalCouponPercent,
    saleWithCouponCents,
    commissionWithCouponCents,
    feeWithCouponCents,
    gainWithCouponCents,
  };
}

/**
 * Ganho do afiliado registrado num pedido: usa o valor gravado na
 * criação do pedido (affiliateGainCents) e, para pedidos antigos sem
 * ele, recalcula como commissionPercent% do total.
 */
function affiliateGainOf(
  o: { affiliateGainCents: number; totalCents: number },
  commissionPercent: number,
): number {
  return o.affiliateGainCents > 0
    ? o.affiliateGainCents
    : Math.round((o.totalCents * commissionPercent) / 100);
}

/** Comissão a receber: só de pedidos com pagamento aprovado e ainda não
 * marcados como pagos pelo dono. Pedidos com pagamento pendente/erro
 * ainda não geram comissão a receber. */
function isCommissionPending(o: {
  paymentStatus: string;
  commissionPaid: number;
}): boolean {
  return o.paymentStatus === "aprovado" && o.commissionPaid !== 1;
}

const economicsShape = z.object({
  commissionPercent: z.number(),
  feePercent: z.number(),
  commissionCents: z.number(),
  feeCents: z.number(),
  markupCents: z.number(),
  gainCents: z.number(),
  ownerProfitCents: z.number(),
  typicalCouponPercent: z.number(),
  saleWithCouponCents: z.number(),
  commissionWithCouponCents: z.number(),
  feeWithCouponCents: z.number(),
  gainWithCouponCents: z.number(),
});

/** Produto vendável da loja: a escova (settings) + produtos da vitrine. */
type SellableProduct = {
  slug: string;
  title: string;
  subtitle: string;
  basePriceCents: number;
  compareAtCents: number;
  description: string;
  photos: string[];
  supplier: string;
  rating: string;
  reviewsCount: number;
  /** Mercado do produto: "br" | "intl" | "both" (a escova é "both"). */
  market: string;
  /** Idioma da página de vendas: "auto" | "en" | "es". */
  language: string;
  /** Importação completa: características, imagem de descrição,
   * Antes/Depois e avaliações individuais do fornecedor. */
  specs: SpecItem[];
  descriptionImage: string;
  beforeAfter: BeforeAfter | null;
  importedReviews: ImportedReview[];
  /** Edição manual completa: selos, categoria, variações, desconto
   * por quantidade próprio, frete grátis, vídeo, descrição em blocos
   * e comissão deste produto. A escova usa os padrões (vazio/0). */
  badges: string[];
  category: string;
  variations: Variation[];
  quantityTiers: z.infer<typeof quantityTier>[];
  freeShipping: boolean;
  videoUrl: string;
  descriptionBlocks: z.infer<typeof descBlock>[];
  /** Conteúdo em inglês + preço em dólar (página para a gringa). */
  titleEn: string;
  subtitleEn: string;
  descriptionEn: string;
  specsEn: SpecItem[];
  variationsEn: Variation[];
  descriptionBlocksEn: z.infer<typeof descBlock>[];
  priceUsdCents: number;
  compareAtUsdCents: number;
  /** Conteúdo em espanhol + fotos por idioma (loja toda EN/ES). */
  titleEs: string;
  subtitleEs: string;
  descriptionEs: string;
  specsEs: SpecItem[];
  variationsEs: Variation[];
  descriptionBlocksEs: z.infer<typeof descBlock>[];
  photosEn: string[];
  photosEs: string[];
  commissionType: "percent" | "fixed";
  commissionValue: number;
};

async function listSellableProducts(
  ctx: Ctx,
  s: StoreSettings,
  onlyActive = true,
  /** Quando dado ("br" | "intl"), devolve só os produtos desse mercado
   * (mais os de "both", que vendem nos dois). Sem ele, devolve todos. */
  market?: "br" | "intl",
): Promise<SellableProduct[]> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.catalogProducts)
    // Ordem da vitrine definida no Admin (sortOrder); empate mantém a
    // ordem antiga (mais novos primeiro, pelo id).
    .orderBy(schema.catalogProducts.sortOrder, desc(schema.catalogProducts.id))
    .limit(500);
  const catalog: SellableProduct[] = rows
    .filter((r) => !HIDDEN_TEST_SLUGS.has(r.slug))
    .filter((r) => !onlyActive || r.active === 1)
    .filter(
      (r) =>
        !market || (r.market || "br") === market || (r.market || "br") === "both",
    )
    .map((r) => catalogRowToSellable(r));
  const main: SellableProduct = mainProductToSellable(s);
  return [main, ...catalog];
}

type AffiliateOverride = {
  customTitle: string;
  customDescription: string;
  /** Título/descrição do afiliado em inglês (página dele na gringa). */
  customTitleEn: string;
  customDescriptionEn: string;
  customPriceCents: number | null;
  /** Fotos, imagem de descrição e Antes/Depois próprios do afiliado
   * (só a cópia dele; vazio = usa os do produto do dono). */
  customPhotos: string[];
  customDescriptionImage: string;
  customBeforeAfter: BeforeAfter | null;
  /** Editor visual estilo Shopify (2026-12-15): os mesmos campos da
   * página do dono, na cópia do afiliado. Vazio/null = valor do dono. */
  customSubtitle: string;
  customSubtitleEn: string;
  customCompareAtCents: number | null;
  customPriceUsdCents: number | null;
  customCompareAtUsdCents: number | null;
  customVideoUrl: string;
  customBadges: string[];
  customCategory: string;
  customSpecs: SpecItem[];
  customSpecsEn: SpecItem[];
  customVariations: Variation[];
  customVariationsEn: Variation[];
  customDescriptionBlocks: z.infer<typeof descBlock>[];
  customDescriptionBlocksEn: z.infer<typeof descBlock>[];
  customImportedReviews: ImportedReview[];
  customQuantityTiers: z.infer<typeof quantityTier>[];
  /** "" = frete do dono; "1"/"0" = escolha dele. */
  customFreeShipping: string;
  /** Campos apagados de propósito na cópia (não voltam a herdar). */
  customCleared: string[];
  /** Ele pausou as vendas deste produto no link dele. */
  paused: boolean;
};

async function loadAffiliateOverrides(
  ctx: Ctx,
  affiliateCode: string,
): Promise<Map<string, AffiliateOverride>> {
  const map = new Map<string, AffiliateOverride>();
  if (!affiliateCode) return map;
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.affiliateProducts)
    .where(eq(schema.affiliateProducts.affiliateCode, affiliateCode));
  for (const r of rows) {
    map.set(r.productSlug, {
      customTitle: r.customTitle,
      customDescription: r.customDescription,
      customTitleEn: r.customTitleEn ?? "",
      customDescriptionEn: r.customDescriptionEn ?? "",
      customPriceCents: r.customPriceCents,
      customPhotos: parsePhotosJson(r.customPhotos ?? "[]"),
      customDescriptionImage: r.customDescriptionImage ?? "",
      customBeforeAfter: parseBeforeAfter(r.customBeforeAfter ?? ""),
      customSubtitle: r.customSubtitle ?? "",
      customSubtitleEn: r.customSubtitleEn ?? "",
      customCompareAtCents: r.customCompareAtCents ?? null,
      customPriceUsdCents: r.customPriceUsdCents ?? null,
      customCompareAtUsdCents: r.customCompareAtUsdCents ?? null,
      customVideoUrl: r.customVideoUrl ?? "",
      customBadges: parseStringList(r.customBadges ?? "[]"),
      customCategory: r.customCategory ?? "",
      customSpecs: parseJsonList(r.customSpecs ?? "[]", isSpecItem),
      customSpecsEn: parseJsonList(r.customSpecsEn ?? "[]", isSpecItem),
      customVariations: parseJsonList(r.customVariations ?? "[]", isVariation),
      customVariationsEn: parseJsonList(
        r.customVariationsEn ?? "[]",
        isVariation,
      ),
      customDescriptionBlocks: parseJsonList(
        r.customDescriptionBlocks ?? "[]",
        isDescBlock,
      ),
      customDescriptionBlocksEn: parseJsonList(
        r.customDescriptionBlocksEn ?? "[]",
        isDescBlock,
      ),
      customImportedReviews: parseJsonList(
        r.customImportedReviews ?? "[]",
        isImportedReview,
      ),
      customQuantityTiers: parseJsonList(
        r.customQuantityTiers ?? "[]",
        isTier,
      ),
      customFreeShipping: r.customFreeShipping ?? "",
      customCleared: parseStringList(r.customCleared ?? "[]"),
      paused: r.paused === 1,
    });
  }
  return map;
}

/** Aplica a personalização do afiliado (preço/título/descrição dele). */
function applyOverride(p: SellableProduct, ov?: AffiliateOverride) {
  const salePriceCents =
    ov?.customPriceCents != null && ov.customPriceCents > 0
      ? ov.customPriceCents
      : p.basePriceCents;
  // A cópia do afiliado vale para TODOS os produtos, inclusive a
  // escova: ela só é aplicada quando o link dele (?ref=) é usado, na
  // linha (código dele, slug) — a página oficial sem ref nunca muda.
  const useAffiliateMedia = ov !== undefined;
  const cleared = new Set(ov?.customCleared ?? []);
  const pickList = <T,>(field: string, custom: T[], base: T[]): T[] =>
    cleared.has(field) ? [] : custom.length > 0 ? custom : base;
  return {
    title: ov?.customTitle.trim() ? ov.customTitle.trim() : p.title,
    description: ov?.customDescription.trim()
      ? ov.customDescription.trim()
      : p.description,
    salePriceCents,
    customPriceCents: ov?.customPriceCents ?? null,
    customTitle: ov?.customTitle ?? "",
    customDescription: ov?.customDescription ?? "",
    // Página em inglês pelo link dele: título/descrição em inglês do
    // afiliado quando ele preencheu; senão, os do produto do dono.
    titleEn: ov?.customTitleEn.trim() ? ov.customTitleEn.trim() : p.titleEn,
    descriptionEn: ov?.customDescriptionEn.trim()
      ? ov.customDescriptionEn.trim()
      : p.descriptionEn,
    customTitleEn: ov?.customTitleEn ?? "",
    customDescriptionEn: ov?.customDescriptionEn ?? "",
    photos: useAffiliateMedia ? pickList("photos", ov.customPhotos, p.photos) : p.photos,
    descriptionImage:
      useAffiliateMedia && cleared.has("descriptionImage")
        ? ""
        : useAffiliateMedia && ov.customDescriptionImage
          ? ov.customDescriptionImage
          : p.descriptionImage,
    beforeAfter:
      useAffiliateMedia && cleared.has("beforeAfter")
        ? null
        : useAffiliateMedia && ov.customBeforeAfter
          ? ov.customBeforeAfter
          : p.beforeAfter,
    customPhotos: ov?.customPhotos ?? [],
    customDescriptionImage: ov?.customDescriptionImage ?? "",
    customBeforeAfter: ov?.customBeforeAfter ?? null,
    // Editor visual: campo preenchido pelo afiliado manda na cópia
    // dele; vazio mantém o do dono. Só produtos da vitrine (a escova
    // mantém a página da loja, como já era com a mídia).
    subtitle:
      useAffiliateMedia && ov.customSubtitle.trim()
        ? ov.customSubtitle.trim()
        : p.subtitle,
    subtitleEn:
      useAffiliateMedia && ov.customSubtitleEn.trim()
        ? ov.customSubtitleEn.trim()
        : p.subtitleEn,
    compareAtCents:
      useAffiliateMedia && ov.customCompareAtCents != null
        ? ov.customCompareAtCents
        : p.compareAtCents,
    priceUsdCents:
      useAffiliateMedia && ov.customPriceUsdCents != null
        ? ov.customPriceUsdCents
        : p.priceUsdCents,
    compareAtUsdCents:
      useAffiliateMedia && ov.customCompareAtUsdCents != null
        ? ov.customCompareAtUsdCents
        : p.compareAtUsdCents,
    videoUrl:
      useAffiliateMedia && cleared.has("videoUrl")
        ? ""
        : useAffiliateMedia && ov.customVideoUrl.trim()
          ? ov.customVideoUrl.trim()
          : p.videoUrl,
    badges: useAffiliateMedia ? pickList("badges", ov.customBadges, p.badges) : p.badges,
    category:
      useAffiliateMedia && ov.customCategory.trim()
        ? ov.customCategory.trim()
        : p.category,
    specs: useAffiliateMedia ? pickList("specs", ov.customSpecs, p.specs) : p.specs,
    specsEn: useAffiliateMedia ? pickList("specsEn", ov.customSpecsEn, p.specsEn) : p.specsEn,
    variations: useAffiliateMedia ? pickList("variations", ov.customVariations, p.variations) : p.variations,
    variationsEn: useAffiliateMedia ? pickList("variationsEn", ov.customVariationsEn, p.variationsEn) : p.variationsEn,
    descriptionBlocks: useAffiliateMedia ? pickList("descriptionBlocks", ov.customDescriptionBlocks, p.descriptionBlocks) : p.descriptionBlocks,
    descriptionBlocksEn: useAffiliateMedia ? pickList("descriptionBlocksEn", ov.customDescriptionBlocksEn, p.descriptionBlocksEn) : p.descriptionBlocksEn,
    titleEs: p.titleEs,
    subtitleEs: p.subtitleEs,
    descriptionEs: p.descriptionEs,
    specsEs: p.specsEs,
    variationsEs: p.variationsEs,
    descriptionBlocksEs: p.descriptionBlocksEs,
    photosEn: useAffiliateMedia && ov.customPhotos.length ? [] : p.photosEn,
    photosEs: useAffiliateMedia && ov.customPhotos.length ? [] : p.photosEs,
    importedReviews: useAffiliateMedia ? pickList("importedReviews", ov.customImportedReviews, p.importedReviews) : p.importedReviews,
    quantityTiers: useAffiliateMedia ? pickList("quantityTiers", ov.customQuantityTiers, p.quantityTiers) : p.quantityTiers,
    freeShipping:
      useAffiliateMedia && ov.customFreeShipping !== ""
        ? ov.customFreeShipping === "1"
        : p.freeShipping,
    paused: ov?.paused ?? false,
    clearedFields: ov?.customCleared ?? [],
  };
}

/** Avaliações oficiais da escova no formato editável da cópia. */
async function mainReviewsAsImported(ctx: Ctx): Promise<ImportedReview[]> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.reviews).orderBy(desc(schema.reviews.id)).limit(200);
  return rows.map((r) => ({ name: r.name, rating: r.rating, title: r.title, body: r.body, titleEn: r.titleEn, bodyEn: r.bodyEn, titleEs: r.titleEs, bodyEs: r.bodyEs, photoUrl: r.photoUrl, videoUrl: r.videoUrl, date: r.createdAt.toISOString().slice(0, 10) }));
}

/** Cópia do afiliado que vale para o cliente: produto pausado por ele
 * volta à página/preço do dono (sem comissão dele) até reativar. */
function activeOverride(
  ov?: AffiliateOverride,
): AffiliateOverride | undefined {
  return ov && !ov.paused ? ov : undefined;
}

/** Produto vendável já com a cópia visual do afiliado aplicada — o
 * checkout valida variação e desconto por quantidade contra ESTA
 * versão quando a compra vem pelo link dele. */
function sellableWithOverride(
  p: SellableProduct,
  ov?: AffiliateOverride,
): SellableProduct {
  if (!ov) return p;
  const a = applyOverride(p, ov);
  return {
    ...p,
    title: a.title,
    subtitle: a.subtitle,
    compareAtCents: a.compareAtCents,
    description: a.description,
    photos: a.photos,
    specs: a.specs,
    descriptionImage: a.descriptionImage,
    beforeAfter: a.beforeAfter,
    importedReviews: a.importedReviews,
    badges: a.badges,
    category: a.category,
    variations: a.variations,
    quantityTiers: a.quantityTiers,
    freeShipping: a.freeShipping,
    videoUrl: a.videoUrl,
    descriptionBlocks: a.descriptionBlocks,
    titleEn: a.titleEn,
    subtitleEn: a.subtitleEn,
    descriptionEn: a.descriptionEn,
    specsEn: a.specsEn,
    variationsEn: a.variationsEn,
    descriptionBlocksEn: a.descriptionBlocksEn,
    priceUsdCents: a.priceUsdCents,
    compareAtUsdCents: a.compareAtUsdCents,
  };
}

/**
 * Puts ONE imported supplier product into the vitrine catalog as its own
 * individual product (unique slug from its title). Dedupes by the
 * supplier link: publishing the same link again updates that product's
 * own catalog row. NEVER touches the store settings — the scrubber's
 * page cannot be overwritten by an import anymore.
 */
async function publishImportedToCatalog(
  ctx: Ctx,
  p: z.infer<typeof importedShape>,
): Promise<string> {
  const db = ctx.db<typeof schema>();
  // Higieniza o que já foi importado antes dos filtros atuais: fora
  // miniaturas com tamanho no caminho (20x20 etc.) e fora slogans
  // genéricos do site vendidos como "descrição".
  const cleanPhotos = p.photos.filter((u) => {
    const m = u.match(/\/(\d{1,3})x(\d{1,3})\.(?:jpe?g|png|webp)/i);
    return !(m && Number(m[1]) < 100 && Number(m[2]) < 100);
  });
  const cleanDescription = /smarter shopping|better living/i.test(p.description)
    ? ""
    : p.description;
  const values = {
    supplier: p.supplier,
    sourceUrl: p.sourceUrl,
    title: p.title.slice(0, 200) || "Produto importado",
    priceCents: p.priceCents,
    compareAtCents: p.compareAtCents,
    description: cleanDescription.slice(0, 20000),
    photos: JSON.stringify(cleanPhotos.slice(0, 40)),
    rating: p.rating,
    reviewsCount: p.reviewsCount,
    // O mercado e o idioma escolhidos na importação viajam junto com o
    // produto para a vitrine: é o que decide em qual vitrine ele aparece
    // e em que idioma sai a página de vendas dele.
    market: p.market || "br",
    language: p.language || "auto",
    active: 1,
    // Importação completa: características, imagem de descrição e
    // avaliações do fornecedor viajam junto com o produto.
    specs: JSON.stringify(p.specs.slice(0, 50)),
    descriptionImage: p.descriptionImage,
    beforeAfter: p.beforeAfter ? JSON.stringify(p.beforeAfter) : "",
    importedReviews: JSON.stringify(p.importedReviews.slice(0, 50)),
    // Clone da página de vendas: subtítulo, categoria, vídeo, variações
    // e descrição em blocos clonados — renderizados no design da VF Shop.
    subtitle: p.subtitle.slice(0, 220),
    category: p.category.slice(0, 80),
    videoUrl: p.videoUrl,
    variations: JSON.stringify(p.variations.slice(0, 10)),
    descriptionBlocks: JSON.stringify(p.descriptionBlocks.slice(0, 60)),
    badges: JSON.stringify(p.badges.slice(0, 10)),
    quantityTiers: JSON.stringify(p.quantityTiers.slice(0, 10)),
    freeShipping: p.freeShipping ? 1 : 0,
    // Página em inglês + preço em dólar viajam junto para a vitrine.
    titleEn: p.titleEn.slice(0, 200),
    subtitleEn: p.subtitleEn.slice(0, 220),
    descriptionEn: p.descriptionEn.slice(0, 20000),
    specsEn: JSON.stringify(p.specsEn.slice(0, 50)),
    variationsEn: JSON.stringify(p.variationsEn.slice(0, 10)),
    descriptionBlocksEn: JSON.stringify(p.descriptionBlocksEn.slice(0, 60)),
    priceUsdCents: p.priceUsdCents,
    compareAtUsdCents: p.compareAtUsdCents,
  };
  // Dedupe só por link real do fornecedor: produto manual tem
  // sourceUrl "manual" e cada um é um produto próprio.
  if (p.sourceUrl && /^https?:\/\//i.test(p.sourceUrl)) {
    const existing = await db
      .select()
      .from(schema.catalogProducts)
      .where(eq(schema.catalogProducts.sourceUrl, p.sourceUrl))
      .limit(1);
    const found = existing[0];
    if (found) {
      // Republicar atualiza os dados DO FORNECEDOR, mas NUNCA apaga o que
      // o dono já editou à mão na vitrine: preço, título, descrição e
      // fotos editados por ele ficam como estão — só são preenchidos
      // quando ainda estão vazios/sem preço. Características, avaliações,
      // nota, imagem de descrição e Antes/Depois só são sobrescritos
      // quando a importação trouxe valores novos; vazio na importação
      // preserva o que está lá.
      const keepSpecs = p.specs.length === 0;
      const keepReviews = p.importedReviews.length === 0;
      const keepDescImage = !p.descriptionImage;
      const keepBeforeAfter = !p.beforeAfter;
      const foundVariations = parseJsonList(found.variations ?? "[]", isVariation);
      const foundDescBlocks = parseJsonList(
        found.descriptionBlocks ?? "[]",
        isDescBlock,
      );
      const foundPhotos = parsePhotosJson(found.photos);
      await db
        .update(schema.catalogProducts)
        .set({
          supplier: values.supplier,
          rating: values.rating,
          reviewsCount: values.reviewsCount,
          ...(found.priceCents > 0 ? {} : { priceCents: values.priceCents }),
          ...(found.description.trim() ? {} : { description: values.description }),
          ...(foundPhotos.length > 0 ? {} : { photos: values.photos }),
          ...(keepSpecs ? {} : { specs: values.specs }),
          ...(keepReviews ? {} : { importedReviews: values.importedReviews }),
          ...(keepDescImage ? {} : { descriptionImage: values.descriptionImage }),
          ...(keepBeforeAfter ? {} : { beforeAfter: values.beforeAfter }),
          ...(found.subtitle.trim() ? {} : { subtitle: values.subtitle }),
          ...(found.category.trim() ? {} : { category: values.category }),
          ...(found.videoUrl.trim() ? {} : { videoUrl: values.videoUrl }),
          ...(foundVariations.length > 0
            ? {}
            : { variations: values.variations }),
          ...(foundDescBlocks.length > 0
            ? {}
            : { descriptionBlocks: values.descriptionBlocks }),
          ...(parseStringList(found.badges ?? "[]").length > 0
            ? {}
            : { badges: values.badges }),
          ...(parseJsonList(found.quantityTiers ?? "[]", isTier).length > 0
            ? {}
            : { quantityTiers: values.quantityTiers }),
          // Inglês editado à mão pelo dono nunca é apagado ao
          // republicar: só preenche o que ainda está vazio/sem preço.
          ...(found.titleEn.trim() ? {} : { titleEn: values.titleEn }),
          ...(found.subtitleEn.trim()
            ? {}
            : { subtitleEn: values.subtitleEn }),
          ...(found.descriptionEn.trim()
            ? {}
            : { descriptionEn: values.descriptionEn }),
          ...(parseJsonList(found.specsEn ?? "[]", isSpecItem).length > 0
            ? {}
            : { specsEn: values.specsEn }),
          ...(parseJsonList(found.variationsEn ?? "[]", isVariation).length > 0
            ? {}
            : { variationsEn: values.variationsEn }),
          ...(parseJsonList(found.descriptionBlocksEn ?? "[]", isDescBlock)
            .length > 0
            ? {}
            : { descriptionBlocksEn: values.descriptionBlocksEn }),
          ...(found.priceUsdCents > 0
            ? {}
            : { priceUsdCents: values.priceUsdCents }),
          ...(found.compareAtUsdCents > 0
            ? {}
            : { compareAtUsdCents: values.compareAtUsdCents }),
        })
        .where(eq(schema.catalogProducts.id, found.id));
      return found.slug;
    }
  }
  let slug = slugifyTitle(values.title);
  for (let attempt = 0; attempt < 6; attempt++) {
    const clash = await db
      .select({ id: schema.catalogProducts.id })
      .from(schema.catalogProducts)
      .where(eq(schema.catalogProducts.slug, slug))
      .limit(1);
    if (!clash[0]) break;
    slug = `${slugifyTitle(values.title).slice(0, 50)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
  }
  if (slug === MAIN_PRODUCT_SLUG) slug = `${slug}-produto`;
  // Produto novo entra no FIM da vitrine (maior sortOrder que existe);
  // o dono muda a ordem no Admin com subir/descer.
  const all = await db
    .select({ sortOrder: schema.catalogProducts.sortOrder })
    .from(schema.catalogProducts);
  const maxOrder = all.reduce((m, r) => Math.max(m, r.sortOrder), 0);
  await db
    .insert(schema.catalogProducts)
    .values({ ...values, slug, sortOrder: maxOrder + 10 });
  return slug;
}

/** Day bucket (YYYY-MM-DD) in the store's timezone, for the earnings filter. */
function dayKeySP(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function makeAffiliateCode(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 10);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${slug || "PARCEIRO"}${rand}`;
}

// ---------------------------------------------------------------------------
// Supplier product import — fetch the supplier product page and extract
// title, photos, price, description and rating from its public HTML
// (Open Graph / JSON-LD / meta tags). Works for any pasted product link
// (AliExpress, CJ Dropshipping, Dropi or another store page). Pages that
// block bots or render everything in JavaScript return whatever metadata
// they expose; the admin sees exactly what was captured in the note.
// ---------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  aacute: "á", agrave: "à", acirc: "â", atilde: "ã", auml: "ä",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë",
  iacute: "í", igrave: "ì", icirc: "î", iuml: "ï",
  oacute: "ó", ograve: "ò", ocirc: "ô", otilde: "õ", ouml: "ö",
  uacute: "ú", ugrave: "ù", ucirc: "û", uuml: "ü",
  ccedil: "ç", ntilde: "ñ",
  Aacute: "Á", Agrave: "À", Acirc: "Â", Atilde: "Ã",
  Eacute: "É", Ecirc: "Ê", Iacute: "Í",
  Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Uacute: "Ú", Ccedil: "Ç",
};

function decodeEntities(t: string): string {
  return t
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    })
    .replace(/&([A-Za-z]+);/g, (whole, name: string) => {
      if (name === "amp") return "&";
      if (name === "quot") return '"';
      if (name === "apos") return "'";
      if (name === "lt") return "<";
      if (name === "gt") return ">";
      if (name === "nbsp") return " ";
      return NAMED_ENTITIES[name] ?? whole;
    })
    .replace(/[\uE000-\uF8FF]/g, " ")
    .trim();
}

function extractMeta(html: string, key: string): string {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
      "i",
    ),
  ];
  for (const p of patterns) {
    const m = html.match(p);
    if (m?.[1]) return decodeEntities(m[1]);
  }
  return "";
}

function parseMoneyToCents(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return 0;
  let normalized = cleaned;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    // 1.234,56 (BR) or 1,234.56 (US): the last separator is the decimal one.
    normalized =
      cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (cleaned.includes(",")) {
    normalized = cleaned.replace(",", ".");
  }
  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100);
}

function detectSupplier(url: string): string {
  const u = url.toLowerCase();
  if (u.includes("aliexpress.")) return "aliexpress";
  if (u.includes("cjdropshipping") || u.includes("cj.com") || u.includes("cjdropship")) return "cj";
  if (u.includes("dropi.")) return "dropi";
  if (u.includes("shopee.")) return "shopee";
  return "link";
}

function jsonLdText(v: unknown): string {
  if (typeof v === "string") return decodeEntities(v);
  if (typeof v === "number") return String(v);
  return "";
}

/** Características ("atributo: valor") vindas de tabelas <table>/<dl> da página. */
function extractSpecTables(html: string): SpecItem[] {
  const specs: SpecItem[] = [];
  const seen = new Set<string>();
  const push = (label: string, value: string) => {
    const l = decodeEntities(label.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const v = decodeEntities(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (!l || !v || l.length > 80 || v.length > 200) return;
    // Rodapé do AliExpress usa <dl> para links do site — não é
    // característica do produto.
    if (
      /^(aliexpress multi-language sites|browse by category|alibaba group)$/i.test(
        l,
      )
    )
      return;
    const key = `${l.toLowerCase()}|${v.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (specs.length < 50) specs.push({ label: l, value: v });
  };
  // Linhas de tabela: <th>rótulo</th><td>valor</td> ou <td>rótulo</td><td>valor</td>.
  const rowRe =
    /<tr[^>]*>\s*(?:<th[^>]*>([\s\S]*?)<\/th>|<td[^>]*>([\s\S]*?)<\/td>)\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(html)) !== null) {
    push(m[1] ?? m[2] ?? "", m[3] ?? "");
  }
  // Listas de definição: <dt>rótulo</dt><dd>valor</dd>.
  const dlRe = /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi;
  while ((m = dlRe.exec(html)) !== null) {
    push(m[1] ?? "", m[2] ?? "");
  }
  return specs;
}

// ---------------------------------------------------------------------------
// Clone de página de vendas de QUALQUER link (2026-12-13): o importador lê
// tudo o que a página expõe ao servidor — JSON-LD (Product/ProductGroup/
// VideoObject/Review/Breadcrumb), microdata (itemprop), OpenGraph/Twitter
// cards, meta tags de preço, JSON embutido (ex.: variants de lojas Shopify)
// e o HTML visível (galeria, seção de descrição, tabelas/listas de
// especificação, selects/radios de variação). Só os DADOS do produto
// entram: a página clonada é renderizada 100% no design da VF Shop
// (cores, logo e layout da loja) — nada do visual/logo/textos
// institucionais da loja de origem é copiado. Nada é inventado: o que o
// site não expõe (ou bloqueia) fica vazio e a nota diz o que completar.
// ---------------------------------------------------------------------------

type DescBlock = z.infer<typeof descBlock>;

function cleanText(t: string): string {
  return decodeEntities(t).replace(/\s+/g, " ").trim();
}

/**
 * Avaliações em JSON embutido na página (2026-12-15): muitas lojas
 * (Next/Nuxt, Shopify com app de avaliações tipo Judge.me/Loox/Yotpo/
 * Stamped/Okendo, VTEX, WooCommerce) não põem a avaliação no HTML
 * visível nem no JSON-LD — ela vem num <script> JSON que a própria
 * página usa para montar a seção. Aqui esse JSON é lido do servidor,
 * sem login e sem inventar nada: só entra objeto com texto de
 * avaliação + (nota ou autor), e o filtro de citar a loja de origem
 * continua valendo depois, no pushReview.
 */
function extractEmbeddedJsonReviews(
  html: string,
  abs: (u: string) => string,
): ImportedReview[] {
  const out: ImportedReview[] = [];
  const scriptRe = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let sm: RegExpExecArray | null;
  let scripts = 0;
  const str = (v: unknown): string =>
    typeof v === "string" ? cleanText(v.replace(/<[^>]+>/g, " ")) : "";
  const pick = (o: Record<string, unknown>, keys: string[]): string => {
    for (const k of keys) {
      const v = o[k];
      const t = str(v);
      if (t) return t;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const inner = v as Record<string, unknown>;
        const n = str(inner["name"]) || str(inner["displayName"]) || str(inner["username"]);
        if (n) return n;
      }
    }
    return "";
  };
  const pickNum = (o: Record<string, unknown>, keys: string[]): number => {
    for (const k of keys) {
      const v = o[k];
      const n =
        typeof v === "number" ? v : typeof v === "string" ? Number.parseFloat(v.replace(",", ".")) : NaN;
      if (Number.isFinite(n) && n > 0 && n <= 5) return n;
    }
    return 0;
  };
  const pickMedia = (o: Record<string, unknown>): { photo: string; video: string } => {
    let photo = "";
    let video = "";
    const visit = (v: unknown, depth: number) => {
      if (depth > 3 || (photo && video)) return;
      if (typeof v === "string") {
        const u = v.trim();
        if (/^https?:\/\//i.test(u) || u.startsWith("//")) {
          if (/\.(mp4|webm|mov)(\?|#|$)/i.test(u) && !video) video = abs(u.startsWith("//") ? `https:${u}` : u);
          else if (/\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(u) && !photo) photo = abs(u.startsWith("//") ? `https:${u}` : u);
        }
        return;
      }
      if (Array.isArray(v)) { for (const x of v.slice(0, 6)) visit(x, depth + 1); return; }
      if (v && typeof v === "object") {
        const r = v as Record<string, unknown>;
        for (const k of ["url", "src", "original", "thumb", "thumbnail", "contentUrl"]) visit(r[k], depth + 1);
      }
    };
    for (const k of ["image", "images", "photo", "photos", "picture", "pictures", "media", "video", "videos", "attachments"])
      visit(o[k], 0);
    return { photo, video };
  };
  let nodes = 0;
  const walk = (v: unknown, depth: number) => {
    if (out.length >= 50 || depth > 9 || nodes > 30000) return;
    nodes++;
    if (Array.isArray(v)) {
      for (const x of v.slice(0, 200)) walk(x, depth + 1);
      return;
    }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const body = pick(o, ["reviewBody", "review_text", "reviewText", "body", "comment", "content", "text", "message", "feedback"]);
    const rating = pickNum(o, ["ratingValue", "rating", "stars", "score", "review_rating", "reviewRating", "rate"]);
    const author = pick(o, ["author", "reviewer", "reviewer_name", "reviewerName", "customer_name", "customerName", "user_name", "username", "name"]);
    const date = pick(o, ["datePublished", "created_at", "createdAt", "review_date", "date", "published_at"]);
    const looksLikeReview =
      body.length >= 15 &&
      body.length <= 1000 &&
      (rating > 0 || (author.length >= 2 && author.length <= 60)) &&
      !/(write a review|based on \d+ reviews|rating snapshot|would recommend this product\?|ordenar por|filtrar avalia)/i.test(body);
    if (looksLikeReview) {
      const { photo, video } = pickMedia(o);
      out.push({
        name: author && author.length <= 60 ? author : "Cliente do fornecedor",
        rating,
        title: "",
      body: body.slice(0, 1000),
      titleEn: "",
      bodyEn: "",
      titleEs: "",
      bodyEs: "",
        photoUrl: photo,
        videoUrl: video,
        date: date.slice(0, 30),
      });
      return; // não desce num objeto já aproveitado
    }
    for (const val of Object.values(o)) walk(val, depth + 1);
  };
  while ((sm = scriptRe.exec(html)) !== null && scripts < 60 && out.length < 50) {
    const raw = (sm[1] ?? "").trim();
    if (raw.length < 40 || raw.length > 1_500_000) continue;
    if (!/review|avaliac|rating|depoimento/i.test(raw)) continue;
    scripts++;
    const candidates: string[] = [];
    if (raw.startsWith("{") || raw.startsWith("[")) candidates.push(raw);
    const assign = raw.match(/=\s*([\{\[][\s\S]*[\}\]]);?\s*$/);
    if (assign?.[1]) candidates.push(assign[1]);
    const first = raw.indexOf("{");
    const last = raw.lastIndexOf("}");
    if (first >= 0 && last > first) candidates.push(raw.slice(first, last + 1));
    for (const c of candidates) {
      try {
        walk(JSON.parse(c), 0);
        break;
      } catch {
        // script não é JSON puro — tenta o próximo candidato
      }
    }
  }
  return out;
}

/** HTML visível → texto com quebras de parágrafo/item preservadas. */
function htmlFragmentToText(fragment: string): string {
  const withBreaks = fragment
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h[1-6]|div|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ");
  return decodeEntities(withBreaks.replace(/<[^>]+>/g, " "))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0)
    .join("\n")
    .trim();
}

/** Todas as meta tags da página: chave (property/name/itemprop) → valores. */
function extractAllMeta(html: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const re = /<meta[^>]+>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const tag = m[0];
    const key =
      tag.match(/(?:property|name|itemprop)=["']([^"']+)["']/i)?.[1] ?? "";
    const content = tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "";
    if (!key || !content) continue;
    const k = key.toLowerCase();
    const list = map.get(k) ?? [];
    list.push(decodeEntities(content));
    map.set(k, list);
  }
  return map;
}

function firstMeta(map: Map<string, string[]>, keys: string[]): string {
  for (const k of keys) {
    const v = map.get(k)?.[0];
    if (v && v.trim()) return v.trim();
  }
  return "";
}

/** Valor de microdata: <... itemprop="x" content="v"> ou texto do elemento. */
function microdataValue(html: string, prop: string): string {
  const withContent = html.match(
    new RegExp(
      `itemprop=["']${prop}["'][^>]*content=["']([^"']+)["']`,
      "i",
    ),
  );
  if (withContent?.[1]) return decodeEntities(withContent[1]);
  const withContent2 = html.match(
    new RegExp(
      `content=["']([^"']+)["'][^>]*itemprop=["']${prop}["']`,
      "i",
    ),
  );
  if (withContent2?.[1]) return decodeEntities(withContent2[1]);
  const text = html.match(
    new RegExp(`itemprop=["']${prop}["'][^>]*>([^<]{1,300})<`, "i"),
  );
  if (text?.[1]) return cleanText(text[1]);
  return "";
}

type JsonLdBundle = {
  products: Record<string, unknown>[];
  videos: Record<string, unknown>[];
  breadcrumbs: string[];
  reviews: Record<string, unknown>[];
  organizations: string[];
  faqs: { q: string; a: string }[];
};

/** Todos os blocos JSON-LD úteis: Product/ProductGroup, VideoObject,
 * BreadcrumbList (categoria) e Review soltos. */
function extractJsonLdBundle(html: string): JsonLdBundle {
  const bundle: JsonLdBundle = {
    products: [],
    videos: [],
    breadcrumbs: [],
    reviews: [],
    organizations: [],
    faqs: [],
  };
  const re =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  const typeOf = (o: Record<string, unknown>): string[] => {
    const t = o["@type"];
    if (typeof t === "string") return [t];
    if (Array.isArray(t))
      return t.filter((x): x is string => typeof x === "string");
    return [];
  };
  while ((m = re.exec(html)) !== null) {
    const raw = (m[1] ?? "").trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const walk = (v: unknown, depth: number): void => {
        if (depth > 6) return;
        if (Array.isArray(v)) {
          for (const item of v) walk(item, depth + 1);
          return;
        }
        if (typeof v !== "object" || v === null) return;
        const o = v as Record<string, unknown>;
        const types = typeOf(o);
        if (types.includes("Product") || types.includes("ProductGroup")) {
          bundle.products.push(o);
        }
        if (types.includes("VideoObject")) bundle.videos.push(o);
        if (types.includes("Review")) bundle.reviews.push(o);
        if (types.includes("Question")) {
          const ans = o["acceptedAnswer"];
          const aText =
            typeof ans === "string"
              ? ans
              : jsonLdText(
                  (ans as Record<string, unknown> | undefined)?.["text"],
                );
          const qText = jsonLdText(o["name"]);
          if (qText && aText) bundle.faqs.push({ q: qText, a: aText });
        }
        if (
          types.some((t) =>
            ["Organization", "Store", "OnlineStore", "WebSite"].includes(t),
          )
        ) {
          const orgName = jsonLdText(o["name"]);
          if (orgName) bundle.organizations.push(orgName);
        }
        if (types.includes("BreadcrumbList")) {
          const items = o["itemListElement"];
          const list = Array.isArray(items) ? items : items ? [items] : [];
          for (const it of list) {
            if (typeof it !== "object" || it === null) continue;
            const rec = it as Record<string, unknown>;
            const item = rec["item"];
            const name =
              jsonLdText(rec["name"]) ||
              (typeof item === "object" && item !== null
                ? jsonLdText((item as Record<string, unknown>)["name"])
                : "");
            if (name) bundle.breadcrumbs.push(name);
          }
        }
        for (const key of ["@graph", "mainEntity", "hasVariant", "video", "publisher", "seller", "acceptedAnswer"]) {
          if (o[key] !== undefined && key !== "hasVariant") {
            walk(o[key], depth + 1);
          }
        }
        // hasVariant é lido na montagem das variações, não como produto
        // principal — por isso não entra na lista de produtos.
        const video = o["video"];
        if (video !== undefined) walk(video, depth + 1);
      };
      walk(parsed, 0);
    } catch {
      /* JSON-LD inválido: ignora o bloco */
    }
  }
  return bundle;
}

/** Dinheiro vindo de JSON-LD/meta: número = unidade da moeda (129.9),
 * string pode vir "129.90", "1.234,56" ou "R$ 129,90". */
function moneyUnknownToCents(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) {
    return Math.round(v * 100);
  }
  if (typeof v === "string" && v.trim()) return parseMoneyToCents(v);
  return 0;
}

const JUNK_IMAGE_RE =
  /(sprite|icon|logo|placeholder|blank\.|1x1|spacer|payment|visa|mastercard|amex|boleto|pix[-_]|trust|badge|selo|avatar|flag|country|favicon|loading|spinner|watermark)/i;

function isJunkImageUrl(abs: string): boolean {
  if (JUNK_IMAGE_RE.test(abs)) return true;
  // Miniatura com tamanho no caminho (ex.: /20x20.png) não é foto do produto.
  const sizeSeg = abs.match(/\/(\d{1,3})x(\d{1,3})(?:\.|_|-|$)/i);
  if (sizeSeg && Number(sizeSeg[1]) < 200 && Number(sizeSeg[2]) < 200)
    return true;
  // Miniatura pelo parâmetro de largura (?w=80, ?width=100).
  const wParam = abs.match(/[?&](?:w|width)=(\d{1,4})\b/i);
  if (wParam && Number(wParam[1]) < 200) return true;
  return false;
}

/** Melhor URL de um srcset (a de maior largura declarada). */
function bestFromSrcset(srcset: string): string {
  let best = "";
  let bestW = -1;
  for (const part of srcset.split(",")) {
    const seg = part.trim().split(/\s+/);
    const url = seg[0] ?? "";
    if (!url) continue;
    const w = Number.parseInt((seg[1] ?? "").replace(/\D/g, ""), 10);
    const width = Number.isFinite(w) ? w : 0;
    if (width >= bestW) {
      bestW = width;
      best = url;
    }
  }
  return best;
}

/** Seção de descrição visível da página (id/class com description/
 * descricao/detalhes): texto + imagens da descrição. */
function extractDescriptionSection(html: string): {
  text: string;
  images: string[];
  html: string;
} {
  const markerRe =
    /<(?:div|section|article)[^>]+(?:id|class)=["'][^"']*(?:product[-_ ]?description|description|descricao|descrição|detalhes[-_ ]?do[-_ ]?produto|product[-_ ]?details)[^"']*["'][^>]*>/i;
  const m = html.match(markerRe);
  if (!m || m.index === undefined) return { text: "", images: [], html: "" };
  // Captura um trecho generoso a partir da seção e corta nos marcadores
  // típicos de fim (avaliações, relacionados, rodapé).
  let slice = html.slice(m.index, m.index + 250_000);
  const endMarkers = [
    /<(?:div|section|footer|li|article)[^>]+(?:id|class)=["'][^"']*(?:review|avaliac|comentario|depoimento|related|relacionados|footer|rodape)[^"']*["']/i,
    /<\/main>/i,
    /<footer[\s>]/i,
  ];
  let cut = slice.length;
  for (const em of endMarkers) {
    const em2 = slice.slice(200).search(em);
    if (em2 >= 0) cut = Math.min(cut, em2 + 200);
  }
  slice = slice.slice(0, cut);
  const images: string[] = [];
  const imgRe =
    /<img[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["']/gi;
  let im: RegExpExecArray | null;
  while ((im = imgRe.exec(slice)) !== null) {
    if (im[1]) images.push(im[1]);
  }
  return { text: htmlFragmentToText(slice), images, html: slice };
}


/** Extrai um array JSON balanceado ([...]) a partir do índice do "[". */
function extractBalancedJsonArray(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

type RawVariationOption = {
  label: string;
  priceCents: number;
  photo: string;
};
type RawVariationGroup = { name: string; options: RawVariationOption[] };

/** Variações do JSON embutido estilo Shopify: "options":[{name,values}]
 * + "variants":[{title,option1..3,price(cents),compare_at_price,
 * featured_image}] — comum em lojas Shopify e clones. */
function extractEmbeddedVariants(html: string): {
  groups: RawVariationGroup[];
  minPriceCents: number;
  compareAtCents: number;
} {
  const empty = { groups: [] as RawVariationGroup[], minPriceCents: 0, compareAtCents: 0 };
  const vIdx = html.search(/"variants"\s*:\s*\[/);
  if (vIdx < 0) return empty;
  const arrStart = html.indexOf("[", vIdx);
  const arrJson = extractBalancedJsonArray(html, arrStart);
  if (!arrJson) return empty;
  let variants: unknown;
  try {
    variants = JSON.parse(arrJson);
  } catch {
    return empty;
  }
  if (!Array.isArray(variants) || variants.length === 0) return empty;
  const rows = variants.filter(
    (v): v is Record<string, unknown> =>
      typeof v === "object" && v !== null,
  );
  // Só é variação de verdade se tiver título/opções e preço em centavos
  // (inteiro) — senão é outro JSON qualquer da página.
  const looksLike = rows.some(
    (r) =>
      (typeof r["title"] === "string" || typeof r["option1"] === "string") &&
      typeof r["price"] === "number",
  );
  if (!looksLike) return empty;
  // Nomes dos grupos: "options" do mesmo JSON do produto, quando existe.
  let optionNames: string[] = [];
  const oIdx = html.search(/"options"\s*:\s*\[/);
  if (oIdx >= 0 && Math.abs(oIdx - vIdx) < 200_000) {
    const oStart = html.indexOf("[", oIdx);
    const oJson = extractBalancedJsonArray(html, oStart);
    if (oJson) {
      try {
        const opts = JSON.parse(oJson) as unknown;
        if (Array.isArray(opts)) {
          optionNames = opts
            .map((o) =>
              typeof o === "string"
                ? o
                : jsonLdText((o as Record<string, unknown>)?.["name"]),
            )
            .filter(Boolean);
        }
      } catch {
        /* sem nomes de grupo */
      }
    }
  }
  const groupCount = Math.max(
    1,
    ...rows.map(
      (r) =>
        [r["option1"], r["option2"], r["option3"]].filter(
          (x) => typeof x === "string" && x.trim(),
        ).length,
    ),
  );
  const groups: RawVariationGroup[] = [];
  let minPrice = 0;
  let compareAt = 0;
  for (let gi = 0; gi < groupCount; gi++) {
    const byLabel = new Map<string, RawVariationOption>();
    for (const r of rows) {
      const labelRaw =
        groupCount === 1
          ? jsonLdText(r["option1"]) || jsonLdText(r["title"])
          : jsonLdText(r[`option${gi + 1}`]);
      const label = labelRaw.trim();
      if (!label || /^default title$/i.test(label)) continue;
      const price =
        typeof r["price"] === "number" ? Math.round(r["price"]) : 0;
      const cmp =
        typeof r["compare_at_price"] === "number"
          ? Math.round(r["compare_at_price"])
          : 0;
      if (price > 0 && (minPrice === 0 || price < minPrice)) minPrice = price;
      if (cmp > compareAt) compareAt = cmp;
      const feat = r["featured_image"];
      const photo =
        typeof feat === "object" && feat !== null
          ? jsonLdText((feat as Record<string, unknown>)["src"])
          : jsonLdText(r["image"]);
      const existing = byLabel.get(label.toLowerCase());
      if (!existing) {
        byLabel.set(label.toLowerCase(), {
          label,
          priceCents: price,
          photo,
        });
      } else if (!existing.photo && photo) {
        existing.photo = photo;
      }
    }
    const options = [...byLabel.values()];
    if (options.length >= 2) {
      groups.push({
        name: optionNames[gi] || (groupCount === 1 ? "Opções" : `Opção ${gi + 1}`),
        options,
      });
    }
  }
  return { groups, minPriceCents: minPrice, compareAtCents: compareAt };
}

/** Variações visíveis no HTML: <select> e grupos de radio com preço
 * (data-price) quando a página expõe. Conservador: ignora quantidade,
 * frete e pagamento. */
function extractHtmlVariations(html: string): RawVariationGroup[] {
  const groups: RawVariationGroup[] = [];
  const skipName = /(qty|quant|frete|shipping|pagamento|payment|parcela|installment|country|pais|idioma|language|currency|moeda|variant group|sort|ordenar|filter|filtro)/i;
  const placeholder = /^(selecione|escolha|select|choose|--|tamanhos?|cores?|opç(ão|ões))\.?$/i;
  const selectRe = /<select([^>]*)>([\s\S]*?)<\/select>/gi;
  let m: RegExpExecArray | null;
  while ((m = selectRe.exec(html)) !== null && groups.length < 4) {
    const attrs = m[1] ?? "";
    const nameAttr =
      attrs.match(/(?:aria-label|name|id)=["']([^"']+)["']/i)?.[1] ?? "";
    if (skipName.test(nameAttr)) continue;
    const options: RawVariationOption[] = [];
    const optRe = /<option([^>]*)>([\s\S]*?)<\/option>/gi;
    let om: RegExpExecArray | null;
    while ((om = optRe.exec(m[2] ?? "")) !== null) {
      const label = cleanText((om[2] ?? "").replace(/<[^>]+>/g, " "))
        .replace(/^option:\s*/i, "");
      if (!label || placeholder.test(label)) continue;
      const priceRaw =
        (om[1] ?? "").match(/data-price=["']([\d.,]+)["']/i)?.[1] ?? "";
      options.push({
        label: label.slice(0, 80),
        priceCents: priceRaw ? parseMoneyToCents(priceRaw) : 0,
        photo: "",
      });
    }
    if (options.length >= 2 && options.length <= 40) {
      const cleanName = cleanText(
        nameAttr.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      );
      groups.push({
        name: cleanName && cleanName.length <= 40 ? cleanName : "Opções",
        options,
      });
    }
  }
  if (groups.length > 0) return groups;
  // Radios: agrupa por name, rótulo pelo <label for> ou pelo value.
  const radioRe = /<input[^>]+type=["']radio["'][^>]*>/gi;
  const byName = new Map<string, RawVariationOption[]>();
  while ((m = radioRe.exec(html)) !== null) {
    const tag = m[0];
    const name = tag.match(/name=["']([^"']+)["']/i)?.[1] ?? "";
    if (!name || skipName.test(name)) continue;
    const id = tag.match(/id=["']([^"']+)["']/i)?.[1] ?? "";
    let label = "";
    if (id) {
      const lab = html.match(
        new RegExp(
          `<label[^>]+for=["']${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*>([\\s\\S]*?)</label>`,
          "i",
        ),
      );
      if (lab?.[1]) label = cleanText(lab[1].replace(/<[^>]+>/g, " "));
    }
    if (!label) label = cleanText(tag.match(/value=["']([^"']+)["']/i)?.[1] ?? "");
    if (!label || label.length > 80) continue;
    const priceRaw = tag.match(/data-price=["']([\d.,]+)["']/i)?.[1] ?? "";
    const list = byName.get(name) ?? [];
    if (!list.some((o) => o.label.toLowerCase() === label.toLowerCase())) {
      list.push({
        label,
        priceCents: priceRaw ? parseMoneyToCents(priceRaw) : 0,
        photo: "",
      });
    }
    byName.set(name, list);
  }
  for (const [name, options] of byName) {
    if (options.length >= 2 && options.length <= 40 && groups.length < 4) {
      const cleanName = cleanText(
        name.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      );
      groups.push({
        name: cleanName && cleanName.length <= 40 ? cleanName : "Opções",
        options,
      });
    }
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Loja de origem, avaliações limpas, antes/depois e mídia completa
// (2026-12-14, pedido do Flavio): importar tudo de uma vez de qualquer
// loja, MAS avaliação que cita o nome/logo/marca/domínio da loja de
// origem NÃO entra; menção institucional à origem sai do título e da
// descrição; antes/depois só com par identificado com segurança;
// vídeos diretos e GIFs animados entram todos.
// ---------------------------------------------------------------------------

/** Normaliza p/ comparação: minúsculas, sem acento, só letras/números/espaço. */
function normalizeForMatch(t: string): string {
  return decodeEntities(t)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const GENERIC_STORE_WORDS = new Set([
  "loja", "store", "shop", "shopping", "official", "oficial", "brasil",
  "brazil", "online", "com", "www", "site", "marketplace", "vendas",
  "produtos", "produto", "home", "inicio",
]);

/**
 * Termos que identificam a loja de origem: og:site_name, nome da
 * organização/vendedor no JSON-LD, rótulo do domínio (kabum.com.br →
 * "kabum", pt.aliexpress.com → "aliexpress") e o domínio inteiro.
 * A marca do PRODUTO (ex.: Sony) não entra sozinha — só se ela for a
 * própria loja (bate com site_name/domínio/vendedor).
 */
function storeIdentityTerms(
  pageUrl: string,
  siteName: string,
  organizations: string[],
  sellerNames: string[],
): string[] {
  const terms = new Set<string>();
  const addName = (raw: string) => {
    const norm = normalizeForMatch(raw);
    if (!norm) return;
    const words = norm.split(" ").filter((w) => w.length >= 3);
    const significant = words.filter((w) => !GENERIC_STORE_WORDS.has(w));
    if (significant.length === 0) return;
    // Nome inteiro e forma colada (Mercado Livre / mercadolivre).
    if (norm.length >= 3) terms.add(norm);
    const joined = significant.join("");
    if (joined.length >= 4) terms.add(joined);
    // Palavra única distintiva (ex.: "kabum", "gymshark").
    if (significant.length === 1 && (significant[0]?.length ?? 0) >= 4) {
      terms.add(significant[0] ?? "");
    }
  };
  addName(siteName);
  for (const o of organizations) addName(o);
  for (const n of sellerNames) addName(n);
  try {
    const host = new URL(pageUrl).hostname.toLowerCase().replace(/^www\./, "");
    if (host) {
      terms.add(host);
      const parts = host.split(".").filter(Boolean);
      // Rótulo registrável: kabum.com.br → kabum; loja.exemplo.com → exemplo.
      const suffix2 = parts.slice(-2).join(".");
      const label =
        /^(com|net|org|gov|edu)\.[a-z]{2}$/.test(suffix2) && parts.length >= 3
          ? parts[parts.length - 3]
          : parts.length >= 2
            ? parts[parts.length - 2]
            : parts[0];
      if (label && label.length >= 4 && !GENERIC_STORE_WORDS.has(label)) {
        terms.add(label);
        // kabum → também "ka bum"? Não: só a forma do domínio e a
        // separada por hífen quando houver (mercado-livre).
        if (label.includes("-")) addName(label.replace(/-/g, " "));
      }
    }
  } catch {
    /* URL inválida: sem termos de domínio */
  }
  return [...terms].filter((t) => t.length >= 3);
}

/** O texto cita a loja de origem? Compara normalizado, com fronteira
 * de palavra para termos com espaço e forma colada sem espaço. */
function mentionsStore(text: string, terms: string[]): boolean {
  if (!text || terms.length === 0) return false;
  const norm = ` ${normalizeForMatch(text)} `;
  const joined = norm.replace(/ /g, "");
  for (const term of terms) {
    if (term.includes(".")) {
      // Domínio: aparece como está (com ou sem www).
      if (text.toLowerCase().includes(term)) return true;
      continue;
    }
    if (term.includes(" ")) {
      if (norm.includes(` ${term} `)) return true;
    } else if (norm.includes(` ${term} `) || joined.includes(term)) {
      // Forma colada cobre "mercadolivre" e nome dentro de hashtag;
      // termos curtos/genéricos já foram filtrados na coleta.
      if (term.length >= 4) return true;
    }
  }
  return false;
}

/**
 * Limpa menções institucionais à loja de origem sem apagar conteúdo do
 * produto: sufixo do título ("... | Loja X", "... - Loja X") e linhas
 * de rodapé/institucionais da descrição (vendido por, compre na,
 * loja oficial, copyright, visite, garantia da loja...). Linha de
 * conteúdo do produto que só cita a marca no meio fica.
 */
function cleanStoreMentions(
  text: string,
  terms: string[],
  opts: { title?: boolean } = {},
): string {
  if (!text || terms.length === 0) return text;
  let out = text;
  if (opts.title) {
    // Sufixo após separador que cita a origem sai inteiro.
    out = out.replace(/\s*[-|–—:·]\s*([^-|–—:·]{2,60})$/, (whole, tail: string) =>
      mentionsStore(tail, terms) ? "" : whole,
    );
    return out.replace(/[\s\-|–—:·]+$/, "").trim();
  }
  const institutional =
    /(vendido por|entregue por|compre|loja oficial|site oficial|visite|copyright|todos os direitos|garantia da loja|atendimento|fale conosco|sac\b|troca e devolu|politica de|termos de uso)/i;
  const lines = out.split("\n").filter((line) => {
    const t = line.trim();
    if (!t) return false;
    if (!mentionsStore(t, terms)) return true;
    // Linha que é só o nome da loja ou frase institucional curta sai;
    // conteúdo longo do produto que cita a origem no meio fica.
    if (normalizeForMatch(t).length <= 40) return false;
    if (institutional.test(t) && t.length <= 220) return false;
    return true;
  });
  return lines.join("\n").trim();
}

type ImgCandidate = { url: string; label: string };

/** Todas as <img> com URL utilizável + rótulo (alt/title/classe/arquivo). */
function collectImgCandidates(
  html: string,
  abs: (raw: string) => string,
): ImgCandidate[] {
  const out: ImgCandidate[] = [];
  const seen = new Set<string>();
  const imgRe = /<img[^>]+>/gi;
  let m: RegExpExecArray | null;
  while ((m = imgRe.exec(html)) !== null && out.length < 120) {
    const tag = m[0];
    const srcset =
      tag.match(/(?:data-srcset|srcset)=["']([^"']+)["']/i)?.[1] ?? "";
    const raw =
      (srcset ? bestFromSrcset(decodeEntities(srcset)) : "") ||
      tag.match(
        /(?:data-zoom-image|data-large|data-original|data-image|data-src|data-lazy-src|src)=["']([^"']+)["']/i,
      )?.[1] ||
      "";
    if (!raw || raw.startsWith("data:")) continue;
    const url = abs(decodeEntities(raw));
    if (!url || !/\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url)) continue;
    if (isJunkImageUrl(url) || seen.has(url)) continue;
    seen.add(url);
    const alt = tag.match(/\balt=["']([^"']*)["']/i)?.[1] ?? "";
    const titleAttr = tag.match(/\btitle=["']([^"']*)["']/i)?.[1] ?? "";
    const cls =
      tag.match(/\b(?:class|id)=["']([^"']*)["']/i)?.[1] ?? "";
    let file = "";
    try {
      file = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
    } catch {
      file = url;
    }
    out.push({
      url,
      label: normalizeForMatch(`${alt} ${titleAttr} ${cls} ${file}`),
    });
  }
  return out;
}

/**
 * Par antes/depois identificado com segurança, ou null:
 * 1) imagens rotuladas antes/before e depois/after (alt, classe ou
 *    nome do arquivo), pareadas pelo mesmo "tronco" de nome quando há
 *    mais de uma de cada lado;
 * 2) seção "antes e depois"/"before and after" com exatamente duas
 *    imagens de produto, na ordem antes → depois.
 * Imagem única já combinada (alt com os dois termos) não vira par.
 * `unpaired` = achou imagem de antes/depois sem par seguro.
 */
function extractBeforeAfter(
  html: string,
  abs: (raw: string) => string,
): { pair: BeforeAfter | null; unpaired: boolean } {
  const candidates = collectImgCandidates(html, abs);
  const beforeRe = /\b(antes|before)\b/;
  const afterRe = /\b(depois|after)\b/;
  const stem = (label: string) =>
    label
      .replace(/\b(antes|depois|before|after|jpg|jpeg|png|webp|gif)\b/g, " ")
      .replace(/\b\d{2,4}x\d{2,4}\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const befores = candidates.filter(
    (c) => beforeRe.test(c.label) && !afterRe.test(c.label),
  );
  const afters = candidates.filter(
    (c) => afterRe.test(c.label) && !beforeRe.test(c.label),
  );
  if (befores.length > 0 && afters.length > 0) {
    // Mesmo tronco de nome = mesmo par (ex.: sofa-antes / sofa-depois).
    for (const b of befores) {
      const match = afters.find(
        (a) => a.url !== b.url && stem(a.label) === stem(b.label) && stem(b.label).length >= 3,
      );
      if (match) return { pair: { before: b.url, after: match.url }, unpaired: false };
    }
    if (befores.length === 1 && afters.length === 1 && befores[0]?.url !== afters[0]?.url) {
      return {
        pair: { before: befores[0]?.url ?? "", after: afters[0]?.url ?? "" },
        unpaired: false,
      };
    }
    return { pair: null, unpaired: true };
  }
  if (befores.length > 0 || afters.length > 0) {
    return { pair: null, unpaired: true };
  }
  // Seção dedicada com exatamente duas imagens.
  const sectionRe =
    /<(?:div|section|article)[^>]+(?:id|class)=["'][^"']*(?:antes[-_ ]?e[-_ ]?depois|before[-_ ]?and[-_ ]?after|before[-_ ]?after)[^"']*["'][^>]*>/i;
  const headingRe =
    /<h[1-6][^>]*>\s*(?:antes\s+e\s+depois|before\s+and\s+after)\s*<\/h[1-6]>/i;
  const sm = html.match(sectionRe) ?? html.match(headingRe);
  if (sm && sm.index !== undefined) {
    const slice = html.slice(sm.index, sm.index + 20_000);
    const imgs = collectImgCandidates(slice, abs).filter(
      (c) => !(beforeRe.test(c.label) && afterRe.test(c.label)),
    );
    if (imgs.length === 2 && imgs[0]?.url !== imgs[1]?.url) {
      return {
        pair: { before: imgs[0]?.url ?? "", after: imgs[1]?.url ?? "" },
        unpaired: false,
      };
    }
    if (imgs.length > 0) return { pair: null, unpaired: true };
  }
  return { pair: null, unpaired: false };
}

// ---------------------------------------------------------------------------
// Clonagem completa e automatica (2026-12-15, reforco do Flavio): se a
// pagina tem, a clonagem traz — descricao inteira em blocos na ordem
// (texto e imagem intercalados), FAQ, entrega/garantia, variacoes do
// WooCommerce, dados de produto em JSON embutido (Next/Nuxt/VTEX/
// Shopify) e ate 50 avaliacoes reais editaveis uma a uma. O nome da
// loja de origem e TROCADO por VF Shop nos textos (ele nao precisa
// cacar); foto com logomarca, preco e slider continuam para ele
// conferir na mao. Nada e inventado.
// ---------------------------------------------------------------------------

function escapeRegExp(t: string): string {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Nomes exibiveis da loja de origem (para trocar por VF Shop):
 * og:site_name, organizacao/vendedor do JSON-LD e rotulo do dominio. */
function storeDisplayNames(
  pageUrl: string,
  siteName: string,
  organizations: string[],
  sellerNames: string[],
): string[] {
  const names = new Set<string>();
  const add = (raw: string) => {
    const clean = cleanText(raw).replace(/\s*[|–—-]\s*(loja oficial|official store).*$/i, "").trim();
    if (clean.length < 3 || clean.length > 60) return;
    const words = normalizeForMatch(clean).split(" ").filter(Boolean);
    const significant = words.filter((w) => !GENERIC_STORE_WORDS.has(w));
    if (significant.length === 0) return;
    names.add(clean);
    const joined = significant.join("");
    if (joined.length >= 4 && joined !== normalizeForMatch(clean)) names.add(joined);
  };
  add(siteName);
  for (const o of organizations) add(o);
  for (const n of sellerNames) add(n);
  try {
    const host = new URL(pageUrl).hostname.toLowerCase().replace(/^www\./, "");
    const parts = host.split(".").filter(Boolean);
    const suffix2 = parts.slice(-2).join(".");
    const label =
      /^(com|net|org|gov|edu)\.[a-z]{2}$/.test(suffix2) && parts.length >= 3
        ? parts[parts.length - 3]
        : parts.length >= 2
          ? parts[parts.length - 2]
          : parts[0];
    if (label && label.length >= 4 && !GENERIC_STORE_WORDS.has(label)) {
      names.add(label);
      if (label.includes("-")) add(label.replace(/-/g, " "));
    }
    if (host) names.add(host);
  } catch { /* URL invalida */ }
  return [...names].sort((a, b) => b.length - a.length);
}

/** Troca o nome/dominio da loja de origem por VF Shop no texto. */
function replaceStoreIdentity(
  text: string,
  names: string[],
): { text: string; count: number } {
  if (!text || names.length === 0) return { text, count: 0 };
  let out = text;
  let count = 0;
  for (const name of names) {
    const isDomain = name.includes(".");
    const re = isDomain
      ? new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?${escapeRegExp(name)}(?:\\/[^\\s]*)?`, "gi")
      : new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "giu");
    out = out.replace(re, () => { count++; return "VF Shop"; });
  }
  out = out.replace(/VF Shop(?:\s+VF Shop)+/g, "VF Shop");
  return { text: out, count };
}

/** HTML de descricao -> blocos NA ORDEM da pagina: titulo, texto,
 * imagem/GIF e video intercalados, sem cortar a descricao. */
function htmlToOrderedBlocks(
  fragment: string,
  abs: (raw: string) => string,
): DescBlock[] {
  const blocks: DescBlock[] = [];
  const pushText = (raw: string, heading = false) => {
    const text = htmlFragmentToText(raw);
    if (!text) return;
    if (heading) {
      if (text.length <= 200) blocks.push({ type: "heading", content: text });
      return;
    }
    // Paragrafos/linhas viram blocos editaveis um a um (teto do bloco).
    for (const para of text.split("\n")) {
      let rest = para.trim();
      while (rest.length > 3500) {
        const cut = rest.lastIndexOf(". ", 3500);
        const at = cut > 1000 ? cut + 1 : 3500;
        blocks.push({ type: "text", content: rest.slice(0, at).trim() });
        rest = rest.slice(at).trim();
      }
      if (rest.length >= 2) blocks.push({ type: "text", content: rest });
    }
  };
  const clean = fragment
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(?:nav|header|footer|form|button|select)[\s\S]*?<\/(?:nav|header|footer|form|button|select)>/gi, " ");
  const tokenRe =
    /<img[^>]+>|<(?:video|source)[^>]+>|<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>|<p[^>]*>[\s\S]*?<\/p>|<li[^>]*>[\s\S]*?<\/li>|<blockquote[^>]*>[\s\S]*?<\/blockquote>/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  const seenMedia = new Set<string>();
  while ((m = tokenRe.exec(clean)) !== null && blocks.length < 80) {
    const between = clean.slice(last, m.index);
    // Texto solto entre blocos (divs de descricao) tambem entra.
    if (between.replace(/<[^>]+>/g, " ").trim().length >= 25) pushText(between);
    last = m.index + m[0].length;
    const tok = m[0];
    if (/^<img/i.test(tok)) {
      const srcset = tok.match(/(?:data-srcset|srcset)=["']([^"']+)["']/i)?.[1] ?? "";
      const raw =
        (srcset ? bestFromSrcset(decodeEntities(srcset)) : "") ||
        tok.match(/(?:data-zoom-image|data-large|data-original|data-image|data-src|data-lazy-src|src)=["']([^"']+)["']/i)?.[1] ||
        "";
      if (!raw || raw.startsWith("data:")) continue;
      const url = abs(decodeEntities(raw));
      if (!url || !/\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url)) continue;
      if (isJunkImageUrl(url) || seenMedia.has(url)) continue;
      seenMedia.add(url);
      blocks.push({ type: "image", content: url });
    } else if (/^<(?:video|source)/i.test(tok)) {
      const raw = tok.match(/src=["']([^"']+\.(?:mp4|webm|mov)[^"']*)["']/i)?.[1] ?? "";
      const url = raw ? abs(decodeEntities(raw)) : "";
      if (url && !seenMedia.has(url)) {
        seenMedia.add(url);
        blocks.push({ type: "video", content: url });
      }
    } else if (/^<h[1-6]/i.test(tok)) {
      pushText(tok, true);
    } else {
      // <p>/<li> pode ter imagem dentro: imagem primeiro na ordem dela.
      const innerImg = tok.match(/<img[^>]+>/i)?.[0] ?? "";
      const textOnly = tok.replace(/<img[^>]+>/gi, " ");
      if (textOnly.replace(/<[^>]+>/g, " ").trim().length >= 2) pushText(textOnly);
      if (innerImg) {
        const raw =
          innerImg.match(/(?:data-src|data-lazy-src|src)=["']([^"']+)["']/i)?.[1] ?? "";
        const url = raw && !raw.startsWith("data:") ? abs(decodeEntities(raw)) : "";
        if (url && /\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url) && !isJunkImageUrl(url) && !seenMedia.has(url)) {
          seenMedia.add(url);
          blocks.push({ type: "image", content: url });
        }
      }
    }
  }
  const tail = clean.slice(last);
  if (tail.replace(/<[^>]+>/g, " ").trim().length >= 25) pushText(tail);
  // Remove blocos de texto repetidos em sequencia.
  return blocks.filter(
    (b, i) => i === 0 || b.type !== "text" || b.content !== blocks[i - 1]?.content,
  );
}

/** FAQ visivel: <details><summary>pergunta</summary>resposta</details>
 * e pares pergunta/resposta em secoes de perguntas frequentes. */
function extractHtmlFaqs(html: string): { q: string; a: string }[] {
  const faqs: { q: string; a: string }[] = [];
  const seen = new Set<string>();
  const push = (q: string, a: string) => {
    const qq = cleanText(q.replace(/<[^>]+>/g, " ")).slice(0, 300);
    const aa = htmlFragmentToText(a).slice(0, 1500);
    if (qq.length < 8 || aa.length < 8) return;
    const key = normalizeForMatch(qq);
    if (seen.has(key) || faqs.length >= 20) return;
    seen.add(key);
    faqs.push({ q: qq, a: aa });
  };
  const detailsRe = /<details[^>]*>\s*<summary[^>]*>([\s\S]{0,500}?)<\/summary>([\s\S]{0,4000}?)<\/details>/gi;
  let m: RegExpExecArray | null;
  while ((m = detailsRe.exec(html)) !== null) push(m[1] ?? "", m[2] ?? "");
  return faqs;
}

/** Secoes de entrega/frete/garantia/troca que a pagina expoe. */
function extractInfoSections(
  html: string,
): { title: string; text: string }[] {
  const out: { title: string; text: string }[] = [];
  const seen = new Set<string>();
  const keyword =
    /(entrega|frete|envio|garantia|troca|devolu|shipping|delivery|returns?|warranty|refund)/i;
  const markerRe =
    /<(?:div|section|article)[^>]+(?:id|class)=["'][^"']*(entrega|frete|envio|garantia|troca|devolu\w*|shipping|delivery|returns?|warranty|refund)[^"']*["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  let scanned = 0;
  while ((m = markerRe.exec(html)) !== null && scanned < 12 && out.length < 4) {
    scanned++;
    const slice = html.slice(m.index, m.index + 8000);
    const endAt = slice.slice(300).search(/<(?:footer|nav)[\s>]|<\/main>/i);
    const text = htmlFragmentToText(endAt > 0 ? slice.slice(0, endAt + 300) : slice)
      .slice(0, 2000)
      .trim();
    if (text.length < 50) continue;
    if (/(menu|login|carrinho|checkout|newsletter|©|copyright)/i.test(text.slice(0, 120))) continue;
    const firstLine = text.split("\n")[0] ?? "";
    const title = keyword.test(firstLine) && firstLine.length <= 80
      ? firstLine
      : "Entrega e garantia";
    const key = normalizeForMatch(text.slice(0, 120));
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, text });
  }
  return out;
}

/** Dados de produto em JSON embutido (Next/Nuxt/VTEX/Shopify/Woo):
 * descricao HTML longa, imagens, FAQ e textos de entrega/garantia. */
function extractEmbeddedProductData(html: string): {
  descriptionHtml: string;
  images: string[];
  faqs: { q: string; a: string }[];
  info: { title: string; text: string }[];
} {
  const result = {
    descriptionHtml: "",
    images: [] as string[],
    faqs: [] as { q: string; a: string }[],
    info: [] as { title: string; text: string }[],
  };
  const scriptRe = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let sm: RegExpExecArray | null;
  let scripts = 0;
  let nodes = 0;
  const walk = (v: unknown, depth: number) => {
    if (depth > 9 || nodes > 40000) return;
    nodes++;
    if (Array.isArray(v)) {
      for (const x of v.slice(0, 200)) walk(x, depth + 1);
      return;
    }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    for (const k of ["descriptionHtml", "body_html", "description_html", "longDescription", "productDescription"]) {
      const t = o[k];
      if (typeof t === "string" && t.length > result.descriptionHtml.length && t.length > 200) {
        result.descriptionHtml = t.slice(0, 200_000);
      }
    }
    const desc = o["description"];
    if (
      typeof desc === "string" && desc.length > 400 &&
      desc.length > result.descriptionHtml.length &&
      /<p|<div|<br|<img|<li/i.test(desc)
    ) {
      result.descriptionHtml = desc.slice(0, 200_000);
    }
    for (const k of ["shippingInfo", "shipping_info", "deliveryInfo", "warrantyInfo", "returnsInfo", "returnPolicy", "shippingPolicy"]) {
      const t = o[k];
      if (typeof t === "string" && t.trim().length >= 50 && result.info.length < 4) {
        const text = htmlFragmentToText(t).slice(0, 2000);
        if (text.length >= 50) result.info.push({ title: "Entrega e garantia", text });
      }
    }
    const q = o["question"];
    const a = o["answer"];
    if (typeof q === "string" && typeof a === "string" && q.length >= 8 && a.length >= 8 && result.faqs.length < 20) {
      result.faqs.push({ q: cleanText(q).slice(0, 300), a: htmlFragmentToText(a).slice(0, 1500) });
    }
    for (const val of Object.values(o)) walk(val, depth + 1);
  };
  while ((sm = scriptRe.exec(html)) !== null && scripts < 40) {
    const raw = (sm[1] ?? "").trim();
    if (raw.length < 100 || raw.length > 2_000_000) continue;
    if (!/description|body_html|faq|question|shipping|warranty/i.test(raw)) continue;
    scripts++;
    const candidates: string[] = [];
    if (raw.startsWith("{") || raw.startsWith("[")) candidates.push(raw);
    const first = raw.indexOf("{");
    const last = raw.lastIndexOf("}");
    if (first >= 0 && last > first) candidates.push(raw.slice(first, last + 1));
    for (const c of candidates) {
      try { walk(JSON.parse(c), 0); break; } catch { /* nao e JSON puro */ }
    }
  }
  return result;
}

/** Variacoes do WooCommerce: data-product_variations com preco e foto. */
function extractWooVariations(
  html: string,
  abs: (raw: string) => string,
): RawVariationGroup[] {
  const m = html.match(/data-product_variations=["']([\s\S]*?)["']\s*(?:data-|>|\/>)/i) ??
    html.match(/data-product_variations=["'](\[[\s\S]*?\])["']/i);
  if (!m?.[1]) return [];
  let rows: unknown;
  try {
    rows = JSON.parse(decodeEntities(m[1]));
  } catch {
    return [];
  }
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const groups = new Map<string, Map<string, RawVariationOption>>();
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const rec = r as Record<string, unknown>;
    const attrs = rec["attributes"];
    if (!attrs || typeof attrs !== "object") continue;
    const priceRaw = rec["display_price"];
    const priceCents =
      typeof priceRaw === "number" ? Math.round(priceRaw * 100) : parseMoneyToCents(String(priceRaw ?? ""));
    const img = rec["image"];
    const photo = abs(
      typeof img === "object" && img !== null
        ? jsonLdText((img as Record<string, unknown>)["src"]) ||
          jsonLdText((img as Record<string, unknown>)["full_src"])
        : "",
    );
    for (const [rawName, rawLabel] of Object.entries(attrs as Record<string, unknown>)) {
      const label = cleanText(String(rawLabel ?? "")).replace(/-/g, " ");
      if (!label) continue;
      const name = cleanText(
        rawName.replace(/^attribute_(pa_)?/i, "").replace(/[-_]+/g, " "),
      ).replace(/\b\w/g, (c) => c.toUpperCase()) || "Opcoes";
      const byLabel = groups.get(name) ?? new Map<string, RawVariationOption>();
      if (!byLabel.has(label.toLowerCase())) {
        byLabel.set(label.toLowerCase(), {
          label: label.slice(0, 80),
          priceCents,
          photo,
        });
      }
      groups.set(name, byLabel);
    }
  }
  return [...groups.entries()]
    .map(([name, byLabel]) => ({ name, options: [...byLabel.values()] }))
    .filter((g) => g.options.length >= 2)
    .slice(0, 4);
}

export function parseProductPage(html: string, pageUrl: string) {
  const notes: string[] = [];
  const meta = extractAllMeta(html);
  const bundle = extractJsonLdBundle(html);
  // Produto principal: o bloco com mais dados (nome + ofertas/fotos).
  const productLd =
    [...bundle.products].sort((a, b) => {
      const score = (o: Record<string, unknown>) =>
        (o["name"] ? 2 : 0) + (o["offers"] ? 2 : 0) + (o["image"] ? 1 : 0) +
        (o["description"] ? 1 : 0);
      return score(b) - score(a);
    })[0] ?? null;
  const ldOffersRaw = productLd?.["offers"];
  const ldOffers: Record<string, unknown>[] = Array.isArray(ldOffersRaw)
    ? ldOffersRaw.filter(
        (o): o is Record<string, unknown> =>
          typeof o === "object" && o !== null,
      )
    : ldOffersRaw && typeof ldOffersRaw === "object"
      ? [ldOffersRaw as Record<string, unknown>]
      : [];
  const offer = ldOffers[0] ?? {};
  const abs = (raw: string): string => {
    try {
      return new URL(raw, pageUrl).toString();
    } catch {
      return "";
    }
  };

  // ---- Título ------------------------------------------------------------
  let title =
    jsonLdText(productLd?.["name"]) ||
    firstMeta(meta, ["og:title", "twitter:title"]) ||
    microdataValue(html, "name");
  if (!title) {
    const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (m?.[1]) title = cleanText(m[1].replace(/<[^>]+>/g, " "));
  }
  if (!title) {
    const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (m?.[1]) title = decodeEntities(m[1]);
  }
  // Sufixos da loja de origem fora do título (ex.: "... - AliExpress 66",
  // "... | Nome da Loja" quando bate com o og:site_name).
  title = title.replace(/\s*[-|–—]\s*AliExpress(?:\s+\d+)?\s*$/i, "").trim();
  const siteName = firstMeta(meta, ["og:site_name"]);
  if (siteName && title.toLowerCase().endsWith(siteName.toLowerCase())) {
    title = title
      .slice(0, title.length - siteName.length)
      .replace(/[\s\-|–—:]+$/, "")
      .trim();
  }
  if (!title) notes.push("título não encontrado na página");

  // ---- Marca, categoria, SKU ---------------------------------------------
  const brandRaw = productLd?.["brand"];
  const brand =
    (typeof brandRaw === "string"
      ? brandRaw
      : jsonLdText((brandRaw as Record<string, unknown> | undefined)?.["name"])) ||
    firstMeta(meta, ["product:brand", "og:brand"]) ||
    microdataValue(html, "brand");
  const categoryRaw = productLd?.["category"];
  let category =
    (Array.isArray(categoryRaw)
      ? jsonLdText(categoryRaw[categoryRaw.length - 1])
      : jsonLdText(categoryRaw)) ||
    firstMeta(meta, ["product:category", "og:category"]);
  if (!category && bundle.breadcrumbs.length >= 2) {
    // Trilha: Início > Categoria > Produto — a categoria é a penúltima.
    category = bundle.breadcrumbs[bundle.breadcrumbs.length - 2] ?? "";
  }
  category = cleanText(category).slice(0, 80);
  // Identidade da loja de origem (domínio, og:site_name, organização e
  // vendedor): avaliação que cita a origem não entra, e menção
  // institucional à origem sai do título/descrição clonados.
  const sellerNames: string[] = [];
  for (const o of ldOffers) {
    const seller = o["seller"];
    const sellerName =
      typeof seller === "string"
        ? seller
        : jsonLdText((seller as Record<string, unknown> | undefined)?.["name"]);
    if (sellerName) sellerNames.push(sellerName);
  }
  const productSeller = productLd?.["seller"];
  const productSellerName =
    typeof productSeller === "string"
      ? productSeller
      : jsonLdText(
          (productSeller as Record<string, unknown> | undefined)?.["name"],
        );
  if (productSellerName) sellerNames.push(productSellerName);
  const storeTerms = storeIdentityTerms(
    pageUrl,
    siteName,
    bundle.organizations,
    sellerNames,
  );
  title = cleanStoreMentions(title, storeTerms, { title: true });
  // Nome da loja de origem vira VF Shop nos textos (o dono nao precisa
  // cacar); a marca do PRODUTO, quando diferente da loja, fica.
  const storeNames = storeDisplayNames(
    pageUrl,
    siteName,
    bundle.organizations,
    sellerNames,
  );
  let storeReplacements = 0;
  const swapStore = (t: string): string => {
    const r = replaceStoreIdentity(t, storeNames);
    storeReplacements += r.count;
    return r.text;
  };
  title = swapStore(title);
  category = swapStore(category);
  const rawBrand = cleanText(brand).split(/\s*[|–—-]\s*/)[0]?.trim() ?? "";
  const cleanBrand = mentionsStore(rawBrand, storeTerms) ? "VF Shop" : rawBrand;
  const sku =
    jsonLdText(productLd?.["sku"]) ||
    jsonLdText(productLd?.["mpn"]) ||
    firstMeta(meta, ["product:retailer_item_id", "product:sku"]) ||
    microdataValue(html, "sku");

  // ---- Descrição (completa) + subtítulo + imagens da descrição ----------
  const section = extractDescriptionSection(html);
  let description = "";
  const ldDescRaw = jsonLdText(productLd?.["description"]);
  const ldDescText = ldDescRaw.includes("<")
    ? htmlFragmentToText(ldDescRaw)
    : ldDescRaw.trim();
  const metaDesc = firstMeta(meta, [
    "og:description",
    "description",
    "twitter:description",
  ]);
  // Descricao INTEIRA: secao visivel, JSON-LD, JSON embutido
  // (Next/Nuxt/VTEX/Shopify) e meta — a mais completa manda e os
  // paragrafos unicos das outras fontes entram junto, sem duplicar.
  const embeddedData = extractEmbeddedProductData(html);
  const embeddedDescText = embeddedData.descriptionHtml
    ? htmlFragmentToText(embeddedData.descriptionHtml)
    : "";
  const candidates = [section.text, ldDescText, embeddedDescText, metaDesc]
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !/smarter shopping|better living/i.test(t))
    .sort((a, b) => b.length - a.length);
  description = candidates[0] ?? "";
  for (const extra of candidates.slice(1)) {
    const have = normalizeForMatch(description);
    for (const para of extra.split("\n")) {
      const t = para.trim();
      if (t.length < 40) continue;
      if (have.includes(normalizeForMatch(t).slice(0, 120))) continue;
      description = `${description}\n${t}`.trim();
    }
  }
  description = description.slice(0, 20000);
  // Slogans genéricos do site (ex.: "Smarter Shopping, Better Living!"
  // do AliExpress) NÃO são a descrição do produto — descarta e avisa.
  if (/smarter shopping|better living/i.test(description)) {
    description = "";
    notes.push("a página só trazia o slogan do site, sem descrição do produto");
  }
  if (description && title && description.toLowerCase() === title.toLowerCase()) {
    description = "";
  }
  if (!description) notes.push("descrição não encontrada na página");
  // Subtítulo: descrição curta diferente da completa.
  let subtitle = cleanText(
    jsonLdText(productLd?.["disambiguatingDescription"]) ||
      (metaDesc && metaDesc.trim() !== description ? metaDesc : ""),
  );
  if (/smarter shopping|better living/i.test(subtitle)) subtitle = "";
  if (subtitle.length > 220) subtitle = subtitle.slice(0, 220).trim();
  if (subtitle && description.startsWith(subtitle)) subtitle = "";
  description = swapStore(cleanStoreMentions(description, storeTerms));
  subtitle = swapStore(cleanStoreMentions(subtitle, storeTerms));
  if (subtitle.length > 220) subtitle = subtitle.slice(0, 220).trim();

  // ---- Fotos da galeria ----------------------------------------------------
  const photos: string[] = [];
  const pushPhoto = (raw: string) => {
    if (!raw) return;
    const url = abs(raw.trim());
    if (!url) return;
    if (!/\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url)) return;
    if (isJunkImageUrl(url)) return;
    if (!photos.includes(url) && photos.length < 40) photos.push(url);
  };
  const pushLdImages = (v: unknown) => {
    const list = Array.isArray(v) ? v : v !== undefined ? [v] : [];
    for (const img of list) {
      const u =
        typeof img === "string"
          ? img
          : jsonLdText((img as Record<string, unknown> | undefined)?.["url"]) ||
            jsonLdText((img as Record<string, unknown> | undefined)?.["contentUrl"]);
      if (u) pushPhoto(u);
    }
  };
  pushLdImages(productLd?.["image"]);
  for (const key of ["og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"]) {
    for (const v of meta.get(key) ?? []) pushPhoto(v);
  }
  pushPhoto(microdataValue(html, "image"));
  // Casca vazia do AliExpress (window.runParams = {}): mesmo sem os
  // dados completos, a página traz a lista de fotos do produto em
  // "imagePathList" — aproveita todas, sem duplicar.
  const imageListRe = /"(?:imagePathList|images|gallery|media)"\s*:\s*\[([^\]]{0,4000})\]/g;
  let ilm: RegExpExecArray | null;
  while ((ilm = imageListRe.exec(html)) !== null) {
    const urlRe = /"(https?:\/\/[^"]+\.(?:jpe?g|png|webp|gif)[^"]*|\/\/[^"]+\.(?:jpe?g|png|webp|gif)[^"]*)"/gi;
    let um: RegExpExecArray | null;
    while ((um = urlRe.exec(ilm[1] ?? "")) !== null) {
      const raw = um[1] ?? "";
      pushPhoto(raw.startsWith("//") ? `https:${raw}` : raw);
    }
  }
  // <img> visíveis: srcset (maior), data-zoom/large/original e src.
  const imgTagRe = /<img[^>]+>/gi;
  let itm: RegExpExecArray | null;
  while ((itm = imgTagRe.exec(html)) !== null) {
    const tag = itm[0];
    // Logo/marca institucional da outra loja nao entra na galeria.
    const tagLabel = normalizeForMatch(
      `${tag.match(/\balt=["']([^"']*)["']/i)?.[1] ?? ""} ${tag.match(/\b(?:class|id)=["']([^"']*)["']/i)?.[1] ?? ""}`,
    );
    if (/\b(logo|logotipo|marca da loja)\b/.test(tagLabel)) continue;
    if (tagLabel && mentionsStore(tagLabel, storeTerms) && /logo/.test(tagLabel)) continue;
    const srcset =
      tag.match(/(?:data-srcset|srcset)=["']([^"']+)["']/i)?.[1] ?? "";
    if (srcset) pushPhoto(bestFromSrcset(decodeEntities(srcset)));
    const lazy =
      tag.match(
        /(?:data-zoom-image|data-large|data-original|data-image|data-src|data-lazy-src|src)=["']([^"']+)["']/i,
      )?.[1] ?? "";
    if (lazy && !lazy.startsWith("data:")) pushPhoto(decodeEntities(lazy));
  }
  if (photos.length === 0) notes.push("nenhuma foto encontrada na página");

  // Imagens da descrição (seção visível + imgs dentro da descrição LD).
  const descriptionImages: string[] = [];
  const pushDescImage = (raw: string) => {
    const url = abs(raw.trim());
    if (!url || !/\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url)) return;
    if (isJunkImageUrl(url) || photos.includes(url)) return;
    if (!descriptionImages.includes(url) && descriptionImages.length < 30) {
      descriptionImages.push(url);
    }
  };
  for (const img of section.images) pushDescImage(img);
  if (embeddedData.descriptionHtml.includes("<img")) {
    const re2 = /<img[^>]+(?:data-src|src)=["']([^"']+)["']/gi;
    let em2: RegExpExecArray | null;
    while ((em2 = re2.exec(embeddedData.descriptionHtml)) !== null) {
      if (em2[1]) pushDescImage(em2[1]);
    }
  }
  if (ldDescRaw.includes("<img")) {
    const re = /<img[^>]+src=["']([^"']+)["']/gi;
    let dm: RegExpExecArray | null;
    while ((dm = re.exec(ldDescRaw)) !== null) {
      if (dm[1]) pushDescImage(dm[1]);
    }
  }

  // ---- Vídeos do produto (todos os diretos) --------------------------------
  // O primeiro vira o vídeo principal; os demais entram como blocos de
  // vídeo na descrição. Só arquivo direto (o player da VF Shop é
  // <video>): embed de YouTube/Vimeo não entra, mas é avisado na nota.
  const videoUrls: string[] = [];
  const pushVideo = (raw: string) => {
    if (!raw || videoUrls.length >= 8) return;
    const url = abs(raw.trim().replace(/\\\//g, "/"));
    if (!url) return;
    if (!/\.(mp4|webm|mov)(\?|#|$)/i.test(url)) return;
    const fileName = url.split("?")[0]?.split("/").pop()?.toLowerCase() ?? url;
    const isDup = videoUrls.some(
      (v) => (v.split("?")[0]?.split("/").pop()?.toLowerCase() ?? v) === fileName,
    );
    if (!isDup) videoUrls.push(url);
  };
  for (const v of bundle.videos) {
    pushVideo(jsonLdText(v["contentUrl"]));
  }
  const ldVideo = productLd?.["video"];
  if (ldVideo && typeof ldVideo === "object") {
    pushVideo(jsonLdText((ldVideo as Record<string, unknown>)["contentUrl"]));
  }
  for (const key of ["og:video:secure_url", "og:video", "og:video:url", "twitter:player:stream"]) {
    for (const v of meta.get(key) ?? []) pushVideo(v);
  }
  const videoTagRe =
    /<(?:video|source)[^>]+src=["']([^"']+\.(?:mp4|webm|mov)[^"']*)["']/gi;
  let vtm: RegExpExecArray | null;
  while ((vtm = videoTagRe.exec(html)) !== null) {
    if (vtm[1]) pushVideo(decodeEntities(vtm[1]));
  }
  {
    // JSON embutido: todas as URLs de vídeo direto que a página expõe.
    const embeddedRe =
      /"(?:video|videoUrl|video_url|contentUrl|src)"\s*:\s*"(https?:\\?\/\\?\/[^"]+\.(?:mp4|webm|mov)[^"]*)"/gi;
    let evm: RegExpExecArray | null;
    while ((evm = embeddedRe.exec(html)) !== null && videoUrls.length < 8) {
      if (evm[1]) pushVideo(evm[1]);
    }
    // URL solta de vídeo direto no HTML/JSON (ex.: CDN da loja).
    const looseRe = /https?:\/\/[^\s"'<>\\]+\.(?:mp4|webm)(?:\?[^\s"'<>\\]*)?/gi;
    let lvm: RegExpExecArray | null;
    while ((lvm = looseRe.exec(html)) !== null && videoUrls.length < 8) {
      pushVideo(lvm[0]);
    }
  }
  const videoUrl = videoUrls[0] ?? "";
  const hasEmbedVideo =
    /(?:youtube\.com\/(?:embed|watch)|youtu\.be\/|player\.vimeo\.com\/video)/i.test(
      html,
    );

  // ---- Preço, preço "de" e moeda ---------------------------------------------
  let currency =
    jsonLdText(offer["priceCurrency"]) ||
    firstMeta(meta, ["product:price:currency", "og:price:currency"]) ||
    microdataValue(html, "priceCurrency");
  currency = currency.toUpperCase().slice(0, 3);
  let priceCents = 0;
  let compareAtCents = 0;
  // Ofertas JSON-LD: preço direto, AggregateOffer (low/high) ou
  // priceSpecification.
  for (const o of ldOffers) {
    const p =
      moneyUnknownToCents(o["price"]) ||
      moneyUnknownToCents(o["lowPrice"]) ||
      moneyUnknownToCents(
        (o["priceSpecification"] as Record<string, unknown> | undefined)?.["price"],
      );
    if (p > 0 && (priceCents === 0 || p < priceCents)) priceCents = p;
    const high = moneyUnknownToCents(o["highPrice"]);
    if (high > compareAtCents) compareAtCents = high;
    const list = moneyUnknownToCents(o["listPrice"]);
    if (list > compareAtCents) compareAtCents = list;
    if (!currency) currency = jsonLdText(o["priceCurrency"]).toUpperCase().slice(0, 3);
  }
  if (priceCents === 0) {
    priceCents =
      parseMoneyToCents(
        firstMeta(meta, ["product:price:amount", "og:price:amount"]),
      ) || parseMoneyToCents(microdataValue(html, "price"));
  }
  if (priceCents === 0) {
    const pricePatterns = [
      /"price"\s*:\s*"?([\d]{1,6}[.,]\d{2})"?/,
      /"salePrice"\s*:\s*\{[^}]*?"value"\s*:\s*"?([\d]{1,6}[.,]\d{2})/,
      /"discountPrice"\s*:\s*"?([\d]{1,6}[.,]\d{2})/,
      /itemprop="price"[^>]*content="([\d]{1,6}[.,]\d{2})"/i,
      /(?:R\$|US\$)\s*([\d]{1,3}(?:[.\s]\d{3})*,\d{2}|[\d]{1,6}[.,]\d{2})/,
    ];
    for (const p of pricePatterns) {
      const m = html.match(p);
      if (m?.[1]) {
        priceCents = parseMoneyToCents(m[1]);
        if (priceCents > 0) break;
      }
    }
  }
  if (compareAtCents === 0) {
    compareAtCents = parseMoneyToCents(
      firstMeta(meta, ["product:original_price:amount", "og:original_price:amount"]),
    );
  }
  if (compareAtCents === 0) {
    const comparePatterns = [
      /"(?:listPrice|oldPrice|wasPrice|originalPrice|regularPrice|compareAtPrice)"\s*:\s*"?([\d]{1,6}[.,]\d{2})"?/,
      /<s[^>]*>\s*(?:R\$|US\$|\$)?\s*([\d]{1,6}[.,]\d{2})\s*<\/s>/i,
      /<del[^>]*>\s*(?:R\$|US\$|\$)?\s*([\d]{1,6}[.,]\d{2})\s*<\/del>/i,
    ];
    for (const p of comparePatterns) {
      const m = html.match(p);
      if (m?.[1]) {
        const v = parseMoneyToCents(m[1]);
        if (v > priceCents) {
          compareAtCents = v;
          break;
        }
      }
    }
  }

  // ---- Variações ---------------------------------------------------------------
  const rawGroups: RawVariationGroup[] = [];
  // a) JSON-LD hasVariant (ProductGroup) e ofertas nomeadas.
  const hasVariant = productLd?.["hasVariant"];
  const variantList = Array.isArray(hasVariant)
    ? hasVariant
    : hasVariant
      ? [hasVariant]
      : [];
  if (variantList.length >= 2) {
    const variesByRaw = productLd?.["variesBy"];
    const variesBy = (Array.isArray(variesByRaw) ? variesByRaw : [variesByRaw])
      .map((v) => jsonLdText(v).split("/").pop() ?? "")
      .filter(Boolean);
    const groupName =
      variesBy.length === 1
        ? cleanText(variesBy[0] ?? "").replace(/\b\w/g, (c) => c.toUpperCase())
        : "Opções";
    const options: RawVariationOption[] = [];
    for (const v of variantList) {
      if (typeof v !== "object" || v === null) continue;
      const rec = v as Record<string, unknown>;
      const label = cleanText(
        jsonLdText(rec["color"]) ||
          jsonLdText(rec["size"]) ||
          jsonLdText(rec["name"]),
      );
      if (!label || options.some((o) => o.label.toLowerCase() === label.toLowerCase()))
        continue;
      const vOffers = rec["offers"];
      const vOffer = Array.isArray(vOffers)
        ? (vOffers[0] as Record<string, unknown> | undefined)
        : (vOffers as Record<string, unknown> | undefined);
      const vPrice = moneyUnknownToCents(vOffer?.["price"]);
      const vImg = rec["image"];
      const photo = abs(
        typeof vImg === "string"
          ? vImg
          : jsonLdText((vImg as Record<string, unknown> | undefined)?.["url"]),
      );
      options.push({ label: label.slice(0, 80), priceCents: vPrice, photo });
    }
    if (options.length >= 2) rawGroups.push({ name: groupName || "Opções", options });
  }
  // b) JSON embutido estilo Shopify.
  const embedded = extractEmbeddedVariants(html);
  if (rawGroups.length === 0 && embedded.groups.length > 0) {
    for (const g of embedded.groups) {
      rawGroups.push({
        name: g.name,
        options: g.options.map((o) => ({
          ...o,
          photo: o.photo ? abs(o.photo.startsWith("//") ? `https:${o.photo}` : o.photo) : "",
        })),
      });
    }
    if (priceCents === 0 && embedded.minPriceCents > 0) {
      priceCents = embedded.minPriceCents;
    }
    if (compareAtCents === 0 && embedded.compareAtCents > priceCents) {
      compareAtCents = embedded.compareAtCents;
    }
  }
  // c) WooCommerce (data-product_variations, com preco e foto).
  if (rawGroups.length === 0) {
    rawGroups.push(...extractWooVariations(html, abs));
  }
  // d) Selects/radios visíveis.
  if (rawGroups.length === 0) {
    rawGroups.push(...extractHtmlVariations(html));
  }
  // Foto de variacao que nao esta na galeria entra na galeria tambem.
  for (const g of rawGroups) {
    for (const o of g.options) {
      o.label = swapStore(o.label);
      if (o.photo) pushPhoto(o.photo);
    }
    g.name = swapStore(g.name);
  }
  // Preço base = menor preço de variação, se a página não deu preço.
  if (priceCents === 0) {
    const variantPrices = rawGroups.flatMap((g) =>
      g.options.map((o) => o.priceCents).filter((p) => p > 0),
    );
    if (variantPrices.length > 0) priceCents = Math.min(...variantPrices);
  }
  const variations: Variation[] = rawGroups.slice(0, 4).map((g) => ({
    name: g.name.slice(0, 60),
    options: g.options.slice(0, 40).map((o) => ({
      label: o.label,
      // Acréscimo em relação ao preço base (0 = mesmo preço).
      priceDeltaCents:
        o.priceCents > 0 && priceCents > 0 ? o.priceCents - priceCents : 0,
      photo: o.photo && !isJunkImageUrl(o.photo) ? o.photo : "",
    })),
  }));
  if (!currency && priceCents > 0) {
    currency =
      html.match(/"currency"\s*:\s*"([A-Z]{3})"/)?.[1]?.toUpperCase() ?? "";
  }
  if (compareAtCents > 0 && compareAtCents <= priceCents) compareAtCents = 0;
  if (priceCents === 0)
    notes.push("preço não encontrado automaticamente — ajuste no Admin antes de publicar");
  if (currency && currency !== "BRL") {
    notes.push(
      `preço lido em ${currency} na página de origem — confira o preço de venda no Admin`,
    );
  }

  // ---- Nota, contagem e avaliações individuais --------------------------------
  const agg = (productLd?.["aggregateRating"] ?? null) as Record<
    string,
    unknown
  > | null;
  const rating =
    jsonLdText(agg?.["ratingValue"]) ||
    microdataValue(html, "ratingValue") ||
    (html.match(/"ratingValue"\s*:\s*"?([\d.]+)"?/)?.[1] ?? "");
  const countRaw =
    jsonLdText(agg?.["reviewCount"]) ||
    jsonLdText(agg?.["ratingCount"]) ||
    microdataValue(html, "reviewCount") ||
    microdataValue(html, "ratingCount") ||
    (html.match(/"reviewCount"\s*:\s*"?(\d+)"?/)?.[1] ??
      html.match(/"ratingCount"\s*:\s*"?(\d+)"?/)?.[1] ??
      "");
  const reviewsCount = countRaw ? Number.parseInt(countRaw, 10) || 0 : 0;
  const importedReviews: ImportedReview[] = [];
  let discardedReviews = 0;
  const pushReview = (raw: ImportedReview) => {
    if (importedReviews.length >= 50) return;
    if (!raw.name && !raw.body) return;
    // Nome da loja de origem citado na avaliacao vira VF Shop; so
    // descarta a avaliacao que EXISTE so para citar/propagandear a
    // loja de origem (sem falar do produto). As que entram ficam
    // editaveis uma a uma no editor (nome, nota, data, comentario,
    // foto, video) e as datas da para ajustar no editor ou pelo
    // Assistente ("organiza as avaliacoes... recentes em cima").
    const r: ImportedReview = {
      ...raw,
      name: swapStore(raw.name),
      body: swapStore(raw.body),
    };
    const semLoja = normalizeForMatch(
      r.body.replace(/vf shop/gi, " "),
    );
    if (
      mentionsStore(`${raw.name} ${raw.body}`, storeTerms) &&
      (semLoja.length < 25 ||
        (r.body.length < 90 &&
          /(comprei na|compre na|loja otima|loja excelente|recomendo a loja|entrega da loja|atendimento da loja)/i.test(
            normalizeForMatch(r.body),
          )))
    ) {
      discardedReviews++;
      return;
    }
    const key = `${r.name.toLowerCase()}|${r.body.slice(0, 60).toLowerCase()}`;
    if (
      importedReviews.some(
        (x) => `${x.name.toLowerCase()}|${x.body.slice(0, 60).toLowerCase()}` === key,
      )
    )
      return;
    importedReviews.push(r);
  };
  const ldReviews = productLd?.["review"];
  const ldReviewList = [
    ...(Array.isArray(ldReviews) ? ldReviews : ldReviews ? [ldReviews] : []),
    ...bundle.reviews,
  ];
  for (const r of ldReviewList) {
    if (typeof r !== "object" || r === null) continue;
    const rev = r as Record<string, unknown>;
    const author = rev["author"];
    const name =
      typeof author === "string"
        ? author
        : jsonLdText((author as Record<string, unknown> | undefined)?.["name"]);
    const ratingObj = rev["reviewRating"];
    const rRating =
      typeof ratingObj === "object" && ratingObj !== null
        ? Number.parseFloat(jsonLdText((ratingObj as Record<string, unknown>)["ratingValue"]))
        : Number.parseFloat(jsonLdText(rev["ratingValue"]));
    const body = cleanText(
      jsonLdText(rev["reviewBody"]) || jsonLdText(rev["description"]),
    );
    if (!name && !body) continue;
    const mediaRaw = rev["image"];
    const mediaList = Array.isArray(mediaRaw)
      ? mediaRaw
      : mediaRaw
        ? [mediaRaw]
        : [];
    let photoUrl = "";
    for (const media of mediaList) {
      const u =
        typeof media === "string"
          ? media
          : jsonLdText((media as Record<string, unknown> | undefined)?.["url"]) ||
            jsonLdText(
              (media as Record<string, unknown> | undefined)?.["contentUrl"],
            );
      if (u) {
        photoUrl = u;
        break;
      }
    }
    const revVideo = rev["video"];
    const revVideoUrl =
      typeof revVideo === "string"
        ? revVideo
        : jsonLdText(
            (revVideo as Record<string, unknown> | undefined)?.["contentUrl"],
          );
    pushReview({
      name: cleanText(name) || "Cliente do fornecedor",
      rating: Number.isFinite(rRating) && rRating > 0 ? rRating : 0,
      title: "",
      body: body.slice(0, 1000),
      titleEn: "",
      bodyEn: "",
      titleEs: "",
      bodyEs: "",
      photoUrl: photoUrl ? abs(photoUrl) : "",
      videoUrl:
        revVideoUrl && /\.(mp4|webm|mov)(\?|#|$)/i.test(revVideoUrl)
          ? abs(revVideoUrl)
          : "",
      date: jsonLdText(rev["datePublished"]),
    });
  }
  // Avaliações em microdata (itemtype Review) complementam o JSON-LD.
  {
    const reviewBlockRe =
      /itemtype=["'][^"']*\/Review["'][\s\S]{0,3000}?(?=itemtype=["'][^"']*\/Review["']|<\/body>)/gi;
    let rm: RegExpExecArray | null;
    while ((rm = reviewBlockRe.exec(html)) !== null && importedReviews.length < 50) {
      const block = rm[0];
      const name = microdataValue(block, "author") || microdataValue(block, "name");
      const body = cleanText(microdataValue(block, "reviewBody"));
      if (!body) continue;
      const rRating = Number.parseFloat(microdataValue(block, "ratingValue"));
      const photoRaw =
        microdataValue(block, "image") ||
        (block.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? "");
      pushReview({
        name: name || "Cliente do fornecedor",
        rating: Number.isFinite(rRating) && rRating > 0 ? rRating : 0,
        title: "",
      body: body.slice(0, 1000),
      titleEn: "",
      bodyEn: "",
      titleEs: "",
      bodyEs: "",
        photoUrl: photoRaw ? abs(decodeEntities(photoRaw)) : "",
        videoUrl: "",
        date: microdataValue(block, "datePublished"),
      });
    }
  }
  // Avaliações visíveis no HTML (blocos com classe/id de review,
  // avaliação ou comentário) quando a página as expõe ao servidor.
  // Conservador: exige texto de verdade e não repete o que já veio.
  {
    const blockRe =
      /<(?:div|li|article)[^>]+(?:id|class)=["'][^"']*(?:review|avaliac|comentario|depoimento)[^"']*["'][^>]*>([\s\S]{0,4000}?)(?=<(?:div|li|article)[^>]+(?:id|class)=["'][^"']*(?:review|avaliac|comentario|depoimento)[^"']*["']|<\/body>)/gi;
    let bm: RegExpExecArray | null;
    let scanned = 0;
    while ((bm = blockRe.exec(html)) !== null && scanned < 120) {
      scanned++;
      if (importedReviews.length >= 50) break;
      const block = bm[1] ?? "";
      if (
        /(count|summary|snapshot|filter|sort|histogram|header|footer|form|button|write|average|recommend)/i.test(
          bm[0].slice(0, 200),
        )
      )
        continue;
      const text = htmlFragmentToText(block);
      if (text.length < 25 || text.length > 1500) continue;
      // Nota: aria-label "4 de 5", "4.5 out of 5" ou estrelas cheias.
      let rRating = 0;
      const aria = block.match(
        /aria-label=["'][^"']*?(\d(?:[.,]\d)?)\s*(?:de|out of|\/of)\s*5/i,
      );
      if (aria?.[1]) rRating = Number.parseFloat(aria[1].replace(",", "."));
      if (!rRating) {
        const stars = (block.match(/★/g) ?? []).length;
        if (stars >= 1 && stars <= 5) rRating = stars;
      }
      // Autor: elemento com classe author/nome/cliente, ou "por Nome".
      const authorMatch =
        block.match(
          /<(?:span|div|p|strong|b)[^>]+(?:class|id)=["'][^"']*(?:author|nome|cliente|reviewer|usuario)[^"']*["'][^>]*>([\s\S]{0,120}?)<\//i,
        )?.[1] ?? "";
      const author = cleanText(authorMatch.replace(/<[^>]+>/g, " ")).slice(0, 60);
      const dateMatch =
        block.match(/\b(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\b/)?.[1] ?? "";
      // Corpo: texto sem autor/data/nota soltos nas pontas.
      let body = text;
      if (author && body.startsWith(author)) body = body.slice(author.length).trim();
      body = body
        .replace(/^★+\s*/, "")
        .replace(/^(\d(?:[.,]\d)?\s*(?:de|out of)\s*5)\s*/i, "")
        .trim();
      if (body.length < 15) continue;
      // Resumo/filtro/ordenação do widget de avaliações não é avaliação.
      if (
        /(based on \d+ reviews|rating snapshot|highest rated|most recent|average ratings|would recommend|write a review|ordenar por|filtrar|avaliações verificadas|ver todas)/i.test(
          body,
        )
      )
        continue;
      // Sem autor e sem nota, provavelmente é pedaço de interface.
      if (!author && !(rRating > 0)) continue;
      const photoRaw =
        block.match(/<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp|gif)[^"']*)["']/i)?.[1] ??
        "";
      const videoRaw =
        block.match(/<(?:video|source)[^>]+src=["']([^"']+\.(?:mp4|webm|mov)[^"']*)["']/i)?.[1] ??
        "";
      pushReview({
        name: author || "Cliente do fornecedor",
        rating: Number.isFinite(rRating) && rRating > 0 ? rRating : 0,
        title: "",
      body: body.slice(0, 1000),
      titleEn: "",
      bodyEn: "",
      titleEs: "",
      bodyEs: "",
        photoUrl:
          photoRaw && !isJunkImageUrl(abs(decodeEntities(photoRaw)))
            ? abs(decodeEntities(photoRaw))
            : "",
        videoUrl: videoRaw ? abs(decodeEntities(videoRaw)) : "",
        date: dateMatch,
      });
    }
  }
  // Avaliações em JSON embutido (apps de avaliação e páginas que
  // montam a seção via JavaScript com dados já na página).
  if (importedReviews.length < 50) {
    for (const r of extractEmbeddedJsonReviews(html, abs)) pushReview(r);
  }
  if (importedReviews.length > 0) {
    notes.push(`${importedReviews.length} avaliação(ões) individual(is) importada(s)`);
  } else {
    notes.push(
      "nenhuma avaliação individual exposta nesta página — a seção de avaliações nasce vazia e editável no editor (avaliação não se inventa)",
    );
  }
  if (discardedReviews > 0) {
    notes.push(
      `${discardedReviews} avaliação(ões) descartada(s) por ser só propaganda da loja de origem`,
    );
  }
  const reviewMediaCount = importedReviews.filter(
    (r) => r.photoUrl || r.videoUrl,
  ).length;
  if (importedReviews.length > 0) {
    notes.push(
      `${importedReviews.length} avaliação(ões) editável(is) uma a uma no editor, ${reviewMediaCount} com foto/vídeo — datas ajustáveis no editor ou pelo Assistente`,
    );
  }

  // ---- Características -----------------------------------------------------------
  const specs: SpecItem[] = [];
  const seenSpec = new Set<string>();
  const pushSpec = (label: string, value: string) => {
    const l = cleanText(label);
    const v = swapStore(cleanText(value));
    if (!l || !v || l.length > 80 || v.length > 200) return;
    const key = `${l.toLowerCase()}|${v.toLowerCase()}`;
    if (seenSpec.has(key)) return;
    seenSpec.add(key);
    if (specs.length < 50) specs.push({ label: l, value: v });
  };
  if (cleanBrand) pushSpec("Marca", cleanBrand);
  if (category) pushSpec("Categoria", category);
  if (sku) pushSpec("SKU", sku);
  const ldProps = productLd?.["additionalProperty"];
  const ldPropList = Array.isArray(ldProps) ? ldProps : ldProps ? [ldProps] : [];
  for (const p of ldPropList) {
    if (typeof p !== "object" || p === null) continue;
    const prop = p as Record<string, unknown>;
    pushSpec(jsonLdText(prop["name"]), jsonLdText(prop["value"]));
  }
  // Atributos soltos do JSON-LD que são característica do produto.
  const ldAttrLabels: Record<string, string> = {
    color: "Cor",
    material: "Material",
    model: "Modelo",
    weight: "Peso",
    height: "Altura",
    width: "Largura",
    depth: "Profundidade",
  };
  for (const [key, label] of Object.entries(ldAttrLabels)) {
    const v = productLd?.[key];
    const text =
      typeof v === "string" || typeof v === "number"
        ? jsonLdText(v)
        : jsonLdText((v as Record<string, unknown> | undefined)?.["value"]);
    if (text) pushSpec(label, text);
  }
  for (const s of extractSpecTables(html)) pushSpec(s.label, s.value);
  // Listas visíveis "Rótulo: valor" (especificações em <li>).
  const liRe = /<li[^>]*>([\s\S]{0,300}?)<\/li>/gi;
  let lm: RegExpExecArray | null;
  let liScanned = 0;
  while ((lm = liRe.exec(html)) !== null && liScanned < 400) {
    liScanned++;
    const text = cleanText((lm[1] ?? "").replace(/<[^>]+>/g, " "));
    const colon = text.indexOf(":");
    if (colon < 2 || colon > 60) continue;
    const label = text.slice(0, colon);
    const value = text.slice(colon + 1).trim();
    if (!value || value.length > 160) continue;
    if (/(https?|www\.|@)/i.test(value)) continue;
    pushSpec(label, value);
  }
  if (specs.length > 0) notes.push(`${specs.length} característica(s) importada(s)`);

  // ---- Antes e depois --------------------------------------------------------
  const { pair: beforeAfter, unpaired: beforeAfterUnpaired } =
    extractBeforeAfter(html, abs);
  if (beforeAfter) {
    notes.push("antes e depois importado");
    // O par sai das imagens da descrição (ele tem seção própria).
    for (let i = descriptionImages.length - 1; i >= 0; i--) {
      if (
        descriptionImages[i] === beforeAfter.before ||
        descriptionImages[i] === beforeAfter.after
      ) {
        descriptionImages.splice(i, 1);
      }
    }
  } else if (beforeAfterUnpaired) {
    notes.push(
      "imagens de antes/depois sem par seguro ficaram na galeria/descrição — monte o par à mão no editor se quiser",
    );
  }

  // ---- Descricao em blocos NA ORDEM da pagina + FAQ + entrega/garantia ----
  // Fonte mais rica manda: secao visivel, descricao HTML do JSON-LD ou
  // do JSON embutido. Texto e imagem intercalados como na pagina
  // clonada, tudo editavel bloco a bloco no editor visual.
  const orderedSources = [
    { html: section.html, textLen: section.text.length },
    { html: ldDescRaw.includes("<") ? ldDescRaw : "", textLen: ldDescText.length },
    { html: embeddedData.descriptionHtml, textLen: embeddedDescText.length },
  ]
    .filter((x) => x.html && x.textLen > 0)
    .sort((a, b) => b.textLen - a.textLen);
  let descriptionBlocks: DescBlock[] = orderedSources[0]
    ? htmlToOrderedBlocks(orderedSources[0].html, abs)
    : [];
  // Sem HTML rico: a descricao completa vira blocos de texto (sem corte).
  if (descriptionBlocks.length === 0 && description) {
    descriptionBlocks = htmlToOrderedBlocks(
      description
        .split("\n")
        .map((l) => `<p>${l}</p>`)
        .join(""),
      abs,
    );
  }
  // Paragrafos da descricao completa que nao entraram nos blocos
  // (vindos de outra fonte) entram no fim, sem duplicar.
  {
    const inBlocks = normalizeForMatch(
      descriptionBlocks
        .filter((b) => b.type === "text" || b.type === "heading")
        .map((b) => b.content)
        .join(" "),
    );
    for (const para of description.split("\n")) {
      const t = para.trim();
      if (t.length < 40) continue;
      if (inBlocks.includes(normalizeForMatch(t).slice(0, 120))) continue;
      descriptionBlocks.push({ type: "text", content: t.slice(0, 3500) });
    }
  }
  // Imagens da descricao que ficaram fora dos blocos ordenados.
  {
    const inBlocks = new Set(
      descriptionBlocks.filter((b) => b.type === "image").map((b) => b.content),
    );
    for (const img of descriptionImages) {
      if (!inBlocks.has(img)) descriptionBlocks.push({ type: "image", content: img });
    }
  }
  // Videos alem do principal entram como blocos (GIF animado ja entra
  // como imagem, preservando a animacao).
  for (const v of videoUrls.slice(1)) {
    if (!descriptionBlocks.some((b) => b.content === v)) {
      descriptionBlocks.push({ type: "video", content: v });
    }
  }
  // FAQ da pagina (JSON-LD, details/summary e JSON embutido).
  const faqMap = new Map<string, { q: string; a: string }>();
  for (const f of [...bundle.faqs, ...extractHtmlFaqs(html), ...embeddedData.faqs]) {
    const q = swapStore(cleanText(f.q.replace(/<[^>]+>/g, " ")));
    const a = swapStore(htmlFragmentToText(f.a));
    if (q.length < 8 || a.length < 8) continue;
    const key = normalizeForMatch(q);
    if (!faqMap.has(key)) faqMap.set(key, { q, a });
  }
  const faqs = [...faqMap.values()].slice(0, 20);
  const faqBlocks: DescBlock[] = [];
  if (faqs.length > 0) {
    faqBlocks.push({ type: "heading", content: "Perguntas frequentes" });
    for (const f of faqs) {
      faqBlocks.push({
        type: "text",
        content: `${f.q}\n${f.a}`.slice(0, 3500),
      });
    }
    notes.push(`${faqs.length} pergunta(s) frequente(s) importada(s)`);
  }
  // Entrega/frete/garantia/troca que a pagina expoe (nome da loja
  // trocado por VF Shop).
  const infoMap = new Map<string, { title: string; text: string }>();
  for (const info of [...extractInfoSections(html), ...embeddedData.info]) {
    const text = swapStore(info.text);
    if (text.length < 50) continue;
    const key = normalizeForMatch(text.slice(0, 120));
    if (!infoMap.has(key)) infoMap.set(key, { title: swapStore(info.title), text });
  }
  const infoSections = [...infoMap.values()].slice(0, 4);
  const infoBlocks: DescBlock[] = [];
  for (const info of infoSections) {
    infoBlocks.push({ type: "heading", content: info.title.slice(0, 200) });
    infoBlocks.push({ type: "text", content: info.text.slice(0, 3500) });
  }
  if (infoSections.length > 0) {
    notes.push("informações de entrega/garantia da página importadas");
  }
  // Teto de 60 blocos do editor: FAQ e entrega/garantia nao ficam de fora.
  const reserved = faqBlocks.length + infoBlocks.length;
  descriptionBlocks = [
    ...descriptionBlocks.slice(0, Math.max(0, 60 - reserved)),
    ...faqBlocks,
    ...infoBlocks,
  ].slice(0, 60);
  // Nome da loja de origem trocado nos blocos tambem.
  descriptionBlocks = descriptionBlocks.map((b) =>
    b.type === "text" || b.type === "heading"
      ? { ...b, content: swapStore(b.content) }
      : b,
  );
  if (descriptionBlocks.length > 0) {
    notes.push(
      `descrição completa em ${descriptionBlocks.length} bloco(s) editável(is) (${description.length} caracteres)`,
    );
  }
  if (storeReplacements > 0) {
    notes.push(
      `nome da loja de origem trocado por VF Shop em ${storeReplacements} trecho(s)`,
    );
  }
  const gifCount = [...photos, ...descriptionImages].filter((u) =>
    /\.gif(\?|#|$)/i.test(u),
  ).length;
  if (videoUrls.length > 0) {
    notes.push(
      videoUrls.length === 1
        ? "1 vídeo do produto importado"
        : `${videoUrls.length} vídeos do produto importados (principal + descrição)`,
    );
  } else if (hasEmbedVideo) {
    notes.push(
      "o vídeo da página é embed do YouTube/Vimeo e não entra na loja — suba o arquivo do vídeo à mão no editor se quiser",
    );
  }
  if (gifCount > 0) notes.push(`${gifCount} GIF(s) animado(s) importado(s)`);

  return {
    title,
    subtitle,
    description,
    photos,
    priceCents,
    compareAtCents,
    currency,
    rating,
    reviewsCount,
    specs,
    importedReviews,
    category,
    brand,
    sku,
    videoUrl,
    videoUrls,
    gifCount,
    beforeAfter,
    discardedReviews,
    variations,
    descriptionImages,
    descriptionBlocks,
    faqCount: faqs.length,
    infoCount: infoSections.length,
    reviewMediaCount,
    storeReplacements,
    notes,
  };
}


// ---------------------------------------------------------------------------
// Importação do AliExpress — por que o link curto volta vazio, e o que é
// feito para contornar. Testado ao vivo em 2026-12-09: um link curto
// a.aliexpress.com/_xxxx NÃO vai direto à página do produto. A cadeia é:
//   a.aliexpress.com/_xxxx
//     → 302 www.aliexpress.com/item/<id>.html?... (com rastreio de afiliado)
//     → 302 www.aliexpress.us/item/<outro-id>.html?... (adaptação por região:
//        o IP do servidor é visto como EUA, e o ID do produto MUDA)
//     → 302 login.aliexpress.com/sync_cookie_read.htm?xman_goto=... (sincroniza
//        cookies de rastreio) → a conexão é derrubada ou volta uma página de
//        verificação, sem nenhum dado do produto.
// Ou seja: um fetch simples, mesmo seguindo redirecionamentos, morre no meio
// da cadeia ou recebe uma página de bloqueio. Por isso a importação resolve
// o link curto passo a passo (com pote de cookies), usa a URL final, detecta
// página bloqueada, lê o JSON embutido (window.runParams) quando a página
// carrega, tenta a versão móvel e, quando as chaves da API oficial estão
// salvas no Admin, prefere a API. Nada é inventado: sem dados, o produto é
// salvo vazio com a orientação exata do que fazer.
// ---------------------------------------------------------------------------

/** Cabeçalhos de navegador real para a leitura das páginas dos fornecedores. */
const IMPORT_BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
};

type CookieJar = Map<string, string>;

function collectSetCookies(jar: CookieJar, res: Response): void {
  const headers = res.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const list: string[] =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie") as string]
        : [];
  for (const c of list) {
    const pair = c.split(";")[0]?.trim();
    if (!pair) continue;
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) continue;
    jar.set(pair.slice(0, eqIdx).trim(), pair.slice(eqIdx + 1).trim());
  }
}

function cookieHeader(jar: CookieJar): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

const BLOCKED_PAGE_MARKERS = [
  "captcha",
  "x5sec",
  "are you a robot",
  "please verify",
  "human verification",
  "verify you are human",
  "verify you're human",
  "anti-spam",
  "access denied",
  "attention required",
  "sync_cookie_read",
  "login.aliexpress.com",
  "punish",
];

/** Página vazia, de verificação anti-robô ou de login = bloqueada, sem dados. */
export function isBlockedProductHtml(html: string, pageUrl: string): boolean {
  if (!html || html.trim().length < 200) return true;
  try {
    if (new URL(pageUrl).hostname.toLowerCase().startsWith("login."))
      return true;
  } catch {
    /* URL inválida: não bloqueia por isso */
  }
  // Página de produto normal do AliExpress traz os scripts de
  // sincronização de cookies/login embutidos (sync_cookie_read,
  // login.aliexpress.com) — isso NÃO é bloqueio. Se a página traz
  // dados do produto (og:title ou a lista de fotos imagePathList),
  // ela é aproveitável mesmo citando esses marcadores; bloqueio de
  // verdade (captcha, verificação, login) não traz dado nenhum.
  const hasProductData =
    extractMeta(html, "og:title").length > 0 ||
    /"imagePathList"\s*:\s*\[\s*"/.test(html);
  if (hasProductData) return false;
  const lower = html.toLowerCase();
  if (BLOCKED_PAGE_MARKERS.some((m) => lower.includes(m))) return true;
  return false;
}

/** ID do produto na URL final: /item/1234567890123.html (com ou sem www). */
export function extractAliExpressProductId(url: string): string {
  const m = url.match(/\/item\/(\d+)\.html/i);
  return m?.[1] ?? "";
}

type ResolvedImportUrl = {
  finalUrl: string;
  productId: string;
  html: string;
  status: number;
  blocked: boolean;
  hops: number;
  jar: CookieJar;
};

/**
 * Resolve um link (curto ou não) até a URL final, seguindo cada
 * redirecionamento manualmente com pote de cookies — o que o fetch com
 * `redirect: "follow"` não faz direito na cadeia do AliExpress (o passo
 * de sincronização de cookies em login.aliexpress.com precisa dos cookies
 * dos passos anteriores). Se a conexão cair no meio da cadeia, devolve a
 * última URL conhecida (que já traz o ID do produto) em vez de falhar.
 */
export async function resolveImportUrl(startUrl: string): Promise<ResolvedImportUrl> {
  const jar: CookieJar = new Map();
  let current = startUrl;
  let referer = "";
  let html = "";
  let status = 0;
  let hops = 0;
  try {
    for (let hop = 0; hop < 10; hop++) {
      hops = hop + 1;
      const buildHeaders = (withCookies: boolean) => {
        const headers: Record<string, string> = { ...IMPORT_BROWSER_HEADERS };
        if (withCookies && jar.size > 0) headers["Cookie"] = cookieHeader(jar);
        if (referer) {
          headers["Referer"] = referer;
          headers["Sec-Fetch-Site"] = "cross-site";
        }
        return headers;
      };
      let res: Response;
      try {
        res = await fetch(current, {
          headers: buildHeaders(true),
          redirect: "manual",
          signal: AbortSignal.timeout(15_000),
        });
        // Alguns sites (anti-robô) travam/recusam a resposta quando o
        // cookie do redirect é devolvido — tenta de novo sem cookies.
        if (!res.ok && res.status !== 301 && res.status !== 302 &&
            res.status !== 303 && res.status !== 307 && res.status !== 308 &&
            jar.size > 0) {
          jar.clear();
          res = await fetch(current, {
            headers: buildHeaders(false),
            redirect: "manual",
            signal: AbortSignal.timeout(15_000),
          });
        }
      } catch {
        // Conexão derrubada/timeout no meio da cadeia: se havia cookies
        // no pedido, tenta uma vez sem eles antes de desistir.
        if (jar.size === 0) break;
        jar.clear();
        try {
          res = await fetch(current, {
            headers: buildHeaders(false),
            redirect: "manual",
            signal: AbortSignal.timeout(15_000),
          });
        } catch {
          break; // fica com a última URL conhecida
        }
      }
      status = res.status;
      collectSetCookies(jar, res);
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        referer = current;
        try {
          current = new URL(location, current).toString();
        } catch {
          break;
        }
        continue;
      }
      if (res.ok) {
        try {
          html = await res.text();
        } catch {
          html = "";
        }
      }
      break;
    }
  } catch {
    /* qualquer falha inesperada: devolve o que já foi resolvido */
  }
  return {
    finalUrl: current,
    productId: extractAliExpressProductId(current),
    html,
    status,
    blocked: isBlockedProductHtml(html, current),
    hops,
    jar,
  };
}

/** Extrai o objeto JSON que começa em `start` (índice do `{`), respeitando strings e escapes. */
export function extractBalancedJson(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

type AliExpressRunParams = {
  title: string;
  photos: string[];
  priceCents: number;
  compareAtCents: number;
  rating: string;
  reviewsCount: number;
  specs: SpecItem[];
  descriptionUrl: string;
};

/**
 * Lê o JSON embutido que o AliExpress coloca na página do produto
 * (window.runParams): título, fotos, preço, características e avaliação.
 * É a fonte mais completa quando a página carrega — o JSON-LD e os
 * metadados da página do AliExpress costumam vir vazios.
 */
export function parseAliExpressRunParams(html: string): AliExpressRunParams {
  const empty: AliExpressRunParams = {
    title: "",
    photos: [],
    priceCents: 0,
    compareAtCents: 0,
    rating: "",
    reviewsCount: 0,
    specs: [],
    descriptionUrl: "",
  };
  const idx = html.search(/window\.runParams\s*=/i);
  if (idx < 0) return empty;
  const brace = html.indexOf("{", idx);
  if (brace < 0) return empty;
  const jsonText = extractBalancedJson(html, brace);
  if (!jsonText) return empty;
  let root: unknown;
  try {
    root = JSON.parse(jsonText);
  } catch {
    return empty;
  }
  const data = asRecord(asRecord(root)["data"]);
  const titleMod = asRecord(data["titleModule"]);
  const imageMod = asRecord(data["imageModule"]);
  const priceMod = asRecord(data["priceModule"]);
  const specsMod = asRecord(data["specsModule"]);
  const descMod = asRecord(data["descriptionModule"]);
  const feedbackMod = asRecord(data["feedbackModule"]);

  const out: AliExpressRunParams = { ...empty };
  const subject = asString(titleMod["subject"]);
  if (subject) out.title = decodeEntities(subject);

  const imageList = imageMod["imagePathList"];
  if (Array.isArray(imageList)) {
    for (const raw of imageList) {
      if (typeof raw !== "string" || !raw) continue;
      const v = raw.startsWith("//")
        ? `https:${raw}`
        : raw.startsWith("http")
          ? raw
          : "";
      if (v && !out.photos.includes(v) && out.photos.length < 20)
        out.photos.push(v);
    }
  }

  const minAmount = asRecord(priceMod["minAmount"]);
  const minValue = Number(minAmount["value"]);
  if (Number.isFinite(minValue) && minValue > 0)
    out.priceCents = Math.round(minValue * 100);
  const maxAmount = asRecord(priceMod["maxAmount"]);
  const maxValue = Number(maxAmount["value"]);
  if (
    Number.isFinite(maxValue) &&
    maxValue > 0 &&
    maxValue * 100 > out.priceCents
  )
    out.compareAtCents = Math.round(maxValue * 100);

  const props = specsMod["props"];
  if (Array.isArray(props)) {
    const seen = new Set<string>();
    for (const raw of props) {
      if (typeof raw !== "object" || raw === null) continue;
      const p = asRecord(raw);
      const label = asString(p["attrName"]).trim();
      const value = asString(p["attrValue"]).trim();
      if (!label || !value || label.length > 80 || value.length > 200) continue;
      const key = `${label.toLowerCase()}|${value.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (out.specs.length < 30) out.specs.push({ label, value });
    }
  }

  const countRaw = feedbackMod["totalValidNum"];
  const count =
    typeof countRaw === "number"
      ? countRaw
      : Number.parseInt(asString(countRaw), 10);
  if (Number.isFinite(count) && count > 0) out.reviewsCount = count;
  const starRaw = feedbackMod["averageStar"];
  const star = typeof starRaw === "number" ? starRaw : Number.parseFloat(asString(starRaw));
  if (Number.isFinite(star) && star > 0) out.rating = String(star);

  const descUrl = asString(descMod["descriptionUrl"]);
  if (descUrl.startsWith("//")) out.descriptionUrl = `https:${descUrl}`;
  else if (descUrl.startsWith("http")) out.descriptionUrl = descUrl;
  return out;
}

/**
 * Busca a descrição rica do AliExpress (a página do produto só traz o
 * link dela em descriptionModule.descriptionUrl). Melhor esforço: se
 * falhar, a descrição fica vazia e nada é inventado.
 */
export async function fetchAliExpressDescription(
  descUrl: string,
  jar: CookieJar,
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const headers: Record<string, string> = { ...IMPORT_BROWSER_HEADERS };
    if (jar.size > 0) headers["Cookie"] = cookieHeader(jar);
    const res = await fetch(descUrl, {
      headers,
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) return "";
    const html = await res.text();
    const text = decodeEntities(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " "),
    )
      .replace(/\s+/g, " ")
      .trim();
    return text.length > 30 ? text.slice(0, 20000) : "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

type AliExpressApiProduct = {
  title: string;
  photos: string[];
  priceCents: number;
  compareAtCents: number;
  rating: string;
  detailUrl: string;
};

/** Assinatura da API do AliExpress: MD5(segredo + parâmetros ordenados + segredo), em maiúsculas. */
export function aliExpressApiSign(
  params: Record<string, string>,
  secret: string,
): string {
  const concat = Object.keys(params)
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join("");
  return createHash("md5")
    .update(`${secret}${concat}${secret}`, "utf8")
    .digest("hex")
    .toUpperCase();
}

/**
 * API oficial do AliExpress (aliexpress.affiliate.productdetail.get): o
 * caminho confiável quando o dono salvou a chave (app key) e o segredo em
 * Admin → Produto & Loja → Fornecedores. Devolve título, fotos, preço na
 * moeda do mercado e avaliação. Sem chaves, ou se a API falhar, devolve
 * null e a importação cai para a leitura da página.
 */
export async function fetchAliExpressOfficialProduct(
  s: StoreSettings,
  productId: string,
  market: "br" | "intl" | "both",
  language: "auto" | "en" | "es",
  apiBase = "https://api-sg.aliexpress.com/sync",
): Promise<AliExpressApiProduct | null> {
  const appKey = s.suppliers.aliexpress.apiKey.trim();
  const appSecret = s.suppliers.aliexpress.apiSecret.trim();
  if (!appKey || !appSecret || !productId) return null;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const params: Record<string, string> = {
    method: "aliexpress.affiliate.productdetail.get",
    app_key: appKey,
    sign_method: "md5",
    timestamp,
    format: "json",
    v: "2.0",
    product_ids: productId,
    fields:
      "product_id,product_title,product_main_image_url,product_small_image_urls,product_video_url,app_sale_price,app_sale_price_currency,target_sale_price,target_sale_price_currency,target_original_price,target_original_price_currency,original_price,original_price_currency,evaluate_rate,product_detail_url,shop_url",
    target_currency: market === "br" ? "BRL" : "USD",
    target_language: language === "es" ? "ES" : language === "en" ? "EN" : "PT",
  };
  params["sign"] = aliExpressApiSign(params, appSecret);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(apiBase, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: new URLSearchParams(params).toString(),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    const root = asRecord(data);
    if (root["error_response"]) return null;
    const resp = asRecord(root["aliexpress_affiliate_productdetail_get_response"]);
    const result = asRecord(asRecord(resp["resp_result"])["result"]);
    const productsRaw = asRecord(result["products"])["product"];
    const list = Array.isArray(productsRaw)
      ? productsRaw
      : productsRaw
        ? [productsRaw]
        : [];
    const p = asRecord(list[0]);
    if (!p || Object.keys(p).length === 0) return null;
    const title = decodeEntities(asString(p["product_title"]));
    if (!title) return null;
    const photos: string[] = [];
    const main = asString(p["product_main_image_url"]);
    if (main) photos.push(main);
    const small = p["product_small_image_urls"];
    const smallList: unknown[] = Array.isArray(small)
      ? small
      : Array.isArray(asRecord(small)["string"])
        ? (asRecord(small)["string"] as unknown[])
        : [];
    for (const u of smallList) {
      if (typeof u === "string" && u && !photos.includes(u) && photos.length < 20)
        photos.push(u);
    }
    const sale = asString(p["target_sale_price"]) || asString(p["app_sale_price"]);
    const orig =
      asString(p["target_original_price"]) || asString(p["original_price"]);
    const priceCents = parseMoneyToCents(sale);
    let compareAtCents = parseMoneyToCents(orig);
    if (compareAtCents <= priceCents) compareAtCents = 0;
    const ratingNum = Number.parseFloat(asString(p["evaluate_rate"]));
    return {
      title,
      photos,
      priceCents,
      compareAtCents,
      rating:
        Number.isFinite(ratingNum) && ratingNum > 0 ? String(ratingNum) : "",
      detailUrl: asString(p["product_detail_url"]),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

// Semeia as avaliações no primeiro acesso, quando a tabela de
// avaliações está vazia (banco novo, como o Neon no ar). Reutiliza os
// seeds manuais do Admin — todos idempotentes, só inserem o que ainda
// não existe e nunca apagam nem alteram avaliações reais. O guarda
// em memória evita que dois primeiros acessos simultâneos no mesmo
// processo semeiem duas vezes; depois de semeado, a checagem é só
// uma leitura barata (limit 1) por acesso.
let reviewsSeeding: Promise<void> | null = null;
let reviewTranslationsDone = false;
/** Preenche title_en/body_en das avaliações da escova a partir das
 * traduções fiéis em reviews-en.ts (casando pelo título original).
 * Só preenche campo vazio: edição do dono no Admin nunca é
 * sobrescrita e o original em português fica intacto. */
async function ensureReviewTranslations(ctx: Ctx): Promise<void> {
  if (reviewTranslationsDone) return;
  try {
    const db = ctx.db<typeof schema>();
    const rows = await db.select().from(schema.reviews);
    for (const r of rows) {
      const trEn = REVIEW_TRANSLATIONS_EN[r.title];
      const trEs = REVIEW_TRANSLATIONS_ES[r.title];
      const patch: { titleEn?: string; bodyEn?: string; titleEs?: string; bodyEs?: string } = {};
      if (trEn && !r.titleEn) patch.titleEn = trEn.titleEn;
      if (trEn && !r.bodyEn) patch.bodyEn = trEn.bodyEn;
      if (trEs && !r.titleEs) patch.titleEs = trEs.titleEs;
      if (trEs && !r.bodyEs) patch.bodyEs = trEs.bodyEs;
      if (Object.keys(patch).length === 0) continue;
      await db.update(schema.reviews)
        .set(patch)
        .where(eq(schema.reviews.id, r.id));
    }
    reviewTranslationsDone = true;
  } catch { /* tenta de novo no próximo acesso */ }
}
async function ensureReviewsSeeded(ctx: Ctx): Promise<void> {
  if (reviewsSeeding) {
    await reviewsSeeding;
    return;
  }
  reviewsSeeding = (async () => {
    const db = ctx.db<typeof schema>();
    const existing = await db
      .select({ id: schema.reviews.id })
      .from(schema.reviews)
      .limit(1);
    if (existing.length > 0) return;
    await Actions.seedLaunchContent.handler(ctx, {});
    await Actions.seedProgressiveUpdate.handler(ctx, {});
    await Actions.seedReviewsExpansion.handler(ctx, {});
    await Actions.seedReviewVideos.handler(ctx, {});
    await Actions.seedReviewMedia2.handler(ctx, {});
  })();
  try {
    await reviewsSeeding;
  } finally {
    reviewsSeeding = null;
  }
}


// ---------------------------------------------------------------------------
// Página de vendas em inglês do produto importado/clonado (2026-12-14).
//
// Ao importar/clonar, o produto nasce TAMBÉM com o conteúdo em inglês
// (título, subtítulo, descrição, características, variações e blocos)
// para vender na gringa, sem o dono precisar importar duas vezes.
// Como traduz, sem chave de API paga:
// - conteúdo já em inglês: usa como está;
// - português/espanhol: tenta o MyMemory (gratuito, sem chave) com
//   timeout curto e validação da resposta — a cota gratuita é por IP e
//   pode estar esgotada, então QUALQUER falha cai na reserva;
// - reserva honesta: campos em inglês pré-preenchidos com o original
//   (com glossário PT→EN para rótulos curtos comuns, ex.: Cor→Color) e
//   nota na importação avisando para revisar no editor. Nunca inventa
//   tradução e nunca quebra a importação por causa da tradução.
// ---------------------------------------------------------------------------

type DetectedLang = "pt" | "en" | "es" | "unknown";

/** Detecção simples de idioma por palavras comuns e acentos. */
export function detectContentLang(text: string): DetectedLang {
  const t = ` ${text.toLowerCase()} `;
  const count = (words: string[]) =>
    words.reduce((acc, w) => acc + (t.split(` ${w} `).length - 1), 0);
  const pt = count(["de","com","para","sem","elétrica","elétrico","limpeza","cabeças","recarregável","produto","kit","unidades","cor","tamanho","preto","branco","uso","casa","banheiro","cozinha","portátil","potente","garantia"]);
  const en = count(["the","with","for","and","electric","cleaning","rechargeable","portable","set","brush","heads","wireless","waterproof","home","kitchen","bathroom","color","size","black","white","product","use"]);
  const es = count(["con","para","sin","eléctrico","eléctrica","limpieza","recargable","portátil","producto","hogar","baño","cocina","color","tamaño","negro","blanco","uso"]);
  const accentsPt = (text.match(/[ãõçáéíóúâêôà]/gi) ?? []).length;
  const accentsEs = (text.match(/[ñ¡¿]/g) ?? []).length;
  const scorePt = pt * 2 + accentsPt;
  const scoreEs = es * 2 + accentsEs * 3;
  const scoreEn = en * 2;
  const best = Math.max(scorePt, scoreEs, scoreEn);
  if (best === 0) return "unknown";
  if (scoreEn === best && scoreEn > scorePt && scoreEn > scoreEs) return "en";
  if (scoreEs === best && scoreEs > scorePt) return "es";
  return "pt";
}

/** Glossário PT/ES→EN de rótulos curtos comuns (variações e
 * características): tradução determinística, usada quando o serviço
 * gratuito não responde. Só troca a palavra inteira conhecida. */
const LABEL_GLOSSARY: Record<string, string> = {
  cor: "Color", color: "Color", tamanho: "Size", tamaño: "Size",
  modelo: "Model", voltagem: "Voltage", voltaje: "Voltage",
  material: "Material", marca: "Brand", categoria: "Category",
  peso: "Weight", dimensões: "Dimensions", dimensoes: "Dimensions",
  comprimento: "Length", largura: "Width", altura: "Height",
  potência: "Power", potencia: "Power", bateria: "Battery",
  capacidade: "Capacity", quantidade: "Quantity", tipo: "Type",
  preto: "Black", branco: "White", cinza: "Gray", azul: "Blue",
  vermelho: "Red", verde: "Green", rosa: "Pink", amarelo: "Yellow",
  laranja: "Orange", roxo: "Purple", marrom: "Brown", prata: "Silver",
  dourado: "Gold", transparente: "Transparent", pequeno: "Small",
  médio: "Medium", grande: "Large", único: "One size",
  negro: "Black", blanco: "White", gris: "Gray", rojo: "Red",
  amarillo: "Yellow", naranja: "Orange",
};
function glossaryLabel(text: string): string {
  const key = text.trim().toLowerCase();
  return LABEL_GLOSSARY[key] ?? text;
}

/** Uma chamada ao MyMemory (gratuito, sem chave). Devolve "" em qualquer
 * falha: sem rede, timeout, cota esgotada ou resposta inválida. */
async function translateChunkFree(
  text: string,
  source: "pt" | "es",
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6_000);
  try {
    const url =
      "https://api.mymemory.translated.net/get?q=" +
      encodeURIComponent(text) +
      `&langpair=${source}|en`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return "";
    const data = (await res.json()) as {
      responseStatus?: number | string;
      responseData?: { translatedText?: string };
    };
    if (String(data.responseStatus) !== "200") return "";
    const out = (data.responseData?.translatedText ?? "").trim();
    if (!out || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(out))
      return "";
    return out;
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

/** Traduz um texto (quebrando em pedaços de até ~450 caracteres, limite
 * do serviço gratuito). Devolve null se qualquer pedaço falhar — nesse
 * caso o campo inteiro fica com o original, sem meio-termo. */
async function translateTextFree(
  text: string,
  source: "pt" | "es",
): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return "";
  const chunks: string[] = [];
  let rest = clean;
  while (rest.length > 450) {
    let cut = rest.lastIndexOf(". ", 450);
    if (cut < 200) cut = rest.lastIndexOf(" ", 450);
    if (cut < 100) cut = 450;
    chunks.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) chunks.push(rest);
  const out: string[] = [];
  for (const chunk of chunks.slice(0, 12)) {
    const translated = await translateChunkFree(chunk, source);
    if (!translated) return null;
    out.push(translated);
  }
  return out.join(" ");
}

export type EnglishBuildResult = {
  english: EnglishContent;
  /** "ja-ingles" | "traduzido" | "original" (reserva) | "vazio" */
  mode: "ja-ingles" | "traduzido" | "original" | "vazio";
};

/**
 * Monta o conteúdo em inglês a partir do conteúdo importado. Nunca
 * lança: na pior hipótese, devolve o original pré-preenchido.
 * `translate` é injetável para teste local sem rede.
 */
export async function buildEnglishContent(
  input: {
    title: string;
    subtitle: string;
    description: string;
    specs: SpecItem[];
    variations: Variation[];
    descriptionBlocks: z.infer<typeof descBlock>[];
    priceUsdCents: number;
    compareAtUsdCents: number;
  },
  translate: (
    text: string,
    source: "pt" | "es",
  ) => Promise<string | null> = translateTextFree,
): Promise<EnglishBuildResult> {
  const base: EnglishContent = {
    titleEn: input.title,
    subtitleEn: input.subtitle,
    descriptionEn: input.description,
    specsEn: input.specs.map((sp) => ({
      label: glossaryLabel(sp.label),
      value: glossaryLabel(sp.value),
    })),
    variationsEn: input.variations.map((v) => ({
      name: glossaryLabel(v.name),
      options: v.options.map((o) => ({ ...o, label: glossaryLabel(o.label) })),
    })),
    descriptionBlocksEn: input.descriptionBlocks.map((b) => ({ ...b })),
    priceUsdCents: input.priceUsdCents,
    compareAtUsdCents: input.compareAtUsdCents,
  };
  const sample = `${input.title} ${input.subtitle} ${input.description}`.trim();
  if (!sample) return { english: base, mode: "vazio" };
  const lang = detectContentLang(sample);
  if (lang === "en") return { english: base, mode: "ja-ingles" };
  const source: "pt" | "es" = lang === "es" ? "es" : "pt";
  try {
    // Título primeiro: se nem ele traduzir (cota/rede), nem tenta o
    // resto — reserva rápida, sem travar a importação.
    const titleEn = input.title ? await translate(input.title, source) : "";
    if (input.title && !titleEn) return { english: base, mode: "original" };
    const tr = async (text: string): Promise<string> => {
      if (!text.trim()) return text;
      const out = await translate(text, source);
      return out ?? text;
    };
    const english: EnglishContent = {
      ...base,
      titleEn: titleEn || base.titleEn,
      subtitleEn: await tr(input.subtitle),
      descriptionEn: await tr(input.description),
      specsEn: await Promise.all(
        input.specs.map(async (sp) => ({
          label: (await tr(sp.label)) || glossaryLabel(sp.label),
          value: (await tr(sp.value)) || glossaryLabel(sp.value),
        })),
      ),
      variationsEn: await Promise.all(
        input.variations.map(async (v) => ({
          name: (await tr(v.name)) || glossaryLabel(v.name),
          options: await Promise.all(
            v.options.map(async (o) => ({
              ...o,
              label: (await tr(o.label)) || glossaryLabel(o.label),
            })),
          ),
        })),
      ),
      descriptionBlocksEn: await Promise.all(
        input.descriptionBlocks.map(async (b) =>
          b.type === "heading" || b.type === "text"
            ? { ...b, content: await tr(b.content) }
            : { ...b },
        ),
      ),
    };
    return { english, mode: "traduzido" };
  } catch {
    return { english: base, mode: "original" };
  }
}

/** Preço em dólar a partir do preço em R$ e da taxa do Admin
 * (usdRate = R$ por US$ 1; padrão 5,0 — R$ 129,90 = US$ 25,98). */
export function usdFromBrlCents(brlCents: number, usdRate: number): number {
  if (brlCents <= 0 || !(usdRate > 0)) return 0;
  return Math.round(brlCents / usdRate);
}

/**
 * Lê UM produto do fornecedor pelo link e devolve os dados capturados
 * (título, fotos, preço, descrição, características e avaliações) —
 * sem salvar nada. Usado pelo Admin (importProduct, salva em
 * importedProducts) e pelo afiliado (importAffiliateProduct, salva em
 * affiliateImports, só dele). Nunca inventa dados: quando o fornecedor
 * bloqueia a leitura, os campos voltam vazios e a nota diz exatamente
 * o que fazer.
 */
type FetchedSupplierProduct = {
  supplier: string;
  finalUrl: string;
  title: string;
  subtitle: string;
  priceCents: number;
  compareAtCents: number;
  description: string;
  photos: string[];
  rating: string;
  reviewsCount: number;
  specs: SpecItem[];
  importedReviews: ImportedReview[];
  category: string;
  videoUrl: string;
  /** Par antes/depois clonado da página (null = não identificado). */
  beforeAfter: BeforeAfter | null;
  variations: Variation[];
  descriptionImage: string;
  descriptionBlocks: DescBlock[];
  /** Página em inglês gerada na importação + preço em dólar. */
  english: EnglishContent;
  englishMode: EnglishBuildResult["mode"];
  note: string;
};


/** Endpoint publico da loja de origem (Shopify .js / Woo Store API):
 * completa titulo, fotos, preco, variacoes e descricao HTML quando a
 * pagina de vendas monta tudo via JavaScript. Sem login nem chave. */
async function fetchPublicProductEndpoint(pageUrl: string): Promise<{
  title: string;
  photos: string[];
  priceCents: number;
  compareAtCents: number;
  currency: string;
  category: string;
  descriptionHtml: string;
  variations: Variation[];
} | null> {
  let u: URL;
  try {
    u = new URL(pageUrl);
  } catch {
    return null;
  }
  const fetchJson = async (url: string): Promise<unknown> => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(url, {
        headers: { ...IMPORT_BROWSER_HEADERS, accept: "application/json" },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const text = (await res.text()).slice(0, 2_000_000);
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  };
  const shopify = u.pathname.match(/\/products\/([^/?#]+)/);
  if (shopify?.[1]) {
    const data = (await fetchJson(
      `${u.origin}/products/${shopify[1]}.js`,
    )) as Record<string, unknown> | null;
    if (data && typeof data === "object" && (data["title"] || data["variants"])) {
      const images = Array.isArray(data["images"])
        ? (data["images"] as unknown[]).filter(
            (x): x is string => typeof x === "string",
          )
        : [];
      const media = Array.isArray(data["media"]) ? data["media"] : [];
      for (const md of media) {
        const src = jsonLdText((md as Record<string, unknown>)?.["src"]);
        if (src && !images.includes(src)) images.push(src);
      }
      const variants = Array.isArray(data["variants"])
        ? (data["variants"] as Record<string, unknown>[])
        : [];
      const prices = variants
        .map((v) => (typeof v["price"] === "number" ? Math.round(v["price"]) : 0))
        .filter((x) => x > 0);
      const compares = variants
        .map((v) =>
          typeof v["compare_at_price"] === "number"
            ? Math.round(v["compare_at_price"])
            : 0,
        )
        .filter((x) => x > 0);
      const options = Array.isArray(data["options"]) ? data["options"] : [];
      const variations: Variation[] = [];
      const base = prices.length ? Math.min(...prices) : 0;
      options.forEach((opt, gi) => {
        const rec = opt as Record<string, unknown>;
        const name = jsonLdText(rec["name"]) || `Opção ${gi + 1}`;
        const values = Array.isArray(rec["values"]) ? rec["values"] : [];
        const opts = values
          .map((val) => {
            const label = cleanText(String(val ?? ""));
            const match = variants.find(
              (v) => jsonLdText(v[`option${gi + 1}`]) === label,
            );
            const price =
              typeof match?.["price"] === "number"
                ? Math.round(match["price"])
                : 0;
            const feat = match?.["featured_image"] as
              | Record<string, unknown>
              | undefined;
            return {
              label,
              priceDeltaCents: price > 0 && base > 0 ? price - base : 0,
              photo: jsonLdText(feat?.["src"]),
            };
          })
          .filter((o) => o.label && !/^default title$/i.test(o.label));
        if (opts.length >= 2) variations.push({ name, options: opts });
      });
      return {
        title: cleanText(jsonLdText(data["title"])),
        photos: images
          .map((x) => (x.startsWith("//") ? `https:${x}` : x))
          .filter((x) => /\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(x)),
        priceCents: base,
        compareAtCents: compares.length ? Math.max(...compares) : 0,
        currency: "",
        category: cleanText(jsonLdText(data["type"])),
        descriptionHtml:
          typeof data["description"] === "string" ? data["description"] : "",
        variations,
      };
    }
  }
  const woo = u.pathname.match(/\/(?:produto|product)\/([^/?#]+)/);
  if (woo?.[1]) {
    const data = await fetchJson(
      `${u.origin}/wp-json/wc/store/v1/products?slug=${encodeURIComponent(woo[1])}`,
    );
    const first = Array.isArray(data) ? data[0] : null;
    if (first && typeof first === "object") {
      const rec = first as Record<string, unknown>;
      const prices = (rec["prices"] ?? {}) as Record<string, unknown>;
      const minor = Number(prices["currency_minor_unit"] ?? 2);
      const toCents = (v: unknown) => {
        const n = Number.parseInt(String(v ?? ""), 10);
        if (!Number.isFinite(n) || n <= 0) return 0;
        return Math.round(n / Math.pow(10, Math.max(0, minor - 2)));
      };
      const images = Array.isArray(rec["images"])
        ? (rec["images"] as Record<string, unknown>[])
            .map((im) => jsonLdText(im["src"]))
            .filter(Boolean)
        : [];
      const attrs = Array.isArray(rec["attributes"]) ? rec["attributes"] : [];
      const variations: Variation[] = [];
      for (const at of attrs) {
        const arec = at as Record<string, unknown>;
        const terms = Array.isArray(arec["terms"]) ? arec["terms"] : [];
        const opts = terms
          .map((t) => ({
            label: cleanText(jsonLdText((t as Record<string, unknown>)?.["name"])),
            priceDeltaCents: 0,
            photo: "",
          }))
          .filter((o) => o.label);
        if (opts.length >= 2) {
          variations.push({
            name: cleanText(jsonLdText(arec["name"])) || "Opções",
            options: opts,
          });
        }
      }
      const cats = Array.isArray(rec["categories"]) ? rec["categories"] : [];
      return {
        title: cleanText(jsonLdText(rec["name"]).replace(/<[^>]+>/g, " ")),
        photos: images,
        priceCents: toCents(prices["price"]),
        compareAtCents: toCents(prices["regular_price"]),
        currency: jsonLdText(prices["currency_code"]).toUpperCase(),
        category: cleanText(
          jsonLdText((cats[0] as Record<string, unknown>)?.["name"]),
        ),
        descriptionHtml:
          typeof rec["description"] === "string" ? rec["description"] : "",
        variations,
      };
    }
  }
  return null;
}

export async function fetchSupplierProduct(
  s: StoreSettings,
  url: string,
  market: "br" | "intl" | "both",
  language: "auto" | "en" | "es",
  opts: {
    /** Onde completar à mão quando o fornecedor bloquear a leitura. */
    editorHint: string;
    /** Se quem importa pode configurar as chaves da API do fornecedor
     * (só o dono, no Admin); o afiliado tem que pedir para o dono. */
    canConfigureApiKeys: boolean;
  },
): Promise<FetchedSupplierProduct> {
  const supplierGuess = detectSupplier(url);
  // Resolve o link (curto ou não) até a URL final do produto, com
  // pote de cookies — é o passo que faltava para os links curtos
  // a.aliexpress.com, que morrem no meio da cadeia de redirecionamento.
  const resolved = await resolveImportUrl(url);
  const finalUrl = resolved.finalUrl;
  // ID do link que o dono colou manda: a adaptação de região do
  // AliExpress troca o ID no redirect (ex.: .us com outro número) e o
  // fallback canônico tem que tentar o produto original.
  const productId =
    extractAliExpressProductId(url) || resolved.productId;
  // O fornecedor é detectado também na URL final: um link curto de
  // outro encurtador (ex.: bit.ly) só revela o AliExpress depois de
  // resolvido.
  const isAliExpress =
    supplierGuess === "aliexpress" || detectSupplier(finalUrl) === "aliexpress";
  // 1) API oficial do AliExpress primeiro, quando as chaves estão
  // salvas no Admin (Produto & Loja → Fornecedores).
  let apiProduct: AliExpressApiProduct | null = null;
  if (isAliExpress && productId) {
    apiProduct = await fetchAliExpressOfficialProduct(
      s,
      productId,
      market,
      language,
    );
  }
  // 2) Página final do produto. Se ela veio bloqueada/vazia (a cadeia
  // de redirecionamentos às vezes morre no passo de sincronização de
  // cookies do AliExpress) e temos o ID do produto, tenta a URL
  // canônica do produto e depois a versão móvel, que é mais leve.
  let html = resolved.blocked ? "" : resolved.html;
  let pageUrl = finalUrl;
  if (!apiProduct && !html && productId && isAliExpress) {
    for (const candidate of [
      `https://www.aliexpress.com/item/${productId}.html`,
      `https://pt.aliexpress.com/item/${productId}.html`,
      `https://m.aliexpress.com/item/${productId}.html`,
    ]) {
      if (candidate === finalUrl) continue;
      const retry = await resolveImportUrl(candidate);
      if (!retry.blocked && retry.html) {
        html = retry.html;
        pageUrl = retry.finalUrl;
        break;
      }
    }
  }
  const parsed = html
    ? parseProductPage(html.slice(0, 2_000_000), pageUrl)
    : {
        title: "",
        subtitle: "",
        description: "",
        photos: [] as string[],
        priceCents: 0,
        compareAtCents: 0,
        currency: "",
        rating: "",
        reviewsCount: 0,
        specs: [] as SpecItem[],
        importedReviews: [] as ImportedReview[],
        category: "",
        brand: "",
        sku: "",
        videoUrl: "",
        videoUrls: [] as string[],
        gifCount: 0,
        beforeAfter: null as BeforeAfter | null,
        discardedReviews: 0,
        variations: [] as Variation[],
        descriptionImages: [] as string[],
        descriptionBlocks: [] as DescBlock[],
        faqCount: 0,
        infoCount: 0,
        reviewMediaCount: 0,
        storeReplacements: 0,
        notes: [] as string[],
      };
  // 3) JSON embutido da página (window.runParams) preenche — e, para
  // o AliExpress, CORRIGE — o que o JSON-LD/metadados trouxeram: o
  // runParams é onde o AliExpress guarda título, fotos, preço e
  // características quando a página carrega, enquanto o <title> da
  // página é só "AliExpress" e os metadados costumam vir vazios.
  if (html && isAliExpress) {
    const rp = parseAliExpressRunParams(html);
    if (rp.title) parsed.title = rp.title;
    if (rp.photos.length > 0) parsed.photos = rp.photos;
    if (rp.priceCents > 0) parsed.priceCents = rp.priceCents;
    if (rp.compareAtCents > 0) parsed.compareAtCents = rp.compareAtCents;
    if (rp.specs.length > 0) parsed.specs = rp.specs;
    if (rp.rating) parsed.rating = rp.rating;
    if (rp.reviewsCount > 0) parsed.reviewsCount = rp.reviewsCount;
    if (!parsed.description && rp.descriptionUrl) {
      const desc = await fetchAliExpressDescription(
        rp.descriptionUrl,
        resolved.jar,
      );
      if (desc) {
        parsed.description = desc;
        if (parsed.descriptionBlocks.length === 0) {
          parsed.descriptionBlocks = htmlToOrderedBlocks(
            desc
              .split("\n")
              .map((l) => `<p>${l}</p>`)
              .join(""),
            (raw) => {
              try {
                return new URL(raw, pageUrl).toString();
              } catch {
                return "";
              }
            },
          ).slice(0, 60);
        }
      }
    }
  }
  // A API oficial é a fonte mais confiável quando respondeu: título,
  // fotos e preço vêm dela, e descrição/características/avaliações
  // continuam vindo da página, quando a página carregou.
  if (apiProduct) {
    parsed.title = apiProduct.title;
    parsed.photos = apiProduct.photos;
    parsed.priceCents = apiProduct.priceCents;
    parsed.compareAtCents = apiProduct.compareAtCents;
    if (apiProduct.rating) parsed.rating = apiProduct.rating;
    // A API devolve o preço na moeda pedida: BRL no mercado Brasil,
    // USD nos demais (ver target_currency).
    parsed.currency = market === "br" ? "BRL" : "USD";
  }
  // Endpoints publicos da propria loja completam a clonagem quando a
  // pagina e JS: Shopify /products/<handle>.js e WooCommerce Store API.
  // Sem login, sem chave; se nao responder, segue com o que a pagina deu.
  if (!isAliExpress) {
    const extra = await fetchPublicProductEndpoint(finalUrl);
    if (extra) {
      if (!parsed.title && extra.title) parsed.title = extra.title;
      for (const ph of extra.photos) {
        if (!parsed.photos.includes(ph) && parsed.photos.length < 40) {
          parsed.photos.push(ph);
        }
      }
      if (parsed.priceCents === 0 && extra.priceCents > 0) {
        parsed.priceCents = extra.priceCents;
        if (!parsed.currency) parsed.currency = extra.currency;
      }
      if (parsed.compareAtCents === 0 && extra.compareAtCents > parsed.priceCents) {
        parsed.compareAtCents = extra.compareAtCents;
      }
      if (parsed.variations.length === 0 && extra.variations.length > 0) {
        parsed.variations = extra.variations;
      }
      if (!parsed.category && extra.category) parsed.category = extra.category;
      if (extra.descriptionHtml) {
        const extraText = htmlFragmentToText(extra.descriptionHtml);
        if (extraText.length > parsed.description.length) {
          parsed.description = extraText.slice(0, 20000);
          const blocks = htmlToOrderedBlocks(extra.descriptionHtml, (raw) => {
            try {
              return new URL(raw, finalUrl).toString();
            } catch {
              return "";
            }
          });
          if (blocks.length > 0) {
            const tail = parsed.descriptionBlocks.filter(
              (b) =>
                b.type === "heading" &&
                /perguntas frequentes|entrega|garantia/i.test(b.content),
            );
            parsed.descriptionBlocks = [...blocks, ...tail].slice(0, 60);
          }
        }
      }
      parsed.notes.push("dados completados pelo endpoint público da loja de origem");
    }
  }
  const supplier = detectSupplier(finalUrl);
  // Casca vazia do AliExpress: vieram título e/ou fotos, mas sem preço
  // (o resto só carrega no navegador de uma pessoa). A nota diz o que
  // veio e o que completar à mão — nada de "bloqueou a leitura".
  const partialAliExpress =
    isAliExpress &&
    !apiProduct &&
    parsed.priceCents === 0 &&
    (parsed.title.length > 0 || parsed.photos.length > 0);
  const noteParts: string[] = [];
  if (finalUrl !== url) {
    noteParts.push(
      productId
        ? `link curto resolvido para aliexpress.com/item/${productId}.html`
        : "link resolvido para a página final do produto",
    );
  }
  if (apiProduct)
    noteParts.push("importado pela API oficial do AliExpress");
  if (!partialAliExpress && parsed.notes.length > 0)
    noteParts.push(...parsed.notes);
  if (partialAliExpress) {
    const veio: string[] = [];
    if (parsed.title) veio.push("o título");
    if (parsed.photos.length > 0)
      veio.push(`${parsed.photos.length} foto(s)`);
    const falta: string[] = ["o preço"];
    if (!parsed.description) falta.push("a descrição");
    if (parsed.importedReviews.length === 0)
      falta.push("as avaliações (a seção nasce vazia e editável no bloco Avaliações do editor — avaliação não se inventa)");
    noteParts.push(
      `O AliExpress só liberou ${veio.join(" e ")} desta página — o restante só carrega no navegador. Complete ${falta.join(" e ")} à mão ${opts.editorHint} antes de publicar (o produto fica com "Preço em definição" até o preço ser preenchido). ` +
        (opts.canConfigureApiKeys
          ? "Com as chaves da API oficial do AliExpress configuradas em Produto & Loja → Fornecedores, a importação vem completa."
          : "Com as chaves da API oficial do AliExpress configuradas pelo dono da loja, a importação vem completa."),
    );
  }
  if (!partialAliExpress && parsed.photos.length > 0)
    noteParts.push(`${parsed.photos.length} foto(s) importada(s)`);
  // Clone da página de vendas: resume o que foi clonado além do básico
  // e o que a página não expôs (para completar à mão no editor). A
  // página clonada sai sempre no design da VF Shop.
  if (!partialAliExpress && (parsed.title || parsed.photos.length > 0)) {
    const clonado: string[] = [];
    if (parsed.description) clonado.push("descrição");
    if (parsed.descriptionImages.length > 0)
      clonado.push(`${parsed.descriptionImages.length} imagem(ns) da descrição`);
    if (parsed.videoUrl) clonado.push("vídeo do produto");
    if (parsed.variations.length > 0)
      clonado.push(
        `variações (${parsed.variations.map((v) => v.name).join(", ")})`,
      );
    if (parsed.category) clonado.push(`categoria ${parsed.category}`);
    if (clonado.length > 0)
      noteParts.push(`clonado da página: ${clonado.join(", ")}`);
    const falta: string[] = [];
    if (parsed.priceCents === 0) falta.push("o preço");
    if (!parsed.description) falta.push("a descrição");
    if (parsed.photos.length === 0) falta.push("as fotos");
    if (falta.length > 0 && parsed.priceCents === 0)
      noteParts.push(
        `complete ${falta.join(", ")} à mão ${opts.editorHint} antes de publicar (sem preço, o produto fica com "Preço em definição" e o checkout bloqueado)`,
      );
  }
  if (parsed.reviewsCount > 0)
    noteParts.push(
      `${parsed.reviewsCount} avaliações no fornecedor (nota ${parsed.rating || "—"})`,
    );
  // Resumo completo do clone + o que conferir/mudar à mão: preço e
  // título ele ajusta, e foto com logomarca de outra loja ele troca.
  if (!partialAliExpress && (parsed.title || parsed.photos.length > 0)) {
    const veio: string[] = [];
    veio.push(`${parsed.photos.length} foto(s)`);
    if (parsed.videoUrls.length > 0)
      veio.push(`${parsed.videoUrls.length} vídeo(s)`);
    if (parsed.gifCount > 0) veio.push(`${parsed.gifCount} GIF(s)`);
    veio.push(
      parsed.importedReviews.length > 0
        ? `${parsed.importedReviews.length} avaliação(ões) (${parsed.reviewMediaCount} com foto/vídeo, editáveis uma a uma, datas ajustáveis no editor ou pelo Assistente)`
        : "nenhuma avaliação individual exposta na página",
    );
    if (parsed.descriptionBlocks.length > 0)
      veio.push(`${parsed.descriptionBlocks.length} bloco(s) de descrição`);
    if (parsed.specs.length > 0)
      veio.push(`${parsed.specs.length} característica(s)`);
    if (parsed.variations.length > 0)
      veio.push(
        `${parsed.variations.reduce((n, g) => n + g.options.length, 0)} opção(ões) de variação`,
      );
    if (parsed.faqCount > 0) veio.push(`${parsed.faqCount} pergunta(s) frequente(s)`);
    if (parsed.infoCount > 0) veio.push("entrega/garantia da página");
    if (parsed.storeReplacements > 0)
      veio.push(
        `nome da loja de origem já trocado por VF Shop (${parsed.storeReplacements} trecho(s))`,
      );
    if (parsed.discardedReviews > 0)
      veio.push(
        `${parsed.discardedReviews} avaliação(ões) descartada(s) por citar a loja de origem`,
      );
    if (parsed.importedReviews.length === 0 && (isAliExpress || supplier === "shopee"))
      veio.push(
        "avaliações não liberadas pelo site para leitura do servidor — complete à mão no bloco Avaliações do editor se quiser",
      );
    veio.push(
      parsed.beforeAfter
        ? "antes e depois importado"
        : "sem antes/depois identificado na página",
    );
    noteParts.push(`veio de uma vez: ${veio.join(", ")}`);
    noteParts.push(
      `só confira/mude à mão ${opts.editorHint}: o preço de venda, qualquer foto com logomarca de outra loja e o slider de antes/depois`,
    );
  }
  // Sem nenhum dado, a nota tem que dizer EXATAMENTE o que fazer —
  // nunca inventar título, preço, foto ou descrição.
  if (!parsed.title && parsed.photos.length === 0 && parsed.priceCents === 0) {
    if (supplier === "aliexpress") {
      noteParts.push(
        opts.canConfigureApiKeys
          ? "O AliExpress bloqueou a leitura automática desta página. Para importar: abra o link no navegador, copie o endereço completo (aliexpress.com/item/...) e cole aqui; ou configure as chaves da API do AliExpress em Produto & Loja → Fornecedores; ou use o botão “Criar produto manualmente” aqui em Importar e preencha título, preço e fotos à mão."
          : "O AliExpress bloqueou a leitura automática desta página. Para importar: abra o link no navegador, copie o endereço completo (aliexpress.com/item/...) e cole aqui; ou peça para o dono da loja configurar as chaves da API do AliExpress; ou preencha título, preço e fotos à mão no editor do seu painel de afiliado.",
      );
    } else if (supplier === "cj") {
      noteParts.push(
        "A CJ Dropshipping não liberou os dados deste produto para leitura do servidor (a página monta tudo no navegador). Para importar completo: cole o link de uma loja que libere a leitura, ou use o botão “Criar produto manualmente” aqui em Importar e complete título, preço, fotos, descrição e avaliações à mão no editor em blocos — nada foi inventado.",
      );
    } else if (supplier === "shopee") {
      noteParts.push(
        "A Shopee bloqueou a leitura automática desta página (ela exige login para mostrar o produto). Para importar: abra o produto no navegador, copie título, preço, fotos e descrição e use o botão “Criar produto manualmente” aqui em Importar — ou cole o link de outro fornecedor que libere a leitura.",
      );
    } else {
      noteParts.push(
        `não foi possível ler os dados deste link — confira o link ou preencha título, preço e fotos à mão ${opts.editorHint}.`,
      );
    }
  }
  // Preço em dólar do produto: se a página de origem já precificou em
  // US$, esse é o preço em dólar e o preço em R$ é a conversão pela
  // taxa do Admin; se precificou em R$ (ou sem moeda), o dólar é a
  // conversão do R$ (mesma relação da escova: R$ 129,90 = US$ 25,98
  // com a taxa padrão). Editável depois no Admin.
  let priceUsdCents = 0;
  let compareAtUsdCents = 0;
  if (parsed.priceCents > 0 && parsed.currency === "USD") {
    priceUsdCents = parsed.priceCents;
    compareAtUsdCents = parsed.compareAtCents;
    parsed.priceCents = Math.round(parsed.priceCents * s.usdRate);
    parsed.compareAtCents =
      parsed.compareAtCents > 0
        ? Math.round(parsed.compareAtCents * s.usdRate)
        : 0;
  } else {
    priceUsdCents = usdFromBrlCents(parsed.priceCents, s.usdRate);
    compareAtUsdCents = usdFromBrlCents(parsed.compareAtCents, s.usdRate);
  }
  // Página em inglês nasce junto (título/descrição/características/
  // variações/blocos). Nunca quebra a importação: sem tradução, os
  // campos vão pré-preenchidos com o original para revisar no editor.
  const { english, mode: englishMode } = await buildEnglishContent({
    title: parsed.title,
    subtitle: parsed.subtitle,
    description: parsed.description,
    specs: parsed.specs,
    variations: parsed.variations,
    descriptionBlocks: parsed.descriptionBlocks,
    priceUsdCents,
    compareAtUsdCents,
  });
  if (englishMode === "traduzido")
    noteParts.push(
      "página em inglês gerada automaticamente (título e descrição traduzidos) — revise no editor se quiser",
    );
  else if (englishMode === "ja-ingles")
    noteParts.push("conteúdo já em inglês — página para a gringa pronta");
  else if (englishMode === "original")
    noteParts.push(
      "página em inglês criada com o texto original (a tradução automática gratuita não respondeu agora) — traduza/revise os campos em inglês no editor antes de vender para fora",
    );
  return {
    supplier,
    finalUrl,
    title: parsed.title,
    subtitle: parsed.subtitle,
    priceCents: parsed.priceCents,
    compareAtCents: parsed.compareAtCents,
    description: parsed.description,
    photos: parsed.photos,
    rating: parsed.rating,
    reviewsCount: parsed.reviewsCount,
    specs: parsed.specs,
    importedReviews: parsed.importedReviews,
    // Nicho automático: a categoria de origem manda quando ela já
    // indica o nicho; senão título/descrição decidem. O dono troca
    // depois no editor visual, clicando no bloco de categoria.
    category:
      suggestCategorySlug(parsed.category) ||
      suggestCategorySlug(parsed.title, parsed.subtitle, parsed.description) ||
      parsed.category,
    videoUrl: parsed.videoUrl,
    beforeAfter: parsed.beforeAfter,
    variations: parsed.variations,
    descriptionImage: parsed.descriptionImages[0] ?? "",
    descriptionBlocks: parsed.descriptionBlocks,
    english,
    englishMode,
    note: noteParts.join(" · "),
  };
}

// ---------------------------------------------------------------------------
// Assistente de comandos da loja (2026-12-15, pedido do Flavio)
// ---------------------------------------------------------------------------
// Um campozinho de prompt dentro da loja — no Admin (dono) e no painel
// do afiliado — que entende comandos em português e executa usando as
// funções que a loja já tem: importador clonador, avaliações, preços,
// ofertas editáveis e categorias de nicho. NÃO é uma IA externa e não
// usa chave nenhuma: é um interpretador de comandos da própria loja.
//
// Limite importante: o assistente NÃO inventa avaliações de clientes
// fictícias como se fossem reais. Ele importa avaliações reais de um
// link (descartando as que citam a loja de origem, como o importador
// já faz), organiza e data as avaliações importadas/reais que já
// existem no produto. Pedido de avaliações sem link nem fonte recebe
// de volta o pedido do link, sem depoimento inventado.
//
// Segurança: comando do dono (PIN) afeta a loja; comando do afiliado
// (código dele) só afeta a cópia e os produtos dele — nunca a vitrine
// do dono nem outro afiliado. Apagar produto ou avaliações em massa
// exige confirmação explícita no painel (confirm = true).

const assistantResultShape = z.object({
  ok: z.boolean(),
  status: z.enum(["done", "needs_info", "needs_confirmation"]),
  message: z.string(),
  details: z.array(z.string()),
  examples: z.array(z.string()),
});
type AssistantResult = z.infer<typeof assistantResultShape>;
type AssistantActor =
  | { kind: "owner" }
  | { kind: "affiliate"; code: string };

const ASSISTANT_EXAMPLES_OWNER = [
  "importa esse produto https://exemplo.com/produto",
  "importa as avaliações desse link https://exemplo.com/produto para o depilador",
  "organiza as avaliações do depilador com as mais recentes em cima e as antigas embaixo",
  "coloca o preço da escova em 119,90",
  "muda a oferta para Oferta Relâmpago até às 22h",
  "coloca o depilador em Beleza e Cuidados",
  "publica o depilador",
];
const ASSISTANT_EXAMPLES_AFFILIATE = [
  "importa esse produto https://exemplo.com/produto",
  "importa as avaliações desse link https://exemplo.com/produto para o meu depilador",
  "organiza as avaliações do meu depilador com as mais recentes em cima",
  "coloca o meu preço da escova em 139,90",
  "coloca o depilador em Beleza e Cuidados na minha cópia",
];

function assistantDone(message: string, details: string[] = []): AssistantResult {
  return { ok: true, status: "done", message, details, examples: [] };
}
function assistantNeeds(
  message: string,
  examples: string[],
  details: string[] = [],
): AssistantResult {
  return { ok: false, status: "needs_info", message, details, examples };
}
function assistantConfirm(message: string, details: string[] = []): AssistantResult {
  return { ok: false, status: "needs_confirmation", message, details, examples: [] };
}

const normCmd = (v: string): string =>
  normalizeCategoryText(v).replace(/\s+/g, " ").trim();

function extractCommandUrl(command: string): string {
  const m = command.match(/https?:\/\/[^\s"'<>]+/i);
  if (!m) return "";
  return m[0].replace(/[).,;:!?]+$/, "");
}

/** Valor em reais citado no comando ("119,90", "R$ 1.299,90", "119 reais"). */
function parseCommandMoneyCents(command: string): number {
  const text = command.replace(/https?:\/\/[^\s]+/gi, " ");
  const matches = [
    ...text.matchAll(
      /(r\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+,\d{1,2}|\d+\.\d{2}|\d+)(\s*reais)?/gi,
    ),
  ];
  let best = 0;
  for (const m of matches) {
    const raw = m[2] ?? "";
    const strong = Boolean(m[1] || m[3] || /[.,]/.test(raw));
    if (!strong && best > 0) continue;
    const value = Number(raw.replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
    if (Number.isFinite(value) && value > 0) best = Math.round(value * 100);
  }
  return best;
}

/** Valor citado com cara de preço (R$, centavos ou "reais") — número
 * solto no título ("5 em 1") não conta como preço. */
function commandHasStrongMoney(command: string): boolean {
  return /(r\$\s*\d|\d+[.,]\d{1,2}\b|\d+\s*reais\b)/i.test(command);
}

function dateKeyAddDays(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function dateKeyBR(key: string): string {
  const [y, m, d] = key.split("-");
  return d && m && y ? `${d}/${m}/${y}` : key;
}
function parseReviewDateKey(raw: string): string {
  const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = raw.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (br) {
    return `${br[3]}-${(br[2] ?? "").padStart(2, "0")}-${(br[1] ?? "").padStart(2, "0")}`;
  }
  return "";
}

/** Organiza avaliações reais já existentes: mais recentes em cima,
 * antigas embaixo, datas redistribuídas de hoje para trás (uma por
 * dia). Não cria nem altera texto nenhum. Com `spreadMedia`, as
 * avaliações com foto/vídeo são espalhadas perto do topo. */
function organizeReviewList(
  reviews: ImportedReview[],
  spreadMedia: boolean,
): ImportedReview[] {
  const dated = reviews.filter((r) => parseReviewDateKey(r.date)).length;
  let ordered = [...reviews];
  if (dated >= 2) {
    ordered = ordered
      .map((r, i) => ({ r, i, key: parseReviewDateKey(r.date) }))
      .sort((a, b) =>
        a.key && b.key
          ? b.key.localeCompare(a.key) || a.i - b.i
          : a.key
            ? -1
            : b.key
              ? 1
              : a.i - b.i,
      )
      .map((x) => x.r);
  }
  if (spreadMedia) {
    const media = ordered.filter((r) => r.photoUrl || r.videoUrl);
    const text = ordered.filter((r) => !r.photoUrl && !r.videoUrl);
    if (media.length > 0 && text.length > 0) {
      const merged: ImportedReview[] = [];
      let mi = 0;
      let ti = 0;
      while (mi < media.length || ti < text.length) {
        if (mi < media.length) merged.push(media[mi++] as ImportedReview);
        for (let k = 0; k < 3 && ti < text.length; k++) {
          merged.push(text[ti++] as ImportedReview);
        }
      }
      ordered = merged;
    }
  }
  const today = dayKeySP(new Date());
  return ordered.map((r, i) => ({ ...r, date: dateKeyAddDays(today, -i) }));
}

type AssistantTarget = {
  kind: "main" | "catalog" | "draft" | "affiliateImport" | "affiliateCopy";
  id: number;
  slug: string;
  title: string;
  active: boolean;
};

const TITLE_STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "em", "para", "com", "sem", "uma",
  "um", "o", "a", "e", "no", "na", "por", "que", "seu", "sua",
]);
function titleTokens(title: string): string[] {
  return normCmd(title)
    .replace(/[^a-z0-9 ]/g, " ")
    .split(" ")
    .filter((w) => w.length >= 3 && !TITLE_STOPWORDS.has(w));
}

/** Casa o produto citado no comando pelo nome (ex.: "depilador",
 * "escova"). Ambíguo ou não encontrado devolve o motivo, sem chutar. */
function matchAssistantTarget(
  targets: AssistantTarget[],
  commandNorm: string,
): { target: AssistantTarget } | { error: string; candidates: string[] } {
  const cleanCommand = commandNorm.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ");
  const scored = targets
    .map((t) => {
      const tokens = [...new Set(titleTokens(t.title))];
      const hits = tokens.filter((w) =>
        new RegExp(`(^| )${w}( |$)`).test(` ${cleanCommand} `),
      );
      let score = hits.length;
      if (t.slug && cleanCommand.includes(t.slug.replace(/-/g, " "))) score += 3;
      if (t.kind === "main" && /\bescova\b/.test(cleanCommand)) score += 2;
      const longest = hits.reduce((m, w) => Math.max(m, w.length), 0);
      return { t, score, longest, ratio: tokens.length ? hits.length / tokens.length : 0 };
    })
    .filter((x) => x.score > 0 && (x.score >= 2 || x.longest >= 5))
    .sort((a, b) => b.score - a.score || b.ratio - a.ratio);
  const top = scored[0];
  if (!top) {
    return {
      error:
        "Não achei esse produto pelo nome citado. Confira o nome ou cite uma palavra bem própria dele (ex.: “depilador”, “escova”).",
      candidates: targets.slice(0, 8).map((t) => t.title),
    };
  }
  const second = scored[1];
  if (
    second &&
    second.score === top.score &&
    Math.abs(second.ratio - top.ratio) < 0.34 &&
    second.t.title !== top.t.title
  ) {
    return {
      error:
        "Achei mais de um produto com esse nome. Repita o comando citando o título mais completo de um deles:",
      candidates: scored.slice(0, 4).map((x) => x.t.title),
    };
  }
  return { target: top.t };
}

async function assistantTargets(
  ctx: Ctx,
  s: StoreSettings,
  actor: AssistantActor,
): Promise<AssistantTarget[]> {
  const db = ctx.db<typeof schema>();
  if (actor.kind === "affiliate") {
    const own = await db
      .select()
      .from(schema.affiliateImports)
      .where(eq(schema.affiliateImports.affiliateCode, actor.code))
      .limit(100);
    const sellable = await listSellableProducts(ctx, s, false);
    return [
      ...own.map((r) => ({
        kind: "affiliateImport" as const,
        id: r.id,
        slug: r.slug,
        title: r.title,
        active: true,
      })),
      ...sellable.map((p) => ({
        kind: "affiliateCopy" as const,
        id: 0,
        slug: p.slug,
        title: p.title,
        active: true,
      })),
    ];
  }
  const catalog = await db
    .select()
    .from(schema.catalogProducts)
    .orderBy(schema.catalogProducts.sortOrder, desc(schema.catalogProducts.id))
    .limit(500);
  const drafts = await db
    .select()
    .from(schema.importedProducts)
    .orderBy(desc(schema.importedProducts.id))
    .limit(100);
  return [
    {
      kind: "main",
      id: 0,
      slug: MAIN_PRODUCT_SLUG,
      title: s.productTitle,
      active: true,
    },
    ...catalog.map((r) => ({
      kind: "catalog" as const,
      id: r.id,
      slug: r.slug,
      title: r.title,
      active: r.active === 1,
    })),
    // Rascunho já publicado é editado pelo produto da vitrine, não
    // pelo rascunho — fora da lista para não gerar ambiguidade.
    ...drafts
      .filter((r) => r.status !== "publicado")
      .map((r) => ({
        kind: "draft" as const,
        id: r.id,
        slug: "",
        title: r.title,
        active: false,
      })),
  ];
}

/** Grava campos na cópia do afiliado preservando o resto do que ele
 * já personalizou. Só a linha (código dele, slug) é tocada. */
async function upsertAffiliateCopy(
  ctx: Ctx,
  code: string,
  slug: string,
  patch: {
    customPriceCents?: number | null;
    customCategory?: string;
    customImportedReviews?: ImportedReview[];
  },
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.affiliateProducts)
    .where(
      and(
        eq(schema.affiliateProducts.affiliateCode, code),
        eq(schema.affiliateProducts.productSlug, slug),
      ),
    )
    .limit(1);
  const found = rows[0];
  const values = {
    affiliateCode: code,
    productSlug: slug,
    customTitle: found?.customTitle ?? "",
    customDescription: found?.customDescription ?? "",
    customTitleEn: found?.customTitleEn ?? "",
    customDescriptionEn: found?.customDescriptionEn ?? "",
    customPriceCents:
      patch.customPriceCents !== undefined
        ? patch.customPriceCents
        : (found?.customPriceCents ?? null),
    customPhotos: found?.customPhotos ?? "[]",
    customDescriptionImage: found?.customDescriptionImage ?? "",
    customBeforeAfter: found?.customBeforeAfter ?? "",
    customSubtitle: found?.customSubtitle ?? "",
    customSubtitleEn: found?.customSubtitleEn ?? "",
    customCompareAtCents: found?.customCompareAtCents ?? null,
    customPriceUsdCents: found?.customPriceUsdCents ?? null,
    customCompareAtUsdCents: found?.customCompareAtUsdCents ?? null,
    customVideoUrl: found?.customVideoUrl ?? "",
    customBadges: found?.customBadges ?? "[]",
    customCategory:
      patch.customCategory !== undefined
        ? patch.customCategory
        : (found?.customCategory ?? ""),
    customSpecs: found?.customSpecs ?? "[]",
    customSpecsEn: found?.customSpecsEn ?? "[]",
    customVariations: found?.customVariations ?? "[]",
    customVariationsEn: found?.customVariationsEn ?? "[]",
    customDescriptionBlocks: found?.customDescriptionBlocks ?? "[]",
    customDescriptionBlocksEn: found?.customDescriptionBlocksEn ?? "[]",
    customImportedReviews:
      patch.customImportedReviews !== undefined
        ? JSON.stringify(patch.customImportedReviews.slice(0, 200))
        : (found?.customImportedReviews ?? "[]"),
    customQuantityTiers: found?.customQuantityTiers ?? "[]",
    customFreeShipping: found?.customFreeShipping ?? "",
    customCleared: patch.customImportedReviews !== undefined && patch.customImportedReviews.length === 0
      ? JSON.stringify([...new Set([...parseStringList(found?.customCleared ?? "[]"), "importedReviews"])])
      : patch.customImportedReviews !== undefined
        ? JSON.stringify(parseStringList(found?.customCleared ?? "[]").filter((f) => f !== "importedReviews"))
        : (found?.customCleared ?? "[]"),
    paused: found?.paused ?? 0,
    updatedAt: new Date(),
  };
  if (found) {
    await db
      .update(schema.affiliateProducts)
      .set(values)
      .where(eq(schema.affiliateProducts.id, found.id));
  } else {
    await db.insert(schema.affiliateProducts).values(values);
  }
}

/** Avaliações atuais do alvo (lista importada; a escova usa a tabela). */
async function assistantTargetReviews(
  ctx: Ctx,
  actor: AssistantActor,
  target: AssistantTarget,
): Promise<ImportedReview[]> {
  const db = ctx.db<typeof schema>();
  if (target.kind === "catalog") {
    const rows = await db
      .select()
      .from(schema.catalogProducts)
      .where(eq(schema.catalogProducts.id, target.id))
      .limit(1);
    return parseImportedReviews(rows[0]?.importedReviews ?? "[]");
  }
  if (target.kind === "draft") {
    const rows = await db
      .select()
      .from(schema.importedProducts)
      .where(eq(schema.importedProducts.id, target.id))
      .limit(1);
    return parseImportedReviews(rows[0]?.importedReviews ?? "[]");
  }
  if (target.kind === "affiliateImport" && actor.kind === "affiliate") {
    const rows = await db
      .select()
      .from(schema.affiliateImports)
      .where(
        and(
          eq(schema.affiliateImports.id, target.id),
          eq(schema.affiliateImports.affiliateCode, actor.code),
        ),
      )
      .limit(1);
    return parseImportedReviews(rows[0]?.importedReviews ?? "[]");
  }
  if (target.kind === "affiliateCopy" && actor.kind === "affiliate") {
    const overrides = await loadAffiliateOverrides(ctx, actor.code);
    const ov = overrides.get(target.slug);
    const custom = ov?.customImportedReviews ?? [];
    if (custom.length > 0) return custom;
    if (ov?.customCleared.includes("importedReviews")) return [];
    if (target.slug === MAIN_PRODUCT_SLUG) return mainReviewsAsImported(ctx);
    const catalog = await db
      .select()
      .from(schema.catalogProducts)
      .where(eq(schema.catalogProducts.slug, target.slug))
      .limit(1);
    return parseImportedReviews(catalog[0]?.importedReviews ?? "[]");
  }
  return [];
}

async function assistantSaveTargetReviews(
  ctx: Ctx,
  actor: AssistantActor,
  target: AssistantTarget,
  reviews: ImportedReview[],
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const json = JSON.stringify(reviews.slice(0, 200));
  if (target.kind === "catalog") {
    await db
      .update(schema.catalogProducts)
      .set({ importedReviews: json })
      .where(eq(schema.catalogProducts.id, target.id));
  } else if (target.kind === "draft") {
    await db
      .update(schema.importedProducts)
      .set({ importedReviews: json })
      .where(eq(schema.importedProducts.id, target.id));
  } else if (target.kind === "affiliateImport" && actor.kind === "affiliate") {
    await db
      .update(schema.affiliateImports)
      .set({ importedReviews: json })
      .where(
        and(
          eq(schema.affiliateImports.id, target.id),
          eq(schema.affiliateImports.affiliateCode, actor.code),
        ),
      );
  } else if (target.kind === "affiliateCopy" && actor.kind === "affiliate") {
    await upsertAffiliateCopy(ctx, actor.code, target.slug, {
      customImportedReviews: reviews,
    });
  }
}

async function runAssistantCommand(
  ctx: Ctx,
  actor: AssistantActor,
  rawCommand: string,
  confirm: boolean,
): Promise<AssistantResult> {
  const s = await loadSettings(ctx);
  const db = ctx.db<typeof schema>();
  const command = rawCommand.trim();
  const norm = normCmd(command);
  const url = extractCommandUrl(command);
  const examples =
    actor.kind === "owner"
      ? ASSISTANT_EXAMPLES_OWNER
      : ASSISTANT_EXAMPLES_AFFILIATE;
  const targets = await assistantTargets(ctx, s, actor);
  const matchOrAsk = (text: string) => matchAssistantTarget(targets, text);

  // ---- Ajuda -------------------------------------------------------------
  if (/^(ajuda|help|o que voce (faz|consegue)|comandos)\b/.test(norm)) {
    return assistantDone(
      "Eu executo comandos em português aqui dentro da loja. Toque num exemplo, troque o produto/link/valor e aperte Executar.",
      [
        "Importo produto e avaliações reais de um link, organizo as datas das avaliações, mudo preço, categoria e oferta, publico e despublico produto.",
        "Avaliação eu não invento: só importo avaliação real de um link ou organizo as que já existem no produto.",
      ],
    );
  }

  const mentionsReviews = /avalia|depoimento|comentario/.test(norm);
  const wantsOrganize =
    mentionsReviews &&
    /(organiza|ordena|arruma|recentes|antigas|datas|em cima|embaixo)/.test(norm);
  const wantsImportReviews =
    mentionsReviews &&
    (url !== "" || /(importa|traz|pega|busca|copia)/.test(norm));

  // ---- Apagar (exige confirmação) ---------------------------------------
  if (/(apaga|exclui|remove|deleta)/.test(norm) && (mentionsReviews || /produto/.test(norm) || "target" in matchOrAsk(norm))) {
    const m = matchOrAsk(norm);
    if ("error" in m) return assistantNeeds(m.error, examples, m.candidates);
    const target = m.target;
    const what = mentionsReviews ? "todas as avaliações" : "o produto";
    if (target.kind === "main" && !mentionsReviews) {
      return assistantNeeds(
        "A escova é o produto principal da loja e não pode ser apagada pelo assistente.",
        examples,
      );
    }
    if (target.kind === "affiliateCopy") {
      return assistantNeeds(
        "Esse produto é do dono da loja — você só mexe na sua cópia dele (preço, categoria e avaliações da sua cópia). Apagar o produto, só o dono.",
        examples,
      );
    }
    if (!confirm) {
      return assistantConfirm(
        `Tem certeza que quer apagar ${what} de “${target.title}”? Isso não tem desfazer. Toque em Confirmar para apagar mesmo.`,
      );
    }
    if (mentionsReviews) {
      if (target.kind === "main") {
        await db.delete(schema.reviews);
      } else {
        await assistantSaveTargetReviews(ctx, actor, target, []);
      }
      ctx.invalidateQueries();
      return assistantDone(`Apaguei as avaliações de “${target.title}”.`);
    }
    if (target.kind === "catalog") {
      await db
        .delete(schema.catalogProducts)
        .where(eq(schema.catalogProducts.id, target.id));
    } else if (target.kind === "draft") {
      await db
        .delete(schema.importedProducts)
        .where(eq(schema.importedProducts.id, target.id));
    } else if (target.kind === "affiliateImport" && actor.kind === "affiliate") {
      await db
        .delete(schema.affiliateImports)
        .where(
          and(
            eq(schema.affiliateImports.id, target.id),
            eq(schema.affiliateImports.affiliateCode, actor.code),
          ),
        );
    }
    ctx.invalidateQueries();
    return assistantDone(`Apaguei o produto “${target.title}”.`);
  }

  // ---- Avaliações sem fonte: não inventa --------------------------------
  if (
    mentionsReviews &&
    !url &&
    !/(organiza|ordena|arruma)/.test(norm) &&
    (/(\d+)\s*(avalia|depoimento)/.test(norm) ||
      /(coloca|cria|gera|adiciona|inventa|quero|preciso|poe|bota)/.test(norm))
  ) {
    const qty = norm.match(/(\d+)\s*(avalia|depoimento)/)?.[1];
    return assistantNeeds(
      `Avaliação eu não invento${qty ? ` — não consigo criar ${qty} avaliações fictícias` : ""}. Eu importo as avaliações reais de um link e já deixo organizadas, com foto/vídeo quando a página expõe, recentes em cima e antigas embaixo. Cole o link do produto de onde as avaliações vão vir.`,
      [
        "importa as avaliações desse link https://exemplo.com/produto para o depilador",
        "organiza as avaliações do depilador com as mais recentes em cima e as antigas embaixo",
      ],
    );
  }

  // ---- Importar avaliações de um link ------------------------------------
  if (wantsImportReviews) {
    if (!url) {
      return assistantNeeds(
        "Faltou o link de onde as avaliações vão vir. Cole o link do produto junto do comando.",
        [
          "importa as avaliações desse link https://exemplo.com/produto para o depilador",
        ],
      );
    }
    const m = matchOrAsk(norm.replace(normCmd(url), " "));
    if ("error" in m) return assistantNeeds(m.error, examples, m.candidates);
    const target = m.target;
    const fetched = await fetchSupplierProduct(s, url, "both", "auto", {
      editorHint:
        actor.kind === "owner"
          ? "no editor da página do produto"
          : "no editor do seu painel de afiliado",
      canConfigureApiKeys: actor.kind === "owner",
    });
    const incoming = fetched.importedReviews;
    if (incoming.length === 0) {
      return assistantNeeds(
        `Li o link, mas a página não expôs nenhuma avaliação individual para importar (sites como AliExpress e Shopee costumam bloquear essa leitura). Não mudei nada em “${target.title}” e não inventei avaliação. Tente o link de outra página do mesmo produto ou cadastre as avaliações reais no bloco Avaliações do editor.`,
        examples,
        fetched.note ? [fetched.note] : [],
      );
    }
    const qtyWanted = Number(norm.match(/(\d+)\s*(avalia|depoimento)/)?.[1] ?? 0);
    const spreadMedia = /(foto|imagem|midia|video)/.test(norm);
    const organize =
      wantsOrganize || /(organiza|datas|recentes|em cima|embaixo)/.test(norm);
    let added = 0;
    let total = 0;
    let withMedia = 0;
    if (target.kind === "main") {
      const existing = await db.select().from(schema.reviews).limit(500);
      const seen = new Set(
        existing.map((r) => normCmd(`${r.name}|${r.body}`)),
      );
      for (const r of incoming) {
        const key = normCmd(`${r.name}|${r.body}`);
        if (seen.has(key)) continue;
        seen.add(key);
        await db.insert(schema.reviews).values({
          name: r.name.slice(0, 80) || "Cliente",
          rating: Math.min(5, Math.max(1, Math.round(r.rating || 5))),
          title: "",
          body: r.body.slice(0, 2000),
          photoUrl: r.photoUrl,
          videoUrl: r.videoUrl,
          verified: 0,
          createdAt: parseReviewDateKey(r.date)
            ? new Date(`${parseReviewDateKey(r.date)}T12:00:00Z`)
            : new Date(),
        });
        added += 1;
      }
      total = existing.length + added;
      withMedia = incoming.filter((r) => r.photoUrl || r.videoUrl).length;
      if (organize) {
        await organizeMainReviews(ctx, spreadMedia);
      }
    } else {
      const current = await assistantTargetReviews(ctx, actor, target);
      const seen = new Set(current.map((r) => normCmd(`${r.name}|${r.body}`)));
      const fresh = incoming.filter((r) => {
        const key = normCmd(`${r.name}|${r.body}`);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      added = fresh.length;
      let merged = [...fresh, ...current].slice(0, 200);
      merged = organize
        ? organizeReviewList(merged, spreadMedia)
        : merged
            .map((r, i) => ({ r, i, key: parseReviewDateKey(r.date) }))
            .sort((a, b) =>
              a.key && b.key
                ? b.key.localeCompare(a.key) || a.i - b.i
                : a.key
                  ? -1
                  : b.key
                    ? 1
                    : a.i - b.i,
            )
            .map((x) => x.r);
      await assistantSaveTargetReviews(ctx, actor, target, merged);
      total = merged.length;
      withMedia = merged.filter((r) => r.photoUrl || r.videoUrl).length;
    }
    ctx.invalidateQueries();
    const details = [
      `${added} avaliação(ões) nova(s) importada(s) do link; o produto ficou com ${total} no total, ${withMedia} com foto ou vídeo.`,
      "Avaliações que citavam a loja de origem foram descartadas na leitura, como no importador.",
    ];
    if (qtyWanted > total) {
      details.push(
        `Você pediu ${qtyWanted}, mas só existem ${total} avaliações reais disponíveis — o restante eu não invento. Importe de outro link do mesmo produto para somar mais.`,
      );
    }
    if (organize) {
      details.push(
        `Datas organizadas: a mais recente ficou em cima com a data de hoje (${dateKeyBR(dayKeySP(new Date()))}) e as antigas foram descendo embaixo.`,
      );
    }
    return assistantDone(
      `Importei as avaliações reais do link para “${target.title}”.`,
      details,
    );
  }

  // ---- Organizar avaliações existentes -----------------------------------
  if (wantsOrganize) {
    const m = matchOrAsk(norm);
    if ("error" in m) return assistantNeeds(m.error, examples, m.candidates);
    const target = m.target;
    const spreadMedia = /(foto|imagem|midia|video)/.test(norm);
    if (target.kind === "main") {
      const count = await organizeMainReviews(ctx, spreadMedia);
      if (count === 0) {
        return assistantNeeds(
          "A escova ainda não tem avaliações para organizar. Importe de um link ou cadastre no Admin, aba Avaliações.",
          examples,
        );
      }
      ctx.invalidateQueries();
      return assistantDone(
        `Organizei as ${count} avaliações da escova: recentes em cima, antigas embaixo.`,
        [
          `A mais recente ficou com a data de hoje (${dateKeyBR(dayKeySP(new Date()))}) e as datas foram descendo uma por dia. Nenhum texto foi criado ou alterado.`,
        ],
      );
    }
    const current = await assistantTargetReviews(ctx, actor, target);
    if (current.length === 0) {
      return assistantNeeds(
        `“${target.title}” ainda não tem avaliações para organizar. Importe as avaliações reais de um link primeiro.`,
        [
          "importa as avaliações desse link https://exemplo.com/produto para o depilador",
        ],
      );
    }
    const organized = organizeReviewList(current, spreadMedia);
    await assistantSaveTargetReviews(ctx, actor, target, organized);
    ctx.invalidateQueries();
    const withMedia = organized.filter((r) => r.photoUrl || r.videoUrl).length;
    return assistantDone(
      `Organizei as ${organized.length} avaliações de “${target.title}”: recentes em cima, antigas embaixo.`,
      [
        `A primeira ficou com a data de hoje (${dateKeyBR(organized[0]?.date ?? "")}) e a última com ${dateKeyBR(organized[organized.length - 1]?.date ?? "")}.`,
        `${withMedia} avaliação(ões) com foto ou vídeo. Nenhum texto foi criado ou alterado.`,
      ],
    );
  }

  // ---- Importar / clonar produto de um link ------------------------------
  if (
    url &&
    /(importa|clona|traz|adiciona|coloca|cadastra|pega)/.test(norm)
  ) {
    const publishToo = /(e publica|ja publica|publica (ele|tambem|direto))/.test(norm);
    if (actor.kind === "owner") {
      const existing = await db
        .select()
        .from(schema.importedProducts)
        .where(eq(schema.importedProducts.sourceUrl, url))
        .limit(1);
      const isEmpty = (r: ImportedRow) =>
        r.title === "Produto importado (sem título)" &&
        r.priceCents === 0 &&
        parsePhotosJson(r.photos).length === 0;
      if (existing[0] && !isEmpty(existing[0])) {
        return assistantDone(
          `Esse link já estava importado: “${existing[0].title}”. Não dupliquei.`,
          ["Ele está na aba Importar / Vitrine do Admin para revisar e publicar."],
        );
      }
      if (existing[0]) {
        await db
          .delete(schema.importedProducts)
          .where(eq(schema.importedProducts.id, existing[0].id));
      }
      const fetched = await fetchSupplierProduct(s, url, "both", "auto", {
        editorHint: "no editor da página do produto",
        canConfigureApiKeys: true,
      });
      const inserted = await db
        .insert(schema.importedProducts)
        .values({
          supplier: fetched.supplier,
          sourceUrl: fetched.finalUrl,
          title: fetched.title || "Produto importado (sem título)",
          priceCents: fetched.priceCents,
          compareAtCents: fetched.compareAtCents,
          description: fetched.description,
          photos: JSON.stringify(fetched.photos),
          rating: fetched.rating,
          reviewsCount: fetched.reviewsCount,
          status: "importado",
          note: fetched.note,
          market: "both",
          language: "auto",
          specs: JSON.stringify(fetched.specs),
          descriptionImage: fetched.descriptionImage,
          beforeAfter: fetched.beforeAfter
            ? JSON.stringify(fetched.beforeAfter)
            : "",
          importedReviews: JSON.stringify(fetched.importedReviews),
          subtitle: fetched.subtitle,
          category: fetched.category,
          videoUrl: fetched.videoUrl,
          variations: JSON.stringify(fetched.variations),
          descriptionBlocks: JSON.stringify(fetched.descriptionBlocks),
          titleEn: fetched.english.titleEn,
          subtitleEn: fetched.english.subtitleEn,
          descriptionEn: fetched.english.descriptionEn,
          specsEn: JSON.stringify(fetched.english.specsEn),
          variationsEn: JSON.stringify(fetched.english.variationsEn),
          descriptionBlocksEn: JSON.stringify(
            fetched.english.descriptionBlocksEn,
          ),
          priceUsdCents: fetched.english.priceUsdCents,
          compareAtUsdCents: fetched.english.compareAtUsdCents,
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível salvar o produto importado.");
      const details = [fetched.note].filter(Boolean);
      let publishedSlug = "";
      if (publishToo && row.priceCents > 0) {
        publishedSlug = await publishImportedToCatalog(ctx, toImported(row));
        await db
          .update(schema.importedProducts)
          .set({ status: "publicado" })
          .where(eq(schema.importedProducts.id, row.id));
        details.push(
          `Publiquei na loja: página #/produto/${publishedSlug}, já na categoria e na página inicial.`,
        );
      } else if (publishToo) {
        details.push(
          "Não publiquei ainda porque o produto veio sem preço — defina o preço e peça “publica” de novo.",
        );
      } else {
        details.push(
          "Ele entrou como rascunho na aba Importar / Vitrine. Confira no editor e peça “publica …” quando estiver pronto.",
        );
      }
      ctx.invalidateQueries();
      return assistantDone(`Importei “${row.title}” do link.`, details);
    }
    // Afiliado: importa só para ele.
    const code = actor.code;
    const existing = await db
      .select()
      .from(schema.affiliateImports)
      .where(
        and(
          eq(schema.affiliateImports.affiliateCode, code),
          eq(schema.affiliateImports.sourceUrl, url),
        ),
      )
      .limit(1);
    const isEmptyAff = (r: AffiliateImportRow) =>
      r.title === "Produto importado (sem título)" &&
      r.priceCents === 0 &&
      parsePhotosJson(r.photos).length === 0;
    if (existing[0] && !isEmptyAff(existing[0])) {
      return assistantDone(
        `Esse link já estava importado por você: “${existing[0].title}”. Não dupliquei.`,
      );
    }
    if (existing[0]) {
      await db
        .delete(schema.affiliateImports)
        .where(eq(schema.affiliateImports.id, existing[0].id));
    }
    const fetched = await fetchSupplierProduct(s, url, "both", "auto", {
      editorHint: "no editor do seu painel de afiliado",
      canConfigureApiKeys: false,
    });
    const slug = await uniqueAffiliateImportSlug(
      ctx,
      code,
      fetched.title || "Produto importado",
    );
    const inserted = await db
      .insert(schema.affiliateImports)
      .values({
        affiliateCode: code,
        slug,
        supplier: fetched.supplier,
        sourceUrl: fetched.finalUrl,
        title: fetched.title || "Produto importado (sem título)",
        priceCents: fetched.priceCents,
        compareAtCents: fetched.compareAtCents,
        description: fetched.description,
        photos: JSON.stringify(fetched.photos),
        rating: fetched.rating,
        reviewsCount: fetched.reviewsCount,
        note: fetched.note,
        market: "both",
        language: "auto",
        specs: JSON.stringify(fetched.specs),
        descriptionImage: fetched.descriptionImage,
        beforeAfter: fetched.beforeAfter
          ? JSON.stringify(fetched.beforeAfter)
          : "",
        importedReviews: JSON.stringify(fetched.importedReviews),
        subtitle: fetched.subtitle,
        category: fetched.category,
        videoUrl: fetched.videoUrl,
        variations: JSON.stringify(fetched.variations),
        descriptionBlocks: JSON.stringify(fetched.descriptionBlocks),
        titleEn: fetched.english.titleEn,
        subtitleEn: fetched.english.subtitleEn,
        descriptionEn: fetched.english.descriptionEn,
        specsEn: JSON.stringify(fetched.english.specsEn),
        variationsEn: JSON.stringify(fetched.english.variationsEn),
        descriptionBlocksEn: JSON.stringify(
          fetched.english.descriptionBlocksEn,
        ),
        priceUsdCents: fetched.english.priceUsdCents,
        compareAtUsdCents: fetched.english.compareAtUsdCents,
      })
      .returning();
    const row = inserted[0];
    if (!row) throw new Error("Não foi possível salvar o produto importado.");
    ctx.invalidateQueries();
    return assistantDone(`Importei “${row.title}” para o seu painel.`, [
      fetched.note,
      "Ele é só seu e só vende pelo seu link — não entrou na vitrine do dono.",
    ].filter(Boolean));
  }
  if (/(importa|clona)/.test(norm) && !url) {
    return assistantNeeds(
      "Faltou o link. Cole o link do produto junto do comando.",
      ["importa esse produto https://exemplo.com/produto"],
    );
  }

  // ---- Oferta (só o dono) -------------------------------------------------
  if (/oferta/.test(norm) && /(muda|troca|coloca|cria|ativa|desativa|desliga|liga|renomeia)/.test(norm)) {
    if (actor.kind !== "owner") {
      return assistantNeeds(
        "A oferta da loja quem muda é o dono, no Admin. No seu painel você muda o seu preço, a sua categoria e as avaliações da sua cópia.",
        examples,
      );
    }
    if (/(desliga|desativa|esconde|tira)/.test(norm)) {
      s.offer = { ...s.offer, topBarEnabled: false };
      await saveSettings(ctx, s);
      ctx.invalidateQueries();
      return assistantDone("Desliguei o ledzinho e o cronômetro do topo. As ofertas dentro da página continuam.");
    }
    const nameMatch = command.match(
      /(?:oferta\s+para|para|chama(?:r)?\s+de|nome\s+para)\s+(.+?)(?:\s+at[eé](?=\s|$)|\s+por\s+\d|\s*$)/i,
    );
    const shortMatch = command.match(
      /oferta\s+(.+?)(?:\s+at[eé](?=\s|$)|\s+por\s+\d|\s*$)/i,
    );
    let rawName = (nameMatch?.[1] ?? shortMatch?.[1] ?? "")
      .replace(/^(a|o)\s+/i, "")
      .trim();
    if (rawName && !/^oferta\b/i.test(rawName)) rawName = `Oferta ${rawName}`;
    const offer = { ...s.offer, topBarEnabled: true, showMarquee: true, showOfferBar: true };
    const details: string[] = [];
    if (rawName) {
      offer.namePt = rawName.toUpperCase().slice(0, 120);
      if (normCmd(rawName) === "oferta do dia") {
        offer.nameEn = "DEAL OF THE DAY";
        offer.nameEs = "OFERTA DEL DÍA";
      }
      offer.marqueePt = offer.marqueePt.map((item, i) =>
        i === 0 ? offer.namePt : item,
      );
      details.push(`Nome da oferta: ${offer.namePt}.`);
    }
    const timeMatch = norm.match(/ate (?:as )?(\d{1,2})(?::(\d{2}))?\s*h?\b/);
    const durationMatch = norm.match(/por (\d+)\s*(minutos|min|horas|hora|h)\b/);
    if (/fim do dia|hoje/.test(norm) && !timeMatch) {
      offer.countdownMode = "endOfDay";
      offer.countdownEndsAt = "";
      details.push("Cronômetro até as 23:59 de hoje, reiniciando amanhã.");
    } else if (timeMatch) {
      const hh = Math.min(23, Number(timeMatch[1]));
      const mm = Math.min(59, Number(timeMatch[2] ?? 0));
      const today = dayKeySP(new Date());
      const nowSP = new Date().toLocaleTimeString("en-GB", {
        timeZone: "America/Sao_Paulo",
        hour12: false,
      });
      const passed =
        hh < Number(nowSP.slice(0, 2)) ||
        (hh === Number(nowSP.slice(0, 2)) && mm <= Number(nowSP.slice(3, 5)));
      const day = passed ? dateKeyAddDays(today, 1) : today;
      offer.countdownMode = "fixed";
      offer.countdownEndsAt = `${day}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      details.push(
        `Cronômetro até ${dateKeyBR(day)} às ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} (horário de Brasília).`,
      );
    } else if (durationMatch) {
      const amount = Number(durationMatch[1]);
      const minutes = /hora|h/.test(durationMatch[2] ?? "")
        ? amount * 60
        : amount;
      if (minutes <= 240) {
        offer.countdownMode = "minutes";
        s.countdownMinutes = Math.max(1, minutes);
        details.push(`Cronômetro em ciclo de ${minutes} minutos.`);
      } else {
        const end = new Date(Date.now() + minutes * 60_000);
        const day = dayKeySP(end);
        const hhmm = end.toLocaleTimeString("en-GB", {
          timeZone: "America/Sao_Paulo",
          hour12: false,
        });
        offer.countdownMode = "fixed";
        offer.countdownEndsAt = `${day}T${hhmm.slice(0, 5)}`;
        details.push(
          `Cronômetro até ${dateKeyBR(day)} às ${hhmm.slice(0, 5)} (horário de Brasília).`,
        );
      }
    }
    if (!rawName && !timeMatch && !durationMatch && !/fim do dia|hoje/.test(norm)) {
      return assistantNeeds(
        "Não entendi o nome nem o horário da oferta. Diga o nome e até que horas ela vai.",
        ["muda a oferta para Oferta Relâmpago até às 22h"],
      );
    }
    s.offer = offer;
    await saveSettings(ctx, s);
    ctx.invalidateQueries();
    return assistantDone("Oferta atualizada na loja.", details);
  }

  // ---- Categoria ----------------------------------------------------------
  const categoryByName = s.storeCategories.find((c) =>
    norm.includes(normCmd(c.namePt)),
  );
  if (
    categoryByName ||
    /(categoria|nicho)/.test(norm)
  ) {
    const category =
      categoryByName ??
      s.storeCategories.find(
        (c) => c.slug === suggestCategorySlug(norm.split(/\b(?:em|para|na|no)\b/).pop() ?? ""),
      );
    if (!category) {
      return assistantNeeds(
        "Não achei essa categoria. As categorias da loja são:",
        ["coloca o depilador em Beleza e Cuidados"],
        s.storeCategories.map((c) => c.namePt),
      );
    }
    const withoutCategory = norm.replace(normCmd(category.namePt), " ");
    const m = matchOrAsk(withoutCategory);
    if ("error" in m) return assistantNeeds(m.error, examples, m.candidates);
    const target = m.target;
    if (target.kind === "main") {
      return assistantNeeds(
        "A escova é o produto principal e fica em Casa e Decoração. Categoria pelo assistente vale para os outros produtos.",
        examples,
      );
    }
    if (target.kind === "catalog") {
      await db
        .update(schema.catalogProducts)
        .set({ category: category.slug })
        .where(eq(schema.catalogProducts.id, target.id));
    } else if (target.kind === "draft") {
      await db
        .update(schema.importedProducts)
        .set({ category: category.slug })
        .where(eq(schema.importedProducts.id, target.id));
    } else if (target.kind === "affiliateImport" && actor.kind === "affiliate") {
      await db
        .update(schema.affiliateImports)
        .set({ category: category.slug })
        .where(
          and(
            eq(schema.affiliateImports.id, target.id),
            eq(schema.affiliateImports.affiliateCode, actor.code),
          ),
        );
    } else if (target.kind === "affiliateCopy" && actor.kind === "affiliate") {
      await upsertAffiliateCopy(ctx, actor.code, target.slug, {
        customCategory: category.slug,
      });
    }
    ctx.invalidateQueries();
    return assistantDone(
      `Coloquei “${target.title}” em ${category.namePt}${target.kind === "affiliateCopy" ? " na sua cópia" : ""}.`,
      ["Ele já aparece na fileira dessa categoria na página inicial."],
    );
  }

  // ---- Preço ---------------------------------------------------------------
  if (/(preco|valor|custa|vende por)/.test(norm) || (/(coloca|muda|troca|poe|bota|deixa)/.test(norm) && commandHasStrongMoney(command))) {
    const cents = parseCommandMoneyCents(command);
    if (cents <= 0) {
      return assistantNeeds(
        "Faltou o valor. Diga o preço novo junto do comando.",
        ["coloca o preço da escova em 119,90"],
      );
    }
    const m = matchOrAsk(norm);
    if ("error" in m) return assistantNeeds(m.error, examples, m.candidates);
    const target = m.target;
    if (target.kind === "main") {
      const before = s.priceCents;
      s.priceCents = cents;
      await saveSettings(ctx, s);
      ctx.invalidateQueries();
      return assistantDone(
        `Preço da escova atualizado: de ${formatBRL(before / 100)} para ${formatBRL(cents / 100)}.`,
      );
    }
    if (target.kind === "catalog") {
      await db
        .update(schema.catalogProducts)
        .set({
          priceCents: cents,
          priceUsdCents: usdFromBrlCents(cents, s.usdRate),
        })
        .where(eq(schema.catalogProducts.id, target.id));
    } else if (target.kind === "draft") {
      await db
        .update(schema.importedProducts)
        .set({
          priceCents: cents,
          priceUsdCents: usdFromBrlCents(cents, s.usdRate),
        })
        .where(eq(schema.importedProducts.id, target.id));
    } else if (target.kind === "affiliateImport" && actor.kind === "affiliate") {
      await db
        .update(schema.affiliateImports)
        .set({
          priceCents: cents,
          priceUsdCents: usdFromBrlCents(cents, s.usdRate),
        })
        .where(
          and(
            eq(schema.affiliateImports.id, target.id),
            eq(schema.affiliateImports.affiliateCode, actor.code),
          ),
        );
    } else if (target.kind === "affiliateCopy" && actor.kind === "affiliate") {
      await upsertAffiliateCopy(ctx, actor.code, target.slug, {
        customPriceCents: cents,
      });
      ctx.invalidateQueries();
      return assistantDone(
        `Seu preço de “${target.title}” agora é ${formatBRL(cents / 100)} no seu link.`,
        ["O preço do dono não mudou — só a sua cópia."],
      );
    }
    ctx.invalidateQueries();
    return assistantDone(
      `Preço de “${target.title}” atualizado para ${formatBRL(cents / 100)}.`,
    );
  }

  // ---- Publicar / despublicar ---------------------------------------------
  const wantsUnpublish = /(despublica|tira do ar|pausa|desativa|esconde)/.test(norm);
  const wantsPublish =
    !wantsUnpublish && /(publica|coloca no ar|ativa|poe no ar)/.test(norm);
  if (wantsPublish || wantsUnpublish) {
    const m = matchOrAsk(norm);
    if ("error" in m) return assistantNeeds(m.error, examples, m.candidates);
    const target = m.target;
    if (target.kind === "main") {
      return assistantNeeds(
        "A escova é o produto principal da loja e fica sempre no ar.",
        examples,
      );
    }
    if (target.kind === "affiliateCopy") {
      return assistantNeeds(
        "Publicar e despublicar produto da vitrine é com o dono da loja. No seu painel, você importa produtos seus e muda a sua cópia dos produtos dele.",
        examples,
      );
    }
    if (target.kind === "affiliateImport") {
      return assistantDone(
        `“${target.title}” já vende pelo seu link — produto importado por você não precisa publicar na vitrine do dono.`,
      );
    }
    if (target.kind === "draft") {
      if (wantsUnpublish) {
        return assistantDone(`“${target.title}” ainda é rascunho, não está no ar.`);
      }
      const rows = await db
        .select()
        .from(schema.importedProducts)
        .where(eq(schema.importedProducts.id, target.id))
        .limit(1);
      const row = rows[0];
      if (!row) return assistantNeeds("Produto não encontrado.", examples);
      if (row.priceCents <= 0) {
        return assistantNeeds(
          `“${target.title}” está sem preço, então não dá para publicar ainda. Defina o preço primeiro.`,
          [`coloca o preço do ${titleTokens(target.title)[0] ?? "produto"} em 99,90`],
        );
      }
      const slug = await publishImportedToCatalog(ctx, toImported(row));
      await db
        .update(schema.importedProducts)
        .set({ status: "publicado" })
        .where(eq(schema.importedProducts.id, row.id));
      ctx.invalidateQueries();
      return assistantDone(`Publiquei “${target.title}” na loja.`, [
        `Página dele: #/produto/${slug} — já aparece na categoria e na página inicial.`,
      ]);
    }
    // catalog
    await db
      .update(schema.catalogProducts)
      .set({ active: wantsUnpublish ? 0 : 1 })
      .where(eq(schema.catalogProducts.id, target.id));
    ctx.invalidateQueries();
    return assistantDone(
      wantsUnpublish
        ? `Tirei “${target.title}” do ar. Ele continua salvo na vitrine para republicar depois.`
        : `Publiquei “${target.title}” na loja de novo.`,
    );
  }

  return assistantNeeds(
    "Não entendi esse comando. Eu entendo comandos de importar produto e avaliações de um link, organizar avaliações, preço, categoria, oferta e publicar/despublicar. Toque num exemplo e adapte:",
    examples,
  );
}

/** Organiza as avaliações da escova (tabela reviews): recentes em
 * cima, datas de hoje para trás. Devolve quantas são. */
async function organizeMainReviews(
  ctx: Ctx,
  spreadMedia: boolean,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.reviews)
    .orderBy(desc(schema.reviews.createdAt), desc(schema.reviews.id))
    .limit(500);
  if (rows.length === 0) return 0;
  let ordered = [...rows];
  if (spreadMedia) {
    const hasMedia = (r: (typeof rows)[number]) =>
      Boolean(r.photoUrl || r.videoUrl);
    const media = ordered.filter(hasMedia);
    const text = ordered.filter((r) => !hasMedia(r));
    if (media.length > 0 && text.length > 0) {
      const merged: typeof rows = [];
      let mi = 0;
      let ti = 0;
      while (mi < media.length || ti < text.length) {
        if (mi < media.length) merged.push(media[mi++] as (typeof rows)[number]);
        for (let k = 0; k < 3 && ti < text.length; k++) {
          merged.push(text[ti++] as (typeof rows)[number]);
        }
      }
      ordered = merged;
    }
  }
  const today = dayKeySP(new Date());
  for (let i = 0; i < ordered.length; i++) {
    const row = ordered[i];
    if (!row) continue;
    await db
      .update(schema.reviews)
      .set({ createdAt: new Date(`${dateKeyAddDays(today, -i)}T12:00:00Z`) })
      .where(eq(schema.reviews.id, row.id));
  }
  return ordered.length;
}



// ---------------------------------------------------------------------------
// Cadastro em massa de produtos completos por nicho (2026-12-15)
// ---------------------------------------------------------------------------
// Semeadura idempotente: na primeira leitura do catálogo/vitrine/Admin
// depois do deploy, insere os produtos de bulk-products.ts que ainda
// não existem (por slug), publicados, mercado "both", preço em dólar
// pela taxa do Admin. Nunca sobrescreve produto existente (escova e
// depilador intocados, edição do dono preservada) e, com o marcador
// de versão gravado nas settings, produto apagado pelo dono não
// volta. Sem avaliações inventadas: importedReviews vazio.

let bulkSeeding: Promise<void> | null = null;

function bulkSpecItems(specs: string[]): SpecItem[] {
  return specs.map((raw) => {
    const text = raw.trim();
    const cut = text.search(/[,;:]/);
    if (cut > 8 && cut <= 42) {
      return { label: text.slice(0, cut).trim(), value: text.slice(cut + 1).trim() };
    }
    return { label: "Detalhe", value: text };
  });
}

const COLOR_LABEL_RE = /preto|branco|rosa|vermelho|azul|verde|amarelo|laranja|roxo|cinza|bege|marrom|inox|prata|rosé|dourado|bambu/i;
function bulkVariations(p: BulkProduct): Variation[] {
  const fix = BULK_COLOR_FIXES.find((f) => f.slug === p.slug);
  if (fix)
    return [{ name: "Cor", options: fix.to.map((label) => ({ label, priceDeltaCents: 0, photo: "" })) }];
  const groups: Variation[] = [];
  const plain: string[] = [];
  for (const v of p.variations) {
    if (typeof v === "string") plain.push(v);
    else if (v.options.length > 0)
      groups.push({
        name: v.name,
        options: v.options.map((label) => ({ label, priceDeltaCents: 0, photo: "" })),
      });
  }
  if (plain.length > 0)
    groups.unshift({
      name: plain.every((l) => COLOR_LABEL_RE.test(l)) ? "Cor" : "Opção",
      options: plain.map((label) => ({ label, priceDeltaCents: 0, photo: "" })),
    });
  return groups;
}

function bulkBlocks(p: BulkProduct, en: boolean) {
  const specs = en ? p.specsEn : p.specs;
  const blocks: Array<{ type: "heading" | "text" | "image"; content: string }> = [
    { type: "heading", content: en ? p.titleEn : p.title },
    { type: "text", content: en ? p.subtitleEn : p.subtitle },
  ];
  if (p.photos[1]) blocks.push({ type: "image", content: p.photos[1] });
  blocks.push({
    type: "heading",
    content: en ? "Why you will like it" : "Por que você vai gostar",
  });
  for (const spec of specs) blocks.push({ type: "text", content: `• ${spec}` });
  if (p.photos[2]) blocks.push({ type: "image", content: p.photos[2] });
  blocks.push({
    type: "text",
    content: en
      ? "Sold and shipped by VF Shop with the store guarantee. Check the options on this page before checkout."
      : "Vendido e enviado pela VF Shop, com a garantia da loja. Confira as opções desta página antes de finalizar a compra.",
  });
  return blocks;
}

async function ensureBulkProductsSeeded(ctx: Ctx): Promise<void> {
  if (bulkSeeding) {
    await bulkSeeding;
    return;
  }
  bulkSeeding = (async () => {
    const s = await loadSettings(ctx);
    const prevVersion = s.bulkCatalogSeedVersion ?? 0;
    if (prevVersion >= BULK_CATALOG_VERSION) return;
    const db = ctx.db<typeof schema>();
    const existing = await db
      .select({
        slug: schema.catalogProducts.slug,
        sortOrder: schema.catalogProducts.sortOrder,
        beforeAfter: schema.catalogProducts.beforeAfter,
        photos: schema.catalogProducts.photos,
        title: schema.catalogProducts.title,
        sourceUrl: schema.catalogProducts.sourceUrl,
        active: schema.catalogProducts.active,
        variations: schema.catalogProducts.variations,
        variationsEn: schema.catalogProducts.variationsEn,
        importedReviews: schema.catalogProducts.importedReviews,
      })
      .from(schema.catalogProducts);
    const existingSlugs = new Set(existing.map((r) => r.slug));
    // Versão 2: corrige pares antes/depois errados já semeados, só
    // quando o banco ainda guarda exatamente o par da semeadura
    // inicial — edição do dono nunca é sobrescrita e produto
    // apagado (ausente) não volta.
    if (prevVersion >= 1) {
      const bySlug = new Map(existing.map((r) => [r.slug, r]));
      for (const fix of BULK_BEFORE_AFTER_FIXES) {
        const row = bySlug.get(fix.slug);
        if (!row) continue;
        let current: { before?: string; after?: string } | null = null;
        try {
          current = row.beforeAfter ? JSON.parse(row.beforeAfter) : null;
        } catch {
          current = null;
        }
        if (
          current &&
          current.before === fix.from.before &&
          current.after === fix.from.after
        ) {
          await db
            .update(schema.catalogProducts)
            .set({ beforeAfter: fix.to ? JSON.stringify(fix.to) : "" })
            .where(eq(schema.catalogProducts.slug, fix.slug));
        }
      }
    }
    // Versão 3 (2026-12-16): foto de capa do pet reordenada e
    // duplicado clonado da escova despublicado, uma única vez e sem
    // sobrescrever edição do dono (ver bulk-products.ts).
    if (prevVersion >= 1 && prevVersion < 3) {
      const bySlug = new Map(existing.map((r) => [r.slug, r]));
      for (const fix of BULK_PHOTO_FIXES) {
        const row = bySlug.get(fix.slug);
        if (!row) continue;
        let current: unknown = null;
        try {
          current = row.photos ? JSON.parse(row.photos) : null;
        } catch {
          current = null;
        }
        if (
          Array.isArray(current) &&
          current.length === fix.from.length &&
          current.every((u, i) => u === fix.from[i])
        ) {
          await db
            .update(schema.catalogProducts)
            .set({ photos: JSON.stringify(fix.to) })
            .where(eq(schema.catalogProducts.slug, fix.slug));
        }
      }
      for (const dup of DUPLICATE_PRODUCTS_TO_UNPUBLISH) {
        const row = bySlug.get(dup.slug);
        if (!row || row.active !== 1) continue;
        const looksLikeDuplicate =
          row.title.includes(dup.titleIncludes) ||
          (row.sourceUrl || "").toLowerCase().includes("scrubro");
        if (!looksLikeDuplicate) continue;
        await db
          .update(schema.catalogProducts)
          .set({ active: 0 })
          .where(eq(schema.catalogProducts.slug, dup.slug));
      }
    }
    // Versão 4 (2026-12-17): cores de acordo com a foto da vitrine.
    // Só troca quando os rótulos ainda são exatamente os semeados;
    // edição do dono fica. Também renomeia o grupo "Opção" para
    // "Cor" onde as opções semeadas são cores.
    if (prevVersion >= 1 && prevVersion < 4) {
      const bySlug = new Map(existing.map((r) => [r.slug, r]));
      const labelsOf = (raw: string | null): string[] | null => {
        try {
          const groups = JSON.parse(raw ?? "[]") as Variation[];
          if (!Array.isArray(groups)) return null;
          return groups.flatMap((g) => (g.options ?? []).map((o) => o.label));
        } catch { return null; }
      };
      const same = (a: string[] | null, b: string[]) =>
        !!a && a.length === b.length && a.every((v, i) => v === b[i]);
      for (const fix of BULK_COLOR_FIXES) {
        const row = bySlug.get(fix.slug);
        if (!row) continue;
        const next = JSON.stringify([{ name: "Cor", options: fix.to.map((label) => ({ label, priceDeltaCents: 0, photo: "" })) }]);
        const patch: Record<string, string> = {};
        if (same(labelsOf(row.variations), fix.from)) patch.variations = next;
        if (same(labelsOf(row.variationsEn), fix.from)) patch.variationsEn = next;
        if (Object.keys(patch).length > 0)
          await db.update(schema.catalogProducts).set(patch).where(eq(schema.catalogProducts.slug, fix.slug));
      }
      for (const p of BULK_PRODUCTS) {
        if (BULK_COLOR_FIXES.some((f) => f.slug === p.slug)) continue;
        const row = bySlug.get(p.slug);
        if (!row) continue;
        const seedLabels = p.variations.flatMap((v) => (typeof v === "string" ? [v] : v.options));
        if (!seedLabels.every((l) => COLOR_LABEL_RE.test(l))) continue;
        for (const field of ["variations", "variationsEn"] as const) {
          if (!same(labelsOf(row[field]), seedLabels)) continue;
          let groups: Variation[] = [];
          try { groups = JSON.parse(row[field] ?? "[]") as Variation[]; } catch { continue; }
          if (!groups.some((g) => g.name === "Opção")) continue;
          const renamed = groups.map((g) => (g.name === "Opção" ? { ...g, name: "Cor" } : g));
          await db.update(schema.catalogProducts).set({ [field]: JSON.stringify(renamed) }).where(eq(schema.catalogProducts.slug, p.slug));
        }
      }
    }
    if (prevVersion >= 5 && prevVersion < 6) {
      await db.update(schema.catalogProducts).set({ importedReviews: "[]", rating: "4.6", reviewsCount: 1935 }).where(eq(schema.catalogProducts.slug, "ventilador-lampada-de-teto-e27-com-controle"));
    }
    // Versão 7 (2026-12-26): correção pedida pelo dono nos três
    // produtos novos — galeria maior e coerente (sem a foto do
    // ventilador de anel, que parecia deformada), vídeo real e
    // avaliações individuais reais expostas publicamente, sem
    // citar marketplace. Atualiza só esses três slugs.
    if (prevVersion >= 1 && prevVersion < 7) {
      for (const p of NEW_PRODUCTS_2026_12_26) {
        if (!existingSlugs.has(p.slug)) continue;
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos.slice(0, 10)),
          descriptionImage: p.photos[1] ?? "",
          videoUrl: p.videoUrl ?? "",
          rating: p.rating ?? "",
          reviewsCount: p.reviewsCount ?? 0,
          importedReviews: JSON.stringify((p.reviews ?? []).map(r=>({name:r.name,rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn ?? "",titleEs:"",bodyEs:r.bodyEs ?? "",photoUrl:"",videoUrl:"",date:""}))),
          descriptionBlocks: JSON.stringify(bulkBlocks(p, false)),
          descriptionBlocksEn: JSON.stringify(bulkBlocks(p, true)),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 8 (2026-12-26): auditoria pedida pelo dono em todos os
    // produtos do Brasil — galeria de 6 fotos coerentes e avaliações
    // individuais reais onde expostas (ver bulk-photo-review-fixes.ts).
    if (prevVersion >= 1 && prevVersion < 8) {
      for (const p of BULK_PRODUCTS) {
        const fix = BULK_PHOTO_REVIEW_FIXES[p.slug];
        if (!fix || !existingSlugs.has(p.slug)) continue;
        const merged = { ...p, photos: fix.photos, rating: fix.rating, reviewsCount: fix.reviewsCount, reviews: fix.reviews };
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(fix.photos.slice(0, 10)),
          descriptionImage: fix.photos[1] ?? "",
          rating: fix.rating ?? "",
          reviewsCount: fix.reviewsCount ?? 0,
          importedReviews: JSON.stringify((fix.reviews ?? []).map(r=>({name:r.name,rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:"",titleEs:"",bodyEs:"",photoUrl:"",videoUrl:"",date:""}))),
          descriptionBlocks: JSON.stringify(bulkBlocks(merged, false)),
          descriptionBlocksEn: JSON.stringify(bulkBlocks(merged, true)),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 9 (2026-12-26): pedido do dono — tirar o autor
    // "Comprador" do ventilador E27. As avaliações anteriores vieram
    // de página que anonimiza o autor; entram avaliações reais com
    // nome e texto juntos, expostas publicamente na página de venda
    // do mesmo modelo (42 cm, 6 pás, bocal E27). Só troca se o banco
    // ainda guardar as avaliações anonimizadas da semeadura.
    if (prevVersion >= 1 && prevVersion < 9) {
      const fan = NEW_PRODUCTS_2026_12_26.find((p) => p.slug === "ventilador-lampada-de-teto-e27-com-controle");
      const row = existing.find((r) => r.slug === "ventilador-lampada-de-teto-e27-com-controle");
      if (fan && row && (row.importedReviews ?? "").includes('"Comprador"')) {
        await db.update(schema.catalogProducts).set({
          importedReviews: JSON.stringify((fan.reviews ?? []).map(r=>({name:r.name,rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn ?? "",titleEs:"",bodyEs:r.bodyEs ?? "",photoUrl:"",videoUrl:"",date:""}))),
        }).where(eq(schema.catalogProducts.slug, fan.slug));
      }
    }
    // Versão 10 (2026-12-27): pedido do dono — completar o depilador
    // 4 em 1 para vender, com galeria maior do mesmo modelo branco e
    // rosé, vídeo real de demonstração, imagem antes/depois na
    // galeria e descrição, características e avaliações reais
    // expostas publicamente. A fonte anonimiza autores, então nenhum
    // nome é inventado. Preço e demais campos do dono não mudam.
    if (prevVersion >= 1 && prevVersion < 10) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        const specs = [
          "Tipo: conjunto de depilador elétrico feminino 4 em 1",
          "Áreas de uso: rosto, nariz, pernas e axilas",
          "Alimentação: bateria recarregável de 500mAh",
          "Uso: seco e molhado, sem mergulhar o aparelho",
          "Formato: portátil, para bolsa e viagem",
        ];
        const specsEn = [
          "Type: 4-in-1 rechargeable women's electric shaver set",
          "Areas: face, nose, legs and underarms",
          "Power: 500mAh rechargeable battery",
          "Use: dry or wet, without submerging the device",
          "Format: portable, for bag and travel",
        ];
        const blocks = [
          { type: "heading", content: "Depilador elétrico 4 em 1" },
          { type: "text", content: "Um só aparelho para cuidar de várias áreas do corpo, sem trocar de equipamento e sem fio atrapalhando. É recarregável e portátil: cabe na bolsa, funciona no uso seco e também no molhado, e serve para rosto, nariz, pernas e axilas. É só trocar a cabeça, ligar e usar." },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Por que você vai gostar" },
          { type: "text", content: "• 4 em 1: um aparelho para rosto, nariz, pernas e axilas" },
          { type: "text", content: "• Recarregável: bateria de 500mAh, sem gastar com pilha" },
          { type: "text", content: "• Seco e molhado: use fora do banho ou com a pele úmida, sem mergulhar o aparelho" },
          { type: "text", content: "• Portátil: pequeno e leve para levar na bolsa ou na viagem" },
          { type: "heading", content: "Antes e depois" },
          { type: "image", content: p.photos[6] },
          { type: "heading", content: "Como usar" },
          { type: "text", content: "1. Escolha a cabeça adequada para a área. 2. Ligue e deslize suavemente sobre a pele, sem forçar. 3. Depois do uso, desligue, limpe a cabeça e guarde em local seco. 4. Quando a bateria acabar, recarregue e use de novo." },
        ];
        const blocksEn = [
          { type: "heading", content: "4-in-1 electric shaver" },
          { type: "text", content: "One device for several areas, rechargeable and portable for face, nose, legs and underarms. Switch the head, turn it on and use it." },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Why you will like it" },
          { type: "text", content: "• 4 in 1 for face, nose, legs and underarms" },
          { type: "text", content: "• Rechargeable 500mAh battery" },
          { type: "text", content: "• Dry or wet use, without submerging the device" },
          { type: "heading", content: "Before and after" },
          { type: "image", content: p.photos[6] },
        ];
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          descriptionImage: p.photos[1],
          videoUrl: p.videoUrl,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:"",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:"",videoUrl:"",date:r.date}))),
          specs: JSON.stringify(bulkSpecItems(specs)),
          specsEn: JSON.stringify(bulkSpecItems(specsEn)),
          descriptionBlocks: JSON.stringify(blocks),
          descriptionBlocksEn: JSON.stringify(blocksEn),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 11 (2026-12-27): pedido do dono — depilador 4 em 1 a
    // R$ 79,90 no Brasil (era R$ 97,90). Preço de referência mantido;
    // Pix, parcelas, kits e comissão derivam do preço na página e no
    // checkout. Internacional acompanha na mesma proporção (taxa 5).
    if (prevVersion >= 1 && prevVersion < 11) {
      await db.update(schema.catalogProducts).set({
        priceCents: 7990,
        priceUsdCents: 1598,
      }).where(eq(schema.catalogProducts.slug, "conjunto-de-depilador-eletrico-feminino-recarregavel-4-em-1"));
    }
    // Versão 12 (2026-12-27): correção pedida pelo dono nos prints do
    // depilador — foto quebrada fora, galeria com 12 fotos do mesmo
    // modelo (incl. infográficos PT de benefícios/especificações),
    // preço R$ 79,90 reafirmado, especificações com rótulo certo,
    // descrição sem imagem quebrada e contagem de avaliações batendo
    // com as 4 avaliações reais legíveis (fonte anonimiza autores:
    // nenhum nome/foto de cliente inventado).
    if (prevVersion >= 1 && prevVersion < 12) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        const specs = [
          "Tipo de aparelho: conjunto de depilador elétrico feminino 4 em 1",
          "Cabeças intercambiáveis: 4 cabeças para corpo, rosto, nariz e sobrancelhas",
          "Áreas de uso: rosto, nariz, pernas, axilas e sobrancelhas",
          "Alimentação do aparelho: bateria recarregável de 500mAh",
          "Carregamento do aparelho: via cabo USB",
          "Uso seco e molhado: pele seca ou úmida, sem mergulhar o aparelho",
          "Cor do aparelho: branco com detalhes rosé",
          "Formato do aparelho: portátil, para bolsa e viagem",
        ];
        const specsEn = [
          "Device type: 4-in-1 rechargeable women's electric shaver set",
          "Interchangeable heads: 4 heads for body, face, nose and eyebrows",
          "Areas of use: face, nose, legs, underarms and eyebrows",
          "Device power: 500mAh rechargeable battery",
          "Device charging: via USB cable",
          "Dry and wet use: dry or damp skin, without submerging the device",
          "Device colour: white with rose-gold details",
          "Device format: portable, for bag and travel",
        ];
        const blocks = [
          { type: "heading", content: "Depilador elétrico 4 em 1" },
          { type: "text", content: "Um só aparelho para cuidar de várias áreas do corpo, sem trocar de equipamento e sem fio atrapalhando. É recarregável e portátil: cabe na bolsa, funciona no uso seco e também no molhado, e serve para rosto, nariz, pernas, axilas e sobrancelhas. É só trocar a cabeça, ligar e usar." },
          { type: "image", content: p.photos[8] },
          { type: "heading", content: "Por que você vai gostar" },
          { type: "text", content: "• 4 em 1: um aparelho para rosto, nariz, pernas, axilas e sobrancelhas" },
          { type: "text", content: "• Recarregável: bateria de 500mAh via USB, sem gastar com pilha" },
          { type: "text", content: "• Seco e molhado: use fora do banho ou com a pele úmida, sem mergulhar o aparelho" },
          { type: "text", content: "• Portátil: pequeno e leve para levar na bolsa ou na viagem" },
          { type: "image", content: p.photos[9] },
          { type: "heading", content: "Especificações" },
          { type: "text", content: "Bateria recarregável de 500mAh com carregamento via USB. Quatro cabeças intercambiáveis para corpo, rosto, nariz e sobrancelhas. Cor branco com detalhes rosé. Uso em pele seca ou úmida, sem mergulhar o aparelho." },
          { type: "image", content: p.photos[10] },
          { type: "heading", content: "Como usar" },
          { type: "text", content: "1. Escolha a cabeça adequada para a área. 2. Ligue e deslize suavemente sobre a pele, sem forçar. 3. Depois do uso, desligue, limpe a cabeça e guarde em local seco. 4. Quando a bateria acabar, recarregue via USB e use de novo." },
        ];
        const blocksEn = [
          { type: "heading", content: "4-in-1 electric shaver" },
          { type: "text", content: "One device for several areas, rechargeable and portable for face, nose, legs, underarms and eyebrows. Switch the head, turn it on and use it." },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Why you will like it" },
          { type: "text", content: "• 4 in 1 for face, nose, legs, underarms and eyebrows" },
          { type: "text", content: "• Rechargeable 500mAh battery via USB" },
          { type: "text", content: "• Dry or wet use, without submerging the device" },
          { type: "text", content: "• Portable for bag and travel" },
        ];
        await db.update(schema.catalogProducts).set({
          priceCents: 7990,
          priceUsdCents: 1598,
          photos: JSON.stringify(p.photos),
          descriptionImage: p.photos[8],
          videoUrl: p.videoUrl,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:"",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:"",videoUrl:"",date:r.date}))),
          specs: JSON.stringify(bulkSpecItems(specs)),
          specsEn: JSON.stringify(bulkSpecItems(specsEn)),
          descriptionBlocks: JSON.stringify(blocks),
          descriptionBlocksEn: JSON.stringify(blocksEn),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 13 (2026-12-28): avaliações reais com nome e data do
    // mesmo modelo SN-8866 (sem foto e sem estrela individual na
    // fonte: rating 0 não exibe estrela) + GIF animado na descrição.
    // Shopee não expôs avaliações com nome/foto para leitura.
    if (prevVersion >= 1 && prevVersion < 13) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        const blocks = [
          { type: "heading", content: "Depilador elétrico 4 em 1" },
          { type: "text", content: "Um só aparelho para cuidar de várias áreas do corpo, sem trocar de equipamento e sem fio atrapalhando. É recarregável e portátil: cabe na bolsa, funciona no uso seco e também no molhado, e serve para rosto, nariz, pernas, axilas e sobrancelhas. É só trocar a cabeça, ligar e usar." },
          { type: "image", content: DEPILADOR_4EM1_GIF },
          { type: "image", content: p.photos[8] },
          { type: "heading", content: "Por que você vai gostar" },
          { type: "text", content: "• 4 em 1: um aparelho para rosto, nariz, pernas, axilas e sobrancelhas" },
          { type: "text", content: "• Recarregável: bateria de 500mAh via USB, sem gastar com pilha" },
          { type: "text", content: "• Seco e molhado: use fora do banho ou com a pele úmida, sem mergulhar o aparelho" },
          { type: "text", content: "• Portátil: pequeno e leve para levar na bolsa ou na viagem" },
          { type: "image", content: p.photos[9] },
          { type: "heading", content: "Especificações" },
          { type: "text", content: "Bateria recarregável de 500mAh com carregamento via USB. Quatro cabeças intercambiáveis para corpo, rosto, nariz e sobrancelhas. Cor branco com detalhes rosé. Uso em pele seca ou úmida, sem mergulhar o aparelho." },
          { type: "image", content: p.photos[10] },
          { type: "heading", content: "Como usar" },
          { type: "text", content: "1. Escolha a cabeça adequada para a área. 2. Ligue e deslize suavemente sobre a pele, sem forçar. 3. Depois do uso, desligue, limpe a cabeça e guarde em local seco. 4. Quando a bateria acabar, recarregue via USB e use de novo." },
        ];
        const blocksEn = [
          { type: "heading", content: "4-in-1 electric shaver" },
          { type: "text", content: "One device for several areas, rechargeable and portable for face, nose, legs, underarms and eyebrows. Switch the head, turn it on and use it." },
          { type: "image", content: DEPILADOR_4EM1_GIF },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Why you will like it" },
          { type: "text", content: "• 4 in 1 for face, nose, legs, underarms and eyebrows" },
          { type: "text", content: "• Rechargeable 500mAh battery via USB" },
          { type: "text", content: "• Dry or wet use, without submerging the device" },
          { type: "text", content: "• Portable for bag and travel" },
        ];
        await db.update(schema.catalogProducts).set({
          priceCents: 7990,
          priceUsdCents: 1598,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:"",videoUrl:"",date:r.date}))),
          descriptionBlocks: JSON.stringify(blocks),
          descriptionBlocksEn: JSON.stringify(blocksEn),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 14 (2026-12-27): correção pedida pelo dono — fotos com
    // especificações/benefícios primeiro na galeria, contagem de
    // avaliações batendo (4,8 · 11 reais legíveis, sem foto inventada)
    // e GIF animado reaplicado na descrição.
    if (prevVersion >= 1 && prevVersion < 14) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        const blocks = [
          { type: "heading", content: "Depilador elétrico 4 em 1" },
          { type: "text", content: "Um só aparelho para cuidar de várias áreas do corpo, sem trocar de equipamento e sem fio atrapalhando. É recarregável e portátil: cabe na bolsa, funciona no uso seco e também no molhado, e serve para rosto, nariz, pernas, axilas e sobrancelhas. É só trocar a cabeça, ligar e usar." },
          { type: "image", content: DEPILADOR_4EM1_GIF },
          { type: "image", content: p.photos[0] },
          { type: "heading", content: "Por que você vai gostar" },
          { type: "text", content: "• 4 em 1: um aparelho para rosto, nariz, pernas, axilas e sobrancelhas" },
          { type: "text", content: "• Recarregável: bateria de 500mAh via USB, sem gastar com pilha" },
          { type: "text", content: "• Seco e molhado: use fora do banho ou com a pele úmida, sem mergulhar o aparelho" },
          { type: "text", content: "• Portátil: pequeno e leve para levar na bolsa ou na viagem" },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Especificações" },
          { type: "text", content: "Bateria recarregável de 500mAh com carregamento via USB. Quatro cabeças intercambiáveis para corpo, rosto, nariz e sobrancelhas. Cor branco com detalhes rosé. Uso em pele seca ou úmida, sem mergulhar o aparelho." },
          { type: "image", content: p.photos[2] },
          { type: "heading", content: "Como usar" },
          { type: "text", content: "1. Escolha a cabeça adequada para a área. 2. Ligue e deslize suavemente sobre a pele, sem forçar. 3. Depois do uso, desligue, limpe a cabeça e guarde em local seco. 4. Quando a bateria acabar, recarregue via USB e use de novo." },
        ];
        const blocksEn = [
          { type: "heading", content: "4-in-1 electric shaver" },
          { type: "text", content: "One device for several areas, rechargeable and portable for face, nose, legs, underarms and eyebrows. Switch the head, turn it on and use it." },
          { type: "image", content: DEPILADOR_4EM1_GIF },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Why you will like it" },
          { type: "text", content: "• 4 in 1 for face, nose, legs, underarms and eyebrows" },
          { type: "text", content: "• Rechargeable 500mAh battery via USB" },
          { type: "text", content: "• Dry or wet use, without submerging the device" },
          { type: "text", content: "• Portable for bag and travel" },
        ];
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          descriptionImage: p.photos[0],
          priceCents: 7990,
          priceUsdCents: 1598,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:"",videoUrl:"",date:r.date}))),
          descriptionBlocks: JSON.stringify(blocks),
          descriptionBlocksEn: JSON.stringify(blocksEn),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 15 (2026-12-27): correção pedida pelo dono — fotos com
    // especificações/benefícios primeiro na galeria, contagem de
    // avaliações batendo (4,8 · 11 reais legíveis, sem foto inventada)
    // e GIF animado reaplicado na descrição.
    if (prevVersion >= 1 && prevVersion < 15) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        const blocks = [
          { type: "heading", content: "Depilador elétrico 4 em 1" },
          { type: "text", content: "Um só aparelho para cuidar de várias áreas do corpo, sem trocar de equipamento e sem fio atrapalhando. É recarregável e portátil: cabe na bolsa, funciona no uso seco e também no molhado, e serve para rosto, nariz, pernas, axilas e sobrancelhas. É só trocar a cabeça, ligar e usar." },
          { type: "image", content: "/depilador-4em1.gif" },
          { type: "image", content: p.photos[0] },
          { type: "heading", content: "Por que você vai gostar" },
          { type: "text", content: "• 4 em 1: um aparelho para rosto, nariz, pernas, axilas e sobrancelhas" },
          { type: "text", content: "• Recarregável: bateria de 500mAh via USB, sem gastar com pilha" },
          { type: "text", content: "• Seco e molhado: use fora do banho ou com a pele úmida, sem mergulhar o aparelho" },
          { type: "text", content: "• Portátil: pequeno e leve para levar na bolsa ou na viagem" },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Especificações" },
          { type: "text", content: "Bateria recarregável de 500mAh com carregamento via USB. Quatro cabeças intercambiáveis para corpo, rosto, nariz e sobrancelhas. Cor branco com detalhes rosé. Uso em pele seca ou úmida, sem mergulhar o aparelho." },
          { type: "image", content: p.photos[2] },
          { type: "heading", content: "Como usar" },
          { type: "text", content: "1. Escolha a cabeça adequada para a área. 2. Ligue e deslize suavemente sobre a pele, sem forçar. 3. Depois do uso, desligue, limpe a cabeça e guarde em local seco. 4. Quando a bateria acabar, recarregue via USB e use de novo." },
        ];
        const blocksEn = [
          { type: "heading", content: "4-in-1 electric shaver" },
          { type: "text", content: "One device for several areas, rechargeable and portable for face, nose, legs, underarms and eyebrows. Switch the head, turn it on and use it." },
          { type: "image", content: "/depilador-4em1.gif" },
          { type: "image", content: p.photos[1] },
          { type: "heading", content: "Why you will like it" },
          { type: "text", content: "• 4 in 1 for face, nose, legs, underarms and eyebrows" },
          { type: "text", content: "• Rechargeable 500mAh battery via USB" },
          { type: "text", content: "• Dry or wet use, without submerging the device" },
          { type: "text", content: "• Portable for bag and travel" },
        ];
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          descriptionImage: p.photos[0],
          priceCents: 7990,
          priceUsdCents: 1598,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:"",videoUrl:"",date:r.date}))),
          descriptionBlocks: JSON.stringify(blocks),
          descriptionBlocksEn: JSON.stringify(blocksEn),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 16 (2026-12-28): avaliações brasileiras reais dos prints
    // enviados pelo dono (nome, data, estrelas e foto da avaliação),
    // no formato em lista pedido por ele. Só avaliações e agregado
    // mudam; preço, fotos, descrição e GIF ficam como estão.
    if (prevVersion >= 1 && prevVersion < 16) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:"",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 17 (2026-12-28): último lote de fotos e vídeos enviado
    // pelo dono colocado no primeiro comentário do depilador, a
    // pedido dele. Só as avaliações mudam (mídia do primeiro
    // comentário); nome, data, estrelas, texto e contagem ficam.
    if (prevVersion >= 1 && prevVersion < 17) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 18 (2026-12-28): vídeo enviado por último pelo dono
    // como primeiro de todos no primeiro comentário do depilador.
    // Só as avaliações mudam; nome, data, estrelas, texto e
    // contagem ficam como estão.
    if (prevVersion >= 1 && prevVersion < 18) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 19 (2026-12-28): terceiro vídeo do primeiro comentário
    // movido para outro comentário (faela26), mantendo os dois
    // primeiros vídeos no primeiro comentário, a pedido do dono.
    // Só as avaliações mudam; nome, data, estrelas, texto e
    // contagem ficam como estão.
    if (prevVersion >= 1 && prevVersion < 19) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    if (prevVersion >= 1 && prevVersion < 20) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    if (prevVersion >= 1 && prevVersion < 21) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    if (prevVersion >= 1 && prevVersion < 22) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 23 (2026-12-29): 13 fotos reais do depilador enviadas
    // pelo dono entram no fim da galeria, com qualidade reforçada.
    // Sem nome/texto de avaliação atribuído; preço e avaliações ficam.
    if (prevVersion >= 1 && prevVersion < 23) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versão 24 (2026-12-29): mais 21 fotos reais do depilador
    // enviadas pelo dono entram no fim da galeria, sem duplicar as
    // 13 da versão 23 e sem atribuir nome/texto de avaliação.
    if (prevVersion >= 1 && prevVersion < 24) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versao 25 (2026-12-29): fotos das avaliacoes do depilador
    // estavam misturadas entre avaliadoras; remapeadas pelos prints
    // originais (joelma 3, faela 4, luiz 5, catarina 5), qualidade
    // refeita e galeria sem duplicar essas fotos. Preco fica.
    if (prevVersion >= 1 && prevVersion < 25) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
        // Versao 26 (2026-12-29): cada lote de fotos enviado pelo dono
    // e um comentario separado (7 lotes, 34 fotos restauradas em
    // alta qualidade), sem misturar entre avaliacoes e sem as
    // fotos dos lotes na galeria. Preco fica.
    if (prevVersion >= 1 && prevVersion < 26) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versao 27 (2026-12-29): videos enviados pelo dono recolocados
    // em alta qualidade no primeiro comentario do depilador
    // (joelmagoncalves302), primeiro video na frente. Preco fica.
    if (prevVersion >= 1 && prevVersion < 27) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versao 28 (2026-12-29): avaliacao joelmagoncalves302 tinha
    // fotos e video de outros cenarios misturados; ficam somente
    // as 4 fotos e os 2 videos do fundo de oncinha dela, com a
    // data real do print (27/09/2026). Preco fica.
    if (prevVersion >= 1 && prevVersion < 28) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          importedReviews: JSON.stringify(p.reviews.map(r=>({name:(r as {name?:string}).name ?? "",rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn,titleEs:"",bodyEs:r.bodyEs,photoUrl:(r as {photoUrl?:string}).photoUrl ?? "",videoUrl:(r as {videoUrl?:string}).videoUrl ?? "",date:r.date}))),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versao 29 (2026-12-29): video principal do depilador citava
    // outra marca e oferecia kit com caneta depiladora, que nao
    // faz parte da oferta da VF Shop. Remove somente esse video;
    // fotos, avaliacoes, preco e videos das avaliacoes ficam.
    if (prevVersion >= 1 && prevVersion < 29) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        await db.update(schema.catalogProducts).set({
          videoUrl: "",
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versao 30 (2026-12-29): video principal enviado pelo dono
    // entra na pagina do depilador; fotos sem detalhe/descricao
    // saem da galeria e entram as fotos detalhadas enviadas por
    // ele (beleza completa, detalhe, lamina, areas, especificacoes
    // e cabecas). Descricao passa a usar as fotos detalhadas.
    // Preco, avaliacoes e videos das avaliacoes ficam.
    if (prevVersion >= 1 && prevVersion < 30) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        const blocks = [
          { type: "heading", content: "Depilador elétrico 4 em 1" },
          { type: "text", content: "Um só aparelho para cuidar de várias áreas do corpo, sem trocar de equipamento e sem fio atrapalhando. É recarregável e portátil: cabe na bolsa, funciona no uso seco e também no molhado, e serve para rosto, nariz, pernas, axilas e sobrancelhas. É só trocar a cabeça, ligar e usar." },
          { type: "image", content: "/depilador-4em1.gif" },
          { type: "image", content: p.photos[0] },
          { type: "heading", content: "Por que você vai gostar" },
          { type: "text", content: "• 4 em 1: um aparelho para rosto, nariz, pernas, axilas e sobrancelhas" },
          { type: "text", content: "• Recarregável via USB, sem gastar com pilha" },
          { type: "text", content: "• Seco e molhado: use fora do banho ou com a pele úmida, sem mergulhar o aparelho" },
          { type: "text", content: "• Portátil: pequeno e leve para levar na bolsa ou na viagem" },
          { type: "image", content: p.photos[1] },
          { type: "image", content: p.photos[2] },
          { type: "heading", content: "Especificações" },
          { type: "text", content: "Quatro cabeças intercambiáveis para corpo, rosto, nariz e sobrancelhas. Cor branco com detalhes rosé. Uso em pele seca ou úmida, sem mergulhar o aparelho. Carregamento via USB." },
          { type: "image", content: p.photos[3] },
          { type: "image", content: p.photos[4] },
          { type: "heading", content: "Como usar" },
          { type: "text", content: "1. Escolha a cabeça adequada para a área. 2. Ligue e deslize suavemente sobre a pele, sem forçar. 3. Depois do uso, desligue, limpe a cabeça e guarde em local seco. 4. Quando a bateria acabar, recarregue via USB e use de novo." },
        ];
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          descriptionImage: p.photos[0],
          videoUrl: p.videoUrl,
          descriptionBlocks: JSON.stringify(blocks),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    // Versao 31 (2026-12-29): imagem de especificacoes do depilador
    // passa a ser a terceira do carrossel (video principal primeiro,
    // ela e a segunda foto) e a pagina passa a dizer o que
    // acompanha o produto: cabo de carregamento e as quatro
    // cabecas inclusas, a pedido do dono. Preco, video e
    // avaliacoes ficam como estao.
    if (prevVersion >= 1 && prevVersion < 31) {
      const p = DEPILADOR_4EM1_UPDATE_2026_12_27;
      if (existingSlugs.has(p.slug)) {
        const specs = [
          "Tipo de aparelho: conjunto de depilador elétrico feminino 4 em 1",
          "Cabeças intercambiáveis: 4 cabeças para corpo, rosto, nariz e sobrancelhas",
          "Áreas de uso: rosto, nariz, pernas, axilas e sobrancelhas",
          "Alimentação do aparelho: bateria recarregável de 500mAh",
          "Carregamento do aparelho: via cabo USB",
          "Uso seco e molhado: pele seca ou úmida, sem mergulhar o aparelho",
          "Cor do aparelho: branco com detalhes rosé",
          "Formato do aparelho: portátil, para bolsa e viagem",
          "O que acompanha: aparelho depilador 4 em 1",
          "O que acompanha: cabo de carregamento USB incluso",
          "O que acompanha: as quatro cabeças inclusas (corpo, rosto, nariz e sobrancelhas)",
        ];
        const specsEn = [
          "Device type: 4-in-1 rechargeable women's electric shaver set",
          "Interchangeable heads: 4 heads for body, face, nose and eyebrows",
          "Areas of use: face, nose, legs, underarms and eyebrows",
          "Device power: 500mAh rechargeable battery",
          "Device charging: via USB cable",
          "Dry and wet use: dry or damp skin, without submerging the device",
          "Device colour: white with rose-gold details",
          "Device format: portable, for bag and travel",
          "What's included: 4-in-1 electric shaver device",
          "What's included: USB charging cable included",
          "What's included: all four heads included (body, face, nose and eyebrows)",
        ];
        const blocks = [
          { type: "heading", content: "Depilador elétrico 4 em 1" },
          { type: "text", content: "Um só aparelho para cuidar de várias áreas do corpo, sem trocar de equipamento e sem fio atrapalhando. É recarregável e portátil: cabe na bolsa, funciona no uso seco e também no molhado, e serve para rosto, nariz, pernas, axilas e sobrancelhas. É só trocar a cabeça, ligar e usar." },
          { type: "image", content: "/depilador-4em1.gif" },
          { type: "image", content: p.photos[0] },
          { type: "heading", content: "Por que você vai gostar" },
          { type: "text", content: "• 4 em 1: um aparelho para rosto, nariz, pernas, axilas e sobrancelhas" },
          { type: "text", content: "• Recarregável via USB, sem gastar com pilha" },
          { type: "text", content: "• Seco e molhado: use fora do banho ou com a pele úmida, sem mergulhar o aparelho" },
          { type: "text", content: "• Portátil: pequeno e leve para levar na bolsa ou na viagem" },
          { type: "image", content: p.photos[2] },
          { type: "image", content: p.photos[3] },
          { type: "heading", content: "Especificações" },
          { type: "text", content: "Quatro cabeças intercambiáveis para corpo, rosto, nariz e sobrancelhas. Cor branco com detalhes rosé. Uso em pele seca ou úmida, sem mergulhar o aparelho. Carregamento via USB." },
          { type: "image", content: p.photos[1] },
          { type: "image", content: p.photos[4] },
          { type: "heading", content: "O que acompanha o produto" },
          { type: "text", content: "• 1 aparelho depilador elétrico 4 em 1" },
          { type: "text", content: "• Cabo de carregamento USB incluso" },
          { type: "text", content: "• As quatro cabeças inclusas: corpo, rosto, nariz e sobrancelhas" },
          { type: "image", content: p.photos[5] },
          { type: "heading", content: "Como usar" },
          { type: "text", content: "1. Escolha a cabeça adequada para a área. 2. Ligue e deslize suavemente sobre a pele, sem forçar. 3. Depois do uso, desligue, limpe a cabeça e guarde em local seco. 4. Quando a bateria acabar, recarregue com o cabo de carregamento USB incluso e use de novo." },
        ];
        const blocksEn = [
          { type: "heading", content: "4-in-1 electric shaver" },
          { type: "text", content: "One device for several areas, rechargeable and portable for face, nose, legs, underarms and eyebrows. Switch the head, turn it on and use it." },
          { type: "image", content: "/depilador-4em1.gif" },
          { type: "heading", content: "Why you will like it" },
          { type: "text", content: "• 4 in 1 for face, nose, legs, underarms and eyebrows" },
          { type: "text", content: "• Rechargeable 500mAh battery via USB" },
          { type: "text", content: "• Dry or wet use, without submerging the device" },
          { type: "text", content: "• Portable for bag and travel" },
          { type: "heading", content: "What's included" },
          { type: "text", content: "• 1 x 4-in-1 electric shaver device" },
          { type: "text", content: "• USB charging cable included" },
          { type: "text", content: "• All four heads included: body, face, nose and eyebrows" },
        ];
        await db.update(schema.catalogProducts).set({
          photos: JSON.stringify(p.photos),
          descriptionImage: p.photos[0],
          specs: JSON.stringify(bulkSpecItems(specs)),
          specsEn: JSON.stringify(bulkSpecItems(specsEn)),
          descriptionBlocks: JSON.stringify(blocks),
          descriptionBlocksEn: JSON.stringify(blocksEn),
        }).where(eq(schema.catalogProducts.slug, p.slug));
      }
    }
    let nextSort = existing.reduce((m, r) => Math.max(m, r.sortOrder), 0);
    const usdRate = s.usdRate > 0 ? s.usdRate : 5;
    for (const rawP of prevVersion >= 1 ? [...(prevVersion < 7 ? NEW_PRODUCTS_2026_12_26 : []), ...(prevVersion < 32 ? NEW_PRODUCT_WAP_W3_2026_12_31 : [])] : [...BULK_PRODUCTS, ...NEW_PRODUCTS_2026_12_26, ...NEW_PRODUCT_WAP_W3_2026_12_31]) {
      const fix8 = BULK_PHOTO_REVIEW_FIXES[rawP.slug];
      const p = fix8 ? { ...rawP, photos: fix8.photos, rating: fix8.rating, reviewsCount: fix8.reviewsCount, reviews: fix8.reviews } : rawP;
      if (existingSlugs.has(p.slug)) continue;
      const priceCents = Math.round(p.price * 100);
      const compareAtCents = Math.round(p.compareAt * 100);
      if (priceCents <= 0 || p.photos.length === 0) continue;
      nextSort += 10;
      const variations = bulkVariations(p);
      await db.insert(schema.catalogProducts).values({
        slug: p.slug,
        supplier: "",
        sourceUrl: "",
        title: p.title,
        subtitle: p.subtitle,
        priceCents,
        compareAtCents,
        costCents: 0,
        description: `${p.subtitle}. ${p.specs.join(". ")}.`,
        photos: JSON.stringify(p.photos.slice(0, 10)),
        rating: p.rating ?? "",
        reviewsCount: p.reviewsCount ?? 0,
        active: 1,
        specs: JSON.stringify(bulkSpecItems(p.specs)),
        descriptionImage: p.photos[1] ?? "",
        beforeAfter: p.beforeAfter ? JSON.stringify(p.beforeAfter) : "",
        importedReviews: JSON.stringify((p.reviews ?? []).map(r=>({name:r.name,rating:r.rating,title:"",body:r.body,titleEn:"",bodyEn:r.bodyEn ?? "",titleEs:"",bodyEs:r.bodyEs ?? "",photoUrl:"",videoUrl:"",date:r.date ?? ""}))),
        market: p.market ?? "both",
        language: "auto",
        sortOrder: nextSort,
        badges: "[]",
        category: p.category,
        variations: JSON.stringify(variations),
        quantityTiers: JSON.stringify([
          { minQty: 1, percent: 0 },
          { minQty: 2, percent: 10 },
          { minQty: 3, percent: 20 },
        ]),
        freeShipping: 1,
        videoUrl: p.videoUrl ?? "",
        descriptionBlocks: JSON.stringify(bulkBlocks(p, false)),
        commissionType: "percent",
        commissionValue: 0,
        titleEn: p.titleEn,
        subtitleEn: p.subtitleEn,
        descriptionEn: `${p.subtitleEn}. ${p.specsEn.join(". ")}.`,
        specsEn: JSON.stringify(bulkSpecItems(p.specsEn)),
        variationsEn: JSON.stringify(variations),
        descriptionBlocksEn: JSON.stringify(bulkBlocks(p, true)),
        priceUsdCents: Math.round(priceCents / usdRate),
        compareAtUsdCents: Math.round(compareAtCents / usdRate),
      });
    }
    await saveSettings(ctx, { ...s, bulkCatalogSeedVersion: BULK_CATALOG_VERSION });
  })();
  try {
    await bulkSeeding;
  } catch {
    // Semeadura nunca pode derrubar a loja: na próxima leitura tenta
    // de novo (o marcador só é gravado depois de inserir tudo).
    bulkSeeding = null;
  }
}

let cjSeeding: Promise<void> | null = null;

/**
 * Semeadura dos produtos internacionais da CJ (2026-12-16): entram uma
 * única vez, só no mercado internacional (não poluem o catálogo do
 * Brasil), página em inglês, preço próprio em US$ (euro converte pela
 * taxa do Admin), fornecedor/link só internos, sem avaliações (a CJ
 * não expõe avaliação individual importável). Produto apagado pelo
 * dono não volta (marcador de versão); edição do dono nunca é
 * sobrescrita (slug existente é pulado).
 */
function cjSpecItems(specs: string[]): SpecItem[] {
  return specs.map((raw) => {
    const text = raw.trim();
    const cut = text.search(/[,;:]/);
    if (cut > 8 && cut <= 42) {
      return { label: text.slice(0, cut).trim(), value: text.slice(cut + 1).trim() };
    }
    return { label: "Detail", value: text };
  });
}

async function ensureCjProductsSeeded(ctx: Ctx): Promise<void> {
  if (cjSeeding) {
    await cjSeeding;
    return;
  }
  cjSeeding = (async () => {
    const s = await loadSettings(ctx);
    const pending: CjProduct[] = [
      ...((s.cjCatalogSeedVersion ?? 0) >= CJ_CATALOG_VERSION ? [] : CJ_PRODUCTS),
      ...((s.cjSeasonalSeedVersion ?? 0) >= CJ_SEASONAL_VERSION ? [] : CJ_SEASONAL_PRODUCTS),
      ...((s.cjNewSeedVersion ?? 0) >= CJ_NEW_VERSION ? [] : CJ_NEW_PRODUCTS),
      ...((s.cjWarehouseSeedVersion ?? 0) >= CJ_WAREHOUSE_VERSION ? [] : CJ_WAREHOUSE_PRODUCTS),
    ];
    if (pending.length === 0) return;
    const db = ctx.db<typeof schema>();
    const existing = await db
      .select({
        slug: schema.catalogProducts.slug,
        sortOrder: schema.catalogProducts.sortOrder,
      })
      .from(schema.catalogProducts);
    const existingSlugs = new Set(existing.map((r) => r.slug));
    let nextSort = existing.reduce((m, r) => Math.max(m, r.sortOrder), 0);
    const usdRate = s.usdRate > 0 ? s.usdRate : 5;
    // Padronização gringa dos internacionais já cadastrados (uma vez,
    // junto da leva nova): rótulo "Detalhe" (PT) vira "Detail" e a
    // descrição antiga ganha o bloco Shipping & returns. Só mexe onde
    // o texto ainda é exatamente o modelo da semeadura — edição do
    // dono nunca é sobrescrita.
    if ((s.cjNewSeedVersion ?? 0) < CJ_NEW_VERSION) {
      const intlRows = await db.select().from(schema.catalogProducts);
      for (const row of intlRows) {
        if (row.market !== "intl") continue;
        const patch: Record<string, string> = {};
        for (const field of ["specs", "specsEn"] as const) {
          try {
            const items = JSON.parse(row[field] || "[]") as Array<{ label?: string; value?: string }>;
            if (Array.isArray(items) && items.some((i) => i?.label === "Detalhe")) {
              patch[field] = JSON.stringify(items.map((i) => i?.label === "Detalhe" ? { ...i, label: "Detail" } : i));
            }
          } catch { /* mantém como está */ }
        }
        for (const field of ["descriptionBlocks", "descriptionBlocksEn"] as const) {
          try {
            const blocks = JSON.parse(row[field] || "[]") as Array<{ type?: string; content?: string }>;
            const isOldTemplate = Array.isArray(blocks) && blocks.some((b) => typeof b?.content === "string" && b.content.startsWith("Sold and shipped by VF Shop with the store guarantee. Delivery estimate"));
            const hasShipping = Array.isArray(blocks) && blocks.some((b) => b?.content === "Shipping & returns");
            if (isOldTemplate && !hasShipping) {
              patch[field] = JSON.stringify([...blocks,
                { type: "heading", content: "Shipping & returns" },
                { type: "text", content: "The delivery estimate and shipping cost for your country are shown at checkout before you pay — no surprise charges after payment. If something arrives damaged or different from your order, contact VF Shop support and we will make it right." }]);
            }
          } catch { /* mantém como está */ }
        }
        if (Object.keys(patch).length > 0) {
          await db.update(schema.catalogProducts).set(patch).where(eq(schema.catalogProducts.slug, row.slug));
        }
      }
    }
    for (const p of pending) {
      if (existingSlugs.has(p.slug) || p.photos.length === 0) continue;
      nextSort += 10;
      const priceUsdCents = Math.round(p.priceUsd * 100);
      const blocks = [
        { type: "heading" as const, content: p.title },
        { type: "text" as const, content: p.subtitle },
        ...(p.photos[1]
          ? [{ type: "image" as const, content: p.photos[1] }]
          : []),
        { type: "heading" as const, content: "Why you will like it" },
        ...p.specs.map((spec) => ({
          type: "text" as const,
          content: `• ${spec}`,
        })),
        ...(p.photos[2]
          ? [{ type: "image" as const, content: p.photos[2] }]
          : []),
        {
          type: "heading" as const,
          content: "Shipping & returns",
        },
        {
          type: "text" as const,
          content:
            "Sold and shipped by VF Shop with the store guarantee. The delivery estimate and shipping cost for your country are shown at checkout before you pay — no surprise charges after payment. If something arrives damaged or different from your order, contact VF Shop support and we will make it right.",
        },
      ];
      const cjVariations = (p.variations ?? [])
        .filter((v) => v.name.trim() && v.options.length > 0)
        .map((v) => ({
          name: v.name,
          options: v.options.map((label) => ({ label, priceDeltaCents: 0, photo: "" })),
        }));
      await db.insert(schema.catalogProducts).values({
        slug: p.slug,
        supplier: "CJ Dropshipping",
        sourceUrl: p.sourceUrl,
        title: p.title,
        subtitle: p.subtitle,
        priceCents: Math.round(priceUsdCents * usdRate),
        compareAtCents: 0,
        costCents: Math.round(p.costUsd * 100 * usdRate),
        description: `${p.subtitle}. ${p.specs.join(". ")}.`,
        photos: JSON.stringify(p.photos.slice(0, 10)),
        rating: "",
        reviewsCount: 0,
        active: 1,
        specs: JSON.stringify(cjSpecItems(p.specs)),
        descriptionImage: p.photos[1] ?? "",
        beforeAfter: p.beforeAfter ? JSON.stringify(p.beforeAfter) : "",
        importedReviews: "[]",
        market: "intl",
        language: "en",
        sortOrder: nextSort,
        badges: "[]",
        category: p.category,
        variations: JSON.stringify(cjVariations),
        quantityTiers: JSON.stringify([
          { minQty: 1, percent: 0 },
          { minQty: 2, percent: 10 },
          { minQty: 3, percent: 20 },
        ]),
        freeShipping: 0,
        videoUrl: p.videoUrl ?? "",
        descriptionBlocks: JSON.stringify(blocks),
        commissionType: "percent",
        commissionValue: 0,
        titleEn: p.title,
        subtitleEn: p.subtitle,
        descriptionEn: `${p.subtitle}. ${p.specs.join(". ")}.`,
        specsEn: JSON.stringify(cjSpecItems(p.specs)),
        variationsEn: JSON.stringify(cjVariations),
        descriptionBlocksEn: JSON.stringify(blocks),
        priceUsdCents,
        compareAtUsdCents: 0,
      });
    }
    await saveSettings(ctx, { ...s, cjCatalogSeedVersion: CJ_CATALOG_VERSION, cjSeasonalSeedVersion: CJ_SEASONAL_VERSION, cjNewSeedVersion: CJ_NEW_VERSION, cjWarehouseSeedVersion: CJ_WAREHOUSE_VERSION });
  })();
  try {
    await cjSeeding;
  } catch {
    cjSeeding = null;
  }
}

// ---------------------------------------------------------------------------
// Financeiro do afiliado: chave Pix/conta e pedidos de saque.
// Saldo disponível = comissão a receber (pedidos aprovados não pagos)
// − saques pendentes/pagos ainda não baixados nos pedidos. Marcar um
// saque como pago baixa os pedidos mais antigos (commissionPaid) até o
// valor; o resto fica como allocatedCents para nunca pagar duas vezes.
// ---------------------------------------------------------------------------
async function affiliateAvailableBalance(
  ctx: Ctx,
  aff: { code: string; commissionPercent: number },
): Promise<{ pendingCents: number; availableCents: number }> {
  const db = ctx.db<typeof schema>();
  const orderRows = await db
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.affiliateCode, aff.code));
  const pendingCents = orderRows
    .filter((o) => isCommissionPending(o))
    .reduce((a, o) => a + affiliateGainOf(o, aff.commissionPercent), 0);
  const wRows = await db
    .select()
    .from(schema.affiliateWithdrawals)
    .where(eq(schema.affiliateWithdrawals.affiliateCode, aff.code));
  const reserved = wRows
    .filter((w) => w.status === "pendente" || w.status === "pago")
    .reduce((a, w) => a + (w.amountCents - w.allocatedCents), 0);
  return {
    pendingCents,
    availableCents: Math.max(0, pendingCents - reserved),
  };
}

function validCpfCnpj(v: string): boolean {
  const d = v.replace(/\D/g, "");
  return d.length === 11 || d.length === 14;
}

function maskDocument(v: string): string {
  const d = v.replace(/\D/g, "");
  if (d.length >= 11) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  return v ? "***" : "";
}

// ---------------------------------------------------------------------------
// Remarketing por e-mail (Brasil + gringa)
// ---------------------------------------------------------------------------
// Só para quem autorizou contato (consentimento checkout/cadastro) ou
// tem pedido legítimo relacionado (pendente/entregue). Quem descadastrou
// nunca recebe oferta. Registro com dedupe_key única: o mesmo fluxo não
// duplica para o mesmo pedido/lead. Falha nunca quebra pedido/checkout.
const STORE_BASE_URL = "https://vf-shop-zmeb.onrender.com";
function remarketingMoney(cents: number, currency: string, s: StoreSettings): string {
  if (currency === "EUR") return `€ ${(cents / 100 / (s.usdRate || 5) * (s.eurPerUsd || 0.92)).toFixed(2).replace(".", ",")}`;
  if (currency === "USD") return `US$ ${(cents / 100 / (s.usdRate || 5)).toFixed(2)}`;
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function remarketingLocale(v: string): RemarketingLocale {
  return v === "en" || v === "es" ? v : "pt";
}
type RemarketingCandidate = {
  flow: RemarketingFlowId; dedupeKey: string; email: string; locale: RemarketingLocale;
  vars: { nome: string; produto: string; valor: string; cupom: string; codigo: string; link: string };
  marketing: boolean;
};
export async function runEmailRemarketing(ctx: Ctx): Promise<{ sent: number; errors: number; skipped: string }> {
  const s = await loadSettings(ctx);
  const cfg = mergeRemarketingSettings(s.emailRemarketing);
  if (!cfg.enabled) return { sent: 0, errors: 0, skipped: "Remarketing desligado no Admin." };
  if (!orderEmailConfigured(s)) return { sent: 0, errors: 0, skipped: "SMTP não configurado/ligado no Admin." };
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const [orders, leads, logs, unsubs] = await Promise.all([
    db.select().from(schema.orders).orderBy(desc(schema.orders.id)).limit(1000),
    db.select().from(schema.couponLeads).orderBy(desc(schema.couponLeads.id)).limit(1000),
    db.select().from(schema.emailRemarketingLog).orderBy(desc(schema.emailRemarketingLog.id)).limit(5000),
    db.select().from(schema.emailUnsubscribes),
  ]);
  const unsubSet = new Set(unsubs.map((u) => u.email.toLowerCase()));
  const logByKey = new Map(logs.map((l) => [l.dedupeKey, l]));
  const approvedEmails = new Set(orders.filter((o) => o.paymentStatus === "aprovado").map((o) => o.email.toLowerCase()));
  const couponActive = (code: string) => s.coupons.some((c) => c.code.toUpperCase() === code && c.active);
  const signupCoupon = couponActive("VF15") ? "VF15" : couponActive("VFSHOP10") ? "VFSHOP10" : "";
  const candidates: RemarketingCandidate[] = [];
  const due = (flow: RemarketingFlowId, at: Date) => cfg.flows[flow].enabled && at.getTime() + cfg.flows[flow].delayHours * 3600_000 <= now;

  for (const o of orders) {
    const email = o.email.trim().toLowerCase();
    if (!email || unsubSet.has(email)) continue;
    const locale = remarketingLocale(o.locale);
    const first = o.customerName.trim().split(/\s+/)[0] ?? "";
    if (o.paymentStatus === "aguardando" && o.createdAt.getTime() > now - 14 * 86400_000 && due("pending", o.createdAt)) {
      candidates.push({ flow: "pending", dedupeKey: `pending:${o.code}`, email, locale, marketing: false,
        vars: { nome: first, produto: o.productTitle, valor: remarketingMoney(o.totalCents, o.currency, s), cupom: o.couponCode || "", codigo: o.code, link: `${STORE_BASE_URL}/#/rastrear` } });
    }
    if (o.status === "entregue") {
      let deliveredAt = o.createdAt;
      try { const st = JSON.parse(o.stageTimestamps || "{}") as Record<string, string>; if (st.entregue) deliveredAt = new Date(st.entregue); } catch { /* usa createdAt */ }
      if (due("postPurchase", deliveredAt)) {
        candidates.push({ flow: "postPurchase", dedupeKey: `post:${o.code}`, email, locale, marketing: o.contactConsent !== 1 ? false : true,
          vars: { nome: first, produto: o.productTitle, valor: remarketingMoney(o.totalCents, o.currency, s), cupom: "", codigo: o.code,
            link: o.productSlug === "escova" ? `${STORE_BASE_URL}/#/escova` : `${STORE_BASE_URL}/#/produto/${o.productSlug}` } });
      }
    }
  }
  // Recuperação: último pedido aprovado antigo, só com consentimento.
  const latestApproved = new Map<string, (typeof orders)[number]>();
  for (const o of orders) {
    if (o.paymentStatus !== "aprovado" || o.contactConsent !== 1) continue;
    const email = o.email.trim().toLowerCase();
    if (!latestApproved.has(email)) latestApproved.set(email, o);
  }
  for (const [email, o] of latestApproved) {
    if (unsubSet.has(email) || !due("winback", o.createdAt)) continue;
    candidates.push({ flow: "winback", dedupeKey: `winback:${email}:${o.code}`, email, locale: remarketingLocale(o.locale), marketing: true,
      vars: { nome: o.customerName.trim().split(/\s+/)[0] ?? "", produto: o.productTitle, valor: "", cupom: "", codigo: o.code, link: STORE_BASE_URL } });
  }
  for (const l of leads) {
    const email = l.email.trim().toLowerCase();
    if (!email || unsubSet.has(email) || l.contactConsent !== 1 || approvedEmails.has(email)) continue;
    const locale = remarketingLocale(l.locale);
    const vars = { nome: l.name.trim().split(/\s+/)[0] ?? "", produto: "", valor: "", cupom: signupCoupon, codigo: "", link: STORE_BASE_URL };
    if (signupCoupon && due("welcome", l.createdAt)) candidates.push({ flow: "welcome", dedupeKey: `welcome:lead:${l.id}`, email, locale, marketing: true, vars });
    if (signupCoupon && due("couponReminder", l.createdAt)) candidates.push({ flow: "couponReminder", dedupeKey: `coupon:lead:${l.id}`, email, locale, marketing: true, vars });
  }

  let sent = 0; let errors = 0;
  for (const c of candidates) {
    if (sent + errors >= cfg.batchSize) break;
    const existing = logByKey.get(c.dedupeKey);
    if (existing && existing.status !== "error") continue;
    if (c.marketing) {
      const mine = logs.filter((l) => l.email === c.email && l.status === "sent");
      const last30 = mine.filter((l) => l.createdAt.getTime() > now - 30 * 86400_000).length;
      if (last30 >= cfg.maxPerCustomer30Days) continue;
      const last = mine[0];
      if (last && cfg.minDaysBetween > 0 && last.createdAt.getTime() > now - cfg.minDaysBetween * 86400_000) continue;
    }
    // Link seguro do pedido pendente (72h, sem dado pessoal na URL).
    let vars = c.vars;
    if (c.flow === "pending") {
      const order = orders.find((o) => o.code === c.vars.codigo);
      if (order) {
        const token = Array.from({ length: 32 }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)]).join("");
        await db.insert(schema.assistedCheckoutLinks).values({
          tokenHash: createHash("sha256").update(token).digest("hex"),
          affiliateCode: order.affiliateCode, orderCode: order.code, productSlug: order.productSlug,
          quantity: order.quantity, couponCode: order.couponCode,
          expiresAt: new Date(now + 72 * 3600_000),
        });
        vars = { ...vars, link: `${STORE_BASE_URL}/#/assistido/${token}` };
      }
    }
    const unsubToken = Array.from({ length: 40 }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)]).join("");
    const unsubscribeUrl = `${STORE_BASE_URL}/unsubscribe?token=${unsubToken}`;
    if (existing) await db.delete(schema.emailRemarketingLog).where(eq(schema.emailRemarketingLog.id, existing.id));
    const inserted = await db.insert(schema.emailRemarketingLog).values({
      dedupeKey: c.dedupeKey, flow: c.flow, email: c.email, locale: c.locale, status: "sending",
      tokenHash: createHash("sha256").update(unsubToken).digest("hex"),
    }).returning();
    const logId = inserted[0]?.id;
    try {
      const mail = renderRemarketingEmail(cfg.flows[c.flow], c.locale, vars, unsubscribeUrl);
      await sendMailSmtp(
        { host: s.emailSmtpHost.trim(), port: s.emailSmtpPort, user: s.emailSmtpUser.trim(), pass: s.emailSmtpPass, from: s.emailFrom.trim() },
        { from: s.emailFrom.trim(), to: c.email, subject: mail.subject, text: mail.text, html: mail.html, listUnsubscribeUrl: unsubscribeUrl },
      );
      if (logId) await db.update(schema.emailRemarketingLog).set({ status: "sent" }).where(eq(schema.emailRemarketingLog.id, logId));
      sent++;
    } catch (e) {
      errors++;
      if (logId) await db.update(schema.emailRemarketingLog).set({ status: "error", error: e instanceof Error ? e.message.slice(0, 300) : "erro" }).where(eq(schema.emailRemarketingLog.id, logId));
    }
  }
  return { sent, errors, skipped: "" };
}

export async function handleEmailUnsubscribe(ctx: Ctx, token: string): Promise<{ ok: boolean; locale: RemarketingLocale }> {
  const db = ctx.db<typeof schema>();
  const hash = createHash("sha256").update(token).digest("hex");
  const rows = await db.select().from(schema.emailRemarketingLog).where(eq(schema.emailRemarketingLog.tokenHash, hash)).limit(1);
  const row = rows[0];
  if (!row) return { ok: false, locale: "pt" };
  await db.insert(schema.emailUnsubscribes).values({ email: row.email })
    .onConflictDoNothing();
  return { ok: true, locale: remarketingLocale(row.locale) };
}


export const Actions = {
  submitProductReview: defineAction({
    description: "Customer submits a product review; it stays pending until admin approval.",
    request: z.object({ slug: z.string().trim().min(1).max(80), name: z.string().trim().min(2).max(60), rating: z.number().int().min(1).max(5), body: z.string().trim().min(5).max(1000) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.catalogProducts).where(eq(schema.catalogProducts.slug, args.slug)).limit(1);
      if (!rows[0]) throw new Error("Produto não encontrado.");
      const settings = await loadSettings(ctx);
      const pending = settings.pendingProductReviews ?? [];
      pending.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, slug: args.slug, productTitle: rows[0].title, name: args.name, rating: args.rating, body: args.body, date: new Date().toISOString().slice(0,10) });
      await saveSettings(ctx, { ...settings, pendingProductReviews: pending.slice(0,200) });
      return { ok: true };
    },
  }),
  listPendingProductReviews: defineAction({
    description: "Admin lists product reviews waiting moderation.",
    request: z.object({ pin: z.string().max(40) }),
    response: z.object({ reviews: z.array(z.object({ id:z.string(), slug:z.string(), productTitle:z.string(), name:z.string(), rating:z.number(), body:z.string(), date:z.string() })) }),
    async handler(ctx, args) {
      const settings = await loadSettings(ctx); assertAdmin(settings, args.pin);
      return { reviews: settings.pendingProductReviews ?? [] };
    },
  }),
  moderateProductReview: defineAction({
    description: "Admin approves (publishes) or rejects a pending product review.",
    request: z.object({ pin: z.string().max(40), id: z.string().max(80), approve: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const settings = await loadSettings(ctx); assertAdmin(settings, args.pin);
      const pending = settings.pendingProductReviews ?? [];
      const item = pending.find(r => r.id === args.id);
      if (!item) return { ok: false };
      if (args.approve) {
        const db = ctx.db<typeof schema>();
        const rows = await db.select().from(schema.catalogProducts).where(eq(schema.catalogProducts.slug, item.slug)).limit(1);
        if (!rows[0]) return { ok: false };
        const current = parseImportedReviews(rows[0].importedReviews ?? "[]");
        const next = [{ name:item.name, rating:item.rating, title:"", body:item.body, titleEn:"", bodyEn:"", titleEs:"", bodyEs:"", photoUrl:"", videoUrl:"", date:item.date }, ...current];
        const rated = next.filter(r => r.rating > 0);
        const avg = rated.length ? (rated.reduce((a,r)=>a+r.rating,0)/rated.length).toFixed(1) : rows[0].rating;
        await db.update(schema.catalogProducts).set({ importedReviews: JSON.stringify(next), reviewsCount: next.length, rating: avg }).where(eq(schema.catalogProducts.slug, item.slug));
      }
      await saveSettings(ctx, { ...settings, pendingProductReviews: pending.filter(r => r.id !== args.id) });
      return { ok: true };
    },
  }),
  getStore: defineAction({
    description: "Returns the public store settings and all customer reviews. With a valid affiliate refCode, his own offer/marquee/buttons replace the official ones (only on his link).",
    request: z.object({ refCode: z.string().max(40).default("") }),
    response: z.object({
      settings: publicSettings,
      reviews: z.array(reviewShape),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      // O banco do Neon no ar começa vazio e as avaliações só eram
      // semeadas por ações manuais do Admin — por isso a loja no ar
      // ficou com 0 avaliações, a seção mostrava "Ainda não há
      // avaliações" e a bolinha de Stories sumia. No primeiro acesso
      // com a tabela vazia, roda os seeds de avaliações (idempotentes:
      // nunca duplicam nem apagam avaliações reais que já existam).
      await ensureReviewsSeeded(ctx);
      await ensureReviewTranslations(ctx);
      const rows = await db
        .select()
        .from(schema.reviews)
        .orderBy(desc(schema.reviews.id))
        .limit(200);
      const {
        adminPin: _pin,
        mpAccessToken: _token,
        paypalClientId: _ppId,
        paypalSecret: _ppSecret,
        paypalEnv: _ppEnv,
        suppliers: _suppliers,
        emailEnabled: _emailEnabled,
        emailFrom: _emailFrom,
        emailSmtpHost: _emailHost,
        emailSmtpPort: _emailPort,
        emailSmtpUser: _emailUser,
        emailSmtpPass: _emailPass,
        whatsappTemplates: _whatsappTemplates,
        affiliateCustomerAccessEnabled: _affCustEnabled,
        affiliateCustomerMsgPending: _affCustMsgP,
        affiliateCustomerMsgLead: _affCustMsgL,
        emailRemarketing: _emailRemarketing,
        affiliateCommission30Migrated: _commission30Migrated,
        pagarmeEnabled: _pmEnabled,
        pagarmeSecretKey: _pmSecret,
        pagarmeWebhookToken: _pmWebhook,
        appmaxEnabled: _amEnabled,
        appmaxClientId: _amClientId,
        appmaxClientSecret: _amSecret,
        appmaxWebhookToken: _amWebhook,
        stripeEnabled: _stEnabled,
        stripeSecretKey: _stSecret,
        stripeWebhookSecret: _stWebhook,
        stripeStatementDescriptor: _stDescriptor,
        ...pub
      } = s;
      void _pin;
      void _token;
      void _ppId;
      void _ppSecret;
      void _ppEnv;
      void _suppliers;
      void _emailEnabled;
      void _emailFrom;
      void _emailHost;
      void _emailPort;
      void _emailUser;
      void _emailPass;
      void _whatsappTemplates; void _affCustEnabled; void _affCustMsgP; void _affCustMsgL; void _emailRemarketing; void _commission30Migrated;
      void _amEnabled; void _amClientId; void _amSecret; void _amWebhook;
      void _stEnabled; void _stSecret; void _stWebhook; void _stDescriptor;
      void _pmEnabled; void _pmSecret; void _pmWebhook;
      // Personalização do afiliado (oferta/ledzinho/botões dele):
      // só com ref válido de afiliado aprovado; sem edição dele,
      // herda a oficial. Nunca altera a loja oficial.
      let offer = pub.offer;
      let buttons = pub.buttons;
      if (args.refCode.trim()) {
        const affRows = await db
          .select()
          .from(schema.affiliates)
          .where(eq(schema.affiliates.code, args.refCode.trim().toUpperCase()))
          .limit(1);
        const aff = affRows[0];
        if (aff && aff.active === 1 && aff.approved === 1) {
          try {
            const co = aff.customOffer ? JSON.parse(aff.customOffer) : null;
            if (co && typeof co === "object") {
              offer = { ...offer };
              for (const k of ["topBarEnabled","showMarquee","showOfferBar","namePt","nameEn","nameEs","subtitlePt","subtitleEn","subtitleEs","countdownMode","countdownEndsAt"] as const) {
                if (co[k] !== undefined && co[k] !== "") (offer as Record<string, unknown>)[k] = co[k];
              }
              for (const k of ["marqueePt","marqueeEn","marqueeEs"] as const) {
                if (Array.isArray(co[k]) && co[k].filter(Boolean).length > 0) offer[k] = co[k].filter(Boolean).slice(0, 10);
              }
            }
          } catch { /* JSON inválido: herda oficial */ }
          try {
            const cb = aff.customButtons ? JSON.parse(aff.customButtons) : null;
            if (cb && typeof cb === "object") {
              buttons = { ...buttons };
              for (const k of Object.keys(buttons) as Array<keyof typeof buttons>) {
                if (typeof cb[k] === "string" && cb[k].trim()) buttons[k] = cb[k].trim();
              }
              if (!/^#[0-9a-fA-F]{6}$/.test(buttons.color)) buttons.color = pub.buttons.color;
            }
          } catch { /* herda oficial */ }
        }
      }
      return {
        settings: {
          ...pub,
          offer,
          buttons,
          mpConfigured: s.mpAccessToken.trim().length > 0,
          paypalConfigured:
            s.paypalClientId.trim().length > 0 && s.paypalSecret.trim().length > 0,
          appmaxConfigured: appmaxConfigured(s),
          pagarmeConfigured: pagarmeConfigured(s),
          stripeConfigured: stripeConfigured(s),
        },
        reviews: rows.map((r) => ({
          id: r.id,
          name: r.name,
          rating: r.rating,
          title: r.title,
          body: r.body,
          titleEn: r.titleEn,
          bodyEn: r.bodyEn,
          titleEs: r.titleEs,
          bodyEs: r.bodyEs,
          photoUrl: r.photoUrl,
          videoUrl: r.videoUrl,
          verified: r.verified === 1,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  getCheckoutAffiliate: defineAction({
    description: "Public checkout helper: given an affiliate ref code and product, returns the affiliate's public display name and their best active coupon for that product, so checkout can show the referral and pre-apply the creator coupon instead of the store coupon. No personal contact data is returned.",
    request: z.object({
      code: z.string().trim().max(40).default(""),
      productSlug: z.string().max(80).default(""),
    }),
    response: z.object({
      affiliate: z.object({ name: z.string(), code: z.string() }).nullable(),
      coupon: z.object({ code: z.string(), percent: z.number() }).nullable(),
    }),
    async handler(ctx, args) {
      const code = args.code.trim().toUpperCase();
      if (!code) return { affiliate: null, coupon: null };
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.active !== 1 || aff.approved !== 1) return { affiliate: null, coupon: null };
      const s = await loadSettings(ctx);
      const slug = args.productSlug.trim();
      const mine = (s.coupons ?? [])
        .filter(
          (c) =>
            c.active !== false &&
            (c.affiliateCode ?? "").trim().toUpperCase() === code &&
            (!c.productSlug || c.productSlug === slug),
        )
        .sort((a, b) => b.percent - a.percent);
      const best = mine[0];
      const displayName =
        (aff.customStoreName ?? "").trim() ||
        aff.name.trim().split(/\s+/)[0] ||
        aff.code;
      return {
        affiliate: { name: displayName, code: aff.code },
        coupon: best
          ? { code: best.code.trim().toUpperCase(), percent: best.percent }
          : null,
      };
    },
  }),

  applyCoupon: defineAction({
    description: "Validates a coupon code and returns its discount percent. Scope is enforced: a disabled coupon never validates, a product coupon only validates for that product, and an affiliate coupon only validates for orders with that affiliate's ref.",
    request: z.object({
      code: z.string().min(1).max(30),
      productSlug: z.string().max(80).default(""),
      affiliateCode: z.string().max(40).default(""),
    }),
    response: z.object({
      valid: z.boolean(),
      percent: z.number(),
      message: z.string(),
    }),
    async handler(ctx, args) {
      if (
        args.productSlug.trim() === APPMAX_TEST_SLUG ||
        args.productSlug.trim() === PAYPAL_TEST_1USD_SLUG
      ) {
        return {
          valid: false,
          percent: 0,
          message: "Cupom não vale para o produto de teste interno.",
        };
      }
      const s = await loadSettings(ctx);
      const found = s.coupons.find(
        (c) => c.code.toUpperCase() === args.code.trim().toUpperCase(),
      );
      if (!found) {
        return { valid: false, percent: 0, message: "Cupom inválido ou expirado." };
      }
      if (found.active === false) {
        return { valid: false, percent: 0, message: "Este cupom está desativado." };
      }
      if (found.productSlug && found.productSlug !== args.productSlug.trim()) {
        return {
          valid: false,
          percent: 0,
          message: "Este cupom não vale para este produto.",
        };
      }
      if (
        found.affiliateCode &&
        found.affiliateCode.toUpperCase() !== args.affiliateCode.trim().toUpperCase()
      ) {
        return {
          valid: false,
          percent: 0,
          message: "Este cupom é de outro afiliado.",
        };
      }
      return {
        valid: true,
        percent: found.percent,
        message: `Cupom aplicado: ${found.percent}% de desconto.`,
      };
    },
  }),

  createOrder: defineAction({
    description:
      "Creates an order from the 3-step checkout, computing totals server-side and starting payment via the payment service. Supports a single payment method or a split payment in two parts (e.g. Pix + card, or two cards), plus affiliate attribution via the affiliate code captured from the affiliate link.",
    request: z.object({
      customerName: z.string().trim().min(3).max(120),
      email: z.string().trim().email().max(160),
      // CPF/CEP/UF são validados no handler por mercado: no Brasil, CPF
      // com 11 dígitos, CEP com 8 dígitos e UF com 2 letras; fora do
      // Brasil não há CPF nem CEP ViaCEP — vale código postal livre e
      // estado/região por extenso, e o CPF fica vazio.
      cpf: z.string().trim().max(18).default(""),
      phone: z.string().trim().min(10).max(20),
      cep: z.string().trim().min(2).max(20),
      street: z.string().trim().min(2).max(200),
      number: z.string().trim().min(1).max(20),
      complement: z.string().max(120).default(""),
      // Bairro é obrigatório no Brasil; fora do Brasil nem todo endereço
      // tem bairro, então pode ficar vazio no checkout internacional.
      neighborhood: z.string().trim().max(120).default(""),
      city: z.string().trim().min(2).max(120),
      uf: z.string().trim().min(1).max(60),
      quantity: z.number().int().min(1).max(20),
      shippingId: z.string().min(1).max(30),
      couponCode: z.string().max(30).default(""),
      paymentMethod: z.enum(["cartao", "pix", "boleto", "paypal", "stripe"]),
      // Split payment: exactly two parts whose amounts (shares of the
      // pre-Pix-discount total) must add up to the order total. Empty =
      // single payment with paymentMethod.
      paymentParts: z
        .array(
          z.object({
            method: z.enum(["cartao", "pix", "boleto", "paypal", "stripe"]),
            amountCents: z.number().int().min(100).max(100000000),
          }),
        )
        .max(2)
        .default([]),
      // Checkout próprio de cartão: para cada parte (ou o pagamento
      // único) em cartão no Brasil, o token do cartão criado no
      // navegador com a Public Key, as parcelas escolhidas (1-12) e a
      // bandeira — `partIndex` é o índice da parte em paymentParts (0 no
      // pagamento único). Só o token chega aqui: os dados do cartão
      // nunca passam pelo servidor. Sem token, o cartão cai no fluxo
      // antigo (Checkout Pro). Cartão internacional continua pelo PayPal.
      cardPayments: z
        .array(
          z.object({
            partIndex: z.number().int().min(0).max(1),
            token: z.string().trim().min(10).max(120),
            installments: z.number().int().min(1).max(12),
            paymentMethodId: z.string().trim().min(2).max(30),
            holderName: z.string().trim().max(80).default(""),
          }),
        )
        .max(2)
        .default([]),
      affiliateCode: z.string().max(40).default(""),
      // Order bump: o cliente marcou a caixinha do produto extra no
      // checkout. O servidor só aceita se o order bump estiver ligado
      // no Admin e com preço/título válidos; o valor é somado DEPOIS
      // dos descontos (cupom e quantidade valem só para o produto
      // principal) e não entra na comissão do afiliado.
      orderBump: z.boolean().default(false),
      // Order bumps do carrossel: slugs de produtos da vitrine que o
      // cliente adicionou no checkout. Preço/título/mercado são
      // resolvidos de novo no servidor; cliente nunca manda valor.
      orderBumpSlugs: z.array(z.string().trim().min(1).max(80)).max(6).default([]),
      // Which product is being bought: "" or "escova" = the main product
      // (the scrubber, from settings); any other value is the slug of a
      // vitrine product, which has its OWN price/title/photos/checkout
      // and never touches the scrubber's page.
      productSlug: z.string().max(80).default(""),
      // Variações escolhidas pelo cliente (cor, voltagem, modelo, kit):
      // nome da variação e rótulo da opção, validados contra o produto
      // no servidor; cada opção pode mudar o preço unitário.
      variations: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(80),
            option: z.string().trim().min(1).max(80),
          }),
        )
        .max(10)
        .optional(),
      // Mercado deste checkout: "br" (Brasil — Mercado Pago: Pix,
      // boleto, cartão) ou "intl" (fora do Brasil — PayPal e cartão
      // pelo PayPal, em US$). Não se misturam meios nem moedas.
      market: z.enum(["br", "intl"]).default("br"),
      // Idioma e moeda que o cliente viu na loja: o pedido guarda os
      // dois para a página do pedido/e-mail mostrarem os valores na
      // moeda certa (BRL no Brasil; USD ou EUR fora, via PayPal).
      locale: z.enum(["pt", "en", "es"]).default("pt"),
      currency: z.enum(["BRL", "USD", "EUR"]).default("BRL"),
      // IP do cliente coletado pelo Appmax JS (obrigatório na Appmax).
      customerIp: z.string().trim().max(60).default(""),
      // Consentimento opcional de contato comercial (loja/afiliado)
      // sobre pedido/oferta. Não trava a compra se desmarcado.
      contactConsent: z.boolean().default(false),
      // Origem do tráfego capturada na visita (Dashboard). Opcional:
      // checkout antigo/sem captura manda vazio e o pedido fica
      // "sem origem registrada".
      attribution: z.object({
        utmSource: z.string().max(200).default(""),
        utmMedium: z.string().max(200).default(""),
        utmCampaign: z.string().max(200).default(""),
        utmContent: z.string().max(200).default(""),
        utmTerm: z.string().max(200).default(""),
        referrer: z.string().max(500).default(""),
        landingPage: z.string().max(300).default(""),
        clickId: z.string().max(200).default(""),
      }).optional(),
    }),
    response: z.object({ order: orderShape }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      const market = args.market;
      const isAppmaxTestOrder = args.productSlug.trim() === APPMAX_TEST_SLUG;
      const isPaypalTest1UsdOrder =
        args.productSlug.trim() === PAYPAL_TEST_1USD_SLUG;
      if (isPaypalTest1UsdOrder) {
        await ensurePaypalTest1UsdProduct(ctx);
        if (
          market !== "intl" ||
          args.currency !== "USD" ||
          args.quantity !== 1 ||
          args.shippingId !== "internacional" ||
          args.couponCode.trim() ||
          args.orderBump ||
          args.orderBumpSlugs.length > 0 ||
          args.paymentMethod !== "paypal" ||
          args.paymentParts.length > 0
        ) {
          throw new Error(
            "Internal test product: buy 1 unit with PayPal, free international shipping, no coupon and no extra product, for a total of US$1.00.",
          );
        }
      }
      if (isAppmaxTestOrder) {
        await ensureAppmaxTestProduct(ctx);
        if (
          market !== "br" ||
          args.quantity !== 1 ||
          args.shippingId !== "padrao" ||
          args.couponCode.trim() ||
          args.orderBump ||
          args.orderBumpSlugs.length > 0 ||
          args.paymentMethod !== "pix" ||
          args.paymentParts.length > 0
        ) {
          throw new Error(
            "Produto de teste interno: compre 1 unidade no Pix, com frete padrão, sem cupom e sem produto extra.",
          );
        }
      }
      const orderCurrency =
        market === "br" ? "BRL" : args.currency === "EUR" ? "EUR" : "USD";
      const orderLocale = market === "br" ? "pt" : args.locale;
      const digitsOnly = (v: string) => v.replace(/\D/g, "");
      // Documento e endereço valem por mercado: no Brasil, CPF (11
      // dígitos), CEP (8 dígitos) e UF (2 letras); fora do Brasil não há
      // CPF nem CEP ViaCEP — vale código postal livre e estado/região
      // por extenso. Meios de pagamento também não se misturam: Pix e
      // boleto só existem no Brasil; PayPal só existe fora do Brasil.
      if (market === "br") {
        if (digitsOnly(args.cpf).length !== 11) {
          throw new Error("Informe um CPF válido com 11 dígitos.");
        }
        if (digitsOnly(args.cep).length !== 8) {
          throw new Error("Informe um CEP válido com 8 dígitos.");
        }
        if (args.uf.trim().length !== 2) {
          throw new Error("Informe a UF com 2 letras.");
        }
        const allMethods = [args.paymentMethod, ...args.paymentParts.map((p) => p.method)];
        if (allMethods.includes("paypal") || allMethods.includes("stripe")) {
          throw new Error("PayPal e Stripe só existem no checkout internacional.");
        }
        // Boleto desativado pelo dono (2026-12-18): novos pedidos no
        // Brasil só Pix/cartão, mesmo por chamada direta à API.
        // Pedidos antigos em boleto continuam no rastreio/Admin.
        if (allMethods.includes("boleto")) {
          throw new Error("Boleto desativado — pague com Pix ou cartão de crédito.");
        }
      } else {
        if (args.cep.trim().length < 2) {
          throw new Error("Informe o código postal.");
        }
        if (args.uf.trim().length < 2) {
          throw new Error("Informe o estado ou região.");
        }
        const allMethods = [args.paymentMethod, ...args.paymentParts.map((p) => p.method)];
        if (allMethods.some((m) => m === "pix" || m === "boleto")) {
          throw new Error("Pix e boleto só existem no checkout brasileiro.");
        }
      }
      // Frete: no mercado internacional a opção é única — "internacional",
      // com o valor configurado no Admin (Mercado Internacional).
      let ship =
        market === "intl" && args.shippingId === "internacional"
          ? {
              id: "internacional",
              name:
                orderLocale === "es"
                  ? "Envío internacional"
                  : orderLocale === "pt"
                    ? "Envio internacional"
                    : "International shipping",
              priceCents: s.intlShippingCents,
              eta: "5 a 15 dias úteis",
            }
          : s.shippingOptions.find((o) => o.id === args.shippingId);
      if (!ship) throw new Error("Opção de frete inválida.");
      const db = ctx.db<typeof schema>();

      // Affiliate attribution first: the affiliate's own price/title for
      // this product (set in HIS panel) applies to his sales.
      let affiliateUsed = "";
      let affiliateCommissionPercent = s.defaultCommissionPercent;
      if (!isAppmaxTestOrder && !isPaypalTest1UsdOrder && args.affiliateCode.trim()) {
        const aff = await db
          .select({
            code: schema.affiliates.code,
            active: schema.affiliates.active,
            commissionPercent: schema.affiliates.commissionPercent,
          })
          .from(schema.affiliates)
          .where(eq(schema.affiliates.code, args.affiliateCode.trim().toUpperCase()))
          .limit(1);
        if (aff[0] && aff[0].active === 1) {
          affiliateUsed = aff[0].code;
          affiliateCommissionPercent = aff[0].commissionPercent;
        }
      }
      let overrides = affiliateUsed
        ? await loadAffiliateOverrides(ctx, affiliateUsed)
        : new Map<string, AffiliateOverride>();
      // Produto pausado pelo afiliado no painel dele: a compra pelo
      // link dele vira compra normal da loja, sem preço nem comissão
      // dele neste produto.
      if (
        affiliateUsed &&
        args.productSlug.trim() &&
        overrides.get(args.productSlug.trim())?.paused
      ) {
        affiliateUsed = "";
        overrides = new Map<string, AffiliateOverride>();
      }

      // Resolve the product being bought — main product or vitrine slug.
      const wantedSlug = args.productSlug.trim();
      let productSlug = MAIN_PRODUCT_SLUG;
      // Produto vendável resolvido (vitrine ou escova): carrega variações,
      // desconto por quantidade próprio e comissão por produto. Produto
      // importado pelo afiliado não tem esses campos — fica null e valem
      // as regras globais da loja.
      let sellable: SellableProduct | null = null;
      let variationLabels: string[] = [];
      // Mercado do produto comprado: a escova é "both" (vende nos dois);
      // produto de vitrine usa o mercado dele ("br" | "intl" | "both").
      let productMarket = "both";
      let baseUnitPrice = s.priceCents;
      let unitPrice = s.priceCents;
      // Preço próprio em dólar do produto (página para a gringa): no
      // checkout internacional ele manda, convertido de volta para R$
      // pela taxa do Admin só para o total/PayPal fecharem no US$
      // exibido. Preço personalizado de afiliado em R$ desliga isso.
      let productPriceUsdCents = 0;
      let productTitle = s.productTitle;
      let productImage = s.photos[0] ?? "";
      if (wantedSlug && wantedSlug !== MAIN_PRODUCT_SLUG) {
        const rows = await db
          .select()
          .from(schema.catalogProducts)
          .where(eq(schema.catalogProducts.slug, wantedSlug))
          .limit(1);
        const prod = rows[0];
        if (!prod || prod.active !== 1) {
          // Produto importado PELO AFILIADO: não está na vitrine — só
          // vende pelo link dele, com o preço que ele definiu.
          if (!affiliateUsed) {
            throw new Error("Produto não encontrado ou indisponível na vitrine.");
          }
          const impRows = await db
            .select()
            .from(schema.affiliateImports)
            .where(
              and(
                eq(schema.affiliateImports.affiliateCode, affiliateUsed),
                eq(schema.affiliateImports.slug, wantedSlug),
              ),
            )
            .limit(1);
          const imp = impRows[0];
          if (!imp) {
            throw new Error("Produto não encontrado ou indisponível na vitrine.");
          }
          if (imp.priceCents <= 0) {
            throw new Error(
              "Este produto ainda está sem preço definido — o afiliado define o preço no painel dele antes de vender.",
            );
          }
          productSlug = imp.slug;
          productMarket = imp.market || "br";
          baseUnitPrice = imp.priceCents;
          unitPrice = imp.priceCents;
          productPriceUsdCents = imp.priceUsdCents ?? 0;
          productTitle = imp.title;
          productImage = parsePhotosJson(imp.photos)[0] ?? "";
          // Variações/descrição do produto dele valem no checkout como
          // as da vitrine (antes ficavam de fora e a variação escolhida
          // na página era recusada aqui).
          sellable = {
            slug: imp.slug,
            title: imp.title,
            subtitle: imp.subtitle ?? "",
            basePriceCents: imp.priceCents,
            compareAtCents: imp.compareAtCents,
            description: imp.description,
            photos: parsePhotosJson(imp.photos),
            supplier: imp.supplier,
            rating: imp.rating,
            reviewsCount: imp.reviewsCount,
            market: imp.market || "br",
            language: imp.language || "auto",
            specs: parseJsonList(imp.specs ?? "[]", isSpecItem),
            descriptionImage: imp.descriptionImage ?? "",
            beforeAfter: parseBeforeAfter(imp.beforeAfter ?? ""),
            importedReviews: parseImportedReviews(imp.importedReviews ?? "[]"),
            badges: parseStringList(imp.badges ?? "[]"),
            category: imp.category ?? "",
            variations: parseJsonList(imp.variations ?? "[]", isVariation),
            quantityTiers: parseJsonList(imp.quantityTiers ?? "[]", isTier),
            freeShipping: imp.freeShipping === 1,
            videoUrl: imp.videoUrl ?? "",
            descriptionBlocks: parseJsonList(
              imp.descriptionBlocks ?? "[]",
              isDescBlock,
            ),
            ...englishOfRow(imp),
            ...EMPTY_SPANISH,
            commissionType: "percent",
            commissionValue: 0,
          };
        } else {
          if (prod.priceCents <= 0) {
            throw new Error(
              "Este produto ainda está sem preço definido — o dono define o preço no Admin, na seção Vitrine, antes de vender.",
            );
          }
          const sellableResolved: SellableProduct = catalogRowToSellable(prod);
          // Cópia visual do afiliado vale no checkout dele: variação e
          // desconto por quantidade são validados contra a versão dele.
          sellable = sellableWithOverride(
            sellableResolved,
            overrides.get(prod.slug),
          );
          const applied = applyOverride(sellableResolved, overrides.get(prod.slug));
          productSlug = prod.slug;
          productMarket = prod.market || "br";
          baseUnitPrice = prod.priceCents;
          unitPrice = applied.salePriceCents;
          productPriceUsdCents =
            applied.priceUsdCents !== sellableResolved.priceUsdCents
              ? applied.priceUsdCents
              : applied.customPriceCents != null &&
                  applied.customPriceCents > 0
                ? 0
                : prod.priceUsdCents ?? 0;
          productTitle = applied.title;
          productImage = applied.photos[0] ?? "";
        }
      } else {
        const mainSellable = mainProductToSellable(s);
        sellable = sellableWithOverride(mainSellable, overrides.get(MAIN_PRODUCT_SLUG));
        const applied = applyOverride(mainSellable, overrides.get(MAIN_PRODUCT_SLUG));
        unitPrice = applied.salePriceCents;
        productTitle = applied.title;
        productImage = applied.photos[0] ?? productImage;
        productPriceUsdCents = applied.priceUsdCents !== mainSellable.priceUsdCents ? applied.priceUsdCents : applied.customPriceCents != null && applied.customPriceCents > 0 ? 0 : mainSellable.priceUsdCents;
      }
      // O produto só vende no mercado dele: um produto só do Brasil não
      // pode ser comprado no checkout internacional (e vice-versa).
      // "both" vende nos dois — é o caso da escova.
      if (productMarket !== "both" && productMarket !== market) {
        throw new Error(
          market === "intl"
            ? "Este produto só vende no Brasil."
            : "Este produto só vende fora do Brasil.",
        );
      }
      // Escova na gringa com frete incluso no preço (Admin > Mercado
      // Internacional, ligado por padrão): o cliente vê frete grátis e
      // o total continua preço + UM frete por pedido. Desconto de kit
      // e cupom seguem só sobre o produto, igual a antes.
      const includedShippingCents =
        market === "intl" &&
        s.brushIntlShippingIncluded !== false &&
        (!wantedSlug || wantedSlug === MAIN_PRODUCT_SLUG)
          ? s.intlShippingCents
          : 0;
      if (includedShippingCents > 0) {
        ship = {
          ...ship,
          name:
            orderLocale === "es"
              ? "Envío internacional gratis"
              : orderLocale === "pt"
                ? "Frete internacional grátis"
                : "Free international shipping",
          priceCents: 0,
        };
      }
      // Produto de teste do PayPal: frete zero para o teste pequeno
      // custar só os centavos do produto. Os outros produtinhos de
      // teste foram despublicados e não aceitam pedido.
      if (RETIRED_TEST_SLUGS.has(wantedSlug)) {
        throw new Error("Produto não encontrado ou indisponível na vitrine.");
      }
      if (
        market === "intl" &&
        (wantedSlug === PAYPAL_TEST_SLUG ||
          wantedSlug === PAYPAL_TEST_1USD_SLUG)
      ) {
        ship = {
          ...ship,
          name:
            orderLocale === "es"
              ? "Envío internacional gratis"
              : orderLocale === "pt"
                ? "Frete internacional grátis"
                : "Free international shipping",
          priceCents: 0,
        };
      }
      // Produto de teste da Appmax: frete padrão sempre grátis, mesmo
      // se o Admin mudar o preço da entrega padrão depois.
      if (isAppmaxTestOrder) {
        ship = { ...ship, id: "padrao", name: "Entrega Padrão", priceCents: 0 };
      }
      // Checkout internacional com preço próprio em dólar: o preço
      // unitário passa a ser esse US$ (em R$ pela taxa do Admin, para
      // o PayPal cobrar exatamente o dólar exibido na página).
      if (market === "intl" && productPriceUsdCents > 0) {
        unitPrice = Math.round(productPriceUsdCents * s.usdRate);
        baseUnitPrice = unitPrice;
      }
      // Variações escolhidas (cor, voltagem, modelo, kit): validadas
      // contra o produto — nome e opção precisam existir. Cada opção
      // pode mudar o preço unitário (acréscimo); a foto da primeira
      // opção com foto vira a foto do pedido.
      if (args.variations && args.variations.length > 0) {
        if (!sellable || sellable.variations.length === 0) {
          throw new Error("Este produto não tem variações.");
        }
        let photoSet = false;
        for (const chosen of args.variations) {
          // A página em inglês manda nome/opção em inglês: casa pelo
          // índice com a variação original (mesma ordem nas duas).
          let vIdx = sellable.variations.findIndex(
            (x) => x.name === chosen.name,
          );
          if (vIdx < 0)
            vIdx = sellable.variationsEn.findIndex(
              (x) => x.name === chosen.name,
            );
          const v = vIdx >= 0 ? sellable.variations[vIdx] : undefined;
          let oIdx = v
            ? v.options.findIndex((o) => o.label === chosen.option)
            : -1;
          if (oIdx < 0 && vIdx >= 0)
            oIdx = (sellable.variationsEn[vIdx]?.options ?? []).findIndex(
              (o) => o.label === chosen.option,
            );
          const opt = v && oIdx >= 0 ? v.options[oIdx] : undefined;
          if (!v || !opt) {
            throw new Error("Variação inválida para este produto.");
          }
          unitPrice += opt.priceDeltaCents;
          variationLabels.push(`${chosen.name}: ${chosen.option}`);
          if (opt.photo && !photoSet) {
            productImage = opt.photo;
            photoSet = true;
          }
        }
      }
      // Payment descriptions carry the bought product's own title, no
      // idioma que o cliente viu (a descrição aparece na tela do
      // PayPal para o cliente de fora).
      const paymentTitle =
        market === "intl"
          ? (orderLocale === "es"
              ? sellable?.titleEs || sellable?.titleEn
              : sellable?.titleEn) || productTitle
          : productTitle;
      const sPay: StoreSettings = { ...s, productTitle: paymentTitle, priceCents: unitPrice };
      const subtotal = unitPrice * args.quantity;
      // Progressive quantity discount (1/2/3+ units tiers) applies first;
      // the coupon percent then applies on the already-discounted subtotal,
      // so VFSHOP10 stacks cleanly on top of the tier discount. O produto
      // usa as faixas dele quando tem faixas próprias; senão, as globais.
      const tierPercent =
        sellable && sellable.quantityTiers.length > 0
          ? tierPercentForTiers(sellable.quantityTiers, args.quantity)
          : tierPercentFor(s, args.quantity);
      const tierDiscount = Math.round((subtotal * tierPercent) / 100);
      let discount = tierDiscount;
      let couponUsed = "";
      if (args.couponCode.trim()) {
        const c = s.coupons.find(
          (x) => x.code.toUpperCase() === args.couponCode.trim().toUpperCase(),
        );
        if (c) {
          // Escopo do cupom: desligado não vale; cupom de um produto só
          // vale naquele produto; cupom de um afiliado só vale nos
          // pedidos com o ref dele.
          if (c.active === false) {
            throw new Error("Este cupom está desativado.");
          }
          if (c.productSlug && c.productSlug !== productSlug) {
            throw new Error("Este cupom não vale para este produto.");
          }
          if (
            c.affiliateCode &&
            c.affiliateCode.toUpperCase() !== affiliateUsed.toUpperCase()
          ) {
            throw new Error("Este cupom é de outro afiliado.");
          }
          // VF15/VFAPP20 valem só na primeira compra: se o e-mail já
          // tem pedido na loja (pago ou aguardando pagamento), o cupom
          // não entra de novo — e um não acumula com o outro, porque o
          // pedido aceita um único cupom.
          if (isFirstPurchaseCoupon(c.code)) {
            const db = ctx.db<typeof schema>();
            const prior = await db
              .select({
                id: schema.orders.id,
                email: schema.orders.email,
                paymentStatus: schema.orders.paymentStatus,
              })
              .from(schema.orders);
            const email = args.email.trim().toLowerCase();
            const hasPrior = prior.some(
              (o) =>
                o.email.trim().toLowerCase() === email &&
                o.paymentStatus !== "cancelado" &&
                o.paymentStatus !== "recusado" &&
                o.paymentStatus !== "erro",
            );
            if (hasPrior) {
              throw new Error(
                "Este cupom vale só na primeira compra e este e-mail já tem pedido na loja. Remova o cupom para continuar.",
              );
            }
          }
          discount += Math.round(((subtotal - tierDiscount) * c.percent) / 100);
          couponUsed = c.code.toUpperCase();
        }
      }
      const baseTotal = subtotal - discount + includedShippingCents + ship.priceCents;
      // Order bump: valor fechado, somado depois de todos os descontos
      // do produto principal (quantidade, cupom e frete já estão no
      // baseTotal). Sem desconto Pix sobre o bump no pagamento único.
      const bumpEnabled =
        s.orderBump.enabled &&
        s.orderBump.priceCents > 0 &&
        s.orderBump.title.trim().length > 0;
      let orderBumpCents = 0;
      const orderBumpTitles: string[] = [];
      if (args.orderBump) {
        if (!bumpEnabled) {
          throw new Error("Order bump indisponível no momento.");
        }
        orderBumpCents += s.orderBump.priceCents;
        orderBumpTitles.push(s.orderBump.title.trim());
      }
      // Carrossel de relacionados: cada slug é validado contra a
      // vitrine ativa do mesmo mercado, sem duplicar o produto
      // principal nem repetir o mesmo bump. Preço do afiliado vale
      // quando há ref válido (produto pausado volta ao preço oficial);
      // fora do Brasil, preço próprio em dólar manda, igual ao
      // produto principal. Bump não recebe cupom/quantidade/Pix no
      // pagamento único e não entra na comissão do afiliado.
      const bumpSlugs = [...new Set(args.orderBumpSlugs.map((x) => x.trim()).filter(Boolean))];
      if (bumpSlugs.length > 0) {
        if (s.orderBump.carouselEnabled === false) {
          throw new Error("Order bump indisponível no momento.");
        }
        const configuredSlugs = (s.orderBump.productSlugs ?? []).map((x) => x.trim()).filter(Boolean);
        const sellableAll = await listSellableProducts(ctx, s, true, market);
        for (const slug of bumpSlugs) {
          if (slug === productSlug) continue;
          if (configuredSlugs.length > 0 && !configuredSlugs.includes(slug)) {
            throw new Error("Produto extra indisponível no momento.");
          }
          const found = sellableAll.find((x) => x.slug === slug);
          if (!found || found.basePriceCents <= 0 || found.variations.some((v) => v.options.length > 1)) {
            throw new Error("Produto extra indisponível no momento.");
          }
          const ov = overrides.get(slug);
          const appliedBump = applyOverride(found, ov?.paused ? undefined : ov);
          let bumpPrice = appliedBump.salePriceCents;
          const bumpUsd = appliedBump.priceUsdCents !== found.priceUsdCents
            ? appliedBump.priceUsdCents
            : appliedBump.customPriceCents != null && appliedBump.customPriceCents > 0
              ? 0
              : found.priceUsdCents;
          if (market === "intl" && bumpUsd > 0) {
            bumpPrice = Math.round(bumpUsd * s.usdRate);
          }
          if (bumpPrice <= 0) throw new Error("Produto extra indisponível no momento.");
          orderBumpCents += bumpPrice;
          orderBumpTitles.push(
            orderLocale === "en" && appliedBump.titleEn
              ? appliedBump.titleEn
              : appliedBump.title,
          );
        }
      }
      const orderBumpTitle = orderBumpTitles.join(" + ");
      const prePixTotal = baseTotal + orderBumpCents;
      const buyer: BuyerInfo = {
        name: args.customerName,
        email: args.email,
        cpf: args.cpf,
        phone: args.phone,
        complement: args.complement,
        ip: args.customerIp,
        cep: args.cep,
        street: args.street,
        number: args.number,
        neighborhood: args.neighborhood,
        city: args.city,
        uf: args.uf,
      };
      const code = makeOrderCode();

      let total: number;
      let paymentStatus: string;
      let paymentInfo: string;
      let paymentMethodStored: string;

      if (args.paymentParts.length === 2) {
        // ---- Split payment in two parts (one single order) ----
        const [p1, p2] = args.paymentParts;
        if (!p1 || !p2) throw new Error("Pagamento dividido inválido.");
        // Boleto desativado também no dividido — só Pix e cartão.
        if (p1.method === "boleto" || p2.method === "boleto") {
          throw new Error(
            "Boleto desativado — divida apenas entre Pix e cartão de crédito.",
          );
        }
        if (p1.amountCents + p2.amountCents !== prePixTotal) {
          throw new Error(
            "A soma das duas partes do pagamento precisa fechar exatamente o total do pedido.",
          );
        }
        // The Pix discount applies only to the Pix part(s) of the split.
        // (No pagamento dividido o desconto Pix incide sobre a parte em
        // Pix do total combinado, incluindo o order bump se houver.)
        const charged = args.paymentParts.map((p) =>
          p.method === "pix" && s.pixDiscountPercent > 0
            ? Math.round(p.amountCents * (1 - s.pixDiscountPercent / 100))
            : p.amountCents,
        );
        total = charged.reduce((a, b) => a + b, 0);
        discount += prePixTotal - total;
        // Appmax: parcela mínima de R$ 5,00 em cada cartão do
        // dividido. Valida antes de cobrar qualquer parte para não
        // gerar Pix nem aprovar um cartão e só depois descobrir que
        // o outro não podia parcelar daquele jeito.
        if (market === "br" && s.brGateway === "appmax" && appmaxConfigured(s)) {
          for (let i = 0; i < args.paymentParts.length; i++) {
            const part = args.paymentParts[i];
            if (part?.method !== "cartao") continue;
            const card = args.cardPayments.find((c) => c.partIndex === i);
            const amount = charged[i] ?? 0;
            const maxInstallments = Math.max(1, Math.floor(amount / 500));
            if (card && card.installments > maxInstallments) {
              throw new Error(
                `Na parte ${i + 1}, o cartão de ${formatBRL(amount / 100)} pode parcelar em até ${maxInstallments}x na Appmax, porque cada parcela precisa ser de pelo menos R$ 5,00.`,
              );
            }
          }
        }
        const results: PaymentResult[] = new Array(args.paymentParts.length);
        // O cartão é cobrado PRIMEIRO: se ele for recusado, o pedido
        // nem é criado e nenhuma cobrança de Pix chega a ser gerada —
        // o cliente corrige os dados na hora, sem pedido duplicado e
        // sem Pix órfão no Mercado Pago. Os resultados ficam no índice
        // original de cada parte.
        const chargeOrder = args.paymentParts
          .map((_, i) => i)
          .sort(
            (a, b) =>
              (args.paymentParts[a]?.method === "cartao" ? 0 : 1) -
              (args.paymentParts[b]?.method === "cartao" ? 0 : 1),
          );
        for (const i of chargeOrder) {
          const part = args.paymentParts[i];
          const amount = charged[i];
          if (!part || amount === undefined) {
            throw new Error("Pagamento dividido inválido.");
          }
          // Cartão internacional é cobrado pelo PayPal, não pelo
          // Mercado Pago (que só existe no Brasil).
          const payMethod =
            market === "intl" && part.method === "cartao" ? (stripeConfigured(s) ? "stripe" : "paypal") : part.method;
          // Checkout próprio de cartão (só no Brasil): o token da parte,
          // buscado por partIndex em cardPayments.
          const card =
            market === "br" && part.method === "cartao"
              ? args.cardPayments.find((c) => c.partIndex === i)
              : undefined;
          results[i] = await createPayment(
            sPay,
            payMethod,
            code,
            amount,
            buyer,
            `-parte${i + 1}`,
            card,
            orderCurrency === "EUR" ? "EUR" : "USD",
            orderLocale,
          );
          // Cartão recusado para o dividido na hora: não gera o Pix
          // nem cobra o segundo cartão depois de uma recusa. Se um
          // cartão anterior já aprovou ou entrou em análise, o pedido
          // é criado pendente abaixo para essa cobrança não ficar
          // órfã fora da VF Shop.
          if (part.method === "cartao" && results[i]?.status === "recusado") {
            break;
          }
        }
        const parts = args.paymentParts.map((p, i) => {
          const r = results[i];
          let info: Record<string, unknown> = {};
          try {
            info = JSON.parse(r?.info ?? "{}") as Record<string, unknown>;
          } catch {
            info = {};
          }
          return {
            method: p.method,
            amountCents: charged[i] ?? p.amountCents,
            status: r?.status ?? "erro",
            info,
          };
        });
        // Cartão recusado sem nenhuma parte aprovada/em análise: o
        // pedido NÃO é criado — o erro volta para o checkout com o
        // motivo, e o cliente corrige os dados do cartão ou troca a
        // forma de pagamento, sem pedido duplicado e sem Pix gerado.
        // Se a outra parte já aprovou ou entrou em análise (cartão +
        // cartão), o pedido É criado pendente com as duas partes
        // registradas: a cobrança aprovada nunca fica órfã e a parte
        // recusada aparece na página do pedido para concluir com a
        // loja. (Erro de configuração/API, status "erro", mantém o
        // comportamento antigo: pedido registrado para acompanhar.)
        const refusedPart = parts.find(
          (p) => p.method === "cartao" && p.status === "recusado",
        );
        const hasChargedPart = parts.some(
          (p) => p.status === "aprovado" || p.status === "aguardando",
        );
        if (refusedPart && !hasChargedPart) {
          const note =
            typeof (refusedPart.info as Record<string, unknown>).note === "string"
              ? String((refusedPart.info as Record<string, unknown>).note)
              : "";
          throw new Error(note || "O pagamento com cartão foi recusado.");
        }
        paymentStatus = parts.every((p) => p.status === "aprovado")
          ? "aprovado"
          : refusedPart
            ? "aguardando"
            : parts.some((p) => p.status === "erro")
              ? "erro"
              : "aguardando";
        paymentInfo = JSON.stringify({ split: true, parts });
        paymentMethodStored = "dividido";
      } else {
        // ---- Single payment (previous behavior) ----
        // Desconto Pix só sobre o produto principal: o order bump é
        // valor fechado e entra integral no total.
        total = baseTotal;
        if (args.paymentMethod === "pix" && s.pixDiscountPercent > 0) {
          total = Math.round(total * (1 - s.pixDiscountPercent / 100));
        }
        total += orderBumpCents;
        // Cartão internacional não passa pelo Mercado Pago: é cobrado na
        // página segura do PayPal, em dólar (USD). O método guardado no
        // pedido continua "cartao" — o `mode: "paypal"` dentro do
        // paymentInfo é o que diz onde ele foi cobrado.
        const payMethod =
          market === "intl" && args.paymentMethod === "cartao"
            ? (stripeConfigured(s) ? "stripe" : "paypal")
            : args.paymentMethod;
        // Checkout próprio de cartão (só no Brasil): o token criado no
        // navegador, com as parcelas escolhidas (partIndex 0).
        const card =
          market === "br" && args.paymentMethod === "cartao"
            ? args.cardPayments.find((c) => c.partIndex === 0)
            : undefined;
        const payment = await createPayment(
          sPay,
          payMethod,
          code,
          total,
          buyer,
          "",
          card,
          orderCurrency === "EUR" ? "EUR" : "USD",
          orderLocale,
        );
        // Cartão recusado: o pedido NÃO é criado — o erro volta para o
        // checkout com o motivo, e o cliente corrige os dados do cartão
        // ou troca a forma de pagamento, sem pedido duplicado.
        if (args.paymentMethod === "cartao" && market === "br" && payment.status === "recusado") {
          let note = "";
          try {
            const info = JSON.parse(payment.info) as Record<string, unknown>;
            if (typeof info.note === "string") note = info.note;
          } catch {
            note = "";
          }
          throw new Error(note || "O pagamento com cartão foi recusado.");
        }
        paymentStatus = payment.status;
        paymentInfo = payment.info;
        paymentMethodStored = args.paymentMethod;
      }

      // Financial snapshot of this sale: fee (Admin-configured %) and
      // affiliate commission are computed on the MAIN product's charged
      // total only — the order bump goes 100% to the owner.
      const mainChargedTotal = Math.max(0, total - orderBumpCents);
      let affiliateGainCents = 0;
      let feeCents = Math.round((mainChargedTotal * s.feePercent) / 100);
      let ownerProfitCents = total - feeCents;
      if (affiliateUsed) {
        const perUnit = affiliateEconomics({
          baseCents: baseUnitPrice,
          saleCents: unitPrice,
          commissionPercent: affiliateCommissionPercent,
          feePercent: s.feePercent,
        });
        const markupTotal = perUnit.markupCents * args.quantity;
        // Comissão por produto (definida no Admin ou no painel do
        // afiliado): fixa em R$ por unidade ou % da venda. Vale mais que
        // a % geral do afiliado; sem comissão por produto, vale a % dele.
        // O ganho do afiliado = adicional + comissão − taxa; o lucro do
        // dono = total − taxa − ganho do afiliado.
        const commissionTotal =
          sellable && sellable.commissionValue > 0
            ? sellable.commissionType === "fixed"
              ? sellable.commissionValue * args.quantity
              : Math.round((mainChargedTotal * sellable.commissionValue) / 100)
            : Math.round(
                (mainChargedTotal * affiliateCommissionPercent) / 100,
              );
        affiliateGainCents = Math.max(
          0,
          markupTotal + commissionTotal - feeCents,
        );
        ownerProfitCents = total - feeCents - affiliateGainCents;
      }

      const now = new Date();
      const inserted = await db
        .insert(schema.orders)
        .values({
          code,
          customerName: args.customerName,
          email: args.email,
          cpf: args.cpf,
          phone: args.phone,
          cep: args.cep,
          street: args.street,
          number: args.number,
          complement: args.complement,
          neighborhood: args.neighborhood,
          city: args.city,
          // No Brasil a UF vai em maiúsculas (2 letras); fora do Brasil
          // o estado/região vai por extenso, como o cliente digitou.
          uf: market === "br" ? args.uf.toUpperCase() : args.uf,
          productTitle,
          productImage,
          productSlug,
          variation: variationLabels.join(" · "),
          baseUnitPriceCents: baseUnitPrice,
          affiliateGainCents,
          feeCents,
          ownerProfitCents,
          quantity: args.quantity,
          // Com frete incluso, subtotal/unitário guardados já trazem o
          // frete dentro do preço e o frete aparece grátis no rastreio.
          unitPriceCents:
            includedShippingCents > 0
              ? Math.round((subtotal + includedShippingCents) / args.quantity)
              : unitPrice,
          subtotalCents: subtotal + includedShippingCents,
          orderBumpCents,
          orderBumpTitle,
          shippingCents: ship.priceCents,
          discountCents: discount,
          totalCents: total,
          couponCode: couponUsed,
          shippingName: ship.name,
          paymentMethod: paymentMethodStored,
          paymentStatus,
          paymentInfo,
          affiliateCode: affiliateUsed,
          contactConsent: args.contactConsent ? 1 : 0,
          utmSource: args.attribution?.utmSource.trim() ?? "",
          utmMedium: args.attribution?.utmMedium.trim() ?? "",
          utmCampaign: args.attribution?.utmCampaign.trim() ?? "",
          utmContent: args.attribution?.utmContent.trim() ?? "",
          utmTerm: args.attribution?.utmTerm.trim() ?? "",
          referrer: args.attribution?.referrer.trim() ?? "",
          landingPage: args.attribution?.landingPage.trim() ?? "",
          clickId: args.attribution?.clickId.trim() ?? "",
          market,
          locale: orderLocale,
          currency: orderCurrency,
          // O pedido só nasce "confirmado" quando o pagamento já foi
          // aprovado na criação. Com o pagamento ainda pendente (Pix não
          // pago, cartão/boleto aguardando), ele nasce "pendente": a
          // página de confirmação mostra "Seu pedido está pendente" e a
          // linha do tempo não marca "Pedido Confirmado" nem
          // "Em Preparação". O Admin pode avançar o status manualmente,
          // como antes — aí a página passa a mostrar o acompanhamento
          // normal. Pedidos antigos (status "confirmado" + pagamento
          // "aguardando") continuam sendo tratados como pendentes na
          // página de confirmação (ver isAwaitingPayment em Tracking).
          status: paymentStatus === "aprovado" ? "confirmado" : "pendente",
          trackingCode: "",
          stageTimestamps: JSON.stringify(
            paymentStatus === "aprovado"
              ? { confirmado: now.toISOString() }
              : { pendente: now.toISOString() },
          ),
          createdAt: now,
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível criar o pedido.");
      ctx.invalidateQueries();
      // E-mail automático do pedido (como Shopee/Mercado Livre): a loja
      // manda do e-mail de suporte a cobrança gerada — Pix, boleto ou
      // cartão — para o cliente finalizar o pagamento. É assíncrono e
      // nunca trava nem quebra o pedido: sem configuração ou se o SMTP
      // falhar, só fica no log do servidor (ver sendOrderEmail).
      {
        const order = toOrder(row);
        let parts: OrderEmailPart[] | null = null;
        let single = { copyPaste: "", payUrl: "", qrCodeBase64: "" };
        try {
          const parsed = JSON.parse(order.paymentInfo) as Record<string, unknown>;
          if (parsed.split === true && Array.isArray(parsed.parts)) {
            parts = (parsed.parts as Array<Record<string, unknown>>).map((p) => {
              const info = (p.info ?? {}) as Record<string, unknown>;
              return {
                method: String(p.method ?? ""),
                amountCents: Number(p.amountCents ?? 0),
                status: String(p.status ?? ""),
                copyPaste: typeof info.copyPaste === "string" ? info.copyPaste : "",
                payUrl: typeof info.payUrl === "string" ? info.payUrl : "",
                qrCodeBase64:
                  typeof info.qrCodeBase64 === "string" ? info.qrCodeBase64 : "",
              };
            });
          } else {
            single = {
              copyPaste: typeof parsed.copyPaste === "string" ? parsed.copyPaste : "",
              payUrl: typeof parsed.payUrl === "string" ? parsed.payUrl : "",
              qrCodeBase64:
                typeof parsed.qrCodeBase64 === "string" ? parsed.qrCodeBase64 : "",
            };
          }
        } catch {
          parts = null;
          single = { copyPaste: "", payUrl: "", qrCodeBase64: "" };
        }
        const emailData: OrderEmailData = {
          code: order.code,
          customerName: order.customerName,
          email: order.email,
          productTitle: order.productTitle,
          productImage: order.productImage,
          quantity: order.quantity,
          subtotalCents: order.subtotalCents,
          discountCents: order.discountCents,
          shippingCents: order.shippingCents,
          shippingName: order.shippingName,
          orderBumpCents: order.orderBumpCents,
          orderBumpTitle: order.orderBumpTitle,
          totalCents: order.totalCents,
          couponCode: order.couponCode,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          parts,
          single,
          market,
          usdRate: s.usdRate,
          eurPerUsd: s.eurPerUsd,
          currency: orderCurrency,
          locale: orderLocale,
        };
        void sendOrderEmail(s, emailData);
      }
      // Push de venda para o aparelho do dono (Admin > Pedidos >
      // Notificações). Fire-and-forget: sem inscrição ou com falha,
      // o pedido segue normal.
      {
        const order = toOrder(row);
        // Pago já na criação: só o aviso de pago, sem duplicar com
        // "gerado". Pendente (ex.: Pix gerado): só o aviso de gerado;
        // o de pago sai quando a confirmação chegar.
        if (order.paymentStatus === "aprovado") void recordPurchaseFunnelEvent(ctx, row, s);
        notifyOrderPush(ctx, order.paymentStatus === "aprovado" ? "paid" : "created", order);
      }
      return { order: toOrder(row) };
    },
  }),

  lookupOrder: defineAction({
    description:
      "Public order lookup for the tracking page: finds orders by order code, e-mail or CPF.",
    request: z.object({ query: z.string().trim().min(3).max(160) }),
    response: z.object({ orders: z.array(orderShape) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.orders)
        .orderBy(desc(schema.orders.id))
        .limit(200);
      const q = args.query.trim().toLowerCase();
      const qDigits = q.replace(/\D/g, "");
      const matches = rows.filter((r) => {
        if (r.code.toLowerCase() === q) return true;
        if (r.email.toLowerCase() === q) return true;
        if (qDigits.length >= 11 && r.cpf.replace(/\D/g, "") === qDigits)
          return true;
        return false;
      });
      return { orders: matches.slice(0, 10).map((r) => toOrder(r)) };
    },
  }),

  getOrder: defineAction({
    description: "Returns one order by its public order code.",
    request: z.object({ code: z.string().min(3).max(40) }),
    response: z.object({ order: orderShape.nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.code, args.code.trim().toUpperCase()))
        .limit(1);
      let row = rows[0];
      // Pedido Appmax pendente: reconsulta a API oficial antes de
      // responder, para o cliente (e o Admin) verem o pago mesmo se
      // o webhook não chegou. Throttle interno de 1 minuto.
      if (row && row.paymentStatus !== "aprovado") {
        let hasAppmax = false;
        try { hasAppmax = appmaxIdsInInfo(JSON.parse(row.paymentInfo), true).length > 0; } catch { hasAppmax = false; }
        if (hasAppmax) {
          await runAppmaxReconciliation(ctx);
          const fresh = await db
            .select()
            .from(schema.orders)
            .where(eq(schema.orders.code, args.code.trim().toUpperCase()))
            .limit(1);
          row = fresh[0] ?? row;
        }
      }
      return { order: row ? toOrder(row) : null };
    },
  }),

  capturePayPalOrder: defineAction({
    description:
      "Confirms a PayPal payment after the buyer returns from PayPal: re-checks the PayPal order server-side, captures it if approved, and marks the store order as paid. Idempotent and safe to call from the public order page.",
    request: z.object({ code: z.string().min(3).max(40) }),
    response: z.object({ order: orderShape.nullable(), message: z.string() }),
    async handler(ctx, args) {
      const result = await capturePayPalForOrder(ctx, args.code);
      return {
        order: result.row ? toOrder(result.row) : null,
        message: result.message,
      };
    },
  }),

  retryPayPalPayment: defineAction({
    description:
      "Recreates the PayPal approval for a pending international order whose PayPal payment could not start (or was cancelled), updating the same order instead of creating a new one. Nothing is charged until the buyer approves on PayPal.",
    request: z.object({ code: z.string().min(3).max(40) }),
    response: z.object({ order: orderShape.nullable(), message: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.code, args.code.trim().toUpperCase()))
        .limit(1);
      const row = rows[0];
      if (!row) return { order: null, message: "pedido nao encontrado" };
      if (row.paymentStatus === "aprovado")
        return { order: toOrder(row), message: "ja aprovado" };
      let info: Record<string, unknown> = {};
      try {
        info = JSON.parse(row.paymentInfo) as Record<string, unknown>;
      } catch {
        info = {};
      }
      const viaPaypal =
        info.mode === "paypal" ||
        info.method === "paypal" ||
        row.paymentMethod === "paypal";
      if (!viaPaypal || info.split === true)
        return { order: toOrder(row), message: "pedido nao e PayPal simples" };
      // Trava anti-spam: uma nova tentativa por minuto por pedido.
      const lastRetry = Number(info.lastRetryAt) || 0;
      if (Date.now() - lastRetry < 60_000)
        return { order: toOrder(row), message: "aguarde um minuto para tentar de novo" };
      const currency = row.currency === "EUR" ? "EUR" : "USD";
      const locale =
        row.locale === "es" ? "es" : row.locale === "pt" ? "pt" : "en";
      const payment = await createPayPalPayment(
        s,
        row.code,
        row.totalCents,
        `-retry-${Date.now()}`,
        currency,
        locale,
      );
      const newInfo = JSON.parse(payment.info) as Record<string, unknown>;
      newInfo.lastRetryAt = Date.now();
      const paymentInfo = JSON.stringify(newInfo);
      await db
        .update(schema.orders)
        .set({ paymentInfo, paymentStatus: payment.status })
        .where(eq(schema.orders.id, row.id));
      ctx.invalidateQueries();
      const updated = {
        ...row,
        paymentInfo,
        paymentStatus: payment.status,
      } as OrderRow;
      return {
        order: toOrder(updated),
        message:
          payment.status === "erro"
            ? "PayPal ainda nao conseguiu iniciar; nada foi cobrado"
            : "aprovacao PayPal recriada",
      };
    },
  }),

  adminLogin: defineAction({
    description: "Checks the admin PIN and returns the full store settings for the Admin panel.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      settings: settingsSchema.extend({
        mpPublicKey: z.string(),
        mpAccessToken: z.string(),
        // Só o TIPO do token salvo (nunca o valor): o Admin usa para
        // mostrar em que modo o Mercado Pago está (produção/teste).
        mpTokenKind: z.enum(["none", "test", "access", "public_key", "unknown"]),
        paypalClientId: z.string(),
        paypalSecret: z.string(),
        paypalEnv: z.enum(["sandbox", "live"]),
        suppliers: suppliersSchema,
        defaultCommissionPercent: z.number(),
        // E-mail de pedidos (a senha vai como as outras: o Admin mostra
        // o campo como senha e "Deixe vazio para manter" ao salvar).
        emailEnabled: z.boolean(),
        emailFrom: z.string(),
        emailSmtpHost: z.string(),
        emailSmtpPort: z.number(),
        emailSmtpUser: z.string(),
        emailSmtpPass: z.string(),
        brGateway: z.enum(["mercadopago", "appmax", "pagarme"]),
        pagarmeEnabled: z.boolean(),
        pagarmeEnv: z.enum(["sandbox", "production"]),
        pagarmeSecretKey: z.string(),
        pagarmePublicKey: z.string(),
        pagarmeStatementDescriptor: z.string(),
        pagarmeMaxInstallments: z.number(),
        pagarmeWebhookToken: z.string(),
        appmaxEnabled: z.boolean(),
        appmaxEnv: z.enum(["sandbox", "production"]),
        appmaxClientId: z.string(),
        appmaxClientSecret: z.string(),
        appmaxExternalId: z.string(),
        appmaxStoreName: z.string(),
        appmaxMaxInstallments: z.number(),
        appmaxWebhookToken: z.string(),
        stripeEnabled: z.boolean(),
        stripeEnv: z.enum(["sandbox", "production"]),
        stripePublishableKey: z.string(),
        stripeSecretKey: z.string(),
        stripeWebhookSecret: z.string(),
        stripeStatementDescriptor: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const { adminPin: _pin, ...rest } = s;
      void _pin;
      // A senha do SMTP nunca é devolvida ao Admin depois de salva: o
      // campo volta vazio e "Deixe vazio para manter a senha atual" —
      // ao salvar vazio, o updateSettings mantém a senha antiga.
      return { settings: { ...rest, emailSmtpPass: "", appmaxClientSecret: "", pagarmeSecretKey: "", stripeSecretKey: "", stripeWebhookSecret: "", mpTokenKind: classifyMpToken(s.mpAccessToken).kind } };
    },
  }),

  testMercadoPagoConnection: defineAction({
    description:
      "Diagnóstico do Mercado Pago no Admin (PIN required): faz um GET de leitura em /users/me com o Access Token salvo e devolve só o resultado — sem expor o token. Distingue token vazio, de teste (TEST-), válido de produção, inválido/expirado/revogado (401) e conta sem permissão (403 / 'policy returned UNAUTHORIZED'). Um token aceito aqui NÃO prova que o checkout vai funcionar: o /users/me não testa a permissão do Checkout Pro, então o resultado 'ok' traz o aviso sobre isso.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      status: z.enum([
        "empty",
        "test",
        "ok",
        "invalid",
        "unauthorized_policy",
        "error",
      ]),
      tokenKind: z.enum(["none", "test", "access", "public_key", "unknown"]),
      tokenLength: z.number(),
      hasSpaces: z.boolean(),
      mpUserId: z.number().nullable(),
      nickname: z.string(),
      message: z.string(),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const info = classifyMpToken(s.mpAccessToken);
      const base = {
        tokenKind: info.kind,
        tokenLength: info.length,
        hasSpaces: info.hasSpaces,
        mpUserId: null as number | null,
        nickname: "",
      };
      if (info.kind === "none") {
        return {
          ...base,
          status: "empty" as const,
          message:
            "Nenhum Access Token salvo no Admin. Copie o Access Token de produção no painel do Mercado Pago (Suas integrações → Credenciais de produção) e salve-o no Admin da loja — não é a Public Key.",
        };
      }
      // GET de leitura: valida o token sem criar cobrança nem preferência.
      let res: Response;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 10_000);
        try {
          res = await fetch("https://api.mercadopago.com/users/me", {
            method: "GET",
            headers: { Authorization: `Bearer ${info.normalized}` },
            signal: ctrl.signal,
          });
        } finally {
          clearTimeout(timer);
        }
      } catch {
        return {
          ...base,
          status: "error" as const,
          message:
            "Sem resposta do Mercado Pago (tempo esgotado ou rede indisponível). Tente novamente em instantes.",
        };
      }
      let data: Record<string, unknown> = {};
      try {
        data = asRecord(await res.json());
      } catch {
        data = {};
      }
      const mpUserId =
        typeof data.id === "number" ? (data.id as number) : null;
      const nickname = asString(data.nickname);
      const withAccount = { ...base, mpUserId, nickname };
      if (res.ok) {
        if (info.kind === "test") {
          return {
            ...withAccount,
            status: "test" as const,
            message:
              "O token foi aceito, mas é um TOKEN DE TESTE (começa com TEST-). Token de teste não gera cobrança real: Pix, boleto e cartão ficam só em simulação. Troque pelo Access Token de produção (Suas integrações → Credenciais de produção) e salve-o no Admin.",
          };
        }
        if (info.kind === "public_key") {
          return {
            ...withAccount,
            status: "invalid" as const,
            message:
              "O campo salvo parece ser a PUBLIC KEY, não o Access Token — a Public Key não autoriza chamadas à API. Copie o Access Token de produção no painel do Mercado Pago (Suas integrações → Credenciais de produção) e salve-o no Admin.",
          };
        }
        return {
          ...withAccount,
          status: "ok" as const,
          message:
            "Token de produção válido: o Mercado Pago aceitou o Access Token e devolveu os dados da conta. Atenção: este teste só confirma o token — ele NÃO testa a permissão do Checkout Pro. Se o checkout ainda falhar com 'At least one policy returned UNAUTHORIZED', o problema é a conta: confira no painel do Mercado Pago se a conta está verificada e com o Checkout Pro habilitado (Suas integrações → Credenciais de produção).",
        };
      }
      if (res.status === 401) {
        const keyHint =
          info.kind === "public_key"
            ? " O campo salvo parece ser a PUBLIC KEY, não o Access Token."
            : "";
        return {
          ...withAccount,
          status: "invalid" as const,
          message:
            `Token inválido, expirado ou revogado (o Mercado Pago devolveu 401).${keyHint} Copie novamente o Access Token de produção no painel do Mercado Pago (Suas integrações → Credenciais de produção) e salve-o no Admin da loja — sem espaços e sem a Public Key.`,
        };
      }
      if (res.status === 403) {
        return {
          ...withAccount,
          status: "unauthorized_policy" as const,
          message:
            "O token é reconhecido, mas a conta NÃO tem permissão para esta operação (o Mercado Pago devolveu 403 — é o mesmo 'policy returned UNAUTHORIZED' do pedido que falhou). Confira no painel do Mercado Pago: a conta precisa estar verificada e com o Checkout Pro habilitado (Suas integrações → Credenciais de produção). Se a conta for nova ou estiver com pendências de verificação, o Mercado Pago bloqueia a criação de cobranças até resolver.",
        };
      }
      return {
        ...withAccount,
        status: "error" as const,
        message: `O Mercado Pago devolveu um erro inesperado${mpErrorDetail(data, res.status) ? ` (${mpErrorDetail(data, res.status)})` : ` (HTTP ${res.status})`}. Tente novamente em instantes.`,
      };
    },
  }),


  testPayPalConnection: defineAction({
    description: "Diagnóstico do PayPal no Admin (PIN required): autentica com Client ID/Secret salvos e devolve só se as credenciais do ambiente escolhido foram aceitas — sem expor as chaves e sem criar cobrança.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ status: z.enum(["empty", "ok", "error"]), message: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx); assertAdmin(s, args.pin);
      if (!s.paypalClientId.trim() || !s.paypalSecret.trim()) return { status: "empty" as const, message: "Salve o Client ID e o Secret Live do PayPal no Admin antes de testar. Nunca mande as chaves no chat." };
      const auth = await paypalAccessToken(s);
      if (!auth.token) return { status: "error" as const, message: `O PayPal não aceitou as credenciais salvas no ambiente ${s.paypalEnv === "live" ? "produção (live)" : "sandbox"} (${auth.error}). Confira se Client ID e Secret são do mesmo app e do mesmo ambiente.` };
      return { status: "ok" as const, message: `Credenciais do PayPal aceitas no ambiente ${s.paypalEnv === "live" ? "produção (live)" : "sandbox"}. Este teste confirma as chaves; a prova final é abrir a tela do PayPal num pedido e fazer o teste pequeno conferindo o nome do recebedor.` };
    },
  }),

  testStripeConnection: defineAction({
    description: "Diagnóstico da Stripe no Admin (PIN required): lê a conta com a chave secreta salva e devolve só se cobranças/payouts estão habilitados — sem expor a chave e sem criar cobrança.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ status: z.enum(["empty", "ok", "error"]), message: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx); assertAdmin(s, args.pin);
      if (!s.stripeSecretKey.trim()) return { status: "empty" as const, message: "Salve a chave secreta da Stripe (sk_live_… de produção) no Admin antes de testar. Nunca mande a chave no chat." };
      try {
        const r = await stripeApi(s, "GET", "/v1/account");
        if (!r.ok) return { status: "error" as const, message: `A Stripe não aceitou a chave salva (${asString(asRecord(r.data.error).message) || `HTTP ${r.httpStatus}`}). Confira se é a chave secreta de produção da conta VF Shop Express.` };
        const charges = r.data.charges_enabled === true;
        const payouts = r.data.payouts_enabled === true;
        const name = asString(asRecord(r.data.business_profile).name) || asString(asRecord(r.data.settings).dashboard && asRecord(asRecord(r.data.settings).dashboard).display_name) || "conta Stripe";
        return { status: charges ? "ok" as const : "error" as const, message: charges ? `Conexão com a Stripe OK (${name}): cobranças habilitadas${payouts ? " e payouts habilitados" : ", payouts ainda não habilitados"}. Ative cartão/USD/EUR em Settings > Payment methods, cadastre o webhook e faça um pedido de teste pequeno antes de anunciar.` : `Conta ${name} conectada, mas cobranças ainda não habilitadas. Ative métodos de pagamento (cartão USD/EUR) e complete a verificação da conta no dashboard da Stripe.` };
      } catch { return { status: "error" as const, message: "Sem resposta da Stripe ao testar a conexão." }; }
    },
  }),

  testAppmaxConnection: defineAction({
    description:
      "Diagnóstico da Appmax no Admin (PIN required): autentica com client_id/secret salvos e consulta GET /v1/capabilities. Não cria cobrança e nunca expõe o secret.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      status: z.enum(["empty", "ok", "invalid", "error"]),
      message: z.string(),
      capabilities: z.array(z.object({ id: z.string(), status: z.string() })),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      if (!s.appmaxClientId.trim() || !s.appmaxClientSecret.trim()) {
        return { status: "empty" as const, capabilities: [], message: "Falta salvar o Client ID e o Client Secret da Appmax no Admin (painel da Appmax > API > Credenciais). O Secret só aparece uma vez ao gerar — copie na hora." };
      }
      try {
        const r = await appmaxApi(s, "GET", "/v1/capabilities");
        if (!r.ok) {
          return { status: r.httpStatus === 401 || r.httpStatus === 403 ? ("invalid" as const) : ("error" as const), capabilities: [], message: `A Appmax recusou a consulta (${appmaxErrorDetail(r.data, r.httpStatus)}). Confira Client ID/Secret, o ambiente (sandbox x produção) e se a tela API está liberada na sua conta.` };
        }
        const capsRaw = asRecord(r.data.data).capabilities;
        const capabilities = (Array.isArray(capsRaw) ? capsRaw : []).map((c) => ({ id: asString(asRecord(c).id), status: asString(asRecord(c).status) }));
        const inactive = capabilities.filter((c) => c.status && c.status !== "active").map((c) => c.id);
        return { status: "ok" as const, capabilities, message: `Conexão com a Appmax OK (${s.appmaxEnv === "sandbox" ? "sandbox" : "produção"}).${inactive.length ? ` Capacidades inativas: ${inactive.join(", ")} — confira a aprovação da conta na Appmax.` : " Pix, boleto e cartão ativos."} Agora faça um pedido de teste pequeno de cada método.` };
      } catch (e) {
        return { status: "error" as const, capabilities: [], message: `Sem resposta da Appmax (${e instanceof Error ? e.message : "erro"}). Confira as credenciais e tente de novo.` };
      }
    },
  }),


  testPagarmeConnection: defineAction({
    description:
      "Diagnóstico da Pagar.me no Admin (PIN required): consulta de leitura GET /orders?size=1 com a chave secreta salva. Não cria cobrança e nunca expõe a chave. Confere também se os prefixos das chaves combinam com o ambiente (sk_test/pk_test em sandbox, sk_live/pk_live em produção).",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      status: z.enum(["empty", "ok", "invalid", "error"]),
      message: z.string(),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const secret = s.pagarmeSecretKey.trim();
      const pub = s.pagarmePublicKey.trim();
      if (!secret) {
        return { status: "empty" as const, message: "Falta salvar a chave secreta da Pagar.me no Admin (dashboard da Pagar.me > Configurações > Chaves de API). Nunca mande a chave no chat." };
      }
      const wantTest = s.pagarmeEnv === "sandbox";
      if ((wantTest && secret.startsWith("sk_live")) || (!wantTest && secret.startsWith("sk_test"))) {
        return { status: "invalid" as const, message: `A chave secreta salva é de ${secret.startsWith("sk_test") ? "TESTE (sk_test_)" : "PRODUÇÃO (sk_live_)"}, mas o ambiente escolhido no Admin é ${wantTest ? "sandbox" : "produção"}. Troque a chave ou o ambiente para combinarem e salve de novo.` };
      }
      if (pub && ((wantTest && pub.startsWith("pk_live")) || (!wantTest && pub.startsWith("pk_test")))) {
        return { status: "invalid" as const, message: `A chave pública salva é de ${pub.startsWith("pk_test") ? "TESTE (pk_test_)" : "PRODUÇÃO (pk_live_)"}, mas o ambiente escolhido é ${wantTest ? "sandbox" : "produção"}. O cartão só tokeniza com a chave pública do mesmo ambiente da secreta.` };
      }
      try {
        const r = await pagarmeApi(s, "GET", "/orders?size=1");
        if (!r.ok) {
          return { status: r.httpStatus === 401 || r.httpStatus === 403 ? ("invalid" as const) : ("error" as const), message: `A Pagar.me recusou a consulta (${pagarmeErrorDetail(r.data, r.httpStatus)}). Confira a chave secreta, o ambiente (sandbox x produção) e se a conta está na API v5 (dashboard > Configurações > Chaves de API).` };
        }
        return { status: "ok" as const, message: `Conexão com a Pagar.me OK (${wantTest ? "sandbox/teste, sem cobrança real" : "produção"}).${pub ? "" : " Falta a chave pública (pk_) para o cartão tokenizar no checkout — Pix e boleto já funcionam só com a secreta."} Lembre de liberar o domínio da loja no dashboard da Pagar.me para a tokenização do cartão e de cadastrar a URL de webhook. Agora faça um pedido de teste pequeno de cada método.` };
      } catch (e) {
        return { status: "error" as const, message: `Sem resposta da Pagar.me (${e instanceof Error ? e.message : "erro"}). Confira as credenciais e tente de novo.` };
      }
    },
  }),

  importCjReviews: defineAction({
    description:
      "Importa avaliações REAIS da CJ Dropshipping pela API oficial (GET /product/productComments) para os produtos CJ do catálogo, usando a chave salva em Admin > Fornecedores > CJ (PIN required). Sem chave, não inventa nada e explica onde salvar. Com chave salva e fornecedor ligado, a mesma importação também roda automática 1x por dia no servidor, sem duplicar avaliação.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      status: z.enum(["empty", "ok", "invalid", "error"]),
      message: z.string(),
      productsUpdated: z.number(),
      reviewsImported: z.number(),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const r = await importCjReviewsInternal(ctx, s);
      return {
        status: r.status === "skipped" ? ("error" as const) : r.status,
        message: r.message,
        productsUpdated: r.productsUpdated,
        reviewsImported: r.reviewsImported,
      };
    },
  }),

  testOrderEmail: defineAction({
    description:
      "Envia um e-mail de teste com os dados de um pedido de exemplo para o próprio remetente configurado (PIN required). Serve para o dono conferir se o SMTP do e-mail de suporte está certo antes de ligar o envio automático — sem criar pedido e sem mandar e-mail para nenhum cliente.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      if (!s.emailEnabled) {
        return {
          ok: false as const,
          message:
            "O e-mail de pedidos está desligado. Ligue o interruptor em Configurações > E-mail de pedidos, salve e teste de novo.",
        };
      }
      if (
        !s.emailFrom.trim() ||
        !s.emailSmtpHost.trim() ||
        !s.emailSmtpUser.trim() ||
        !s.emailSmtpPass.trim()
      ) {
        return {
          ok: false as const,
          message:
            "Falta configurar o e-mail: preencha remetente, servidor SMTP, usuário e senha, salve e teste de novo.",
        };
      }
      const sample: OrderEmailData = {
        code: "VFSHOP-TESTE",
        customerName: "Cliente Teste",
        email: s.emailFrom.trim(),
        productTitle: s.productTitle,
        productImage: s.photos[0] ?? "",
        quantity: 1,
        subtotalCents: s.priceCents,
        discountCents: 0,
        shippingCents: 0,
        shippingName: "Entrega Padrão",
        orderBumpCents: 0,
        orderBumpTitle: "",
        totalCents: s.priceCents,
        couponCode: "",
        paymentMethod: "pix",
        paymentStatus: "aguardando",
        parts: null,
        single: {
          copyPaste: "00020126exemplo-de-codigo-pix-copia-e-cola-para-teste",
          payUrl: "",
          qrCodeBase64: "",
        },
        market: "br",
        usdRate: s.usdRate,
        locale: "pt",
      };
      const mail = buildOrderEmail(sample);
      try {
        await sendMailSmtp(
          {
            host: s.emailSmtpHost.trim(),
            port: s.emailSmtpPort,
            user: s.emailSmtpUser.trim(),
            pass: s.emailSmtpPass,
            from: s.emailFrom.trim(),
          },
          {
            from: s.emailFrom.trim(),
            to: s.emailFrom.trim(),
            subject: `[Teste] ${mail.subject}`,
            text: mail.text,
            html: mail.html,
          },
        );
        return {
          ok: true as const,
          message: `E-mail de teste enviado para ${s.emailFrom.trim()}. Confira a caixa de entrada (e o spam) do e-mail de suporte.`,
        };
      } catch (e) {
        return {
          ok: false as const,
          message: `Não foi possível enviar o e-mail de teste: ${e instanceof Error ? e.message : "erro desconhecido"} Confira o servidor SMTP, a porta, o usuário e a senha (no Gmail, use a senha de aplicativo, não a senha normal da conta).`,
        };
      }
    },
  }),

  adminRemarketingReport: defineAction({
    description: "Relatório simples do remarketing por e-mail (PIN required): enviados/erros por fluxo e idioma, descadastros e últimos envios sem expor conteúdo.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      sent: z.number(), errors: z.number(), unsubscribes: z.number(),
      byFlow: z.array(z.object({ flow: z.string(), sent: z.number(), errors: z.number() })),
      byLocale: z.array(z.object({ locale: z.string(), sent: z.number() })),
      recent: z.array(z.object({ flow: z.string(), email: z.string(), locale: z.string(), status: z.string(), error: z.string(), createdAt: z.string() })),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx); assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const logs = await db.select().from(schema.emailRemarketingLog).orderBy(desc(schema.emailRemarketingLog.id)).limit(2000);
      const unsubs = await db.select().from(schema.emailUnsubscribes);
      const flows = ["pending", "welcome", "couponReminder", "postPurchase", "winback"];
      return {
        sent: logs.filter((l) => l.status === "sent").length,
        errors: logs.filter((l) => l.status === "error").length,
        unsubscribes: unsubs.length,
        byFlow: flows.map((flow) => ({ flow, sent: logs.filter((l) => l.flow === flow && l.status === "sent").length, errors: logs.filter((l) => l.flow === flow && l.status === "error").length })),
        byLocale: ["pt", "en", "es"].map((locale) => ({ locale, sent: logs.filter((l) => l.locale === locale && l.status === "sent").length })),
        recent: logs.slice(0, 20).map((l) => ({ flow: l.flow, email: l.email, locale: l.locale, status: l.status, error: l.error, createdAt: l.createdAt.toISOString() })),
      };
    },
  }),

  testRemarketingEmail: defineAction({
    description: "Envia e-mail de teste de um fluxo de remarketing para o próprio remetente (PIN required), com dados de exemplo e descadastro de exemplo.",
    request: z.object({ pin: z.string().min(1).max(40), flow: z.enum(["pending", "welcome", "couponReminder", "postPurchase", "winback"]), locale: z.enum(["pt", "en", "es"]) }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx); assertAdmin(s, args.pin);
      if (!orderEmailConfigured(s)) return { ok: false as const, message: "Ligue o e-mail de pedidos, preencha remetente/SMTP/usuário/senha de aplicativo, salve e teste de novo." };
      const cfg = mergeRemarketingSettings(s.emailRemarketing);
      const vars = args.locale === "pt"
        ? { nome: "Cliente", produto: s.productTitle, valor: remarketingMoney(s.priceCents, "BRL", s), cupom: "VF15", codigo: "VFTESTE123", link: STORE_BASE_URL }
        : { nome: "Customer", produto: s.productTitleEn || s.productTitle, valor: remarketingMoney(s.priceCents, "USD", s), cupom: "VF15", codigo: "VFTEST123", link: STORE_BASE_URL };
      const mail = renderRemarketingEmail(cfg.flows[args.flow], args.locale, vars, `${STORE_BASE_URL}/unsubscribe?token=teste`);
      try {
        await sendMailSmtp({ host: s.emailSmtpHost.trim(), port: s.emailSmtpPort, user: s.emailSmtpUser.trim(), pass: s.emailSmtpPass, from: s.emailFrom.trim() },
          { from: s.emailFrom.trim(), to: s.emailFrom.trim(), subject: `[Teste] ${mail.subject}`, text: mail.text, html: mail.html });
        return { ok: true as const, message: `E-mail de teste (${args.flow}/${args.locale}) enviado para ${s.emailFrom.trim()}. Confira entrada e spam.` };
      } catch (e) {
        return { ok: false as const, message: `Falha no teste: ${e instanceof Error ? e.message : "erro"} Confira SMTP/porta/usuário/senha de aplicativo.` };
      }
    },
  }),

  runRemarketingNow: defineAction({
    description: "Executa os fluxos de remarketing agora (PIN required), respeitando consentimento, descadastro, limites e antidup.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ sent: z.number(), errors: z.number(), message: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx); assertAdmin(s, args.pin);
      const r = await runEmailRemarketing(ctx);
      return { sent: r.sent, errors: r.errors, message: r.skipped || `Remarketing executado: ${r.sent} enviado(s), ${r.errors} erro(s).` };
    },
  }),

  unsubscribeEmail: defineAction({
    description: "Descadastro de e-mails de oferta em 1 clique pelo token do e-mail. Não afeta e-mail transacional de pedido.",
    request: z.object({ token: z.string().trim().min(10).max(80) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const r = await handleEmailUnsubscribe(ctx, args.token);
      return { ok: r.ok };
    },
  }),


  updateSettings: defineAction({
    description: "Saves the full store settings from the Admin panel (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      settings: settingsSchema.extend({
        mpPublicKey: z.string().max(300),
        mpAccessToken: z.string().max(500),
        paypalClientId: z.string().max(300),
        paypalSecret: z.string().max(500),
        paypalEnv: z.enum(["sandbox", "live"]),
        suppliers: suppliersSchema,
        defaultCommissionPercent: z.number().int().min(0).max(90),
        emailEnabled: z.boolean(),
        emailFrom: z.string().max(160),
        emailSmtpHost: z.string().max(200),
        emailSmtpPort: z.number().int().min(1).max(65535),
        emailSmtpUser: z.string().max(200),
        emailSmtpPass: z.string().max(500),
        brGateway: z.enum(["mercadopago", "appmax", "pagarme"]),
        pagarmeEnabled: z.boolean(),
        pagarmeEnv: z.enum(["sandbox", "production"]),
        pagarmeSecretKey: z.string().max(500),
        pagarmePublicKey: z.string().max(300),
        pagarmeStatementDescriptor: z.string().max(60),
        pagarmeMaxInstallments: z.number().int().min(1).max(12),
        pagarmeWebhookToken: z.string().max(120),
        appmaxEnabled: z.boolean(),
        appmaxEnv: z.enum(["sandbox", "production"]),
        appmaxClientId: z.string().max(300),
        appmaxClientSecret: z.string().max(500),
        appmaxExternalId: z.string().max(300),
        appmaxStoreName: z.string().max(60),
        appmaxMaxInstallments: z.number().int().min(1).max(12),
        appmaxWebhookToken: z.string().max(120),
        stripeEnabled: z.boolean(),
        stripeEnv: z.enum(["sandbox", "production"]),
        stripePublishableKey: z.string().max(300),
        stripeSecretKey: z.string().max(500),
        stripeWebhookSecret: z.string().max(500),
        stripeStatementDescriptor: z.string().max(60),
        newPin: z.string().max(40).default(""),
      }),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      // Pixels: formato inválido não salva nada (o Admin também valida
      // antes de enviar; aqui é a garantia do servidor).
      const pixelError = validateAdPixels(args.settings.adPixels);
      if (pixelError) throw new Error(pixelError);
      // VFSHOP10 é o cupom da promoção e nunca some: se o Admin enviar
      // a lista sem ele, ele volta com 10% no final da lista.
      const coupons = [...args.settings.coupons];
      if (!coupons.some((c) => c.code.trim().toUpperCase() === "VFSHOP10")) {
        coupons.push({
          code: "VFSHOP10",
          percent: 10,
          active: true,
          productSlug: "",
          affiliateCode: "",
        });
      }
      // VF15/VFAPP20 acompanham os interruptores e as porcentagens do
      // Admin: salvar as configurações sincroniza os dois cupons.
      const syncedCoupons = ensurePromoCoupons({
        ...s,
        ...args.settings,
        coupons,
      } as StoreSettings);
      coupons.length = 0;
      coupons.push(...syncedCoupons);
      const keepSecret = (incoming: string, current: string) =>
        incoming.trim() === "" ? current : incoming.trim();
      const next: StoreSettings = {
        ...args.settings,
        coupons,
        adminPin: args.settings.newPin.trim()
          ? args.settings.newPin.trim()
          : s.adminPin,
        mpPublicKey: args.settings.mpPublicKey,
        mpAccessToken: normalizeMpToken(
          keepSecret(args.settings.mpAccessToken, s.mpAccessToken),
        ),
        paypalClientId: args.settings.paypalClientId.trim(),
        paypalSecret: keepSecret(args.settings.paypalSecret, s.paypalSecret),
        paypalEnv: args.settings.paypalEnv,
        emailEnabled: args.settings.emailEnabled,
        emailFrom: args.settings.emailFrom.trim(),
        emailSmtpHost: args.settings.emailSmtpHost.trim(),
        emailSmtpPort: args.settings.emailSmtpPort,
        emailSmtpUser: args.settings.emailSmtpUser.trim(),
        emailSmtpPass: keepSecret(args.settings.emailSmtpPass, s.emailSmtpPass),
        brGateway: args.settings.brGateway,
        pagarmeEnabled: args.settings.pagarmeEnabled,
        pagarmeEnv: args.settings.pagarmeEnv,
        pagarmeSecretKey: keepSecret(args.settings.pagarmeSecretKey, s.pagarmeSecretKey),
        pagarmePublicKey: args.settings.pagarmePublicKey.trim(),
        pagarmeStatementDescriptor: args.settings.pagarmeStatementDescriptor.trim() || "VF SHOP",
        pagarmeMaxInstallments: args.settings.pagarmeMaxInstallments,
        pagarmeWebhookToken:
          keepSecret(args.settings.pagarmeWebhookToken, s.pagarmeWebhookToken) ||
          (args.settings.pagarmeEnabled
            ? Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
            : ""),
        appmaxEnabled: args.settings.appmaxEnabled,
        appmaxEnv: args.settings.appmaxEnv,
        appmaxClientId: args.settings.appmaxClientId.trim(),
        appmaxClientSecret: keepSecret(args.settings.appmaxClientSecret, s.appmaxClientSecret),
        appmaxExternalId: args.settings.appmaxExternalId.trim(),
        appmaxStoreName: args.settings.appmaxStoreName.trim() || "VF Shop",
        appmaxMaxInstallments: args.settings.appmaxMaxInstallments,
        appmaxWebhookToken:
          keepSecret(args.settings.appmaxWebhookToken, s.appmaxWebhookToken) ||
          (args.settings.appmaxEnabled
            ? Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
            : ""),
        stripeEnabled: args.settings.stripeEnabled,
        stripeEnv: args.settings.stripeEnv,
        stripePublishableKey: args.settings.stripePublishableKey.trim(),
        stripeSecretKey: keepSecret(args.settings.stripeSecretKey, s.stripeSecretKey),
        stripeWebhookSecret: keepSecret(args.settings.stripeWebhookSecret, s.stripeWebhookSecret),
        stripeStatementDescriptor: args.settings.stripeStatementDescriptor.trim() || "VF SHOP",
        suppliers: {
          aliexpress: {
            ...args.settings.suppliers.aliexpress,
            apiSecret: keepSecret(
              args.settings.suppliers.aliexpress.apiSecret,
              s.suppliers.aliexpress.apiSecret,
            ),
          },
          cj: {
            ...args.settings.suppliers.cj,
            apiKey: keepSecret(
              args.settings.suppliers.cj.apiKey,
              s.suppliers.cj.apiKey,
            ),
            apiSecret: keepSecret(
              args.settings.suppliers.cj.apiSecret,
              s.suppliers.cj.apiSecret,
            ),
          },
          dropi: {
            ...args.settings.suppliers.dropi,
            apiSecret: keepSecret(
              args.settings.suppliers.dropi.apiSecret,
              s.suppliers.dropi.apiSecret,
            ),
          },
        },
        // Comissão e taxa só são editáveis em Admin > Afiliados.
        // Salvar Configurações nunca sobrescreve os dois valores.
        defaultCommissionPercent: s.defaultCommissionPercent,
        feePercent: s.feePercent,
        affiliateCommission30Migrated:
          s.affiliateCommission30Migrated === true ||
          args.settings.affiliateCommission30Migrated === true,
        brushPrice12990Migrated20261230:
          s.brushPrice12990Migrated20261230 === true ||
          args.settings.brushPrice12990Migrated20261230 === true,
        // Marcador do cadastro em massa nunca regride ao salvar no
        // Admin (cliente antigo sem o campo não pode ressuscitar
        // produto que o dono apagou).
        bulkCatalogSeedVersion: Math.max(
          s.bulkCatalogSeedVersion ?? 0,
          args.settings.bulkCatalogSeedVersion ?? 0,
        ),
        cjCatalogSeedVersion: Math.max(s.cjCatalogSeedVersion ?? 0, args.settings.cjCatalogSeedVersion ?? 0),
        cjSeasonalSeedVersion: Math.max(s.cjSeasonalSeedVersion ?? 0, args.settings.cjSeasonalSeedVersion ?? 0),
        cjNewSeedVersion: Math.max(s.cjNewSeedVersion ?? 0, args.settings.cjNewSeedVersion ?? 0),
        cjWarehouseSeedVersion: Math.max(s.cjWarehouseSeedVersion ?? 0, args.settings.cjWarehouseSeedVersion ?? 0),
        cjReviewsLastAutoImportAt: Math.max(
          s.cjReviewsLastAutoImportAt ?? 0,
          args.settings.cjReviewsLastAutoImportAt ?? 0,
        ),
        offerCountdown30Migrated:
          s.offerCountdown30Migrated === true ||
          args.settings.offerCountdown30Migrated === true,
        whatsappTemplates:
          args.settings.whatsappTemplates && args.settings.whatsappTemplates.length > 0
            ? args.settings.whatsappTemplates
            : s.whatsappTemplates,
        whatsappWelcomeMessage:
          args.settings.whatsappWelcomeMessage?.trim() || s.whatsappWelcomeMessage,
      };
      await saveSettings(ctx, next);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  uploadAdminImage: defineAction({
    description:
      "Uploads one image from the Admin panel (device/gallery file sent as base64, PIN required), stores it in the artifact's own blob storage and returns its stable URL so it can be saved into product photos, Before/After, description blocks or review photos.",
    request: z.object({
      pin: z.string().min(1).max(40),
      dataBase64: z.string().min(10).max(14000000),
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    }),
    response: z.object({ url: z.string(), key: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0 || bytes.length > 10_000_000) {
        throw new Error("Imagem inválida ou maior que 10 MB.");
      }
      const ext =
        args.mimeType === "image/png"
          ? "png"
          : args.mimeType === "image/webp"
            ? "webp"
            : args.mimeType === "image/gif"
              ? "gif"
              : "jpg";
      const rand = Math.random().toString(36).slice(2, 10);
      const key = `uploads/admin-${Date.now().toString(36)}-${rand}.${ext}`;
      await ctx.blobs.put(key, bytes, {
        contentType: args.mimeType,
        public: true,
      });
      const url = await ctx.blobs.getUrl(key, { public: true });
      return { url, key };
    },
  }),

  uploadAdminVideo: defineAction({
    description:
      "Uploads one short video from the Admin panel (device/gallery file sent as base64, PIN required), stores it in the Postgres media table (persistent across deploys/restarts) and returns its stable URL so it can be saved as the product's demo video or a description block. Limit 30 MB (MP4, MOV or WEBM).",
    request: z.object({
      pin: z.string().min(1).max(40),
      dataBase64: z.string().min(10).max(42000000),
      mimeType: z.enum(["video/mp4", "video/quicktime", "video/webm"]),
    }),
    response: z.object({ url: z.string(), key: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0 || bytes.length > 30_000_000) {
        throw new Error("Vídeo inválido ou maior que 30 MB.");
      }
      const ext =
        args.mimeType === "video/quicktime"
          ? "mov"
          : args.mimeType === "video/webm"
            ? "webm"
            : "mp4";
      const rand = Math.random().toString(36).slice(2, 10);
      const key = `uploads/admin-video-${Date.now().toString(36)}-${rand}.${ext}`;
      await ctx.blobs.put(key, bytes, {
        contentType: args.mimeType,
        public: true,
      });
      const url = await ctx.blobs.getUrl(key, { public: true });
      return { url, key };
    },
  }),

  uploadAffiliateImage: defineAction({
    description:
      "Upload de imagem do painel do afiliado (galeria do celular/PC, código do afiliado aprovado e ativo): guarda no banco (Neon) e devolve a URL estável para ele trocar fotos da cópia dele no editor visual. Limite 10 MB; GIF animado preservado.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      dataBase64: z.string().min(10).max(14000000),
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    }),
    response: z.object({ url: z.string(), key: z.string() }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        throw new Error("Afiliado não encontrado ou inativo.");
      }
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0 || bytes.length > 10_000_000) {
        throw new Error("Imagem inválida ou maior que 10 MB.");
      }
      const ext =
        args.mimeType === "image/png"
          ? "png"
          : args.mimeType === "image/webp"
            ? "webp"
            : args.mimeType === "image/gif"
              ? "gif"
              : "jpg";
      const rand = Math.random().toString(36).slice(2, 10);
      const key = `uploads/aff-${code.toLowerCase()}-${Date.now().toString(36)}-${rand}.${ext}`;
      await ctx.blobs.put(key, bytes, {
        contentType: args.mimeType,
        public: true,
      });
      const url = await ctx.blobs.getUrl(key, { public: true });
      return { url, key };
    },
  }),

  uploadAffiliateVideo: defineAction({
    description:
      "Upload de vídeo curto do painel do afiliado (código aprovado e ativo): guarda no banco (Neon) e devolve a URL para o vídeo da cópia dele no editor visual. Limite 30 MB (MP4, MOV ou WEBM).",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      dataBase64: z.string().min(10).max(42000000),
      mimeType: z.enum(["video/mp4", "video/quicktime", "video/webm"]),
    }),
    response: z.object({ url: z.string(), key: z.string() }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        throw new Error("Afiliado não encontrado ou inativo.");
      }
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0 || bytes.length > 30_000_000) {
        throw new Error("Vídeo inválido ou maior que 30 MB.");
      }
      const ext =
        args.mimeType === "video/quicktime"
          ? "mov"
          : args.mimeType === "video/webm"
            ? "webm"
            : "mp4";
      const rand = Math.random().toString(36).slice(2, 10);
      const key = `uploads/aff-video-${code.toLowerCase()}-${Date.now().toString(36)}-${rand}.${ext}`;
      await ctx.blobs.put(key, bytes, {
        contentType: args.mimeType,
        public: true,
      });
      const url = await ctx.blobs.getUrl(key, { public: true });
      return { url, key };
    },
  }),

  upsertReview: defineAction({
    description: "Creates or updates a customer review from the Admin panel (PIN required). The date can be edited (createdAt) so the newest reviews stay at the top.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(1).max(80),
      rating: z.number().int().min(1).max(5),
      title: z.string().max(120).default(""),
      body: z.string().trim().min(1).max(2000),
      titleEn: z.string().max(160).default(""),
      bodyEn: z.string().max(2500).default(""),
      titleEs: z.string().max(160).default(""),
      bodyEs: z.string().max(2500).default(""),
      photoUrl: z.string().max(2000).default(""),
      videoUrl: z.string().max(2000).default(""),
      verified: z.boolean().default(true),
      // Data da avaliação (AAAA-MM-DD ou ISO): editável no Admin; sem
      // ela, avaliação nova usa a data de hoje.
      createdAt: z.string().trim().max(40).optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      let createdAt: Date | undefined;
      if (args.createdAt) {
        const parsed = new Date(args.createdAt);
        if (Number.isNaN(parsed.getTime())) {
          throw new Error("Data da avaliação inválida.");
        }
        createdAt = parsed;
      }
      const values = {
        name: args.name,
        rating: args.rating,
        title: args.title,
        body: args.body,
        titleEn: args.titleEn,
        bodyEn: args.bodyEn,
        titleEs: args.titleEs,
        bodyEs: args.bodyEs,
        photoUrl: args.photoUrl,
        videoUrl: args.videoUrl,
        verified: args.verified ? 1 : 0,
        ...(createdAt ? { createdAt } : {}),
      };
      if (args.id) {
        await db
          .update(schema.reviews)
          .set(values)
          .where(eq(schema.reviews.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const inserted = await db
        .insert(schema.reviews)
        .values(values)
        .returning({ id: schema.reviews.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível salvar a avaliação.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteReview: defineAction({
    description: "Deletes a customer review from the Admin panel (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.reviews).where(eq(schema.reviews.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  getPushStatus: defineAction({
    description:
      "Status das notificações push de vendas no Admin (PIN required): devolve só a chave pública VAPID e quantos aparelhos estão inscritos. A chave privada nunca sai do servidor.",
    request: z.object({
      pin: z.string().min(1).max(40),
      endpoint: z.string().max(2000).default(""),
    }),
    response: z.object({
      publicKey: z.string(),
      subscriptions: z.number(),
      registered: z.boolean(),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const keys = await ensureVapidKeys(ctx);
      const db = ctx.db<typeof schema>();
      const subs = await db
        .select({ endpoint: schema.pushSubscriptions.endpoint })
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.affiliateCode, ""));
      return {
        publicKey: keys.publicKey,
        subscriptions: subs.length,
        // Este aparelho só está "recebendo" se o endereço dele estiver
        // gravado aqui; inscrição só no navegador não recebe nada.
        registered: !!args.endpoint && subs.some((x) => x.endpoint === args.endpoint),
      };
    },
  }),

  subscribePush: defineAction({
    description:
      "Guarda a inscrição de push deste aparelho para avisos de venda (PIN required). Um aparelho por endpoint; reinscrever atualiza as chaves.",
    request: z.object({
      pin: z.string().min(1).max(40),
      endpoint: z.string().url().max(2000),
      p256dh: z.string().min(10).max(300),
      auth: z.string().min(5).max(100),
      userAgent: z.string().max(300).default(""),
    }),
    response: z.object({ ok: z.literal(true), subscriptions: z.number() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      await ensureVapidKeys(ctx);
      const db = ctx.db<typeof schema>();
      const now = new Date();
      await db
        .insert(schema.pushSubscriptions)
        .values({
          endpoint: args.endpoint,
          p256dh: args.p256dh,
          auth: args.auth,
          userAgent: args.userAgent,
          affiliateCode: "",
          lastSeenAt: now,
        })
        .onConflictDoUpdate({
          target: schema.pushSubscriptions.endpoint,
          set: {
            p256dh: args.p256dh,
            auth: args.auth,
            userAgent: args.userAgent,
            affiliateCode: "",
            lastSeenAt: now,
          },
        });
      const subs = await db
        .select({ id: schema.pushSubscriptions.id })
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.affiliateCode, ""));
      return { ok: true as const, subscriptions: subs.length };
    },
  }),

  unsubscribePush: defineAction({
    description:
      "Remove a inscrição de push deste aparelho (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      endpoint: z.string().url().max(2000),
    }),
    response: z.object({ ok: z.literal(true), subscriptions: z.number() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.endpoint, args.endpoint));
      const subs = await db
        .select({ id: schema.pushSubscriptions.id })
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.affiliateCode, ""));
      return { ok: true as const, subscriptions: subs.length };
    },
  }),

  renewPushSubscription: defineAction({
    description:
      "Renova a inscrição de push quando o navegador troca o endereço do aparelho (pushsubscriptionchange no service worker): só troca se o endereço antigo já estiver gravado, mantendo o mesmo dono (Admin ou afiliado). Sem PIN porque o service worker não tem a sessão do Admin; conhecer o endereço antigo inteiro é a prova do aparelho.",
    request: z.object({
      oldEndpoint: z.string().url().max(2000),
      endpoint: z.string().url().max(2000),
      p256dh: z.string().min(10).max(300),
      auth: z.string().min(5).max(100),
    }),
    response: z.object({ ok: z.literal(true), renewed: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.endpoint, args.oldEndpoint))
        .limit(1);
      const row = rows[0];
      if (!row) return { ok: true as const, renewed: false };
      const now = new Date();
      if (args.endpoint !== args.oldEndpoint) {
        // Se o endereço novo já existir (reinscrição repetida), a linha
        // antiga some e a nova fica com o dono certo.
        await db
          .delete(schema.pushSubscriptions)
          .where(eq(schema.pushSubscriptions.endpoint, args.endpoint));
      }
      await db
        .update(schema.pushSubscriptions)
        .set({
          endpoint: args.endpoint,
          p256dh: args.p256dh,
          auth: args.auth,
          lastSeenAt: now,
        })
        .where(eq(schema.pushSubscriptions.id, row.id));
      return { ok: true as const, renewed: true };
    },
  }),

  sendTestPush: defineAction({
    description:
      "Manda uma notificação de teste para todos os aparelhos inscritos (PIN required) e devolve quantos receberam.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ sent: z.number(), failed: z.number() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      return notifySalePush(
        ctx,
        salePushPayload("test", {
          code: "",
          totalCents: 0,
        }),
      );
    },
  }),

  getAffiliatePushStatus: defineAction({
    description:
      "Status das notificações de venda do afiliado aprovado: chave pública VAPID e quantos aparelhos dele estão inscritos. Pendente não ativa.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      endpoint: z.string().max(2000).default(""),
    }),
    response: z.object({
      publicKey: z.string(),
      subscriptions: z.number(),
      registered: z.boolean(),
    }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        throw new Error("Afiliado não aprovado.");
      }
      const keys = await ensureVapidKeys(ctx);
      const subs = await db
        .select({ endpoint: schema.pushSubscriptions.endpoint })
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.affiliateCode, code));
      return {
        publicKey: keys.publicKey,
        subscriptions: subs.length,
        registered: !!args.endpoint && subs.some((x) => x.endpoint === args.endpoint),
      };
    },
  }),

  subscribeAffiliatePush: defineAction({
    description:
      "Guarda a inscrição de push do aparelho do afiliado aprovado, vinculada ao código dele: só recebe as vendas creditadas a ele.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      endpoint: z.string().url().max(2000),
      p256dh: z.string().min(10).max(300),
      auth: z.string().min(5).max(100),
      userAgent: z.string().max(300).default(""),
    }),
    response: z.object({ ok: z.literal(true), subscriptions: z.number() }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        throw new Error("Afiliado não aprovado.");
      }
      await ensureVapidKeys(ctx);
      const now = new Date();
      await db
        .insert(schema.pushSubscriptions)
        .values({
          endpoint: args.endpoint,
          p256dh: args.p256dh,
          auth: args.auth,
          userAgent: args.userAgent,
          affiliateCode: code,
          lastSeenAt: now,
        })
        .onConflictDoUpdate({
          target: schema.pushSubscriptions.endpoint,
          set: {
            p256dh: args.p256dh,
            auth: args.auth,
            userAgent: args.userAgent,
            affiliateCode: code,
            lastSeenAt: now,
          },
        });
      const subs = await db
        .select({ id: schema.pushSubscriptions.id })
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.affiliateCode, code));
      return { ok: true as const, subscriptions: subs.length };
    },
  }),

  unsubscribeAffiliatePush: defineAction({
    description:
      "Remove a inscrição de push deste aparelho do afiliado (só a dele).",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      endpoint: z.string().url().max(2000),
    }),
    response: z.object({ ok: z.literal(true), subscriptions: z.number() }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      await db
        .delete(schema.pushSubscriptions)
        .where(
          and(
            eq(schema.pushSubscriptions.endpoint, args.endpoint),
            eq(schema.pushSubscriptions.affiliateCode, code),
          ),
        );
      const subs = await db
        .select({ id: schema.pushSubscriptions.id })
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.affiliateCode, code));
      return { ok: true as const, subscriptions: subs.length };
    },
  }),

  sendAffiliateTestPush: defineAction({
    description:
      "Notificação de teste só para os aparelhos do afiliado aprovado.",
    request: z.object({ code: z.string().trim().min(2).max(40), sessionToken: z.string().trim().max(200).default("") }),
    response: z.object({ sent: z.number(), failed: z.number() }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        throw new Error("Afiliado não aprovado.");
      }
      return notifySalePush(
        ctx,
        affiliateSalePushPayload("test", {
          code: "",
          totalCents: 0,
          affiliateGainCents: 0,
        }),
        code,
      );
    },
  }),

  listOrders: defineAction({
    description: "Lists all orders for the Admin panel, newest first (PIN required).",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ orders: z.array(orderShape) }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      await runAppmaxReconciliation(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.orders)
        .orderBy(desc(schema.orders.id))
        .limit(300);
      return { orders: rows.map((r) => toOrder(r, true)) };
    },
  }),

  updateOrderStatus: defineAction({
    description:
      "Moves an order to a new tracking status from the Admin panel, stamping the stage timestamp and saving the tracking code when shipped (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      orderId: z.number().int().positive(),
      status: z.enum(["pendente", "confirmado", "preparacao", "enviado", "entregue"]),
      trackingCode: z.string().max(80).default(""),
    }),
    response: z.object({ order: orderShape }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, args.orderId))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Pedido não encontrado.");
      let stages: Record<string, string> = {};
      try {
        stages = JSON.parse(row.stageTimestamps) as Record<string, string>;
      } catch {
        stages = {};
      }
      // Fill in any earlier stage timestamps so the timeline is complete.
      const order: Array<[string, number]> = [
        ["confirmado", 0],
        ["preparacao", 1],
        ["enviado", 2],
        ["entregue", 3],
      ];
      const targetIdx = order.findIndex(([k]) => k === args.status);
      const nowIso = new Date().toISOString();
      for (const [key, idx] of order) {
        if (idx <= targetIdx && !stages[key]) {
          stages[key] = key === args.status ? nowIso : (stages["confirmado"] ?? row.createdAt.toISOString());
        }
      }
      if (args.status !== row.status) stages[args.status] = nowIso;
      const tracking =
        args.status === "enviado"
          ? args.trackingCode.trim() || row.trackingCode
          : row.trackingCode;
      await db
        .update(schema.orders)
        .set({
          status: args.status,
          trackingCode: tracking,
          stageTimestamps: JSON.stringify(stages),
        })
        .where(eq(schema.orders.id, args.orderId));
      const updated = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, args.orderId))
        .limit(1);
      const u = updated[0];
      if (!u) throw new Error("Pedido não encontrado.");
      ctx.invalidateQueries();
      // Confirmou o pedido agora (antes estava pendente): avisa o
      // aparelho do dono que o pagamento foi confirmado.
      if (args.status === "confirmado" && row.status !== "confirmado") {
        notifyOrderPush(ctx, "paid", toOrder(u));
      }
      return { order: toOrder(u) };
    },
  }),

  seedLaunchContent: defineAction({
    description:
      "One-time launch update requested by the owner: applies the R$ 129,90 launch price and VFSHOP10 coupon to the stored settings (only while the previous build defaults are still in place), adds the demo GIF to the description, and inserts the six customer reviews with the owner-supplied delivery photos. Idempotent: it never overwrites owner edits or existing reviews.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      settingsUpdated: z.boolean(),
      reviewsAdded: z.number(),
    }),
    handler: async (
      ctx,
    ): Promise<{
      ok: true;
      settingsUpdated: boolean;
      reviewsAdded: number;
    }> => {
      const s = await loadSettings(ctx);
      let settingsUpdated = false;
      // Only touch price/coupon while the previous build's seeded defaults
      // are still there — anything the owner changed in Admin stays untouched.
      if (s.priceCents === 14990 && s.compareAtCents === 29990) {
        s.priceCents = 12990;
        s.compareAtCents = 24990;
        settingsUpdated = true;
      }
      if (!s.coupons.some((c) => c.code.toUpperCase() === "VFSHOP10")) {
        s.coupons = [
          ...s.coupons.filter((c) => c.code.toUpperCase() !== "BEMVINDO10"),
          {
            code: "VFSHOP10",
            percent: 10,
            active: true,
            productSlug: "",
            affiliateCode: "",
          },
        ];
        settingsUpdated = true;
      }
      if (
        !s.descriptionBlocks.some(
          (b) => b.type === "image" && b.content === "asset:demo-gif",
        )
      ) {
        const at = Math.min(3, s.descriptionBlocks.length);
        s.descriptionBlocks = [
          ...s.descriptionBlocks.slice(0, at),
          { type: "heading", content: "Veja a escova em ação" },
          {
            type: "text",
            content:
              "A cabeça giratória remove a sujeira incrustada sem esforço — é só encostar e deslizar:",
          },
          { type: "image", content: "asset:demo-gif" },
          ...s.descriptionBlocks.slice(at),
        ];
        settingsUpdated = true;
      }
      if (settingsUpdated) await saveSettings(ctx, s);

      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ photoUrl: schema.reviews.photoUrl })
        .from(schema.reviews);
      const have = new Set(existing.map((r) => r.photoUrl));
      const seedReviews: Array<{
        name: string;
        rating: number;
        title: string;
        body: string;
        photoUrl: string;
        daysAgo: number;
      }> = [
        {
          name: "Mariana S.",
          rating: 5,
          title: "Chegou certinho, bem embalado",
          body: "O pacote chegou dentro do prazo, bem lacrado. Abri na hora e veio tudo certinho: a escova, o cabo e as 9 cabeças. Já testei no box do banheiro e tirou aquele limo que eu não conseguia tirar na mão. Recomendo demais!",
          photoUrl: "asset:review-1",
          daysAgo: 2,
        },
        {
          name: "Carlos Eduardo M.",
          rating: 5,
          title: "Produto original, caixa completa",
          body: "Comprei meio desconfiado, mas a caixa veio lacrada e com todas as cabeças mostradas no anúncio. A parte de trás da caixa mostra os usos e bate com o produto. Potência boa, limpei os rejuntes da cozinha sem esforço.",
          photoUrl: "asset:review-2",
          daysAgo: 5,
        },
        {
          name: "Juliana R.",
          rating: 5,
          title: "As 9 cabeças vêm todas na caixa",
          body: "Veio exatamente como na foto da caixa: 9 cabeças diferentes, incluindo a de polimento e a pontiaguda pros cantinhos. Usei a redonda grande no azulejo do banheiro e ficou brilhando. Vale cada centavo.",
          photoUrl: "asset:review-3",
          daysAgo: 8,
        },
        {
          name: "Fernanda L.",
          rating: 5,
          title: "Carrega rápido e a potência é ótima",
          body: "A caixa diz carga rápida em 3 horas e potência máxima de 25W, e é verdade: carreguei de manhã e limpei a casa toda à tarde sem descarregar. O fogão ficou como novo com a cabeça de fibra grossa.",
          photoUrl: "asset:review-4",
          daysAgo: 11,
        },
        {
          name: "Roberto A.",
          rating: 4,
          title: "Muito boa, entrega demorou um pouquinho",
          body: "A escova é forte e as cabeças são de boa qualidade, veio tudo organizado na caixa. Só achei a entrega um pouco demorada na minha região, mas o rastreio funcionou e chegou tudo certo. Compraria de novo.",
          photoUrl: "asset:review-5",
          daysAgo: 14,
        },
        {
          name: "Patrícia G.",
          rating: 5,
          title: "Facilitou minha faxina",
          body: "Abri a caixa e já montei com o cabo estendido pra limpar o alto do box sem escada. As cabeças trocam fácil e a bateria dura bastante. Minha faxina de sábado ficou bem mais leve. Produto excelente!",
          photoUrl: "asset:review-6",
          daysAgo: 18,
        },
      ];
      let reviewsAdded = 0;
      const now = Date.now();
      for (const r of seedReviews) {
        if (have.has(r.photoUrl)) continue;
        await db.insert(schema.reviews).values({
          name: r.name,
          rating: r.rating,
          title: r.title,
          body: r.body,
          photoUrl: r.photoUrl,
          verified: 1,
          createdAt: new Date(now - r.daysAgo * 86_400_000),
        });
        reviewsAdded += 1;
      }
      if (settingsUpdated || reviewsAdded > 0) ctx.invalidateQueries();
      return { ok: true as const, settingsUpdated, reviewsAdded };
    },
  }),

  seedProgressiveUpdate: defineAction({
    description:
      "One-time update requested by the owner: persists the 1/2/3-unit progressive discount tiers, trims the excess static images from the stored default product description (keeping the animated demo GIF and the speeds/battery/heads photos), and inserts ten new customer reviews with the owner-supplied in-use photos. Idempotent: it never overwrites owner edits or existing reviews.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      settingsUpdated: z.boolean(),
      reviewsAdded: z.number(),
    }),
    handler: async (
      ctx,
    ): Promise<{
      ok: true;
      settingsUpdated: boolean;
      reviewsAdded: number;
    }> => {
      const s = await loadSettings(ctx);
      let settingsUpdated = false;
      // Persist the progressive tiers if the stored settings predate them
      // (loadSettings already merges the defaults in memory).
      if (!Array.isArray(s.quantityTiers) || s.quantityTiers.length === 0) {
        s.quantityTiers = [
          { minQty: 1, percent: 0 },
          { minQty: 2, percent: 10 },
          { minQty: 3, percent: 20 },
        ];
        settingsUpdated = true;
      }
      // Trim the stored description only while it still matches the previous
      // build's seeded default (demo GIF present + at least 3 of the legacy
      // static images): drop the extra static images, keep the animated GIF.
      const legacyImages = [
        "asset:vs-clean",
        "asset:rotation",
        "asset:sizes",
        "asset:uses",
        "asset:specs",
      ];
      const imageContents = s.descriptionBlocks
        .filter((b) => b.type === "image")
        .map((b) => b.content);
      const legacyCount = imageContents.filter((c) =>
        legacyImages.includes(c),
      ).length;
      if (imageContents.includes("asset:demo-gif") && legacyCount >= 3) {
        s.descriptionBlocks = s.descriptionBlocks.filter(
          (b) => !(b.type === "image" && legacyImages.includes(b.content)),
        );
        settingsUpdated = true;
      }
      if (settingsUpdated) await saveSettings(ctx, s);

      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ photoUrl: schema.reviews.photoUrl })
        .from(schema.reviews);
      const have = new Set(existing.map((r) => r.photoUrl));
      const seedReviews: Array<{
        name: string;
        rating: number;
        title: string;
        body: string;
        photoUrl: string;
        daysAgo: number;
      }> = [
        {
          name: "Aline P.",
          rating: 5,
          title: "Abri a caixa e veio tudo completinho",
          body: "Foto da hora que abri a caixa aqui em casa: vieram todas as cabeças, o cabo, a esponja amarela e a bucha azul, tudo organizadinho. Já usei a cabeça redonda no banheiro e limpou super bem.",
          photoUrl: "asset:review-7",
          daysAgo: 1,
        },
        {
          name: "Renata C.",
          rating: 5,
          title: "Limpei o azulejo do banheiro sem esforço",
          body: "Usei a escova na mão mesmo, com a esponjinha, e o azulejo do banheiro ficou limpinho sem eu precisar esfregar. As luzinhas verdes mostram a carga e a bateria aguentou a limpeza toda.",
          photoUrl: "asset:review-8",
          daysAgo: 3,
        },
        {
          name: "Diego M.",
          rating: 5,
          title: "Com o cabo longo alcanço o alto do box",
          body: "Montei com o cabo estendido e limpei o canto alto do banheiro sem escada e sem me esticar todo. A escova fica firme no cabo e a potência é boa mesmo de longe.",
          photoUrl: "asset:review-9",
          daysAgo: 4,
        },
        {
          name: "Camila T.",
          rating: 5,
          title: "O cantinho do banheiro ficou branquinho",
          body: "Esse é o resultado depois da limpeza: o canto do banheiro, que vivia encardido, ficou branquinho. Os rejuntes clarearam muito. Foi a melhor compra que fiz pra faxina esse ano.",
          photoUrl: "asset:review-10",
          daysAgo: 6,
        },
        {
          name: "Rafael S.",
          rating: 5,
          title: "As luzinhas de carga ajudam muito",
          body: "Foto de pertinho da escova na mão: o painel mostra a carga da bateria em luzinhas verdes, dá pra saber exatamente quanto ainda tem. O acabamento é bom e ela não é pesada.",
          photoUrl: "asset:review-11",
          daysAgo: 7,
        },
        {
          name: "Beatriz A.",
          rating: 4,
          title: "A cabeça de cerdas é bem firme",
          body: "Detalhe da cabeça de cerdas que uso nos rejuntes: é firme, não amassa e limpa fundo. Só achei que podia vir uma cabeça extra dessa, porque é a que mais uso. No geral, ótimo produto.",
          photoUrl: "asset:review-12",
          daysAgo: 9,
        },
        {
          name: "Thiago L.",
          rating: 5,
          title: "Cerdas de ótima qualidade",
          body: "Tirei essa foto de perto pra mostrar as cerdas da cabeça grande: são bem densas e resistentes, não deformaram nem depois de limpar o chão da garagem. Material muito bom pelo preço.",
          photoUrl: "asset:review-13",
          daysAgo: 12,
        },
        {
          name: "Vanessa R.",
          rating: 5,
          title: "Kit completo, igualzinho ao anúncio",
          body: "Espalhei tudo na cama pra conferir: escova com cabo longo, esponja amarela, bucha azul, fibra verde, flanela e as cabeças de cerdas. Veio exatamente o kit 9 em 1 do anúncio, nada faltando.",
          photoUrl: "asset:review-14",
          daysAgo: 15,
        },
        {
          name: "Luciana F.",
          rating: 5,
          title: "Todas as cabeças vieram certinhas",
          body: "Comprei pra mim e pra minha mãe e as duas caixas vieram completas. Na foto dá pra ver todas as cabeças que acompanham. A de flanela é perfeita pra dar brilho no vidro do box.",
          photoUrl: "asset:review-15",
          daysAgo: 19,
        },
        {
          name: "Marcos V.",
          rating: 4,
          title: "Caixa original do produto",
          body: "A caixa é a original do produto, veio com as especificações impressas e tudo lacrado por dentro. O produto funciona como prometido, só a entrega que levou uns dias a mais na minha cidade.",
          photoUrl: "asset:review-16",
          daysAgo: 23,
        },
      ];
      let reviewsAdded = 0;
      const now = Date.now();
      for (const r of seedReviews) {
        if (have.has(r.photoUrl)) continue;
        await db.insert(schema.reviews).values({
          name: r.name,
          rating: r.rating,
          title: r.title,
          body: r.body,
          photoUrl: r.photoUrl,
          verified: 1,
          createdAt: new Date(now - r.daysAgo * 86_400_000),
        });
        reviewsAdded += 1;
      }
      if (settingsUpdated || reviewsAdded > 0) ctx.invalidateQueries();
      return { ok: true as const, settingsUpdated, reviewsAdded };
    },
  }),

  seedReviewsExpansion: defineAction({
    description:
      "One-time update requested by the owner: regroups the existing review photos so photos of the same place/ceramics live in a single review (multiple photos per review, separated by '|' in the photo field; no photo and no review is deleted — the other reviews of each group stay as text reviews), and inserts 143 new Brazilian customer reviews (mostly text-only, mostly 5 stars, verified, staggered dates). Idempotent: regrouping only touches reviews still holding a single grouped photo, and the new batch is skipped when its sentinel review already exists.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      regrouped: z.number(),
      reviewsAdded: z.number(),
    }),
    handler: async (
      ctx,
    ): Promise<{ ok: true; regrouped: number; reviewsAdded: number }> => {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({ id: schema.reviews.id, photoUrl: schema.reviews.photoUrl })
        .from(schema.reviews);
      const byPhoto = new Map<string, number>();
      for (const r of rows) byPhoto.set(r.photoUrl, r.id);

      // Groups of photos taken in the same place (same ceramics / same
      // surface), identified by the photo each existing review currently
      // holds. The first entry is the review that keeps the whole group.
      const groups: Array<{ host: string; photos: string[]; moved: string[] }> = [
        {
          // Package + box on the same lace tablecloth.
          host: "asset:review-1",
          photos: ["asset:review-1", "asset:review-2"],
          moved: ["asset:review-2"],
        },
        {
          // Same unboxing sequence on the same beige carpet (box sides,
          // open box and the full kit). review-7 is byte-identical to
          // review-6, so the group carries review-6 once; the host is the
          // review whose text describes opening the box.
          host: "asset:review-7",
          photos: [
            "asset:review-3",
            "asset:review-4",
            "asset:review-5",
            "asset:review-6",
          ],
          moved: ["asset:review-3", "asset:review-4", "asset:review-5", "asset:review-6"],
        },
        {
          // Same marble-veined tile bathroom (scrubbing by hand + long pole
          // in the corner).
          host: "asset:review-8",
          photos: ["asset:review-8", "asset:review-9"],
          moved: ["asset:review-9"],
        },
        {
          // Same bathroom corner: white marbled tiles with black grout
          // (clean corner, battery close-up, brush-head close-ups).
          host: "asset:review-10",
          photos: [
            "asset:review-10",
            "asset:review-11",
            "asset:review-12",
            "asset:review-13",
          ],
          moved: ["asset:review-11", "asset:review-12", "asset:review-13"],
        },
        {
          // The full kit on the same floral bedspread, two angles.
          host: "asset:review-14",
          photos: ["asset:review-14", "asset:review-15"],
          moved: ["asset:review-15"],
        },
      ];

      let regrouped = 0;
      for (const g of groups) {
        const hostId = byPhoto.get(g.host);
        if (hostId === undefined) continue;
        const hostRow = rows.find((r) => r.id === hostId);
        // Only regroup while the host still holds exactly its single photo.
        if (!hostRow || hostRow.photoUrl !== g.host) continue;
        await db
          .update(schema.reviews)
          .set({ photoUrl: g.photos.join("|") })
          .where(eq(schema.reviews.id, hostId));
        regrouped += 1;
        for (const m of g.moved) {
          if (m === g.host) continue;
          const movedId = byPhoto.get(m);
          if (movedId === undefined || movedId === hostId) continue;
          await db
            .update(schema.reviews)
            .set({ photoUrl: "" })
            .where(eq(schema.reviews.id, movedId));
        }
      }

      // Insert the 143 new reviews unless the batch is already in.
      let reviewsAdded = 0;
      const sentinelExists = (
        await db
          .select({ id: schema.reviews.id, title: schema.reviews.title })
          .from(schema.reviews)
          .where(eq(schema.reviews.name, REVIEWS_143_SENTINEL.name))
      ).some((r) => r.title === REVIEWS_143_SENTINEL.title);
      if (!sentinelExists) {
        const now = Date.now();
        for (const r of REVIEWS_143) {
          await db.insert(schema.reviews).values({
            name: r.name,
            rating: r.rating,
            title: r.title,
            body: r.body,
            photoUrl: "",
            verified: 1,
            createdAt: new Date(now - r.daysAgo * 86_400_000),
          });
          reviewsAdded += 1;
        }
      }
      if (regrouped > 0 || reviewsAdded > 0) ctx.invalidateQueries();
      return { ok: true as const, regrouped, reviewsAdded };
    },
  }),

  seedReviewVideos: defineAction({
    description:
      "One-time update requested by the owner: inserts six customer reviews carrying the review videos the owner sent (unboxing and in-use clips of the scrubber), each stored in the review's video field (asset:review-video-N). Idempotent: a video already attached to any review is skipped, and no existing review is changed or removed.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      reviewsAdded: z.number(),
    }),
    handler: async (
      ctx,
    ): Promise<{ ok: true; reviewsAdded: number }> => {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ videoUrl: schema.reviews.videoUrl })
        .from(schema.reviews);
      const have = new Set(existing.map((r) => r.videoUrl).filter(Boolean));
      const seedReviews: Array<{
        name: string;
        rating: number;
        title: string;
        body: string;
        videoUrl: string;
        daysAgo: number;
      }> = [
        {
          name: "Simone A.",
          rating: 5,
          title: "Chegou completinha, gravei abrindo a caixa",
          body: "Filmei assim que abri a caixa: vem a escova, as 9 cabeças, as esponjas e o cabo extensor, tudo certinho e bem embalado. Já testei no box e limpou sem esforço.",
          videoUrl: "asset:review-video-1",
          daysAgo: 3,
        },
        {
          name: "Eduardo P.",
          rating: 5,
          title: "Tudo organizado dentro da caixa",
          body: "Gravei o vídeo pra mostrar como vem organizado: cada escova no seu lugar e o pano de microfibra junto. Produto igual ao do anúncio.",
          videoUrl: "asset:review-video-2",
          daysAgo: 6,
        },
        {
          name: "Larissa M.",
          rating: 5,
          title: "Leve e fácil de segurar",
          body: "No vídeo dá pra ver que ela é leve e gira forte mesmo segurando com uma mão só. Usei no banheiro inteiro e não cansou o braço.",
          videoUrl: "asset:review-video-3",
          daysAgo: 9,
        },
        {
          name: "Bruno C.",
          rating: 4,
          title: "Bateria dura bem",
          body: "Mostrei no vídeo o painel com as luzinhas da bateria: carreguei uma vez e já limpei dois banheiros e a cozinha. Só achei o cabo de carga curto, de resto é ótima.",
          videoUrl: "asset:review-video-4",
          daysAgo: 12,
        },
        {
          name: "Tatiane R.",
          rating: 5,
          title: "Tirou a sujeira do vidro do box",
          body: "Gravei limpando o vidro do box cheio de espuma e mancha de água: passou a escova e saiu tudo, sem precisar esfregar na mão. Melhor compra do mês.",
          videoUrl: "asset:review-video-5",
          daysAgo: 15,
        },
        {
          name: "Felipe N.",
          rating: 5,
          title: "Trocar as cabeças é muito fácil",
          body: "No vídeo mostro as cabeças espalhadas na mesa e trocando uma pela outra: é só encaixar e girar. Cada uma serve pra um canto da casa.",
          videoUrl: "asset:review-video-6",
          daysAgo: 18,
        },
      ];
      let reviewsAdded = 0;
      const now = Date.now();
      for (const r of seedReviews) {
        if (have.has(r.videoUrl)) continue;
        await db.insert(schema.reviews).values({
          name: r.name,
          rating: r.rating,
          title: r.title,
          body: r.body,
          photoUrl: "",
          videoUrl: r.videoUrl,
          verified: 1,
          createdAt: new Date(now - r.daysAgo * 86_400_000),
        });
        reviewsAdded += 1;
      }
      if (reviewsAdded > 0) ctx.invalidateQueries();
      return { ok: true as const, reviewsAdded };
    },
  }),

  seedReviewMedia2: defineAction({
    description:
      "One-time update requested by the owner: inserts eight new customer reviews carrying the second batch of review videos the owner sent (scrubber unboxing and in-use clips, stored as asset:review-video-7..14; two further clips the owner sent were byte-identical to review-video-2 and review-video-5 already published, so they are not duplicated), inserts two new reviews with the genuinely new review photos (asset:review-18, asset:review-19), and appends the new floral-tablecloth kit photo (asset:review-17) to the existing review that already groups the kit photos of that same place (asset:review-14|asset:review-15) — only while that review still holds exactly that grouped value, so Admin edits are never overridden. Five of the eight photos the owner sent were byte-identical to photos already published (review-2, review-5, review-6/review-7, review-8) and are not duplicated. Idempotent: media already attached to any review is skipped, and no existing review is removed.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      reviewsAdded: z.number(),
      photosGrouped: z.number(),
    }),
    handler: async (
      ctx,
    ): Promise<{ ok: true; reviewsAdded: number; photosGrouped: number }> => {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({
          id: schema.reviews.id,
          photoUrl: schema.reviews.photoUrl,
          videoUrl: schema.reviews.videoUrl,
        })
        .from(schema.reviews);
      const haveVideo = new Set(existing.map((r) => r.videoUrl).filter(Boolean));
      const havePhoto = new Set(existing.map((r) => r.photoUrl).filter(Boolean));
      const seedReviews: Array<{
        name: string;
        rating: number;
        title: string;
        body: string;
        photoUrl: string;
        videoUrl: string;
        daysAgo: number;
      }> = [
        {
          name: "Camila F.",
          rating: 5,
          title: "Limpei o alto do banheiro sem escada",
          body: "Gravei usando o cabo longo nos azulejos altos do banheiro, perto das torneiras: alcança tudo sem precisar subir em nada. A escova gira forte e tira o limo dos rejuntes.",
          photoUrl: "",
          videoUrl: "asset:review-video-7",
          daysAgo: 2,
        },
        {
          name: "Rodrigo S.",
          rating: 5,
          title: "O cabo alcança o teto",
          body: "No vídeo dá pra ver a escova com o extensor limpando o canto do teto do banheiro. Eu tenho dor nas costas e não consigo ficar me esticando — resolveu meu problema.",
          photoUrl: "",
          videoUrl: "asset:review-video-8",
          daysAgo: 4,
        },
        {
          name: "Aline D.",
          rating: 5,
          title: "Bateria dura a faxina inteira",
          body: "Filmei de perto no azulejo de mármore: as luzinhas verdes da bateria nem mexeram depois de limpar o banheiro todo. E a esponja não risca o azulejo.",
          photoUrl: "",
          videoUrl: "asset:review-video-9",
          daysAgo: 5,
        },
        {
          name: "Marcos T.",
          rating: 4,
          title: "Dá pra ver a força de perto",
          body: "Gravei o close da cabeça girando junto das esponjas: o encaixe é firme e a rotação é forte mesmo. Só demorei um pouco pra aprender a trocar as cabeças, depois ficou fácil.",
          photoUrl: "",
          videoUrl: "asset:review-video-10",
          daysAgo: 7,
        },
        {
          name: "Juliana P.",
          rating: 5,
          title: "Cantos e teto sem esforço",
          body: "Usei o cabo extensor no teto e nos cantinhos perto da porta de vidro, como mostro no vídeo. Saiu aquela sujeira preta que eu nunca alcançava com a vassoura.",
          photoUrl: "",
          videoUrl: "asset:review-video-11",
          daysAgo: 8,
        },
        {
          name: "Fernanda C.",
          rating: 5,
          title: "Pia e chão do banheiro de uma vez",
          body: "No vídeo mostro a pia e o chão do meu banheiro depois que passei a escova: ela entra nos cantinhos em volta da pia onde a sujeira acumula. Muito prática.",
          photoUrl: "",
          videoUrl: "asset:review-video-12",
          daysAgo: 10,
        },
        {
          name: "Paulo H.",
          rating: 5,
          title: "Firme na mão, não escorrega",
          body: "Filmei segurando a escova na parede pra mostrar que ela é firme e não fica escapando da mão, mesmo molhada. O botão de ligar é fácil de apertar.",
          photoUrl: "",
          videoUrl: "asset:review-video-13",
          daysAgo: 11,
        },
        {
          name: "Beatriz L.",
          rating: 4,
          title: "Mostrei as cabeças na caixa",
          body: "Gravei as cabeças e esponjas ainda na caixa pra quem quer ver o que vem: são várias opções pra cada tipo de limpeza. Chegou tudo certinho, igual ao vídeo.",
          photoUrl: "",
          videoUrl: "asset:review-video-14",
          daysAgo: 13,
        },
        {
          name: "Vanessa M.",
          rating: 5,
          title: "Foto de tudo que vem no kit",
          body: "Tirei foto com a escova, o cabo extensor e todas as cabeças alinhadas: vem tudo isso mesmo, as 9 cabeças, as esponjas e o cabo USB. Nada faltando.",
          photoUrl: "asset:review-18",
          videoUrl: "",
          daysAgo: 3,
        },
        {
          name: "Diego R.",
          rating: 5,
          title: "As cerdas são firmes de verdade",
          body: "Segurei a cabeça de escova na mão pra mostrar as cerdas: são firmes e não dobram à toa, por isso tiram a sujeira encrustada do rejunte sem esfregar.",
          photoUrl: "asset:review-19",
          videoUrl: "",
          daysAgo: 6,
        },
      ];
      let reviewsAdded = 0;
      const now = Date.now();
      for (const r of seedReviews) {
        if (r.videoUrl && haveVideo.has(r.videoUrl)) continue;
        if (r.photoUrl && havePhoto.has(r.photoUrl)) continue;
        await db.insert(schema.reviews).values({
          name: r.name,
          rating: r.rating,
          title: r.title,
          body: r.body,
          photoUrl: r.photoUrl,
          videoUrl: r.videoUrl,
          verified: 1,
          createdAt: new Date(now - r.daysAgo * 86_400_000),
        });
        reviewsAdded += 1;
      }
      // Grouping: the new floral-tablecloth kit photo belongs to the same
      // place as the existing review-14|review-15 group — append it to
      // that host review only while it still holds exactly that value.
      let photosGrouped = 0;
      const host = existing.find(
        (r) => r.photoUrl === "asset:review-14|asset:review-15",
      );
      if (host) {
        await db
          .update(schema.reviews)
          .set({ photoUrl: "asset:review-14|asset:review-15|asset:review-17" })
          .where(eq(schema.reviews.id, host.id));
        photosGrouped = 1;
      }
      if (reviewsAdded > 0 || photosGrouped > 0) ctx.invalidateQueries();
      return { ok: true as const, reviewsAdded, photosGrouped };
    },
  }),

  refreshReviewDates: defineAction({
    description:
      "Owner-requested refresh: re-dates every existing customer review to the most recent possible dates — the first review shown on the page gets 8 December 2026 (today, per the owner) and each following review one day earlier (7, 6, 5, 4, 3, 2, 1 December, then 30, 29, 28… November, and so on), following the page's display order (reviews with photo/video first, newest first inside each group, exactly as ReviewsSection sorts them). Only the createdAt of each review changes; names, texts, ratings, photos and videos are untouched. Deterministic and idempotent: re-running assigns the same dates.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      updated: z.number(),
    }),
    handler: async (
      ctx,
    ): Promise<{ ok: true; updated: number }> => {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          id: schema.reviews.id,
          photoUrl: schema.reviews.photoUrl,
          videoUrl: schema.reviews.videoUrl,
        })
        .from(schema.reviews)
        .orderBy(desc(schema.reviews.id));
      const hasMedia = (r: { photoUrl: string; videoUrl: string }) =>
        r.photoUrl.split("|").map((p) => p.trim()).filter(Boolean).length > 0 ||
        r.videoUrl.split("|").map((v) => v.trim()).filter(Boolean).length > 0;
      // Same stable media-first order the store page displays, so the
      // visible list reads 08/12, 07/12, 06/12… strictly descending.
      const ordered = [...rows].sort(
        (a, b) => Number(hasMedia(b)) - Number(hasMedia(a)),
      );
      // Anchor: 8 December 2026 at 15:00 UTC (12:00 in São Paulo), so the
      // calendar day renders as 08/12/2026 for the store's visitors.
      const base = Date.UTC(2026, 11, 8, 15, 0, 0);
      let updated = 0;
      for (let i = 0; i < ordered.length; i++) {
        const row = ordered[i];
        if (!row) continue;
        await db
          .update(schema.reviews)
          .set({ createdAt: new Date(base - i * 86_400_000) })
          .where(eq(schema.reviews.id, row.id));
        updated += 1;
      }
      if (updated > 0) ctx.invalidateQueries();
      return { ok: true as const, updated };
    },
  }),

  groupReviewVideosWithPhotos: defineAction({
    description:
      "One-time regrouping requested by the owner: each customer review video is joined, inside its own review, with the existing review photos that show the SAME scene/place/kit as that video (unboxing photos with the unboxing video, marble-bathroom photos with the marble-bathroom video, laid-out kit photos with the kit video, and so on) — one video plus its matching photos in a single comment. The photos move from the review that currently hosts them (which keeps its name, text, stars and date and becomes text-only); no photo or video is duplicated, removed or taken from a different scene, and photo groups that belong together stay together. A move only happens while the donor review still holds exactly the expected photo group and the video review still has no photos, so Admin edits are never overridden. Idempotent: groups already moved are skipped.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      groupsMoved: z.number(),
    }),
    handler: async (
      ctx,
    ): Promise<{ ok: true; groupsMoved: number }> => {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          id: schema.reviews.id,
          photoUrl: schema.reviews.photoUrl,
          videoUrl: schema.reviews.videoUrl,
        })
        .from(schema.reviews);
      // video (host) ← photo group (donor), matched by scene after visually
      // comparing every review video frame with every review photo:
      // - review-video-1 (Simone A., filming the unboxing, kit in the box)
      //   ← the unboxing sequence on the beige carpet (box + open box).
      // - review-video-14 (Beatriz L., heads and sponges still in the box)
      //   ← the sealed package + product box photos (arrival/box).
      // - review-video-2 (Eduardo P., everything organized in the box)
      //   ← the photo of the whole kit aligned (brush, pole, all heads).
      // - review-video-9 (Aline D., handheld on the marble-veined tile)
      //   ← the marble-bathroom photos (hand scrub + long pole corner).
      // - review-video-12 (Fernanda C., bathroom sink/floor close-ups on
      //   marbled tiles) ← the marbled-tile corner group (clean corner,
      //   battery close-up, two brush close-ups, same corner).
      // - review-video-6 (Felipe N., heads spread out on the table)
      //   ← the full-kit photos on the floral bedspread (same kit laid out).
      // - review-video-10 (Marcos T., close-up of the head on the table)
      //   ← the photo of a hand holding a brush head over the same cloth.
      const moves: Array<{ videoUrl: string; photoGroup: string }> = [
        {
          videoUrl: "asset:review-video-1",
          photoGroup:
            "asset:review-3|asset:review-4|asset:review-5|asset:review-6",
        },
        {
          videoUrl: "asset:review-video-14",
          photoGroup: "asset:review-1|asset:review-2",
        },
        { videoUrl: "asset:review-video-2", photoGroup: "asset:review-18" },
        {
          videoUrl: "asset:review-video-9",
          photoGroup: "asset:review-8|asset:review-9",
        },
        {
          videoUrl: "asset:review-video-12",
          photoGroup:
            "asset:review-10|asset:review-11|asset:review-12|asset:review-13",
        },
        {
          videoUrl: "asset:review-video-6",
          photoGroup: "asset:review-14|asset:review-15|asset:review-17",
        },
        { videoUrl: "asset:review-video-10", photoGroup: "asset:review-19" },
      ];
      let groupsMoved = 0;
      for (const move of moves) {
        const host = rows.find(
          (r) => r.videoUrl === move.videoUrl && r.photoUrl === "",
        );
        const donor = rows.find((r) => r.photoUrl === move.photoGroup);
        if (!host || !donor || host.id === donor.id) continue;
        await db
          .update(schema.reviews)
          .set({ photoUrl: move.photoGroup })
          .where(eq(schema.reviews.id, host.id));
        await db
          .update(schema.reviews)
          .set({ photoUrl: "" })
          .where(eq(schema.reviews.id, donor.id));
        groupsMoved += 1;
      }
      if (groupsMoved > 0) ctx.invalidateQueries();
      return { ok: true as const, groupsMoved };
    },
  }),

  trackAffiliateClick: defineAction({
    description:
      "Counts one click on an affiliate's sales link (called once per session when a visitor arrives with ?ref=CODE).",
    request: z.object({ code: z.string().trim().min(2).max(40) }),
    response: z.object({ ok: z.literal(true), valid: z.boolean() }),
    handler: async (
      ctx,
      args,
    ): Promise<{ ok: true; valid: boolean }> => {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.code.trim().toUpperCase()))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.active !== 1) return { ok: true as const, valid: false };
      await db
        .update(schema.affiliates)
        .set({ clicks: aff.clicks + 1 })
        .where(eq(schema.affiliates.id, aff.id));
      return { ok: true as const, valid: true };
    },
  }),


  affiliateLogin: defineAction({
    description:
      "Login privado do painel da afiliada aprovada: e-mail ou codigo publico + senha propria dela. Devolve sessao privada de 30 dias. Codigo publico sozinho nunca abre o painel.",
    request: z.object({
      identifier: z.string().trim().min(2).max(160),
      password: z.string().min(1).max(200),
    }),
    response: z.object({ ok: z.literal(true), code: z.string(), sessionToken: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const id = args.identifier.trim();
      const rows = id.includes("@")
        ? await db.select().from(schema.affiliates).where(eq(schema.affiliates.email, id.toLowerCase())).limit(1)
        : await db.select().from(schema.affiliates).where(eq(schema.affiliates.code, id.toUpperCase())).limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || !aff.accessPasswordHash ||
          !verifyAffiliatePassword(args.password, aff.accessPasswordHash)) {
        throw new Error("Não foi possível entrar. Confira e-mail/código e senha, ou peça um novo link privado de ativação à VF Shop.");
      }
      const sessionToken = await createAffiliateSession(ctx, aff.code);
      return { ok: true as const, code: aff.code, sessionToken };
    },
  }),

  activateAffiliateAccess: defineAction({
    description:
      "Ativa/recupera o acesso privado da afiliada aprovada com link de uso unico gerado no Admin: ela cria a propria senha e ja entra. O link expira em 72h, vale uma vez e revoga sessoes antigas.",
    request: z.object({
      token: z.string().trim().min(20).max(200),
      password: z.string().min(8).max(200),
    }),
    response: z.object({ ok: z.literal(true), code: z.string(), sessionToken: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.affiliateAccessTokens)
        .where(eq(schema.affiliateAccessTokens.tokenHash, hashAccessToken(args.token.trim()))).limit(1);
      const link = rows[0];
      if (!link || link.usedAt || link.expiresAt.getTime() <= Date.now()) {
        throw new Error("Este link privado expirou ou já foi usado. Peça um novo à VF Shop.");
      }
      const affRows = await db.select().from(schema.affiliates)
        .where(eq(schema.affiliates.code, link.affiliateCode)).limit(1);
      const aff = affRows[0];
      if (!aff || aff.approved !== 1) {
        throw new Error("Este link privado expirou ou já foi usado. Peça um novo à VF Shop.");
      }
      await db.update(schema.affiliateAccessTokens).set({ usedAt: new Date() })
        .where(eq(schema.affiliateAccessTokens.id, link.id));
      await db.update(schema.affiliates)
        .set({ accessPasswordHash: hashAffiliatePassword(args.password) })
        .where(eq(schema.affiliates.id, aff.id));
      await db.delete(schema.affiliateSessions)
        .where(eq(schema.affiliateSessions.affiliateCode, aff.code));
      const sessionToken = await createAffiliateSession(ctx, aff.code);
      return { ok: true as const, code: aff.code, sessionToken };
    },
  }),

  logoutAffiliate: defineAction({
    description: "Sai do painel privado da afiliada neste aparelho, revogando a sessao.",
    request: z.object({ sessionToken: z.string().trim().max(200).default("") }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      if (args.sessionToken.trim()) {
        const db = ctx.db<typeof schema>();
        await db.delete(schema.affiliateSessions)
          .where(eq(schema.affiliateSessions.tokenHash, hashAccessToken(args.sessionToken.trim())));
      }
      return { ok: true as const };
    },
  }),

  createAffiliateAccessLink: defineAction({
    description:
      "Admin (PIN): gera link privado de ativacao de uso unico (72h) para afiliada aprovada criar/recuperar a senha do painel. Gerar de novo invalida links anteriores nao usados. O token so aparece nesta resposta, para o dono enviar pelo canal privado que ja usa com ela.",
    request: z.object({
      pin: z.string().min(1).max(40),
      code: z.string().trim().min(2).max(40),
    }),
    response: z.object({ ok: z.literal(true), code: z.string(), token: z.string(), expiresAt: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db.select().from(schema.affiliates)
        .where(eq(schema.affiliates.code, code)).limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1) {
        throw new Error("Afiliada ainda não aprovada: aprove antes de gerar o link privado.");
      }
      const old = await db.select().from(schema.affiliateAccessTokens)
        .where(eq(schema.affiliateAccessTokens.affiliateCode, code));
      for (const t of old) {
        if (!t.usedAt) {
          await db.update(schema.affiliateAccessTokens).set({ usedAt: new Date() })
            .where(eq(schema.affiliateAccessTokens.id, t.id));
        }
      }
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
      await db.insert(schema.affiliateAccessTokens).values({
        tokenHash: hashAccessToken(token), affiliateCode: code, expiresAt,
      });
      return { ok: true as const, code, token, expiresAt: expiresAt.toISOString() };
    },
  }),

  getAffiliatePanel: defineAction({
    description:
      "Public affiliate panel: returns the affiliate's name, link code, clicks, sales and earned commission, plus every sellable product (main product + vitrine) with the affiliate's own price/title/description overrides and the per-sale economics (commission %, fee %, his gain and the owner's profit per sale).",
    request: z.object({ code: z.string().trim().min(2).max(40), sessionToken: z.string().trim().max(200).default("") }),
    response: z.object({
      affiliate: z
        .object({
          name: z.string(),
          email: z.string(),
          code: z.string(),
          commissionPercent: z.number(),
          feePercent: z.number(),
          clicks: z.number(),
          active: z.boolean(),
          // Pixels próprios do afiliado (Meta, Google Ads, TikTok) que
          // ele cola no painel dele; só valem no link dele.
          pixels: adPixelsSchema,
          customLogoUrl: z.string(),
          customStoreName: z.string(),
          // Oferta/ledzinho/botões dele (JSON) + oficiais para editar.
          customOffer: z.string(),
          customButtons: z.string(),
          officialOffer: offerSchema,
          officialButtons: buttonsSchema,
          payout: z.object({
            pixType: z.string(), pixKey: z.string(), pixHolder: z.string(),
            bankName: z.string(), bankAgency: z.string(), bankAccount: z.string(),
            bankType: z.string(), bankHolder: z.string(), bankDocument: z.string(),
          }),
          availableCents: z.number(),
          withdrawalMinCents: z.number(),
          withdrawalNote: z.string(),
          withdrawals: z.array(z.object({
            id: z.number(), amountCents: z.number(), method: z.string(),
            status: z.string(), reason: z.string(), createdAt: z.string(),
          })),
        })
        .nullable(),
      totals: z.object({
        // Venda/receita/comissão só de pagamento aprovado; gerado
        // aguardando pagamento fica separado e não vira comissão.
        salesCount: z.number(),
        generatedPendingCount: z.number(),
        revenueCents: z.number(),
        commissionCents: z.number(),
        // Comissão a receber (pedidos pagos, ainda não marcados como
        // pagos pelo dono) e já paga (marcada pelo dono no Admin).
        commissionPendingCents: z.number(),
        commissionPaidCents: z.number(),
        // Vendas do mês corrente (pelo mês da criação do pedido).
        monthSalesCount: z.number(),
        monthRevenueCents: z.number(),
        monthCommissionCents: z.number(),
      }),
      sales: z.array(
        z.object({
          code: z.string(),
          customerName: z.string(),
          paymentMethod: z.string(),
          quantity: z.number(),
          productTitle: z.string(),
          productSlug: z.string(),
          totalCents: z.number(),
          commissionCents: z.number(),
          status: z.string(),
          paymentStatus: z.string(),
          commissionPaid: z.boolean(),
          createdAt: z.string(),
        }),
      ),
      // Ganhos por produto vendido pelo link dele.
      byProduct: z.array(
        z.object({
          slug: z.string(),
          title: z.string(),
          salesCount: z.number(),
          revenueCents: z.number(),
          commissionCents: z.number(),
        }),
      ),
      // Produtos que ELE importou do fornecedor no painel dele: só
      // dele, só vendidos pelo link dele. Não entram na vitrine do dono.
      imports: z.array(affiliateImportShape),
      products: z.array(
        z.object({
          slug: z.string(),
          title: z.string(),
          supplier: z.string(),
          photo: z.string(),
          basePriceCents: z.number(),
          compareAtCents: z.number(),
          salePriceCents: z.number(),
          customPriceCents: z.number().nullable(),
          customTitle: z.string(),
          customDescription: z.string(),
          customTitleEn: z.string(),
          customDescriptionEn: z.string(),
          baseTitleEn: z.string(),
          baseDescriptionEn: z.string(),
          baseDescription: z.string(),
          // Fotos e mídia do produto do dono (base) e do afiliado (só a
          // cópia dele): fotos, imagem de descrição e Antes/Depois.
          basePhotos: z.array(z.string()),
          baseDescriptionImage: z.string(),
          baseBeforeAfter: beforeAfterShape.nullable(),
          customPhotos: z.array(z.string()),
          customDescriptionImage: z.string(),
          customBeforeAfter: beforeAfterShape.nullable(),
          economics: economicsShape,
          // Comissão deste produto (vale mais que a % geral do afiliado):
          // "percent" = % da venda; "fixed" = valor em centavos por unidade.
          commissionType: z.string(),
          commissionValue: z.number(),
          // Painel estilo Kaiross: estado dele neste produto e sinais
          // reais de venda (nada inventado).
          paused: z.boolean(),
          inShowcase: z.boolean(),
          categoryName: z.string(),
          marketReferenceCents: z.number(),
          salesMonthCount: z.number(),
          salesTotalCount: z.number(),
          storeSalesCount: z.number(),
          hot: z.boolean(),
          // Editor visual da cópia dele: página base completa do dono +
          // campos que ELE já personalizou (vazio = usa o do dono).
          page: z.object({
            subtitle: z.string(),
            subtitleEn: z.string(),
            priceUsdCents: z.number(),
            compareAtUsdCents: z.number(),
            videoUrl: z.string(),
            badges: z.array(z.string()),
            category: z.string(),
            specs: z.array(specShape),
            specsEn: z.array(specShape),
            variations: z.array(variationShape),
            variationsEn: z.array(variationShape),
            descriptionBlocks: z.array(descBlock),
            descriptionBlocksEn: z.array(descBlock),
            importedReviews: z.array(importedReviewShape),
            quantityTiers: z.array(quantityTier),
            freeShipping: z.boolean(),
            market: z.string(),
            language: z.string(),
          }),
          custom: z.object({
            subtitle: z.string(),
            subtitleEn: z.string(),
            compareAtCents: z.number().nullable(),
            priceUsdCents: z.number().nullable(),
            compareAtUsdCents: z.number().nullable(),
            videoUrl: z.string(),
            badges: z.array(z.string()),
            category: z.string(),
            specs: z.array(specShape),
            specsEn: z.array(specShape),
            variations: z.array(variationShape),
            variationsEn: z.array(variationShape),
            descriptionBlocks: z.array(descBlock),
            descriptionBlocksEn: z.array(descBlock),
            importedReviews: z.array(importedReviewShape),
            quantityTiers: z.array(quantityTier),
            freeShipping: z.string(),
            cleared: z.array(z.string()),
          }),
        }),
      ),
      // Cupons personalizados deste afiliado (criados por ele ou pelo
      // dono): só valem em pedidos com o ref dele.
      coupons: z.array(coupon),
    }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      await ensureBulkProductsSeeded(ctx);
      await ensureCjProductsSeeded(ctx);
      await ensureAppmaxTestProduct(ctx);
      await ensurePaypalTest1UsdProduct(ctx);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.code.trim().toUpperCase()))
        .limit(1);
      const aff = rows[0];
      // Cadastro pendente (ainda não aprovado pelo Flavio) não entra no
      // painel: devolve como se o código não existisse. Afiliado aprovado
      // mas pausado (active = 0) continua vendo o painel com o aviso de
      // pausa, como antes.
      if (!aff || aff.approved !== 1) {
        return {
          affiliate: null,
          totals: {
            salesCount: 0,
            generatedPendingCount: 0,
            revenueCents: 0,
            commissionCents: 0,
            commissionPendingCents: 0,
            commissionPaidCents: 0,
            monthSalesCount: 0,
            monthRevenueCents: 0,
            monthCommissionCents: 0,
          },
          sales: [],
          byProduct: [],
          imports: [],
          products: [],
          coupons: [],
        };
      }
      const orderRows = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.affiliateCode, aff.code))
        .orderBy(desc(schema.orders.id))
        .limit(200);
      const sales = orderRows.map((o) => ({
        code: o.code,
        customerName: o.customerName,
        paymentMethod: o.paymentMethod,
        quantity: o.quantity,
        productTitle: o.productTitle,
        productSlug: o.productSlug,
        totalCents: affiliateGainOf(o, aff.commissionPercent), // so a comissao dela, nunca o total do pedido
        commissionCents: affiliateGainOf(o, aff.commissionPercent),
        status: o.status,
        paymentStatus: o.paymentStatus,
        commissionPaid: o.commissionPaid === 1,
        createdAt: o.createdAt.toISOString(),
      }));
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);
      const paidRows = orderRows.filter((o) => o.paymentStatus === "aprovado");
      const generatedPendingRows = orderRows.filter((o) => o.paymentStatus === "aguardando");
      const monthRows = paidRows.filter((o) => o.createdAt >= monthStart);
      const byProductMap = new Map<
        string,
        { slug: string; title: string; salesCount: number; revenueCents: number; commissionCents: number }
      >();
      for (const o of paidRows) {
        const cur = byProductMap.get(o.productSlug) ?? {
          slug: o.productSlug,
          title: o.productTitle,
          salesCount: 0,
          revenueCents: 0,
          commissionCents: 0,
        };
        cur.salesCount += 1;
        cur.revenueCents += affiliateGainOf(o, aff.commissionPercent);
        cur.commissionCents += affiliateGainOf(o, aff.commissionPercent);
        byProductMap.set(o.productSlug, cur);
      }
      const byProduct = [...byProductMap.values()].sort(
        (a, b) => b.revenueCents - a.revenueCents,
      );
      const overrides = await loadAffiliateOverrides(ctx, aff.code);
      const mainReviews = await mainReviewsAsImported(ctx);
      const importRows = await db
        .select()
        .from(schema.affiliateImports)
        .where(eq(schema.affiliateImports.affiliateCode, aff.code))
        .orderBy(desc(schema.affiliateImports.id))
        .limit(100);
      const sellable = await listSellableProducts(ctx, s);
      // Vendas reais da loja por produto (sinal "Em alta" da vitrine).
      const storeOrderSlugs = await db
        .select({ slug: schema.orders.productSlug, paymentStatus: schema.orders.paymentStatus })
        .from(schema.orders)
        .limit(5000);
      const storeSalesBySlug = new Map<string, number>();
      for (const r of storeOrderSlugs) {
        if (r.paymentStatus !== "aprovado") continue;
        storeSalesBySlug.set(r.slug, (storeSalesBySlug.get(r.slug) ?? 0) + 1);
      }
      const panelCategories = [...(s.storeCategories ?? DEFAULT_CATEGORIES)];
      const products = sellable.map((p) => {
        const applied = applyOverride(p, overrides.get(p.slug));
        const eco = affiliateEconomics({
          baseCents: p.basePriceCents,
          saleCents: applied.salePriceCents,
          commissionPercent: aff.commissionPercent,
          feePercent: s.feePercent,
          productCommission: {
            type: p.commissionType,
            value: p.commissionValue,
          },
        });
        return {
          slug: p.slug,
          title: p.title,
          // Fornecedor/custo do dono não aparecem para o afiliado.
          supplier: "",
          photo: p.photos[0] ?? "",
          basePriceCents: p.basePriceCents,
          compareAtCents: p.compareAtCents,
          salePriceCents: applied.salePriceCents,
          customPriceCents: applied.customPriceCents,
          customTitle: applied.customTitle,
          customDescription: applied.customDescription,
          customTitleEn: applied.customTitleEn,
          customDescriptionEn: applied.customDescriptionEn,
          baseTitleEn: p.titleEn,
          baseDescriptionEn: p.descriptionEn,
          baseDescription: p.description,
          basePhotos: p.photos,
          baseDescriptionImage: p.descriptionImage,
          baseBeforeAfter: p.beforeAfter,
          customPhotos: applied.customPhotos,
          customDescriptionImage: applied.customDescriptionImage,
          customBeforeAfter: applied.customBeforeAfter,
          economics: {
            // % efetiva da comissão deste produto: 0 quando é fixa em R$,
            // o valor do produto quando é % própria, senão a % do afiliado.
            commissionPercent:
              p.commissionValue > 0
                ? p.commissionType === "fixed"
                  ? 0
                  : p.commissionValue
                : aff.commissionPercent,
            feePercent: s.feePercent,
            ...eco,
          },
          commissionType: p.commissionType,
          commissionValue: p.commissionValue,
          paused: overrides.get(p.slug)?.paused ?? false,
          inShowcase: overrides.has(p.slug),
          categoryName:
            panelCategories.find(
              (c) =>
                c.slug ===
                categorySlugOf(applied.category, panelCategories, p.title),
            )?.namePt ?? "",
          marketReferenceCents: p.compareAtCents,
          salesMonthCount: monthRows.filter((o) => o.productSlug === p.slug)
            .length,
          salesTotalCount: paidRows.filter((o) => o.productSlug === p.slug)
            .length,
          storeSalesCount: storeSalesBySlug.get(p.slug) ?? 0,
          hot: (storeSalesBySlug.get(p.slug) ?? 0) >= 2,
          page: {
            subtitle: p.subtitle,
            subtitleEn: p.subtitleEn,
            priceUsdCents: p.priceUsdCents,
            compareAtUsdCents: p.compareAtUsdCents,
            videoUrl: p.videoUrl,
            badges: p.badges,
            category: p.category,
            specs: p.specs,
            specsEn: p.specsEn,
            variations: p.variations,
            variationsEn: p.variationsEn,
            descriptionBlocks: p.descriptionBlocks,
            descriptionBlocksEn: p.descriptionBlocksEn,
            importedReviews: p.slug === MAIN_PRODUCT_SLUG ? mainReviews : p.importedReviews,
            quantityTiers: p.quantityTiers,
            freeShipping: p.freeShipping,
            market: p.market,
            language: p.language,
          },
          custom: (() => {
            const ov = overrides.get(p.slug);
            return {
              subtitle: ov?.customSubtitle ?? "",
              subtitleEn: ov?.customSubtitleEn ?? "",
              compareAtCents: ov?.customCompareAtCents ?? null,
              priceUsdCents: ov?.customPriceUsdCents ?? null,
              compareAtUsdCents: ov?.customCompareAtUsdCents ?? null,
              videoUrl: ov?.customVideoUrl ?? "",
              badges: ov?.customBadges ?? [],
              category: ov?.customCategory ?? "",
              specs: ov?.customSpecs ?? [],
              specsEn: ov?.customSpecsEn ?? [],
              variations: ov?.customVariations ?? [],
              variationsEn: ov?.customVariationsEn ?? [],
              descriptionBlocks: ov?.customDescriptionBlocks ?? [],
              descriptionBlocksEn: ov?.customDescriptionBlocksEn ?? [],
              importedReviews: ov?.customImportedReviews ?? [],
              quantityTiers: ov?.customQuantityTiers ?? [],
              freeShipping: ov?.customFreeShipping ?? "",
              cleared: ov?.customCleared ?? [],
            };
          })(),
        };
      });
      const balance = await affiliateAvailableBalance(ctx, aff);
      const withdrawalRows = await db
        .select()
        .from(schema.affiliateWithdrawals)
        .where(eq(schema.affiliateWithdrawals.affiliateCode, aff.code))
        .orderBy(desc(schema.affiliateWithdrawals.id))
        .limit(50);
      return {
        affiliate: {
          name: aff.name,
          email: aff.email ?? "",
          code: aff.code,
          commissionPercent: aff.commissionPercent,
          feePercent: s.feePercent,
          clicks: aff.clicks,
          active: aff.active === 1,
          pixels: {
            metaPixelId: aff.metaPixelId,
            googleAdsId: aff.googleAdsId,
            tiktokPixelId: aff.tiktokPixelId,
          },
          customLogoUrl: aff.customLogoUrl ?? "",
          customStoreName: aff.customStoreName ?? "",
          customOffer: aff.customOffer ?? "",
          customButtons: aff.customButtons ?? "",
          officialOffer: s.offer,
          officialButtons: s.buttons,
          payout: {
            pixType: aff.payoutPixType ?? "", pixKey: aff.payoutPixKey ?? "",
            pixHolder: aff.payoutPixHolder ?? "",
            bankName: aff.payoutBankName ?? "", bankAgency: aff.payoutBankAgency ?? "",
            bankAccount: aff.payoutBankAccount ?? "", bankType: aff.payoutBankType ?? "",
            bankHolder: aff.payoutBankHolder ?? "", bankDocument: aff.payoutBankDocument ?? "",
          },
          availableCents: balance.availableCents,
          withdrawalMinCents: s.withdrawalMinCents,
          withdrawalNote: s.withdrawalNote,
          withdrawals: withdrawalRows.map((w) => ({
            id: w.id, amountCents: w.amountCents, method: w.method,
            status: w.status, reason: w.reason,
            createdAt: w.createdAt.toISOString(),
          })),
        },
        totals: {
          salesCount: paidRows.length,
          generatedPendingCount: generatedPendingRows.length,
          revenueCents: paidRows.reduce((a, o) => a + affiliateGainOf(o, aff.commissionPercent), 0),
          commissionCents: paidRows.reduce(
            (a, o) => a + affiliateGainOf(o, aff.commissionPercent),
            0,
          ),
          commissionPendingCents: orderRows
            .filter((o) => isCommissionPending(o))
            .reduce((a, o) => a + affiliateGainOf(o, aff.commissionPercent), 0),
          commissionPaidCents: paidRows
            .filter((o) => o.commissionPaid === 1)
            .reduce((a, o) => a + affiliateGainOf(o, aff.commissionPercent), 0),
          monthSalesCount: monthRows.length,
          monthRevenueCents: monthRows.reduce((a, o) => a + affiliateGainOf(o, aff.commissionPercent), 0),
          monthCommissionCents: monthRows.reduce(
            (a, o) => a + affiliateGainOf(o, aff.commissionPercent),
            0,
          ),
        },
        sales: sales.slice(0, 200),
        byProduct,
        imports: importRows.map(toAffiliateImport),
        products,
        coupons: s.coupons.filter(
          (c) => c.affiliateCode === aff.code,
        ),
      };
    },
  }),

  createAffiliateCoupon: defineAction({
    description:
      "Creates a personalized coupon for an affiliate (from his own panel, authenticated by his code): the coupon only works on orders with his ref (?ref=CÓDIGO). Optionally limited to one product. The code must be unique across the whole store.",
    request: z.object({
      affiliateCode: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      code: z.string().trim().min(3).max(30),
      percent: z.number().int().min(1).max(90),
      productSlug: z.string().trim().max(80).default(""),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      await requireAffiliateSession(ctx, args.affiliateCode, args.sessionToken);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.affiliateCode.trim().toUpperCase()))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        throw new Error("Afiliado não encontrado ou inativo.");
      }
      const code = args.code.trim().toUpperCase();
      if (s.coupons.some((c) => c.code.toUpperCase() === code)) {
        throw new Error("Já existe um cupom com esse código na loja.");
      }
      if (args.productSlug) {
        const prod = await db
          .select({ slug: schema.catalogProducts.slug })
          .from(schema.catalogProducts)
          .where(eq(schema.catalogProducts.slug, args.productSlug))
          .limit(1);
        if (!prod[0] && args.productSlug !== MAIN_PRODUCT_SLUG) {
          throw new Error("Produto não encontrado para este cupom.");
        }
      }
      const next: StoreSettings = {
        ...s,
        coupons: [
          ...s.coupons,
          {
            code,
            percent: args.percent,
            active: true,
            productSlug: args.productSlug,
            affiliateCode: aff.code,
          },
        ],
      };
      await saveSettings(ctx, next);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  setAffiliateCouponActive: defineAction({
    description:
      "Activates or deactivates one of the affiliate's own coupons (from his panel, authenticated by his code). Only coupons that belong to him can be changed.",
    request: z.object({
      affiliateCode: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      code: z.string().trim().min(1).max(30),
      active: z.boolean(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      await requireAffiliateSession(ctx, args.affiliateCode, args.sessionToken);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.affiliateCode.trim().toUpperCase()))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        throw new Error("Afiliado não encontrado ou inativo.");
      }
      const code = args.code.trim().toUpperCase();
      const found = s.coupons.find(
        (c) => c.code.toUpperCase() === code && c.affiliateCode === aff.code,
      );
      if (!found) {
        throw new Error("Cupom não encontrado entre os seus cupons.");
      }
      const next: StoreSettings = {
        ...s,
        coupons: s.coupons.map((c) =>
          c.code.toUpperCase() === code ? { ...c, active: args.active } : c,
        ),
      };
      await saveSettings(ctx, next);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  getAffiliatePixels: defineAction({
    description:
      "Pixels próprios de um afiliado (Meta, Google Ads, TikTok), para carregar nas páginas de venda abertas pelo link dele (?ref=CÓDIGO), junto com os pixels da loja. Só devolve os IDs de afiliado aprovado e ativo — de qualquer outro código, devolve os três vazios e nada é carregado.",
    request: z.object({ code: z.string().trim().min(2).max(40) }),
    response: z.object({ pixels: adPixelsSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.code.trim().toUpperCase()))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) {
        return { pixels: { ...DEFAULT_AD_PIXELS } };
      }
      return {
        pixels: {
          metaPixelId: aff.metaPixelId,
          googleAdsId: aff.googleAdsId,
          tiktokPixelId: aff.tiktokPixelId,
        },
      };
    },
  }),

  saveAffiliatePixels: defineAction({
    description:
      "Salva os pixels próprios do afiliado (Meta Pixel, Google Ads e TikTok Ads) no painel dele. Só o próprio afiliado, com o código dele, pode salvar — nunca o Admin nem outro afiliado. IDs inválidos são rejeitados com a mesma validação dos pixels da loja; vazio = pixel desligado.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      metaPixelId: z.string().max(30).default(""),
      googleAdsId: z.string().max(30).default(""),
      tiktokPixelId: z.string().max(30).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1) {
        throw new Error("Código de afiliado não encontrado.");
      }
      const pixels = {
        metaPixelId: args.metaPixelId.trim(),
        googleAdsId: args.googleAdsId.trim(),
        tiktokPixelId: args.tiktokPixelId.trim(),
      };
      const err = validateAdPixels(pixels);
      if (err) throw new Error(err);
      await db
        .update(schema.affiliates)
        .set(pixels)
        .where(eq(schema.affiliates.id, aff.id));
      return { ok: true };
    },
  }),

  saveAffiliateBranding: defineAction({
    description: "Salva a logomarca e o nome da loja do afiliado (só nas páginas do link dele; vazio volta para VF Shop). Só afiliado aprovado e ativo, com o código dele.",
    request: z.object({ code: z.string().trim().min(2).max(40),
    sessionToken: z.string().trim().max(200).default(""), customLogoUrl: z.string().trim().max(2000).default(""), customStoreName: z.string().trim().max(60).default("") }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db.select().from(schema.affiliates).where(eq(schema.affiliates.code, code)).limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) throw new Error("Afiliado não encontrado, ainda não aprovado ou pausado.");
      await db.update(schema.affiliates).set({ customLogoUrl: args.customLogoUrl.trim(), customStoreName: args.customStoreName.trim() }).where(eq(schema.affiliates.id, aff.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),


  saveAffiliatePayoutAccount: defineAction({
    description: "Cadastra/edita chave Pix e/ou conta bancária do afiliado aprovado para receber comissões. Só ele, com o código dele; pendente não cadastra.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      pixType: z.enum(["", "cpf", "cnpj", "email", "telefone", "aleatoria"]).default(""),
      pixKey: z.string().trim().max(120).default(""),
      pixHolder: z.string().trim().max(100).default(""),
      bankName: z.string().trim().max(80).default(""),
      bankAgency: z.string().trim().max(20).default(""),
      bankAccount: z.string().trim().max(30).default(""),
      bankType: z.enum(["", "corrente", "poupanca"]).default(""),
      bankHolder: z.string().trim().max(100).default(""),
      bankDocument: z.string().trim().max(20).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db.select().from(schema.affiliates).where(eq(schema.affiliates.code, code)).limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) throw new Error("Afiliado não encontrado, ainda não aprovado ou pausado.");
      if (args.pixKey) {
        if (!args.pixType) throw new Error("Escolha o tipo da chave Pix.");
        if (!args.pixHolder) throw new Error("Informe o nome do titular da chave Pix.");
        if ((args.pixType === "cpf" || args.pixType === "cnpj") && !validCpfCnpj(args.pixKey))
          throw new Error("Chave Pix CPF/CNPJ inválida: confira os números.");
        if (args.pixType === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.pixKey))
          throw new Error("Chave Pix e-mail inválida.");
        if (args.pixType === "telefone" && args.pixKey.replace(/\D/g, "").length < 10)
          throw new Error("Chave Pix telefone inválida: use DDD + número.");
      }
      if (args.bankAccount) {
        if (!args.bankName || !args.bankAgency || !args.bankType || !args.bankHolder)
          throw new Error("Preencha banco, agência, tipo e titular da conta.");
        if (args.bankDocument && !validCpfCnpj(args.bankDocument))
          throw new Error("Documento do titular inválido: confira CPF/CNPJ.");
      }
      await db.update(schema.affiliates).set({
        payoutPixType: args.pixKey ? args.pixType : "",
        payoutPixKey: args.pixKey,
        payoutPixHolder: args.pixKey ? args.pixHolder : "",
        payoutBankName: args.bankAccount ? args.bankName : "",
        payoutBankAgency: args.bankAccount ? args.bankAgency : "",
        payoutBankAccount: args.bankAccount,
        payoutBankType: args.bankAccount ? args.bankType : "",
        payoutBankHolder: args.bankAccount ? args.bankHolder : "",
        payoutBankDocument: args.bankAccount ? args.bankDocument : "",
      }).where(eq(schema.affiliates.id, aff.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  requestAffiliateWithdrawal: defineAction({
    description: "Afiliado aprovado solicita saque do saldo disponível via Pix ou conta cadastrada. Fica pendente para o dono pagar.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      amountCents: z.number().int().positive().max(100000000),
      method: z.enum(["pix", "banco"]),
    }),
    response: z.object({ ok: z.literal(true), id: z.number() }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db.select().from(schema.affiliates).where(eq(schema.affiliates.code, code)).limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) throw new Error("Afiliado não encontrado, ainda não aprovado ou pausado.");
      const destination =
        args.method === "pix"
          ? aff.payoutPixKey
            ? `Pix (${aff.payoutPixType}): ${aff.payoutPixKey} — ${aff.payoutPixHolder}`
            : ""
          : aff.payoutBankAccount
            ? `${aff.payoutBankName} · Ag. ${aff.payoutBankAgency} · Conta ${aff.payoutBankAccount} (${aff.payoutBankType}) — ${aff.payoutBankHolder} · Doc. ${aff.payoutBankDocument}`
            : "";
      if (!destination) throw new Error("Cadastre primeiro sua chave Pix ou conta bancária para receber.");
      if (s.withdrawalMinCents > 0 && args.amountCents < s.withdrawalMinCents)
        throw new Error("Valor abaixo do mínimo de saque definido pela loja.");
      const { availableCents } = await affiliateAvailableBalance(ctx, aff);
      if (args.amountCents > availableCents)
        throw new Error("Valor maior que seu saldo disponível para saque.");
      const inserted = await db.insert(schema.affiliateWithdrawals).values({
        affiliateCode: code,
        amountCents: args.amountCents,
        method: args.method,
        destination,
        status: "pendente",
      }).returning();
      ctx.invalidateQueries();
      return { ok: true as const, id: inserted[0]?.id ?? 0 };
    },
  }),

  listWithdrawalsAdmin: defineAction({
    description: "Pedidos de saque dos afiliados para o Admin pagar/recusar (PIN required). Documento mascarado.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      withdrawals: z.array(z.object({
        id: z.number(), affiliateCode: z.string(), affiliateName: z.string(),
        amountCents: z.number(), method: z.string(), destination: z.string(),
        status: z.string(), reason: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.affiliateWithdrawals)
        .orderBy(desc(schema.affiliateWithdrawals.id)).limit(200);
      const affs = await db.select().from(schema.affiliates);
      const nameOf = new Map(affs.map((a) => [a.code, a.name]));
      return {
        withdrawals: rows.map((w) => ({
          id: w.id, affiliateCode: w.affiliateCode,
          affiliateName: nameOf.get(w.affiliateCode) ?? w.affiliateCode,
          amountCents: w.amountCents, method: w.method,
          destination: w.destination.replace(/Doc\. ([0-9.\-/]+)/, (_m, doc: string) => `Doc. ${maskDocument(doc)}`),
          status: w.status, reason: w.reason,
          createdAt: w.createdAt.toISOString(),
        })),
      };
    },
  }),

  decideWithdrawalAdmin: defineAction({
    description: "Admin marca saque como pago (baixa o saldo uma vez) ou recusa com motivo (saldo volta). PIN required.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
      decision: z.enum(["pago", "recusado"]),
      reason: z.string().trim().max(300).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.affiliateWithdrawals)
        .where(eq(schema.affiliateWithdrawals.id, args.id)).limit(1);
      const w = rows[0];
      if (!w) throw new Error("Saque não encontrado.");
      if (w.status !== "pendente") throw new Error("Este saque já foi decidido.");
      let allocated = 0;
      if (args.decision === "pago") {
        const affRows = await db.select().from(schema.affiliates)
          .where(eq(schema.affiliates.code, w.affiliateCode)).limit(1);
        const aff = affRows[0];
        const orderRows = await db.select().from(schema.orders)
          .where(eq(schema.orders.affiliateCode, w.affiliateCode))
          .orderBy(schema.orders.id);
        for (const o of orderRows) {
          if (!isCommissionPending(o)) continue;
          const gain = affiliateGainOf(o, aff?.commissionPercent ?? 0);
          if (allocated + gain > w.amountCents) continue;
          await db.update(schema.orders).set({ commissionPaid: 1 })
            .where(eq(schema.orders.id, o.id));
          allocated += gain;
          if (allocated >= w.amountCents) break;
        }
      }
      await db.update(schema.affiliateWithdrawals).set({
        status: args.decision,
        reason: args.decision === "recusado" ? args.reason : "",
        allocatedCents: allocated,
        updatedAt: new Date(),
      }).where(eq(schema.affiliateWithdrawals.id, w.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  saveAffiliateStoreCustomization: defineAction({
    description: "Salva oferta/ledzinho/cronômetro e botões próprios do afiliado aprovado (só no link dele). Vazio/reset volta ao padrão da loja. Pendente não salva.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      offer: offerSchema.nullable().default(null),
      buttons: buttonsSchema.nullable().default(null),
      reset: z.boolean().default(false),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db.select().from(schema.affiliates).where(eq(schema.affiliates.code, code)).limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1) throw new Error("Afiliado não encontrado, ainda não aprovado ou pausado.");
      await db.update(schema.affiliates).set({
        customOffer: args.reset || !args.offer ? "" : JSON.stringify(args.offer),
        customButtons: args.reset || !args.buttons ? "" : JSON.stringify(args.buttons),
      }).where(eq(schema.affiliates.id, aff.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  importAffiliateProduct: defineAction({
    description:
      "O afiliado importa um produto do fornecedor (AliExpress, CJ Dropshipping ou qualquer link) no painel dele: lê a página do produto (fotos, descrição, características, avaliações, preço) exatamente como a importação do Admin. O produto é SÓ DELE — entra na lista dele com a página própria dele e só vende pelo link dele (?ref=CÓDIGO); nunca entra na vitrine do Flavio nem no Admin como produto dele. Se o fornecedor bloquear a leitura, o campo fica pendente e o afiliado completa à mão no editor dele, sem inventar dados.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      url: z.string().trim().url().max(2000),
      market: z.enum(["br", "intl", "both"]).default("br"),
      language: z.enum(["auto", "en", "es"]).default("auto"),
    }),
    response: z.object({ product: affiliateImportShape }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const affRows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = affRows[0];
      if (!aff || aff.approved !== 1) {
        throw new Error("Código de afiliado não encontrado.");
      }
      const url = args.url.trim();
      // O mesmo link nunca é importado duas vezes PELO MESMO afiliado
      // (outro afiliado pode importar o mesmo produto para ele). Uma
      // importação que voltou VAZIA é refeita, como no Admin.
      const isEmptyRow = (row: AffiliateImportRow): boolean =>
        row.title === "Produto importado (sem título)" &&
        row.priceCents === 0 &&
        parsePhotosJson(row.photos).length === 0;
      {
        const existing = await db
          .select()
          .from(schema.affiliateImports)
          .where(
            and(
              eq(schema.affiliateImports.affiliateCode, code),
              eq(schema.affiliateImports.sourceUrl, url),
            ),
          )
          .limit(1);
        if (existing[0]) {
          if (!isEmptyRow(existing[0])) {
            return { product: toAffiliateImport(existing[0]) };
          }
          await db
            .delete(schema.affiliateImports)
            .where(eq(schema.affiliateImports.id, existing[0].id));
        }
      }
      const fetched = await fetchSupplierProduct(s, url, args.market, args.language, {
        editorHint: "no editor do seu painel de afiliado",
        canConfigureApiKeys: false,
      });
      const finalUrl = fetched.finalUrl;
      if (finalUrl !== url) {
        const existingFinal = await db
          .select()
          .from(schema.affiliateImports)
          .where(
            and(
              eq(schema.affiliateImports.affiliateCode, code),
              eq(schema.affiliateImports.sourceUrl, finalUrl),
            ),
          )
          .limit(1);
        if (existingFinal[0]) {
          if (!isEmptyRow(existingFinal[0])) {
            return { product: toAffiliateImport(existingFinal[0]) };
          }
          await db
            .delete(schema.affiliateImports)
            .where(eq(schema.affiliateImports.id, existingFinal[0].id));
        }
      }
      const slug = await uniqueAffiliateImportSlug(
        ctx,
        code,
        fetched.title || "Produto importado",
      );
      const inserted = await db
        .insert(schema.affiliateImports)
        .values({
          affiliateCode: code,
          slug,
          supplier: fetched.supplier,
          sourceUrl: finalUrl,
          title: fetched.title || "Produto importado (sem título)",
          priceCents: fetched.priceCents,
          compareAtCents: fetched.compareAtCents,
          description: fetched.description,
          photos: JSON.stringify(fetched.photos),
          rating: fetched.rating,
          reviewsCount: fetched.reviewsCount,
          note: fetched.note,
          market: args.market,
          language: args.language,
          specs: JSON.stringify(fetched.specs),
          descriptionImage: fetched.descriptionImage,
          beforeAfter: fetched.beforeAfter
            ? JSON.stringify(fetched.beforeAfter)
            : "",
          importedReviews: JSON.stringify(fetched.importedReviews),
          subtitle: fetched.subtitle,
          category: fetched.category,
          videoUrl: fetched.videoUrl,
          variations: JSON.stringify(fetched.variations),
          descriptionBlocks: JSON.stringify(fetched.descriptionBlocks),
          titleEn: fetched.english.titleEn,
          subtitleEn: fetched.english.subtitleEn,
          descriptionEn: fetched.english.descriptionEn,
          specsEn: JSON.stringify(fetched.english.specsEn),
          variationsEn: JSON.stringify(fetched.english.variationsEn),
          descriptionBlocksEn: JSON.stringify(
            fetched.english.descriptionBlocksEn,
          ),
          priceUsdCents: fetched.english.priceUsdCents,
          compareAtUsdCents: fetched.english.compareAtUsdCents,
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível salvar o produto importado.");
      ctx.invalidateQueries();
      return { product: toAffiliateImport(row) };
    },
  }),

  saveAffiliateImport: defineAction({
    description:
      "O afiliado edita a página do produto que ELE importou (preço, título, descrição, fotos, imagem de descrição, Antes e Depois). Só a cópia dele muda — nunca o produto do dono nem o de outro afiliado. O preço vazio/zero deixa o produto como 'Preço em definição' com o checkout bloqueado até ele definir o preço.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      slug: z.string().trim().min(1).max(80),
      priceCents: z.number().int().min(0).max(100_000_000).nullable(),
      title: z.string().max(200).default(""),
      description: z.string().max(20000).default(""),
      photos: z.array(z.string().max(2000)).max(20).default([]),
      descriptionImage: z.string().max(2000).default(""),
      beforeAfter: beforeAfterShape.nullable().default(null),
      // Editor visual do produto clonado pelo afiliado (opcionais,
      // mantêm o atual se ausentes — formulário antigo não apaga nada).
      compareAtCents: z.number().int().min(0).max(100000000).optional(),
      subtitle: z.string().trim().max(220).optional(),
      category: z.string().trim().max(80).optional(),
      videoUrl: z.string().trim().max(2000).optional(),
      specs: z.array(specShape).max(50).optional(),
      variations: z.array(variationShape).max(10).optional(),
      descriptionBlocks: z.array(descBlock).max(60).optional(),
      importedReviews: z.array(importedReviewShape).max(50).optional(),
      badges: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
      quantityTiers: z.array(quantityTier).max(10).optional(),
      freeShipping: z.boolean().optional(),
      // Página em inglês editável (opcionais, mantêm o atual se ausentes).
      titleEn: z.string().trim().max(200).optional(),
      subtitleEn: z.string().trim().max(220).optional(),
      descriptionEn: z.string().trim().max(20000).optional(),
      specsEn: z.array(specShape).max(50).optional(),
      variationsEn: z.array(variationShape).max(10).optional(),
      descriptionBlocksEn: z.array(descBlock).max(60).optional(),
      priceUsdCents: z.number().int().min(0).max(100000000).optional(),
      compareAtUsdCents: z.number().int().min(0).max(100000000).optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliateImports)
        .where(
          and(
            eq(schema.affiliateImports.affiliateCode, code),
            eq(schema.affiliateImports.slug, args.slug.trim()),
          ),
        )
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Produto importado não encontrado.");
      // A busca por (código do afiliado, slug) já garante que a linha é
      // deste afiliado — nenhum outro afiliado nem o dono é tocado.
      await db
        .update(schema.affiliateImports)
        .set({
          priceCents: args.priceCents ?? 0,
          title: args.title.trim() || row.title,
          description: args.description,
          photos: JSON.stringify(args.photos.filter((u) => u.trim())),
          descriptionImage: args.descriptionImage.trim(),
          beforeAfter: args.beforeAfter
            ? JSON.stringify(args.beforeAfter)
            : "",
          ...(args.compareAtCents !== undefined
            ? { compareAtCents: args.compareAtCents }
            : {}),
          ...(args.subtitle !== undefined ? { subtitle: args.subtitle } : {}),
          ...(args.category !== undefined ? { category: args.category } : {}),
          ...(args.videoUrl !== undefined ? { videoUrl: args.videoUrl } : {}),
          ...(args.specs !== undefined
            ? { specs: JSON.stringify(args.specs.slice(0, 50)) }
            : {}),
          ...(args.variations !== undefined
            ? { variations: JSON.stringify(args.variations.slice(0, 10)) }
            : {}),
          ...(args.descriptionBlocks !== undefined
            ? {
                descriptionBlocks: JSON.stringify(
                  args.descriptionBlocks.slice(0, 60),
                ),
              }
            : {}),
          ...(args.importedReviews !== undefined
            ? {
                importedReviews: JSON.stringify(
                  args.importedReviews.slice(0, 50),
                ),
              }
            : {}),
          ...(args.badges !== undefined
            ? { badges: JSON.stringify(args.badges.slice(0, 10)) }
            : {}),
          ...(args.quantityTiers !== undefined
            ? { quantityTiers: JSON.stringify(args.quantityTiers.slice(0, 10)) }
            : {}),
          ...(args.freeShipping !== undefined
            ? { freeShipping: args.freeShipping ? 1 : 0 }
            : {}),
          ...(args.titleEn !== undefined ? { titleEn: args.titleEn } : {}),
          ...(args.subtitleEn !== undefined
            ? { subtitleEn: args.subtitleEn }
            : {}),
          ...(args.descriptionEn !== undefined
            ? { descriptionEn: args.descriptionEn }
            : {}),
          ...(args.specsEn !== undefined
            ? { specsEn: JSON.stringify(args.specsEn.slice(0, 50)) }
            : {}),
          ...(args.variationsEn !== undefined
            ? { variationsEn: JSON.stringify(args.variationsEn.slice(0, 10)) }
            : {}),
          ...(args.descriptionBlocksEn !== undefined
            ? {
                descriptionBlocksEn: JSON.stringify(
                  args.descriptionBlocksEn.slice(0, 60),
                ),
              }
            : {}),
          ...(args.priceUsdCents !== undefined
            ? { priceUsdCents: args.priceUsdCents }
            : {}),
          ...(args.compareAtUsdCents !== undefined
            ? { compareAtUsdCents: args.compareAtUsdCents }
            : {}),
        })
        .where(eq(schema.affiliateImports.id, row.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteAffiliateImport: defineAction({
    description:
      "O afiliado exclui um produto que ELE importou. Só a cópia dele é excluída — nada do dono nem de outro afiliado é tocado.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      slug: z.string().trim().min(1).max(80),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select({ id: schema.affiliateImports.id })
        .from(schema.affiliateImports)
        .where(
          and(
            eq(schema.affiliateImports.affiliateCode, code),
            eq(schema.affiliateImports.slug, args.slug.trim()),
          ),
        )
        .limit(1);
      if (!rows[0]) throw new Error("Produto importado não encontrado.");
      await db
        .delete(schema.affiliateImports)
        .where(eq(schema.affiliateImports.id, rows[0].id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listAffiliateSales: defineAction({
    description:
      "Vendas de um afiliado para o Admin (PIN required): código do pedido, produto, total, comissão, status do pagamento e se a comissão já foi paga — é aqui que o dono marca cada comissão como paga.",
    request: z.object({
      pin: z.string().min(1).max(40),
      code: z.string().trim().min(2).max(40),
    }),
    response: z.object({
      sales: z.array(
        z.object({
          code: z.string(),
          productTitle: z.string(),
          productSlug: z.string(),
          totalCents: z.number(),
          commissionCents: z.number(),
          status: z.string(),
          paymentStatus: z.string(),
          commissionPaid: z.boolean(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const affRows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.code.trim().toUpperCase()))
        .limit(1);
      const aff = affRows[0];
      if (!aff) throw new Error("Afiliado não encontrado.");
      const orderRows = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.affiliateCode, aff.code))
        .orderBy(desc(schema.orders.id))
        .limit(200);
      return {
        sales: orderRows.map((o) => ({
          code: o.code,
          productTitle: o.productTitle,
          productSlug: o.productSlug,
          totalCents: o.totalCents,
          commissionCents: affiliateGainOf(o, aff.commissionPercent),
          status: o.status,
          paymentStatus: o.paymentStatus,
          commissionPaid: o.commissionPaid === 1,
          createdAt: o.createdAt.toISOString(),
        })),
      };
    },
  }),

  setAffiliateCommissionPaid: defineAction({
    description:
      "Marca a comissão de um pedido de afiliado como paga (ou volta para a receber) — Admin (PIN required). O afiliado vê a mudança no painel dele na hora.",
    request: z.object({
      pin: z.string().min(1).max(40),
      orderCode: z.string().trim().min(3).max(40),
      paid: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.code, args.orderCode.trim().toUpperCase()))
        .limit(1);
      const order = rows[0];
      if (!order) throw new Error("Pedido não encontrado.");
      if (!order.affiliateCode) {
        throw new Error("Este pedido não foi feito pelo link de um afiliado.");
      }
      if (args.paid && order.paymentStatus !== "aprovado") {
        throw new Error("Pedido ainda sem pagamento aprovado: a comissão só pode ser marcada como paga depois da venda paga.");
      }
      await db
        .update(schema.orders)
        .set({ commissionPaid: args.paid ? 1 : 0 })
        .where(eq(schema.orders.id, order.id));
      return { ok: true };
    },
  }),

  saveAffiliateProduct: defineAction({
    description:
      "Saves an affiliate's own customization of one product (his price on top of the store's base price, his title and his description, plus his own photos, description image and Before/After) from the affiliate panel. Only the affiliate himself, with his code, can change his prices — never the Admin product settings and never the owner's product.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      productSlug: z.string().trim().min(1).max(80),
      customPriceCents: z.number().int().min(0).max(100000000).nullable(),
      customTitle: z.string().max(200).default(""),
      customDescription: z.string().max(20000).default(""),
      // Título/descrição dele em inglês (página para a gringa pelo
      // link dele); vazio = usa o conteúdo em inglês do produto.
      customTitleEn: z.string().max(200).default(""),
      customDescriptionEn: z.string().max(20000).default(""),
      // Mídia própria do afiliado (só a cópia dele): fotos (URLs), imagem
      // de descrição e Antes/Depois. Opcionais: sem eles, vale o do dono.
      customPhotos: z.array(mediaUrl).max(40).optional(),
      customDescriptionImage: z.string().trim().max(2000).default(""),
      customBeforeAfter: beforeAfterShape.optional(),
      // Editor visual da cópia dele (opcionais: ausente = mantém o
      // salvo; lista vazia/texto vazio = volta ao valor do dono).
      customSubtitle: z.string().trim().max(220).optional(),
      customSubtitleEn: z.string().trim().max(220).optional(),
      customCompareAtCents: z
        .number()
        .int()
        .min(0)
        .max(100000000)
        .nullable()
        .optional(),
      customPriceUsdCents: z
        .number()
        .int()
        .min(0)
        .max(100000000)
        .nullable()
        .optional(),
      customCompareAtUsdCents: z
        .number()
        .int()
        .min(0)
        .max(100000000)
        .nullable()
        .optional(),
      customVideoUrl: z.string().trim().max(2000).optional(),
      customBadges: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
      customCategory: z.string().trim().max(80).optional(),
      customSpecs: z.array(specShape).max(50).optional(),
      customSpecsEn: z.array(specShape).max(50).optional(),
      customVariations: z.array(variationShape).max(10).optional(),
      customVariationsEn: z.array(variationShape).max(10).optional(),
      customDescriptionBlocks: z.array(descBlock).max(60).optional(),
      customDescriptionBlocksEn: z.array(descBlock).max(60).optional(),
      customImportedReviews: z.array(importedReviewShape).max(200).optional(),
      customCleared: z.array(z.string().trim().max(40)).max(20).optional(),
      customQuantityTiers: z.array(quantityTier).max(10).optional(),
      customFreeShipping: z.enum(["", "0", "1"]).optional(),
      // Pausar/reativar as vendas deste produto no link dele.
      // Ausente = mantém o estado salvo.
      paused: z.boolean().optional(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const affRows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = affRows[0];
      if (!aff || aff.approved !== 1) throw new Error("Afiliado não encontrado ou ainda não aprovado.");
      if (aff.active !== 1) throw new Error("Afiliado pausado no momento.");
      const s = await loadSettings(ctx);
      const sellable = await listSellableProducts(ctx, s, false);
      if (!sellable.some((p) => p.slug === args.productSlug)) {
        throw new Error("Produto não encontrado.");
      }
      const values = {
        affiliateCode: code,
        productSlug: args.productSlug,
        customTitle: args.customTitle.trim(),
        customDescription: args.customDescription.trim(),
        customTitleEn: args.customTitleEn.trim(),
        customDescriptionEn: args.customDescriptionEn.trim(),
        customPriceCents:
          args.customPriceCents != null && args.customPriceCents > 0
            ? args.customPriceCents
            : null,
        customPhotos: JSON.stringify(
          (args.customPhotos ?? []).filter((u) => u.length > 0).slice(0, 40),
        ),
        customDescriptionImage: args.customDescriptionImage.trim(),
        customBeforeAfter: args.customBeforeAfter
          ? JSON.stringify(args.customBeforeAfter)
          : "",
        customSubtitle: args.customSubtitle ?? "",
        customSubtitleEn: args.customSubtitleEn ?? "",
        customCompareAtCents: args.customCompareAtCents ?? null,
        customPriceUsdCents: args.customPriceUsdCents ?? null,
        customCompareAtUsdCents: args.customCompareAtUsdCents ?? null,
        customVideoUrl: args.customVideoUrl ?? "",
        customBadges: JSON.stringify((args.customBadges ?? []).slice(0, 10)),
        customCategory: args.customCategory ?? "",
        customSpecs: JSON.stringify((args.customSpecs ?? []).slice(0, 50)),
        customSpecsEn: JSON.stringify((args.customSpecsEn ?? []).slice(0, 50)),
        customVariations: JSON.stringify(
          (args.customVariations ?? []).slice(0, 10),
        ),
        customVariationsEn: JSON.stringify(
          (args.customVariationsEn ?? []).slice(0, 10),
        ),
        customDescriptionBlocks: JSON.stringify(
          (args.customDescriptionBlocks ?? []).slice(0, 60),
        ),
        customDescriptionBlocksEn: JSON.stringify(
          (args.customDescriptionBlocksEn ?? []).slice(0, 60),
        ),
        customImportedReviews: JSON.stringify(
          (args.customImportedReviews ?? []).slice(0, 200),
        ),
        customQuantityTiers: JSON.stringify(
          (args.customQuantityTiers ?? []).slice(0, 10),
        ),
        customFreeShipping: (args.customFreeShipping ?? "") as "" | "0" | "1",
        customCleared: JSON.stringify([...new Set(args.customCleared ?? [])]),
        paused: args.paused ? 1 : 0,
        updatedAt: new Date(),
      };
      const existing = await db
        .select()
        .from(schema.affiliateProducts)
        .where(eq(schema.affiliateProducts.affiliateCode, code));
      const found = existing.find((r) => r.productSlug === args.productSlug);
      if (found) {
        // Cliente antigo sem os campos de mídia não apaga a mídia que o
        // afiliado já tinha: sem eles no pedido, mantém o que está salvo.
        if (args.customPhotos === undefined) {
          values.customPhotos = found.customPhotos;
          values.customDescriptionImage = found.customDescriptionImage;
          values.customBeforeAfter = found.customBeforeAfter;
        }
        // Formulário antigo (sem os campos do editor visual) não apaga
        // a página visual que o afiliado já montou na cópia dele.
        if (args.paused === undefined) {
          values.paused = found.paused ?? 0;
        }
        if (args.customSubtitle === undefined) {
          values.customSubtitle = found.customSubtitle ?? "";
          values.customSubtitleEn = found.customSubtitleEn ?? "";
          values.customCompareAtCents = found.customCompareAtCents ?? null;
          values.customPriceUsdCents = found.customPriceUsdCents ?? null;
          values.customCompareAtUsdCents =
            found.customCompareAtUsdCents ?? null;
          values.customVideoUrl = found.customVideoUrl ?? "";
          values.customBadges = found.customBadges ?? "[]";
          values.customCategory = found.customCategory ?? "";
          values.customSpecs = found.customSpecs ?? "[]";
          values.customSpecsEn = found.customSpecsEn ?? "[]";
          values.customVariations = found.customVariations ?? "[]";
          values.customVariationsEn = found.customVariationsEn ?? "[]";
          values.customDescriptionBlocks =
            found.customDescriptionBlocks ?? "[]";
          values.customDescriptionBlocksEn =
            found.customDescriptionBlocksEn ?? "[]";
          values.customImportedReviews = found.customImportedReviews ?? "[]";
          values.customQuantityTiers = found.customQuantityTiers ?? "[]";
          values.customFreeShipping = (found.customFreeShipping ?? "") as "" | "0" | "1";
          values.customCleared = found.customCleared ?? "[]";
        }
        await db
          .update(schema.affiliateProducts)
          .set(values)
          .where(eq(schema.affiliateProducts.id, found.id));
      } else {
        await db.insert(schema.affiliateProducts).values(values);
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  listAffiliates: defineAction({
    description:
      "Lists all affiliates with clicks, sales, revenue and commission totals for the Admin panel (PIN required).",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      affiliates: z.array(affiliateAdminShape),
      defaultCommissionPercent: z.number(),
      feePercent: z.number(),
      customerAccessLog: z.array(z.object({
        affiliateCode: z.string(), customerRef: z.string(), action: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const affs = await db
        .select()
        .from(schema.affiliates)
        .orderBy(desc(schema.affiliates.id));
      const orderRows = await db
        .select({
          affiliateCode: schema.orders.affiliateCode,
          totalCents: schema.orders.totalCents,
          affiliateGainCents: schema.orders.affiliateGainCents,
          paymentStatus: schema.orders.paymentStatus,
          commissionPaid: schema.orders.commissionPaid,
        })
        .from(schema.orders)
        .limit(2000);
      const commissionByCode = new Map(
        affs.map((a) => [a.code, a.commissionPercent] as const),
      );
      const stats = new Map<
        string,
        {
          count: number;
          generatedPending: number;
          generatedPendingCommission: number;
          revenue: number;
          commission: number;
          pending: number;
          paid: number;
        }
      >();
      for (const o of orderRows) {
        if (!o.affiliateCode) continue;
        const pct = commissionByCode.get(o.affiliateCode) ?? s.defaultCommissionPercent;
        const gain = affiliateGainOf(o, pct);
        const cur = stats.get(o.affiliateCode) ?? {
          count: 0,
          generatedPending: 0,
          generatedPendingCommission: 0,
          revenue: 0,
          commission: 0,
          pending: 0,
          paid: 0,
        };
        // Mesmo critério do Dashboard: só pagamento aprovado é venda,
        // receita e comissão. Gerado/aguardando é só potencial, fora
        // do a receber, até o pagamento ser aprovado de verdade.
        if (o.paymentStatus === "aprovado") {
          cur.count += 1;
          cur.revenue += o.totalCents;
          cur.commission += gain;
          if (o.commissionPaid === 1) cur.paid += gain;
          else cur.pending += gain;
        } else if (o.paymentStatus === "aguardando") {
          cur.generatedPending += 1;
          cur.generatedPendingCommission += gain;
        }
        stats.set(o.affiliateCode, cur);
      }
      const toAdmin = (a: AffiliateRow): z.infer<typeof affiliateAdminShape> => {
        const st = stats.get(a.code) ?? {
          count: 0,
          generatedPending: 0,
          generatedPendingCommission: 0,
          revenue: 0,
          commission: 0,
          pending: 0,
          paid: 0,
        };
        return {
          id: a.id,
          code: a.code,
          name: a.name,
          email: a.email,
          whatsapp: a.whatsapp,
          trafficSources: (() => {
            try {
              const parsed = JSON.parse(a.trafficSources || "[]");
              return Array.isArray(parsed)
                ? parsed.filter((x): x is string => typeof x === "string")
                : [];
            } catch {
              return [];
            }
          })(),
          trafficProfile: a.trafficProfile,
          trafficOther: a.trafficOther,
          commissionPercent: a.commissionPercent,
          clicks: a.clicks,
          active: a.active === 1,
          pending: a.approved !== 1,
          hasPrivateAccess: Boolean(a.accessPasswordHash),
          customerAccess: a.customerAccess === 1,
          salesCount: st.count,
          generatedPendingCount: st.generatedPending,
          generatedPendingCommissionCents: st.generatedPendingCommission,
          revenueCents: st.revenue,
          commissionCents: st.commission,
          commissionPendingCents: st.pending,
          commissionPaidCents: st.paid,
          createdAt: a.createdAt.toISOString(),
        };
      };
      const logRows = await db.select().from(schema.affiliateCustomerAccessLog)
        .orderBy(desc(schema.affiliateCustomerAccessLog.id)).limit(50);
      return {
        affiliates: affs.map(toAdmin),
        defaultCommissionPercent: s.defaultCommissionPercent,
        feePercent: s.feePercent,
        customerAccessLog: logRows.map((l) => ({
          affiliateCode: l.affiliateCode, customerRef: l.customerRef,
          action: l.action, createdAt: l.createdAt.toISOString(),
        })),
      };
    },
  }),

  registerAffiliate: defineAction({
    description:
      "Cadastro público de afiliado (#/afiliado/cadastro, sem PIN): cria o afiliado como PENDENTE (active = 0, approved = 0) com a comissão padrão da loja. Antes de concluir, a pessoa responde de onde vem o tráfego dela (Instagram, TikTok, YouTube, WhatsApp, Facebook, tráfego pago e outras formas) e informa o @ ou link principal; as respostas ficam salvas junto do afiliado e só o Admin vê. O código de vendas só é gerado internamente e só vale depois que o Flavio aprovar no Admin — a resposta não expõe o código. E-mail ou WhatsApp já cadastrado é rejeitado.",
    request: z.object({
      name: z.string().trim().min(2).max(100),
      whatsapp: z.string().trim().min(10).max(20),
      email: z.string().trim().max(160).email(),
      password: z.string().min(8).max(200),
      // De onde vem o tráfego: pelo menos uma forma marcada.
      trafficSources: z
        .array(
          z.enum([
            "instagram",
            "tiktok",
            "youtube",
            "whatsapp",
            "facebook",
            "kwai",
            "pinterest",
            "telegram",
            "blog_site",
            "google",
            "paid_traffic",
            "groups",
            "referral",
            "other",
          ]),
        )
        .min(1)
        .max(14),
      // @ ou link principal onde a pessoa divulga.
      trafficProfile: z.string().trim().min(2).max(200),
      // Texto livre, obrigatório quando marca "other".
      trafficOther: z.string().trim().max(200).optional().default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const email = args.email.trim().toLowerCase();
      // Mesma validação do checkout: 10 ou 11 dígitos com DDD.
      const digits = args.whatsapp.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 11) {
        throw new Error(
          "Informe um WhatsApp válido com DDD (10 ou 11 dígitos).",
        );
      }
      if (
        args.trafficSources.includes("other") &&
        !args.trafficOther.trim()
      ) {
        throw new Error(
          "Você marcou outra forma de tráfego: conte qual é no campo abaixo.",
        );
      }
      const existing = await db.select().from(schema.affiliates);
      if (
        existing.some(
          (a) => a.email.trim().toLowerCase() === email && email !== "",
        )
      ) {
        throw new Error("Já existe um cadastro com este e-mail.");
      }
      if (
        existing.some((a) => a.whatsapp.replace(/\D/g, "") === digits)
      ) {
        throw new Error("Já existe um cadastro com este WhatsApp.");
      }
      let code = makeAffiliateCode(args.name);
      for (let attempt = 0; attempt < 5; attempt++) {
        const clash = await db
          .select({ id: schema.affiliates.id })
          .from(schema.affiliates)
          .where(eq(schema.affiliates.code, code))
          .limit(1);
        if (!clash[0]) break;
        code = makeAffiliateCode(args.name);
      }
      await db.insert(schema.affiliates).values({
        code,
        name: args.name.trim(),
        email,
        whatsapp: digits,
        trafficSources: JSON.stringify([...new Set(args.trafficSources)]),
        trafficProfile: args.trafficProfile.trim(),
        trafficOther: args.trafficOther.trim(),
        commissionPercent: s.defaultCommissionPercent,
        clicks: 0,
        active: 0,
        accessPasswordHash: hashAffiliatePassword(args.password),
        approved: 0,
      });
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  getAffiliateCustomers: defineAction({
    description:
      "Clientes do afiliado aprovado (pedidos e leads creditados ao link dele) para remarketing/venda assistida. WhatsApp completo só com consentimento do cliente e recurso ligado pelo dono; sem consentimento vai mascarado. Nunca CPF, endereço completo ou e-mail completo. Acesso registrado.",
    request: z.object({ code: z.string().trim().min(2).max(40), sessionToken: z.string().trim().max(200).default("") }),
    response: z.object({
      enabled: z.boolean(),
      messagePending: z.string(),
      messageLead: z.string(),
      customers: z.array(z.object({
        kind: z.enum(["pedido", "lead"]),
        ref: z.string(),
        name: z.string(),
        productTitle: z.string(),
        productSlug: z.string(),
        totalCents: z.number(),
        status: z.string(),
        paymentStatus: z.string(),
        city: z.string(),
        uf: z.string(),
        neighborhood: z.string(),
        consent: z.boolean(),
        whatsapp: z.string(),
        whatsappMasked: z.string(),
        createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.code.trim().toUpperCase())).limit(1);
      const aff = rows[0];
      const enabled = Boolean(aff && aff.approved === 1 && aff.active === 1 && aff.customerAccess === 1 && s.affiliateCustomerAccessEnabled);
      if (!aff || aff.approved !== 1) {
        return { enabled: false, messagePending: "", messageLead: "", customers: [] };
      }
      const maskPhone = (v: string) => {
        const d = v.replace(/\D/g, "");
        return d.length >= 4 ? `(••) •••••-${d.slice(-4)}` : "•••";
      };
      const orderRows = await db.select().from(schema.orders)
        .where(eq(schema.orders.affiliateCode, aff.code))
        .orderBy(desc(schema.orders.id)).limit(200);
      const leadRows = await db.select().from(schema.couponLeads)
        .where(eq(schema.couponLeads.affiliateCode, aff.code))
        .orderBy(desc(schema.couponLeads.id)).limit(200);
      const customers = [
        ...orderRows.map((o) => ({
          kind: "pedido" as const, ref: o.code, name: o.customerName,
          productTitle: o.productTitle, productSlug: o.productSlug,
          totalCents: 0, status: o.status, paymentStatus: o.paymentStatus,
          city: o.city, uf: o.uf, neighborhood: o.neighborhood,
          consent: o.contactConsent === 1,
          whatsapp: enabled && o.contactConsent === 1 ? o.phone.replace(/\D/g, "") : "",
          whatsappMasked: maskPhone(o.phone),
          createdAt: o.createdAt.toISOString(),
        })),
        ...leadRows.map((l) => ({
          kind: "lead" as const, ref: `lead-${l.id}`, name: l.name,
          productTitle: "Cadastro com cupom", productSlug: "escova",
          totalCents: 0, status: "lead", paymentStatus: "",
          city: "", uf: "", neighborhood: "",
          consent: l.contactConsent === 1,
          whatsapp: enabled && l.contactConsent === 1 ? l.whatsapp.replace(/\D/g, "") : "",
          whatsappMasked: maskPhone(l.whatsapp),
          createdAt: l.createdAt.toISOString(),
        })),
      ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (enabled && customers.some((c) => c.whatsapp)) {
        await db.insert(schema.affiliateCustomerAccessLog).values({
          affiliateCode: aff.code, customerRef: "lista", action: "view_customers",
        });
      }
      return {
        enabled,
        messagePending: s.affiliateCustomerMsgPending,
        messageLead: s.affiliateCustomerMsgLead,
        customers,
      };
    },
  }),

  createAssistedCheckoutLink: defineAction({
    description:
      "Gera link seguro de checkout assistido (72h, sem dado pessoal na URL) para cliente do afiliado concluir e pagar ele mesmo. Só pedido/lead do próprio afiliado e com consentimento.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      kind: z.enum(["pedido", "lead"]),
      ref: z.string().trim().min(1).max(60),
    }),
    response: z.object({ path: z.string(), expiresAt: z.string() }),
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.affiliates)
        .where(eq(schema.affiliates.code, args.code.trim().toUpperCase())).limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1 || aff.active !== 1 || aff.customerAccess !== 1 || !s.affiliateCustomerAccessEnabled) {
        throw new Error("Recurso de clientes desligado para este afiliado.");
      }
      let orderCode = "";
      let productSlug = "escova";
      let quantity = 1;
      let couponCode = "";
      if (args.kind === "pedido") {
        const found = await db.select().from(schema.orders)
          .where(eq(schema.orders.code, args.ref)).limit(1);
        const o = found[0];
        if (!o || o.affiliateCode !== aff.code) throw new Error("Pedido não encontrado para este afiliado.");
        if (o.contactConsent !== 1) throw new Error("Cliente não consentiu contato comercial.");
        orderCode = o.code; productSlug = o.productSlug; quantity = o.quantity; couponCode = o.couponCode;
      } else {
        const id = Number(args.ref.replace("lead-", ""));
        const found = await db.select().from(schema.couponLeads)
          .where(eq(schema.couponLeads.id, id)).limit(1);
        const l = found[0];
        if (!l || l.affiliateCode !== aff.code) throw new Error("Lead não encontrado para este afiliado.");
        if (l.contactConsent !== 1) throw new Error("Cliente não consentiu contato comercial.");
        couponCode = SIGNUP_COUPON_CODE;
      }
      const token = Array.from({ length: 32 }, () =>
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)],
      ).join("");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
      await db.insert(schema.assistedCheckoutLinks).values({
        tokenHash, affiliateCode: aff.code, orderCode, productSlug, quantity, couponCode, expiresAt,
      });
      await db.insert(schema.affiliateCustomerAccessLog).values({
        affiliateCode: aff.code, customerRef: args.ref, action: "assisted_link",
      });
      return { path: `#/assistido/${token}`, expiresAt: expiresAt.toISOString() };
    },
  }),

  resolveAssistedCheckoutLink: defineAction({
    description:
      "Resolve link de checkout assistido válido (sem dado pessoal): produto, quantidade, cupom e afiliado para o cliente concluir no checkout oficial.",
    request: z.object({ token: z.string().trim().min(10).max(80) }),
    response: z.object({
      ok: z.boolean(),
      orderCode: z.string(),
      productSlug: z.string(),
      quantity: z.number(),
      couponCode: z.string(),
      affiliateCode: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const tokenHash = createHash("sha256").update(args.token).digest("hex");
      const rows = await db.select().from(schema.assistedCheckoutLinks)
        .where(eq(schema.assistedCheckoutLinks.tokenHash, tokenHash)).limit(1);
      const link = rows[0];
      if (!link || link.expiresAt.getTime() < Date.now()) {
        return { ok: false, orderCode: "", productSlug: "escova", quantity: 1, couponCode: "", affiliateCode: "" };
      }
      return {
        ok: true, orderCode: link.orderCode, productSlug: link.productSlug,
        quantity: link.quantity, couponCode: link.couponCode, affiliateCode: link.affiliateCode,
      };
    },
  }),

  setAffiliateCustomerAccess: defineAction({
    description:
      "Liga/desliga clientes do afiliado por afiliado (PIN required). Desligado, ele não vê WhatsApp nem gera link assistido.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
      enabled: z.boolean(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      await db.update(schema.affiliates)
        .set({ customerAccess: args.enabled ? 1 : 0 })
        .where(eq(schema.affiliates.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  registerCouponLead: defineAction({
    description:
      "Pré-cadastro do popup de boas-vindas ('Cadastre-se e ganhe cupom', sem PIN): salva o lead (nome, WhatsApp e e-mail) na tabela coupon_leads e devolve o cupom de cadastro VF15 (porcentagem do Admin, 15% padrão), válido na primeira compra. E-mail já cadastrado atualiza o cadastro em vez de duplicar.",
    request: z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().max(160).email(),
      whatsapp: z.string().trim().max(30).default(""),
      affiliateCode: z.string().trim().max(40).default(""),
      contactConsent: z.boolean().default(false),
      locale: z.enum(["pt", "en", "es"]).default("pt"),
      market: z.enum(["br", "intl"]).default("br"),
      currency: z.enum(["BRL", "USD", "EUR"]).default("BRL"),
      // Origem da sessão (UTM/campanha) capturada na visita, para o
      // Dashboard mostrar de onde saiu o cadastro antes do checkout.
      attribution: z.object({
        utmSource: z.string().max(200).default(""),
        utmMedium: z.string().max(200).default(""),
        utmCampaign: z.string().max(200).default(""),
        utmContent: z.string().max(200).default(""),
        utmTerm: z.string().max(200).default(""),
        referrer: z.string().max(500).default(""),
        landingPage: z.string().max(300).default(""),
        clickId: z.string().max(200).default(""),
      }).default({ utmSource: "", utmMedium: "", utmCampaign: "", utmContent: "", utmTerm: "", referrer: "", landingPage: "", clickId: "" }),
    }),
    response: z.object({
      ok: z.literal(true),
      couponCode: z.string(),
      percent: z.number(),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      if (!s.showWelcomePopup) {
        throw new Error("O cadastro com cupom está desativado no momento.");
      }
      if (args.name.trim().split(/\s+/).filter(Boolean).length < 2) {
        throw new Error("Informe seu nome completo.");
      }
      const db = ctx.db<typeof schema>();
      const email = args.email.trim().toLowerCase();
      let digits = args.whatsapp.replace(/\D/g, "");
      if (args.market === "br" && digits.startsWith("55") && digits.length > 11) digits = digits.slice(2);
      // Fora do Brasil o pré-cadastro pede só nome e e-mail, sem
      // WhatsApp; no Brasil o WhatsApp continua obrigatório.
      if (args.market === "br" && (digits.length < 10 || digits.length > 11)) {
        throw new Error(
          "Informe um WhatsApp válido com DDD (10 ou 11 dígitos).",
        );
      }
      if (args.market === "intl" && digits && (digits.length < 7 || digits.length > 15)) digits = "";
      // Lead só é creditado a afiliado aprovado; código inválido vira
      // lead da loja, sem expor contato a ninguém.
      let leadAffiliate = "";
      if (args.affiliateCode.trim()) {
        const affRows = await db.select().from(schema.affiliates)
          .where(eq(schema.affiliates.code, args.affiliateCode.trim().toUpperCase())).limit(1);
        if (affRows[0] && affRows[0].approved === 1 && affRows[0].active === 1) leadAffiliate = affRows[0].code;
      }
      const existing = await db.select().from(schema.couponLeads);
      const found = existing.find(
        (l) => l.email.trim().toLowerCase() === email,
      );
      const attr = args.attribution;
      const origin = {
        couponCode: SIGNUP_COUPON_CODE,
        utmSource: attr.utmSource.trim(), utmMedium: attr.utmMedium.trim(),
        utmCampaign: attr.utmCampaign.trim(), utmContent: attr.utmContent.trim(),
        utmTerm: attr.utmTerm.trim(), referrer: attr.referrer.trim(),
        landingPage: attr.landingPage.trim(), clickId: attr.clickId.trim(),
      };
      if (found) {
        await db
          .update(schema.couponLeads)
          .set({ name: args.name.trim(), whatsapp: digits || found.whatsapp, affiliateCode: leadAffiliate || found.affiliateCode, contactConsent: args.contactConsent ? 1 : found.contactConsent, locale: args.locale, market: args.market, currency: args.currency, ...origin, updatedAt: new Date() })
          .where(eq(schema.couponLeads.id, found.id));
      } else {
        await db.insert(schema.couponLeads).values({
          name: args.name.trim(),
          email,
          whatsapp: digits,
          affiliateCode: leadAffiliate,
          contactConsent: args.contactConsent ? 1 : 0,
          locale: args.locale, market: args.market, currency: args.currency,
          ...origin,
        });
      }
      ctx.invalidateQueries();
      return {
        ok: true as const,
        couponCode: SIGNUP_COUPON_CODE,
        percent: s.signupCouponPercent,
      };
    },
  }),


  submitSupportMessage: defineAction({
    description:
      "Mensagem do chat de suporte internacional (sem PIN): cliente fora do Brasil deixa nome, e-mail, código do pedido opcional e mensagem quando o robozinho da loja não resolve. Fica registrada em support_messages para o dono responder depois por e-mail no Admin. Não é atendimento humano ao vivo.",
    request: z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().max(160).email(),
      orderCode: z.string().trim().max(40).default(""),
      message: z.string().trim().min(5).max(2000),
      locale: z.enum(["pt", "en", "es"]).default("en"),
      market: z.enum(["br", "intl"]).default("intl"),
      currency: z.enum(["BRL", "USD", "EUR"]).default("USD"),
      pageUrl: z.string().trim().max(500).default(""),
    }),
    response: z.object({ ok: z.literal(true), id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const email = args.email.trim().toLowerCase();
      // Antispam simples: no máximo 5 mensagens do mesmo e-mail por hora.
      const recent = await db.select().from(schema.supportMessages)
        .where(eq(schema.supportMessages.email, email));
      const hourAgo = Date.now() - 60 * 60 * 1000;
      if (recent.filter((m) => new Date(m.createdAt).getTime() > hourAgo).length >= 5) {
        throw new Error("Too many messages. Please try again later.");
      }
      const inserted = await db.insert(schema.supportMessages).values({
        name: args.name.trim(),
        email,
        orderCode: args.orderCode.trim().toUpperCase(),
        message: args.message.trim(),
        locale: args.locale,
        market: args.market,
        currency: args.currency,
        pageUrl: args.pageUrl.trim(),
      }).returning({ id: schema.supportMessages.id });
      ctx.invalidateQueries();
      return { ok: true as const, id: inserted[0]?.id ?? 0 };
    },
  }),

  listSupportMessages: defineAction({
    description:
      "Mensagens do chat de suporte internacional para o dono responder por e-mail (PIN required): mais recentes primeiro, com nome, e-mail, código do pedido, idioma e texto.",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({
      messages: z.array(z.object({
        id: z.number(),
        name: z.string(),
        email: z.string(),
        orderCode: z.string(),
        message: z.string(),
        locale: z.string(),
        currency: z.string(),
        status: z.string(),
        createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.supportMessages)
        .orderBy(desc(schema.supportMessages.id)).limit(100);
      return {
        messages: rows.map((m) => ({
          id: m.id,
          name: m.name,
          email: m.email,
          orderCode: m.orderCode,
          message: m.message,
          locale: m.locale,
          currency: m.currency,
          status: m.status,
          createdAt: new Date(m.createdAt).toISOString(),
        })),
      };
    },
  }),

  setAffiliateCommission: defineAction({
    description:
      "Troca a comissão geral dos afiliados (PIN required): salva a porcentagem como padrão da loja e, com applyToAll, aplica a mesma porcentagem a todos os afiliados já cadastrados, para o cálculo das próximas vendas e o painel de cada afiliado mostrarem o valor novo. Comissão própria definida num produto continua vencendo a geral naquele produto.",
    request: z.object({
      pin: z.string().min(1).max(40),
      percent: z.number().int().min(0).max(90),
      feePercent: z.number().min(0).max(90).optional(),
      applyToAll: z.boolean().default(true),
    }),
    response: z.object({
      ok: z.literal(true),
      percent: z.number(),
      feePercent: z.number(),
      updatedAffiliates: z.number(),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const feePercent = args.feePercent ?? s.feePercent;
      await saveSettings(ctx, {
        ...s,
        defaultCommissionPercent: args.percent,
        feePercent,
        affiliateCommission30Migrated: true,
      });
      let updatedAffiliates = 0;
      if (args.applyToAll) {
        const db = ctx.db<typeof schema>();
        const rows = await db.select({ id: schema.affiliates.id }).from(schema.affiliates);
        updatedAffiliates = rows.length;
        if (updatedAffiliates > 0) {
          await db
            .update(schema.affiliates)
            .set({ commissionPercent: args.percent });
        }
      }
      ctx.invalidateQueries();
      return { ok: true as const, percent: args.percent, feePercent, updatedAffiliates };
    },
  }),

  upsertAffiliate: defineAction({
    description:
      "Creates or updates an affiliate (partner/influencer) with a unique sales-link code and commission percent (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(2).max(100),
      email: z.string().max(160).default(""),
      whatsapp: z.string().max(30).default(""),
      commissionPercent: z.number().int().min(0).max(90),
      active: z.boolean().default(true),
    }),
    response: z.object({ id: z.number(), code: z.string() }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const values = {
        name: args.name,
        email: args.email.trim(),
        whatsapp: args.whatsapp.trim(),
        commissionPercent: args.commissionPercent,
        active: args.active ? 1 : 0,
      };
      if (args.id) {
        const rows = await db
          .select()
          .from(schema.affiliates)
          .where(eq(schema.affiliates.id, args.id))
          .limit(1);
        const row = rows[0];
        if (!row) throw new Error("Afiliado não encontrado.");
        // Aprovar = ativar um cadastro pendente: ao marcar "ativo" o
        // afiliado passa a aprovado (approved = 1) e o painel e o link
        // passam a funcionar. Pausar de novo não desaprovava: mantém o
        // approved que já tinha.
        await db
          .update(schema.affiliates)
          .set({ ...values, approved: args.active ? 1 : row.approved })
          .where(eq(schema.affiliates.id, args.id));
        ctx.invalidateQueries();
        return { id: row.id, code: row.code };
      }
      let code = makeAffiliateCode(args.name);
      for (let attempt = 0; attempt < 5; attempt++) {
        const clash = await db
          .select({ id: schema.affiliates.id })
          .from(schema.affiliates)
          .where(eq(schema.affiliates.code, code))
          .limit(1);
        if (!clash[0]) break;
        code = makeAffiliateCode(args.name);
      }
      const inserted = await db
        .insert(schema.affiliates)
        // Afiliado criado direto pelo Flavio no Admin já nasce aprovado.
        .values({ ...values, code, clicks: 0, approved: 1 })
        .returning({ id: schema.affiliates.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível cadastrar o afiliado.");
      ctx.invalidateQueries();
      return { id: row.id, code };
    },
  }),

  deleteAffiliate: defineAction({
    description:
      "Deletes an affiliate from the Admin panel (PIN required). Past orders keep their attribution code.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.affiliates)
        .where(eq(schema.affiliates.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  trackProductClick: defineAction({
    description:
      "Counts one view of a product page (slug + title only, no visitor data) for the Admin metrics panel. Called once per session per product.",
    request: z.object({
      slug: z.string().trim().min(1).max(120),
      title: z.string().trim().max(200).default(""),
    }),
    response: z.object({ ok: z.literal(true) }),
    handler: async (ctx, args): Promise<{ ok: true }> => {
      const db = ctx.db<typeof schema>();
      const slug = args.slug.trim().toLowerCase();
      const rows = await db
        .select()
        .from(schema.productClicks)
        .where(eq(schema.productClicks.slug, slug))
        .limit(1);
      if (rows[0]) {
        await db
          .update(schema.productClicks)
          .set({
            clicks: rows[0].clicks + 1,
            title: args.title.trim() || rows[0].title,
            lastClickAt: new Date(),
          })
          .where(eq(schema.productClicks.slug, slug));
      } else {
        await db.insert(schema.productClicks).values({
          slug,
          title: args.title.trim(),
          clicks: 1,
        });
      }
      return { ok: true as const };
    },
  }),

  updateWhatsAppTemplates: defineAction({
    description:
      "Saves the WhatsApp ready-message templates and the support-button welcome message from Admin > WhatsApp / Atendimento (PIN required). Merges into the stored settings without touching anything else.",
    request: z.object({
      pin: z.string().min(1).max(40),
      templates: z.array(whatsappTemplate).min(1).max(30),
      welcomeMessage: z.string().trim().min(1).max(500),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      await saveSettings(ctx, {
        ...s,
        whatsappTemplates: args.templates,
        whatsappWelcomeMessage: args.welcomeMessage.trim(),
      });
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  trackVisit: defineAction({
    description:
      "Counts one store session for the Admin dashboard (origin + landing page only, no personal data). Called once per browser session.",
    request: z.object({
      utmSource: z.string().max(200).default(""),
      utmMedium: z.string().max(200).default(""),
      utmCampaign: z.string().max(200).default(""),
      referrer: z.string().max(500).default(""),
      landingPage: z.string().max(300).default(""),
    }),
    response: z.object({ ok: z.literal(true) }),
    handler: async (ctx, args): Promise<{ ok: true }> => {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.storeVisits).values({
        utmSource: args.utmSource.trim(),
        utmMedium: args.utmMedium.trim(),
        utmCampaign: args.utmCampaign.trim(),
        referrer: args.referrer.trim(),
        landingPage: args.landingPage.trim(),
      });
      return { ok: true as const };
    },
  }),

  trackFunnelMetric: defineAction({
    description: "Counts one funnel/Pixel event in the store database for Admin metrics (event + product + value only, no personal data).",
    request: z.object({
      event: z.enum(["PageView","ViewContent","AddToCart","InitiateCheckout","Purchase","Lead"]),
      contentId: z.string().max(200).default(""),
      contentName: z.string().max(200).default(""),
      valueCents: z.number().int().min(0).max(100000000).default(0),
      currency: z.string().max(10).default("BRL"),
      isAdmin: z.boolean().default(false),
      utmSource: z.string().max(200).default(""),
      utmMedium: z.string().max(200).default(""),
      utmCampaign: z.string().max(200).default(""),
      utmContent: z.string().max(200).default(""),
      hasClickId: z.boolean().default(false),
      referrerHost: z.string().max(200).default(""),
      landingPage: z.string().max(300).default(""),
    }),
    response: z.object({ ok: z.literal(true) }),
    handler: async (ctx, args): Promise<{ ok: true }> => {
      const db = ctx.db<typeof schema>();
      // Purchase do navegador não é prova: só conta se o pedido
      // (contentId = código) existir e estiver pago no banco, e o
      // registro sai dos dados do pedido no servidor, idempotente.
      // Quem pagou e não voltou para a loja já foi contado na
      // aprovação; esta chamada vira só uma segunda tentativa.
      if (args.event === "Purchase") {
        const rows = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.code, args.contentId.trim().toUpperCase()))
          .limit(1);
        const order = rows[0];
        if (order && order.paymentStatus === "aprovado") {
          const s = await loadSettings(ctx);
          await recordPurchaseFunnelEvent(ctx, order, s);
        }
        return { ok: true as const };
      }
      const hasUtm = !!(args.utmSource.trim() || args.utmMedium.trim() || args.utmCampaign.trim() || args.utmContent.trim());
      const sourceType = args.isAdmin ? "admin" : (args.hasClickId || hasUtm) ? "anuncio" : "organico";
      await db.insert(schema.funnelEvents).values({
        event: args.event,
        contentId: args.contentId.trim(),
        contentName: args.contentName.trim(),
        valueCents: args.valueCents,
        currency: args.currency.trim() || "BRL",
        sourceType,
        utmSource: args.utmSource.trim(),
        utmMedium: args.utmMedium.trim(),
        utmCampaign: args.utmCampaign.trim(),
        utmContent: args.utmContent.trim(),
        hasClickId: args.hasClickId ? 1 : 0,
        referrerHost: args.referrerHost.trim(),
        landingPage: args.landingPage.trim(),
      });
      return { ok: true as const };
    },
  }),

  getDashboard: defineAction({
    description:
      "Admin earnings dashboard: revenue, orders, items, average ticket and affiliate commissions for a date range (from/to as YYYY-MM-DD in America/Sao_Paulo; empty = all time), with a per-day breakdown and the orders in range (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      from: z.string().max(10).default(""),
      to: z.string().max(10).default(""),
    }),
    response: z.object({
      totals: z.object({
        revenueCents: z.number(),
        ordersCount: z.number(),
        itemsSold: z.number(),
        avgTicketCents: z.number(),
        commissionsCents: z.number(),
        feesCents: z.number(),
        ownerProfitCents: z.number(),
      }),
      days: z.array(
        z.object({
          date: z.string(),
          revenueCents: z.number(),
          ordersCount: z.number(),
        }),
      ),
      affiliates: z.array(
        z.object({
          code: z.string(),
          name: z.string(),
          salesCount: z.number(),
          generatedCount: z.number(),
          pendingCount: z.number(),
          revenueCents: z.number(),
          commissionCents: z.number(),
          feeCents: z.number(),
          ownerProfitCents: z.number(),
        }),
      ),
      orders: z.array(orderShape),
      // Painel de controle completo (2026-12-15): só número real do
      // banco. Receita confirmada = pagamento aprovado; o restante
      // separa pendente, status, pagamento, cupom, produto, categoria,
      // afiliado, leads, cliques e avisos de configuração (sem segredo).
      metrics: z.object({
        confirmedRevenueCents: z.number(),
        confirmedOrders: z.number(),
        confirmedItems: z.number(),
        confirmedTicketCents: z.number(),
        pendingOrders: z.number(),
        pendingRevenueCents: z.number(),
        statusCounts: z.array(z.object({ status: z.string(), count: z.number(), valueCents: z.number() })),
        paymentMethods: z.array(z.object({ method: z.string(), count: z.number(), revenueCents: z.number() })),
        coupons: z.array(z.object({ code: z.string(), count: z.number(), discountCents: z.number() })),
        couponDiscountCents: z.number(),
        leadsPeriod: z.number(),
        leadsTotal: z.number(),
        signupSessions: z.array(z.object({
          id: z.number(), name: z.string(), email: z.string(), whatsapp: z.string(),
          contactConsent: z.boolean(), couponCode: z.string(), affiliateCode: z.string(),
          market: z.string(), locale: z.string(), currency: z.string(),
          sourceLabel: z.string(), sourceDetail: z.string(), landingPage: z.string(),
          createdAt: z.string(), updatedAt: z.string(), hasOrder: z.boolean(), hasPaidOrder: z.boolean(),
        })),
        pushDevices: z.number(),
        topProducts: z.array(z.object({ slug: z.string(), title: z.string(), quantity: z.number(), ordersCount: z.number(), revenueCents: z.number() })),
        topClicked: z.array(z.object({ slug: z.string(), title: z.string(), clicks: z.number() })),
        categories: z.array(z.object({ slug: z.string(), name: z.string(), quantity: z.number(), revenueCents: z.number() })),
        affiliateClicks: z.number(),
        commissionPendingCents: z.number(),
        commissionPaidCents: z.number(),
        affiliatesTotal: z.number(),
        affiliatesPending: z.number(),
        productsPublished: z.number(),
        sessions: z.number(),
        conversionPercent: z.number(),
        ordersTotal: z.number(),
        summary: z.array(z.object({ label: z.string(), revenueCents: z.number(), ordersCount: z.number(), confirmedCount: z.number() })),
        sources: z.array(z.object({ label: z.string(), detail: z.string(), ordersCount: z.number(), confirmedCount: z.number(), revenueCents: z.number() })),
        cities: z.array(z.object({ label: z.string(), ordersCount: z.number(), confirmedCount: z.number(), revenueCents: z.number() })),
        visitSources: z.array(z.object({ label: z.string(), sessions: z.number() })),
        funnel: z.array(z.object({ event: z.string(), label: z.string(), count: z.number(), valueCents: z.number() })),
        funnelProducts: z.array(z.object({ contentId: z.string(), contentName: z.string(), viewContent: z.number(), addToCart: z.number(), initiateCheckout: z.number(), purchase: z.number() })),
        funnelSources: z.array(z.object({
          sourceType: z.string(), label: z.string(), detail: z.string(),
          funnel: z.array(z.object({ event: z.string(), label: z.string(), count: z.number(), valueCents: z.number() })),
          funnelProducts: z.array(z.object({ contentId: z.string(), contentName: z.string(), viewContent: z.number(), addToCart: z.number(), initiateCheckout: z.number(), purchase: z.number() })),
          campaigns: z.array(z.object({ label: z.string(), count: z.number() })),
        })),
        config: z.object({
          mpConfigured: z.boolean(),
          mpTokenKind: z.enum(["none", "test", "access", "public_key", "unknown"]),
          paypalConfigured: z.boolean(),
          emailEnabled: z.boolean(),
          welcomePopupEnabled: z.boolean(),
        }),
      }),
    }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      await runAppmaxReconciliation(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.orders)
        .orderBy(desc(schema.orders.id))
        .limit(2000);
      const from = args.from.trim();
      const to = args.to.trim();
      const inRange = rows.filter((o) => {
        const day = dayKeySP(o.createdAt);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      });
      const affs = await db.select().from(schema.affiliates);
      const affByCode = new Map(affs.map((a) => [a.code, a]));
      const commissionOf = (o: OrderRow): number => {
        if (!o.affiliateCode) return 0;
        // New orders carry the affiliate's real gain (markup + commission
        // − fee) snapshot; older orders fall back to the commission %.
        if (o.affiliateGainCents > 0) return o.affiliateGainCents;
        const pct =
          affByCode.get(o.affiliateCode)?.commissionPercent ??
          s.defaultCommissionPercent;
        return Math.round((o.totalCents * pct) / 100);
      };
      const feeOf = (o: OrderRow): number =>
        o.feeCents > 0
          ? o.feeCents
          : Math.round((o.totalCents * s.feePercent) / 100);
      const ownerProfitOf = (o: OrderRow): number => {
        if (!o.affiliateCode) return 0;
        if (o.ownerProfitCents > 0) return o.ownerProfitCents;
        return o.totalCents - feeOf(o) - commissionOf(o);
      };
      const revenue = inRange
        .filter((o) => o.paymentStatus === "aprovado")
        .reduce((a, o) => a + o.totalCents, 0);
      const daysMap = new Map<string, { revenueCents: number; ordersCount: number }>();
      for (const o of inRange.filter((x) => x.paymentStatus === "aprovado")) {
        const day = dayKeySP(o.createdAt);
        const cur = daysMap.get(day) ?? { revenueCents: 0, ordersCount: 0 };
        cur.revenueCents += o.totalCents;
        cur.ordersCount += 1;
        daysMap.set(day, cur);
      }
      const affMap = new Map<
        string,
        { code: string; name: string; salesCount: number; generatedCount: number; pendingCount: number; revenueCents: number; commissionCents: number; feeCents: number; ownerProfitCents: number }
      >();
      for (const o of inRange) {
        if (!o.affiliateCode) continue;
        const cur = affMap.get(o.affiliateCode) ?? {
          code: o.affiliateCode,
          name: affByCode.get(o.affiliateCode)?.name ?? o.affiliateCode,
          salesCount: 0,
          generatedCount: 0,
          pendingCount: 0,
          revenueCents: 0,
          commissionCents: 0,
          feeCents: 0,
          ownerProfitCents: 0,
        };
        // Pedido gerado não é venda: só pagamento aprovado conta
        // venda, receita e comissão. Gerado/aguardando aparece
        // separado, para não inflar o afiliado.
        cur.generatedCount += 1;
        if (o.paymentStatus === "aprovado") {
          cur.salesCount += 1;
          cur.revenueCents += o.totalCents;
          cur.commissionCents += commissionOf(o);
          cur.feeCents += feeOf(o);
          cur.ownerProfitCents += ownerProfitOf(o);
        } else if (o.paymentStatus === "aguardando") {
          cur.pendingCount += 1;
        }
        affMap.set(o.affiliateCode, cur);
      }
      const affiliateOrders = inRange.filter((o) => o.affiliateCode && o.paymentStatus === "aprovado");
      // Métricas do painel de controle: confirmado = pagamento
      // aprovado; pendente = aguardando pagamento (carrinho que não
      // pagou). Nada aqui é estimado: tudo sai dos pedidos, leads,
      // cliques e inscrições reais do banco.
      const confirmed = inRange.filter((o) => o.paymentStatus === "aprovado");
      const pending = inRange.filter((o) => o.paymentStatus === "aguardando");
      const confirmedRevenue = confirmed.reduce((a, o) => a + o.totalCents, 0);
      const statusMap = new Map<string, { count: number; valueCents: number }>();
      for (const o of inRange) {
        // Um único critério em todo o Admin, pelo PAGAMENTO primeiro:
        // aguardando = o mesmo total/valor do card do topo. Pedido
        // antigo/teste com status de atendimento (confirmado etc.)
        // mas sem pagamento aprovado NÃO é venda nem receita: fica
        // separado como "..._sem_pagamento", fora da receita.
        const key =
          o.paymentStatus === "aguardando"
            ? "aguardando_pagamento"
            : o.paymentStatus !== "aprovado"
              ? o.status === "cancelado"
                ? "cancelado"
                : `${o.status || "pendente"}_sem_pagamento`
              : o.status === "pendente" || !o.status
                ? "confirmado"
                : o.status;
        const cur = statusMap.get(key) ?? { count: 0, valueCents: 0 };
        cur.count += 1;
        cur.valueCents += o.totalCents;
        statusMap.set(key, cur);
      }
      const payMap = new Map<string, { method: string; count: number; revenueCents: number }>();
      for (const o of confirmed) {
        const cur = payMap.get(o.paymentMethod) ?? { method: o.paymentMethod, count: 0, revenueCents: 0 };
        cur.count += 1; cur.revenueCents += o.totalCents;
        payMap.set(o.paymentMethod, cur);
      }
      const couponMap = new Map<string, { code: string; count: number; discountCents: number }>();
      for (const o of inRange) {
        if (!o.couponCode) continue;
        const cur = couponMap.get(o.couponCode) ?? { code: o.couponCode, count: 0, discountCents: 0 };
        cur.count += 1; cur.discountCents += o.discountCents;
        couponMap.set(o.couponCode, cur);
      }
      const prodMap = new Map<string, { slug: string; title: string; quantity: number; ordersCount: number; revenueCents: number }>();
      for (const o of confirmed) {
        const cur = prodMap.get(o.productSlug) ?? { slug: o.productSlug, title: o.productTitle, quantity: 0, ordersCount: 0, revenueCents: 0 };
        cur.quantity += o.quantity; cur.ordersCount += 1; cur.revenueCents += o.totalCents;
        cur.title = o.productTitle;
        prodMap.set(o.productSlug, cur);
      }
      const catalogRows = await db.select().from(schema.catalogProducts);
      const catBySlug = new Map(catalogRows.map((c) => [c.slug, c.category]));
      const catName = new Map(s.storeCategories.map((c) => [c.slug, c.namePt]));
      const catMap = new Map<string, { slug: string; name: string; quantity: number; revenueCents: number }>();
      for (const o of confirmed) {
        const rawCat = o.productSlug === "escova" ? "casa-e-decoracao" : (catBySlug.get(o.productSlug) ?? "");
        const slug = categorySlugOf(rawCat, s.storeCategories, o.productTitle) || "sem-categoria";
        const cur = catMap.get(slug) ?? { slug, name: catName.get(slug) ?? "Sem categoria", quantity: 0, revenueCents: 0 };
        cur.quantity += o.quantity; cur.revenueCents += o.totalCents;
        catMap.set(slug, cur);
      }
      const leadRows = await db.select().from(schema.couponLeads);
      const leadWhen = (l: (typeof leadRows)[number]) => l.updatedAt ?? l.createdAt;
      const leadsInRange = leadRows.filter((l) => {
        const day = dayKeySP(leadWhen(l));
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      });
      const leadsPeriod = leadsInRange.length;
      const pushRows = await db.select().from(schema.pushSubscriptions);
      const clickRows = await db.select().from(schema.productClicks);
      const commissionPending = rows
        .filter((o) => o.affiliateCode && o.paymentStatus === "aprovado" && o.commissionPaid !== 1)
        .reduce((a, o) => a + commissionOf(o), 0);
      const visitRows = await db.select().from(schema.storeVisits).orderBy(desc(schema.storeVisits.id)).limit(5000);
      const visitsInRange = visitRows.filter((v) => {
        const day = dayKeySP(v.createdAt);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      });
      // Venda paga sem Purchase no funil (paga fora da página do
      // pedido, antes desta correção) ganha o evento agora, uma vez.
      await ensurePurchaseFunnelEvents(ctx, rows, s);
      const funnelRowsAll = await db.select().from(schema.funnelEvents).orderBy(desc(schema.funnelEvents.id)).limit(10000);
      const funnelRows = funnelRowsAll.filter((v) => {
        const day = dayKeySP(v.createdAt);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      });
      const funnelLabels: Record<string,string> = { PageView:"PageView — páginas vistas", ViewContent:"ViewContent — produto visto", AddToCart:"AddToCart — sacola / Comprar Agora", InitiateCheckout:"InitiateCheckout — checkout iniciado", Purchase:"Purchase — compra paga", Lead:"Lead — cadastro" };
      const buildFunnel = (rowsIn: typeof funnelRows) => Object.keys(funnelLabels).map((event) => {
        const list = rowsIn.filter((x) => x.event === event);
        return { event, label: funnelLabels[event] ?? event, count: list.length, valueCents: list.reduce((a,x)=>a+x.valueCents,0) };
      });
      const buildFunnelProducts = (rowsIn: typeof funnelRows) => {
        const map = new Map<string, {contentId:string;contentName:string;viewContent:number;addToCart:number;initiateCheckout:number;purchase:number}>();
        for (const x of rowsIn) {
          if (!x.contentId || x.event === "PageView" || x.event === "Lead") continue;
          const cur = map.get(x.contentId) ?? { contentId:x.contentId, contentName:x.contentName || x.contentId, viewContent:0, addToCart:0, initiateCheckout:0, purchase:0 };
          if (x.contentName) cur.contentName = x.contentName;
          if (x.event === "ViewContent") cur.viewContent++;
          if (x.event === "AddToCart") cur.addToCart++;
          if (x.event === "InitiateCheckout") cur.initiateCheckout++;
          if (x.event === "Purchase") cur.purchase++;
          map.set(x.contentId, cur);
        }
        return [...map.values()].sort((a,b)=>(b.initiateCheckout+b.addToCart+b.viewContent)-(a.initiateCheckout+a.addToCart+a.viewContent)).slice(0,12);
      };
      const funnelSourceDefs = [
        { sourceType: "anuncio", label: "Somente anúncio", detail: "Quem veio com UTM ou fbclid do anúncio. É este número que vale para a campanha." },
        { sourceType: "organico", label: "Orgânico / direto", detail: "Quem entrou sem UTM e sem fbclid: não veio do anúncio." },
        { sourceType: "admin", label: "Admin / teste", detail: "Você navegando ou testando neste aparelho depois de entrar no Admin. Não mistura com cliente." },
        { sourceType: "sem_origem", label: "Sem origem antiga", detail: "Eventos de antes desta separação: não dá para saber se eram anúncio, orgânico ou teste." },
      ];
      const funnelSources = funnelSourceDefs.map((def) => {
        const rowsIn = funnelRows.filter((x) => (x.sourceType || "sem_origem") === def.sourceType);
        const campMap = new Map<string, number>();
        for (const x of rowsIn) {
          const label = [x.utmSource, x.utmMedium, x.utmCampaign, x.utmContent].filter(Boolean).join(" · ") || (x.hasClickId ? "fbclid sem UTM" : x.referrerHost || "");
          if (label) campMap.set(label, (campMap.get(label) ?? 0) + 1);
        }
        return { ...def, funnel: buildFunnel(rowsIn), funnelProducts: buildFunnelProducts(rowsIn), campaigns: [...campMap.entries()].map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count).slice(0,8) };
      });
      const adFunnelRows = funnelRows.filter((x) => x.sourceType === "anuncio");
      const funnel = buildFunnel(adFunnelRows);
      const funnelProducts = buildFunnelProducts(adFunnelRows);
      const sourceLabel = (o: OrderRow): { label: string; detail: string } => {
        if (o.affiliateCode) return { label: `Afiliado ${affByCode.get(o.affiliateCode)?.name ?? o.affiliateCode}`, detail: o.affiliateCode };
        if (o.utmSource || o.utmCampaign) return { label: o.utmSource || "Campanha", detail: [o.utmMedium, o.utmCampaign, o.utmContent].filter(Boolean).join(" · ") };
        if (o.clickId) return { label: "Anúncio (clique registrado)", detail: "Sem UTM no link" };
        if (o.referrer) { try { return { label: new URL(o.referrer).hostname.replace(/^www\./, ""), detail: "Site de origem" }; } catch { return { label: "Site de origem", detail: "" }; } }
        return { label: "Sem origem registrada", detail: "Direto ou pedido antigo" };
      };
      const srcMap = new Map<string, { label: string; detail: string; ordersCount: number; confirmedCount: number; revenueCents: number }>();
      for (const o of inRange) {
        const { label, detail } = sourceLabel(o);
        const key = `${label}|${detail}`;
        const cur = srcMap.get(key) ?? { label, detail, ordersCount: 0, confirmedCount: 0, revenueCents: 0 };
        cur.ordersCount += 1;
        if (o.paymentStatus === "aprovado") { cur.confirmedCount += 1; cur.revenueCents += o.totalCents; }
        srcMap.set(key, cur);
      }
      const cityMap = new Map<string, { label: string; ordersCount: number; confirmedCount: number; revenueCents: number }>();
      for (const o of inRange) {
        const label = `${o.city || "Cidade não informada"}${o.uf ? `/${o.uf}` : ""}`;
        const cur = cityMap.get(label) ?? { label, ordersCount: 0, confirmedCount: 0, revenueCents: 0 };
        cur.ordersCount += 1;
        if (o.paymentStatus === "aprovado") { cur.confirmedCount += 1; cur.revenueCents += o.totalCents; }
        cityMap.set(label, cur);
      }
      const visitSrcMap = new Map<string, number>();
      for (const v of visitsInRange) {
        let label = "Direto / sem origem";
        if (v.utmSource || v.utmCampaign) label = [v.utmSource, v.utmCampaign].filter(Boolean).join(" · ");
        else if (v.referrer) { try { label = new URL(v.referrer).hostname.replace(/^www\./, ""); } catch { label = "Site de origem"; } }
        visitSrcMap.set(label, (visitSrcMap.get(label) ?? 0) + 1);
      }
      const todayKey = dayKeySP(new Date());
      const dayOffsetKey = (n: number) => { const d = new Date(`${todayKey}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
      const summaryFor = (label: string, fromDay: string) => {
        const list = rows.filter((o) => dayKeySP(o.createdAt) >= fromDay);
        const conf = list.filter((o) => o.paymentStatus === "aprovado");
        return { label, revenueCents: conf.reduce((a, o) => a + o.totalCents, 0), ordersCount: list.length, confirmedCount: conf.length };
      };
      const commissionPaidTotal = rows
        .filter((o) => o.affiliateCode && o.paymentStatus === "aprovado" && o.commissionPaid === 1)
        .reduce((a, o) => a + commissionOf(o), 0);
      return {
        totals: {
          revenueCents: revenue,
          ordersCount: inRange.length,
          itemsSold: inRange
            .filter((o) => o.paymentStatus === "aprovado")
            .reduce((a, o) => a + o.quantity, 0),
          avgTicketCents: confirmed.length
            ? Math.round(revenue / confirmed.length)
            : 0,
          commissionsCents: inRange
            .filter((o) => o.paymentStatus === "aprovado")
            .reduce((a, o) => a + commissionOf(o), 0),
          feesCents: affiliateOrders.reduce((a, o) => a + feeOf(o), 0),
          ownerProfitCents: affiliateOrders.reduce(
            (a, o) => a + ownerProfitOf(o),
            0,
          ),
        },
        days: [...daysMap.entries()]
          .map(([date, v]) => ({ date, ...v }))
          .sort((a, b) => (a.date < b.date ? 1 : -1)),
        affiliates: [...affMap.values()].sort(
          (a, b) => b.revenueCents - a.revenueCents,
        ),
        orders: inRange.slice(0, 300).map((r) => toOrder(r, true)),
        metrics: {
          confirmedRevenueCents: confirmedRevenue,
          confirmedOrders: confirmed.length,
          confirmedItems: confirmed.reduce((a, o) => a + o.quantity, 0),
          confirmedTicketCents: confirmed.length ? Math.round(confirmedRevenue / confirmed.length) : 0,
          pendingOrders: pending.length,
          pendingRevenueCents: pending.reduce((a, o) => a + o.totalCents, 0),
          statusCounts: [...statusMap.entries()]
            .map(([status, v]) => ({ status, count: v.count, valueCents: v.valueCents }))
            .sort((a, b) => b.count - a.count),
          paymentMethods: [...payMap.values()].sort((a, b) => b.revenueCents - a.revenueCents),
          coupons: [...couponMap.values()].sort((a, b) => b.count - a.count),
          couponDiscountCents: inRange.reduce((a, o) => a + o.discountCents, 0),
          leadsPeriod,
          leadsTotal: leadRows.length,
          signupSessions: [...leadsInRange]
            .sort((a, b) => new Date(leadWhen(b)).getTime() - new Date(leadWhen(a)).getTime())
            .slice(0, 100)
            .map((l) => {
              const mine = rows.filter((o) => o.email.trim().toLowerCase() === l.email.trim().toLowerCase());
              let sourceLabel = "Direto / sem origem registrada";
              let sourceDetail = "";
              if (l.affiliateCode) { sourceLabel = `Afiliado ${affByCode.get(l.affiliateCode)?.name ?? l.affiliateCode}`; sourceDetail = l.affiliateCode; }
              else if (l.utmSource || l.utmCampaign) { sourceLabel = l.utmSource || "Campanha"; sourceDetail = [l.utmMedium, l.utmCampaign, l.utmContent].filter(Boolean).join(" · "); }
              else if (l.clickId) { sourceLabel = "Anúncio (clique registrado)"; sourceDetail = "Sem UTM no link"; }
              else if (l.referrer) { try { sourceLabel = new URL(l.referrer).hostname.replace(/^www\./, ""); sourceDetail = "Site de origem"; } catch { sourceLabel = "Site de origem"; } }
              return {
                id: l.id, name: l.name, email: l.email, whatsapp: l.whatsapp,
                contactConsent: l.contactConsent === 1, couponCode: l.couponCode || SIGNUP_COUPON_CODE,
                affiliateCode: l.affiliateCode, market: l.market, locale: l.locale, currency: l.currency,
                sourceLabel, sourceDetail, landingPage: l.landingPage,
                createdAt: new Date(l.createdAt).toISOString(),
                updatedAt: new Date(leadWhen(l)).toISOString(),
                hasOrder: mine.length > 0,
                hasPaidOrder: mine.some((o) => o.paymentStatus === "aprovado"),
              };
            }),
          pushDevices: pushRows.length,
          topProducts: [...prodMap.values()].sort((a, b) => b.quantity - a.quantity || b.revenueCents - a.revenueCents).slice(0, 10),
          topClicked: clickRows
            .map((c) => ({ slug: c.slug, title: c.title, clicks: c.clicks }))
            .sort((a, b) => b.clicks - a.clicks)
            .slice(0, 10),
          categories: [...catMap.values()].sort((a, b) => b.revenueCents - a.revenueCents),
          affiliateClicks: affs.reduce((a, x) => a + (x.clicks ?? 0), 0),
          commissionPendingCents: commissionPending,
          commissionPaidCents: commissionPaidTotal,
          affiliatesTotal: affs.length,
          affiliatesPending: affs.filter((a) => a.approved !== 1).length,
          productsPublished: catalogRows.filter((c) => c.active === 1 && c.priceCents > 0).length + 1,
          sessions: visitsInRange.length,
          conversionPercent: visitsInRange.length ? Math.round((confirmed.length / visitsInRange.length) * 1000) / 10 : 0,
          ordersTotal: inRange.length,
          summary: [summaryFor("Hoje", todayKey), summaryFor("7 dias", dayOffsetKey(6)), summaryFor("30 dias", dayOffsetKey(29))],
          sources: [...srcMap.values()].sort((a, b) => b.ordersCount - a.ordersCount).slice(0, 12),
          cities: [...cityMap.values()].sort((a, b) => b.ordersCount - a.ordersCount).slice(0, 12),
          funnel,
          funnelProducts,
          funnelSources,
          visitSources: [...visitSrcMap.entries()].map(([label, sessions]) => ({ label, sessions })).sort((a, b) => b.sessions - a.sessions).slice(0, 12),
          config: {
            mpConfigured: s.mpAccessToken.trim().length > 0,
            mpTokenKind: classifyMpToken(s.mpAccessToken).kind,
            paypalConfigured: s.paypalClientId.trim().length > 0 && s.paypalSecret.trim().length > 0,
            emailEnabled: s.emailEnabled,
            welcomePopupEnabled: s.showWelcomePopup,
          },
        },
      };
    },
  }),


  importProduct: defineAction({
    description:
      "Imports a supplier product by link: fetches the product page (AliExpress, CJ Dropshipping, Dropi or any store link) and extracts title, photos, price, description and rating into the imported-products list (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      url: z.string().trim().url().max(2000),
      // Mercado onde o produto vai vender: "br" (Brasil, R$, Mercado
      // Pago), "intl" (fora do Brasil, US$, PayPal) ou "both" (os dois).
      // Idioma da página de vendas do produto: "auto" (idioma do
      // visitante), "en" ou "es" — para a Vitrine Internacional, é o
      // idioma em que a página sai traduzida.
      market: z.enum(["br", "intl", "both"]).default("br"),
      language: z.enum(["auto", "en", "es"]).default("auto"),
    }),
    response: z.object({ product: importedShape }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const url = args.url.trim();
      // O mesmo link nunca é importado duas vezes: devolve o produto que
      // já está na lista, sem duplicar e sem tocar em nenhum outro. MAS
      // uma importação que voltou VAZIA (sem título, sem preço e sem
      // fotos) é refeita: se devolvêssemos o produto vazio, o dono ficaria
      // preso a ele para sempre e nunca conseguiria importar de novo.
      {
        const db0 = ctx.db<typeof schema>();
        const existing = await db0
          .select()
          .from(schema.importedProducts)
          .where(eq(schema.importedProducts.sourceUrl, url))
          .limit(1);
        if (existing[0]) {
          const row = existing[0];
          const isEmptyImport =
            row.title === "Produto importado (sem título)" &&
            row.priceCents === 0 &&
            parsePhotosJson(row.photos).length === 0;
          if (!isEmptyImport) return { product: toImported(row) };
          await db0
            .delete(schema.importedProducts)
            .where(eq(schema.importedProducts.id, row.id));
        }
      }
      const fetched = await fetchSupplierProduct(s, url, args.market, args.language, {
        editorHint: "no editor da página do produto",
        canConfigureApiKeys: true,
      });
      const finalUrl = fetched.finalUrl;
      // Se o mesmo produto já foi importado pela URL final (ex.: o dono
      // colou primeiro o link curto e agora o link completo), usa o
      // registro que já existe em vez de duplicar.
      if (finalUrl !== url) {
        const db0 = ctx.db<typeof schema>();
        const existingFinal = await db0
          .select()
          .from(schema.importedProducts)
          .where(eq(schema.importedProducts.sourceUrl, finalUrl))
          .limit(1);
        if (existingFinal[0]) {
          const row = existingFinal[0];
          const isEmptyImport =
            row.title === "Produto importado (sem título)" &&
            row.priceCents === 0 &&
            parsePhotosJson(row.photos).length === 0;
          if (!isEmptyImport) return { product: toImported(row) };
          await db0
            .delete(schema.importedProducts)
            .where(eq(schema.importedProducts.id, row.id));
        }
      }
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.importedProducts)
        .values({
          supplier: fetched.supplier,
          // Guarda a URL FINAL resolvida (não o link curto): é ela que
          // aponta para a página real do produto.
          sourceUrl: finalUrl,
          title: fetched.title || "Produto importado (sem título)",
          priceCents: fetched.priceCents,
          compareAtCents: fetched.compareAtCents,
          description: fetched.description,
          photos: JSON.stringify(fetched.photos),
          rating: fetched.rating,
          reviewsCount: fetched.reviewsCount,
          status: "importado",
          note: fetched.note,
          market: args.market,
          language: args.language,
          specs: JSON.stringify(fetched.specs),
          descriptionImage: fetched.descriptionImage,
          beforeAfter: fetched.beforeAfter
            ? JSON.stringify(fetched.beforeAfter)
            : "",
          importedReviews: JSON.stringify(fetched.importedReviews),
          subtitle: fetched.subtitle,
          category: fetched.category,
          videoUrl: fetched.videoUrl,
          variations: JSON.stringify(fetched.variations),
          descriptionBlocks: JSON.stringify(fetched.descriptionBlocks),
          titleEn: fetched.english.titleEn,
          subtitleEn: fetched.english.subtitleEn,
          descriptionEn: fetched.english.descriptionEn,
          specsEn: JSON.stringify(fetched.english.specsEn),
          variationsEn: JSON.stringify(fetched.english.variationsEn),
          descriptionBlocksEn: JSON.stringify(
            fetched.english.descriptionBlocksEn,
          ),
          priceUsdCents: fetched.english.priceUsdCents,
          compareAtUsdCents: fetched.english.compareAtUsdCents,
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível salvar o produto importado.");
      ctx.invalidateQueries();
      return { product: toImported(row) };
    },
  }),

  listImported: defineAction({
    description: "Lists imported supplier products for the Admin panel (PIN required).",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ products: z.array(importedShape) }),
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.importedProducts)
        .orderBy(desc(schema.importedProducts.id))
        .limit(100);
      return { products: rows.map(toImported) };
    },
  }),

  deleteImported: defineAction({
    description: "Deletes an imported supplier product from the Admin panel (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.importedProducts)
        .where(eq(schema.importedProducts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  createImportedManual: defineAction({
    description:
      "Creates a product MANUALLY in the Admin (PIN required) when the supplier blocks automatic import by link: the same fields as the automatic import (title, photos, description, price, specs, market, language), saved directly as an editable DRAFT in the database — never invents anything, only what the owner typed. The draft is edited in the Admin and then published to the vitrine with publishImported.",
    request: z.object({
      pin: z.string().min(1).max(40),
      title: z.string().trim().min(1).max(200),
      supplier: z.string().trim().max(40).default("manual"),
      priceCents: z.number().int().min(0).max(100000000),
      compareAtCents: z.number().int().min(0).max(100000000).default(0),
      description: z.string().trim().max(20000).default(""),
      photos: z.array(z.string().trim().max(2000)).max(20).default([]),
      market: z.enum(["br", "intl", "both"]).default("br"),
      language: z.enum(["auto", "en", "es"]).default("auto"),
      specs: z.array(specShape).max(50).default([]),
      descriptionImage: z.string().trim().max(2000).default(""),
      beforeAfter: beforeAfterShape.nullable().default(null),
      importedReviews: z.array(importedReviewShape).max(50).default([]),
    }),
    response: z.object({ ok: z.literal(true), id: z.number() }),
    handler: async (ctx, args) => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      // Produto manual também nasce com página em inglês + preço em
      // dólar convertido pela taxa do Admin (editável depois).
      const { english } = await buildEnglishContent({
        title: args.title.trim(),
        subtitle: "",
        description: args.description,
        specs: args.specs,
        variations: [],
        descriptionBlocks: [],
        priceUsdCents: usdFromBrlCents(args.priceCents, s.usdRate),
        compareAtUsdCents: usdFromBrlCents(args.compareAtCents, s.usdRate),
      });
      const inserted = await db
        .insert(schema.importedProducts)
        .values({
          supplier: args.supplier || "manual",
          sourceUrl: `manual:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
          title: args.title.trim(),
          priceCents: args.priceCents,
          compareAtCents: args.compareAtCents,
          description: args.description,
          photos: JSON.stringify(args.photos.filter((u) => u.length > 0)),
          rating: "",
          reviewsCount: 0,
          status: "rascunho",
          // Nicho sugerido automaticamente pelo título/descrição.
          category: suggestCategorySlug(args.title, args.description),
          note: "Criado manualmente no Admin — revise e publique na vitrine.",
          market: args.market,
          language: args.language,
          specs: JSON.stringify(args.specs),
          descriptionImage: args.descriptionImage,
          beforeAfter: args.beforeAfter ? JSON.stringify(args.beforeAfter) : "",
          importedReviews: JSON.stringify(args.importedReviews),
          titleEn: english.titleEn,
          subtitleEn: english.subtitleEn,
          descriptionEn: english.descriptionEn,
          specsEn: JSON.stringify(english.specsEn),
          variationsEn: JSON.stringify(english.variationsEn),
          descriptionBlocksEn: JSON.stringify(english.descriptionBlocksEn),
          priceUsdCents: english.priceUsdCents,
          compareAtUsdCents: english.compareAtUsdCents,
          createdAt: new Date(),
        })
        .returning({ id: schema.importedProducts.id });
      ctx.invalidateQueries();
      return { ok: true as const, id: inserted[0]?.id ?? 0 };
    },
  }),

  updateImported: defineAction({
    description:
      "Edits a DRAFT imported product in the Admin (PIN required) before publishing: title, photos, description, price, specs, market, language, description image, Before/After and supplier reviews. Published products are edited in the vitrine instead (updateCatalogProduct), so the draft and the live page never drift apart.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(200).optional(),
      supplier: z.string().trim().max(40).optional(),
      priceCents: z.number().int().min(0).max(100000000).optional(),
      compareAtCents: z.number().int().min(0).max(100000000).optional(),
      description: z.string().trim().max(20000).optional(),
      photos: z.array(z.string().trim().max(2000)).max(20).optional(),
      market: z.enum(["br", "intl", "both"]).optional(),
      language: z.enum(["auto", "en", "es"]).optional(),
      specs: z.array(specShape).max(50).optional(),
      descriptionImage: z.string().trim().max(2000).optional(),
      beforeAfter: beforeAfterShape.nullable().optional(),
      importedReviews: z.array(importedReviewShape).max(50).optional(),
      // Editor visual do rascunho (opcionais, mantêm o atual se ausentes).
      subtitle: z.string().trim().max(220).optional(),
      category: z.string().trim().max(80).optional(),
      videoUrl: z.string().trim().max(2000).optional(),
      variations: z.array(variationShape).max(10).optional(),
      descriptionBlocks: z.array(descBlock).max(60).optional(),
      badges: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
      quantityTiers: z.array(quantityTier).max(10).optional(),
      freeShipping: z.boolean().optional(),
      // Página em inglês editável (opcionais, mantêm o atual se ausentes).
      titleEn: z.string().trim().max(200).optional(),
      subtitleEn: z.string().trim().max(220).optional(),
      descriptionEn: z.string().trim().max(20000).optional(),
      specsEn: z.array(specShape).max(50).optional(),
      variationsEn: z.array(variationShape).max(10).optional(),
      descriptionBlocksEn: z.array(descBlock).max(60).optional(),
      priceUsdCents: z.number().int().min(0).max(100000000).optional(),
      compareAtUsdCents: z.number().int().min(0).max(100000000).optional(),
      note: z.string().trim().max(500).optional(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.importedProducts)
        .where(eq(schema.importedProducts.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Produto importado não encontrado.");
      if (row.status === "publicado") {
        throw new Error(
          "Este produto já foi publicado — edite-o na Vitrine (botão Editar do produto), não no rascunho.",
        );
      }
      await db
        .update(schema.importedProducts)
        .set({
          ...(args.title !== undefined ? { title: args.title.trim() } : {}),
          ...(args.supplier !== undefined ? { supplier: args.supplier.trim() } : {}),
          ...(args.priceCents !== undefined ? { priceCents: args.priceCents } : {}),
          ...(args.compareAtCents !== undefined
            ? { compareAtCents: args.compareAtCents }
            : {}),
          ...(args.description !== undefined ? { description: args.description } : {}),
          ...(args.photos !== undefined
            ? { photos: JSON.stringify(args.photos.filter((u) => u.length > 0)) }
            : {}),
          ...(args.market !== undefined ? { market: args.market } : {}),
          ...(args.language !== undefined ? { language: args.language } : {}),
          ...(args.specs !== undefined
            ? { specs: JSON.stringify(args.specs) }
            : {}),
          ...(args.descriptionImage !== undefined
            ? { descriptionImage: args.descriptionImage }
            : {}),
          ...(args.beforeAfter !== undefined
            ? {
                beforeAfter: args.beforeAfter
                  ? JSON.stringify(args.beforeAfter)
                  : "",
              }
            : {}),
          ...(args.importedReviews !== undefined
            ? { importedReviews: JSON.stringify(args.importedReviews) }
            : {}),
          ...(args.subtitle !== undefined ? { subtitle: args.subtitle } : {}),
          ...(args.category !== undefined ? { category: args.category } : {}),
          ...(args.videoUrl !== undefined ? { videoUrl: args.videoUrl } : {}),
          ...(args.variations !== undefined
            ? { variations: JSON.stringify(args.variations.slice(0, 10)) }
            : {}),
          ...(args.descriptionBlocks !== undefined
            ? {
                descriptionBlocks: JSON.stringify(
                  args.descriptionBlocks.slice(0, 60),
                ),
              }
            : {}),
          ...(args.badges !== undefined
            ? { badges: JSON.stringify(args.badges.slice(0, 10)) }
            : {}),
          ...(args.quantityTiers !== undefined
            ? { quantityTiers: JSON.stringify(args.quantityTiers.slice(0, 10)) }
            : {}),
          ...(args.freeShipping !== undefined
            ? { freeShipping: args.freeShipping ? 1 : 0 }
            : {}),
          ...(args.titleEn !== undefined ? { titleEn: args.titleEn } : {}),
          ...(args.subtitleEn !== undefined
            ? { subtitleEn: args.subtitleEn }
            : {}),
          ...(args.descriptionEn !== undefined
            ? { descriptionEn: args.descriptionEn }
            : {}),
          ...(args.specsEn !== undefined
            ? { specsEn: JSON.stringify(args.specsEn.slice(0, 50)) }
            : {}),
          ...(args.variationsEn !== undefined
            ? { variationsEn: JSON.stringify(args.variationsEn.slice(0, 10)) }
            : {}),
          ...(args.descriptionBlocksEn !== undefined
            ? {
                descriptionBlocksEn: JSON.stringify(
                  args.descriptionBlocksEn.slice(0, 60),
                ),
              }
            : {}),
          ...(args.priceUsdCents !== undefined
            ? { priceUsdCents: args.priceUsdCents }
            : {}),
          ...(args.compareAtUsdCents !== undefined
            ? { compareAtUsdCents: args.compareAtUsdCents }
            : {}),
          ...(args.note !== undefined ? { note: args.note } : {}),
        })
        .where(eq(schema.importedProducts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  publishImported: defineAction({
    description:
      "Publishes an imported supplier product into the VITRINE as its OWN individual sales page (#/produto/<slug>), with its own photos, description, price and checkout. It NEVER overwrites or mixes with the main product (the scrubber): the scrubber's settings, photos, price and page stay exactly as they are.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true), slug: z.string() }),
    handler: async (
      ctx,
      args,
    ): Promise<{ ok: true; slug: string }> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.importedProducts)
        .where(eq(schema.importedProducts.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Produto importado não encontrado.");
      const p = toImported(row);
      const slug = await publishImportedToCatalog(ctx, p);
      await db
        .update(schema.importedProducts)
        .set({ status: "publicado" })
        .where(eq(schema.importedProducts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const, slug };
    },
  }),

  getCatalogProduct: defineAction({
    description:
      "Public sales-page data for ONE product by slug (vitrine or the main scrubber): title, photos, description, price and reviews. When a valid affiliate ref code is given, that affiliate's own copy (every edited block) is applied; without ref, the owner's official page data. Affiliate edits never change the official product.",
    request: z.object({
      slug: z.string().trim().min(1).max(80),
      refCode: z.string().max(40).default(""),
    }),
    response: z.object({
      product: z
        .object({
          slug: z.string(),
          supplier: z.string(),
          title: z.string(),
          subtitle: z.string(),
          basePriceCents: z.number(),
          priceCents: z.number(),
          compareAtCents: z.number(),
          description: z.string(),
          photos: z.array(z.string()),
          rating: z.string(),
          reviewsCount: z.number(),
          affiliateCode: z.string(),
          commissionPercent: z.number(),
          feePercent: z.number(),
          // Mercado ("br" | "intl" | "both") e idioma da página
          // ("auto" | "en" | "es") — a página de vendas usa o idioma
          // fixo do produto quando ele não é "auto".
          market: z.string(),
          language: z.string(),
          // Importação completa: características, imagem de descrição,
          // Antes/Depois e avaliações individuais do fornecedor.
          specs: z.array(specShape),
          descriptionImage: z.string(),
          beforeAfter: beforeAfterShape.nullable(),
          importedReviews: z.array(importedReviewShape),
          // Edição manual completa: selos/badges, categoria, variações,
          // desconto por quantidade próprio, frete grátis, vídeo e
          // descrição em blocos; comissão deste produto (fixa ou %).
          badges: z.array(z.string()),
          category: z.string(),
          variations: z.array(variationShape),
          quantityTiers: z.array(quantityTier),
          freeShipping: z.boolean(),
          videoUrl: z.string(),
          descriptionBlocks: z.array(descBlock),
          ...englishShapeFields,
          ...spanishShapeFields,
          commissionType: z.string(),
          commissionValue: z.number(),
          clearedFields: z.array(z.string()),
          storeName: z.string(),
          logoUrl: z.string(),
        })
        .nullable(),
    }),
    async handler(ctx, args) {
      await ensureBulkProductsSeeded(ctx);
      await ensureAppmaxTestProduct(ctx);
      await ensurePaypalTest1UsdProduct(ctx);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      let affiliateCode = "";
      let commissionPercent = s.defaultCommissionPercent;
      let branding = { storeName: "VF Shop", logoUrl: "" };
      // Teste interno nunca usa cópia/preço de afiliado.
      if (
        args.slug.trim() !== APPMAX_TEST_SLUG &&
        args.slug.trim() !== PAYPAL_TEST_1USD_SLUG &&
        args.refCode.trim()
      ) {
        const aff = await db
          .select()
          .from(schema.affiliates)
          .where(
            eq(schema.affiliates.code, args.refCode.trim().toUpperCase()),
          )
          .limit(1);
        if (aff[0] && aff[0].active === 1 && aff[0].approved === 1) {
          affiliateCode = aff[0].code;
          commissionPercent = aff[0].commissionPercent;
          branding = { storeName: (aff[0].customStoreName ?? "").trim() || "VF Shop", logoUrl: (aff[0].customLogoUrl ?? "").trim() };
        }
      }
      // Produto importado PELO AFILIADO: só existe no link dele — sem
      // ref válido, ele não aparece (não está na vitrine nem na loja).
      // A linha JÁ É a cópia dele (preço/título/fotos dele), então não
      // há override: o preço dele é o preço de venda.
      // Checado ANTES do catálogo: o produto do afiliado não está no
      // catálogo do dono, e o retorno nulo de lá o esconderia.
      if (affiliateCode) {
        const impRows = await db
          .select()
          .from(schema.affiliateImports)
          .where(
            and(
              eq(schema.affiliateImports.affiliateCode, affiliateCode),
              eq(schema.affiliateImports.slug, args.slug.trim()),
            ),
          )
          .limit(1);
        const imp = impRows[0];
        if (imp) {
          return {
            product: {
              slug: imp.slug,
              supplier: "", // fornecedor nunca vai ao cliente
              title: imp.title,
              subtitle: imp.subtitle ?? "",
              basePriceCents: imp.priceCents,
              priceCents: imp.priceCents,
              compareAtCents: imp.compareAtCents,
              description: imp.description,
              photos: parsePhotosJson(imp.photos),
              rating: imp.rating,
              reviewsCount: imp.reviewsCount,
              affiliateCode,
              commissionPercent,
              feePercent: s.feePercent,
              market: imp.market || "br",
              language: imp.language || "auto",
              specs: parseJsonList(imp.specs ?? "[]", isSpecItem),
              descriptionImage: imp.descriptionImage ?? "",
              beforeAfter: parseBeforeAfter(imp.beforeAfter ?? ""),
              importedReviews: parseImportedReviews(imp.importedReviews ?? "[]"),
              badges: parseStringList(imp.badges ?? "[]"),
              category: imp.category ?? "",
              variations: parseJsonList(imp.variations ?? "[]", isVariation),
              quantityTiers: parseJsonList(imp.quantityTiers ?? "[]", isTier),
              freeShipping: imp.freeShipping === 1,
              videoUrl: imp.videoUrl ?? "",
              descriptionBlocks: parseJsonList(
                imp.descriptionBlocks ?? "[]",
                isDescBlock,
              ),
              ...englishOfRow(imp),
              ...EMPTY_SPANISH,
              commissionType: "percent",
              commissionValue: 0,
              clearedFields: [],
              storeName: branding.storeName,
              logoUrl: branding.logoUrl,
            },
          };
        }
      }
      // Escova: página oficial do dono; com ref válido, a cópia completa
      // daquele afiliado (todos os blocos). Pausado volta ao oficial.
      if (args.slug.trim() === MAIN_PRODUCT_SLUG) {
        const mainSellable = mainProductToSellable(s);
        const mainReviews = await mainReviewsAsImported(ctx);
        mainSellable.importedReviews = mainReviews;
        mainSellable.rating = mainReviews.length ? (mainReviews.reduce((a, r) => a + r.rating, 0) / mainReviews.length).toFixed(1) : "";
        mainSellable.reviewsCount = mainReviews.length;
        const overrides = affiliateCode ? await loadAffiliateOverrides(ctx, affiliateCode) : new Map<string, AffiliateOverride>();
        const applied = applyOverride(mainSellable, activeOverride(overrides.get(MAIN_PRODUCT_SLUG)));
        return { product: {
          slug: MAIN_PRODUCT_SLUG, supplier: "", title: applied.title, subtitle: applied.subtitle,
          basePriceCents: mainSellable.basePriceCents, priceCents: applied.salePriceCents,
          compareAtCents: applied.compareAtCents, description: applied.description, photos: applied.photos,
          rating: applied.importedReviews.length ? (applied.importedReviews.reduce((a, r) => a + r.rating, 0) / applied.importedReviews.length).toFixed(1) : "",
          reviewsCount: applied.importedReviews.length, affiliateCode, commissionPercent, feePercent: s.feePercent,
          market: "both", language: "auto", specs: applied.specs, descriptionImage: applied.descriptionImage,
          beforeAfter: applied.beforeAfter, importedReviews: applied.importedReviews, badges: applied.badges,
          category: applied.category, variations: applied.variations, quantityTiers: applied.quantityTiers,
          freeShipping: applied.freeShipping, videoUrl: applied.videoUrl, descriptionBlocks: applied.descriptionBlocks,
          titleEn: applied.titleEn, subtitleEn: applied.subtitleEn, descriptionEn: applied.descriptionEn,
          specsEn: applied.specsEn, variationsEn: applied.variationsEn, descriptionBlocksEn: applied.descriptionBlocksEn,
          titleEs: applied.titleEs, subtitleEs: applied.subtitleEs, descriptionEs: applied.descriptionEs,
          specsEs: applied.specsEs, variationsEs: applied.variationsEs, descriptionBlocksEs: applied.descriptionBlocksEs,
          photosEn: applied.photosEn, photosEs: applied.photosEs,
          priceUsdCents: applied.priceUsdCents !== mainSellable.priceUsdCents ? applied.priceUsdCents : applied.customPriceCents != null && applied.customPriceCents > 0 ? 0 : mainSellable.priceUsdCents,
          compareAtUsdCents: applied.compareAtUsdCents, commissionType: "percent", commissionValue: 0,
          clearedFields: activeOverride(overrides.get(MAIN_PRODUCT_SLUG)) ? applied.clearedFields : [],
          storeName: overrides.get(MAIN_PRODUCT_SLUG)?.paused ? "VF Shop" : branding.storeName,
          logoUrl: overrides.get(MAIN_PRODUCT_SLUG)?.paused ? "" : branding.logoUrl,
        } };
      }
      const rows = await db
        .select()
        .from(schema.catalogProducts)
        .where(eq(schema.catalogProducts.slug, args.slug.trim()))
        .limit(1);
      const prod = rows[0];
      if (!prod || prod.active !== 1 || RETIRED_TEST_SLUGS.has(prod.slug)) return { product: null };
      const sellable: SellableProduct = catalogRowToSellable(prod);
      const overrides = affiliateCode
        ? await loadAffiliateOverrides(ctx, affiliateCode)
        : new Map<string, AffiliateOverride>();
      const applied = applyOverride(sellable, activeOverride(overrides.get(prod.slug)));
      return {
        product: {
          slug: prod.slug,
          supplier: "", // fornecedor nunca vai ao cliente
          title: applied.title,
          subtitle: applied.subtitle,
          basePriceCents: prod.priceCents,
          priceCents: applied.salePriceCents,
          compareAtCents: applied.compareAtCents,
          description: applied.description,
          photos: applied.photos,
          // A amostra de comentários individuais não apaga o
          // agregado real do produto (ex.: 4 comentários visíveis
          // de 1.935 avaliações). Sem agregado salvo, usa a média
          // da própria amostra.
          rating: applied.clearedFields.includes("importedReviews") ? "" : prod.rating || (applied.importedReviews.length ? (applied.importedReviews.reduce((a, r) => a + r.rating, 0) / applied.importedReviews.length).toFixed(1) : ""),
          reviewsCount: applied.clearedFields.includes("importedReviews") ? 0 : Math.max(prod.reviewsCount, applied.importedReviews.length),
          affiliateCode,
          commissionPercent,
          feePercent: s.feePercent,
          market: prod.market || "br",
          language: sellable.language,
          specs: applied.specs,
          descriptionImage: applied.descriptionImage,
          beforeAfter: applied.beforeAfter,
          importedReviews: applied.importedReviews,
          badges: applied.badges,
          category: applied.category,
          variations: applied.variations,
          quantityTiers: applied.quantityTiers,
          freeShipping: applied.freeShipping,
          videoUrl: applied.videoUrl,
          descriptionBlocks: applied.descriptionBlocks,
          titleEn: applied.titleEn,
          subtitleEn: applied.subtitleEn,
          descriptionEn: applied.descriptionEn,
          specsEn: applied.specsEn,
          variationsEn: applied.variationsEn,
          descriptionBlocksEn: applied.descriptionBlocksEn,
          titleEs: applied.titleEs,
          subtitleEs: applied.subtitleEs,
          descriptionEs: applied.descriptionEs,
          specsEs: applied.specsEs,
          variationsEs: applied.variationsEs,
          descriptionBlocksEs: applied.descriptionBlocksEs,
          photosEn: applied.photosEn,
          photosEs: applied.photosEs,
          // Preço em dólar: o do afiliado (editor visual dele) manda;
          // sem ele, o do produto — e preço personalizado em R$ sem
          // dólar próprio desliga o dólar do dono (vira conversão).
          priceUsdCents:
            applied.priceUsdCents !== sellable.priceUsdCents
              ? applied.priceUsdCents
              : applied.customPriceCents != null &&
                  applied.customPriceCents > 0
                ? 0
                : sellable.priceUsdCents,
          compareAtUsdCents: applied.compareAtUsdCents,
          commissionType: sellable.commissionType,
          commissionValue: sellable.commissionValue,
          clearedFields: activeOverride(overrides.get(prod.slug)) ? applied.clearedFields : [],
          storeName: overrides.get(prod.slug)?.paused ? "VF Shop" : branding.storeName,
          logoUrl: overrides.get(prod.slug)?.paused ? "" : branding.logoUrl,
        },
      };
    },
  }),


  getPublicCatalog: defineAction({
    description:
      "Public big-store catalog: enabled niche categories plus every published product (the featured scrubber first) for the visitor market, with the affiliate copy applied when a valid ref code is given. The restricted affiliate vitrine stays separate (getVitrine).",
    request: z.object({
      market: z.enum(["br", "intl"]).default("br"),
      refCode: z.string().max(40).default(""),
    }),
    response: z.object({
      categories: z.array(storeCategory),
      products: z.array(
        z.object({
          slug: z.string(),
          title: z.string(),
          titleEn: z.string(),
          titleEs: z.string(),
          subtitle: z.string(),
          subtitleEn: z.string(),
          subtitleEs: z.string(),
          photosEn: z.array(z.string()),
          photosEs: z.array(z.string()),
          photo: z.string(),
          photos: z.array(z.string()),
          priceCents: z.number(),
          compareAtCents: z.number(),
          priceUsdCents: z.number(),
          compareAtUsdCents: z.number(),
          rating: z.string(),
          reviewsCount: z.number(),
          categorySlug: z.string(),
          freeShipping: z.boolean(),
          badges: z.array(z.string()),
          featured: z.boolean(),
          hasVariations: z.boolean(),
          inStock: z.boolean(),
        }),
      ),
    }),
    async handler(ctx, args) {
      await ensureBulkProductsSeeded(ctx);
      await ensureCjProductsSeeded(ctx);
      await ensureAppmaxTestProduct(ctx);
      await ensurePaypalTest1UsdProduct(ctx);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const categories = [...(s.storeCategories ?? DEFAULT_CATEGORIES)]
        .filter((c) => c.enabled)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      let affiliateCode = "";
      if (args.refCode.trim()) {
        const aff = await db
          .select()
          .from(schema.affiliates)
          .where(eq(schema.affiliates.code, args.refCode.trim().toUpperCase()))
          .limit(1);
        if (aff[0] && aff[0].active === 1 && aff[0].approved === 1)
          affiliateCode = aff[0].code;
      }
      const overrides = affiliateCode
        ? await loadAffiliateOverrides(ctx, affiliateCode)
        : new Map<string, AffiliateOverride>();
      const sellable = await listSellableProducts(ctx, s, true, args.market);
      // Nota da escova vem das avaliações reais da loja.
      const reviewRows = await db.select().from(schema.reviews).limit(500);
      const avg = reviewRows.length
        ? reviewRows.reduce((a, r) => a + r.rating, 0) / reviewRows.length
        : 0;
      const products = sellable
        .filter((p) => p.basePriceCents > 0)
        .map((p) => {
          const applied = applyOverride(p, activeOverride(overrides.get(p.slug)));
          const isMain = p.slug === MAIN_PRODUCT_SLUG;
          return {
            slug: p.slug,
            title: applied.title,
            titleEn: applied.titleEn,
            titleEs: applied.titleEs,
            subtitle: applied.subtitle,
            subtitleEn: applied.subtitleEn,
            subtitleEs: applied.subtitleEs,
            photosEn: applied.photosEn.slice(0, 3),
            photosEs: applied.photosEs.slice(0, 3),
            // Escova sem fotos salvas usa a foto principal do pacote,
            // nunca cartão em branco na página inicial.
            photo: applied.photos[0] ?? (isMain ? "asset:hero" : ""),
            photos: (applied.photos.length
              ? applied.photos
              : isMain
                ? ["asset:hero"]
                : []
            ).slice(0, 3),
            priceCents: applied.salePriceCents,
            compareAtCents: applied.compareAtCents,
            priceUsdCents: applied.priceUsdCents,
            compareAtUsdCents: applied.compareAtUsdCents,
            rating: isMain && avg > 0 ? avg.toFixed(1) : p.rating,
            reviewsCount: isMain ? reviewRows.length : p.reviewsCount,
            categorySlug: categorySlugOf(
              applied.category,
              categories,
              `${applied.title} ${applied.subtitle} ${p.description}`,
            ),
            freeShipping: applied.freeShipping,
            badges: applied.badges,
            featured: isMain,
            hasVariations: (applied.variations ?? []).some(
              (v) => (v.options ?? []).length > 1,
            ),
            inStock: isMain ? s.stockLeft > 0 : true,
          };
        });
      return { categories, products };
    },
  }),

  getVitrine: defineAction({
    description:
      "The complete store showcase (vitrine). Restricted: only the owner (Admin PIN) and active affiliates (their code) can open it. Returns every product individually — the main scrubber plus each vitrine product with its own page — with the affiliate's own prices applied when the access is an affiliate's.",
    request: z.object({
      accessCode: z.string().trim().min(1).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      // Qual vitrine mostrar: "br" (Vitrine Brasil) ou "intl" (Vitrine
      // Internacional). Produtos de mercado "both" aparecem nas duas.
      market: z.enum(["br", "intl"]).default("br"),
    }),
    response: z.object({
      authorized: z.boolean(),
      role: z.string(),
      affiliateCode: z.string(),
      feePercent: z.number(),
      products: z.array(
        z.object({
          slug: z.string(),
          title: z.string(),
          supplier: z.string(),
          photo: z.string(),
          basePriceCents: z.number(),
          salePriceCents: z.number(),
          compareAtCents: z.number(),
          rating: z.string(),
          reviewsCount: z.number(),
          market: z.string(),
          language: z.string(),
          titleEn: z.string(),
          priceUsdCents: z.number(),
          // Nicho do produto + referência de mercado pesquisada
          // (preço cheio "de"), só dentro da vitrine restrita, para
          // o afiliado comparar. Fornecedor e custo nunca vão aqui.
          categorySlug: z.string(),
          categoryName: z.string(),
          marketReferenceCents: z.number(),
          paused: z.boolean(),
          inShowcase: z.boolean(),
          economics: economicsShape.nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      await ensureBulkProductsSeeded(ctx);
      await ensureCjProductsSeeded(ctx);
      await ensureAppmaxTestProduct(ctx);
      await ensurePaypalTest1UsdProduct(ctx);
      const s = await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      const code = args.accessCode.trim();
      let role = "";
      let affiliateCode = "";
      let commissionPercent = s.defaultCommissionPercent;
      if (code === s.adminPin) {
        role = "dono";
      } else {
        const aff = await db
          .select()
          .from(schema.affiliates)
          .where(eq(schema.affiliates.code, code.toUpperCase()))
          .limit(1);
        if (aff[0] && aff[0].active === 1 && args.sessionToken.trim()) {
          await requireAffiliateSession(ctx, aff[0].code, args.sessionToken);
          role = "afiliado";
          affiliateCode = aff[0].code;
          commissionPercent = aff[0].commissionPercent;
        }
      }
      if (!role) {
        return {
          authorized: false,
          role: "",
          affiliateCode: "",
          feePercent: s.feePercent,
          products: [],
        };
      }
      const overrides = affiliateCode
        ? await loadAffiliateOverrides(ctx, affiliateCode)
        : new Map<string, AffiliateOverride>();
      const sellable = await listSellableProducts(ctx, s, true, args.market);
      const categories = [...(s.storeCategories ?? DEFAULT_CATEGORIES)];
      const products = sellable.map((p) => {
        const applied = applyOverride(p, overrides.get(p.slug));
        const eco =
          role === "afiliado"
            ? affiliateEconomics({
                baseCents: p.basePriceCents,
                saleCents: applied.salePriceCents,
                commissionPercent,
                feePercent: s.feePercent,
                productCommission: {
                  type: p.commissionType,
                  value: p.commissionValue,
                },
              })
            : null;
        const categorySlug = categorySlugOf(
          applied.category,
          categories,
          `${applied.title} ${applied.subtitle}`,
        );
        return {
          slug: p.slug,
          title: applied.title,
          // Fornecedor não é exposto nem na vitrine do afiliado.
          supplier: "",
          photo: p.photos[0] ?? "",
          basePriceCents: p.basePriceCents,
          salePriceCents: applied.salePriceCents,
          compareAtCents: p.compareAtCents,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          market: p.market,
          language: p.language,
          titleEn: applied.titleEn,
          priceUsdCents: p.priceUsdCents,
          categorySlug,
          categoryName:
            categories.find((c) => c.slug === categorySlug)?.namePt ?? "",
          marketReferenceCents: p.compareAtCents,
          paused: overrides.get(p.slug)?.paused ?? false,
          inShowcase: overrides.has(p.slug),
          economics: eco
            ? {
                commissionPercent:
                  p.commissionValue > 0
                    ? p.commissionType === "fixed"
                      ? 0
                      : p.commissionValue
                    : commissionPercent,
                feePercent: s.feePercent,
                ...eco,
              }
            : null,
        };
      });
      return {
        authorized: true,
        role,
        affiliateCode,
        feePercent: s.feePercent,
        products,
      };
    },
  }),

  listCatalogAdmin: defineAction({
    description:
      "Lists all vitrine catalog products for the Admin panel, including inactive ones (PIN required).",
    request: z.object({ pin: z.string().min(1).max(40) }),
    response: z.object({ products: z.array(catalogShape) }),
    async handler(ctx, args) {
      await ensureBulkProductsSeeded(ctx);
      await ensureCjProductsSeeded(ctx);
      await ensureAppmaxTestProduct(ctx);
      await ensurePaypalTest1UsdProduct(ctx);
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.catalogProducts)
        .orderBy(schema.catalogProducts.sortOrder, desc(schema.catalogProducts.id))
        .limit(500);
      return { products: rows.map(toCatalog) };
    },
  }),

  moveCatalogProduct: defineAction({
    description:
      "Moves one vitrine product up or down in the showcase order (Admin, PIN required). The order is saved in sortOrder and is respected by the vitrine page (#/vitrine) and by the Admin list. The main product (escova) is always first and is not moved.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
      direction: z.enum(["up", "down"]),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.catalogProducts)
        .orderBy(schema.catalogProducts.sortOrder, desc(schema.catalogProducts.id));
      const idx = rows.findIndex((r) => r.id === args.id);
      if (idx < 0) throw new Error("Produto da vitrine não encontrado.");
      const swapIdx = args.direction === "up" ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= rows.length) {
        throw new Error("O produto já está no limite dessa direção.");
      }
      // Reordena a lista inteira com passos de 10: simples, sem empate.
      const next = [...rows];
      const item = next[idx];
      const other = next[swapIdx];
      if (!item || !other) throw new Error("Produto da vitrine não encontrado.");
      next[idx] = other;
      next[swapIdx] = item;
      for (let i = 0; i < next.length; i++) {
        const row = next[i];
        if (!row) continue;
        await db
          .update(schema.catalogProducts)
          .set({ sortOrder: (i + 1) * 10 })
          .where(eq(schema.catalogProducts.id, row.id));
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  updateCatalogProduct: defineAction({
    description:
      "Edits one vitrine product in the Admin panel: title, subtitle, description, price, compare-at price, photos (add by URL, remove, reorder), description image, Before/After, specs and active flag. Only this product changes — no other product and not the scrubber (PIN required).",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(200),
      priceCents: z.number().int().min(0).max(100000000),
      compareAtCents: z.number().int().min(0).max(100000000),
      active: z.boolean(),
      // Mercado e idioma da página, editáveis no Admin (Vitrine).
      // Opcionais: quando o formulário não manda, o valor atual é mantido.
      market: z.enum(["br", "intl", "both"]).optional(),
      language: z.enum(["auto", "en", "es"]).optional(),
      // Edição da página do produto (opcionais, mantêm o atual se ausentes).
      subtitle: z.string().max(200).optional(),
      description: z.string().max(20000).optional(),
      photos: z.array(mediaUrl).max(40).optional(),
      descriptionImage: z.string().trim().max(2000).optional(),
      beforeAfter: beforeAfterShape.optional(),
      specs: z
        .array(
          z.object({
            label: z.string().trim().min(1).max(80),
            value: z.string().trim().min(1).max(200),
          }),
        )
        .max(30)
        .optional(),
      // Edição manual completa (opcionais, mantêm o atual se ausentes):
      // selos/badges, categoria, variações, desconto por quantidade
      // próprio, frete grátis, vídeo, descrição em blocos e comissão
      // por produto (fixa em R$ ou % da venda).
      badges: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
      category: z.string().trim().max(80).optional(),
      variations: z.array(variationShape).max(10).optional(),
      quantityTiers: z.array(quantityTier).max(10).optional(),
      freeShipping: z.boolean().optional(),
      videoUrl: z.string().trim().max(2000).optional(),
      descriptionBlocks: z.array(descBlock).max(60).optional(),
      commissionType: z.enum(["percent", "fixed"]).optional(),
      commissionValue: z.number().int().min(0).max(100000000).optional(),
      // Avaliações do fornecedor editáveis no Admin (nome, nota, texto,
      // foto, vídeo, data) — mesmas da importação, editáveis à mão.
      importedReviews: z.array(importedReviewShape).max(50).optional(),
      // Página em inglês editável (opcionais, mantêm o atual se ausentes).
      titleEn: z.string().trim().max(200).optional(),
      subtitleEn: z.string().trim().max(220).optional(),
      descriptionEn: z.string().trim().max(20000).optional(),
      specsEn: z.array(specShape).max(50).optional(),
      variationsEn: z.array(variationShape).max(10).optional(),
      descriptionBlocksEn: z.array(descBlock).max(60).optional(),
      priceUsdCents: z.number().int().min(0).max(100000000).optional(),
      compareAtUsdCents: z.number().int().min(0).max(100000000).optional(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.catalogProducts)
        .set({
          title: args.title,
          priceCents: args.priceCents,
          compareAtCents: args.compareAtCents,
          active: args.active ? 1 : 0,
          ...(args.market !== undefined ? { market: args.market } : {}),
          ...(args.language !== undefined ? { language: args.language } : {}),
          ...(args.subtitle !== undefined ? { subtitle: args.subtitle.trim() } : {}),
          ...(args.description !== undefined
            ? { description: args.description.trim().slice(0, 20000) }
            : {}),
          ...(args.photos !== undefined
            ? { photos: JSON.stringify(args.photos.filter((u) => u.length > 0).slice(0, 40)) }
            : {}),
          ...(args.descriptionImage !== undefined
            ? { descriptionImage: args.descriptionImage.trim() }
            : {}),
          ...(args.beforeAfter !== undefined
            ? { beforeAfter: JSON.stringify(args.beforeAfter) }
            : {}),
          ...(args.specs !== undefined
            ? { specs: JSON.stringify(args.specs.slice(0, 50)) }
            : {}),
          ...(args.badges !== undefined
            ? { badges: JSON.stringify(args.badges.slice(0, 10)) }
            : {}),
          ...(args.category !== undefined
            ? { category: args.category.trim() }
            : {}),
          ...(args.variations !== undefined
            ? {
                variations: JSON.stringify(
                  args.variations.slice(0, 10).map((v) => ({
                    name: v.name,
                    options: v.options.slice(0, 20).map((o) => ({
                      label: o.label,
                      priceDeltaCents: o.priceDeltaCents,
                      photo: o.photo,
                    })),
                  })),
                ),
              }
            : {}),
          ...(args.quantityTiers !== undefined
            ? { quantityTiers: JSON.stringify(args.quantityTiers.slice(0, 10)) }
            : {}),
          ...(args.freeShipping !== undefined
            ? { freeShipping: args.freeShipping ? 1 : 0 }
            : {}),
          ...(args.videoUrl !== undefined
            ? { videoUrl: args.videoUrl.trim() }
            : {}),
          ...(args.descriptionBlocks !== undefined
            ? {
                descriptionBlocks: JSON.stringify(
                  args.descriptionBlocks.slice(0, 60),
                ),
              }
            : {}),
          ...(args.commissionType !== undefined
            ? { commissionType: args.commissionType }
            : {}),
          ...(args.commissionValue !== undefined
            ? { commissionValue: args.commissionValue }
            : {}),
          ...(args.importedReviews !== undefined
            ? {
                importedReviews: JSON.stringify(
                  args.importedReviews.slice(0, 50),
                ),
              }
            : {}),
          ...(args.titleEn !== undefined ? { titleEn: args.titleEn } : {}),
          ...(args.subtitleEn !== undefined
            ? { subtitleEn: args.subtitleEn }
            : {}),
          ...(args.descriptionEn !== undefined
            ? { descriptionEn: args.descriptionEn }
            : {}),
          ...(args.specsEn !== undefined
            ? { specsEn: JSON.stringify(args.specsEn.slice(0, 50)) }
            : {}),
          ...(args.variationsEn !== undefined
            ? { variationsEn: JSON.stringify(args.variationsEn.slice(0, 10)) }
            : {}),
          ...(args.descriptionBlocksEn !== undefined
            ? {
                descriptionBlocksEn: JSON.stringify(
                  args.descriptionBlocksEn.slice(0, 60),
                ),
              }
            : {}),
          ...(args.priceUsdCents !== undefined
            ? { priceUsdCents: args.priceUsdCents }
            : {}),
          ...(args.compareAtUsdCents !== undefined
            ? { compareAtUsdCents: args.compareAtUsdCents }
            : {}),
        })
        .where(eq(schema.catalogProducts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteCatalogProduct: defineAction({
    description:
      "Removes one vitrine product from the catalog (PIN required). The imported-products record and the scrubber page are untouched.",
    request: z.object({
      pin: z.string().min(1).max(40),
      id: z.number().int().positive(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.catalogProducts)
        .where(eq(schema.catalogProducts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  seedVitrineFromImports: defineAction({
    description:
      "One-time owner-requested launch update (runs once after this edit ships): FIRST restores the scrubber 9-in-1's own page — its original gallery (bundled kit photos, 26s video first on the page) and, if a past supplier publish replaced them, its title, subtitle, R$ 129,90 / R$ 249,90 prices and original description — removing the Galaxy/supplier photos that were wrongly written over the scrubber; THEN publishes every product already imported from suppliers (AliExpress, CJ Dropshipping, Dropi) into the vitrine, each as its OWN individual sales page. Idempotent: re-running restores nothing twice and updates the same catalog products by supplier link instead of duplicating.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      published: z.number(),
      slugs: z.array(z.string()),
    }),
    handler: async (
      ctx,
    ): Promise<{ ok: true; published: number; slugs: string[] }> => {
      // 1) Restore the scrubber's own page (same logic as
      // restoreBrushPage) — an import must never own her page.
      {
        const s = await loadSettings(ctx);
        const ORIGINAL_GALLERY = [
          "asset:hero",
          "asset:included",
          "asset:heads",
          "asset:speeds",
          "asset:battery",
          "asset:sizes",
          "asset:rotation",
          "asset:uses",
          "asset:specs",
        ];
        let changed = false;
        const isOriginal =
          s.photos.length === ORIGINAL_GALLERY.length &&
          s.photos.every((p, i) => p === ORIGINAL_GALLERY[i]);
        if (!isOriginal) {
          s.photos = [...ORIGINAL_GALLERY];
          changed = true;
        }
        if (!/escova/i.test(s.productTitle)) {
          s.productTitle = DEFAULT_SETTINGS.productTitle;
          s.productSubtitle = DEFAULT_SETTINGS.productSubtitle;
          s.priceCents = DEFAULT_SETTINGS.priceCents;
          s.compareAtCents = DEFAULT_SETTINGS.compareAtCents;
          s.descriptionBlocks = DEFAULT_SETTINGS.descriptionBlocks.map(
            (b) => ({ ...b }),
          );
          changed = true;
        }
        if (changed) await saveSettings(ctx, s);
      }
      // 2) Fill the vitrine with the already-imported products.
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.importedProducts)
        .orderBy(desc(schema.importedProducts.id))
        .limit(200);
      const slugs: string[] = [];
      for (const row of rows) {
        const slug = await publishImportedToCatalog(ctx, toImported(row));
        slugs.push(slug);
        if (row.status !== "publicado") {
          await db
            .update(schema.importedProducts)
            .set({ status: "publicado" })
            .where(eq(schema.importedProducts.id, row.id));
        }
      }
      if (slugs.length > 0) ctx.invalidateQueries();
      return { ok: true as const, published: slugs.length, slugs };
    },
  }),

  restoreBrushPage: defineAction({
    description:
      "Owner-requested restore: puts back the scrubber 9-in-1's ORIGINAL gallery on its sales page — the bundled kit photos (asset:hero, heads, speeds, battery, sizes, rotation, uses, specs; the 26s product video is bundled in the page and always first) — removing any supplier product photos (e.g. the Galaxy import) that a past publish wrongly wrote over them. If the page title no longer is the scrubber's (a past publish also replaced title/price/description), the scrubber's title, subtitle, R$ 129,90 / R$ 249,90 prices and original description are restored too. Idempotent.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      photosRestored: z.boolean(),
      fullRestore: z.boolean(),
    }),
    handler: async (
      ctx,
    ): Promise<{ ok: true; photosRestored: boolean; fullRestore: boolean }> => {
      const s = await loadSettings(ctx);
      const ORIGINAL_GALLERY = [
        "asset:hero",
        "asset:included",
        "asset:heads",
        "asset:speeds",
        "asset:battery",
        "asset:sizes",
        "asset:rotation",
        "asset:uses",
        "asset:specs",
      ];
      const isOriginal = (photos: string[]) =>
        photos.length === ORIGINAL_GALLERY.length &&
        photos.every((p, i) => p === ORIGINAL_GALLERY[i]);
      let changed = false;
      if (!isOriginal(s.photos)) {
        s.photos = [...ORIGINAL_GALLERY];
        changed = true;
      }
      // A past publish also replaced the whole page when the title is no
      // longer the scrubber's — restore the scrubber's own content.
      const fullRestore = !/escova/i.test(s.productTitle);
      if (fullRestore) {
        s.productTitle = DEFAULT_SETTINGS.productTitle;
        s.productSubtitle = DEFAULT_SETTINGS.productSubtitle;
        s.priceCents = DEFAULT_SETTINGS.priceCents;
        s.compareAtCents = DEFAULT_SETTINGS.compareAtCents;
        s.descriptionBlocks = DEFAULT_SETTINGS.descriptionBlocks.map((b) => ({
          ...b,
        }));
        changed = true;
      }
      if (changed) {
        await saveSettings(ctx, s);
        ctx.invalidateQueries();
      }
      return {
        ok: true as const,
        photosRestored: changed,
        fullRestore,
      };
    },
  }),

  runAssistantCommand: defineAction({
    description:
      "Assistente de comandos da loja (Admin, PIN required): entende comandos em português — importar produto/avaliações reais de um link, organizar datas das avaliações, preço, categoria, oferta, publicar/despublicar — e executa usando as funções da própria loja. Nunca inventa avaliações; apagar exige confirmação explícita.",
    request: z.object({
      pin: z.string().min(1).max(40),
      command: z.string().trim().min(1).max(2000),
      confirm: z.boolean().default(false),
    }),
    response: assistantResultShape,
    async handler(ctx, args) {
      const s = await loadSettings(ctx);
      assertAdmin(s, args.pin);
      return runAssistantCommand(ctx, { kind: "owner" }, args.command, args.confirm);
    },
  }),

  runAffiliateAssistantCommand: defineAction({
    description:
      "Assistente de comandos do painel do afiliado (código dele): os mesmos comandos em português, mas só sobre a cópia e os produtos importados DELE — nunca a vitrine do dono nem outro afiliado. Nunca inventa avaliações; apagar exige confirmação explícita.",
    request: z.object({
      code: z.string().trim().min(2).max(40),
      sessionToken: z.string().trim().max(200).default(""),
      command: z.string().trim().min(1).max(2000),
      confirm: z.boolean().default(false),
    }),
    response: assistantResultShape,
    async handler(ctx, args) {
      await requireAffiliateSession(ctx, args.code, args.sessionToken);
      const db = ctx.db<typeof schema>();
      const code = args.code.trim().toUpperCase();
      const rows = await db
        .select()
        .from(schema.affiliates)
        .where(eq(schema.affiliates.code, code))
        .limit(1);
      const aff = rows[0];
      if (!aff || aff.approved !== 1) {
        throw new Error("Código de afiliado não encontrado.");
      }
      if (aff.active !== 1) throw new Error("Afiliado pausado no momento.");
      return runAssistantCommand(
        ctx,
        { kind: "affiliate", code },
        args.command,
        args.confirm,
      );
    },
  }),
} satisfies ActionsModule;

// ---------------------------------------------------------------------------
// Webhook da Appmax (POST /webhooks/appmax/<token>, ver server.ts).
// A Appmax NÃO assina as entregas (doc oficial): a proteção é o token
// secreto no caminho + RECONSULTAR o pedido na API antes de aprovar.
// Idempotente: evento repetido de pedido já aprovado não faz nada.
// ---------------------------------------------------------------------------
// Diagnóstico sem segredo da sincronização Appmax (webhook +
// reconciliação), exposto em /healthz/appmax-webhook: só evento,
// resultado e contagens — nunca token, credencial ou dado do cliente.
type AppmaxSyncStatus = {
  // O diagnóstico é em memória por processo: deploy/reinício zera os
  // contadores, por isso processStartedAt vai junto — lastWebhookAt
  // nulo num processo novo não prova que webhook nunca chegou.
  processStartedAt: string;
  lastWebhookAt: string | null;
  lastWebhookEvent: string;
  lastWebhookResult: string;
  lastReconcileAt: string | null;
  lastReconcileChecked: number;
  lastReconcileApproved: number;
  lastReconcileErrors: number;
  lastReconcileError: string;
  lastReconcileResult: string;
  // Acumulado do processo e última aprovação: a rodada seguinte da
  // reconciliação (0 aprovados, pedido já pago fora da lista) não
  // apaga o registro de quem aprovou a venda.
  totalApproved: number;
  lastApprovalAt: string | null;
  lastApprovalSource: string;
  lastApprovalOrderCode: string;
};
const appmaxSync: AppmaxSyncStatus = {
  processStartedAt: new Date().toISOString(),
  lastWebhookAt: null,
  lastWebhookEvent: "",
  lastWebhookResult: "nenhum webhook recebido neste processo",
  lastReconcileAt: null,
  lastReconcileChecked: 0,
  lastReconcileApproved: 0,
  lastReconcileErrors: 0,
  lastReconcileError: "",
  lastReconcileResult: "reconciliacao ainda nao rodou neste processo",
  totalApproved: 0,
  lastApprovalAt: null,
  lastApprovalSource: "",
  lastApprovalOrderCode: "",
};
export function appmaxSyncStatus(): AppmaxSyncStatus {
  return { ...appmaxSync };
}

function appmaxIdsInInfo(info: unknown, onlyUnpaidParts: boolean): number[] {
  if (typeof info !== "object" || info === null) return [];
  const r = info as Record<string, unknown>;
  const ids: number[] = [];
  if (typeof r.appmaxOrderId === "number" && r.appmaxOrderId > 0) ids.push(r.appmaxOrderId);
  if (Array.isArray(r.parts)) {
    for (const part of r.parts) {
      const partRecord = asRecord(part);
      if (onlyUnpaidParts && partRecord.status === "aprovado") continue;
      ids.push(...appmaxIdsInInfo(partRecord.info, onlyUnpaidParts));
    }
  }
  return ids;
}

/**
 * Aplica a aprovação de um pedido Appmax já reconsultado na API
 * oficial ao pedido da loja. Idempotente: pedido já aprovado não
 * muda nada nem renotifica. Dividido: aprova a parte; o pedido só
 * fica aprovado com todas as partes pagas.
 */
async function applyAppmaxApproval(
  ctx: Ctx,
  s: StoreSettings,
  appmaxOrderId: number,
  remoteOrder: Record<string, unknown>,
  source: "webhook" | "reconciliacao",
): Promise<string> {
  const remoteStatus = asString(remoteOrder.status);
  if (!appmaxOrderIsPaid(remoteOrder)) {
    return `status ${remoteStatus || "desconhecido"}; sem aprovacao`;
  }
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.orders).orderBy(desc(schema.orders.id)).limit(500);
  const row = rows.find((r) => {
    try { return appmaxIdsInInfo(JSON.parse(r.paymentInfo), false).includes(appmaxOrderId); } catch { return false; }
  });
  if (!row) return "pedido nao encontrado; ignorado";
  if (row.paymentStatus === "aprovado") return "ja aprovado";
  let paymentInfo = row.paymentInfo;
  let allPaid = true;
  try {
    const parsed = JSON.parse(row.paymentInfo) as Record<string, unknown>;
    const paidAt = asString(remoteOrder.paid_at);
    if (parsed.split === true && Array.isArray(parsed.parts)) {
      for (const part of parsed.parts as Array<Record<string, unknown>>) {
        const info = asRecord(part.info);
        if (info.appmaxOrderId === appmaxOrderId) {
          part.status = "aprovado";
          info.appmaxStatus = remoteStatus;
          if (paidAt) info.appmaxPaidAt = paidAt;
          info.appmaxConfirmedVia = source;
          part.info = info;
        }
      }
      allPaid = (parsed.parts as Array<Record<string, unknown>>).every((part) => part.status === "aprovado");
    } else {
      parsed.appmaxStatus = remoteStatus;
      if (paidAt) parsed.appmaxPaidAt = paidAt;
      parsed.appmaxConfirmedVia = source;
    }
    paymentInfo = JSON.stringify(parsed);
  } catch { /* mantém info original */ }
  const now = new Date();
  let stages: Record<string, string> = {};
  try { stages = JSON.parse(row.stageTimestamps || "{}") as Record<string, string>; } catch { stages = {}; }
  if (allPaid && !stages.confirmado) stages.confirmado = now.toISOString();
  await db.update(schema.orders).set({
    paymentInfo,
    paymentStatus: allPaid ? "aprovado" : row.paymentStatus,
    status: allPaid && row.status === "pendente" ? "confirmado" : row.status,
    stageTimestamps: JSON.stringify(stages),
  }).where(eq(schema.orders.id, row.id));
  appmaxSync.totalApproved += 1;
  appmaxSync.lastApprovalAt = now.toISOString();
  appmaxSync.lastApprovalSource = source;
  appmaxSync.lastApprovalOrderCode = row.code;
  console.log(`[appmax ${source}] pedido ${row.code} ${allPaid ? "aprovado" : "parte aprovada"} (status Appmax: ${remoteStatus || "pago"})`);
  if (allPaid) {
    const updated = { ...row, paymentInfo, paymentStatus: "aprovado", status: row.status === "pendente" ? "confirmado" : row.status, stageTimestamps: JSON.stringify(stages) };
    await recordPurchaseFunnelEvent(ctx, updated as OrderRow, s);
    notifyOrderPush(ctx, "paid", toOrder(updated as OrderRow));
    void sendOrderEmail(s, {
      code: row.code, customerName: row.customerName, email: row.email,
      productTitle: row.productTitle, productImage: row.productImage, quantity: row.quantity,
      subtotalCents: row.subtotalCents, discountCents: row.discountCents,
      shippingCents: row.shippingCents, shippingName: row.shippingName,
      orderBumpCents: row.orderBumpCents, orderBumpTitle: row.orderBumpTitle,
      totalCents: row.totalCents, couponCode: row.couponCode,
      paymentMethod: row.paymentMethod, paymentStatus: "aprovado",
      parts: null, single: { copyPaste: "", payUrl: "", qrCodeBase64: "" },
      market: "br", usdRate: s.usdRate, locale: "pt",
    });
  }
  ctx.invalidateQueries();
  return allPaid ? "pedido aprovado" : "parte aprovada";
}

export async function handleAppmaxWebhook(
  ctx: Ctx,
  token: string,
  body: unknown,
): Promise<{ ok: boolean; message: string }> {
  const payload = asRecord(body);
  const event = asString(payload.event).slice(0, 80);
  const record = (ok: boolean, message: string) => {
    appmaxSync.lastWebhookAt = new Date().toISOString();
    appmaxSync.lastWebhookEvent = event;
    appmaxSync.lastWebhookResult = message;
    console.log(`[appmax webhook] evento=${event || "?"} resultado=${message}`);
    return { ok, message };
  };
  const s = await loadSettings(ctx);
  if (!appmaxConfigured(s)) return record(false, "appmax nao configurada");
  if (s.appmaxWebhookToken && token !== s.appmaxWebhookToken) {
    return record(false, "token invalido");
  }
  const data = asRecord(payload.data);
  const appmaxOrderId = typeof data.id === "number" ? data.id : Number(data.id);
  if (!appmaxOrderId || Number.isNaN(appmaxOrderId)) {
    return record(true, "sem id de pedido; ignorado");
  }
  // Reconsulta oficial: nunca aprovar só pelo corpo do webhook.
  const check = await appmaxApi(s, "GET", `/v1/orders/${appmaxOrderId}`);
  if (!check.ok) {
    // 404 = evento de teste do painel / id inexistente: responde 2xx.
    // Outro erro: nao-2xx para a Appmax tentar de novo depois.
    return check.httpStatus === 404
      ? record(true, "pedido nao existe na Appmax; ignorado")
      : record(false, "reconsulta falhou");
  }
  const remoteOrder = asRecord(asRecord(check.data.data).order);
  const message = await applyAppmaxApproval(ctx, s, appmaxOrderId, remoteOrder, "webhook");
  return record(true, message);
}

// ---------------------------------------------------------------------------
// Reconciliação Appmax: o webhook é o caminho rápido, mas se a entrega
// falhar (URL/token/evento no painel, loja fora do ar nas tentativas),
// o pedido pago ficava preso em "aguardando pagamento" para sempre,
// porque nada reconsultava a Appmax depois. Esta rotina reconsulta a
// API oficial para os pedidos recentes ainda não aprovados e aprova
// só com prova da Appmax (status aprovado/pago ou paid_at), de forma
// idempotente. Roda na abertura do servidor, a cada poucos minutos,
// ao abrir o Dashboard do Admin e ao consultar um pedido pendente.
// ---------------------------------------------------------------------------
let appmaxReconcileRunning: Promise<string> | null = null;
let appmaxReconcileLastRunMs = 0;

async function reconcileAppmaxPendingOrdersOnce(ctx: Ctx): Promise<string> {
  const s = await loadSettings(ctx);
  if (!appmaxConfigured(s)) {
    appmaxSync.lastReconcileResult = "appmax nao configurada";
    return appmaxSync.lastReconcileResult;
  }
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.orders).orderBy(desc(schema.orders.id)).limit(200);
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const pendingIds: number[] = [];
  for (const row of rows) {
    if (row.paymentStatus === "aprovado") continue;
    const created = row.createdAt instanceof Date ? row.createdAt.getTime() : Date.parse(String(row.createdAt ?? ""));
    if (Number.isFinite(created) && created < cutoff) continue;
    try {
      pendingIds.push(...appmaxIdsInInfo(JSON.parse(row.paymentInfo), true));
    } catch { /* paymentInfo inválido: ignora */ }
  }
  const uniqueIds = [...new Set(pendingIds)].slice(0, 30);
  let approved = 0;
  let errors = 0;
  let firstError = "";
  for (const appmaxOrderId of uniqueIds) {
    try {
      const check = await appmaxApi(s, "GET", `/v1/orders/${appmaxOrderId}`);
      if (!check.ok) {
        if (check.httpStatus !== 404) {
          errors += 1;
          // Só o status HTTP: nunca credencial nem dado do cliente.
          if (!firstError) firstError = `reconsulta HTTP ${check.httpStatus}`;
        }
        continue;
      }
      const remoteOrder = asRecord(asRecord(check.data.data).order);
      const message = await applyAppmaxApproval(ctx, s, appmaxOrderId, remoteOrder, "reconciliacao");
      if (message === "pedido aprovado" || message === "parte aprovada") approved += 1;
    } catch (e) {
      errors += 1;
      if (!firstError) firstError = e instanceof Error ? e.message.slice(0, 160) : "erro desconhecido";
      console.error("[appmax reconciliacao]", e instanceof Error ? e.message : e);
    }
  }
  appmaxSync.lastReconcileAt = new Date().toISOString();
  appmaxSync.lastReconcileChecked = uniqueIds.length;
  appmaxSync.lastReconcileApproved = approved;
  appmaxSync.lastReconcileErrors = errors;
  appmaxSync.lastReconcileError = firstError;
  appmaxSync.lastReconcileResult =
    `conferidos ${uniqueIds.length} pedido(s) pendente(s) na Appmax; ${approved} aprovado(s)` +
    (errors ? `; ${errors} erro(s) de reconsulta` : "");
  if (uniqueIds.length > 0) console.log(`[appmax reconciliacao] ${appmaxSync.lastReconcileResult}`);
  return appmaxSync.lastReconcileResult;
}

export async function runAppmaxReconciliation(
  ctx: Ctx,
  force = false,
): Promise<string> {
  if (appmaxReconcileRunning) return appmaxReconcileRunning;
  if (!force && Date.now() - appmaxReconcileLastRunMs < 60_000) {
    return appmaxSync.lastReconcileResult;
  }
  appmaxReconcileLastRunMs = Date.now();
  appmaxReconcileRunning = reconcileAppmaxPendingOrdersOnce(ctx)
    .catch((e) => {
      const message = `erro na reconciliacao: ${e instanceof Error ? e.message : "desconhecido"}`;
      appmaxSync.lastReconcileAt = new Date().toISOString();
      appmaxSync.lastReconcileResult = message;
      console.error("[appmax reconciliacao]", message);
      return message;
    })
    .finally(() => {
      appmaxReconcileRunning = null;
    });
  return appmaxReconcileRunning;
}

// ---------------------------------------------------------------------------
// Webhook da Pagar.me (POST /webhooks/pagarme/<token>, ver server.ts).
// Proteção: token secreto no caminho + RECONSULTAR pedido/cobrança na
// API antes de aprovar. Idempotente: evento repetido de pedido já
// aprovado não faz nada. Dividido: aprova só a parte paga.
// ---------------------------------------------------------------------------
export async function handlePagarmeWebhook(
  ctx: Ctx,
  token: string,
  body: unknown,
): Promise<{ ok: boolean; message: string }> {
  const s = await loadSettings(ctx);
  if (!pagarmeConfigured(s)) return { ok: false, message: "pagarme nao configurada" };
  if (s.pagarmeWebhookToken && token !== s.pagarmeWebhookToken) {
    return { ok: false, message: "token invalido" };
  }
  const payload = asRecord(body);
  const data = asRecord(payload.data);
  const remoteId = asString(data.id);
  if (!remoteId) return { ok: true, message: "sem id; ignorado" };
  // Reconsulta oficial: nunca aprovar só pelo corpo do webhook.
  const isCharge = remoteId.startsWith("ch_");
  const check = await pagarmeApi(s, "GET", isCharge ? `/charges/${encodeURIComponent(remoteId)}` : `/orders/${encodeURIComponent(remoteId)}`);
  if (!check.ok) {
    return check.httpStatus === 404
      ? { ok: true, message: "nao existe na Pagar.me; ignorado" }
      : { ok: false, message: "reconsulta falhou" };
  }
  const remoteStatus = asString(check.data.status);
  const internal = pagarmeStatusToInternal(remoteStatus);
  const orderId = isCharge ? asString(asRecord(check.data.order).id) : remoteId;
  const chargeId = isCharge ? remoteId : "";
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.orders).orderBy(desc(schema.orders.id)).limit(500);
  const matches = (info: unknown): boolean => {
    if (typeof info !== "object" || info === null) return false;
    const r = info as Record<string, unknown>;
    if (orderId && r.pagarmeOrderId === orderId) return true;
    if (chargeId && r.pagarmeChargeId === chargeId) return true;
    if (Array.isArray(r.parts)) return r.parts.some((part) => matches(asRecord(part).info));
    return false;
  };
  const row = rows.find((r) => {
    try { return matches(JSON.parse(r.paymentInfo)); } catch { return false; }
  });
  if (!row) return { ok: true, message: "pedido nao encontrado; ignorado" };
  if (internal !== "aprovado") return { ok: true, message: `status ${remoteStatus}; sem aprovacao` };
  if (row.paymentStatus === "aprovado") return { ok: true, message: "ja aprovado" };
  let paymentInfo = row.paymentInfo;
  let allPaid = true;
  try {
    const parsed = JSON.parse(row.paymentInfo) as Record<string, unknown>;
    if (parsed.split === true && Array.isArray(parsed.parts)) {
      for (const part of parsed.parts as Array<Record<string, unknown>>) {
        const info = asRecord(part.info);
        if ((orderId && info.pagarmeOrderId === orderId) || (chargeId && info.pagarmeChargeId === chargeId)) {
          part.status = "aprovado";
        }
      }
      allPaid = (parsed.parts as Array<Record<string, unknown>>).every((part) => part.status === "aprovado");
      paymentInfo = JSON.stringify(parsed);
    }
  } catch { /* mantém info original */ }
  const now = new Date();
  let stages: Record<string, string> = {};
  try { stages = JSON.parse(row.stageTimestamps || "{}") as Record<string, string>; } catch { stages = {}; }
  if (allPaid && !stages.confirmado) stages.confirmado = now.toISOString();
  await db.update(schema.orders).set({
    paymentInfo,
    paymentStatus: allPaid ? "aprovado" : row.paymentStatus,
    status: allPaid && row.status === "pendente" ? "confirmado" : row.status,
    stageTimestamps: JSON.stringify(stages),
  }).where(eq(schema.orders.id, row.id));
  if (allPaid) {
    const updated = { ...row, paymentInfo, paymentStatus: "aprovado", status: row.status === "pendente" ? "confirmado" : row.status, stageTimestamps: JSON.stringify(stages) };
    await recordPurchaseFunnelEvent(ctx, updated as OrderRow, s);
    notifyOrderPush(ctx, "paid", toOrder(updated as OrderRow));
    void sendOrderEmail(s, {
      code: row.code, customerName: row.customerName, email: row.email,
      productTitle: row.productTitle, productImage: row.productImage, quantity: row.quantity,
      subtotalCents: row.subtotalCents, discountCents: row.discountCents,
      shippingCents: row.shippingCents, shippingName: row.shippingName,
      orderBumpCents: row.orderBumpCents, orderBumpTitle: row.orderBumpTitle,
      totalCents: row.totalCents, couponCode: row.couponCode,
      paymentMethod: row.paymentMethod, paymentStatus: "aprovado",
      parts: null, single: { copyPaste: "", payUrl: "", qrCodeBase64: "" },
      market: "br", usdRate: s.usdRate, locale: "pt",
    });
  }
  ctx.invalidateQueries();
  return { ok: true, message: allPaid ? "pedido aprovado" : "parte aprovada" };
}

// ---------------------------------------------------------------------------
// Webhook da Stripe (POST /webhooks/stripe, ver server.ts).
// Proteção: assinatura Stripe-Signature com o segredo do webhook salvo
// no Admin + RECONSULTAR a Checkout Session na API antes de aprovar.
// Idempotente: evento repetido de pedido já aprovado não faz nada.
// ---------------------------------------------------------------------------
export async function handleStripeWebhook(ctx: Ctx, rawBody: string, signature: string): Promise<{ ok: boolean; message: string }> {
  const s = await loadSettings(ctx);
  if (!stripeConfigured(s)) return { ok: false, message: "stripe nao configurada" };
  const secret = s.stripeWebhookSecret.trim();
  if (secret) {
    const parts = Object.fromEntries(signature.split(",").map((kv) => { const i = kv.indexOf("="); return [kv.slice(0, i), kv.slice(i + 1)]; }));
    const ts = parts.t || ""; const v1 = parts.v1 || "";
    if (!ts || !v1) return { ok: false, message: "assinatura ausente" };
    const { createHmac, timingSafeEqual } = await import("node:crypto");
    const expected = createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
    const a = Buffer.from(expected); const b = Buffer.from(v1);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, message: "assinatura invalida" };
  }
  let body: unknown = {}; try { body = JSON.parse(rawBody); } catch { return { ok: false, message: "json invalido" }; }
  const payload = asRecord(body);
  const obj = asRecord(asRecord(payload.data).object);
  const sessionId = asString(obj.id);
  if (!sessionId.startsWith("cs_")) return { ok: true, message: "sem sessao; ignorado" };
  const check = await stripeApi(s, "GET", `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (!check.ok) return check.httpStatus === 404 ? { ok: true, message: "sessao nao existe; ignorado" } : { ok: false, message: "reconsulta falhou" };
  const paid = asString(check.data.payment_status) === "paid" || asString(check.data.status) === "complete";
  if (!paid) return { ok: true, message: "ainda nao pago" };
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.orders).orderBy(desc(schema.orders.id)).limit(500);
  const matches = (info: unknown): boolean => {
    if (typeof info !== "object" || info === null) return false;
    const r = info as Record<string, unknown>;
    if (r.stripeSessionId === sessionId || r.paymentId === sessionId) return true;
    if (Array.isArray(r.parts)) return r.parts.some((part) => matches(asRecord(part).info));
    return false;
  };
  const row = rows.find((r) => { try { return matches(JSON.parse(r.paymentInfo)); } catch { return false; } });
  if (!row) return { ok: true, message: "pedido nao encontrado; ignorado" };
  if (row.paymentStatus === "aprovado") return { ok: true, message: "ja aprovado" };
  let paymentInfo = row.paymentInfo; let allPaid = true;
  try {
    const parsed = JSON.parse(row.paymentInfo) as Record<string, unknown>;
    if (parsed.split === true && Array.isArray(parsed.parts)) {
      for (const part of parsed.parts as Array<Record<string, unknown>>) { const info = asRecord(part.info); if (info.stripeSessionId === sessionId || info.paymentId === sessionId) part.status = "aprovado"; }
      allPaid = (parsed.parts as Array<Record<string, unknown>>).every((part) => part.status === "aprovado");
      paymentInfo = JSON.stringify(parsed);
    }
  } catch { /* mantém info */ }
  const now = new Date(); let stages: Record<string, string> = {};
  try { stages = JSON.parse(row.stageTimestamps || "{}") as Record<string, string>; } catch { stages = {}; }
  if (allPaid && !stages.confirmado) stages.confirmado = now.toISOString();
  await db.update(schema.orders).set({ paymentInfo, paymentStatus: allPaid ? "aprovado" : row.paymentStatus, status: allPaid && row.status === "pendente" ? "confirmado" : row.status, stageTimestamps: JSON.stringify(stages) }).where(eq(schema.orders.id, row.id));
  if (allPaid) {
    const updated = { ...row, paymentInfo, paymentStatus: "aprovado", status: row.status === "pendente" ? "confirmado" : row.status, stageTimestamps: JSON.stringify(stages) };
    await recordPurchaseFunnelEvent(ctx, updated as OrderRow, s);
    notifyOrderPush(ctx, "paid", toOrder(updated as OrderRow));
  }
  ctx.invalidateQueries();
  return { ok: true, message: allPaid ? "pedido aprovado" : "parte aprovada" };
}
