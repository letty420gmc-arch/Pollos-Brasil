"use strict";
/* Brasil-IA deterministic tools. The model proposes calls; this file validates and executes them.
 * Every price, total, deal, opening hour and order is computed here from js/data.js — never by the model. */
const crypto = require("crypto");
const P = require("../js/data.js");
const CAT = P.catalog();
const CFG = P.config;
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/* ---------- time ---------- */
function localNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: CFG.timezone, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const g = (t) => parts.find((p) => p.type === t).value;
  const h = +g("hour") % 24, m = +g("minute");
  return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday")), min: h * 60 + m,
    hhmm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, date: `${g("year")}-${g("month")}-${g("day")}` };
}
const toMin = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; };
function branchStatus(b, t) {
  const o = toMin(b.open), c = toMin(b.close);
  if (t.min >= o && t.min < c) return { open: true, label: c - t.min <= 30 ? "cierra pronto" : "abierto", closes: b.close };
  if (t.min < o) return { open: false, label: `abre hoy a las ${b.open}` };
  return { open: false, label: `cerrado, vuelve mañana a las ${b.open}` };
}
const money = (n) => `${CFG.currency} ${Math.round(n * 100) / 100}`;

/* ---------- search ---------- */
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
// local words, English and slang → menu words. A word with a synonym is replaced by it.
const SYNONYMS = {
  "sin carne": "sin-carne", "vegetariano": "sin-carne", "vegetariana": "sin-carne", "vegano": "sin-carne", "veggie": "sin-carne", "no meat": "sin-carne",
  "chicken": "pollo", "pollito": "pollo", "brasa": "pollo", "broaster": "pollo",
  "quarter": "cuarto", "cuartito": "cuarto", "half": "medio", "mitad": "medio", "whole": "entero", "completo": "entero",
  "breast": "pecho", "pechuga": "pecho", "leg": "pierna", "muslo": "pierna", "piernita": "pierna",
  "burger": "hamburguesa", "hamburguer": "hamburguesa", "hambur": "hamburguesa", "burguer": "hamburguesa",
  "fries": "papa", "papas": "papa", "papitas": "papa", "chips": "papa", "rice": "arroz", "spaghetti": "fideo", "fideos": "fideo", "tallarin": "fideo", "pasta": "fideo",
  "banana": "platano", "plantain": "platano", "guineo": "platano",
  "soda": "bebida", "gaseosa": "bebida", "refresco": "bebida", "drink": "bebida", "coke": "coca", "cocacola": "coca", "coca cola": "coca",
  "picante": "aji", "llajua": "aji", "hot sauce": "aji", "salsa picante": "aji",
  "ninos": "cajita", "nino": "cajita", "kids": "cajita", "infantil": "cajita", "juguete": "cajita",
  "tocino": "brazuka", "bacon": "brazuka", "doble": "brazuka",
};
function tokens(q) {
  let s = " " + norm(q) + " ";
  const multi = Object.keys(SYNONYMS).filter((k) => k.includes(" ")).sort((a, b) => b.length - a.length);
  for (const k of multi) s = s.replace(new RegExp(` ${k} `, "g"), ` ${SYNONYMS[k]} `);
  const out = [], without = [];
  const ws = s.trim().split(" ").filter(Boolean);
  for (let i = 0; i < ws.length; i++) {
    let w = SYNONYMS[ws[i]] || ws[i];
    if ((w === "sin" || w === "without") && ws[i + 1]) { without.push(SYNONYMS[ws[i + 1]] || ws[i + 1]); i++; continue; }
    if (["de", "la", "el", "un", "una", "con", "y", "a", "quiero", "me", "das", "dame", "por", "favor", "los", "las", "para", "algo", "que", "hay", "tienen"].includes(w)) continue;
    out.push(w);
  }
  if (without.includes("carne")) out.push("sin-carne");
  return { words: out, without: without.filter((w) => w !== "carne") };
}
function itemText(it) { return norm(`${it.name} ${it.desc} ${it.cat} ${it.kind === "drink" ? "bebida" : ""} ${it.veg ? "sin-carne" : ""} ${it.cat === "pollos" ? "pollo" : ""}`); }
const KIND_RANK = { main: 0, promo: 1, side: 2, sauce: 3, drink: 4 };
function searchMenu(query) {
  const { words, without } = tokens(query);
  const scored = [];
  for (const it of Object.values(CAT)) {
    const txt = " " + itemText(it).replace(/-/g, "-") + " ";
    let score = 0;
    for (const w of words) {
      if (w === "sin-carne") { if (it.veg) score += 3; else score -= 2; continue; }
      if (new RegExp(`(^|[\\s-])${w.replace(/[^a-z0-9]/g, "")}`).test(txt)) score += norm(it.name).includes(w) ? 3 : 1;
    }
    for (const w of without) if (new RegExp(`(^|\\s)${w}`).test(txt)) score -= 3;
    if (score > 0) scored.push({ it, score });
  }
  scored.sort((a, b) => b.score - a.score || KIND_RANK[a.it.kind] - KIND_RANK[b.it.kind] || a.it.price - b.it.price);
  return scored.map((s) => s.it);
}

