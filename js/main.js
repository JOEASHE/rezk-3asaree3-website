// ============================================================
// main.js — Starts the site and connects everything: language,
// theme, homepage sections, gallery, reviews and PWA install.
// ============================================================
let lang = localStorage.getItem("rezk_lang") || "ar";

// All UI texts in Arabic and English
const TEXTS = {
  ar: { add: "أضف", unavailable: "غير متوفر", noResults: "مفيش نتائج مطابقة.", added: "اتضاف للسلة", cartEmpty: "بوكسك فاضي.", remove: "حذف", promoBad: "الكود مش صحيح أو منتهي.", promoMin: "الكود محتاج حد أدنى أعلى للطلب.", promoOk: "اتطبق الخصم!", closedNow: "المطعم قافل دلوقتي.", fillData: "اكتب الاسم ورقم الموبايل.", orderDone: "تم استلام طلبك! رقم الطلب:", notFound: "مش لاقيين الطلب ده.", stNew: "جديد", stPreparing: "قيد التحضير", stReady: "جاهز", stDone: "تم", stCancelled: "ملغي", youRated: "قيّمت طلبك", prepAbout: "جاهز خلال حوالي", minutes: "دقيقة", total: "الإجمالي" },
  en: { add: "Add", unavailable: "Unavailable", noResults: "No matching results.", added: "Added to cart", cartEmpty: "Your box is empty.", remove: "Remove", promoBad: "Invalid or expired code.", promoMin: "This code needs a higher minimum order.", promoOk: "Discount applied!", closedNow: "The restaurant is closed now.", fillData: "Enter your name and phone number.", orderDone: "Order received! Order number:", notFound: "Order not found.", stNew: "New", stPreparing: "Preparing", stReady: "Ready", stDone: "Done", stCancelled: "Cancelled", youRated: "You rated", prepAbout: "Ready in about", minutes: "minutes", total: "Total" }
};

// Translate a UI text key
function t(key) { return TEXTS[lang][key] || key; }

// Pick the Arabic or English version of a text
function pick(ar, en) { return lang === "ar" ? (ar || en || "") : (en || ar || ""); }

// Format a number: Eastern Arabic digits in Arabic, Western in English
function formatNum(n) {
  const str = String(n);
  return lang === "ar" ? str.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]) : str;
}

// Format a price with currency (e.g. ٤٥جـ / 45 EGP)
function formatPrice(n) {
  return lang === "ar" ? formatNum(n) + CONFIG.currencyAr : n + " " + CONFIG.currencyEn;
}

// Show a small toast message at the bottom
function showToast(text) {
  const toast = document.getElementById("toast");
  toast.textContent = text;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2500);
}

// Apply brand colors as CSS variables on :root
function applyTheme() {
  const root = document.documentElement.style;
  root.setProperty("--brown", CONFIG.colors.brown);
  root.setProperty("--brown-dark", CONFIG.colors.brownDark);
  root.setProperty("--orange", CONFIG.colors.orange);
  root.setProperty("--orange-text", CONFIG.colors.orangeText);
  root.setProperty("--gold", CONFIG.colors.gold);
  root.setProperty("--cream", CONFIG.colors.cream);
  root.setProperty("--ink", CONFIG.colors.ink);
}

// Show or hide a homepage section based on CMS settings
function sectionOn(id) {
  const s = getDB().settings;
  return !s.sections || s.sections[id] !== false;
}

// Render all homepage sections from the settings (CMS)
function renderHome() {
  const s = getDB().settings;
  const show = (id, on) => { const el = document.getElementById(id); if (el) el.style.display = on ? "" : "none"; };
  show("heroSection", sectionOn("hero")); show("marqueeSection", sectionOn("marquee"));
  show("aboutSection", sectionOn("about")); show("whySection", sectionOn("why"));
  show("offersSection", sectionOn("offers")); show("gallerySection", sectionOn("gallery"));
  show("reviewsSection", sectionOn("reviews")); show("faqSection", sectionOn("faq"));
  document.getElementById("heroTitle").textContent = pick(s.heroTitleAr, s.heroTitleEn);
  document.getElementById("heroSub").textContent = pick(s.heroSubAr, s.heroSubEn);
  document.getElementById("marqueeText").textContent = s.marqueeAr;
  document.getElementById("aboutText").textContent = pick(s.aboutAr, s.aboutEn);
  document.getElementById("whyGrid").innerHTML = s.whyItems.map(w =>
    `<div class="why-card"><h3>${pick(w.titleAr, w.titleEn)}</h3><p>${pick(w.textAr, w.textEn)}</p></div>`).join("");
  document.getElementById("offersGrid").innerHTML = s.offers.filter(o => o.active).map(o =>
    `<article class="offer-card"><img src="${o.img}" alt="${o.titleAr}" loading="lazy"><div><h3>${o.titleAr}</h3><p>${o.textAr}</p></div></article>`).join("");
  document.getElementById("galleryGrid").innerHTML = galleryList().map((src, i) =>
    `<button class="gallery-item" data-lightbox="${i}"><img src="${src}" alt="بوستر رزق عالسريع ${i + 1}" loading="lazy"></button>`).join("");
  document.querySelectorAll("[data-lightbox]").forEach(b => b.addEventListener("click", () => openLightbox(Number(b.dataset.lightbox))));
  renderReviews();
  document.getElementById("faqList").innerHTML = s.faq.map(f =>
    `<details><summary>${pick(f.qAr, f.qEn)}</summary><p>${pick(f.aAr, f.aEn)}</p></details>`).join("");
  document.getElementById("termsText").textContent = pick(s.termsAr, s.termsEn);
  document.getElementById("footAddress").textContent = pick(CONFIG.addressAr, CONFIG.addressEn);
  document.getElementById("footHours").textContent = CONFIG.openingHours;
  document.getElementById("footPhone1").textContent = CONFIG.phone1;
  document.getElementById("footPhone2").textContent = CONFIG.phone2;
  document.getElementById("footPhone1").href = "tel:" + CONFIG.phone1;
  document.getElementById("footPhone2").href = "tel:" + CONFIG.phone2;
  document.getElementById("footFacebook").href = CONFIG.facebook;
  document.getElementById("mapsLink").href = CONFIG.mapsUrl;
  document.querySelectorAll("[data-wa]").forEach(a => a.href = "https://wa.me/" + CONFIG.whatsapp);
  document.querySelectorAll("[data-call]").forEach(a => a.href = "tel:" + CONFIG.phone1);
  renderShopState();
}

