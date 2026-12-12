/* Backoffice shared lib: Supabase client, state, formatters, labels, UI helpers. */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const CFG = window.BIGUER_CONFIG || {};
export const B = window.BIGUER;
export const configured = !!(CFG.supabaseUrl && CFG.supabaseKey);
export const sb = configured ? createClient(CFG.supabaseUrl, CFG.supabaseKey) : null;
export const siteUrl = (CFG.siteUrl || location.origin).replace(/\/$/, "");
export const state = { me: null, stores: [], menu: [], reasons: [], storeFilter: null };

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = (n) => "Bs " + (Math.round((+n || 0) * 100) / 100).toLocaleString("es-BO");
export const TZ = "America/La_Paz";
export const hm = (d) => (d ? new Date(d).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "—");
export const dt = (d) => (d ? new Date(d).toLocaleString("es-BO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "—");
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
export const mins = (d) => Math.floor((Date.now() - new Date(d)) / 60000);

export const STATUS = { new: "Nuevo", confirmed: "Confirmado", preparing: "Preparando", cooking: "En la plancha", ready: "Listo", out_for_delivery: "En camino", delivered: "Entregado", cancelled: "Cancelado" };
export const NEXT = { new: ["confirmed", "Confirmar"], confirmed: ["preparing", "Empezar"], preparing: ["cooking", "A la plancha"], cooking: ["ready", "¡Listo!"], ready: [null, null], out_for_delivery: ["delivered", "Entregar"] };
export const nextFor = (o) => (o.status === "ready" ? (o.service === "delivery" ? ["out_for_delivery", "Despachar"] : ["delivered", "Entregar"]) : NEXT[o.status] || [null, null]);
export const SERVICE = { delivery: "Delivery", pickup: "Recoger", dine_in: "En el local" };
export const CHANNEL = { web: "Web", bigia: "BigIA", whatsapp: "WhatsApp", phone: "Teléfono", walk_in: "Mostrador", other_app: "App" };
export const ROLE = { owner: "Dueño", admin: "Admin", manager: "Encargado", cashier: "Caja", kitchen: "Cocina", rider: "Repartidor" };
export const PAY = { cash: "Efectivo", qr: "QR", card: "Tarjeta", other: "Otro" };
const ERR = {
  not_allowed: "No tenés permiso para eso.", role_not_allowed: "Tu rol no puede hacer ese cambio.", not_your_store: "Ese pedido es de otra sucursal.",
  cancel_reason_required: "Elegí un motivo de cancelación.", cancel_note_required: "Escribí una nota para 'Otro'.", cancel_needs_manager: "Para cancelar después de empezar hace falta un encargado.",
  recall_needs_manager: "Volver atrás un estado lo hace un encargado.", closed_needs_manager: "Reabrir un pedido cerrado lo hace un encargado.", not_delivery: "Ese pedido no es delivery.",
  weak_password: "La contraseña necesita al menos 8 caracteres.", email_exists: "Ese email ya existe.", invalid_email: "Email inválido.", only_owner: "Solo el dueño puede hacer eso.", not_yourself: "No podés cambiar tu propio rol ni desactivarte.",
  store_paused: "La sucursal está pausada.", invalid_phone: "Teléfono inválido (8 dígitos).", missing_address: "Falta la dirección.", missing_name: "Falta el nombre.", empty_order: "Agregá productos.", combo_needs_biguer: "El combo va con una Biguer.",
};
export function errText(e) { const m = (e && (e.message || e.error_description || e)) + ""; if (m.startsWith("sold_out:")) return "Agotado: " + m.slice(9); return ERR[m] || (/JWT|session/i.test(m) ? "Tu sesión venció: volvé a entrar." : "Algo salió mal: " + m); }

let tt;
export function toast(msg, bad) { const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (bad ? " bad" : ""); clearTimeout(tt); tt = setTimeout(() => (t.className = "toast"), 2800); }
export function closeOverlay() { $("#overlay").innerHTML = ""; document.removeEventListener("keydown", escClose); }
function escClose(e) { if (e.key === "Escape") closeOverlay(); }
export function drawer(html) { $("#overlay").innerHTML = `<div class="scrim" data-x></div><aside class="drawer" role="dialog" aria-modal="true"><button class="x" data-x aria-label="Cerrar">✕</button>${html}</aside>`; $$("[data-x]", $("#overlay")).forEach((b) => b.addEventListener("click", closeOverlay)); document.addEventListener("keydown", escClose); return $(".drawer", $("#overlay")); }
export function modal(html) { $("#overlay").innerHTML = `<div class="scrim" data-x></div><div class="modal" role="dialog" aria-modal="true"><button class="x" data-x aria-label="Cerrar">✕</button>${html}</div>`; $$("[data-x]", $("#overlay")).forEach((b) => b.addEventListener("click", closeOverlay)); document.addEventListener("keydown", escClose); return $(".modal", $("#overlay")); }

let actx = null;
export function unlockAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } if (actx && actx.state === "suspended") actx.resume(); }
export function beep() { if (!actx) return; const o = actx.createOscillator(), g = actx.createGain(); o.type = "square"; o.frequency.value = 880; g.gain.value = 0.08; o.connect(g).connect(actx.destination); o.start(); o.frequency.setValueAtTime(660, actx.currentTime + 0.15); o.stop(actx.currentTime + 0.32); }
export function csv(name, rows) { if (!rows.length) return toast("No hay datos"); const cols = Object.keys(rows[0]); const body = [cols.join(","), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + body], { type: "text/csv" })); a.download = name; a.click(); }
export const storeName = (id) => (state.stores.find((s) => s.id === id) || {}).name || id;
export const can = (...roles) => state.me && roles.includes(state.me.role);
export const isAdmin = () => can("owner", "admin");
export function storeSelect(id, { all = true, value } = {}) { const opts = isAdmin() ? state.stores : state.stores.filter((s) => s.id === state.me.store_id); return `<select id="${id}">${all && isAdmin() ? '<option value="">Todas las sucursales</option>' : ""}${opts.map((s) => `<option value="${s.id}" ${s.id === value ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>`; }
export const loading = (el) => (el.innerHTML = '<p class="muted">Cargando…</p>');
