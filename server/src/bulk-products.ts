// Cadastro em massa de produtos completos por nicho (2026-12-15, pedido
// do Flavio): produtos bastante procurados/vendidos no Brasil, com
// preço de venda pesquisado no mercado brasileiro em 15/12/2026
// (compareAt = preço cheio/de referência de mercado pesquisado),
// fotos reais do produto, características genéricas reais do tipo de
// produto, página em inglês e antes/depois montado só onde faz
// sentido. SEM avaliações: nenhuma avaliação real importável foi
// encontrada para estes produtos genéricos, e avaliação inventada
// não entra na loja — cada produto entra sem avaliações até o dono
// importar avaliações reais de uma página que as exponha.
// A semeadura (ensureBulkProductsSeeded em actions.ts) insere cada
// slug uma única vez, sem sobrescrever edição do dono; produto
// apagado pelo dono não volta (marcador de versão nas settings).
export type BulkProduct = {
  slug: string;
  category: string;
  title: string;
  subtitle: string;
  titleEn: string;
  subtitleEn: string;
  price: number;
  compareAt: number;
  specs: string[];
  specsEn: string[];
  variations: Array<string | { name: string; options: string[] }>;
  photos: string[];
  beforeAfter: { before: string; after: string } | null;
  rating?: string;
  reviewsCount?: number;
  reviews?: Array<{name:string;rating:number;body:string;bodyEn?:string;bodyEs?:string}>;
  videoUrl?: string;
  onlyVersion?: number;
};
export const BULK_CATALOG_VERSION = 12;
export const DEPILADOR_4EM1_UPDATE_2026_12_27 = {
  slug: "conjunto-de-depilador-eletrico-feminino-recarregavel-4-em-1",
  photos: [
    "https://dcdn-us.mitiendanube.com/stores/008/093/962/products/foto-presentacion-7f138ddb009b3d352417886496267042-1024-1024.webp",
    "https://iliossupply.com.au/cdn/shop/files/ilios-lady-02-vanity.jpg?v=1793167021&width=1024",
    "https://cdn.shopify.com/s/files/1/0962/9659/9857/files/aparador-pelos-feminino-4-em-1-swap-nuuva.webp?v=1789333241",
    "https://mononashop.cl/cdn/shop/files/depiladora-recargable-4-en-1-para-mujer-estudio.jpg?v=1792355249&width=1024",
    "https://media.falabella.com/falabellaPE/154864008_02/w=1500,h=1500,fit=cover",
    "https://www.revivicare.com/cdn/shop/files/Kit_de_Depilacao_Elegante_no_Banheiro.png?v=1790862379&width=1024",
    "https://ae-pic-a1.aliexpress-media.com/kf/Sa25d36f0ecbc4017847f9562d0f5ec91a.jpg",
    "https://ae-pic-a1.aliexpress-media.com/kf/S1786c74012e84500aebde4f372bd78fea.jpg",
    "https://lojamorela.com/cdn/shop/files/depilador-multifuncional-4-em-1-beneficios-loja-morela.webp?v=1774988240&width=1500",
    "https://lojamorela.com/cdn/shop/files/tecnologia-laminas-depilacao-corpo-loja-morela.webp?v=1774988309&width=1500",
    "https://lojamorela.com/cdn/shop/files/acessorios-depilador-feminino-completo-loja-morela.webp?v=1775067535&width=1500",
    "https://lojamorela.com/cdn/shop/files/resultado-pele-lisa-depilador-morela-loja-morela.webp?v=1774988334&width=1500",
  ],
  videoUrl: "https://www.youtube.com/shorts/VbpqU5h-nGk",
  // Avaliações reais expostas publicamente para o mesmo tipo de kit
  // 4 em 1. A fonte anonimiza autores, portanto nenhum nome é
  // inventado: a página mostra a nota agregada e os textos reais com
  // data, sem autor genérico.
  rating: "5.0",
  reviewsCount: 4,
  reviews: [
    { rating: 5, date: "2026-10-24", body: "Veio tudo certinho bonito só tenho que recomendar compra em gente.", bodyEn: "Everything arrived just right and beautiful. I can only recommend buying it, everyone.", bodyEs: "Llegó todo perfecto y bonito. Solo puedo recomendar la compra." },
    { rating: 5, date: "2026-11-17", body: "Amei, chegou super rápido, não estava com grandes expectativas mais atendeu super bem, não precisa de esforço para usar e portátil.", bodyEn: "I loved it. It arrived very fast, exceeded my expectations, takes no effort to use and is portable.", bodyEs: "Me encantó. Llegó muy rápido, superó mis expectativas, no requiere esfuerzo para usarlo y es portátil." },
    { rating: 5, date: "2026-12-04", body: "Produto excelente, recomendo a todos.", bodyEn: "Excellent product, I recommend it to everyone.", bodyEs: "Producto excelente, lo recomiendo a todos." },
    { rating: 5, date: "2026-11-18", body: "Ele depila bem, não precisa estar debaixo do chuveiro, o redondo tira pelos indesejados no buço e eu tirei os pelos do peito do meu marido, ele é ótimo. Valeu cada centavo.", bodyEn: "It removes hair well, you do not need to be in the shower, the round head removes unwanted upper-lip hair and I removed my husband's chest hair. It is great and worth every cent.", bodyEs: "Depila bien, no hace falta estar en la ducha, el cabezal redondo quita el vello del labio superior y le quité el vello del pecho a mi marido. Es excelente y vale cada centavo." },
  ],
};
export const NEW_PRODUCTS_2026_12_26: BulkProduct[] = [
 {"slug":"ventilador-lampada-de-teto-e27-com-controle","category":"casa-e-decoracao","title":"Ventilador Lâmpada de Teto E27 com LED e Controle Remoto","subtitle":"Rosqueia no lugar da lâmpada, sem obra: vento e luz no mesmo aparelho","titleEn":"E27 Ceiling Fan Light with LED and Remote Control","subtitleEn":"Screws in like a light bulb, no renovation: breeze and light in one","price":99.9,"compareAt":199.9,"rating":"4.6","reviewsCount":1935,"onlyVersion":5,"videoUrl":"https://www.youtube.com/shorts/vSwPhiNoyA8","reviews":[{"name":"Sandra","rating":5,"body":"Amei o produto. Para ambientes pequenos ele é muito eficiente, silencioso, vc consegue controlar a luz e a velocidade do vento, recomendo sim","bodyEn":"I loved the product. For small rooms it is very efficient and quiet; you can control the light and the fan speed. I do recommend it.","bodyEs":"Me encantó el producto. Para ambientes pequeños es muy eficiente y silencioso; puedes controlar la luz y la velocidad del viento. Sí lo recomiendo."},{"name":"Nanci","rating":5,"body":"Ótimo produto! Cumpre o que se propõe. O controle remoto tem várias opções de iluminação e ventilação disponíveis. Amei.","bodyEn":"Great product! It does what it promises. The remote control has several lighting and fan options. I loved it.","bodyEs":"¡Excelente producto! Cumple lo que promete. El control remoto tiene varias opciones de iluminación y ventilación. Me encantó."},{"name":"Maria","rating":5,"body":"bom eu gostei muito super indico","bodyEn":"Well, I liked it a lot, I highly recommend it.","bodyEs":"Bueno, me gustó mucho, lo recomiendo mucho."},{"name":"Iara","rating":5,"body":"Silêncio e refresca o ambiente, instalei no closet e ficou bem arejado.","bodyEn":"Quiet and it cools the room; I installed it in the closet and it became very airy.","bodyEs":"Silencioso y refresca el ambiente; lo instalé en el clóset y quedó muy ventilado."},{"name":"Altemir","rating":5,"body":"Ótimo produto, recomendo.","bodyEn":"Great product, I recommend it.","bodyEs":"Excelente producto, lo recomiendo."}],"specs":["Instalação no soquete E27, como uma lâmpada comum, sem fiação nova","Luz LED integrada com controle remoto","3 velocidades de vento para ajustar ao ambiente","Bivolt 127/220V, ideal para quarto, sala pequena e cozinha","Confira se o soquete do teto é E27 antes de instalar"],"specsEn":["Installs in an E27 socket like a regular bulb, no new wiring","Built-in LED light with remote control","3 fan speeds","Dual voltage 127/220V, ideal for bedrooms and small rooms","Check that the ceiling socket is E27 before installing"],"variations":["Branco"],"photos":["https://down-br.img.susercontent.com/file/sg-11134201-82590-mwev4lctm51ea4","https://images.tcdn.com.br/img/img_prod/798247/ventilador_de_teto_com_led_e_controle_remoto_e27_1_20260127160053_83037c68ded8.jpg","https://down-br.img.susercontent.com/file/br-11134207-7r98o-m4vw3vhhjb7p78","https://imgs.extra.com.br/1579742247/1xg.jpg","https://cdn.awsli.com.br/800x800/957/957734/produto/339555136/70a3dc9f9a3072987f9bd8ad0a4ad590-el1lcg3tjh.jpg","https://d5gag3xtge2og.cloudfront.net/producao/36227071/G/9cea6975_db49_4d29_a2c7_c6dd4291754d_1.png"],"beforeAfter":null},
 {"slug":"fatiador-de-legumes-16-em-1-mandolin-inox","category":"utensilios-de-cozinha","title":"Fatiador de Legumes 16 em 1 Mandolin com Lâminas de Inox","subtitle":"Corta, fatia, rala e pica em cubos com recipiente coletor","titleEn":"16-in-1 Vegetable Slicer Mandolin with Stainless Blades","subtitleEn":"Slices, dices, grates and chops with a collection container","price":69.9,"compareAt":119.9,"rating":"4.6","reviewsCount":11886,"onlyVersion":5,"videoUrl":"https://www.youtube.com/shorts/wWzvaEZkEv4","reviews":[{"name":"Isabela Braga","rating":5,"body":"Resistência: É a primeira vez que vou usar. Versatilidade: muita variedades. Chegou direitinho, recomendo.","bodyEn":"Sturdiness: it is my first time using it. Versatility: lots of variety. It arrived just right, I recommend it.","bodyEs":"Resistencia: es la primera vez que lo uso. Versatilidad: mucha variedad. Llegó perfecto, lo recomiendo."},{"name":"Alessandra Melo","rating":5,"body":"Resistência: parece ser resistente. Versatilidade: da pra cortar d tudo. Veio certinho as peças, parece ser bom. Chegou antes da data. Vamos testar.","bodyEn":"Sturdiness: it seems sturdy. Versatility: it can cut everything. All pieces came correctly and it looks good. It arrived early; now I will test it.","bodyEs":"Resistencia: parece resistente. Versatilidad: puede cortar de todo. Vinieron todas las piezas y parece bueno. Llegó antes de la fecha; ahora lo probaré."},{"name":"Alice Silva","rating":5,"body":"Resistência: boas. Versatilidade: muito bom. Entrega extremamente rápida. 2 dias de espera apenas, utensílio que não irei trocar por mais nada. Agradeço!","bodyEn":"Sturdiness: good. Versatility: very good. Extremely fast delivery, only two days. I would not trade this utensil for anything. Thank you!","bodyEs":"Resistencia: buena. Versatilidad: muy buena. Entrega extremadamente rápida, solo dos días. No cambiaría este utensilio por nada. ¡Gracias!"},{"name":"Alice Pereira","rating":5,"body":"O meu produto chegou, veio bem embalado com plástico bolha, já experimentei e é ótimo, vai me ajudar muito na cozinha, postagem super rápido e entrega tbm, produto maravilhoso.","bodyEn":"My product arrived well packed in bubble wrap. I already tried it and it is great; it will help me a lot in the kitchen. Wonderful product.","bodyEs":"Mi producto llegó bien embalado con plástico de burbujas. Ya lo probé y es excelente; me ayudará mucho en la cocina. Producto maravilloso."},{"name":"Talita Carvalho","rating":5,"body":"Resistência: boa. Gostei do produto, material bom, vários tipos d cortes, fácil manuseio, tudo certinho, chegou super rápido.","bodyEn":"Sturdiness: good. I liked the product, good material, several cut types, easy to handle and everything was just right.","bodyEs":"Resistencia: buena. Me gustó el producto, buen material, varios tipos de corte, fácil de manejar y todo perfecto."},{"name":"Larissa Batista","rating":5,"body":"Resistência: muito afiadas. Versatilidade: corta várias coisas e de várias formas. Chegou tudo certinho, dentro do prazo. Amei minha compra.","bodyEn":"Sturdiness: very sharp. Versatility: cuts many things in several ways. Everything arrived correctly and on time. I loved my purchase.","bodyEs":"Resistencia: muy afiladas. Versatilidad: corta muchas cosas de varias formas. Todo llegó perfecto y a tiempo. Me encantó la compra."}],"specs":["16 funções: cubos, fatias lisas e onduladas, tiras julienne e ralador","Lâminas intercambiáveis em aço inoxidável","Recipiente coletor transparente com cesto escorredor","Protetor de mãos e garfinho limpador de grades inclusos","Legumes muito duros devem ser pré-fatiados em rodelas antes de prensar"],"specsEn":["16 functions: dicing, slicing, julienne and grating","Interchangeable stainless steel blades","Transparent collection container with strainer basket","Hand guard and cleaning tool included","Pre-slice very hard vegetables before pressing"],"variations":["Cinza"],"photos":["https://down-br.img.susercontent.com/file/sg-11134201-7rdw2-mc2ixdy032zc21","https://down-br.img.susercontent.com/file/br-11134207-820lq-mshvwo7283yf9f","https://acheiutil.com/cortador_legumes_multifuncional_16_em_1_mandolin_inox.jpg","https://m.media-amazon.com/images/I/61jQkoygoWL._AC_SX569_.jpg","https://cdn.awsli.com.br/3000x3000/3034/3034759/produto/403088568/566c77d626c94bb8928fe065a3a50daf-r4jw6xvwui.jpg","https://http2.mlstatic.com/D_NQ_NP_2X_856048-MLB113927095070_072026-F.webp"],"beforeAfter":null},
 {"slug":"seladora-a-vacuo-automatica-bivolt-20-sacos","category":"utensilios-de-cozinha","title":"Seladora a Vácuo Automática Bivolt com 20 Sacos Gofrados","subtitle":"Tira o ar e sela carnes, legumes e marmitas para conservar por mais tempo","titleEn":"Automatic Vacuum Sealer Dual Voltage with 20 Bags","subtitleEn":"Removes air and seals meat, vegetables and meal prep to keep food longer","price":79.9,"compareAt":139.9,"rating":"5.0","reviewsCount":246,"onlyVersion":5,"videoUrl":"https://www.youtube.com/watch?v=y6acWj6P7JM","reviews":[{"name":"Mirela Taveira","rating":5,"body":"Perfeita essa seladora, chegou com 3 dias! Amei, super embalada e sem prática de usar.","bodyEn":"This sealer is perfect and arrived in three days. I loved it, very well packed and easy to use.","bodyEs":"Esta selladora es perfecta y llegó en tres días. Me encantó, muy bien embalada y fácil de usar."},{"name":"Maximiliano Gil","rating":5,"body":"Então, chegou minha seladora a vácuo! Confesso q apanhei um pouco para saber usá-la, tem q tirar a fita q proteje o arame selador, é só jeitinho, não força. Sobre ela, maravilhosa, selou e tirou todo o ar. Perfeita, espero q a durabilidade seja longa. Entrega rápida e bem embalada.","bodyEn":"My vacuum sealer arrived. I struggled a little to learn how to use it; you need to remove the tape protecting the sealing wire, gently and without forcing. It is wonderful, sealed and removed all the air. Perfect, and I hope it lasts a long time.","bodyEs":"Llegó mi selladora al vacío. Me costó un poco aprender a usarla; hay que retirar la cinta que protege el alambre sellador, con cuidado y sin forzar. Es maravillosa, selló y retiró todo el aire. Perfecta, espero que dure mucho."},{"name":"Thais Melo","rating":5,"body":"Muito bem embalado. Chegou no prazo. Agora é preciso testar e verificar. Acompanha embalagem plástica.","bodyEn":"Very well packed and arrived on time. Now I need to test and check it. It includes plastic packaging.","bodyEs":"Muy bien embalado y llegó a tiempo. Ahora hay que probarlo y verificarlo. Incluye embalaje plástico."},{"name":"Pâmela Ribeiro","rating":5,"body":"Entrega super rápida, produto de excelente qualidade.","bodyEn":"Super fast delivery and excellent product quality.","bodyEs":"Entrega súper rápida y producto de excelente calidad."},{"name":"Salomão Paiva","rating":5,"body":"No começo achei que a seladora não estava funcionando, mas na verdade era eu que não estava sabendo usar direito. A entrega foi super rápida, o produto chegou certinho e em perfeito estado. Ela sela bem e o sistema de vácuo é muito bom também.","bodyEn":"At first I thought the sealer was not working, but I was not using it correctly. It arrived in perfect condition. It seals well and the vacuum system is very good too.","bodyEs":"Al principio pensé que la selladora no funcionaba, pero era yo quien no sabía usarla bien. Llegó en perfecto estado. Sella bien y el sistema de vacío también es muy bueno."}],"specs":["Selagem com vácuo e sem vácuo, automática","Bivolt 127/220V, potência de 90W","Acompanha 20 sacos gofrados para começar a usar","Barra de selagem de 25 cm para porções do dia a dia","Use sacos gofrados próprios para vácuo; saco liso só para selagem simples"],"specsEn":["Automatic vacuum and seal-only modes","Dual voltage 127/220V, 90W","Includes 20 embossed bags","25 cm sealing bar for everyday portions","Use embossed vacuum bags; smooth bags only for simple sealing"],"variations":["Preto"],"photos":["https://down-br.img.susercontent.com/file/br-11134207-7r98o-ll2tzfbg0ar65a","https://http2.mlstatic.com/D_NQ_NP_858111-MLA121416176029_112026-O.webp","https://product-hub-prd.madeiramadeira.com.br/956174553/images/864ed321-03db-4edf-b2c9-ea17fd75e0fd63ea6d7d7e1b81f22220dc555.jpeg","https://down-br.img.susercontent.com/file/br-11134207-7r98q-lmqs700pakvfea","https://imgs.casasbahia.com.br/1580149163/1xg.jpg","https://down-br.img.susercontent.com/file/sg-11134201-7qvdv-lgtr10mglwrz0e"],"beforeAfter":null},
];
export const BULK_PRODUCTS: BulkProduct[] = [
 {
  "beforeAfter": {
   "after": "https://media.bio.site/sites/d202f2e0-ad14-4594-aa50-d3e69ea77c28/drafts/LNXn5KM2z2eAzHg8ApXqH6.webp",
   "before": "https://reinata.com.br/site/views/_data/product/polpa-de-alho-1646056232.jpg"
  },
  "category": "utensilios-de-cozinha",
  "compareAt": 119.9,
  "photos": [
   "https://media.bio.site/sites/d202f2e0-ad14-4594-aa50-d3e69ea77c28/drafts/LNXn5KM2z2eAzHg8ApXqH6.webp",
   "https://down-br.img.susercontent.com/file/br-11134207-7r98r-llxu7pnpleejf8",
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-lx2n54bq8luac6"
  ],
  "price": 69.9,
  "slug": "mini-processador-de-alimentos-eletrico-recarregavel-usb",
  "specs": [
   "Recarregável via cabo USB, sem precisar de tomada durante o uso",
   "Lâminas em aço inoxidável para picar alho, cebola, ervas e temperos",
   "Copo transparente removível, fácil de lavar",
   "Acionamento por botão, com um toque",
   "Tamanho compacto, ideal para porções do dia a dia"
  ],
  "specsEn": [
   "USB rechargeable, no outlet needed while in use",
   "Stainless steel blades for garlic, onion, herbs and seasonings",
   "Removable transparent bowl, easy to wash",
   "One-touch button operation",
   "Compact size, ideal for everyday portions"
  ],
  "subtitle": "Pica alho, cebola e temperos em segundos, sem fio",
  "subtitleEn": "Chops garlic, onion and seasonings in seconds, cordless",
  "title": "Mini Processador de Alimentos Elétrico Recarregável USB",
  "titleEn": "USB Rechargeable Electric Mini Food Processor",
  "variations": [
   "Branco",
   "Verde"
  ]
 },
 {
  "beforeAfter": null,
  "category": "utensilios-de-cozinha",
  "compareAt": 149.9,
  "photos": [
   "https://www.guiadosbrindes.com.br/brindes/uploads/produtos/grande/spot/94679_107.webp",
   "https://www.marcopromocional.com.br/image/cache/catalog/brindes/garrafa-1l-em-inox-personalizada-sp94679%20_4_-700x700.jpg",
   "https://somarcascdn.azureedge.net/upload/imagens_site_v4/g/_17041.webp"
  ],
  "price": 89.9,
  "slug": "garrafa-termica-aco-inox-1-litro",
  "specs": [
   "Capacidade de 1 litro (1000 ml)",
   "Corpo em aço inoxidável com parede dupla e isolamento a vácuo",
   "Tampa com vedação para ajudar a evitar vazamentos",
   "Boca larga, facilita colocar gelo e limpar",
   "Serve para água, café, chá e outras bebidas"
  ],
  "specsEn": [
   "1 liter (1000 ml) capacity",
   "Stainless steel body with double-wall vacuum insulation",
   "Sealed lid to help prevent leaks",
   "Wide mouth, easy to add ice and clean",
   "Suitable for water, coffee, tea and other drinks"
  ],
  "subtitle": "Parede dupla a vácuo para bebidas quentes ou geladas",
  "subtitleEn": "Double-wall vacuum insulation for hot or cold drinks",
  "title": "Garrafa Térmica de Aço Inox 1 Litro",
  "titleEn": "Stainless Steel Thermal Bottle 1 Liter",
  "variations": [
   "Inox",
   "Preto"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://minhacozinhaideal.com/wp-content/uploads/2026/06/despensa-organizada-armario-completo-categoria-640x800.jpg",
   "before": "https://advideolab.com/media/posters/ba-pantry-before.webp"
  },
  "category": "utensilios-de-cozinha",
  "compareAt": 139.9,
  "photos": [
   "https://www.ofertinha.com.br/wp-content/uploads/2026/05/3252d352d-414x350.png",
   "https://media.bio.site/sites/d768871b-d451-44e3-bd95-7782325ed14d/3SvkTdz5tLTg3q7fpKkEjd.webp",
   "https://www.ofertinha.com.br/wp-content/uploads/2026/02/d3fx3x3cv-414x350.png"
  ],
  "price": 89.9,
  "slug": "kit-potes-hermeticos-para-mantimentos",
  "specs": [
   "Tampas com vedação hermética para proteger os mantimentos",
   "Corpo transparente para ver o conteúdo sem abrir",
   "Tamanhos variados para diferentes alimentos secos",
   "Formato que aproveita o espaço da prateleira e do armário",
   "Indicado para grãos, massas, café, açúcar e temperos"
  ],
  "specsEn": [
   "Airtight sealed lids to protect stored food",
   "Transparent body to see contents without opening",
   "Assorted sizes for different dry foods",
   "Shape that makes good use of shelf and cabinet space",
   "Suitable for grains, pasta, coffee, sugar and spices"
  ],
  "subtitle": "Organize arroz, feijão, café e grãos na despensa",
  "subtitleEn": "Organize rice, beans, coffee and grains in the pantry",
  "title": "Kit de Potes Herméticos para Mantimentos",
  "titleEn": "Airtight Food Storage Container Set",
  "variations": [
   "Tampa de bambu",
   "Tampa de inox"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://cdn.shopify.com/s/files/1/0706/4528/5166/files/S01-beneficio-zero-bagunca.png",
   "before": "https://institutogomesdeamorim.com.br/arte/emagrecimento.jpg"
  },
  "category": "utensilios-de-cozinha",
  "compareAt": 129.9,
  "photos": [
   "https://images.tcdn.com.br/img/img_prod/1384222/picador_de_legumes_picador_de_cebola_fatiador_mandolina_profissional_10_em_1_picador_de_alimentos_mu_50111_1_79325d03fe3f25d2b831e834cf08d60a.jpg",
   "https://clique-ofertas.vercel.app/produtos/cortador-legumes.png",
   "https://media.adeo.com/mkp/3791a241fce410d50ffc2fd3ab7fca7f/media.jpg"
  ],
  "price": 79.9,
  "slug": "cortador-de-legumes-multifuncional-com-recipiente",
  "specs": [
   "Lâminas intercambiáveis em aço inoxidável para fatiar, ralar e picar",
   "Recipiente coletor transparente que mantém a bancada limpa",
   "Protetor de mãos para uso mais seguro",
   "Base antiderrapante para maior estabilidade",
   "Peças desmontáveis para facilitar a limpeza"
  ],
  "specsEn": [
   "Interchangeable stainless steel blades to slice, grate and dice",
   "Transparent collection container keeps the counter clean",
   "Hand guard for safer use",
   "Non-slip base for extra stability",
   "Detachable parts for easy cleaning"
  ],
  "subtitle": "Fatia, rala e pica com lâminas intercambiáveis",
  "subtitleEn": "Slices, grates and dices with interchangeable blades",
  "title": "Cortador de Legumes Multifuncional com Recipiente",
  "titleEn": "Multifunctional Vegetable Chopper with Container",
  "variations": [
   "Preto",
   "Verde"
  ]
 },
 {
  "beforeAfter": null,
  "category": "utensilios-de-cozinha",
  "compareAt": 79.9,
  "photos": [
   "https://dcdn-us.mitiendanube.com/stores/877/534/products/1000x1000-balanza3-77bb89f8b91bdcc9dd17876058120690-1024-1024.webp",
   "https://static.itdg.com.br/images/auto-auto/bd19334e500305a5af970fd8ec6fdea1/b.jpg",
   "https://cdn.leroymerlin.com.br/products/balanca_alimentos_dieta_nutricao_bariatrica_inox_10kg_1569988490_1a60_original.jpg"
  ],
  "price": 49.9,
  "slug": "balanca-digital-de-cozinha-de-precisao",
  "specs": [
   "Capacidade de até 10 kg com graduação de 1 em 1 grama",
   "Visor digital LCD de fácil leitura",
   "Função tara para descontar o peso do recipiente",
   "Conversão de unidades de medida",
   "Desligamento automático para economizar bateria"
  ],
  "specsEn": [
   "Up to 10 kg capacity with 1-gram graduation",
   "Easy-to-read LCD digital display",
   "Tare function to subtract container weight",
   "Unit conversion",
   "Auto shut-off to save battery"
  ],
  "subtitle": "Pese ingredientes com graduação de 1 grama",
  "subtitleEn": "Weigh ingredients with 1-gram graduation",
  "title": "Balança Digital de Cozinha de Precisão",
  "titleEn": "Precision Digital Kitchen Scale",
  "variations": [
   "Branco",
   "Inox"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://clickyhub.com.br/wp-content/uploads/2026/07/legumes-821x1024.png",
   "before": "https://shoponlinebauru.com.br/wp-content/uploads/2025/02/plastico.jpg"
  },
  "category": "utensilios-de-cozinha",
  "compareAt": 149.9,
  "photos": [
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-m28icv518sj5ff_tn.webp",
   "https://img-edg.joomcdn.net/907a9137cc40b778e3e10f52de70cfacafded7d6_original.jpeg",
   "https://m.media-amazon.com/images/I/714hjUSytGL.jpg"
  ],
  "price": 89.9,
  "slug": "seladora-a-vacuo-portatil-para-alimentos",
  "specs": [
   "Retira o ar e sela a embalagem em uma única operação",
   "Compatível com sacos próprios para selagem a vácuo",
   "Formato compacto de bancada, fácil de guardar",
   "Indicada para carnes, legumes, grãos e outros alimentos",
   "Ajuda a organizar porções no freezer e na geladeira"
  ],
  "specsEn": [
   "Removes air and seals the bag in a single operation",
   "Compatible with vacuum-sealer bags",
   "Compact countertop design, easy to store",
   "Suitable for meats, vegetables, grains and other foods",
   "Helps organize portions in the freezer and fridge"
  ],
  "subtitle": "Embala a vácuo para organizar freezer e geladeira",
  "subtitleEn": "Vacuum-packs food to organize freezer and fridge",
  "title": "Seladora a Vácuo Portátil para Alimentos",
  "titleEn": "Portable Vacuum Sealer for Food",
  "variations": [
   "Preto",
   "Branco"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://grjlslbn8q6l.compat.objectstorage.sa-saopaulo-1.oraclecloud.com/testeipravoce/94edcd0c-2821-4cc1-a424-6baa3e9043e6/porta-condimentos-temperos-giratorio-9-potes-de-vidro-6.webp",
   "before": "https://clubedecasa.com.br/wp-content/uploads/2026/06/Gaveta-de-cozinha-cheia-de-potes-e-pacotes-de-temperos-480x270.webp"
  },
  "category": "utensilios-de-cozinha",
  "compareAt": 149.9,
  "photos": [
   "https://cdn.awsli.com.br/800x800/19/19830/produto/32933535/1904c3d2f7.jpg",
   "https://product-hub-prd.madeiramadeira.com.br/590403664/images/11c5e5ce-2229-47b5-8b6a-49f589639dbd66837296feccc6580cmRXbreB.jpeg",
   "https://down-br.img.susercontent.com/file/br-11134207-7qukw-ljbfr3igkbp18f"
  ],
  "price": 99.9,
  "slug": "organizador-giratorio-para-temperos",
  "specs": [
   "Base giratória de 360° para alcançar todos os potes",
   "Potes de vidro transparente para identificar cada tempero",
   "Tampas com dosador para servir sem desperdício",
   "Estrutura compacta para bancada ou armário",
   "Mantém os condimentos organizados e à vista"
  ],
  "specsEn": [
   "360° rotating base to reach every jar",
   "Transparent glass jars to identify each spice",
   "Shaker lids for serving without waste",
   "Compact structure for countertop or cabinet",
   "Keeps seasonings organized and visible"
  ],
  "subtitle": "Base 360° com potes de vidro sempre à mão",
  "subtitleEn": "360° base with glass jars always within reach",
  "title": "Organizador Giratório para Temperos",
  "titleEn": "Rotating Spice Organizer",
  "variations": [
   "Inox",
   "Preto"
  ]
 },
 {
  "beforeAfter": null,
  "category": "eletronicos",
  "compareAt": 149.9,
  "photos": [
   "https://ajg.im/img/produtos/3/Fone-de-Ouvido-Bluetooth-modelo-Earbud-com-estojo-de-recarga-38798d4-1695986443.jpg",
   "https://bidoro.pt/wp-content/uploads/2026/05/E126X3526_paste_1779124798416_0.jpg",
   "https://www.qgbrindes.com.br/storage/products/QG2169-fone-de-ouvido-bluetooth-para-brindes-Branco-8021.jpg"
  ],
  "price": 89.9,
  "slug": "fone-de-ouvido-bluetooth-sem-fio-com-estojo-de-carga",
  "specs": [
   "Conexão Bluetooth com pareamento automático ao abrir o estojo",
   "Estojo de carga portátil com cargas adicionais",
   "Microfone integrado para chamadas",
   "Ponteiras de silicone em tamanhos diferentes",
   "Formato intra-auricular leve para o dia a dia"
  ],
  "specsEn": [
   "Bluetooth connection with auto pairing when opening the case",
   "Portable charging case with extra charges",
   "Built-in microphone for calls",
   "Silicone ear tips in different sizes",
   "Lightweight in-ear design for everyday use"
  ],
  "subtitle": "Pareamento automático e microfone integrado",
  "subtitleEn": "Auto pairing and built-in microphone",
  "title": "Fone de Ouvido Bluetooth Sem Fio com Estojo de Carga",
  "titleEn": "Wireless Bluetooth Earbuds with Charging Case",
  "variations": [
   "Branco",
   "Preto"
  ]
 },
 {
  "beforeAfter": null,
  "category": "eletronicos",
  "compareAt": 249.9,
  "photos": [
   "https://ubmalepkevqlasbrqmsk.supabase.co/storage/v1/object/public/fotos/produto_43391_11-09-53imagem.jpg",
   "https://images.nexusapp.co/assets/2a/76/32/178373442.jpg",
   "https://product-data.raiadrogasil.io/images/16133426.webp"
  ],
  "price": 149.9,
  "slug": "relogio-inteligente-smartwatch-monitoramento-atividades",
  "specs": [
   "Tela sensível ao toque com mostradores personalizáveis",
   "Registro de passos, distância e atividades do dia",
   "Modos de esporte para acompanhar os treinos",
   "Notificações de chamadas e mensagens do celular",
   "Pulseira de silicone confortável e trocável"
  ],
  "specsEn": [
   "Touch screen with customizable watch faces",
   "Tracks steps, distance and daily activities",
   "Sport modes to follow your workouts",
   "Call and message notifications from your phone",
   "Comfortable, replaceable silicone strap"
  ],
  "subtitle": "Notificações, modos de esporte e tela sensível ao toque",
  "subtitleEn": "Notifications, sport modes and touch screen",
  "title": "Relógio Inteligente Smartwatch com Monitoramento de Atividades",
  "titleEn": "Smartwatch with Activity Tracking",
  "variations": [
   "Preto",
   "Branco"
  ]
 },
 {
  "beforeAfter": null,
  "category": "eletronicos",
  "compareAt": 129.9,
  "photos": [
   "https://product-hub-prd.madeiramadeira.com.br/655836786/images/3eb47dd0-a6ca-4894-91ad-e4abfb3929a9gpowerb5747120200831173435.jpg",
   "https://www.crossbrindes.com.br/image/cache/catalog/products_2025/Power-Bank-10-000mAh-com-Indicador-LED-22932d2-1744809736-422x422.jpg",
   "https://product-hub-prd.madeiramadeira.com.br/20341291/images/2804d24d-4946-4d19-9b17-7c65e8985b67d80e041acc3393c83ebb016cea.jpg"
  ],
  "price": 79.9,
  "slug": "carregador-portatil-power-bank-10000mah",
  "specs": [
   "Capacidade de 10000mAh para recarregar o celular mais de uma vez",
   "Indicador de carga para acompanhar o nível da bateria",
   "Saídas USB para carregar dispositivos compatíveis",
   "Formato compacto para bolsa, mochila ou bolso",
   "Proteções contra sobrecarga e curto-circuito"
  ],
  "specsEn": [
   "10000mAh capacity to recharge your phone more than once",
   "Charge indicator to check battery level",
   "USB outputs for compatible devices",
   "Compact design for bag, backpack or pocket",
   "Overcharge and short-circuit protection"
  ],
  "subtitle": "Energia extra para o celular onde você estiver",
  "subtitleEn": "Extra power for your phone wherever you are",
  "title": "Carregador Portátil Power Bank 10000mAh",
  "titleEn": "10000mAh Portable Power Bank Charger",
  "variations": [
   "Branco",
   "Preto"
  ]
 },
 {
  "beforeAfter": null,
  "category": "eletronicos",
  "compareAt": 69.9,
  "photos": [
   "https://lojascarisma.com.br/uploads/produto_fotos_webp/2_20250512113826015335_190.webp",
   "https://down-br.img.susercontent.com/file/sg-11134201-7rcbv-lr632owyqvgi52_tn.webp",
   "https://fnac.com.br/wp-content/uploads/2023/04/suporte-para-celular-veicular-magnetico-360-frete-gratis-cinza-572-791-450x450.jpg"
  ],
  "price": 39.9,
  "slug": "suporte-magnetico-de-celular-para-carro",
  "specs": [
   "Fixação magnética para prender e soltar o celular com uma mão",
   "Rotação de 360° para usar na vertical ou na horizontal",
   "Compatível com a maioria dos smartphones",
   "Design compacto que não bloqueia a visão do motorista",
   "Acompanha placa metálica para fixar no aparelho ou na capinha"
  ],
  "specsEn": [
   "Magnetic hold to attach and remove the phone with one hand",
   "360° rotation for portrait or landscape use",
   "Compatible with most smartphones",
   "Compact design that does not block the driver's view",
   "Includes metal plate for the phone or case"
  ],
  "subtitle": "Fixação por ímã e rotação de 360° para o GPS",
  "subtitleEn": "Magnetic hold and 360° rotation for GPS",
  "title": "Suporte Magnético de Celular para Carro",
  "titleEn": "Magnetic Car Phone Mount",
  "variations": [
   "Preto",
   "Prata"
  ]
 },
 {
  "beforeAfter": null,
  "category": "eletronicos",
  "compareAt": 249.9,
  "photos": [
   "https://www.cdncloud.com.br/content/interfaces/cms/userfiles/pacotes_spotgifts/pack_202403041042432189/adicionais/perry-caixa-de-som-com-microfone-7200-adic.jpg",
   "https://www.batolligifts.com.br/image/cache/catalog/brindes/caixa-de-som-bluetooth-tws-personalizada-para-brindes-xb08003-(2)-510x510.jpg",
   "https://www.sitedebrindes.com/wp-content/uploads/2015/06/caixas-som-personalizada-preta.jpg"
  ],
  "price": 149.9,
  "slug": "caixa-de-som-bluetooth-portatil-resistente-a-respingos",
  "specs": [
   "Conexão Bluetooth para celular, tablet e computador",
   "Resistente a respingos de água para uso no dia a dia",
   "Bateria recarregável via cabo USB",
   "Botões de controle de volume e reprodução no aparelho",
   "Formato portátil, fácil de transportar"
  ],
  "specsEn": [
   "Bluetooth connection for phone, tablet and computer",
   "Splash-resistant for everyday use",
   "USB rechargeable battery",
   "On-device volume and playback controls",
   "Portable design, easy to carry"
  ],
  "subtitle": "Som sem fio para casa, quintal e passeios",
  "subtitleEn": "Wireless sound for home, backyard and trips",
  "title": "Caixa de Som Bluetooth Portátil à Prova de Respingos",
  "titleEn": "Splash-Resistant Portable Bluetooth Speaker",
  "variations": [
   "Preto",
   "Cinza"
  ]
 },
 {
  "beforeAfter": null,
  "category": "eletronicos",
  "compareAt": 49.9,
  "photos": [
   "https://sklep-img.poczta-polska.pl/public/public/media/6b/74/81/1772094958/baselinker_5904238721391_20260226080603533.webp",
   "https://imagens.smbstore.com.br/empresa_61529/t_4939e54f32dd13a.png",
   "https://jatc.pt/wp-content/uploads/2026/04/imagem_2026-04-20_091733031.png"
  ],
  "price": 29.9,
  "slug": "cabo-carregador-rapido-usb-c-reforcado",
  "specs": [
   "Conectores USB-C nas duas pontas",
   "Suporta carregamento rápido em aparelhos compatíveis",
   "Revestimento trançado reforçado contra dobras",
   "Também transfere dados entre celular e computador",
   "Pontas reforçadas para maior durabilidade"
  ],
  "specsEn": [
   "USB-C connectors on both ends",
   "Supports fast charging on compatible devices",
   "Reinforced braided coating against bending",
   "Also transfers data between phone and computer",
   "Reinforced ends for extra durability"
  ],
  "subtitle": "Revestimento trançado contra dobras e desgaste",
  "subtitleEn": "Braided coating against bending and wear",
  "title": "Cabo Carregador Rápido USB-C Reforçado",
  "titleEn": "Reinforced USB-C Fast Charging Cable",
  "variations": [
   "1 metro",
   "2 metros"
  ]
 },
 {
  "beforeAfter": null,
  "category": "eletronicos",
  "compareAt": 89.9,
  "photos": [
   "https://down-br.img.susercontent.com/file/br-11134201-23020-k8a5ur6nvnnv44_tn",
   "https://centralsuportes.cdn.magazord.com.br/img/2023/11/produto/3383/suporte-articulado-de-mesa-para-celular-tablet-ipad-47-a-129-tbm2w-2.jpg",
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-lw76kokt0nsm7d"
  ],
  "price": 49.9,
  "slug": "suporte-articulado-celular-tablet-para-mesa",
  "specs": [
   "Braço articulado com ajuste de altura e ângulo",
   "Compatível com celulares e tablets de tamanhos variados",
   "Base estável para mesa ou bancada",
   "Apoios com proteção antiderrapante para o aparelho",
   "Dobrável para guardar e transportar"
  ],
  "specsEn": [
   "Articulated arm with height and angle adjustment",
   "Compatible with phones and tablets of various sizes",
   "Stable base for desk or countertop",
   "Non-slip protective pads for the device",
   "Foldable for storage and transport"
  ],
  "subtitle": "Ângulo ajustável para vídeos, aulas e chamadas",
  "subtitleEn": "Adjustable angle for videos, classes and calls",
  "title": "Suporte Articulado de Celular e Tablet para Mesa",
  "titleEn": "Articulated Desk Stand for Phone and Tablet",
  "variations": [
   "Branco",
   "Preto"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://inthewash.co.uk/wp-content/uploads/2023/12/vacuum-cleaner-on-hardwood-floor.jpg",
   "before": "https://doctorclean.com.sg/wp-content/uploads/2026/08/Food-crumbs-and-accumulated-dust-on-a-wooden-floor.jpg"
  },
  "category": "casa-e-decoracao",
  "compareAt": 249.9,
  "photos": [
   "https://ae04.alicdn.com/kf/S48be859b753b432ab018fccf860e619dz.jpg",
   "https://i.ebayimg.com/images/g/Hi4AAOSwFQVl-klI/s-l1600.jpg",
   "https://img.grofrom.com/great/8c475a65f912c552b90849d13b909a64.webp"
  ],
  "price": 149.9,
  "slug": "aspirador-de-po-portatil-sem-fio-recarregavel",
  "specs": [
   "Sem fio, com bateria recarregável via cabo USB",
   "Reservatório de pó removível e lavável",
   "Filtro reutilizável, fácil de limpar",
   "Bicos intercambiáveis para cantos, estofados e frestas",
   "Leve e compacto, ideal para casa, carro e escritório"
  ],
  "specsEn": [
   "Cordless, with USB-rechargeable battery",
   "Removable, washable dust container",
   "Reusable filter, easy to clean",
   "Interchangeable nozzles for corners, upholstery and crevices",
   "Lightweight and compact, ideal for home, car and office"
  ],
  "subtitle": "Limpeza rápida da casa e do carro, sem fio e sem esforço",
  "subtitleEn": "Quick cleaning for home and car, cordless and effortless",
  "title": "Aspirador de Pó Portátil Sem Fio Recarregável",
  "titleEn": "Cordless Rechargeable Handheld Vacuum Cleaner",
  "variations": [
   "Preto",
   "Branco"
  ]
 },
 {
  "beforeAfter": null,
  "category": "casa-e-decoracao",
  "compareAt": 199.9,
  "photos": [
   "https://cpimg.tistatic.com/10082476/b/4/Ultrasonic-Aromatherapy-Humidifier-USB-Desktops.jpg",
   "https://www.buyouright.com/uploads/images/20230629/4e85e53ca36c4bb94e75741d481bce1e.jpg",
   "https://d3v6nf0h4ecpfv.cloudfront.net/wp-content/uploads/2025/01/01033858/img_alibaba_1735673906_1.jpeg"
  ],
  "price": 119.9,
  "slug": "umidificador-aromatizador-de-ar-ultrassonico",
  "specs": [
   "Tecnologia ultrassônica com névoa fria e silenciosa",
   "Compatível com essências e óleos aromáticos à base de água",
   "Luz LED decorativa com troca de cores",
   "Reservatório de fácil abastecimento e limpeza",
   "Desligamento automático quando a água acaba"
  ],
  "specsEn": [
   "Ultrasonic technology with quiet cool mist",
   "Compatible with water-based essences and aromatic oils",
   "Decorative LED light with color changing",
   "Easy-to-fill and easy-to-clean tank",
   "Automatic shut-off when water runs out"
  ],
  "subtitle": "Névoa fria e aroma agradável para o quarto e a sala",
  "subtitleEn": "Cool mist and pleasant scent for bedroom and living room",
  "title": "Umidificador e Aromatizador de Ar Ultrassônico",
  "titleEn": "Ultrasonic Air Humidifier and Aroma Diffuser",
  "variations": [
   "Branco",
   "Amadeirado"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://cdn.youcan.shop/stores/b79afed09a796be522901a815c6a78fc/others/BbVA4LqStkkSwiAroCjxrQq3Fr89i9orwKBeqiVL.png",
   "before": "https://media.lostateminor.com/wp-content/uploads/2026/03/Modern-White-Master-Bedroom-1.jpg"
  },
  "category": "casa-e-decoracao",
  "compareAt": 99.9,
  "photos": [
   "https://alexnld.com/wp-content/uploads/2023/01/fa04267c-1df9-4f0f-b7c5-8c402aca9f64-10937159.jpg",
   "https://down-sg.img.susercontent.com/file/144a9cacd32fcf252a258a7147eda9a9",
   "https://static.loombard.pl/library/2026/8/12/10/vA6dWHsdJYifYgCFqMdVwINvwTlUZDIzxhHgJfcN.webp"
  ],
  "price": 59.9,
  "slug": "fita-de-led-rgb-com-controle-remoto",
  "specs": [
   "Rolo de 5 metros com adesivo para fixação",
   "Controle remoto para cores, brilho e efeitos",
   "Várias cores e modos de iluminação (fixo, piscando e transição)",
   "Pode ser cortada nos pontos indicados para ajustar ao espaço",
   "Acompanha fonte de alimentação bivolt"
  ],
  "specsEn": [
   "5-meter roll with adhesive backing",
   "Remote control for colors, brightness and effects",
   "Multiple colors and lighting modes (steady, flashing and fading)",
   "Can be cut at marked points to fit your space",
   "Includes dual-voltage power supply"
  ],
  "subtitle": "Iluminação colorida para quarto, sala, TV e setup",
  "subtitleEn": "Colorful lighting for bedroom, living room, TV and setup",
  "title": "Fita de LED RGB com Controle Remoto",
  "titleEn": "RGB LED Strip Lights with Remote Control",
  "variations": [
   "5 metros",
   "10 metros"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://img.joomcdn.net/9ac91cb4cc50250e397891b855ac52eb722596b1_original.jpeg",
   "before": "https://sundayflat.com/wp-content/uploads/2025/01/Disorganization-persists-even-in-larger-spaces-wit_c.jpg"
  },
  "category": "casa-e-decoracao",
  "compareAt": 219.9,
  "photos": [
   "https://5.imimg.com/data5/SELLER/Default/2022/9/LI/PK/KA/5858758/portable-foldable-wardrobe-88170--1000x1000.jpg",
   "https://m.media-amazon.com/images/I/61XCkltL8+L.jpg",
   "https://m.media-amazon.com/images/I/71MD-JKpG5L.jpg"
  ],
  "price": 129.9,
  "slug": "organizador-dobravel-para-guarda-roupa",
  "specs": [
   "Estrutura desmontável e dobrável para guardar quando não usar",
   "Prateleiras para roupas dobradas, caixas e acessórios",
   "Cabideiro para pendurar camisas, vestidos e casacos",
   "Capa de tecido com abertura frontal que protege da poeira",
   "Montagem simples, sem ferramentas"
  ],
  "specsEn": [
   "Detachable, foldable frame for storage when not in use",
   "Shelves for folded clothes, boxes and accessories",
   "Hanging rail for shirts, dresses and coats",
   "Fabric cover with front opening that protects from dust",
   "Simple assembly, no tools required"
  ],
  "subtitle": "Prateleiras e cabideiro para organizar roupas em pouco espaço",
  "subtitleEn": "Shelves and hanging rail to organize clothes in little space",
  "title": "Organizador Dobrável para Guarda-Roupa",
  "titleEn": "Foldable Wardrobe Clothes Organizer",
  "variations": [
   "Cinza",
   "Azul"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://decorfull.com/wp-content/uploads/2026/07/blackout-curtains-bedroom-sleep-hero-1.jpeg",
   "before": "https://i.pinimg.com/736x/cd/5d/ce/cd5dce7217ce5cc6a6f6c40ef2f8a14e.jpg"
  },
  "category": "casa-e-decoracao",
  "compareAt": 229.9,
  "photos": [
   "https://m.media-amazon.com/images/I/41FIw6z5cfL._SL500_.jpg",
   "https://m.media-amazon.com/images/I/81JFm-B8L4L._AC_SL1500_.jpg",
   "https://i.pinimg.com/474x/cf/91/ae/cf91aeb5ffd765b1cf83b4b220c1635c.jpg"
  ],
  "price": 139.9,
  "slug": "cortina-blackout-corta-luz",
  "specs": [
   "Tecido blackout que reduz fortemente a entrada de luz",
   "Ilhoses para instalação fácil em varão comum",
   "Ajuda a manter a privacidade do ambiente",
   "Caimento elegante para quarto e sala",
   "Fácil de lavar e de manter"
  ],
  "specsEn": [
   "Blackout fabric that strongly reduces incoming light",
   "Grommets for easy installation on a standard rod",
   "Helps maintain room privacy",
   "Elegant drape for bedroom and living room",
   "Easy to wash and maintain"
  ],
  "subtitle": "Quarto mais escuro e privativo, de dia e de noite",
  "subtitleEn": "A darker, more private room, day and night",
  "title": "Cortina Blackout Corta-Luz",
  "titleEn": "Blackout Light-Blocking Curtain",
  "variations": [
   "Cinza",
   "Bege"
  ]
 },
 {
  "beforeAfter": null,
  "category": "casa-e-decoracao",
  "compareAt": 139.9,
  "photos": [
   "https://m.media-amazon.com/images/I/71b7FdrzUjL.jpg",
   "https://m.media-amazon.com/images/I/41d+omcXL7L.jpg",
   "https://m.media-amazon.com/images/I/913JJrHozmL.jpg"
  ],
  "price": 79.9,
  "slug": "jogo-de-lencol-de-microfibra-casal",
  "specs": [
   "Tecido de microfibra macio ao toque",
   "Lençol de baixo com elástico para melhor ajuste ao colchão",
   "Acompanha fronhas combinando com o jogo",
   "Secagem rápida e pouca necessidade de passar",
   "Cores firmes que resistem às lavagens"
  ],
  "specsEn": [
   "Soft-touch microfiber fabric",
   "Fitted sheet with elastic for a better mattress fit",
   "Includes matching pillowcases",
   "Quick drying and low ironing needs",
   "Colorfast fabric that withstands washing"
  ],
  "subtitle": "Toque macio, secagem rápida e cama sempre arrumada",
  "subtitleEn": "Soft touch, quick drying and a neatly made bed",
  "title": "Jogo de Lençol de Microfibra Casal",
  "titleEn": "Microfiber Double Bed Sheet Set",
  "variations": [
   "Cinza",
   "Azul"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://cdn.prod.website-files.com/65e3533d9c78c7ed6f9b1f55/6a1a9007795b8c09dafe30af_best-way-to-clean-tile-floors-floor-cleaning.jpeg",
   "before": "https://cdn.shopify.com/s/files/1/0776/5206/6581/files/ac5abd9b-image-9.jpg"
  },
  "category": "casa-e-decoracao",
  "compareAt": 149.9,
  "photos": [
   "https://media.s-bol.com/mPNnV0LnnLLA/JO0Qqg/550x550.jpg",
   "https://m.media-amazon.com/images/I/61lMsJM5ywL._SL1500_.jpg",
   "https://telemarketbg.com/wp-content/uploads/2016/12/000123._new-magic-spin-mop-stainless-steel-rotating-spin-360-degrees-floor-cleaner-600x522.jpg"
  ],
  "price": 89.9,
  "slug": "mop-giratorio-com-balde-e-centrifuga",
  "specs": [
   "Balde com centrífuga que torce o refil por rotação",
   "Cabeça giratória de 360° para alcançar cantos e embaixo de móveis",
   "Refil de microfibra lavável e reutilizável",
   "Cabo extensível com ajuste de altura",
   "Indicado para pisos frios, laminados e madeira selada"
  ],
  "specsEn": [
   "Bucket with centrifuge that wrings the mop head by spinning",
   "360° rotating head to reach corners and under furniture",
   "Washable, reusable microfiber mop head",
   "Extendable handle with height adjustment",
   "Suitable for tile, laminate and sealed wood floors"
  ],
  "subtitle": "Lava e torce o refil sem molhar as mãos",
  "subtitleEn": "Washes and wrings the mop head without wetting your hands",
  "title": "Mop Giratório com Balde e Centrífuga",
  "titleEn": "Spin Mop with Bucket and Centrifuge",
  "variations": [
   "Azul",
   "Cinza"
  ]
 },
 {
  "beforeAfter": null,
  "category": "pet",
  "compareAt": 169.9,
  "photos": [
   "https://m.media-amazon.com/images/I/71IB8kWVDBL._AC_SL1500_.jpg",
   "https://i.pinimg.com/originals/55/a9/85/55a985c6756617bf0578013a6838c279.jpg",
   "https://m.media-amazon.com/images/I/61G6dIQN8tL.jpg"
  ],
  "price": 99.9,
  "slug": "fonte-de-agua-automatica-para-gatos-e-caes-pequenos",
  "specs": [
   "Água em circulação contínua que atrai gatos e cães pequenos",
   "Filtro que ajuda a reter pelos e impurezas",
   "Bomba silenciosa para uso durante o dia e a noite",
   "Reservatório desmontável para limpeza fácil",
   "Alimentação USB/bivolt conforme o modelo"
  ],
  "specsEn": [
   "Continuously circulating water that attracts cats and small dogs",
   "Filter that helps trap hair and impurities",
   "Quiet pump for day and night use",
   "Detachable tank for easy cleaning",
   "USB/dual-voltage power depending on model"
  ],
  "subtitle": "Água sempre circulando e filtrada para o seu pet",
  "subtitleEn": "Always circulating, filtered water for your pet",
  "title": "Fonte de Água Automática para Gatos e Cães Pequenos",
  "titleEn": "Automatic Water Fountain for Cats and Small Dogs",
  "variations": [
   "Branco",
   "Azul"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://therugcollection.com.au/wp-content/uploads/2021/03/Alexis-Sofa-Slate-grey-cushion-detail-tallira-by-the-rug-collection-01.jpg",
   "before": "https://assets.cdn.filesafe.space/5ywg9LIXdNDamC5imTlV/media/6a7a8e175a64f2b567165ce1.webp"
  },
  "category": "pet",
  "compareAt": 89.9,
  "photos": [
   "https://i.ebayimg.com/images/g/wjcAAOSwmmBjT7MS/s-l1600.jpg",
   "https://i.pinimg.com/originals/8f/ff/e4/8fffe4a9a80f75bfb074f0e30f9690c9.jpg",
   "https://bd-live-21.slatic.net/kf/Se2a0b68296c348cbb4a609cfdb1fb4e3n.jpeg"
  ],
  "price": 49.9,
  "slug": "escova-removedora-de-pelos-para-pets",
  "specs": [
   "Cerdas que coletam pelos soltos da pelagem",
   "Botão de autolimpeza que libera os pelos coletados",
   "Cabo ergonômico e antiderrapante",
   "Indicada para cães e gatos de pelos curtos e longos",
   "Também ajuda a tirar pelos de sofás, tapetes e roupas"
  ],
  "specsEn": [
   "Bristles that collect loose hair from the coat",
   "Self-cleaning button that releases collected hair",
   "Ergonomic, non-slip handle",
   "Suitable for short- and long-haired dogs and cats",
   "Also helps remove hair from sofas, rugs and clothes"
  ],
  "subtitle": "Remove pelos soltos do pet, do sofá e das roupas",
  "subtitleEn": "Removes loose hair from your pet, sofa and clothes",
  "title": "Escova Removedora de Pelos para Pets",
  "titleEn": "Pet Hair Remover Brush",
  "variations": [
   "Azul",
   "Rosa"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://images.prom.ua/6641317712_w640_h640_lezhanka-dlya-koshek.jpg",
   "before": "https://cdn.omlet.com/images/cache/850/566/Dog-Dog_Guide-A_beautiful_adult_Golden_Labrador_Retriever_lying_on_the_floor_inside.webp"
  },
  "category": "pet",
  "compareAt": 129.9,
  "photos": [
   "https://img.kwcdn.com/product/Fancyalgo/VirtualModelMatting/f98b0c2b349d88a35e774a3b3d131388.jpg",
   "https://placiddeals.com/api/img/7V6VDJ02TK4ZH4DEA2BZAK.jpg",
   "https://cdn.spacegone.com/uploader/d0a87a9d62abe528be2dd0f3b9dac69d9a8f4151.png"
  ],
  "price": 79.9,
  "slug": "cama-pet-redonda-e-macia",
  "specs": [
   "Formato redondo com bordas elevadas para o pet se aninhar",
   "Pelúcia macia e enchimento acolchoado",
   "Fundo com base antiderrapante",
   "Indicada para gatos e cães de pequeno e médio porte",
   "Fácil de sacudir e de lavar à mão"
  ],
  "specsEn": [
   "Round shape with raised edges for your pet to nestle in",
   "Soft plush with padded filling",
   "Non-slip bottom base",
   "Suitable for cats and small to medium dogs",
   "Easy to shake out and hand wash"
  ],
  "subtitle": "Cantinho aconchegante para o pet descansar e dormir",
  "subtitleEn": "A cozy corner for your pet to rest and sleep",
  "title": "Cama Pet Redonda e Macia",
  "titleEn": "Round Soft Pet Bed",
  "variations": [
   "Cinza",
   "Rosa"
  ]
 },
 {
  "beforeAfter": null,
  "category": "pet",
  "compareAt": 99.9,
  "photos": [
   "https://i.ebayimg.com/images/g/TU4AAOSwgkNhdf8b/s-l400.jpg",
   "https://m.media-amazon.com/images/I/71bdEHTesCL.jpg",
   "https://m.media-amazon.com/images/I/71vpb6YtTlS.jpg"
  ],
  "price": 59.9,
  "slug": "coleira-peitoral-ajustavel-para-cachorro",
  "specs": [
   "Distribui a força do puxão pelo peito, não pelo pescoço",
   "Alças ajustáveis para vestir bem em diferentes portes",
   "Fivelas de encaixe rápido para colocar e tirar",
   "Argola metálica reforçada para prender a guia",
   "Tecido respirável e acolchoado nas áreas de contato"
  ],
  "specsEn": [
   "Distributes pulling force across the chest, not the neck",
   "Adjustable straps to fit different sizes",
   "Quick-release buckles for easy on and off",
   "Reinforced metal ring for attaching the leash",
   "Breathable, padded fabric at contact areas"
  ],
  "subtitle": "Passeio mais confortável, sem apertar o pescoço",
  "subtitleEn": "More comfortable walks, without squeezing the neck",
  "title": "Coleira Peitoral Ajustável para Cachorro",
  "titleEn": "Adjustable Dog Harness",
  "variations": [
   "Preto",
   "Vermelho"
  ]
 },
 {
  "beforeAfter": null,
  "category": "pet",
  "compareAt": 139.9,
  "photos": [
   "https://ae04.alicdn.com/kf/H4891136eb6c64fa1ae94d7d818a837b3p.jpg",
   "https://ae01.alicdn.com/kf/H53d2e7be9f074c44ba0c3bbbb88765f9Y/New-Funny-Cat-Toys-Creative-360-Rotation-Interactive-Space-Spinning-Training-Toy-Cat-Turntable-Educational-Toy.jpg",
   "https://www.picclickimg.com/64wAAOSwkMpm16ej/Cat-Toy-Interactive-Kitten-Toys-Cat-Teaser-Cat.webp"
  ],
  "price": 79.9,
  "slug": "brinquedo-interativo-giratorio-para-gatos",
  "specs": [
   "Peça giratória que se move de forma imprevisível",
   "Bolinha/pena que estimula perseguição e patadas",
   "Base firme para brincar no chão sem tombar fácil",
   "Material resistente às mordidas e arranhões do dia a dia",
   "Ajuda a gastar energia em brincadeiras dentro de casa"
  ],
  "specsEn": [
   "Rotating piece that moves unpredictably",
   "Ball/feather that encourages chasing and pawing",
   "Stable base for floor play without tipping easily",
   "Material resistant to everyday bites and scratches",
   "Helps burn energy during indoor play"
  ],
  "subtitle": "Movimento que desperta o instinto de caça do gato",
  "subtitleEn": "Movement that awakens your cat's hunting instinct",
  "title": "Brinquedo Interativo Giratório para Gatos",
  "titleEn": "Interactive Rotating Cat Toy",
  "variations": [
   "Azul",
   "Rosa"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://img.grouponcdn.com/stores/XPud92p8iHXQ8u2o1CP6CP/storespi30532573-1400x840/v1/t1100x664.webp",
   "before": "https://lasceltaintelligente.it/wp-content/uploads/2026/04/caldo-pet.png"
  },
  "category": "pet",
  "compareAt": 119.9,
  "photos": [
   "https://down-ph.img.susercontent.com/file/sg-11134275-81zvo-mmoth8fw4zd40c",
   "https://img1.tongtool.com/r/zxzHzGFHxBzBCwzGxHBCFHEEAzBDHEBIIBzySYP4.jpg",
   "https://s.alicdn.com/@sc01/kf/HTB1T9P7XxrvK1RjSszeq6yObFXaj.jpg"
  ],
  "price": 69.9,
  "slug": "tapete-gelado-refrescante-para-pets",
  "specs": [
   "Gel refrescante ativado pelo contato do corpo do pet",
   "Não precisa de água, gelo ou energia elétrica",
   "Superfície lisa e fácil de limpar com pano úmido",
   "Dobrável para guardar e levar em viagens",
   "Indicado para cães e gatos, no chão, na cama ou no carro"
  ],
  "specsEn": [
   "Cooling gel activated by your pet's body contact",
   "No water, ice or electricity needed",
   "Smooth surface, easy to clean with a damp cloth",
   "Foldable for storage and travel",
   "Suitable for dogs and cats, on the floor, bed or car"
  ],
  "subtitle": "Superfície fresquinha para o pet deitar nos dias quentes",
  "subtitleEn": "A cool surface for your pet to lie on during hot days",
  "title": "Tapete Gelado Refrescante para Pets",
  "titleEn": "Cooling Gel Mat for Pets",
  "variations": [
   "Azul",
   "Cinza"
  ]
 },
 {
  "beforeAfter": {
   "after": "https://static.glossgenius.com/public/service/79deaa6dbda01a845ccbc8e11a601c9ac44f4f46/image/da7db0e082540c48319c5280adc38979.jpeg",
   "before": "https://hairdresser.elementra.themerex.net/wp-content/uploads/2025/07/background-03-copyright.jpg"
  },
  "category": "beleza-e-cuidados",
  "compareAt": 199.9,
  "photos": [
   "https://down-th.img.susercontent.com/file/da06559544ae24774b8bbb2da6bd3b26@resize_w1920_nl.webp",
   "https://images.whatnot.com/fit-in/828x0/filters:format(webp)/listings%2F1734017143-0-582147b0-a5f9-4d4a-ae7a-799467de81c8",
   "https://f.nooncdn.com/p/pzsku/ZF7F732BD71C250B9A344Z/45/1748312477/95ff85ce-0ea5-453f-818a-96e974aa7ddf.jpg?width=800"
  ],
  "price": 129.9,
  "slug": "escova-secadora-modeladora-cabelo",
  "specs": [
   "Seca, escova e modela em um único aparelho",
   "Ajustes de temperatura e de fluxo de ar, incluindo ar frio",
   "Cerdas com pontas arredondadas para deslizar pelos fios",
   "Cabo giratório que facilita o manuseio durante o uso",
   "Formato oval que ajuda a dar volume na raiz e modelar as pontas"
  ],
  "specsEn": [
   "Dries, brushes and styles in a single device",
   "Temperature and airflow settings, including cool air",
   "Bristles with rounded tips that glide through the hair",
   "Swivel cord for easier handling while styling",
   "Oval shape that helps add root volume and shape the ends"
  ],
  "subtitle": "Seca e modela ao mesmo tempo, com ar quente e frio",
  "subtitleEn": "Dries and styles at the same time, with hot and cool air",
  "title": "Escova Secadora e Modeladora de Cabelo",
  "titleEn": "Hot Air Hair Dryer Brush and Styler",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Preto e rosa",
     "Preto"
    ]
   },
   {
    "name": "Voltagem",
    "options": [
     "110 V",
     "220 V"
    ]
   }
  ]
 },
 {
  "beforeAfter": null,
  "category": "beleza-e-cuidados",
  "compareAt": 139.9,
  "photos": [
   "https://m.media-amazon.com/images/I/31bxc2rJwUL._SL500_.jpg",
   "https://www.worten.pt/i/4c3b11308fb2cbb5bfaa04d8c2bf0ce4ceda90d4",
   "https://www.worten.pt/i/07f4a8551da0548cbeb7e183225a32bcc1e63c32"
  ],
  "price": 89.9,
  "slug": "massageador-facial-eletrico-recarregavel",
  "specs": [
   "Vibração com níveis de intensidade ajustáveis",
   "Cabeça curva que acompanha o contorno do rosto e do pescoço",
   "Bateria recarregável via cabo USB",
   "Formato portátil, fácil de levar na bolsa ou na mala",
   "Botão único de liga/desliga e troca de modo"
  ],
  "specsEn": [
   "Vibration with adjustable intensity levels",
   "Curved head that follows the contour of the face and neck",
   "Rechargeable battery via USB cable",
   "Portable format, easy to carry in a bag or suitcase",
   "Single button to turn on/off and switch modes"
  ],
  "subtitle": "Massagem vibratória para rosto e pescoço, recarga USB",
  "subtitleEn": "Vibrating massage for face and neck, USB rechargeable",
  "title": "Massageador Facial Elétrico Recarregável",
  "titleEn": "Rechargeable Electric Facial Massager",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Branco",
     "Preto"
    ]
   }
  ]
 },
 {
  "beforeAfter": null,
  "category": "beleza-e-cuidados",
  "compareAt": 99.9,
  "photos": [
   "https://images.tcdn.com.br/img/img_prod/102280/kit_de_32_pinceis_para_maquiagem_profissional_com_estojo_preto_cbrn15450_6435_1_5b64bb4a11ddbf1f2dfcce964dba511b.jpg",
   "https://consultaprodutos.com.br/assets/produtos-ml/803173271068.webp",
   "https://consultaprodutos.com.br/assets/produtos-ml/7794922521684_3.webp"
  ],
  "price": 59.9,
  "slug": "kit-pinceis-maquiagem-estojo",
  "specs": [
   "Pincéis em tamanhos variados para base, pó, blush, sombra e lábios",
   "Cerdas sintéticas macias, fáceis de lavar",
   "Cabos leves com boa pegada para aplicação precisa",
   "Estojo com zíper que protege as cerdas e facilita o transporte",
   "Kit prático para o dia a dia e para viagem"
  ],
  "specsEn": [
   "Brushes in assorted sizes for foundation, powder, blush, eyeshadow and lips",
   "Soft synthetic bristles, easy to wash",
   "Lightweight handles with a good grip for precise application",
   "Zippered case that protects the bristles and makes transport easy",
   "Practical kit for everyday use and travel"
  ],
  "subtitle": "Pincéis para rosto e olhos organizados em estojo com zíper",
  "subtitleEn": "Face and eye brushes organized in a zippered case",
  "title": "Kit de Pincéis de Maquiagem com Estojo",
  "titleEn": "Makeup Brush Kit with Case",
  "variations": [
   {
    "name": "Cor do estojo",
    "options": [
     "Preto",
     "Rosa"
    ]
   }
  ]
 },
 {
  "beforeAfter": null,
  "category": "beleza-e-cuidados",
  "compareAt": 49.9,
  "photos": [
   "https://cdn.awsli.com.br/750x750/1641/1641981/produto/113880588/touca_de_cetim_para_dormir_virtual_make_15-c598er7nue.jpg",
   "https://img.joomcdn.net/69e58026c4a6ec975a964fdccf7d6f5f474e130c_1024_1024.jpeg",
   "https://images.yampi.me/assets/stores/isatoucas/uploads/images/kit-touca-longa-de-cetim-e-touca-de-cetim-preta-6a4ff50630439-large.png"
  ],
  "price": 29.9,
  "slug": "touca-cetim-dormir",
  "specs": [
   "Tecido de cetim liso, com toque macio",
   "Faixa elástica que mantém a touca no lugar durante o sono",
   "Espaço interno amplo para acomodar o cabelo sem apertar",
   "Ajuda a reduzir o atrito dos fios com o travesseiro",
   "Leve e fácil de lavar e secar"
  ],
  "specsEn": [
   "Smooth satin fabric with a soft feel",
   "Elastic band that keeps the bonnet in place while you sleep",
   "Roomy interior that holds hair without squeezing it",
   "Helps reduce friction between hair and pillow",
   "Lightweight and easy to wash and dry"
  ],
  "subtitle": "Tecido liso e faixa elástica para proteger os fios durante a noite",
  "subtitleEn": "Smooth fabric and elastic band to protect hair overnight",
  "title": "Touca de Cetim para Dormir",
  "titleEn": "Satin Sleep Bonnet",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Preto",
     "Rosa",
     "Roxo"
    ]
   }
  ]
 },
 {
  "beforeAfter": {
   "after": "https://cf.shopee.co.th/file/th-11134207-81ztd-mpnf3iok1oul70",
   "before": "https://cdn11.bigcommerce.com/s-9eixvcjw2b/images/stencil/1280w/products/8437/166031/1607022__36418.1754517214.jpg?c=1"
  },
  "category": "beleza-e-cuidados",
  "compareAt": 119.9,
  "photos": [
   "https://img.ltwebstatic.com/v4/j/spmp/2026/07/01/cc/1782892138fd2e840f36f5d668dcfa3cca13dc0f68_thumbnail_900x.webp",
   "https://www.3celetronico.com.br/uploads/images/kd7cshxg26ul8dkzmxv30kohudo2/w_600,h_600,m_fill/imagem_2026-05-29_144110529.png",
   "https://cf.shopee.co.th/file/th-11134207-81ztd-mpnf3iok1oul70"
  ],
  "price": 69.9,
  "slug": "espelho-maquiagem-led-recarregavel",
  "specs": [
   "Anel de LED ao redor do espelho para iluminar o rosto por igual",
   "Intensidade da luz ajustável por toque",
   "Bateria recarregável via cabo USB, sem depender de pilhas",
   "Base de mesa estável, com inclinação ajustável",
   "Formato compacto para penteadeira, banheiro ou viagem"
  ],
  "specsEn": [
   "LED ring around the mirror for even facial lighting",
   "Touch-adjustable light intensity",
   "USB rechargeable battery, no disposable batteries needed",
   "Stable tabletop base with adjustable tilt",
   "Compact format for vanity, bathroom or travel"
  ],
  "subtitle": "Iluminação ajustável e bateria recarregável via USB",
  "subtitleEn": "Adjustable lighting and USB rechargeable battery",
  "title": "Espelho de Maquiagem com LED Recarregável",
  "titleEn": "Rechargeable LED Makeup Mirror",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Branco",
     "Rosa"
    ]
   }
  ]
 },
 {
  "beforeAfter": null,
  "category": "beleza-e-cuidados",
  "compareAt": 89.9,
  "photos": [
   "https://img.staticdj.com/b87382b90e32635a1babee4ab0532855_650x.jpeg",
   "https://m.media-amazon.com/images/I/41sxx9kp6+L.jpg",
   "https://salt.tikicdn.com/ts/product/1c/34/34/5109d7909f3e706b28025e48c6b0ca23.jpg"
  ],
  "price": 49.9,
  "slug": "aparador-eletrico-sobrancelha-pelos-faciais",
  "specs": [
   "Cabeça de corte compacta para aparar pelinhos perto da superfície da pele",
   "Luz LED integrada que ajuda a enxergar os detalhes no retoque",
   "Recarregável via USB, sem pilhas descartáveis",
   "Formato caneta, discreto para levar na bolsa",
   "Acompanha escovinha de limpeza da cabeça de corte"
  ],
  "specsEn": [
   "Compact cutting head to trim fine hairs close to the skin surface",
   "Built-in LED light that helps you see details while trimming",
   "USB rechargeable, no disposable batteries",
   "Pen-shaped design, discreet to carry in a bag",
   "Includes a small cleaning brush for the cutting head"
  ],
  "subtitle": "Formato caneta com LED e recarga USB para retoques precisos",
  "subtitleEn": "Pen-shaped design with LED and USB charging for precise touch-ups",
  "title": "Aparador Elétrico de Sobrancelha e Pelos Faciais",
  "titleEn": "Electric Eyebrow and Facial Hair Trimmer",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Branco e rosé",
     "Preto"
    ]
   }
  ]
 },
 {
  "beforeAfter": {
   "after": "https://dbsguy.com/wp-content/uploads/2026/11/travel230-item-08.webp",
   "before": "https://www.sixthpandas.com/cdn/shop/files/image/1878d00a9c511c7182e60fa41e8f1e52fa815487.png"
  },
  "category": "beleza-e-cuidados",
  "compareAt": 89.9,
  "photos": [
   "https://dcduh12ikx9w9.cloudfront.net/img/p/2/0/7/0/6/6/207066-large_default.jpg",
   "https://cdn.feiradamadrugadasp.com.br/img/p/2/4/0/4/6/6/240466-large_default.jpg",
   "https://ae01.alicdn.com/kf/H69932547422346cd9bbfac98e1fe9889h.jpg"
  ],
  "price": 49.9,
  "slug": "necessaire-organizadora-maquiagem-viagem",
  "specs": [
   "Divisórias internas para separar cosméticos e acessórios",
   "Compartimento próprio para pincéis, com proteção das cerdas",
   "Fechamento com zíper e alça para transporte",
   "Material fácil de limpar por dentro e por fora",
   "Tamanho pensado para mala de viagem e uso diário"
  ],
  "specsEn": [
   "Inner dividers to separate cosmetics and accessories",
   "Dedicated brush compartment that protects the bristles",
   "Zipper closure and carry handle",
   "Material that is easy to clean inside and out",
   "Sized for travel luggage and everyday use"
  ],
  "subtitle": "Divisórias e compartimento para pincéis em uma bolsa só",
  "subtitleEn": "Dividers and a brush compartment in a single bag",
  "title": "Necessaire Organizadora de Maquiagem para Viagem",
  "titleEn": "Travel Makeup Organizer Bag",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Preto",
     "Rosa",
     "Bege"
    ]
   }
  ]
 },
 {
  "beforeAfter": null,
  "category": "ferramentas-e-utilidades",
  "compareAt": 299.9,
  "photos": [
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-lq513m29nti740",
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-lymr9z43fmxxb5",
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-m0xda5cj27vqba"
  ],
  "price": 179.9,
  "slug": "parafusadeira-furadeira-eletrica-sem-fio",
  "specs": [
   "Função parafusar e furar em madeira, metal e plástico",
   "Torque ajustável para diferentes tipos de parafuso e material",
   "Velocidade variável no gatilho e rotação reversível",
   "Bateria recarregável com carregador bivolt",
   "Maleta com bits, brocas e soquetes para os reparos do dia a dia"
  ],
  "specsEn": [
   "Drives screws and drills into wood, metal and plastic",
   "Adjustable torque for different screw types and materials",
   "Variable speed trigger and reversible rotation",
   "Rechargeable battery with dual-voltage charger",
   "Case with bits, drill bits and sockets for everyday repairs"
  ],
  "subtitle": "Bateria recarregável, torque ajustável e maleta com acessórios",
  "subtitleEn": "Rechargeable battery, adjustable torque and case with accessories",
  "title": "Parafusadeira e Furadeira Elétrica sem Fio",
  "titleEn": "Cordless Electric Drill and Screwdriver",
  "variations": [
   {
    "name": "Baterias",
    "options": [
     "1 bateria",
     "2 baterias"
    ]
   }
  ]
 },
 {
  "beforeAfter": null,
  "category": "ferramentas-e-utilidades",
  "compareAt": 249.9,
  "photos": [
   "https://img.lojadomecanico.com.br/IMAGENS/2/301/10314/1568119478100.JPG",
   "https://cdn.leroymerlin.com.br/products/jogo_de_ferramentas_178_pecas_com_maleta_92181292_4462_original.jpg",
   "https://www.avxperten.ee/images/product/114934/800x800/1.webp"
  ],
  "price": 149.9,
  "slug": "kit-ferramentas-maleta",
  "specs": [
   "Conjunto com chaves, soquetes, bits e alicates para reparos em casa e no carro",
   "Peças em aço com acabamento resistente à corrosão",
   "Maleta rígida com encaixes moldados que mantêm cada peça no lugar",
   "Travas firmes e alça reforçada para transporte",
   "Medidas mais usadas no dia a dia, em milímetros"
  ],
  "specsEn": [
   "Set with wrenches, sockets, bits and pliers for home and car repairs",
   "Steel parts with corrosion-resistant finish",
   "Hard case with molded slots that keep every piece in place",
   "Sturdy latches and reinforced carry handle",
   "Most commonly used metric sizes for everyday jobs"
  ],
  "subtitle": "Chaves, soquetes e alicates organizados em maleta rígida",
  "subtitleEn": "Wrenches, sockets and pliers organized in a hard case",
  "title": "Kit de Ferramentas com Maleta",
  "titleEn": "Tool Kit with Carrying Case",
  "variations": []
 },
 {
  "beforeAfter": null,
  "category": "ferramentas-e-utilidades",
  "compareAt": 139.9,
  "photos": [
   "https://media.adeo.com/mkp/104b13ad2705dac760025f920de9e445/media.jpg",
   "https://www.worten.pt/i/d3aa7fa8f76d31e4e128b524b7a75411a0d00444",
   "https://www.worten.pt/i/982b4cd66af7c94654c59ed4632f90399c018d41"
  ],
  "price": 79.9,
  "slug": "lanterna-led-recarregavel-alta-potencia",
  "specs": [
   "LED de alta potência com modos de intensidade",
   "Foco ajustável entre luz aberta e feixe concentrado",
   "Bateria recarregável via cabo USB",
   "Corpo metálico resistente a quedas do uso diário",
   "Tamanho compacto para gaveta, porta-luvas ou mochila"
  ],
  "specsEn": [
   "High-power LED with brightness modes",
   "Adjustable focus between wide floodlight and concentrated beam",
   "Rechargeable battery via USB cable",
   "Metal body resistant to everyday drops",
   "Compact size for a drawer, glove box or backpack"
  ],
  "subtitle": "Foco ajustável e recarga USB para casa, carro e camping",
  "subtitleEn": "Adjustable focus and USB charging for home, car and camping",
  "title": "Lanterna LED Recarregável de Alta Potência",
  "titleEn": "High-Power Rechargeable LED Flashlight",
  "variations": []
 },
 {
  "beforeAfter": null,
  "category": "ferramentas-e-utilidades",
  "compareAt": 229.9,
  "photos": [
   "https://img.joomcdn.net/841f20fe08c6f4931938e1b4dd8401e30ad1e46d_1024_1024.jpeg",
   "https://www.worten.pt/i/5dc8cd929de3bddb2bf7c1cc2be63e931e51bc31",
   "https://m.media-amazon.com/images/I/61bLDMoICmL._AC_UL960_FMwebp_QL65_.jpg"
  ],
  "price": 149.9,
  "slug": "pistola-cola-quente-sem-fio-recarregavel",
  "specs": [
   "Funciona sem fio, com bateria recarregável via USB",
   "Aquecimento rápido para começar a colar em poucos minutos",
   "Bico fino que ajuda a aplicar a cola com precisão",
   "Gatilho de avanço do bastão com fluxo controlado",
   "Base de apoio que mantém a pistola em pé entre aplicações"
  ],
  "specsEn": [
   "Cordless operation with USB rechargeable battery",
   "Fast heat-up so you can start gluing in a few minutes",
   "Fine nozzle that helps apply glue precisely",
   "Glue stick trigger with controlled flow",
   "Support base that keeps the gun upright between applications"
  ],
  "subtitle": "Liberdade para artesanato e reparos sem ficar presa à tomada",
  "subtitleEn": "Freedom for crafts and repairs without being tied to an outlet",
  "title": "Pistola de Cola Quente sem Fio Recarregável",
  "titleEn": "Cordless Rechargeable Hot Glue Gun",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Azul",
     "Rosa"
    ]
   }
  ]
 },
 {
  "beforeAfter": {
   "after": "https://m.media-amazon.com/images/I/71m2iU3wicL._AC_SL3840_.jpg",
   "before": "https://energyswingwindows.com/hubfs/warp-stick-crack-door.jpg"
  },
  "category": "ferramentas-e-utilidades",
  "compareAt": 69.9,
  "photos": [
   "https://product-hub-prd.madeiramadeira.com.br/315458836/images/43ec971d-4bbd-436f-b434-3be2483f38cfe09c4e96ad80641b683e930b41.jpg",
   "https://img.joomcdn.net/1821ec44355d0a63b9f4b04c0301661afe71a030_original.jpeg",
   "https://imgs.pontofrio.com.br/1571183847/1xg.jpg"
  ],
  "price": 39.9,
  "slug": "fita-vedacao-autoadesiva-portas-janelas",
  "specs": [
   "Verso autoadesivo: é só limpar a superfície, destacar a película e colar",
   "Material flexível que acompanha o batente da porta ou da janela",
   "Ajuda a reduzir a entrada de vento, poeira e insetos pelas frestas",
   "Pode ser cortada com tesoura no tamanho exato do vão",
   "Rolo com metros suficientes para uma porta completa e sobras para retoques"
  ],
  "specsEn": [
   "Self-adhesive backing: clean the surface, peel the film and stick",
   "Flexible material that follows the door or window frame",
   "Helps reduce wind, dust and insects coming through gaps",
   "Can be cut with scissors to the exact size of the gap",
   "Roll with enough length for a full door plus leftovers for touch-ups"
  ],
  "subtitle": "Rolo autocolante para vedar frestas contra vento, poeira e ruído",
  "subtitleEn": "Self-sticking roll to seal gaps against wind, dust and noise",
  "title": "Fita de Vedação Autoadesiva para Portas e Janelas",
  "titleEn": "Self-Adhesive Weather Stripping Tape for Doors and Windows",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Branco",
     "Preto",
     "Cinza"
    ]
   }
  ]
 },
 {
  "beforeAfter": {
   "after": "https://media.lostateminor.com/wp-content/uploads/2026/03/Desk-Cable-Management.jpg",
   "before": "https://i.pinimg.com/originals/66/58/00/6658000d2ca16d8d277e63023d474b92.jpg"
  },
  "category": "ferramentas-e-utilidades",
  "compareAt": 54.9,
  "photos": [
   "https://www.worten.pt/i/c6c678afbe73c1464367aa347e4cc9e0f345950b",
   "https://megacentral-storage.nyc3.digitaloceanspaces.com/wp-content/uploads/2026/01/18220835/D_737661-MLM78221196561_082024-O.jpg",
   "https://stmr.blob.core.windows.net/users/ids4830k/4831714/GiftImages/a45820e2-18a8-40f2-9681-890cc95ed269_Large.jpg"
  ],
  "price": 29.9,
  "slug": "organizador-cabos-fios-presilhas",
  "specs": [
   "Presilhas autoadesivas que fixam em mesa, parede e móvel sem furar",
   "Canais que seguram cabos de carregador, USB, HDMI e rede",
   "Mantém cada cabo no lugar e fácil de pegar quando precisar",
   "Kit com várias peças para organizar mais de um ponto da casa",
   "Material flexível que não aperta nem danifica o cabo"
  ],
  "specsEn": [
   "Self-adhesive clips that attach to desks, walls and furniture without drilling",
   "Channels that hold charger, USB, HDMI and network cables",
   "Keeps each cable in place and easy to grab when needed",
   "Kit with multiple pieces to organize more than one spot at home",
   "Flexible material that does not squeeze or damage the cable"
  ],
  "subtitle": "Presilhas autoadesivas para deixar mesa e rack sem fios embolados",
  "subtitleEn": "Self-adhesive clips to keep desks and TV stands free of tangled cords",
  "title": "Organizador de Cabos e Fios com Presilhas",
  "titleEn": "Cable Organizer Clips for Cords and Wires",
  "variations": [
   {
    "name": "Cor",
    "options": [
     "Branco",
     "Preto"
    ]
   }
  ]
 },
 {
  "slug": "garrafa-squeeze-marcador-hidratacao",
  "category": "esporte-e-lazer",
  "title": "Garrafa Squeeze com Marcador de Hidratação",
  "subtitle": "Marcadores de horário para acompanhar a água ao longo do dia, com alça para levar para a academia e o trabalho",
  "titleEn": "Water Bottle with Hydration Time Markers",
  "subtitleEn": "Hourly markers to track your water throughout the day, with a carry handle for the gym and work",
  "price": 49.9,
  "compareAt": 79.9,
  "specs": [
   "Capacidade ampla para o dia a dia",
   "Marcadores de horário e volume na lateral",
   "Tampa com bico e trava de abertura",
   "Alça para transporte",
   "Material plástico reutilizável, fácil de lavar"
  ],
  "specsEn": [
   "Large capacity for everyday use",
   "Time and volume markers on the side",
   "Lid with spout and locking cap",
   "Carry handle",
   "Reusable plastic, easy to wash"
  ],
  "variations": [
   "Rosa",
   "Azul",
   "Verde",
   "Preto"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/51wlCa0ff6L._AC_SL1154_.jpg",
   "https://www.havan.com.br/media/catalog/product/g/a/garrafa-squeeze-c-marcadores-2l_752054.jpg",
   "https://huble.com.br/wp-content/uploads/2024/04/825e71ba93b8964a1117428b2f16c80c-600x600.jpg.webp"
  ],
  "beforeAfter": null
 },
 {
  "slug": "kit-faixas-elasticas-mini-band",
  "category": "esporte-e-lazer",
  "title": "Kit Faixas Elásticas Mini Band",
  "subtitle": "Faixas em diferentes intensidades para treinar em casa, na academia ou onde estiver",
  "titleEn": "Mini Resistance Bands Set",
  "subtitleEn": "Bands in different resistance levels to train at home, at the gym or anywhere",
  "price": 39.9,
  "compareAt": 59.99,
  "specs": [
   "Kit com faixas de intensidades diferentes",
   "Material elástico flexível",
   "Leves e fáceis de guardar e transportar",
   "Uso em treinos de pernas, glúteos e braços",
   "Acompanha bolsa de transporte (conforme o kit)"
  ],
  "specsEn": [
   "Set with different resistance levels",
   "Flexible elastic material",
   "Lightweight and easy to store and carry",
   "For leg, glute and arm workouts",
   "Carry bag included (depending on the set)"
  ],
  "variations": [],
  "photos": [
   "https://down-br.img.susercontent.com/file/21292111ffd2a63184c55e2f9d8c1f45_tn",
   "https://down-br.img.susercontent.com/file/5d7ce615eef2e336766f1ae195e21b44_tn",
   "https://d1yei2z3i6k35z.cloudfront.net/7276620/6616d82b4ee36_Web_Photo_Editor.png"
  ],
  "beforeAfter": null
 },
 {
  "slug": "tapete-yoga-antiderrapante",
  "category": "esporte-e-lazer",
  "title": "Tapete de Yoga Antiderrapante",
  "subtitle": "Superfície com aderência e amortecimento para yoga, pilates e alongamento",
  "titleEn": "Non-Slip Yoga Mat",
  "subtitleEn": "Grippy, cushioned surface for yoga, pilates and stretching",
  "price": 89.9,
  "compareAt": 149.99,
  "specs": [
   "Superfície antiderrapante",
   "Espessura com amortecimento para os exercícios",
   "Enrolável, fácil de guardar",
   "Fácil de limpar com pano úmido",
   "Indicado para yoga, pilates e alongamento"
  ],
  "specsEn": [
   "Non-slip surface",
   "Cushioned thickness for exercises",
   "Rolls up for easy storage",
   "Easy to clean with a damp cloth",
   "Suitable for yoga, pilates and stretching"
  ],
  "variations": [
   "Preto",
   "Azul",
   "Rosa",
   "Roxo"
  ],
  "photos": [
   "https://cdn.awsli.com.br/800x800/1307/1307157/produto/59601791/9ef712fa51.jpg",
   "https://essaseoutras.com.br/wp-content/uploads/2017/01/mat-de-yoga.jpg",
   "https://livingreenb2b.com.mx/wp-contenido/uploads/2026/02/tapete-yoga-agarradera-antiderrapante-6.jpg"
  ],
  "beforeAfter": null
 },
 {
  "slug": "corda-pular-contador-digital",
  "category": "esporte-e-lazer",
  "title": "Corda de Pular com Contador Digital",
  "subtitle": "Contador no cabo para acompanhar os saltos do treino sem precisar contar na cabeça",
  "titleEn": "Jump Rope with Digital Counter",
  "subtitleEn": "Handle counter to track your jumps without counting in your head",
  "price": 49.9,
  "compareAt": 59.9,
  "specs": [
   "Contador digital de saltos no cabo",
   "Corda com comprimento ajustável",
   "Cabos ergonômicos para segurar",
   "Giro suave com rolamento",
   "Leve e fácil de levar na mochila"
  ],
  "specsEn": [
   "Digital jump counter on the handle",
   "Adjustable rope length",
   "Ergonomic handles",
   "Smooth bearing rotation",
   "Lightweight and easy to carry in a bag"
  ],
  "variations": [
   "Preto",
   "Rosa",
   "Azul"
  ],
  "photos": [
   "https://lh3.googleusercontent.com/fDIcIxo-kxSwR-pTgkRHNzAuHAygniemGykFtTGM6UOANn_jrI-3ArLjyd5sNL4SgHTXuDdSJHI-Bf_J8QRAdm3njKF_XjNpWp4jz_aMDKH6UA=rw-s0-e365",
   "https://www.worten.pt/i/27c0a02a9b82f67fb9930b20953e73ebbee11bd4",
   "https://product-hub-prd.madeiramadeira.com.br/619314516/images/43856d6a-adf3-4f23-9049-e6b4a9b5ff930c4e131297702f9dab6e5e7b3a.jpg"
  ],
  "beforeAfter": null
 },
 {
  "slug": "mochila-impermeavel-academia-viagem",
  "category": "esporte-e-lazer",
  "title": "Mochila Impermeável para Academia e Viagem",
  "subtitle": "Espaço para roupa, tênis e acessórios, com tecido resistente à água para o dia a dia",
  "titleEn": "Water-Resistant Gym and Travel Backpack",
  "subtitleEn": "Room for clothes, shoes and accessories, with water-resistant fabric for everyday use",
  "price": 89.9,
  "compareAt": 129.9,
  "specs": [
   "Tecido resistente à água",
   "Compartimento principal amplo",
   "Bolsos para organizar acessórios",
   "Alças ajustáveis e acolchoadas",
   "Uso para academia, viagem e dia a dia"
  ],
  "specsEn": [
   "Water-resistant fabric",
   "Spacious main compartment",
   "Pockets to organize accessories",
   "Adjustable padded straps",
   "For gym, travel and everyday use"
  ],
  "variations": [
   "Preto",
   "Cinza",
   "Azul"
  ],
  "photos": [
   "https://odescontoperfeito.com.br/static/uploads/d4d2587b46fe4ecfa68515338ed2ee5e.jpg",
   "https://www.worten.pt/i/8a8c3e017ba9333f1b7d66b58ac6ba79b1fb0ff6",
   "https://m.media-amazon.com/images/I/41rCVVN1f2L.jpg"
  ],
  "beforeAfter": null
 },
 {
  "slug": "pelucia-polvo-reversivel-humor",
  "category": "infantil",
  "title": "Pelúcia Polvo Reversível de Humor",
  "subtitle": "Vire do avesso e troque a carinha: um lado feliz, o outro bravo — macio para abraçar",
  "titleEn": "Reversible Mood Octopus Plush",
  "subtitleEn": "Flip it inside out to change its face: happy on one side, grumpy on the other — soft to hug",
  "price": 39.9,
  "compareAt": 59.9,
  "specs": [
   "Reversível: duas expressões em uma pelúcia",
   "Tecido macio ao toque",
   "Enchimento leve e fofo",
   "Tamanho prático para levar na mochila",
   "Presente divertido para crianças e adultos"
  ],
  "specsEn": [
   "Reversible: two expressions in one plush",
   "Soft-touch fabric",
   "Light, fluffy filling",
   "Practical size to carry in a bag",
   "Fun gift for kids and adults"
  ],
  "variations": [
   "Rosa e Azul",
   "Preto e Laranja",
   "Roxo e Verde"
  ],
  "photos": [
   "https://down-br.img.susercontent.com/file/95d4b9a1638dadceed57c234e9def823",
   "https://yaxa.co/_img/bixDEFHWMkrTi-wNrKtyP2gPWRaFX2QezMWsxSf0cCU/rs:fit:500:500:0/q:82/aHR0cHM6Ly9tLm1lZGlhLWFtYXpvbi5jb20vaW1hZ2VzL0kvNzFPQ0h2Y1U4YkwuX0FDX1NMMTUwMF8uanBn.webp",
   "https://images.tcdn.com.br/img/img_prod/460977/pelucia_do_humor_polvo_gato_flip_reversivel_preto_e_laranja_kawaii_brinquedo_tik_tok_20cm_ev_84555_1_e15465bf561951939881b7222d1b5baa.jpeg"
  ],
  "beforeAfter": null
 },
 {
  "slug": "lousa-magica-lcd-infantil",
  "category": "infantil",
  "title": "Lousa Mágica LCD Infantil",
  "subtitle": "Desenhe, apague com um toque e desenhe de novo — sem papel e sem sujeira",
  "titleEn": "Kids LCD Magic Drawing Board",
  "subtitleEn": "Draw, erase with one tap and draw again — no paper, no mess",
  "price": 39.9,
  "compareAt": 59.9,
  "specs": [
   "Tela LCD para desenhar e escrever",
   "Botão para apagar tudo de uma vez",
   "Caneta própria inclusa",
   "Leve e fina, fácil de levar",
   "Reutilizável, sem gastar papel"
  ],
  "specsEn": [
   "LCD screen for drawing and writing",
   "One-button erase",
   "Stylus included",
   "Light and thin, easy to carry",
   "Reusable, no paper waste"
  ],
  "variations": [
   "Azul",
   "Rosa",
   "Preto"
  ],
  "photos": [
   "https://cdn.awsli.com.br/800x800/2718/2718339/produto/321312628/lousa-magica-2-03w2ma2k5j.webp",
   "https://images.kabum.com.br/produtos/fotos/sync_mirakl/474846/Tablet-Infantil-Lcd-Lousa-M-gica-Para-Desenho-E-Estudo-10-Polegadas_1719256204_gg.jpg",
   "https://m.media-amazon.com/images/I/41OO99M1JyL._SL500_.jpg"
  ],
  "beforeAfter": {
   "before": "https://www.mirao.com.br/media/catalog/product/cache/8f0a4abb573d10d1a4c58443fb5f417c/l/o/lousa_digital_m_gica_tablet_infantil_azul_12822.webp",
   "after": "https://down-br.img.susercontent.com/file/br-11134207-7r98o-lophkyu5n7thb3"
  }
 },
 {
  "slug": "blocos-montar-magneticos-educativos",
  "category": "infantil",
  "title": "Blocos de Montar Magnéticos Educativos",
  "subtitle": "Peças coloridas que se conectam por ímã para montar casas, torres e o que a imaginação mandar",
  "titleEn": "Educational Magnetic Building Blocks",
  "subtitleEn": "Colorful magnetic pieces to build houses, towers and whatever imagination creates",
  "price": 99.9,
  "compareAt": 159.9,
  "specs": [
   "Peças com conexão magnética",
   "Cores variadas e translúcidas",
   "Montagem e desmontagem simples",
   "Estimula a criatividade e a coordenação",
   "Fácil de guardar depois de brincar"
  ],
  "specsEn": [
   "Magnetic connecting pieces",
   "Assorted translucent colors",
   "Easy to build and take apart",
   "Encourages creativity and coordination",
   "Easy to store after play"
  ],
  "variations": [],
  "photos": [
   "https://brinquedosfmg.com.br/uploads/blocos-magneticos-infantil-de-montar-pecas.webp",
   "https://down-br.img.susercontent.com/file/sg-11134201-7rccb-lrx8wacsxud49b",
   "https://grjlslbn8q6l.compat.objectstorage.sa-saopaulo-1.oraclecloud.com/testeipravoce/3d6947e4-73ff-480e-a923-af79b590018d/blocos-de-montar-magneticos-130-pecas-brinquedo-educativo-stem-infantil-blocos-de-3.jpg"
  ],
  "beforeAfter": null
 },
 {
  "slug": "garrafa-infantil-canudo-alca",
  "category": "infantil",
  "title": "Garrafa Infantil com Canudo e Alça",
  "subtitle": "Canudo retrátil e alça para a criança carregar sozinha na escola e nos passeios",
  "titleEn": "Kids Water Bottle with Straw and Handle",
  "subtitleEn": "Retractable straw and handle so kids can carry it themselves to school and outings",
  "price": 49.9,
  "compareAt": 74.99,
  "specs": [
   "Canudo retrátil com tampa protetora",
   "Alça para carregar",
   "Material plástico reutilizável",
   "Fácil de abrir e fechar",
   "Tamanho prático para mochila infantil"
  ],
  "specsEn": [
   "Retractable straw with protective lid",
   "Carry handle",
   "Reusable plastic material",
   "Easy to open and close",
   "Practical size for a kids backpack"
  ],
  "variations": [
   "Azul",
   "Rosa",
   "Amarelo",
   "Verde"
  ],
  "photos": [
   "https://cdn.feiradamadrugadasp.com.br/img/p/2/0/6/3/0/8/206308-large_default.jpg",
   "https://campineira.com.br/Imagens/produtos/04/foto3709508.jpg",
   "https://cdn.leroymerlin.com.br/products/garrafa_coelhinho_infantil_520ml_amarela_com_alca_canudo_anti_1572281036_e8b5_original.jpg"
  ],
  "beforeAfter": null
 },
 {
  "slug": "luminaria-projetora-estrelas-astronauta",
  "category": "infantil",
  "title": "Luminária Projetora de Estrelas Astronauta",
  "subtitle": "Projeta estrelas e nebulosa no teto do quarto, com astronauta decorativo",
  "titleEn": "Astronaut Star Projector Lamp",
  "subtitleEn": "Projects stars and nebula onto the bedroom ceiling, with a decorative astronaut",
  "price": 89.9,
  "compareAt": 129.9,
  "specs": [
   "Projeção de estrelas e nebulosa",
   "Cabeça do astronauta ajustável para direcionar a luz",
   "Modos de cor e brilho (conforme o modelo)",
   "Alimentação USB",
   "Decorativa para quarto infantil e sala"
  ],
  "specsEn": [
   "Star and nebula projection",
   "Adjustable astronaut head to aim the light",
   "Color and brightness modes (depending on the model)",
   "USB powered",
   "Decorative for kids rooms and living rooms"
  ],
  "variations": [],
  "photos": [
   "https://down-br.img.susercontent.com/file/af9de7e859674d3ae641587622aae089",
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-lvy0shjfodqq9a.webp",
   "https://cdn.awsli.com.br/500x500/957/957734/produto/339559044/1b1498e17d1cfc6e33600783f28b944d-3bf46vqwfh.jpg"
  ],
  "beforeAfter": {
   "before": "https://homedecorbliss.com/wp-content/uploads/2026/06/dark-poorly-lit-bedroom-825x1024.jpg",
   "after": "https://cdn.awsli.com.br/2789/2789998/produto/325943367/oferta-astronauta-luminaria-projetor-de-luz-estrela-galaxia-nebulosa-8-n176xe1lvk.jpg"
  }
 },
 {
  "slug": "luminaria-led-sensor-movimento-recarregavel",
  "category": "casa-e-decoracao",
  "title": "Luminária LED com Sensor de Movimento Recarregável",
  "subtitle": "Acende sozinha quando detecta movimento e apaga depois — ideal para corredor, armário e escada",
  "titleEn": "Rechargeable LED Motion Sensor Light",
  "subtitleEn": "Turns on automatically when it detects motion and turns off after — ideal for hallways, closets and stairs",
  "price": 79.9,
  "compareAt": 109.99,
  "specs": [
   "Sensor de movimento integrado",
   "Recarregável via USB",
   "Fixação sem fio, com adesivo ou ímã (conforme o modelo)",
   "Luz LED de baixo consumo",
   "Uso em corredor, armário, escada e banheiro"
  ],
  "specsEn": [
   "Built-in motion sensor",
   "USB rechargeable",
   "Wireless mounting with adhesive or magnet (depending on the model)",
   "Low-consumption LED light",
   "For hallways, closets, stairs and bathrooms"
  ],
  "variations": [
   "Branco",
   "Preto"
  ],
  "photos": [
   "https://down-br.img.susercontent.com/file/br-11134207-7r98o-ltv9uenu49yda8",
   "https://m.media-amazon.com/images/I/51oIPaLPirL._AC_SL1200_.jpg",
   "https://down-br.img.susercontent.com/file/br-11134207-820lc-msvqs6lv56o433"
  ],
  "beforeAfter": {
   "before": "https://www.noduermas.com.mx/images/news/el-pasillo-que-se-oscurecio-u_1h.jpg",
   "after": "https://cdn.shopify.com/s/files/1/0786/5909/2670/files/luminaria-sensor-depois.webp"
  }
 },
 {
  "slug": "ventilador-mesa-usb-silencioso",
  "category": "eletronicos",
  "title": "Ventilador de Mesa USB Silencioso",
  "subtitle": "Vento direcionado para a mesa de trabalho ou estudo, ligando em qualquer porta USB",
  "titleEn": "Quiet USB Desk Fan",
  "subtitleEn": "Directed airflow for your desk or study table, powered by any USB port",
  "price": 49.9,
  "compareAt": 69.9,
  "specs": [
   "Alimentação via USB",
   "Funcionamento silencioso",
   "Cabeça com inclinação ajustável",
   "Velocidades de ventilação selecionáveis",
   "Compacto, para mesa e cabeceira"
  ],
  "specsEn": [
   "USB powered",
   "Quiet operation",
   "Adjustable tilt head",
   "Selectable fan speeds",
   "Compact, for desks and bedside tables"
  ],
  "variations": [
   "Branco",
   "Preto",
   "Azul"
  ],
  "photos": [
   "https://down-br.img.susercontent.com/file/sg-11134201-7rdw4-lzqlad01weg8b7",
   "https://www.worten.pt/i/fa804d3d17f29ce16bb402041d25347712394f5c",
   "https://imgs.extra.com.br/1570854190/1xg.jpg"
  ],
  "beforeAfter": null
 },
 {
  "slug": "dispenser-automatico-sabonete-liquido-sensor",
  "category": "casa-e-decoracao",
  "title": "Dispenser Automático de Sabonete Líquido com Sensor",
  "subtitle": "Aproxime a mão e ele libera o sabonete sem encostar — mais praticidade na pia do banheiro e da cozinha",
  "titleEn": "Automatic Liquid Soap Dispenser with Sensor",
  "subtitleEn": "Place your hand under it and it dispenses soap without touching — more convenience at bathroom and kitchen sinks",
  "price": 89.9,
  "compareAt": 149.99,
  "specs": [
   "Sensor infravermelho de aproximação",
   "Libera sabonete sem contato com as mãos",
   "Reservatório recarregável",
   "Alimentação por pilhas ou USB (conforme o modelo)",
   "Uso em banheiro e cozinha"
  ],
  "specsEn": [
   "Infrared proximity sensor",
   "Touchless soap dispensing",
   "Refillable reservoir",
   "Battery or USB powered (depending on the model)",
   "For bathrooms and kitchens"
  ],
  "variations": [
   "Branco",
   "Preto"
  ],
  "photos": [
   "https://images.nexusapp.co/assets/82/71/35/215374148.jpg",
   "https://www.imixcenter.com.br/wp-content/uploads/2023/11/eletro10-2.jpg",
   "https://cdn.leroymerlin.com.br/products/dispenser_de_sabao_liquido_espuma_sensor_automatico_sabonete_1567190737_8981_original.jpg"
  ],
  "beforeAfter": null
 }
];

