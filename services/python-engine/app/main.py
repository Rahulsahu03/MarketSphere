from __future__ import annotations

import asyncio
import time
from typing import Literal
from uuid import uuid4
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.agent_workflow import resume_after_approval, run_bounded_agent_workflow
from app.knowledge_pipeline import RawKnowledgeDoc, run_knowledge_pipeline
from app.pricing import LineItemInput, PromotionRule, calculate_order_pricing, process_bulk_csv_feed
from app.recommendations import get_recommendations

app = FastAPI(title="MarketSphere Python Pricing, Reco & AI Engine", version="1.0.0")

# Bounded concurrency semaphore (Assessment 06 AI Extension)
CONCURRENCY_LIMIT = asyncio.Semaphore(16)
METRICS = {"requests_total": 0, "errors_total": 0, "latency_sum_ms": 0.0}


@app.middleware("http")
async def observability_middleware(request: Request, call_next):
    start = time.perf_counter()
    METRICS["requests_total"] += 1
    try:
        response = await call_next(request)
        if response.status_code >= 500:
            METRICS["errors_total"] += 1
        return response
    finally:
        METRICS["latency_sum_ms"] += (time.perf_counter() - start) * 1000


@app.get("/health")
async def health():
    return {"status": "ok", "service": "marketsphere-python-engine"}


@app.get("/ready")
async def ready():
    return {"status": "ready"}


@app.get("/metrics", response_class=PlainTextResponse)
async def metrics():
    avg = METRICS["latency_sum_ms"] / METRICS["requests_total"] if METRICS["requests_total"] else 0.0
    return "\n".join([
        f"python_engine_requests_total {METRICS['requests_total']}",
        f"python_engine_errors_total {METRICS['errors_total']}",
        f"python_engine_latency_avg_ms {avg:.2f}",
    ])


class PricingRequest(BaseModel):
    items: list[LineItemInput]
    promo: PromotionRule | None = None


@app.post("/api/v1/pricing/calculate")
async def calculate_pricing(payload: PricingRequest):
    return calculate_order_pricing(payload.items, payload.promo)


class FeedRequest(BaseModel):
    csv_content: str


@app.post("/api/v1/feeds/process")
async def process_feed(payload: FeedRequest):
    return process_bulk_csv_feed(payload.csv_content)


@app.get("/api/v1/recommendations/{user_id}")
async def recommendations(user_id: str, category: str | None = None, limit: int = 3):
    async with CONCURRENCY_LIMIT:
        return get_recommendations(user_id=user_id, category=category, limit=limit)


class PipelineRequest(BaseModel):
    docs: list[RawKnowledgeDoc]


@app.post("/api/v1/pipeline/ingest")
async def ingest_knowledge(payload: PipelineRequest):
    async with CONCURRENCY_LIMIT:
        return run_knowledge_pipeline(payload.docs)


class AgentStartRequest(BaseModel):
    user_id: str
    user_role: str
    goal: str = Field(..., min_length=3, max_length=500)
    idempotency_key: str = Field(..., min_length=4)
    order_id: str | None = None
    refund_cents: int | None = None


@app.post("/api/v1/agent/run")
async def start_agent(payload: AgentStartRequest):
    return run_bounded_agent_workflow(
        user_id=payload.user_id,
        user_role=payload.user_role,
        goal=payload.goal,
        idempotency_key=payload.idempotency_key,
        correlation_id=str(uuid4()),
        order_id=payload.order_id,
        refund_cents=payload.refund_cents,
    )


class AgentDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    approver_id: str


@app.post("/api/v1/agent/{workflow_id}/decide")
async def decide_agent(workflow_id: str, payload: AgentDecisionRequest):
    try:
        return resume_after_approval(workflow_id, payload.decision, payload.approver_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Workflow checkpoint not found")
