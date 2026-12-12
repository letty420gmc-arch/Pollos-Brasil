/* BigIA · deterministic tools. The model proposes tool calls; this file validates and executes them.
 * Every price, total, deal and opening hour is computed here from js/data.js. */
"use strict";
const crypto = require("crypto");
const B = require("../js/data.js");
const CFG = require("../js/config.js");
const C = B.config;
const CAT = B.catalog();
const SITE = (process.env.SITE_URL || CFG.siteUrl || "").replace(/\/$/, "");

/* ---------------- text helpers ---------------- */
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim();
const money = (n) => C.currency + " " + (Math.round(n * 100) / 100);

// local language, English and slang → menu words. Two-word keys consume both words.
const SYNONYMS = {
  "coca cola": "coca", "cocacola": "coca", "coke": "coca", "coca": "coca",
  "gaseosa": "bebida", "gaseosas": "bebida", "refresco": "bebida", "refrescos": "bebida", "soda": "bebida", "sodas": "bebida", "drink": "bebida", "drinks": "bebida", "tomar": "bebida", "bebidas": "bebida",
  "water": "agua",
  "bacon": "tocino", "panceta": "tocino", "beicon": "tocino",
  "hongos": "champinones", "champis": "champinones", "mushroom": "champinones", "mushrooms": "champinones", "champiñones": "champinones",
  "anana": "pina", "pineapple": "pina", "piña": "pina",
  "papitas": "papas", "fritas": "papas", "fries": "papas", "french fries": "papas", "patatas": "papas",
  "nino": "kids", "ninos": "kids", "nina": "kids", "chico": "kids", "chica": "kids", "chiquito": "kids", "infantil": "kids", "kid": "kids", "peques": "kids",
  "double": "doble", "dos carnes": "doble", "single": "simple", "una carne": "simple",
  "picante": "aji", "hot": "aji", "spicy": "aji",
  "pepino": "pepinillo", "pickles": "pepinillo", "pickle": "pepinillo", "pepinillos": "pepinillo",
  "burger": "biguer", "burgers": "biguer", "hamburguesa": "biguer", "hamburguesas": "biguer", "hamburgesa": "biguer", "biguers": "biguer",
  "cheese": "queso", "onion": "cebolla", "crispy": "crispy", "bbq": "bbq", "barbacoa": "bbq",
  "meat": "carne", "beef": "carne", "suizo": "suiza", "swiss": "suiza", "tomi": "tommy",
  "combos": "combo", "promo": "combo", "promos": "combo",
};
const STOP = new Set(["de", "la", "el", "los", "las", "un", "una", "unos", "con", "y", "a", "que", "me", "quiero", "dame", "por", "favor", "para", "mi", "tu", "en", "hay", "tienen", "tenes", "algo", "alguna", "algun", "the", "with", "and", "i", "want", "some", "de"]);
const KIND_RANK = { main: 0, combo: 1, side: 2, drink: 3, extra: 4 };

function tokens(q) {
  let w = norm(q).split(" ").filter(Boolean);
  const out = [], neg = [];
  for (let i = 0; i < w.length; i++) {
    let t = w[i], two = w[i] + " " + (w[i + 1] || "");
    let negate = false;
    if ((t === "sin" || t === "without" || t === "no") && w[i + 1]) { negate = true; i++; t = w[i]; two = w[i] + " " + (w[i + 1] || ""); }
    let val;
    if (SYNONYMS[two] && w[i + 1]) { val = SYNONYMS[two]; i++; } else val = SYNONYMS[t] || t;
    if (STOP.has(val)) continue;
    (negate ? neg : out).push(val);
  }
  return { pos: out, neg };
}
const words = (s) => norm(s).split(" ");
const hasWord = (text, t) => words(text).some((w) => w.startsWith(t) || (t.length > 3 && w === t));

function itemText(x) {
  let t = x.name + " " + (x.desc || "") + " " + x.cat;
  if (x.kind === "drink") t += " bebida";
  if (x.kind === "main") t += " biguer " + (x.size || "");
  if (x.base === "clasica-kids") t += " kids";
  if (x.kind === "extra") t += " extra";
  if (x.kind === "combo") t += " combo";
  if (x.id === "coca-cola") t += " coca";
  return t;
}

function search(query, limit = 8) {
  const { pos, neg } = tokens(query);
  if (!pos.length && !neg.length) return [];
  const scored = [];
  const wantCombo = pos.includes("combo");
  for (const x of Object.values(CAT)) {
    if (x.kind === "combo" && !wantCombo) continue;
    const t = itemText(x);
    let s = 0;
    for (const p of pos) if (hasWord(t, p)) s += hasWord(x.name, p) ? 3 : 1;
    let bad = 0;
    for (const n of neg) if (hasWord(t, n)) bad++;
    if (!pos.length) s = bad ? 0 : 1;
    if (s <= 0) continue;
    if (bad) s -= 10;
    scored.push({ x, s });
  }
  scored.sort((a, b) => b.s - a.s || KIND_RANK[a.x.kind] - KIND_RANK[b.x.kind] || a.x.price - b.x.price);
  const good = scored.filter((r) => r.s > 0);
  return good.slice(0, limit).map((r) => r.x);
}
const brief = (x) => ({ id: x.id, name: x.name, price: x.price, kind: x.kind, ...(x.size ? { size: x.size } : {}) });

