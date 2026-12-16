import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import BrandMark from "../../components/BrandMark";
import { storeApi } from "../../lib/storeApi";
import "../../styles/auth/Login.css";
import "../StoreUpgrade.css";

export default function PasswordRecovery(){
    const location=useLocation();
    const reset=location.pathname.replace(/\/+$/,"")==="/reset-password";
    const [token]=useState(()=>new URLSearchParams(location.hash.slice(1)).get("token")||"");
    const [email,setEmail]=useState("");
    const [password,setPassword]=useState("");
    const [confirm,setConfirm]=useState("");
    const [visible,setVisible]=useState(false);
    const [busy,setBusy]=useState(false);
    const [message,setMessage]=useState("");
    const [error,setError]=useState("");
    async function submit(event){
        event.preventDefault();if(busy)return;setError("");
        if(reset&&(password!==confirm||[...password].length<15||new TextEncoder().encode(password).length>72)){
            setError("Passwords must match and contain at least 15 characters (max 72 UTF-8 bytes).");return;
        }
        setBusy(true);
        try{
            const result=await storeApi(null,reset?"/auth/recovery/reset":"/auth/recovery/request",{
                method:"POST",body:reset?{token,newPassword:password}:{email:email.trim()}
            });
            setMessage(result.message);setPassword("");setConfirm("");
            if(reset)window.history.replaceState(window.history.state,"",location.pathname);
        }catch(err){setError(err.message);}finally{setBusy(false);}
    }
    return <main className="se-auth-stage is-login">
        <div className="se-auth-atmosphere" aria-hidden="true"><div className="se-auth-light se-auth-light-one"/><div className="se-auth-light se-auth-light-two"/><div className="se-auth-light se-auth-light-three"/></div>
        <section className="se-auth-panel se-store-recovery" aria-labelledby="recovery-title">
            <div className="se-auth-brand"><span className="se-auth-mark"><BrandMark size={30}/></span><span>Shop<em>ease</em></span></div>
            <h1 id="recovery-title">{reset?"Choose a new password":"Forgot password?"}</h1>
            <p>{reset?"Enter your new ShopEase password.":"Enter the email address for your ShopEase account."}</p>
            {message?<p className="se-auth-message is-success" role="status">{message}</p>:<form onSubmit={submit}>
                {reset?<>
                    <div className="se-auth-field"><label htmlFor="recovery-new">New password</label><div className="se-auth-password">
                        <input id="recovery-new" type={visible?"text":"password"} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy}/>
                        <button type="button" className="se-auth-eye" aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button>
                    </div></div>
                    <div className="se-auth-field"><label htmlFor="recovery-confirm">Confirm password</label><input id="recovery-confirm" type={visible?"text":"password"} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required disabled={busy}/></div>
                    {!token&&<p className="se-auth-message is-error">This link is incomplete. Request another reset link.</p>}
                </>:<div className="se-auth-field"><label htmlFor="recovery-email">Email address</label><input id="recovery-email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy}/></div>}
                {error&&<p className="se-auth-message is-error" role="alert">{error}</p>}
                <button className="se-auth-submit" disabled={busy||(reset&&!token)} type="submit"><span>{busy?"Please wait...":reset?"Reset password":"Send reset link"}</span><ArrowRight size={19}/></button>
            </form>}
            <p className="se-store-row" style={{justifyContent:"center",marginTop:18}}><Link to="/login">Back to sign in</Link>{reset&&<Link to="/forgot-password">Request another link</Link>}</p>
        </section>
    </main>;
}
