# ShopEase

A full-stack e-commerce application with a React/Vite storefront, an Express and MongoDB REST API, and a Python/FastAPI content-based product recommendation service.

## Features

- JWT authentication, password hashing with bcrypt, and authorization for administrative routes
- Google sign-in, password management and password recovery in the isolated local test environment
- Product browsing, search, category filtering, cart and wishlist
- Authenticated, server-priced checkout, order history, test-mode payments and email previews (local store test mode)
- Admin dashboard with product creation, editing and archival, inventory controls and order/customer management (local store test mode)
- AI product recommendations using TF-IDF and cosine similarity on active product metadata
- Product recommendation fallback when the AI service is unavailable
- Keyword-based shopping assistant with category, brand and budget filters

## Recommendation demo

These screenshots show the merged React product page running locally with sample catalog data and a simulated login session, not the production database.

![AI recommendations on desktop](docs/screenshots/recommendations-desktop.png)

[View the mobile recommendation screen](docs/screenshots/recommendations-mobile.png).

## Tech stack

| Component | Technologies |
| --- | --- |
| Frontend | React, Vite, JavaScript, React Router, CSS |
| Backend | Node.js, Express, MongoDB, Mongoose, JWT, bcrypt |
| Recommendation service | Python, FastAPI, scikit-learn, TF-IDF, cosine similarity |

## Project structure

```text
ShopEase/
├── ecommerce-frontend/    React + Vite storefront
├── ecommerce-backend/     Express REST API + MongoDB models
└── ai-recommendation/      FastAPI recommendation service
```

