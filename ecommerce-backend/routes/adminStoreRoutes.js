"use strict";
const express=require("express");
const User=require("../models/User");
const Product=require("../models/Product");
const Order=require("../models/Order");
const MailJob=require("../models/MailJob");
const authMiddleware=require("../middleware/authMiddleware");
const adminMiddleware=require("../middleware/adminMiddleware");
const {productAdminAccess}=require("../middleware/productAdminAccess");
const {storeGuard,bad,handle,text,validId}=require("../services/storeGuard");
const {cancelOrder}=require("./orderRoutes");
const router=express.Router();
router.get("/products",authMiddleware,productAdminAccess,async(req,res)=>{
    try{res.json(await Product.find().sort({name:1}).limit(1000).lean());}catch(error){handle(res,error);}
});
router.get("/products/:id",authMiddleware,productAdminAccess,async(req,res)=>{
    try{
        if(!validId(req.params.id))throw bad("Invalid product ID.");
        const product=await Product.findById(req.params.id);
        if(!product)throw bad("Product not found.",404);
        res.json(product);
    }catch(error){handle(res,error);}
});
// Customer and order management still require the isolated commerce sandbox.
router.use(storeGuard,authMiddleware,adminMiddleware);
router.get("/customers",async(req,res)=>{
    try{
        const count=await User.countDocuments({role:"customer"});
        const customers=await User.find({role:"customer"}).select("name email createdAt +disabledAt").sort({createdAt:-1}).limit(200).lean();
        res.json({count,customers:customers.map(({_id,name,email,createdAt,disabledAt})=>({_id,name,email,createdAt,disabled:Boolean(disabledAt)}))});
    }catch(error){handle(res,error);}
});
router.patch("/customers/:id",async(req,res)=>{
    try{
        if(!validId(req.params.id)||typeof req.body?.disabled!=="boolean")throw bad("Invalid customer change.");
        const change=req.body.disabled?{$set:{disabledAt:new Date()}}:{$unset:{disabledAt:1}};
        change.$inc={authVersion:1};
        if(req.body.disabled)change.$unset={resetPasswordHash:1,resetPasswordExpiresAt:1,resetForVersion:1};
        const result=await User.updateOne({_id:req.params.id,role:"customer"},change);
        if(!result.matchedCount)throw bad("Customer not found.",404);
        res.json({message:req.body.disabled?"Customer suspended.":"Customer restored."});
    }catch(error){handle(res,error);}
});
router.get("/orders",async(req,res)=>{
    try{
        const orders=await Order.find({customer:{$exists:true}}).select("customerName customerEmail items total status paymentStatus paymentMethod phone address carrier trackingNumber createdAt").sort({createdAt:-1}).limit(200).lean();
        const jobs=await MailJob.find({order:{$in:orders.map(o=>o._id)}}).select("order kind status").lean();
        res.json({orders:orders.map(o=>({...o,mail:jobs.filter(j=>String(j.order)===String(o._id)).map(({kind,status})=>({kind,status}))}))});
    }catch(error){handle(res,error);}
});
router.patch("/orders/:id",async(req,res)=>{
    try{
        const id=req.params.id;
        if(!validId(id))throw bad("Invalid order ID.");
        const status=req.body?.status;
        if(status==="cancelled"){await cancelOrder(id,null);return res.json({message:"Order cancelled and stock restored."});}
        if(!["processing","shipped","delivered"].includes(status))throw bad("Invalid order status.");
        const previous={processing:"placed",shipped:"processing",delivered:"shipped"}[status];
        if(!previous)throw bad("Invalid order status.");
        const order=await Order.findOne({_id:id,status:previous,customer:{$exists:true}});
        if(!order)throw bad("Order status has changed.",409);
        if(order.paymentMethod==="razorpay_test"&&order.paymentStatus!=="paid")throw bad("Payment must be captured before fulfillment.",409);
        const set={status};
        if(status==="shipped"){set.trackingNumber=text(req.body.trackingNumber,120);set.carrier=text(req.body.carrier,80);}
        if(status==="delivered"&&order.paymentMethod==="cod"){
            // Admin confirmation of COD collection, not an external settlement record.
            if(req.body.codCollected!==true)throw bad("Confirm that cash was collected.");
            set.paymentStatus="paid";set.paidAt=new Date();
        }
        const result=await Order.updateOne({_id:id,status:previous},{$set:set,$push:{history:{status,at:new Date()}}});
        if(!result.modifiedCount)throw bad("Order status changed. Reload.",409);
        res.json({message:"Order updated."});
    }catch(error){handle(res,error);}
});
router.get("/analytics",async(req,res)=>{
    try{
        const paid={customer:{$exists:true},paymentStatus:"paid",paidAt:{$type:"date"}};
        const start=new Date();start.setUTCHours(0,0,0,0);start.setUTCDate(start.getUTCDate()-6);
        const [customers,products,lowStock,outOfStock,orders,pending,sales,daily,top]=await Promise.all([
            User.countDocuments({role:"customer"}),Product.countDocuments({active:{$ne:false}}),
            Product.countDocuments({active:{$ne:false},stock:{$gt:0,$lte:5}}),
            Product.countDocuments({active:{$ne:false},stock:{$lte:0}}),
            Order.countDocuments({customer:{$exists:true}}),
            Order.countDocuments({customer:{$exists:true},status:"awaiting_payment"}),
            Order.aggregate([{$match:paid},{$group:{_id:null,totalPaise:{$sum:"$totalPaise"},count:{$sum:1}}}]),
            Order.aggregate([{$match:{...paid,paidAt:{$gte:start}}},{$group:{_id:{$dateToString:{format:"%Y-%m-%d",date:"$paidAt",timezone:"UTC"}},paise:{$sum:"$totalPaise"}}},{$sort:{_id:1}}]),
            Order.aggregate([{$match:paid},{$unwind:"$items"},{$group:{_id:"$items.productId",name:{$first:"$items.name"},units:{$sum:"$items.quantity"}}},{$sort:{units:-1}},{$limit:5}])
        ]);
        const days=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);const day=d.toISOString().slice(0,10);return {day,paise:daily.find(x=>x._id===day)?.paise||0};});
        res.json({customers,products,lowStock,outOfStock,orders,pending,revenuePaise:sales[0]?.totalPaise||0,paidOrders:sales[0]?.count||0,days,top});
    }catch(error){handle(res,error);}
});
module.exports=router;
