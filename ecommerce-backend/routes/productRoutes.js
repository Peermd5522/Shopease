"use strict";
const express=require("express");
const Product=require("../models/Product");
const authMiddleware=require("../middleware/authMiddleware");
const adminMiddleware=require("../middleware/adminMiddleware");
const {storeGuard,bad,handle,text,validId,cents}=require("../services/storeGuard");
const router=express.Router();
function fields(body={}){
    const name=text(body.name,160),category=text(body.category,80),brand=text(body.brand??"",120,false),
        sku=text(body.sku??"",80,false),description=text(body.description??"",4000,false),image=text(body.image??"",2000,false);
    if(image&&!/^https:\/\//i.test(image)&&!/^\/(?!\/)[A-Za-z0-9/_\-.]+$/.test(image))throw bad("Image must be HTTPS or a local media path.");
    if(!Number.isInteger(body.stock)||body.stock<0||body.stock>1000000)throw bad("Stock must be a non-negative integer.");
    if(typeof body.rating!=="number"||!Number.isFinite(body.rating)||body.rating<0||body.rating>5)throw bad("Rating must be between 0 and 5.");
    return {name,category,brand,sku,description,image,price:cents(body.price)/100,stock:body.stock,rating:body.rating,active:body.active!==false};
}
router.get("/",async(req,res)=>{
    try{res.json(await Product.find({active:{$ne:false}}));}catch(error){handle(res,error);}
});
router.get("/:id",async(req,res)=>{
    try{
        if(!validId(req.params.id))throw bad("Invalid product ID.");
        const product=await Product.findOne({_id:req.params.id,active:{$ne:false}});
        if(!product)throw bad("Product not found.",404);
        res.json(product);
    }catch(error){handle(res,error);}
});
router.post("/",storeGuard,authMiddleware,adminMiddleware,async(req,res)=>{
    try{res.status(201).json({message:"Product added.",product:await Product.create(fields(req.body))});}catch(error){handle(res,error);}
});
router.put("/:id",storeGuard,authMiddleware,adminMiddleware,async(req,res)=>{
    try{
        if(!validId(req.params.id)||!Number.isInteger(req.body?.expectedStock))throw bad("Reload product details before saving.");
        const product=await Product.findOneAndUpdate({_id:req.params.id,stock:req.body.expectedStock},{$set:fields(req.body)},
            {returnDocument:"after",runValidators:true});
        if(!product)throw bad("Product stock changed. Reload before editing.",409);
        res.json({message:"Product updated.",product});
    }catch(error){handle(res,error);}
});
router.delete("/:id",storeGuard,authMiddleware,adminMiddleware,async(req,res)=>{
    try{
        if(!validId(req.params.id))throw bad("Invalid product ID.");
        const product=await Product.findByIdAndUpdate(req.params.id,{$set:{active:false}});
        if(!product)throw bad("Product not found.",404);
        res.json({message:"Product archived. Existing order history retained."});
    }catch(error){handle(res,error);}
});
module.exports=router;
