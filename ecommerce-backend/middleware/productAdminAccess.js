"use strict";

const User = require("../models/User");
const { handle, isStoreTest, validId } = require("../services/storeGuard");

const LIVE_STOREFRONT = "https://shopease-five-green.vercel.app";
const LOCAL_STOREFRONTS = new Set(["http://127.0.0.1:5173", "http://localhost:5173"]);

function readAccount(id) {
    return User.findById(id).select("role +disabledAt +authVersion").lean();
}

function createProductAdminAccess({
    findAccount = readAccount,
    localStore = isStoreTest,
    storefrontOrigin = process.env.SHOPEASE_STOREFRONT_ORIGIN || LIVE_STOREFRONT
} = {}) {
    // The route must run the existing JWT authentication middleware first.
    return async function productAdminAccess(req, res, next) {
        res.set("Cache-Control", "no-store");
        const session = req.user;
        if (!session) {
            return res.status(401).json({ message: "Sign in to manage products." });
        }
        if (session.role !== "admin" || !validId(session.id)) {
            return res.status(403).json({ message: "Admin access required." });
        }

        const origin = req.get("Origin");
        const originAllowed = localStore()
            ? LOCAL_STOREFRONTS.has(origin)
            : !origin || origin === storefrontOrigin;
        if (!originAllowed) {
            return res.status(403).json({ message: "Origin not allowed." });
        }
        if ((req.method === "POST" || req.method === "PUT") && !req.is("application/json")) {
            return res.status(415).json({ message: "Expected JSON." });
        }

        try {
            const account = await findAccount(session.id);
            const version = session.authVersion ?? 0;
            if (!account || account.role !== "admin" || account.disabledAt ||
                !Number.isSafeInteger(version) || version !== (account.authVersion ?? 0)) {
                return res.status(403).json({ message: "Admin access required. Sign in again." });
            }
        } catch (error) {
            return handle(res, error);
        }
        next();
    };
}

module.exports = { createProductAdminAccess, productAdminAccess: createProductAdminAccess() };
