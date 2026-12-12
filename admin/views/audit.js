/* Who changed what. */
import { sb, $, esc, dt, errText } from "../lib.js";
export default async function (el) {
  el.innerHTML = `<div class="tools"><select id="u-t"><option value="">Todas las tablas</option><option>orders</option><option>stores</option><option>menu_items</option><option>store_item_availability</option><option>customers</option><option>staff</option></select></div><div id="u-l"></div>`;
  const { data: staff } = await sb.from("staff").select("user_id, full_name"); const who = (id) => (staff || []).find((s) => s.user_id === id)?.full_name || (id ? "—" : "Sistema / web");
  async function load() {
    let q = sb.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200); const t = $("#u-t", el).value; if (t) q = q.eq("entity", t);
    const { data, error } = await q; if (error) { $("#u-l", el).innerHTML = `<p class="err">${esc(errText(error))}</p>`; return; }
    $("#u-l", el).innerHTML = `<table class="tbl"><thead><tr><th>Cuándo</th><th>Quién</th><th>Tabla</th><th>Acción</th><th>Cambios</th></tr></thead><tbody>${data.map((a) => `<tr><td>${dt(a.created_at)}</td><td>${esc(who(a.actor))}</td><td class="mono">${esc(a.entity)}</td><td>${esc(a.action)}</td><td class="small mono diff">${esc(JSON.stringify(a.data || {}).slice(0, 300))}</td></tr>`).join("")}</tbody></table>`;
  }
  $("#u-t", el).addEventListener("change", load); await load();
}
