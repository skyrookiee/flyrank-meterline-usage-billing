import type { Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import type { RegisteredSubscription } from './registration';

   
                                            
  
                                                                                             
                                                                                         
                                                                                               
                                                                         
   

export interface TenantRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly status: string;
                                                         
  readonly billingName?: string;
                                                                                
  readonly billingAddress?: readonly string[];
  readonly billingEmail?: string;
                                     
  readonly taxId?: string;
}

                                    
export interface TenantState {
  readonly tenant: TenantRow;
  readonly subscription: RegisteredSubscription;
}

const TENANT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'name', kind: 'text' },
  { name: 'slug', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'billing_name', kind: 'optional_text' },
  { name: 'billing_address', kind: 'optional_json' },
  { name: 'billing_email', kind: 'optional_text' },
  { name: 'tax_id', kind: 'optional_text' },
] as const satisfies readonly ReadColumn[];

const SUBSCRIPTION_COLUMNS = [
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
  { name: 'cancel_at_period_end', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

export class TenantStateReader {
  constructor(
    private readonly database: Pick<Transaction, 'query'>,
    private readonly reads: Pick<ReadLayer, 'list'>,
  ) {}

  async read(tenantId: string): Promise<TenantState> {
    const tenant = await this.readTenant(tenantId);
    const subscription = await this.readSubscription(tenantId);
    return { tenant, subscription };
  }

  private async readTenant(tenantId: string): Promise<TenantRow> {
    const answer = await this.database.query(
      `SELECT id, name, slug, status, billing_name, billing_address, billing_email, tax_id
         FROM tenants WHERE id = $1`,
      [tenantId],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The tenant could not be read.');
    }

    return mapRow(row, TENANT_COLUMNS, (values) => ({
      id: values.id,
      name: values.name,
      slug: values.slug,
      status: values.status,
      ...(values.billing_name === null ? {} : { billingName: values.billing_name }),
      ...(values.billing_address === null
        ? {}
        : { billingAddress: addressLines(values.billing_address) }),
      ...(values.billing_email === null ? {} : { billingEmail: values.billing_email }),
      ...(values.tax_id === null ? {} : { taxId: values.tax_id }),
    }));
  }

  private async readSubscription(tenantId: string): Promise<RegisteredSubscription> {
    const rows = await this.reads.list(
      tenantId,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      (values) => ({
        planCode: values.plan_code,
        status: values.status,
        currentPeriodStart: values.current_period_start.toISOString(),
        currentPeriodEnd: values.current_period_end.toISOString(),
        cancelAtPeriodEnd: values.cancel_at_period_end,
      }),
    );

    const subscription = rows[0];
    if (subscription === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The subscription could not be read.');
    }

    return subscription;
  }
}

function addressLines(value: Record<string, unknown>): readonly string[] {
  const lines = value['lines'];
  if (!Array.isArray(lines)) {
    return [];
  }
  return lines.filter((line): line is string => typeof line === 'string' && line.trim() !== '');
}
