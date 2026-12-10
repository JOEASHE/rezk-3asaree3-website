// ============================================================
// cart.js — Cart and ordering only: add/remove items, promo
// codes, delivery zones, checkout, tracking and rating.
// ============================================================
let cart = []; // {itemId, extras:[ids], qty, note}
let appliedPromo = null;

// Price of one cart line (item + extras) x quantity
function lineTotal(line) {
  let unit = findItem(line.itemId).price;
  line.extras.forEach(id => unit += findExtra(id).price);
  return unit * line.qty;
}

// Add an item (with extras) to the cart
function addToCart(itemId, extras, qty, note) {
  cart.push({ itemId: itemId, extras: extras, qty: qty, note: note });
  renderCart();
  showToast(t("added"));
}

// Remove one line from the cart
function removeFromCart(index) { cart.splice(index, 1); renderCart(); }

// Cart subtotal before discount and delivery
function cartSubtotal() { return cart.reduce((sum, line) => sum + lineTotal(line), 0); }

// Discount amount from the applied promo code
function promoDiscount() {
  if (!appliedPromo) return 0;
  if (appliedPromo.type === "percent") return Math.round(cartSubtotal() * appliedPromo.value / 100);
  return Math.min(appliedPromo.value, cartSubtotal());
}

// Delivery fee for the chosen type + zone (free over the limit)
function currentDeliveryFee() {
  const type = document.getElementById("orderType").value;
  if (type === "pickup" || !cart.length) return 0;
  if (cartSubtotal() - promoDiscount() >= CONFIG.freeDeliveryOver) return 0;
  const zoneId = document.getElementById("zoneSelect").value;
  const zone = getDB().menu.zones.find(z => z.id === zoneId);
  return zone ? zone.fee : CONFIG.deliveryFee;
}

// Render the cart panel and totals
function renderCart() {
  const box = document.getElementById("cartItems");
  document.getElementById("cartCount").textContent = formatNum(cart.length);
  if (!cart.length) box.innerHTML = `<p class="empty-note">${t("cartEmpty")}</p>`;
  else box.innerHTML = cart.map((line, i) => {
    const item = findItem(line.itemId);
    const extrasText = line.extras.map(id => pick(findExtra(id).nameAr, findExtra(id).nameEn)).join("، ");
    return `<div class="cart-line">
      <div><strong>${pick(item.nameAr, item.nameEn)}</strong> × ${formatNum(line.qty)}
      ${extrasText ? `<small>+ ${extrasText}</small>` : ""}${line.note ? `<small>${line.note}</small>` : ""}</div>
      <div class="cart-line-end"><span>${formatPrice(lineTotal(line))}</span>
      <button class="icon-btn" data-remove="${i}" aria-label="${t("remove")}">✕</button></div></div>`;
  }).join("");
  box.querySelectorAll("[data-remove]").forEach(btn =>
    btn.addEventListener("click", () => removeFromCart(Number(btn.dataset.remove))));
  document.getElementById("subTotal").textContent = formatPrice(cartSubtotal());
  document.getElementById("discountRow").style.display = promoDiscount() ? "" : "none";
  document.getElementById("discountVal").textContent = "-" + formatPrice(promoDiscount());
  document.getElementById("feeVal").textContent = formatPrice(currentDeliveryFee());
  document.getElementById("grandTotal").textContent = formatPrice(cartSubtotal() - promoDiscount() + currentDeliveryFee());
}

// Fill the delivery zones dropdown
function renderZones() {
  const sel = document.getElementById("zoneSelect");
  sel.innerHTML = getDB().menu.zones.filter(z => z.active).map(z =>
    `<option value="${z.id}">${pick(z.nameAr, z.nameEn)} — ${formatPrice(z.fee)}</option>`).join("");
}

// Apply a promo code from the input
function applyPromo() {
  const code = document.getElementById("promoInput").value.trim().toUpperCase();
  const promo = getDB().menu.promos.find(p => p.code === code && p.active);
  const msg = document.getElementById("promoMsg");
  if (!promo) { appliedPromo = null; msg.textContent = t("promoBad"); }
  else if (promo.expiry && new Date(promo.expiry) < new Date()) { appliedPromo = null; msg.textContent = t("promoBad"); }
  else if (cartSubtotal() < (promo.minOrder || 0)) { appliedPromo = null; msg.textContent = t("promoMin"); }
  else { appliedPromo = promo; msg.textContent = t("promoOk"); }
  renderCart();
}