/* ---------- state ---------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function cleanStr(s, n) { return typeof s === "string" ? s.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : undefined; }
function cleanCart(c) {
  const out = {}; let lines = 0;
  if (c && typeof c === "object") for (const [id, q] of Object.entries(c)) {
    if (!CAT[id] || lines >= 30) continue;
    const n = Math.max(1, Math.min(50, Math.floor(Number(q)) || 0)); if (!(Number(q) > 0)) continue;
    out[id] = n; lines++;
  }
  return out;
}
function validPhone(s) { const d = String(s || "").replace(/\D/g, "").replace(/^591/, ""); return /^[67]\d{7}$/.test(d) ? d : null; }
function sanitizeState(s) {
  s = s && typeof s === "object" ? s : {};
  const o = s.order && typeof s.order === "object" ? s.order : {};
  const order = {};
  if (["delivery", "pickup"].includes(o.service)) order.service = o.service;
  if (P.branches.some((b) => b.id === o.branch)) order.branch = o.branch;
  for (const [k, n] of [["address", 140], ["reference", 140], ["name", 60], ["notes", 160], ["payment", 30]]) { const v = cleanStr(o[k], n); if (v) order[k] = v; }
  if (o.when === "asap" || /^([01]\d|2[0-3]):[0-5]\d$/.test(o.when || "")) order.when = o.when;
  if (validPhone(o.phone)) order.phone = validPhone(o.phone);
  if (o.location && Math.abs(+o.location.lat) <= 90 && Math.abs(+o.location.lng) <= 180 && isFinite(+o.location.lat) && isFinite(+o.location.lng))
    order.location = { lat: +(+o.location.lat).toFixed(6), lng: +(+o.location.lng).toFixed(6) };
  const history = (Array.isArray(s.history) ? s.history : []).slice(0, 3).map((h) => ({
    id: cleanStr(h && h.id, 20), at: Number(h && h.at) || 0, branch: P.branches.some((b) => b.id === (h && h.branch)) ? h.branch : null,
    service: h && ["delivery", "pickup"].includes(h.service) ? h.service : null, cart: cleanCart(h && h.cart),
    track: h && UUID.test(h.track || "") ? h.track : undefined,
  })).filter((h) => Object.keys(h.cart).length);
  return {
    cart: cleanCart(s.cart), prevCart: s.prevCart ? cleanCart(s.prevCart) : null, order,
    stage: ["browsing", "awaiting_confirmation", "placed"].includes(s.stage) ? s.stage : "browsing",
    token: typeof s.token === "string" && /^[a-f0-9]{16}$/.test(s.token) ? s.token : null,
    placed: s.placed && typeof s.placed === "object" && /^[a-f0-9]{16}$/.test(s.placed.token || "") ? { token: s.placed.token, id: cleanStr(s.placed.id, 20), url: typeof s.placed.url === "string" && s.placed.url.startsWith("https://wa.me/") ? s.placed.url : null, branch: cleanStr(s.placed.branch, 40), total: Number(s.placed.total) || 0 } : null,
    upsold: !!s.upsold, newsShown: !!s.newsShown, history,
  };
}

/* ---------- helpers ---------- */
function resolveItem(ref) {
  if (!ref) return { none: true };
  if (CAT[ref]) return { item: CAT[ref] };
  const r = searchMenu(ref);
  if (!r.length) return { none: true };
  const top = r.filter((x) => x.kind === r[0].kind);
  const q = tokens(ref).words;
  const exact = top.filter((x) => q.every((w) => itemText(x).includes(w)));
  if (exact.length === 1) return { item: exact[0] };
  if (top.length === 1) return { item: top[0] };
  return { options: (exact.length ? exact : top).slice(0, 4).map((x) => ({ id: x.id, name: x.name, price: x.price })) };
}
const cartLines = (cart) => Object.entries(cart).map(([id, qty]) => ({ id, name: CAT[id].name, qty, unit: CAT[id].price, total: CAT[id].price * qty }));
const cartTotal = (cart) => cartLines(cart).reduce((a, l) => a + l.total, 0);
function cartView(cart) { const lines = cartLines(cart); return { lines, items: lines.reduce((a, l) => a + l.qty, 0), total: cartTotal(cart), total_text: money(cartTotal(cart)) }; }
function promoAllowed(it, t) { return !(it.kind === "promo" && typeof it.day === "number" && it.day !== t.day); }
function countParts(parts) { const n = {}; for (const p of parts) n[p] = (n[p] || 0) + 1; return n; }
function canon(v) { return v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort().map((k) => [k, canon(v[k])]) : v; }
function tokenFor(st) { return crypto.createHash("sha256").update(JSON.stringify(canon({ cart: st.cart, order: st.order }))).digest("hex").slice(0, 16); }
function waUrl(to, text) { return `https://wa.me/${to}?text=${encodeURIComponent(text)}`; }

