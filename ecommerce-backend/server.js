require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const Product = require("./models/Product.js");
const Order = require("./models/Order.js");
const MailJob = require("./models/MailJob");
const { isStoreTest } = require("./services/storeGuard");
const { startMailWorker, previewDir, emailMode } = require("./services/storeMail");

// =====================================
// START SERVER
// =====================================

const PORT = process.env.PORT || 3000;

async function start() {
    await connectDB();
    if (process.env.SHOPEASE_STORE_TEST === "true") {
        if (!isStoreTest() || !await require("mongoose").connection.db.collection("local_setup").findOne({_id:"copied-v1"})) throw Error("Commerce test database safety check failed. Run init-store-test first.");
        // Ensure all collections/indexes exist before transactional operations.
        await Promise.all([Product.init(), Order.init(), MailJob.init(), require("./models/User").init()]);
        startMailWorker();
        console.log("Commerce test mode. Mail:", emailMode(), "Preview folder:", previewDir());
    }
    const server = app.listen(PORT, process.env.SHOPEASE_STORE_TEST === "true" ? "127.0.0.1" : "0.0.0.0",
        () => console.log(`ShopEase Backend Running on port ${PORT}...`));
    server.on("error", error => { console.error(error.code || "Server listen failed"); process.exit(1); });
}
start().catch(error => { console.error("Startup failed:", error.message); process.exit(1); });
