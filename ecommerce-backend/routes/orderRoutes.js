"use strict";
const express=require("express");
const mongoose=require("mongoose");
const {createHash}=require("node:crypto");
const {rateLimit}=require("express-rate-limit");
const Order=require("../models/Order");
const Product=require("../models/Product");
const User=require("../models/User");
const authMiddleware=require("../middleware/authMiddleware");
const {storeGuard,bad,handle,text,validId,cents}=require("../services/storeGuard");
const {enqueueOrderMail}=require("../services/storeMail");
const gateway=require("../services/razorpayTest");
const router=express.Router();

const visible="customerName customerEmail phone address items total totalPaise status paymentMethod paymentStatus paidAt trackingNumber carrier history createdAt updatedAt";
function present(order){
    const doc=order.toObject?order.toObject():order;
    return Object.fromEntries(["_id",...visible.split(" ")].filter(k=>doc[k]!==undefined).map(k=>[k,doc[k]]));
}
function input(body={}){
    const customerName=text(body.customerName,120), phone=text(body.phone,30), address=text(body.address,500);
    if(!/^[+0-9 ()-]{7,30}$/.test(phone))throw bad("Enter a valid phone number.");
    if(!["cod","razorpay_test"].includes(body.paymentMethod))throw bad("Choose a payment method.");
    if(typeof body.requestKey!=="string"||!/^[a-f0-9-]{36}$/i.test(body.requestKey))throw bad("Invalid order request.");
    if(!Array.isArray(body.items)||body.items.length<1||body.items.length>50)throw bad("Your cart must have 1 to 50 products.");
    const combined=new Map();
    for(const item of body.items){
        if(!validId(item?.productId)||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>99)throw bad("Invalid cart item.");
        const id=item.productId.toLowerCase();
        combined.set(id,(combined.get(id)||0)+item.quantity);
        if(combined.get(id)>99)throw bad("Maximum 99 units per product.");
    }
    const items=[...combined].sort(([a],[b])=>a.localeCompare(b));
    const expected=cents(body.expectedTotal);
    const fingerprint=createHash("sha256").update(JSON.stringify({customerName,phone,address,items,paymentMethod:body.paymentMethod,expected})).digest("hex");
    return {customerName,phone,address,items,paymentMethod:body.paymentMethod,expected,requestKey:body.requestKey,fingerprint};
}
async function reserveOrder(customer,data){
    const existing=await Order.findOne({customer:customer._id,requestKey:data.requestKey});
    if(existing){
        if(existing.requestFingerprint!==data.fingerprint)throw bad("This order request was already used for another cart.",409);
        return existing;
    }
    if(data.paymentMethod==="razorpay_test"&&!gateway.ready())throw bad("Online test payments are not configured.",503);
    try{
        return await mongoose.connection.transaction(async session=>{
            const duplicate=await Order.findOne({customer:customer._id,requestKey:data.requestKey}).session(session);
            if(duplicate){
                if(duplicate.requestFingerprint!==data.fingerprint)throw bad("Order request changed.",409);
                return duplicate;
            }
            const items=[];
            let totalPaise=0;
            for(const [productId,quantity] of data.items){
                const product=await Product.findOneAndUpdate({_id:productId,active:{$ne:false},stock:{$gte:quantity}},
                    {$inc:{stock:-quantity}},{session,returnDocument:"before"});
                if(!product)throw bad("A product is unavailable or has insufficient stock. Refresh your cart.",409);
                const unitPaise=cents(product.price);
                totalPaise+=unitPaise*quantity;
                items.push({productId,name:product.name,price:unitPaise/100,unitPaise,quantity,image:product.image});
            }
            if(!Number.isSafeInteger(totalPaise)||totalPaise!==data.expected)throw bad("Product prices changed. Refresh the cart before ordering.",409);
            if(totalPaise>100000000)throw bad("Order exceeds the local test limit.");
            const cod=data.paymentMethod==="cod";
            const status=cod?"placed":"awaiting_payment";
            const [order]=await Order.create([{
                customer:customer._id,customerName:data.customerName,customerEmail:customer.email,phone:data.phone,address:data.address,
                items,total:totalPaise/100,totalPaise,requestKey:data.requestKey,requestFingerprint:data.fingerprint,
                paymentMethod:data.paymentMethod,paymentStatus:cod?"unpaid":"pending",status,stockReserved:true,history:[{status,at:new Date()}]
            }],{session});
            if(cod)await enqueueOrderMail(order._id,session);
            return order;
        });
    }catch(error){
        if(error.code!==11000)throw error;
        const duplicate=await Order.findOne({customer:customer._id,requestKey:data.requestKey});
        if(!duplicate||duplicate.requestFingerprint!==data.fingerprint)throw bad("Order request conflict.",409);
        return duplicate;
    }
}
async function cancelOrder(id,customerId){
    return mongoose.connection.transaction(async session=>{
        const filter={_id:id,paymentMethod:"cod",stockReserved:true,status:{$in:customerId?["placed"]:["placed","processing"]}};
        if(customerId)filter.customer=customerId;
        const order=await Order.findOneAndUpdate(filter,{$set:{status:"cancelled",paymentStatus:"cancelled",stockReserved:false},$push:{history:{status:"cancelled",at:new Date()}}},{returnDocument:"before",session});
        if(!order)throw bad("This order cannot be cancelled.",409);
        for(const item of order.items){
            const result=await Product.updateOne({_id:item.productId},{$inc:{stock:item.quantity}},{session});
            if(result.matchedCount!==1)throw bad("Inventory record is missing. Contact administrator.",409);
        }
        return Order.findById(id).session(session);
    });
}
async function markPaid(order,payment){
    if(!gateway.captured(payment,order))throw bad("Payment is not captured or does not match this order.",409);
    return mongoose.connection.transaction(async session=>{
        const updated=await Order.findOneAndUpdate({_id:order._id,status:"awaiting_payment",paymentStatus:"pending",gatewayOrderId:order.gatewayOrderId,stockReserved:true},
            {$set:{status:"placed",paymentStatus:"paid",gatewayPaymentId:payment.id,paidAt:new Date()},$push:{history:{status:"placed",at:new Date()}}},
            {session,returnDocument:"after"});
        if(updated){await enqueueOrderMail(updated._id,session);return updated;}
        const prior=await Order.findById(order._id).session(session);
        if(prior?.gatewayPaymentId===payment.id&&prior.paymentStatus==="paid")return prior;
        throw bad("Payment state changed.",409);
    });
}
async function owned(req){
    if(!validId(req.params.id))throw bad("Invalid order ID.");
    const order=await Order.findOne({_id:req.params.id,customer:req.user.id});
    if(!order)throw bad("Order not found.",404);
    return order;
}

