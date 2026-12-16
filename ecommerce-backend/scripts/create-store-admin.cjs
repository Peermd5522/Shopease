"use strict";
const mongoose=require("mongoose");
const bcrypt=require("bcryptjs");
const User=require("../models/User");
const uri="mongodb://127.0.0.1:27018/shopease_google_auth_test?replicaSet=shopeaseLocal&directConnection=true";
(async()=>{
    const email=(process.env.SHOP_TEST_ADMIN_EMAIL||"").trim().toLowerCase();
    const password=process.env.SHOP_TEST_ADMIN_PASSWORD||"";
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<15||Buffer.byteLength(password,"utf8")>72)throw Error("Enter a valid email and a fresh password of 15+ characters, max 72 bytes.");
    await mongoose.connect(uri);
    if(!await mongoose.connection.db.collection("local_setup").findOne({_id:"copied-v1"}))throw Error("Run init-store-test first.");
    const prior=await User.findOne({email});
    if(prior)throw Error("Email already exists. Use a separate test-admin email.");
    await User.create({name:"Local Store Admin",email,password:await bcrypt.hash(password,12),role:"admin"});
    console.log("Local-only administrator created.");
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>mongoose.disconnect());
