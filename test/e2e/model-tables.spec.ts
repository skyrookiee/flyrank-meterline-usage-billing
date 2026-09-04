import { modelTables } from '../../src/release/release-gate';

   
                                                       
  
                                                                                             
                                          
   

const MIGRATIONS = [
  'CREATE TABLE tenants (',
  '  id uuid PRIMARY KEY DEFAULT gen_random_uuid()',
  ');',
  '',
  'CREATE TABLE users (',
  '  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),',
  '  tenant_id uuid NOT NULL REFERENCES tenants (id)',
  ');',
].join('\n');

const MODEL = [
  '## 2. The model at a glance',
  '',
  'Two tables, in one group.',
  '',
  '```mermaid',
  'erDiagram',
  '    TENANTS ||--o{ USERS : "has exactly one owner user"',
  '    TENANTS {',
  '        uuid id PK',
  '    }',
  '    USERS {',
  '        uuid id PK',
  '    }',
  '```',
].join('\n');

describe('the tables the model documents', () => {
  it('E2E-REL-50 passes when the model and the schema agree', () => {
    const tables = modelTables({ model: MODEL, migrations: MIGRATIONS });

    console.log('the mismatches', tables.mismatches);

    expect(tables.mismatches).toEqual([]);
  });

  it('E2E-REL-50 names a table the schema holds and the model does not', () => {
    const tables = modelTables({
      model: MODEL,
      migrations: `${MIGRATIONS}\nCREATE TABLE alerts (\n  id uuid PRIMARY KEY\n);`,
    });

    console.log('the mismatches', tables.mismatches);

    expect(tables.mismatches.join(' ')).toContain('alerts');
  });

  it('E2E-REL-50 names a table the model documents and the schema does not hold', () => {
    const tables = modelTables({
      model: MODEL.replace('    USERS {', '    ALERTS {'),
      migrations: MIGRATIONS,
    });

    console.log('the mismatches', tables.mismatches);

    expect(tables.mismatches.join(' ')).toContain('alerts');
  });

  it('E2E-REL-50 names a count the model states and the schema does not hold', () => {
    const tables = modelTables({
      model: MODEL.replace('Two tables', 'Ten tables'),
      migrations: MIGRATIONS,
    });

    console.log('the mismatches', tables.mismatches);

    expect(tables.mismatches.join(' ')).toContain('10 tables');
  });
});