// Correção da versão 2 (2026-12-15): pares antes/depois errados da
// semeadura inicial. A migração só troca o campo quando o banco ainda
// guarda exatamente o par semeado (`from`); se o dono já editou o
// antes/depois no editor, a edição dele fica. `to: null` remove a
// seção (sem antes/depois é melhor que antes/depois errado).
export const BULK_BEFORE_AFTER_FIXES: Array<{
  slug: string;
  from: { before: string; after: string };
  to: { before: string; after: string } | null;
}> = [
  {
    // O "depois" era um picador manual de cordinha, não o mini
    // processador elétrico; passa a ser a foto do próprio produto.
    slug: "mini-processador-de-alimentos-eletrico-recarregavel-usb",
    from: {
      before: "https://reinata.com.br/site/views/_data/product/polpa-de-alho-1646056232.jpg",
      after: "https://down-br.img.susercontent.com/file/sg-11134201-7rfgu-m3qqv4u0cck6e9",
    },
    to: {
      before: "https://reinata.com.br/site/views/_data/product/polpa-de-alho-1646056232.jpg",
      after: "https://media.bio.site/sites/d202f2e0-ad14-4594-aa50-d3e69ea77c28/drafts/LNXn5KM2z2eAzHg8ApXqH6.webp",
    },
  },
  {
    // O "antes" já era um dispenser automático: par sem sentido.
    slug: "dispenser-automatico-sabonete-liquido-sensor",
    from: {
      before: "https://m.media-amazon.com/images/I/31PkpiXS-GL._SL500_.jpg",
      after: "https://images.nexusapp.co/assets/90/db/a9/512845624.jpg",
    },
    to: null,
  },
];

