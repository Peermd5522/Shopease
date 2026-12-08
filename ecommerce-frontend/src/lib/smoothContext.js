import { createContext, useContext } from "react";

export const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    !!window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const SmoothContext = createContext(null);

export function useSmooth() {
    const api = useContext(SmoothContext);

    if (!api) {
        throw new Error(
            "useSmooth must be used inside <SmoothScrollProvider> (see App.jsx)."
        );
    }

    return api;
}