/* ---------------- resolving items ---------------- */
function resolve(ref, size) {
  if (!ref) return { error: "falta el producto" };
  let id = String(ref).trim().toLowerCase();
  size = size ? (SYNONYMS[norm(size)] || norm(size)) : null;
  if (size && !["simple", "doble"].includes(size)) size = null;
  if (CAT[id]) {
    const x = CAT[id];
    if (size && x.kind === "main" && x.size !== size) {
      const alt = CAT[x.base + "-" + size];
      return alt ? { item: alt } : { error: `${B.menu[0].items.find((i) => i.id === x.base).name} no viene ${size}`, options: [x.name] };
    }
    return { item: x };
  }
  // base id of a Biguer
  const baseItem = B.menu[0].items.find((i) => i.id === id);
  if (baseItem) return pickSize(baseItem, size);
  const q = norm(ref);
  // combos: "combo coca" etc.
  if (/\bcombo\b/.test(q)) {
    const rest = search(q.replace(/\bcombo\b/, "")).find((x) => x.kind === "drink");
    if (rest) return { item: CAT["combo-" + rest.id] };
    return { ambiguous: true, options: B.combos.map((c) => brief(CAT[c.id])) };
  }
  const { pos } = tokens(q);
  if (pos.includes("doble") && !size) size = "doble";
  if (pos.includes("simple") && !size) size = "simple";
  // a Biguer by name
  const bm = B.menu[0].items.filter((i) => { const n = norm(i.name); return pos.some((p) => p.length > 2 && (n.split(" ").some((w) => w.startsWith(p)))) && !["biguer"].includes(pos.join("")); });
  const named = bm.filter((i) => pos.some((p) => p !== "biguer" && norm(i.name).split(" ").some((w) => w.startsWith(p))));
  if (named.length === 1) return pickSize(named[0], size);
  const hits = search(q, 12).filter((x) => x.kind !== "combo");
  if (!hits.length) return { error: "no encontré \"" + ref + "\" en el menú" };
  // "coca 500" etc. narrow by number + unit
  const num = (q.match(/\d+/) || [])[0];
  let pool = hits;
  if (num) { const n = hits.filter((h) => norm(h.name).includes(num)); if (n.length) pool = n; }
  if (size) { const n = pool.filter((h) => h.size === size); if (n.length) pool = n; }
  const top = pool.filter((h) => h === pool[0] || (h.base === pool[0].base));
  if (top.length === 1) return { item: top[0] };
  if (top.length > 1 && top.every((h) => h.base === top[0].base) && !size) return { ambiguous: true, options: top.map(brief) };
  if (pool.length === 1) return { item: pool[0] };
  return { ambiguous: true, options: pool.slice(0, 4).map(brief) };
}
function pickSize(baseItem, size) {
  const sizes = Object.keys(baseItem.prices);
  if (size && baseItem.prices[size] == null) return { error: `${baseItem.name} no viene ${size}` };
  if (sizes.length === 1) return { item: CAT[baseItem.id + "-" + sizes[0]] };
  if (size && baseItem.prices[size] != null) return { item: CAT[baseItem.id + "-" + size] };
  if (size) return { error: `${baseItem.name} no viene ${size}` };
  return { ambiguous: true, options: sizes.map((s) => brief(CAT[baseItem.id + "-" + s])) };
}

/* ---------------- cart helpers ---------------- */
const lines = (cart) => Object.entries(cart).filter(([id]) => CAT[id]).map(([id, qty]) => ({ id, name: CAT[id].name, qty, price: CAT[id].price, total: CAT[id].price * qty }));
const total = (cart) => lines(cart).reduce((s, l) => s + l.total, 0);
const count = (cart, kind) => Object.entries(cart).filter(([id]) => CAT[id] && (!kind || CAT[id].kind === kind)).reduce((s, [, q]) => s + q, 0);
const cartView = (cart) => ({ lines: lines(cart), total: total(cart), items: count(cart) });

/* ---------------- time / branches ---------------- */
function nowLocal(now = new Date()) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: C.timezone, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
  const g = (t) => p.find((x) => x.type === t).value;
  const h = +g("hour") % 24, m = +g("minute");
  return { day: { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[g("weekday")], min: h * 60 + m, hhmm: String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0"), date: `${g("year")}-${g("month")}-${g("day")}` };
}
const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
function branchStatus(b, t) {
  const o = toMin(b.open), c = toMin(b.close), today = b.days.includes(t.day);
  if (today && t.min >= o && t.min < c) return c - t.min <= 30 ? { status: "closing_soon", open: true, text: "abierto, cierra a las " + b.close } : { status: "open", open: true, text: "abierto hasta las " + b.close };
  if (today && t.min < o) return { status: "opens_later", open: false, text: "abre hoy a las " + b.open };
  for (let i = 1; i <= 7; i++) { const d = (t.day + i) % 7; if (b.days.includes(d)) return { status: "closed", open: false, text: (i === 1 ? "cerrado, abre mañana" : "cerrado, abre el " + DAYS[d]) + " a las " + b.open }; }
  return { status: "closed", open: false, text: "cerrado" };
}
function findBranch(q) {
  if (!q) return null;
  const n = norm(q);
  return B.branches.find((b) => b.id === q || norm(b.name) === n || n.includes(norm(b.name)) || norm(b.name).split(" ").some((w) => w.length > 3 && n.split(" ").includes(w)) || (n.includes("dumont") && b.id === "santos-dumont") || (n.includes("aurelio") && b.id === "san-aurelio")) || null;
}
function validPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  const loc = d.startsWith(C.phonePrefix) && d.length === C.phonePrefix.length + C.phoneDigits ? d.slice(C.phonePrefix.length) : d;
  return /^[67]\d{7}$/.test(loc) ? loc : null;
}
const mapsLink = (loc) => `https://maps.google.com/?q=${loc.lat},${loc.lng}`;
const trackUrl = (tok) => `${SITE}${C.trackPath}/?t=${tok}`;
const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ""));

