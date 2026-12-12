/* Live kanban board per store + order detail drawer. */
import { sb, state, $, $$, esc, money, hm, dt, mins, STATUS, SERVICE, CHANNEL, PAY, nextFor, toast, errText, drawer, closeOverlay, beep, storeName, can, isAdmin, storeSelect, today, siteUrl } from "../lib.js";

const COLS = [["new", "Nuevos"], ["confirmed", "Confirmados"], ["preparing", "Preparando"], ["cooking", "En la plancha"], ["ready", "Listos"], ["out_for_delivery", "En camino"]];

export default async function (el) {
  let store = state.storeFilter || (isAdmin() ? "" : state.me.store_id);
  let orders = [], seen = new Set(), first = true, unseen = 0;
  el.innerHTML = `<div class="tools">${storeSelect("o-store", { value: store })}<label class="chk"><input type="checkbox" id="o-done"> Ver entregados/cancelados de hoy</label><span class="muted" id="o-live">● en vivo</span></div><div class="kanban" id="kb"></div>`;
  $("#o-store", el).addEventListener("change", (e) => { store = state.storeFilter = e.target.value; load(); });
  $("#o-done", el).addEventListener("change", render);
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});

  async function load() {
    let q = sb.from("orders").select("*, order_items(name, qty, line_total, item_id)").eq("business_day", today()).order("created_at", { ascending: true });
    if (store) q = q.eq("store_id", store);
    const { data, error } = await q;
    if (error) { el.querySelector("#kb").innerHTML = `<p class="err">${esc(errText(error))}</p>`; return; }
    const fresh = (data || []).filter((o) => o.status === "new" && !seen.has(o.id));
    if (!first && fresh.length) { beep(); unseen += fresh.length; notify(fresh[0]); }
    (data || []).forEach((o) => seen.add(o.id));
    first = false; orders = data || []; render();
  }
  function notify(o) { if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("Nuevo pedido " + o.code, { body: `${o.customer_name} · ${money(o.total)} · ${storeName(o.store_id)}` }); }
  function render() {
    const nNew = orders.filter((o) => o.status === "new").length;
    document.title = (nNew ? `(${nNew}) ` : "") + "Pedidos · BIGUER";
    const b = document.querySelector('[data-badge="orders"]'); if (b) b.textContent = nNew || "";
    const showDone = $("#o-done", el) && $("#o-done", el).checked;
    const cols = showDone ? [...COLS, ["delivered", "Entregados"], ["cancelled", "Cancelados"]] : COLS;
    const visible = state.me.role === "rider" ? orders.filter((o) => o.service === "delivery" && ["ready", "out_for_delivery"].includes(o.status)) : orders;
    $("#kb", el).innerHTML = cols.map(([st, label]) => { const list = visible.filter((o) => o.status === st); return `<section class="col"><h2>${label} <span>${list.length}</span></h2>${list.map(card).join("") || '<p class="muted small">—</p>'}</section>`; }).join("");
  }
  function card(o) {
    const age = mins(o.created_at), cls = age < 10 ? "g" : age < 20 ? "a" : "r";
    const [nx, nl] = nextFor(o);
    const allowed = nx && (state.me.role !== "kitchen" || ["confirmed", "preparing", "cooking", "ready"].includes(nx)) && (state.me.role !== "rider" || ["out_for_delivery", "delivered"].includes(nx));
    return `<article class="ocard ${o.status === "new" ? "hot" : ""}" data-o="${o.id}">
      <div class="ocard__h"><b>#${o.order_no ?? "—"}</b> <span class="mono">${esc(o.code)}</span><span class="age ${cls}">${age}′</span></div>
      <div class="tags"><span class="tag">${SERVICE[o.service]}</span><span class="tag t2">${CHANNEL[o.channel]}</span>${o.scheduled_for ? `<span class="tag t3">⏰ ${hm(o.scheduled_for)}</span>` : ""}${o.possible_duplicate ? '<span class="tag warn">⚠ posible duplicado</span>' : ""}${!store ? `<span class="tag">${esc(storeName(o.store_id))}</span>` : ""}</div>
      <p class="who">${esc(o.customer_name)}</p>
      <ul>${(o.order_items || []).map((i) => `<li>${i.qty}× ${esc(i.name)}</li>`).join("")}</ul>
      ${o.notes ? `<p class="note">📝 ${esc(o.notes)}</p>` : ""}
      <div class="ocard__f"><b>${money(o.total)}</b>${allowed ? `<button class="btn btn--primary btn--sm" data-next="${o.id}" data-st="${nx}">${nl}</button>` : ""}</div></article>`;
  }
  el.addEventListener("click", async (e) => {
    const n = e.target.closest("[data-next]");
    if (n) { e.stopPropagation(); n.disabled = true; const { error } = await sb.rpc("set_order_status", { p_order: n.dataset.next, p_status: n.dataset.st }); if (error) toast(errText(error), true); await load(); return; }
    const c = e.target.closest("[data-o]"); if (c) openOrder(c.dataset.o, load);
  });

  await load();
  const ch = sb.channel("orders-board").on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => load()).subscribe((s) => { const l = $("#o-live", el); if (l) l.textContent = s === "SUBSCRIBED" ? "● en vivo" : "○ reconectando…"; });
  const poll = setInterval(load, 60000);
  const tick = setInterval(render, 30000);
  const vis = () => { if (!document.hidden) load(); };
  document.addEventListener("visibilitychange", vis); addEventListener("online", load);
  return () => { sb.removeChannel(ch); clearInterval(poll); clearInterval(tick); document.removeEventListener("visibilitychange", vis); removeEventListener("online", load); document.title = "Pedidos · BIGUER"; };
}

