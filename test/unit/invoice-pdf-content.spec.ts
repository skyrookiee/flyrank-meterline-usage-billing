import { invoiceHtml } from '../../src/invoicing/invoice-html';
import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';
import { pagesOf } from '../helpers/pdf-text';
import type { InvoiceLine } from '../../src/invoicing/invoice-types';
import { invoiceBreakdown } from '../../src/invoicing/invoice-view';

   
                                     
  
                                                                                  
                                                                                     
                                                                                      
                                                           
   

function aiLine(): InvoiceLine {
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

function everyKind() {
  const base = invoiceFixture();
  const lines = [...base.lines, aiLine(), correction()];

  return {
    ...base,
    lines,
    breakdown: invoiceBreakdown(lines),
  };
}

describe('the invoice read back', () => {
  it('INV-03 carries every figure the document must carry', async () => {
    const invoice = everyKind();
    const pages = pagesOf(await invoicePdf(invoice));
    const text = pages[0]?.text ?? '';

    console.log('the document', text.length, 'characters');

    expect(text).toContain(invoice.number);
    expect(text).toContain(invoice.period.code);
    expect(text).toContain(invoice.totals.currency);

    expect(text).toContain(invoice.billed.name);
    expect(text).toContain(invoice.seller.name);

    expect(text).toContain(invoice.issuedAt.slice(0, 10));
    expect(text).toContain(invoice.dueAt.slice(0, 10));

    expect(text).toContain(String(invoice.dimensions.apiCall.used));
    expect(text).toContain(String(invoice.dimensions.apiCall.limit));

                           
    for (const line of invoice.lines) {
      expect(text).toContain(line.costUsd);
    }

    expect(text).toContain(invoice.totals.subtotalUsd);
    expect(text).toContain(invoice.totals.totalUsd);

    expect(text).toContain('AI TOKENS, BY CATEGORY');
    expect(text).toContain('0.667360');

    expect(text).toContain('API call 0.002000');
    expect(text).toContain('Page 1 of 1');
    expect(text).toContain('not a tax document');
  });

  it('INV-03 carries the same figures in the page', () => {
    const invoice = everyKind();
    const html = invoiceHtml(invoice);

    expect(html).toContain(invoice.number);
    expect(html).toContain(invoice.billed.name);
    expect(html).toContain(invoice.totals.totalUsd);
    expect(html).toContain('AI tokens, by category');
    expect(html).toContain('How to pay');
  });

  it('INV-03 marks a correction as a correction', async () => {
    const invoice = everyKind();
    const pages = pagesOf(await invoicePdf(invoice));

    expect(pages[0]?.text).toContain('Correction');
    expect(pages[0]?.text).toContain('-0.002000');
  });
});
