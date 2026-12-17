'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp, UserSession } from '@/components/Providers';

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useApp();
  const [email, setEmail] = useState('customer@marketsphere.local');
  const [password, setPassword] = useState('CustomerPass123!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ user: UserSession; accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(data.user, data.accessToken);
      if (data.user.role === 'ADMIN') router.push('/admin');
      else if (data.user.role === 'SELLER') router.push('/seller');
      else router.push('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string, demoPass: string) {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError(null);
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="flex items-center gap-2 text-indigo-700">
        <LogIn className="h-5 w-5" />
        <h1 className="text-2xl font-bold text-slate-900">Sign In</h1>
      </div>
      <p className="mt-1 text-sm text-slate-600">Access your MarketSphere customer, seller, or admin account.</p>

      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <button type="button" onClick={() => fillDemo('customer@marketsphere.local', 'CustomerPass123!')} className="rounded bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-200">
          Demo Customer
        </button>
        <button type="button" onClick={() => fillDemo('seller1@marketsphere.local', 'SellerPass123!')} className="rounded bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-200">
          Demo Seller
        </button>
        <button type="button" onClick={() => fillDemo('admin@marketsphere.local', 'AdminPass123!')} className="rounded bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-200">
          Demo Admin
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-slate-700">Email</label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">Password</label>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {error && <p className="rounded bg-rose-50 p-2 text-xs text-rose-700">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-400"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        New to MarketSphere?{' '}
        <Link href="/register" className="font-semibold text-indigo-600 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
