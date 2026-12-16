"use strict";
const express=require("express");
const bcrypt=require("bcryptjs");
const {randomBytes,createHash}=require("node:crypto");
const {rateLimit}=require("express-rate-limit");
const User=require("../models/User");
const {storeGuard}=require("../services/storeGuard");
const {sendTestMail}=require("../services/storeMail");
const router=express.Router();
const hash=value=>createHash("sha256").update(value).digest("hex");
const generic={message:"If this account supports password recovery, reset instructions will be sent."};
const passwordValid=value=>typeof value==="string" && [...value].length>=15 && Buffer.byteLength(value,"utf8")<=72 && value.trim();
router.use(storeGuard);
router.use(rateLimit({windowMs:15*60*1000,limit:15,standardHeaders:"draft-7",legacyHeaders:false}));
router.post("/request",async(req,res)=>{
    const started=Date.now();
    try{
        const email=req.body?.email;
        if(typeof email==="string" && email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){
            const user=await User.findOne({email:email.trim().toLowerCase(),role:"customer"}).select("+disabledAt +googleSub +passwordConfigured +authVersion +password");
            if(user && !user.disabledAt && (!user.googleSub || user.passwordConfigured===true)){
                const token=randomBytes(32).toString("base64url");
                const version=user.authVersion??0;
                const result=await User.updateOne({_id:user._id,password:user.password,disabledAt:null},{$set:{
                    resetPasswordHash:hash(token),resetPasswordExpiresAt:new Date(Date.now()+15*60*1000),resetForVersion:version
                }});
                if(result.modifiedCount===1){
                    // Use a fixed local URL, never a Host header or user-provided redirect.
                    void sendTestMail({to:user.email,subject:"Reset your ShopEase password",key:"reset-"+randomBytes(12).toString("hex"),
                        body:"Use this link within 15 minutes:\nhttp://127.0.0.1:5173/reset-password#token="+token+"\n\nIf you did not request a reset, ignore this message."}).catch(()=>console.error("Local reset email delivery failed."));
                }
            }
        }
    }catch{console.error("Local password recovery request not completed.");}
    // Same public response and a bounded minimum response time, including unknown emails.
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,600-(Date.now()-started))));
    res.json(generic);
});
router.post("/reset",async(req,res)=>{
    const {token,newPassword}=req.body||{};
    if(typeof token!=="string" || !/^[A-Za-z0-9_-]{43}$/.test(token) || !passwordValid(newPassword))
        return res.status(400).json({message:"Invalid reset link or password. Use at least 15 characters (max 72 UTF-8 bytes)."});
    try{
        const digest=hash(token);
        const user=await User.findOne({role:"customer",disabledAt:null,resetPasswordHash:digest,resetPasswordExpiresAt:{$gt:new Date()}})
            .select("+resetForVersion +authVersion +password");
        if(!user || user.resetForVersion!==(user.authVersion??0)) return res.status(400).json({message:"Reset link is invalid or expired."});
        const password=await bcrypt.hash(newPassword,12);
        const result=await User.updateOne({_id:user._id,password:user.password,disabledAt:null,resetPasswordHash:digest,resetPasswordExpiresAt:{$gt:new Date()}},
            {$set:{password,passwordConfigured:true},$inc:{authVersion:1},$unset:{resetPasswordHash:1,resetPasswordExpiresAt:1,resetForVersion:1}});
        if(result.modifiedCount!==1)return res.status(400).json({message:"Reset link is invalid or expired."});
        return res.json({message:"Password reset. Sign in with your new password."});
    }catch{return res.status(500).json({message:"Unable to reset password."});}
});
module.exports=router;
