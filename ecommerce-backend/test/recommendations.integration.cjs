const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

// Start the real FastAPI service before running this test:
// AI_SERVICE_URL=http://127.0.0.1:8000 npm run test:integration
const app = require("../app");
const Product = require("../models/Product");
const id = "a".repeat(24);
const matchId = "b".repeat(24);
const unrelatedId = "c".repeat(24);
const fixture = [
    { _id: id, name: "Gaming laptop", category: "electronics", brand: "Acme" },
    { _id: matchId, name: "Gaming laptop", category: "electronics", brand: "Acme", price: 25000, stock: 10 },
    { _id: unrelatedId, name: "Rose perfume", category: "fragrance" },
    { _id: "e".repeat(24), name: "Gaming laptop", category: "electronics", brand: "Acme", active: false }
];

test("frontend client -> real Express route -> real FastAPI -> ranked product", async t => {
    t.mock.method(Product, "find", filter => {
        assert.deepEqual(filter, { active: { $ne: false } });
        return { lean: async () => fixture };
    });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}`;
    const { fetchRecommendations } = await import("../../ecommerce-frontend/src/lib/recommendations.js");
    const result = await fetchRecommendations(url, id);
    assert.deepEqual(result, [fixture[1]]);
    const invalid = await fetch(`${url}/products/invalid/recommendations`);
    assert.equal(invalid.status, 400);
    const missing = await fetch(`${url}/products/${"d".repeat(24)}/recommendations`);
    assert.equal(missing.status, 404);
    const archived = await fetch(`${url}/products/${"e".repeat(24)}/recommendations`);
    assert.equal(archived.status, 404);
    // Existing store safety restrictions remain active without the isolated DB.
    const guardedWrite = await fetch(`${url}/products`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}"
    });
    assert.equal(guardedWrite.status, 503);
    const health = await fetch(`${url}/test-ai`);
    assert.equal(health.status, 200);
});
