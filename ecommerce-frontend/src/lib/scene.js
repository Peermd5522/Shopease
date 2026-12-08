
import { useEffect, useLayoutEffect, useRef } from "react";
import { useSmooth } from "./smoothContext";

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* progress of p between a and b, as 0..1 */
export const sub = (p, a, b) => clamp((p - a) / (b - a));

/* Progress (0..1) through a tall "pinned" section.
   The callback runs on every scroll tick and writes straight to the DOM
   (CSS variables, canvas) so React never re-renders per frame. */
export function useSceneProgress(ref, onProgress) {
    const { subscribe } = useSmooth();
    const callback = useRef(onProgress);
    useLayoutEffect(() => {
        callback.current = onProgress;
    }, [onProgress]);

    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;

        let last = -1;

        const update = () => {
            const rect = el.getBoundingClientRect();
            const span = Math.max(1, rect.height - window.innerHeight);
            const p = clamp(-rect.top / span);

            if (p !== last) {
                last = p;
                callback.current(p);
            }
        };

        const off = subscribe(update);
        window.addEventListener("resize", update);
        update();

        return () => {
            off();
            window.removeEventListener("resize", update);
        };
    }, [ref, subscribe]);
}
