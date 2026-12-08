
import { useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import Lenis from "lenis";
import {
    SmoothContext,
    prefersReducedMotion
} from "./smoothContext";

/* =========================================================
   Smooth scrolling (Lenis) + one shared scroll subscription.
   Every scroll-driven visual reads the real scroll position,
   so scrolling back plays it in reverse perfectly.
   ========================================================= */

export function SmoothScrollProvider({ children }) {
    const lenisRef = useRef(null);
    const subsRef = useRef(new Set());
    const location = useLocation();

    const api = useMemo(() => {
        const subs = subsRef.current;

        return {
            subscribe(fn) {
                subs.add(fn);
                fn(window.scrollY);
                return () => subs.delete(fn);
            },

            scrollTo(target, opts = {}) {
                const lenis = lenisRef.current;

                if (lenis) {
                    lenis.scrollTo(target, { duration: 1.5, ...opts });
                    return;
                }

                const behavior = opts.immediate ? "auto" : "smooth";

                if (typeof target === "number") {
                    window.scrollTo({ top: target, behavior });
                } else {
                    const el =
                        typeof target === "string"
                            ? document.querySelector(target)
                            : target;
                    el?.scrollIntoView({ behavior });
                }
            },

            stop() {
                lenisRef.current?.stop();
                document.documentElement.classList.add("is-locked");
            },

            start() {
                lenisRef.current?.start();
                document.documentElement.classList.remove("is-locked");
            }
        };
    }, []);

    useEffect(() => {
        const subs = subsRef.current;
        const emit = () => {
            const y = window.scrollY;
            subs.forEach((fn) => fn(y));
        };

        let rafId = 0;

        if (!prefersReducedMotion()) {
            const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
            lenisRef.current = lenis;

            const loop = (time) => {
                lenis.raf(time);
                rafId = requestAnimationFrame(loop);
            };

            rafId = requestAnimationFrame(loop);
        }

        window.addEventListener("scroll", emit, { passive: true });
        window.addEventListener("resize", emit);

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener("scroll", emit);
            window.removeEventListener("resize", emit);
            lenisRef.current?.destroy();
            lenisRef.current = null;
            document.documentElement.classList.remove("is-locked");
        };
    }, []);

    /* New page → start at the top (unless a nav link asked for a section) */
    useEffect(() => {
        if (location.state?.scrollTo) return;

        if (lenisRef.current) {
            lenisRef.current.scrollTo(0, { immediate: true });
        } else {
            window.scrollTo(0, 0);
        }
    }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <SmoothContext.Provider value={api}>{children}</SmoothContext.Provider>
    );
}
