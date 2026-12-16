import unittest

from main import recommend_products


def product(item_id, **metadata):
    return {"_id": item_id, "category": "demo", **metadata}


class RecommendationTests(unittest.TestCase):
    def recommend(self, products, selected="a"):
        return recommend_products(products, selected)["recommendations"]

    def test_empty_catalog(self):
        self.assertEqual(self.recommend([]), [])

    def test_unknown_id(self):
        self.assertEqual(self.recommend([product("b", name="laptop")]), [])

    def test_single_product(self):
        self.assertEqual(self.recommend([product("a", name="laptop")]), [])

    def test_empty_metadata(self):
        self.assertEqual(self.recommend([product("a"), product("b")]), [])

    def test_null_numeric_and_punctuation_metadata(self):
        self.assertEqual(self.recommend([
            product("a", name=None, brand=42, category="!!!", description="the"),
            product("b", name="laptop"),
        ]), [])

    def test_selected_has_no_metadata(self):
        self.assertEqual(self.recommend([
            product("a", name=None), product("b", name="laptop")
        ]), [])

    def test_zero_similarity_excluded(self):
        self.assertEqual(self.recommend([
            product("a", name="laptop"), product("b", name="perfume"),
            product("c", name=None)
        ]), [])

    def test_positive_only(self):
        results = self.recommend([
            product("a", category="laptops", name="Gaming laptop"),
            product("b", category="laptops", name="Gaming laptop"),
            product("c", category="fragrance", name="Rose perfume"),
        ])
        self.assertEqual([r["product"]["_id"] for r in results], ["b"])
        self.assertGreater(results[0]["similarity_score"], 0)

    def test_ranking_limit_and_selected_exclusion(self):
        products = [
            product("a", name="Gaming laptop", brand="Acme"),
            product("b", name="Gaming laptop", brand="Acme"),
            product("c", name="Laptop", brand="Acme"),
            product("d", name="Laptop", description="Portable workstation"),
            product("e", name="Laptop", description="Lightweight"),
            product("f", name="Laptop", description="Budget model"),
            product("g", name="Perfume"),
        ]
        results = self.recommend(products)
        self.assertEqual(len(results), 4)
        self.assertEqual(results[0]["product"]["_id"], "b")
        self.assertNotIn("a", [r["product"]["_id"] for r in results])
        scores = [r["similarity_score"] for r in results]
        self.assertEqual(scores, sorted(scores, reverse=True))

    def test_mascara_never_recommends_phones_even_with_matching_text(self):
        results = self.recommend([
            product("a", name="Mascara", description="Long lasting black compact", category="beauty"),
            product("b", name="Red lipstick", description="Long lasting makeup", category="Beauty"),
            product("c", name="iPhone", description="Long lasting black compact", category="smartphones"),
            product("d", name="Tablet", description="Long lasting black compact", category="tablets"),
        ])
        self.assertEqual([r["product"]["_id"] for r in results], ["b"])

    def test_missing_category_has_no_recommendations(self):
        results = self.recommend([
            product("a", name="Laptop", category=None),
            product("b", name="Laptop", category="laptops"),
        ])
        self.assertEqual(results, [])

    def test_weak_matches_below_threshold_are_excluded(self):
        results = self.recommend([
            product("a", category="beauty", name="mascara", description="waterproof eyelash volumizing curling lash brush formula black lengthening"),
            product("b", category="beauty", name="mascara", description="gentle moisturizing lip rouge lipstick cream pigment color conditioner"),
            product("c", category="beauty", name="eyelash mascara", description="waterproof eyelash volumizing curling lash brush formula black lengthening"),
        ])
        self.assertEqual([r["product"]["_id"] for r in results], ["c"])

    def test_missing_and_duplicate_ids(self):
        results = self.recommend([
            product("a", name="Laptop"), product("a", name="Laptop"),
            product("b", name="Laptop"), product("b", name="Laptop"),
            {"name": "Laptop"}, product(None, name="Laptop")
        ])
        self.assertEqual([r["product"]["_id"] for r in results], ["b"])


if __name__ == "__main__":
    unittest.main()
