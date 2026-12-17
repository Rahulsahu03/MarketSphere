# MarketSphere Incident Simulation & Root Cause Analysis (Assessment 15)

## 1. Commerce Incident Simulations & Remediations

| Incident | Root Cause | Detection / Evidence | Remediation Implemented | Preventive Regression Test |
| :--- | :--- | :--- | :--- | :--- |
| **Overselling last item** | Unsynchronized read-then-write on `Inventory.onHand` | Two concurrent checkouts for `KEYC-RED-75` (stock=1) both succeeded | Per-variant lock (`withLock` / PostgreSQL `SELECT ... FOR UPDATE`) + atomic `available = onHand - reserved` check | `commerce.test.ts`: concurrent `Promise.all` checkout test (asserts `[201, 409]`) |
| **Stale stock** | Abandoned checkouts left `ACTIVE` reservations indefinitely | `reserved > 0` with expired `expiresAt` | `inventoryService.expireStaleReservations()` sweeps expired reservations and writes `RELEASE` ledger entry | `commerce.test.ts`: `expires stale reservations and releases stock` |
| **Payment/order mismatch** | Retried checkout created duplicate orders or captured without reservation | Duplicate `idempotencyKey` requests | Unique `Order.idempotencyKey` + `Payment.idempotencyKey` returning `idempotentReplay: true` | `commerce.test.ts`: `enforces idempotent checkout` |
| **Slow search** | Full table scan without category/active filtering or pagination | High query latency on large catalogs | Paginated `/catalog/products` (`limit` capped at 50) + composite index `(category, isActive)` | `catalog.ts` pagination & `schema.prisma` index |
| **Failed shipping callback** | Unverified or replayed webhook deliveries | Missing HMAC or duplicate `eventId` | Timing-safe HMAC-SHA256 verification + `WebhookEvent` deduplication table | `commerce.test.ts`: `verifies HMAC webhook signatures and deduplicates` |
| **Duplicate refund** | Repeated admin/support refund clicks | Multiple `POST /returns/:id/refund` calls | Guard `ret.status === 'REFUNDED'` + deterministic `refund-${ret.id}` idempotency key | `commerce.test.ts`: `idempotent refunds` |

## 2. AI & Agentic Incident Exercise
- **Scenario**: Simulated upstream LLM provider outage + prompt injection / runaway tool call attempt.
- **Detection**: `correlationId` in `AiRequestLog`, `marketsphere_ai_fallback_total`, and `marketsphere_ai_blocked_total` in `/metrics`.
- **Containment & Recovery**:
  1. Prompt injection blocked immediately with HTTP 400 (`PROMPT_INJECTION_DETECTED`).
  2. Provider outage automatically degrades to deterministic grounded fallback (`status: 'FALLBACK'`), keeping checkout and storefront 100% operational.
  3. Kill switch `AI_ENABLED=false` disables AI endpoints cleanly without affecting core commerce.
  4. Write tools (`propose_order_refund`) pause at `HUMAN_APPROVAL_GATE` and cannot execute without explicit `ADMIN`/`SUPPORT_AGENT` approval.
