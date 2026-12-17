'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, ShoppingBag } from 'lucide-react';
import { apiFetch, ProductDTO } from '@/lib/api';
import { useApp } from '@/components/Providers';

export default function StorefrontPage() {
  const { addToCart } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [selectedVariant, setSelectedVariant] = useState<Record<string, string>>({});

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['products', query, category],
    queryFn: () => {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (category) params.set('category', category);
      return apiFetch<{ data: ProductDTO[] }>(`/catalog/products?${params.toString()}`);
    },
  });

  const products = data?.data || [];

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-r from-indigo-700 to-slate-900 p-8 text-white shadow-lg">
        <h1 className="text-3xl font-bold tracking-tight">Discover Multi-Vendor Products</h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-100">
          Real-time inventory reservations, verified sellers, and grounded AI shopping guidance.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search headphones, keyboards, kettles..."
              className="w-full rounded-lg border-0 bg-white py-2 pl-9 pr-4 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-300"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg bg-white px-4 py-2 text-sm text-slate-900"
          >
            <option value="">All Categories</option>
            <option value="Electronics">Electronics</option>
            <option value="Home & Kitchen">Home & Kitchen</option>
          </select>
        </div>
      </section>

      {isLoading && <div className="py-12 text-center text-sm text-slate-500">Loading marketplace catalog...</div>}
      {isError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          Could not load catalog: {(error as Error).message}
        </div>
      )}

      {!isLoading && !isError && products.length === 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No matching products found.
        </div>
      )}

      <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => {
          const activeVarId = selectedVariant[product.id] || product.variants[0]?.id;
          const activeVar = product.variants.find((v) => v.id === activeVarId) || product.variants[0];

          return (
            <article key={product.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">{product.category}</span>
                  <span>{product.sellerName}</span>
                </div>
                <h2 className="mt-3 text-lg font-semibold text-slate-900">{product.title}</h2>
                <p className="mt-1 text-sm text-slate-600">{product.description}</p>
              </div>

              {activeVar && (
                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between">
                    <select
                      value={activeVar.id}
                      onChange={(e) => setSelectedVariant((p) => ({ ...p, [product.id]: e.target.value }))}
                      aria-label={`Select variant for ${product.title}`}
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                      {product.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.availableStock} in stock)
                        </option>
                      ))}
                    </select>
                    <span className="text-lg font-bold text-slate-900">
                      ${(activeVar.priceCents / 100).toFixed(2)}
                    </span>
                  </div>

                  <button
                    disabled={activeVar.availableStock <= 0}
                    onClick={() =>
                      addToCart({
                        variantId: activeVar.id,
                        productTitle: product.title,
                        variantName: activeVar.name,
                        priceCents: activeVar.priceCents,
                        quantity: 1,
                      })
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    {activeVar.availableStock > 0 ? 'Add to Cart' : 'Out of Stock'}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
