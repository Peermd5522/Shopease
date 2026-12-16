const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

const router = express.Router();

router.post("/signup", async (req, res) => {

    try {

        const { name, email, password } = req.body;

        // Check required fields
        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string" ||
            !name.trim() || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254 ||
            [...password].length < 15 || Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                message: "Enter a valid name, email and password (at least 15 characters, max 72 UTF-8 bytes)."
            });
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email: email.trim().toLowerCase() });

        if (existingUser) {
            return res.status(400).json({
                message: "User already exists"
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user
        const user = await User.create({
            name,
            email: email.trim().toLowerCase(),
            password: hashedPassword
        });

        res.status(201).json({
            message: "User registered successfully",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {

        console.error("Signup error:", error);

        res.status(500).json({
            message: "Server error"
        });

    }

});

router.post("/login", async (req, res) => {

    try {

        const { email, password } = req.body;

        // Check required fields
        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        // Find user
        const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+googleSub +passwordConfigured +authVersion +disabledAt");

        if (!user || user.disabledAt || (user.googleSub && user.passwordConfigured !== true)) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        // Compare password
        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            {
                id: user._id,
                role: user.role,
                authVersion: user.authVersion ?? 0
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1h"
            }
        );

        // Login successful
        res.status(200).json({
            message: "Login successful",

            token,

            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {

        console.error("Login error:", error);

        res.status(500).json({
            message: "Server error"
        });

    }

});



// Get customer profile
router.get("/me", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.status(200).json({
            user
        });

    } catch (error) {
        console.error("Profile fetch error:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
});


// Update customer profile
router.put("/me", authMiddleware, async (req, res) => {
    try {
        const { name, phone, address } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({
                message: "Name is required"
            });
        }

        const user = await User.findByIdAndUpdate(
            req.user.id,
            {
                name: name.trim(),
                phone: phone || "",
                address: address || ""
            },
            {
                new: true,
                runValidators: true
            }
        ).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.status(200).json({
            message: "Profile updated successfully",
            user
        });

    } catch (error) {
        console.error("Profile update error:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
});


router.get(
    "/admin-test",
    authMiddleware,
    adminMiddleware,
    (req, res) => {

        res.status(200).json({
            message: "Welcome Admin"
        });

    }
);

router.use("/google", require("./googleAuthRoutes"));
router.use("/password", require("./passwordRoutes"));
router.use("/recovery", require("./recoveryRoutes"));

module.exports = router;