/* ---------------- state ---------------- */
function emptyState() { return { cart: {}, prevCart: null, order: {}, stage: "browsing", token: null, upsold: false, newsShown: false, history: [], placed: null }; }
function sanitizeCart(c) {
  const o = {}; let n = 0;
  for (const [id, q] of Object.entries(c && typeof c === "object" ? c : {})) { if (!CAT[id] || n >= 30) continue; const v = Math.max(1, Math.min(50, parseInt(q, 10) || 0)); if (v) { o[id] = v; n++; } }
  // a combo only goes with a Biguer
  let extra = count(o, "combo") - count(o, "main");
  for (const id of Object.keys(o)) { if (extra <= 0) break; if (CAT[id].kind === "combo") { const d = Math.min(o[id], extra); o[id] -= d; extra -= d; if (!o[id]) delete o[id]; } }
  return o;
}
function sanitizeState(s) {
  const st = emptyState();
  if (!s || typeof s !== "object") return st;
  st.cart = sanitizeCart(s.cart);
  st.prevCart = s.prevCart ? sanitizeCart(s.prevCart) : null;
  const o = s.order && typeof s.order === "object" ? s.order : {};
  const str = (v, n = 160) => (typeof v === "string" ? v.slice(0, n).trim() : undefined) || undefined;
  st.order = {
    service: ["pickup", "delivery"].includes(o.service) ? o.service : undefined,
    branch: B.branches.some((b) => b.id === o.branch) ? o.branch : undefined,
    address: str(o.address), reference: str(o.reference),
    location: o.location && Number.isFinite(+o.location.lat) && Number.isFinite(+o.location.lng) && Math.abs(o.location.lat) <= 90 && Math.abs(o.location.lng) <= 180 ? { lat: +(+o.location.lat).toFixed(6), lng: +(+o.location.lng).toFixed(6) } : undefined,
    when: o.when === "asap" || /^([01]\d|2[0-3]):[0-5]\d$/.test(o.when || "") ? o.when : undefined,
    payment: str(o.payment, 40), name: str(o.name, 60), phone: validPhone(o.phone) || undefined, notes: str(o.notes, 300),
  };
  st.stage = ["browsing", "awaiting_confirmation", "placed"].includes(s.stage) ? s.stage : "browsing";
  st.token = typeof s.token === "string" && /^[a-f0-9]{16}$/.test(s.token) ? s.token : null;
  st.upsold = !!s.upsold; st.newsShown = !!s.newsShown;
  st.history = (Array.isArray(s.history) ? s.history : []).slice(0, 3).map((h) => ({
    id: str(h && h.id, 20) || "—", at: Number.isFinite(+(h && h.at)) ? +h.at : 0,
    branch: B.branches.some((b) => b.id === (h && h.branch)) ? h.branch : undefined,
    service: ["pickup", "delivery"].includes(h && h.service) ? h.service : "pickup",
    cart: sanitizeCart(h && h.cart), track: isUuid(h && h.track) ? h.track.toLowerCase() : undefined,
  })).filter((h) => Object.keys(h.cart).length);
  if (s.placed && typeof s.placed === "object" && st.token && s.placed.token === st.token) st.placed = { token: st.token, id: str(s.placed.id, 20), url: typeof s.placed.url === "string" && s.placed.url.startsWith("https://wa.me/") ? s.placed.url.slice(0, 4000) : undefined, total: +s.placed.total || 0, branch: str(s.placed.branch, 40), track: isUuid(s.placed.track) ? s.placed.track : undefined };
  if (st.stage !== "browsing" && st.token !== computeToken(st)) { st.stage = "browsing"; st.token = null; st.placed = null; }
  return st;
}
function computeToken(st) {
  const o = st.order || {};
  const sorted = Object.keys(st.cart).sort().map((k) => k + ":" + st.cart[k]).join(",");
  const det = [o.service, o.branch, o.address, o.reference, o.location && o.location.lat, o.location && o.location.lng, o.when, o.name, o.phone, o.notes, o.payment].join("|");
  return crypto.createHash("sha256").update(sorted + "#" + det).digest("hex").slice(0, 16);
}
function touchCart(ctx, next) {
  ctx.state.prevCart = { ...ctx.state.cart };
  ctx.state.cart = sanitizeCart(next);
  if (ctx.state.stage !== "browsing") { ctx.state.stage = "browsing"; ctx.state.token = null; ctx.state.placed = null; }
  ctx.emit({ type: "cart", cart: ctx.state.cart });
}

