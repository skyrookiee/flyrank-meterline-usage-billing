import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';

   
                                                       
  
                                                                                          
                                                                                       
                                     
   

describe('the invoice document is a pure function of its view', () => {
  it('renders the same PDF bytes twice', async () => {
    const invoice = invoiceFixture();

    const first = await invoicePdf(invoice);
    const second = await invoicePdf(invoice);

    expect(first.subarray(0, 5).toString()).toBe('%PDF-');
    expect(first.equals(second)).toBe(true);
  });
});
