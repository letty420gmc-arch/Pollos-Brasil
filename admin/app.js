/* Backoffice: auth, role-based navigation, hash router with lazy views. */
import { sb, configured, state, $, esc, ROLE, toast, errText, unlockAudio, closeOverlay } from "./lib.js";

const ROUTES = [
  { id: "home", label: "Hoy", icon: "📊", roles: ["owner", "admin", "manager"] },
  { id: "orders", label: "Pedidos", icon: "🍔", roles: ["owner", "admin", "manager", "cashier", "kitchen", "rider"] },
  { id: "neworder", label: "Nuevo pedido", icon: "➕", roles: ["owner", "admin", "manager", "cashier"] },
  { id: "customers", label: "Clientes", icon: "👥", roles: ["owner", "admin", "manager", "cashier"] },
  { id: "stores", label: "Sucursales", icon: "🏪", roles: ["owner", "admin", "manager"] },
  { id: "availability", label: "Agotados", icon: "🚫", roles: ["owner", "admin", "manager", "cashier", "kitchen"] },
  { id: "menu", label: "Menú", icon: "📋", roles: ["owner", "admin"] },
  { id: "reports", label: "Reportes", icon: "📈", roles: ["owner", "admin", "manager", "cashier"] },
  { id: "team", label: "Equipo", icon: "🧑‍🍳", roles: ["owner", "admin"] },
  { id: "audit", label: "Auditoría", icon: "🔎", roles: ["owner", "admin"] },
  { id: "account", label: "Mi cuenta", icon: "🙂", roles: ["owner", "admin", "manager", "cashier", "kitchen", "rider"] },
];
let cleanup = null;

function showLogin(msg) { $("#app").hidden = true; $("#login").hidden = false; $("#l-err").textContent = msg || ""; }
async function boot() {
  if (!configured) { document.body.innerHTML = '<div class="login"><div class="login__card"><img src="/assets/img/logo.png" alt="" width="64" height="64"><h1>Backoffice sin conectar</h1><p>Falta conectar Supabase: completá <code>supabaseUrl</code> y la clave publicable en <code>js/config.js</code> y aplicá las migraciones de <code>supabase/migrations</code>. Ver README.</p><a class="btn btn--primary btn--block" href="/">Volver al sitio</a></div></div>'; return; }
  const { data } = await sb.auth.getSession();
  if (!data.session) return showLogin();
  const { data: me, error } = await sb.from("staff").select("*").eq("user_id", data.session.user.id).maybeSingle();
  if (error || !me || !me.active) { await sb.auth.signOut(); return showLogin("Tu usuario no tiene acceso al backoffice."); }
  state.me = me;
  const [st, mn, cr] = await Promise.all([sb.from("stores").select("*").order("sort"), sb.from("menu_items").select("*").order("sort"), sb.from("cancel_reasons").select("*").order("sort")]);
  state.stores = st.data || []; state.menu = mn.data || []; state.reasons = cr.data || [];
  $("#login").hidden = true; $("#app").hidden = false;
  $("#who").textContent = `${me.full_name} · ${ROLE[me.role]}${me.store_id ? " · " + (state.stores.find((s) => s.id === me.store_id) || {}).name : ""}`;
  const routes = ROUTES.filter((r) => r.roles.includes(me.role));
  $("#side").innerHTML = `<a class="side__brand" href="#orders"><img src="/assets/img/logo.png" alt="" width="36" height="36"><span>BIGUER</span></a>` + routes.map((r) => `<a href="#${r.id}" data-r="${r.id}"><span>${r.icon}</span><b>${r.label}</b><i class="nbadge" data-badge="${r.id}"></i></a>`).join("");
  addEventListener("hashchange", route);
  document.addEventListener("pointerdown", unlockAudio, { once: false });
  route();
}
async function route() {
  const id = (location.hash.slice(1) || "").split("/")[0];
  const routes = ROUTES.filter((r) => r.roles.includes(state.me.role));
  const r = routes.find((x) => x.id === id) || routes.find((x) => x.id === (state.me.role === "owner" || state.me.role === "admin" || state.me.role === "manager" ? "home" : "orders"));
  if (r.id !== id) { history.replaceState(null, "", "#" + r.id); }
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  closeOverlay();
  document.querySelectorAll("#side a[data-r]").forEach((a) => a.classList.toggle("on", a.dataset.r === r.id));
  $("#title").textContent = r.label;
  const old = $("#view"), el = document.createElement("div"); el.id = "view"; old.replaceWith(el);
  try { const mod = await import(`./views/${r.id}.js`); cleanup = (await mod.default(el)) || null; }
  catch (e) { console.error(e); el.innerHTML = `<p class="err">${esc(errText(e))}</p>`; }
}
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault(); $("#l-err").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: $("#l-email").value.trim(), password: $("#l-pass").value });
  if (error) { $("#l-err").textContent = "Email o contraseña incorrectos."; return; }
  boot();
});
$("#logout").addEventListener("click", async () => { await sb.auth.signOut(); location.hash = ""; location.reload(); });
boot().catch((e) => toast(errText(e), true));
