// Keep the database and HTTP client injectable so tests need no credentials.
const MIN_SIMILARITY = 0.08;
const categoryOf = product => typeof product?.category === "string"
    ? product.category.trim().toLowerCase() : "";
function createRecommendationHandler({
    Product,
    fetchImpl = globalThis.fetch,
    serviceUrl = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000",
    timeoutMs = 10000
}) {
    return async (req, res) => {
        const productId = req.params.id;
        if (!/^[a-f0-9]{24}$/i.test(productId)) {
            return res.status(400).json({ message: "Invalid product ID" });
        }
        const selectedId = productId.toLowerCase();

        let products;
        try {
            products = await Product.find({ active: { $ne: false } }).lean();
        } catch (error) {
            console.error("Recommendation catalog error:", error.message);
            return res.status(500).json({
                message: "Unable to load the product catalog"
            });
        }

        const catalog = new Map(
            products.filter(product => product.active !== false)
                .map(product => [String(product._id), product])
        );

        if (!catalog.has(selectedId)) {
            return res.status(404).json({ message: "Product not found" });
        }

        const selectedCategory = categoryOf(catalog.get(selectedId));
        const candidates = new Map([...catalog].filter(([, product]) =>
            selectedCategory && categoryOf(product) === selectedCategory
        ));
        if (candidates.size < 2) {
            return res.json({ recommendations: [] });
        }

        try {
            const url = new URL(
                serviceUrl.trim().replace(/\/+$/, "") + "/recommend"
            );
            url.searchParams.set("product_id", selectedId);

            // Only send the metadata required for content-based matching.
            const metadata = Array.from(candidates.values(), product => ({
                _id: String(product._id),
                name: product.name,
                brand: product.brand,
                category: product.category,
                description: product.description
            }));

            const response = await fetchImpl(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(metadata),
                signal: AbortSignal.timeout(timeoutMs)
            });

            if (!response.ok) {
                throw new Error(`AI service returned HTTP ${response.status}`);
            }

            const data = await response.json();
            if (!Array.isArray(data?.recommendations)) {
                throw new Error("Invalid recommendation response");
            }

            const seen = new Set([selectedId]);
            const recommendations = [];
            for (const entry of data.recommendations) {
                const id = entry?.product?._id;
                const score = entry?.similarity_score;
                if (
                    typeof id !== "string" ||
                    !candidates.has(id) ||
                    seen.has(id) ||
                    typeof score !== "number" ||
                    !Number.isFinite(score) ||
                    score < MIN_SIMILARITY ||
                    score > 1 + 1e-9
                ) continue;

                seen.add(id);
                // Use MongoDB's product details, not the upstream copy.
                recommendations.push({
                    product: catalog.get(id),
                    similarity_score: Math.min(score, 1)
                });
            }

            recommendations.sort((a, b) => b.similarity_score - a.similarity_score);
            return res.json({ recommendations: recommendations.slice(0, 4) });
        } catch (error) {
            console.error("Recommendation service error:", error.message);
            const timedOut = error.name === "TimeoutError";
            return res.status(timedOut ? 504 : 502).json({
                message: timedOut
                    ? "Recommendation service timed out"
                    : "Recommendation service unavailable"
            });
        }
    };
}

module.exports = { createRecommendationHandler };
