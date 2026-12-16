"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createProductAdminAccess } = require("../middleware/productAdminAccess");
const id = "0123456789abcdef01234567";
const live = "https://shopease-five-green.vercel.app";

async function request({
    user = { id, role: "admin", authVersion: 2 },
    account = { role: "admin", authVersion: 2 },
    origin = live,
    method = "GET",
    json = true,
    local = false
} = {}) {
    const result = { status: 200, next: false, lookups: 0 };
    const guard = createProductAdminAccess({
        findAccount: async value => { assert.equal(value, id); result.lookups++; return account; },
        localStore: () => local,
        storefrontOrigin: live
    });
    const res = {
        set(name, value) { assert.equal(name, "Cache-Control"); assert.equal(value, "no-store"); },
        status(code) { result.status = code; return this; },
        json() { return this; }
    };
    await guard({ user, method, get: () => origin, is: () => json }, res, () => { result.next = true; });
    return result;
}

test("current production admin can list and edit products", async () => {
    assert.equal((await request()).next, true);
    assert.equal((await request({ method: "PUT" })).next, true);
});

test("anonymous and customer sessions stop before any account query", async () => {
    assert.deepEqual(await request({ user: null }), { status: 401, next: false, lookups: 0 });
    assert.deepEqual(await request({ user: { id, role: "customer" } }), { status: 403, next: false, lookups: 0 });
});

test("disabled, deleted, demoted and stale admins are denied", async () => {
    const accounts = [
        { role: "admin", authVersion: 2, disabledAt: new Date() },
        null,
        { role: "customer", authVersion: 2 },
        { role: "admin", authVersion: 3 }
    ];
    for (const account of accounts) {
        assert.deepEqual(await request({ account }), { status: 403, next: false, lookups: 1 });
    }
});

test("wrong browser origins and non-JSON edits are denied", async () => {
    assert.equal((await request({ origin: "https://example.org" })).status, 403);
    assert.equal((await request({ method: "PUT", json: false })).status, 415);
});

test("isolated store accepts local browser and denies production origin", async () => {
    assert.equal((await request({ local: true, origin: "http://127.0.0.1:5173" })).next, true);
    assert.equal((await request({ local: true, origin: live })).status, 403);
});
