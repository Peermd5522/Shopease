"use strict";
const {createHmac,timingSafeEqual}=require("node:crypto");
const {bad,isStoreTest}=require("./storeGuard");
function ready(){
    return isStoreTest() && /^rzp_test_[A-Za-z0-9]+$/.test(process.env.SHOP_RAZORPAY_KEY_ID||"") &&
        Boolean(process.env.SHOP_RAZORPAY_KEY_SECRET);
}
async function api(route,options={}){
    if(!ready())throw bad("Razorpay test keys are not configured.",503);
    const response=await fetch("https://api.razorpay.com/v1"+route,{
        ...options,headers:{
            Authorization:"Basic "+Buffer.from(process.env.SHOP_RAZORPAY_KEY_ID+":"+process.env.SHOP_RAZORPAY_KEY_SECRET).toString("base64"),
            "Content-Type":"application/json"
        },signal:AbortSignal.timeout(15000)
    });
    if(!response.ok)throw bad("Razorpay test service could not complete the request.",502);
    return response.json();
}
function verifySignature(orderId,paymentId,signature){
    if(!ready() || typeof signature!=="string" || !/^[a-f0-9]{64}$/i.test(signature))return false;
    const expected=createHmac("sha256",process.env.SHOP_RAZORPAY_KEY_SECRET).update(orderId+"|"+paymentId).digest();
    return timingSafeEqual(expected,Buffer.from(signature,"hex"));
}
function captured(payment,order){
    return payment?.status==="captured" && payment.captured===true &&
        payment.order_id===order.gatewayOrderId && payment.amount===order.totalPaise && payment.currency==="INR" &&
        /^pay_[A-Za-z0-9]+$/.test(payment.id||"");
}
module.exports={ready,api,verifySignature,captured};
