// ============================================================
// admin.js — Admin panel and dashboard only (Arabic UI).
// Tabs: dashboard, orders, menu, offers, reviews, reports,
// zones, content (CMS) and settings.
// ============================================================
let adminAuthed = false;
let adminTab = "dashboard";
let orderFilter = "all";
let lastSeenCount = 0;
let soundOn = true;
let deleteArm = {};

// ---- Login / PIN ------------------------------------------------

// Try to log in with the entered PIN (lockout after 5 failures)
async function adminLogin() {
  const db = getDB();
  const msg = document.getElementById("pinMsg");
  if (Date.now() < db.lockUntil) { msg.textContent = "الدخول مقفول مؤقتًا، حاول بعد شوية."; return; }
  const ok = await verifyPin(document.getElementById("pinInput").value);
  if (!ok) {
    db.failedPins += 1;
    if (db.failedPins >= 5) { db.lockUntil = Date.now() + 15 * 60 * 1000; db.failedPins = 0; msg.textContent = "اتقفل الدخول ١٥ دقيقة بعد ٥ محاولات غلط."; }
    else msg.textContent = "الرقم السري غلط.";
    saveDB(); return;
  }
  db.failedPins = 0; saveDB();
  adminAuthed = true;
  document.getElementById("pinGate").style.display = "none";
  document.getElementById("adminBody").style.display = "";
  if (db.pin.mustChange) {
    switchTab("settings");
    document.getElementById("pinChangeMsg").textContent = "لازم تغيّر الرقم السري الافتراضي (1234) دلوقتي.";
  } else switchTab("dashboard");
  lastSeenCount = db.orders.filter(o => !o.seen).length;
}

// Log out of the admin panel
function adminLogout() {
  adminAuthed = false;
  document.getElementById("adminBody").style.display = "none";
  document.getElementById("pinGate").style.display = "";
  document.getElementById("pinInput").value = "";
  closeAdmin();
}

// Open the admin overlay
function openAdmin() { document.getElementById("adminPanel").classList.add("open"); }

// Close the admin overlay
function closeAdmin() { document.getElementById("adminPanel").classList.remove("open"); }

// Change the admin PIN from the settings tab
async function changePin() {
  const db = getDB();
  const newPin = document.getElementById("newPin").value.trim();
  const msg = document.getElementById("pinChangeMsg");
  if (!/^\d{4,8}$/.test(newPin)) { msg.textContent = "الرقم السري لازم يكون من ٤ لـ٨ أرقام."; return; }
  const hashed = await hashPin(newPin);
  db.pin = { salt: hashed.salt, hash: hashed.hash, mustChange: false };
  saveDB();
  document.getElementById("newPin").value = "";
  msg.textContent = "اتغيّر الرقم السري بنجاح.";
}

