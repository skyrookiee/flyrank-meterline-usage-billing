import {
  REPORT_CURRENCY,
  REPORT_SCHEMA_VERSION,
  percentUsed,
  periodCode,
  reportLinks,
} from '../../src/reporting/report-envelope';

   
                                          
  
                                                                                     
                                                                                        
                                                                      
   
describe('the shape every report is published in', () => {
  it('UT-RPT-01 states the share of an allowance with one decimal', () => {
    console.log('the shares', percentUsed(0, 1000), percentUsed(1, 1000), percentUsed(999, 1000));

    expect(percentUsed(0, 1000)).toBe(0);
    expect(percentUsed(1, 1000)).toBe(0.1);
    expect(percentUsed(800, 1000)).toBe(80);
    expect(percentUsed(1000, 1000)).toBe(100);
  });

  it('UT-RPT-01 states no share for an allowance of nothing', () => {
    expect(percentUsed(10, 0)).toBe(0);
  });

  it('UT-RPT-01 names the period by the month it begins in', () => {
    const code = periodCode({
      start: new Date('2026-11-01T00:00:00.000Z'),
      end: new Date('2026-12-01T00:00:00.000Z'),
    });

    console.log('the code', code);

    expect(code).toBe('2026-11');
  });

  it('UT-RPT-01 names the places the figures can be read in more detail', () => {
    const links = reportLinks({
      start: new Date('2026-11-01T00:00:00.000Z'),
      end: new Date('2026-12-01T00:00:00.000Z'),
    });

    console.log('the links', links);

    expect(links.self).toBe('/v1/usage?period=2026-11');
    expect(links.statement).toBe('/v1/statements?period=2026-11');
    expect(links.invoice).toBe('/v1/invoices?period=2026-11');
    expect(links.events).toContain('/v1/usage/events');
  });

  it('UT-RPT-01 carries a version and a currency', () => {
    expect(REPORT_SCHEMA_VERSION).toBe('3.0');
    expect(REPORT_CURRENCY).toBe('USD');
  });
});
