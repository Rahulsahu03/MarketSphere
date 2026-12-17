from __future__ import annotations

import hashlib
import math
from datetime import datetime, timezone
from typing import Literal
from pydantic import BaseModel, Field


class RawKnowledgeDoc(BaseModel):
    doc_id: str = Field(..., min_length=1)
    tenant_id: str = "global"
    access_scope: Literal["PUBLIC", "CUSTOMER", "SELLER", "ADMIN"] = "PUBLIC"
    allowed_roles: list[str] = Field(default_factory=lambda: ["CUSTOMER", "SELLER", "ADMIN"])
    source_ref: str
    content: str
    version: str = "v1.0"


class KnowledgeChunk(BaseModel):
    chunk_id: str
    doc_id: str
    tenant_id: str
    access_scope: str
    allowed_roles: list[str]
    source_ref: str
    chunk_index: int
    text: str
    content_hash: str
    embedding_version: str = "det-v1"
    embedding: list[float]


class PipelineRunResult(BaseModel):
    ingested_docs: int
    deduplicated_docs: int
    failed_docs: int
    chunks_produced: int
    errors: list[dict[str, str]]
    chunks: list[KnowledgeChunk]
    checkpoint_timestamp: str


def deterministic_embedding(text: str, dims: int = 16) -> list[float]:
    """Deterministic unit-norm feature vector for reproducible offline testing & CI."""
    digest = hashlib.sha256(text.lower().encode("utf-8")).digest()
    raw = [((digest[i % len(digest)] / 255.0) * 2.0 - 1.0) for i in range(dims)]
    norm = math.sqrt(sum(x * x for x in raw)) or 1.0
    return [round(x / norm, 6) for x in raw]


def cosine_similarity(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def run_knowledge_pipeline(
    docs: list[RawKnowledgeDoc],
    seen_hashes: set[str] | None = None,
    chunk_size: int = 240,
) -> PipelineRunResult:
    """Typed ingestion, normalization, deduplication, chunking, and embedding generation."""
    seen = seen_hashes if seen_hashes is not None else set()
    chunks: list[KnowledgeChunk] = []
    errors: list[dict[str, str]] = []
    ingested = 0
    deduped = 0
    failed = 0

    for doc in docs:
        try:
            normalized = " ".join(doc.content.split())
            if not normalized:
                raise ValueError("Empty document content after normalization")

            content_hash = hashlib.sha256(f"{doc.tenant_id}:{doc.source_ref}:{normalized}".encode("utf-8")).hexdigest()
            if content_hash in seen:
                deduped += 1
                continue
            seen.add(content_hash)

            # Chunk text cleanly
            for idx in range(0, len(normalized), chunk_size):
                piece = normalized[idx : idx + chunk_size]
                chunk_idx = idx // chunk_size
                chunks.append(
                    KnowledgeChunk(
                        chunk_id=f"{doc.doc_id}-c{chunk_idx}",
                        doc_id=doc.doc_id,
                        tenant_id=doc.tenant_id,
                        access_scope=doc.access_scope,
                        allowed_roles=doc.allowed_roles,
                        source_ref=doc.source_ref,
                        chunk_index=chunk_idx,
                        text=piece,
                        content_hash=content_hash,
                        embedding=deterministic_embedding(piece),
                    )
                )
            ingested += 1
        except Exception as exc:
            failed += 1
            errors.append({"doc_id": doc.doc_id, "error": str(exc)})

    return PipelineRunResult(
        ingested_docs=ingested,
        deduplicated_docs=deduped,
        failed_docs=failed,
        chunks_produced=len(chunks),
        errors=errors,
        chunks=chunks,
        checkpoint_timestamp=datetime.now(timezone.utc).isoformat(),
    )