/* ---------------- deals ---------------- */
function comboFor(drinkId) { return CAT["combo-" + drinkId]; }
function deals(cart) {
  const hints = [];
  const mains = count(cart, "main"), combos = count(cart, "combo"), free = mains - combos;
  const papas = cart.papas || 0;
  const drinks = Object.keys(cart).filter((id) => CAT[id].kind === "drink");
  const t = total(cart);
  if (free > 0 && papas > 0 && drinks.length) {
    const d = drinks[0], separately = CAT.papas.price + CAT[d].price, combo = comboFor(d);
    hints.push({ type: "switch_to_combo", combo_id: combo.id, combo: combo.name, separately, combo_price: combo.price, saving: separately - combo.price, total_if_accepted: t - separately + combo.price, text: `Tu papas + ${CAT[d].name} por separado salen ${money(separately)}; como combo ${money(combo.price)}.` });
  } else if (free > 0 && papas > 0 && !drinks.length) {
    const extra = B.comboRule.price - CAT.papas.price;
    hints.push({ type: "almost_combo", missing: "bebida", extra, combo_price: B.comboRule.price, total_if_accepted: t - CAT.papas.price + B.comboRule.price, text: `Con ${money(extra)} más tus papas se vuelven combo con bebida de 500 ml.` });
  }
  return hints;
}

/* ---------------- WhatsApp message ---------------- */
function waMessage(st, code, track) {
  const o = st.order, b = B.branches.find((x) => x.id === o.branch);
  const out = ["¡Hola BIGUER! 🍔", "Quiero hacer un pedido" + (code ? " · *" + code + "*" : ""), ""];
  for (const l of lines(st.cart)) out.push(`• ${l.qty}× ${l.name} — ${money(l.total)}`);
  out.push(`*Total: ${money(total(st.cart))}*`, "");
  if (o.service === "delivery") {
    out.push(`🛵 Delivery a: ${o.address || "ubicación compartida"}${o.reference ? " (" + o.reference + ")" : ""}`);
    if (o.location) out.push("📍 " + mapsLink(o.location));
  } else out.push(`🏃 Paso a recoger en ${b ? b.name : "—"}`);
  out.push("⏰ " + (o.when === "asap" ? "Lo antes posible" : "Para las " + o.when));
  out.push(`👤 ${o.name || ""} · ${o.phone || ""}`);
  if (o.payment) out.push("💵 " + o.payment);
  if (o.notes) out.push("📝 " + o.notes);
  out.push("", "(Pedido hecho con BigIA)");
  if (track) out.push("Seguí tu pedido: " + track);
  return out.join("\n");
}

/* ---------------- tool implementations ---------------- */
const T = {};

T.search_menu = (ctx, { query }) => {
  const r = search(query);
  if (!r.length) { T.log_miss(ctx, { text: query, reason: "search_empty" }); return { results: [], note: "Nada en el menú coincide. Ofrecé ver el menú completo o categorías." }; }
  const { neg } = tokens(query);
  return { results: r.map(brief), ...(neg.includes("carne") ? { note: "Todas las Biguers llevan carne; no hay opción sin carne en el menú." } : {}) };
};

T.get_item_details = (ctx, { item }) => {
  const r = resolve(item);
  const x = r.item || (r.options && CAT[r.options[0].id]);
  if (!x) return { error: r.error || "no encontrado" };
  const base = B.menu[0].items.find((i) => i.id === x.base);
  return {
    id: x.id, name: x.name, kind: x.kind,
    prices: base ? base.prices : { unico: x.price },
    ingredients: x.desc || null,
    ...(x.kind === "main" ? { combo: `Se puede volver combo por ${money(B.comboRule.price)} más: papas + bebida de 500 ml.` } : {}),
    allergens: "No tenemos información de alérgenos publicada: hay que consultar con la sucursal.",
  };
};

T.get_whats_new = (ctx) => {
  ctx.state.newsShown = true;
  return {
    new_items: [],
    news: ["Nueva sucursal San Aurelio (Av. San Aurelio entre 2do y 3er anillo), abierta desde el 5 de diciembre de 2026, de 17:30 a 22:45.", "El primer día se vendieron 250 Cheese Bacon."],
    combo: B.comboRule.text,
    promo_of_the_day: null,
  };
};

T.get_branches = (ctx, { name } = {}) => {
  const t = nowLocal(ctx.now());
  const list = (name ? [findBranch(name)].filter(Boolean) : B.branches).map((b) => ({ id: b.id, name: b.name, address: b.address, hours: `martes a domingo ${b.open}–${b.close}`, ...branchStatus(b, t), whatsapp: "+" + b.whatsapp, maps: b.maps }));
  return { local_time: t.hhmm, today: DAYS[t.day], branches: list, closed_on: "lunes" };
};

T.get_deals = (ctx) => ({
  promo_of_the_day: null, monthly_special: null,
  combos: [{ rule: B.comboRule.text, price: B.comboRule.price, separately: CAT.papas.price + 12, saving: CAT.papas.price + 12 - B.comboRule.price, needs: "una Biguer en el pedido", drinks: B.drinks.map((d) => d.name) }],
  cart_hints: deals(ctx.state.cart),
});

