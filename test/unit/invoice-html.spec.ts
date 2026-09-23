import { invoiceHtml } from '../../src/invoicing/invoice-html';
import { invoiceFixture } from '../helpers/invoice-fixture';

   
                    
  
                                                                                       
                                                                                      
                           
   

describe('the invoice page', () => {
  it('is one whole page on the shared chrome', () => {
    const page = invoiceHtml(invoiceFixture());

    expect(page.match(/<!doctype html>/g)).toHaveLength(1);
    expect(page.match(/<html lang="en">/g)).toHaveLength(1);
    expect(page).toContain('href="#main"');
    expect(page).toContain('<main class="sheet" id="main">');
    expect(page).toContain('Meterline');
    expect(page).toContain('INVOICE');
    expect(page).toContain('Billed to');
    expect(page).toContain('How to pay');
    expect(page).toContain('Verification');
    expect(page).not.toContain('<script');
  });

  it('carries the figures and the prices of the view', () => {
    const invoice = invoiceFixture();
    const page = invoiceHtml(invoice);

    expect(page).toContain(invoice.totals.totalUsd);
    expect(page).toContain(invoice.totals.subtotalUsd);
    expect(page).toContain(String(invoice.pricing.apiCallNano));
    expect(page).toContain(invoice.period.code);
  });

  it('renders the same page twice', () => {
    const invoice = invoiceFixture();

    expect(invoiceHtml(invoice)).toBe(invoiceHtml(invoice));
  });

  it('escapes the tenant name rather than letting it become markup', () => {
    const base = invoiceFixture();
    const page = invoiceHtml({
      ...base,
      billed: {
        ...base.billed,
        name: '<script>alert(1)</script>',
      },
    });

    expect(page).not.toContain('<script>alert(1)</script>');
    expect(page).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
