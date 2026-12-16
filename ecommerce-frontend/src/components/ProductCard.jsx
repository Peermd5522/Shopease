import { money } from "../lib/storeApi";

import { useNavigate } from "react-router-dom";
import { Heart, Star } from "lucide-react";
import "./ProductCard.css";

/* each category gets its own backdrop colour */
const TINTS = {
    smartphones: "#DFEAF8",
    laptops: "#E5EDF6",
    "mens-shirts": "#DCECF3",
    "womens-dresses": "#D5F3F1",
    beauty: "#E1E8F8",
    fragrances: "#DDE5F1",
    furniture: "#DCE9EF",
    groceries: "#E0F2F0"
};

function ProductCard(props) {

    const navigate = useNavigate();

    const stock = Number(props.product.stock) || 0;
    const inStock = stock > 0;

    const isWishlisted =
    props.wishlist?.some(
        item => item._id === props.product._id
    ) || false;

    return (

        <div
            className="product-card"
            onClick={() => navigate(`/product/${props.product._id}`)}
        >

            <div
                className="product-image"
                style={{ "--tint": TINTS[props.product.category] || "#E4EDF5" }}
            >

                <button
                    className="wishlist-button glass"
                    aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                    aria-pressed={isWishlisted}
                    onClick={(e) => {

                        e.stopPropagation();

                        props.toggleWishlist(props.product);

                    }}
                >

                    <Heart
                        size={20}
                        strokeWidth={2}
                        fill={isWishlisted ? "currentColor" : "none"}
                    />

                </button>

                <img
                    src={props.product.image}
                    alt={props.product.name}
                    loading="lazy"
                />

            </div>

            <div className="product-info">

                <p className="product-brand">
                    {props.product.brand}
                </p>

                <h3>
                    {props.product.name}
                </h3>

                <p className="product-rating">
                    <Star size={15} fill="currentColor" strokeWidth={0} />
                    {props.product.rating}
                </p>

                <h2 className="product-price">
                    {money(props.product.price)}
                </h2>

                <p className="product-stock">
                    {!inStock
                        ? "Out of stock"
                        : stock <= 10
                            ? `Only ${stock} left`
                            : "In stock"}
                </p>

            </div>

            <button
                className="add-button"
                disabled={!inStock}
                onClick={(e) => {

                    e.stopPropagation();

                    if (inStock) {
                        props.addToCart(props.product);
                    }

                }}
            >

                {inStock ? "Add to bag" : "Out of stock"}

            </button>

        </div>

    );

}

export default ProductCard;
