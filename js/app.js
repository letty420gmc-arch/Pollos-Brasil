(function () {
  "use strict";
  const B = window.BIGUER, CFG = window.BIGUER_CONFIG || {}, C = B.config;
  const CAT = B.catalog();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => C.currency + " " + (Math.round(n * 100) / 100).toLocaleString(C.locale, { maximumFractionDigits: 2 });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const SS = { get(k, d) { try { return JSON.parse(sessionStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };

  /* ---------- time & branches (restaurant timezone) ---------- */
  function nowLocal() {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: C.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    const g = (t) => p.find((x) => x.type === t).value;
    const days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const h = +g("hour") % 24, m = +g("minute");
    return { day: days[g("weekday")], min: h * 60 + m, hhmm: String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") };
  }
  const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  function branchStatus(b, t = nowLocal()) {
    const o = toMin(b.open), c = toMin(b.close), today = b.days.includes(t.day);
    if (today && t.min >= o && t.min < c) return c - t.min <= 30 ? { k: "soon", open: true, label: "Cierra pronto · " + b.close } : { k: "open", open: true, label: "Abierto · hasta " + b.close };
    if (today && t.min < o) return { k: "later", open: false, label: "Abre hoy a las " + b.open };
    for (let i = 1; i <= 7; i++) {
      const d = (t.day + i) % 7;
      if (b.days.includes(d)) return { k: "closed", open: false, label: i === 1 ? "Vuelve mañana desde las " + b.open : "Vuelve el " + ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][d] + " desde las " + b.open };
    }
    return { k: "closed", open: false, label: "Cerrado" };
  }
  const openCount = () => B.branches.filter((b) => branchStatus(b).open).length;
  const branchById = (id) => B.branches.find((b) => b.id === id);

  /* ---------- toast ---------- */
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }

  /* ---------- cart (shared with BigIA) ---------- */
  let cart = sanitizeCart(LS.get("biguer_cart", {}));
  function sanitizeCart(c) { const o = {}; for (const [id, q] of Object.entries(c || {})) if (CAT[id]) o[id] = Math.max(1, Math.min(50, q | 0)); return o; }
  const lines = () => Object.entries(cart).map(([id, qty]) => ({ ...CAT[id], qty, total: CAT[id].price * qty }));
  const cartTotal = () => lines().reduce((s, l) => s + l.total, 0);
  const cartCount = () => Object.values(cart).reduce((s, q) => s + q, 0);
  const mainsCount = (c = cart) => Object.entries(c).filter(([id]) => CAT[id].kind === "main").reduce((s, [, q]) => s + q, 0);
  const combosCount = (c = cart) => Object.entries(c).filter(([id]) => CAT[id].kind === "combo").reduce((s, [, q]) => s + q, 0);
  function setCart(next, silent) { cart = sanitizeCart(next); LS.set("biguer_cart", cart); renderCart(); if (!silent) bump(); }
  function add(id, qty = 1) {
    const it = CAT[id]; if (!it) return;
    if (it.kind === "combo" && combosCount() + qty > mainsCount()) { toast("El combo va con una Biguer: agregá primero tu Biguer 🍔"); return; }
    setCart({ ...cart, [id]: (cart[id] || 0) + qty });
    toast("✓ " + it.name + " al pedido");
  }
  function setQty(id, q) {
    const n = { ...cart }; if (q <= 0) delete n[id]; else n[id] = q;
    while (combosCount(n) > mainsCount(n)) { const cid = Object.keys(n).find((k) => CAT[k].kind === "combo"); if (--n[cid] <= 0) delete n[cid]; }
    setCart(n, true);
  }
  function bump() { $$("[data-count]").forEach((b) => { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }); }
  function renderCart() {
    const n = cartCount();
    $$("[data-count]").forEach((b) => (b.textContent = n ? n : ""));
    $("#mbar-cart").textContent = n ? "🍔 " + n + " · " + money(cartTotal()) : "🍔 0";
    const L = lines();
    $("#cart-lines").innerHTML = L.length ? L.map((l) => `<div class="cline"><span class="n">${esc(l.name)}</span><span class="p">${money(l.total)}</span><span class="qty"><button type="button" data-q="${l.id}" data-d="-1" aria-label="Quitar uno">−</button><span>${l.qty}</span><button type="button" data-q="${l.id}" data-d="1" aria-label="Agregar uno">+</button></span></div>`).join("")
      : `<div class="empty"><p style="font-size:2.4rem;margin:0">🍔</p><p>Tu pedido está vacío.<br>¡Elegí tu Biguer!</p><a class="btn btn--primary" href="#menu" data-close-cart>Ver menú</a></div>`;
    $("#cart-total").textContent = money(cartTotal());
    renderFunnelCart();
  }
  document.addEventListener("click", (e) => {
    const q = e.target.closest("[data-q]"); if (q) { setQty(q.dataset.q, (cart[q.dataset.q] || 0) + +q.dataset.d); return; }
    const a = e.target.closest("[data-add]"); if (a) { add(a.dataset.add); }
  });

  /* drawer */
  let lastFocus;
  function openCart() { lastFocus = document.activeElement; $("#drawer").classList.add("open"); $("#scrim").classList.add("open"); $("#drawer").setAttribute("aria-hidden", "false"); $("[data-close-cart]", $("#drawer")).focus(); updateBars(); }
  function closeCart() { $("#drawer").classList.remove("open"); $("#scrim").classList.remove("open"); $("#drawer").setAttribute("aria-hidden", "true"); lastFocus && lastFocus.focus && lastFocus.focus(); updateBars(); }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-cart]")) { e.preventDefault(); openCart(); }
    if (e.target.closest("[data-close-cart]") || e.target.id === "scrim") closeCart();
  });
  $("#cart-go").addEventListener("click", () => { closeCart(); funnel.type = funnel.type && funnel.type !== "event" && funnel.type !== "question" ? funnel.type : "pickup"; goStep(cartCount() ? 3 : 2); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if ($("#drawer").classList.contains("open")) closeCart(); else if ($("#chat").classList.contains("open")) closeChat(); else closeMobnav(); } });

  /* ---------- ticker ---------- */
  function renderTicker() {
    const icon = '<svg aria-hidden="true"><use href="#i-burger"/></svg>';
    const items = [
      "Convertí tu Biguer en <b>combo por Bs 20</b>: papas + bebida",
      "<b>Cheese Bacon</b>: 250 vendidas el primer día en la San Aurelio",
      "Biguers <b>desde Bs 39</b> · Clásica Kids <b>Bs 20</b>",
      "Pedí por <b>WhatsApp</b> o con <b>BigIA ✨</b> · martes a domingo",
    ];
    const one = items.map((t) => `<span class="ticker__item">${t}${icon}</span>`).join("");
    $("#ticker").innerHTML = one + one.replace(/<span class="ticker__item">/g, '<span class="ticker__item" aria-hidden="true">');
  }

  /* ---------- header ---------- */
  function renderNav() {
    const links = [["#combos", "Combos"], ["#menu", "Menú"], ["#pedido", "Pedí"], ["#sucursales", "Sucursales"], ["#historia", "Historia"]];
    const html = links.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join("") + `<li><button type="button" class="ai" data-open-chat>BigIA ✨</button></li>`;
    $$("[data-nav]").forEach((u) => (u.innerHTML = html));
  }
  const hdr = $("#hdr");
  function onScroll() {
    const tick = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--tick")) || 48;
    hdr.classList.toggle("solid", scrollY > tick);
    updateTone(); updateBars();
  }
  function updateTone() { const s = $(".slide.active"); hdr.classList.toggle("on-light", !hdr.classList.contains("solid") && s && s.dataset.tone === "light"); }
  const mobnav = $("#mobnav");
  function closeMobnav() { mobnav.classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false"); }
  $("#burger").addEventListener("click", () => { mobnav.classList.add("open"); $("#burger").setAttribute("aria-expanded", "true"); $(".mobnav__close").focus(); });
  mobnav.addEventListener("click", (e) => { if (e.target.closest("a,button")) closeMobnav(); });

  /* ---------- carousel ---------- */
  const slides = $$(".slide"); let cur = 0, timer = null, heroVisible = true;
  function renderDots() { $("#dots").innerHTML = slides.map((s, i) => `<button type="button" role="tab" aria-selected="${i === 0}" aria-label="${esc(s.getAttribute("aria-label"))}"></button>`).join(""); }
  function show(i) {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, j) => { const on = j === cur; s.classList.toggle("active", on); s.toggleAttribute("inert", !on); });
    $$("#dots button").forEach((d, j) => d.setAttribute("aria-selected", j === cur));
    syncHeroVideo(); updateTone();
  }
  function syncHeroVideo() {
    slides.forEach((s, j) => { const v = $("video", s); if (!v) return; if (j === cur && heroVisible && !document.hidden) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); });
  }
  function play() { if (reduced) return; stop(); timer = setInterval(() => show(cur + 1), 6500); }
  function stop() { clearInterval(timer); timer = null; }
  function initCarousel() {
    renderDots();
    $("#dots").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { show($$("#dots button").indexOf(b)); play(); } });
    $("#dots").addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { show(cur + (e.key === "ArrowRight" ? 1 : -1)); $$("#dots button")[cur].focus(); } });
    const hero = $(".hero");
    hero.addEventListener("mouseenter", stop); hero.addEventListener("mouseleave", play);
    hero.addEventListener("focusin", stop); hero.addEventListener("focusout", play);
    let x0 = null;
    hero.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
    hero.addEventListener("touchend", (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) { show(cur + (dx < 0 ? 1 : -1)); play(); } x0 = null; });
    document.addEventListener("visibilitychange", () => { document.hidden ? stop() : play(); syncHeroVideo(); });
    new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; syncHeroVideo(); }, { threshold: 0.2 }).observe(hero);
    if (sessionStorage.getItem("biguer_qr") === "0") $("#qrcard").remove();
    else $("#qrclose").addEventListener("click", () => { $("#qrcard").remove(); sessionStorage.setItem("biguer_qr", "0"); });
    play();
  }

  /* ---------- branch selects + status lines ---------- */
  function renderBranchSelects() {
    $$("[data-branch-select]").forEach((sel) => {
      const v = sel.value;
      sel.innerHTML = B.branches.map((b) => `<option value="${b.id}">${esc(b.name)} · ${branchStatus(b).open ? "Abierto" : "Cerrado"}</option>`).join("") + (sel.hasAttribute("data-with-general") ? `<option value="general">Consultas generales</option>` : "");
      if (v) sel.value = v;
    });
    const n = openCount(), N = B.branches.length;
    $$("[data-opencount]").forEach((e) => (e.textContent = n + " de " + N + " abiertas"));
    $$("[data-opendot]").forEach((e) => (e.className = "dot" + (n ? " dot--on" : "")));
    const line = $("[data-statusline]");
    if (n) line.innerHTML = `<span class="dot dot--on"></span><span><b>${n} de ${N}</b> sucursales abiertas ahora</span>`;
    else { const s = B.branches.map((b) => branchStatus(b)).sort((a, b) => (a.k === "later" ? -1 : 1))[0]; line.innerHTML = `<span class="dot"></span><span>${esc(s.label)}</span>`; }
  }
  function renderBranches() {
    const t = nowLocal();
    $("#clock").innerHTML = `${t.hhmm} en Santa Cruz · <b>${openCount()} de ${B.branches.length}</b>&nbsp;abiertas`;
    $("#branches").innerHTML = B.branches.map((b) => {
      const s = branchStatus(b, t);
      return `<article class="bcard reveal in"><span class="pill st st--${s.k}"><span class="dot ${s.k === "open" ? "dot--on" : s.k === "closed" ? "dot--off" : "dot--warn"}"></span>${esc(s.label)}</span>
        <h3>${esc(b.name)}</h3><p>📍 ${esc(b.address)}</p>${b.plus ? `<p class="hint">Plus Code ${esc(b.plus)}</p>` : ""}<p>🕒 Martes a domingo · ${b.open}–${b.close}</p>
        <div class="acts"><a class="btn btn--dark btn--sm" href="${esc(b.maps)}" target="_blank" rel="noopener">Cómo llegar ↗</a><a class="btn btn--whatsapp btn--sm" href="https://wa.me/${b.whatsapp}?text=${encodeURIComponent("¡Hola BIGUER! 🍔")}" target="_blank" rel="noopener"><svg width="16" height="16"><use href="#i-wa"/></svg>+591 ${b.whatsapp.slice(3)}</a></div></article>`;
    }).join("");
    $("[data-foot-branches]").innerHTML = B.branches.map((b) => `<li><a href="${esc(b.maps)}" target="_blank" rel="noopener">${esc(b.name)} ↗</a></li>`).join("");
    renderBranchSelects();
  }

  /* ---------- order box ---------- */
  function initOrderbox() {
    const f = $("#orderbox");
    let intent = "pickup";
    f.addEventListener("click", (e) => { const b = e.target.closest("[data-intent]"); if (!b) return; intent = b.dataset.intent; $$("[data-intent]", f).forEach((x) => x.setAttribute("aria-pressed", x === b)); });
    f.addEventListener("submit", (e) => { e.preventDefault(); funnel.type = intent; $("#f-branch").value = $("#ob-branch").value; goStep(2); });
  }

  /* ---------- menu ---------- */
  const tabs = [
    { id: "biguers", name: "Biguers" },
    { id: "papas", name: "Papas y bebidas" },
    { id: "extras", name: "Extras" },
  ];
  let tab = "biguers";
  function renderTabs() {
    $("#tabs").innerHTML = tabs.map((t) => `<button type="button" role="tab" aria-selected="${t.id === tab}" data-tab="${t.id}">${t.name}</button>`).join("");
  }
  function renderMenu() {
    const P = $("#menu-panel");
    if (tab === "biguers") {
      const items = B.menu.find((c) => c.id === "biguers").items;
      P.innerHTML = `<div class="grid-menu collapsed" id="gm">${items.map((it) => `<article class="mcard"><img src="/${it.img}" alt="${esc(it.name)}" width="300" height="225" loading="lazy">
        <div><h3>${esc(it.name)}${it.star ? '<span class="tag tag--red">Favorita</span>' : ""}${it.kids ? '<span class="tag">Kids</span>' : ""}</h3><p>${esc(it.desc)}</p>
        <div class="sizes">${Object.entries(it.prices).map(([s, p]) => `<button type="button" class="sizebtn" data-add="${it.id}-${s}" aria-label="Agregar ${esc(it.name)} ${s}">${s === "doble" ? "Doble" : "Simple"} <span class="pr">${p}</span><span class="p">+</span></button>`).join("")}</div></div></article>`).join("")}</div>
        <button class="btn btn--dark seeall" type="button" id="seeall">Ver las ${items.length} ↓</button>`;
      const sa = $("#seeall"); sa && sa.addEventListener("click", () => { $("#gm").classList.remove("collapsed"); sa.remove(); });
    } else if (tab === "papas") {
      const list = [CAT.papas, ...B.drinks.map((d) => CAT[d.id])];
      P.innerHTML = `<ul class="list">${list.map((x) => `<li><span class="n">${esc(x.name)}</span><span class="pr">${x.price}</span><button type="button" class="plus" data-add="${x.id}" aria-label="Agregar ${esc(x.name)}">+</button></li>`).join("")}</ul>`;
    } else {
      P.innerHTML = `<p class="sub" style="margin-bottom:14px">Sumale lo que quieras a tu Biguer.</p><ul class="list">${B.addons[0].items.map((x) => `<li><span class="n">${esc(x.name)}</span><span class="pr">${x.price}</span><button type="button" class="plus" data-add="${x.id}" aria-label="Agregar extra ${esc(x.name)}">+</button></li>`).join("")}</ul>`;
    }
  }
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (!b) return; tab = b.dataset.tab; renderTabs(); renderMenu(); });

  /* ---------- combos + featured ---------- */
  let comboDrink = "coca-cola";
  function renderCombos() {
    $("#combo-drinks").innerHTML = B.drinks.map((d) => `<button type="button" data-drink="${d.id}" aria-pressed="${d.id === comboDrink}">${esc(d.name.replace(" 500 ml", ""))}</button>`).join("");
    $("#combo-drinks").onclick = (e) => { const b = e.target.closest("[data-drink]"); if (!b) return; comboDrink = b.dataset.drink; renderCombos(); };
    $("#combo-add").onclick = () => add("combo-" + comboDrink);
    const feat = [
      { id: "crispy", tag: "Big Biguers, big bites" },
      { id: "suiza", tag: "The Biguer of your dreams" },
      { id: "big-pina", tag: "Pineapple and cheese!" },
    ];
    const items = B.menu[0].items;
    $("#featured").style.cssText = "";
    $("#featured").innerHTML = feat.map((f) => { const it = items.find((x) => x.id === f.id); return `<article class="fcard reveal"><div class="fcard__img"><img src="/${it.img}" alt="${esc(it.name)}" width="300" height="225" loading="lazy"></div><div class="fcard__b"><span class="tagline">${esc(f.tag)}</span><h3>${esc(it.name)}</h3><p>${esc(it.desc)}</p><div class="fcard__f"><span class="pr">Bs ${it.prices.simple}</span><button class="plus plus--cream" type="button" data-add="${it.id}-simple" aria-label="Agregar ${esc(it.name)} simple">+</button></div></div></article>`; }).join("");
  }

  /* ---------- reels ---------- */
  function renderReels() {
    const rail = $("#reels-rail");
    rail.innerHTML = B.reels.map((r) => `<a class="reel" href="${esc(r.url)}" target="_blank" rel="noopener"><video data-src="/${r.src}.mp4" poster="/${r.src}.webp" muted playsinline loop preload="none" width="540" height="960"></video><span>${esc(r.caption)}</span></a>`).join("");
    const io = new IntersectionObserver((ens) => ens.forEach((en) => { const v = en.target; if (en.intersectionRatio >= 0.35 && !reduced) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); }), { threshold: [0, 0.35, 0.7] });
    $$("video", rail).forEach((v) => io.observe(v));
    const sv = $(".story__v video"); io.observe(sv);
    $$("[data-rail]").forEach((b) => b.addEventListener("click", () => rail.scrollBy({ left: +b.dataset.rail * rail.clientWidth * 0.8, behavior: "smooth" })));
  }

  function renderStory() {
    const s = B.story;
    $("#story").innerHTML = `<p class="eyebrow">${esc(s.eyebrow)}</p><h2 class="display" id="hist-t">${esc(s.title).replace("BIGUERS", '<span class="hl">BIGUERS</span>')}</h2>${s.paragraphs.map((p) => `<p class="sub" style="opacity:.85;margin-bottom:14px">${esc(p)}</p>`).join("")}<ol class="timeline">${s.timeline.map((t) => `<li><b>${esc(t.year)}</b><span>${esc(t.text)}</span></li>`).join("")}</ol>`;
    $("#feed").innerHTML = B.feed.map((f) => `<a href="${esc(f.url)}" target="_blank" rel="noopener" class="reveal"><img src="/${f.img}" alt="${esc(f.alt)}" width="400" height="500" loading="lazy"></a>`).join("");
  }

  /* ---------- footer dropdowns ---------- */
  function initFooter() {
    const ds = $$("#foot-groups details");
    ds.forEach((d) => d.addEventListener("toggle", () => { if (d.open && innerWidth > 860) ds.forEach((o) => o !== d && (o.open = false)); }));
    document.addEventListener("click", (e) => { if (innerWidth > 860 && !e.target.closest("#foot-groups")) ds.forEach((d) => (d.open = false)); });
    $("#year").textContent = new Date().getFullYear();
  }

  /* ---------- WhatsApp funnel ---------- */
  const funnel = { step: 1, type: null, when: "asap", topic: null, clientRef: null, sentFor: null };
  const topics = ["Horarios", "Sucursales", "Menú y precios", "Delivery", "Otro"];
  function validPhone(p) { const d = String(p || "").replace(/\D/g, ""); const loc = d.startsWith(C.phonePrefix) && d.length === C.phonePrefix.length + C.phoneDigits ? d.slice(C.phonePrefix.length) : d; return /^[67]\d{7}$/.test(loc) ? loc : null; }
  function isOrder() { return funnel.type === "pickup" || funnel.type === "delivery"; }
  function selectedBranch() { const v = $("#f-branch").value; return v === "general" ? null : branchById(v); }
  function goStep(n) {
    if (n >= 2 && !funnel.type) n = 1;
    funnel.step = n;
    $$(".step").forEach((s) => s.classList.toggle("on", +s.dataset.step === n));
    $$(".steps [data-s]").forEach((s) => s.classList.toggle("on", +s.dataset.s <= n));
    $$(".choice").forEach((c) => c.setAttribute("aria-pressed", c.dataset.type === funnel.type));
    $$('[data-for="order"]').forEach((e) => (e.hidden = !isOrder()));
    $$('[data-for="delivery"]').forEach((e) => (e.hidden = funnel.type !== "delivery"));
    $$('[data-for="event"]').forEach((e) => (e.hidden = funnel.type !== "event"));
    $$('[data-for="question"]').forEach((e) => (e.hidden = funnel.type !== "question"));
    $("#f-back").style.visibility = n === 1 ? "hidden" : "visible";
    $("#f-next").innerHTML = n === 4 ? '<svg width="18" height="18"><use href="#i-wa"/></svg> Enviar por WhatsApp' : "Siguiente →";
    $("#f-next").className = "btn " + (n === 4 ? "btn--whatsapp" : "btn--primary");
    $("#f-msg").textContent = ""; $("#f-err").hidden = true;
    if (n === 4) $("#f-success").innerHTML = "";
    updateBubble(); renderFunnelCart();
    if (n >= 2) $("#pedido").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  }
  function renderFunnelCart() {
    const L = lines();
    const html = L.length ? L.map((l) => `<div class="line"><span>${l.qty}× ${esc(l.name)}</span><span><button type="button" class="chip-btn" style="padding:0 8px" data-q="${l.id}" data-d="-1" aria-label="Quitar uno">−</button> ${money(l.total)}</span></div>`).join("") + `<div class="tot"><span>Total</span><span>${money(cartTotal())}</span></div>` : `<p style="margin:0;opacity:.7">Todavía no agregaste nada. Buscá abajo o en el menú.</p>`;
    $("#f-cart").innerHTML = html;
    $("#f-review").innerHTML = isOrder() ? html : `<p style="margin:0">${esc(funnel.type === "event" ? "Reserva / evento" : "Consulta")}</p>`;
    updateBubble();
  }
  function renderPicker() {
    const q = $("#f-search").value.trim().toLowerCase();
    const items = Object.values(CAT).filter((x) => x.kind !== "combo" && (!q || (x.name + " " + x.desc).toLowerCase().includes(q))).slice(0, 40);
    $("#f-picker").innerHTML = items.map((x) => `<button type="button" data-add="${x.id}"><span>${esc(x.name)}</span><b>${money(x.price)} +</b></button>`).join("") || `<p style="padding:12px;margin:0;opacity:.7">Sin resultados.</p>`;
  }
  function waText(code, track) {
    const b = selectedBranch(), name = $("#f-name").value.trim(), phone = validPhone($("#f-phone").value);
    const out = ["¡Hola BIGUER! 🍔"];
    if (isOrder()) {
      out.push("Quiero hacer un pedido" + (code ? " · *" + code + "*" : ""), "");
      lines().forEach((l) => out.push(`• ${l.qty}× ${l.name} — ${money(l.total)}`));
      out.push(`*Total: ${money(cartTotal())}*`, "");
      out.push(funnel.type === "delivery" ? `🛵 Delivery a: ${$("#f-addr").value.trim() || "—"}${$("#f-ref").value.trim() ? " (" + $("#f-ref").value.trim() + ")" : ""}` : `🏃 Paso a recoger${b ? " en " + b.name : ""}`);
      out.push("⏰ " + (funnel.when === "asap" ? "Lo antes posible" : "Para las " + ($("#f-time").value || "—")));
    } else if (funnel.type === "event") {
      out.push("Quiero consultar por una reserva / evento", `📅 ${$("#f-edate").value || "—"} · 👥 ${$("#f-eguests").value || "—"} personas`, `🎉 ${$("#f-eocc").value || "—"}`);
    } else if (funnel.type === "question") {
      out.push("Tengo una consulta" + (funnel.topic ? " sobre " + funnel.topic.toLowerCase() : ""), $("#f-q").value.trim());
    }
    if (name || phone) out.push(`👤 ${name}${phone ? " · " + phone : ""}`);
    if ($("#f-note").value.trim()) out.push("📝 " + $("#f-note").value.trim());
    if (track) out.push("", "Seguí tu pedido: " + track);
    return out.filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n");
  }
  function updateBubble() { $("#f-bubble").textContent = waText(); const b = selectedBranch(); $$("[data-f-branchname]").forEach((e) => (e.textContent = b ? b.name : "Consultas")); }
  function validate(step) {
    if (step === 1 && !funnel.type) return "Elegí una opción para seguir.";
    if (step === 2 && isOrder() && !cartCount()) return "Agregá al menos una Biguer a tu pedido.";
    if (step === 3) {
      if (!$("#f-name").value.trim()) return "¿Cómo te llamás?";
      if (!validPhone($("#f-phone").value)) return "Revisá tu WhatsApp: 8 dígitos que empiecen con 6 o 7.";
      if (isOrder() && !selectedBranch()) return "Elegí la sucursal para tu pedido.";
      if (funnel.type === "delivery" && !$("#f-addr").value.trim()) return "Necesitamos tu dirección para el delivery.";
      if (isOrder() && funnel.when === "later") {
        const tm = $("#f-time").value, b = selectedBranch(); if (!tm) return "Elegí la hora.";
        if (toMin(tm) < toMin(b.open) || toMin(tm) >= toMin(b.close)) return `${b.name} atiende de ${b.open} a ${b.close}.`;
      }
    }
    return null;
  }
  const ERRS = { store_paused: "La sucursal pausó los pedidos por un ratito. Probá con la otra o escribinos.", delivery_unavailable: "Ahora no hay delivery en esa sucursal. ¿Pasás a recoger?", pickup_unavailable: "Esa sucursal no está tomando pedidos para recoger ahora.", invalid_phone: "Revisá tu número de WhatsApp.", missing_address: "Falta la dirección del delivery.", rate_limited: "Recibimos varios pedidos seguidos de tu número. Esperá unos minutos.", customer_blocked: "No pudimos tomar tu pedido por la web. Escribinos por WhatsApp.", combo_needs_biguer: "El combo va con una Biguer: agregá tu Biguer.", store_closed: "La sucursal está cerrada a esa hora." };
  function errMsg(code) { code = String(code || ""); if (code.startsWith("sold_out:")) return `Se nos acabó: ${code.slice(9)}. Elegí otra Biguer 🙏`; if (code.startsWith("unknown_item")) return "Hay un producto que ya no está en el menú. Actualizá la página."; return ERRS[code] || null; }
  async function placeOrderRPC(payload) {
    if (!CFG.supabaseUrl || !CFG.supabaseKey) return { offline: true };
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(CFG.supabaseUrl.replace(/\/$/, "") + "/rest/v1/rpc/place_order", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json", apikey: CFG.supabaseKey, Authorization: "Bearer " + CFG.supabaseKey }, body: JSON.stringify({ payload }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j && j.ok) return j;
      const code = (j && (j.message || j.error || j.hint)) || "";
      if (r.status >= 400 && r.status < 500 && errMsg(code)) return { error: code };
      return { offline: true };
    } catch { return { offline: true }; } finally { clearTimeout(t); }
  }
  async function send() {
    const b = selectedBranch(); const to = b ? b.whatsapp : C.callCenter;
    const btn = $("#f-next"); btn.disabled = true;
    let code = null, track = null, res = null;
    try {
      if (isOrder()) {
        const sig = JSON.stringify([cart, funnel.type, $("#f-branch").value, $("#f-phone").value]);
        if (funnel.sentFor !== sig) { funnel.clientRef = "web-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random()); funnel.sentFor = sig; }
        res = await placeOrderRPC({ client_ref: funnel.clientRef, channel: "web", store: b.id, service: funnel.type, customer_name: $("#f-name").value.trim(), customer_phone: "+" + C.phonePrefix + validPhone($("#f-phone").value), address: $("#f-addr").value.trim() || null, reference: $("#f-ref").value.trim() || null, scheduled_for: funnel.when === "later" ? $("#f-time").value : null, notes: $("#f-note").value.trim() || null, items: Object.entries(cart).map(([id, qty]) => ({ id, qty })) });
        if (res.error) { const e = $("#f-err"); e.textContent = errMsg(res.error); e.hidden = false; return; }
        if (res.code) { code = res.code; track = (CFG.siteUrl || location.origin) + C.trackPath + "/?t=" + res.tracking_token; }
        saveMiPedido({ id: code || "WEB-" + Date.now().toString(36).toUpperCase().slice(-5), at: Date.now(), branch: b.id, service: funnel.type, cart: { ...cart }, track: res.tracking_token || null });
      }
      const url = `https://wa.me/${to}?text=${encodeURIComponent(waText(code, track))}`;
      window.open(url, "_blank", "noopener");
      $("#f-success").innerHTML = `<div class="success">${code ? `<p style="margin:0">Tu pedido</p><p class="code" style="margin:0">${esc(code)}</p>` : ""}<p>¡Listo! Se abrió WhatsApp con tu mensaje para <b>${esc(b ? b.name : "BIGUER")}</b>. Solo tocá enviar. 🧡</p><div class="ctas"><a class="btn btn--whatsapp btn--sm" href="${esc(url)}" target="_blank" rel="noopener">Abrir WhatsApp de nuevo</a>${track ? `<a class="btn btn--accent btn--sm" href="${esc(track)}" target="_blank" rel="noopener">📍 Seguir mi pedido</a>` : ""}</div></div>`;
    } finally { btn.disabled = false; }
  }
  function initFunnel() {
    $(".choices").addEventListener("click", (e) => { const c = e.target.closest(".choice"); if (!c) return; funnel.type = c.dataset.type; goStep(2); });
    $("#f-topics").innerHTML = topics.map((t) => `<button type="button" class="chip-btn" data-topic="${t}" aria-pressed="false">${t}</button>`).join("");
    $("#f-topics").addEventListener("click", (e) => { const b = e.target.closest("[data-topic]"); if (!b) return; funnel.topic = b.dataset.topic; $$("[data-topic]").forEach((x) => x.setAttribute("aria-pressed", x === b)); updateBubble(); });
    $("#f-when").addEventListener("click", (e) => { const b = e.target.closest("[data-when]"); if (!b) return; funnel.when = b.dataset.when; $$("[data-when]").forEach((x) => x.setAttribute("aria-pressed", x === b)); $("#f-time-w").hidden = funnel.when !== "later"; updateBubble(); });
    $("#f-search").addEventListener("input", renderPicker);
    $("#funnel").addEventListener("input", updateBubble);
    $("#funnel").addEventListener("change", updateBubble);
    $("#f-back").addEventListener("click", () => goStep(Math.max(1, funnel.step - 1)));
    $("#f-next").addEventListener("click", () => { const err = validate(funnel.step); if (err) { $("#f-msg").textContent = err; return; } if (funnel.step < 4) goStep(funnel.step + (funnel.step === 2 || isOrder() || funnel.step !== 1 ? 1 : 1)); else send(); });
    $("[data-start]").addEventListener("click", (e) => { e.preventDefault(); goStep(funnel.type ? 2 : 1); $("#pedido").scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); });
    renderPicker(); goStep(1);
  }

  /* ---------- Mi Biguer de siempre (last 3 orders on this device) ---------- */
  function saveMiPedido(entry) { const h = LS.get("biguer_mipedido", []).filter((x) => x.id !== entry.id); h.unshift(entry); LS.set("biguer_mipedido", h.slice(0, 3)); }

  /* ---------- mobile bar / floating button visibility ---------- */
  let footVisible = false, funnelVisible = false, heroOn = true;
  function updateBars() {
    const chatOpen = $("#chat").classList.contains("open"), cartOpen = $("#drawer").classList.contains("open");
    $("#mbar").classList.toggle("hide", heroOn || funnelVisible || footVisible || chatOpen || cartOpen);
    $("#aibtn").classList.toggle("hide", footVisible || chatOpen);
  }
  function initObservers() {
    const o = (el, fn, th = 0) => new IntersectionObserver(([e]) => { fn(e.isIntersecting); updateBars(); }, { threshold: th }).observe(el);
    o($("footer"), (v) => (footVisible = v));
    o($("#pedido"), (v) => (funnelVisible = v), 0.25);
    o($(".hero"), (v) => (heroOn = v), 0.35);
    const rv = new IntersectionObserver((ens) => ens.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); rv.unobserve(e.target); } }), { threshold: 0.12 });
    $$(".reveal").forEach((el) => rv.observe(el));
  }

  /* =====================================================================
   * BigIA · chat + voice
   * ===================================================================== */
  const chat = $("#chat"), log = $("#chat-log");
  let history = SS.get("bigia_history", []);
  let state = SS.get("bigia_state", null);
  let busy = false, channel = "text";
  function getState() {
    const s = state || { cart: {}, prevCart: null, order: {}, stage: "browsing", token: null, upsold: false, newsShown: false, history: [] };
    s.cart = { ...cart }; s.history = LS.get("biguer_mipedido", []).map((h) => ({ id: h.id, at: h.at, branch: h.branch, service: h.service, cart: h.cart, track: h.track || undefined }));
    return s;
  }
  function md(t) {
    const safe = esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|\s)\*(\S.+?)\*(?=\s|$|[.,!?])/g, "$1<b>$2</b>");
    const blocks = safe.split(/\n{2,}/);
    return blocks.map((b) => { const ls = b.split("\n"); if (ls.every((l) => /^\s*[-•]\s/.test(l))) return "<ul>" + ls.map((l) => "<li>" + l.replace(/^\s*[-•]\s/, "") + "</li>").join("") + "</ul>"; return "<p>" + ls.join("<br>") + "</p>"; }).join("");
  }
  function scrollLog() { log.scrollTop = log.scrollHeight; }
  function addMsg(role, text) { const d = document.createElement("div"); d.className = "msg msg--" + role; d.innerHTML = md(text); log.appendChild(d); scrollLog(); return d; }
  function addChips(opts) { if (!opts || !opts.length) return; const d = document.createElement("div"); d.className = "qr"; d.innerHTML = opts.slice(0, 4).map((o) => `<button type="button">${esc(o)}</button>`).join(""); d.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { d.remove(); ask(b.textContent); } }); log.appendChild(d); scrollLog(); }
  const okWa = (u) => typeof u === "string" && u.startsWith("https://wa.me/");
  const okTrack = (u) => { try { const x = new URL(u, location.origin); return x.pathname.replace(/\/$/, "") === C.trackPath && /^[0-9a-f-]{36}$/i.test(x.searchParams.get("t") || ""); } catch { return false; } };
  function card(html, cls = "") { const d = document.createElement("div"); d.className = "card " + cls; d.innerHTML = html; log.appendChild(d); scrollLog(); return d; }
  function cartCardHtml(c) { const L = Object.entries(c).filter(([id]) => CAT[id]).map(([id, q]) => ({ ...CAT[id], qty: q })); if (!L.length) return "<h4>Tu pedido</h4><p style='margin:0'>Vacío por ahora.</p>"; return "<h4>Tu pedido</h4>" + L.map((l) => `<div class="row"><span>${l.qty}× ${esc(l.name)}</span><span>${money(l.price * l.qty)}</span></div>`).join("") + `<div class="row t"><span>Total</span><span>${money(L.reduce((s, l) => s + l.price * l.qty, 0))}</span></div>`; }
  function starters() {
    const opts = [];
    if (LS.get("biguer_mipedido", []).length) opts.push("🍔 Lo de siempre");
    opts.push("¿Qué combos hay?", "Quiero pedir", "¿Qué sucursales están abiertas?", "¿Cuál es la más cargada?");
    addChips(opts.slice(0, 4));
  }
  function restore() {
    log.innerHTML = "";
    if (!history.length) { addMsg("bot", "¡Hola! Soy **BigIA** 🍔 Te ayudo a armar tu pedido en un toque. ¿Qué se te antoja hoy?"); starters(); return; }
    history.forEach((m) => addMsg(m.role === "user" ? "user" : "bot", m.content));
  }
  function openChat() { chat.classList.add("open"); chat.setAttribute("aria-hidden", "false"); document.body.classList.add("chat-open"); if (!log.children.length) restore(); setTimeout(() => $("#chat-input").focus(), 50); updateBars(); }
  function closeChat() { chat.classList.remove("open"); chat.setAttribute("aria-hidden", "true"); document.body.classList.remove("chat-open"); stopVoice(); updateBars(); }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-chat]")) { e.preventDefault(); openChat(); } });
  $("#chat-x").addEventListener("click", closeChat);
  $("#chat-form").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#chat-input").value.trim(); if (v) { $("#chat-input").value = ""; channel = "text"; ask(v); } });

  function friendlyError(kind) {
    const map = { setup: "¡Estoy casi lista! 🛠️ Mientras tanto, armá tu pedido acá abajo o escribinos por WhatsApp.", rate: "Muchas preguntas seguidas 😅 Esperá un minutito y seguimos.", net: "Se cortó la conexión. Probá de nuevo en un ratito." };
    const d = addMsg("bot", map[kind] || map.net);
    d.insertAdjacentHTML("beforeend", `<p style="margin-top:8px"><a class="btn btn--sm btn--primary" href="#menu">Ver menú</a> <a class="btn btn--sm btn--dark" href="#pedido">Pedir por WhatsApp</a></p>`);
    d.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeChat));
  }

  async function ask(text) {
    if (busy) return; busy = true;
    $$(".qr", log).forEach((q) => q.remove());
    addMsg("user", text);
    history.push({ role: "user", content: text.slice(0, 1200) });
    const bot = document.createElement("div"); bot.className = "msg msg--bot"; bot.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>'; log.appendChild(bot); scrollLog();
    setVoice("thinking");
    let acc = "", cartCard = null, spoken = "";
    try {
      const r = await fetch("/api/bigia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.slice(-16), state: getState(), channel }) });
      if (!r.ok || !r.body) { bot.remove(); history.pop(); friendlyError([503, 404, 501, 405].includes(r.status) ? "setup" : r.status === 429 ? "rate" : "net"); setVoice("idle"); return; }
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) handle(JSON.parse(line)); }
      }
      if (buf.trim()) handle(JSON.parse(buf));
    } catch (err) { if (!acc) { bot.remove(); history.pop(); friendlyError("net"); setVoice("idle"); return; } }
    finally { busy = false; }
    if (acc) { history.push({ role: "assistant", content: acc }); history = history.slice(-20); SS.set("bigia_history", history); speak(acc); }
    else { bot.remove(); setVoice("idle"); }

    function handle(ev) {
      switch (ev.type) {
        case "text": acc += ev.text; if (!bot.isConnected) log.appendChild(bot); bot.innerHTML = md(acc); scrollLog(); break;
        case "cart": setCart(ev.cart, true); bump(); if (cartCard && cartCard.isConnected) cartCard.innerHTML = cartCardHtml(ev.cart); else cartCard = card(cartCardHtml(ev.cart)); break;
        case "options": addChips(ev.options); break;
        case "readback": { const s = ev.summary || {}; card(`<h4>Confirmá tu pedido</h4>${(s.lines || []).map((l) => `<div class="row"><span>${l.qty}× ${esc(l.name)}</span><span>${money(l.total)}</span></div>`).join("")}<div class="row t"><span>Total</span><span>${money(s.total || 0)}</span></div><p style="margin:8px 0 0">${esc(s.service === "delivery" ? "🛵 Delivery" : "🏃 Recoger")} · ${esc(s.branch || "")} · ⏰ ${esc(s.when || "")}<br>👤 ${esc(s.name || "")}</p>`); addChips(["Sí, confirmar", "Cambiar algo"]); break; }
        case "location": { const d = card(`<button class="btn btn--primary btn--block" type="button">📍 Compartir mi ubicación</button>`); $("button", d).addEventListener("click", () => { if (!navigator.geolocation) return toast("Tu navegador no comparte ubicación"); navigator.geolocation.getCurrentPosition((p) => { state = getState(); state.order = { ...(state.order || {}), location: { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) } }; SS.set("bigia_state", state); d.remove(); ask("📍 Ubicación compartida"); }, () => toast("No pudimos obtener tu ubicación"), { enableHighAccuracy: true, timeout: 10000 }); }); break; }
        case "order": { if (!okWa(ev.url)) break; const tr = ev.track && okTrack(ev.track) ? ev.track : null; card(`<h4>Pedido listo</h4><p class="code" style="margin:0">${esc(ev.id)}</p><p style="margin:4px 0">${esc(ev.branch)} · ${money(ev.total)}</p><a class="btn btn--whatsapp btn--block" href="${esc(ev.url)}" target="_blank" rel="noopener">Enviar por WhatsApp a ${esc(ev.branch)}</a>${tr ? `<a class="btn btn--accent btn--block" href="${esc(tr)}" target="_blank" rel="noopener">📍 Seguir mi pedido</a>` : ""}`, "card--ok"); if (ev.entry) saveMiPedido(ev.entry); break; }
        case "track": if (okTrack(ev.url)) card(`<a class="btn btn--accent btn--block" href="${esc(ev.url)}" target="_blank" rel="noopener">📍 Seguir mi pedido ${esc(ev.code || "")}</a>`); break;
        case "handoff": if (okWa(ev.url)) card(`<a class="btn btn--whatsapp btn--block" href="${esc(ev.url)}" target="_blank" rel="noopener">Hablar con una persona · ${esc(ev.to || "BIGUER")}</a>`); break;
        case "state": state = ev.state; SS.set("bigia_state", state); break;
        case "error": if (!acc) { bot.remove(); friendlyError(ev.kind === "not_configured" ? "setup" : ev.kind === "rate" ? "rate" : "net"); } break;
      }
    }
  }

  /* ---------- voice (Web Speech API) ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, wake = null, listening = false;
  function setVoice(s) { const m = $("#mic"); if (!m) return; m.dataset.state = s; $("#vstatus").textContent = { idle: "Tocá el micro y hablá", listening: "Escuchando…", thinking: "Pensando…", speaking: "Hablando… tocá para interrumpir" }[s]; }
  function stopVoice() { try { rec && rec.abort(); } catch {} try { speechSynthesis.cancel(); } catch {} listening = false; if (wake) { wake.release().catch(() => {}); wake = null; } setVoice("idle"); }
  function speakable(t) { return t.replace(/https?:\/\/\S+/g, "").replace(/[*_#>`]/g, "").replace(/\p{Extended_Pictographic}/gu, "").replace(/Bs\.?\s?(\d+)/g, "$1 " + C.currencyWords).replace(/\s+/g, " ").trim(); }
  function speak(text) {
    if (channel !== "voice" || !("speechSynthesis" in window)) { setVoice("idle"); return; }
    const u = new SpeechSynthesisUtterance(speakable(text));
    const vs = speechSynthesis.getVoices(); u.voice = vs.find((v) => v.lang === "es-BO") || vs.find((v) => /^es-(419|US|MX|AR)/.test(v.lang)) || vs.find((v) => v.lang.startsWith("es")) || null;
    u.lang = (u.voice && u.voice.lang) || "es-419"; u.rate = 1.05;
    u.onend = () => { setVoice("idle"); if ($("#handsfree").checked && chat.classList.contains("open")) listen(); };
    setVoice("speaking"); speechSynthesis.speak(u);
  }
  async function listen() {
    if (!SR) return;
    try { speechSynthesis.cancel(); } catch {}
    if (!wake && navigator.wakeLock) navigator.wakeLock.request("screen").then((w) => (wake = w)).catch(() => {});
    rec = new SR(); rec.lang = "es-BO"; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = "";
    rec.onresult = (e) => { let inter = ""; for (const r of e.results) (r.isFinal ? (final = r[0].transcript) : (inter += r[0].transcript)); $("#chat-input").value = final || inter; };
    rec.onerror = (e) => { listening = false; setVoice("idle"); if (e.error === "not-allowed" || e.error === "service-not-allowed") addMsg("bot", "No tengo permiso para usar el micrófono. Escribime nomás 🙂"); else if (e.error === "language-not-supported") { rec.lang = "es-419"; } };
    rec.onend = () => { listening = false; const t = $("#chat-input").value.trim(); if (final && t) { $("#chat-input").value = ""; channel = "voice"; ask(t); } else setVoice("idle"); };
    listening = true; setVoice("listening");
    try { rec.start(); } catch { listening = false; setVoice("idle"); }
  }
  function initVoice() {
    if (!SR) return;
    $("#voicebar").hidden = false;
    $("#mic").addEventListener("click", () => { const s = $("#mic").dataset.state; if (s === "speaking") { speechSynthesis.cancel(); listen(); } else if (listening) { try { rec.stop(); } catch {} } else listen(); });
  }

  /* ---------- boot ---------- */
  renderTicker(); renderNav(); initCarousel(); initOrderbox(); renderTabs(); renderMenu(); renderCombos(); renderReels(); renderStory(); renderBranches(); initFunnel(); initFooter(); renderCart(); initObservers(); initVoice();
  setInterval(renderBranches, 60000);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  addEventListener("storage", (e) => { if (e.key === "biguer_cart") { cart = sanitizeCart(LS.get("biguer_cart", {})); renderCart(); } });
})();