// Switch between admin tabs
function switchTab(tab) {
  adminTab = tab;
  document.querySelectorAll(".admin-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".admin-page").forEach(p => p.style.display = p.id === "page-" + tab ? "" : "none");
  ({ dashboard: renderDashboard, orders: renderOrders, menu: renderAdminMenu, offers: renderAdminOffers, reviews: renderAdminReviews, reports: renderReports, zones: renderAdminZones, content: renderCMS, settings: renderSettings })[tab]();
}

// ---- Dashboard --------------------------------------------------

// Render dashboard stats and latest orders
function renderDashboard() {
  const db = getDB();
  const today = new Date().toDateString();
  const todays = db.orders.filter(o => new Date(o.date).toDateString() === today && o.status !== "cancelled");
  document.getElementById("statToday").textContent = formatNum(todays.length);
  document.getElementById("statPending").textContent = formatNum(db.orders.filter(o => o.status === "new" || o.status === "preparing").length);
  document.getElementById("statRevenue").textContent = formatPrice(todays.reduce((s, o) => s + o.total, 0));
  const counts = {};
  todays.forEach(o => o.items.forEach(i => counts[i.nameAr] = (counts[i.nameAr] || 0) + i.qty));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  document.getElementById("statTop").textContent = top ? top[0] : "—";
  document.getElementById("shopToggle").checked = db.shopOpen;
  document.getElementById("closeReason").value = db.closeReason || "";
  document.getElementById("latestOrders").innerHTML = db.orders.slice(0, 5).map(orderRowHtml).join("") || `<p class="empty-note">مفيش طلبات لسه.</p>`;
  wireOrderRows(document.getElementById("latestOrders"));
}

// Toggle the shop open/closed with an optional reason
function toggleShop() {
  const db = getDB();
  db.shopOpen = document.getElementById("shopToggle").checked;
  db.closeReason = document.getElementById("closeReason").value.trim();
  saveDB();
  renderShopState();
}

// Create a clearly-marked demo order for testing
function createDemoOrder() {
  const db = getDB();
  const item = db.menu.items[0];
  const order = { number: nextOrderNumber() + " (تجريبي)", date: new Date().toISOString(), status: "new", seen: false, rating: 0, demo: true, customer: { name: "عميل تجريبي", phone: "01000000000", address: "", notes: "" }, type: "pickup", zone: "", items: [{ itemId: item.id, nameAr: item.nameAr, nameEn: item.nameEn, extras: [], qty: 1, note: "", total: item.price }], subtotal: item.price, discount: 0, promoCode: "", fee: 0, prepMinutes: CONFIG.prepMinutes, total: item.price };
  db.orders.unshift(order); saveDB(); renderDashboard(); updateBadge();
}

// ---- Orders -----------------------------------------------------

// One order row (used in dashboard + orders tab)
function orderRowHtml(o) {
  return `<div class="order-row ${o.seen ? "" : "unseen"}" data-order="${o.number}">
    <span><strong>${o.number}</strong></span><span>${o.customer.name}</span>
    <span>${formatPrice(o.total)}</span><span class="status st-${o.status}">${statusAr(o.status)}</span>
    <span>${new Date(o.date).toLocaleTimeString("ar-EG")}</span></div>`;
}

// Arabic name of an order status
function statusAr(s) { return { new: "جديد", preparing: "قيد التحضير", ready: "جاهز", done: "تم", cancelled: "ملغي" }[s]; }

// Render the orders list with the status filter
function renderOrders() {
  const db = getDB();
  const list = db.orders.filter(o => orderFilter === "all" || o.status === orderFilter);
  const box = document.getElementById("ordersList");
  box.innerHTML = list.map(orderRowHtml).join("") || `<p class="empty-note">مفيش طلبات بالحالة دي.</p>`;
  wireOrderRows(box);
  document.getElementById("orderDetail").innerHTML = "";
}

// Clicking a row opens the order details and marks it seen
function wireOrderRows(box) {
  box.querySelectorAll("[data-order]").forEach(row => row.addEventListener("click", () => {
    const order = getDB().orders.find(o => o.number === row.dataset.order);
    order.seen = true; saveDB(); updateBadge();
    showOrderDetail(order);
    if (adminTab === "dashboard") renderDashboard();
  }));
}

// Show full order details with status buttons and actions
function showOrderDetail(o) {
  const box = document.getElementById("orderDetail");
  const itemsHtml = o.items.map(i => `<div>${i.nameAr} × ${formatNum(i.qty)} — ${formatPrice(i.total)}${i.extras.length ? `<small> + ${i.extras.map(e => e.nameAr).join("، ")}</small>` : ""}${i.note ? `<small>ملحوظة: ${i.note}</small>` : ""}</div>`).join("");
  box.innerHTML = `<div class="detail-card">
    <h4>طلب ${o.number}</h4>
    <p>${o.customer.name} — <span dir="ltr">${o.customer.phone}</span></p>
    <p>${o.type === "delivery" ? "توصيل" : "استلام"} ${o.zone ? "— " + o.zone : ""} ${o.customer.address ? "— " + o.customer.address : ""}</p>
    ${o.customer.notes ? `<p>ملاحظات: ${o.customer.notes}</p>` : ""}
    ${itemsHtml}
    <p>فرعي: ${formatPrice(o.subtotal)} | خصم: ${formatPrice(o.discount)} | توصيل: ${formatPrice(o.fee)} | <strong>إجمالي: ${formatPrice(o.total)}</strong></p>
    ${o.rating ? `<p>تقييم العميل: ${formatNum(o.rating)} من ٥ ★</p>` : ""}
    <div class="row-wrap">${["new", "preparing", "ready", "done", "cancelled"].map(s => `<button class="btn ${o.status === s ? "btn-main" : "btn-ghost"}" data-status="${s}">${statusAr(s)}</button>`).join("")}</div>
    <div class="row-wrap">
      <label>وقت التحضير (دقيقة) <input type="number" id="prepOverride" value="${o.prepMinutes}" min="5"></label>
      <button class="btn btn-ghost" id="prepSave">حفظ الوقت</button>
      <button class="btn btn-ghost" id="printReceipt">طباعة إيصال</button>
      <button class="btn btn-danger" id="deleteOrder">${deleteArm[o.number] ? "متأكد؟ دوس تاني للحذف" : "حذف الطلب"}</button>
    </div></div>`;
  box.querySelectorAll("[data-status]").forEach(b => b.addEventListener("click", () => { o.status = b.dataset.status; saveDB(); renderOrders(); showOrderDetail(o); }));
  box.querySelector("#prepSave").addEventListener("click", () => { o.prepMinutes = Number(box.querySelector("#prepOverride").value) || CONFIG.prepMinutes; saveDB(); showToast("اتحفظ وقت التحضير"); });
  box.querySelector("#printReceipt").addEventListener("click", () => printReceipt(o));
  box.querySelector("#deleteOrder").addEventListener("click", () => {
    if (!deleteArm[o.number]) { deleteArm[o.number] = true; showOrderDetail(o); return; }
    const db = getDB(); db.orders = db.orders.filter(x => x.number !== o.number); saveDB(); delete deleteArm[o.number]; renderOrders(); updateBadge();
  });
}

// Print a simple receipt for an order
function printReceipt(o) {
  const win = window.open("", "_blank");
  win.document.write(`<html dir="rtl" lang="ar"><head><title>إيصال ${o.number}</title></head><body style="font-family:sans-serif">
    <h2>رزق عالسريع — ${o.number}</h2><p>${o.customer.name} — ${o.customer.phone}</p>
    ${o.items.map(i => `<p>${i.nameAr} × ${i.qty} — ${i.total} ج</p>`).join("")}
    <p>خصم: ${o.discount} ج | توصيل: ${o.fee} ج</p><h3>الإجمالي: ${o.total} ج</h3></body></html>`);
  win.document.close(); win.print();
}

// ---- Menu management ---------------------------------------------

// Move an entry up or down inside an array, then save
function moveInArray(arr, index, dir) {
  const target = index + dir;
  if (target < 0 || target >= arr.length) return;
  const tmp = arr[index]; arr[index] = arr[target]; arr[target] = tmp;
  saveDB();
}

// Render menu items + extras editors
function renderAdminMenu() {
  const db = getDB();
  document.getElementById("adminItems").innerHTML = db.menu.items.map((item, i) => `
    <div class="edit-row">
      <img src="${item.img}" alt="">
      <div class="edit-main"><strong>${item.nameAr}</strong><small>${item.nameEn} — ${formatPrice(item.price)}</small></div>
      <label><input type="checkbox" data-f="available" data-i="${i}" ${item.available ? "checked" : ""}> متوفر</label>
      <label><input type="checkbox" data-f="featured" data-i="${i}" ${item.featured ? "checked" : ""}> مميز</label>
      <label><input type="checkbox" data-f="hidden" data-i="${i}" ${item.hidden ? "checked" : ""}> مخفي</label>
      <button class="icon-btn" data-move="-1" data-i="${i}">↑</button>
      <button class="icon-btn" data-move="1" data-i="${i}">↓</button>
      <button class="btn btn-ghost" data-edit="${i}">تعديل</button>
      <button class="btn btn-danger" data-del="${i}">${deleteArm["item" + i] ? "متأكد؟" : "حذف"}</button>
    </div>`).join("");
  const box = document.getElementById("adminItems");
  box.querySelectorAll("input[data-f]").forEach(cb => cb.addEventListener("change", () => { db.menu.items[Number(cb.dataset.i)][cb.dataset.f] = cb.checked; saveDB(); }));
  box.querySelectorAll("[data-move]").forEach(b => b.addEventListener("click", () => { moveInArray(db.menu.items, Number(b.dataset.i), Number(b.dataset.move)); renderAdminMenu(); }));
  box.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => fillItemForm(Number(b.dataset.edit))));
  box.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    const i = Number(b.dataset.del);
    if (!deleteArm["item" + i]) { deleteArm["item" + i] = true; renderAdminMenu(); return; }
    db.menu.items.splice(i, 1); delete deleteArm["item" + i]; saveDB(); renderAdminMenu();
  }));
  document.getElementById("adminExtras").innerHTML = db.menu.extras.map((e, i) => `
    <div class="edit-row"><div class="edit-main"><strong>${e.nameAr}</strong><small>${formatPrice(e.price)}</small></div>
    <label><input type="checkbox" data-ef="available" data-i="${i}" ${e.available ? "checked" : ""}> متوفر</label>
    <label><input type="checkbox" data-ef="hidden" data-i="${i}" ${e.hidden ? "checked" : ""}> مخفي</label>
    <button class="icon-btn" data-emove="-1" data-i="${i}">↑</button>
    <button class="icon-btn" data-emove="1" data-i="${i}">↓</button>
    <button class="btn btn-danger" data-edel="${i}">${deleteArm["extra" + i] ? "متأكد؟" : "حذف"}</button></div>`).join("");
  const ebox = document.getElementById("adminExtras");
  ebox.querySelectorAll("input[data-ef]").forEach(cb => cb.addEventListener("change", () => { db.menu.extras[Number(cb.dataset.i)][cb.dataset.ef] = cb.checked; saveDB(); }));
  ebox.querySelectorAll("[data-emove]").forEach(b => b.addEventListener("click", () => { moveInArray(db.menu.extras, Number(b.dataset.i), Number(b.dataset.emove)); renderAdminMenu(); }));
  ebox.querySelectorAll("[data-edel]").forEach(b => b.addEventListener("click", () => {
    const i = Number(b.dataset.edel);
    if (!deleteArm["extra" + i]) { deleteArm["extra" + i] = true; renderAdminMenu(); return; }
    db.menu.extras.splice(i, 1); delete deleteArm["extra" + i]; saveDB(); renderAdminMenu();
  }));
  const catSel = document.getElementById("itemCat");
  catSel.innerHTML = db.menu.categories.map(c => `<option value="${c.id}">${c.nameAr}</option>`).join("");
  const imgSel = document.getElementById("itemImg");
  imgSel.innerHTML = uniqueImages().map(src => `<option value="${src}">${src.split("/").pop()}</option>`).join("");
}

