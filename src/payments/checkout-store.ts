import type { DatabaseClient } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';

   
                                           
  
                                                                                      
                                                                                    
                                                                                      
                  
   

const SESSION_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'provider_session_id', kind: 'text' },
  { name: 'checkout_url', kind: 'text' },
  { name: 'request_hash', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
  { name: 'expires_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export interface CheckoutSessionRow {
  readonly id: string;
  readonly providerSessionId: string;
  readonly checkoutUrl: string;
  readonly requestHash: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export class CheckoutStore {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

                                                         
  async find(tenantId: string, idempotencyKey: string): Promise<CheckoutSessionRow | undefined> {
    const found = await this.reads.listScoped(
      tenantId,
      'checkout_sessions',
      SESSION_COLUMNS,
      { conditions: [{ column: 'idempotency_key', value: idempotencyKey }] },
      toSession,
    );
    return found[0];
  }

     
                                           
    
                                                                                      
                                                                                   
                      
     
  async write(
    tenantId: string,
    idempotencyKey: string,
    requestHash: string,
    providerSessionId: string,
    checkoutUrl: string,
    expiresAt: Date,
  ): Promise<CheckoutSessionRow | undefined> {
    const answer = await this.database.query(
      `INSERT INTO checkout_sessions (
         tenant_id, idempotency_key, request_hash, provider_session_id, checkout_url, expires_at
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (tenant_id, idempotency_key) DO NOTHING
       RETURNING ${SESSION_COLUMNS.map((column) => column.name).join(', ')}`,
      [tenantId, idempotencyKey, requestHash, providerSessionId, checkoutUrl, expiresAt],
    );

    const row = answer.rows[0];
    return row === undefined ? undefined : mapRow(row, SESSION_COLUMNS, toSession);
  }
}

function toSession(values: ReadValues<typeof SESSION_COLUMNS>): CheckoutSessionRow {
  return {
    id: values.id,
    providerSessionId: values.provider_session_id,
    checkoutUrl: values.checkout_url,
    requestHash: values.request_hash,
    createdAt: values.created_at,
    expiresAt: values.expires_at,
  };
}
