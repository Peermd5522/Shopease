import {
    createContext,
    useEffect,
    useState
} from "react";

import {
    Navigate,
    useLocation
} from "react-router-dom";

import { API_URL } from "../config";

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext();

function AuthProvider({ children }) {

    const location = useLocation();

    const [user, setUser] = useState(null);

    const [token, setToken] = useState(() =>
        localStorage.getItem("token") || null
    );

    const [verifiedToken, setVerifiedToken] = useState(null);

    const loading = Boolean(
        token && verifiedToken !== token
    );

    const authenticated = Boolean(
        user && token && verifiedToken === token
    );

    useEffect(() => {

        if (!token) return;

        const controller = new AbortController();

        const verifySession = async () => {

            try {

                const response = await fetch(
                    `${API_URL}/auth/me`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        },
                        signal: controller.signal
                    }
                );

                if (!response.ok) {
                    throw new Error("Invalid session");
                }

                const data = await response.json();

                if (!data.user) {
                    throw new Error("User not found");
                }

                if (controller.signal.aborted) return;

                setUser(data.user);
                setVerifiedToken(token);

                localStorage.setItem(
                    "user",
                    JSON.stringify(data.user)
                );

            } catch {

                if (controller.signal.aborted) return;

                localStorage.removeItem("token");
                localStorage.removeItem("user");

                setUser(null);
                setToken(null);
                setVerifiedToken(null);

            }
        };

        verifySession();

        return () => controller.abort();

    }, [token]);

    const pathname = location.pathname
        .replace(/\/+$/, "")
        .toLowerCase();

    const isPublicRoute =
        pathname === "/login" ||
        pathname === "/signup" ||
        pathname === "/forgot-password" ||
        pathname === "/reset-password";

    return (

        <AuthContext.Provider
            value={{
                user,
                setUser,
                token,
                setToken,
                loading,
                authenticated
            }}
        >

            {isPublicRoute ? children : loading ? (

                <div
                    role="status"
                    style={{
                        minHeight: "100vh",
                        display: "grid",
                        placeItems: "center"
                    }}
                >
                    Verifying session...
                </div>

            ) : authenticated ? (

                children

            ) : (

                <Navigate to="/login" replace />

            )}

        </AuthContext.Provider>

    );
}

export default AuthProvider;
