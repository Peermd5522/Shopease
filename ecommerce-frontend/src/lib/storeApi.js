import { API_URL } from "../config";
export async function storeApi(token, path, options = {}) {
    const headers={...(token?{Authorization:`Bearer ${token}`}:{})};
    if(options.body!==undefined)headers["Content-Type"]="application/json";
    const response=await fetch(`${API_URL}${path}`,{...options,headers,
        body:options.body===undefined?undefined:JSON.stringify(options.body)});
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw new Error(data?.message||"Request failed. Please try again.");
    return data;
}
export const money=amount=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(amount)||0);
export const orderStatus=status=>({
    awaiting_payment:"Awaiting payment",placed:"Placed",processing:"Processing",shipped:"Shipped",
    delivered:"Delivered",cancelled:"Cancelled"
}[status]||"Unknown");