/* ---------- tool definitions (JSON Schema, valid for Anthropic and OpenAI) ---------- */
const S = (props, req = []) => ({ type: "object", properties: props, required: req, additionalProperties: false });
const TOOL_DEFS = [
  { name: "search_menu", description: "Busca en el menú por nombre, ingrediente o tipo (pollo, hamburguesa, bebida, sin carne…).", input_schema: S({ query: { type: "string" } }, ["query"]) },
  { name: "get_item_details", description: "Precio, ingredientes y promos de un producto. Siempre incluye el aviso de alérgenos.", input_schema: S({ item: { type: "string", description: "id o nombre" } }, ["item"]) },
  { name: "get_whats_new", description: "Novedades, promo de hoy y combos.", input_schema: S({}) },
  { name: "get_branches", description: "Sucursales con horario, si están abiertas, dirección y WhatsApp.", input_schema: S({ name: { type: "string" } }) },
  { name: "get_deals", description: "Promos de hoy y de la semana, con sugerencias según el carrito y el total exacto si se acepta.", input_schema: S({}) },
  { name: "cart_add", description: "Agrega productos al carrito. Usá ids del índice o nombres.", input_schema: S({ items: { type: "array", minItems: 1, maxItems: 10, items: S({ item: { type: "string" }, qty: { type: "integer", minimum: 1, maximum: 50 } }, ["item"]) } }, ["items"]) },
  { name: "cart_remove", description: "Quita un producto del carrito.", input_schema: S({ item: { type: "string" } }, ["item"]) },
  { name: "cart_set_qty", description: "Cambia la cantidad de un producto (0 lo quita).", input_schema: S({ item: { type: "string" }, qty: { type: "integer", minimum: 0, maximum: 50 } }, ["item", "qty"]) },
  { name: "cart_clear", description: "Vacía el carrito.", input_schema: S({}) },
  { name: "cart_view", description: "Muestra el carrito y el total.", input_schema: S({}) },
  { name: "cart_undo", description: "Deshace el último cambio del carrito.", input_schema: S({}) },
  { name: "cart_swap_to_combo", description: "Cambia productos del carrito por una promo del día cuando conviene.", input_schema: S({ combo_id: { type: "string" } }, ["combo_id"]) },
  { name: "suggest_upsell", description: "Una sola sugerencia por conversación (bebida o porción).", input_schema: S({}) },
  { name: "get_my_orders", description: "Últimos pedidos de este dispositivo (Mi Pedido).", input_schema: S({}) },
  { name: "reorder", description: "Carga un pedido anterior al carrito ('lo de siempre').", input_schema: S({ index: { type: "integer", minimum: 0, maximum: 2 } }) },
  { name: "set_order_details", description: "Guarda datos del pedido y devuelve qué falta.", input_schema: S({
    service: { type: "string", enum: ["delivery", "pickup"] }, branch: { type: "string" }, address: { type: "string" }, reference: { type: "string" },
    when: { type: "string", description: "'asap' o HH:MM" }, name: { type: "string" }, phone: { type: "string" }, payment: { type: "string" }, notes: { type: "string" } }) },
  { name: "request_location", description: "Muestra el botón para compartir la ubicación (delivery).", input_schema: S({}) },
  { name: "prepare_order", description: "Revisa que todo esté completo y muestra el resumen para confirmar. Después terminá tu turno.", input_schema: S({}) },
  { name: "place_order", description: "Confirma el pedido SOLO después de un sí explícito del cliente al resumen.", input_schema: S({ token: { type: "string" } }, ["token"]) },
  { name: "get_order_status", description: "Estado del último pedido (Seguí tu pollo).", input_schema: S({}) },
  { name: "handoff_to_human", description: "Pasa la conversación a una persona por WhatsApp (reclamos, eventos grandes, alergias severas).", input_schema: S({ reason: { type: "string" }, summary: { type: "string" } }, ["reason"]) },
  { name: "show_options", description: "Muestra 2 a 4 botones de respuesta rápida.", input_schema: S({ options: { type: "array", minItems: 2, maxItems: 4, items: { type: "string", maxLength: 40 } } }, ["options"]) },
  { name: "log_miss", description: "Registra algo que no supiste responder.", input_schema: S({ text: { type: "string" }, reason: { type: "string" } }, ["text"]) },
];

