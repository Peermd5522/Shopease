import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { API_URL } from "../../config";
import "../../styles/auth/GoogleSignIn.css";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
let sdkPromise;

function loadGoogle() {
    if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
    if (sdkPromise) return sdkPromise;

    sdkPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        const timeout = window.setTimeout(() => fail(), 15000);
        const fail = () => {
            window.clearTimeout(timeout);
            script.remove();
            reject(new Error("Google sign-in could not load. Check your connection and try again."));
        };
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = () => {
            window.clearTimeout(timeout);
            if (window.google?.accounts?.id) resolve(window.google.accounts.id);
            else fail();
        };
        script.onerror = fail;
        document.head.appendChild(script);
    }).catch(error => {
        sdkPromise = null;
        throw error;
    });

    return sdkPromise;
}

function GoogleSignIn({ theme, disabled, onBusyChange }) {
    const { setUser, setToken } = useContext(AuthContext);
    const navigate = useNavigate();
    const hostRef = useRef(null);
    const [attempt, setAttempt] = useState(0);
    const [ready, setReady] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    // A theme change need not invalidate a nonce or restart a pending login.
    const themeRef = useRef(theme);
    useEffect(() => { themeRef.current = theme; }, [theme]);
    const disabledRef = useRef(disabled);
    useEffect(() => { disabledRef.current = disabled; }, [disabled]);

    useEffect(() => {
        if (!CLIENT_ID) return;
        const controller = new AbortController();
        const host = hostRef.current;
        let observer;
        let inFlight = false;
        let lastWidth = 0;

        const handleCredential = async ({ credential } = {}) => {
            if (controller.signal.aborted || disabledRef.current || inFlight) return;
            inFlight = true;
            setBusy(true);
            onBusyChange(true);
            setError("");
            try {
                const response = await fetch(`${API_URL}/auth/google`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ credential }),
                    signal: controller.signal
                });
                const data = await response.json().catch(() => null);
                if (!response.ok || !data?.user || typeof data.token !== "string" || !data.token) {
                    throw new Error(data?.message || "Google sign-in failed. Please try again.");
                }
                if (controller.signal.aborted) return;
                localStorage.setItem("token", data.token);
                localStorage.setItem("user", JSON.stringify(data.user));
                setUser(data.user);
                setToken(data.token);
                navigate("/home", { replace: true });
            } catch (err) {
                if (!controller.signal.aborted) {
                    setReady(false);
                    setError(err instanceof TypeError ? "Unable to connect to ShopEase." : err.message);
                    host?.replaceChildren();
                }
            } finally {
                if (!controller.signal.aborted) {
                    inFlight = false;
                    setBusy(false);
                    onBusyChange(false);
                }
            }
        };

        const setup = async () => {
            try {
                const google = await loadGoogle();
                if (controller.signal.aborted) return;
                const response = await fetch(`${API_URL}/auth/google/challenge`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: "{}",
                    signal: controller.signal
                });
                const data = await response.json().catch(() => null);
                if (!response.ok || !data?.nonce) throw new Error(data?.message || "Google sign-in is unavailable.");
                if (controller.signal.aborted || !host) return;

                google.initialize({
                    client_id: CLIENT_ID,
                    ux_mode: "popup",
                    callback: handleCredential,
                    nonce: data.nonce,
                    auto_select: false
                });

                const render = () => {
                    const width = Math.min(400, Math.floor(host.clientWidth));
                    if (width <= 0 || width === lastWidth || inFlight) return;
                    lastWidth = width;
                    host.replaceChildren();
                    google.renderButton(host, {
                        type: "standard",
                        size: "large",
                        theme: themeRef.current === "dark" ? "filled_black" : "outline",
                        shape: "pill",
                        text: width >= 210 ? "continue_with" : "signin",
                        logo_alignment: "left",
                        width
                    });
                };
                render();
                if (typeof ResizeObserver !== "undefined") {
                    observer = new ResizeObserver(render);
                    observer.observe(host);
                }
                setReady(true);
            } catch (err) {
                if (!controller.signal.aborted) setError(err instanceof TypeError
                    ? "Unable to reach the ShopEase backend."
                    : err.message || "Google sign-in is unavailable.");
            }
        };

        setup();
        return () => {
            controller.abort();
            observer?.disconnect();
            host?.replaceChildren();
            if (inFlight) onBusyChange(false);
        };
    }, [attempt, navigate, onBusyChange, setToken, setUser]);

    function retry() {
        setError("");
        setReady(false);
        setAttempt(value => value + 1);
    }

    return (
        <div className="se-social">
            <div className="se-social-options">
                <div className="se-social-google-wrap">
                    {CLIENT_ID ? (
                        <>
                            <div className="se-social-google" ref={hostRef}
                                inert={disabled || busy || !ready || Boolean(error)}
                                aria-hidden={!ready || busy || Boolean(error) || undefined}
                                data-hidden={!ready || busy || Boolean(error)} />
                            {busy ? (
                                <p className="se-social-status" role="status"><LoaderCircle size={16} className="se-auth-spinner" /> Signing in…</p>
                            ) : !ready && !error ? (
                                <p className="se-social-status" role="status">Loading Google…</p>
                            ) : null}
                            {error && (
                                <button type="button" className="se-social-retry"
                                    onClick={retry} disabled={disabled}>Retry Google</button>
                            )}
                        </>
                    ) : (
                        <button className="se-social-unavailable" type="button" disabled>
                            Google — not configured
                        </button>
                    )}
                </div>
                <button className="se-social-unavailable se-social-apple" type="button" disabled
                    aria-label="Apple sign-in is not configured">
                    <span>Apple</span>
                    <small>Setup required</small>
                </button>
            </div>
            {error && <p className="se-auth-message is-error" role="alert">{error}</p>}
            <div className="se-social-divider"><span>or use email</span></div>
        </div>
    );
}

export default GoogleSignIn;
