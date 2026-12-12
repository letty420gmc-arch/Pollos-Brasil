/* Calls the public Supabase RPCs with the publishable key. 6 s timeout; never throws. */
"use strict";
const CFG = require("../js/config.js");
const URL_ = (process.env.SUPABASE_URL || CFG.supabaseUrl || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || CFG.supabaseKey || "";
const BUSINESS = /^(store_paused|delivery_unavailable|pickup_unavailable|sold_out:.+|invalid_phone|missing_address|rate_limited|customer_blocked|combo_needs_biguer|store_closed|unknown_item:.+|missing_name|empty_order)$/;

async function rpc(fn, body) {
  if (!URL_ || !KEY) return { offline: true };
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json", apikey: KEY, Authorization: "Bearer " + KEY }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (r.ok) return j;
    const code = j && (j.message || j.hint || j.error);
    if (code && BUSINESS.test(code)) return { error: code };
    console.log(JSON.stringify({ evt: "bigia_backend_http", fn, status: r.status, code }));
    return { offline: true };
  } catch (e) { console.log(JSON.stringify({ evt: "bigia_backend_down", fn, msg: e.message })); return { offline: true }; }
  finally { clearTimeout(t); }
}
module.exports = {
  placeOrder: (payload) => rpc("place_order", { payload }),
  trackOrder: (token) => rpc("track_order", { token }),
};