// Show the closed banner when the admin closes the shop
function renderShopState() {
  const db = getDB();
  const banner = document.getElementById("closedBanner");
  banner.style.display = db.shopOpen ? "none" : "";
  document.getElementById("closedReason").textContent = db.closeReason || "";
  document.getElementById("placeOrderBtn").disabled = !db.shopOpen;
}

// Render featured + visible customer reviews
function renderReviews() {
  const s = getDB().settings;
  document.getElementById("reviewsGrid").innerHTML = s.reviews.filter(r => !r.hidden).map(r =>
    `<article class="review-card"><div class="stars-static">${"★".repeat(r.stars)}</div><p>${r.text}</p><strong>${r.name}</strong></article>`).join("");
}

// Submit the public review form (goes to the admin reviews tab)
function submitReview() {
  const name = document.getElementById("reviewName").value.trim();
  const text = document.getElementById("reviewText").value.trim();
  const stars = Number(document.getElementById("reviewStars").value);
  if (!name || !text) { showToast(t("fillData")); return; }
  getDB().settings.reviews.unshift({ name: name, text: text, stars: stars, featured: false, hidden: false });
  saveDB(); renderReviews();
  document.getElementById("reviewName").value = ""; document.getElementById("reviewText").value = "";
  showToast(lang === "ar" ? "شكرًا! رأيك وصلنا." : "Thanks! Your review was sent.");
}

// ---- Lightbox -----------------------------------------------------

let lightboxIndex = 0;

// Open the gallery lightbox at an image index
function openLightbox(i) {
  lightboxIndex = i;
  updateLightbox();
  document.getElementById("lightbox").classList.add("open");
}

// Update the lightbox image (chevrons follow RTL direction)
function updateLightbox() {
  const list = galleryList();
  document.getElementById("lightboxImg").src = list[lightboxIndex];
  document.getElementById("lightboxCount").textContent = formatNum(lightboxIndex + 1) + " / " + formatNum(list.length);
}

// Move to the previous gallery image
function lightboxPrev() { const l = galleryList(); lightboxIndex = (lightboxIndex - 1 + l.length) % l.length; updateLightbox(); }

// Move to the next gallery image
function lightboxNext() { const l = galleryList(); lightboxIndex = (lightboxIndex + 1) % l.length; updateLightbox(); }

// Close the lightbox
function closeLightbox() { document.getElementById("lightbox").classList.remove("open"); }

// ---- Language -------------------------------------------------------

// Switch the whole page between Arabic (RTL) and English (LTR)
function setLang(newLang) {
  lang = newLang;
  localStorage.setItem("rezk_lang", lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.getElementById("langBtn").textContent = lang === "ar" ? "EN" : "عربي";
  renderHome(); renderCategories(); renderMenu(); renderZones(); renderCart();
}

// ---- PWA install ------------------------------------------------------

let installPrompt = null;

// Capture the browser install prompt and show our install button
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); installPrompt = e;
  document.getElementById("installBtn").style.display = "";
});

// Ask the browser to install the app
function installApp() { if (installPrompt) installPrompt.prompt(); }

// ---- Start --------------------------------------------------------------

// Boot: load data, restore saved config/colors, render everything
async function init() {
  await loadDB();
  const s = getDB().settings;
  if (s.config) Object.assign(CONFIG, s.config);
  if (s.colors) Object.assign(CONFIG.colors, s.colors);
  applyTheme();
  document.getElementById("langBtn").addEventListener("click", () => setLang(lang === "ar" ? "en" : "ar"));
  document.getElementById("langBtn").textContent = lang === "ar" ? "EN" : "عربي";
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.getElementById("reviewBtn").addEventListener("click", submitReview);
  document.getElementById("installBtn").addEventListener("click", installApp);
  document.getElementById("lbPrev").addEventListener("click", lightboxPrev);
  document.getElementById("lbNext").addEventListener("click", lightboxNext);
  document.getElementById("lbClose").addEventListener("click", closeLightbox);
  initMenu(); initCart(); initAdmin();
  renderHome(); renderCategories(); renderMenu(); renderZones(); renderCart();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
}

document.addEventListener("DOMContentLoaded", init);
