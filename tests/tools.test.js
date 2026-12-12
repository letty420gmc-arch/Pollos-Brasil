"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Session, searchMenu, isYes, sanitizeState, TOOL_DEFS, CAT } = require("../api/_tools.js");
const P = require("../js/data.js");

// Fixed clocks (America/La_Paz = UTC-4)
const THU_14 = new Date("2026-12-10T18:00:00Z"); // jueves 14:00
const FRI_14 = new Date("2026-12-11T18:00:00Z"); // viernes 14:00
const MON_14 = new Date("2026-12-07T18:00:00Z"); // lunes 14:00
const MON_08 = new Date("2026-12-07T12:00:00Z"); // lunes 08:00 (cerrado)
const quiet = () => {};
const S = (state, now = MON_14) => new Session(state, { now, log: quiet });

function fullOrder(s) {
  s.run("cart_add", { items: [{ item: "cuarto-pecho", qty: 2 }, { item: "coca-2l" }] });
  return s.run("set_order_details", { service: "pickup", branch: "mutualista", when: "asap", name: "Ana", phone: "75531924" });
}

test("catalog ids are unique and every price is a positive number", () => {
  const ids = P.menu.flatMap((c) => c.items.map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const it of Object.values(CAT)) assert.ok(it.price > 0, it.id);
});

test("search: synonyms, whole-word, without-meat ranks meat-free first", () => {
  assert.equal(searchMenu("burger")[0].kind, "main");
  assert.ok(searchMenu("burger")[0].id.startsWith("hamburguesa"));
  assert.equal(searchMenu("fries")[0].id, "porcion-papa");
  assert.equal(searchMenu("pechuga")[0].id, "cuarto-pecho");
  const veg = searchMenu("algo sin carne");
  assert.ok(veg.length && veg.every((i) => i.veg), "only meat-free");
  assert.equal(searchMenu("bacon")[0].id, "hamburguesa-brazuka");
  assert.ok(!searchMenu("ola").length, "no partial-word junk");
  assert.equal(searchMenu("coca cola")[0].id, "coca-2l");
});

test("cart_add: ambiguity returns options; names resolve; qty clamped", () => {
  const s = S();
  const r = s.run("cart_add", { items: [{ item: "cuarto" }] });
  assert.equal(r.added.length, 0);
  assert.ok(r.issues[0].ambiguous && r.issues[0].options.length >= 2);
  const r2 = s.run("cart_add", { items: [{ item: "cuarto pierna", qty: 99 }] });
  assert.equal(r2.added[0].id, "cuarto-pierna");
  assert.equal(s.st.cart["cuarto-pierna"], 50);
  assert.ok(s.events.some((e) => e.type === "cart"));
});

test("day promos only on their day", () => {
  const mon = S({}, MON_14);
  const r = mon.run("cart_add", { items: [{ item: "cuarto-viernes" }] });
  assert.match(r.issues[0].error, /viernes/);
  const fri = S({}, FRI_14);
  assert.equal(fri.run("cart_add", { items: [{ item: "cuarto-viernes" }] }).added[0].id, "cuarto-viernes");
});

test("item details: ingredients + allergen disclaimer always", () => {
  const r = S().run("get_item_details", { item: "hamburguesa-brazuka" });
  assert.match(r.desc, /tocino/);
  assert.match(r.allergens, /consultá en la sucursal/);
});

test("deals: Thursday combo switch + exact total_if_accepted from data.js", () => {
  const s = S({}, THU_14);
  s.run("cart_add", { items: [{ item: "cuarto-pierna", qty: 4 }, { item: "coca-2l" }, { item: "porcion-aji" }] });
  const h = s.run("get_deals").hints.find((x) => x.type === "switch_to_combo");
  assert.equal(h.separately, 4 * 41 + 22);
  assert.equal(h.total_if_accepted, 99 + 5);
  const sw = s.run("cart_swap_to_combo", { combo_id: "combo-jueves" });
  assert.equal(sw.cart.total, 104);
  assert.equal(s.st.cart["porcion-aji"], 1, "rest of cart kept");
});

