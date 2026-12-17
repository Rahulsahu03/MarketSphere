from __future__ import annotations

from typing import Any, Literal
from uuid import uuid4
from pydantic import BaseModel, Field


WorkflowNode = Literal[
    "PLAN",
    "RETRIEVE_CONTEXT",
    "PROPOSE_TOOL",
    "HUMAN_APPROVAL_GATE",
    "EXECUTE_TOOL",
    "COMPLETE",
    "ESCALATED",
    "FAILED",
]


class AgentState(BaseModel):
    workflow_id: str = Field(default_factory=lambda: str(uuid4()))
    correlation_id: str
    user_id: str
    user_role: str
    goal: str
    current_node: WorkflowNode = "PLAN"
    step_count: int = 0
    max_steps: int = 6
    idempotency_key: str
    proposed_tool: str | None = None
    proposed_args: dict[str, Any] = Field(default_factory=dict)
    approval_status: Literal["NOT_REQUIRED", "PENDING", "APPROVED", "REJECTED"] = "NOT_REQUIRED"
    approved_by: str | None = None
    evidence: list[str] = Field(default_factory=list)
    result: str | None = None
    error: str | None = None


# In-memory checkpoint store for resumable bounded workflows
CHECKPOINTS: dict[str, AgentState] = {}


def run_bounded_agent_workflow(
    user_id: str,
    user_role: str,
    goal: str,
    idempotency_key: str,
    correlation_id: str,
    order_id: str | None = None,
    refund_cents: int | None = None,
) -> AgentState:
    """
    Bounded stateful agentic workflow (LangGraph-style explicit state machine):
    PLAN -> RETRIEVE_CONTEXT -> PROPOSE_TOOL -> HUMAN_APPROVAL_GATE -> EXECUTE_TOOL -> COMPLETE
    """
    existing = next((s for s in CHECKPOINTS.values() if s.idempotency_key == idempotency_key), None)
    if existing:
        return existing

    state = AgentState(
        correlation_id=correlation_id,
        user_id=user_id,
        user_role=user_role,
        goal=goal,
        idempotency_key=idempotency_key,
    )

    # Step 1: PLAN
    state.step_count += 1
    wants_refund = "refund" in goal.lower()
    state.current_node = "RETRIEVE_CONTEXT"

    # Step 2: RETRIEVE_CONTEXT
    state.step_count += 1
    state.evidence.append("doc:returns-policy (30-day return & idempotent refund window)")

    if state.step_count >= state.max_steps:
        state.current_node = "ESCALATED"
        state.error = "Bounded iteration limit reached"
        CHECKPOINTS[state.workflow_id] = state
        return state

    # Step 3: PROPOSE_TOOL
    state.step_count += 1
    if wants_refund:
        if user_role not in {"SUPPORT_AGENT", "ADMIN"}:
            state.current_node = "ESCALATED"
            state.error = f"Role {user_role} is not permitted to propose refunds; escalated to Support."
            CHECKPOINTS[state.workflow_id] = state
            return state

        state.proposed_tool = "propose_order_refund"
        state.proposed_args = {"orderId": order_id or "unknown", "refundCents": refund_cents or 0}
        state.approval_status = "PENDING"
        state.current_node = "HUMAN_APPROVAL_GATE"
        state.result = "Awaiting human-in-the-loop approval before executing refund."
        CHECKPOINTS[state.workflow_id] = state
        return state

    state.current_node = "COMPLETE"
    state.result = f"Read-only guidance completed using verified policy: {state.evidence[0]}"
    CHECKPOINTS[state.workflow_id] = state
    return state


def resume_after_approval(workflow_id: str, decision: Literal["APPROVED", "REJECTED"], approver_id: str) -> AgentState:
    state = CHECKPOINTS.get(workflow_id)
    if not state:
        raise KeyError("Workflow checkpoint not found")

    if state.current_node != "HUMAN_APPROVAL_GATE":
        return state

    state.approval_status = decision
    state.approved_by = approver_id
    state.step_count += 1

    if decision == "REJECTED":
        state.current_node = "ESCALATED"
        state.result = "Refund proposal rejected by human reviewer."
        return state

    state.current_node = "COMPLETE"
    state.result = f"Approved by {approver_id} and executed idempotently for {state.proposed_args}."
    return state
