(function () {
  "use strict";
  const P = window.POLLO;
  const CAT = P.catalog();
  const CFG = P.config;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => CFG.currency + " " + (Math.round(n * 100) / 100).toLocaleString(CFG.locale);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

  /* ---------- time in Santa Cruz ---------- */
  function nowLocal() {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: CFG.timezone, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date());
    const g = (t) => parts.find((p) => p.type === t).value;
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday"));
    const h = +g("hour") % 24, m = +g("minute");
    return { day: wd, min: h * 60 + m, hhmm: String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") };
  }
  const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  function branchStatus(b, t = nowLocal()) {
    const o = toMin(b.open), c = toMin(b.close);
    if (t.min >= o && t.min < c) return c - t.min <= 30 ? { k: "soon", label: "Cierra pronto", open: true } : { k: "open", label: "Abierto", open: true };
    if (t.min < o) return { k: "closed", label: "Abre " + b.open, open: false, opensToday: true };
    return { k: "closed", label: "Cerrado", open: false };
  }
  function openSummary() {
    const t = nowLocal();
    const st = P.branches.map((b) => branchStatus(b, t));
    const n = st.filter((s) => s.open).length;
    let line;
    if (n) line = `<i class="dot"></i> <b>${n} de ${P.branches.length}</b> sucursales abiertas ahora`;
    else if (st.some((s) => s.opensToday)) line = `<i class="dot dot--off"></i> Abrimos hoy a las ${esc(P.branches[0].open)}`;
    else line = `<i class="dot dot--off"></i> Volvemos mañana desde las ${esc(P.branches[0].open)}`;
    return { n, t, line };
  }
  const todayPromo = () => P.weekly.find((w) => w.day === nowLocal().day);

  /* ---------- toast ---------- */
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("is-on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("is-on"), 2600); }

  /* ---------- cart (shared with assistant) ---------- */
  const CART_KEY = "pb_cart";
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || "{}") || {}; } catch (e) { cart = {}; }
  for (const id of Object.keys(cart)) if (!CAT[id] || !(cart[id] > 0)) delete cart[id];
  const cartCount = () => Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = () => Object.entries(cart).reduce((a, [id, q]) => a + CAT[id].price * q, 0);
  function promoDayOk(id) {
    const it = CAT[id];
    if (it && it.kind === "promo" && typeof it.day === "number" && it.day !== nowLocal().day) return DAYS[it.day];
    return null;
  }
  function addToCart(id, qty = 1, silent) {
    if (!CAT[id]) return;
    const bad = promoDayOk(id);
    if (bad) { toast(`${CAT[id].name}: solo los ${bad} 🗓️`); return; }
    cart[id] = Math.min(50, (cart[id] || 0) + qty);
    saveCart();
    if (!silent) { toast(`✓ ${CAT[id].name} agregado`); const b = $("#cartCount"); b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
  }
  function setQty(id, q) { if (q <= 0) delete cart[id]; else cart[id] = Math.min(50, q); saveCart(); }
  function setCart(obj) { cart = {}; for (const [id, q] of Object.entries(obj || {})) if (CAT[id] && q > 0) cart[id] = Math.min(50, q | 0); saveCart(); }
  function saveCart() { localStorage.setItem(CART_KEY, JSON.stringify(cart)); renderCartUI(); }
  function renderCartUI() {
    const n = cartCount(), tot = cartTotal();
    const b = $("#cartCount"); b.textContent = n; b.hidden = !n;
    $("#mbarCart").hidden = !n; $("#mbarCount").textContent = n + (n === 1 ? " ítem" : " ítems"); $("#mbarTotal").textContent = money(tot);
    $("#drawerTotal").textContent = money(tot);
    const body = $("#drawerBody");
    body.innerHTML = n ? Object.entries(cart).map(([id, q]) => `
      <div class="dline"><b>${esc(CAT[id].name)}</b><span class="amt">${money(CAT[id].price * q)}</span>
      <span class="qty"><button data-q="${esc(id)}" data-d="-1" aria-label="Quitar uno">−</button><span>${q}</span><button data-q="${esc(id)}" data-d="1" aria-label="Agregar uno">+</button></span></div>`).join("")
      : `<div class="dempty"><p style="font-size:3rem;margin:0">🍗</p><p>Tu pedido está vacío.<br>¡Agregá un cuarto a la brasa!</p><a class="btn btn--red btn--sm" href="#menu" data-close-drawer>Ver menú</a></div>`;
    renderFunnelCart(); updatePhone();
  }

  /* ---------- drawer ---------- */
  let lastFocus;
  function openDrawer() { lastFocus = document.activeElement; $("#drawer").hidden = false; $("#scrim").hidden = false; $("#drawerX").focus(); updateMbar(); }
  function closeDrawer() { $("#drawer").hidden = true; $("#scrim").hidden = true; if (lastFocus) lastFocus.focus(); updateMbar(); }

  /* ---------- ticker ---------- */
  function renderTicker() {
    const tp = todayPromo();
    const ico = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3c3 0 6 3 6 6 0 4-5 5-7 5l-4 4a2 2 0 1 1-3-2 2 2 0 1 1-2-3l4-4c0-2 1-6 6-6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    const items = [
      `Todos los <b>viernes</b> tu cuarto de pollo a <b>Bs 20</b>`,
      tp ? `Hoy ${esc(tp.name.toLowerCase())}: <b>${esc(tp.title)}</b> a <b>Bs ${tp.price}</b>` : `<b>Hamburguesa Brazuka</b>: doble carne y tocino a <b>Bs 49</b>`,
      `Jueves: <b>4 cuartos + soda 2 L</b> a <b>Bs 99</b>`,
      `Pedí por WhatsApp al <b>74965650</b> · de <b>11:00 a 23:00</b>`,
    ];
    const html = items.map((t) => `<span class="ticker__item">${t}${ico}</span>`).join("");
    $("#ticker").innerHTML = html + html;
  }

  /* ---------- header ---------- */
  const hdr = $("#hdr");
  function onScroll() {
    const tick = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--tick")) || 48;
    hdr.classList.toggle("solid", scrollY > tick);
    updateMbar();
  }
  $("#burger").addEventListener("click", () => {
    const m = $("#mnav"), open = m.hidden; m.hidden = !open; $("#burger").setAttribute("aria-expanded", open);
  });
  $("#mnav").addEventListener("click", (e) => { if (e.target.closest("a,button")) { $("#mnav").hidden = true; $("#burger").setAttribute("aria-expanded", "false"); } });

  /* ---------- hero carousel ---------- */
  const slides = $$(".slide"), dotsEl = $("#dots");
  let cur = 0, timer, paused = false, heroVisible = true;
  slides.forEach((s, i) => {
    const b = document.createElement("button");
    b.setAttribute("role", "tab"); b.setAttribute("aria-label", s.getAttribute("aria-label"));
    b.setAttribute("aria-selected", i === 0); b.tabIndex = i === 0 ? 0 : -1;
    b.addEventListener("click", () => { go(i); restart(); });
    dotsEl.appendChild(b);
  });
  function syncTone() {
    const light = slides[cur].dataset.tone === "light";
    hdr.classList.toggle("on-light", light && !hdr.classList.contains("solid"));
    $(".hero").classList.toggle("on-light", light);
  }
  function syncVideos() {
    slides.forEach((s, i) => $$("video", s).forEach((v) => {
      if (i === cur && heroVisible && !reduced) { if (!v.src && v.dataset.src) v.src = v.dataset.src; v.play().catch(() => {}); }
      else v.pause();
    }));
  }
  function go(i) {
    slides[cur].classList.remove("is-active"); slides[cur].inert = true;
    cur = (i + slides.length) % slides.length;
    slides[cur].classList.add("is-active"); slides[cur].inert = false;
    $$("button", dotsEl).forEach((b, k) => { b.setAttribute("aria-selected", k === cur); b.tabIndex = k === cur ? 0 : -1; });
    syncTone(); syncVideos();
  }
  function restart() { clearInterval(timer); if (!reduced) timer = setInterval(() => { if (!paused && !document.hidden) go(cur + 1); }, 6500); }
  const heroEl = $(".hero");
  heroEl.addEventListener("mouseenter", () => (paused = true));
  heroEl.addEventListener("mouseleave", () => (paused = false));
  heroEl.addEventListener("focusin", () => (paused = true));
  heroEl.addEventListener("focusout", () => (paused = false));
  dotsEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { go(cur + (e.key === "ArrowRight" ? 1 : -1)); $$("button", dotsEl)[cur].focus(); restart(); }
  });
  let sx = null;
  $("#slides").addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
  $("#slides").addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) { go(cur + (dx < 0 ? 1 : -1)); restart(); } sx = null; });
  new IntersectionObserver((en) => { heroVisible = en[0].isIntersecting; syncVideos(); }).observe(heroEl);
  slides.forEach((s, i) => { if (i) s.inert = true; });

  /* ---------- QR ---------- */
  if (sessionStorage.getItem("pb_qr_x")) $("#qr").hidden = true;
  $(".qr__x").addEventListener("click", () => { $("#qr").hidden = true; sessionStorage.setItem("pb_qr_x", 1); });

  /* ---------- branch selects + status ---------- */
  function fillBranchSelect(sel, withCall) {
    const t = nowLocal();
    sel.innerHTML = P.branches.map((b) => `<option value="${esc(b.id)}">${esc(b.name)} · ${esc(branchStatus(b, t).label)}</option>`).join("")
      + (withCall ? `<option value="call">Central · consultas generales</option>` : "");
  }
  function renderBranches() {
    const s = openSummary();
    $("#openCount").textContent = s.n ? `${s.n} de ${P.branches.length} abiertas` : "Cerrado ahora";
    $("#ob-status").innerHTML = s.line;
    $("#nowpill").innerHTML = `${esc(s.t.hhmm)} en Santa Cruz · ${s.line}`;
    $("#branches").innerHTML = P.branches.map((b) => {
      const st = branchStatus(b, s.t);
      const dot = st.k === "open" ? "dot" : st.k === "soon" ? "dot dot--amber" : "dot dot--red";
      const wa = b.whatsapp || CFG.callCenter;
      return `<article class="bcard"><span class="bstat bstat--${st.k}"><i class="${dot}"></i>${esc(st.label)}</span>
        <h3>${esc(b.name)}</h3><p>🕚 ${esc(b.open)} – ${esc(b.close)}</p>${b.address ? `<p>📍 ${esc(b.address)}</p>` : ""}
        <div class="bcard__f"><a href="${esc(b.maps)}" target="_blank" rel="noopener">Cómo llegar ↗</a>
        <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp ${esc(fmtPhone(wa))}${b.whatsapp ? "" : " (central)"}</a></div></article>`;
    }).join("");
    $("#ftrBranches").innerHTML = P.branches.map((b) => `<li><a href="#sucursales">${esc(b.name)}</a></li>`).join("");
    const keepA = $("#ob-branch").value, keepB = $("#fbranch").value;
    fillBranchSelect($("#ob-branch")); fillBranchSelect($("#fbranch"), true);
    if (keepA) $("#ob-branch").value = keepA; if (keepB) $("#fbranch").value = keepB;
  }
  const fmtPhone = (d) => String(d).replace(/^591/, "").replace(/(\d{4})(\d{4})/, "$1 $2");

  /* ---------- offers, weekly, menu, combos, featured, reels, feed, story ---------- */
  function renderOffers() {
    const cards = [
      { img: "assets/img/promo-viernes.webp", t: "Cuarto del viernes", p: 20, href: "#viernes" },
      { img: "assets/img/promo-combo-brasil.webp", t: "Combo Brasil · martes", p: 49, href: "#semana" },
      { img: "assets/img/combo-jueves.webp", t: "Jueves: 4 cuartos + soda", p: 99, href: "#semana" },
      { img: "assets/img/combo-cajita.webp", t: "Cajita Feliz", p: 49, href: "#menu", tab: "hamburguesas" },
      { img: "assets/img/burger-brazuka.webp", t: "Hamburguesa Brazuka", p: 49, href: "#menu", tab: "hamburguesas" },
      { img: "assets/img/pollo-entero.webp", t: "Pollo entero", p: 169, href: "#menu", tab: "pollos" },
    ];
    $("#offerRail").innerHTML = cards.map((c) => `<a class="ocard" href="${c.href}"${c.tab ? ` data-tab="${c.tab}"` : ""}><img src="/${c.img}" alt="${esc(c.t)}" loading="lazy" width="340" height="425"><span class="ocard__lbl">${esc(c.t)}<b>Bs ${c.p}</b></span></a>`).join("");
  }
  function renderWeekly() {
    const d = nowLocal().day;
    let list = P.weekly.slice();
    if (matchMedia("(max-width: 760px)").matches) list.sort((a, b) => (b.day === d) - (a.day === d));
    $("#weekly").innerHTML = list.map((w) => {
      const today = w.day === d;
      const save = w.was ? `<span class="save">Ahorrás Bs ${w.was - w.price}</span>` : "";
      return `<article class="wcard${today ? " is-today" : ""}">${today ? `<span class="today-tag">Hoy</span>` : ""}
        <div class="wcard__img"><img src="/${esc(w.img)}" alt="${esc(w.name + ": " + w.title)}" loading="lazy" width="400" height="300"></div>
        <div class="wcard__b"><span class="wcard__day">${esc(w.name)}</span><h3 class="wcard__t">${esc(w.title)}</h3><p class="wcard__d">${esc(w.desc)}</p>
        <div class="wcard__p"><small>Bs</small><b>${w.price}</b>${w.was ? `<s>Bs ${w.was}</s>` : ""}</div>${save}
        <div class="wcard__go"><a href="#menu" data-tab="${esc(w.cats[0])}">Ver pollos →</a>${today ? `<button class="plus" data-add="${esc(w.id)}" aria-label="Agregar ${esc(w.title)}">+</button>` : ""}</div></div></article>`;
    }).join("");
  }
  let curTab = P.menu[0].id, showAll = false;
  function renderTabs() {
    $("#tabs").innerHTML = P.menu.map((c) => `<button role="tab" aria-selected="${c.id === curTab}" data-cat="${esc(c.id)}">${esc(c.name)}</button>`).join("");
  }
  function renderMenu() {
    renderTabs();
    const cat = P.menu.find((c) => c.id === curTab);
    const phone = matchMedia("(max-width: 760px)").matches;
    const items = phone && !showAll ? cat.items.slice(0, 6) : cat.items;
    $("#mlist").innerHTML = items.map((it) => `<div class="mitem">
      ${it.img ? `<img class="mitem__img" src="/${esc(it.img)}" alt="${esc(it.name)}" loading="lazy" width="88" height="88">` : `<div class="mitem__ph" aria-hidden="true">${esc(it.name.split(" ")[0])}</div>`}
      <div><h3 class="mitem__n">${esc(it.name)}${it.hot ? '<span class="tag">Nuevo</span>' : ""}${it.veg ? '<span class="tag tag--veg">Sin carne</span>' : ""}${it.kids ? '<span class="tag tag--kids">Niños</span>' : ""}</h3><p class="mitem__d">${esc(it.desc)}</p></div>
      <div class="mitem__r"><span class="mitem__p">${money(it.price)}</span><button class="plus" data-add="${esc(it.id)}" aria-label="Agregar ${esc(it.name)}">+</button></div></div>`).join("");
    const more = $("#mmore");
    more.hidden = !(phone && !showAll && cat.items.length > 6);
    more.textContent = `Ver los ${cat.items.length} ↓`;
  }
  function selectTab(id) { if (!P.menu.some((c) => c.id === id)) return; curTab = id; showAll = false; renderMenu(); }
  function renderCombos() {
    const d = nowLocal().day;
    $("#combosGrid").innerHTML = P.combos.map((c) => {
      const it = c.ref ? Object.assign({}, CAT[c.id], { note: CAT[c.id].desc }) : Object.assign({}, CAT[c.id], c);
      const badge = c.ref ? "Para los peques" : c.day != null ? (c.day === d ? "¡Hoy!" : "Solo " + DAYS[c.day]) : "";
      const parts = !c.ref && c.parts && c.parts.length ? c.parts.reduce((a, p) => a + CAT[p].price, 0) : 0;
      return `<article class="ccard${c.star ? " ccard--star" : ""}"><div class="ccard__img"><img src="/${esc(it.img)}" alt="${esc(it.name)}" loading="lazy" width="720" height="540">${badge ? `<span class="ccard__badge">${esc(badge)}</span>` : ""}</div>
        <div class="ccard__b"><h3 class="ccard__n">${esc(it.name)}</h3><p class="ccard__d">${esc(it.note || it.desc)}${parts > it.price ? ` Por separado: ${money(parts)}.` : ""}</p>
        <div class="ccard__f"><span class="ccard__p"><small>Bs</small>${it.price}</span><button class="plus plus--cream" data-add="${esc(it.id)}" aria-label="Agregar ${esc(it.name)}">+</button></div></div></article>`;
    }).join("");
    $("#feat").innerHTML = P.featured.map((f) => {
      const it = CAT[f.ref];
      return `<article class="fcard"><video data-autoplay muted playsinline loop preload="none" poster="/${esc(f.video)}.webp" width="540" height="960"><source data-src="/${esc(f.video)}.mp4" type="video/mp4"></video>
        <div class="fcard__b"><span class="fcard__tag">${esc(f.tag)}</span><h4 class="fcard__n">${esc(it.name)}</h4><p class="fcard__d">${esc(it.desc)}</p>
        <div class="fcard__f"><span class="fcard__p">${money(it.price)}</span><button class="plus plus--cream" data-add="${esc(it.id)}" aria-label="Agregar ${esc(it.name)}">+</button></div></div></article>`;
    }).join("");
  }
  function renderReels() {
    $("#reelRail").innerHTML = P.reels.map((r) => `<a class="rcard" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${esc(r.caption)} (abre TikTok)">
      <video data-autoplay muted playsinline loop preload="none" poster="/${esc(r.src)}.webp" width="540" height="960"><source data-src="/${esc(r.src)}.mp4" type="video/mp4"></video><span class="rcard__c">${esc(r.caption)}</span></a>`).join("");
    $("#feedGrid").innerHTML = P.reels.slice(0, 8).map((r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${esc(r.caption)}"><img src="/${esc(r.src)}.webp" alt="${esc(r.caption)}" loading="lazy" width="540" height="960"></a>`).join("");
  }
  function renderStory() {
    const s = P.story;
    $("#story").innerHTML = `<p class="eyebrow">${esc(s.eyebrow)}</p><h2 class="display">${s.title}</h2>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
      <ul class="tl">${s.timeline.map((t) => `<li><b>${esc(t.year)}</b><span>${esc(t.text)}</span></li>`).join("")}</ul>`;
  }

  /* ---------- lazy videos (play only ≥35% visible) ---------- */
  function wireVideos() {
    const io = new IntersectionObserver((en) => en.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting && !reduced) {
        $$("source[data-src]", v).forEach((s) => { s.src = s.dataset.src; s.removeAttribute("data-src"); v.load(); });
        v.play().catch(() => {});
      } else v.pause();
    }), { threshold: 0.35 });
    $$("video[data-autoplay]").forEach((v) => io.observe(v));
  }
  function wireReveal() {
    const io = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$(".reveal").forEach((el) => io.observe(el));
  }

  /* ---------- rails ---------- */
  function railArrows() {
    const r = $("#offerRail"), l = $(".rail-arrow--l"), rr = $(".rail-arrow--r");
    l.hidden = r.scrollLeft < 10; rr.hidden = r.scrollLeft + r.clientWidth >= r.scrollWidth - 10;
  }

  /* ---------- funnel ---------- */
  const F = $("#funnel");
  let fstep = 1, clientRef = null;
  const intent = () => F.intent.value;
  function showStep(n) {
    fstep = n;
    $$(".step", F).forEach((s) => { const k = +s.dataset.step; s.classList.toggle("is-open", k === n); s.classList.toggle("is-done", k < n); });
    $$("[data-show]", F).forEach((el) => (el.hidden = !el.dataset.show.split(" ").includes(intent())));
    if (n === 4) renderReview();
    updatePhone();
  }
  function renderFunnelCart() {
    const el = $("#fcart");
    if (!el) return;
    el.innerHTML = cartCount() ? Object.entries(cart).map(([id, q]) => `<div class="fline"><span>${esc(CAT[id].name)}</span><span class="qty"><button type="button" data-q="${esc(id)}" data-d="-1" aria-label="Quitar uno">−</button>${q}<button type="button" data-q="${esc(id)}" data-d="1" aria-label="Agregar uno">+</button></span><b>${money(CAT[id].price * q)}</b></div>`).join("") + `<div class="fline"><b>Total</b><b>${money(cartTotal())}</b></div>`
      : `<p style="opacity:.75">Tu pedido está vacío: agregá algo del menú 👇</p>`;
  }
  function fillPicker() {
    $("#fpick").innerHTML = P.menu.map((c) => `<optgroup label="${esc(c.name)}">${c.items.map((i) => `<option value="${esc(i.id)}">${esc(i.name)} · ${money(i.price)}</option>`).join("")}</optgroup>`).join("")
      + `<optgroup label="Promos del día">${P.combos.filter((c) => !c.ref).map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${DAYS[c.day]}) · ${money(c.price)}</option>`).join("")}</optgroup>`;
  }
  function selectedBranch() { const v = F.branch.value; return P.branches.find((b) => b.id === v) || null; }
  function validPhone(s) { const d = String(s || "").replace(/\D/g, "").replace(/^591/, ""); return /^[67]\d{7}$/.test(d) ? d : null; }
  function buildMessage(code, trackUrl) {
    const it = intent(), b = selectedBranch(), name = F.name.value.trim();
    const L = [];
    const head = { delivery: "🛵 *Pedido delivery*", pickup: "🏪 *Pedido para recoger*", event: "🎉 *Reserva / evento*", question: "💬 *Consulta*" }[it];
    L.push(`¡Hola Pollo Brasil! ${head}`);
    if (code) L.push(`Pedido ${code}`);
    if (it === "delivery" || it === "pickup") {
      if (cartCount()) { L.push(""); for (const [id, q] of Object.entries(cart)) L.push(`• ${q} × ${CAT[id].name} — ${money(CAT[id].price * q)}`); L.push(`*Total: ${money(cartTotal())}*`); }
    } else if (it === "event") {
      L.push(`Fecha: ${F.evDate.value || "—"} · Personas: ${F.evGuests.value || "—"}`); if (F.evOccasion.value) L.push(`Ocasión: ${F.evOccasion.value}`);
    } else if (F.question.value) L.push(F.question.value);
    L.push("");
    if (name) L.push(`Nombre: ${name}`);
    const ph = validPhone(F.phone.value); if (ph) L.push(`WhatsApp: ${ph}`);
    L.push(`Sucursal: ${b ? b.name : "Central"}`);
    if (it === "delivery") { if (F.address.value) L.push(`Dirección: ${F.address.value}`); if (F.reference.value) L.push(`Referencia: ${F.reference.value}`); }
    if (it === "delivery" || it === "pickup") L.push(`Para: ${F.when.value === "later" && F.whenTime.value ? F.whenTime.value : "lo antes posible"}`);
    if (F.note.value) L.push(`Nota: ${F.note.value}`);
    if (trackUrl) L.push(`Seguimiento: ${trackUrl}`);
    return L.join("\n");
  }
  function updatePhone() {
    if (!$("#phoneMsg")) return;
    $("#phoneMsg").textContent = buildMessage();
    const b = selectedBranch(); $("#phoneTo").textContent = b ? "Sucursal " + b.name : "Central de pedidos";
  }
  function stepError(n) {
    const it = intent();
    if (n === 2 && (it === "delivery" || it === "pickup") && !cartCount()) return "Agregá al menos un producto.";
    if (n === 2 && (it === "delivery" || it === "pickup")) { for (const id of Object.keys(cart)) { const bad = promoDayOk(id); if (bad) return `${CAT[id].name} es solo los ${bad}. Quitala para seguir.`; } }
    if (n === 3) {
      if (!F.name.value.trim()) return "¿Cómo te llamás?";
      if (!validPhone(F.phone.value)) return "Revisá tu WhatsApp: 8 dígitos que empiezan con 6 o 7.";
      if (it === "delivery" && !F.address.value.trim()) return "Necesitamos la dirección para el delivery.";
      if (F.when.value === "later") {
        const v = F.whenTime.value; if (!v) return "Elegí la hora.";
        const b = selectedBranch() || P.branches[0];
        if (toMin(v) < toMin(b.open) || toMin(v) >= toMin(b.close)) return `Atendemos de ${b.open} a ${b.close}.`;
        if (toMin(v) <= nowLocal().min) return "Esa hora ya pasó: elegí una más tarde.";
      } else if (it !== "question" && it !== "event") {
        const b = selectedBranch(); if (b && !branchStatus(b).open) return `${b.name} está cerrada ahora (${b.open}–${b.close}). Programá una hora.`;
      }
    }
    return null;
  }
  function renderReview() {
    $("#review").textContent = buildMessage();
    $("#fmsg").textContent = "";
  }
  F.addEventListener("click", (e) => {
    const nx = e.target.closest("[data-next]"), pv = e.target.closest("[data-prev]");
    if (nx) { const err = stepError(fstep); if (err) { toast(err); return; } showStep(Math.min(4, fstep + 1)); $(`.step[data-step="${fstep}"]`, F).scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }); }
    if (pv) showStep(Math.max(1, fstep - 1));
  });
  F.addEventListener("input", (e) => {
    if (e.target.name === "intent") showStep(fstep);
    if (e.target.name === "when") F.whenTime.hidden = F.when.value !== "later";
    updatePhone();
  });
  F.addEventListener("change", updatePhone);
  $("#fpickAdd").addEventListener("click", () => addToCart($("#fpick").value));
  F.addEventListener("submit", (e) => {
    e.preventDefault();
    for (const n of [2, 3]) { const err = stepError(n); if (err) { showStep(n); toast(err); return; } }
    const b = selectedBranch();
    const to = (b && b.whatsapp) || CFG.callCenter;
    clientRef = clientRef || "web-" + Math.random().toString(36).slice(2, 10);
    const code = "PB-" + clientRef.slice(4, 9).toUpperCase();
    const text = buildMessage(intent() === "delivery" || intent() === "pickup" ? code : null);
    const url = `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
    if (intent() === "delivery" || intent() === "pickup") saveMyOrder({ id: code, at: Date.now(), branch: b ? b.id : null, service: intent(), cart: Object.assign({}, cart) });
    $("#fmsg").innerHTML = "";
    $("#review").innerHTML = `<div class="success"><b>¡Listo! Pedido ${esc(code)}</b><br>Se abrió WhatsApp con tu pedido para ${esc(b ? b.name : "la central")}. Enviá el mensaje para confirmarlo. <br><a class="btn btn--dark btn--sm" style="margin-top:10px" href="${esc(url)}" target="_blank" rel="noopener">Abrir WhatsApp otra vez</a></div>`;
    window.open(url, "_blank", "noopener");
    clientRef = null;
  });
  function saveMyOrder(entry) {
    let h = []; try { h = JSON.parse(localStorage.getItem("pb_orders") || "[]"); } catch (e) {}
    h.unshift(entry); localStorage.setItem("pb_orders", JSON.stringify(h.slice(0, 3)));
  }
  function myOrders() { try { return JSON.parse(localStorage.getItem("pb_orders") || "[]"); } catch (e) { return []; } }

  /* orderbox → funnel step 2 */
  $("#orderbox").addEventListener("submit", (e) => {
    e.preventDefault();
    const svc = $('input[name="ob-svc"]:checked').value;
    F.intent.value = svc; $$('input[name="intent"]', F).forEach((r) => (r.checked = r.value === svc));
    F.branch.value = $("#ob-branch").value;
    showStep(2);
    $("#pedir").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  });

  /* ---------- mobile bar visibility ---------- */
  let funnelVis = false, footVis = false;
  function updateMbar() {
    const heroGone = scrollY > innerHeight * 0.6;
    const chatOpen = !$("#chat").hidden, drawerOpen = !$("#drawer").hidden;
    $("#mbar").classList.toggle("is-hidden", !heroGone || funnelVis || footVis || chatOpen || drawerOpen);
    $("#aifab").classList.toggle("is-hidden", footVis || chatOpen);
  }
  new IntersectionObserver((en) => { funnelVis = en[0].isIntersecting; updateMbar(); }, { threshold: 0.15 }).observe($("#pedir"));
  new IntersectionObserver((en) => { footVis = en[0].isIntersecting; updateMbar(); }).observe($(".ftr"));

  /* ---------- footer details: one open at a time, click outside closes (desktop) ---------- */
  const dets = $$("#ftrGroups details");
  dets.forEach((d) => d.addEventListener("toggle", () => { if (d.open && innerWidth > 860) dets.forEach((o) => o !== d && (o.open = false)); }));
  document.addEventListener("click", (e) => { if (innerWidth > 860 && !e.target.closest("#ftrGroups")) dets.forEach((d) => (d.open = false)); });

  /* ======================================================================
   * Brasil-IA chat client
   * ==================================================================== */
  const chat = $("#chat"), log = $("#chatLog"), input = $("#chatInput");
  const SKEY = "pb_ai_state", HKEY = "pb_ai_hist";
  let aiState = {}; try { aiState = JSON.parse(sessionStorage.getItem(SKEY) || "{}"); } catch (e) {}
  let hist = []; try { hist = JSON.parse(sessionStorage.getItem(HKEY) || "[]"); } catch (e) {}
  let busy = false, chatLastFocus;
  const voice = { rec: null, on: false, speaking: false, lock: null };

  function openChat() {
    chatLastFocus = document.activeElement; chat.hidden = false; document.body.classList.add("chat-open");
    if (!log.children.length) restoreChat();
    input.focus(); updateMbar();
  }
  function closeChat() { stopSpeak(); chat.hidden = true; document.body.classList.remove("chat-open"); updateMbar(); if (chatLastFocus) chatLastFocus.focus(); }
  function restoreChat() {
    if (!hist.length) {
      bot("¡Hola! Soy Brasil-IA 🍗 Te ayudo a pedir tu pollo a la brasa en un ratito. ¿Qué se te antoja?");
      const starters = ["¿Qué promo hay hoy?", "Quiero pedir", "¿Qué sucursales están abiertas?", "Algo sin carne"];
      if (myOrders().length) starters.unshift("🍗 Lo de siempre");
      chips(starters);
    } else hist.forEach((m) => (m.role === "user" ? me(m.content, true) : bot(m.content)));
  }
  function md(s) {
    const e = esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
    const lines = e.split("\n"); let out = "", inList = false;
    for (const l of lines) {
      const m = l.match(/^\s*[-•]\s+(.*)/);
      if (m) { if (!inList) { out += "<ul>"; inList = true; } out += `<li>${m[1]}</li>`; }
      else { if (inList) { out += "</ul>"; inList = false; } out += l + "\n"; }
    }
    if (inList) out += "</ul>";
    return out.replace(/\n+$/, "");
  }
  function scrollLog() { log.scrollTop = log.scrollHeight; }
  function bot(text) { const d = document.createElement("div"); d.className = "msg msg--bot"; d.innerHTML = md(text); log.appendChild(d); scrollLog(); return d; }
  function me(text) { const d = document.createElement("div"); d.className = "msg msg--me"; d.textContent = text; log.appendChild(d); scrollLog(); }
  function chips(list) {
    const c = $("#chatChips"); c.innerHTML = "";
    (list || []).slice(0, 4).forEach((t) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.addEventListener("click", () => send(t)); c.appendChild(b); });
  }
  const okWa = (u) => typeof u === "string" && u.startsWith("https://wa.me/");
  function card(html, cls) { const d = document.createElement("div"); d.className = "ccardx " + (cls || ""); d.innerHTML = html; log.appendChild(d); scrollLog(); return d; }
  function cartCard() {
    const n = cartCount(); if (!n) return "";
    return `<h4>🛒 Tu pedido</h4>${Object.entries(cart).map(([id, q]) => `<div class="row"><span>${q} × ${esc(CAT[id].name)}</span><span>${money(CAT[id].price * q)}</span></div>`).join("")}<div class="row tot"><span>Total</span><span>${money(cartTotal())}</span></div>`;
  }
  function errorMsg(kind) {
    const links = `\n\nMientras tanto podés ver el **menú** o pedir por WhatsApp en "Pedí en 4 pasos".`;
    const m = { not_configured: "Estoy preparándome para atenderte 🛠️ ¡Muy pronto!", rate: "Muchas preguntas seguidas 😅 Esperá un minuto y seguimos.", network: "Se cortó la conexión 📶 Probá de nuevo." };
    const d = bot((m[kind] || "Algo salió mal 🛠️ Probá otra vez en un rato.") + links);
    d.insertAdjacentHTML("beforeend", `<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><a class="btn btn--red btn--sm" href="#menu">Ver menú</a><a class="btn btn--wa btn--sm" href="#pedir">Pedir por WhatsApp</a></div>`);
    d.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => matchMedia("(max-width:760px)").matches && closeChat()));
  }

  async function send(text, channel) {
    text = String(text || "").trim(); if (!text || busy) return;
    busy = true; $("#chatChips").innerHTML = ""; input.value = "";
    me(text); hist.push({ role: "user", content: text });
    aiState.cart = Object.assign({}, cart); aiState.history = myOrders();
    const typing = bot(""); typing.innerHTML = `<span class="typing"><i></i><i></i><i></i></span>`;
    let bubble = null, full = "", cartEl = null, gotAny = false;
    setVoice("thinking");
    try {
      const res = await fetch("/api/brasilia", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: hist.slice(-16), state: aiState, channel: channel || "text" }) });
      if (!res.ok || !res.body) {
        typing.remove(); hist.pop();
        errorMsg(res.status === 429 ? "rate" : [503, 404, 501, 405].includes(res.status) ? "not_configured" : "other");
        return;
      }
      const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
          let ev; try { ev = JSON.parse(line); } catch (e) { continue; }
          gotAny = true;
          if (ev.type === "text") { if (!bubble) { typing.remove(); bubble = bot(""); } full += ev.text; bubble.innerHTML = md(full); scrollLog(); }
          else if (ev.type === "cart") { setCart(ev.cart); const h = cartCard(); if (h) { if (cartEl) cartEl.innerHTML = h; else cartEl = card(h); } bubble = null; }
          else if (ev.type === "options") chips(ev.options);
          else if (ev.type === "readback") { const s = ev.summary; card(`<h4>🧾 Revisá tu pedido</h4>${s.lines.map((l) => `<div class="row"><span>${l.qty} × ${esc(l.name)}</span><span>${money(l.total)}</span></div>`).join("")}<div class="row tot"><span>Total</span><span>${money(s.total)}</span></div><p style="margin:6px 0 0">${esc(s.service)} · ${esc(s.branch)} · ${esc(s.when)}${s.address ? "<br>📍 " + esc(s.address) : ""}<br>👤 ${esc(s.name)} · ${esc(s.phone)}</p>`); chips(["Sí, confirmar ✅", "Cambiar algo"]); bubble = null; }
          else if (ev.type === "location") { const c = card(`<button class="btn btn--red btn--sm">📍 Compartir mi ubicación</button>`); c.querySelector("button").addEventListener("click", shareLocation); bubble = null; }
          else if (ev.type === "order" && okWa(ev.url)) { const c = card(`<h4>✅ Pedido ${esc(ev.id)} listo</h4><p style="margin:0">Tocá el botón para enviarlo a ${esc(ev.branch)} por WhatsApp. Total ${money(ev.total)}.</p><a class="btn btn--wa" href="${esc(ev.url)}" target="_blank" rel="noopener">Enviar por WhatsApp a ${esc(ev.branch)}</a>`, "ccardx--order"); if (ev.entry) saveMyOrder(ev.entry); bubble = null; void c; }
          else if (ev.type === "handoff" && okWa(ev.url)) { card(`<a class="btn btn--dark btn--sm" href="${esc(ev.url)}" target="_blank" rel="noopener">💬 Hablar con una persona (${esc(ev.to)})</a>`); bubble = null; }
          else if (ev.type === "state") { aiState = ev.state || {}; sessionStorage.setItem(SKEY, JSON.stringify(aiState)); }
          else if (ev.type === "error") { typing.remove(); errorMsg(ev.kind); }
        }
      }
      typing.remove();
      if (full) { hist.push({ role: "assistant", content: full }); speak(full); }
      else if (!gotAny) { hist.pop(); errorMsg("other"); }
      else setVoice("idle");
      hist = hist.slice(-20); sessionStorage.setItem(HKEY, JSON.stringify(hist));
    } catch (e) {
      typing.remove(); hist.pop(); errorMsg("network"); setVoice("idle");
    } finally { busy = false; }
  }
  function shareLocation() {
    if (!navigator.geolocation) { toast("Tu navegador no comparte ubicación"); return; }
    navigator.geolocation.getCurrentPosition((p) => {
      aiState.order = Object.assign({}, aiState.order, { location: { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) } });
      sessionStorage.setItem(SKEY, JSON.stringify(aiState));
      send("📍 Ubicación compartida");
    }, () => toast("No pudimos obtener tu ubicación"), { enableHighAccuracy: true, timeout: 10000 });
  }
  $("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); send(input.value, voice.on ? "voice" : "text"); });

  /* ---------- voice (Web Speech API) ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function setVoice(s) {
    const m = $("#mic"); if (!m) return;
    m.classList.remove("is-listening", "is-thinking", "is-speaking");
    if (s !== "idle") m.classList.add("is-" + s);
    $("#vstatus").textContent = { idle: "Tocá el micrófono y hablá", listening: "Escuchando…", thinking: "Pensando…", speaking: "Hablando… tocá para interrumpir" }[s];
  }
  function stopSpeak() { if (window.speechSynthesis) speechSynthesis.cancel(); voice.speaking = false; }
  function speakable(t) {
    return t.replace(/https?:\/\/\S+/g, "").replace(/[*_#>`]/g, "").replace(/\p{Extended_Pictographic}/gu, "")
      .replace(/Bs\.?\s*(\d+)/g, "$1 bolivianos").replace(/\s+/g, " ").trim();
  }
  function speak(text) {
    if (!voice.on || !window.speechSynthesis) { setVoice("idle"); return; }
    const u = new SpeechSynthesisUtterance(speakable(text)); u.lang = "es-BO";
    const vs = speechSynthesis.getVoices(); u.voice = vs.find((v) => v.lang === "es-BO") || vs.find((v) => /^es-(419|US|MX|AR)/.test(v.lang)) || vs.find((v) => v.lang.startsWith("es")) || null;
    u.onend = () => { voice.speaking = false; setVoice("idle"); if ($("#handsfree").checked && !chat.hidden) listen(); };
    voice.speaking = true; setVoice("speaking"); speechSynthesis.speak(u);
  }
  function listen() {
    if (!SR) return;
    stopSpeak();
    const r = new SR(); voice.rec = r; r.lang = "es-BO"; r.interimResults = true; r.maxAlternatives = 1;
    let final = "";
    r.onresult = (e) => { let t = ""; for (const res of e.results) t += res[0].transcript; input.value = t; if (e.results[e.results.length - 1].isFinal) final = t; };
    r.onerror = (e) => { setVoice("idle"); if (e.error === "not-allowed") bot("No tengo permiso para usar el micrófono 🎙️ Escribime nomás, ¡igual te atiendo!"); };
    r.onend = () => { voice.rec = null; if (final) send(final, "voice"); else setVoice("idle"); };
    try { r.start(); setVoice("listening"); } catch (e) { setVoice("idle"); }
  }
  if (SR) {
    $("#mic").hidden = false; $("#voicebar").hidden = false;
    $("#mic").addEventListener("click", async () => {
      voice.on = true;
      try { if ("wakeLock" in navigator && !voice.lock) voice.lock = await navigator.wakeLock.request("screen"); } catch (e) {}
      if (voice.rec) { voice.rec.stop(); return; }
      listen();
    });
  }

  /* ---------- global delegation ---------- */
  document.addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]"); if (add) { e.preventDefault(); addToCart(add.dataset.add); return; }
    const q = e.target.closest("[data-q]"); if (q) { setQty(q.dataset.q, (cart[q.dataset.q] || 0) + +q.dataset.d); return; }
    if (e.target.closest("[data-chat]")) { e.preventDefault(); if ($("#mnav")) $("#mnav").hidden = true; openChat(); return; }
    const tab = e.target.closest("[data-tab]"); if (tab) selectTab(tab.dataset.tab);
    const cat = e.target.closest("[data-cat]"); if (cat) selectTab(cat.dataset.cat);
    if (e.target.closest("[data-close-drawer]") || e.target.closest("#drawerGo")) closeDrawer();
    const rail = e.target.closest("[data-rail]"); if (rail) { const r = $("#" + rail.dataset.rail); r.scrollBy({ left: +rail.dataset.dir * r.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" }); }
    if (e.target.closest("[data-funnel]")) showStep(fstep);
  });
  $("#cartBtn").addEventListener("click", openDrawer);
  $("#mbarCart").addEventListener("click", openDrawer);
  $("#drawerX").addEventListener("click", closeDrawer);
  $("#scrim").addEventListener("click", closeDrawer);
  $("#chatX").addEventListener("click", closeChat);
  $("#mmore").addEventListener("click", () => { showAll = true; renderMenu(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#drawer").hidden) closeDrawer(); else if (!chat.hidden) closeChat(); else if (!$("#mnav").hidden) { $("#mnav").hidden = true; $("#burger").setAttribute("aria-expanded", "false"); } } });
  document.addEventListener("visibilitychange", syncVideos);
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("scroll", syncTone, { passive: true });
  $("#offerRail").addEventListener("scroll", railArrows, { passive: true });
  window.addEventListener("storage", (e) => { if (e.key === CART_KEY) { try { cart = JSON.parse(e.newValue || "{}"); } catch (x) {} renderCartUI(); } });

  /* ---------- boot ---------- */
  $("#yr").textContent = new Date().getFullYear();
  renderTicker(); renderOffers(); renderWeekly(); renderMenu(); renderCombos(); renderReels(); renderStory();
  fillPicker(); renderBranches(); renderCartUI(); showStep(1);
  wireVideos(); wireReveal(); railArrows(); onScroll(); syncTone(); syncVideos(); restart();
  setInterval(renderBranches, 60000);
})();
