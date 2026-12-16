import {useContext,useEffect,useState} from "react";
import {AuthContext} from "../../context/AuthContext";
import {storeApi,money,orderStatus} from "../../lib/storeApi";
import "../StoreUpgrade.css";
const next={placed:"processing",processing:"shipped",shipped:"delivered"};
function OrderCard({order,onUpdate,busy}){
    const [carrier,setCarrier]=useState(order.carrier||"");
    const [trackingNumber,setTracking]=useState(order.trackingNumber||"");
    const [codCollected,setCollected]=useState(false);
    const target=next[order.status];
    return <article className="se-store-card">
        <div className="se-store-order-head"><div><h2>#{order._id.slice(-8).toUpperCase()} · {order.customerName}</h2><p className="se-store-muted">{order.customerEmail} · {new Date(order.createdAt).toLocaleString()}</p></div><span className="se-store-badge">{orderStatus(order.status)}</span></div>
        <p className="se-store-muted">{order.phone} · {order.address}</p>
        {order.items.map(item=><div className="se-store-line" key={item._id||item.productId}><span>{item.name} × {item.quantity}</span><strong>{money(item.price*item.quantity)}</strong></div>)}
        <div className="se-store-line"><span>{order.paymentMethod==="cod"?"Cash on delivery":"Online test"} · {order.paymentStatus}</span><strong>{money(order.total)}</strong></div>
        {order.mail?.length>0&&<p className="se-store-muted">Email jobs: {order.mail.map(mail=>`${mail.kind}: ${mail.status}`).join(" · ")}</p>}
        {order.trackingNumber&&<p>Tracking: {order.carrier} · {order.trackingNumber}</p>}
        {target==="shipped"&&<div className="se-store-grid"><div><label htmlFor={order._id+"carrier"}>Carrier</label><input id={order._id+"carrier"} value={carrier} onChange={e=>setCarrier(e.target.value)}/></div><div><label htmlFor={order._id+"tracking"}>Tracking number</label><input id={order._id+"tracking"} value={trackingNumber} onChange={e=>setTracking(e.target.value)}/></div></div>}
        {target==="delivered"&&order.paymentMethod==="cod"&&<label><input type="checkbox" checked={codCollected} onChange={e=>setCollected(e.target.checked)}/> Confirm cash collected</label>}
        <div className="se-store-row" style={{marginTop:12}}>
            {target&&<button className="se-store-action primary" disabled={busy||(target==="shipped"&&(!carrier.trim()||!trackingNumber.trim()))||(target==="delivered"&&order.paymentMethod==="cod"&&!codCollected)}
                onClick={()=>onUpdate(order._id,{status:target,carrier,trackingNumber,codCollected})}>Mark {orderStatus(target).toLowerCase()}</button>}
            {order.paymentMethod==="cod"&&["placed","processing"].includes(order.status)&&<button className="se-store-action" disabled={busy} onClick={()=>onUpdate(order._id,{status:"cancelled"})}>Cancel order</button>}
            {order.status==="awaiting_payment"&&<p className="se-store-muted">Awaiting captured test payment. Stock is reserved.</p>}
        </div>
    </article>;
}
export default function AdminOrders(){
    const {token}=useContext(AuthContext);
    const [orders,setOrders]=useState(null);
    const [filter,setFilter]=useState("all");
    const [error,setError]=useState("");
    const [busy,setBusy]=useState("");
    useEffect(()=>{
        const controller=new AbortController();
        storeApi(token,"/store-admin/orders",{signal:controller.signal}).then(data=>setOrders(data.orders))
        .catch(err=>{if(!controller.signal.aborted)setError(err.message);});
        return()=>controller.abort();
    },[token]);
    async function update(id,body){
        if(busy||!window.confirm("Update this order to "+orderStatus(body.status)+"?"))return;
        setBusy(id);setError("");
        try{await storeApi(token,`/store-admin/orders/${id}`,{method:"PATCH",body});const data=await storeApi(token,"/store-admin/orders");setOrders(data.orders);}
        catch(err){setError(err.message);}finally{setBusy("");}
    }
    const filtered=orders?.filter(order=>filter==="all"||order.status===filter);
    return <main className="se-store-page"><header className="se-store-header"><div><h1>Manage orders</h1><p>Up to 200 recent orders, fulfillment and tracking.</p></div><div><label htmlFor="admin-order-filter">Order status</label><select id="admin-order-filter" value={filter} onChange={e=>setFilter(e.target.value)}>{["all","awaiting_payment","placed","processing","shipped","delivered","cancelled"].map(status=><option key={status} value={status}>{status==="all"?"All orders":orderStatus(status)}</option>)}</select></div></header>
        {error&&<p role="alert" className="se-store-error">{error}</p>}
        {!orders&&!error&&<p role="status">Loading orders...</p>}
        {filtered?.length===0&&<p>No matching orders.</p>}
        <div className="se-store-stack">{filtered?.map(order=><OrderCard key={order._id} order={order} onUpdate={update} busy={Boolean(busy)}/>)}</div>
    </main>;
}
