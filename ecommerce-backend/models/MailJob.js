const mongoose=require("mongoose");
const schema=new mongoose.Schema({
    order:{type:mongoose.Schema.Types.ObjectId,ref:"Order",required:true},
    kind:{type:String,enum:["customer","owner"],required:true},
    status:{type:String,enum:["pending","sending","sent","failed"],default:"pending"},
    tries:{type:Number,default:0},
    retryAt:{type:Date,default:Date.now},
    leaseUntil:Date,
    sentAt:Date
},{timestamps:true});
schema.index({order:1,kind:1},{unique:true});
module.exports=mongoose.model("MailJob",schema);
