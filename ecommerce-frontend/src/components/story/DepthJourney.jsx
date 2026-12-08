import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "./DepthJourney.css";

const MEDIA = "/media/journey/";
const W = 760;
const H = 440;
const clamp = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, p) => a + (b - a) * p;
const ease = (p) => { const t = clamp(p); return t * t * (3 - 2 * t); };
const sub = (p, a, b) => ease((p - a) / (b - a));
const items = [
    { name: "shirt", x: 253, y: 107, w: 150, h: 164 },
    { name: "phone", x: 177, y: 146, w: 82, h: 162 },
    { name: "lamp", x: 429, y: 78, w: 130, h: 164 },
    { name: "perfume", x: 390, y: 151, w: 76, h: 116 },
    { name: "tin", x: 506, y: 183, w: 112, h: 89 }
];

function Basket() {
    return (
        <div className="depth-basket">
            <div className="depth-basket__shadow" />
            <img className="depth-crate depth-crate--back" src={MEDIA + "crate.webp"} alt="" draggable="false" />
            {items.map((item) => (
                <img key={item.name} className="depth-item" data-item={item.name}
                    src={MEDIA + item.name + ".webp"} alt="" draggable="false"
                    style={{ left: item.x, top: item.y, width: item.w, height: item.h }} />
            ))}
            <img className="depth-crate depth-crate--front" src={MEDIA + "crate.webp"} alt="" draggable="false" />
        </div>
    );
}

function Carton() {
    return (
        <div className="depth-carton">
            <div className="depth-carton__shadow" />
            <div className="depth-box">
                <div className="depth-face depth-face--bottom" />
                <div className="depth-face depth-face--back" />
                <div className="depth-face depth-face--left" />
                <div className="depth-face depth-face--right" />
                <div className="depth-face depth-face--front">
                    <span>Shop<em>ease</em></span>
                    <small>PACKED WITH CARE</small>
                </div>
                <div className="depth-flap depth-flap--back" />
                <div className="depth-flap depth-flap--front" />
            </div>
        </div>
    );
}

// Static composition remains available when motion is reduced or initialization fails.
export function DepthStill({ kind, image }) {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        const world = el?.firstElementChild;
        if (!el || !world) return undefined;
        const resize = () => {
            const scale = Math.min(el.clientWidth / W, el.clientHeight / H);
            world.style.transform = `translate(-50%, -50%) scale(${scale})`;
        };
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        resize();
        return () => observer.disconnect();
    }, []);
    return (
        <div ref={ref} className={"depth-still depth-still--" + kind} aria-hidden="true">
            <div className="depth-still__world">
                {kind === "basket" ? <Basket /> : <Carton />}
                {kind === "pick" && image && <img className="depth-still__pick" src={image} alt="" />}
            </div>
        </div>
    );
}

function rectFor(el) {
    const r = el.getBoundingClientRect();
    const scale = Math.min(r.width / W, r.height / H);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, scale };
}

