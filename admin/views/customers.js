/* CRM with segments, filters, CSV export and editable profile. */
import { sb, state, $, esc, money, dt, toast, errText, drawer, csv, storeName } from "../lib.js";
const DAY = 86400000;
function segment(c, vipMin) {
  const n = c.orders_count, last = c.last_order_at ? (Date.now() - new Date(c.last_order_at)) / DAY : null;
  if (!n) return "Sin pedidos";
  if (+c.total_spent >= vipMin) return "VIP";
  if (last > 60) return "Perdido";
  if (n >= 3 && last < 30) return "Frecuente";
  if (n >= 2 && last >= 30) return "En riesgo";
  if (n === 1) return "Nuevo";
  return "Ocasional";
}
export default async function (el) {
  const { data, error } = await sb.from("customers").select("*").order("last_order_at", { ascending: false, nullsFirst: false }).limit(2000);
  if (error) { el.innerHTML = `<p class="err">${esc(errText(error))}</p>`; return; }
  const sorted = [...data].sort((a, b) => b.total_spent - a.total_spent), vipMin = Math.max(500, +(sorted[Math.floor(data.length * 0.1)] || {}).total_spent || 0);
  data.forEach((c) => (c.seg = segment(c, vipMin)));
  const segs = ["Todos", "VIP", "Frecuente", "En riesgo", "Nuevo", "Ocasional", "Perdido", "Sin pedidos"];
  el.innerHTML = `<div class="tools"><input id="c-q" placeholder="Buscar nombre o teléfono"><select id="c-seg">${segs.map((s) => `<option>${s}</option>`).join("")}</select><select id="c-store"><option value="">Todas las sucursales</option>${state.stores.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select><label class="chk"><input type="checkbox" id="c-opt"> Solo con permiso de marketing</label><button class="btn btn--sm" id="c-csv">Exportar CSV</button></div><div id="c-list"></div>`;
  const rows = () => { const q = $("#c-q", el).value.toLowerCase(), sg = $("#c-seg", el).value, st = $("#c-store", el).value, op = $("#c-opt", el).checked; return data.filter((c) => (!q || (c.name || "").toLowerCase().includes(q) || c.phone.includes(q)) && (sg === "Todos" || c.seg === sg) && (!st || c.preferred_store === st) && (!op || c.marketing_opt_in)); };
  const draw = () => { const r = rows(); $("#c-list", el).innerHTML = `<p class="muted small">${r.length} clientes · VIP desde ${money(vipMin)}</p><table class="tbl click"><thead><tr><th>Cliente</th><th>Teléfono</th><th>Segmento</th><th>Pedidos</th><th class="r">Gastado</th><th>Último</th></tr></thead><tbody>${r.slice(0, 300).map((c) => `<tr data-c="${c.id}"><td>${esc(c.name || "—")}${c.blocked ? ' <span class="tag warn">bloqueado</span>' : ""}</td><td>${esc(c.phone)}</td><td><span class="tag">${c.seg}</span></td><td>${c.orders_count}</td><td class="r">${money(c.total_spent)}</td><td>${dt(c.last_order_at)}</td></tr>`).join("")}</tbody></table>`; };
  ["input", "change"].forEach((ev) => el.querySelector(".tools").addEventListener(ev, draw));
  $("#c-csv", el).addEventListener("click", () => csv("clientes-biguer.csv", rows().map((c) => ({ nombre: c.name, telefono: c.phone, segmento: c.seg, pedidos: c.orders_count, gastado: c.total_spent, ultimo: c.last_order_at, sucursal: storeName(c.preferred_store), marketing: c.marketing_opt_in }))));
  el.addEventListener("click", async (e) => { const r = e.target.closest("[data-c]"); if (r) profile(data.find((c) => c.id === r.dataset.c), draw); });
  draw();
}
async function profile(c, after) {
  const [{ data: orders }, { data: addrs }] = await Promise.all([sb.from("orders").select("code, total, status, created_at, order_items(name, qty)").eq("customer_id", c.id).order("created_at", { ascending: false }).limit(30), sb.from("customer_addresses").select("*").eq("customer_id", c.id)]);
  const fav = {}; (orders || []).forEach((o) => o.order_items.forEach((i) => (fav[i.name] = (fav[i.name] || 0) + i.qty)));
  const d = drawer(`<h2>${esc(c.name || c.phone)}</h2><p>${esc(c.phone)} · <span class="tag">${c.seg}</span></p>
    <div class="kpis sm"><div class="kpi"><span>Pedidos</span><b>${c.orders_count}</b></div><div class="kpi"><span>Gastado</span><b>${money(c.total_spent)}</b></div></div>
    <h3>Favoritos</h3><p>${Object.entries(fav).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, q]) => `${esc(n)} (${q})`).join(", ") || "—"}</p>
    <h3>Direcciones</h3><ul>${(addrs || []).map((a) => `<li>${esc(a.address)}${a.reference ? " · " + esc(a.reference) : ""}</li>`).join("") || "<li>—</li>"}</ul>
    <h3>Ficha</h3><label>Nombre<input id="p-name" value="${esc(c.name || "")}"></label><label>Cumpleaños<input id="p-bd" type="date" value="${c.birthday || ""}"></label>
    <label>Etiquetas (coma)<input id="p-tags" value="${esc((c.tags || []).join(", "))}"></label><label>Alergias<input id="p-all" value="${esc(c.allergies || "")}"></label>
    <label>Notas<textarea id="p-notes" rows="2">${esc(c.notes || "")}</textarea></label><label>NIT/CI<input id="p-nit" value="${esc(c.nit_ci || "")}"></label><label>Razón social<input id="p-rs" value="${esc(c.razon_social || "")}"></label>
    <label class="chk"><input type="checkbox" id="p-opt" ${c.marketing_opt_in ? "checked" : ""}> Acepta promociones</label><label class="chk"><input type="checkbox" id="p-blk" ${c.blocked ? "checked" : ""}> Bloqueado (no puede pedir por la web)</label>
    <button class="btn btn--primary btn--sm" id="p-save">Guardar</button>
    <h3>Historial</h3><table class="tbl">${(orders || []).map((o) => `<tr><td class="mono">${esc(o.code)}</td><td>${dt(o.created_at)}</td><td>${o.status}</td><td class="r">${money(o.total)}</td></tr>`).join("")}</table>`);
  $("#p-save", d).addEventListener("click", async () => {
    const patch = { name: $("#p-name", d).value || null, birthday: $("#p-bd", d).value || null, tags: $("#p-tags", d).value.split(",").map((s) => s.trim()).filter(Boolean), allergies: $("#p-all", d).value || null, notes: $("#p-notes", d).value || null, nit_ci: $("#p-nit", d).value || null, razon_social: $("#p-rs", d).value || null, marketing_opt_in: $("#p-opt", d).checked, blocked: $("#p-blk", d).checked };
    if (patch.marketing_opt_in && !c.marketing_opt_in) { patch.opt_in_at = new Date().toISOString(); patch.opt_in_source = "backoffice"; }
    const { error } = await sb.from("customers").update(patch).eq("id", c.id);
    if (error) toast(errText(error), true); else { Object.assign(c, patch); toast("Cliente guardado"); after(); }
  });
}