router.use(storeGuard,authMiddleware,(req,res,next)=>req.user.role==="customer"?next():res.status(403).json({message:"Customer account required."}));
router.use(rateLimit({windowMs:60000,limit:60,standardHeaders:"draft-7",legacyHeaders:false}));
router.get("/options",(req,res)=>res.json({razorpayTest:gateway.ready()}));
router.post("/",async(req,res)=>{
    try{
        const data=input(req.body);
        const customer=await User.findById(req.user.id).select("+disabledAt");
        if(!customer||customer.disabledAt||customer.role!=="customer")throw bad("Account unavailable.",403);
        const order=await reserveOrder(customer,data);
        res.status(201).json({order:present(order)});
    }catch(error){handle(res,error);}
});
router.get("/mine",async(req,res)=>{
    try{
        const orders=await Order.find({customer:req.user.id}).select(visible).sort({createdAt:-1}).limit(100).lean();
        res.json({orders});
    }catch(error){handle(res,error);}
});
router.get("/:id",async(req,res)=>{
    try{res.json({order:present(await owned(req))});}catch(error){handle(res,error);}
});
router.post("/:id/cancel",async(req,res)=>{
    try{await owned(req);res.json({order:present(await cancelOrder(req.params.id,req.user.id))});}catch(error){handle(res,error);}
});
router.post("/:id/payment-session",async(req,res)=>{
    try{
        let order=await owned(req);
        if(order.status!=="awaiting_payment"||order.paymentMethod!=="razorpay_test"||!gateway.ready())throw bad("Test payment is unavailable for this order.",409);
        if(!order.gatewayOrderId){
            const now=new Date();
            const claim=await Order.findOneAndUpdate({_id:order._id,status:"awaiting_payment",gatewayOrderId:{$exists:false},
                $or:[{gatewayCreatingUntil:{$exists:false}},{gatewayCreatingUntil:{$lte:now}}]},
                {$set:{gatewayCreatingUntil:new Date(Date.now()+45000)}},{returnDocument:"after"});
            if(!claim)throw bad("Payment setup is in progress. Try again shortly.",409);
            const created=await gateway.api("/orders",{method:"POST",body:JSON.stringify({amount:order.totalPaise,currency:"INR",receipt:"se_"+order._id})});
            if(!/^order_[A-Za-z0-9]+$/.test(created.id||"")||created.amount!==order.totalPaise||created.currency!=="INR")throw bad("Invalid gateway order.",502);
            order=await Order.findOneAndUpdate({_id:order._id,status:"awaiting_payment",gatewayOrderId:{$exists:false}},
                {$set:{gatewayOrderId:created.id},$unset:{gatewayCreatingUntil:1}},{returnDocument:"after"});
            if(!order)throw bad("Payment setup changed. Refresh and retry.",409);
        }
        res.json({key:process.env.SHOP_RAZORPAY_KEY_ID,orderId:order.gatewayOrderId,amount:order.totalPaise,currency:"INR"});
    }catch(error){handle(res,error);}
});
router.post("/:id/verify-payment",async(req,res)=>{
    try{
        const order=await owned(req);
        const {razorpay_payment_id:paymentId,razorpay_signature:signature,razorpay_order_id:orderId}=req.body||{};
        if(order.paymentMethod!=="razorpay_test"||!order.gatewayOrderId||orderId!==order.gatewayOrderId||
            typeof paymentId!=="string"||!/^pay_[A-Za-z0-9]+$/.test(paymentId)||!gateway.verifySignature(order.gatewayOrderId,paymentId,signature))
            throw bad("Payment signature could not be verified.");
        const payment=await gateway.api("/payments/"+paymentId);
        res.json({order:present(await markPaid(order,payment))});
    }catch(error){handle(res,error);}
});
router.post("/:id/reconcile",async(req,res)=>{
    try{
        const order=await owned(req);
        if(order.paymentStatus==="paid")return res.json({order:present(order)});
        if(order.paymentMethod!=="razorpay_test"||!order.gatewayOrderId)throw bad("No gateway order to check yet.",409);
        const payments=await gateway.api("/orders/"+order.gatewayOrderId+"/payments");
        const payment=payments.items?.find(p=>gateway.captured(p,order));
        if(!payment)throw bad("No captured test payment found yet.",409);
        res.json({order:present(await markPaid(order,payment))});
    }catch(error){handle(res,error);}
});
module.exports={router,cancelOrder,visible,present,input};
