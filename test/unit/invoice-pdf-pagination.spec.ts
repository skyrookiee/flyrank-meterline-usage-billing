import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { pagesOf } from '../helpers/pdf-text';
import { invoiceFixture, invoiceWith } from '../helpers/invoice-fixture';

   
                                 
  
                                                                                     
                                                                                        
                                                                                       
                                            
   

describe('the pagination of the invoice', () => {
  it('INV-03 keeps the totals, the prices and the verification on one page', async () => {
    const pages = pagesOf(await invoicePdf(invoiceWith({ lines: 30 })));

    console.log('the pages', pages.length);

    const withTotals = pages.filter((page) => page.text.includes('Total due'));

    expect(withTotals).toHaveLength(1);
    expect(withTotals[0]?.text).toContain('Subtotal');
    expect(withTotals[0]?.text).toContain('PRICES');
    expect(withTotals[0]?.text).toContain('VERIFICATION');
  });

  it('INV-03 puts the block after the table on the last page', async () => {
    const pages = pagesOf(await invoicePdf(invoiceWith({ lines: 30 })));

    const last = pages[pages.length - 1];

    console.log('the last page', last?.text.slice(0, 200));

    expect(last?.text).toContain('Total due');
    expect(last?.text).toContain('PRICES');
  });

  it('INV-03 produces a page or two for thirty lines, and not twenty-eight', async () => {
    const pages = pagesOf(await invoicePdf(invoiceWith({ lines: 30 })));

    console.log('the pages of thirty lines', pages.length);

    expect(pages.length).toBeLessThanOrEqual(2);
  });

  it('INV-03 produces a handful of pages for sixty lines', async () => {
    const pages = pagesOf(await invoicePdf(invoiceWith({ lines: 60 })));

    console.log('the pages of sixty lines', pages.length);

    expect(pages.length).toBeGreaterThan(1);
    expect(pages.length).toBeLessThanOrEqual(3);
    expect(pages[pages.length - 1]?.text).toContain('Total due');
  });

  it('INV-03 repeats the table header on every page the table continues onto', async () => {
    const pages = pagesOf(await invoicePdf(invoiceWith({ lines: 60 })));

    const tablePages = pages.filter((page) => page.text.includes('DESCRIPTION'));

    console.log('the pages that carry the table', tablePages.length);

    expect(tablePages.length).toBeGreaterThan(1);
    for (const page of tablePages) {
      expect(page.text).toContain('DATE');
      expect(page.text).toContain('EVENT');
      expect(page.text).toContain('AMOUNT');
    }
  });

  it('INV-03 leaves no page carrying only a fragment of the totals', async () => {
    const pages = pagesOf(await invoicePdf(invoiceWith({ lines: 30 })));

    for (const page of pages) {
                                                                                     
                                                               
      const fragment = page.text.includes('Subtotal') && !page.text.includes('Total due');

      console.log('the page', page.number, page.text.slice(0, 80));

      expect(fragment).toBe(false);
    }
  });

  it('INV-03 keeps a short invoice on one page', async () => {
    const pages = pagesOf(await invoicePdf(invoiceFixture()));

    expect(pages).toHaveLength(1);
    expect(pages[0]?.text).toContain('Total due');
  });
});
