import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { User, Sparkles, ShoppingBag, Sun, Moon } from "lucide-react";

import Chatbot from "./Chatbot";
import { NAV_LINKS } from "../lib/storyConfig";
import { useSmooth } from "../lib/smoothContext";

import "../styles/Navbar.css";

function positionLens(host, id) {
    if (!host) return;

    const item = host.querySelector(`[data-id="${id}"]`);

    if (!item) return;

    host.style.setProperty("--lx", `${item.offsetLeft}px`);
    host.style.setProperty("--lw", `${item.offsetWidth}px`);
    host.style.setProperty("--lo", "1");
}

function Navbar({
    chatOpen,
    setChatOpen,
    cartCount = 0,
    theme = "light",
    toggleTheme
}) {
    const location = useLocation();
    const navigate = useNavigate();
    const smooth = useSmooth();

    const onHome = location.pathname === "/home";

    const [active, setActive] = useState(NAV_LINKS[0].id);

    const linksRef = useRef(null);
    const dragRef = useRef(null);
    const suppressClickRef = useRef(false);
    const lensLockRef = useRef(0);

    // Hide both navigation bars while scrolling.

    useEffect(() => {
        const root = document.documentElement;

        let timer;
        let last = window.scrollY;

        const onScroll = () => {
            if (Math.abs(window.scrollY - last) < 0.1) return;

            last = window.scrollY;

            root.classList.add("se-scrolling");

            clearTimeout(timer);

            timer = setTimeout(() => {
                root.classList.remove("se-scrolling");
            }, 240);
        };

        window.addEventListener("scroll", onScroll, {
            passive: true
        });

        return () => {
            window.removeEventListener("scroll", onScroll);

            window.clearTimeout(lensLockRef.current);

            clearTimeout(timer);

            root.classList.remove("se-scrolling");
        };
    }, []);

    // Track the currently visible homepage section.

    useEffect(() => {
        return smooth.subscribe(() => {
            if (!onHome) return;

            if (
                dragRef.current ||
                lensLockRef.current !== 0
            ) {
                return;
            }

            const line = window.innerHeight * 0.45;

            let current = NAV_LINKS[0].id;

            NAV_LINKS.forEach((item) => {
                const section = document.getElementById(item.id);

                if (
                    section &&
                    section.getBoundingClientRect().top <= line
                ) {
                    current = item.id;
                }
            });

            setActive(previous =>
                previous === current ? previous : current
            );
        });
    }, [smooth, onHome]);

    // Keep the indicator aligned with the selected option.

    useEffect(() => {
        const host = linksRef.current;

        if (!host) return;

        let cancelled = false;

        const update = () => {
            if (!cancelled && !dragRef.current) {
                positionLens(host, active);
            }
        };

        update();

        const observer = new ResizeObserver(update);

        observer.observe(host);

        document.fonts?.ready.then(update);

        return () => {
            cancelled = true;
            observer.disconnect();
        };
    }, [active, onHome]);

    // Navigate to the selected section.

    const selectLink = (id) => {
        window.clearTimeout(lensLockRef.current);

        lensLockRef.current = window.setTimeout(() => {
            lensLockRef.current = 0;
        }, 2000);

        setActive(id);

        positionLens(linksRef.current, id);

        if (onHome) {
            smooth.scrollTo(`#${id}`);
        } else {
            navigate("/home", {
                state: { scrollTo: id }
            });
        }
    };

    // Begin dragging only when pressing the active capsule.

    const handlePointerDown = (event) => {
        suppressClickRef.current = false;

        if (!event.isPrimary || event.button !== 0) return;

        const item = event.target.closest("a[data-id]");

        if (!item || item.dataset.id !== active) {
            return;
        }

        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            initialLeft: item.offsetLeft,
            width: item.offsetWidth,
            moved: false
        };
    };

    // Move the capsule with the pointer.

    const handlePointerMove = (event) => {
        const drag = dragRef.current;
        const host = linksRef.current;

        if (
            !drag ||
            !host ||
            drag.pointerId !== event.pointerId
        ) {
            return;
        }

        const distance = event.clientX - drag.startX;

        if (!drag.moved && Math.abs(distance) < 5) {
            return;
        }

        if (!drag.moved) {
            drag.moved = true;
            suppressClickRef.current = true;

            host.setPointerCapture(event.pointerId);

            host.classList.add("nb-dragging");
        }

        const minimum = 6;

        const maximum =
            host.clientWidth - drag.width - 6;

        const left = Math.max(
            minimum,
            Math.min(maximum, drag.initialLeft + distance)
        );

        host.style.setProperty("--lx", `${left}px`);

        host.style.setProperty("--lw", `${drag.width}px`);
    };

    // Snap to the closest option when released.

    const handlePointerUp = (event) => {
        const drag = dragRef.current;
        const host = linksRef.current;

        if (
            !drag ||
            !host ||
            drag.pointerId !== event.pointerId
        ) {
            return;
        }

        dragRef.current = null;

        host.classList.remove("nb-dragging");

        if (!drag.moved) return;

        const bounds = host.getBoundingClientRect();

        const position =
            event.clientX - bounds.left;

        const items = Array.from(
            host.querySelectorAll("a[data-id]")
        );

        let nearest = null;
        let nearestDistance = Infinity;

        items.forEach((item) => {
            const center =
                item.offsetLeft + item.offsetWidth / 2;

            const distance = Math.abs(position - center);

            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearest = item;
            }
        });

        if (host.hasPointerCapture(event.pointerId)) {
            host.releasePointerCapture(event.pointerId);
        }

        if (nearest) {
            selectLink(nearest.dataset.id);
        }
    };

    // Restore the capsule if dragging is interrupted.

    const handlePointerCancel = () => {
        if (!dragRef.current) return;

        dragRef.current = null;

        linksRef.current?.classList.remove("nb-dragging");

        positionLens(linksRef.current, active);
    };

    return (
        <>
            <header
                className={`navbar ${
                    chatOpen ? "navbar--hidden" : ""
                }`}
                data-tone={theme}
            >

                {/* LEFT NAVIGATION */}

                <nav
                    ref={linksRef}
                    className="nb-links glass glass--auto"
                    aria-label="Primary navigation"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerCancel}
                    onLostPointerCapture={handlePointerCancel}
                    onClickCapture={(event) => {
                        if (
                            suppressClickRef.current &&
                            event.detail !== 0
                        ) {
                            event.preventDefault();
                            event.stopPropagation();

                            suppressClickRef.current = false;
                        }
                    }}
                >

                    <i
                        className="nb-lens"
                        aria-hidden="true"
                    />

                    {NAV_LINKS.map((item) => (
                        <a
                            key={item.id}
                            href={`#${item.id}`}
                            data-id={item.id}
                            draggable={false}
                            className={
                                active === item.id
                                    ? "is-active"
                                    : ""
                            }
                            onClick={(event) => {
                                event.preventDefault();

                                selectLink(item.id);
                            }}
                        >
                            {item.label}
                        </a>
                    ))}

                </nav>

                {/* RIGHT NAVIGATION */}

                <div className="nb-right glass glass--auto">

                    <Link
                        to="/profile"
                        className="nb-icon"
                        aria-label="Profile"
                        title="Profile"
                    >
                        <User size={20} strokeWidth={2} />
                    </Link>

                    <button
                        type="button"
                        className="nb-icon"
                        onClick={() => setChatOpen(true)}
                        aria-label="AI Assistant"
                        title="AI Assistant"
                    >
                        <Sparkles size={20} strokeWidth={2} />
                    </button>

                    <button
                        type="button"
                        className="nb-icon"
                        onClick={toggleTheme}
                        aria-label={
                            theme === "light"
                                ? "Switch to dark mode"
                                : "Switch to light mode"
                        }
                    >
                        {theme === "light" ? (
                            <Moon size={20} strokeWidth={2} />
                        ) : (
                            <Sun size={20} strokeWidth={2} />
                        )}
                    </button>

                    {cartCount > 0 && (
                        <Link
                            to="/cart"
                            className="nb-cta"
                            aria-label={`Bag, ${cartCount} items`}
                        >
                            <ShoppingBag size={17} />
                            <b>{cartCount}</b>
                        </Link>
                    )}

                </div>

            </header>

            <Chatbot
                isOpen={chatOpen}
                onClose={() => setChatOpen(false)}
            />
        </>
    );
}

export default Navbar;
