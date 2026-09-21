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

                                                                                     
                                                                                      
                                                      
    const bars = pages[0]?.shapes.filter((shape) => shape.height === 3) ?? [];

    console.log('the bars', bars);

    expect(bars.length).toBeGreaterThanOrEqual(2);

    const track = bars.find((shape) => shape.width > 90);
    const used = bars.find((shape) => shape.width < 90);

    expect(track).toBeDefined();
    expect(used).toBeDefined();

    const share = (used?.width ?? 0) / (track?.width ?? 1);

    console.log('the share', share);

    expect(share).toBeCloseTo(invoice.dimensions.apiCall.percentUsed / 100, 2);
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
