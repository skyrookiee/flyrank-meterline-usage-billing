import type { DatabaseClient, Transaction } from '../database/database-client';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';

   
                              
  
                                                                                      
                                                                                          
                                                                                         
                         
   

export type AuditActorType =
  'owner' | 'member' | 'service' | 'api_key' | 'provider' | 'system' | 'platform_admin';

                               
export interface AuditEntry {
                                                              
  readonly tenantId?: string | null;
  readonly actorType: AuditActorType;
                                                       
  readonly actorId?: string | null;
  readonly action: string;
  readonly targetType: string;
                                                            
  readonly targetId?: string | null;
                                                
  readonly before?: Record<string, unknown> | null;
                                               
  readonly after?: Record<string, unknown> | null;
                                                                    
  readonly requestId?: string | null;
}

export interface AuditRow {
  readonly id: string;
  readonly tenantId: string | null;
  readonly actorType: string;
  readonly actorId: string | null;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly before: Record<string, unknown> | null;
  readonly after: Record<string, unknown> | null;
  readonly requestId: string | null;
  readonly createdAt: Date;
}

const AUDIT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'optional_text' },
  { name: 'actor_type', kind: 'text' },
  { name: 'actor_id', kind: 'optional_text' },
  { name: 'action', kind: 'text' },
  { name: 'target_type', kind: 'text' },
  { name: 'target_id', kind: 'optional_text' },
  { name: 'before', kind: 'optional_json' },
  { name: 'after', kind: 'optional_json' },
  { name: 'request_id', kind: 'optional_text' },
  { name: 'created_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export class AuditStore {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

     
                           
    
                                                                                         
                                                                                       
             
     
  async record(entry: AuditEntry): Promise<void> {
    await this.write(this.database, entry);
  }

                                                                
  async recordIn(transaction: Pick<Transaction, 'query'>, entry: AuditEntry): Promise<void> {
    await this.write(transaction, entry);
  }

  private async write(connection: Pick<Transaction, 'query'>, entry: AuditEntry): Promise<void> {
    await connection.query(
      `INSERT INTO audit_events (
         tenant_id, actor_type, actor_id, action, target_type, target_id, before, after, request_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        entry.tenantId ?? null,
        entry.actorType,
        entry.actorId ?? null,
        entry.action,
        entry.targetType,
        entry.targetId ?? null,
        entry.before === undefined || entry.before === null ? null : JSON.stringify(entry.before),
        entry.after === undefined || entry.after === null ? null : JSON.stringify(entry.after),
        entry.requestId ?? null,
      ],
    );
  }

                                            
  async list(tenantId: string, limit: number): Promise<readonly AuditRow[]> {
    return this.reads.listPage(
      tenantId,
      'audit_events',
      AUDIT_COLUMNS,
      { orderColumn: 'created_at', tieColumn: 'id', limit },
      toRow,
    );
  }
}

function toRow(values: ReadValues<typeof AUDIT_COLUMNS>): AuditRow {
  return {
    id: values.id,
    tenantId: values.tenant_id,
    actorType: values.actor_type,
    actorId: values.actor_id,
    action: values.action,
    targetType: values.target_type,
    targetId: values.target_id,
    before: values.before,
    after: values.after,
    requestId: values.request_id,
    createdAt: values.created_at,
  };
}