test("deals: almost_combo only when the missing part is the drink", () => {
  const s = S({}, THU_14);
  s.run("cart_add", { items: [{ item: "cuarto-pierna", qty: 4 }] });
  const h = s.run("get_deals").hints.find((x) => x.type === "almost_combo");
  assert.equal(h.total_if_accepted, 99);
  const s2 = S({}, THU_14);
  s2.run("cart_add", { items: [{ item: "coca-2l" }] });
  assert.ok(!s2.run("get_deals").hints.some((x) => x.type === "almost_combo"), "never suggest mains to a soda-only cart");
  s.run("cart_swap_to_combo", { combo_id: "combo-jueves" });
  assert.deepEqual(s.st.cart, { "combo-jueves": 1 });
});

test("undo / set qty / clear", () => {
  const s = S();
  s.run("cart_add", { items: [{ item: "cuarto-pecho" }] });
  s.run("cart_set_qty", { item: "cuarto-pecho", qty: 3 });
  assert.equal(s.st.cart["cuarto-pecho"], 3);
  s.run("cart_undo");
  assert.equal(s.st.cart["cuarto-pecho"], 1);
  s.run("cart_clear");
  assert.deepEqual(s.st.cart, {});
});

test("upsell: only once, drink first", () => {
  const s = S();
  s.run("cart_add", { items: [{ item: "medio-pollo" }] });
  assert.equal(s.run("suggest_upsell").suggestion.type, "drink");
  assert.ok(s.run("suggest_upsell").none);
});

test("order details validation", () => {
  const s = S();
  assert.ok(s.run("set_order_details", { branch: "Narnia" }).problems[0].includes("no existe"));
  assert.ok(s.run("set_order_details", { phone: "12345" }).problems[0].includes("WhatsApp"));
  assert.ok(s.run("set_order_details", { branch: "palmar", when: "23:30" }).problems.some((p) => p.includes("atiende")));
  assert.ok(s.run("set_order_details", { when: "09:00" }).problems.some((p) => p.includes("pasó")));
  const closed = S({}, MON_08);
  assert.ok(closed.run("set_order_details", { branch: "mutualista", when: "asap" }).problems.some((p) => p.includes("abre")));
});

test("happy path: readback → yes → WhatsApp to the right branch, with pin", () => {
  const s = S();
  s.run("cart_add", { items: [{ item: "pollo-entero" }] });
  s.run("set_order_details", { service: "delivery", branch: "El Palmar", when: "asap", name: "Luis", phone: "+591 71234567", address: "Calle 5" });
  s.st.order.location = { lat: -17.8, lng: -63.18 };
  const prep = s.run("prepare_order");
  assert.ok(prep.ready);
  assert.equal(prep.summary.total, 169);
  assert.ok(s.events.some((e) => e.type === "readback"));
  // next request: the customer says yes
  const s2 = S(JSON.parse(JSON.stringify(s.st)));
  assert.equal(s2.tokenAtStart, prep.token);
  const r = s2.t_place_order({ token: s2.tokenAtStart }, { serverConfirmed: true });
  assert.ok(r.placed);
  const ev = s2.events.find((e) => e.type === "order");
  assert.ok(ev.url.startsWith("https://wa.me/59175430908?text="));
  assert.match(decodeURIComponent(ev.url), /maps\.google\.com\/\?q=-17\.8,-63\.18/);
  assert.deepEqual(Object.keys(ev.backend).sort(), ["address", "channel", "client_ref", "customer_name", "customer_phone", "items", "lat", "lng", "notes", "reference", "scheduled_for", "service", "store"].sort());
  assert.deepEqual(ev.backend.items, [{ id: "pollo-entero", qty: 1 }]);
  // duplicate yes → same order, no second event
  const again = s2.t_place_order({ token: prep.token }, { serverConfirmed: true });
  assert.ok(again.already_placed);
  assert.equal(s2.events.filter((e) => e.type === "order").length, 1);
});

