"use strict";
const path=require("node:path");
const {randomBytes}=require("node:crypto");
const backend=path.resolve(__dirname,"..");
if(path.basename(path.dirname(backend))!=="ShopEase"||process.cwd()!==backend)throw Error("Run inside original ShopEase/ecommerce-backend.");
const clientId=(process.env.GOOGLE_CLIENT_ID||"").trim();
if(!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(clientId))throw Error("Set GOOGLE_CLIENT_ID.");
const uri="mongodb://127.0.0.1:27018/shopease_google_auth_test?replicaSet=shopeaseLocal&directConnection=true";
Object.assign(process.env,{MONGO_URI:uri,JWT_SECRET:randomBytes(64).toString("base64"),PORT:"3000",
    GOOGLE_CLIENT_ID:clientId,GOOGLE_AUTH_LOCAL_TEST:"true",SHOPEASE_STORE_TEST:"true",AI_SERVICE_URL:"http://127.0.0.1:8000"});
// Preview is default, regardless of configuration in the old .env.
process.env.SHOP_TEST_MAIL_MODE=process.env.SHOP_TEST_MAIL_MODE==="resend"?"resend":"preview";
for(const key of ["SHOP_TEST_RESEND_KEY","SHOP_TEST_MAIL_TO","SHOP_TEST_MAIL_FROM","SHOP_OWNER_EMAIL","SHOP_RAZORPAY_KEY_ID","SHOP_RAZORPAY_KEY_SECRET"]){
    process.env[key]=process.env[key]||"";
}
const mongoose=require("mongoose");
const original=mongoose.connect;
mongoose.connect=function(value,...args){
    if(value!==uri||process.env.MONGO_URI!==uri)throw Error("Atlas connection blocked.");
    return original.call(this,value,...args);
};
console.log("Starting isolated commerce test (127.0.0.1:27018). Atlas blocked.");
require("../server");
