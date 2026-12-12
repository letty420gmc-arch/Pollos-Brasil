/* Sold-out switches per store. Effective immediately for web and BigIA orders. */
import { sb, state, $, esc, toast, errText, storeSelect, isAdmin } from "../lib.js";
export default async function (el) {
  el.innerHTML = `<div class="tools">${storeSelect("a-store", { all: false, value: state.me.store_id || (state.stores[0] || {}).id })}<input id="a-q" placeholder="Buscar"><button class="btn btn--sm" id="a-reset">Reactivar todo</button></div><p class="muted small">Lo que apagues acá no se puede pedir por la web ni por BigIA en esa sucursal.</p><div id="a-list" class="avail"></div>`;
  let off = new Set();
  const store = () => $("#a-store", el).value;
  async function load() { const { data } = await sb.from("store_item_availability").select("item_id, available").eq("store_id", store()); off = new Set((data || []).filter((r) => !r.available).map((r) => r.item_id)); draw(); }
  function draw() { const q = $("#a-q", el).value.toLowerCase(); const groups = {}; state.menu.filter((m) => m.active && (!q || m.name.toLowerCase().includes(q))).forEach((m) => (groups[m.category] = groups[m.category] || []).push(m));
    $("#a-list", el).innerHTML = Object.entries(groups).map(([g, L]) => `<h3>${esc(g)}</h3>${L.map((m) => `<label class="sw ${off.has(m.id) ? "off" : ""}"><input type="checkbox" data-i="${m.id}" ${off.has(m.id) ? "" : "checked"}><span></span>${esc(m.name)}${off.has(m.id) ? ' <em class="tag warn">Agotado</em>' : ""}</label>`).join("")}`).join(""); }
  el.addEventListener("change", async (e) => {
    if (e.target.id === "a-store") return load();
    const i = e.target.dataset.i; if (!i) return;
    const { error } = await sb.from("store_item_availability").upsert({ store_id: store(), item_id: i, available: e.target.checked, updated_by: state.me.user_id });
    if (error) { toast(errText(error), true); e.target.checked = !e.target.checked; return; }
    e.target.checked ? off.delete(i) : off.add(i); draw(); toast(e.target.checked ? "Disponible otra vez" : "Marcado como agotado");
  });
  $("#a-q", el).addEventListener("input", draw);
  $("#a-reset", el).addEventListener("click", async () => { const { error } = await sb.from("store_item_availability").update({ available: true, updated_by: state.me.user_id }).eq("store_id", store()).eq("available", false); if (error) return toast(errText(error), true); toast("Todo disponible"); load(); });
  await load();
}
