'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bot, ShoppingCart, Store, ShieldCheck, Package, LogIn, LogOut } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { AiAssistantDrawer } from './AiAssistantDrawer';
import { useApp, UserSession } from './Providers';

export function Navbar() {
  const { user, setSession, cart } = useApp();
  const [aiOpen, setAiOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [email, setEmail] = useState('customer@marketsphere.local');
  const [password, setPassword] = useState('CustomerPass123!');
  const [loginError, setLoginError] = useState<string | null>(null);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    try {
      const data = await apiFetch<{ user: UserSession; accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(data.user, data.accessToken);
      setLoginOpen(false);
    } catch (err) {
      setLoginError((err as Error).message);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-xl font-bold tracking-tight text-indigo-700">
            MarketSphere
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex">
            <Link href="/" className="hover:text-indigo-600">Storefront</Link>
            <Link href="/orders" className="flex items-center gap-1 hover:text-indigo-600">
              <Package className="h-4 w-4" /> Orders
            </Link>
            <Link href="/seller" className="flex items-center gap-1 hover:text-indigo-600">
              <Store className="h-4 w-4" /> Seller Portal
            </Link>
            <Link href="/admin" className="flex items-center gap-1 hover:text-indigo-600">
              <ShieldCheck className="h-4 w-4" /> Admin
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setAiOpen(true)}
              className="flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
            >
              <Bot className="h-4 w-4" /> AI Assistant
            </button>

            <Link
              href="/checkout"
              className="relative flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>Cart ({cartCount})</span>
            </Link>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 sm:inline">
                  {user.name} ({user.role})
                </span>
                <button
                  onClick={() => setSession(null, null)}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setLoginOpen(true)}
                className="flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <LogIn className="h-4 w-4" /> Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {loginOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">Sign in to MarketSphere</h2>
            <p className="mt-1 text-xs text-slate-500">Demo: customer@marketsphere.local / CustomerPass123!</p>
            <form onSubmit={handleLogin} className="mt-4 space-y-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                required
                className="w-full rounded-md border px-3 py-2 text-sm"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                required
                className="w-full rounded-md border px-3 py-2 text-sm"
              />
              {loginError && <p className="text-xs text-rose-600">{loginError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setLoginOpen(false)} className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
                  Sign In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AiAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </>
  );
}