// All image paths already used in the project (for pickers)
function uniqueImages() {
  const set = new Set();
  getDB().menu.items.forEach(i => set.add(i.img));
  for (let n = 1; n <= 30; n++) set.add("assets/images/poster-" + String(n).padStart(2, "0") + ".jpg");
  return Array.from(set);
}

// Fill the item form for editing an existing item
function fillItemForm(i) {
  const item = getDB().menu.items[i];
  document.getElementById("itemIndex").value = i;
  document.getElementById("itemNameAr").value = item.nameAr;
  document.getElementById("itemNameEn").value = item.nameEn;
  document.getElementById("itemPrice").value = item.price;
  document.getElementById("itemCat").value = item.cat;
  document.getElementById("itemImg").value = item.img;
  document.getElementById("itemDescAr").value = item.descAr;
  document.getElementById("itemDescEn").value = item.descEn;
  document.getElementById("itemFormTitle").textContent = "تعديل: " + item.nameAr;
}

// Read an uploaded image file as a data URL and run a callback
function readImageFile(input, done) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => done(reader.result);
  reader.readAsDataURL(file);
}

// Save the item form (add new or update existing)
function saveItemForm() {
  const db = getDB();
  const idx = document.getElementById("itemIndex").value;
  const data = {
    nameAr: document.getElementById("itemNameAr").value.trim(),
    nameEn: document.getElementById("itemNameEn").value.trim(),
    price: Number(document.getElementById("itemPrice").value) || 0,
    cat: document.getElementById("itemCat").value,
    img: document.getElementById("itemImg").value,
    descAr: document.getElementById("itemDescAr").value.trim(),
    descEn: document.getElementById("itemDescEn").value.trim()
  };
  if (!data.nameAr || !data.price) { showToast("اكتب اسم الصنف وسعره"); return; }
  if (idx === "") db.menu.items.push(Object.assign({ id: "item-" + Date.now(), available: true, hidden: false, featured: false }, data));
  else Object.assign(db.menu.items[Number(idx)], data);
  saveDB(); clearItemForm(); renderAdminMenu(); renderMenu();
}

