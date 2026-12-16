"use strict";
const path=require("node:path");
const {MongoClient}=require("mongoose").mongo;
const root=path.resolve(__dirname,"../..");
if(path.basename(root)!=="ShopEase")throw Error("Use the original ShopEase project.");
const targetDirect="mongodb://127.0.0.1:27018/?directConnection=true";
const sourceUri="mongodb://127.0.0.1:27017/?directConnection=true";
const targetUri="mongodb://127.0.0.1:27018/?replicaSet=shopeaseLocal&directConnection=true";
const dbName="shopease_google_auth_test";
const wait=ms=>new Promise(r=>setTimeout(r,ms));

(async()=>{
    const bootstrap=new MongoClient(targetDirect,{serverSelectionTimeoutMS:5000});
    try{
        await bootstrap.connect();
        const opts=await bootstrap.db("admin").command({getCmdLineOpts:1});
        if (
            (opts.parsed?.replication?.replSetName ??
            opts.parsed?.replication?.replSet) !== "shopeaseLocal" ||
            Number(opts.parsed?.net?.port) !== 27018 ||
            opts.parsed?.net?.bindIp !== "127.0.0.1"
        )
            throw Error("Port 27018 is not the expected isolated replica set.");
        const expectedPath=path.join(process.env.LOCALAPPDATA||"", "ShopEase","commerce-test-db");
        if(!process.env.LOCALAPPDATA||path.resolve(opts.parsed?.storage?.dbPath||"").toLowerCase()!==path.resolve(expectedPath).toLowerCase())
            throw Error("Replica database path did not match the isolated ShopEase directory.");
        try{await bootstrap.db("admin").command({replSetGetStatus:1});}
        catch(error){
            if(error.code!==94)throw error;
            await bootstrap.db("admin").command({replSetInitiate:{_id:"shopeaseLocal",members:[{_id:0,host:"127.0.0.1:27018"}]}});
        }
    }finally{await bootstrap.close();}
    const dest=new MongoClient(targetUri,{serverSelectionTimeoutMS:30000});
    try{
        await dest.connect();
        for(let i=0;i<30;i++){
            const hello=await dest.db("admin").command({hello:1});
            if(hello.setName==="shopeaseLocal"&&hello.isWritablePrimary)break;
            if(i===29)throw Error("Local replica set did not become primary.");
            await wait(1000);
        }
        const db=dest.db(dbName);
        if(await db.collection("local_setup").findOne({_id:"copied-v1"})){
            console.log("Local store database already initialized. No data copied or overwritten.");
            return;
        }
        const names=["users","products","orders","local_setup"];
        for(const name of names){
            if(await db.collection(name).estimatedDocumentCount())throw Error("Target contains data without setup marker. Refusing to overwrite.");
            try{await db.createCollection(name);}catch(e){if(e.code!==48)throw e;}
        }
        const source=new MongoClient(sourceUri,{serverSelectionTimeoutMS:5000});
        try{
            await source.connect();
            const src=source.db(dbName);
            const snapshot={};
            for(const name of names.slice(0,3)){
                snapshot[name]=await src.collection(name).find().limit(10001).toArray();
                if(snapshot[name].length>10000)throw Error("Test collection too large for this setup script.");
            }
            for(const user of snapshot.users){
                delete user.resetPasswordHash;delete user.resetPasswordExpiresAt;delete user.resetForVersion;
            }
            const session=dest.startSession();
            try{
                await session.withTransaction(async()=>{
                    for(const name of names.slice(0,3)){
                        if(await db.collection(name).countDocuments({}, {session}))throw Error("Target changed; copy aborted.");
                        if(snapshot[name].length)await db.collection(name).insertMany(snapshot[name],{session});
                    }
                    await db.collection("local_setup").insertOne({_id:"copied-v1",at:new Date()},{session});
                });
            }finally{await session.endSession();}
            console.log("Copied isolated local test collections (read-only source):",Object.fromEntries(names.slice(0,3).map(n=>[n,snapshot[n].length])));
        }finally{await source.close();}
    }finally{await dest.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
