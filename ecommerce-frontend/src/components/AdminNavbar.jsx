import { Link, useNavigate } from "react-router-dom";
import { useContext } from "react";
import { Store, LogOut } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import "../styles/AdminNavbar.css";

function AdminNavbar() {
    const navigate = useNavigate();

    const { setUser, setToken } = useContext(AuthContext);

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        setUser(null);
        setToken(null);

        navigate("/login", { replace: true });
    };

    return (
        <header className="admin-navbar">

            <Link
                to="/home"
                className="admin-glass admin-brand-capsule"
                aria-label="ShopEase - Back to store"
            >
                <Store size={23} strokeWidth={1.8} />

                <span className="admin-brand-copy">
                    <strong>ShopEase</strong>
                    <small>Store administration</small>
                </span>
            </Link>

            <button
                type="button"
                className="admin-glass admin-logout-capsule"
                onClick={handleLogout}
            >
                <LogOut size={19} strokeWidth={1.8} />
                <span>Logout</span>
            </button>

        </header>
    );
}

export default AdminNavbar;