// Clear the item form back to "new item" mode
function clearItemForm() {
  document.getElementById("itemIndex").value = "";
  ["itemNameAr", "itemNameEn", "itemPrice", "itemDescAr", "itemDescEn"].forEach(id => document.getElementById(id).value = "");
  document.getElementById("itemFormTitle").textContent = "صنف جديد";
}

// Add a new extra from its small form
function addExtra() {
  const nameAr = document.getElementById("extraNameAr").value.trim();
  const price = Number(document.getElementById("extraPrice").value) || 0;
  if (!nameAr || !price) { showToast("اكتب اسم الإضافة وسعرها"); return; }
  getDB().menu.extras.push({ id: "extra-" + Date.now(), nameAr: nameAr, nameEn: nameAr, price: price, available: true, hidden: false });
  saveDB(); renderAdminMenu();
}

// ---- Offers & promos ----------------------------------------------

// Render offers and promo codes editors
function renderAdminOffers() {
  const db = getDB();
  document.getElementById("adminOffers").innerHTML = db.settings.offers.map((o, i) => `
    <div class="edit-row"><img src="${o.img}" alt=""><div class="edit-main"><strong>${o.titleAr}</strong><small>${o.textAr}</small></div>
    <label><input type="checkbox" data-of="${i}" ${o.active ? "checked" : ""}> شغال</label>
    <button class="icon-btn" data-omove="-1" data-i="${i}">↑</button>
    <button class="icon-btn" data-omove="1" data-i="${i}">↓</button>
    <button class="btn btn-danger" data-odel="${i}">حذف</button></div>`).join("");
  const obox = document.getElementById("adminOffers");
  obox.querySelectorAll("input[data-of]").forEach(cb => cb.addEventListener("change", () => { db.settings.offers[Number(cb.dataset.of)].active = cb.checked; saveDB(); renderHome(); }));
  obox.querySelectorAll("[data-omove]").forEach(b => b.addEventListener("click", () => { moveInArray(db.settings.offers, Number(b.dataset.i), Number(b.dataset.omove)); renderAdminOffers(); renderHome(); }));
  obox.querySelectorAll("[data-odel]").forEach(b => b.addEventListener("click", () => { db.settings.offers.splice(Number(b.dataset.odel), 1); saveDB(); renderAdminOffers(); renderHome(); }));
  document.getElementById("offerImg").innerHTML = uniqueImages().map(src => `<option value="${src}">${src.split("/").pop()}</option>`).join("");
  document.getElementById("adminPromos").innerHTML = db.menu.promos.map((p, i) => `
    <div class="edit-row"><div class="edit-main"><strong dir="ltr">${p.code}</strong><small>${p.type === "percent" ? formatNum(p.value) + "٪" : formatPrice(p.value)} — حد أدنى ${formatPrice(p.minOrder || 0)} ${p.expiry ? "— ينتهي " + p.expiry : ""}</small></div>
    <label><input type="checkbox" data-pf="${i}" ${p.active ? "checked" : ""}> شغال</label>
    <button class="btn btn-danger" data-pdel="${i}">حذف</button></div>`).join("");
  const pbox = document.getElementById("adminPromos");
  pbox.querySelectorAll("input[data-pf]").forEach(cb => cb.addEventListener("change", () => { db.menu.promos[Number(cb.dataset.pf)].active = cb.checked; saveDB(); }));
  pbox.querySelectorAll("[data-pdel]").forEach(b => b.addEventListener("click", () => { db.menu.promos.splice(Number(b.dataset.pdel), 1); saveDB(); renderAdminOffers(); }));
}

