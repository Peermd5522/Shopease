import { money } from "../../lib/storeApi";

import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { STORY } from "../../lib/storyConfig";
import { DepthStill } from "./DepthJourney";

const prettify = (c = "") =>
    c.replace(/-/g, " ").replace(/^\w/, (m) => m.toUpperCase());

/* three well-rated picks, from different categories where possible */
function choosePicks(catalog) {
    const ranked = catalog
        .filter((p) => p.image && Number(p.stock) !== 0)
        .sort((a, b) => Number(b.rating) - Number(a.rating));

    const picks = [];
    const seen = new Set();

    ranked.forEach((p) => {
        if (picks.length < 3 && !seen.has(p.category)) {
            seen.add(p.category);
            picks.push(p);
        }
    });

    ranked.forEach((p) => {
        if (picks.length < 3 && !picks.includes(p)) picks.push(p);
    });

    return picks;
}

function FeaturedScene({ catalog = [], addToCart }) {
    const [selected, setSelected] = useState(0);
    const [qty, setQty] = useState(1);
    const [added, setAdded] = useState(false);

    const picks = useMemo(() => choosePicks(catalog), [catalog]);
    const current = picks[selected];

    const handleAdd = () => {
        if (!current) return;
        addToCart(current, qty);
        setAdded(true);
        setTimeout(() => setAdded(false), 1600);
    };

    return (
        <section
            id="picks"
            className="scene scene--featured"
            data-tone="dark"
        >
            <div className="scene__sticky scene__sticky--split">
                {/* ---------- stage ---------- */}
                <div className="scene__stage feat__stage" data-depth-anchor data-depth-image={current?.image || ""}>
                    <DepthStill kind="pick" image={current?.image} />
                </div>

                {/* ---------- order block ---------- */}
                <div className="order">
                    <p className="order__lead">
                        {STORY.featured.lineOne}
                        <br />
                        {STORY.featured.lineTwo}
                    </p>

                    <div className="order__picks" role="radiogroup" aria-label="Choose a pick">
                        {(picks.length ? picks : [null, null, null]).map((p, i) => (
                            <button
                                key={p?._id || i}
                                type="button"
                                role="radio"
                                aria-checked={selected === i}
                                disabled={!p}
                                className={`pick glass glass--dark ${selected === i ? "is-on" : ""}`}
                                onClick={() => setSelected(i)}
                            >
                                <span className="pick__cat">{p ? prettify(p.category) : "\u00A0"}</span>
                                <span className="pick__name">{p ? p.name : "\u00A0"}</span>
                                <strong className="pick__price">{p ? money(p.price) : "\u00A0"}</strong>
                            </button>
                        ))}
                    </div>

                    <div className="order__row">
                        <div className="stepper glass glass--dark" role="group" aria-label="Quantity">
                            <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => setQty((q) => Math.max(1, q - 1))}
                            >
                                <Minus size={18} strokeWidth={2.2} />
                            </button>
                            <output aria-live="polite">{String(qty).padStart(2, "0")}</output>
                            <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => setQty((q) => Math.min(9, q + 1))}
                            >
                                <Plus size={18} strokeWidth={2.2} />
                            </button>
                        </div>

                        <button
                            type="button"
                            className="order__cta"
                            disabled={!current}
                            onClick={handleAdd}
                        >
                            {added ? "Added to bag" : "Add to bag"}
                        </button>
                    </div>
                </div>
            </div>
        </section>
    );
}

export default FeaturedScene;
