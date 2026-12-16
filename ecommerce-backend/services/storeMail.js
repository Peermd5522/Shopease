"use strict";
const fs=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const {isStoreTest}=require("./storeGuard");
const MailJob=require("../models/MailJob");
const Order=require("../models/Order");
const previewDir=()=>path.join(process.env.LOCALAPPDATA || os.homedir(),"ShopEase","mail-preview");
function emailMode(){
    return process.env.SHOP_TEST_MAIL_MODE==="resend" ? "resend" : "preview";
}
async function sendTestMail({to,subject,body,key}){
    if(!isStoreTest()) throw Error("Mail requires the isolated store database");
    // Even when external delivery is enabled, NEVER mail the customer list in test mode.
    if(emailMode()==="resend"){
        const recipient=process.env.SHOP_TEST_MAIL_TO;
        const from=process.env.SHOP_TEST_MAIL_FROM;
        const apiKey=process.env.SHOP_TEST_RESEND_KEY;
        if(!recipient || !from || !apiKey) throw Error("Test email configuration missing");
        const response=await fetch("https://api.resend.com/emails",{
            method:"POST",
            headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":key},
            body:JSON.stringify({from,to:[recipient],subject:"[ShopEase TEST] "+subject,text:"Intended recipient: "+to+"\n\n"+body}),
            signal:AbortSignal.timeout(10000)
        });
        if(!response.ok) throw Error("Test email delivery rejected");
        return;
    }
    const dir=previewDir();
    await fs.mkdir(dir,{recursive:true,mode:0o700});
    await fs.writeFile(path.join(dir,key.replace(/[^A-Za-z0-9_-]/g,"-")+".txt"),
        "LOCAL TEST PREVIEW - no email sent\nTo: "+to+"\nSubject: "+subject+"\n\n"+body,{encoding:"utf8",mode:0o600});
}
async function enqueueOrderMail(orderId,session){
    await MailJob.create([{order:orderId,kind:"customer"},{order:orderId,kind:"owner"}],{session});
}
function startMailWorker(){
    let running=false;
    async function tick(){
        if(running || !isStoreTest())return;
        running=true;
        try{
            const now=new Date();
            // A worker crash releases the lease; cap attempts to avoid repeated external requests.
            await MailJob.updateMany({status:"sending",leaseUntil:{$lte:now},tries:{$gte:3}},{$set:{status:"failed"}});
            const job=await MailJob.findOneAndUpdate({
                tries:{$lt:3},$or:[
                    {status:"pending",retryAt:{$lte:now}},
                    {status:"sending",leaseUntil:{$lte:now}}
                ]
            },{$set:{status:"sending",leaseUntil:new Date(Date.now()+60000)},$inc:{tries:1}},{returnDocument:"after"});
            if(!job)return;
            try{
                const order=await Order.findById(job.order).lean();
                if(!order)throw Error("Order unavailable");
                const buyer=job.kind==="customer";
                const lines=order.items.map(item=>item.name+" x "+item.quantity).join("\n");
                await sendTestMail({
                    to:buyer?order.customerEmail:(process.env.SHOP_OWNER_EMAIL || "Store owner"),
                    subject:(buyer?"Order confirmation ":"New order ")+order._id,
                    body:"ShopEase test order "+order._id+"\n"+lines+"\nTotal: INR "+order.total.toFixed(2)+"\nPayment method: "+order.paymentMethod+"\nView in your ShopEase account.",
                    key:"order-"+job._id
                });
                await MailJob.updateOne({_id:job._id,tries:job.tries},{$set:{status:"sent",sentAt:new Date()}});
            }catch{
                await MailJob.updateOne({_id:job._id,tries:job.tries},{$set:{status:job.tries>=3?"failed":"pending",retryAt:new Date(Date.now()+60000)}});
            }
        }catch(error){console.error("Local mail worker:",error.name||"Error");}
        finally{running=false;}
    }
    const interval=setInterval(tick,2000);
    interval.unref();
    void tick();
}
module.exports={sendTestMail,enqueueOrderMail,startMailWorker,previewDir,emailMode};