// Add a new homepage offer
function addOffer() {
  const titleAr = document.getElementById("offerTitle").value.trim();
  if (!titleAr) { showToast("اكتب عنوان العرض"); return; }
  getDB().settings.offers.push({ titleAr: titleAr, textAr: document.getElementById("offerText").value.trim(), img: document.getElementById("offerImg").value, active: true });
  saveDB(); renderAdminOffers(); renderHome();
}

// Add a new promo code
function addPromo() {
  const code = document.getElementById("promoCode").value.trim().toUpperCase();
  const value = Number(document.getElementById("promoValue").value) || 0;
  if (!code || !value) { showToast("اكتب الكود وقيمته"); return; }
  getDB().menu.promos.push({ code: code, type: document.getElementById("promoType").value, value: value, minOrder: Number(document.getElementById("promoMin").value) || 0, expiry: document.getElementById("promoExpiry").value, active: true });
  saveDB(); renderAdminOffers();
}

// ---- Reviews ------------------------------------------------------

// Render customer reviews and order ratings
function renderAdminReviews() {
  const db = getDB();
  document.getElementById("adminReviews").innerHTML = db.settings.reviews.map((r, i) => `
    <div class="edit-row"><div class="edit-main"><strong>${r.name}</strong><small>${"★".repeat(r.stars)} — ${r.text}</small></div>
    <label><input type="checkbox" data-rf="featured" data-i="${i}" ${r.featured ? "checked" : ""}> مميز</label>
    <label><input type="checkbox" data-rf="hidden" data-i="${i}" ${r.hidden ? "checked" : ""}> مخفي</label>
    <button class="btn btn-danger" data-rdel="${i}">حذف</button></div>`).join("") || `<p class="empty-note">مفيش آراء.</p>`;
  const box = document.getElementById("adminReviews");
  box.querySelectorAll("input[data-rf]").forEach(cb => cb.addEventListener("change", () => { db.settings.reviews[Number(cb.dataset.i)][cb.dataset.rf] = cb.checked; saveDB(); renderHome(); }));
  box.querySelectorAll("[data-rdel]").forEach(b => b.addEventListener("click", () => { db.settings.reviews.splice(Number(b.dataset.rdel), 1); saveDB(); renderAdminReviews(); renderHome(); }));
  document.getElementById("adminRatings").innerHTML = db.orders.filter(o => o.rating).map(o =>
    `<div class="edit-row"><div class="edit-main"><strong>${o.customer.name}</strong><small>طلب ${o.number} — ${formatNum(o.rating)} من ٥ ★</small></div></div>`).join("") || `<p class="empty-note">مفيش تقييمات طلبات.</p>`;
}

// ---- Reports --------------------------------------------------------

// Render sales report for a number of days + CSV export
function renderReports(days) {
  days = days || 7;
  const db = getDB();
  const since = Date.now() - days * 86400000;
  const orders = db.orders.filter(o => new Date(o.date).getTime() >= since && o.status !== "cancelled");
  const perItem = {};
  orders.forEach(o => o.items.forEach(i => {
    if (!perItem[i.nameAr]) perItem[i.nameAr] = { qty: 0, rev: 0 };
    perItem[i.nameAr].qty += i.qty; perItem[i.nameAr].rev += i.total;
  }));
  const rows = Object.entries(perItem).sort((a, b) => b[1].rev - a[1].rev);
  document.getElementById("reportSummary").innerHTML =
    `<p>عدد الطلبات: <strong>${formatNum(orders.length)}</strong> — الإيراد: <strong>${formatPrice(orders.reduce((s, o) => s + o.total, 0))}</strong> — أصناف مباعة: <strong>${formatNum(orders.reduce((s, o) => s + o.items.reduce((x, i) => x + i.qty, 0), 0))}</strong></p>`;
  document.getElementById("reportTable").innerHTML = rows.map(r => `<div class="edit-row"><div class="edit-main"><strong>${r[0]}</strong><small>الكمية: ${formatNum(r[1].qty)} — الإيراد: ${formatPrice(r[1].rev)}</small></div></div>`).join("") || `<p class="empty-note">مفيش مبيعات في الفترة دي.</p>`;
  document.getElementById("csvBtn").onclick = () => downloadCSV(rows);
}

