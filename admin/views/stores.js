/* Store settings: hours, days, pause (with auto-resume), prep time, service types. */
import { sb, state, $, esc, toast, errText, isAdmin, can } from "../lib.js";
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export default async function (el) {
  const mine = state.stores.filter((s) => isAdmin() || s.id === state.me.store_id);
  el.innerHTML = mine.map((s) => `<form class="box store" data-s="${s.id}"><h2 class="h2">${esc(s.name)}</h2>
    <div class="grid2"><label>Abre<input name="open_time" type="time" value="${s.open_time.slice(0, 5)}"></label><label>Cierra<input name="close_time" type="time" value="${s.close_time.slice(0, 5)}"></label></div>
    <div class="days">${DAYS.map((d, i) => `<label class="chk"><input type="checkbox" name="d${i}" ${s.open_days.includes(i) ? "checked" : ""}> ${d}</label>`).join("")}</div>
    <div class="grid2"><label>WhatsApp<input name="whatsapp" value="${esc(s.whatsapp)}" ${isAdmin() ? "" : "disabled"}></label><label>Minutos de preparación<input name="prep_minutes" type="number" min="1" max="180" value="${s.prep_minutes}"></label></div>
    <label>Dirección<input name="address" value="${esc(s.address || "")}" ${isAdmin() ? "" : "disabled"}></label>
    <div class="grid2"><label>Costo de delivery (vacío = se cotiza por WhatsApp)<input name="delivery_fee" type="number" min="0" step="0.5" value="${s.delivery_fee ?? ""}"></label><div><label class="chk"><input type="checkbox" name="accepts_delivery" ${s.accepts_delivery ? "checked" : ""}> Acepta delivery</label><label class="chk"><input type="checkbox" name="accepts_pickup" ${s.accepts_pickup ? "checked" : ""}> Acepta para recoger</label></div></div>
    <div class="pausebox ${s.is_paused ? "on" : ""}"><label class="chk"><input type="checkbox" name="is_paused" ${s.is_paused ? "checked" : ""}> <b>Pausar pedidos online</b></label>
      <div class="grid2"><label>Motivo<input name="pause_reason" value="${esc(s.pause_reason || "")}" placeholder="Ej: mucha demanda"></label><label>Reanudar automáticamente<select name="pause_for"><option value="">Hasta que la reactive</option><option value="15">En 15 min</option><option value="30">En 30 min</option><option value="60">En 1 hora</option></select></label></div>
      ${s.paused_until ? `<p class="muted small">Se reanuda a las ${new Date(s.paused_until).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit", timeZone: "America/La_Paz" })}</p>` : ""}</div>
    <button class="btn btn--primary btn--sm">Guardar</button></form>`).join("");
  el.addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target, s = state.stores.find((x) => x.id === f.dataset.s), v = (n) => f.elements[n];
    const patch = { open_time: v("open_time").value, close_time: v("close_time").value, open_days: DAYS.map((_, i) => (v("d" + i).checked ? i : null)).filter((x) => x !== null), prep_minutes: +v("prep_minutes").value || 20, delivery_fee: v("delivery_fee").value === "" ? null : +v("delivery_fee").value, accepts_delivery: v("accepts_delivery").checked, accepts_pickup: v("accepts_pickup").checked, is_paused: v("is_paused").checked, pause_reason: v("pause_reason").value || null };
    if (isAdmin()) Object.assign(patch, { whatsapp: v("whatsapp").value, address: v("address").value || null });
    patch.paused_until = patch.is_paused && v("pause_for").value ? new Date(Date.now() + v("pause_for").value * 60000).toISOString() : patch.is_paused ? s.paused_until : null;
    const { data, error } = await sb.from("stores").update(patch).eq("id", s.id).select().single();
    if (error) return toast(errText(error), true);
    Object.assign(s, data); toast(`${s.name} guardada`);
  });
}
