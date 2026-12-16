"use strict";

const { createHash, randomBytes } = require("node:crypto");

const LOCAL_DB = "shopease_google_auth_test";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const LOCAL_ORIGINS = new Set(["http://localhost:5173", "http://127.0.0.1:5173"]);
const DEFAULT_LIVE_ORIGIN = "https://shopease-five-green.vercel.app";
const NONCE_LIFETIME_MS = 5 * 60 * 1000;

function googleAuthMode(env, connection) {
    if (connection.readyState !== 1) return null;
    if (env.GOOGLE_AUTH_LOCAL_TEST === "true") {
        return connection.name === LOCAL_DB && LOCAL_HOSTS.has(connection.host) ? "local" : null;
    }
    if (env.GOOGLE_AUTH_PRODUCTION === "true" && connection.name &&
        connection.name !== LOCAL_DB && connection.host && !LOCAL_HOSTS.has(connection.host)) {
        return "production";
    }
    return null;
}

function googleOriginAllowed(mode, origin, liveOrigin = DEFAULT_LIVE_ORIGIN) {
    if (mode === "local") return LOCAL_ORIGINS.has(origin);
    if (mode !== "production" || typeof origin !== "string") return false;
    try {
        const configured = new URL(liveOrigin);
        return configured.protocol === "https:" && liveOrigin === configured.origin &&
            origin === configured.origin;
    } catch {
        return false;
    }
}

function normalizeGoogleEmail(payload, mode) {
    if (!payload || typeof payload.sub !== "string" || !payload.sub ||
        typeof payload.email !== "string" || payload.email_verified !== true) return null;
    const email = payload.email.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) return null;
    // A verified third-party address may have changed owners since Google verified it.
    if (mode === "production" && !email.endsWith("@gmail.com") &&
        !(typeof payload.hd === "string" && payload.hd.trim())) return null;
    return email;
}

const digest = nonce => createHash("sha256").update(nonce).digest("hex");

function createGoogleChallenges(collection, now = Date.now) {
    return {
        async issue(origin) {
            const nonce = randomBytes(32).toString("base64url");
            await collection.insertOne({
                _id: digest(nonce),
                origin,
                expiresAt: new Date(now() + NONCE_LIFETIME_MS)
            });
            return nonce;
        },
        async consume(nonce, origin) {
            if (typeof nonce !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(nonce)) return false;
            const result = await collection.deleteOne({
                _id: digest(nonce),
                origin,
                expiresAt: { $gt: new Date(now()) }
            });
            return result.deletedCount === 1;
        }
    };
}

module.exports = { googleAuthMode, googleOriginAllowed, normalizeGoogleEmail, createGoogleChallenges };