// Correções da versão 3 (2026-12-16, conferência da inicial):
// 1) A foto de capa da escova removedora de pelos (CDN bd-live/slatic,
//    a mais pesada das três) segurava o cartão no ícone de reserva na
//    fileira "Ofertas para você". As três fotos são reais, do produto
//    certo e carregam (verificado por URL em 16/12); a migração só
//    reordena a galeria para a foto mais leve/rápida (eBay) virar a
//    capa, e apenas quando o banco ainda guarda exatamente a galeria
//    semeada — edição do dono nunca é sobrescrita.
export const BULK_PHOTO_FIXES: Array<{
  slug: string;
  from: string[];
  to: string[];
}> = [
  {
    slug: "escova-removedora-de-pelos-para-pets",
    from: [
      "https://bd-live-21.slatic.net/kf/Se2a0b68296c348cbb4a609cfdb1fb4e3n.jpeg",
      "https://i.pinimg.com/originals/8f/ff/e4/8fffe4a9a80f75bfb074f0e30f9690c9.jpg",
      "https://i.ebayimg.com/images/g/wjcAAOSwmmBjT7MS/s-l1600.jpg",
    ],
    to: [
      "https://i.ebayimg.com/images/g/wjcAAOSwmmBjT7MS/s-l1600.jpg",
      "https://i.pinimg.com/originals/8f/ff/e4/8fffe4a9a80f75bfb074f0e30f9690c9.jpg",
      "https://bd-live-21.slatic.net/kf/Se2a0b68296c348cbb4a609cfdb1fb4e3n.jpeg",
    ],
  },
];

