import { useContext,useEffect,useState } from "react";
import { Link } from "react-router-dom";
import { Package, Plus, Users, ClipboardList, ChartNoAxesCombined } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { storeApi,money } from "../../lib/storeApi";
import "../StoreUpgrade.css";

const cards=[
    {to:"/admin/products",title:"Manage products",description:"Inventory, prices and availability.",Icon:Package},
    {to:"/admin/products/add",title:"Add product",description:"Create a new catalog item.",Icon:Plus},
    {to:"/admin/orders",title:"Orders",description:"Manage delivery and order status.",Icon:ClipboardList},
    {to:"/admin/customers",title:"Customers",description:"Registered customers and account access.",Icon:Users}
];
export default function AdminDashboard(){
    const {token}=useContext(AuthContext);
    const [data,setData]=useState(null);
    const [error,setError]=useState("");
    useEffect(()=>{
        const controller=new AbortController();
        storeApi(token,"/store-admin/analytics",{signal:controller.signal}).then(setData)
        .catch(err=>{if(!controller.signal.aborted)setError(err.message);});
        return()=>controller.abort();
    },[token]);
    const max=data?Math.max(1,...data.days.map(day=>day.paise)):1;
    return <main className="se-store-page">
        <header className="se-store-header"><div><h1>Admin dashboard</h1><p>ShopEase local store overview</p></div></header>
        {error&&<p className="se-store-error" role="alert">{error}</p>}
        {!data&&!error&&<p role="status">Loading store analytics...</p>}
        {data&&<>
            <div className="se-store-stats">{[
                ["Test revenue",money(data.revenuePaise/100)],["Total orders",data.orders],
                ["Registered customers",data.customers],["Active products",data.products]
            ].map(([label,value])=><div className="se-store-card se-store-stat" key={label}><p className="se-store-muted">{label}</p><strong>{value}</strong></div>)}</div>
            <div className="se-store-grid">
                <section className="se-store-card"><h2><ChartNoAxesCombined size={18}/> Paid sales · 7 days (UTC)</h2><div className="se-store-chart">
                    {data.days.map(day=><div key={day.day}><span>{money(day.paise/100)}</span><div className="bar-slot"><div className="bar" style={{height:`${day.paise/max*100}%`}}/></div><span>{day.day.slice(5)}</span></div>)}
                </div><p className="se-store-muted">Captured test payments and delivered COD orders only.</p></section>
                <section className="se-store-card"><h2>Inventory & payments</h2>{[["Low stock (1–5)",data.lowStock],["Out of stock",data.outOfStock],["Awaiting payment",data.pending],["Paid orders",data.paidOrders]].map(([label,value])=><div className="se-store-line" key={label}><span>{label}</span><strong>{value}</strong></div>)}</section>
            </div>
        </>}
        <div className="se-store-grid" style={{marginTop:22}}>{cards.map(({to,title,description,Icon})=><Link key={to} to={to} className="se-store-card se-store-navcard"><Icon size={26}/><h2>{title}</h2><p className="se-store-muted">{description}</p></Link>)}</div>
        {data&&<section className="se-store-card" style={{marginTop:22}}><h2>Top-selling products</h2>{data.top.length===0?<p className="se-store-muted">No paid orders yet.</p>:data.top.map(product=><div className="se-store-line" key={product._id}><span>{product.name}</span><strong>{product.units} sold</strong></div>)}</section>}
    </main>;
}
