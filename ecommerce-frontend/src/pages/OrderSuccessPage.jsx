import {useContext,useEffect,useState} from "react";
import {Link,useLocation} from "react-router-dom";
import {AuthContext} from "../context/AuthContext";
import {storeApi,money} from "../lib/storeApi";
import "../styles/OrderSuccessPage.css";
export default function OrderSuccessPage(){
    const {token}=useContext(AuthContext);
    const location=useLocation();
    const orderId=location.state?.orderId;
    const [order,setOrder]=useState(null);
    const [error,setError]=useState("");
    useEffect(()=>{
        if(!orderId)return;
        const controller=new AbortController();
        storeApi(token,`/orders/${orderId}`,{signal:controller.signal}).then(data=>setOrder(data.order))
        .catch(err=>{if(!controller.signal.aborted)setError(err.message);});
        return()=>controller.abort();
    },[token,orderId]);
    const confirmed=order&&["placed","processing","shipped","delivered"].includes(order.status);
    return <div className="order-success"><div className="success-content">
        {confirmed?<><div className="success-icon"><span>✓</span></div><h1>Order successfully placed!</h1><p>Order #{order._id.slice(-8).toUpperCase()} · {money(order.total)}</p></>:<><h1>{orderId&&!order&&!error?"Checking your order...":"View your orders"}</h1><p>{error||"Check your order history for the latest status."}</p></>}
        <Link to="/orders" className="continue-shopping" style={{marginBottom:12}}>View my orders</Link>
        <Link to="/home" className="continue-shopping">Continue shopping <span>→</span></Link>
    </div></div>;
}
