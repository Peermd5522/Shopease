export async function fetchRecommendations(apiUrl, productId, signal) {
    const response = await fetch(
        `${apiUrl.replace(/\/+$/, "")}/products/${encodeURIComponent(productId)}/recommendations`,
        { signal }
    );

    if (!response.ok) {
        throw new Error(`Recommendation request failed (${response.status})`);
    }

    const data = await response.json();
    if (!Array.isArray(data?.recommendations)) {
        throw new Error("Invalid recommendation response");
    }

    const seen = new Set([productId]);
    return data.recommendations
        .filter(entry => {
            const id = entry?.product?._id;
            const score = entry?.similarity_score;
            if (!id || entry.product.active === false || seen.has(id) || !Number.isFinite(score) || score < 0.08) {
                return false;
            }
            seen.add(id);
            return true;
        })
        .sort((a, b) => b.similarity_score - a.similarity_score)
        .slice(0, 4)
        .map(entry => entry.product);
}

export function getCategoryFallback(products, selected) {
    if (!selected?.category) return [];
    return (products || [])
        .filter(item =>
            item.active !== false && item.category === selected.category && item._id !== selected._id
        )
        .slice(0, 4);
}
