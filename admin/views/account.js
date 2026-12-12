/* Own password and sign-out. */
import { sb, state, $, esc, toast, errText, ROLE, storeName } from "../lib.js";
export default async function (el) {
  const me = state.me;
  el.innerHTML = `<div class="box narrow"><h2 class="h2">${esc(me.full_name)}</h2><p>${ROLE[me.role]}${me.store_id ? " · " + esc(storeName(me.store_id)) : ""}<br><span class="muted">${esc(me.email || "")}</span></p>
    <form id="ac-f"><label>Nueva contraseña (mín. 8)<input id="ac-p" type="password" minlength="8" required autocomplete="new-password"></label><label>Repetila<input id="ac-p2" type="password" minlength="8" required autocomplete="new-password"></label><button class="btn btn--primary btn--sm">Cambiar contraseña</button></form>
    <hr><button class="btn btn--dark btn--sm" id="ac-out">Cerrar sesión</button></div>`;
  $("#ac-f", el).addEventListener("submit", async (e) => { e.preventDefault(); if ($("#ac-p", el).value !== $("#ac-p2", el).value) return toast("Las contraseñas no coinciden", true); const { error } = await sb.auth.updateUser({ password: $("#ac-p", el).value }); if (error) return toast(errText(error), true); e.target.reset(); toast("Contraseña cambiada"); });
  $("#ac-out", el).addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });
}
