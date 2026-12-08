
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import "../styles/SortCapsule.css";

const OPTIONS = [
    {
        "value": "default",
        "label": "Featured"
    },
    {
        "value": "low-high",
        "label": "Price: low to high"
    },
    {
        "value": "high-low",
        "label": "Price: high to low"
    },
    {
        "value": "a-z",
        "label": "Name: A to Z"
    },
    {
        "value": "z-a",
        "label": "Name: Z to A"
    },
    {
        "value": "rating-high-low",
        "label": "Top rated"
    }
];

function SortCapsule({ sort, setSort }) {

    const [open, setOpen] = useState(false);
    const [direction, setDirection] = useState("down");
    const [menuHeight, setMenuHeight] = useState(230);

    const capsuleRef = useRef(null);
    const triggerRef = useRef(null);
    const optionsRef = useRef(null);
    const restoreFocusRef = useRef(false);

    const menuId = useId();

    const selected =
        OPTIONS.find(item => item.value === sort) ||
        OPTIONS[0];

    const remaining = OPTIONS.filter(
        item => item.value !== selected.value
    );

    // Open without changing the surrounding layout.

    const openMenu = () => {

        const capsule = capsuleRef.current;

        if (!capsule) return;

        const bounds = capsule.getBoundingClientRect();

        const section =
            capsule.closest("#shop") ||
            document.getElementById("shop");

        const sectionBounds =
            section?.getBoundingClientRect();

        const top = Math.max(
            12,
            sectionBounds?.top ?? 0
        );

        const bottom = Math.min(
            window.innerHeight - 12,
            sectionBounds?.bottom ?? window.innerHeight
        );

        const availableDown = bottom - bounds.top;
        const availableUp = bounds.bottom - top;

        const desiredHeight = remaining.length * 42 + 14;

        const expandUp =
            availableDown < desiredHeight &&
            availableUp > availableDown;

        const available =
            expandUp ? availableUp : availableDown;

        setDirection(expandUp ? "up" : "down");

        setMenuHeight(
            Math.max(
                52,
                Math.min(desiredHeight, Math.floor(available) - 2)
            )
        );

        setOpen(true);
    };

    // Close after selecting an option.

    const handleSelect = (value) => {

        setSort(value);

        restoreFocusRef.current = true;

        setOpen(false);
    };

    // Keyboard focus.

    useEffect(() => {

        const frame = requestAnimationFrame(() => {

            if (open) {

                optionsRef.current
                    ?.querySelector("button")
                    ?.focus({ preventScroll: true });

            } else if (restoreFocusRef.current) {

                restoreFocusRef.current = false;

                triggerRef.current?.focus({
                    preventScroll: true
                });
            }
        });

        return () => cancelAnimationFrame(frame);

    }, [open]);

    // Close when clicking outside or pressing Escape.

    useEffect(() => {

        if (!open) return;

        const handleOutside = (event) => {

            if (
                capsuleRef.current &&
                !capsuleRef.current.contains(event.target)
            ) {
                setOpen(false);
            }
        };

        const handleEscape = (event) => {

            if (event.key === "Escape") {

                restoreFocusRef.current = true;

                setOpen(false);
            }
        };

        const handleResize = () => setOpen(false);

        document.addEventListener(
            "pointerdown",
            handleOutside
        );

        document.addEventListener(
            "keydown",
            handleEscape
        );

        window.addEventListener(
            "resize",
            handleResize
        );

        return () => {

            document.removeEventListener(
                "pointerdown",
                handleOutside
            );

            document.removeEventListener(
                "keydown",
                handleEscape
            );

            window.removeEventListener(
                "resize",
                handleResize
            );
        };

    }, [open]);

    return (

        <div
            ref={capsuleRef}
            className={
                "sort-capsule sort-capsule--" +
                direction +
                (open ? " is-open" : "")
            }
            style={{
                "--sort-menu-height": menuHeight + "px"
            }}
            onBlur={(event) => {

                if (
                    open &&
                    event.relatedTarget &&
                    !event.currentTarget.contains(
                        event.relatedTarget
                    )
                ) {
                    setOpen(false);
                }
            }}
        >

            <div className="sort-capsule__shell">

                {/* COLLAPSED CAPSULE */}

                <div
                    className="sort-capsule__closed"
                    inert={open}
                >

                    <div className="sort-capsule__clip">

                        <button
                            ref={triggerRef}
                            type="button"
                            className="sort-capsule__trigger"
                            aria-expanded={open}
                            aria-controls={menuId}
                            onClick={openMenu}
                        >

                            <span>{selected.label}</span>

                            <ChevronDown
                                size={17}
                                strokeWidth={2}
                            />

                        </button>

                    </div>

                </div>

                {/* EXPANDED CAPSULE - OPTIONS ONLY */}

                <div
                    id={menuId}
                    className="sort-capsule__expand"
                    inert={!open}
                >

                    <div className="sort-capsule__clip">

                        <div
                            ref={optionsRef}
                            className="sort-capsule__options"
                            role="group"
                            aria-label="Sorting options"
                            data-lenis-prevent
                        >

                            {remaining.map(item => (

                                <button
                                    key={item.value}
                                    type="button"
                                    className="sort-capsule__option"
                                    onClick={() =>
                                        handleSelect(item.value)
                                    }
                                >
                                    {item.label}
                                </button>

                            ))}

                        </div>

                    </div>

                </div>

            </div>

        </div>
    );
}

export default SortCapsule;
