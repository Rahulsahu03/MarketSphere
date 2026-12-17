import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Providers } from '../src/components/Providers';
import StorefrontPage from '../src/app/page';
import { AiAssistantDrawer } from '../src/components/AiAssistantDrawer';

describe('MarketSphere Storefront & AI Assistant UI (Assessment 01)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders products from API and supports Add to Cart', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            id: 'prod-1',
            title: 'AeroPro Headphones',
            slug: 'aeropro',
            description: 'Noise cancelling',
            category: 'Electronics',
            sellerName: 'Apex Electronics',
            variants: [{ id: 'v1', sku: 'AERO-1', name: 'Black', priceCents: 19900, availableStock: 5 }],
          },
        ],
      }),
    }) as unknown as typeof fetch;

    render(
      <Providers>
        <StorefrontPage />
      </Providers>
    );

    await waitFor(() => {
      expect(screen.getByText('AeroPro Headphones')).toBeInTheDocument();
    });
    expect(screen.getByText('Add to Cart')).toBeInTheDocument();
  });

  it('renders AI Assistant drawer with accessible controls', () => {
    render(
      <Providers>
        <AiAssistantDrawer open={true} onClose={() => undefined} />
      </Providers>
    );

    expect(screen.getByText('MarketSphere AI Assistant')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ask MarketSphere AI...')).toBeInTheDocument();
  });
});
