import { useContext, useEffect, useState } from "react";
import { AuthContext } from "../../context/AuthContext";
import { useParams } from "react-router-dom";
import "../../styles/admin/EditProduct.css";
import Toast from "../../components/Toast";
import { API_URL } from "../../config";

function EditProduct() {
    const { token } = useContext(AuthContext);
    const [busy, setBusy] = useState(false);

    const { id } = useParams();

    const [product, setProduct] = useState(null);

    const [formData, setFormData] = useState({
        name: "",
        description: "",
        category: "",
        price: "",
        rating: "",
        stock: "",
        brand: "", sku: "", active: true,
        image: ""
    });

    const [showToast, setShowToast] = useState(false);
    const [toastMessage, setToastMessage] = useState("");


    useEffect(() => {

        const fetchProduct = async () => {

            try {

                const response = await fetch(
                    `${API_URL}/store-admin/products/${id}`, { headers: { Authorization: `Bearer ${token}` } }
                );

                if (!response.ok) {
                    throw new Error("Product not found");
                }

                const data = await response.json();

                setProduct(data);

                setFormData({
                    name: data.name,
                    description: data.description || "",
                    category: data.category,
                    price: data.price,
                    rating: data.rating ?? 0,
                    stock: data.stock,
                    brand: data.brand || "", sku: data.sku || "", active: data.active !== false,
                    image: data.image || ""
                });

            } catch (error) {

                console.error(
                    "Error fetching product:",
                    error
                );

            }

        };

        fetchProduct();

    }, [id, token]);


    const handleChange = (e) => {

        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });

    };


    const handleSubmit = async (e) => {

        e.preventDefault();
        if (busy || !product) return;
        setBusy(true);

        try {

            const response = await fetch(
                `${API_URL}/products/${id}`,
                {
                    method: "PUT",

                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },

                    body: JSON.stringify({
                        ...formData, expectedStock: product.stock,
                        price: Number(formData.price),
                        rating: Number(formData.rating),
                        stock: Number(formData.stock)
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message ||
                    "Failed to update product"
                );
            }

            setProduct(data.product);
            setToastMessage("Product updated successfully");
            setShowToast(true);

            setTimeout(() => {
                setShowToast(false);
            }, 2500);


        } catch (error) {

            console.error(
                "Update error:",
                error
            );

            alert(error.message);

        } finally { setBusy(false); }

    };


    if (!product) {
        return <h2 className="edit-product-loading">Loading...</h2>;
    }


    return (
        <div className="edit-product">

            <Toast
                show={showToast}
                message={toastMessage}
            />

            <div className="edit-product-header">

                <h1>Edit Product</h1>

                <p>
                    Update the details of this product.
                </p>

            </div>


            <form
                className="edit-product-form"
                onSubmit={handleSubmit}
            >

                <div className="form-group">

                    <label htmlFor="name">
                        Product Name
                    </label>

                    <input
                        id="name"
                        type="text"
                        name="name"
                        placeholder="Enter product name"
                        value={formData.name}
                        onChange={handleChange}
                    />

                </div>


                <div className="form-group">

                    <label htmlFor="description">
                        Description
                    </label>

                    <textarea
                        id="description"
                        name="description"
                        placeholder="Enter product description"
                        value={formData.description}
                        onChange={handleChange}
                        rows="5"
                    />

                </div>


                <div className="form-row">

                    <div className="form-group">

                        <label htmlFor="brand">
                            Brand
                        </label>

                        <input
                            id="brand"
                            type="text"
                            name="brand"
                            placeholder="Enter brand"
                            value={formData.brand}
                            onChange={handleChange}
                        />

                    </div>


                    <div className="form-group">

                        <label htmlFor="category">
                            Category
                        </label>

                        <input
                            id="category"
                            type="text"
                            name="category"
                            placeholder="Enter category"
                            value={formData.category}
                            onChange={handleChange}
                        />

                    </div>

                </div>


                <div className="form-row">

                    <div className="form-group">

                        <label htmlFor="price">
                            Price
                        </label>

                        <input
                            id="price"
                            type="number" step="0.01" min="0.01"
                            name="price"
                            placeholder="Enter price"
                            value={formData.price}
                            onChange={handleChange}
                        />

                    </div>


                    <div className="form-group">

                        <label htmlFor="rating">
                            Rating
                        </label>

                        <input
                            id="rating"
                            type="number" step="0.1" min="0" max="5"
                            name="rating"
                            placeholder="Enter rating"
                            value={formData.rating}
                            onChange={handleChange}
                        />

                    </div>


                    <div className="form-group">

                        <label htmlFor="stock">
                            Stock
                        </label>

                        <input
                            id="stock"
                            type="number"
                            name="stock"
                            placeholder="Enter stock"
                            value={formData.stock}
                            onChange={handleChange}
                        />

                    </div>

                </div>


                <div className="form-group">

                    <label htmlFor="image">
                        Image URL
                    </label>

                    <input
                        id="image"
                        type="text"
                        name="image"
                        placeholder="Enter image URL"
                        value={formData.image}
                        onChange={handleChange}
                    />

                </div>


                <div className="form-group"><label htmlFor="sku">SKU / inventory code</label><input id="sku" type="text" name="sku" value={formData.sku} onChange={handleChange} /></div>
                <label style={{display:"flex",gap:10,alignItems:"center",marginBottom:18}}><input type="checkbox" checked={formData.active} onChange={e=>setFormData(previous=>({...previous,active:e.target.checked}))} /> Available in store</label>
                <button
                    type="submit" disabled={busy}
                    className="update-product-button"
                >
                    Update Product
                </button>

            </form>

        </div>
    );
}

export default EditProduct;