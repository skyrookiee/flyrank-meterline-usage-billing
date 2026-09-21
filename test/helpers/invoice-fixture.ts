import type { InvoiceLine, InvoiceView } from '../../src/invoicing/invoice-types';

   
                            
  
                                                                                          
                                                                                        
                                                                      
   

export const FIXTURE_NUMBER = 'INV-2026-11-METERLI-001';

export const FIXTURE_PERIOD = {
  start: '2026-11-01T00:00:00.000Z',
  end: '2026-12-01T00:00:00.000Z',
  code: '2026-11',
};

function apiCall(index: number): InvoiceLine {
  return {
    eventId: `0f9a1b2c-3d4e-4f50-8a1b-2c3d4e5f${String(index).padStart(4, '0')}`,
    kind: 'event',
    occurredAt: `2026-11-${String((index % 28) + 1).padStart(2, '0')}T09:14:22.000Z`,
    dimension: 'api_call',
    usageType: 'api_call',
    quantity: 1,
    unitPriceNano: 2_000_000,
    costNano: 2_000_000,
    costUsd: '0.002000',
    overageNano: 0,
    pricingVersion: 'v1',
    description: 'API call',
  };
}

function aiRequest(): InvoiceLine {
  return {
    eventId: '1a2b3c4d-5e6f-4071-9b2c-3d4e5f607182',
    kind: 'event',
    occurredAt: '2026-11-01T10:02:03.000Z',
    dimension: 'ai_token',
    usageType: 'ai_token',
    quantity: 1552,
    unitPriceNano: 430_000,
    costNano: 667_360_000,
    costUsd: '0.667360',
    overageNano: 0,
    pricingVersion: 'v1',
    description: 'AI request · fresh 900 · cached 412 · output 240',
    breakdown: {
      freshInputTokens: 900,
      cachedInputTokens: 412,
      outputTokens: 240,
      reasoningTokens: null,
      freshInputNano: 396_000_000,
      cachedInputNano: 61_800_000,
      outputNano: 209_560_000,
      overageNano: 0,
    },
  };
}

function correction(): InvoiceLine {
  return {
    eventId: '2b3c4d5e-6f70-4182-8c3d-4e5f60718293',
    kind: 'adjustment',
    occurredAt: '2026-11-18T08:00:00.000Z',
    dimension: 'api_call',
    usageType: 'api_call',
    quantity: -1,
    unitPriceNano: 2_000_000,
    costNano: -2_000_000,
    costUsd: '-0.002000',
    overageNano: 0,
    pricingVersion: 'v1',
    description: 'Correction · the request was billed twice',
  };
}

export interface InvoiceFixtureChanges {
  readonly lines?: number;
  readonly ai?: boolean;
  readonly correction?: boolean;
                                                        
  readonly creditedNano?: number;
}

export function invoiceFixture(changes: InvoiceFixtureChanges = {}): InvoiceView {
  const count = changes.lines ?? 2;
  const lines: InvoiceLine[] = [];

  for (let index = 0; index < count; index += 1) {
    lines.push(apiCall(index));
  }
  if (changes.ai === true) {
    lines.push(aiRequest());
  }
  if (changes.correction === true) {
    lines.push(correction());
  }

  const subtotal = lines.reduce((total, line) => total + line.costNano, 0);
  const credited = changes.creditedNano ?? 0;

  return {
    number: FIXTURE_NUMBER,
    status: 'open',
    period: FIXTURE_PERIOD,
    issuedAt: '2026-12-01T09:00:00.000Z',
    dueAt: '2026-12-31T09:00:00.000Z',
    billed: {
      name: 'Northwind Robotics Ltd',
      address: ['41 Fenchurch Avenue', 'London', 'EC3M 5BN', 'United Kingdom'],
      email: 'ap@northwind.example',
      taxId: 'GB123456789',
    },
    seller: {
      name: 'Meterline',
      address: ['18 Finsbury Circus', 'London', 'EC2M 7EB', 'United Kingdom'],
      email: 'billing@meterline.example',
      taxId: 'GB987654321',
    },
    plan: { code: 'pro', name: 'Pro', pricingVersion: 'v1' },
    dimensions: {
      apiCall: {
        used: lines.filter((line) => line.dimension === 'api_call').length,
        limit: 250_000,
        percentUsed: 51.4,
        costNano: 2_000_000 * count,
        costUsd: '256.800000',
      },
      aiToken: {
        used: changes.ai === true ? 1552 : 0,
        limit: 10_000_000,
        percentUsed: 0,
        costNano: changes.ai === true ? 667_360_000 : 0,
        costUsd: changes.ai === true ? '0.667360' : '0.000000',
      },
    },
    lines,
    breakdown: null,
    totals: {
      subtotalNano: subtotal,
      subtotalUsd: '256.800000',
      overageNano: 0,
      overageUsd: '0.000000',
      taxNano: 0,
      taxUsd: '0.000000',
      totalNano: subtotal,
      totalUsd: '261.674040',
      currency: 'USD',
    },
    credit: {
      creditedNano: credited,
      creditedUsd: '0.001000',
      dueNano: Math.max(0, subtotal - credited),
      dueUsd: '261.673040',
    },
    pricing: {
      version: 'v1',
      apiCallNano: 2_000_000,
      freshInputTokenNano: 440_000,
      cachedInputTokenNano: 150_000,
      outputTokenNano: 873_333,
      overageNano: 1_500_000,
    },
    verification: {
      lineCount: lines.length,
      lineSumNano: subtotal,
      lineSumUsd: '256.800000',
      totalNano: subtotal,
    },
    note: 'Test-mode document. No real money has moved. This is a usage statement, not a tax document.',
  };
}

export function invoiceWith(changes: InvoiceFixtureChanges): InvoiceView {
  return invoiceFixture(changes);
}
