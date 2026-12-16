import {useContext,useEffect,useState} from "react";
import {AuthContext} from "../../context/AuthContext";
import {storeApi} from "../../lib/storeApi";
import "../StoreUpgrade.css";
export default function AdminCustomers(){
    const {token}=useContext(AuthContext);
    const [data,setData]=useState(null);
    const [search,setSearch]=useState("");
    const [error,setError]=useState("");
    const [busy,setBusy]=useState("");
    useEffect(()=>{
        const controller=new AbortController();
        storeApi(token,"/store-admin/customers",{signal:controller.signal}).then(setData)
        .catch(err=>{if(!controller.signal.aborted)setError(err.message);});
        return()=>controller.abort();
    },[token]);
    async function toggle(customer){
        if(busy||!window.confirm(customer.disabled?"Restore this customer?":"Suspend this customer and revoke their local sessions?"))return;
        setBusy(customer._id);setError("");
        try{
            await storeApi(token,`/store-admin/customers/${customer._id}`,{method:"PATCH",body:{disabled:!customer.disabled}});
            setData(previous=>({...previous,customers:previous.customers.map(item=>item._id===customer._id?{...item,disabled:!customer.disabled}:item)}));
        }catch(err){setError(err.message);}finally{setBusy("");}
    }
    const rows=data?.customers.filter(item=>[item.name,item.email].some(value=>(value||"").toLowerCase().includes(search.toLowerCase())))||[];
    return <main className="se-store-page"><header className="se-store-header"><div><h1>Customers</h1><p>{data?`${data.count} registered customers · showing up to 200 recent accounts`:"Manage local customer access"}</p></div></header>
        {error&&<p role="alert" className="se-store-error">{error}</p>}
        <section className="se-store-card"><label htmlFor="customer-search">Search name or email</label><input id="customer-search" type="search" value={search} onChange={e=>setSearch(e.target.value)}/>
            {!data&&!error?<p role="status">Loading customers...</p>:<div className="se-store-table"><table><thead><tr><th>Name</th><th>Email</th><th>Registered</th><th>Access</th><th>Action</th></tr></thead><tbody>
                {rows.map(customer=><tr key={customer._id}><td>{customer.name}</td><td>{customer.email}</td><td>{customer.createdAt?new Date(customer.createdAt).toLocaleDateString():"—"}</td><td><span className="se-store-badge">{customer.disabled?"Suspended":"Active"}</span></td><td><button className="se-store-action" disabled={Boolean(busy)} onClick={()=>toggle(customer)}>{customer.disabled?"Restore":"Suspend"}</button></td></tr>)}
                {rows.length===0&&<tr><td colSpan={5}>No matching customers.</td></tr>}
            </tbody></table></div>}
        </section>
    </main>;
}
