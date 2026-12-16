const jwt = require("jsonwebtoken");

const authMiddleware = async (req, res, next) => {

    try {

        const authHeader = req.headers.authorization;

        if (!authHeader) {
            return res.status(401).json({
                message: "Access denied. No token provided."
            });
        }

       const parts = authHeader.split(" ");

        if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
            return res.status(401).json({
                message: "Invalid authorization header format"
            });
        }

        const token = parts[1];

        console.log("JWT secret loaded:", Boolean(process.env.JWT_SECRET));
        console.log("Authorization scheme:", parts[0]);

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // Verify account state for Google tokens and all isolated test sessions.
        if (process.env.GOOGLE_AUTH_LOCAL_TEST === "true") {
            await require("./localAuthSession").assertLocalSession(decoded);
        } else if (decoded.provider === "google") {
            await require("./localAuthSession").assertCurrentAccountSession(decoded);
        }

        req.user = decoded;

        next();

    } catch (error) {

        return res.status(401).json({
            message: "Invalid or expired token"
        });

    }

};

module.exports = authMiddleware;