import { money } from "../../lib/storeApi";
import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../../styles/admin/AdminProducts.css";
import { AuthContext } from "../../context/AuthContext";
import Toast from "../../components/Toast";
import { API_URL } from "../../config";

function AdminProducts() {

    const { token } = useContext(AuthContext);

    const [products, setProducts] = useState([]);
    const [loadError, setLoadError] = useState("");
    const [loading, setLoading] = useState(true);
    const [reload, setReload] = useState(0);

    const [deleteProduct, setDeleteProduct] = useState(null);

    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("all");

    const [showToast, setShowToast] = useState(false);
    const [toastMessage, setToastMessage] = useState("");

    const navigate = useNavigate();


    // =========================
    // Fetch Products
    // =========================

    useEffect(() => {
        if (!token) return;
        const controller = new AbortController();

        async function fetchProducts() {
            setLoading(true);
            setLoadError("");
            try {
                const response = await fetch(API_URL + "/store-admin/products", {
                    headers: { Authorization: "Bearer " + token },
                    signal: controller.signal
                });
                const data = await response.json().catch(() => null);
                if (!response.ok || !Array.isArray(data)) {
                    throw new Error(data?.message || "Could not load the product catalog.");
                }
                if (!controller.signal.aborted) setProducts(data);
            } catch (error) {
                if (!controller.signal.aborted) setLoadError(error.message);
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        fetchProducts();
        return () => controller.abort();
    }, [token, reload]);


    // =========================
    // Archive Product
    // =========================

    const handleDelete = async (id) => {

        try {

            const response = await fetch(
                `${API_URL}/products/${id}`,
                {
                    method: "DELETE",

                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message ||
                    "Failed to delete product"
                );
            }


            // Show success toast

            setToastMessage(
                "Product archived successfully"
            );

            setShowToast(true);


            setTimeout(() => {
                setShowToast(false);
            }, 2500);


            // Remove deleted product from UI

            setProducts((prevProducts) =>
                prevProducts.map(product => product._id === id ? {...product, active:false} : product)
            );


        } catch (error) {

            console.error(
                "Delete error:",
                error
            );

            alert(error.message);
        }
    };


    // =========================
    // Get Unique Categories
    // =========================

    const categories = [
        ...new Set(
            products
                .map((product) => product.category)
                .filter(Boolean)
        )
    ];


    // =========================
    // Filter Products
    // =========================

    const filteredProducts = products.filter((product) => {

        const matchesSearch =
            product.name
                .toLowerCase()
                .includes(search.toLowerCase());


        const matchesCategory =
            category === "all" ||
            product.category === category;


        return matchesSearch && matchesCategory;

    });


    return (

        <div className="admin-products">


            <Toast
                show={showToast}
                message={toastMessage}
            />


            <div className="admin-products-header">

                <div>

                    <h1>
                        Products
                    </h1>

                    <p>
                        Manage the products in your store.
                    </p>

                </div>


                <button
                    className="add-product-button"
                    disabled={loading || Boolean(loadError)}
                    onClick={() =>
                        navigate("/admin/products/add")
                    }
                >
                    + Add Product
                </button>

            </div>


            <div className="admin-products-toolbar">


                {/* Search */}

                <div className="admin-search">

                    <span className="admin-search-icon">
                        🔍
                    </span>

                    <input
                        type="text"
                        placeholder="Search products..."
                        value={search}
                        onChange={(e) =>
                            setSearch(e.target.value)
                        }
                    />

                </div>


                {/* Category */}

                <select
                    className="admin-category-filter"
                    value={category}
                    onChange={(e) =>
                        setCategory(e.target.value)
                    }
                >

                    <option value="all">
                        All Categories
                    </option>


                    {categories.map((category) => (

                        <option
                            key={category}
                            value={category}
                        >
                            {category}
                        </option>

                    ))}

                </select>

            </div>


            {!loading && !loadError && (
                <p className="admin-product-count">

                    {filteredProducts.length}{" "}

                    {filteredProducts.length === 1
                        ? "product"
                        : "products"}

                </p>
            )}


            <div className="admin-products-grid">

                {loading ? (
                    <p role="status">Loading products…</p>
                ) : loadError ? (
                    <div className="admin-products-empty" role="alert">
                        <h2>Could not load products</h2>
                        <p>{loadError}</p>
                        <button onClick={() => setReload(count => count + 1)}>Try again</button>
                    </div>
                ) : filteredProducts.length > 0 ? (

                    filteredProducts.map((product) => (

                        <div
                            className="admin-product-card"
                            key={product._id}
                        >


                            {/* Product Image */}

                            <div className="admin-product-image">

                                <img
                                    src={product.image}
                                    alt={product.name}
                                />

                            </div>


                            {/* Product Information */}

                            <div className="admin-product-info">

                                <h3>
                                    {product.name}
                                </h3>


                                <p className="admin-product-category">
                                    {product.category}
                                </p>


                                <p className="admin-product-price">
                                    {money(product.price)}
                                </p>
                                <p style={{ fontWeight: 600 }}>{product.active === false ? "Archived" : product.stock === 0 ? "Out of stock" : product.stock <= 5 ? "Low stock" : "In stock"} · {product.stock} units</p>
                                {product.sku && <p>SKU: {product.sku}</p>}

                            </div>


                            {/* Actions */}

                            <div className="admin-product-actions">


                                {/* Edit */}

                                <button
                                    className="edit-product-button"
                                    onClick={() =>
                                        navigate(
                                            `/admin/products/edit/${product._id}`
                                        )
                                    }
                                >
                                    Edit
                                </button>


                                {/* Delete */}

                                <button
                                    className="delete-product-button"
                                    disabled={product.active === false}
                                    onClick={() =>
                                        setDeleteProduct(product)
                                    }
                                >
                                    Archive
                                </button>

                            </div>

                        </div>

                    ))

                ) : (

                    <div className="admin-products-empty">

                        <h2>
                            No products found
                        </h2>

                        <p>
                            Try changing your search or category.
                        </p>

                        <button
                            onClick={() => {

                                setSearch("");
                                setCategory("all");

                            }}
                        >
                            Clear Filters
                        </button>

                    </div>

                )}

            </div>


            {deleteProduct && (

                <div className="delete-modal-overlay">

                    <div className="delete-modal">


                        <h2>
                            Archive Product?
                        </h2>


                        <p>
                            Are you sure you want to archive{" "}

                            <strong>
                                {deleteProduct.name}
                            </strong>
                            ?
                        </p>


                        <div className="delete-modal-actions">


                            {/* Cancel */}

                            <button
                                className="cancel-delete-button"
                                onClick={() =>
                                    setDeleteProduct(null)
                                }
                            >
                                Cancel
                            </button>


                            {/* Confirm Delete */}

                            <button
                                className="confirm-delete-button"
                                onClick={() => {

                                    handleDelete(
                                        deleteProduct._id
                                    );

                                    setDeleteProduct(null);

                                }}
                            >
                                Archive
                            </button>


                        </div>

                    </div>

                </div>

            )}

        </div>

    );
}

export default AdminProducts;