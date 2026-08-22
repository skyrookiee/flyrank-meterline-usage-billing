import { DatabaseClient } from '../../src/database/database-client';
import type { Transaction } from '../../src/database/database-client';
import { RollupStore } from '../../src/jobs/rollup-store';
import type { PeriodBounds } from '../../src/reporting/usage-report';

   
                                                          
  
                                                                                                 
                                                                                                 
                                                                              
   

const TENANT = '11111111-1111-4111-8111-111111111111';

const PERIOD: PeriodBounds = {
  start: new Date('2026-10-01T00:00:00.000Z'),
  end: new Date('2026-11-01T00:00:00.000Z'),
};

                                              
function client(): DatabaseClient {
  return new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 1000,
  });
}

                                                              
function recorder(statements: { text: string; values: readonly unknown[] }[]): Transaction {
  return {
    query: (text: string, values?: readonly unknown[]) => {
      statements.push({ text, values: values ?? [] });
      return Promise.resolve({ rows: [], rowCount: 1 });
    },
    transaction: (work) => work(recorder(statements)),
  };
}

describe('the rollup store', () => {
  it('reads the coverage across the tenants, grouped by the tenant and the period', async () => {
    const statements: { text: string; values: readonly unknown[] }[] = [];
    const database = client();
    jest
      .spyOn(database, 'query')
      .mockImplementation((text: string, values?: readonly unknown[]) => {
        statements.push({ text, values: values ?? [] });
        return Promise.resolve({
          rows: [{ tenant_id: TENANT, period_start: PERIOD.start, period_end: PERIOD.end }],
          rowCount: 1,
        });
      });
    const store = new RollupStore(database);

    const coverage = await store.coverage();

    expect(statements).toHaveLength(1);
    const [statement] = statements;
    expect(statement?.text).toContain('FROM usage_events');
    expect(statement?.text).toContain('GROUP BY tenant_id, period_start, period_end');
    expect(statement?.text).not.toContain('WHERE tenant_id');
    expect(coverage).toEqual([
      { tenantId: TENANT, periods: [{ start: PERIOD.start, end: PERIOD.end }] },
    ]);
  });

  it('writes the materialised row as an upsert on the tenant, the period and the dimension', async () => {
    const statements: { text: string; values: readonly unknown[] }[] = [];
    const database = client();
    jest
      .spyOn(database, 'transaction')
      .mockImplementation(async <T>(work: (tx: Transaction) => Promise<T>): Promise<T> =>
        work(recorder(statements)),
      );
    const store = new RollupStore(database);

    await store.write(TENANT, PERIOD, { dimension: 'api_call', quantity: 2, costNano: 4_000_000 });

    expect(statements).toHaveLength(1);
    const [statement] = statements;
    expect(statement?.text).toContain('INSERT INTO usage_rollups');
    expect(statement?.text).toContain('ON CONFLICT (tenant_id, period_start, usage_dimension)');
    expect(statement?.text).toContain('DO UPDATE SET');
    expect(statement?.values).toEqual([TENANT, PERIOD.start, PERIOD.end, 'api_call', 2, 4_000_000]);
  });

  it('commits one materialisation on its own', async () => {
    const statements: { text: string; values: readonly unknown[] }[] = [];
    let transactions = 0;
    const database = client();
    jest
      .spyOn(database, 'transaction')
      .mockImplementation(async <T>(work: (tx: Transaction) => Promise<T>): Promise<T> => {
        transactions += 1;
        return work(recorder(statements));
      });
    const store = new RollupStore(database);

    await store.write(TENANT, PERIOD, { dimension: 'api_call', quantity: 2, costNano: 4_000_000 });
    await store.write(TENANT, PERIOD, { dimension: 'ai_token', quantity: 1, costNano: 500 });

    expect(transactions).toBe(2);
  });
});
