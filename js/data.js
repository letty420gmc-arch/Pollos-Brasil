/* Pollo Brasil · all site content. Shared by the website (window.POLLO), the assistant's tools (api/_tools.js).
 * Every fact has its source next to it. Sources:
 *  [PYA-SD]  https://www.pedidosya.com.bo/restaurantes/santa-cruz-de-la-sierra/pollos-brasil-santos-dumont-f6510d3c-c17b-4d78-8563-cdda3c1751e2-menu
 *  [PYA-MUT] https://www.pedidosya.com.bo/restaurantes/santa-cruz-de-la-sierra/pollos-brasil--mutualista-57d6a6fb-40fa-4534-9ecd-ac2511acca46-menu
 *  [WA]      https://wa.me/c/59174965650 (WhatsApp catalog cover: "Combo Brasil · Martes · Bs. 49")
 *  [TT-x]    https://www.tiktok.com/@pollo.brasil/video/<id>  ·  [TT_-x] https://www.tiktok.com/@pollo_brasil/video/<id>
 * Prices: the published PedidosYa list (identical at both branches checked). In-store menu boards seen in videos
 * may differ — owner to confirm (see README "needs owner input").
 */
(function (root) {
  "use strict";
  const TT = (id) => "https://www.tiktok.com/@pollo.brasil/video/" + id;
  const TT_ = (id) => "https://www.tiktok.com/@pollo_brasil/video/" + id;

  const POLLO = {
    name: "Pollo Brasil",
    slogan: "Pollo a la brasa y hamburguesas", // TikTok bio @pollo.brasil: "pollo a la brasa y hamburguesa"
    city: "Santa Cruz de la Sierra",
    config: {
      callCenter: "59174965650", // TikTok bio @pollo.brasil "pedidos al 74965650" + WhatsApp catalog number
      altPhone: "59176257716", // TikTok bio @pollo_brasil "Pedidos al 76257716"
      instagram: null,
      tiktok: "https://www.tiktok.com/@pollo.brasil",
      tiktok2: "https://www.tiktok.com/@pollo_brasil",
      catalog: "https://wa.me/c/59174965650",
      pedidosya: "https://www.pedidosya.com.bo/restaurantes/santa-cruz-de-la-sierra/pollos-brasil-santos-dumont-f6510d3c-c17b-4d78-8563-cdda3c1751e2-menu",
      timezone: "America/La_Paz",
      currency: "Bs",
      locale: "es-BO",
      phonePrefix: "591",
      phoneDigits: 8,
    },
    // what every chicken plate comes with [PYA-SD] "Papa, Platano, Fideo, Arroz"
    base: "papa frita, plátano, fideo y arroz",

    menu: [
      // cut: photo with its background removed (rembg, isnet-general-use) for the menu cards
      { id: "pollos", name: "Pollo a la brasa", items: [
        { id: "cuarto-pecho", name: "Cuarto brasa · pecho", price: 43, desc: "Cuarto de pollo a la brasa (pecho) con papa, plátano, fideo y arroz.", img: "assets/img/cuarto-pecho.webp", cut: "assets/menu/cuarto-pecho.webp", star: true }, // [PYA-SD] Bs43
        { id: "cuarto-pierna", name: "Cuarto brasa · pierna", price: 41, desc: "Cuarto de pollo a la brasa (pierna) con papa, plátano, fideo y arroz.", img: "assets/img/cuarto-pierna.webp", cut: "assets/menu/cuarto-pierna.webp", star: true }, // [PYA-SD] Bs41
        { id: "medio-pollo", name: "Medio pollo a la brasa", price: 85, desc: "Con un plato de arroz, un plato de fideo y un plato de papa + plátano.", img: "assets/img/medio-pollo.webp", cut: "assets/menu/medio-pollo.webp" }, // [PYA-SD] Bs85
        { id: "pollo-entero", name: "Pollo entero a la brasa", price: 169, desc: "Con 2 platos de arroz, 2 de fideo y 2 de papa + plátano.", img: "assets/img/pollo-entero.webp", cut: "assets/menu/pollo-entero.webp", share: true }, // [PYA-SD] Bs169
      ]},
      { id: "hamburguesas", name: "Hamburguesas", items: [
        { id: "hamburguesa-simple", name: "Hamburguesa simple", price: 28, desc: "Carne, queso, lechuga, tomate, salsa especial y papas.", img: "assets/img/burger-simple.webp", cut: "assets/menu/hamburguesa-simple.webp" }, // [PYA-SD] Bs28
        { id: "hamburguesa-rio", name: "Hamburguesa Río", price: 42, desc: "Carne, queso, lechuga, tomate, cebolla, pepinillos, salsas y papas.", img: "assets/img/burger-rio.webp", cut: "assets/menu/hamburguesa-rio.webp" }, // [PYA-SD] Bs42
        { id: "hamburguesa-brazuka", name: "Hamburguesa Brazuka", price: 49, desc: "Doble carne, doble queso, lechuga, tomate, cebolla, pepinillos, tocino, salsa especial y papas.", img: "assets/img/burger-brazuka.webp", cut: "assets/menu/hamburguesa-brazuka.webp", hot: true }, // [PYA-SD] Bs49
        { id: "cajita-feliz", name: "Cajita Feliz", price: 49, desc: "Hamburguesa, papas, soda peque y 1 juguete, todo en una caja para niños.", img: "assets/img/combo-cajita.webp", kids: true }, // [PYA-SD] Bs49 · photo [TT-7709316615086591253]
      ]},
      { id: "porciones", name: "Porciones", items: [
        { id: "porcion-papa", name: "Porción de papa", price: 15, desc: "Papas fritas.", img: "assets/img/porcion-papa.webp", cut: "assets/menu/porcion-papa.webp", veg: true }, // [PYA-SD]
        { id: "porcion-fideo", name: "Porción de fideo", price: 15, desc: "Fideo.", img: "assets/img/porcion-fideo.webp", cut: "assets/menu/porcion-fideo.webp" }, // [PYA-SD]
        { id: "porcion-arroz", name: "Porción de arroz", price: 15, desc: "Arroz.", img: "assets/img/porcion-arroz.webp", cut: "assets/menu/porcion-arroz.webp", veg: true }, // [PYA-SD]
        { id: "porcion-platano", name: "Porción de plátano", price: 15, desc: "Plátano.", img: "assets/img/porcion-platano.webp", cut: "assets/menu/porcion-platano.webp", veg: true }, // [PYA-MUT]
        { id: "porcion-aji", name: "Porción de ají", price: 5, desc: "Ají extra.", img: "assets/img/porcion-aji.webp", cut: "assets/menu/porcion-aji.webp", veg: true }, // [PYA-SD] Bs5
      ]},
      { id: "bebidas", name: "Bebidas", items: [
        { id: "coca-2l", name: "Coca-Cola 2 L", price: 22, desc: "Soda de 2 litros.", img: "assets/img/coca-2l.webp", cut: "assets/menu/coca-2l.webp", drink: true }, // [PYA-SD]
        { id: "fanta-2l", name: "Fanta 2 L", price: 22, desc: "Soda de 2 litros.", img: "assets/img/fanta-2l.webp", cut: "assets/menu/fanta-2l.webp", drink: true }, // [PYA-SD]
        { id: "simba-2l", name: "Simba 2 L", price: 18, desc: "Soda de 2 litros.", img: "assets/img/simba-2l.webp", cut: "assets/menu/simba-2l.webp", drink: true }, // [PYA-SD]
        { id: "chicha-2l", name: "Chicha 2 L", price: 18, desc: "Deliciosa chicha de 2 litros.", drink: true }, // [PYA-SD] (no photo)
      ]},
    ],

    // Day promos. day: 0=Sun … 6=Sat (restaurant timezone)
    weekly: [
      { day: 2, name: "Martes", title: "Combo Brasil", price: 49, id: "combo-martes",
        desc: "2 cuartos de pollo a la brasa (pecho o pierna) con su guarnición.", img: "assets/img/promo-combo-brasil.webp", cats: ["pollos"] }, // [WA] catalog cover "Combo Brasil · Martes · Bs. 49"; [TT-7651829975414492436] "la promo de los días martes… por tan solo 49Bs te puedes llevar 2 cuartos de pollo"
      { day: 4, name: "Jueves", title: "4 cuartos + soda 2 L", price: 99, id: "combo-jueves",
        desc: "4 cuartos de pollo (pecho o pierna) y una soda de 2 litros.", img: "assets/img/combo-jueves.webp", cats: ["pollos"] }, // [TT-7649963295780195604] "jueves… 4 cuartos… 99Bs… una soda de 2 litros", [TT-7657173599102569748]
      { day: 5, name: "Viernes", title: "Tu cuarto de pollo", price: 20, was: 41, id: "cuarto-viernes",
        desc: "Todos los viernes, tu cuarto de pollo en nuestras sucursales.", img: "assets/img/promo-viernes.webp", cats: ["pollos"] }, // [TT-7714681268310379797] "TODOS LOS VIERNES TU CUARTO DE POLLO A SOLO Bs.20", [TT_-7716790493786508550] 2026-12-08
    ],

    combos: [
      { id: "combo-jueves", name: "Promo Jueves", price: 99, img: "assets/img/combo-jueves.webp", note: "4 cuartos de pollo + soda de 2 litros. Solo los jueves.", parts: ["cuarto-pierna", "cuarto-pierna", "cuarto-pierna", "cuarto-pierna", "coca-2l"], day: 4, star: true, share: true },
      { id: "combo-martes", name: "Combo Brasil", price: 49, img: "assets/img/combo-martes.webp", note: "2 cuartos de pollo a la brasa (pecho o pierna). Solo los martes.", parts: ["cuarto-pierna", "cuarto-pierna"], day: 2 },
      { id: "cuarto-viernes", name: "Cuarto del viernes", price: 20, img: "assets/img/promo-viernes.webp", note: "Tu cuarto de pollo a la brasa. Solo los viernes.", parts: ["cuarto-pierna"], day: 5, hot: true },
      { id: "cajita-feliz", ref: true },
    ],

    featured: [
      { ref: "hamburguesa-brazuka", tag: "La más brava", video: "assets/video/hamburguesa" },
      { ref: "cuarto-pecho", tag: "El clásico", video: "assets/video/salsa" },
      { ref: "cajita-feliz", tag: "Para los peques", video: "assets/video/cajita-feliz" },
    ],

    branches: [
      { id: "santos-dumont", name: "Santos Dumont", open: "11:00", close: "23:00", whatsapp: "59174965650",
        address: "Av. Santos Dumont, 6to anillo (cerca del Mercado Santa Cruz Sur)",
        maps: "https://www.google.com/maps/search/?api=1&query=Pollo+Brasil+Santos+Dumont+Santa+Cruz+de+la+Sierra" },
        // [TT_-7356400738223803653] "Suc 1: Av.Santos Dumont", "Atención de 11am a 11pm"; [TT-7356413539449392389] "sexto anillo santos dumont"; WA [TT-7684939253561773333] "#santosdumont #pedidosal74965650"
      { id: "palmar", name: "El Palmar", open: "11:00", close: "23:00", whatsapp: "59175430908",
        address: "Av. Nuevo Palmar, frente al módulo educativo Hugo Banzer",
        maps: "https://www.google.com/maps/search/?api=1&query=Pollo+Brasil+Nuevo+Palmar+Santa+Cruz+de+la+Sierra" },
        // [TT_-7356400738223803653] "Suc 2: Av.El Palmar"; [TT_-7687790990047907079] map "frente al módulo educativo Hugo Banzer"; WA [TT-7684942520438197525] "pedidos al #75430908" (map shows Palmar del Oratorio)
      { id: "radial-13", name: "4to Anillo · Radial 13", open: "11:00", close: "23:00", whatsapp: null,
        address: "4to anillo y Radial 13",
        maps: "https://www.google.com/maps/search/?api=1&query=Pollo+Brasil+4to+anillo+Radial+13+Santa+Cruz+de+la+Sierra" },
        // [TT_-7356400738223803653] "Suc 3: 4to Anillo Radial 13"; [TT-7684942130279714069] (branch WhatsApp not published → call centre)
      { id: "mutualista", name: "Mutualista", open: "11:00", close: "23:00", whatsapp: "59175531924",
        address: "Av. Mutualista y 4to anillo, frente al Cambódromo",
        maps: "https://www.google.com/maps/search/?api=1&query=Pollo+Brasil+Mutualista+4to+anillo+Santa+Cruz+de+la+Sierra" },
        // Facebook "cuarta sucursal en la Mutualista 4to anillo, frente al Cambódromo"; WA [TT-7684941748413467924] "#pedidosal75531924 #mutualista"
    ],

    facts: [
      "Pollo Brasil es una pollería de Santa Cruz de la Sierra: pollo a la brasa y hamburguesas.",
      "Atendemos de 11:00 a 23:00.", // [TT_-7356400738223803653]
      "Las sucursales tienen parque para niños y aire acondicionado.", // [TT_-7356400738223803653]
      "Tenemos 4 sucursales: Santos Dumont, El Palmar, 4to Anillo Radial 13 y Mutualista.",
      "Estamos preparando nuestra quinta sucursal.", // [TT_-7717309361466510610] 2026-12-09 "Quinta sucursal de pollo Brasil"
      "También estamos en PedidosYa (Santos Dumont y Mutualista).",
      "Cada cuarto viene con papa frita, plátano, fideo y arroz.",
    ],

    story: {
      eyebrow: "Sabor que se comparte",
      title: "Pollo a la brasa, al estilo <span class=\"hl\">Brasil</span>",
      paragraphs: [
        "Pollo dorado en el asador, papa frita, plátano, fideo y arroz: el plato que Santa Cruz pide en familia.",
        "Hoy somos 4 sucursales con parque para los peques y aire acondicionado, y ya se viene la quinta.",
      ],
      timeline: [
        { year: "Suc. 1", text: "Av. Santos Dumont, 6to anillo" },
        { year: "Suc. 2-3", text: "Av. El Palmar y 4to Anillo Radial 13" },
        { year: "Suc. 4", text: "Mutualista, frente al Cambódromo" },
      ],
      video: "assets/video/sucursal-palmar",
    },

    reels: [
      { src: "assets/video/viernes-cuarto-20", caption: "Todos los viernes, cuarto a Bs 20", url: TT_("7716790493786508550") },
      { src: "assets/video/jueves-4-cuartos", caption: "Jueves: 4 cuartos + soda 2 L", url: TT("7649963295780195604") },
      { src: "assets/video/salsa", caption: "Así se sirve un cuarto Brasil", url: TT("7235731234930920710") },
      { src: "assets/video/cajita-feliz", caption: "La Cajita para los peques", url: TT("7709316615086591253") },
      { src: "assets/video/combo-martes", caption: "Martes: 2 cuartos a Bs 49", url: TT("7651829975414492436") },
      { src: "assets/video/hamburguesa", caption: "Nuestras hamburguesas", url: TT_("7652028622416399634") },
      { src: "assets/video/ubicaciones", caption: "¿Dónde estamos?", url: TT_("7687790990047907079") },
      { src: "assets/video/combo-familiar", caption: "Para compartir en familia", url: TT("7657173599102569748") },
    ],
  };

  POLLO.catalog = function () {
    const out = {};
    for (const cat of POLLO.menu) {
      for (const it of cat.items) {
        out[it.id] = { id: it.id, name: it.name, price: it.price, cat: cat.id, desc: it.desc,
          kind: cat.id === "bebidas" ? "drink" : cat.id === "porciones" ? (it.id === "porcion-aji" ? "sauce" : "side") : "main",
          veg: !!it.veg, hot: !!it.hot, img: it.img || null, cut: it.cut || null };
      }
    }
    for (const c of POLLO.combos) {
      if (c.ref) continue;
      out[c.id] = { id: c.id, name: c.name, price: c.price, cat: "promos", desc: c.note, kind: "promo", day: c.day, parts: c.parts, img: c.img };
    }
    return out;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = POLLO;
  else root.POLLO = POLLO;
})(typeof self !== "undefined" ? self : this);
