
import { useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./CheckoutPage.css";
import { AuthContext } from "../context/AuthContext";
import { storeApi, money } from "../lib/storeApi";

function CheckoutPage(props) {
    const [customerName, setCustomerName] = useState("");
    const [phone, setPhone] = useState("");
    const [address, setAddress] = useState("");
    const [error, setError] = useState("");

    const navigate = useNavigate();
    const { token, user } = useContext(AuthContext);
    const [method, setMethod] = useState("cod");
    const [online, setOnline] = useState(false);
    const [busy, setBusy] = useState(false);
    const submitting = useRef(false);
    useEffect(() => {
        const controller = new AbortController();
        storeApi(token, "/orders/options", { signal: controller.signal })
            .then(data => setOnline(data.razorpayTest))
            .catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [token]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting.current || !props.cart.length) return;
        submitting.current = true;
        setBusy(true);
        setError("");
        try {
            const keyName = "se-checkout-request-" + (user?._id || user?.id || "customer");
            let requestKey = sessionStorage.getItem(keyName);
            if (!requestKey) {
                requestKey = crypto.randomUUID();
                sessionStorage.setItem(keyName, requestKey);
            }
            const data = await storeApi(token, "/orders", {
                method: "POST",
                body: { customerName, phone, address, paymentMethod: method, requestKey,
                    items: props.cart.map(item => ({ productId: item._id, quantity: item.quantity })),
                    expectedTotal: Number(props.total.toFixed(2))
                }
            });
            sessionStorage.removeItem(keyName);
            props.clearCart();
            navigate(data.order.status === "awaiting_payment" ? "/orders" : "/order-success", { state: { orderId: data.order._id } });
        } catch (err) {
            setError(err.message || "Order placement failed.");
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <div className="checkout-page">

            <div className="checkout-header">
                <p className="checkout-eyebrow">SHOPEASE / CHECKOUT</p>
                <h1>Complete your order.</h1>
                <p>Just a few details before your order is on its way.</p>
            </div>

            <form className="checkout-layout" onSubmit={handleSubmit}>

                <section className="checkout-details">

                    <div className="checkout-section-heading">
                        <span className="checkout-step">01</span>
                        <div>
                            <h2>Delivery details</h2>
                            <p>Where should we deliver your order?</p>
                        </div>
                    </div>

                    <div className="checkout-fields">

                        <div className="checkout-field">
                            <label>Full name</label>
                            <input
                                type="text"
                                placeholder="Enter your full name"
                                value={customerName} disabled={busy}
                                onChange={(e) => setCustomerName(e.target.value)}
                                required
                            />
                        </div>

                        <div className="checkout-field">
                            <label>Phone number</label>
                            <input
                                type="tel"
                                placeholder="Enter your phone number"
                                value={phone} disabled={busy}
                                onChange={(e) => setPhone(e.target.value)}
                                required
                            />
                        </div>

                        <div className="checkout-field">
                            <label>Delivery address</label>
                            <textarea
                                placeholder="Enter your complete delivery address"
                                value={address} disabled={busy}
                                onChange={(e) => setAddress(e.target.value)}
                                required
                            />
                        </div>

                    </div>

                    <fieldset style={{ border: 0, padding: 0, margin: "18px 0" }} disabled={busy}>
                        <legend style={{ fontWeight: 700, marginBottom: 10 }}>Payment method</legend>
                        <label style={{ display: "block", marginBottom: 8 }}>
                            <input type="radio" name="payment" checked={method === "cod"} onChange={() => setMethod("cod")} /> Cash on delivery (test)
                        </label>
                        <label style={{ display: "block" }}>
                            <input type="radio" name="payment" checked={method === "razorpay_test"} onChange={() => setMethod("razorpay_test")} disabled={!online} /> Razorpay test payment {online ? "" : "(not configured)"}
                        </label>
                    </fieldset>
                    {error && (
                        <div><p className="checkout-error" role="alert">{error}</p><Link to="/orders">Check my orders before retrying</Link></div>
                    )}

                </section>

                <aside className="checkout-summary">

                    <div className="checkout-section-heading">
                        <span className="checkout-step">02</span>
                        <div>
                            <h2>Order summary</h2>
                            <p>Review your items</p>
                        </div>
                    </div>

                    <div className="checkout-items">

                        {props.cart.map((item) => (
                            <div className="checkout-item" key={item._id}>

                                <div className="checkout-item-image">
                                    <img src={item.image} alt={item.name} />
                                    <span>{item.quantity}</span>
                                </div>

                                <div className="checkout-item-info">
                                    <h3>{item.name}</h3>
                                    <p>{money(item.price)} × {item.quantity}</p>
                                </div>

                                <strong>
                                    {money(item.price * item.quantity)}
                                </strong>

                            </div>
                        ))}

                    </div>

                    <div className="checkout-total">
                        <span>Total</span>
                        <strong>{money(props.total)}</strong>
                    </div>

                    <button
                        className="place-order-btn"
                        type="submit"
                        disabled={props.cart.length === 0 || busy}
                    >
                        {busy ? "Submitting..." : method === "razorpay_test" ? "Continue to test payment" : "Place Order"} <span>→</span>
                    </button>

                    <p className="checkout-secure-note">
                        <span>✓</span> Your order details are securely submitted.
                    </p>

                </aside>

            </form>
        </div>
    );
}

export default CheckoutPage;
