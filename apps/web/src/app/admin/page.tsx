'use client';

import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/Providers';

interface SellerRow {
  id: string;
  businessName: string;
  status: string;
  commissionRate: number;
}

export default function AdminDashboardPage() {
  const { user, token } = useApp();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-sellers', token],
    enabled: Boolean(token && user?.role === 'ADMIN'),
    queryFn: () => apiFetch<{ data: SellerRow[] }>('/sellers', {}, token),
  });

  if (!token || user?.role !== 'ADMIN') {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-600">
        Sign in with an Admin account (e.g. <code>admin@marketsphere.local</code>) to access platform governance.
      </div>
    );
  }

  async function updateSellerStatus(id: string, status: string) {
    await apiFetch(`/sellers/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, token);
    await qc.invalidateQueries({ queryKey: ['admin-sellers'] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Marketplace Admin Dashboard</h1>
      {isLoading && <p className="text-sm text-slate-500">Loading sellers...</p>}
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Business</th>
              <th className="px-4 py-3">Commission</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(data?.data || []).map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.businessName}</td>
                <td className="px-4 py-3">{(s.commissionRate * 100).toFixed(1)}%</td>
                <td className="px-4 py-3">{s.status}</td>
                <td className="space-x-2 px-4 py-3">
                  <button onClick={() => updateSellerStatus(s.id, 'APPROVED')} className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white">
                    Approve
                  </button>
                  <button onClick={() => updateSellerStatus(s.id, 'SUSPENDED')} className="rounded bg-rose-600 px-2.5 py-1 text-xs text-white">
                    Suspend
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
