"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { estimateIndiaPrice, makePlan } = require("../scripts/indiaPricePlan.cjs");
const thumb = "https://cdn.dummyjson.com/product-images/beauty/item.webp";

test("India-localized demo prices use category ranges and selected legacy-phone overrides", () => {
    assert.equal(estimateIndiaPrice("beauty", "Essence Mascara Lash Princess", 9.99), 399);
    assert.equal(estimateIndiaPrice("smartphones", "iPhone 6", 299.99), 5999);
    assert.equal(estimateIndiaPrice("groceries", "Apple", 1.99), 50);
    assert.ok(estimateIndiaPrice("laptops", "Laptop", 799) >= 19999);
    assert.equal(estimateIndiaPrice("unknown", "Unknown", 10), null);
});
test("only matching original dummyjson prices are converted", () => {
    const item = { title: "Essence Mascara Lash Princess", category: "beauty", price: 9.99, thumbnail: thumb };
    const seed = { _id: "a", name: item.title, category: item.category, price: item.price, image: thumb };
    const plan = makePlan([seed,
        { ...seed, _id: "b", price: 399 },
        { ...seed, _id: "c", image: "https://my-shop.example/product.png" },
        { ...seed, _id: "d", active: false },
        { ...seed, _id: "e", name: "Unmatched custom item" }
    ], [item]);
    assert.deepEqual(plan.updates.map(({id, oldPrice, newPrice}) => ({id, oldPrice, newPrice})), [{id:"a", oldPrice:9.99,newPrice:399}]);
    assert.equal(plan.skipped.length, 3);
});
test("missing/ambiguous source matches are not repriced", () => {
    const item = { title: "Item", category: "beauty", price: 10, thumbnail: thumb };
    const seed = { _id: "a", name: "Item", category: "beauty", price: 10, image: thumb };
    assert.equal(makePlan([seed],[item,item]).updates.length,0);
    assert.equal(makePlan([seed],[]).updates.length,0);
});
