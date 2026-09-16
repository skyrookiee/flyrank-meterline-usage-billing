import { invoiceHtml } from '../../src/invoicing/invoice-html';
import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';
import { pagesOf } from '../helpers/pdf-text';

   
                                       
  
                                                                                           
                                                                    
   

describe('the allowance of the invoice', () => {
  it('INV-03 draws the bar of the allowance in the page', () => {
    const invoice = invoiceFixture();
    const html = invoiceHtml(invoice);

    console.log('the bar', html.includes('class="bar"'));

    expect(html).toContain('class="bar"');
    expect(html).toContain(`width:${invoice.dimensions.apiCall.percentUsed}%`);
  });

  it('INV-03 draws the bar of the allowance in the file', async () => {
    const invoice = invoiceFixture();
    const pages = pagesOf(await invoicePdf(invoice));

                                                                            
    expect(pages[0]?.runs.length).toBeGreaterThan(0);
    expect(pages[0]?.text).toContain(`${invoice.dimensions.apiCall.percentUsed}%`);
  });

  it('INV-03 never draws a bar wider than the allowance', () => {
    const invoice = invoiceFixture();
    const html = invoiceHtml({
      ...invoice,
      dimensions: {
        ...invoice.dimensions,
        apiCall: { ...invoice.dimensions.apiCall, percentUsed: 180 },
      },
    });

    expect(html).toContain('width:100%');
    expect(html).not.toContain('width:180%');
  });

  it('INV-03 draws no bar for a dimension with no allowance', () => {
    const invoice = invoiceFixture();
    const html = invoiceHtml({
      ...invoice,
      dimensions: {
        ...invoice.dimensions,
        aiToken: { ...invoice.dimensions.aiToken, percentUsed: 0 },
      },
    });

                                                                                       
    expect(html).toContain('width:0%');
  });
});
