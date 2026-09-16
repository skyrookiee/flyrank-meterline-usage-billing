import { invoiceHtml } from '../../src/invoicing/invoice-html';
import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';
import { pagesOf } from '../helpers/pdf-text';

   
                            
  
                                                                                         
                                                                                   
   

describe('the cards of the invoice', () => {
  it('INV-03 says the money in the card that says the amount due', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    console.log('the cards', pages[0]?.text.slice(0, 240));

    expect(pages[0]?.text).toContain('AMOUNT DUE');
    expect(pages[0]?.text).toContain(invoice.totals.totalUsd);
    expect(pages[0]?.text).not.toContain('lines on this invoice');
  });

  it('INV-03 says the date the money is due', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    expect(pages[0]?.text).toContain(`due ${invoice.dueAt.slice(0, 10)}`);
  });

  it('INV-03 keeps the number of lines in the verification', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    expect(pages[0]?.text).toContain(`${invoice.verification.lineCount} lines`);
  });

  it('INV-03 says the same in the page', () => {
    const invoice = invoiceFixture();
    const html = invoiceHtml(invoice);

    console.log('the card', html.includes('Amount due'));

    expect(html).toContain('Amount due');
    expect(html).toContain(invoice.totals.totalUsd);
    expect(html).not.toContain('lines on this invoice');
  });
});
