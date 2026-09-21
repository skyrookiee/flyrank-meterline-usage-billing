import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer, ReadShapeError, TENANT_SCOPED_TABLES } from '../../src/database/read-layer';
import { RowShapeError, mapRow } from '../../src/database/row-mapper';
import type { ReadColumn } from '../../src/database/row-mapper';

   
                                                     
  
                                                                                             
                                                                                             
                                                                             
   

const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

const COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'cost_nano', kind: 'amount' },
] as const satisfies readonly ReadColumn[];

const TENANT = '11111111-1111-4111-8111-111111111111';

const PLAN_COLUMNS = [
  { name: 'code', kind: 'text' },
  { name: 'name', kind: 'text' },
  { name: 'monthly_cost_budget_nano', kind: 'amount' },
] as const satisfies readonly ReadColumn[];

function layer(): ReadLayer {
  return new ReadLayer(
    new DatabaseClient({
      url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    }),
  );
}

describe('the read layer', () => {
  it('puts the tenant predicate into every statement it builds for a tenant-scoped table', () => {
    const reads = layer();

    for (const table of TENANT_SCOPED_TABLES) {
      const statement = reads.buildStatement(TENANT, table, COLUMNS);

      expect(statement.text).toContain('WHERE tenant_id = $1');
      expect(statement.values).toEqual([TENANT]);
    }
  });

  it('binds the tenant value rather than naming it in the statement', () => {
    const reads = layer();

    const statement = reads.buildStatement(TENANT, 'usage_events', COLUMNS);

    expect(statement.text).not.toContain(TENANT);
    expect(statement.values).toEqual([TENANT]);
  });

  it('reads the rows that name no tenant when the page asks for them', () => {
    const reads = layer();

    const statement = reads.buildPageStatement(TENANT, 'alerts', COLUMNS, {
      orderColumn: 'created_at',
      tieColumn: 'id',
      limit: 10,
      includeUnowned: true,
    });

    expect(statement.text).toContain('WHERE (tenant_id = $1 OR tenant_id IS NULL)');
    expect(statement.values).toEqual([TENANT, 10]);
  });

  it('reads only the tenant rows when the page does not ask for the unowned ones', () => {
    const reads = layer();

    const statement = reads.buildPageStatement(TENANT, 'alerts', COLUMNS, {
      orderColumn: 'created_at',
      tieColumn: 'id',
      limit: 10,
    });

    expect(statement.text).toContain('WHERE tenant_id = $1');
    expect(statement.text).not.toContain('IS NULL');
  });

  it('carries no tenant on the catalogue read, and on no other read', () => {
    const reads = layer();

    const catalogue = reads.buildCatalogueStatement(PLAN_COLUMNS);

    expect(catalogue.text).toBe('SELECT code, name, monthly_cost_budget_nano FROM plans');
    expect(catalogue.text).not.toMatch(/WHERE/i);
    expect(catalogue.values).toEqual([]);
  });

  it('names only the columns it declared', () => {
    const reads = layer();

    const statement = reads.buildStatement(TENANT, 'usage_events', COLUMNS);

    expect(statement.text).toBe(
      'SELECT id, tenant_id, cost_nano FROM usage_events WHERE tenant_id = $1',
    );
  });

  it('refuses a column name that is not a plain identifier', () => {
    const reads = layer();

    expect(() =>
      reads.buildStatement(TENANT, 'usage_events', [
        { name: 'id; DROP TABLE usage_events', kind: 'uuid' },
      ]),
    ).toThrow(ReadShapeError);
  });

  it('refuses a read that names no column at all', () => {
    const reads = layer();

    expect(() => reads.buildStatement(TENANT, 'usage_events', [])).toThrow(ReadShapeError);
  });

  it('takes the tenant identifier as a required argument', () => {
    const optional = sourceFiles(SOURCE_ROOT).filter((file) =>
      /tenant[A-Za-z]*\s*\?\s*:/.test(readFileSync(file, 'utf8')),
    );

                                                                                                  
                                                                                      
                                                                                               
                                                                                         
    expect(optional.map(nameOf).sort()).toEqual([
      'operations/audit-store.ts',
      'operations/operator-listing.ts',
    ]);
  });

  it('establishes the tenant predicate in one place', () => {
    const mentioning = sourceFiles(SOURCE_ROOT).filter((file) =>
      /where\s+tenant_id/i.test(readFileSync(file, 'utf8')),
    );

    expect(mentioning.map(nameOf)).toEqual(['database/read-layer.ts']);
  });

  it('names the tenant reference in nine places only', () => {
    const binding = sourceFiles(SOURCE_ROOT).filter((file) =>
      /tenant_id/.test(readFileSync(file, 'utf8')),
    );

                                                                                               
                                                                                          
                                                                                                  
                                                                                               
                                                                                                 
                                                          
    expect(binding.map(nameOf).sort()).toEqual([
      'database/read-layer.ts',
      'identity/api-key-store.ts',
      'identity/login.ts',
      'identity/registration.ts',
      'invoicing/credit-notes.ts',
      'invoicing/invoice-notice.ts',
      'invoicing/invoice-store.ts',
      'jobs/outbox.ts',
      'jobs/reconciliation-store.ts',
      'jobs/rollup-store.ts',
      'metering/quota-alert-store.ts',
      'metering/usage-adjustments.ts',
      'metering/usage-ledger-rows.ts',
      'metering/usage-ledger.ts',
      'metering/usage-reservations.ts',
      'operations/admin-actions.ts',
      'operations/audit-store.ts',
      'operations/operator-listing.ts',
      'operations/reconciliation-actions.ts',
      'payments/checkout-store.ts',
      'payments/provider-event-row.ts',
      'payments/provider-event-subscription.ts',
    ]);
  });
});

