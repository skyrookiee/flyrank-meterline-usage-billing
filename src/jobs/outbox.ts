import { createHmac } from 'node:crypto';
import type { Clock } from '../clock';
import type { DatabaseClient } from '../database/database-client';

   
              
  
                                                                                       
                                                                                      
                                                                                     
                                                                       
   

                                
export interface OutboxMessage {
  readonly id: string;
  readonly tenantId: string | null;
  readonly kind: string;
  readonly payload: Record<string, unknown>;
  readonly attempts: number;
}

                                                   
export interface OutboxSender {
  send(message: OutboxMessage): Promise<boolean>;
}

export class OutboxStore {
  constructor(
    private readonly database: DatabaseClient,
    private readonly clock: Clock,
  ) {}

     
                                   
    
                                                                                       
                                  
     
  async enqueue(
    transaction: {
      query: (text: string, values?: readonly unknown[]) => Promise<{ rowCount: number }>;
    },
    tenantId: string | null,
    kind: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await transaction.query(
      `INSERT INTO outbox (tenant_id, kind, payload, status, attempts, next_attempt_at)
       VALUES ($1, $2, $3, 'pending', 0, now())`,
      [tenantId, kind, JSON.stringify(payload)],
    );
  }

                                              
  async due(limit = 50): Promise<readonly OutboxMessage[]> {
    const answer = await this.database.query(
      `SELECT id, tenant_id, kind, payload, attempts
         FROM outbox
        WHERE status = 'pending' AND next_attempt_at <= now()
        ORDER BY next_attempt_at, id
        LIMIT $1`,
      [limit],
    );

    return answer.rows.map((row) => ({
      id: String(row['id']),
      tenantId: textOf(row['tenant_id']),
      kind: String(row['kind']),
      payload: (row['payload'] ?? {}) as Record<string, unknown>,
      attempts: Number(row['attempts'] ?? 0),
    }));
  }

                                         
  async markSent(id: string): Promise<void> {
    await this.database.query(
      `UPDATE outbox SET status = 'sent', delivered_at = now(), attempts = attempts + 1
        WHERE id = $1`,
      [id],
    );
  }

                                                                         
  async markFailed(id: string, reason: string, waitMs: number): Promise<void> {
    await this.database.query(
      `UPDATE outbox
          SET status = 'pending', attempts = attempts + 1, last_error = $2,
              next_attempt_at = now() + ($3 || ' milliseconds')::interval
        WHERE id = $1`,
      [id, reason.slice(0, 500), String(waitMs)],
    );
  }

                                                                                
  async markSkipped(id: string, reason: string): Promise<void> {
    await this.database.query(
      `UPDATE outbox SET status = 'skipped', last_error = $2 WHERE id = $1`,
      [id, reason.slice(0, 500)],
    );
  }

  now(): Date {
    return this.clock.now();
  }
}

                                                       
function textOf(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

   
                                                
                                                                                      
                                         
   
export class WebhookOutboxSender implements OutboxSender {
  constructor(
    private readonly url: string,
    private readonly secret: string,
    private readonly timeoutMs: number,
  ) {}

  async send(message: OutboxMessage): Promise<boolean> {
    const body = JSON.stringify({
      id: message.id,
      kind: message.kind,
      tenantId: message.tenantId,
      payload: message.payload,
      sentAt: new Date().toISOString(),
    });
    const signature = createHmac('sha256', this.secret).update(body).digest('hex');

    try {
      const answer = await fetch(this.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Meterline-Signature': `sha256=${signature}`,
          'X-Meterline-Delivery': message.id,
        },
        body,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      return answer.ok;
    } catch {
      return false;
    }
  }
}