// Download the report rows as a CSV file (opens in Excel)
function downloadCSV(rows) {
  const csv = "﻿الصنف,الكمية,الإيراد\n" + rows.map(r => `"${r[0]}",${r[1].qty},${r[1].rev}`).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob); link.download = "rezk-report.csv"; link.click();
  URL.revokeObjectURL(link.href);
}

// ---- Zones -----------------------------------------------------------

// Render delivery zones editor
function renderAdminZones() {
  const db = getDB();
  document.getElementById("adminZones").innerHTML = db.menu.zones.map((z, i) => `
    <div class="edit-row"><div class="edit-main"><strong>${z.nameAr}</strong><small>${formatPrice(z.fee)}</small></div>
    <label><input type="checkbox" data-zf="${i}" ${z.active ? "checked" : ""}> شغالة</label>
    <button class="icon-btn" data-zmove="-1" data-i="${i}">↑</button>
    <button class="icon-btn" data-zmove="1" data-i="${i}">↓</button>
    <button class="btn btn-danger" data-zdel="${i}">حذف</button></div>`).join("");
  const box = document.getElementById("adminZones");
  box.querySelectorAll("input[data-zf]").forEach(cb => cb.addEventListener("change", () => { db.menu.zones[Number(cb.dataset.zf)].active = cb.checked; saveDB(); renderZones(); }));
  box.querySelectorAll("[data-zmove]").forEach(b => b.addEventListener("click", () => { moveInArray(db.menu.zones, Number(b.dataset.i), Number(b.dataset.zmove)); renderAdminZones(); }));
  box.querySelectorAll("[data-zdel]").forEach(b => b.addEventListener("click", () => { db.menu.zones.splice(Number(b.dataset.zdel), 1); saveDB(); renderAdminZones(); renderZones(); }));
}

// Add a new delivery zone
function addZone() {
  const nameAr = document.getElementById("zoneNameAr").value.trim();
  const fee = Number(document.getElementById("zoneFee").value) || 0;
  if (!nameAr) { showToast("اكتب اسم المنطقة"); return; }
  getDB().menu.zones.push({ id: "zone-" + Date.now(), nameAr: nameAr, nameEn: nameAr, fee: fee, active: true });
  saveDB(); renderAdminZones(); renderZones();
}

// ---- CMS (content management) ----------------------------------------

// Render the full CMS form from current settings
function renderCMS() {
  const s = getDB().settings;
  document.querySelectorAll("[data-section-toggle]").forEach(cb => {
    cb.checked = !!s.sections[cb.dataset.sectionToggle];
    cb.onchange = () => { s.sections[cb.dataset.sectionToggle] = cb.checked; saveDB(); renderHome(); };
  });
  setVal("cmsHeroAr", s.heroTitleAr); setVal("cmsHeroEn", s.heroTitleEn);
  setVal("cmsHeroSubAr", s.heroSubAr); setVal("cmsHeroSubEn", s.heroSubEn);
  setVal("cmsMarquee", s.marqueeAr);
  setVal("cmsAboutAr", s.aboutAr); setVal("cmsAboutEn", s.aboutEn);
  setVal("cmsTermsAr", s.termsAr); setVal("cmsTermsEn", s.termsEn);
  ["brown", "orange", "gold", "cream"].forEach(k => {
    const input = document.getElementById("color-" + k);
    if (input) input.value = CONFIG.colors[k];
  });
  document.getElementById("cmsWhy").innerHTML = s.whyItems.map((w, i) =>
    `<div class="edit-row"><div class="edit-main"><strong>${w.titleAr}</strong><small>${w.textAr}</small></div>
     <button class="btn btn-danger" data-wdel="${i}">حذف</button></div>`).join("");
  document.querySelectorAll("[data-wdel]").forEach(b => b.addEventListener("click", () => { s.whyItems.splice(Number(b.dataset.wdel), 1); saveDB(); renderCMS(); renderHome(); }));
  document.getElementById("cmsFaq").innerHTML = s.faq.map((f, i) =>
    `<div class="edit-row"><div class="edit-main"><strong>${f.qAr}</strong><small>${f.aAr}</small></div>
     <button class="btn btn-danger" data-fdel="${i}">حذف</button></div>`).join("");
  document.querySelectorAll("[data-fdel]").forEach(b => b.addEventListener("click", () => { s.faq.splice(Number(b.dataset.fdel), 1); saveDB(); renderCMS(); renderHome(); }));
  document.getElementById("cmsGallery").innerHTML = galleryList().map((src, i) =>
    `<div class="edit-row"><img src="${src}" alt=""><div class="edit-main"><small>${src}</small></div>
     <button class="icon-btn" data-gmove="-1" data-i="${i}">↑</button>
     <button class="icon-btn" data-gmove="1" data-i="${i}">↓</button>
     <button class="btn btn-danger" data-gdel="${i}">حذف</button></div>`).join("");
  const gbox = document.getElementById("cmsGallery");
  gbox.querySelectorAll("[data-gmove]").forEach(b => b.addEventListener("click", () => { const g = galleryList(); moveInArray(g, Number(b.dataset.i), Number(b.dataset.gmove)); getDB().settings.gallery = g; saveDB(); renderCMS(); renderHome(); }));
  gbox.querySelectorAll("[data-gdel]").forEach(b => b.addEventListener("click", () => { const g = galleryList(); g.splice(Number(b.dataset.gdel), 1); getDB().settings.gallery = g; saveDB(); renderCMS(); renderHome(); }));
}

