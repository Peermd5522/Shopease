"""Content-based product recommendations for ShopEase."""
from typing import Annotated

from fastapi import FastAPI, Query
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

app = FastAPI(title="ShopEase AI Recommendation Service", version="1.0")
MAX_RECOMMENDATIONS = 4
MIN_SIMILARITY = 0.08
METADATA_FIELDS = ("name", "brand", "description")


@app.get("/")
def home():
    return {"message": "ShopEase AI Recommendation Service is running!"}


def metadata_text(product: dict) -> str:
    # Do not turn missing metadata into shared words such as "None".
    return " ".join(
        value.strip()
        for field in METADATA_FIELDS
        if isinstance(value := product.get(field), str) and value.strip()
    )


def get_product_id(product: dict) -> str:
    value = product.get("_id")
    return str(value).strip() if isinstance(value, (str, int)) else ""


def normalize_category(product: dict) -> str:
    value = product.get("category")
    return value.strip().casefold() if isinstance(value, str) else ""


@app.post("/recommend")
def recommend_products(
    products: list[dict],
    product_id: Annotated[str, Query(min_length=1)],
):
    # Ignore records with missing IDs and deduplicate the catalog.
    unique_products = {}
    for product in products:
        item_id = get_product_id(product)
        if item_id:
            unique_products.setdefault(item_id, product)

    if product_id not in unique_products or len(unique_products) < 2:
        return {"recommendations": []}

    selected_category = normalize_category(unique_products[product_id])
    if not selected_category:
        return {"recommendations": []}

    # Restrict the candidate pool before scoring. Generic terms must never make
    # makeup recommend phones, or electronics recommend unrelated groceries.
    unique_products = {
        item_id: product
        for item_id, product in unique_products.items()
        if normalize_category(product) == selected_category
    }
    if len(unique_products) < 2:
        return {"recommendations": []}

    ids = list(unique_products)
    index = ids.index(product_id)
    documents = [metadata_text(unique_products[item_id]) for item_id in ids]

    if not documents[index]:
        return {"recommendations": []}

    vectorizer = TfidfVectorizer(stop_words="english")
    analyze = vectorizer.build_analyzer()
    # All documents may be empty, punctuation-only or stop words.
    if not analyze(documents[index]):
        return {"recommendations": []}

    matrix = vectorizer.fit_transform(documents)
    # Compare only the selected product to the catalog, not every pair.
    scores = cosine_similarity(matrix[index], matrix).ravel()

    ranked = sorted(
        (
            (item_id, min(float(score), 1.0))
            for item_id, score in zip(ids, scores)
            if item_id != product_id and score >= MIN_SIMILARITY
        ),
        key=lambda item: (-item[1], item[0]),
    )

    return {
        "recommendations": [
            {"product": unique_products[item_id], "similarity_score": score}
            for item_id, score in ranked[:MAX_RECOMMENDATIONS]
        ]
    }
