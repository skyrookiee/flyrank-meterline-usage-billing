import { invoicePdf } from '../../src/invoicing/invoice-pdf';
import { invoiceFixture } from '../helpers/invoice-fixture';
import { pagesOf } from '../helpers/pdf-text';

   
                             
  
                                                                                       
                                                                                         
       
   

describe('the layout of the invoice', () => {
  it('INV-03 begins the two party blocks at the same height', async () => {
    const pages = pagesOf(await invoicePdf(invoiceFixture()));
    const runs = pages[0]?.runs ?? [];

    const billed = runs.find((run) => run.text.includes('BILLED TO'));
    const from = runs.find((run) => run.text.includes('FROM'));

    console.log('the two blocks', billed, from);

    expect(billed).toBeDefined();
    expect(from).toBeDefined();

                                                                                     
    expect(from?.y).toBe(billed?.y);
    expect(from?.x).toBeGreaterThan(billed?.x ?? 0);
  });

  it('INV-03 carries the parties in the file', async () => {
    const pages = pagesOf(await invoicePdf(invoiceFixture()));
    const text = pages[0]?.text ?? '';

    expect(text).toContain('Northwind Robotics Ltd');
    expect(text).toContain('41 Fenchurch Avenue');
    expect(text).toContain('Meterline');
    expect(text).toContain('18 Finsbury Circus');
    expect(text).toContain('Tax ID GB123456789');
  });
});
