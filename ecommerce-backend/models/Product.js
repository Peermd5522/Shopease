const mongoose = require("mongoose");
const productSchema = new mongoose.Schema({
    name:{type:String,required:true,trim:true,maxlength:160},
    brand:{type:String,trim:true,maxlength:120},
    sku:{type:String,trim:true,maxlength:80},
    price:{type:Number,required:true,min:0.01,max:10000000},
    stock:{type:Number,default:0,min:0,max:1000000,validate:Number.isInteger},
    category:{type:String,required:true,trim:true,maxlength:80},
    image:{type:String,maxlength:2000},
    description:{type:String,maxlength:4000},
    rating:{type:Number,default:0,min:0,max:5},
    active:{type:Boolean,default:true}
},{timestamps:true});
module.exports=mongoose.model("Product",productSchema);
