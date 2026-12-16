"use strict";

// Estimated INR demo prices; these are not verified retail quotes. Category
// factors preserve relative product tiers, with ranges and familiar price steps.
const RULES = {
    beauty: [45, 99, 2999, 50],
    fragrances: [55, 299, 14999, 100],
    furniture: [55, 1499, 149999, 500],
    groceries: [25, 10, 1195, 5],
    "home-decoration": [50, 149, 19999, 50],
    "kitchen-accessories": [40, 79, 7999, 50],
    laptops: [82, 19999, 249999, 1000],
    "mens-shirts": [42, 299, 3999, 100],
    "mens-shoes": [60, 599, 12999, 100],
    "mens-watches": [65, 399, 39999, 100],
    "mobile-accessories": [45, 99, 29999, 50],
    motorcycle: [75, 39999, 1499999, 1000],
    "skin-care": [50, 99, 4999, 50],
    smartphones: [80, 4999, 149999, 500],
    "sports-accessories": [45, 149, 19999, 50],
    sunglasses: [45, 199, 7999, 50],
    tablets: [75, 6999, 119999, 500],
    tops: [42, 249, 3999, 100],
    vehicle: [80, 199999, 10000000, 10000],
    "womens-bags": [45, 399, 12999, 100],
    "womens-dresses": [45, 399, 7999, 100],
    "womens-jewellery": [55, 149, 19999, 50],
    "womens-shoes": [55, 399, 9999, 100],
    "womens-watches": [60, 399, 29999, 100],
};
const OVERRIDES = new Map([
    ["smartphones|iphone 5s", 3999],
    ["smartphones|iphone 6", 5999],
    ["smartphones|iphone x", 14999],
    ["smartphones|iphone 13 pro", 39999],
    ["smartphones|oppo a57", 9999],
    ["tablets|samsung galaxy tab white", 11999],
    ["beauty|essence mascara lash princess", 399],
]);
const normalize = value => typeof value === "string" ? value.trim().toLowerCase().replace(/\s+/g, " ") : "";
const keyOf = (category, title) => normalize(category) + "|" + normalize(title);

function estimateIndiaPrice(category, title, usdPrice) {
    if (typeof usdPrice !== "number" || !Number.isFinite(usdPrice) || usdPrice <= 0) return null;
    const key = keyOf(category, title);
    if (OVERRIDES.has(key)) return OVERRIDES.get(key);
    const rule = RULES[normalize(category)];
    if (!rule) return null;
    const [factor, minimum, maximum, step] = rule;
    const scaled = usdPrice * factor;
    const rounded = Math.round(scaled / step) * step - (step === 5 ? 0 : 1);
    return Math.max(minimum, Math.min(maximum, rounded));
}

function isDummyImage(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && (
            url.hostname === "dummyjson.com" || url.hostname.endsWith(".dummyjson.com")
        );
    } catch { return false; }
}

function makePlan(products, originalCatalog) {
    const reference = new Map();
    for (const item of originalCatalog) {
        const key = keyOf(item.category, item.title);
        if (!reference.has(key)) reference.set(key, item);
        else reference.set(key, null); // Ambiguous references must not be changed.
    }
    const updates = [], skipped = [];
    for (const product of products) {
        if (product.active === false) continue;
        const id = String(product._id);
        const original = reference.get(keyOf(product.category, product.name));
        if (!isDummyImage(product.image) || !original || !isDummyImage(original.thumbnail)) {
            skipped.push({ id, name: product.name, reason: "not confidently matched to original catalog" }); continue;
        }
        if (typeof product.price !== "number" || typeof original.price !== "number" ||
            !Number.isFinite(product.price) || !Number.isFinite(original.price) ||
            Math.round(product.price * 100) !== Math.round(original.price * 100)) {
            skipped.push({ id, name: product.name, reason: "price differs from original seed (may already be localized)" }); continue;
        }
        const price = estimateIndiaPrice(product.category, product.name, original.price);
        if (price === null || price === product.price) {
            skipped.push({ id, name: product.name, reason: "unknown category or unchanged price" }); continue;
        }
        updates.push({ id, name: product.name, category: product.category, image: product.image,
            oldPrice: product.price, newPrice: price });
    }
    return { updates, skipped };
}

module.exports = { estimateIndiaPrice, makePlan };