T.cart_add = (ctx, { items }) => {
  if (!Array.isArray(items) || !items.length) return { error: "sin productos" };
  const next = { ...ctx.state.cart }, added = [], issues = [];
  for (const it of items.slice(0, 10)) {
    const r = resolve(it.item, it.size);
    if (r.ambiguous) { issues.push({ item: it.item, need_choice: true, options: r.options }); continue; }
    if (!r.item) { issues.push({ item: it.item, error: r.error }); T.log_miss(ctx, { text: String(it.item), reason: "not_found" }); continue; }
    const q = Math.max(1, Math.min(50, parseInt(it.qty, 10) || 1));
    if (r.item.kind === "combo" && count(next, "combo") + q > count(next, "main")) { issues.push({ item: r.item.name, error: "El combo va con una Biguer: primero hay que elegir la Biguer." }); continue; }
    if (!next[r.item.id] && Object.keys(next).length >= 30) { issues.push({ item: r.item.name, error: "máximo 30 líneas" }); continue; }
    next[r.item.id] = Math.min(50, (next[r.item.id] || 0) + q);
    added.push({ id: r.item.id, name: r.item.name, qty: q, price: r.item.price });
  }
  if (added.length) touchCart(ctx, next);
  if (issues.some((i) => i.need_choice)) { const first = issues.find((i) => i.need_choice); ctx.emit({ type: "options", options: first.options.slice(0, 4).map((o) => `${o.name} (${money(o.price)})`) }); }
  return { added, issues, cart: cartView(ctx.state.cart), hints: deals(ctx.state.cart) };
};

T.cart_remove = (ctx, { item }) => {
  const id = (resolve(item).item || {}).id || Object.keys(ctx.state.cart).find((k) => norm(CAT[k].name).includes(norm(item)));
  if (!id || !ctx.state.cart[id]) return { error: "no está en el pedido", cart: cartView(ctx.state.cart) };
  const next = { ...ctx.state.cart }; delete next[id];
  touchCart(ctx, next);
  return { removed: CAT[id].name, cart: cartView(ctx.state.cart) };
};
T.cart_set_qty = (ctx, { item, qty }) => {
  const id = (resolve(item).item || {}).id || Object.keys(ctx.state.cart).find((k) => norm(CAT[k].name).includes(norm(item)));
  if (!id) return { error: "no encontrado" };
  const q = parseInt(qty, 10) || 0, next = { ...ctx.state.cart };
  if (q <= 0) delete next[id]; else next[id] = Math.min(50, q);
  touchCart(ctx, next);
  return { cart: cartView(ctx.state.cart) };
};
T.cart_clear = (ctx) => { touchCart(ctx, {}); return { cart: cartView({}) }; };
T.cart_view = (ctx) => ({ cart: cartView(ctx.state.cart), hints: deals(ctx.state.cart) });
T.cart_undo = (ctx) => {
  if (!ctx.state.prevCart) return { error: "no hay nada que deshacer" };
  const prev = ctx.state.prevCart; touchCart(ctx, prev); ctx.state.prevCart = null;
  return { cart: cartView(ctx.state.cart) };
};

T.cart_swap_to_combo = (ctx, { combo_id }) => {
  const combo = CAT[combo_id] || resolve("combo " + (combo_id || "")).item;
  const cart = { ...ctx.state.cart };
  if (count(cart, "main") - count(cart, "combo") <= 0) return { error: "El combo va con una Biguer." };
  if (!cart.papas) return { error: "No hay papas en el pedido para volverlas combo." };
  let c = combo && combo.kind === "combo" ? combo : null;
  const drinks = Object.keys(cart).filter((id) => CAT[id].kind === "drink");
  if (!c && drinks.length) c = comboFor(drinks[0]);
  if (!c) return { error: "¿Con qué bebida? Elegí una.", options: B.drinks.map((d) => d.name) };
  const drink = c.parts[1];
  const before = total(cart);
  cart.papas -= 1; if (!cart.papas) delete cart.papas;
  if (cart[drink]) { cart[drink] -= 1; if (!cart[drink]) delete cart[drink]; }
  cart[c.id] = (cart[c.id] || 0) + 1;
  touchCart(ctx, cart);
  return { swapped_to: c.name, total_before: before, cart: cartView(ctx.state.cart) };
};

T.suggest_upsell = (ctx) => {
  if (ctx.state.upsold) return { suggestion: null, note: "ya se sugirió algo en esta conversación" };
  const cart = ctx.state.cart, h = deals(cart);
  let s = null;
  if (h.length) s = h[0];
  else if (count(cart, "main") > count(cart, "combo") && !cart.papas && !Object.keys(cart).some((id) => CAT[id].kind === "drink")) s = { type: "make_combo", text: `Tu Biguer como combo: papas + bebida de 500 ml por ${money(B.comboRule.price)} más.`, total_if_accepted: total(cart) + B.comboRule.price, needs_drink_choice: true };
  else if (count(cart, "main") && !Object.keys(cart).some((id) => CAT[id].kind === "drink" || CAT[id].kind === "combo")) s = { type: "drink", text: `¿Una bebida de 500 ml? ${money(12)}.`, total_if_accepted: total(cart) + 12 };
  else if (count(cart, "main") && !Object.keys(cart).some((id) => CAT[id].kind === "extra")) s = { type: "extra", text: `¿Le sumás tocino ahumado extra? ${money(CAT["x-tocino"].price)}.`, total_if_accepted: total(cart) + CAT["x-tocino"].price };
  if (s) ctx.state.upsold = true;
  return { suggestion: s };
};

