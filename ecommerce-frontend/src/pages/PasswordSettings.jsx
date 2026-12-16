import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { API_URL } from "../config";
import "./PasswordSettings.css";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
let sdkPromise;
function loadGoogle() {
    if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
    if (!sdkPromise) {
        sdkPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            const timer = window.setTimeout(fail, 15000);
            function fail() {
                window.clearTimeout(timer);
                script.remove();
                reject(new Error("Google could not load. Please try again."));
            }
            script.src = "https://accounts.google.com/gsi/client";
            script.async = true;
            script.onload = () => {
                window.clearTimeout(timer);
                if (window.google?.accounts?.id) resolve(window.google.accounts.id);
                else fail();
            };
            script.onerror = fail;
            document.head.appendChild(script);
        }).catch(error => { sdkPromise = null; throw error; });
    }
    return sdkPromise;
}

async function passwordRequest(token, path = "", options = {}) {
    const response = await fetch(`${API_URL}/auth/password${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.method && options.method !== "GET" ? { "Content-Type": "application/json" } : {})
        }
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        const error = new Error(data?.message || "Unable to reach password settings.");
        error.status = response.status;
        throw error;
    }
    return data;
}

function GoogleConfirmation({ token, onCredential, busy }) {
    const hostRef = useRef(null);
    const [error, setError] = useState("");
    const [ready, setReady] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const host = hostRef.current;
        let used = false;
        async function setup() {
            try {
                if (!CLIENT_ID) throw new Error("Google sign-in is not configured.");
                const google = await loadGoogle();
                if (controller.signal.aborted) return;
                const { nonce } = await passwordRequest(token, "/google-challenge", {
                    method: "POST", body: "{}", signal: controller.signal
                });
                if (controller.signal.aborted || !host) return;
                google.initialize({
                    client_id: CLIENT_ID,
                    ux_mode: "popup",
                    auto_select: false,
                    nonce,
                    callback: ({ credential } = {}) => {
                        if (used || controller.signal.aborted) return;
                        used = true;
                        onCredential(credential);
                    }
                });
                google.renderButton(host, {
                    type: "standard", shape: "pill", size: "large", theme: "outline",
                    text: "signin", width: Math.max(180, Math.min(320, host.clientWidth))
                });
                setReady(true);
            } catch (err) {
                if (!controller.signal.aborted) setError(err.message);
            }
        }
        setup();
        return () => { controller.abort(); host?.replaceChildren(); };
    }, [token, onCredential, attempt]);

    return (
        <div className="se-password-confirm">
            <p>Confirm with the Google account you used to sign in.</p>
            <div ref={hostRef} inert={busy || !ready || Boolean(error)}
                aria-hidden={!ready || Boolean(error) || undefined} />
            {!ready && !error && <p role="status">Preparing Google confirmation...</p>}
            {error && <>
                <p role="alert" className="profile-error">{error}</p>
                <button type="button" className="profile-cancel-btn" onClick={() => {
                    setError(""); setReady(false); setAttempt(previous => previous + 1);
                }}>Retry Google</button>
            </>}
        </div>
    );
}

function PasswordField({ id, label, value, onChange, current, visible, disabled }) {
    return (
        <div className="profile-field">
            <label htmlFor={id}>{label}</label>
            <input id={id} type={visible ? "text" : "password"} required
                autoComplete={current ? "current-password" : "new-password"} value={value}
                onChange={event => onChange(event.target.value)} disabled={disabled} />
        </div>
    );
}

export default function PasswordSettings() {
    const { token, setUser, setToken } = useContext(AuthContext);
    const navigate = useNavigate();
    const [settings, setSettings] = useState(null);
    const [error, setError] = useState("");
    const [unavailable, setUnavailable] = useState(false);
    const [open, setOpen] = useState(false);
    const [current, setCurrent] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [visible, setVisible] = useState(false);
    const [awaitGoogle, setAwaitGoogle] = useState(false);
    const [busy, setBusy] = useState(false);
    const submitting = useRef(false);

    useEffect(() => {
        if (!token) return;
        const controller = new AbortController();
        passwordRequest(token, "", { signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setSettings(data); })
            .catch(err => {
                if (controller.signal.aborted) return;
                if (err.status === 503 || err.status === 403) setUnavailable(true);
                else setError(err.message);
            });
        return () => controller.abort();
    }, [token]);

    const save = useCallback(async credential => {
        if (submitting.current) return;
        if (!credential && !settings?.hasPassword) {
            setError("Google confirmation was not completed.");
            setAwaitGoogle(false);
            return;
        }
        submitting.current = true;
        setBusy(true);
        setError("");
        try {
            await passwordRequest(token, "", {
                method: "PUT",
                body: JSON.stringify({ newPassword: password,
                    ...(settings?.hasPassword ? { currentPassword: current } : { credential }) })
            });
            // All older local JWTs are now invalid. Start a fresh login.
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            setUser(null);
            setToken(null);
            navigate("/login", { replace: true });
        } catch (err) {
            setError(err.message);
            setAwaitGoogle(false);
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    }, [token, settings, password, current, setToken, setUser, navigate]);

    function submit(event) {
        event.preventDefault();
        setError("");
        if ([...password].length < 15 || new TextEncoder().encode(password).length > 72 || !password.trim()) {
            setError("Use at least 15 characters and no more than 72 UTF-8 bytes.");
            return;
        }
        if (confirm !== password) { setError("Passwords do not match."); return; }
        if (settings.hasPassword) save();
        else setAwaitGoogle(true);
    }

    function cancel() {
        setOpen(false); setAwaitGoogle(false); setCurrent(""); setPassword("");
        setConfirm(""); setVisible(false); setError("");
    }

    if (!token || unavailable) return null;
    return (
        <section className="se-password-settings" aria-labelledby="se-password-title">
            <div className="se-password-heading">
                <LockKeyhole size={20} aria-hidden="true" />
                <div><h3 id="se-password-title">Password &amp; security</h3>
                    {settings && <p>{settings.googleLinked ? "Google connected" : "Email sign-in"}
                        {settings.hasPassword && settings.googleLinked ? " / Password enabled" : ""}</p>}
                </div>
            </div>
            {!settings && !error && <p role="status">Loading password settings...</p>}
            {settings && !open && <button className="profile-edit-btn se-password-action" type="button"
                onClick={() => { setError(""); setOpen(true); }}>
                {settings.hasPassword ? "Change password" : "Create password"}
            </button>}
            {settings && open && <form onSubmit={submit} className="se-password-form">
                {settings.hasPassword && <PasswordField id="se-current-password" label="Current password"
                    value={current} onChange={setCurrent} current visible={visible} disabled={busy || awaitGoogle} />}
                <PasswordField id="se-new-password" label="New password" value={password} onChange={setPassword}
                    visible={visible} disabled={busy || awaitGoogle} />
                <PasswordField id="se-confirm-password" label="Confirm new password" value={confirm} onChange={setConfirm}
                    visible={visible} disabled={busy || awaitGoogle} />
                <p className="se-password-hint">Use at least 15 characters. Maximum 72 UTF-8 bytes.</p>
                <button type="button" className="se-password-visibility" aria-pressed={visible}
                    disabled={busy} onClick={() => setVisible(value => !value)}>
                    {visible ? <EyeOff size={16} /> : <Eye size={16} />} {visible ? "Hide passwords" : "Show passwords"}
                </button>
                {awaitGoogle && <GoogleConfirmation token={token} onCredential={save} busy={busy} />}
                <div className="profile-actions">
                    {!awaitGoogle && <button className="profile-save-btn" type="submit" disabled={busy}>
                        {busy ? "Saving..." : settings.hasPassword ? "Save password" : "Continue with Google confirmation"}
                    </button>}
                    <button className="profile-cancel-btn" type="button" disabled={busy} onClick={cancel}>Cancel</button>
                </div>
                {busy && <p role="status">Saving password...</p>}
                <p className="se-password-hint">After saving, sign in again with your new password.</p>
            </form>}
            {error && <p className="profile-error" role="alert">{error}</p>}
        </section>
    );
}
