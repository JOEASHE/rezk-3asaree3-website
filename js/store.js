// ============================================================
// store.js — Data layer. Loads data/menu.json + data/settings.json
// the first time, then keeps everything in localStorage so the
// admin panel edits persist in this browser.
// ============================================================
const DB_KEY = "rezk_db_v1";
let DB = null;

// Default admin PIN is 1234, stored ONLY as a PBKDF2 hash.
// The admin is forced to change it on first login.
const DEFAULT_PIN = {
  salt: [233, 226, 158, 26, 123, 164, 163, 238, 5, 111, 235, 177, 166, 219, 151, 110],
  hash: [108, 124, 16, 171, 75, 248, 93, 35, 44, 230, 102, 141, 103, 110, 161, 211, 80, 122, 177, 231, 112, 125, 7, 145, 177, 78, 208, 29, 153, 179, 203, 216],
  mustChange: true
};

// Load the whole database (from localStorage or the JSON files)
async function loadDB() {
  const saved = localStorage.getItem(DB_KEY);
  if (saved) { DB = JSON.parse(saved); return DB; }
  const menuRes = await fetch("data/menu.json");
  const settingsRes = await fetch("data/settings.json");
  DB = {
    menu: await menuRes.json(),
    settings: await settingsRes.json(),
    orders: [],
    orderSeq: 1000,
    pin: DEFAULT_PIN,
    shopOpen: true,
    closeReason: "",
    lockUntil: 0,
    failedPins: 0
  };
  saveDB();
  return DB;
}

// Save the whole database to localStorage
function saveDB() { localStorage.setItem(DB_KEY, JSON.stringify(DB)); }

// Get the current database object
function getDB() { return DB; }

// Restore all data to the original JSON defaults
async function resetDB() {
  localStorage.removeItem(DB_KEY);
  return loadDB();
}

// Download all data as a JSON backup file
function exportDB() {
  const blob = new Blob([JSON.stringify(DB, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "rezk-backup.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

// Hash a PIN with PBKDF2 (WebCrypto) — never store plain text
async function hashPin(pin, saltBytes) {
  const salt = saltBytes ? new Uint8Array(saltBytes) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt, iterations: 210000, hash: "SHA-256" }, keyMaterial, 256);
  return { salt: Array.from(salt), hash: Array.from(new Uint8Array(bits)) };
}

// Check a PIN against the stored hash
async function verifyPin(pin) {
  const attempt = await hashPin(pin, DB.pin.salt);
  return attempt.hash.join(",") === DB.pin.hash.join(",");
}

// Create the next order number, e.g. RZ-1001
function nextOrderNumber() {
  DB.orderSeq += 1;
  saveDB();
  return "RZ-" + DB.orderSeq;
}
