# MarketSphere — Multi-Vendor Commerce, Inventory & Order Platform

MarketSphere is a full-stack multi-vendor e-commerce platform built with **Next.js App Router**, **Express.js (TypeScript)**, **Python FastAPI**, **PostgreSQL (pgvector)**, **Redis**, and **Docker**, implementing all 15 mandatory assessments and their AI/Agentic engineering extensions.

## Architecture Overview
- `apps/web` — Next.js 15 App Router + TypeScript + Tailwind CSS + TanStack Query (Storefront, Checkout, Orders, Seller Portal, Admin Dashboard, Streaming AI Assistant).
- `apps/api` — Node.js + Express + TypeScript REST API (Auth/RBAC, Catalog, Cart, Idempotent Checkout, Atomic Stock Reservations, Webhooks, AI Gateway & Human-in-the-Loop Approvals).
- `services/python-engine` — Python 3.11 + FastAPI + Pydantic (Deterministic Pricing & Commission Engine, Bulk CSV Feed Normalizer, AI Knowledge Pipeline, Recommendations with Fallback, Bounded Stateful Agentic Workflow).
- `prisma/` — PostgreSQL + pgvector schema, reviewed migrations, and seed script.
- `packages/ai-registry/` — Versioned prompts (`prompts.json`) and golden evaluation dataset (`golden_dataset.json`).

## Prerequisites
- Node.js 22+
- Python 3.11+
- Docker & Docker Compose (for full PostgreSQL + Redis + multi-service container run)

## Quick Start (Local Development)
1. Copy `.env.example` to `.env` (never commit `.env`).
2. Install Node.js & Python dependencies:
   ```bash
   npm install
   pip install -r services/python-engine/requirements.txt
   ```
3. Run tests (deterministic, no external DB or paid AI keys required):
   ```bash
   npm run lint
   npm run test:api
   npm run test:web
   pytest -c services/python-engine/pytest.ini services/python-engine/tests -v
   python services/python-engine/eval/run_eval.py
   ```
4. Run locally with Docker Compose:
   ```bash
   docker compose up --build
   ```
   - Storefront: `http://localhost:3000`
   - Commerce API: `http://localhost:4000` (Swagger UI: `/api/docs`, Health: `/health`, Metrics: `/metrics`)
   - Python Engine: `http://localhost:8000` (FastAPI Docs: `/docs`, Health: `/health`)

## Database Migrations & Seed
```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

## Demo Accounts (Seeded)
- **Admin**: `admin@marketsphere.local` / `AdminPass123!`
- **Seller 1**: `seller1@marketsphere.local` / `SellerPass123!`
- **Customer**: `customer@marketsphere.local` / `CustomerPass123!`
- **Warehouse**: `warehouse@marketsphere.local` / `WarehousePass123!`
- **Support**: `support@marketsphere.local` / `SupportPass123!`