export async function openOrder(id, onChange = () => {}) {
  const [{ data: o, error }, { data: ev }] = await Promise.all([
    sb.from("orders").select("*, order_items(*)").eq("id", id).single(),
    sb.from("order_events").select("*").eq("order_id", id).order("created_at"),
  ]);
  if (error) return toast(errText(error), true);
  const riders = can("owner", "admin", "manager", "cashier") ? (await sb.from("staff").select("user_id, full_name").eq("role", "rider").eq("active", true)).data || [] : [];
  const st = state.stores.find((s) => s.id === o.store_id) || {};
  const mgr = can("owner", "admin", "manager");
  const track = `${siteUrl}/seguimiento/?t=${o.tracking_token}`;
  const d = drawer(`<h2>${esc(o.code)} <small>#${o.order_no ?? ""}</small></h2>
    <p><span class="tag">${STATUS[o.status]}</span> <span class="tag">${SERVICE[o.service]}</span> <span class="tag t2">${CHANNEL[o.channel]}</span> · ${esc(st.name || o.store_id)}</p>
    <h3>Cliente</h3><p><b>${esc(o.customer_name)}</b><br>${o.customer_phone ? `<a href="https://wa.me/${o.customer_phone.replace("+", "")}" target="_blank" rel="noopener">${esc(o.customer_phone)} · WhatsApp</a>` : "—"}</p>
    ${o.service === "delivery" ? `<h3>Entrega</h3><p>${esc(o.address || "—")}${o.reference ? "<br><small>" + esc(o.reference) + "</small>" : ""}${o.lat ? `<br><a href="https://maps.google.com/?q=${o.lat},${o.lng}" target="_blank" rel="noopener">Ver en el mapa ↗</a>` : ""}</p>` : ""}
    <h3>Pedido</h3><table class="tbl">${o.order_items.map((i) => `<tr><td>${i.qty}× ${esc(i.name)}</td><td class="r">${money(i.line_total)}</td></tr>`).join("")}
      <tr><td>Subtotal</td><td class="r">${money(o.subtotal)}</td></tr><tr><td>Delivery</td><td class="r">${money(o.delivery_fee)}</td></tr><tr><td>Descuento</td><td class="r">−${money(o.discount)}</td></tr><tr class="t"><td>Total</td><td class="r">${money(o.total)}</td></tr></table>
    ${o.notes ? `<p class="note">📝 ${esc(o.notes)}</p>` : ""}
    <h3>Pago</h3><div class="grid2"><label>Método<select id="d-pm"><option value="">—</option>${Object.entries(PAY).map(([k, v]) => `<option value="${k}" ${o.payment_method === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label>Estado<select id="d-ps">${["pending", "paid", "refunded"].map((k) => `<option value="${k}" ${o.payment_status === k ? "selected" : ""}>${{ pending: "Pendiente", paid: "Pagado", refunded: "Reembolsado" }[k]}</option>`).join("")}</select></label></div>
    ${riders.length && o.service === "delivery" ? `<label>Repartidor<select id="d-rider"><option value="">—</option>${riders.map((r) => `<option value="${r.user_id}" ${o.rider_id === r.user_id ? "selected" : ""}>${esc(r.full_name)}</option>`).join("")}</select></label>` : ""}
    <label>Nota interna<textarea id="d-notes" rows="2">${esc(o.notes || "")}</textarea></label>
    <button class="btn btn--dark btn--sm" id="d-save">Guardar</button>
    <h3>Historial</h3><ol class="tl">${(ev || []).map((e) => `<li><b>${STATUS[e.status]}</b> · ${dt(e.created_at)}${e.note ? " · " + esc(e.note) : ""}</li>`).join("")}</ol>
    <div class="acts"><button class="btn btn--sm" id="d-copy">Copiar link de seguimiento</button>
      ${mgr ? `<label>Volver a<select id="d-recall"><option value="">—</option>${Object.entries(STATUS).filter(([k]) => k !== "cancelled" && k !== o.status).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>` : ""}
      ${o.status !== "cancelled" && !["kitchen", "rider"].includes(state.me.role) ? `<details class="cancelbox"><summary class="btn btn--danger btn--sm">Cancelar pedido</summary><label>Motivo<select id="d-cr">${state.reasons.map((r) => `<option value="${r.code}">${esc(r.label)}</option>`).join("")}</select></label><label>Nota<input id="d-cn"></label><button class="btn btn--danger btn--sm" id="d-cancel">Confirmar cancelación</button></details>` : ""}</div>`);
  const upd = async (patch) => { const { error } = await sb.from("orders").update(patch).eq("id", id); if (error) toast(errText(error), true); else { toast("Guardado"); onChange(); } };
  $("#d-save", d).addEventListener("click", () => upd({ payment_method: $("#d-pm", d).value || null, payment_status: $("#d-ps", d).value, notes: $("#d-notes", d).value || null, ...($("#d-rider", d) ? { rider_id: $("#d-rider", d).value || null } : {}) }));
  $("#d-copy", d).addEventListener("click", () => navigator.clipboard.writeText(track).then(() => toast("Link copiado")));
  const rc = $("#d-recall", d); if (rc) rc.addEventListener("change", async () => { if (!rc.value) return; const { error } = await sb.rpc("set_order_status", { p_order: id, p_status: rc.value, p_note: "Recall" }); if (error) toast(errText(error), true); else { closeOverlay(); onChange(); } });
  const cx = $("#d-cancel", d); if (cx) cx.addEventListener("click", async () => { const { error } = await sb.rpc("set_order_status", { p_order: id, p_status: "cancelled", p_cancel_reason: $("#d-cr", d).value, p_note: $("#d-cn", d).value || null }); if (error) toast(errText(error), true); else { toast("Pedido cancelado"); closeOverlay(); onChange(); } });
}
