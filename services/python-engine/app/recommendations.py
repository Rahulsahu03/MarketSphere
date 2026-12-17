from __future__ import annotations

from pydantic import BaseModel, Field


SYNTHETIC_CATALOG = [
    {"product_id": "prod-anc-1", "title": "AeroPro Wireless ANC Headphones", "category": "Electronics", "popularity": 98, "price_cents": 19900},
    {"product_id": "prod-kbd-2", "title": "KeyCraft Mechanical Keyboard 75%", "category": "Electronics", "popularity": 91, "price_cents": 12900},
    {"product_id": "prod-ktl-3", "title": "Fjord Ceramic Pour-Over Kettle", "category": "Home & Kitchen", "popularity": 85, "price_cents": 7900},
]

# Synthetic co-purchase / browsing affinity
SYNTHETIC_AFFINITY: dict[str, list[str]] = {
    "usr-customer-1": ["prod-anc-1", "prod-kbd-2"],
    "usr-customer-2": ["prod-ktl-3"],
}


class RecommendationItem(BaseModel):
    product_id: str
    title: str
    category: str
    score: float = Field(..., ge=0.0, le=1.0)
    reason: str
    is_fallback: bool = False


class RecommendationResponse(BaseModel):
    user_id: str
    strategy: str
    confidence: float
    recommendations: list[RecommendationItem]


def get_recommendations(user_id: str, category: str | None = None, limit: int = 3) -> RecommendationResponse:
    """Personalized recommendations with explainable fallback when no user history exists."""
    history = SYNTHETIC_AFFINITY.get(user_id, [])
    catalog = SYNTHETIC_CATALOG
    if category:
        catalog = [p for p in catalog if p["category"].lower() == category.lower()]

    if not history:
        ranked = sorted(catalog, key=lambda x: x["popularity"], reverse=True)[:limit]
        return RecommendationResponse(
            user_id=user_id,
            strategy="POPULARITY_FALLBACK",
            confidence=0.62,
            recommendations=[
                RecommendationItem(
                    product_id=p["product_id"],
                    title=p["title"],
                    category=p["category"],
                    score=round(p["popularity"] / 100.0, 2),
                    reason="No browsing/purchase history found; recommended based on marketplace popularity.",
                    is_fallback=True,
                )
                for p in ranked
            ],
        )

    # Category affinity boost based on user's past interactions
    preferred_categories = {p["category"] for p in SYNTHETIC_CATALOG if p["product_id"] in history}
    scored = []
    for p in catalog:
        boost = 0.25 if p["category"] in preferred_categories else 0.0
        base = (p["popularity"] / 100.0) * 0.75
        score = min(1.0, round(base + boost, 2))
        reason = (
            f"Matches your interest in {p['category']}"
            if boost > 0
            else "High-rated marketplace discovery item"
        )
        scored.append(
            RecommendationItem(
                product_id=p["product_id"],
                title=p["title"],
                category=p["category"],
                score=score,
                reason=reason,
                is_fallback=False,
            )
        )

    scored.sort(key=lambda x: x.score, reverse=True)
    return RecommendationResponse(
        user_id=user_id,
        strategy="HISTORY_CATEGORY_AFFINITY",
        confidence=0.86,
        recommendations=scored[:limit],
    )