/* ---------- executor ---------- */
class Session {
  constructor(state, { now = new Date(), log = console.log } = {}) {
    this.st = sanitizeState(state);
    this.t = localNow(now);
    this.events = [];
    this.log = log;
    this.newestIsYes = false;
    this.tokenAtStart = this.st.stage === "awaiting_confirmation" ? this.st.token : null;
  }
  emit(ev) { this.events.push(ev); }
  touchCart() { this.emit({ type: "cart", cart: Object.assign({}, this.st.cart) }); if (this.st.stage === "awaiting_confirmation") { this.st.stage = "browsing"; this.st.token = null; } }
  snapshot() { this.st.prevCart = Object.assign({}, this.st.cart); }
  branch() { return P.branches.find((b) => b.id === this.st.order.branch) || null; }

  run(name, input) {
    input = input && typeof input === "object" ? input : {};
    const fn = this["t_" + name];
    if (!fn) return { error: "herramienta desconocida" };
    try { return fn.call(this, input); } catch (e) { this.log(JSON.stringify({ evt: "brasilia_tool_error", name, msg: String(e && e.message) })); return { error: "no se pudo completar" }; }
  }

  t_search_menu({ query }) {
    const r = searchMenu(query).slice(0, 8);
    if (!r.length) { this.log(JSON.stringify({ evt: "brasilia_miss", text: cleanStr(query, 120), reason: "search_empty" })); return { results: [], note: "Sin resultados. Ofrecé ver el menú." }; }
    return { results: r.map((x) => ({ id: x.id, name: x.name, price: x.price, desc: x.desc, veg: x.veg, only_on: typeof x.day === "number" ? DAYS[x.day] : undefined })) };
  }
  t_get_item_details({ item }) {
    const r = resolveItem(item); if (!r.item) return r.options ? { ambiguous: true, options: r.options } : { error: "no está en el menú" };
    const it = r.item;
    const promos = P.weekly.filter((w) => w.cats.includes(it.cat)).map((w) => `${w.name}: ${w.title} a ${money(w.price)}`);
    return { id: it.id, name: it.name, price: it.price, desc: it.desc, includes: it.cat === "pollos" ? P.base : undefined,
      only_on: typeof it.day === "number" ? DAYS[it.day] : undefined, promos_that_apply: promos,
      allergens: "No tenemos información de alérgenos; consultá en la sucursal antes de pedir." };
  }
  t_get_whats_new() {
    this.st.newsShown = true;
    const today = P.weekly.find((w) => w.day === this.t.day);
    return { new_items: Object.values(CAT).filter((x) => x.hot).map((x) => ({ id: x.id, name: x.name, price: x.price })),
      today_promo: today ? { id: today.id, title: today.title, price: today.price } : null,
      weekly: P.weekly.map((w) => ({ day: w.name, title: w.title, price: w.price })), news: "Estamos preparando la quinta sucursal." };
  }
  t_get_branches({ name }) {
    let list = P.branches;
    if (name) { const n = norm(name); const f = list.filter((b) => norm(b.name + " " + b.id + " " + (b.address || "")).includes(n)); if (f.length) list = f; }
    return { local_time: this.t.hhmm, branches: list.map((b) => { const s = branchStatus(b, this.t); return { id: b.id, name: b.name, hours: `${b.open}–${b.close}`, status: s.label, open_now: s.open, address: b.address, whatsapp: b.whatsapp ? "+" + b.whatsapp : "central +" + CFG.callCenter }; }) };
  }
  t_get_deals() {
    const cart = this.st.cart, tot = cartTotal(cart);
    const today = P.weekly.find((w) => w.day === this.t.day);
    const hints = [];
    if (today) {
      const combo = CAT[today.id];
      const applies = Object.keys(cart).filter((id) => today.cats.includes(CAT[id].cat) && CAT[id].kind === "main");
      if (applies.length) hints.push({ type: "promo_of_the_day", promo: today.title, price: today.price, applies_to: applies.map((id) => CAT[id].name) });
      if (combo && combo.parts && combo.parts.length) {
        const need = countParts(combo.parts);
        const missing = Object.entries(need).filter(([id, n]) => (cart[id] || 0) < n);
        const sep = combo.parts.reduce((a, p) => a + CAT[p].price, 0);
        if (!missing.length) {
          const after = Object.assign({}, cart); for (const [id, n] of Object.entries(need)) { after[id] -= n; if (!after[id]) delete after[id]; } after[combo.id] = (after[combo.id] || 0) + 1;
          hints.push({ type: "switch_to_combo", combo_id: combo.id, combo: combo.name, separately: sep, combo_price: combo.price, saving: sep - combo.price, total_if_accepted: cartTotal(after) });
        } else if (missing.length === 1 && CAT[missing[0][0]].kind === "drink" && missing[0][1] - (cart[missing[0][0]] || 0) === 1) {
          const after = Object.assign({}, cart); for (const [id, n] of Object.entries(need)) { if (CAT[id].kind === "drink") continue; after[id] -= n; if (!after[id]) delete after[id]; } after[combo.id] = (after[combo.id] || 0) + 1;
          hints.push({ type: "almost_combo", combo_id: combo.id, combo: combo.name, missing: CAT[missing[0][0]].name, extra_cost: cartTotal(after) - tot, total_if_accepted: cartTotal(after) });
        }
      }
    }
    return { today: DAYS[this.t.day], today_promo: today ? { id: today.id, title: today.title, price: today.price, desc: today.desc } : null,
      weekly: P.weekly.map((w) => ({ day: w.name, id: w.id, title: w.title, price: w.price, desc: w.desc })), cart_total: tot, hints };
  }
  t_cart_add({ items }) {
    const added = [], issues = [];
    this.snapshot();
    for (const x of (Array.isArray(items) ? items : []).slice(0, 10)) {
      const r = resolveItem(x && x.item);
      if (!r.item) { issues.push(r.options ? { item: x.item, ambiguous: true, options: r.options } : { item: x.item, error: "no está en el menú" }); continue; }
      if (!promoAllowed(r.item, this.t)) { issues.push({ item: r.item.name, error: `solo se vende los ${DAYS[r.item.day]}` }); continue; }
      if (!this.st.cart[r.item.id] && Object.keys(this.st.cart).length >= 30) { issues.push({ item: r.item.name, error: "máximo 30 productos distintos" }); continue; }
      const q = Math.max(1, Math.min(50, Math.floor(+x.qty || 1)));
      this.st.cart[r.item.id] = Math.min(50, (this.st.cart[r.item.id] || 0) + q);
      added.push({ id: r.item.id, name: r.item.name, qty: q });
    }
    if (added.length) this.touchCart();
    if (issues.length) this.emit({ type: "options", options: issues.flatMap((i) => (i.options || []).map((o) => o.name)).slice(0, 4) }) ;
    if (this.events.length && this.events[this.events.length - 1].type === "options" && !this.events[this.events.length - 1].options.length) this.events.pop();
    return { added, issues, cart: cartView(this.st.cart) };
  }
  t_cart_remove({ item }) {
    const r = resolveItem(item); const id = r.item && r.item.id;
    if (!id || !this.st.cart[id]) return { error: "no está en el carrito", cart: cartView(this.st.cart) };
    this.snapshot(); delete this.st.cart[id]; this.touchCart(); return { removed: CAT[id].name, cart: cartView(this.st.cart) };
  }
  t_cart_set_qty({ item, qty }) {
    const r = resolveItem(item); const id = r.item && r.item.id;
    if (!id) return { error: "no está en el menú" };
    if (!this.st.cart[id] && qty > 0 && !promoAllowed(r.item, this.t)) return { error: `solo se vende los ${DAYS[r.item.day]}` };
    this.snapshot(); const q = Math.max(0, Math.min(50, Math.floor(+qty || 0)));
    if (!q) delete this.st.cart[id]; else this.st.cart[id] = q;
    this.touchCart(); return { cart: cartView(this.st.cart) };
  }
  t_cart_clear() { this.snapshot(); this.st.cart = {}; this.touchCart(); return { cart: cartView(this.st.cart) }; }
  t_cart_view() { return { cart: cartView(this.st.cart) }; }
  t_cart_undo() {
    if (!this.st.prevCart) return { error: "no hay nada para deshacer" };
    this.st.cart = this.st.prevCart; this.st.prevCart = null; this.touchCart(); return { cart: cartView(this.st.cart) };
  }
  t_cart_swap_to_combo({ combo_id }) {
    const c = CAT[combo_id]; if (!c || c.kind !== "promo") return { error: "promo desconocida" };
    if (!promoAllowed(c, this.t)) return { error: `solo los ${DAYS[c.day]}` };
    const need = countParts(c.parts || []);
    const missing = Object.entries(need).filter(([id, n]) => (this.st.cart[id] || 0) < n);
    if (missing.some(([id, n]) => CAT[id].kind !== "drink" || n - (this.st.cart[id] || 0) > 1) || missing.length > 1) return { error: "el carrito no tiene lo que incluye la promo" };
    this.snapshot();
    for (const [id, n] of Object.entries(need)) { const have = this.st.cart[id] || 0; const left = have - Math.min(have, n); if (left) this.st.cart[id] = left; else delete this.st.cart[id]; }
    this.st.cart[c.id] = (this.st.cart[c.id] || 0) + 1;
    this.touchCart(); return { swapped_to: c.name, cart: cartView(this.st.cart) };
  }
  t_suggest_upsell() {
    if (this.st.upsold) return { none: true, note: "Ya sugeriste algo en esta conversación." };
    this.st.upsold = true;
    const deals = this.t_get_deals().hints.find((h) => h.type === "almost_combo");
    if (deals) return { suggestion: deals };
    const ids = Object.keys(this.st.cart);
    const hasDrink = ids.some((id) => CAT[id].kind === "drink" || id === "combo-jueves" || id === "cajita-feliz");
    const mains = ids.filter((id) => CAT[id].kind === "main" || CAT[id].kind === "promo").reduce((a, id) => a + this.st.cart[id], 0);
    if (mains && !hasDrink) return { suggestion: { type: "drink", id: "coca-2l", name: CAT["coca-2l"].name, price: CAT["coca-2l"].price } };
    if (mains && !ids.includes("porcion-aji")) return { suggestion: { type: "extra", id: "porcion-aji", name: CAT["porcion-aji"].name, price: CAT["porcion-aji"].price } };
    return { none: true };
  }
  t_get_my_orders() {
    return { orders: this.st.history.map((h, i) => ({ index: i, id: h.id, branch: (P.branches.find((b) => b.id === h.branch) || {}).name, service: h.service, items: cartLines(h.cart).map((l) => `${l.qty} × ${l.name}`), total_now: cartTotal(h.cart) })) };
  }
  t_reorder({ index = 0 }) {
    const h = this.st.history[index]; if (!h) return { error: "no hay pedidos guardados en este dispositivo" };
    this.snapshot();
    const skipped = [];
    this.st.cart = {};
    for (const [id, q] of Object.entries(h.cart)) { if (promoAllowed(CAT[id], this.t)) this.st.cart[id] = q; else skipped.push(`${CAT[id].name} (solo ${DAYS[CAT[id].day]})`); }
    if (h.branch) this.st.order.branch = h.branch; if (h.service) this.st.order.service = h.service;
    this.touchCart(); return { cart: cartView(this.st.cart), branch: h.branch, service: h.service, skipped };
  }
  missing() {
    const o = this.st.order, m = [];
    if (!Object.keys(this.st.cart).length) m.push("productos");
    if (!o.service) m.push("delivery o recojo");
    if (!o.branch) m.push("sucursal");
    if (o.service === "delivery" && !o.address && !o.location) m.push("dirección o ubicación");
    if (!o.when) m.push("hora (lo antes posible o HH:MM)");
    if (!o.name) m.push("nombre");
    if (!o.phone) m.push("WhatsApp");
    return m;
  }
  t_set_order_details(d) {
    const o = this.st.order, problems = [];
    if (d.service) { if (["delivery", "pickup"].includes(d.service)) o.service = d.service; else problems.push("servicio: delivery o recojo"); }
    if (d.branch) { const n = norm(d.branch); const b = P.branches.find((x) => x.id === d.branch) || P.branches.find((x) => norm(x.name + " " + x.id + " " + x.address).includes(n));
      if (b) o.branch = b.id; else problems.push(`no existe la sucursal "${cleanStr(d.branch, 40)}". Opciones: ${P.branches.map((x) => x.name).join(", ")}`); }
    for (const [k, n] of [["address", 140], ["reference", 140], ["name", 60], ["notes", 160], ["payment", 30]]) if (d[k]) o[k] = cleanStr(d[k], n);
    if (d.phone) { const p = validPhone(d.phone); if (p) o.phone = p; else problems.push("WhatsApp inválido: 8 dígitos que empiezan con 6 o 7"); }
    if (d.when) {
      const w = String(d.when).trim().toLowerCase();
      if (["asap", "ya", "ahora", "lo antes posible"].includes(w)) o.when = "asap";
      else if (/^([01]?\d|2[0-3]):[0-5]\d$/.test(w)) {
        const hh = w.padStart(5, "0"); const b = this.branch();
        if (toMin(hh) <= this.t.min) problems.push("esa hora ya pasó");
        else if (b && (toMin(hh) < toMin(b.open) || toMin(hh) >= toMin(b.close))) problems.push(`${b.name} atiende de ${b.open} a ${b.close}`);
        else o.when = hh;
      } else problems.push("hora: 'asap' o HH:MM");
    }
    const b = this.branch();
    if (b && o.when === "asap" && !branchStatus(b, this.t).open) problems.push(`${b.name} está ${branchStatus(b, this.t).label}; programá una hora`);
    if (this.st.stage === "awaiting_confirmation") { this.st.stage = "browsing"; this.st.token = null; }
    return { saved: Object.assign({}, o), problems, missing: this.missing() };
  }
  t_request_location() { this.emit({ type: "location" }); return { shown: true, note: "Se mostró el botón. Esperá a que el cliente comparta." }; }
  summary() {
    const o = this.st.order, b = this.branch();
    return { lines: cartLines(this.st.cart).map((l) => ({ name: l.name, qty: l.qty, total: l.total })), total: cartTotal(this.st.cart),
      service: o.service === "delivery" ? "Delivery" : "Recojo en sucursal", branch: b ? b.name : "", when: o.when === "asap" ? "Lo antes posible" : o.when,
      address: o.service === "delivery" ? [o.address, o.reference].filter(Boolean).join(" · ") || (o.location ? "Ubicación compartida" : "") : "",
      name: o.name, phone: o.phone, delivery_note: o.service === "delivery" ? "El costo de envío lo confirma la sucursal por WhatsApp." : undefined };
  }
  t_prepare_order() {
    const m = this.missing(); if (m.length) return { ready: false, missing: m };
    for (const id of Object.keys(this.st.cart)) if (!promoAllowed(CAT[id], this.t)) return { ready: false, problem: `${CAT[id].name} solo se vende los ${DAYS[CAT[id].day]}` };
    const b = this.branch(), o = this.st.order;
    if (o.when === "asap" && !branchStatus(b, this.t).open) return { ready: false, problem: `${b.name} está ${branchStatus(b, this.t).label}` };
    if (o.when !== "asap" && toMin(o.when) <= this.t.min) return { ready: false, problem: "la hora elegida ya pasó" };
    this.st.token = tokenFor(this.st); this.st.stage = "awaiting_confirmation";
    const s = this.summary(); this.emit({ type: "readback", summary: s });
    return { ready: true, token: this.st.token, summary: s, instruction: "Mostrá el resumen, preguntá si confirma y TERMINÁ tu turno. No digas 'confirmado'." };
  }
  message(id) {
    const o = this.st.order, b = this.branch(), s = this.summary();
    const L = [`¡Hola Pollo Brasil! ${o.service === "delivery" ? "🛵 *Pedido delivery*" : "🏪 *Pedido para recoger*"}`, `Pedido ${id} (Brasil-IA)`, ""];
    for (const l of s.lines) L.push(`• ${l.qty} × ${l.name} — ${money(l.total)}`);
    L.push(`*Total: ${money(s.total)}*`, "", `Nombre: ${o.name}`, `WhatsApp: ${o.phone}`, `Sucursal: ${b.name}`);
    if (o.service === "delivery") { if (o.address) L.push(`Dirección: ${o.address}`); if (o.reference) L.push(`Referencia: ${o.reference}`);
      if (o.location) L.push(`Ubicación: https://maps.google.com/?q=${o.location.lat},${o.location.lng}`); }
    L.push(`Para: ${s.when}`); if (o.payment) L.push(`Pago: ${o.payment}`); if (o.notes) L.push(`Nota: ${o.notes}`);
    return L.join("\n");
  }
  t_place_order({ token }, { serverConfirmed = false } = {}) {
    if (this.st.placed && this.st.placed.token === token) return { already_placed: true, id: this.st.placed.id, note: "El pedido ya estaba listo: que toque el botón de WhatsApp." };
    if (!serverConfirmed) {
      if (!this.tokenAtStart || !this.newestIsYes || token !== this.tokenAtStart) return { refused: true, note: "Necesitás el sí explícito del cliente al resumen. Mostralo con prepare_order y terminá tu turno." };
    }
    if (this.st.stage !== "awaiting_confirmation" || token !== this.st.token || token !== tokenFor(this.st)) return { refused: true, note: "El pedido cambió: volvé a preparar el resumen." };
    const b = this.branch();
    const id = "PB-" + token.slice(0, 5).toUpperCase();
    const to = b.whatsapp || CFG.callCenter;
    const url = waUrl(to, this.message(id));
    const total = cartTotal(this.st.cart);
    const entry = { id, at: Date.now(), branch: b.id, service: this.st.order.service, cart: Object.assign({}, this.st.cart) };
    this.st.placed = { token, id, url, branch: b.name, total };
    this.st.stage = "placed";
    this.st.history = [entry].concat(this.st.history).slice(0, 3);
    this.emit({ type: "order", id, url, branch: b.name, total, entry,
      backend: { client_ref: `brasilia-${token}-${this.st.order.phone}`, channel: "brasilia", store: b.id, service: this.st.order.service, customer_name: this.st.order.name,
        customer_phone: this.st.order.phone, address: this.st.order.address || null, reference: this.st.order.reference || null,
        lat: this.st.order.location ? this.st.order.location.lat : null, lng: this.st.order.location ? this.st.order.location.lng : null,
        scheduled_for: this.st.order.when === "asap" ? null : this.st.order.when, notes: this.st.order.notes || null,
        items: Object.entries(this.st.cart).map(([iid, qty]) => ({ id: iid, qty })) } });
    this.log(JSON.stringify({ evt: "brasilia_order", id, branch: b.id, total }));
    return { placed: true, id, branch: b.name, total, note: "Decile que toque el botón verde para enviarlo por WhatsApp a la sucursal." };
  }
  t_get_order_status() {
    const h = this.st.history[0]; if (!h) return { none: true, note: "No hay pedidos en este dispositivo." };
    const b = P.branches.find((x) => x.id === h.branch);
    const to = (b && b.whatsapp) || CFG.callCenter;
    this.emit({ type: "handoff", url: waUrl(to, `Hola, quiero saber el estado de mi pedido ${h.id}.`), to: b ? b.name : "Central" });
    return { id: h.id, branch: b ? b.name : null, status: "sin seguimiento en línea todavía", note: "No inventes tiempos. Se mostró el botón para preguntar a la sucursal por WhatsApp." };
  }
  t_handoff_to_human({ reason, summary }) {
    const b = this.branch(); const to = (b && b.whatsapp) || CFG.callCenter;
    this.emit({ type: "handoff", url: waUrl(to, `Hola Pollo Brasil 👋 ${cleanStr(reason, 120) || ""}${summary ? "\n" + cleanStr(summary, 400) : ""}`), to: b ? b.name : "Central" });
    return { shown: true };
  }
  t_show_options({ options }) {
    const o = (Array.isArray(options) ? options : []).map((x) => cleanStr(x, 40)).filter(Boolean).slice(0, 4);
    if (o.length >= 2) this.emit({ type: "options", options: o });
    return { shown: o.length >= 2 };
  }
  t_log_miss({ text, reason }) { this.log(JSON.stringify({ evt: "brasilia_miss", text: cleanStr(text, 200), reason: cleanStr(reason, 80) })); return { logged: true }; }
}

const YES = /^(s[ií]+|si+p?|dale|ok(ey|ay)?|okey|listo|confirm[oa]r?|confirmado|de una|claro|va|vale|sale|perfecto|yes|yep|sure|go( ahead)?|correcto|as[ií] est[aá] bien|todo bien|exacto|eso|enviar?|mand[aá]lo|s[ií],? confirmar)(?=$|[\s,;:])/i;
const NOT_YES = /(^|[\s,])(no|pero|cambi\S*|quit\S*|sac\S*|agreg\S*|aument\S*|añad\S*|esper\S*|mejor|otro|otra|menos|más|mas)(?=$|[\s,;:])/i;
function isYes(text) {
  const t = String(text || "").trim().replace(/[✅👍🙌!.¡]+/gu, " ").trim();
  if (!t || t.length > 60) return false;
  return YES.test(t) && !NOT_YES.test(t);
}

module.exports = { TOOL_DEFS, Session, sanitizeState, searchMenu, isYes, localNow, branchStatus, tokens, CAT, DAYS, money };