// 2) Produto clonado da Scrubro ("9-in-1 Electric Cleaning Brush",
//    US$ 69,95 convertido para R$ 349,75, 2 avaliações nota 1,0) ficou
//    publicado no catálogo e aparecia na inicial ao lado da escova de
//    verdade (R$ 129,90, 175 avaliações, #/escova), confundindo o
//    cliente. A migração despublica esse duplicado UMA vez (marcador
//    de versão): ele continua no Admin como rascunho/despublicado,
//    nada é apagado, e se o dono republicar depois, a decisão dele
//    fica. A página internacional da escova (US$ 25,98) e as 175
//    avaliações dela não são tocadas.
export const DUPLICATE_PRODUCTS_TO_UNPUBLISH: Array<{
  slug: string;
  titleIncludes: string;
}> = [
  {
    slug: "scrubro-9-in-1-electric-cleaning-brush",
    titleIncludes: "Electric Cleaning Brush",
  },
];

// Correções de cor da versão 4 (2026-12-17, pedido do Flavio): a cor
// padrão/opções de vários produtos não combinavam com a foto da
// vitrine (ex.: cortador "Preto" com foto branca e verde; tapete de
// yoga laranja sem opção laranja). Auditoria visual da foto de capa
// de cada produto: a primeira opção passa a ser a cor da foto e
// rótulo sem confirmação sai em vez de inventar cor. A migração só
// troca quando o banco ainda guarda exatamente os rótulos semeados
// (`from`); edição do dono nunca é sobrescrita.
export const BULK_COLOR_FIXES: Array<{ slug: string; from: string[]; to: string[] }> = [
  { slug: "cortador-de-legumes-multifuncional-com-recipiente", from: ["Preto", "Verde"], to: ["Branco e verde"] },
  { slug: "relogio-inteligente-smartwatch-monitoramento-atividades", from: ["Preto", "Branco"], to: ["Branco", "Preto"] },
  { slug: "suporte-articulado-celular-tablet-para-mesa", from: ["Branco", "Preto"], to: ["Preto", "Branco"] },
  { slug: "organizador-dobravel-para-guarda-roupa", from: ["Cinza", "Azul"], to: ["Azul", "Cinza"] },
  { slug: "jogo-de-lencol-de-microfibra-casal", from: ["Cinza", "Azul"], to: ["Azul", "Cinza"] },
  { slug: "mop-giratorio-com-balde-e-centrifuga", from: ["Azul", "Cinza"], to: ["Verde-água", "Cinza"] },
  { slug: "escova-removedora-de-pelos-para-pets", from: ["Azul", "Rosa"], to: ["Rosa", "Azul"] },
  { slug: "coleira-peitoral-ajustavel-para-cachorro", from: ["Preto", "Vermelho"], to: ["Verde", "Vermelho"] },
  { slug: "brinquedo-interativo-giratorio-para-gatos", from: ["Azul", "Rosa"], to: ["Verde-água", "Azul", "Rosa"] },
  { slug: "massageador-facial-eletrico-recarregavel", from: ["Branco", "Preto"], to: ["Branco e dourado", "Preto"] },
  { slug: "touca-cetim-dormir", from: ["Preto", "Rosa", "Roxo"], to: ["Roxo", "Preto", "Rosa"] },
  { slug: "espelho-maquiagem-led-recarregavel", from: ["Branco", "Rosa"], to: ["Rosa", "Branco"] },
  { slug: "aparador-eletrico-sobrancelha-pelos-faciais", from: ["Branco e rosé", "Preto"], to: ["Rosé", "Preto"] },
  { slug: "necessaire-organizadora-maquiagem-viagem", from: ["Preto", "Rosa", "Bege"], to: ["Cinza", "Preto", "Rosa", "Bege"] },
  { slug: "fita-vedacao-autoadesiva-portas-janelas", from: ["Branco", "Preto", "Cinza"], to: ["Cinza", "Branco", "Preto"] },
  { slug: "garrafa-squeeze-marcador-hidratacao", from: ["Rosa", "Azul", "Verde", "Preto"], to: ["Azul e roxo", "Rosa", "Azul", "Verde", "Preto"] },
  { slug: "tapete-yoga-antiderrapante", from: ["Preto", "Azul", "Rosa", "Roxo"], to: ["Laranja", "Preto", "Azul", "Rosa", "Roxo"] },
  { slug: "mochila-impermeavel-academia-viagem", from: ["Preto", "Cinza", "Azul"], to: ["Cinza", "Preto", "Azul"] },
  { slug: "lousa-magica-lcd-infantil", from: ["Azul", "Rosa", "Preto"], to: ["Rosa", "Azul", "Preto"] },
  { slug: "garrafa-infantil-canudo-alca", from: ["Azul", "Rosa", "Amarelo", "Verde"], to: ["Rosa e azul", "Azul", "Rosa", "Amarelo", "Verde"] },
  { slug: "ventilador-mesa-usb-silencioso", from: ["Branco", "Preto", "Azul"], to: ["Preto", "Branco", "Azul"] },
  { slug: "dispenser-automatico-sabonete-liquido-sensor", from: ["Branco", "Preto"], to: ["Preto e prata", "Branco"] },
];
