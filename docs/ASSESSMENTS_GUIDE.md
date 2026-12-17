# MarketSphere — 15 Assessments & AI Extensions Mapping Guide

1. **Assessment 01 (Storefront & Seller UI + AI UX)**: `apps/web/src/app/` (`page.tsx`, `checkout/page.tsx`, `orders/page.tsx`, `seller/page.tsx`, `admin/page.tsx`, `AiAssistantDrawer.tsx`), tested in `apps/web/tests/storefront.test.tsx`.
2. **Assessment 02 (Commerce Backend APIs + LLM Gateway)**: `apps/api/src/routes/` (`auth.ts`, `catalog.ts`, `sellers.ts`, `cart.ts`, `checkout.ts`, `orders.ts`, `ai.ts`).
3. **Assessment 03 (Commerce Database Model + AI/pgvector)**: `prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql`, `prisma/seed.ts`.
4. **Assessment 04 (Marketplace Security + AI Security)**: `apps/api/src/middleware/auth.ts`, `apps/api/src/lib/errors.ts`, `apps/api/src/services/aiGatewayService.ts` (prompt injection guard, PII redaction, tenant/role isolation, human approvals).
5. **Assessment 05 (Python Pricing & Feed Engine + AI Knowledge Pipeline)**: `services/python-engine/app/pricing.py`, `services/python-engine/app/knowledge_pipeline.py`.
6. **Assessment 06 (FastAPI Recommendation Service + AI Service)**: `services/python-engine/app/recommendations.py`, `services/python-engine/app/main.py` (`/health`, `/ready`, `/metrics`, bounded concurrency).
7. **Assessment 07 (Inventory Reservation Engine + Stateful Agentic Workflow)**: `apps/api/src/services/inventoryService.ts`, `services/python-engine/app/agent_workflow.py`.
8. **Assessment 08 (Third-Party Integrations + MCP Tools)**: `apps/api/src/services/integrationAdapters.ts`, `apps/api/src/routes/webhooks.ts`, `MCP_TOOL_REGISTRY` in `aiGatewayService.ts`.
9. **Assessment 09 (Docker Environment + AI Runtime)**: `docker-compose.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `services/python-engine/Dockerfile`.
10. **Assessment 10 (Git Collaboration & Versioned Prompts)**: `.github/CODEOWNERS`, `.github/PULL_REQUEST_TEMPLATE.md`, `packages/ai-registry/prompts.json`.
11. **Assessment 11 (Marketplace CI/CD + AI Quality Gates)**: `.github/workflows/ci-cd.yml`.
12. **Assessment 12 (Commerce Test Suite + AI Eval Harness)**: `apps/api/tests/commerce.test.ts`, `apps/api/tests/ai_and_security.test.ts`, `services/python-engine/eval/run_eval.py`, `packages/ai-registry/golden_dataset.json`.
13. **Assessment 13 (Marketplace API & AI Documentation)**: `docs/api/openapi.yaml`, `docs/api/marketsphere.postman_collection.json`, `docs/ARCHITECTURE.md`, live Swagger UI at `/api/docs`.
14. **Assessment 14 (Marketplace Deployment & AI Observability)**: `deploy/nginx/nginx.conf`, `deploy/prometheus/prometheus.yml`, `deploy/backup/backup_restore.sh`.
15. **Assessment 15 (Incident Simulation & RCA)**: `docs/INCIDENT_RCA.md` + automated regression tests in `apps/api/tests/commerce.test.ts` and `ai_and_security.test.ts`.
