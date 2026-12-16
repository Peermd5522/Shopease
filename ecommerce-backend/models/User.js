
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        password: {
            type: String,
            required: true
        },

        // Google's stable account identifier; never exposed in profile responses.
        // The unique sparse index is created by the guarded local Google route.
        googleSub: {
            type: String,
            select: false
        },

        // Legacy email accounts have an existing password. Legacy Google accounts
        // have no user-chosen password until this flag is set.
        passwordConfigured: {
            type: Boolean,
            select: false
        },

        // Local JWT version; incremented atomically with password changes.
        authVersion: {
            type: Number,
            default: 0,
            select: false
        },

        disabledAt: { type: Date, select: false },
        resetPasswordHash: { type: String, select: false },
        resetPasswordExpiresAt: { type: Date, select: false },
        resetForVersion: { type: Number, select: false },

        phone: {
            type: String,
            default: "",
            trim: true
        },

        address: {
            type: String,
            default: "",
            trim: true
        },

        role: {
            type: String,
            enum: ["customer", "admin"],
            default: "customer"
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("User", userSchema);
