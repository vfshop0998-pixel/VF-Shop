// Produtos internacionais da CJ Dropshipping (2026-12-16, pedido do
// Flavio): cerca de 50 produtos com tendência fora do Brasil, para a
// vitrine internacional (mercado "intl", página em inglês, preço em
// US$ e conversão € pela taxa do Admin). O link/SKU do fornecedor fica
// só no Admin/vitrine interna (supplier/sourceUrl), nunca na página do
// cliente. SEM avaliações: a CJ bloqueia a leitura pública com
// verificação humana e não expõe avaliação individual importável —
// nenhum produto entra com avaliação inventada. Fotos: a CJ também
// bloqueou as fotos; entraram fotos reais de produto equivalente
// (como nos 53 produtos em massa) para o dono conferir/trocar no
// editor se alguma tiver logomarca de outra loja. Preço: custo CJ
// pesquisado x margem (frete internacional cobrado à parte no
// checkout); sem preço "de" inventado.
export type CjProduct = {
  slug: string;
  category: string;
  title: string;
  subtitle: string;
  costUsd: number;
  priceUsd: number;
  sourceUrl: string;
  specs: string[];
  photos: string[];
  // Opcionais (leva 2026-12-16 roupas/aspiradores/limpeza/tecidos):
  // variações tamanho/cor da fonte, par antes/depois SOMENTE quando
  // coerente e honesto do próprio tipo de cena, e vídeo quando exposto.
  variations?: Array<{ name: string; options: string[] }>;
  beforeAfter?: { before: string; after: string } | null;
  videoUrl?: string;
  group?: string;
};
export const CJ_CATALOG_VERSION = 1;
export const CJ_PRODUCTS: CjProduct[] = [
 {
  "slug": "portable-usb-rechargeable-blender",
  "category": "utensilios-de-cozinha",
  "title": "Portable USB Rechargeable Blender",
  "subtitle": "Blend smoothies and juices anywhere, no outlet needed",
  "costUsd": 3.26,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/portable-blender-with-usb-rechargeable-mini-kitchen-fruit-juice-mixer-home-simple-portable-electric-mini-juicer-p-1543179507669151744.html",
  "specs": [
   "USB rechargeable portable blender cup",
   "Blends fruit, ice and protein shakes on the go",
   "Compact size for gym, office and travel"
  ],
  "photos": [
   "https://ae01.alicdn.com/kf/Hab55d4db6fdc4f2791f170980d1ad0372.jpg",
   "https://urbanbazaar.pk/cdn/shop/files/PortableJuicerblender1.png?v=1780228044",
   "https://ae01.alicdn.com/kf/Hcf60464492bd4eda88e0abfe429120f0Z.jpg"
  ]
 },
 {
  "slug": "350ml-electric-juicer-blender-usb-rechargeable",
  "category": "utensilios-de-cozinha",
  "title": "350ml Electric Juicer Blender USB Rechargeable",
  "subtitle": "Fresh juice in seconds with a rechargeable portable blender",
  "costUsd": 13.54,
  "priceUsd": 40.99,
  "sourceUrl": "https://cjdropshipping.com/product/350ml-electric-juicer-blender-mixer-usb-rechargeable-machine-household-portable-blender-maker-cup-kitchen-tool-kit-p-1392009095543918592.html",
  "specs": [
   "350ml portable electric juicer blender",
   "USB rechargeable battery",
   "Easy to clean cup and blades"
  ],
  "photos": [
   "https://img-va.myshopline.com/image/store/1688953835784/n5pk8p23870057048036721073979926.png?w=611&h=615",
   "https://image.doba.com/dg5-keKUbMIFuPvl/169oz-portable-fruit-blender-electric-rechargeable-juice-cup-for-shakes-smoothies-juice-personal-fruit-mixer-with-6-blades.webp"
  ]
 },
 {
  "slug": "12-in-1-vegetable-chopper-and-slicer",
  "category": "utensilios-de-cozinha",
  "title": "12-in-1 Vegetable Chopper and Slicer",
  "subtitle": "Chop, slice and dice vegetables in seconds",
  "costUsd": 2.99,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/12pcs-multifunctional-vegetable-chopper-handle-food-grate-food-chopper-vegetable-slicer-dicer-cut-kitchen-gadgets-p-1374636151603859456.html",
  "specs": [
   "12-piece multifunctional vegetable chopper set",
   "Interchangeable blades for slicing and dicing",
   "Container catches everything, less mess"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71aW5Xah+2L.jpg",
   "https://cdn.shopify.com/s/files/1/0437/5812/5223/files/2_ec8b3f97-510f-4fe2-88b1-f7eb70c65f84.webp?v=1712556551",
   "https://s13emagst.akamaized.net/products/82771/82770105/images/res_d811e471089d8b8a34c1cd824fcbf591.jpg?width=80&amp;height=80&amp;hash=C3180D17CDC99D86A139C1C2FEF72023"
  ]
 },
 {
  "slug": "stainless-steel-onion-holder-slicer",
  "category": "utensilios-de-cozinha",
  "title": "Stainless Steel Onion Holder Slicer",
  "subtitle": "Hold and slice onions and tomatoes safely and evenly",
  "costUsd": 7.98,
  "priceUsd": 23.99,
  "sourceUrl": "https://cjdropshipping.com/product/onion-holder-slicer-vegetable-tools-tomato-cutter-stainless-steel-kitchen-gadget-p-F16CEA79-E28B-4F3C-9749-C331D89845D7.html",
  "specs": [
   "Stainless steel onion holder and slicer",
   "Even slices for onion, tomato and more",
   "Keeps fingers away from the knife"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/61nwr644paL._AC_SL3840_.jpg",
   "https://site.cdnfile.io/www.drsathome.com/cc9f917b53100561a7d01c11217743ba.webp",
   "https://down-ph.img.susercontent.com/file/sg-11134201-22100-cmrzgx5c6miv27"
  ]
 },
 {
  "slug": "2-in-1-oil-sprayer-bottle",
  "category": "utensilios-de-cozinha",
  "title": "2-in-1 Oil Sprayer Bottle",
  "subtitle": "Spray or pour olive oil with full control",
  "costUsd": 3.01,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/2-in-1-oil-sprayer-bottle-bbq-cooking-oil-dispenser-olive-oil-pourers-sprayer-kitchen-baking-oil-mister-vinegar-bottle-p-1715574082122551296.html",
  "specs": [
   "2-in-1 oil sprayer and pourer bottle",
   "Fine mist for air fryer, salad and BBQ",
   "Refillable glass bottle"
  ],
  "photos": [
   "https://www.picclickimg.com/-3AAAOSwA2ZmVUWw/2-In-1-Oil-Sprayer-Bottle-BBQ-Cooking.webp",
   "https://cookify-india.myshopify.com/cdn/shop/files/rn-image_picker_lib_temp_36ea2f3c-3d57-46d0-aa8e-59748d0a5b46.png?v=1779764667&width=324",
   "https://4fa9d1-3.myshopify.com/cdn/shop/files/d41f71b6-691f-4715-a443-7968022ddfb4.jpg?v=1763106130&width=550"
  ]
 },
 {
  "slug": "electric-milk-frother-hot-and-cold",
  "category": "utensilios-de-cozinha",
  "title": "Electric Milk Frother Hot and Cold",
  "subtitle": "Cafe-style foam for coffee and matcha at home",
  "costUsd": 15.75,
  "priceUsd": 46.99,
  "sourceUrl": "https://cjdropshipping.com/product/milk-frother-household-hot-and-cold-milk-bubbler-p-2507240731511615200.html",
  "specs": [
   "Hot and cold milk frothing",
   "For lattes, cappuccinos and matcha",
   "Compact countertop design"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/61wTn1IaLiL._AC_SL640_.jpg",
   "https://hellskitchenfleamarket.com/wp-content/uploads/2026/04/B0FL213J17_customer_1.jpg",
   "https://cdn.netzshopping.de/productimages/6/H/9/B0FSK389H6.jpg"
  ]
 },
 {
  "slug": "3-in-1-handheld-cheese-grater",
  "category": "utensilios-de-cozinha",
  "title": "3-in-1 Handheld Cheese Grater",
  "subtitle": "Grate cheese and vegetables fast, with less mess",
  "costUsd": 1.18,
  "priceUsd": 19.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/3-in-1-cheese-grater-portable-handheld-stainless-steel-vegetable-grater-kitchen-tools-efficient-food-graters-home-kitchen-gadgets-p-2407180755461615700.html",
  "specs": [
   "3-in-1 stainless steel handheld grater",
   "For cheese, vegetables and zest",
   "Portable and easy to store"
  ],
  "photos": [
   "https://assets.kogan.com/images/willway/WLW-YTAZ09S756183X2/8-19cbe561a0-9.jpg?auto=webp&amp;bg-color=fff&amp;canvas=100%2C66&amp;fit=bounds&amp;height=66&amp;quality=90&amp;width=100",
   "https://m.media-amazon.com/images/I/51xGdoXa8qL.jpg",
   "https://i5.walmartimages.com/seo/UHIAGREE-Cheese-Grater-with-Handle-3in-1Hand-Held-Cheese-Grater-Rotary-for-Chocolate-Vegetable-White_88ca6ae8-957e-4122-ab64-9ef304370593.ed17ced311772dc541fa454ea9f7d9e8.jpeg?odnHeight=576&odnWidth=576&odnBg=FFFFFF"
  ]
 },
 {
  "slug": "retro-aroma-diffuser-led-night-light",
  "category": "casa-e-decoracao",
  "title": "Retro Aroma Diffuser LED Night Light",
  "subtitle": "Vintage lamp look with relaxing aromatherapy mist",
  "costUsd": 6.81,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/retro-light-aroma-diffuser-essential-oil-led-light-filament-night-light-air-humidifier-for-home-p-1635915397646004224.html",
  "specs": [
   "Retro LED filament night light design",
   "Essential oil aroma diffuser and humidifier",
   "Warm ambient light for bedroom or desk"
  ],
  "photos": [
   "https://turbotech.co/wp-content/uploads/2023/06/70a318e4-c049-4052-b72d-fd6a52bbb872.jpg",
   "https://www.funsharings.com/cdn/shop/products/Vintage-Table-Lamp-Humidifier-Aroma-Diffuser-LED-Candle-Flame-Night-Light-Retro-USB-Air-Aromatherapy-Humidifier-for-Home-Living-Rooms-Bedroom-Army-Green.jpg?v=1680105311&width=1946",
   "https://turbotech.co/wp-content/uploads/2023/06/26a814f7-f756-4fdb-995a-c48967031e4b-510x510.jpg"
  ]
 },
 {
  "slug": "flame-aroma-diffuser-humidifier",
  "category": "casa-e-decoracao",
  "title": "Flame Aroma Diffuser Humidifier",
  "subtitle": "Realistic flame effect with soothing cool mist",
  "costUsd": 5.73,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/new-humidifier-colorful-simulation-flame-aroma-diffuser-desktop-creativity-humidifier-for-home-room-p-1694607197482782720.html",
  "specs": [
   "Colorful simulated flame effect",
   "Aroma diffuser and desktop humidifier",
   "Quiet operation for sleep and work"
  ],
  "photos": [
   "https://i.ebayimg.com/images/g/y9AAAOSwUYJjMeFD/s-l400.jpg",
   "https://m.media-amazon.com/images/I/71+SDMHPVGL.jpg",
   "https://5.imimg.com/data5/SELLER/Default/2024/6/428533403/BV/WN/XZ/109105468/humidifire-1-500x500.jpg"
  ]
 },
 {
  "slug": "volcanic-flame-jellyfish-aroma-diffuser",
  "category": "casa-e-decoracao",
  "title": "Volcanic Flame Jellyfish Aroma Diffuser",
  "subtitle": "Jellyfish mist effect and night light in one",
  "costUsd": 8.29,
  "priceUsd": 24.99,
  "sourceUrl": "https://cjdropshipping.com/product/volcanic-flame-aroma-essential-oil-diffuser-usb-portable-jellyfish-air-humidifier-night-light-lamp-fragrance-humidifier-p-1602125961166860288.html",
  "specs": [
   "Volcanic flame and jellyfish mist modes",
   "USB powered aroma diffuser",
   "Night light lamp for home fragrance"
  ],
  "photos": [
   "https://down-vn.img.susercontent.com/file/vn-11134207-7r98o-lop8fmg688k00c@resize_w1920_nl.webp",
   "https://bodega369.com/cdn/shop/files/BlackVolcanoModel.png?v=1786832486&width=3840",
   "https://nongtdumarkets.mydurable.com/_next/image?url=https%3A%2F%2Fcdn.durable.co%2Fblocks%2F17nv8U1mbEZWZfuKSSch4rs9ajWetxLc1Pwno0wnT88vMvqn2m858lBCECK6P0i8.jpg&w=768&q=90"
  ]
 },
 {
  "slug": "waterless-essential-oil-diffuser",
  "category": "casa-e-decoracao",
  "title": "Waterless Essential Oil Diffuser",
  "subtitle": "Pure essential oil aroma, no water needed",
  "costUsd": 10.07,
  "priceUsd": 29.99,
  "sourceUrl": "https://cjdropshipping.com/product/two-fluid-waterless-essential-oil-machine-cold-mist-aroma-diffuser-home-fragrance-p-2411160528521605100.html",
  "specs": [
   "Waterless cold-mist essential oil diffuser",
   "Two-fluid atomization for stronger scent",
   "For home, office and car"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/61vi4yJMWlL.jpg",
   "https://m.media-amazon.com/images/I/51wNKFPm+xL._AC_SX679_.jpg",
   "https://images-na.ssl-images-amazon.com/images/I/61SdM6OrVsL.jpg"
  ]
 },
 {
  "slug": "flame-humidifier-with-timer-usb",
  "category": "casa-e-decoracao",
  "title": "Flame Humidifier with Timer USB",
  "subtitle": "Cozy flame glow and timed aromatherapy",
  "costUsd": 4.19,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/timing-simulation-aroma-diffuser-usb-household-flame-humidifier--aromatherapy-machine-spray-air-flame-humidifier-diffuser-p-2409120357171620500.html",
  "specs": [
   "Simulated flame humidifier with timer",
   "USB household aroma diffuser",
   "Auto shut-off when water runs out"
  ],
  "photos": [
   "https://d3v6nf0h4ecpfv.cloudfront.net/wp-content/uploads/2024/12/31211616/img_alibaba_1735650880_5.jpg",
   "https://m.media-amazon.com/images/I/61iwqA-UgoL.SS700.jpg",
   "https://m.media-amazon.com/images/I/41Rs17U3ZOL.jpg"
  ]
 },
 {
  "slug": "2-in-1-pet-hair-removal-roller",
  "category": "pet",
  "title": "2-in-1 Pet Hair Removal Roller",
  "subtitle": "Remove pet hair from sofas, beds and clothes",
  "costUsd": 1.39,
  "priceUsd": 19.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/2-in-1-pet-hair-removal-roller-multifunctional-portable-washable-hair-removal-brush-pet-supplies-p-1777181071063396352.html",
  "specs": [
   "2-in-1 reusable pet hair removal roller",
   "Washable, no sticky refills to buy",
   "For sofa, bed, carpet and clothes"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71eiOTxAX0L.jpg",
   "https://m.media-amazon.com/images/I/61DKn0zdGzL.jpg",
   "https://m.media-amazon.com/images/I/71K+2Oa7lIL.SS700.jpg"
  ]
 },
 {
  "slug": "reusable-washable-lint-roller-ball",
  "category": "pet",
  "title": "Reusable Washable Lint Roller Ball",
  "subtitle": "Washable sticky gel ball that picks up hair and dust",
  "costUsd": 1.65,
  "priceUsd": 19.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/reusable-hair-remover-ball-pet-hair-lint-roller-clothes-dust-cleaning-ball-washable-sticky-gel-lint-rollers-tool-for-cat-dog-p-2407091017101605500.html",
  "specs": [
   "Reusable washable sticky gel lint ball",
   "Picks up pet hair, lint and dust",
   "Rinse with water and reuse"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71E8CUmn9ZL.jpg",
   "https://img.ltwebstatic.com/images3_spmp/2024/08/02/bb/1722586403d1cb904ea60e503231355966f68c7e3f.jpg",
   "https://charmingcharlie.com/cdn/shop/files/washable-reusable-lint-roller-ball-182786.jpg?v=1767716107&width=740"
  ]
 },
 {
  "slug": "self-cleaning-pet-hair-remover-brush",
  "category": "pet",
  "title": "Self-Cleaning Pet Hair Remover Brush",
  "subtitle": "Roll, empty, repeat: fur gone in seconds",
  "costUsd": 1.47,
  "priceUsd": 19.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/2-1-reusable-pet-hair-remover-brush-lint-roller-portable-effective-self-cleaning-tool-for-cat-dog-fur-hair-dust-removal-brush-p-1368888013161107456.html",
  "specs": [
   "Self-cleaning pet hair remover brush",
   "Built-in fur collection chamber",
   "For cat and dog hair on furniture"
  ],
  "photos": [
   "https://bd-live-21.slatic.net/kf/Se2a0b68296c348cbb4a609cfdb1fb4e3n.jpeg",
   "https://m.media-amazon.com/images/I/61KN5ko68HL.jpg",
   "https://trendha.com/cdn/shop/files/f74384a41ebd48a9c54978930696ccf5.jpg?v=1730657085&width=1080"
  ]
 },
 {
  "slug": "stainless-steel-pet-grooming-brush",
  "category": "pet",
  "title": "Stainless Steel Pet Grooming Brush",
  "subtitle": "Detangle and deshed with a gentle massage comb",
  "costUsd": 1.99,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/stainless-steel-pet-grooming-brush---cat-dog-hair-removal-comb-with-massage-function-for-detangling-and-cleaning-p-1648989475315396608.html",
  "specs": [
   "Stainless steel grooming comb",
   "Massage function for cats and dogs",
   "Removes loose hair and tangles"
  ],
  "photos": [
   "https://img-va.myshopline.com/image/store/2004952292/1679367631642/steel-filament_990x.jpg?w=1140&h=1140",
   "https://cdn.shopify.com/s/files/1/0933/6504/3481/files/mypetmichael-gray-stainless-steel-comb-for-dog-41747863339286.jpg?v=1741701873",
   "https://cc-west-usa.oss-accelerate.aliyuncs.com/16367616/1636804500054.jpg?x-oss-process=image%2Fformat%2Cwebp"
  ]
 },
 {
  "slug": "stainless-steel-cat-water-fountain",
  "category": "pet",
  "title": "Stainless Steel Cat Water Fountain",
  "subtitle": "Fresh circulating water your cat will love",
  "costUsd": 10.22,
  "priceUsd": 30.99,
  "sourceUrl": "https://cjdropshipping.com/product/pet-cat-dog-stainless-steel-automatic-circulation-water-dispenser-intelligent-fountain-pets-accessories-p-1651788214971146240.html",
  "specs": [
   "Stainless steel automatic water fountain",
   "Circulating filtered water",
   "Encourages cats and small dogs to drink"
  ],
  "photos": [
   "https://images-na.ssl-images-amazon.com/images/I/61wrEOJcELL.jpg",
   "https://m.media-amazon.com/images/I/71WNDxC52uL._AC_US500_.jpg",
   "https://honeyandpaw.com/cdn/shop/files/stainless-steel-cat-water-fountain-2-2l__08__P277-var-fountain_1c9a2796-dd32-4d82-af6e-ebf8eb622256.jpg?v=1788717502&width=324"
  ]
 },
 {
  "slug": "interactive-rolling-cat-toy-ball",
  "category": "pet",
  "title": "Interactive Rolling Cat Toy Ball",
  "subtitle": "Self-rolling ball that keeps cats active",
  "costUsd": 0.95,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/interactive-cat-toy-ball-super-drive-cat-rolling-ball-p-2409030737241626200.html",
  "specs": [
   "Interactive self-rolling cat toy ball",
   "Super-drive motion cats chase",
   "Rechargeable, quiet rolling"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/61cVFKA2HIL.jpg",
   "https://m.media-amazon.com/images/I/61tDCMfkuOL.jpg",
   "https://static-01.daraz.lk/p/fd4d7fcfc07a2144b47c2b41246022a6.jpg"
  ]
 },
 {
  "slug": "food-dispensing-dog-puzzle-toy",
  "category": "pet",
  "title": "Food Dispensing Dog Puzzle Toy",
  "subtitle": "Slow feeding and mental stimulation in one toy",
  "costUsd": 2.39,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/food-dispensing-dog-toy-tumbler-leaky-food-ball-puzzle-toys-interactive-slowly-feeding-protect-stomach-increase-intelligence-pets-toy-pet-products-p-1753982835490304000.html",
  "specs": [
   "Tumbler food-dispensing puzzle ball",
   "Slows down fast eaters",
   "Interactive play for dogs"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71cmtvbZ59L._AC_US1400_.jpg",
   "https://i5.walmartimages.com/seo/Slow-Feeder-Dog-Bowl-Pet-Puzzle-Interactive-Toys-Large-Medium-Small-Dogs-Puppy-Food-Treat-Dispenser-IQ-Training-Mental-Stimulation-Enrichment-Blue_37fce038-0b1f-47b8-acdb-3c2ef80fddbf.c083ca5f8282480cfd2b7a3661009321.jpeg",
   "https://cdn.shopify.com/s/files/1/0917/5629/8521/files/O1CN01L4ZYJ21Yqt4ED8DCc__2216871543111-0-cib.jpg?v=1750307012"
  ]
 },
 {
  "slug": "led-reflective-dog-harness-usb",
  "category": "pet",
  "title": "LED Reflective Dog Harness USB",
  "subtitle": "Be seen on night walks with a glowing harness",
  "costUsd": 4.7,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/led-luminous-dog-harness-led-usb-charging-dog-chest-strap-vest-pet-safety-reflective-harness-pet-vest-for-puppy-large-dog-pet-products-p-1742131093098205184.html",
  "specs": [
   "LED luminous reflective safety harness",
   "USB rechargeable light",
   "Adjustable chest strap vest"
  ],
  "photos": [
   "https://solveitbro.com/cdn/shop/files/sib-hn-charge_1000x.png?v=3700558783926326108",
   "https://i.ebayimg.com/images/g/bUYAAOSwn05mPSUX/s-l1600.jpg",
   "https://howlingheights.ca/cdn/shop/files/led-dog-harness-no-text.webp?v=1779755676&width=832"
  ]
 },
 {
  "slug": "electric-makeup-brush-cleaner-usb",
  "category": "beleza-e-cuidados",
  "title": "Electric Makeup Brush Cleaner USB",
  "subtitle": "Clean and dry makeup brushes in seconds",
  "costUsd": 4.53,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/women-eye-shadow-brush-cleaning-tool-portable-electric-makeup-brush-cleaner-machine-with-usb-charging-automatic-cosmetic-brush-p-1638751740415717376.html",
  "specs": [
   "Portable electric makeup brush cleaner",
   "USB charging automatic cleaning",
   "Fits most brush sizes"
  ],
  "photos": [
   "https://www.paradetect.com/wp-content/uploads/2025/04/A-T-8-amzn-1.jpg",
   "https://www.goshopping.com.mk/cdn/shop/files/cistac_za_cetki_za_sminki_1.jpg?v=1751896361&width=416"
  ]
 },
 {
  "slug": "silicone-ice-face-roller",
  "category": "beleza-e-cuidados",
  "title": "Silicone Ice Face Roller",
  "subtitle": "Depuff and refresh skin with cold therapy",
  "costUsd": 1.72,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/silicone-ice-face-roller-contour-shrink-pores-remove-dark-circles-massage-skin-beauty-facial-roller-for-eyes-neck-skin-care-tool-p-1764139609648271360.html",
  "specs": [
   "Silicone ice roller for face and neck",
   "Helps reduce puffiness and dark circles",
   "Reusable, fill and freeze"
  ],
  "photos": [
   "https://luxeline.shop/cdn/shop/files/ice-roller-main-bg.jpg?v=1795289675&width=3840",
   "https://bellaforever.co.uk/cdn/shop/files/blue-silicone-ice-face-roller-cooling-facial-massager-6672320.jpg?v=1791970570&width=1000"
  ]
 },
 {
  "slug": "self-cleaning-hair-brush-one-key",
  "category": "beleza-e-cuidados",
  "title": "Self-Cleaning Hair Brush One-Key",
  "subtitle": "One press and trapped hair comes right out",
  "costUsd": 2.37,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/self-cleaning-hair-brush-for-women-one-key-cleaning-hair-loss-airbag-massage-scalp-comb-anti-static-hairbrush-p-1555107261473894400.html",
  "specs": [
   "One-key self-cleaning hair brush",
   "Airbag scalp massage comb",
   "Anti-static detangling"
  ],
  "photos": [
   "https://i5.walmartimages.com/seo/Aosijia-Self-Cleaning-Hair-Brush-for-Women-One-key-Cleaning-Hair-Comb-Anti-Static-Hairbrush-White_2cc11ae4-7440-4020-baa4-b9c86bcdc0ae.486df21ed051faa380ef5cc61a6d12ce.jpeg?odnHeight=768&odnWidth=768&odnBg=FFFFFF",
   "https://cdn.shopify.com/s/files/1/0649/9064/2416/files/Easy_Clean_Hairbrush_1024x1024.jpg?v=1764231107",
   "https://ae01.alicdn.com/kf/Sf65e4a60d4b743e084173836469cb432l/Self-Cleaning-Hair-Brush-for-Women-One-key-Cleaning-Hair-Loss-Airbag-Massage-Scalp-Comb-Anti.jpg"
  ]
 },
 {
  "slug": "self-cleaning-anti-static-hair-brush",
  "category": "beleza-e-cuidados",
  "title": "Self-Cleaning Anti-Static Hair Brush",
  "subtitle": "Detangle curly hair and clean the brush in one press",
  "costUsd": 9.98,
  "priceUsd": 29.99,
  "sourceUrl": "https://cjdropshipping.com/product/one-key-self-cleaning-hair-brush-for-women-curly-hair-brush--anti-static-airbag-massage-comb--airbag-massage-scalp-comb-professional-detangling-one-key-self-cleaning-p-1634514116339978240.html",
  "specs": [
   "One-key self-cleaning design",
   "Anti-static airbag massage comb",
   "For curly and straight hair"
  ],
  "photos": [
   "https://packabit.com/cdn/shop/files/10842716.jpg?v=1741102395&width=550",
   "https://m.media-amazon.com/images/I/61fA+ne7ivL.jpg",
   "https://everydayfavourites.co.uk/wp-content/uploads/2026/12/hair-brush-retractable-standing-1.jpg"
  ]
 },
 {
  "slug": "scalp-massage-oil-atomization-comb",
  "category": "beleza-e-cuidados",
  "title": "Scalp Massage Oil Atomization Comb",
  "subtitle": "Massage and nourish scalp and hair together",
  "costUsd": 17.41,
  "priceUsd": 51.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/head-therapy-massage-instrument-hair-essential-oil-atomization-comb-p-2406150238131602800.html",
  "specs": [
   "Head therapy scalp massage comb",
   "Essential oil atomization",
   "Relaxing daily hair care ritual"
  ],
  "photos": [
   "https://beautygirl.pk/cdn/shop/files/unisex-transparent-essential-oil-applicator-massage-comb-wit_4d4c4b_50021676-286f-4042-af83-8140aff3e278.webp?v=1793708415&width=1445",
   "https://m.media-amazon.com/images/I/61F0AVy7fHL.jpg",
   "https://mobify.ae/cdn/shop/files/518I69j4BgL._AC_SL1500.jpg?v=1787750017&width=713"
  ]
 },
 {
  "slug": "facial-and-neck-beauty-massager",
  "category": "beleza-e-cuidados",
  "title": "Facial and Neck Beauty Massager",
  "subtitle": "Lift-look massage for face and neck at home",
  "costUsd": 15.28,
  "priceUsd": 45.99,
  "sourceUrl": "https://cjdropshipping.com/product/facial-and-neck-massager-pink-neck-beauty-device-p-1914883003699056642.html",
  "specs": [
   "Facial and neck beauty device",
   "Gentle vibration massage",
   "Ships from US warehouse"
  ],
  "photos": [
   "https://api.appliances.com.np/uploads/products/146491036_1-600.webp"
  ]
 },
 {
  "slug": "ems-neck-massager-with-heat",
  "category": "beleza-e-cuidados",
  "title": "EMS Neck Massager with Heat",
  "subtitle": "Soothing pulse massage with warming heat",
  "costUsd": 4.53,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/ems-neck-acupoints-lymphvity-massager-device-intelligent-neck-massager-with-heat-blue-hot-design-p-1573246114139222016.html",
  "specs": [
   "EMS pulse neck massager",
   "Heat therapy modes",
   "Rechargeable and portable"
  ],
  "photos": [
   "https://pisces.bbystatic.com/image2/BestBuy_US/images/products/6f324085-de7c-4a8d-81da-dc04c09631f2.jpg",
   "https://cdn11.bigcommerce.com/s-yqzpac968l/images/stencil/2560w/products/41022/578281/f6bd2788_fbb6_461c_bcab_0337cf0cae85_67e6be24123be9794ab880a6__04165.1762282691.jpg?c=1",
   "https://pisces.bbystatic.com/image2/BestBuy_US/images/products/bbe6b218-977a-4517-ae79-2df1087288d0.jpg;maxHeight=1920;maxWidth=900?format=webp"
  ]
 },
 {
  "slug": "tws-wireless-earbuds-led-display",
  "category": "eletronicos",
  "title": "TWS Wireless Earbuds LED Display",
  "subtitle": "Bluetooth earbuds with smart battery display",
  "costUsd": 3.69,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/yd03-wireless-bluetooth-compatible-headset-tws-large-screen-smart-digital-display-in-ear-breathing-light-p-1544596715590922240.html",
  "specs": [
   "TWS Bluetooth wireless earbuds",
   "Large-screen digital battery display",
   "In-ear breathing light design"
  ],
  "photos": [
   "https://ae04.alicdn.com/kf/H0865cac6ddd341a88cd9980eaa53973dG.jpg",
   "https://p.globalsources.com/IMAGES/PDT/B1191805634/wireless-earbuds-bluetooth.png?ver=5346450461",
   "https://p.globalsources.com/IMAGES/PDT/B5789702229/TWS-Earbuds.jpg"
  ]
 },
 {
  "slug": "4-in-1-magnetic-wireless-charger-stand",
  "category": "eletronicos",
  "title": "4-in-1 Magnetic Wireless Charger Stand",
  "subtitle": "Charge phone, watch and earbuds in one stand",
  "costUsd": 13.6,
  "priceUsd": 40.99,
  "sourceUrl": "https://cjdropshipping.com/product/4-in-1-rotatable-colorful-lighting-wireless-charger-stand-for-phone-15-14-13-12-pro-max-8-7-holder-magnetic-fast-charging-station-p-1779806073667461120.html",
  "specs": [
   "4-in-1 rotatable magnetic charging stand",
   "Fast wireless charging station",
   "Colorful ambient lighting"
  ],
  "photos": [
   "https://modernocollections.com/cdn/shop/files/rayport-foldable-4-in-1-magsafe-charger-813820.jpg?v=1746065154&width=600",
   "https://i.ebayimg.com/00/s/MTYwMFgxNjAw/z/DvsAAOSwAGxmkH0f/$_1.JPG",
   "https://oskarb2b.com/_next/image?url=%2Fproducts%2Fnaml%2Fgn3n1tlwcsl-c1.webp&w=1920&q=75"
  ]
 },
 {
  "slug": "15w-vertical-wireless-charger-3-in-1",
  "category": "eletronicos",
  "title": "15W Vertical Wireless Charger 3-in-1",
  "subtitle": "Fast charge phone, watch and headset together",
  "costUsd": 8.13,
  "priceUsd": 23.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/15w-fast-charge-vertical-wireless-charger-mobile-phone-watch-headset-p-2407180757561614700.html",
  "specs": [
   "15W fast vertical wireless charger",
   "Phone, watch and headset in one",
   "Space-saving desktop stand"
  ],
  "photos": [
   "https://shop.thephonelab.nl/cdn/shop/files/3-in-1_Wireless_Charger_15W_-210000031136_9dc2ca76-0d40-4d65-a164-8daea1341884.jpg?v=1777395337&width=3840",
   "https://www.popboy.cz/img/30034/P25-509/P25-509.webp",
   "https://www.nordicaustraliacollections.com.au/cdn/shop/files/V888-ELOSUNG24272-202503282105-00.jpg?v=1743200044&width=1500"
  ]
 },
 {
  "slug": "vibration-alarm-watch-waterproof",
  "category": "eletronicos",
  "title": "Vibration Alarm Watch Waterproof",
  "subtitle": "Wake up silently with strong vibration",
  "costUsd": 12.0,
  "priceUsd": 35.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/vibration-alarm-clock-smart-waterproof-electronic-watch-p-2406120821031603900.html",
  "specs": [
   "Vibration alarm smart watch",
   "Waterproof electronic design",
   "Silent wake-up for deep sleepers"
  ],
  "photos": [
   "https://img.joomcdn.net/420b4725fb9c176abbbdfe2a60f74dfe2733d9ab_1024_1024.jpeg",
   "https://img-edg.joomcdn.net/18f7fd3a59b829856810cba99b3e376e9bb4a080_original.jpeg",
   "https://thediamondbox.co.za/cdn/shop/files/casio-standard-vibration-alarm-digital-resin-mens-watch-w-735h-1a2vdf-casio-2477594.webp?v=1787742117&width=700"
  ]
 },
 {
  "slug": "24-in-1-electronics-cleaning-brush-kit",
  "category": "eletronicos",
  "title": "24-in-1 Electronics Cleaning Brush Kit",
  "subtitle": "Clean earbuds, keyboard and phone like a pro",
  "costUsd": 0,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/24-in-1-computer-phone-headset-multifunction-cleaning-brush-p-1793161507497320448.html",
  "specs": [
   "24-in-1 multifunction cleaning kit",
   "For earbuds, keyboard, phone and camera",
   "Compact storage case"
  ],
  "photos": [
   "https://f.nooncdn.com/p/pzsku/Z12F5A45C54580EC3D384Z/45/_/1718790046/35c1b356-7e99-4a1d-94b7-2ab158cb5292.jpg?width=800",
   "https://i5.walmartimages.com/seo/Cell-Phone-Cleaning-Kit-116-count-Speaker-Cleaner-Android-Phones-Phone-Screen-Port-Cleaner-Cleaning-kit-Compatible-Headphones-Earbuds-Camera-USB-C-Po_9fba2418-ba86-4bf9-8a41-94c9de92da49.8fbb3bb932e4747575a59cfc3b75eed6.jpeg?odnHeight=576&odnWidth=576&odnBg=FFFFFF",
   "https://i5.walmartimages.com/seo/FUYGRCJ-20PCS-Electronic-Cleaning-Tool-Set-Laptop-Screen-Keyboard-Cleaner-Kits-Computer-Keyboard-Brush-Cleaning-Spray-Camera-PC-Monitor-Earbud-TV-Tab_626822a6-7021-435b-9ddd-ef2139b4a6f7.2e75483898ed0821f9865d276fa938f1.jpeg?odnHeight=180\\\\\\\\u0026odnWidth=180\\\\\\\\u0026odnBg=FFFFFF"
  ]
 },
 {
  "slug": "ems-electric-neck-massager-usb-heating",
  "category": "eletronicos",
  "title": "EMS Electric Neck Massager USB Heating",
  "subtitle": "Pulse therapy and heat for stiff necks",
  "costUsd": 3.1,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/electric-neck-massager-ems-pulse-rechargeable-usb-cervical-traction-therapy-massage-stimulator-pain-relief-heating-function-p-2407090200011626000.html",
  "specs": [
   "EMS pulse cervical massager",
   "USB rechargeable with heating",
   "Portable pain-relief design"
  ],
  "photos": [
   "https://ae04.alicdn.com/kf/H9076d7b72ed8429d86ac75e55fdcd94cu.jpg",
   "https://p.globaloems.com/catalog/sellers/4298/product/image/H9aab4f6b12e4458ab72408886cd392a5x.jpg?x-oss-process=image%2Fresize%2Cm_fixed%2Cw_600%2Ch_600"
  ]
 },
 {
  "slug": "yoga-resistance-band-training-set",
  "category": "esporte-e-lazer",
  "title": "Yoga Resistance Band Training Set",
  "subtitle": "Full-body toning at home or anywhere",
  "costUsd": 9.98,
  "priceUsd": 29.99,
  "sourceUrl": "https://cjdropshipping.com/product/yoga-fitness-resistance-band-arm-back-training-elastic-ropes---pure-barre-workout-chest-arm-and-shoulder-stretch-bands-exercise-equipment-for-physical-therapyyogapilatesstretching-p-1682008781574000640.html",
  "specs": [
   "Elastic resistance training ropes",
   "Arm, back, chest and shoulder work",
   "For yoga, pilates and stretching"
  ],
  "photos": [
   "https://assets.kogan.com/images/metaversestore/MVS-NCT_2429/2-ffad0a26e4-nct_2429001.webp?auto=webp&amp;bg-color=fff&amp;canvas=753%2C502&amp;fit=bounds&amp;height=502&amp;quality=90&amp;width=753",
   "https://i5.walmartimages.ca/asr/897ade1d-e59e-47dd-9816-e001d40f1e74.07be4d46e49129cfd1d2d1864171f8cb.jpeg"
  ]
 },
 {
  "slug": "resistance-loop-bands-set-of-5",
  "category": "esporte-e-lazer",
  "title": "Resistance Loop Bands Set of 5",
  "subtitle": "Five levels for strength and rehab training",
  "costUsd": 10.98,
  "priceUsd": 32.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/resistance-loop-exercise-bands-resistance-bands-exercise-bands-for-home-fitness-stretching-strength-training-physical-therapyelastic-workout-bands-for-women-men-kids-set-of-5-p-1809772680481492992.html",
  "specs": [
   "Set of 5 resistance loop bands",
   "Home fitness and physical therapy",
   "For women, men and kids"
  ],
  "photos": [
   "https://ae01.alicdn.com/kf/HTB14qp7XYY1gK0jSZTEq6xDQVXaV.jpg",
   "https://ae01.alicdn.com/kf/HTB1.zheaIrrK1RjSspaq6AREXXaZ.jpg",
   "https://m.media-amazon.com/images/I/41S68FfP5sL._SS500_.jpg"
  ]
 },
 {
  "slug": "pilates-bar-kit-with-resistance-bands",
  "category": "esporte-e-lazer",
  "title": "Pilates Bar Kit with Resistance Bands",
  "subtitle": "Portable home gym for full-body workouts",
  "costUsd": 13.89,
  "priceUsd": 41.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/pilates-bar-kit-with-resistance-bands-portable-home-gym-workout-equipment-perfect-stretched-fusion-exercise-bar-and-bands-p-71C8F64D-B06B-4FDE-AC87-6EF140DD3223.html",
  "specs": [
   "Pilates bar with resistance bands",
   "Portable home gym equipment",
   "Full-body strength and stretching"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/811E-fO9EeL.jpg_BO30,255,255,255_UF900,850_SR1910,1000,0,C_QL100_.jpg",
   "https://m.media-amazon.com/images/I/71zQ7JhJ+pS.jpg",
   "https://i5.walmartimages.com/seo/Pilates-Bar-Kit-With-4x-Resistance-Bands-Adjustable-40-50LB-Workout-Equipment-Legs-Hip-Waist-Arm-Women-Men-Home-Gym-Yoga-Pink_a4593861-aa6c-4f5f-b341-9dbf13461258.57ac26b930fff65028c37fecc9b61ef3.jpeg"
  ]
 },
 {
  "slug": "silicone-massage-cone-trigger-point-tool",
  "category": "esporte-e-lazer",
  "title": "Silicone Massage Cone Trigger Point Tool",
  "subtitle": "Deep trigger-point release for back and neck",
  "costUsd": 8.26,
  "priceUsd": 24.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/silicon-massage-cone-fitness-massage-ball-trigger-point-self-massage-therapy-tool-manual-massage-kit-to-relieve-muscle-pain-and-tension-in-the-back-neck-arms-shoulders-legs-grey-p-1823645526647525376.html",
  "specs": [
   "Silicone trigger point massage cone",
   "For back, neck, arms and legs",
   "Self-massage therapy tool"
  ],
  "photos": [
   "https://med-store.pl/produkty/1726659073.jpg",
   "https://4fizjo.at/hpeciai/18c145744fded1e194f463d96dda09e9/ger_pm_Triggerpunkt-Drucker-rosa-1506_1.webp"
  ]
 },
 {
  "slug": "automatic-abdominal-massager-3-modes",
  "category": "esporte-e-lazer",
  "title": "Automatic Abdominal Massager 3 Modes",
  "subtitle": "Hands-free massage for waist, back and legs",
  "costUsd": 39.0,
  "priceUsd": 85.99,
  "sourceUrl": "https://cjdropshipping.com/product/automatic-abdominal-massager-multiple-use-for-waist-and-abdomen-back-neck-and-legs-3-modes-for-home-or-office-use--do-not-sell-on-amazon-or-temu-platforms-p-1891314210350166017.html",
  "specs": [
   "Automatic abdominal massager, 3 modes",
   "Waist, abdomen, back, neck and legs",
   "Ships from US warehouse"
  ],
  "photos": [
   "https://royal-tech-9467.myshopify.com/cdn/shop/files/7dee5814-dcd2-4842-92ec-07215e7216d6.jpg?v=1771332652&width=3840",
   "https://m.media-amazon.com/images/I/61y3ACA-hxL.jpg",
   "https://m.media-amazon.com/images/I/71fRIg4zyKL._AC_SL400_.jpg"
  ]
 },
 {
  "slug": "usb-heated-neck-wrap-scarf",
  "category": "esporte-e-lazer",
  "title": "USB Heated Neck Wrap Scarf",
  "subtitle": "Warm neck comfort with 3 heat settings",
  "costUsd": 4.53,
  "priceUsd": 19.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/heating-scarf-usb-electric-heated-neck-wrap-heating-pad-pain-relief-three-gear-temperature-control-neck-warmer-for-women-men-p-2410090540211619700.html",
  "specs": [
   "USB electric heated neck wrap",
   "Three-gear temperature control",
   "Pain relief and winter warmth"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/81u2VjDP1LL._AC_SL3840_.jpg",
   "https://i5.walmartimages.com/seo/HYUERMEN-Clearance-Electric-Heating-Scarf-Three-Gear-Regulation-USB-Heater-Neck-Brace-Pads-Temperature-Control-Winter_eba37771-7372-4e56-8e5b-0706f65cde27.e3910aa5db18259b35faa6c937319beb.jpeg?odnHeight=580&amp;odnWidth=580&amp;odnBg=FFFFFF"
  ]
 },
 {
  "slug": "galaxy-star-projector-night-light",
  "category": "infantil",
  "title": "Galaxy Star Projector Night Light",
  "subtitle": "Turn any bedroom into a starry sky",
  "costUsd": 16.25,
  "priceUsd": 48.99,
  "sourceUrl": "https://cjdropshipping.com/product/night-light-galaxy-projector-starry-sky-projector-360-rotate-planetarium-lamp-for-kids-bedroom-valentines-day-gift-wedding-deco-p-1628625788713054208.html",
  "specs": [
   "360-degree rotating planetarium projector",
   "Starry sky night light for kids",
   "Great gift for bedrooms and parties"
  ],
  "photos": [
   "https://cdn.shopify.com/s/files/1/0573/1752/3549/products/led-galaxy-projector-star-moon-night-lig_main-0.jpg?v=1647811525",
   "https://img.drz.lazcdn.com/static/pk/p/cfbd2fc19ecc54641506f2c4617cb019.jpg_2200x2200q80.jpg_.webp",
   "https://cdnaws.com.tr/images/i4/03uj22/677642/urunler/drbrps-drbtk-uczzzbwr494muziklistar_fisli-yildiz-projektor-gece-lambasi-muzikli-5-51126794-sw1080sh1350-2cvdc3k5.webp"
  ]
 },
 {
  "slug": "dinosaur-bubble-gun-with-fan",
  "category": "infantil",
  "title": "Dinosaur Bubble Gun with Fan",
  "subtitle": "Bubbles and breeze in one fun dinosaur toy",
  "costUsd": 3.32,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/fan-dinosaur-bubble-machine-bubble-blowing-toy-childrens-handheld-bubble-machine-new-cartoon-blowing-bubble-gun-toy-gift-p-1696771446959251456.html",
  "specs": [
   "Handheld dinosaur bubble machine",
   "Built-in fan for hot days",
   "Cartoon design kids love"
  ],
  "photos": [
   "https://cf.cjdropshipping.com/17155584/2405130713280322600.jpg",
   "https://img.sellvia.com/uploads/2025/04/26/f5c3883bf3dd48c44adf6c63c798bad2.jpg-full.webp?1000",
   "https://cf.cjdropshipping.com/17155584/2405130713280326200.jpg"
  ]
 },
 {
  "slug": "double-tube-automatic-bubble-gun",
  "category": "infantil",
  "title": "Double-Tube Automatic Bubble Gun",
  "subtitle": "Hundreds of bubbles for parties and parks",
  "costUsd": 10.97,
  "priceUsd": 32.99,
  "sourceUrl": "https://cjdropshipping.com/product/super-big-double-tube-bubble-gun-machine-outdoor-blowing-soap-bubble-maker-toy-automatic-water-toy-for-children-birthday-party-p-1640225596204658688.html",
  "specs": [
   "Super big double-tube bubble gun",
   "Automatic soap bubble maker",
   "Outdoor party and birthday fun"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/715VFpt6i1L.jpg",
   "https://down-sg.img.susercontent.com/file/sg-11134201-7qvej-lgjmj97khr5v10",
   "https://bebrighter.ca/wp-content/uploads/2026/04/2407230202580321300.jpg"
  ]
 },
 {
  "slug": "kids-space-night-light-projector-12-films",
  "category": "infantil",
  "title": "Kids Space Night Light Projector 12 Films",
  "subtitle": "12 space films projected on ceiling and walls",
  "costUsd": 16.25,
  "priceUsd": 48.99,
  "sourceUrl": "https://cjdropshipping.com/product/night-light-projector-kids-nursery-children-room-space-rotation-usb-rechargeable-led-night-lamp-12-films-birthday-christmas-gift-p-1512084357622804480.html",
  "specs": [
   "USB rechargeable LED projector lamp",
   "12 interchangeable space films",
   "Nursery and kids room night light"
  ],
  "photos": [
   "https://i5.walmartimages.com/seo/Rocket-Night-Light-Projector-for-Kids-Boys-Toddler-Toys-with-Birthday-Christmas-Gifts-Nightlights-with-360-Degree-Rotation_93a01381-ca5c-4286-820f-84e60a4d997c.d7b0034a13d60f534cfd4d11266b65d6.jpeg",
   "https://c1.neweggimages.com/ProductImage/C72JD26083006RCM701.jpg",
   "https://cdn.statics-cdn-im.com/pics/68086f011eb4dcc719b2d0deeaa95524f08a8ee66b1f72481857ac060a19493e.jpg"
  ]
 },
 {
  "slug": "remote-control-4wd-car-for-kids",
  "category": "infantil",
  "title": "Remote Control 4WD Car for Kids",
  "subtitle": "Rechargeable off-road fun for kids",
  "costUsd": 3.77,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/wireless-remote-control-car-for-kids---rechargeable-electric-4wd-off-road-vehicle-toy-with-durable-design-p-2511020539441631000.html",
  "specs": [
   "Wireless remote control 4WD car",
   "Rechargeable electric off-road toy",
   "Durable design for kids"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/71Sz5AmzoWL._AC_SL1500_.jpg",
   "https://m.media-amazon.com/images/I/41x8ELqngrL.jpg",
   "https://m.media-amazon.com/images/I/71+eqpEVRHL._AC_SL3840_.jpg"
  ]
 },
 {
  "slug": "cordless-lithium-electric-drill",
  "category": "ferramentas-e-utilidades",
  "title": "Cordless Lithium Electric Drill",
  "subtitle": "Drill and drive screws without the cord",
  "costUsd": 17.54,
  "priceUsd": 52.99,
  "sourceUrl": "https://www.cjdropshipping.com/product/lithium-electric-rechargeable-drill-portable-multi-function-p-2406110402511629400.html",
  "specs": [
   "Lithium rechargeable portable drill",
   "Multi-function drilling and driving",
   "Compact for home repairs"
  ],
  "photos": [
   "https://ae01.alicdn.com/kf/Had4a49ccb22f4274b7c00125a048c0f4M.jpg",
   "https://p.globalsources.com/IMAGES/PDT/B5958595865/Cordless-Power-Drill.png"
  ]
 },
 {
  "slug": "mini-electric-screwdriver-170rpm",
  "category": "ferramentas-e-utilidades",
  "title": "Mini Electric Screwdriver 170rpm",
  "subtitle": "Precision electric screwdriver for small jobs",
  "costUsd": 13.74,
  "priceUsd": 40.99,
  "sourceUrl": "https://cjdropshipping.com/product/small-electric-screwdriver-170rpm-multifunctional-p-2406081037551611800.html",
  "specs": [
   "Small electric screwdriver, 170rpm",
   "Multifunctional precision tool",
   "For electronics and furniture"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/81uTYXwA95L.jpg",
   "https://m.media-amazon.com/images/I/61W3sTSx8tL.jpg",
   "https://ae01.alicdn.com/kf/H0c279515f7304edeba44ef41ce34c566f/HOTO-Precision-Screwdriver-Kit-25-In-1-Rechargeable-Power-Screwdriver-Magnetic-Bits-Electric-Screwdriver-Set-For-DIY-Repair-Tool.jpg"
  ]
 },
 {
  "slug": "115-in-1-precision-screwdriver-set",
  "category": "ferramentas-e-utilidades",
  "title": "115-in-1 Precision Screwdriver Set",
  "subtitle": "Every bit you need for phones and laptops",
  "costUsd": 14.98,
  "priceUsd": 44.99,
  "sourceUrl": "https://cjdropshipping.com/product/115-in-1-precision-screwdriver-set--super-durable-mini-professional-magnetic-repair-tool-kit-small-screwdriver-for-phone-computer-watch-laptop-macbook-eyeglass-electronic-p-1832684738768162816.html",
  "specs": [
   "115-in-1 magnetic repair tool kit",
   "For phone, computer, watch and glasses",
   "Professional mini screwdriver set"
  ],
  "photos": [
   "https://m.media-amazon.com/images/I/81PoQNF5MfL._AC_SL1500_.jpg",
   "https://napopustu.shop/cdn/shop/files/set-bitova-115-u-1-PNG.png?v=1783542435&width=1445",
   "https://m.media-amazon.com/images/I/817kW9tD9EL._AC_SL1500_.jpg"
  ]
 },
 {
  "slug": "magnetic-drill-bit-holder-ring",
  "category": "ferramentas-e-utilidades",
  "title": "Magnetic Drill Bit Holder Ring",
  "subtitle": "Hold screws magnetically while you drive",
  "costUsd": 6.09,
  "priceUsd": 19.99,
  "sourceUrl": "https://cjdropshipping.com/product/magnetic-drill-bit-base-alloy-electric-magnetic-ring-screwdriver-p-2406251432271614900.html",
  "specs": [
   "Alloy magnetic ring screwdriver holder",
   "Keeps screws in place",
   "Fits standard drill bits"
  ],
  "photos": [
   "https://www.picclickimg.com/jKEAAOSwUPRmkKVy/Universal-Magnetic-Ring-Metal-Screwdriver-Bit-For-Drill.webp",
   "https://ae01.alicdn.com/kf/S32f6cea7515f443da3bd18f7df98f954v.jpg",
   "https://img.drz.lazcdn.com/static/lk/p/aa2b4b2a0422d3724f8f583655328073.jpg_2200x2200q80.jpg_.webp"
  ]
 }
];
