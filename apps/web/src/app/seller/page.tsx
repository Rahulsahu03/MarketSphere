'use client';

import React, { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/Providers';

export default function SellerPortalPage() {
  const { user, token } = useApp();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [sku, setSku] = useState('');
  const [priceCents, setPriceCents] = useState('4900');
  const [initialStock, setInitialStock] = useState('10');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!token || (user?.role !== 'SELLER' && user?.role !== 'ADMIN')) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-600">
        Sign in with a Seller account (e.g. <code>seller1@marketsphere.local</code>) to manage catalog and inventory.
      </div>
    );
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await apiFetch(
        '/catalog/products',
        {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            category,
            variants: [
              {
                sku,
                name: 'Standard',
                priceCents: Number(priceCents),
                initialStock: Number(initialStock),
              },
            ],
          }),
        },
        token
      );
      setStatusMsg('Product and initial inventory created successfully.');
      setTitle('');
      setDescription('');
      setSku('');
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Seller Catalog & Inventory Portal</h1>
      <form onSubmit={handleCreateProduct} className="space-y-4 rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="font-semibold">Publish New Product</h2>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Product title" required className="w-full rounded border px-3 py-2 text-sm" />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (min 10 chars)" required className="w-full rounded border px-3 py-2 text-sm" />
        <div className="grid grid-cols-2 gap-3">
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" required className="rounded border px-3 py-2 text-sm" />
          <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU (e.g. PROD-001)" required className="rounded border px-3 py-2 text-sm" />
          <input type="number" value={priceCents} onChange={(e) => setPriceCents(e.target.value)} placeholder="Price (cents)" required className="rounded border px-3 py-2 text-sm" />
          <input type="number" value={initialStock} onChange={(e) => setInitialStock(e.target.value)} placeholder="Initial stock" required className="rounded border px-3 py-2 text-sm" />
        </div>
        {statusMsg && <p className="text-sm text-indigo-700">{statusMsg}</p>}
        <button type="submit" className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          Create Product
        </button>
      </form>
    </div>
  );
}
