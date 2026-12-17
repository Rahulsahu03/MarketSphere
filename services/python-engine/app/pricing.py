from __future__ import annotations

import csv
import io
import time
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal
from pydantic import BaseModel, Field


class LineItemInput(BaseModel):
    sku: str
    seller_id: str
    unit_price_cents: int = Field(..., gt=0)
    quantity: int = Field(..., gt=0, le=1000)
    commission_rate: Decimal = Field(default=Decimal("0.10"), ge=Decimal("0"), le=Decimal("0.5"))


class PromotionRule(BaseModel):
    code: str
    discount_type: Literal["PERCENTAGE", "FIXED_CENTS"]
    value: int = Field(..., gt=0)
    min_order_cents: int = Field(default=0, ge=0)


class PricingBreakdown(BaseModel):
    subtotal_cents: int
    discount_cents: int
    shipping_cents: int
    total_cents: int
    total_commission_cents: int
    net_seller_payouts: dict[str, int]


def calculate_order_pricing(
    items: list[LineItemInput],
    promo: PromotionRule | None = None,
) -> PricingBreakdown:
    """Deterministic pricing, promotion, and seller commission calculation."""
    subtotal = sum(i.unit_price_cents * i.quantity for i in items)
    discount = 0
    if promo and subtotal >= promo.min_order_cents:
        if promo.discount_type == "PERCENTAGE":
            discount = int((Decimal(subtotal) * Decimal(promo.value) / Decimal(100)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        else:
            discount = min(subtotal, promo.value)

    shipping = 0 if subtotal >= 10000 else 999
    total = max(100, subtotal - discount + shipping)

    total_commission = 0
    seller_payouts: dict[str, int] = {}
    for item in items:
        line_total = item.unit_price_cents * item.quantity
        commission = int((Decimal(line_total) * item.commission_rate).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        net = line_total - commission
        total_commission += commission
        seller_payouts[item.seller_id] = seller_payouts.get(item.seller_id, 0) + net

    return PricingBreakdown(
        subtotal_cents=subtotal,
        discount_cents=discount,
        shipping_cents=shipping,
        total_cents=total,
        total_commission_cents=total_commission,
        net_seller_payouts=seller_payouts,
    )


class NormalizedFeedRow(BaseModel):
    sku: str
    title: str
    category: str
    price_cents: int
    stock: int


class FeedProcessResult(BaseModel):
    processed_count: int
    skipped_count: int
    errors: list[dict[str, str]]
    items: list[NormalizedFeedRow]
    duration_ms: float


def process_bulk_csv_feed(csv_content: str) -> FeedProcessResult:
    """Deterministic CSV catalog & price feed normalizer with row-level error isolation."""
    start = time.perf_counter()
    if not csv_content.strip():
        return FeedProcessResult(
            processed_count=0,
            skipped_count=0,
            errors=[{"row": "0", "error": "Empty feed content"}],
            items=[],
            duration_ms=round((time.perf_counter() - start) * 1000, 3),
        )

    reader = csv.DictReader(io.StringIO(csv_content.strip()))
    seen_skus: set[str] = set()
    items: list[NormalizedFeedRow] = []
    errors: list[dict[str, str]] = []
    skipped = 0

    for idx, row in enumerate(reader, start=1):
        try:
            sku = (row.get("sku") or "").strip().upper()
            title = (row.get("title") or "").strip()
            category = (row.get("category") or "General").strip().title()
            price_raw = (row.get("price_usd") or "").strip()
            stock_raw = (row.get("stock") or "0").strip()

            if not sku or not title or not price_raw:
                raise ValueError("Missing required sku, title, or price_usd")
            if sku in seen_skus:
                raise ValueError(f"Duplicate SKU in feed: {sku}")

            price_cents = int((Decimal(price_raw) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            if price_cents <= 0:
                raise ValueError("Price must be positive")
            stock = int(stock_raw)
            if stock < 0:
                raise ValueError("Stock cannot be negative")

            seen_skus.add(sku)
            items.append(NormalizedFeedRow(sku=sku, title=title, category=category, price_cents=price_cents, stock=stock))
        except Exception as exc:
            skipped += 1
            errors.append({"row": str(idx), "error": str(exc)})

    return FeedProcessResult(
        processed_count=len(items),
        skipped_count=skipped,
        errors=errors,
        items=items,
        duration_ms=round((time.perf_counter() - start) * 1000, 3),
    )