Additional repositories:
[ShopEase Frontend](https://github.com/Peermd5522/ecommerce-frontend) ·
[ShopEase Backend](https://github.com/Peermd5522/ecommerce-backend)

## How recommendations work

1. The product page requests `GET /products/:id/recommendations` from Express.
2. Express reads the current active product catalog from MongoDB and sends the selected ID and product metadata to the Python service.
3. The service restricts candidates to the selected product's category, then converts name, brand and description into TF-IDF vectors and compares them using cosine similarity.
4. The highest-scoring products are returned (at most four). Cross-category products, similarity scores below 0.08, archived products, duplicates and the selected product are excluded.
5. Express returns full product details from its current catalog. React displays the ranked results using the existing product cards, with cart and wishlist actions.

Missing metadata, an empty catalog and unknown IDs are handled without attempting to vectorize empty text. If the service is unavailable, the page displays same-category related products and clearly identifies them as fallback results. A successful empty response displays "No similar products found."

This is **content-based, non-personalized recommendation**, not collaborative filtering or an LLM. Similarity scores measure overlap in product metadata; they are not purchase probabilities.

## Production Google sign-in

Create a Google OAuth web client with the public storefront URL as an authorized JavaScript origin. Use that same client ID in Vercel's Production environment as **VITE_GOOGLE_CLIENT_ID**, and in Render as **GOOGLE_CLIENT_ID** with **GOOGLE_AUTH_PRODUCTION=true**. Redeploy both services. The default origin is https://shopease-five-green.vercel.app. For a custom domain, set **GOOGLE_AUTH_ORIGIN** in Render to that HTTPS origin without a trailing slash.

Use an active Google OAuth audience that includes your intended users. The backend verifies Google ID tokens, accepts verified Gmail or Google Workspace accounts, and creates customer accounts only. Existing email/password accounts are never linked automatically. The Render database user must be able to create the Google-subject unique index and the nonce expiration index. The Google client secret is not used in this flow.

## Local setup

**Development status:** Password management, recovery, checkout, payments, email, and customer/order administration remain restricted to the isolated local test environment. Product management is available to authenticated admins. Production Google sign-in is an optional, customer-only setup.

Prerequisites: Git, a recent Node.js 22 LTS release (22.16+), Python 3.12+, and a MongoDB database (local or Atlas). The following commands use Windows PowerShell and assume you are in the repository root.

Keep real credentials only in your local `.env` files or deployment environment variables. If you already have working .env files, preserve them.

### 1. Recommendation service — terminal 1

```powershell
cd ai-recommendation
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Health check: http://127.0.0.1:8000/<br>
Interactive API docs: http://127.0.0.1:8000/docs

### 2. Backend — terminal 2 (existing isolated store environment)

Keep your original MongoDB/Google OAuth settings. Do not replace your real `.env` files. Use the existing, guarded local-store runner from the original project root named `ShopEase`:

```powershell
cd ecommerce-backend
npm ci
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-local-store.ps1
```

The existing runner requires MongoDB Community Server and the local test database. It verifies the isolated replica set on port 27018, initializes it only when necessary, and refuses to use Atlas for commerce tests. A public Google OAuth client ID may be required if it has not been set. The runner sets `AI_SERVICE_URL=http://127.0.0.1:8000` and starts the backend at port 3000. If already running, stop the existing backend before restarting; do not start a second one on the same port.

The existing local initialization script copies users, products and orders from the designated local test database on port 27017 only on first setup. It refuses to overwrite an unexpected target database. Use synthetic/local test data only. No seeding, migration, payment or email action is required to test product recommendations.

### 3. Frontend — terminal 3

```powershell
cd ecommerce-frontend
npm ci
$env:VITE_API_URL = "http://127.0.0.1:3000"
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Preserve your existing frontend `.env` (including any public `VITE_GOOGLE_CLIENT_ID`). Open http://127.0.0.1:5173, sign in to your local test account, and open a product page. The product page uses the AI service through Express and shows ranked recommendations or a clearly labeled category fallback.

## Localize demo prices (isolated test catalog only)

The original DummyJSON prices were USD-like sample values. Use India-localized **estimated demo prices**, not current retail quotes or a blanket exchange-rate conversion. From the original repository's `ecommerce-backend` directory, with the isolated MongoDB test replica on port 27018 running:

```powershell
node scripts/localize-product-prices.cjs --dry-run
# After reviewing the preview, use the precise "Will reprice" count shown.
node scripts/localize-product-prices.cjs --apply --expected-count=194
```

Replace 194 with the reported count if different. The script verifies the isolated database and original DummyJSON metadata/prices, skips custom or already-edited items, updates prices transactionally without changing product IDs/stock/order history, saves original prices to a migration marker and refuses repeat application. Refresh the storefront afterwards. Do not run `seed.js` to change prices: it deletes the existing catalog.

## Recommendation API

### Express API (used by React)

`GET /products/:id/recommendations`

Example: `GET /products/aaaaaaaaaaaaaaaaaaaaaaaa/recommendations`

```json
{
  "recommendations": [
    {
      "product": {
        "_id": "bbbbbbbbbbbbbbbbbbbbbbbb",
        "name": "Nova X Pro Smartphone",
        "price": 39999,
        "category": "smartphones"
      },
      "similarity_score": 0.86
    }
  ]
}
```

The values above are illustrative. Actual responses include the product fields available in MongoDB.

| Status | Meaning |
| --- | --- |
| 200 | Ranked recommendations (possibly an empty array) |
| 400 | Invalid MongoDB product ID |
| 404 | Product not found |
| 500 | Catalog unavailable |
| 502 | AI service unavailable or invalid upstream response |
| 504 | AI service request timed out |

### FastAPI service (called by Express)

`POST /recommend?product_id=a`

The JSON request body is the catalog array:

```json
[
  {"_id": "a", "name": "Gaming laptop", "category": "laptops"},
  {"_id": "b", "name": "Laptop", "category": "laptops"},
  {"_id": "c", "name": "Rose perfume", "category": "fragrances"}
]
```

The Python endpoint returns the matching input products and scores sorted by similarity. The service does not require direct database access. Archived products are excluded by Express before sending the catalog and when building its response.

## Tests

Run in separate terminals from the repository root:

```powershell
cd ai-recommendation
.\.venv\Scripts\python.exe -m unittest -v test_recommendations
```

```powershell
cd ecommerce-backend
npm test
# While the Python service is running:
$env:AI_SERVICE_URL = "http://127.0.0.1:8000"
npm run test:integration
```

```powershell
cd ecommerce-frontend
npm test
npm run build
```

The integration test uses the actual frontend HTTP client, Express application and FastAPI endpoint with a mocked MongoDB catalog. It also verifies that product writes remain guarded outside the isolated store environment. It does not require or modify a real database. The backend startup logic remains in `server.js`; the reusable HTTP app is in `app.js`. The existing isolated store runner still loads `server.js` and starts normally.

## Deployment notes

For an eventual production release, deploy the Python service separately, set the Express environment variable `AI_SERVICE_URL` to its base URL, and configure the frontend `VITE_API_URL` to point to Express. For a typical Linux Python host, the start command is `uvicorn main:app --host 0.0.0.0 --port $PORT`.

**Do not push these uncommitted local-test store upgrades into automatic production deployment merely to enable recommendations.** The existing guards intentionally reject the affected checkout, recovery, Google-auth and store-admin flows outside the isolated environment. A separate production-readiness review is needed before publishing those features. Keep database credentials, signing secrets, payment keys and other private settings server-side and out of Git.

The recommendation flow itself is read-only and has been tested locally with sample data. The production service, actual OAuth, payments, email delivery and real MongoDB data were not used for these tests.

Before adding a live demo URL here, verify the deployed product page and its recommendations endpoint.