export default function DepthJourney() {
    const layerRef = useRef(null);
    useEffect(() => {
        const layer = layerRef.current;
        const intro = document.getElementById("top");
        const story = document.getElementById("story");
        const picks = document.getElementById("picks");
        const anchors = [intro, story, picks].map((el) => el?.querySelector("[data-depth-anchor]"));
        if (!layer || anchors.some((el) => !el)) return undefined;

        const world = layer.querySelector(".depth-world");
        const basket = layer.querySelector(".depth-basket");
        const crate = [...basket.querySelectorAll(".depth-crate")];
        const shadow = basket.querySelector(".depth-basket__shadow");
        const photos = [...basket.querySelectorAll(".depth-item")];
        const carton = layer.querySelector(".depth-carton");
        const box = carton.querySelector(".depth-box");
        const pick = layer.querySelector(".depth-pick");
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
        let raf = 0;
        let stopped = false;
        let previous = 0;
        let elapsed = [0, 0, 0];
        let live = false;
        let lastImage = "";

        const setLive = (active) => {
            if (live === active) return;
            live = active;
            anchors.forEach((el) => {
                if (active) el.dataset.depthActive = "true";
                else delete el.dataset.depthActive;
            });
            layer.style.visibility = active ? "visible" : "hidden";
        };

        const transfer = (from, to, progress) => {
            const t = ease(progress);
            const arc = Math.sin(Math.PI * t);
            return {
                x: mix(from.x, to.x, t),
                y: mix(from.y, to.y, t) - arc * Math.min(95, innerHeight * .13),
                scale: mix(from.scale, to.scale, t) * (1 + .12 * arc),
                tilt: arc
            };
        };

        const tick = (now) => {
            raf = 0;
            if (stopped || reduce.matches) { setLive(false); story.dataset.step = "2"; return; }
            const vh = innerHeight;
            const measures = anchors.map(rectFor);
            const b = story.getBoundingClientRect();
            const c = picks.getBoundingClientRect();
            const a = intro.getBoundingClientRect();
            if (a.top > vh || c.bottom < 0 || measures.some((r) => !Number.isFinite(r.scale) || r.scale <= 0)) {
                setLive(false);
                previous = 0;
                return;
            }
            const t1 = clamp((vh * .9 - b.top) / (vh * .82));
            const t2 = clamp((vh * .9 - c.top) / (vh * .82));
            let phase = 0;
            let pose = measures[0];
            let tilt = 0;
            let inTransfer = false;
            if (t2 > 0) {
                phase = 2;
                pose = transfer(measures[1], measures[2], t2);
                tilt = pose.tilt;
                inTransfer = t2 < 1;
            } else if (t1 > 0) {
                phase = 1;
                pose = transfer(measures[0], measures[1], t1);
                tilt = pose.tilt;
                inTransfer = t1 < 1;
            }

            const dt = previous ? Math.min(50, Math.max(0, now - previous)) : 0;
            previous = now;
            const visible = pose.y + H * pose.scale / 2 > 0 && pose.y - H * pose.scale / 2 < vh;
            if (!visible) {
                setLive(false);
                previous = 0;
                return;
            }
            setLive(true);
            if (!inTransfer) elapsed[phase] += dt;
            if (t1 === 0) elapsed[1] = 0;
            if (t2 === 0) elapsed[2] = 0;

            const image = anchors[2].dataset.depthImage || "";
            if (image !== lastImage) {
                lastImage = image;
                if (image) pick.src = image;
                else pick.removeAttribute("src");
            }
            // Each chapter plays automatically once reached. The same carrier follows
            // the scroll during the handoff, without a cut or a video backdrop.
            const introTime = Math.min(1, elapsed[0] / 1700);
            let pack = 0;
            let reveal = 0;
            if (phase === 1 && !inTransfer) pack = clamp(elapsed[1] / 5200);
            if (phase === 2) {
                // Finish packing as the carton leaves the story, even on a fast scroll.
                pack = inTransfer
                    ? mix(clamp(elapsed[1] / 5200), 1, sub(t2, 0, .40))
                    : 1;
                reveal = inTransfer ? 0 : sub(elapsed[2], 200, 1350);
            }
            const loaded = phase === 0 ? introTime : 1;
            const split = sub(pack, .04, .25);
            const basketOut = sub(pack, .80, .98);
            const cartonIn = sub(pack, .08, .28);
            const sealed = sub(pack, .68, .92);

            world.style.transform = `translate3d(${pose.x - W * pose.scale / 2}px,${pose.y - H * pose.scale / 2}px,0) scale(${pose.scale})`;
            basket.style.transform = `translate3d(${-160 * split - 35 * basketOut}px,0,0) scale(${1 - .20 * split}) rotateY(${-18 * tilt}deg) rotateX(${9 * tilt}deg) rotateZ(${-7 * tilt}deg)`;
            basket.style.opacity = String(1 - basketOut);
            const dropDistance = Math.max(300, (pose.y + H * pose.scale / 2 + 100) / pose.scale);
            const crateDrop = -dropDistance * (1 - sub(loaded, 0, .48)) - 10 * Math.sin(Math.PI * sub(loaded, .48, .57));
            crate.forEach((part) => { part.style.transform = `translateY(${crateDrop}px)`; });
            shadow.style.opacity = String(sub(loaded, 0, .4));

            photos.forEach((photo, i) => {
                const landing = sub(loaded, .12 + i * .10, .46 + i * .10);
                const flight = sub(pack, .22 + i * .07, .51 + i * .07);
                const arc = Math.sin(Math.PI * flight);
                // Product planes travel above the open parcel, then disappear inside it.
                const item = items[i];
                const bx = -160 * split - 35 * basketOut;
                const destX = (W / 2 + 150 * (1 - sealed) - bx - W / 2) / (1 - .20 * split) + W / 2;
                const dx = (destX - item.x - item.w / 2) * flight;
                const dy = (255 - item.y - item.h / 2) * flight - 140 * arc - (1 - landing) * dropDistance - 12 * Math.sin(Math.PI * sub(loaded, .46 + i * .10, .54 + i * .10));
                photo.style.transform = `translate3d(${dx}px,${dy}px,${arc * 115}px) rotateY(${(i % 2 ? -30 : 30) * arc}deg) rotateZ(${(i % 2 ? -13 : 13) * arc}deg) scale(${1 - .30 * flight})`;
                photo.style.opacity = String(sub(landing, 0, .15) * (1 - sub(flight, .76, 1)));
                photo.style.zIndex = flight > .02 && flight < .93 ? "7" : "2";
            });

            carton.style.opacity = String(cartonIn);
            carton.style.transform = `translate3d(${150 * (1 - sealed)}px,${24 * reveal}px,0) scale(${mix(.72, 1, sealed) * (1 - .14 * reveal)}) rotateZ(${7 * tilt}deg)`;
            box.style.transform = `rotateX(${-18 + 7 * tilt}deg) rotateY(${-27 + 42 * tilt}deg)`;
            const close = sealed * (1 - reveal);
            box.style.setProperty("--front-lid", `${mix(-28, 90, close)}deg`);
            box.style.setProperty("--back-lid", `${mix(28, -90, close)}deg`);
            pick.style.opacity = lastImage ? String(reveal) : "0";
            pick.style.transform = `translate3d(-50%,${mix(20, -91, reveal)}%,${60 * reveal}px) scale(${.66 + .34 * reveal}) rotateY(${-25 * (1 - reveal)}deg)`;
            const step = pack < .30 ? "0" : pack < .90 ? "1" : "2";
            if (story.dataset.step !== step) story.dataset.step = step;

            const playing = !inTransfer && ((phase === 0 && elapsed[0] < 1700)
                || (phase === 1 && elapsed[1] < 5200)
                || (phase === 2 && elapsed[2] < 1350));
            if (playing) raf = requestAnimationFrame(tick);
            else previous = 0;
        };

        const schedule = () => { if (!raf && !stopped) raf = requestAnimationFrame(tick); };
        const onPreference = () => {
            if (reduce.matches) {
                cancelAnimationFrame(raf);
                raf = 0;
                previous = 0;
                setLive(false);
                story.dataset.step = "2";
            } else schedule();
        };
        const size = new ResizeObserver(schedule);
        anchors.forEach((el) => size.observe(el));
        const observer = new MutationObserver(schedule);
        observer.observe(anchors[2], { attributes: true, attributeFilter: ["data-depth-image"] });
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        reduce.addEventListener("change", onPreference);
        schedule();
        return () => {
            stopped = true;
            cancelAnimationFrame(raf);
            size.disconnect();
            observer.disconnect();
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
            reduce.removeEventListener("change", onPreference);
            setLive(false);
        };
    }, []);

    return createPortal(
        <div ref={layerRef} className="depth-layer" aria-hidden="true">
            <div className="depth-world">
                <div className="depth-space">
                    <Basket />
                    <Carton />
                    <img className="depth-pick" alt="" draggable="false" />
                </div>
            </div>
        </div>,
        document.body
    );
}
