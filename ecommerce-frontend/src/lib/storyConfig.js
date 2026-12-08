
/* =========================================================
   SHOPEASE STORY — one place to edit copy, media and colours
   ---------------------------------------------------------
   Media lives in /public/media. Every scene tries your
   Higgsfield footage first and quietly falls back to the
   built-in version (your own product images) if it is not
   there yet, so the page always looks finished.
   ========================================================= */

export const STORY = {
    brand: "Shopease",

    intro: {
        // One clip, plays once on load. Remove the file to use the built-in drop.
        video: "/media/intro/intro.mp4",
        poster: "/media/intro/poster.jpg",
        lineOne: "Phones to pantry staples,",
        lineTwo: "picked, packed and sent with care.",
        place: "Delivering across India"
    },

    process: {
        // /public/media/process/0001.jpg … 0180.jpg  (see SHOPEASE_MASTER_PROMPT.md)
        frames: { dir: "/media/process", count: 180, ext: "webp", digits: 4 },
        steps: [
            { id: "pick", caption: "Chosen for you" },
            { id: "pack", caption: "Packed with care" },
            { id: "ship", caption: "At your door" }
        ]
    },

    featured: {
        // /public/media/featured/0001.jpg … 0120.jpg
        frames: { dir: "/media/featured", count: 120, ext: "jpg", digits: 4 },
        lineOne: "This week's most-loved picks.",
        lineTwo: "Choose one and make it yours."
    },

    shop: {
        title: "Shop",
        lead: "Everything on the shelves, sorted your way."
    },

    contact: {
        lead: "Questions about an order? Write to us.",
        email: "hello@shopease.example", // placeholder
        phone: "+91 00000 00000" // placeholder
    }
};

/* Nav anchors (id of the section each link scrolls to) */
export const NAV_LINKS = [
    { id: "story", label: "How it works" },
    { id: "shop", label: "Shop" },
    { id: "contact", label: "Contact" }
];
