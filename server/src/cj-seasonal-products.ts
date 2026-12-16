// Produtos sazonais CJ (2026-12-16, pedido do Flavio): verão (12) e
// Natal (10), só vitrine internacional, página EN, preço US$ com
// margem sobre custo CJ pesquisado (frete internacional à parte no
// checkout; euro converte pela taxa do Admin). SEM avaliações: a CJ
// bloqueia leitura pública; avaliação real só pela API oficial com a
// chave do dono (Admin > Fornecedores > CJ > "Importar avaliações
// reais da CJ"). Fotos equivalentes verificadas quando a CJ bloqueou
// as próprias — conferir logomarca no editor. Natal a 9 dias: nada
// promete entrega antes de 25/12 vindo da China (10-20 dias no pico);
// só armazém local US/EU confirmado cumpre pré-Natal.
import type { CjProduct } from "./cj-products";
export const CJ_SEASONAL_VERSION = 1;
export const CJ_SUMMER_PRODUCTS: CjProduct[] = [
 {
  "slug": "hands-free-neck-fan",
  "category": "eletronicos",
  "title": "Hands-Free Neck Fan",
  "subtitle": "USB rechargeable dual cooling fan for hot days",
  "costUsd": 4.62,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/hands-free-neck-fan-band-hands-free-hanging-usb-rechargeable-dual-cooling-fan-mini-air-cooler-summer-portable-foldable-fan-p-1405839250880073728.html",
  "specs": [
   "3000mAh built-in battery",
   "3 wind speed settings",
   "USB rechargeable, foldable design"
  ],
  "photos": [
   "https://i5.walmartimages.com/asr/5f7a8a27-1b3f-4b5a-8e0c-a2f98052a1aa.f2a5a73b442d3615ae482d2c656211c1.jpeg",
   "https://m.media-amazon.com/images/I/41FENVtPrVL.jpg"
  ]
 },
 {
  "slug": "handheld-turbo-jet-fan-ice-cool",
  "category": "eletronicos",
  "title": "Handheld Turbo Jet Fan with Ice-Cool Plate",
  "subtitle": "High-speed portable fan that cools on contact",
  "costUsd": 4.53,
  "priceUsd": 24.99,
  "sourceUrl": "https://cjdropshipping.com/product/summer-gadget-handheld-turbo-jet-fan-mini-portable-ice-cold-fan-generation-brushless-motor-wind-high-speed-duct-fans-violent-blower-p-1777169512706613248.html",
  "specs": [
   "3600mAh battery, 6+ hours runtime",
   "Ice-cooling plate down to 18°C",
   "3 gears, brushless motor"
  ],
  "photos": [
   "https://ae04.alicdn.com/kf/Sfb4d1cef141f4d65bcb46b4ba6fd0dd90.jpg",
   "https://i.ebayimg.com/images/g/EzEAAOSwktxmL-A2/s-l1600.jpg"
  ]
 },
 {
  "slug": "waterproof-phone-pouch",
  "category": "esporte-e-lazer",
  "title": "Waterproof Phone Pouch",
  "subtitle": "Touchscreen dry bag for beach, pool and boat days",
  "costUsd": 0.94,
  "priceUsd": 12.99,
  "sourceUrl": "https://cjdropshipping.com/product/outdoor-mobile-phone-waterproof-bag-swimming-diving-touch-screen-pvc-p-2502261014381626400.html",
  "specs": [
   "Fits phones up to 7 inches",
   "Touchscreen-friendly PVC window",
   "For swimming, beach and fishing"
  ],
  "photos": [
   "https://media.cdn.kaufland.de/product-images/1024x1024/e707a248eb3baabe791e03b8ba16fba9.jpg",
   "https://ae01.alicdn.com/kf/H1afa7c94a9c645fab9e4b66e57abc8caf.jpg"
  ]
 },
 {
  "slug": "sandproof-beach-blanket",
  "category": "esporte-e-lazer",
  "title": "Sandproof Beach Blanket",
  "subtitle": "Waterproof portable mat for beach, picnic and camping",
  "costUsd": 12.48,
  "priceUsd": 34.99,
  "sourceUrl": "https://eur.cjdropshipping.com/product/waterproof-beach-mat---sandproof-portable-outdoor-blanket-ideal-for-picnics-travel-camping-and-hiking-p-1930460472638701569.html",
  "specs": [
   "Sand shakes off easily",
   "Waterproof and quick-drying",
   "Folds into a compact carry size"
  ],
  "photos": [
   "https://assets.benable.com/rec_object_photos/32616471/full_size/0dea73c794f3eb24cf10.jpeg",
   "https://m.media-amazon.com/images/I/619PuQFCzJS.jpg",
   "https://m.media-amazon.com/images/I/61xzgx1fTCL.jpg"
  ]
 },
 {
  "slug": "instant-cooling-towel",
  "category": "esporte-e-lazer",
  "title": "Instant Cooling Towel",
  "subtitle": "Wet it, wring it, snap it — cold in seconds",
  "costUsd": 0.85,
  "priceUsd": 12.99,
  "sourceUrl": "https://cjdropshipping.com/product/sports-towel-physical-cooling-microfiber-instant-cool-ice-face-towels-for-gym-swimming-yoga-running-cycling-quick-drying-towel-p-0C0F1112-AA16-4AF9-83A9-69B607179034.html",
  "specs": [
   "30x100cm microfiber, nylon + polyester",
   "Reactivates with water, no chemicals",
   "Machine washable, quick drying"
  ],
  "photos": [
   "https://assetly.ordermygear.com/assets/871fe5eb29db10e7ec1878b5608dc0d9883a5cf3",
   "https://assetly.ordermygear.com/assets/d68e4cb7e0158d13ffbd2a98aac47e28d719c611"
  ]
 },
 {
  "slug": "pet-cooling-mat",
  "category": "pet",
  "title": "Pet Cooling Mat",
  "subtitle": "Ice-silk self-cooling pad for dogs and cats",
  "costUsd": 2.64,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/pet-cooling-pad-bed-for-dogs-cats-puppy-kitten-cool-mat-pet-blanket-ice-silk-material-soft-for-summer-sleeping--blue-breathable-p-1357289526732656640.html",
  "specs": [
   "Self-cooling ice silk, no electricity or gel",
   "Sizes S, M and L for small to large pets",
   "Foldable, washable, non-slip bottom"
  ],
  "photos": [
   "https://cdn.ownerclan.com/u0zsAdAFMLzX4Rhqm6hyEaP2C5aMrY9U8aatLj~IIdk/marketize/640/as/v1.jpg",
   "https://cdn.shopify.com/s/files/1/0651/6264/1577/products/8fd4233edcc7b40eb3f9a76800b33750.jpg?v=1710323694"
  ]
 },
 {
  "slug": "bohemian-straw-beach-bag",
  "category": "esporte-e-lazer",
  "title": "Bohemian Straw Beach Bag",
  "subtitle": "Casual summer tote for beach and vacation days",
  "costUsd": 3.34,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/bohemian-style-casual-beach-summer-womens-bag-p-2505220925571603600.html",
  "specs": [
   "Woven straw with polyester lining",
   "Inner zipper pocket",
   "Lightweight, 140g"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/81F+ghSSMzL._AC_SL1500_.jpg",
   "https://i.etsystatic.com/59017062/r/il/d93e1e/6855504543/il_800x800.6855504543_8zlc.jpg"
  ]
 },
 {
  "slug": "smart-insulated-bottle-temperature-display",
  "category": "utensilios-de-cozinha",
  "title": "Smart Insulated Bottle with Temperature Display",
  "subtitle": "450ml stainless steel flask that shows drink temperature",
  "costUsd": 3.19,
  "priceUsd": 22.99,
  "sourceUrl": "https://cjdropshipping.com/product/smart-digital-thermal-bottle-portable-coffee-mug-stainless-steel-water-bottle-in-car-insulated-cup-keep-cold-vacuum-flasks-450ml-p-1737828106674647040.html",
  "specs": [
   "450ml, 316 stainless steel liner",
   "Keeps cold or hot for 6-12 hours",
   "Digital temperature display lid"
  ],
  "photos": [
   "https://img.drz.lazcdn.com/static/bd/p/98fe80e70ba16b168833c8af75d72d34.jpg_720x720q80.jpg",
   "https://assets.dc-onesource.com/0/0/0061ed5125c3d87bdc3720d4010c642c.jpg"
  ]
 },
 {
  "slug": "8-piece-packing-cubes-set",
  "category": "ferramentas-e-utilidades",
  "title": "8-Piece Packing Cubes Set",
  "subtitle": "Travel organizers for clothes, shoes and toiletries",
  "costUsd": 4.62,
  "priceUsd": 24.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/8-piece-set-luggage-divider-bag-travel-storage-clothes-underwear-shoes-organizer-packing-cube-bag-p-1386852733046362112.html",
  "specs": [
   "8 bags in assorted sizes",
   "Waterproof, dustproof polyester",
   "Folds flat when not in use"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71QCzO1JwsL.jpg",
   "https://m.media-amazon.com/images/I/61-Y9PQpqdL._AC_SX679_.jpg"
  ]
 },
 {
  "slug": "magnetic-car-windshield-sunshade",
  "category": "ferramentas-e-utilidades",
  "title": "Magnetic Car Windshield Sunshade Cover",
  "subtitle": "Blocks sun and heat while your car is parked",
  "costUsd": 12.52,
  "priceUsd": 32.99,
  "sourceUrl": "https://cjdropshipping.com/product/magnetic-windshield-cover-p-0387FDE8-F90D-4496-854A-B393B5D2244E.html",
  "specs": [
   "Silver side for summer sun protection",
   "Magnetic fit, waterproof aluminum material",
   "Sizes L and XL"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71BX5pAsqUL.jpg",
   "https://img.tvc-mall.com/uploads/details/670500045A-1.jpg"
  ]
 },
 {
  "slug": "handheld-misting-spray-fan",
  "category": "eletronicos",
  "title": "Handheld Misting Spray Fan",
  "subtitle": "4-speed USB fan with cooling water mist",
  "costUsd": 2.16,
  "priceUsd": 17.99,
  "sourceUrl": "https://cjdropshipping.com/product/portable-handheld-spray-fan-4-speed-water-spray-mist-fan-summer-cooling-artifact-usb-charging-summer-supplies-outdoor-mini-fan-p-2406110841391604400.html",
  "specs": [
   "4 wind speeds plus mist mode",
   "Transparent water tank",
   "USB rechargeable, up to 12 hours use"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/51B6mCv4DRL.jpg",
   "https://img.drz.lazcdn.com/g/kf/S4576471f57dd4ff29b19e26ab7cfed68X.jpg_720x720q80.jpg_.webp"
  ]
 },
 {
  "slug": "pet-cooling-water-bed",
  "category": "pet",
  "title": "Pet Cooling Water Bed",
  "subtitle": "Inflatable water mat that keeps pets cool in summer",
  "costUsd": 2.37,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/summer-cooling-pet-water-bed-cushion-ice-pad-dog-sleeping-square-mat-for-puppy-dogs-cats-pet-kennel-cool-cold-p-2406120341111620600.html",
  "specs": [
   "Fill with water for a cool resting surface",
   "65cm and 100cm sizes",
   "Durable thickened PVC"
  ],
  "photos": [
   "https://cdn.shopify.com/s/files/1/0877/5470/3138/files/Summer_Cooling_Pet_Water_Bed_1.jpg?v=1723894559",
   "https://m.media-amazon.com/images/I/81slu77pc-L._AC_SL1500_.jpg"
  ]
 }
];
export const CJ_CHRISTMAS_PRODUCTS: CjProduct[] = [
 {
  "slug": "christmas-glass-art-goblet",
  "category": "utensilios-de-cozinha",
  "title": "Christmas Glass Art Goblet",
  "subtitle": "Hand-painted festive goblet for holiday tables and gifts",
  "costUsd": 6.5,
  "priceUsd": 29.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/christmas-glass-art-cup-glass-goblet-p-2608150524461615000.html",
  "specs": [
   "Decorative Christmas glass goblet",
   "Made for festive table settings and gifting",
   "Fragile item - confirm protective packaging before selling"
  ],
  "photos": [
   "https://cc-west-usa.cjdropshipping.com/operation-center/file_202611260252452125784798139260928.png",
   "https://img-va.myshopline.com/image/store/1670402155280/cqimvu1698655229829.jpg?w=800&h=800"
  ]
 },
 {
  "slug": "christmas-glow-wall-silhouette-lights",
  "category": "casa-e-decoracao",
  "title": "Christmas Glow Wall Silhouette Lights",
  "subtitle": "Backlit Santa sleigh wall decor with a warm festive glow",
  "costUsd": 8.9,
  "priceUsd": 34.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/christmas-glow-wall-silhouette-lights-p-2609100759101601400.html",
  "specs": [
   "Santa sleigh and reindeer silhouette design",
   "Decorative LED backlight for walls",
   "Confirm size, power source and indoor/outdoor use on CJ"
  ],
  "photos": [
   "https://cc-west-usa.cjdropshipping.com/operation-center/file_202611260253562125785094852714496.png",
   "https://img-va.myshopline.com/image/store/1787189877913/fe-(4).png?h=2048&q=90&w=2048"
  ]
 },
 {
  "slug": "christmas-tree-string-lights",
  "category": "casa-e-decoracao",
  "title": "Christmas Tree String Lights",
  "subtitle": "Festive LED string lights for trees, shelves and party decor",
  "costUsd": 4.2,
  "priceUsd": 19.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/halloween-christmas-tree-string-lights-p-2609280741121627500.html",
  "specs": [
   "Seasonal LED string light design",
   "For Christmas trees, shelves and festive displays",
   "Confirm length, light count and power source on CJ"
  ],
  "photos": [
   "https://cc-west-usa.cjdropshipping.com/operation-center/file_202611260255462125785558486884352.png",
   "https://m.media-amazon.com/images/I/71OIw6FvXuL.jpg"
  ]
 },
 {
  "slug": "festive-santa-tissue-holder",
  "category": "casa-e-decoracao",
  "title": "Festive Santa Tissue Holder",
  "subtitle": "A cheerful Santa tissue holder for desks, tables and bathrooms",
  "costUsd": 3.8,
  "priceUsd": 17.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/creative-santa-claus-tissue-holder---festive-holiday-desktop-napkin-box-organizer-for-home-decoration-p-2610290228161601400.html",
  "specs": [
   "Santa Claus holiday design",
   "Desktop tissue and napkin organizer",
   "Confirm tissue size compatibility on CJ"
  ],
  "photos": [
   "https://cc-west-usa.cjdropshipping.com/operation-center/file_202611260257422125786042534731776.png",
   "https://images.nexusapp.co/assets/dc/ec/41/133772798.jpg"
  ]
 },
 {
  "slug": "led-spiral-christmas-tree-table-light",
  "category": "casa-e-decoracao",
  "title": "LED Spiral Christmas Tree Table Light",
  "subtitle": "Warm-white spiral tree light for mantels, desks and bedside tables",
  "costUsd": 4.7,
  "priceUsd": 24.99,
  "sourceUrl": "https://cjdropshipping.com/product/led-christmas-tree-spiral-light-table-ornament-wrought-iron-xmas-tree-bedroom-desk-lamp-christmas-atmosphere-night-light-decor-p-2409270619361600100.html",
  "specs": [
   "Metal spiral tree with warm white LED light",
   "Approx. 12 x 12 x 33 cm, 4.5V",
   "IP42 indoor table decoration"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71Xc5lWiPDL.jpg"
  ]
 },
 {
  "slug": "lighted-robin-christmas-wreath",
  "category": "casa-e-decoracao",
  "title": "Lighted Robin Christmas Wreath",
  "subtitle": "LED holiday wreath for doors, walls and winter home decor",
  "costUsd": 6.6,
  "priceUsd": 29.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/creative-lighted-robin-christmas-wreath---versatile-holiday-door-decor-with-led-lights-for-winter-seasonal-home-decoration-p-2611040730001621600.html",
  "specs": [
   "Christmas wreath with LED lights",
   "Robin, balls, bird and squirrel style options on CJ",
   "Handmade-look pinecone holiday decor"
  ],
  "photos": [
   "https://storekyloe.co.uk/cdn/shop/files/Scene_Grid_2.png?v=1790065286&width=400",
   "https://storekyloe.co.uk/cdn/shop/files/Scene_Grid_3.png?v=1790065289&width=400"
  ]
 },
 {
  "slug": "3d-christmas-stocking",
  "category": "casa-e-decoracao",
  "title": "3D Christmas Stocking",
  "subtitle": "Plush Santa, snowman or reindeer stocking for gifts and candy",
  "costUsd": 2.33,
  "priceUsd": 14.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/christmas-stocking-socks-snowman-santa-elk-xmas-fireplace-xmas-tree-ornaments-new-year-candy-bag-gift-christmas-decor-p-122125A0-E459-4986-B512-F92C606B99BB.html",
  "specs": [
   "Santa, snowman and elk design options",
   "Large opening for candy, cards and small gifts",
   "Hanging loop for fireplace, tree, stairs or bed"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/91Xn2J-tAuL._AC_SL3840_.jpg",
   "https://m.media-amazon.com/images/I/81DOsOH2jIL.jpg"
  ]
 },
 {
  "slug": "christmas-dog-triangle-bandana",
  "category": "pet",
  "title": "Christmas Dog Triangle Bandana",
  "subtitle": "Double-layer red and green holiday bandana for festive pet photos",
  "costUsd": 0.83,
  "priceUsd": 9.99,
  "sourceUrl": "https://eur.cjdropshipping.com/product/christmas-dog-triangle-bandana-double-layer-dog-bandana-p-1431497450585198592.html",
  "specs": [
   "Double-layer printed polyester bandana",
   "Red and green Christmas color options",
   "Size L listed as approx. 70 x 48 x 48 cm on CJ"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71WMHvV1r-L.jpg",
   "https://m.media-amazon.com/images/I/715lpJ1ljfL.jpg_BO30,255,255,255_UF900,850_SR1910,1000,0,C_QL100_.jpg"
  ]
 },
 {
  "slug": "rechargeable-double-sided-hand-warmer",
  "category": "esporte-e-lazer",
  "title": "Rechargeable Double-Sided Hand Warmer",
  "subtitle": "USB rechargeable pocket hand warmer with digital display",
  "costUsd": 6.63,
  "priceUsd": 24.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/large-capacity-double-sided-heating-digital-display-usb-charging-portable-hand-warmer-p-2504100431151608300.html",
  "specs": [
   "Double-sided heating design",
   "Digital display and USB charging",
   "Portable pocket size for winter days and travel"
  ],
  "photos": [
   "https://f.nooncdn.com/p/pzsku/ZE2B84ECB93E5D0C8EA82Z/45/_/1771729133/e62a4727-f6ab-45ee-80e7-22b9919b7fb6.jpg?width=800",
   "https://m.media-amazon.com/images/I/71SWfNh0YiL.jpg"
  ]
 },
 {
  "slug": "diy-christmas-led-cube-lamp-kit",
  "category": "infantil",
  "title": "DIY Christmas LED Cube Lamp Kit",
  "subtitle": "Build-your-own Santa and snowman LED cube lamp for kids",
  "costUsd": 1.45,
  "priceUsd": 14.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/christmas-diy-decorations-mirror-and-led-cube-lamp-3d-santa-claus-snowman-tree-christmas-lights-diy-material-kit-for-xmas-decor-p-2410100856251619900.html",
  "specs": [
   "DIY Christmas LED cube lamp material kit",
   "USB powered, 5V",
   "Approx. 12 x 12 x 12 cm finished cube"
  ],
  "photos": [
   "https://down-vn.img.susercontent.com/file/vn-11134207-7ras8-m3maqtlhrgzg1f"
  ]
 }
];
export const CJ_SEASONAL_PRODUCTS: CjProduct[] = [...CJ_SUMMER_PRODUCTS, ...CJ_CHRISTMAS_PRODUCTS];
