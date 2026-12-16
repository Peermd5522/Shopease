"use strict";
const mongoose = require("mongoose");
const { isLocalAuthTest } = require("../middleware/localAuthSession");
const origins = new Set(["http://127.0.0.1:5173", "http://localhost:5173"]);
function isStoreTest() {
    return process.env.SHOPEASE_STORE_TEST === "true" && isLocalAuthTest() &&
        mongoose.connection.port === 27018 &&
        mongoose.connection.getClient().options.replicaSet === "shopeaseLocal";
}
function storeGuard(req,res,next) {
    res.set("Cache-Control","no-store");
    if (!isStoreTest()) return res.status(503).json({message:"Store upgrades require the isolated commerce test server."});
    if (!origins.has(req.get("Origin"))) return res.status(403).json({message:"Origin not allowed."});
    if (["POST","PUT","PATCH"].includes(req.method) && !req.is("application/json")) return res.status(415).json({message:"Expected JSON."});
    next();
}
function bad(message, status=400) { const error = new Error(message); error.status = status; return error; }
function handle(res,error) {
    if (error.status && Number.isInteger(error.status)) return res.status(error.status).json({message:error.message});
    console.error("Store request failed:", error.name || "Error");
    return res.status(500).json({message:"Unable to complete this request."});
}
function text(value,max,required=true) {
    if (typeof value !== "string") throw bad("Invalid text field.");
    const result=value.trim();
    if (result.length>max || (required && !result)) throw bad("Check the required fields and length.");
    return result;
}
function validId(value) { return typeof value==="string" && /^[a-f0-9]{24}$/i.test(value); }
function cents(value) {
    if (typeof value!=="number" || !Number.isFinite(value) || value<0.01 || value>10000000 ||
        Math.abs(value*100-Math.round(value*100))>1e-6) throw bad("Use a positive INR price with at most two decimals.");
    return Math.round(value*100);
}
module.exports={isStoreTest,storeGuard,bad,handle,text,validId,cents};
