"use strict";

const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { randomBytes } = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");
const { googleAuthMode, googleOriginAllowed, normalizeGoogleEmail, createGoogleChallenges } = require("../services/googleAuthAccess");

const router = express.Router();
const google = new OAuth2Client();
let challengeIndexReady;
let indexReady;

function guardGoogleSignIn(req, res, next) {
    res.set("Cache-Control", "no-store");
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.JWT_SECRET) {
        return res.status(503).json({ message: "Google sign-in is not configured." });
    }

    const mode = googleAuthMode(process.env, mongoose.connection);
    if (!mode) {
        return res.status(503).json({ message: "Google sign-in is unavailable in this environment." });
    }
    if (!googleOriginAllowed(mode, req.get("Origin"), process.env.GOOGLE_AUTH_ORIGIN)) {
        return res.status(403).json({ message: "Origin is not allowed." });
    }
    if (!req.is("application/json")) {
        return res.status(415).json({ message: "Expected JSON." });
    }
    req.googleAuthMode = mode;
    next();
}

async function challengeStore() {
    const collection = mongoose.connection.db.collection("google_signin_challenges");
    if (!challengeIndexReady) {
        challengeIndexReady = collection.createIndex(
            { expiresAt: 1 },
            { expireAfterSeconds: 0, name: "google_signin_challenge_expiry" }
        ).catch(error => {
            challengeIndexReady = null;
            throw error;
        });
    }
    await challengeIndexReady;
    return createGoogleChallenges(collection);
}

const limiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 40,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Too many Google sign-in attempts. Please try again later." }
});

router.use(guardGoogleSignIn, limiter);

router.post("/challenge", async (req, res) => {
    try {
        const challenges = await challengeStore();
        const nonce = await challenges.issue(req.get("Origin"));
        return res.json({ nonce });
    } catch (error) {
        console.error("Google sign-in challenge operation failed:", error?.name || "Error");
        return res.status(503).json({ message: "Unable to start Google sign-in. Please try again." });
    }
});

async function ensureAccountIndexes() {
    // Only reached after an accepted environment and a verified one-time challenge.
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

    const email = normalizeGoogleEmail(payload, req.googleAuthMode);
    if (!email) {
        return res.status(401).json({ message: "A verified Gmail or Google Workspace account is required." });
    }

    try {
        const challenges = await challengeStore();
        const consumed = await challenges.consume(payload.nonce, req.get("Origin"));
        if (!consumed) {
            return res.status(401).json({ message: "This sign-in has expired. Please try again." });
        }
        await ensureAccountIndexes();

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

        const token = jwt.sign({ id: user._id, role: "customer", authVersion: user.authVersion ?? 0, provider: "google" }, process.env.JWT_SECRET, { expiresIn: "1h" });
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
