// Express application shared by the normal server, isolated store runner and HTTP tests.
const express = require("express");
const cors = require("cors");
const Product = require("./models/Product");
const authRoutes = require("./routes/authRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");
const { createRecommendationHandler } = require("./services/recommendations");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Authentication routes
app.use("/auth", authRoutes);

// AI CHATBOT ROUTE
app.use("/chatbot", chatbotRoutes);


// =====================================
// TEST ROUTE
// =====================================

app.get("/test-ai", (req, res) => {
    res.json({
        message: "Correct ShopEase backend is running!"
    });
});


// Authenticated, server-priced orders and guarded local store administration.
app.use("/products", require("./routes/productRoutes"));
app.use("/orders", require("./routes/orderRoutes").router);
app.use("/store-admin", require("./routes/adminStoreRoutes"));

// Public, read-only recommendations. The service filters archived products.
app.get("/products/:id/recommendations", createRecommendationHandler({ Product }));

module.exports = app;
