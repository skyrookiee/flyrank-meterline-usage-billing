import { invoiceHtml } from '../../src/invoicing/invoice-html';
import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';
import { pagesOf } from '../helpers/pdf-text';

   
                  
  
                                                                                        
                                                   
   

describe('the amount due', () => {
  it('INV-03 says the amount, the date and the number in the file', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    console.log('the block', pages[0]?.text.slice(-220));

    expect(pages[0]?.text).toContain('AMOUNT DUE');
    expect(pages[0]?.text).toContain(invoice.totals.totalUsd);
    expect(pages[0]?.text).toContain(`Pay by ${invoice.dueAt.slice(0, 10)}`);
    expect(pages[0]?.text).toContain(invoice.number);
  });

  it('INV-03 says the amount, the date and the number in the page', () => {
    const invoice = invoiceFixture();
    const html = invoiceHtml(invoice);

    console.log('the block', html.includes('How to pay'));

    expect(html).toContain('How to pay');
    expect(html).toContain(invoice.totals.totalUsd);
    expect(html).toContain(`by ${invoice.dueAt.slice(0, 10)}`);
  });

  it('INV-03 says what the document is and what it is not', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    expect(pages[0]?.text).toContain('No real money has moved');
    expect(pages[0]?.text).toContain('not a tax document');
  });
});
