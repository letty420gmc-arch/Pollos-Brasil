/* Live checks against a real Supabase project, using only the PUBLIC key (what a visitor has).
 * Usage: SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=<key> node tests/backend.e2e.js
 * It places one test order (customer "Prueba E2E") — cancel it from /admin afterwards. */
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!URL_ || !KEY) { console.error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY"); process.exit(1); }
const H = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
const rpc = (fn, body) => fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: H, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const get = (path) => fetch(`${URL_}/rest/v1/${path}`, { headers: H }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
let fail = 0; const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!cond) fail++; };
(async () => {
  const stores = await get("stores?select=id,name"); ok("stores readable", stores.status === 200 && stores.body.length > 0);
  const menu = await get("menu_items?select=id,price&limit=500"); ok("menu readable", menu.status === 200 && menu.body.length > 0);
  for (const t of ["orders", "customers", "staff", "audit_log", "order_items"]) { const r = await get(`${t}?select=*&limit=1`); ok(`anon cannot read ${t}`, r.status >= 400 || (Array.isArray(r.body) && r.body.length === 0), `(${r.status})`); }
  const ref = "e2e-" + Date.now(), base = { client_ref: ref, store: stores.body[0].id, service: "pickup", customer_name: "Prueba E2E", customer_phone: "70000000", items: [{ id: "cheese-bacon-simple", qty: 1, price: 1 }] };
  const a = await rpc("place_order", { payload: base });
  if (a.status === 200) {
    const price = menu.body.find((m) => m.id === "cheese-bacon-simple").price;
    ok("order placed", a.body.ok && /^BG-/.test(a.body.code)); ok("server prices the order (client price ignored)", +a.body.total === +price, `total ${a.body.total}`);
    const b = await rpc("place_order", { payload: base }); ok("idempotent retry", b.body.duplicate === true && b.body.code === a.body.code);
    const t = await rpc("track_order", { token: a.body.tracking_token }); ok("tracking works", t.status === 200 && t.body && t.body.code === a.body.code);
    ok("tracking hides phone/address", !JSON.stringify(t.body).includes("70000000"));
  } else ok("order placed (store may be closed/paused right now)", /store_closed|store_paused/.test(JSON.stringify(a.body)), JSON.stringify(a.body));
  const c = await rpc("place_order", { payload: { ...base, client_ref: ref + "c", items: [{ id: "combo-coca-cola", qty: 1 }] } }); ok("combo alone refused", JSON.stringify(c.body).includes("combo_needs_biguer") || JSON.stringify(c.body).includes("store_"));
  const d = await rpc("place_order", { payload: { ...base, client_ref: ref + "d", channel: "phone" } }); ok("anon cannot use staff channels", JSON.stringify(d.body).includes("channel_not_allowed"));
  const e = await rpc("place_order", { payload: { ...base, client_ref: ref + "e", customer_phone: "123" } }); ok("bad phone refused", JSON.stringify(e.body).includes("invalid_phone") || JSON.stringify(e.body).includes("store_"));
  const s = await rpc("set_order_status", { p_order: "00000000-0000-0000-0000-000000000000", p_status: "ready" }); ok("anon cannot change status", s.status >= 400);
  const w = await rpc("admin_create_staff", { p_email: "x@x.co", p_password: "12345678", p_full_name: "x", p_role: "owner" }); ok("anon cannot create staff", w.status >= 400);
  console.log(fail ? `\n${fail} check(s) failed` : "\nAll checks passed"); process.exit(fail ? 1 : 0);
})();
