'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bot, ShoppingCart, Store, ShieldCheck, Package, LogIn, LogOut, UserPlus } from 'lucide-react';
import { AiAssistantDrawer } from './AiAssistantDrawer';
import { useApp } from './Providers';

export function Navbar() {
  const { user, setSession, cart } = useApp();
  const [aiOpen, setAiOpen] = useState(false);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const role = user?.role;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-xl font-bold tracking-tight text-indigo-700">
            MarketSphere
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex">
            <Link href="/" className="hover:text-indigo-600">Storefront</Link>

            {user && (
              <Link href="/orders" className="flex items-center gap-1 hover:text-indigo-600">
                <Package className="h-4 w-4" /> {role === 'CUSTOMER' ? 'My Orders' : 'Orders'}
              </Link>
            )}

            {(role === 'SELLER' || role === 'ADMIN') && (
              <Link href="/seller" className="flex items-center gap-1 hover:text-indigo-600">
                <Store className="h-4 w-4" /> Seller Portal
              </Link>
            )}

            {(role === 'ADMIN' || role === 'SUPPORT_AGENT' || role === 'WAREHOUSE_OPERATOR') && (
              <Link href="/admin" className="flex items-center gap-1 hover:text-indigo-600">
                <ShieldCheck className="h-4 w-4" /> Admin
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setAiOpen(true)}
              className="flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
            >
              <Bot className="h-4 w-4" /> AI Assistant
            </button>

            {(!role || role === 'CUSTOMER') && (
              <Link
                href="/checkout"
                className="relative flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
              >
                <ShoppingCart className="h-4 w-4" />
                <span>Cart ({cartCount})</span>
              </Link>
            )}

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
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogIn className="h-4 w-4" /> Sign In
                </Link>
                <Link
                  href="/register"
                  className="flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  <UserPlus className="h-4 w-4" /> Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <AiAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </>
  );
}