T.get_my_orders = (ctx) => ({ orders: ctx.state.history.map((h, i) => ({ index: i, id: h.id, date: new Date(h.at).toISOString().slice(0, 10), branch: (B.branches.find((b) => b.id === h.branch) || {}).name, service: h.service, lines: lines(h.cart), total: total(h.cart) })) });
T.reorder = (ctx, { index = 0 } = {}) => {
  const h = ctx.state.history[index | 0];
  if (!h) return { error: "no hay pedidos guardados en este dispositivo" };
  touchCart(ctx, h.cart);
  ctx.state.order = { ...ctx.state.order, branch: h.branch || ctx.state.order.branch, service: h.service || ctx.state.order.service };
  return { loaded: lines(h.cart), total: total(h.cart), branch: (B.branches.find((b) => b.id === h.branch) || {}).name, service: h.service, note: "Precios actuales del menú." };
};

T.set_order_details = (ctx, args = {}) => {
  const o = { ...ctx.state.order }, errors = [];
  const t = nowLocal(ctx.now());
  if (args.service) { const s = norm(args.service); if (/deliv|envio|domicil|llev/.test(s)) o.service = "delivery"; else if (/pick|recog|retir|paso|sucursal|local/.test(s)) o.service = "pickup"; else errors.push("servicio: delivery o recoger"); }
  if (args.branch) { const b = findBranch(args.branch); if (b) o.branch = b.id; else errors.push(`sucursal \"${args.branch}\" no existe: San Aurelio o Santos Dumont`); }
  if (args.address != null) o.address = String(args.address).slice(0, 160).trim() || undefined;
  if (args.reference != null) o.reference = String(args.reference).slice(0, 160).trim() || undefined;
  if (args.name != null) o.name = String(args.name).slice(0, 60).trim() || undefined;
  if (args.notes != null) o.notes = String(args.notes).slice(0, 300).trim() || undefined;
  if (args.payment != null) o.payment = String(args.payment).slice(0, 40).trim() || undefined;
  if (args.phone != null) { const p = validPhone(args.phone); if (p) o.phone = p; else errors.push("el WhatsApp debe tener 8 dígitos y empezar con 6 o 7"); }
  if (args.when != null) {
    const w = norm(args.when);
    let val = null;
    if (/^(asap|ya|ahora|lo antes posible|cuanto antes)$/.test(w) || w.includes("antes posible")) val = "asap";
    else { const m = String(args.when).match(/(\d{1,2})[:h.](\d{2})/) || String(args.when).match(/^(\d{1,2})$/); if (m) { let h = +m[1]; const mi = +(m[2] || 0); if (h < 12 && h >= 5 && !/am/i.test(args.when)) h += 12; if (h < 24 && mi < 60) val = String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0"); } }
    if (!val) errors.push("hora: 'asap' o HH:MM");
    else if (val !== "asap" && toMin(val) <= t.min) errors.push(`las ${val} ya pasaron (son las ${t.hhmm})`);
    else o.when = val;
  }
  const b = B.branches.find((x) => x.id === o.branch);
  if (b && o.when) {
    if (!b.days.includes(t.day)) { errors.push(`${b.name} hoy (${DAYS[t.day]}) no atiende`); o.when = undefined; }
    else if (o.when === "asap") { const s = branchStatus(b, t); if (!s.open) { errors.push(`${b.name} está ${s.text}`); o.when = undefined; } }
    else if (toMin(o.when) < toMin(b.open) || toMin(o.when) >= toMin(b.close)) { errors.push(`${b.name} atiende de ${b.open} a ${b.close}`); o.when = undefined; }
  }
  ctx.state.order = o;
  if (ctx.state.stage !== "browsing") { ctx.state.stage = "browsing"; ctx.state.token = null; ctx.state.placed = null; }
  return { saved: o, errors, missing: missing(ctx.state) };
};
function missing(st) {
  const o = st.order, m = [];
  if (!count(st.cart)) m.push("productos");
  if (!o.service) m.push("delivery o recoger");
  if (!o.branch) m.push("sucursal");
  if (o.service === "delivery" && !o.address && !o.location) m.push("dirección o ubicación");
  if (!o.when) m.push("hora (lo antes posible o HH:MM)");
  if (!o.name) m.push("nombre");
  if (!o.phone) m.push("WhatsApp (8 dígitos)");
  return m;
}

T.request_location = (ctx) => { ctx.emit({ type: "location" }); return { shown: true, note: "Apareció el botón para compartir ubicación. Esperá a que la comparta." }; };

T.prepare_order = (ctx) => {
  const st = ctx.state, m = missing(st);
  if (m.length) return { ready: false, missing: m };
  if (count(st.cart, "combo") > count(st.cart, "main")) return { ready: false, error: "Hay más combos que Biguers." };
  const b = B.branches.find((x) => x.id === st.order.branch), t = nowLocal(ctx.now());
  const s = branchStatus(b, t);
  if (st.order.when === "asap" && !s.open) return { ready: false, error: `${b.name} está ${s.text}` };
  st.token = computeToken(st); st.stage = "awaiting_confirmation"; st.placed = null;
  const summary = { lines: lines(st.cart), total: total(st.cart), service: st.order.service, branch: b.name, when: st.order.when === "asap" ? "lo antes posible" : st.order.when, name: st.order.name, phone: st.order.phone, address: st.order.address, location: !!st.order.location, delivery_fee: st.order.service === "delivery" ? "se confirma por WhatsApp" : null };
  ctx.emit({ type: "readback", summary });
  return { ready: true, token: st.token, summary, instruction: "Mostrá el resumen y preguntá si confirma. NO digas que está confirmado. Terminá el turno." };
};

T.place_order = async (ctx, { token } = {}) => {
  const st = ctx.state;
  if (st.placed && st.placed.token === token && st.stage === "placed") { // idempotent repeat
    if (st.placed.url) ctx.emit({ type: "order", id: st.placed.id, url: st.placed.url, track: st.placed.track ? trackUrl(st.placed.track) : null, branch: st.placed.branch, total: st.placed.total });
    return { ok: true, duplicate: true, id: st.placed.id, note: "Ya estaba confirmado: que toque el botón de WhatsApp." };
  }
  if (!ctx.allowPlace) return { ok: false, error: "Falta la confirmación explícita del cliente. Mostrá el resumen y esperá su sí." };
  if (st.stage !== "awaiting_confirmation" || !token || token !== st.token || token !== computeToken(st)) return { ok: false, error: "El pedido cambió: hay que volver a mostrar el resumen (prepare_order)." };
  const b = B.branches.find((x) => x.id === st.order.branch);
  let code = "BG-" + token.slice(0, 5).toUpperCase(), tot = total(st.cart), trackTok = null;
  const payload = { client_ref: `bigia-${token}-${st.order.phone}`, channel: "bigia", store: b.id, service: st.order.service, customer_name: st.order.name, customer_phone: "+" + C.phonePrefix + st.order.phone, address: st.order.address || null, reference: st.order.reference || null, lat: st.order.location ? st.order.location.lat : null, lng: st.order.location ? st.order.location.lng : null, scheduled_for: st.order.when === "asap" ? null : st.order.when, notes: st.order.notes || null, items: Object.entries(st.cart).map(([id, qty]) => ({ id, qty })) };
  ctx.lastPayload = payload;
  const res = ctx.backend ? await ctx.backend.placeOrder(payload) : { offline: true };
  if (res && res.error) {
    st.stage = "browsing"; st.token = null;
    return { ok: false, business_error: res.error, explain: explainError(res.error) };
  }
  if (res && res.ok) { code = res.code; tot = +res.total || tot; trackTok = isUuid(res.tracking_token) ? res.tracking_token : null; }
  else console.log(JSON.stringify({ evt: "bigia_backend_offline", code }));
  const track = trackTok ? trackUrl(trackTok) : null;
  const url = `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(waMessage(st, code, track))}`;
  const entry = { id: code, at: ctx.now().getTime(), branch: b.id, service: st.order.service, cart: { ...st.cart }, track: trackTok || undefined };
  st.stage = "placed"; st.placed = { token, id: code, url, total: tot, branch: b.name, track: trackTok || undefined };
  st.history = [entry, ...st.history.filter((h) => h.id !== code)].slice(0, 3);
  ctx.emit({ type: "order", id: code, url, track, branch: b.name, total: tot, entry });
  return { ok: true, id: code, total: tot, branch: b.name, recorded: !!(res && res.ok), note: "Decile que toque el botón verde para enviarlo por WhatsApp a la sucursal." };
};
function explainError(code) {
  code = String(code);
  if (code.startsWith("sold_out:")) return `Se acabó ${code.slice(9)} en esa sucursal. Ofrecé otra Biguer u otra sucursal.`;
  return ({ store_paused: "La sucursal pausó los pedidos. Ofrecé la otra sucursal.", delivery_unavailable: "No hay delivery ahora en esa sucursal. Ofrecé recoger.", pickup_unavailable: "No están tomando pedidos para recoger en esa sucursal.", invalid_phone: "El WhatsApp no es válido.", missing_address: "Falta la dirección.", rate_limited: "Demasiados pedidos seguidos con ese número. Que espere unos minutos.", customer_blocked: "No se puede tomar este pedido por aquí: pasale a una persona.", combo_needs_biguer: "El combo necesita una Biguer." })[code] || "No se pudo registrar: ofrecé pasarle a una persona.";
}

const STATUS_ES = { new: "recibido", confirmed: "confirmado", preparing: "en preparación", cooking: "en la plancha", ready: "listo", out_for_delivery: "en camino", delivered: "entregado", cancelled: "cancelado" };
T.get_order_status = async (ctx) => {
  const h = ctx.state.history[0];
  if (!h) return { found: false, note: "No hay pedidos guardados en este dispositivo." };
  const b = B.branches.find((x) => x.id === h.branch) || B.branches[0];
  ctx.emit({ type: "handoff", url: `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`¡Hola BIGUER! Consulto por mi pedido ${h.id}`)}`, to: b.name });
  if (!h.track) return { found: true, id: h.id, live: false, note: "Este pedido no tiene seguimiento en línea: consultá por WhatsApp con la sucursal (botón)." };
  const r = ctx.backend ? await ctx.backend.trackOrder(h.track) : null;
  ctx.emit({ type: "track", url: trackUrl(h.track), code: h.id });
  if (!r || !r.status) return { found: true, id: h.id, live: false, note: "No pude leer el estado ahora. Que use el botón de seguimiento." };
  return { found: true, id: r.code || h.id, status: STATUS_ES[r.status] || r.status, service: r.service, branch: r.store && r.store.name, cancel_reason: r.cancel_reason || null, events: (r.events || []).map((e) => ({ status: STATUS_ES[e.status] || e.status, at: e.at })) };
};

T.handoff_to_human = (ctx, { reason = "", summary = "" } = {}) => {
  const b = B.branches.find((x) => x.id === ctx.state.order.branch);
  const to = b ? b.whatsapp : C.callCenter;
  const text = `¡Hola BIGUER! Vengo de BigIA.\nMotivo: ${String(reason).slice(0, 200)}\n${String(summary).slice(0, 600)}`;
  ctx.emit({ type: "handoff", url: `https://wa.me/${to}?text=${encodeURIComponent(text)}`, to: b ? b.name : "BIGUER" });
  return { shown: true };
};
T.show_options = (ctx, { options } = {}) => { const o = (Array.isArray(options) ? options : []).map((x) => String(x).slice(0, 40)).filter(Boolean).slice(0, 4); if (o.length >= 2) ctx.emit({ type: "options", options: o }); return { shown: o.length >= 2 }; };
T.log_miss = (ctx, { text = "", reason = "" } = {}) => { console.log(JSON.stringify({ evt: "bigia_miss", text: String(text).slice(0, 200), reason: String(reason).slice(0, 60) })); return { logged: true }; };

/* ---------------- schemas ---------------- */
const S = (props = {}, req = []) => ({ type: "object", properties: props, required: req });
const SCHEMAS = [
  ["search_menu", "Busca en el menú por nombre, ingrediente o tipo (bebidas, papas, extras, kids, sin X).", S({ query: { type: "string" } }, ["query"])],
  ["get_item_details", "Precio por tamaño, ingredientes, si puede ser combo, y aviso de alérgenos.", S({ item: { type: "string", description: "id o nombre" } }, ["item"])],
  ["get_whats_new", "Novedades de BIGUER.", S()],
  ["get_branches", "Sucursales: dirección, horario, si están abiertas ahora, WhatsApp.", S({ name: { type: "string" } })],
  ["get_deals", "Combos y sugerencias de ahorro según el pedido actual (con total_if_accepted).", S()],
  ["cart_add", "Agrega productos al pedido. size: simple|doble para Biguers. Para combos usá item 'combo <bebida>'.", S({ items: { type: "array", items: S({ item: { type: "string" }, qty: { type: "integer" }, size: { type: "string" } }, ["item"]) } }, ["items"])],
  ["cart_remove", "Quita un producto del pedido.", S({ item: { type: "string" } }, ["item"])],
  ["cart_set_qty", "Cambia la cantidad de un producto (0 lo quita).", S({ item: { type: "string" }, qty: { type: "integer" } }, ["item", "qty"])],
  ["cart_clear", "Vacía el pedido.", S()],
  ["cart_view", "Muestra el pedido y el total.", S()],
  ["cart_undo", "Deshace el último cambio del pedido.", S()],
  ["cart_swap_to_combo", "Convierte papas + bebida del pedido en combo (o papas + la bebida elegida).", S({ combo_id: { type: "string", description: "combo-<bebida>, opcional" } })],
  ["suggest_upsell", "Una sola sugerencia por conversación (combo, bebida o extra).", S()],
  ["get_my_orders", "Últimos pedidos de este dispositivo (Mi Biguer de siempre).", S()],
  ["reorder", "Carga un pedido anterior al carrito.", S({ index: { type: "integer" } })],
  ["set_order_details", "Guarda datos del pedido y devuelve lo que falta. when: 'asap' o 'HH:MM'. phone: 8 dígitos.", S({ service: { type: "string", enum: ["pickup", "delivery"] }, branch: { type: "string" }, address: { type: "string" }, reference: { type: "string" }, when: { type: "string" }, name: { type: "string" }, phone: { type: "string" }, payment: { type: "string" }, notes: { type: "string" } })],
  ["request_location", "Muestra el botón para compartir la ubicación (delivery con pin).", S()],
  ["prepare_order", "Verifica y muestra el resumen para confirmar. Después terminá el turno.", S()],
  ["place_order", "Solo después de un sí explícito al resumen.", S({ token: { type: "string" } }, ["token"])],
  ["get_order_status", "Estado en vivo del último pedido (Seguí tu Biguer).", S()],
  ["handoff_to_human", "Pasa a una persona por WhatsApp (quejas, reembolsos, eventos grandes, alergias severas).", S({ reason: { type: "string" }, summary: { type: "string" } }, ["reason"])],
  ["show_options", "Muestra 2 a 4 botones de respuesta rápida.", S({ options: { type: "array", items: { type: "string" } } }, ["options"])],
  ["log_miss", "Registra algo que el cliente pidió y no supimos responder.", S({ text: { type: "string" }, reason: { type: "string" } }, ["text"])],
];
const anthropicTools = () => SCHEMAS.map(([name, description, input_schema]) => ({ name, description, input_schema }));
const openaiTools = () => SCHEMAS.map(([name, description, parameters]) => ({ type: "function", function: { name, description, parameters } }));

async function run(ctx, name, args) {
  const fn = T[name];
  if (!fn) return { error: "herramienta desconocida: " + name };
  try { return await fn(ctx, args && typeof args === "object" ? args : {}); }
  catch (e) { console.error(JSON.stringify({ evt: "bigia_tool_error", name, msg: e.message })); return { error: "falló la herramienta" }; }
}
function makeCtx({ state, now, backend, emit }) {
  return { state: sanitizeState(state), now: now || (() => new Date()), backend, emit: emit || (() => {}), allowPlace: false };
}

module.exports = { run, makeCtx, sanitizeState, computeToken, anthropicTools, openaiTools, search, resolve, deals, nowLocal, branchStatus, findBranch, validPhone, cartView, total, waMessage, SYNONYMS, CAT, STATUS_ES };
