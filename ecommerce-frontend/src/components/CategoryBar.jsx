import SortCapsule from "./SortCapsule";

import "../styles/CategoryBar.css";

function CategoryBar(props) {

    const displayCategories = [
        { label: "Fashion", value: "fashion" },
        { label: "Mobiles", value: "smartphones" },
        { label: "Laptops", value: "laptops" },
        { label: "Cosmetics", value: "beauty" },
        { label: "Fragrances", value: "fragrances" },
        { label: "Furniture", value: "furniture" },
        { label: "Groceries", value: "groceries" },
    ];

    return (

        <div className="category-section">

            <div className="category-bar glass">

                <button
                    className={props.category === "all" ? "active" : ""}
                    onClick={() => props.setCategory("all")}
                >
                    All
                </button>

                {displayCategories.map((item) => (

                    <button
                        key={item.value}
                        className={
                            props.category === item.value
                                ? "active"
                                : ""
                        }
                        onClick={() => props.setCategory(item.value)}
                    >
                        {item.label}
                    </button>

                ))}

            </div>


            <SortCapsule sort={props.sort} setSort={props.setSort} />

        </div>

    );
}

export default CategoryBar;
