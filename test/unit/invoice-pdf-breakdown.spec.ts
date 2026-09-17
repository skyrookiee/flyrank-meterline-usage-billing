import { invoiceBreakdown } from '../../src/invoicing/invoice-view';
import { invoiceHtml } from '../../src/invoicing/invoice-html';
import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';
import { pagesOf } from '../helpers/pdf-text';
import type { InvoiceLine } from '../../src/invoicing/invoice-types';

   
                                             
  
                                                                                         
                                                                                         
                                                                                
   

function aiLine(fresh: number, cached: number, output: number): InvoiceLine {
  return {
    eventId: '1a2b3c4d-5e6f-4071-9b2c-3d4e5f607182',
    kind: 'event',
    occurredAt: '2026-11-01T10:02:03.000Z',
    dimension: 'ai_token',
    usageType: 'ai_token',
    quantity: fresh + cached + output,
    unitPriceNano: 430_000,
    costNano: 667_360_000,
    costUsd: '0.667360',
    overageNano: 0,
    pricingVersion: 'v1',
    description: 'AI request',
    breakdown: {
      freshInputTokens: fresh,
      cachedInputTokens: cached,
      outputTokens: output,
      reasoningTokens: null,
      freshInputNano: 396_000_000,
      cachedInputNano: 61_800_000,
      outputNano: 209_560_000,
      overageNano: 0,
    },
  };
}

describe('the breakdown of the AI tokens', () => {
  it('INV-03 adds up the categories of the lines', () => {
    const figures = invoiceBreakdown([aiLine(900, 412, 240)]);

    console.log('the breakdown', figures);

    expect(figures?.freshInputTokens).toBe(900);
    expect(figures?.cachedInputTokens).toBe(412);
    expect(figures?.outputTokens).toBe(240);
    expect(figures?.totalNano).toBe(396_000_000 + 61_800_000 + 209_560_000);
    expect(figures?.totalUsd).toBe('0.667360');
  });

  it('INV-03 adds up the categories of every line', () => {
    const figures = invoiceBreakdown([aiLine(900, 412, 240), aiLine(100, 50, 25)]);

    expect(figures?.freshInputTokens).toBe(1000);
    expect(figures?.cachedInputTokens).toBe(462);
    expect(figures?.outputTokens).toBe(265);
  });

  it('INV-03 has no breakdown for an invoice with no AI lines', () => {
    expect(invoiceBreakdown([])).toBeNull();
  });

  it('INV-03 draws the breakdown in the file', async () => {
    const invoice = invoiceFixture();
    const withTokens = {
      ...invoice,
      lines: [...invoice.lines, aiLine(900, 412, 240)],
      breakdown: invoiceBreakdown([...invoice.lines, aiLine(900, 412, 240)]),
    };

    const pages = pagesOf(await invoicePdf(withTokens));

    console.log('the page', pages[0]?.text.slice(-260));

    expect(pages[0]?.text).toContain('AI TOKENS, BY CATEGORY');
    expect(pages[0]?.text).toContain('fresh input');
    expect(pages[0]?.text).toContain('cached input');
    expect(pages[0]?.text).toContain('0.667360');
  });

  it('INV-03 draws the breakdown in the page', () => {
    const lines = [...invoiceFixture().lines, aiLine(900, 412, 240)];
    const invoice = {
      ...invoiceFixture(),
      lines,
      breakdown: invoiceBreakdown(lines),
    };

    const html = invoiceHtml(invoice);

    console.log('the breakdown', html.includes('AI tokens, by category'));

    expect(html).toContain('AI tokens, by category');
    expect(html).toContain('fresh input');
    expect(html).toContain('0.667360');
  });

  it('INV-03 draws no breakdown for an invoice with no AI lines', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    expect(pages[0]?.text).not.toContain('AI TOKENS, BY CATEGORY');
  });
});
