'use client';

import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/Providers';

export default function CheckoutPage() {
  const { cart, removeFromCart, clearCart, token } = useApp();
  const [discountCode, setDiscountCode] = useState('');
  const [line1, setLine1] = useState('123 Market St');
  const [city, setCity] = useState('Austin');
  const [country, setCountry] = useState('US');
  const [postalCode, setPostalCode] = useState('78701');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderResult, setOrderResult] = useState<{ id: string; totalCents: number; status: string } | null>(null);

  const subtotalCents = cart.reduce((s, i) => s + i.priceCents * i.quantity, 0);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setError('Please sign in first to complete checkout.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiFetch<{ order: { id: string; totalCents: number; status: string } }>(
        '/checkout',
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey: `web-${Date.now()}`,
            discountCode: discountCode || undefined,
            shippingAddress: { line1, city, country, postalCode },
            items: cart.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          }),
        },
        token
      );
      setOrderResult(data.order);
      clearCart();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">Cart & Atomic Checkout</h1>

      {orderResult && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <h2 className="font-semibold">Order Confirmed!</h2>
          <p className="mt-1 text-sm">
            Order ID: <code>{orderResult.id}</code> · Status: <strong>{orderResult.status}</strong> · Total: $
            {(orderResult.totalCents / 100).toFixed(2)}
          </p>
        </div>
      )}

      {cart.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">Your cart is empty.</div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border bg-white p-5">
            <h2 className="font-semibold">Items ({cart.length})</h2>
            {cart.map((item) => (
              <div key={item.variantId} className="flex items-center justify-between border-b pb-2 text-sm">
                <div>
                  <div className="font-medium">{item.productTitle}</div>
                  <div className="text-xs text-slate-500">
                    {item.variantName} × {item.quantity}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span>${((item.priceCents * item.quantity) / 100).toFixed(2)}</span>
                  <button
                    onClick={() => removeFromCart(item.variantId)}
                    aria-label={`Remove ${item.productTitle}`}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
            <div className="flex justify-between pt-2 font-semibold">
              <span>Subtotal</span>
              <span>${(subtotalCents / 100).toFixed(2)}</span>
            </div>
          </div>

          <form onSubmit={handleCheckout} className="space-y-3 rounded-xl border bg-white p-5">
            <h2 className="font-semibold">Shipping & Payment</h2>
            <input value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="Street address" required className="w-full rounded border px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" required className="rounded border px-3 py-2 text-sm" />
              <input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="Postal code" required className="rounded border px-3 py-2 text-sm" />
            </div>
            <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country" required className="w-full rounded border px-3 py-2 text-sm" />
            <input value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} placeholder="Promo code (e.g. WELCOME10)" className="w-full rounded border px-3 py-2 text-sm" />
            {error && <p className="text-xs text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:bg-slate-400"
            >
              {submitting ? 'Reserving Stock & Paying...' : 'Place Order'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
