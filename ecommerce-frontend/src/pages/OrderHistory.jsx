import { useContext,useEffect,useState } from "react";
import { Link } from "react-router-dom";
import { Package, CreditCard } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { storeApi,money,orderStatus } from "../lib/storeApi";
import "./StoreUpgrade.css";

let checkoutPromise;
function loadCheckout(){
    if(window.Razorpay)return Promise.resolve(window.Razorpay);
    if(!checkoutPromise)checkoutPromise=new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        const timer=window.setTimeout(fail,15000);
        function fail(){window.clearTimeout(timer);script.remove();reject(new Error("Payment checkout could not load."));}
        script.src="https://checkout.razorpay.com/v1/checkout.js";script.async=true;
        script.onload=()=>{window.clearTimeout(timer);if(window.Razorpay)resolve(window.Razorpay);else fail();};
        script.onerror=fail;document.head.appendChild(script);
    }).catch(error=>{checkoutPromise=null;throw error;});
    return checkoutPromise;
}
const steps=["placed","processing","shipped","delivered"];
export default function OrderHistory(){
    const {token}=useContext(AuthContext);
    const [orders,setOrders]=useState(null);
    const [error,setError]=useState("");
    const [busy,setBusy]=useState("");
    useEffect(()=>{
        const controller=new AbortController();
        storeApi(token,"/orders/mine",{signal:controller.signal}).then(data=>setOrders(data.orders))
        .catch(err=>{if(!controller.signal.aborted)setError(err.message);});
        return()=>controller.abort();
    },[token]);
    function update(order){setOrders(previous=>previous.map(item=>item._id===order._id?order:item));}
    async function action(order,kind){
        if(busy)return;
        if(kind==="cancel"&&!window.confirm("Cancel this order? Reserved stock will be restored."))return;
        setBusy(order._id);setError("");
        try{const result=await storeApi(token,`/orders/${order._id}/${kind}`,{method:"POST",body:{}});update(result.order);}
        catch(err){setError(err.message);}finally{setBusy("");}
    }
    async function pay(order){
        if(busy)return;setBusy(order._id);setError("");
        try{
            const session=await storeApi(token,`/orders/${order._id}/payment-session`,{method:"POST",body:{}});
            const Razorpay=await loadCheckout();
            const checkout=new Razorpay({
                key:session.key,amount:session.amount,currency:session.currency,order_id:session.orderId,
                name:"ShopEase",description:"Test payment only",theme:{color:"#782c49"},
                handler:async response=>{
                    try{
                        const result=await storeApi(token,`/orders/${order._id}/verify-payment`,{method:"POST",body:response});
                        update(result.order);
                    }catch(err){setError(err.message+" Use Check payment to reconcile.");}
                    finally{setBusy("");}
                },
                modal:{ondismiss:()=>setBusy("")}
            });
            checkout.on("payment.failed",()=>setError("Test payment was not completed. You may retry or check its status."));
            checkout.open();
        }catch(err){setError(err.message);setBusy("");}
    }
    return <main className="se-store-page">
        <header className="se-store-header"><div><h1>My orders</h1><p>Track your ShopEase purchases and test payments.</p></div><Link className="se-store-action" to="/home">Continue shopping</Link></header>
        {error&&<p role="alert" className="se-store-error">{error}</p>}
        {!orders&&!error&&<p role="status">Loading orders...</p>}
        {orders?.length===0&&<div className="se-store-card"><Package size={28}/><h2>No orders yet</h2><Link to="/home">Browse products</Link></div>}
        <div className="se-store-stack">{orders?.map(order=><article key={order._id} className="se-store-card">
            <div className="se-store-order-head"><div><h2>Order #{order._id.slice(-8).toUpperCase()}</h2><p className="se-store-muted">{new Date(order.createdAt).toLocaleString()} · {order.paymentMethod==="cod"?"Cash on delivery":"Razorpay test"}</p></div><span className="se-store-badge">{orderStatus(order.status)}</span></div>
            {order.items.map(item=><div key={item._id||item.productId} className="se-store-line"><span>{item.name} × {item.quantity}</span><strong>{money(item.price*item.quantity)}</strong></div>)}
            <div className="se-store-line"><span>Total</span><strong>{money(order.total)}</strong></div>
            {steps.includes(order.status)&&<ol className="se-store-timeline">{steps.map((step,index)=><li key={step} className={index<=steps.indexOf(order.status)?"done":""}>{orderStatus(step)}</li>)}</ol>}
            {order.trackingNumber&&<p>Tracking: {order.carrier} · {order.trackingNumber}</p>}
            <p className="se-store-muted">Payment: {order.paymentStatus}</p>
            <div className="se-store-row" style={{marginTop:12}}>
                {order.status==="placed"&&order.paymentMethod==="cod"&&<button className="se-store-action" disabled={Boolean(busy)} onClick={()=>action(order,"cancel")}>Cancel order</button>}
                {order.status==="awaiting_payment"&&<><button className="se-store-action primary" disabled={Boolean(busy)} onClick={()=>pay(order)}><CreditCard size={17}/> Pay in test mode</button><button className="se-store-action" disabled={Boolean(busy)} onClick={()=>action(order,"reconcile")}>Check payment</button></>}
            </div>
        </article>)}</div>
    </main>;
}
