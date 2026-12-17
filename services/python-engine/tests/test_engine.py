from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app
from app.pricing import LineItemInput, PromotionRule, calculate_order_pricing, process_bulk_csv_feed
from app.knowledge_pipeline import RawKnowledgeDoc, run_knowledge_pipeline

client = TestClient(app)


def test_pricing_and_commission_determinism():
    items = [
        LineItemInput(sku="AERO-BLK-01", seller_id="sel-1", unit_price_cents=19900, quantity=1, commission_rate=Decimal("0.12")),
    ]
    promo = PromotionRule(code="WELCOME10", discount_type="PERCENTAGE", value=10, min_order_cents=5000)
    res = calculate_order_pricing(items, promo)
    assert res.subtotal_cents == 19900
    assert res.discount_cents == 1990
    assert res.shipping_cents == 0
    assert res.total_cents == 17910
    assert res.total_commission_cents == 2388
    assert res.net_seller_payouts["sel-1"] == 17512


def test_bulk_csv_feed_handles_malformed_and_duplicate_rows():
    csv_data = (
        "sku,title,category,price_usd,stock\n"
        "AERO-BLK-01,AeroPro Headphones,electronics,199.00,10\n"
        "AERO-BLK-01,Duplicate SKU,electronics,199.00,5\n"
        "BAD-ROW,,electronics,-5,1\n"
    )
    result = process_bulk_csv_feed(csv_data)
    assert result.processed_count == 1
    assert result.skipped_count == 2
    assert len(result.errors) == 2


def test_knowledge_pipeline_dedup_and_empty_handling():
    docs = [
        RawKnowledgeDoc(doc_id="d1", source_ref="doc:ret", content="30 day return policy for unused items."),
        RawKnowledgeDoc(doc_id="d2", source_ref="doc:ret", content="30 day return policy for unused items."),
        RawKnowledgeDoc(doc_id="d3", source_ref="doc:empty", content="   "),
    ]
    out = run_knowledge_pipeline(docs)
    assert out.ingested_docs == 1
    assert out.deduplicated_docs == 1
    assert out.failed_docs == 1
    assert out.chunks_produced == 1


def test_recommendations_personalized_and_fallback():
    known = client.get("/api/v1/recommendations/usr-customer-1")
    assert known.status_code == 200
    assert known.json()["strategy"] == "HISTORY_CATEGORY_AFFINITY"

    unknown = client.get("/api/v1/recommendations/usr-brand-new")
    assert unknown.status_code == 200
    assert unknown.json()["strategy"] == "POPULARITY_FALLBACK"
    assert unknown.json()["recommendations"][0]["is_fallback"] is True


def test_agent_workflow_human_approval_and_role_escalation():
    # Customer cannot propose refund -> ESCALATED
    esc = client.post(
        "/api/v1/agent/run",
        json={
            "user_id": "usr-customer-1",
            "user_role": "CUSTOMER",
            "goal": "Issue a refund for my order",
            "idempotency_key": "wf-cust-1",
        },
    )
    assert esc.status_code == 200
    assert esc.json()["current_node"] == "ESCALATED"

    # Support agent proposes refund -> pauses at HUMAN_APPROVAL_GATE
    gate = client.post(
        "/api/v1/agent/run",
        json={
            "user_id": "usr-support-1",
            "user_role": "SUPPORT_AGENT",
            "goal": "Process refund for damaged item",
            "idempotency_key": "wf-sup-1",
            "order_id": "ord-123",
            "refund_cents": 2500,
        },
    )
    assert gate.status_code == 200
    wf_id = gate.json()["workflow_id"]
    assert gate.json()["current_node"] == "HUMAN_APPROVAL_GATE"

    # Admin approves -> COMPLETE
    done = client.post(
        f"/api/v1/agent/{wf_id}/decide",
        json={"decision": "APPROVED", "approver_id": "usr-admin-1"},
    )
    assert done.status_code == 200
    assert done.json()["current_node"] == "COMPLETE"
    assert done.json()["approved_by"] == "usr-admin-1"


def test_health_ready_and_metrics():
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200
    assert client.get("/metrics").status_code == 200