// Helper: set an input value if it exists
function setVal(id, value) { const el = document.getElementById(id); if (el) el.value = value || ""; }

// Helper: read an input value
function getVal(id) { return document.getElementById(id).value; }

// The gallery image list (custom order or the default 30 posters)
function galleryList() {
  const s = getDB().settings;
  if (s.gallery && s.gallery.length) return s.gallery;
  const list = [];
  for (let n = 1; n <= 30; n++) list.push("assets/images/poster-" + String(n).padStart(2, "0") + ".jpg");
  list.push("assets/images/menu-real.jpg");
  return list;
}

// Save all CMS text fields
function saveCMSTexts() {
  const s = getDB().settings;
  s.heroTitleAr = getVal("cmsHeroAr"); s.heroTitleEn = getVal("cmsHeroEn");
  s.heroSubAr = getVal("cmsHeroSubAr"); s.heroSubEn = getVal("cmsHeroSubEn");
  s.marqueeAr = getVal("cmsMarquee");
  s.aboutAr = getVal("cmsAboutAr"); s.aboutEn = getVal("cmsAboutEn");
  s.termsAr = getVal("cmsTermsAr"); s.termsEn = getVal("cmsTermsEn");
  saveDB(); renderHome(); showToast("اتحفظ المحتوى");
}

// Add a "why Rezk" item from the CMS form
function addWhy() {
  const titleAr = getVal("whyTitleAr").trim();
  if (!titleAr) { showToast("اكتب عنوان الميزة"); return; }
  getDB().settings.whyItems.push({ titleAr: titleAr, textAr: getVal("whyTextAr"), titleEn: titleAr, textEn: getVal("whyTextAr") });
  saveDB(); renderCMS(); renderHome();
}

// Add an FAQ entry from the CMS form
function addFaq() {
  const qAr = getVal("faqQAr").trim();
  if (!qAr) { showToast("اكتب السؤال"); return; }
  getDB().settings.faq.push({ qAr: qAr, aAr: getVal("faqAAr"), qEn: qAr, aEn: getVal("faqAAr") });
  saveDB(); renderCMS(); renderHome();
}

// Apply brand colors picked in the CMS (stored as CSS variables)
function applyColors() {
  ["brown", "orange", "gold", "cream"].forEach(k => {
    const input = document.getElementById("color-" + k);
    if (input) CONFIG.colors[k] = input.value;
  });
  getDB().settings.colors = Object.assign({}, CONFIG.colors);
  saveDB(); applyTheme(); showToast("اتحفظت الألوان");
}

// Restore the default brand colors
function resetColors() {
  getDB().settings.colors = null; saveDB();
  CONFIG.colors = { brown: "#2b1a12", brownDark: "#1d110a", orange: "#e85d04", orangeText: "#b84a06", gold: "#f2a007", cream: "#fdf6ec", ink: "#241611" };
  applyTheme(); renderCMS();
}

// Restore ALL content/data defaults (two-step confirm)
async function restoreDefaults(btn) {
  if (!btn.dataset.armed) { btn.dataset.armed = "1"; btn.textContent = "متأكد؟ دوس تاني للاستعادة الكاملة"; return; }
  const pin = getDB().pin;
  await resetDB();
  getDB().pin = pin; saveDB(); // keep the changed PIN
  btn.dataset.armed = ""; btn.textContent = "استعادة كل المحتوى الافتراضي";
  renderHome(); renderMenu(); renderCategories(); renderZones(); renderCMS();
  showToast("اتعملت استعادة الافتراضي");
}

// ---- Settings -----------------------------------------------------------

// Render the settings form from CONFIG + current shop state
function renderSettings() {
  setVal("setPhone1", CONFIG.phone1); setVal("setPhone2", CONFIG.phone2);
  setVal("setWhatsapp", CONFIG.whatsapp); setVal("setFacebook", CONFIG.facebook);
  setVal("setFee", CONFIG.deliveryFee); setVal("setFreeOver", CONFIG.freeDeliveryOver);
  setVal("setHours", CONFIG.openingHours); setVal("setPrep", CONFIG.prepMinutes);
  setVal("setAddressAr", CONFIG.addressAr);
}

