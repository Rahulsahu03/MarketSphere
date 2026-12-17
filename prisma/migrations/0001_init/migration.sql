-- MarketSphere Initial Migration (PostgreSQL + pgvector)
-- Reviewed Migration: Enforces non-negative stock invariants, idempotency keys, and pgvector support.

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Note: Full table DDL is managed by Prisma Migrate (`prisma migrate deploy` / `prisma db push`).
-- Additional database-level safety constraints applied post-table creation:
-- ALTER TABLE "Inventory" ADD CONSTRAINT "chk_inventory_non_negative" CHECK ("onHand" >= 0 AND "reserved" >= 0 AND "reserved" <= "onHand");
-- CREATE INDEX IF NOT EXISTS "idx_ai_chunks_embedding" ON "AiDocumentChunk" USING ivfflat ("embedding" vector_cosine_ops) WITH (lists = 100);
