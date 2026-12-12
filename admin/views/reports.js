/* Sales, speed and cancellations for a date range. */
import { sb, state, $, esc, money, toast, errText, storeSelect, isAdmin, today, CHANNEL, SERVICE, csv, storeName } from "../lib.js";
const bars = (rows, label, val, fmt = (x) => x) => { const max = Math.max(1, ...rows.map((r) => +r[val])); return `<div class="bars">${rows.map((r) => `<div class="brow"><span>${esc(label(r))}</span><i style="--w:${(100 * r[val]) / max}%"></i><b>${fmt(r[val])}</b></div>`).join("") || '<p class="muted">Sin datos</p>'}</div>`; };
export default async function (el) {
  const t = today(), d7 = new Date(Date.now() - 6 * 86400000).toLocaleDateString("en-CA", { timeZone: "America/La_Paz" });
  el.innerHTML = `<div class="tools"><label>Desde<input type="date" id="r-from" value="${d7}"></label><label>Hasta<input type="date" id="r-to" value="${t}"></label>${isAdmin() ? storeSelect("r-store") : ""}<button class="btn btn--sm btn--primary" id="r-go">Ver</button><button class="btn btn--sm" id="r-csv">Exportar pedidos</button></div><div id="r-out"></div>`;
  async function go() {
    const p = { p_from: $("#r-from", el).value, p_to: $("#r-to", el).value, p_store: ($("#r-store", el) || {}).value || null };
    const { data: r, error } = await sb.rpc("report_summary", p); if (error) return toast(errText(error), true);
    const m = (x) => (x == null ? "—" : x + " min");
    $("#r-out", el).innerHTML = `<div class="kpis"><div class="kpi"><span>Pedidos</span><b>${r.orders}</b></div><div class="kpi"><span>Ventas</span><b>${money(r.revenue)}</b></div><div class="kpi"><span>Ticket promedio</span><b>${money(r.avg_ticket)}</b></div><div class="kpi"><span>Clientes</span><b>${r.customers}</b><small>${r.new_customers} nuevos</small></div><div class="kpi"><span>Cancelados</span><b>${r.cancelled}</b><small>${r.cancelled_pct}%</small></div></div>
      <div class="kpis"><div class="kpi"><span>Preparación</span><b>${m(r.avg_prep_min)}</b></div><div class="kpi"><span>Hasta despacho</span><b>${m(r.avg_out_min)}</b></div><div class="kpi"><span>Hasta entrega</span><b>${m(r.avg_delivery_min)}</b></div><div class="kpi"><span>Tarde (&gt;45 min)</span><b>${r.late_pct}%</b></div></div>
      <div class="grid2"><div class="box"><h3>Ventas por día</h3>${bars(r.by_day, (x) => x.day.slice(5), "revenue", money)}</div><div class="box"><h3>Pedidos por hora</h3>${bars(r.by_hour, (x) => x.hour + ":00", "orders")}</div>
      <div class="box"><h3>Lo más pedido</h3>${bars(r.top_items, (x) => x.name, "qty")}</div><div class="box"><h3>Por canal</h3>${bars(r.by_channel, (x) => CHANNEL[x.channel] || x.channel, "orders")}<h3>Por servicio</h3>${bars(r.by_service, (x) => SERVICE[x.service] || x.service, "orders")}${isAdmin() ? `<h3>Por sucursal</h3>${bars(r.by_store, (x) => storeName(x.store), "revenue", money)}` : ""}</div>
      <div class="box"><h3>Motivos de cancelación</h3>${bars(r.cancel_reasons, (x) => x.reason || "Sin motivo", "n")}</div></div>`;
  }
  $("#r-go", el).addEventListener("click", go);
  $("#r-csv", el).addEventListener("click", async () => {
    let q = sb.from("orders").select("code, business_day, created_at, store_id, channel, service, status, customer_name, customer_phone, subtotal, delivery_fee, discount, total, payment_method, cancel_reason").gte("business_day", $("#r-from", el).value).lte("business_day", $("#r-to", el).value).order("created_at").limit(10000);
    const st = ($("#r-store", el) || {}).value; if (st) q = q.eq("store_id", st);
    const { data, error } = await q; if (error) return toast(errText(error), true); csv(`pedidos-${$("#r-from", el).value}-${$("#r-to", el).value}.csv`, data);
  });
  go();
}
