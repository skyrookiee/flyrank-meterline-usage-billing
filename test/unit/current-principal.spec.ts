import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import {
  CurrentPrincipalQuery,
  CURRENT_PRINCIPAL_USER_COLUMNS,
} from '../../src/identity/current-principal';
import type { Principal } from '../../src/identity/principal';
import { TenantStateReader } from '../../src/identity/tenant-state';

   
                                                          
  
                                                                                               
                                                                                               
                                
   

const USER = '11111111-1111-4111-8111-111111111111';
const TENANT = '22222222-2222-4222-8222-222222222222';

const principal: Principal = {
  userId: USER,
  tenantId: TENANT,
  role: 'owner',
  issuedAt: 1_700_000_000,
  expiresAt: 1_700_086_400,
};

interface Statement {
  readonly text: string;
  readonly values: readonly unknown[];
}

                                                                               
function recordingClient(answer: (text: string) => readonly Record<string, unknown>[] = () => []): {
  client: DatabaseClient;
  statements: Statement[];
} {
  const statements: Statement[] = [];
  const client = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 2,
    statementTimeoutMs: 30_000,
  });

  jest
    .spyOn(client, 'query')
    .mockImplementation((text: string, values: readonly unknown[] = []) => {
      statements.push({ text, values });
      const rows = answer(text);
      return Promise.resolve({ rows, rowCount: rows.length });
    });

  return { client, statements };
}

describe('the current-principal query', () => {
  it('reads the user without the stored credential', () => {
    const { client } = recordingClient();
    const statement = new ReadLayer(client).buildStatement(
      TENANT,
      'users',
      CURRENT_PRINCIPAL_USER_COLUMNS,
    );

    expect(statement.text).toBe('SELECT id, email, role FROM users WHERE tenant_id = $1');
    expect(statement.text).not.toContain('password_hash');
  });

  it('refuses a body that carries an undeclared property before it reads anything', async () => {
    const { client, statements } = recordingClient();
    const reads = new ReadLayer(client);
    const query = new CurrentPrincipalQuery(reads, new TenantStateReader(client, reads));

    const raised = await capture(() =>
      query.read(principal, { tenantId: '33333333-3333-4333-8333-333333333333' }),
    );

    expect(raised?.message).toBe('The request failed validation.');
    expect(statements).toEqual([]);
  });

  it('scopes every statement it issues by the tenant the principal names', async () => {
    const { client, statements } = recordingClient((text) => {
      if (text.startsWith('SELECT id, email, role FROM users')) {
        return [{ id: USER, email: 'ada@example.com', role: 'owner' }];
      }
      if (text.startsWith('SELECT id, name, slug, status, billing_name')) {
        return [
          {
            id: TENANT,
            name: 'Ada Analytics',
            slug: 'ada-analytics',
            status: 'active',
            billing_name: null,
            billing_address: null,
            billing_email: null,
            tax_id: null,
          },
        ];
      }
      return [
        {
          plan_code: 'free',
          status: 'active',
          current_period_start: new Date('2026-10-01T00:00:00.000Z'),
          current_period_end: new Date('2026-11-01T00:00:00.000Z'),
          cancel_at_period_end: false,
        },
      ];
    });
    const reads = new ReadLayer(client);
    const query = new CurrentPrincipalQuery(reads, new TenantStateReader(client, reads));

    const answer = await query.read(principal, {});

    expect(answer.user).toEqual({ id: USER, email: 'ada@example.com', role: 'owner' });
    expect(answer.tenant.id).toBe(TENANT);
    expect(answer.subscription.planCode).toBe('free');
    expect(answer.principal).toBe(principal);

    expect(statements).toHaveLength(3);
    for (const statement of statements) {
      expect(statement.text).toMatch(/WHERE/i);
      expect(statement.values).toContain(TENANT);
    }
  });
});

async function capture(work: () => Promise<unknown>): Promise<Error | undefined> {
  try {
    await work();
    return undefined;
  } catch (error) {
    return error as Error;
  }
}
