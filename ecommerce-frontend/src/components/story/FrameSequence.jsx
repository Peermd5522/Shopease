
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/* =========================================================
   Draws a video that was exported as numbered image frames.
   Scrub it with ref.current.setProgress(0..1).
   Frame 1 loads first, the rest stream in coarse → fine, so
   scrubbing works almost immediately. If frame 1 is missing
   it reports "missing" and the parent shows its fallback.
   ========================================================= */

const frameUrl = (dir, n, ext, digits) =>
    `${dir}/${String(n).padStart(digits, "0")}.${ext}`;

const isLoaded = (im) => im && im.complete && im.naturalWidth > 0;

const FrameSequence = forwardRef(function FrameSequence(
    { dir, count, ext = "jpg", digits = 4, fit = "contain", enabled = true, onStatus, className = "" },
    ref
) {
    const canvasRef = useRef(null);
    const state = useRef({
        imgs: [],
        progress: 0,
        shown: -1,
        ready: false,
        dirty: true,
        raf: 0
    });

    const draw = () => {
        const st = state.current;
        const canvas = canvasRef.current;
        state.current.raf = 0;

        if (!canvas || !st.ready || !canvas.width) return;

        const target = Math.round(st.progress * (count - 1));
        let idx = -1;

        for (let d = 0; d < count; d++) {
            if (isLoaded(st.imgs[target - d])) {
                idx = target - d;
                break;
            }
            if (isLoaded(st.imgs[target + d])) {
                idx = target + d;
                break;
            }
        }

        if (idx < 0 || (idx === st.shown && !st.dirty)) return;

        const im = st.imgs[idx];
        const cw = canvas.width;
        const ch = canvas.height;
        const scale =
            fit === "cover"
                ? Math.max(cw / im.naturalWidth, ch / im.naturalHeight)
                : Math.min(cw / im.naturalWidth, ch / im.naturalHeight);
        const w = im.naturalWidth * scale;
        const h = im.naturalHeight * scale;

        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(im, (cw - w) / 2, (ch - h) / 2, w, h);

        st.shown = idx;
        st.dirty = false;
    };

    const schedule = () => {
        if (!state.current.raf) {
            state.current.raf = requestAnimationFrame(draw);
        }
    };

    useImperativeHandle(ref, () => ({
        setProgress(p) {
            state.current.progress = Math.min(1, Math.max(0, p));
            schedule();
        }
    }));

    /* keep the canvas pixel size in step with its box */
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;

        const st = state.current;

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.max(1, Math.round(rect.width * dpr));
            canvas.height = Math.max(1, Math.round(rect.height * dpr));
            st.dirty = true;
            schedule();
        };

        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();

        return () => {
            observer.disconnect();
            cancelAnimationFrame(st.raf);
            st.raf = 0;
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    /* load frames once the scene is allowed to (after the intro) */
    useEffect(() => {
        if (!enabled) return undefined;

        let dead = false;
        const st = state.current;
        st.imgs = new Array(count);
        st.ready = false;

        const load = (i) =>
            new Promise((resolve) => {
                const im = new Image();
                im.decoding = "async";
                im.onload = () => resolve(true);
                im.onerror = () => resolve(false);
                im.src = frameUrl(dir, i + 1, ext, digits);
                st.imgs[i] = im;
            });

        (async () => {
            const ok = await load(0);
            if (dead) return;

            if (!ok) {
                onStatus?.("missing");
                return;
            }

            st.ready = true;
            onStatus?.("ready");
            schedule();

            const order = [];
            const seen = new Set([0]);
            [8, 4, 2, 1].forEach((step) => {
                for (let i = 0; i < count; i += step) {
                    if (!seen.has(i)) {
                        seen.add(i);
                        order.push(i);
                    }
                }
            });

            let k = 0;
            const worker = async () => {
                while (!dead && k < order.length) {
                    await load(order[k++]);

                    if (!dead) {
                        schedule();
                    }
                }
            };

            await Promise.all([worker(), worker(), worker(), worker()]);
        })();

        return () => {
            dead = true;
        };
    }, [enabled, dir, count, ext, digits]); // eslint-disable-line react-hooks/exhaustive-deps

    return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
});

export default FrameSequence;
