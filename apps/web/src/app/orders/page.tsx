'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/Providers';

interface OrderSummary {
  id: string;
  status: string;
  totalCents: number;
  createdAt: string;
  items: { id: string; variantId: string; quantity: number; fulfilledQty: number }[];
}

export default function OrdersPage() {
  const { token } = useApp();

  const { data, isLoading, error } = useQuery({
    queryKey: ['orders', token],
    enabled: Boolean(token),
    queryFn: () => apiFetch<{ data: OrderSummary[] }>('/orders', {}, token),
  });

  if (!token) {
    return <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-600">Sign in to view your orders.</div>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Order Tracking</h1>
      {isLoading && <p className="text-sm text-slate-500">Loading orders...</p>}
      {error && <p className="text-sm text-rose-600">{(error as Error).message}</p>}
      <div className="space-y-4">
        {(data?.data || []).map((order) => (
          <div key={order.id} className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">Order #{order.id.slice(0, 8)}</div>
                <div className="text-xs text-slate-500">{new Date(order.createdAt).toLocaleString()}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{order.status}</span>
                <span className="font-bold">${(order.totalCents / 100).toFixed(2)}</span>
              </div>
            </div>
          </div>
        ))}
        {!isLoading && (data?.data || []).length === 0 && (
          <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">No orders placed yet.</div>
        )}
      </div>
    </div>
  );
}
