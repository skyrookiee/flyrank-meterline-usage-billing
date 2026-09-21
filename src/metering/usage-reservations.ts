import type { Clock } from '../clock';
import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { BillableRequest } from '../quota/admission';
import { reservationFor } from '../quota/admission';

   
                         
  
                                                                                        
                                                                                    
                                                                                         
                                                       
  
                                                                                          
                                                                                        
                                                     
   

export interface ReservationUsage {
  readonly apiCall: number;
  readonly aiToken: number;
  readonly costNano: number;
}

export const NO_RESERVATIONS: ReservationUsage = { apiCall: 0, aiToken: 0, costNano: 0 };

const RESERVATION_COLUMNS = [
  { name: 'api_call_quantity', kind: 'integer' },
  { name: 'ai_token_quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'expires_at', kind: 'timestamp' },
] as const;

export class UsageReservations {
  constructor(
    private readonly database: Pick<DatabaseClient, 'query'>,
    private readonly reads: Pick<ReadLayer, 'listScoped'>,
    private readonly clock: Clock,
    private readonly ttlSeconds: number,
    private readonly outputTokenBudget: number,
  ) {}

                                                                
  async active(tenantId: string, periodStart: Date): Promise<ReservationUsage> {
    const rows = await this.reads.listScoped(
      tenantId,
      'usage_reservations',
      RESERVATION_COLUMNS,
      { conditions: [{ column: 'period_start', value: periodStart }] },
      (values) => ({
        apiCall: values.api_call_quantity,
        aiToken: values.ai_token_quantity,
        costNano: values.cost_nano,
        expiresAt: values.expires_at,
      }),
    );

    const now = this.clock.now().getTime();
    return rows.reduce<ReservationUsage>(
      (total, row) =>
        row.expiresAt.getTime() > now
          ? {
              apiCall: total.apiCall + row.apiCall,
              aiToken: total.aiToken + row.aiToken,
              costNano: total.costNano + row.costNano,
            }
          : total,
      NO_RESERVATIONS,
    );
  }

     
                                                             
    
                                                                                         
                                                                                          
                           
     
  async hold(
    tenantId: string,
    idempotencyKey: string,
    request: BillableRequest,
    periodStart: Date,
  ): Promise<void> {
    const reservation = reservationFor(request, this.outputTokenBudget);
    const costNano = request.kind === 'ai_token' ? request.reservedCostNano : 0;
    const expiresAt = new Date(this.clock.now().getTime() + this.ttlSeconds * 1000);

    await this.database.query(
      `INSERT INTO usage_reservations (
         tenant_id, idempotency_key, api_call_quantity, ai_token_quantity, cost_nano,
         period_start, expires_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (tenant_id, idempotency_key)
       DO UPDATE SET expires_at = EXCLUDED.expires_at`,
      [
        tenantId,
        idempotencyKey,
        reservation.apiCall,
        reservation.aiToken,
        costNano,
        periodStart,
        expiresAt,
      ],
    );
  }

                                                                                                 
  async release(tenantId: string, idempotencyKey: string): Promise<void> {
    await this.database.query(
      'DELETE FROM usage_reservations WHERE idempotency_key = $1 AND tenant_id = $2',
      [idempotencyKey, tenantId],
    );
  }

                                                          
  async sweepExpired(): Promise<number> {
    const answer = await this.database.query(
      'DELETE FROM usage_reservations WHERE expires_at <= $1',
      [this.clock.now()],
    );
    return answer.rowCount;
  }
}
