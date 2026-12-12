/* Prices and visibility. The database price is the one charged; keep js/data.js in sync (README › Price sync). */
import { sb, state, $, esc, money, toast, errText, B } from "../lib.js";
export default async function (el) {
  const site = {}; Object.values(B && B.catalog ? B.catalog() : {}).forEach((i) => (site[i.id] = i.price));
  const draw = () => { const drift = state.menu.filter((m) => site[m.id] != null && +site[m.id] !== +m.price);
    el.innerHTML = `${drift.length ? `<p class="box warn">⚠️ ${drift.length} precio(s) distinto(s) entre la base de datos y la web (js/data.js): ${drift.map((m) => `${esc(m.name)} (web ${money(site[m.id])} · base ${money(m.price)})`).join(", ")}. Lo que se cobra es el precio de la base; actualizá js/data.js para que la web muestre lo mismo.</p>` : '<p class="muted small">Precios de la web y de la base coinciden.</p>'}
    <table class="tbl"><thead><tr><th>Producto</th><th>Categoría</th><th class="r">Precio Bs</th><th>Visible</th><th></th></tr></thead><tbody>${state.menu.map((m) => `<tr data-m="${m.id}"><td>${esc(m.name)}<br><span class="muted small mono">${m.id}</span></td><td>${esc(m.category)}</td><td class="r"><input class="num" type="number" min="0" step="0.5" value="${m.price}"></td><td><input type="checkbox" ${m.active ? "checked" : ""}></td><td><button class="btn btn--sm">Guardar</button></td></tr>`).join("")}</tbody></table>`; };
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return; const tr = b.closest("[data-m]"), m = state.menu.find((x) => x.id === tr.dataset.m);
    const patch = { price: +tr.querySelector(".num").value, active: tr.querySelector("[type=checkbox]").checked };
    if (!(patch.price >= 0)) return toast("Precio inválido", true);
    const { error } = await sb.from("menu_items").update(patch).eq("id", m.id);
    if (error) return toast(errText(error), true); Object.assign(m, patch); toast(`${m.name} guardado`); draw();
  });
  draw();
}
