'use client';

import React, { createContext, useContext, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: 'CUSTOMER' | 'SELLER' | 'WAREHOUSE_OPERATOR' | 'SUPPORT_AGENT' | 'ADMIN';
}

export interface LocalCartItem {
  variantId: string;
  productTitle: string;
  variantName: string;
  priceCents: number;
  quantity: number;
}

interface AppContextValue {
  user: UserSession | null;
  token: string | null;
  setSession: (user: UserSession | null, token: string | null) => void;
  cart: LocalCartItem[];
  addToCart: (item: LocalCartItem) => void;
  removeFromCart: (variantId: string) => void;
  clearCart: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [user, setUser] = useState<UserSession | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cart, setCart] = useState<LocalCartItem[]>([]);

  const setSession = (u: UserSession | null, t: string | null) => {
    setUser(u);
    setToken(t);
  };

  const addToCart = (item: LocalCartItem) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.variantId === item.variantId);
      if (existing) {
        return prev.map((i) =>
          i.variantId === item.variantId ? { ...i, quantity: i.quantity + item.quantity } : i
        );
      }
      return [...prev, item];
    });
  };

  const removeFromCart = (variantId: string) => {
    setCart((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  const clearCart = () => setCart([]);

  return (
    <QueryClientProvider client={queryClient}>
      <AppContext.Provider value={{ user, token, setSession, cart, addToCart, removeFromCart, clearCart }}>
        {children}
      </AppContext.Provider>
    </QueryClientProvider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside Providers');
  return ctx;
}
