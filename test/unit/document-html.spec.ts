import {
  cards,
  dayBars,
  document,
  facts,
  foot,
  head,
  notes,
  parties,
  table,
  totals,
} from '../../src/documents/html';
import { STYLESHEET } from '../../src/documents/theme';

   
                                     
  
                                                                                      
                                                                                     
                                                                                         
             
   

const PARTY = {
  name: 'Northwind Robotics Ltd',
  address: ['41 Fenchurch Avenue', 'London'],
  email: 'ap@northwind.example',
  taxId: 'GB123456789',
};

describe('the chrome', () => {
  it('is a whole document', () => {
    const page = document({ title: 'Usage report', body: '<p>the body</p>' });

    console.log('the document', page.slice(0, 60));

    expect(page).toContain('<!doctype html>');
    expect(page).toContain('<html lang="en">');
    expect(page).toContain('<meta charset="utf-8">');
    expect(page).toContain('<title>Usage report</title>');
    expect(page).toContain('</html>');
  });

  it('has no script in it, because a document that needs one cannot be printed', () => {
    expect(document({ title: 'x', body: '' })).not.toContain('<script');
  });

  it('carries the head with the seller, the kind, the number and the state', () => {
    const block = head({
      seller: 'Meterline',
      kind: 'USAGE REPORT',
      number: '2026-11',
      state: 'OPEN',
    });

    console.log('the head', block);

    expect(block).toContain('Meterline');
    expect(block).toContain('USAGE REPORT');
    expect(block).toContain('2026-11');
    expect(block).toContain('OPEN');
  });

  it('leaves the state out when there is none', () => {
    const block = head({ seller: 'Meterline', kind: 'USAGE REPORT', number: '2026-11' });

    expect(block).not.toContain('class="status"');
  });

  it('carries both parties with their addresses', () => {
    const block = parties(PARTY, { ...PARTY, name: 'Meterline' });

    console.log('the parties', block.slice(0, 120));

    expect(block).toContain('Billed to');
    expect(block).toContain('From');
    expect(block).toContain('Northwind Robotics Ltd');
    expect(block).toContain('41 Fenchurch Avenue');
    expect(block).toContain('ap@northwind.example');
    expect(block).toContain('Tax ID GB123456789');
  });

  it('escapes a party whose name carries markup', () => {
    const block = parties({ ...PARTY, name: '<script>x</script>' }, PARTY);

    expect(block).not.toContain('<script>');
    expect(block).toContain('&lt;script&gt;');
  });

  it('carries the strip of facts', () => {
    const block = facts([
      { label: 'Plan', value: 'Pro' },
      { label: 'Period', value: '2026-11' },
    ]);

    console.log('the facts', block);

    expect(block).toContain('Plan');
    expect(block).toContain('Pro');
    expect(block).toContain('2026-11');
  });

  it('carries the cards, and the bar of the one that has an allowance', () => {
    const block = cards([
      {
        label: 'API CALLS',
        value: '128,400',
        sub: 'of 250,000',
        amount: '256.800000',
        percent: 51.4,
      },
      { label: 'AMOUNT DUE', value: '$261.67', amount: 'due 2026-12-31', grand: true },
    ]);

    console.log('the cards', block);

    expect(block).toContain('API CALLS');
    expect(block).toContain('128,400');
    expect(block).toContain('width:51.4%');
    expect(block).toContain('card-grand');
    expect(block).toContain('AMOUNT DUE');
  });

  it('never draws a bar wider than the row', () => {
    const block = cards([{ label: 'API CALLS', value: '2,000', percent: 180 }]);

    expect(block).toContain('width:100%');
  });

  it('carries the lines of a table', () => {
    const block = table(['DATE', 'AMOUNT'], [['2026-11-01', '0.002000']]);

    console.log('the table', block);

    expect(block).toContain('2026-11-01');
    expect(block).toContain('0.002000');
    expect(block).toContain('<th scope="col"');
  });

  it('escapes a cell that carries markup', () => {
    const block = table(['DATE'], [['<script>x</script>']]);

    expect(block).not.toContain('<script>');
    expect(block).toContain('&lt;script&gt;');
  });

  it('carries the money and the one figure that must be found first', () => {
    const block = totals(
      [
        { label: 'Subtotal', value: '256.800000' },
        { label: 'Tax', value: '0.000000' },
      ],
      { label: 'Total due', value: '256.800000 USD' },
    );

    console.log('the totals', block);

    expect(block).toContain('Subtotal');
    expect(block).toContain('256.800000 USD');
    expect(block).toContain('class="grand"');
  });

  it('carries the note and the foot', () => {
    const note = notes(['This is a usage report, not a tax document.']);
    const bottom = foot(['2026-11 · USD', 'Page 1 of 1']);

    console.log('the note', note);

    expect(note).toContain('not a tax document');
    expect(bottom).toContain('2026-11 · USD');
    expect(bottom).toContain('Page 1 of 1');
  });

  it('draws the month by day as bars', () => {
    const block = dayBars([
      { day: '2026-11-01', height: 0.1 },
      { day: '2026-11-02', height: 1 },
      { day: '2026-11-03', height: 0 },
    ]);

    console.log('the bars', block);

    expect(block).toContain('The month by day');
    expect(block).toContain('height:10%');
    expect(block).toContain('height:100%');
    expect(block).toContain('2026-11-01');
    expect(block).toContain('2026-11-03');
  });

  it('draws a day with no use as a hair rather than as nothing', () => {
    const block = dayBars([{ day: '2026-11-01', height: 0 }]);

    expect(block).toContain('height:1%');
  });

  it('gives the chart a text alternative and a focus style', () => {
    const block = dayBars([
      { day: '2026-11-01', height: 0.5, value: '0.010000' },
      { day: '2026-11-02', height: 1, value: '0.020000' },
    ]);

    expect(block).toContain('role="img"');
    expect(block).toContain('aria-label="The month by day, from 2026-11-01 to 2026-11-02.');
    expect(block).toContain('class="visually-hidden"');
    expect(block).toContain('<caption>');
    expect(block).toContain('0.010000');
    expect(block).toContain('0.020000');
  });

  it('reflows at 720 and 480 pixels and keeps a keyboard focus visible', () => {
    expect(STYLESHEET).toContain('@media (max-width: 720px)');
    expect(STYLESHEET).toContain('@media (max-width: 480px)');
    expect(STYLESHEET).toContain('grid-template-columns: repeat(2, 1fr)');
    expect(STYLESHEET).toContain('grid-template-columns: 1fr');
    expect(STYLESHEET).toContain(':focus-visible');
    expect(STYLESHEET).toContain('.visually-hidden');
  });

  it('is readable without a pointer and without sight', () => {
    const page = document({ title: 'Accessibility', body: table(['A', 'B'], [['1', '2']]) });
    const chart = dayBars([{ day: '2026-11-01', height: 1, value: '0.010000' }]);

    expect(page).toContain('<html lang="en">');
    expect(page).toContain('href="#main"');
    expect(page).toContain('id="main"');
    expect(page).toContain('<th scope="col">');
    expect(page).toContain('<div class="table-wrap">');
    expect(page).not.toContain('<script');
    expect(chart).toContain('role="img"');
    expect(chart).toContain('aria-label=');
    expect(STYLESHEET).toContain(':focus-visible');
    expect(STYLESHEET).toContain('.visually-hidden');
  });
});
