"use strict";
const express = require("express");
const bcrypt = require("bcryptjs");
const { randomBytes, createHash } = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");
const { isLocalAuthTest } = require("../middleware/localAuthSession");

const router = express.Router();
const google = new OAuth2Client();
const origins = new Set(["http://localhost:5173", "http://127.0.0.1:5173"]);
const challenges = new Map();
const lifetime = 5 * 60 * 1000;
const hash = value => createHash("sha256").update(value).digest("hex");
const sessionKey = req => hash(req.get("Authorization") || "");
const configured = user => !user.googleSub || user.passwordConfigured === true;
const prune = () => {
    for (const [nonce, challenge] of challenges) {
        if (challenge.expiresAt <= Date.now()) challenges.delete(nonce);
    }
};

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!isLocalAuthTest()) return res.status(503).json({ message: "Password management is available only in the local test environment." });
    if (!origins.has(req.get("Origin"))) return res.status(403).json({ message: "Origin is not allowed." });
    if (req.method !== "GET" && !req.is("application/json")) return res.status(415).json({ message: "Expected JSON." });
    next();
});
router.use(authMiddleware);
router.use(rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 25,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Too many password requests. Please try again later." }
}));

async function getCustomer(req, res) {
    const user = await User.findById(req.user.id).select("+googleSub +passwordConfigured +authVersion +password");
    if (!user || user.role !== "customer") {
        res.status(403).json({ message: "Password management is currently available for customer accounts." });
        return null;
    }
    // Re-check version on the freshly read document.
    if ((user.authVersion ?? 0) !== (req.user.authVersion ?? 0)) {
        res.status(401).json({ message: "Session expired. Please sign in again." });
        return null;
    }
    return user;
}

router.get("/", async (req, res) => {
    try {
        const user = await getCustomer(req, res);
        if (user) res.json({ hasPassword: configured(user), googleLinked: Boolean(user.googleSub) });
    } catch {
        res.status(500).json({ message: "Unable to load password settings." });
    }
});

router.post("/google-challenge", async (req, res) => {
    try {
        const user = await getCustomer(req, res);
        if (!user) return;
        if (configured(user) || !user.googleSub) return res.status(409).json({ message: "Use your current ShopEase password." });
        if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ message: "Google confirmation is not configured." });
        prune();
        if (challenges.size >= 1024) return res.status(503).json({ message: "Please try again shortly." });
        const nonce = randomBytes(32).toString("base64url");
        challenges.set(nonce, {
            userId: String(user._id),
            session: sessionKey(req),
            origin: req.get("Origin"),
            expiresAt: Date.now() + lifetime
        });
        return res.json({ nonce });
    } catch {
        return res.status(500).json({ message: "Unable to start Google confirmation." });
    }
});

router.put("/", async (req, res) => {
    try {
        const user = await getCustomer(req, res);
        if (!user) return;
        const { newPassword, currentPassword, credential } = req.body || {};
        if (typeof newPassword !== "string" || [...newPassword].length < 15 ||
            Buffer.byteLength(newPassword, "utf8") > 72 || !newPassword.trim()) {
            return res.status(400).json({ message: "Choose at least 15 characters and no more than 72 UTF-8 bytes." });
        }

        if (configured(user)) {
            if (typeof currentPassword !== "string" || !currentPassword ||
                currentPassword.length > 1024 || !await bcrypt.compare(currentPassword, user.password)) {
                return res.status(401).json({ message: "Current password is incorrect." });
            }
            if (await bcrypt.compare(newPassword, user.password)) {
                return res.status(400).json({ message: "Choose a different password." });
            }
        } else {
            if (typeof credential !== "string" || credential.length < 30 || credential.length > 16000 || !process.env.GOOGLE_CLIENT_ID) {
                return res.status(400).json({ message: "Confirm your Google account first." });
            }
            let payload;
            try {
                const ticket = await google.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
                payload = ticket.getPayload();
            } catch {
                return res.status(401).json({ message: "Google confirmation failed. Please try again." });
            }
            prune();
            const challenge = challenges.get(payload?.nonce);
            if (!challenge || challenge.userId !== String(user._id) ||
                challenge.session !== sessionKey(req) || challenge.origin !== req.get("Origin")) {
                return res.status(401).json({ message: "Google confirmation expired. Please try again." });
            }
            challenges.delete(payload.nonce);
            // Match the immutable provider subject, not a potentially untrusted email.
            if (payload.sub !== user.googleSub || payload.email_verified !== true) {
                return res.status(401).json({ message: "Select the Google account already linked to ShopEase." });
            }
        }

        const password = await bcrypt.hash(newPassword, 12);
        // The prior hash is a compare-and-swap condition, so concurrent writes cannot win twice.
        const result = await User.updateOne(
            { _id: user._id, role: "customer", password: user.password },
            { $set: { password, passwordConfigured: true }, $inc: { authVersion: 1 }, $unset: { resetPasswordHash: 1, resetPasswordExpiresAt: 1, resetForVersion: 1 } },
            { runValidators: true }
        );
        if (result.modifiedCount !== 1) return res.status(409).json({ message: "Password settings changed. Sign in again." });
        return res.json({ message: "Password saved. Please sign in again." });
    } catch {
        return res.status(500).json({ message: "Unable to save your password. Please try again." });
    }
});

module.exports = router;
