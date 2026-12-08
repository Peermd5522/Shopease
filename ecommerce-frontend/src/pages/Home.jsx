
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

import IntroReel from "../components/story/IntroReel";
import ProcessScene from "../components/story/ProcessScene";
import FeaturedScene from "../components/story/FeaturedScene";
import CategoryBar from "../components/CategoryBar";
import ProductCard from "../components/ProductCard";

import { useSmooth } from "../lib/smoothContext";
import { STORY } from "../lib/storyConfig";

import "../components/story/story.css";
import "./Home.css";

function Home(props) {
    const {
        catalog = [],
        products = [],
        addToCart,
        toggleWishlist,
        wishlist,
        category,
        setCategory,
        sort,
        setSort
    } = props;

    const location = useLocation();
    const smooth = useSmooth();

    /* later scenes only start loading once the intro has played */
    const [introDone, setIntroDone] = useState(false);

    /* arrived from another page via a nav link ("Shop", "Contact") */
    useEffect(() => {
        const id = location.state?.scrollTo;
        if (!id) return undefined;

        const t = setTimeout(() => smooth.scrollTo(`#${id}`), 160);
        return () => clearTimeout(t);
    }, [location.state, smooth]);

    return (
        <div className="home">
            <IntroReel products={catalog} onDone={() => setIntroDone(true)} />

            <ProcessScene products={catalog} enabled={introDone} />

            <FeaturedScene
                catalog={catalog}
                addToCart={addToCart}
                enabled={introDone}
            />

            <section id="shop" className="shop" data-tone="light">
                <header className="shop__head">
                    <h2>{STORY.shop.title}</h2>
                    <p>{STORY.shop.lead}</p>
                </header>

                <CategoryBar
                    category={category}
                    setCategory={setCategory}
                    sort={sort}
                    setSort={setSort}
                />

                <div className="products">
                    {products.map((item) => (
                        <ProductCard
                            key={item._id}
                            product={item}
                            addToCart={addToCart}
                            toggleWishlist={toggleWishlist}
                            wishlist={wishlist}
                        />
                    ))}
                </div>

                {products.length === 0 && (
                    <p className="shop__empty">
                        {catalog.length === 0
                            ? "Stocking the shelves…"
                            : "Nothing matches that. Clear the search or try another category."}
                    </p>
                )}
            </section>

            <footer id="contact" className="contact" data-tone="light">
                <p className="contact__mark">
                    Shop<em>ease</em>
                </p>

                <div className="contact__info">
                    <p>{STORY.contact.lead}</p>
                    <a href={`mailto:${STORY.contact.email}`}>{STORY.contact.email}</a>
                    <a
                        href={STORY.contact.github}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        View project on GitHub
                    </a>
                </div>
            </footer>
        </div>
    );
}

export default Home;
