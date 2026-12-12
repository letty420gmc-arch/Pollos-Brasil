/* BIGUER · all site content + catalog().
 * Shared by the website (window.BIGUER), the assistant's tools (require) and the DB seed (scripts/seed-sql.js).
 * Every fact has its source next to it. Sources:
 *   [MENU]  Menú oficial (PDF, linked from linktr.ee/bigdogburger.scz):
 *           https://drive.google.com/file/d/1UivHdHFrxjOKnirvgoJv0m_BfzzZpmlD/view
 *   [BIO]   https://www.instagram.com/biguer.scz/  (bio)
 *   [LT]    https://linktr.ee/bigdogburger.scz
 *   [HOR]   https://www.instagram.com/p/DgtFJQDpHXX/  (Horarios · Martes a Domingo, 2026-12-08)
 */
(function (root, factory) {
  const data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.BIGUER = data;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const BIGUER = {
    config: {
      brand: "BIGUER",
      slogan: "No vendemos hamburguesas, hacemos BIGUERS",          // [BIO]
      tagline: "The Biguer Way™",                                    // [BIO]
      city: "Santa Cruz de la Sierra",
      country: "Bolivia",
      // No general call centre is published: the Santos Dumont WhatsApp (the original branch) is used for general questions. [LT]
      callCenter: "59175345585",
      instagram: "https://www.instagram.com/biguer.scz/",
      linktree: "https://linktr.ee/bigdogburger.scz",
      menuPdf: "https://drive.google.com/file/d/1UivHdHFrxjOKnirvgoJv0m_BfzzZpmlD/view",
      timezone: "America/La_Paz",
      currency: "Bs",
      currencyWords: "bolivianos",
      locale: "es-BO",
      phonePrefix: "591",
      phoneDigits: 8,
      emoji: "🍔",
      trackPath: "/seguimiento",
    },

    base: "carne smasheada y pan artesanal brioche",                 // [MENU] every Biguer except the Kids (medallón 100% carne)

    sizes: { simple: "Simple · 1 carne", doble: "Doble · 2 carnes" }, // [MENU] "Simple / Doble"

    // [MENU] pages 1–4. price per size.
    menu: [
      {
        id: "biguers", name: "Biguers",
        items: [
          { id: "cheese-bacon", name: "Cheese Bacon", prices: { simple: 42, doble: 52 }, img: "assets/img/cheese-bacon.webp",
            desc: "Carne smasheada, doble tocino ahumado, queso cheddar, queso crema, pan artesanal brioche", star: true },
          { id: "crispy", name: "Crispy", prices: { simple: 42, doble: 52 }, img: "assets/img/crispy.webp",
            desc: "Carne smasheada, queso cheddar, cebolla crispy, salsa BBQ, pan artesanal brioche" },
          { id: "suiza", name: "Suiza", prices: { simple: 42, doble: 52 }, img: "assets/img/suiza.webp",
            desc: "Carne smasheada, queso mozzarella, champiñones y cebollas salteados con crema de yogurt, pan artesanal brioche" },
          { id: "tommy", name: "Tommy", prices: { simple: 42, doble: 52 }, img: "assets/img/tommy.webp",
            desc: "Carne smasheada, cebolla caramelizada, tocino ahumado, queso cheddar, pepinillo, pan artesanal brioche" },
          { id: "premium", name: "Biguer Premium", prices: { simple: 39, doble: 49 }, img: "assets/img/premium.webp",
            desc: "Carne smasheada, queso cheddar, queso mozzarella, tomate fresco, cebolla blanca, pepinillos, lechuga crujiente, salsa thousand island" },
          { id: "fried-onion", name: "Fried Onion", prices: { simple: 39, doble: 49 }, img: "assets/img/fried-onion.webp",
            desc: "Carne smasheada, queso cheddar, cebolla grillada, salsa de la casa, pan artesanal brioche" },
          { id: "big-pina", name: "Big Piña", prices: { simple: 39, doble: 49 }, img: "assets/img/big-pina.webp",
            desc: "Carne smasheada, piña grillada, queso cheddar, queso mozzarella, lechuga fresca, tomate, pan artesanal brioche" },
          { id: "clasica-kids", name: "Clásica Kids", prices: { simple: 20 }, img: "assets/img/clasica-kids.webp", kids: true,
            desc: "Medallón 100% carne, queso mozzarella, tomate fresco, lechuga crujiente, pan artesanal brioche" },
        ],
      },
      {
        id: "papas", name: "Papas",
        items: [
          { id: "papas", name: "Papas fritas", price: 12, img: "assets/img/papas.webp", desc: "Porción de nuestras deliciosas papas fritas" }, // [MENU] p.5
        ],
      },
    ],

    // [MENU] p.5 "EXTRAS"
    addons: [
      { id: "extras", name: "Extras", items: [
        { id: "x-carne", name: "Carne smasheada", price: 15 },
        { id: "x-tocino", name: "Tocino ahumado", price: 6 },
        { id: "x-champinones", name: "Champiñones", price: 6 },
        { id: "x-pina", name: "Piña", price: 6 },
        { id: "x-mozzarella", name: "Mozzarella", price: 5 },
        { id: "x-cheddar", name: "Cheddar", price: 5 },
        { id: "x-pepinillo", name: "Pepinillo", price: 3 },
        { id: "x-salsa", name: "Salsa", price: 3 },
        { id: "x-aji", name: "Ají", price: 3 },
      ] },
    ],

    // [MENU] p.5 "BEBIDAS" (Bs 12 each)
    drinks: [
      { id: "coca-cola", name: "Coca Cola 500 ml", price: 12 },
      { id: "sprite", name: "Sprite 500 ml", price: 12 },
      { id: "fanta", name: "Fanta 500 ml", price: 12 },
      { id: "guarana", name: "Guaraná 500 ml", price: 12 },
      { id: "aquarius", name: "Aquarius", price: 12 },
      { id: "agua", name: "Agua", price: 12 },
    ],

    // No weekly day promos are published.
    weekly: [],

    // [MENU] "CONVIERTE TU BIGUER EN COMBO POR BS. 20 (Papas+bebidas)" — one combo per drink choice.
    // A combo only goes with a Biguer (enforced by the tools and by place_order).
    comboRule: { price: 20, text: "Convertí tu Biguer en combo por Bs 20: papas + bebida" },
    combos: [], // filled below

    special: null,   // no monthly special published (the Bs 20 Cheese Bacon was opening day only, 2026-12-05: expired)
    partner: null,
    offers: [],      // no current promo posts
    jobs: null,

    // [HOR] + [LT] + captions of https://instagram.com/p/DfaoZBqDM_r and https://instagram.com/p/Dg0CPMxCIQI
    branches: [
      { id: "san-aurelio", name: "San Aurelio", open: "17:30", close: "22:45", days: [0, 2, 3, 4, 5, 6],
        whatsapp: "59176995889",                              // [LT] wa.link/cfodpz
        plus: "5RXM+58 Santa Cruz de la Sierra",              // [LT]
        address: "Av. San Aurelio entre 2do y 3er anillo",    // https://instagram.com/p/Dgkaq_Hm3Xa
        maps: "https://www.google.com/maps/search/?api=1&query=5RXM%2B58%20Santa%20Cruz%20de%20la%20Sierra",
        opened: "2026-12-05" },
      { id: "santos-dumont", name: "Santos Dumont", open: "18:00", close: "22:45", days: [0, 2, 3, 4, 5, 6],
        whatsapp: "59175345585",                              // [LT] wa.link/onl1tk
        address: "Av. Santos Dumont entre 5to y 6to anillo, B/ El Deber calle 3", // https://instagram.com/p/DfaoZBqDM_r
        maps: "https://www.google.com/maps/place/?q=place_id:ChIJY3MFUADp8ZMR7mkMa6LTacA" }, // [LT]
    ],

    facts: [
      "BIGUER es una hamburguesería de Santa Cruz de la Sierra. Su lema: \"No vendemos hamburguesas, hacemos BIGUERS\".",
      "Todas las Biguers (menos la Clásica Kids) llevan carne smasheada y pan artesanal brioche.",
      "Cada Biguer viene Simple (una carne) o Doble (dos carnes). La Clásica Kids solo viene simple.",
      "Cualquier Biguer se convierte en combo por Bs 20 más: papas fritas + una bebida de 500 ml.",
      "Hay dos sucursales: San Aurelio (Av. San Aurelio entre 2do y 3er anillo, de 17:30 a 22:45) y Santos Dumont (Av. Santos Dumont entre 5to y 6to anillo, B/ El Deber calle 3, de 18:00 a 22:45).",
      "Atienden de martes a domingo. Los lunes está cerrado.",
      "La sucursal San Aurelio abrió el 5 de diciembre de 2026, celebrando 6 años de BIGUER. El primer día se vendieron 250 Cheese Bacon.",
      "No hay información pública de alérgenos: para alergias hay que consultar con la sucursal.",
      "No hay información pública sobre costo o zonas de delivery ni métodos de pago: se confirman por WhatsApp con la sucursal.",
    ],

    story: {
      eyebrow: "The Biguer Way™",
      title: "6 años haciendo BIGUERS",
      paragraphs: [
        "No vendemos hamburguesas, hacemos BIGUERS: carne smasheada, pan artesanal brioche y cero atajos.",
        "El 5 de diciembre de 2026 abrimos nuestra segunda casa en la Av. San Aurelio para festejar nuestros 6 años. Ese primer día se fueron 250 Cheese Bacon. ¡Gracias a todos! 🧡",
      ],
      timeline: [
        { year: "Santos Dumont", text: "Nuestra primera casa, en la Av. Santos Dumont entre 5to y 6to anillo." },
        { year: "6 años", text: "Seis años haciendo Biguers que nunca te fallan." },
        { year: "Dic 2026", text: "Abrimos San Aurelio: 250 Cheese Bacon el primer día." },
      ],
      video: "assets/video/primera-noche",
    },

    reels: [
      { src: "assets/video/250-cheese-bacon", caption: "El primer día se fueron 250 Cheese Bacon", url: "https://www.instagram.com/p/Dg0CPMxCIQI/" },
      { src: "assets/video/una-biguer", caption: "Probalas y sacá tus propias conclusiones", url: "https://www.instagram.com/p/Dg0zmZolJC8/" },
      { src: "assets/video/nunca-falla", caption: "Una BIGUER nunca falla 🤤", url: "https://www.instagram.com/p/DglejOpNy-P/" },
      { src: "assets/video/primera-noche", caption: "Nuestra primera noche en la San Aurelio", url: "https://www.instagram.com/p/DgqE3uXAY6V/" },
      { src: "assets/video/como-llegar", caption: "Cómo llegar a la Santos Dumont", url: "https://www.instagram.com/p/DfaoZBqDM_r/" },
      { src: "assets/video/apertura", caption: "Abrimos nuestra nueva casa", url: "https://www.instagram.com/p/DgkcN3uN2fC/" },
      { src: "assets/video/nueva-sucursal", caption: "Nueva sucursal BIGUER 🧡", url: "https://www.instagram.com/p/Dgkaq_Hm3Xa/" },
    ],

    feed: [
      { img: "assets/img/post-Dgkaq_Hm3Xa_1.webp", url: "https://www.instagram.com/p/Dgkaq_Hm3Xa/", alt: "Fachada de la sucursal San Aurelio" },
      { img: "assets/img/post-DgtFJQDpHXX_0.webp", url: "https://www.instagram.com/p/DgtFJQDpHXX/", alt: "Horarios de las dos sucursales" },
      { img: "assets/img/post-Dgkaq_Hm3Xa_0.webp", url: "https://www.instagram.com/p/Dgkaq_Hm3Xa/", alt: "Cuadros de la Crispy y la Cheese Bacon" },
      { img: "assets/img/post-Dg0zmZolJC8_0.webp", url: "https://www.instagram.com/p/Dg0zmZolJC8/", alt: "Una Biguer de cerca" },
      { img: "assets/img/post-Dgkaq_Hm3Xa_2.webp", url: "https://www.instagram.com/p/Dgkaq_Hm3Xa/", alt: "Salón Great Biguers, Great Moments" },
      { img: "assets/img/post-DgtFJQDpHXX_1.webp", url: "https://www.instagram.com/p/DgtFJQDpHXX/", alt: "Mapa de la sucursal Santos Dumont" },
      { img: "assets/img/post-Dgkaq_Hm3Xa_3.webp", url: "https://www.instagram.com/p/Dgkaq_Hm3Xa/", alt: "Nada que una Biguer no arregle" },
      { img: "assets/img/post-DgtFJQDpHXX_2.webp", url: "https://www.instagram.com/p/DgtFJQDpHXX/", alt: "Mapa de la sucursal San Aurelio" },
    ],
  };

  BIGUER.combos = BIGUER.drinks.map((d) => ({
    id: "combo-" + d.id,
    name: "Combo · papas + " + d.name,
    price: BIGUER.comboRule.price,
    note: "Papas fritas + " + d.name + " (va con tu Biguer)",
    parts: ["papas", d.id],
    star: d.id === "coca-cola",
  }));

  // id → item. Biguers expand to <id>-simple / <id>-doble.
    // veg: always false until the owner confirms (frying oil / preparation not published).
  BIGUER.catalog = function () {
    const out = {};
    for (const cat of BIGUER.menu) {
      for (const it of cat.items) {
        if (it.prices) {
          for (const [size, price] of Object.entries(it.prices)) {
            const id = it.id + "-" + size;
            out[id] = { id, base: it.id, name: it.name + (Object.keys(it.prices).length > 1 ? " " + (size === "doble" ? "Doble" : "Simple") : ""),
              price, kind: "main", cat: cat.id, size, desc: it.desc, veg: false, hot: !!it.hot, img: it.img };
          }
        } else {
          out[it.id] = { id: it.id, base: it.id, name: it.name, price: it.price, kind: "side", cat: cat.id, size: null, desc: it.desc, veg: false, hot: false, img: it.img };
        }
      }
    }
    for (const d of BIGUER.drinks) out[d.id] = { id: d.id, base: d.id, name: d.name, price: d.price, kind: "drink", cat: "bebidas", size: null, desc: "", veg: false, hot: false };
    for (const g of BIGUER.addons) for (const x of g.items) out[x.id] = { id: x.id, base: x.id, name: "Extra " + x.name.toLowerCase(), price: x.price, kind: "extra", cat: g.id, size: null, desc: "", veg: false, hot: false };
    for (const c of BIGUER.combos) out[c.id] = { id: c.id, base: c.id, name: c.name, price: c.price, kind: "combo", cat: "combos", size: null, desc: c.note, veg: false, hot: false, parts: c.parts };
    return out;
  };

  return BIGUER;
});
