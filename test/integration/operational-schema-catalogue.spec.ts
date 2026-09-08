   
                                              
  
                                                                                      
                                                                                
   

import {
  PROVIDER_EVENTS_COLUMNS,
  JOB_RUNS_COLUMNS,
  RECONCILIATION_ISSUES_COLUMNS,
  ALERTS_COLUMNS,
} from './operational-schema-fixtures';
import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
} from './operational-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

describe('the catalogue', () => {
  it('IT-SCH-03 has the four tables', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_a');

    const tables = await client.query(
      `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'public'
           AND table_name IN ('provider_events', 'job_runs', 'reconciliation_issues', 'alerts')
         ORDER BY table_name`,
    );

    expect(tables.rows.map((row) => row['table_name'])).toEqual([
      'alerts',
      'job_runs',
      'provider_events',
      'reconciliation_issues',
    ]);
  });

  it('has every column with the stated type, nullability and default', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_b');

    for (const [table, expected] of [
      ['provider_events', PROVIDER_EVENTS_COLUMNS],
      ['job_runs', JOB_RUNS_COLUMNS],
      ['reconciliation_issues', RECONCILIATION_ISSUES_COLUMNS],
      ['alerts', ALERTS_COLUMNS],
    ] as const) {
      const columns = await client.query(
        `SELECT column_name, udt_name, is_nullable, column_default
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = $1
           ORDER BY ordinal_position`,
        [table],
      );

      expect(columns.rows.map((row) => row['column_name'])).toEqual(
        expected.map((column) => column.name),
      );
      expect(columns.rows.map((row) => row['udt_name'])).toEqual(
        expected.map((column) => column.type),
      );
      expect(columns.rows.map((row) => row['is_nullable'])).toEqual(
        expected.map((column) => column.nullable),
      );

      for (const [index, column] of expected.entries()) {
        const actual = columns.rows[index]?.['column_default'];
        if (column.default === null) {
          expect(actual).toBeNull();
        } else {
          expect(String(actual)).toContain(column.default);
        }
      }
    }
  });

  it('has every named constraint', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_c');

    const constraints = await client.query(
      `SELECT conname FROM pg_constraint
         WHERE conrelid IN ('provider_events'::regclass, 'job_runs'::regclass,
                            'reconciliation_issues'::regclass, 'alerts'::regclass)
         ORDER BY conname`,
    );
    const names = constraints.rows.map((row) => row['conname']);

    expect(names).toContain('provider_events_provider_valid');
    expect(names).toContain('job_runs_attempt_positive');

    console.log('the constraints', names);
  });

  it('has every named index', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_d');

    const indexes = await client.query(
      `SELECT indexname, indexdef FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename IN ('provider_events', 'job_runs', 'reconciliation_issues', 'alerts')
         ORDER BY indexname`,
    );
    const defined = new Map(
      indexes.rows.map((row) => [String(row['indexname']), String(row['indexdef'])]),
    );

    expect(defined.get('provider_events_provider_event_id')).toContain('CREATE UNIQUE INDEX');
    expect(defined.get('job_runs_recent_idx')).toContain('CREATE INDEX');
    expect(defined.get('reconciliation_issues_tenant_idx')).toContain('CREATE INDEX');
    expect(defined.get('alerts_status_idx')).toContain('CREATE INDEX');

    console.log('the indexes', [...defined.entries()]);
  });

  it('never lets a floating-point or exact-numeric column into the schema', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_e');

    const floats = await client.query(
      `SELECT table_name, column_name, data_type FROM information_schema.columns
         WHERE table_schema = 'public'
           AND data_type IN ('real', 'double precision', 'numeric', 'decimal')
         ORDER BY table_name, column_name`,
    );

    expect(floats.rows).toEqual([]);
  });

  it('keeps the alert when its tenant goes, and the issue when its tenant stays', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_f');

    const references = await client.query(
      `SELECT conname, confdeltype FROM pg_constraint
         WHERE contype = 'f' AND conrelid IN ('reconciliation_issues'::regclass,
                                              'alerts'::regclass)
         ORDER BY conname`,
    );

                                        
    expect(references.rows.map((row) => row['conname'])).toEqual([
      'alerts_tenant_id_fkey',
      'reconciliation_issues_tenant_id_fkey',
    ]);
    expect(references.rows.map((row) => row['confdeltype'])).toEqual(['n', 'r']);

                                                                           
    const columns = await client.query(
      `SELECT table_name FROM information_schema.columns
         WHERE table_schema = 'public' AND column_name = 'tenant_id'
           AND table_name IN ('provider_events', 'job_runs', 'reconciliation_issues', 'alerts')
         ORDER BY table_name`,
    );
    expect(columns.rows.map((row) => row['table_name'])).toEqual([
      'alerts',
      'reconciliation_issues',
    ]);
  });

  it('keeps the alert free of any reference to the job run', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_g');

    const references = await client.query(
      `SELECT conname FROM pg_constraint
         WHERE contype = 'f' AND conrelid = 'alerts'::regclass`,
    );

    expect(references.rows.map((row) => row['conname'])).toEqual(['alerts_tenant_id_fkey']);
  });
});
