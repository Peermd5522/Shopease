
import { useEffect } from "react";

/* =========================================================
   Liquid-glass edge refraction (Chromium only).
   Builds a displacement map for the element's exact size and
   shape, and feeds it to `backdrop-filter: url(#filter)`.
   Safari / Firefox simply keep the CSS blur + specular rim.
   ========================================================= */

const NS = "http://www.w3.org/2000/svg";
let defs = null;
let counter = 0;

const isChromium = () =>
    typeof navigator !== "undefined" &&
    (navigator.userAgentData?.brands?.some((b) => b.brand === "Chromium") ||
        (/Chrome\//.test(navigator.userAgent) &&
            !/CriOS|FxiOS/.test(navigator.userAgent)));

function getDefs() {
    if (defs && document.body.contains(defs)) return defs;

    defs = document.createElementNS(NS, "svg");
    defs.setAttribute("width", "0");
    defs.setAttribute("height", "0");
    defs.setAttribute("aria-hidden", "true");
    defs.style.cssText =
        "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
    document.body.appendChild(defs);

    return defs;
}

/* Rounded-rect distance field → per-pixel x/y displacement (R/G channels) */
function buildMap(w, h, radius, bezel) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));

    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(canvas.width, canvas.height);
    const data = img.data;
    const hw = canvas.width / 2;
    const hh = canvas.height / 2;

    for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
            const i = (y * canvas.width + x) * 4;
            const px = x + 0.5 - hw;
            const py = y + 0.5 - hh;
            const qx = Math.abs(px) - (hw - radius);
            const qy = Math.abs(py) - (hh - radius);
            const dist =
                Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
                Math.min(Math.max(qx, qy), 0) -
                radius;
            const depth = -dist;

            let r = 128;
            let g = 128;

            if (depth >= 0 && depth < bezel) {
                const t = 1 - depth / bezel;
                const mag = t * t;
                let nx = 0;
                let ny = 0;

                if (qx > 0 && qy > 0) {
                    const len = Math.hypot(qx, qy) || 1;
                    nx = (qx / len) * Math.sign(px);
                    ny = (qy / len) * Math.sign(py);
                } else if (qx > qy) {
                    nx = Math.sign(px);
                } else {
                    ny = Math.sign(py);
                }

                /* sample inward so nothing is read from outside the box */
                r = 128 - nx * mag * 127;
                g = 128 - ny * mag * 127;
            }

            data[i] = r;
            data[i + 1] = g;
            data[i + 2] = 128;
            data[i + 3] = 255;
        }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
}

export function useRefraction(ref, { bezel = 16, strength = 26, blur = 6 } = {}) {
    useEffect(() => {
        const el = ref.current;

        if (!el || !isChromium()) return undefined;
        if (window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches)
            return undefined;

        const id = `shopease-glass-${++counter}`;
        const filter = document.createElementNS(NS, "filter");
        filter.setAttribute("id", id);
        filter.setAttribute("filterUnits", "userSpaceOnUse");
        filter.setAttribute("color-interpolation-filters", "sRGB");
        getDefs().appendChild(filter);

        let raf = 0;
        let lastKey = "";

        const rebuild = () => {
            const { width, height } = el.getBoundingClientRect();
            if (!width || !height) return;

            const key = `${Math.round(width)}x${Math.round(height)}`;
            if (key === lastKey) return;
            lastKey = key;

            const cssRadius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
            const radius = Math.min(cssRadius, width / 2, height / 2);
            const href = buildMap(width, height, radius, bezel);

            filter.setAttribute("x", "0");
            filter.setAttribute("y", "0");
            filter.setAttribute("width", String(width));
            filter.setAttribute("height", String(height));
            filter.innerHTML =
                `<feImage href="${href}" x="0" y="0" width="${width}" height="${height}" ` +
                `preserveAspectRatio="none" result="map"/>` +
                `<feDisplacementMap in="SourceGraphic" in2="map" scale="${strength}" ` +
                `xChannelSelector="R" yChannelSelector="G"/>`;

            el.style.backdropFilter = `url(#${id}) blur(${blur}px) saturate(1.7)`;
        };

        const schedule = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(rebuild);
        };

        const observer = new ResizeObserver(schedule);
        observer.observe(el);
        schedule();

        return () => {
            cancelAnimationFrame(raf);
            observer.disconnect();
            filter.remove();
            el.style.backdropFilter = "";
        };
    }, [ref, bezel, strength, blur]);
}
