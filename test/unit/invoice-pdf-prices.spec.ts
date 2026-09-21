import { invoiceHtml } from '../../src/invoicing/invoice-html';
import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';
import { pagesOf } from '../helpers/pdf-text';

   
                             
  
                                                                                         
                                                                                          
                            
   

describe('the prices of the invoice', () => {
  it('INV-03 prints the figures a reader can read in the file', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    console.log('the prices', pages[0]?.text.slice(-300));

    expect(pages[0]?.text).toContain('API call 0.002000');
    expect(pages[0]?.text).toContain('fresh input 0.000440');
    expect(pages[0]?.text).toContain('cached input 0.000150');
    expect(pages[0]?.text).toContain('output 0.000873');
  });

  it('INV-03 prints the integers beside them, for a program that checks them', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    expect(pages[0]?.text).toContain('In nano-USD: 2000000');
    expect(pages[0]?.text).toContain('873333');
  });

  it('INV-03 prints the figures a reader can read in the page', () => {
    const html = invoiceHtml(invoiceFixture());

    console.log('the prices', html.includes('API call 0.002000'));

    expect(html).toContain('API call 0.002000');
    expect(html).toContain('In nano-USD: 2000000');
  });

  it('INV-03 prints the unit price of a line in the figures a reader can read', () => {
    const html = invoiceHtml(invoiceFixture());

    expect(html).toContain('0.002000');
    expect(html).not.toContain('2000000 nano-USD');
  });

  it('INV-03 prints the unit price of a line in the file in the same figures', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

    console.log('the unit price', pages[0]?.text.slice(0, 300));

    expect(pages[0]?.text).toContain('0.002000');
    expect(pages[0]?.text).not.toContain('2000000 API call');
  });
});
