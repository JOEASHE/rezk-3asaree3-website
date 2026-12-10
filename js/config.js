// ============================================================
// config.js — ALL site settings live here. Edit this one file
// to change colors, phone numbers, links, fees and hours.
// ============================================================
const CONFIG = {
  VERSION: "1.0.0",
  // Brand colors (also used as CSS variables)
  colors: {
    brown: "#2b1a12",      // espresso brown (backgrounds)
    brownDark: "#1d110a",
    orange: "#e85d04",     // burnt orange (buttons)
    orangeText: "#b84a06", // orange for text (readable contrast)
    gold: "#f2a007",       // honey gold (accents)
    cream: "#fdf6ec",      // page background
    ink: "#241611"         // main text color
  },
  // Contact details
  restaurantNameAr: "رزق عالسريع",
  restaurantNameEn: "Rezk 3asaree3",
  phone1: "01055689618",
  phone2: "01055069027",
  whatsapp: "201055069027", // international format, no "+" or spaces
  facebook: "https://www.facebook.com/Rezk.3asaree3/",
  addressAr: "شربين، شارع السلك، خلف الكنيسة، الدقهلية",
  addressEn: "Sherbin, El-Silk Street, behind the church, Dakahlia",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Sherbin+Dakahlia+Egypt",
  // Delivery & timing — UNCONFIRMED with the restaurant, edit freely
  deliveryFee: 20,          // EGP, default zone fee
  freeDeliveryOver: 300,    // EGP, free delivery above this total
  openingHours: "12:00 - 24:00",
  prepMinutes: 30,
  currencyAr: "جـ",
  currencyEn: "EGP"
};
