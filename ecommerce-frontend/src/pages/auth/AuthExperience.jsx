import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Eye, EyeOff, LoaderCircle, Moon, Sun } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import BrandMark from "../../components/BrandMark";
import GoogleSignIn from "./GoogleSignIn";
import { API_URL } from "../../config";
import "../../styles/auth/Login.css";

function AuthForm({ signup, notice, onBusyChange, theme }) {
    const navigate = useNavigate();
    const { setUser, setToken } = useContext(AuthContext);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [visible, setVisible] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [success, setSuccess] = useState(false);
    const [googleBusy, setGoogleBusy] = useState(false);
    const formDisabled = busy || googleBusy;
    const handleGoogleBusy = useCallback(value => {
        setGoogleBusy(value);
        onBusyChange(value);
    }, [onBusyChange]);
    const requestRef = useRef(null);

    useEffect(() => () => {
        if (requestRef.current) {
            requestRef.current.abort();
            onBusyChange(false);
        }
    }, [onBusyChange]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (requestRef.current || googleBusy) return;
        if (!email.trim() || !password || (signup && !name.trim())) {
            setError("Please complete all fields.");
            return;
        }

        const controller = new AbortController();
        requestRef.current = controller;
        setError("");
        setBusy(true);
        onBusyChange(true);

        try {
            const response = await fetch(`${API_URL}/auth/${signup ? "signup" : "login"}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(signup
                    ? { name: name.trim(), email: email.trim(), password }
                    : { email: email.trim(), password }),
                signal: controller.signal
            });

            const data = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(data?.message || (signup ? "Unable to create your account." : "Unable to sign in."));
            }
            if (!signup && (!data?.user || typeof data.token !== "string" || !data.token)) {
                throw new Error("The server returned an invalid session. Please try again.");
            }
            if (controller.signal.aborted) return;

            setSuccess(true);
            // Give the confirmation a brief moment before navigating.
            if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                await new Promise(resolve => setTimeout(resolve, 280));
            }
            if (controller.signal.aborted) return;

            if (signup) {
                navigate("/login", {
                    replace: true,
                    state: { accountCreated: true }
                });
            } else {
                localStorage.setItem("token", data.token);
                localStorage.setItem("user", JSON.stringify(data.user));
                setUser(data.user);
                setToken(data.token);
                // AuthContext still verifies the token via /auth/me.
                navigate(data.user.role === "admin" ? "/admin" : "/home", { replace: true });
            }
        } catch (err) {
            if (!controller.signal.aborted) {
                setSuccess(false);
                setError(err instanceof TypeError
                    ? "Unable to connect. Please check your connection and try again."
                    : err.message || "Something went wrong. Please try again.");
            }
        } finally {
            if (!controller.signal.aborted) {
                requestRef.current = null;
                setBusy(false);
                onBusyChange(false);
            }
        }
    };

    return (
        <div className={`se-auth-form-content ${success && !signup ? "is-leaving" : ""}`}>
            <h1 id="se-auth-title" className="se-auth-sr-only">
    {signup ? "Create account" : "Sign in"}
</h1>
            {!signup && notice && (
                <p className="se-auth-message is-success" role="status">
                    <Check size={17} aria-hidden="true" /> Account created. You can now sign in.
                </p>
            )}
            <GoogleSignIn theme={theme} disabled={busy} onBusyChange={handleGoogleBusy} />
            <form onSubmit={handleSubmit} aria-labelledby="se-auth-title" aria-busy={formDisabled}>
                {signup && (
                    <div className="se-auth-field">
                        <label htmlFor="se-auth-name">Full name</label>
                        <input id="se-auth-name" name="name" type="text" autoComplete="name"
                            placeholder="Your name" required value={name} disabled={formDisabled}
                            onChange={e => setName(e.target.value)} />
                    </div>
                )}
                <div className="se-auth-field">
                    <label htmlFor="se-auth-email">Email address</label>
                    <input id="se-auth-email" name="email" type="email" autoComplete={signup ? "email" : "username"}
                        placeholder="you@example.com" required value={email} disabled={formDisabled}
                        onChange={e => setEmail(e.target.value)} />
                </div>
                <div className="se-auth-field">
                    <label htmlFor="se-auth-password">Password</label>
                    <div className="se-auth-password">
                        <input id="se-auth-password" name="password" type={visible ? "text" : "password"}
                            autoComplete={signup ? "new-password" : "current-password"} required
                            placeholder={signup ? "Create a password" : "Enter your password"}
                            value={password} disabled={formDisabled} onChange={e => setPassword(e.target.value)} />
                        <button type="button" className="se-auth-eye" aria-label={visible ? "Hide password" : "Show password"}
                            onClick={() => setVisible(value => !value)} disabled={formDisabled}>
                            {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                        </button>
                    </div>
                </div>
                {!signup && <Link to="/forgot-password" style={{ display: "block", margin: "4px 0 10px", textAlign: "right", color: "inherit", fontSize: "13px" }}>Forgot password?</Link>}
                {error && <p className="se-auth-message is-error" role="alert">{error}</p>}
                <button className="se-auth-submit" type="submit" disabled={formDisabled}>
                    <span>{success ? (signup ? "Account created" : "Signed in") : busy
                        ? (signup ? "Creating account..." : "Signing in...")
                        : (signup ? "Create account" : "Sign in")}</span>
                    {success ? <Check size={19} aria-hidden="true" /> : busy
                        ? <LoaderCircle size={19} className="se-auth-spinner" aria-hidden="true" />
                        : <ArrowRight size={19} aria-hidden="true" />}
                </button>
            </form>
        </div>
    );
}

function AuthExperience({ theme, toggleTheme }) {
    const location = useLocation();
    const signup = location.pathname.replace(/\/+$/, "").toLowerCase() === "/signup";
    const [pendingMode, setPendingMode] = useState(null);
    const busy = pendingMode === location.key;
    const handleBusyChange = useCallback(value => {
        setPendingMode(previous => value ? location.key : previous === location.key ? null : previous);
    }, [location.key]);
    const viewportRef = useRef(null);
    const contentRef = useRef(null);

    // Keep the outer glass panel mounted while its form changes size.
    useLayoutEffect(() => {
        const viewport = viewportRef.current;
        const content = contentRef.current;
        if (!viewport || !content || typeof ResizeObserver === "undefined") return;

        const resize = () => {
            viewport.style.height = `${content.offsetHeight}px`;
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(content);
        return () => observer.disconnect();
    }, []);

    const guardLink = event => {
        if (busy || event.currentTarget.getAttribute("aria-current") === "page") event.preventDefault();
    };

    return (
        <main className={`se-auth-stage ${signup ? "is-signup" : "is-login"}`}>
            <div className="se-auth-atmosphere" aria-hidden="true">
                <div className="se-auth-light se-auth-light-one" />
                <div className="se-auth-light se-auth-light-two" />
                <div className="se-auth-light se-auth-light-three" />
            </div>

            {typeof toggleTheme === "function" && (
                <button className="se-auth-theme" type="button" onClick={toggleTheme}
                    aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                    title={theme === "dark" ? "Light mode" : "Dark mode"}>
                    {theme === "dark" ? <Sun size={21} aria-hidden="true" /> : <Moon size={21} aria-hidden="true" />}
                </button>
            )}

            <section className="se-auth-panel" aria-labelledby="se-auth-title">
                <div className="se-auth-brand">
                    <span className="se-auth-mark"><BrandMark size={30} /></span>
                    <span>Shop<em>ease</em></span>
                </div>
                <nav className="se-auth-selector" aria-label="Authentication">
                    <span className="se-auth-lens" aria-hidden="true" />
                    <Link to="/login" aria-current={!signup ? "page" : undefined}
                        aria-disabled={busy || undefined} onClick={guardLink}>Sign in</Link>
                    <Link to="/signup" aria-current={signup ? "page" : undefined}
                        aria-disabled={busy || undefined} onClick={guardLink}>Create account</Link>
                </nav>
                <div className="se-auth-viewport" ref={viewportRef}>
                    <div className="se-auth-measure" ref={contentRef}>
                        <AuthForm key={location.key} signup={signup} theme={theme}
                            notice={location.state?.accountCreated}
                            onBusyChange={handleBusyChange} />
                    </div>
                </div>
            </section>
        </main>
    );
}

export default AuthExperience;
