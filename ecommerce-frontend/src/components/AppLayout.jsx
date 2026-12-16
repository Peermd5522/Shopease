import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Navbar from "./Navbar";
import AdminNavbar from "./AdminNavbar";

function AppLayout({
    children,
    navbarProps,
    chatOpen,
    setChatOpen
}) {
    const location = useLocation();
    const navigate = useNavigate();

    const path =
        location.pathname.replace(/\/+$/, "").toLowerCase() || "/";

    if (path === "/home") {
        return (
            <>
                <Navbar
                    {...navbarProps}
                    chatOpen={chatOpen}
                    setChatOpen={setChatOpen}
                />
                {children}
            </>
        );
    }

    // Only the admin dashboard has the two glass capsules.

    if (path === "/admin") {
        return (
            <>
                <AdminNavbar />
                {children}
            </>
        );
    }

    if (path === "/" || path === "/login" || path === "/signup" || path === "/forgot-password" || path === "/reset-password") {
        return children;
    }

    const handleBack = () => {

        if (path === "/checkout") {
            navigate("/cart");
        } else if (path === "/order-success") {
            navigate("/home", { replace: true });
        } else if (path === "/admin/products") {
            navigate("/admin");
        } else if (path.startsWith("/admin/products/")) {
            navigate("/admin/products");
        } else if (path.startsWith("/admin/")) {
            navigate("/admin");
        } else if (window.history.state?.idx > 0) {
            navigate(-1);
        } else {
            navigate("/home");
        }
    };

    return (
        <>
            <div className="page-back-slot">
                <button
                    type="button"
                    className="admin-glass page-return-glass"
                    aria-label="Go back"
                    title="Go back"
                    onClick={handleBack}
                >
                    <ArrowLeft
                        size={21}
                        strokeWidth={1.9}
                        aria-hidden="true"
                    />
                </button>
            </div>

            {children}
        </>
    );
}

export default AppLayout;
