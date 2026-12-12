/* Today: KPIs, live status counts, store states, latest orders. */
import { sb, state, $, esc, money, hm, STATUS, today, storeName, isAdmin, errText } from "../lib.js";
import { openOrder } from "./orders.js";
export default async function (el) {
  async function load() {
    const store = isAdmin() ? null : state.me.store_id;
    let q = sb.from("orders").select("id, code, status, total, customer_name, created_at, store_id, service").eq("business_day", today()).order("created_at", { ascending: false });
    if (store) q = q.eq("store_id", store);
    const [{ data: o, error }, { data: st }] = await Promise.all([q, sb.from("stores").select("*").order("sort")]);
    if (error) { el.innerHTML = `<p class="err">${esc(errText(error))}</p>`; return; }
    const ok = o.filter((x) => x.status !== "cancelled"), rev = ok.reduce((s, x) => s + +x.total, 0);
    const now = new Date().toLocaleTimeString("en-GB", { timeZone: "America/La_Paz", hour: "2-digit", minute: "2-digit" }), dow = new Date(new Date().toLocaleString("en-US", { timeZone: "America/La_Paz" })).getDay();
    el.innerHTML = `<div class="kpis"><div class="kpi"><span>Pedidos</span><b>${ok.length}</b></div><div class="kpi"><span>Ventas</span><b>${money(rev)}</b></div><div class="kpi"><span>Ticket promedio</span><b>${money(ok.length ? rev / ok.length : 0)}</b></div><div class="kpi"><span>Cancelados</span><b>${o.length - ok.length}</b></div></div>
      <div class="chips">${Object.entries(STATUS).map(([k, v]) => `<span class="chip">${v} <b>${o.filter((x) => x.status === k).length}</b></span>`).join("")}</div>
      <h2 class="h2">Sucursales</h2><div class="cards">${(st || []).filter((s) => isAdmin() || s.id === state.me.store_id).map((s) => { const open = s.open_days.includes(dow) && now >= s.open_time.slice(0, 5) && now < s.close_time.slice(0, 5); const paused = s.is_paused && (!s.paused_until || new Date(s.paused_until) > new Date()); return `<div class="box"><b>${esc(s.name)}</b><p><span class="tag ${paused ? "warn" : open ? "ok" : ""}">${paused ? "Pausada" : open ? "Abierta" : "Cerrada"}</span> ${s.open_time.slice(0, 5)}–${s.close_time.slice(0, 5)}</p></div>`; }).join("")}</div>
      <h2 class="h2">Últimos pedidos</h2><table class="tbl click"><thead><tr><th>Hora</th><th>Código</th><th>Cliente</th><th>Sucursal</th><th>Estado</th><th class="r">Total</th></tr></thead><tbody>${o.slice(0, 12).map((x) => `<tr data-o="${x.id}"><td>${hm(x.created_at)}</td><td class="mono">${esc(x.code)}</td><td>${esc(x.customer_name)}</td><td>${esc(storeName(x.store_id))}</td><td>${STATUS[x.status]}</td><td class="r">${money(x.total)}</td></tr>`).join("") || '<tr><td colspan="6" class="muted">Todavía no hay pedidos hoy.</td></tr>'}</tbody></table>`;
  }
  el.addEventListener("click", (e) => { const r = e.target.closest("[data-o]"); if (r) openOrder(r.dataset.o, load); });
  await load();
  const ch = sb.channel("home").on("postgres_changes", { event: "*", schema: "public", table: "orders" }, load).on("postgres_changes", { event: "*", schema: "public", table: "stores" }, load).subscribe();
  return () => sb.removeChannel(ch);
}