// Save the settings form into CONFIG (persisted inside the DB)
function saveSettings() {
  CONFIG.phone1 = getVal("setPhone1"); CONFIG.phone2 = getVal("setPhone2");
  CONFIG.whatsapp = getVal("setWhatsapp").replace(/\D/g, "");
  CONFIG.facebook = getVal("setFacebook");
  CONFIG.deliveryFee = Number(getVal("setFee")) || 0;
  CONFIG.freeDeliveryOver = Number(getVal("setFreeOver")) || 0;
  CONFIG.openingHours = getVal("setHours");
  CONFIG.prepMinutes = Number(getVal("setPrep")) || 30;
  CONFIG.addressAr = getVal("setAddressAr");
  getDB().settings.config = Object.assign({}, CONFIG);
  saveDB(); renderHome(); renderCart(); showToast("اتحفظت الإعدادات");
}

// ---- New order alert ------------------------------------------------------

// Update the unseen-orders badge on the orders tab
function updateBadge() {
  const count = getDB().orders.filter(o => !o.seen).length;
  const badge = document.getElementById("ordersBadge");
  badge.textContent = formatNum(count);
  badge.style.display = count ? "" : "none";
  const banner = document.getElementById("newOrderBanner");
  if (count > lastSeenCount && adminAuthed) {
    banner.style.display = "";
    if (soundOn) beep();
  }
  lastSeenCount = count;
}

// Play a short alert beep using WebAudio (no audio file needed)
function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 880; gain.gain.value = 0.15;
    osc.start(); osc.stop(ctx.currentTime + 0.35);
  } catch (e) { /* audio not available */ }
}

// Wire up all admin buttons (called once)
function initAdmin() {
  document.getElementById("adminLink").addEventListener("click", e => { e.preventDefault(); openAdmin(); });
  document.getElementById("adminClose").addEventListener("click", closeAdmin);
  document.getElementById("pinBtn").addEventListener("click", adminLogin);
  document.getElementById("logoutBtn").addEventListener("click", adminLogout);
  document.getElementById("changePinBtn").addEventListener("click", changePin);
  document.querySelectorAll(".admin-tab").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  document.getElementById("shopToggle").addEventListener("change", toggleShop);
  document.getElementById("closeReason").addEventListener("change", toggleShop);
  document.getElementById("demoOrderBtn").addEventListener("click", createDemoOrder);
  document.getElementById("exportBtn").addEventListener("click", exportDB);
  document.getElementById("exportBtn2").addEventListener("click", exportDB);
  document.querySelectorAll("[data-ofilter]").forEach(b => b.addEventListener("click", () => { orderFilter = b.dataset.ofilter; renderOrders(); }));
  document.getElementById("itemSaveBtn").addEventListener("click", saveItemForm);
  document.getElementById("itemClearBtn").addEventListener("click", clearItemForm);
  document.getElementById("extraAddBtn").addEventListener("click", addExtra);
  document.getElementById("offerAddBtn").addEventListener("click", addOffer);
  document.getElementById("promoAddBtn").addEventListener("click", addPromo);
  document.getElementById("zoneAddBtn").addEventListener("click", addZone);
  document.querySelectorAll("[data-rdays]").forEach(b => b.addEventListener("click", () => renderReports(Number(b.dataset.rdays))));
  document.getElementById("cmsSaveBtn").addEventListener("click", saveCMSTexts);
  document.getElementById("whyAddBtn").addEventListener("click", addWhy);
  document.getElementById("faqAddBtn").addEventListener("click", addFaq);
  document.getElementById("colorsSaveBtn").addEventListener("click", applyColors);
  document.getElementById("colorsResetBtn").addEventListener("click", resetColors);
  document.getElementById("restoreBtn").addEventListener("click", e => restoreDefaults(e.target));
  document.getElementById("settingsSaveBtn").addEventListener("click", saveSettings);
  document.getElementById("soundToggle").addEventListener("click", () => { soundOn = !soundOn; document.getElementById("soundToggle").textContent = soundOn ? "الصوت: شغال" : "الصوت: صامت"; });
  document.getElementById("previewBtn").addEventListener("click", () => window.open("index.html", "_blank"));
  document.getElementById("newOrderBanner").addEventListener("click", () => { document.getElementById("newOrderBanner").style.display = "none"; switchTab("orders"); });
  document.getElementById("itemUpload").addEventListener("change", e => readImageFile(e.target, url => {
    const sel = document.getElementById("itemImg");
    const opt = document.createElement("option"); opt.value = url; opt.textContent = "صورة مرفوعة"; sel.appendChild(opt); sel.value = url;
  }));
  document.getElementById("offerUpload").addEventListener("change", e => readImageFile(e.target, url => {
    const sel = document.getElementById("offerImg");
    const opt = document.createElement("option"); opt.value = url; opt.textContent = "صورة مرفوعة"; sel.appendChild(opt); sel.value = url;
  }));
  document.getElementById("galleryUpload").addEventListener("change", e => readImageFile(e.target, url => {
    const g = galleryList(); g.push(url); getDB().settings.gallery = g; saveDB(); renderCMS(); renderHome();
  }));
  setInterval(() => { if (adminAuthed) updateBadge(); }, 5000);
}
