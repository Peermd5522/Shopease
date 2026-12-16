const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRecommendationHandler } = require("../services/recommendations");
const selected = "a".repeat(24);
const other = "b".repeat(24);
const unknown = "c".repeat(24);
const products = [
    { _id: selected, name: "Laptop", category: "laptops", price: 20000 },
    { _id: other, name: "Gaming laptop", category: "laptops", price: 25000 }
];

async function request({
    id = selected, catalog = products, fetchImpl, timeoutMs
} = {}) {
    const handler = createRecommendationHandler({
        Product: { find: filter => {
            assert.deepEqual(filter, { active: { $ne: false } });
            return { lean: async () => catalog };
        } },
        fetchImpl, timeoutMs,
        serviceUrl: "http://localhost:8000/"
    });
    const res = {
        code: 200, data: null,
        status(code) { this.code = code; return this; },
        json(data) { this.data = data; return this; }
    };
    await handler({ params: { id } }, res);
    return res;
}

test("valid URL, metadata-only request and canonical product response", async () => {
    const res = await request({
        id: selected.toUpperCase(),
        fetchImpl: async (url, options) => {
            assert.equal(url.href, `http://localhost:8000/recommend?product_id=${selected}`);
            assert.equal(options.method, "POST");
            const body = JSON.parse(options.body);
            assert.equal(body[0]._id, selected);
            assert.equal(body[0].price, undefined);
            assert.ok(options.signal);
            return Response.json({ recommendations: [
                { product: { _id: selected }, similarity_score: 1 },
                { product: { _id: unknown }, similarity_score: 0.8 },
                { product: { _id: other, price: 1 }, similarity_score: 0.9 },
                { product: { _id: other }, similarity_score: 0.4 },
            ] });
        }
    });
    assert.equal(res.code, 200);
    assert.deepEqual(res.data.recommendations, [
        { product: products[1], similarity_score: 0.9 }
    ]);
});

test("invalid ID returns 400 without upstream call", async () => {
    const res = await request({ id: "bad", fetchImpl: () => assert.fail() });
    assert.equal(res.code, 400);
});

test("unknown ID returns 404", async () => {
    const res = await request({ id: unknown, fetchImpl: () => assert.fail() });
    assert.equal(res.code, 404);
});

test("empty catalog returns 404 for selected product", async () => {
    const res = await request({ catalog: [], fetchImpl: () => assert.fail() });
    assert.equal(res.code, 404);
});

test("one product returns an empty recommendation list", async () => {
    const res = await request({ catalog: [products[0]], fetchImpl: () => assert.fail() });
    assert.deepEqual(res.data, { recommendations: [] });
});

test("zero and invalid scores ignored", async () => {
    const res = await request({ fetchImpl: async () => Response.json({
        recommendations: [
            { product: { _id: other }, similarity_score: 0 },
            { product: { _id: other }, similarity_score: 0.04 },
            { product: { _id: other }, similarity_score: "0.8" }
        ]
    }) });
    assert.deepEqual(res.data, { recommendations: [] });
});

test("service failure returns 502 without leaking upstream details", async () => {
    const res = await request({ fetchImpl: async () => new Response("private error", { status: 500 }) });
    assert.equal(res.code, 502);
    assert.equal(res.data.details, undefined);
});

test("malformed upstream response returns 502", async () => {
    const res = await request({ fetchImpl: async () => Response.json({ bad: true }) });
    assert.equal(res.code, 502);
});

test("timeout returns 504", async () => {
    const res = await request({ fetchImpl: async () => {
        throw new DOMException("test timeout", "TimeoutError");
    } });
    assert.equal(res.code, 504);
});

test("archived products cannot become recommendations or selected products", async () => {
    const archived = { _id: unknown, name: "Laptop", active: false };
    const catalog = [...products, archived];
    const res = await request({ catalog, fetchImpl: async (_url, options) => {
        assert.ok(!JSON.parse(options.body).some(item => item._id === unknown));
        return Response.json({ recommendations: [
            { product: { _id: unknown }, similarity_score: 1 },
            { product: { _id: other }, similarity_score: 0.7 }
        ] });
    } });
    assert.deepEqual(res.data.recommendations, [
        { product: products[1], similarity_score: 0.7 }
    ]);
    const unavailable = await request({ id: unknown, catalog, fetchImpl: () => assert.fail() });
    assert.equal(unavailable.code, 404);
});

test("cross-category recommendations are rejected even when upstream scores them highly", async () => {
    const makeup = { _id: selected, category: "beauty", name: "Mascara" };
    const lipstick = { _id: other, category: "Beauty", name: "Lipstick" };
    const phone = { _id: unknown, category: "smartphones", name: "iPhone" };
    const res = await request({ catalog: [makeup, lipstick, phone], fetchImpl: async (_url, options) => {
        assert.deepEqual(JSON.parse(options.body).map(item => item._id), [selected, other]);
        return Response.json({ recommendations: [
            { product: { _id: unknown }, similarity_score: 1 },
            { product: { _id: other }, similarity_score: 0.3 }
        ] });
    } });
    assert.deepEqual(res.data.recommendations, [{ product: lipstick, similarity_score: 0.3 }]);
});

test("a selected category with no other products does not call FastAPI", async () => {
    const res = await request({ catalog: [
        { _id: selected, category: "beauty" }, { _id: other, category: "smartphones" }
    ], fetchImpl: () => assert.fail("unnecessary upstream request") });
    assert.deepEqual(res.data, { recommendations: [] });
});
