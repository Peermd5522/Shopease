
/* A rounded product tile. Real product image if we have one, an icon if not. */
function Tile({ product, Icon, className = "", style }) {
    return (
        <div className={`tile ${className}`} style={style}>
            {product?.image ? (
                <img src={product.image} alt="" draggable="false" />
            ) : Icon ? (
                <Icon strokeWidth={1.6} />
            ) : null}
        </div>
    );
}

export default Tile;
