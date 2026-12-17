# Deploying MarketSphere on Render + Vercel

## Step 1: Deploy Backend & Python Engine on Render
1. Go to [Render Dashboard](https://dashboard.render.com/) -> **New +** -> **Blueprint**.
2. Connect the GitHub repo `Rahulsahu03/MarketSphere` (branch `main`).
3. Render automatically reads `render.yaml` and provisions:
   - `marketsphere-api` (Express Commerce & AI Gateway)
   - `marketsphere-python` (FastAPI Pricing, Recommendations & Agent Engine)
   - `marketsphere-db` (PostgreSQL)
4. Once deployed, copy your API URL (e.g. `https://marketsphere-api.onrender.com`).

## Step 2: Deploy Frontend on Vercel
1. Go to [Vercel Dashboard](https://vercel.com/new) -> Import `Rahulsahu03/MarketSphere`.
2. Set **Root Directory** to `apps/web`.
3. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL` = `https://marketsphere-api.onrender.com/api/v1`
4. Click **Deploy**.

## Step 3: Lock Down CORS (Recommended)
In Render (`marketsphere-api` -> Environment), set `CORS_ORIGIN` to your Vercel URL (e.g., `https://marketsphere-web.vercel.app`).
