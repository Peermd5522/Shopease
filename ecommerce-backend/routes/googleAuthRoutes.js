"use strict";

const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { randomBytes } = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");

const router = express.Router();
const google = new OAuth2Client();
const origins = new Set(["http://localhost:5173", "http://127.0.0.1:5173"]);
const challenges = new Map();
const challengeLifetime = 5 * 60 * 1000;
const challengeLimit = 1024;
let indexReady;

const prune = () => {
    const now = Date.now();
    for (const [nonce, challenge] of challenges) {
        if (challenge.expiresAt <= now) challenges.delete(nonce);
    }
};

function guardLocalTest(req, res, next) {
    res.set("Cache-Control", "no-store");
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.JWT_SECRET) {
        return res.status(503).json({ message: "Google sign-in is not configured." });
    }

    // This implementation is deliberately limited to the isolated local test database.
    if (process.env.GOOGLE_AUTH_LOCAL_TEST !== "true" ||
        mongoose.connection.readyState !== 1 ||
        mongoose.connection.name !== "shopease_google_auth_test" ||
        !["127.0.0.1", "localhost"].includes(mongoose.connection.host)) {
        return res.status(503).json({ message: "Google sign-in is available only in the local test database." });
    }

    if (!origins.has(req.get("Origin"))) {
        return res.status(403).json({ message: "Origin is not allowed." });
    }
    if (!req.is("application/json")) {
        return res.status(415).json({ message: "Expected JSON." });
    }
    next();
}

const limiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 40,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Too many Google sign-in attempts. Please try again later." }
});

router.use(guardLocalTest, limiter);

router.post("/challenge", (req, res) => {
    prune();
    if (challenges.size >= challengeLimit) {
        return res.status(503).json({ message: "Sign-in is busy. Please try again shortly." });
    }
    const nonce = randomBytes(32).toString("base64url");
    challenges.set(nonce, {
        expiresAt: Date.now() + challengeLifetime,
        origin: req.get("Origin")
    });
    res.json({ nonce });
});

async function ensureAccountIndexes() {
    // Do not create a Google-specific index on the production Atlas database.
    // This function runs only after guardLocalTest checks the local connection.
    if (!indexReady) {
        indexReady = (async () => {
            await User.init();
            await User.collection.createIndex(
                { googleSub: 1 },
                { unique: true, sparse: true, name: "unique_google_subject" }
            );
        })().catch(error => {
            indexReady = null;
            throw error;
        });
    }
    return indexReady;
}

router.post("/", async (req, res) => {
    const credential = req.body?.credential;
    if (typeof credential !== "string" || credential.length < 30 || credential.length > 16000) {
        return res.status(400).json({ message: "Missing or invalid Google credential." });
    }

    let payload;
    try {
        const ticket = await google.verifyIdToken({
            idToken: credential,
            audience: process.env.GOOGLE_CLIENT_ID
        });
        payload = ticket.getPayload();
    } catch {
        return res.status(401).json({ message: "Google could not verify your sign-in. Please try again." });
    }

    if (!payload ||
        typeof payload.sub !== "string" || !payload.sub ||
        typeof payload.email !== "string" || !payload.email ||
        payload.email_verified !== true ||
        typeof payload.nonce !== "string") {
        return res.status(401).json({ message: "A verified Google account is required." });
    }

    prune();
    const challenge = challenges.get(payload.nonce);
    if (!challenge || challenge.origin !== req.get("Origin")) {
        return res.status(401).json({ message: "This sign-in has expired. Please try again." });
    }
    // Consume synchronously before any account queries. A credential cannot be reused.
    challenges.delete(payload.nonce);

    try {
        await ensureAccountIndexes();
        const email = payload.email.trim().toLowerCase();
        if (!email || email.length > 254) {
            return res.status(400).json({ message: "Invalid Google account email." });
        }

        let user = await User.findOne({ googleSub: payload.sub }).select("+authVersion +disabledAt");

        if (!user) {
            // Never silently link using just the email, especially for admin accounts.
            if (await User.exists({ email })) {
                return res.status(409).json({
                    message: "An account already uses this email. Sign in with your password instead."
                });
            }

            // Preserve the existing required-password schema. This random password is never
            // shown to anyone; the account is accessed via Google until password setup exists.
            const password = await bcrypt.hash(randomBytes(48).toString("base64url"), 10);
            const name = typeof payload.name === "string" && payload.name.trim()
                ? payload.name.trim().slice(0, 120)
                : "ShopEase customer";

            try {
                user = await User.create({ name, email, password, passwordConfigured: false, googleSub: payload.sub, role: "customer" });
            } catch (error) {
                if (error?.code === 11000) {
                    user = await User.findOne({ googleSub: payload.sub }).select("+authVersion +disabledAt");
                    if (!user) {
                        return res.status(409).json({
                            message: "An account already uses this email. Sign in with your password instead."
                        });
                    }
                } else {
                    throw error;
                }
            }
        }

        if (user.disabledAt || user.role !== "customer") {
            return res.status(403).json({ message: "Please use your administrator sign-in method." });
        }

        const token = jwt.sign({ id: user._id, role: "customer", authVersion: user.authVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });
        return res.json({
            message: "Google sign-in successful",
            token,
            user: { id: user._id, name: user.name, email: user.email, role: "customer" }
        });
    } catch (error) {
        // Do not log credentials, nonces, or provider account identifiers.
        console.error("Google account operation failed:", error?.name || "Error");
        return res.status(500).json({ message: "Unable to sign in with Google. Please try again." });
    }
});

module.exports = router;
