"use strict";
const mongoose = require("mongoose");
const User = require("../models/User");

function isLocalAuthTest() {
    return process.env.GOOGLE_AUTH_LOCAL_TEST === "true" &&
        mongoose.connection.readyState === 1 &&
        mongoose.connection.name === "shopease_google_auth_test" &&
        ["127.0.0.1", "localhost"].includes(mongoose.connection.host);
}

async function assertCurrentAccountSession(decoded) {
    if (typeof decoded?.id !== "string" ||
        !mongoose.isValidObjectId(decoded.id)) {
        throw new Error("Invalid account session");
    }
    const user = await User.findById(decoded.id).select("+authVersion +disabledAt");
    const version = decoded.authVersion ?? 0; // Existing local tokens predate this field.
    if (!user || user.disabledAt || user.role !== decoded.role || !Number.isSafeInteger(version) ||
        version !== (user.authVersion ?? 0)) {
        throw new Error("Invalid or expired account session");
    }
}

async function assertLocalSession(decoded) {
    if (!isLocalAuthTest()) throw new Error("Invalid local session");
    return assertCurrentAccountSession(decoded);
}

module.exports = { isLocalAuthTest, assertLocalSession, assertCurrentAccountSession };
