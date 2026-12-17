export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export interface VariantDTO {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  availableStock: number;
}

export interface ProductDTO {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  sellerName: string;
  variants: VariantDTO[];
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Request failed with status ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}
