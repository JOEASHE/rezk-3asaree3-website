// ============================================================
// menu.js — Shows the menu only: categories, search, item cards
// and the item details popup (extras, quantity, notes).
// ============================================================
let activeCategory = "all";
let searchText = "";
let modalItem = null;
let modalQty = 1;

// Find one menu item by its id
function findItem(itemId) { return getDB().menu.items.find(i => i.id === itemId); }

// Find one extra by its id
function findExtra(extraId) { return getDB().menu.extras.find(e => e.id === extraId); }

// Is a category visible to customers?
function categoryVisible(cat) { return !cat.hidden; }

// Render the category filter buttons
function renderCategories() {
  const db = getDB();
  const box = document.getElementById("categoryBar");
  const cats = [{ id: "all", nameAr: "الكل", nameEn: "All" }].concat(db.menu.categories.filter(categoryVisible));
  box.innerHTML = cats.map(c =>
    `<button class="chip ${activeCategory === c.id ? "active" : ""}" data-cat="${c.id}">${pick(c.nameAr, c.nameEn)}</button>`
  ).join("");
  box.querySelectorAll("button").forEach(btn =>
    btn.addEventListener("click", () => { activeCategory = btn.dataset.cat; renderCategories(); renderMenu(); }));
}

// Render the menu item cards for the active filter + search
function renderMenu() {
  const db = getDB();
  const hiddenCats = db.menu.categories.filter(c => c.hidden).map(c => c.id);
  const grid = document.getElementById("menuGrid");
  const items = db.menu.items.filter(item =>
    !item.hidden && !hiddenCats.includes(item.cat) &&
    (activeCategory === "all" || item.cat === activeCategory) &&
    (item.nameAr.includes(searchText) || item.nameEn.toLowerCase().includes(searchText.toLowerCase())));
  if (!items.length) { grid.innerHTML = `<p class="empty-note">${t("noResults")}</p>`; return; }
  grid.innerHTML = items.map(item => `
    <article class="card">
      <img src="${item.img}" alt="${pick(item.nameAr, item.nameEn)}" loading="lazy">
      <div class="card-body">
        <h3>${pick(item.nameAr, item.nameEn)}</h3>
        <p>${pick(item.descAr, item.descEn)}</p>
        <div class="card-row">
          <span class="price">${formatPrice(item.price)}</span>
          <button class="btn btn-main" data-open="${item.id}" ${item.available ? "" : "disabled"}>${item.available ? t("add") : t("unavailable")}</button>
        </div>
      </div>
    </article>`).join("");
  grid.querySelectorAll("[data-open]").forEach(btn =>
    btn.addEventListener("click", () => openItemModal(btn.dataset.open)));
}

// Open the item details popup
function openItemModal(itemId) {
  modalItem = findItem(itemId);
  modalQty = 1;
  document.getElementById("modalImg").src = modalItem.img;
  document.getElementById("modalImg").alt = pick(modalItem.nameAr, modalItem.nameEn);
  document.getElementById("modalName").textContent = pick(modalItem.nameAr, modalItem.nameEn);
  document.getElementById("modalDesc").textContent = pick(modalItem.descAr, modalItem.descEn);
  document.getElementById("modalQty").textContent = formatNum(modalQty);
  document.getElementById("modalNote").value = "";
  const extrasBox = document.getElementById("modalExtras");
  extrasBox.innerHTML = getDB().menu.extras.filter(e => e.available && !e.hidden).map(e => `
    <label class="extra-row"><input type="checkbox" value="${e.id}"> ${pick(e.nameAr, e.nameEn)} <span>+${formatPrice(e.price)}</span></label>`).join("");
  updateModalPrice();
  document.getElementById("itemModal").classList.add("open");
}

// Update the total price inside the item popup
function updateModalPrice() {
  let total = modalItem.price;
  document.querySelectorAll("#modalExtras input:checked").forEach(cb => total += findExtra(cb.value).price);
  document.getElementById("modalPrice").textContent = formatPrice(total * modalQty);
}

// Close the item details popup
function closeItemModal() { document.getElementById("itemModal").classList.remove("open"); }

// Wire up the popup buttons and the search box (called once)
function initMenu() {
  document.getElementById("qtyMinus").addEventListener("click", () => { if (modalQty > 1) modalQty--; document.getElementById("modalQty").textContent = formatNum(modalQty); updateModalPrice(); });
  document.getElementById("qtyPlus").addEventListener("click", () => { modalQty++; document.getElementById("modalQty").textContent = formatNum(modalQty); updateModalPrice(); });
  document.getElementById("modalExtras").addEventListener("change", updateModalPrice);
  document.getElementById("modalClose").addEventListener("click", closeItemModal);
  document.getElementById("modalAdd").addEventListener("click", () => {
    const extras = Array.from(document.querySelectorAll("#modalExtras input:checked")).map(cb => cb.value);
    addToCart(modalItem.id, extras, modalQty, document.getElementById("modalNote").value.trim());
    closeItemModal();
  });
  document.getElementById("menuSearch").addEventListener("input", e => { searchText = e.target.value; renderMenu(); });
}
