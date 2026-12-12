/* Manual order entry (phone, walk-in, WhatsApp, apps). Priced by the server. */
import { sb, state, $, $$, esc, money, PAY, CHANNEL, toast, errText, storeSelect, isAdmin } from "../lib.js";
export default async function (el) {
  const cart = {};
  const items = state.menu.filter((m) => m.active);
  el.innerHTML = `<div class="split"><div>
    <label>Teléfono del cliente<input id="n-phone" inputmode="tel" placeholder="7xxxxxxx"></label><p class="muted small" id="n-known"></p>
    <label>Nombre<input id="n-name"></label>
    <div class="grid2"><label>Canal<select id="n-ch">${Object.entries(CHANNEL).filter(([k]) => !["web", "bigia"].includes(k)).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
    <label>Servicio<select id="n-svc"><option value="pickup">Recoger</option><option value="delivery">Delivery</option><option value="dine_in">En el local</option></select></label></div>
    <div class="grid2"><label>Sucursal${storeSelect("n-store", { all: false, value: state.me.store_id })}</label><label>Hora (opcional)<input id="n-time" type="time"></label></div>
    <div id="n-deliv" hidden><label>Dirección<input id="n-addr"></label><label>Referencia<input id="n-ref"></label></div>
    <div class="grid2"><label>Pago<select id="n-pay"><option value="">—</option>${Object.entries(PAY).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label><label>Nota<input id="n-notes"></label></div>
  </div><div>
    <input id="n-q" placeholder="Buscar producto…"><div class="picker" id="n-pick"></div>
    <div class="box" id="n-cart"></div><button class="btn btn--primary btn--block" id="n-go">Crear pedido</button>
  </div></div>`;
  const pick = () => { const q = $("#n-q", el).value.toLowerCase(); $("#n-pick", el).innerHTML = items.filter((m) => !q || m.name.toLowerCase().includes(q)).slice(0, 40).map((m) => `<button type="button" data-add="${m.id}"><span>${esc(m.name)}</span><b>${money(m.price)}</b></button>`).join(""); };
  const draw = () => { const L = Object.entries(cart).map(([id, q]) => ({ ...items.find((m) => m.id === id), q })); $("#n-cart", el).innerHTML = L.length ? L.map((l) => `<div class="line"><span>${l.q}× ${esc(l.name)}</span><span>${money(l.price * l.q)} <button data-rm="${l.id}" class="mini">−</button></span></div>`).join("") + `<div class="line t"><span>Total aprox.</span><span>${money(L.reduce((s, l) => s + l.price * l.q, 0))}</span></div>` : '<p class="muted">Sin productos</p>'; };
  el.addEventListener("click", (e) => { const a = e.target.closest("[data-add]"); if (a) { cart[a.dataset.add] = (cart[a.dataset.add] || 0) + 1; draw(); } const r = e.target.closest("[data-rm]"); if (r) { if (--cart[r.dataset.rm] <= 0) delete cart[r.dataset.rm]; draw(); } });
  $("#n-q", el).addEventListener("input", pick);
  $("#n-svc", el).addEventListener("change", (e) => ($("#n-deliv", el).hidden = e.target.value !== "delivery"));
  $("#n-phone", el).addEventListener("change", async (e) => {
    const { data: p } = await sb.rpc("normalize_phone", { p: e.target.value }); if (!p) return;
    const { data: c } = await sb.from("customers").select("id, name, orders_count, customer_addresses(address, reference, last_used_at)").eq("phone", p).maybeSingle();
    if (!c) { $("#n-known", el).textContent = "Cliente nuevo"; return; }
    $("#n-name", el).value = c.name || ""; const a = (c.customer_addresses || []).sort((x, y) => (y.last_used_at > x.last_used_at ? 1 : -1))[0];
    if (a) { $("#n-addr", el).value = a.address; $("#n-ref", el).value = a.reference || ""; }
    $("#n-known", el).textContent = `Cliente conocido · ${c.orders_count} pedidos`;
  });
  $("#n-go", el).addEventListener("click", async () => {
    const payload = { client_ref: "staff-" + crypto.randomUUID(), channel: $("#n-ch", el).value, store: $("#n-store", el).value, service: $("#n-svc", el).value, customer_name: $("#n-name", el).value, customer_phone: $("#n-phone", el).value, address: $("#n-addr", el).value || null, reference: $("#n-ref", el).value || null, scheduled_for: $("#n-time", el).value || null, payment_method: $("#n-pay", el).value || null, notes: $("#n-notes", el).value || null, items: Object.entries(cart).map(([id, qty]) => ({ id, qty })) };
    const { data, error } = await sb.rpc("place_order", { payload });
    if (error) return toast(errText(error), true);
    toast(`Pedido ${data.code} creado · ${money(data.total)}`); location.hash = "orders";
  });
  pick(); draw();
}
