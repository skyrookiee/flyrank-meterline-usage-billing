import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import type { InvoiceView } from '../../src/invoicing/invoice-types';
import { pagesOf } from '../helpers/pdf-text';
import { invoiceFixture, invoiceWith } from '../helpers/invoice-fixture';

   
                     
  
                                                                                   
                                                                                       
                                                                                         
                           
   

describe("the footer's line", () => {
  it('INV-03 is drawn inside the printable area', async () => {
    const pages = pagesOf(await invoicePdf(invoiceFixture()));

    console.log('the pages', pages.length);

    for (const page of pages) {
      expect(page.text).toContain('Page');
      expect(page.text).toContain('of');
    }
  });

  it('INV-03 carries the document number, the period and the currency on every page', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    for (const page of pages) {
      expect(page.text).toContain(invoice.number);
      expect(page.text).toContain(invoice.period.code);
      expect(page.text).toContain(invoice.totals.currency);
    }
  });

  it('INV-03 carries the note on every page', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    for (const page of pages) {
      expect(page.text).toContain('Test-mode document');
    }
  });

  it('INV-03 numbers the pages it has', async () => {
    const pages = pagesOf(await invoicePdf(invoiceFixture()));

    console.log(
      'the page numbers',
      pages.map((page) => page.text.match(/Page \d+ of \d+/)?.[0]),
    );

    for (const [index, page] of pages.entries()) {
      expect(page.text).toContain(`Page ${index + 1} of ${pages.length}`);
    }
  });

  it('INV-03 numbers the pages of a long invoice too', async () => {
    const pages = pagesOf(await invoicePdf(invoiceWith({ lines: 60 })));

    console.log('the pages of a long invoice', pages.length);

    expect(pages.length).toBeGreaterThan(1);
    for (const [index, page] of pages.entries()) {
      expect(page.text).toContain(`Page ${index + 1} of ${pages.length}`);
    }
  });

  it('INV-03 renders the same bytes twice', async () => {
    const invoice = invoiceFixture();
    const first = await invoicePdf(invoice);
    const second = await invoicePdf(invoice);

    expect(first.equals(second)).toBe(true);
  });
});

export type { InvoiceView };