// Place the order and save it for the admin panel
function placeOrder() {
  const db = getDB();
  if (!db.shopOpen) { showToast(t("closedNow")); return; }
  if (!cart.length) { showToast(t("cartEmpty")); return; }
  const name = document.getElementById("custName").value.trim();
  const phone = document.getElementById("custPhone").value.trim();
  if (!name || !phone) { showToast(t("fillData")); return; }
  const type = document.getElementById("orderType").value;
  const zone = db.menu.zones.find(z => z.id === document.getElementById("zoneSelect").value);
  const order = {
    number: nextOrderNumber(),
    date: new Date().toISOString(),
    status: "new", seen: false, rating: 0,
    customer: { name: name, phone: phone, address: document.getElementById("custAddress").value.trim(), notes: document.getElementById("custNotes").value.trim() },
    type: type, zone: type === "delivery" && zone ? pick(zone.nameAr, zone.nameEn) : "",
    items: cart.map(line => ({ itemId: line.itemId, nameAr: findItem(line.itemId).nameAr, nameEn: findItem(line.itemId).nameEn, extras: line.extras.map(id => ({ nameAr: findExtra(id).nameAr, nameEn: findExtra(id).nameEn, price: findExtra(id).price })), qty: line.qty, note: line.note, total: lineTotal(line) })),
    subtotal: cartSubtotal(), discount: promoDiscount(), promoCode: appliedPromo ? appliedPromo.code : "",
    fee: currentDeliveryFee(), prepMinutes: CONFIG.prepMinutes
  };
  order.total = order.subtotal - order.discount + order.fee;
  db.orders.unshift(order);
  saveDB();
  cart = []; appliedPromo = null;
  document.getElementById("promoInput").value = "";
  renderCart();
  document.getElementById("trackInput").value = order.number;
  showToast(t("orderDone") + " " + order.number);
  trackOrder();
}

// Look up an order by its number and show its status
function trackOrder() {
  const num = document.getElementById("trackInput").value.trim().toUpperCase();
  const order = getDB().orders.find(o => o.number === num);
  const box = document.getElementById("trackResult");
  if (!order) { box.innerHTML = `<p class="empty-note">${t("notFound")}</p>`; return; }
  const statusNames = { new: t("stNew"), preparing: t("stPreparing"), ready: t("stReady"), done: t("stDone"), cancelled: t("stCancelled") };
  let ratingHtml = "";
  if (order.status === "done") {
    ratingHtml = order.rating
      ? `<p>${t("youRated")} ${formatNum(order.rating)} / ${formatNum(5)} ★</p>`
      : `<div class="stars" role="radiogroup">${[1, 2, 3, 4, 5].map(n => `<button data-rate="${n}" aria-label="${n}">★</button>`).join("")}</div>`;
  }
  box.innerHTML = `<p><strong>${order.number}</strong> — ${statusNames[order.status]}</p>
    <p>${t("prepAbout")} ${formatNum(order.prepMinutes)} ${t("minutes")}</p>
    <p>${t("total")}: ${formatPrice(order.total)}</p>${ratingHtml}`;
  box.querySelectorAll("[data-rate]").forEach(btn =>
    btn.addEventListener("click", () => { order.rating = Number(btn.dataset.rate); saveDB(); trackOrder(); }));
}

// Send the current cart as a WhatsApp order message
function orderByWhatsApp() {
  if (!cart.length) { showToast(t("cartEmpty")); return; }
  const lines = cart.map(line => {
    const item = findItem(line.itemId);
    return `${item.nameAr} × ${line.qty} = ${lineTotal(line)} ج`;
  });
  lines.push("الإجمالي: " + (cartSubtotal() - promoDiscount() + currentDeliveryFee()) + " ج");
  window.open("https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent(lines.join("\n")), "_blank");
}

// Wire up cart buttons (called once)
function initCart() {
  document.getElementById("promoBtn").addEventListener("click", applyPromo);
  document.getElementById("orderType").addEventListener("change", renderCart);
  document.getElementById("zoneSelect").addEventListener("change", renderCart);
  document.getElementById("placeOrderBtn").addEventListener("click", placeOrder);
  document.getElementById("whatsBtn").addEventListener("click", orderByWhatsApp);
  document.getElementById("trackBtn").addEventListener("click", trackOrder);
}
