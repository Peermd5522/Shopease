"use strict";
// Dry run by default. This script never reads .env, never connects to Atlas,
// never deletes or inserts products, and never changes past order snapshots.
const path = require("node:path");
const { MongoClient, ObjectId } = require("mongoose").mongo;
const { makePlan } = require("./indiaPricePlan.cjs");
const ROOT = path.resolve(__dirname, "../..");
const URI = "mongodb://127.0.0.1:27018/?replicaSet=shopeaseLocal&directConnection=true";
const DATABASE = "shopease_google_auth_test";
const MARKER = "india-seed-pricing-v1";
const SOURCE = "https://dummyjson.com/products?limit=0";
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const expectedCount = args.find(a => a.startsWith("--expected-count="));
if (args.some(a => a !== "--apply" && a !== "--dry-run" && !a.startsWith("--expected-count="))) {
    throw Error("Usage: node scripts/localize-product-prices.cjs [--dry-run | --apply --expected-count=N]");
}
if (args.includes("--dry-run") && apply) throw Error("Choose dry run or apply, not both.");
if (apply && (!expectedCount || !/^--expected-count=\d+$/.test(expectedCount))) {
    throw Error("Run the dry run first, then provide --apply --expected-count=N using the reviewed update count.");
}
if (path.basename(ROOT) !== "ShopEase" || process.cwd() !== path.resolve(ROOT,"ecommerce-backend")) {
    throw Error("Run inside the original ShopEase/ecommerce-backend directory.");
}

async function verifyIsolatedDatabase(client) {
    const admin = client.db("admin");
    const opts = await admin.command({ getCmdLineOpts: 1 });
    if ((opts.parsed?.replication?.replSetName ?? opts.parsed?.replication?.replSet) !== "shopeaseLocal" ||
        Number(opts.parsed?.net?.port) !== 27018 || opts.parsed?.net?.bindIp !== "127.0.0.1") {
        throw Error("Refusing: port 27018 is not the expected isolated ShopEase replica set.");
    }
    const expectedPath = path.resolve(process.env.LOCALAPPDATA || "", "ShopEase", "commerce-test-db");
    if (!process.env.LOCALAPPDATA || path.resolve(opts.parsed?.storage?.dbPath || "").toLowerCase() !== expectedPath.toLowerCase()) {
        throw Error("Refusing: isolated database path did not match.");
    }
    const hello = await admin.command({ hello: 1 });
    if (hello.setName !== "shopeaseLocal" || !hello.isWritablePrimary) throw Error("Isolated replica set is not ready.");
    const db = client.db(DATABASE);
    if (!await db.collection("local_setup").findOne({ _id: "copied-v1" })) {
        throw Error("Refusing: isolated catalog setup marker missing.");
    }
    return db;
}

(async function run() {
    const client = new MongoClient(URI, { serverSelectionTimeoutMS: 5000 });
    try {
        await client.connect();
        const db = await verifyIsolatedDatabase(client);
        const markers = db.collection("local_setup");
        if (await markers.findOne({ _id: MARKER })) {
            console.log("Prices have already been localized. No changes made.");
            return;
        }
        // Public seed data only; no database data is transmitted to DummyJSON.
        const response = await fetch(SOURCE, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw Error("Cannot verify original DummyJSON catalog. No changes made.");
        const catalog = (await response.json()).products;
        if (!Array.isArray(catalog) || !catalog.length) throw Error("Invalid source catalog.");
        const products = await db.collection("products").find({ active: { $ne: false } }).toArray();
        const plan = makePlan(products, catalog);
        console.log("Isolated local catalog:", products.length, "active products");
        console.table(plan.updates.map(({name,category,oldPrice,newPrice}) => ({name,category,oldUSD:oldPrice,newINR:newPrice})));
        if (plan.skipped.length) console.table(plan.skipped.map(({name,reason}) => ({name,reason})));
        console.log("Will reprice:", plan.updates.length, "Skipped:", plan.skipped.length);
        if (!apply) {
            console.log("DRY RUN ONLY. Review the estimates before applying.");
            console.log("To apply this count: node scripts/localize-product-prices.cjs --apply --expected-count=" + plan.updates.length);
            return;
        }
        if (!plan.updates.length || plan.updates.length !== Number(expectedCount.split("=")[1])) {
            throw Error("Update count changed or is zero. Run another dry run; nothing was changed.");
        }

        const session = client.startSession();
        try {
            await session.withTransaction(async () => {
                if (await markers.findOne({ _id: MARKER }, { session })) {
                    throw Error("Price localization already completed.");
                }
                const timestamp = new Date();
                for (const update of plan.updates) {
                    if (!/^[a-f0-9]{24}$/i.test(update.id)) throw Error("Unexpected product ID; transaction aborted.");
                    const result = await db.collection("products").updateOne({
                        _id: new ObjectId(update.id), price: update.oldPrice,
                        name: update.name, category: update.category, image: update.image,
                        active: { $ne: false }
                    }, { $set: { price: update.newPrice, updatedAt: timestamp } }, { session });
                    if (result.matchedCount !== 1) throw Error("Catalog changed during migration; transaction aborted.");
                }
                await markers.insertOne({
                    _id: MARKER, at: timestamp, kind: "India-localized demo prices",
                    source: SOURCE, updates: plan.updates
                }, { session });
            });
        } finally { await session.endSession(); }
        console.log("SUCCESS:", plan.updates.length, "local product prices updated. Original prices preserved in local_setup/" + MARKER + ".");
    } finally { await client.close(); }
})().catch(error => {
    console.error("Price localization failed:", error.message);
    process.exitCode = 1;
});
