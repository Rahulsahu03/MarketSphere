# MarketSphere Architecture, ER, Data-Flow & AI Sequence Diagrams

## 1. System Architecture
```mermaid
flowchart LR
  User["Browser (Customer / Seller / Admin)"] --> Nginx["Nginx Reverse Proxy (HTTPS)"]
  Nginx --> Web["Next.js App Router (apps/web)"]
  Nginx --> Api["Express Commerce API (apps/api)"]
  Api --> Pg["PostgreSQL + pgvector"]
  Api --> Redis["Redis (Cache & Queues)"]
  Api --> Py["FastAPI Engine (services/python-engine)"]
  Api --> Llm["LLM Provider (Mock / OpenAI-Compatible)"]
```

## 2. Database ER Diagram (Core + AI Entities)
```mermaid
erDiagram
  USER ||--o| SELLER : owns
  USER ||--o{ ORDER : places
  SELLER ||--o{ PRODUCT : lists
  SELLER ||--o{ WAREHOUSE : operates
  PRODUCT ||--o{ VARIANT : has
  VARIANT ||--o{ INVENTORY : tracks
  INVENTORY ||--o{ STOCK_RESERVATION : locks
  INVENTORY ||--o{ STOCK_LEDGER : audits
  ORDER ||--o{ ORDER_ITEM : contains
  ORDER ||--o{ PAYMENT : settles
  ORDER ||--o{ SHIPMENT : ships
  ORDER ||--o{ RETURN_REQUEST : returns
  SELLER ||--o{ SETTLEMENT : receives
```

## 3. AI Request, Retrieval, Tool Call & Approval Sequence
```mermaid
sequenceDiagram
  participant U as User
  participant W as Next.js UI
  participant A as Express AI Gateway
  participant R as Tenant/Role RAG
  participant G as Human Approval Gate
  U->>W: Ask question or request action
  W->>A: POST /api/v1/ai/chat/stream
  A->>A: Prompt Injection & PII Check
  A->>R: Retrieve non-revoked chunks for userRole & tenantId
  R-->>A: Grounded sources [sourceRef]
  alt Write Tool Proposed (e.g. Refund)
    A->>G: Create AiApproval (PENDING)
    G-->>U: Wait for Admin/Support approval
  else Read-only Answer
    A-->>W: SSE Token Stream + Citations + CorrelationID
  end
```
