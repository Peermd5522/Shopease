const mongoose = require("mongoose");
const orderSchema = new mongoose.Schema({
    customer: { type: mongoose.Schema.Types.ObjectId, ref:"User", index:true },
    customerName: {type:String,required:true},
    customerEmail: {type:String},
    phone: {type:String,required:true},
    address: {type:String,required:true},
    items: [{
        productId:{type:mongoose.Schema.Types.ObjectId,ref:"Product",required:true},
        name:{type:String,required:true},
        price:{type:Number,required:true},
        unitPaise:Number,
        quantity:{type:Number,required:true,min:1},
        image:String
    }],
    total:{type:Number,required:true},
    totalPaise:Number,
    requestKey:String,
    requestFingerprint:String,
    status:{type:String,enum:["awaiting_payment","placed","processing","shipped","delivered","cancelled"]},
    paymentMethod:{type:String,enum:["cod","razorpay_test"]},
    paymentStatus:{type:String,enum:["unpaid","pending","paid","cancelled"]},
    gatewayOrderId:String,
    gatewayPaymentId:String,
    gatewayCreatingUntil:Date,
    paidAt:Date,
    stockReserved:{type:Boolean,default:false},
    trackingNumber:String,
    carrier:String,
    history:[{status:String,at:Date}]
},{timestamps:true});
orderSchema.index({customer:1,requestKey:1},{unique:true,partialFilterExpression:{requestKey:{$type:"string"}}});
orderSchema.index({gatewayOrderId:1},{unique:true,sparse:true});
orderSchema.index({gatewayPaymentId:1},{unique:true,sparse:true});
module.exports=mongoose.model("Order",orderSchema);
