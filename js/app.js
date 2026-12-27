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
    if (bad) { toast(`${CAT[id].name}: solo los ${bad} 🗓️`); return false; }
    cart[id] = Math.min(50, (cart[id] || 0) + qty);
    saveCart();
    if (!silent) { toast(`✓ ${CAT[id].name} agregado`); const b = $("#cartCount"); b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
    return true;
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
    renderFunnelCart(); updatePhone(); syncDishes();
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

  /* ---------- hero: video, "hoy" ticket ---------- */
  const heroEl = $(".hero"), heroVid = $("#heroVid");
  let heroVisible = true;
  function syncVideos() {
    if (!heroVid) return;
    if (heroVisible && !reduced && !document.hidden) heroVid.play().catch(() => {}); else heroVid.pause();
  }
  new IntersectionObserver((en) => { heroVisible = en[0].isIntersecting; syncVideos(); }).observe(heroEl);
  function nextPromo() {
    const d = nowLocal().day;
    for (let k = 1; k <= 7; k++) { const w = P.weekly.find((x) => x.day === (d + k) % 7); if (w) return { w, k }; }
    return null;
  }
  // bento hero: the open-now tile, today's (or the next) promo and the branches, all from data.js and the Santa Cruz clock
  function renderBento() {
    $$("[data-price]").forEach((el) => { const it = CAT[el.dataset.price]; if (it) el.textContent = it.price; });
    const s = openSummary(), t = s.t, b0 = P.branches[0], ob = $("#btOpen");
    if (ob) {
      const st = P.branches.map((b) => branchStatus(b, t)), soon = s.n && st.every((x) => !x.open || x.k === "soon");
      const label = s.n ? (soon ? "Cierra pronto" : "Abierto ahora") : "Cerrado";
      const sub = s.n ? `Hasta las ${b0.close} · ${s.n} de ${P.branches.length} sucursales abiertas`
        : t.min < toMin(b0.open) ? `Abrimos a las ${b0.open} · ya podés dejar tu pedido` : `Volvemos mañana a las ${b0.open}`;
      ob.className = "bt bt--b" + (s.n ? (soon ? " is-soon" : "") : " is-closed");
      ob.innerHTML = `<small class="bt__k">Ahora en Santa Cruz</small><div class="bt__st"><i></i><span>${label}</span></div>
        <div class="bt__clock">${esc(t.hhmm)}</div><p>${esc(sub)}</p>`;
    }
    const pb = $("#btPromo");
    if (pb) {
      const tp = todayPromo(), n = tp ? { w: tp, k: 0 } : nextPromo();
      if (!n) pb.hidden = true;
      else {
        const w = n.w, it = CAT[w.id] || {}, parts = it.parts || [];
        const was = w.was || parts.reduce((a, id) => a + (CAT[id] ? CAT[id].price : 0), 0);
        const pic = parts.map((id) => CAT[id]).find((x) => x && x.cut);
        const tag = n.k === 0 ? `Hoy es ${DAYS[t.day]}` : n.k === 1 ? "Mañana" : `El ${w.name.toLowerCase()} · en ${n.k} días`;
        pb.className = "bt bt--d" + (n.k === 0 ? " is-today" : "");
        pb.innerHTML = `<small class="bt__k">${esc(tag)}</small><h2 class="bt__t">${esc(w.title)}</h2><p>${esc(it.desc || "Promo de los " + w.name.toLowerCase())}</p>
          <div class="bt__big">Bs ${w.price}${was > w.price ? ` <s>Bs ${was}</s>` : ""}
          ${n.k === 0 ? `<button class="bt__plus" data-add="${esc(w.id)}" aria-label="Agregar ${esc(w.title)}">+</button>` : `<a class="bt__more" href="#semana" aria-label="Ver las promos de la semana">→</a>`}</div>
          ${pic ? `<img class="bt__img" src="/${esc(pic.cut)}" alt="" loading="lazy">` : ""}`;
      }
    }
    const gb = $("#btBranches");
    if (gb) gb.innerHTML = `<small class="bt__k">Sucursales</small><ul>${P.branches.map((b) => `<li><i class="${branchStatus(b, t).open ? "" : "off"}"></i>${esc(b.name)}</li>`).join("")}</ul>
      <div class="bt__n">${P.branches.length} <span>en Santa Cruz →</span></div>`;
  }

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
    $("#branches").innerHTML = P.branches.map((b, bi) => {
      const st = branchStatus(b, s.t);
      const dot = st.k === "open" ? "dot" : st.k === "soon" ? "dot dot--amber" : "dot dot--red";
      const wa = b.whatsapp || CFG.callCenter;
      return `<article class="bcard tilt"><span class="bnum" aria-hidden="true">0${bi + 1}</span><span class="bstat bstat--${st.k}"><i class="${dot}"></i>${esc(st.label)}</span>
        <h3>${esc(b.name)}</h3><p>🕚 ${esc(b.open)} – ${esc(b.close)}</p>${b.address ? `<p>📍 ${esc(b.address)}</p>` : ""}
        <div class="bcard__f"><a href="${esc(b.maps)}" target="_blank" rel="noopener">Cómo llegar ↗</a>
        <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp ${esc(fmtPhone(wa))}${b.whatsapp ? "" : " (central)"}</a></div></article>`;
    }).join("");
    renderBento();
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
    $("#offerRail").innerHTML = cards.map((c) => `<a class="ocard" href="${c.href}"${c.tab ? ` data-tab="${c.tab}"` : ""}><span class="tape" aria-hidden="true"></span><img src="/${c.img}" alt="${esc(c.t)}" loading="lazy" width="340" height="425"><span class="ocard__lbl">${esc(c.t)}<b>Bs ${c.p}</b></span></a>`).join("");
  }
  function renderWeekly() {
    const d = nowLocal().day;
    const order = [1, 2, 3, 4, 5, 6, 0], ab = ["D", "L", "M", "M", "J", "V", "S"];
    $("#days").innerHTML = order.map((k) => {
      const w = P.weekly.find((x) => x.day === k);
      return `<span class="day${w ? " day--promo" : ""}${k === d ? " is-today" : ""}" title="${esc(DAYS[k])}${w ? ": " + esc(w.title) : ""}"><b>${ab[k]}</b>${k === d ? `<svg class="circle" viewBox="0 0 60 60" aria-hidden="true"><path d="M30 4c15 0 26 11 26 25S45 56 29 56 4 45 5 30 16 5 33 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>` : ""}${w ? `<i>Bs ${w.price}</i>` : ""}</span>`;
    }).join("");
    let list = P.weekly.slice();
    if (matchMedia("(max-width: 760px)").matches) list.sort((a, b) => (b.day === d) - (a.day === d));
    $("#weekly").innerHTML = list.map((w) => {
      const today = w.day === d;
      return `<article class="wcard${today ? " is-today" : ""}">${today ? `<span class="today-tag">¡Hoy!</span>` : ""}
        <div class="wcard__img"><img src="/${esc(w.img)}" alt="${esc(w.name + ": " + w.title)}" loading="lazy" width="400" height="300"></div>
        <div class="wcard__b"><span class="wcard__day">${esc(w.name)}</span><h3 class="wcard__t">${esc(w.title)}</h3><p class="wcard__d">${esc(w.desc)}</p>
        <div class="wcard__go"><div class="wcard__p"><small>Bs</small><b>${w.price}</b>${w.was ? `<s>Bs ${w.was}</s>` : ""}</div>${today ? `<button class="plus" data-add="${esc(w.id)}" aria-label="Agregar ${esc(w.title)}">+</button>` : `<span class="wcard__only">solo los ${esc(w.name.toLowerCase())}</span>`}</div></div></article>`;
    }).join("");
  }
  let curTab = P.menu[0].id, showAll = false;
  /* ---------- la carta: big cut-out dish cards ----------
   * Each category has its own brand colour (data-theme). The first dish of a category is the feature card.
   * The add button turns into a − n + stepper once the dish is in the order (syncDishes, from renderCartUI). */
  const CAT_ICON = { pollos: "assets/menu/cuarto-pierna.webp", hamburguesas: "assets/menu/hamburguesa-simple.webp", porciones: "assets/menu/porcion-papa.webp", bebidas: "assets/menu/coca-2l.webp" };
  const CAT_THEME = { pollos: "green", hamburguesas: "ember", porciones: "yellow", bebidas: "blue" };
  const SIDES = [["papa", "papa"], ["platano", "plátano"], ["fideo", "fideo"], ["arroz", "arroz"]];
  function renderTabs() {
    $("#tabs").innerHTML = P.menu.map((c) => `<button role="tab" aria-selected="${c.id === curTab}" data-cat="${esc(c.id)}">
      ${CAT_ICON[c.id] ? `<img src="/${CAT_ICON[c.id]}" alt="" width="44" height="44">` : ""}<span>${esc(c.name)}</span><small>${c.items.length}</small></button>`).join("");
  }
  function dishGo(id) {
    const q = cart[id] || 0, it = CAT[id];
    return q ? `<span class="dish__in">✓ En tu pedido</span><span class="dish__qty"><button type="button" data-q="${esc(id)}" data-d="-1" aria-label="Quitar uno">−</button><b>${q}</b><button type="button" data-q="${esc(id)}" data-d="1" aria-label="Agregar uno">+</button></span>`
      : `<button class="dish__add" data-add="${esc(id)}" aria-label="Agregar ${esc(it.name)}"><span>Agregar</span><b>${money(it.price)}</b></button>`;
  }
  function syncDishes() { $$("[data-dish]").forEach((el) => { el.innerHTML = dishGo(el.dataset.dish); }); }
  function dishCard(it, i, feat) {
    const badge = it.star ? "★ El más pedido" : it.share ? "Para compartir" : it.hot ? "¡Nuevo!" : it.kids ? "Para los peques" : "";
    const sides = curTab === "pollos" && /papa|fideo|arroz/.test(it.desc);
    const pic = it.cut ? `<img class="dish__img" src="/${esc(it.cut)}" alt="${esc(it.name)}" loading="lazy">`
      : it.img ? `<img class="dish__img dish__img--photo" src="/${esc(it.img)}" alt="${esc(it.name)}" loading="lazy">`
      : `<span class="dish__ph" aria-hidden="true">${esc(it.name.split(" ")[0])}</span>`;
    return `<article class="dish${feat ? " dish--feat" : ""}" style="--i:${i}">
      <div class="dish__stage">${badge ? `<span class="dish__badge">${esc(badge)}</span>` : ""}${pic}<span class="dish__price"><small>Bs</small>${it.price}</span></div>
      <div class="dish__b"><h3 class="dish__n">${esc(it.name)}</h3><p class="dish__d">${esc(it.desc)}</p>
        ${sides ? `<div class="dish__incl"><small>Incluye</small>${SIDES.map(([f, n]) => `<span><img src="/assets/hero/${f}.webp" alt="" width="34" height="26">${n}</span>`).join("")}</div>` : ""}
        <div class="dish__go" data-dish="${esc(it.id)}">${dishGo(it.id)}</div></div></article>`;
  }
  function renderMenu() {
    renderTabs();
    const cat = P.menu.find((c) => c.id === curTab), ml = $("#mlist");
    ml.dataset.theme = CAT_THEME[cat.id] || "green";
    let html = cat.items.map((it, i) => dishCard(it, i, i === 0 && cat.id !== "bebidas" && cat.items.length > 3)).join("");
    if (cat.id === "pollos" || cat.id === "hamburguesas") {
      const drinks = (P.menu.find((c) => c.id === "bebidas") || { items: [] }).items.filter((d) => d.cut);
      html += `<aside class="upsell"><p class="upsell__t"><span class="hand">¿Y para tomar?</span>Agregá una soda de 2 L para la mesa</p>
        <div class="upsell__row">${drinks.map((d) => `<button class="upsell__it" data-add="${esc(d.id)}" aria-label="Agregar ${esc(d.name)}"><img src="/${esc(d.cut)}" alt="" width="40" height="132" loading="lazy"><span><b>${esc(d.name)}</b>${money(d.price)}</span><i aria-hidden="true">+</i></button>`).join("")}</div></aside>`;
    }
    ml.innerHTML = html;
    $("#mmore").hidden = true;
  }
  function selectTab(id) { if (!P.menu.some((c) => c.id === id)) return; curTab = id; showAll = false; renderMenu(); }
  /* ---------- combos: each one is built from the dish cut-outs it contains ----------
   * The stage piles up one cut-out per part (4 cuartos + a soda for the Jueves), over the
   * promo's day written huge behind it. A day promo can only be added on its day (promoDayOk). */
  const COMBO_THEME = { 2: "blue", 4: "green", 5: "ember" };
  function comboPile(parts) {
    const food = parts.filter((id) => CAT[id] && CAT[id].kind !== "drink" && CAT[id].cut), drink = parts.filter((id) => CAT[id] && CAT[id].kind === "drink" && CAT[id].cut);
    const n = food.length;
    const spots = n >= 4 ? [[30, 30, 46], [68, 30, 46], [26, 64, 50], [66, 64, 50]] : n === 3 ? [[28, 40, 50], [70, 40, 50], [48, 66, 56]] : n === 2 ? [[32, 52, 60], [66, 50, 60]] : [[50, 52, 84]];
    const imgs = food.slice(0, 4).map((id, i) => { const [x, y, w] = spots[i]; return `<img class="pile__f" src="/${esc(CAT[id].cut)}" alt="" style="--x:${x}%;--y:${y}%;--w:${w}%;--d:${i * 90}ms" loading="lazy">`; });
    if (drink[0]) imgs.unshift(`<img class="pile__drink" src="/${esc(CAT[drink[0]].cut)}" alt="" loading="lazy">`);
    return imgs.join("") + (n > 1 ? `<span class="pile__x">×${n}</span>` : "");
  }
  function daysUntil(day, today) { return (day - today + 7) % 7; }
  function renderCombos() {
    const d = nowLocal().day;
    const week = ["L", "M", "M", "J", "V", "S", "D"], wk = [1, 2, 3, 4, 5, 6, 0];
    $("#combosGrid").innerHTML = P.combos.map((c, i) => {
      const it = c.ref ? Object.assign({}, CAT[c.id], { note: CAT[c.id].desc }) : Object.assign({}, CAT[c.id], c);
      const parts = !c.ref && c.parts && c.parts.length ? c.parts.reduce((a, p) => a + CAT[p].price, 0) : 0;
      const save = parts > it.price ? parts - it.price : 0;
      const isDay = c.day != null, today = isDay && c.day === d, wait = isDay ? daysUntil(c.day, d) : 0;
      const theme = c.ref ? "yellow" : COMBO_THEME[c.day] || "green";
      const stage = c.ref ? `<img class="combo__photo" src="/${esc(it.img)}" alt="${esc(it.name)}" loading="lazy">` : `<span class="combo__day" aria-hidden="true">${esc(DAYS[c.day] || "")}</span><div class="pile">${comboPile(c.parts)}</div>`;
      const status = c.ref ? `<span class="combo__chip">Todos los días</span>` : today ? `<span class="combo__chip combo__chip--live"><i></i>¡Hoy es ${esc(DAYS[c.day])}!</span>` : `<span class="combo__chip">Solo los ${esc(DAYS[c.day])} · ${wait === 1 ? "mañana" : `en ${wait} días`}</span>`;
      const go = !isDay || today ? `<button class="dish__add combo__add" data-add="${esc(it.id)}" aria-label="Agregar ${esc(it.name)}"><span>Agregar</span><b>${money(it.price)}</b></button>`
        : `<span class="combo__wait">Volvé el ${esc(DAYS[c.day])} 🗓️</span>`;
      return `<article class="combo combo--${i === 0 ? "feat" : "std"}${today ? " is-today" : ""}" data-theme="${theme}" style="--i:${i}">
        <div class="combo__stage">${stage}${save ? `<span class="combo__save"><small>Ahorrás</small>Bs ${save}</span>` : ""}</div>
        <div class="combo__b">${status}<h3 class="combo__n">${esc(it.name)}</h3><p class="combo__d">${esc(it.note || it.desc)}</p>
          ${isDay ? `<ol class="combo__week" aria-label="Día de la promo">${wk.map((w, k) => `<li class="${w === c.day ? "on" : ""}${w === d ? " now" : ""}">${week[k]}</li>`).join("")}</ol>` : ""}
          <div class="combo__f"><span class="combo__p"><small>Bs</small>${it.price}${parts > it.price ? `<s>Bs ${parts}</s>` : ""}</span>${go}</div></div></article>`;
    }).join("");
    $("#feat").innerHTML = P.featured.map((f) => {
      const it = CAT[f.ref];
      return `<article class="reelcard"><video data-autoplay muted playsinline loop preload="none" poster="/${esc(f.video)}.webp" width="540" height="960"><source data-src="/${esc(f.video)}.mp4" type="video/mp4"></video>
        <span class="reelcard__tag">${esc(f.tag)}</span><span class="reelcard__p"><small>Bs</small>${it.price}</span>
        <div class="reelcard__b"><h4 class="reelcard__n">${esc(it.name)}</h4><p class="reelcard__d">${esc(it.desc)}</p>
        <button class="dish__add" data-add="${esc(it.id)}" aria-label="Agregar ${esc(it.name)}"><span>Agregar</span><b>${money(it.price)}</b></button></div></article>`;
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
    $$(".reveal, [data-stagger], .display, .eyebrow").forEach((el) => { el.classList.add("rv"); io.observe(el); });
  }

  /* ---------- rails ---------- */
  function railArrows() {
    const r = $("#offerRail"), l = $(".rail-arrow--l"), rr = $(".rail-arrow--r");
    l.disabled = r.scrollLeft < 10; rr.disabled = r.scrollLeft + r.clientWidth >= r.scrollWidth - 10;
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
    const add = e.target.closest("[data-add]"); if (add) { e.preventDefault(); if (addToCart(add.dataset.add)) fly(e, add); return; }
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
  $("#offerRail").addEventListener("scroll", railArrows, { passive: true });
  window.addEventListener("storage", (e) => { if (e.key === CART_KEY) { try { cart = JSON.parse(e.newValue || "{}"); } catch (x) {} renderCartUI(); } });

  /* ======================================================================
   * Motion: embers, kinetic type, parallax, progress, count-up, fly-to-cart,
   * magnetic buttons, tilt. Everything is skipped with prefers-reduced-motion.
   * ==================================================================== */
  function fly(e, from) {
    if (reduced) return;
    const target = $("#cartBtn").getBoundingClientRect();
    const r = from.getBoundingClientRect();
    const x0 = e.clientX || r.left + r.width / 2, y0 = e.clientY || r.top + r.height / 2;
    const x1 = target.left + target.width / 2, y1 = target.top + target.height / 2;
    const el = document.createElement("span"); el.className = "flyer"; el.textContent = "🍗"; document.body.appendChild(el);
    const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 140;
    el.animate([
      { transform: `translate(${x0}px,${y0}px) scale(.6) rotate(0)`, opacity: 0 },
      { transform: `translate(${mx}px,${my}px) scale(1.5) rotate(-200deg)`, opacity: 1, offset: .5 },
      { transform: `translate(${x1}px,${y1}px) scale(.4) rotate(-380deg)`, opacity: .9 },
    ], { duration: 820, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => { el.remove(); const c = $("#cartBtn"); c.classList.remove("hit"); void c.offsetWidth; c.classList.add("hit"); };
  }
  function splitWords() {
    let n = 0;
    $$(".split").forEach((el) => {
      const txt = el.textContent; el.textContent = ""; el.classList.add("is-split");
      el.setAttribute("aria-hidden", "true");
      for (const ch of txt) {
        const s = document.createElement("span"); s.className = "ch"; s.textContent = ch === " " ? "\u00a0" : ch;
        s.style.setProperty("--i", n++); el.appendChild(s);
      }
    });
    document.documentElement.style.setProperty("--chars", n);
  }
  function embers(canvas) {
    const ctx = canvas.getContext("2d"); let W, H, dpr, parts = [], run = true, raf;
    const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const spawn = (y) => ({ x: Math.random() * W, y: y == null ? H + 10 : y, r: .6 + Math.random() * 2.4, vy: .35 + Math.random() * 1.1, vx: (Math.random() - .5) * .3, w: Math.random() * 6.28, life: 1, hue: 20 + Math.random() * 30 });
    size(); addEventListener("resize", size);
    const N = innerWidth < 760 ? 38 : 80;
    for (let i = 0; i < N; i++) parts.push(spawn(Math.random() * H));
    function tick() {
      if (!run) return;
      ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = "lighter";
      for (const p of parts) {
        p.w += .03; p.x += p.vx + Math.sin(p.w) * .45; p.y -= p.vy; p.life = Math.min(1, p.y / H + .15);
        if (p.y < -10) Object.assign(p, spawn());
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `hsla(${p.hue},100%,70%,${.9 * p.life})`); g.addColorStop(1, `hsla(${p.hue},100%,50%,0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, 6.283); ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    }
    tick();
    return (on) => { if (on && !run) { run = true; tick(); } else if (!on) { run = false; cancelAnimationFrame(raf); } };
  }
  function countUp(el) {
    const to = +el.dataset.count, t0 = performance.now(), dur = 1100;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function FX() {
    renderBento();
    const root = document.documentElement;
    if (reduced) { root.classList.add("ready"); return; }
    splitWords();
    requestAnimationFrame(() => root.classList.add("ready"));
    // count-up
    const cio = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { countUp(e.target); cio.unobserve(e.target); } }), { threshold: .6 });
    $$("[data-count]").forEach((el) => cio.observe(el));
    // scroll: progress, band skew by velocity
    const bar = $("#progress"), bands = $(".bands");
    let lastY = scrollY, vel = 0, ticking = false;
    function frame() {
      ticking = false;
      const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      vel += ((y - lastY) - vel) * .2; lastY = y;
      bands.style.setProperty("--skew", Math.max(-6, Math.min(6, vel * .25)).toFixed(2) + "deg");
      if (Math.abs(vel) > .1) { ticking = true; requestAnimationFrame(frame); }
    }
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    frame();
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine) return;
    // magnetic buttons
    document.addEventListener("pointermove", (e) => {
      const m = e.target.closest(".mag");
      $$(".mag.is-mag").forEach((o) => { if (o !== m) { o.classList.remove("is-mag"); o.style.transform = ""; } });
      if (!m) return;
      const r = m.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      m.classList.add("is-mag"); m.style.transform = `translate(${dx * .18}px,${dy * .28}px)`;
    });
    // tilt cards
    document.addEventListener("pointermove", (e) => {
      const c = e.target.closest(".tilt, .ocard, .wcard");
      $$(".is-tilt").forEach((o) => { if (o !== c) { o.classList.remove("is-tilt"); o.style.removeProperty("--rx"); o.style.removeProperty("--ry"); } });
      if (!c) return;
      const r = c.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width - .5, ny = (e.clientY - r.top) / r.height - .5;
      c.classList.add("is-tilt"); c.style.setProperty("--rx", (-ny * 7).toFixed(2) + "deg"); c.style.setProperty("--ry", (nx * 9).toFixed(2) + "deg");
      c.style.setProperty("--lx", ((nx + .5) * 100).toFixed(0) + "%"); c.style.setProperty("--ly", ((ny + .5) * 100).toFixed(0) + "%");
    });
  }

  /* ---------- boot ---------- */
  $("#yr").textContent = new Date().getFullYear();
  renderTicker(); renderOffers(); renderWeekly(); renderMenu(); renderCombos(); renderReels(); renderStory();
  fillPicker(); renderBranches(); renderCartUI(); showStep(1);
  wireVideos(); wireReveal(); railArrows(); onScroll(); syncVideos(); FX();
  setInterval(renderBranches, 30000);
})();