test("branch without own WhatsApp routes to the call centre", () => {
  const s = S();
  s.run("cart_add", { items: [{ item: "cuarto-pierna" }] });
  s.run("set_order_details", { service: "pickup", branch: "radial-13", when: "asap", name: "Eva", phone: "61234567" });
  const t = s.run("prepare_order").token;
  const s2 = S(JSON.parse(JSON.stringify(s.st)));
  s2.t_place_order({ token: t }, { serverConfirmed: true });
  assert.ok(s2.events.find((e) => e.type === "order").url.startsWith("https://wa.me/59174965650"));
});

test("guard: model cannot place in the same turn as the readback; cart change invalidates token", () => {
  const s = S();
  fullOrder(s);
  const prep = s.run("prepare_order");
  s.newestIsYes = true;
  assert.ok(s.run("place_order", { token: prep.token }).refused, "no tokenAtStart in this turn");
  const s2 = S(JSON.parse(JSON.stringify(s.st)));
  s2.run("cart_add", { items: [{ item: "porcion-aji" }] });
  s2.newestIsYes = true;
  assert.ok(s2.run("place_order", { token: prep.token }).refused);
  assert.ok(!s2.events.some((e) => e.type === "order"));
});

test("isYes", () => {
  for (const y of ["sí", "Si", "dale", "ok", "confirmar", "Sí, confirmar ✅", "listo!", "de una"]) assert.ok(isYes(y), y);
  for (const n of ["no", "sí pero sin ají", "dale, agregá una coca", "esperá", "mejor medio pollo", ""]) assert.ok(!isYes(n), n);
});

test("Mi Pedido reorder loads cart, branch and service", () => {
  const s = S({ history: [{ id: "PB-ABCDE", at: 1, branch: "palmar", service: "delivery", cart: { "cuarto-pecho": 2, "cuarto-viernes": 1 } }] });
  const r = s.run("reorder", { index: 0 });
  assert.deepEqual(s.st.cart, { "cuarto-pecho": 2 });
  assert.equal(r.skipped.length, 1, "day promo skipped on Monday");
  assert.equal(s.st.order.branch, "palmar");
});

test("handoff routes to the chosen branch", () => {
  const s = S({ order: { branch: "mutualista" } });
  s.run("handoff_to_human", { reason: "llegó frío" });
  assert.ok(s.events[0].url.startsWith("https://wa.me/59175531924"));
});

test("sanitizeState hardening + injected prices are ignored", () => {
  const st = sanitizeState({ cart: { "cuarto-pecho": 3, "fake": 2, "pollo-entero": -1, "medio-pollo": 9999 }, order: { branch: "x", phone: "abc", when: "25:99", location: { lat: 999, lng: 0 } },
    stage: "weird", token: "<script>", history: [{ cart: { "cuarto-pecho": 1 }, track: "not-a-uuid", price: 1 }], prices: { "cuarto-pecho": 1 } });
  assert.deepEqual(st.cart, { "cuarto-pecho": 3, "medio-pollo": 50 });
  assert.deepEqual(st.order, {});
  assert.equal(st.stage, "browsing");
  assert.equal(st.token, null);
  assert.equal(st.history[0].track, undefined);
  const s = S({ cart: { "cuarto-pecho": 1 }, price: 0.01 });
  assert.equal(s.run("cart_view").cart.total, 43);
});

test("tool schemas are valid JSON Schema objects for both providers", () => {
  const names = new Set();
  for (const t of TOOL_DEFS) {
    assert.match(t.name, /^[a-z_]{3,64}$/);
    assert.ok(!names.has(t.name)); names.add(t.name);
    assert.equal(t.input_schema.type, "object");
    assert.ok(t.description.length > 5);
    JSON.parse(JSON.stringify(t.input_schema));
    assert.equal(typeof new Session({}, { log: quiet })["t_" + t.name], "function", t.name);
  }
});

test("prompt builds and lists every catalog id", () => {
  const { STATIC, liveContext } = require("../api/_prompt.js");
  for (const id of Object.keys(CAT)) assert.ok(STATIC.includes(id + ":"), id);
  assert.match(liveContext(sanitizeState({}), {}, FRI_14), /viernes/);
  assert.ok(!new RegExp("z" + "api", "i").test(STATIC));
});
