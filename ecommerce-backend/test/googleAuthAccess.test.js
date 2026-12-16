"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { googleAuthMode, googleOriginAllowed, normalizeGoogleEmail, createGoogleChallenges } =
    require("../services/googleAuthAccess");

const live = "https://shopease-five-green.vercel.app";
const deployedDB = { readyState: 1, name: "ecommerce", host: "cluster.mongodb.net" };
const testDB = { readyState: 1, name: "shopease_google_auth_test", host: "127.0.0.1" };

test("Google production is opt-in and cannot use the local test database", () => {
    assert.equal(googleAuthMode({}, deployedDB), null);
    assert.equal(googleAuthMode({ GOOGLE_AUTH_PRODUCTION: "true" }, deployedDB), "production");
    assert.equal(googleAuthMode({ GOOGLE_AUTH_PRODUCTION: "true" }, testDB), null);
    assert.equal(googleAuthMode({ GOOGLE_AUTH_LOCAL_TEST: "true", GOOGLE_AUTH_PRODUCTION: "true" }, deployedDB), null);
    assert.equal(googleAuthMode({ GOOGLE_AUTH_PRODUCTION: "true" }, { ...deployedDB, readyState: 0 }), null);
});

test("existing local sign-in still requires its isolated database and local origin", () => {
    assert.equal(googleAuthMode({ GOOGLE_AUTH_LOCAL_TEST: "true" }, testDB), "local");
    assert.equal(googleOriginAllowed("local", "http://localhost:5173"), true);
    assert.equal(googleOriginAllowed("local", live), false);
});

test("production accepts only the exact configured HTTPS origin", () => {
    assert.equal(googleOriginAllowed("production", live), true);
    assert.equal(googleOriginAllowed("production", live + ".example.org"), false);
    assert.equal(googleOriginAllowed("production", "http://localhost:5173"), false);
    assert.equal(googleOriginAllowed("production", undefined), false);
    assert.equal(googleOriginAllowed("production", "http://example.org", "http://example.org"), false);
    assert.equal(googleOriginAllowed("production", "https://shop.example.org", "https://shop.example.org"), true);
});

test("production requires a verified Google-authoritative email", () => {
    const verified = { sub: "example-subject", email_verified: true };
    assert.equal(normalizeGoogleEmail({ ...verified, email: " Owner@GMAIL.com " }, "production"), "owner@gmail.com");
    assert.equal(normalizeGoogleEmail({ ...verified, email: "owner@example.org" }, "production"), null);
    assert.equal(normalizeGoogleEmail({ ...verified, email: "owner@example.org", hd: "example.org" }, "production"), "owner@example.org");
    assert.equal(normalizeGoogleEmail({ ...verified, email: "owner@gmail.com", email_verified: false }, "production"), null);
});

test("nonces are stored as digests and consumed exactly once across instances", async () => {
    const rows = new Map();
    const db = {
        async insertOne(doc) { rows.set(doc._id, doc); },
        async deleteOne(filter) {
            const doc = rows.get(filter._id);
            if (!doc || doc.origin !== filter.origin || doc.expiresAt <= filter.expiresAt.$gt) {
                return { deletedCount: 0 };
            }
            rows.delete(filter._id);
            return { deletedCount: 1 };
        }
    };
    let now = 1000;
    const first = createGoogleChallenges(db, () => now);
    const second = createGoogleChallenges(db, () => now);
    const nonce = await first.issue(live);
    assert.equal(rows.has(nonce), false);
    assert.equal(await second.consume(nonce, "https://example.org"), false);
    const attempts = await Promise.all([first.consume(nonce, live), second.consume(nonce, live)]);
    assert.equal(attempts.filter(Boolean).length, 1);
    const expired = await first.issue(live);
    now += 5 * 60 * 1000;
    assert.equal(await second.consume(expired, live), false);
});
