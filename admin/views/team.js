/* Staff accounts. Accounts are created here (public sign-ups stay off). */
import { sb, state, $, esc, toast, errText, modal, closeOverlay, ROLE, storeName, can } from "../lib.js";
export default async function (el) {
  async function load() {
    const { data, error } = await sb.from("staff").select("*").order("created_at"); if (error) { el.innerHTML = `<p class="err">${esc(errText(error))}</p>`; return; }
    el.innerHTML = `<div class="tools"><button class="btn btn--primary btn--sm" id="t-new">Nueva cuenta</button></div><table class="tbl"><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Sucursal</th><th>Estado</th><th></th></tr></thead><tbody>${data.map((s) => `<tr><td>${esc(s.full_name)}</td><td>${esc(s.email || "")}</td><td>${ROLE[s.role]}</td><td>${s.store_id ? esc(storeName(s.store_id)) : "Todas"}</td><td>${s.active ? "Activo" : '<span class="tag warn">Inactivo</span>'}</td><td><button class="btn btn--sm" data-e="${s.user_id}">Editar</button></td></tr>`).join("")}</tbody></table>`;
    $("#t-new", el).onclick = () => form();
    el.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => form(data.find((s) => s.user_id === b.dataset.e))));
  }
  const roles = () => Object.entries(ROLE).filter(([k]) => k !== "owner" || can("owner"));
  function form(s) {
    const m = modal(`<h2>${s ? "Editar cuenta" : "Nueva cuenta"}</h2><form id="t-f"><label>Nombre<input name="n" required value="${esc(s ? s.full_name : "")}"></label>
      ${s ? "" : `<label>Correo<input name="e" type="email" required></label><label>Contraseña inicial (mín. 8)<input name="p" type="text" minlength="8" required></label><label>Teléfono<input name="ph"></label>`}
      <label>Rol<select name="r">${roles().map(([k, v]) => `<option value="${k}" ${s && s.role === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label>Sucursal<select name="st"><option value="">Todas (solo dueño/admin)</option>${state.stores.map((x) => `<option value="${x.id}" ${s && s.store_id === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      ${s ? `<label class="chk"><input type="checkbox" name="a" ${s.active ? "checked" : ""}> Activo</label><label>Nueva contraseña (opcional)<input name="np" type="text" minlength="8"></label>` : ""}
      <p class="err" id="t-err"></p><button class="btn btn--primary btn--block">Guardar</button></form>`);
    $("#t-f", m).addEventListener("submit", async (e) => {
      e.preventDefault(); const f = e.target.elements, err = (x) => ($("#t-err", m).textContent = errText(x));
      if (!["owner", "admin"].includes(f.r.value) && !f.st.value) return err("Elegí una sucursal para este rol.");
      if (!s) { const { error } = await sb.rpc("admin_create_staff", { p_email: f.e.value, p_password: f.p.value, p_full_name: f.n.value, p_role: f.r.value, p_store: f.st.value || null, p_phone: f.ph.value || null }); if (error) return err(error); }
      else {
        const { error } = await sb.rpc("admin_update_staff", { p_user: s.user_id, p_role: f.r.value, p_store: f.st.value || null, p_active: f.a.checked, p_full_name: f.n.value }); if (error) return err(error);
        if (f.np.value) { const { error: e2 } = await sb.rpc("admin_set_password", { p_user: s.user_id, p_password: f.np.value }); if (e2) return err(e2); }
      }
      closeOverlay(); toast("Cuenta guardada"); load();
    });
  }
  await load();
}