describe('the row mapper', () => {
  const row = {
    id: '22222222-2222-4222-8222-222222222222',
    tenant_id: TENANT,
    cost_nano: 500000000,
  };

  it('maps a row into the value the read declared', () => {
    const mapped = mapRow(row, COLUMNS, (values) => ({
      id: values.id,
      cost: values.cost_nano,
    }));

    expect(mapped).toEqual({
      id: '22222222-2222-4222-8222-222222222222',
      cost: 500000000,
    });
  });

  it('refuses a row whose declared column is missing, by name', () => {
    const raised = capture(() =>
      mapRow({ id: row.id, cost_nano: 1 }, COLUMNS, (values) => values.tenant_id),
    );

    expect(raised).toBeInstanceOf(RowShapeError);
    expect(raised?.message).toContain('tenant_id');
  });

  it('refuses a row whose declared column is null, by name', () => {
    const raised = capture(() =>
      mapRow({ ...row, cost_nano: null }, COLUMNS, (values) => values.cost_nano),
    );

    expect(raised).toBeInstanceOf(RowShapeError);
    expect(raised?.message).toContain('cost_nano');
  });

  it('refuses a row with no tenant reference, rather than mapping it', () => {
    const raised = capture(() =>
      mapRow({ id: row.id, cost_nano: 1 }, COLUMNS, (values) => values.tenant_id),
    );

    expect(raised).toBeInstanceOf(RowShapeError);
  });

  it('maps a monetary column through the wide-integer guard', () => {
    const mapped = mapRow({ ...row, cost_nano: 9007199254740991 }, COLUMNS, (values) =>
      Number(values.cost_nano),
    );

    expect(mapped).toBe(9007199254740991);
  });

  it('refuses a monetary column beyond the exact range', () => {
    const raised = capture(() =>
      mapRow({ ...row, cost_nano: 9007199254740993 }, COLUMNS, (values) => values.cost_nano),
    );

    expect(raised).toBeInstanceOf(Error);
    expect(raised?.message).toContain('cost_nano');
  });

  it('refuses a monetary column that is not a number at all', () => {
    const raised = capture(() =>
      mapRow({ ...row, cost_nano: '500000000' }, COLUMNS, (values) => values.cost_nano),
    );

    expect(raised).toBeInstanceOf(Error);
    expect(raised?.message).toContain('cost_nano');
  });

  it('does not disclose the row in its refusal', () => {
    const raised = capture(() =>
      mapRow({ ...row, cost_nano: 'a-secret-value' }, COLUMNS, (values) => values.cost_nano),
    );

    expect(raised?.message).not.toContain('a-secret-value');
  });
});

function capture(work: () => unknown): Error | undefined {
  try {
    work();
    return undefined;
  } catch (error) {
    return error as Error;
  }
}

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (entry.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

function nameOf(file: string): string {
  return relative(SOURCE_ROOT, file).split(sep).join('/');
}
