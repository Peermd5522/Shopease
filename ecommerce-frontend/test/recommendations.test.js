import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchRecommendations, getCategoryFallback } from "../src/lib/recommendations.js";

test("UI client fetches ranked positive recommendations", async t => {
    t.mock.method(globalThis, "fetch", async (url) => {
        assert.equal(url, "http://localhost:3000/products/a/recommendations");
        return Response.json({ recommendations: [
            { product: { _id: "a" }, similarity_score: 1 },
            { product: { _id: "b" }, similarity_score: 0.2 },
            { product: { _id: "c" }, similarity_score: 0.8 },
            { product: { _id: "d" }, similarity_score: 0 },
            { product: { _id: "weak" }, similarity_score: 0.04 },
            { product: { _id: "c" }, similarity_score: 0.8 }
        ] });
    });
    assert.deepEqual(await fetchRecommendations("http://localhost:3000/", "a"), [
        { _id: "c" }, { _id: "b" }
    ]);
});

test("empty AI response is a successful empty list", async t => {
    t.mock.method(globalThis, "fetch", async () => Response.json({ recommendations: [] }));
    assert.deepEqual(await fetchRecommendations("http://localhost:3000", "a"), []);
});

test("AI failure can trigger UI fallback", async t => {
    t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 502 }));
    await assert.rejects(fetchRecommendations("http://localhost:3000", "a"));
});

test("fallback excludes selected product and other categories", () => {
    const selected = { _id: "a", category: "laptop" };
    const related = { _id: "b", category: "laptop" };
    assert.deepEqual(getCategoryFallback([
        selected, related, { _id: "c", category: "beauty" }, { _id: "d", category: "laptop", active: false }
    ], selected), [related]);
});

test("archived products are excluded from a recommendation response", async t => {
    t.mock.method(globalThis, "fetch", async () => Response.json({ recommendations: [
        { product: { _id: "b", active: false }, similarity_score: 0.9 }
    ] }));
    assert.deepEqual(await fetchRecommendations("http://localhost:3000", "a"), []);
});
