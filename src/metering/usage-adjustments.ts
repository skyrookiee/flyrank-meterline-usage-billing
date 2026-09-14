import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { mapRow } from '../database/row-mapper';
import type { DimensionUsage } from './usage-ledger-types';

   
                                       
  
                                                                                       
                                                                                   
  
                                                                                  
                                                                                     
                                        
   

const ADJUSTMENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'event_id', kind: 'uuid' },
  { name: 'dimension', kind: 'text' },
  { name: 'period_start', kind: 'timestamp' },
  { name: 'quantity_delta', kind: 'amount' },
  { name: 'cost_nano_delta', kind: 'amount' },
  { name: 'reason', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

const EVENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'period_start', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export interface UsageAdjustment {
  readonly id: string;
  readonly eventId: string;
  readonly dimension: string;
  readonly periodStart: Date;
                                            
  readonly quantityDelta: number;
                                                      
  readonly costNanoDelta: number;
  readonly reason: string;
  readonly createdAt: Date;
}

                                      
export interface CorrectionRequest {
  readonly eventId: string;
                                            
  readonly quantityDelta: number;
                                                      
  readonly costNanoDelta: number;
  readonly reason: string;
  readonly actorId: string | null;
}

export class UsageAdjustments {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

     
                                                             
    
                                                                                       
                                                                         
     
  async ofPeriod(tenantId: string, periodStart: Date): Promise<readonly UsageAdjustment[]> {
    return this.reads.listPage(
      tenantId,
      'usage_adjustments',
      ADJUSTMENT_COLUMNS,
      {
        orderColumn: 'created_at',
        tieColumn: 'id',
        ascending: true,
        limit: 1000,
        conditions: [{ column: 'period_start', value: periodStart }],
      },
      toAdjustment,
    );
  }

     
                          
    
                                                                                      
                                                                               
     
  async record(tenantId: string, request: CorrectionRequest): Promise<UsageAdjustment | undefined> {
    const event = await this.eventOf(tenantId, request.eventId);
    if (event === undefined) {
      return undefined;
    }

    const answer = await this.database.query(
      `INSERT INTO usage_adjustments (
         tenant_id, event_id, dimension, period_start, quantity_delta, cost_nano_delta,
         reason, actor_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, event_id, dimension, period_start, quantity_delta, cost_nano_delta, reason,
                created_at`,
      [
        tenantId,
        request.eventId,
        event.dimension,
        event.periodStart,
        request.quantityDelta,
        request.costNanoDelta,
        request.reason,
        request.actorId,
      ],
    );

    const row = answer.rows[0];
    return row === undefined ? undefined : mapRow(row, ADJUSTMENT_COLUMNS, toAdjustment);
  }

  private async eventOf(
    tenantId: string,
    eventId: string,
  ): Promise<{ readonly dimension: string; readonly periodStart: Date } | undefined> {
    const found = await this.reads.listScoped(
      tenantId,
      'usage_events',
      EVENT_COLUMNS,
      { conditions: [{ column: 'id', value: eventId }] },
      toEvent,
    );

    return found[0];
  }
}

   
                                    
  
                                                                                        
                                                           
   
export function adjustmentRows(adjustments: readonly UsageAdjustment[]): readonly DimensionUsage[] {
  return adjustments.map((adjustment) => ({
    dimension: adjustment.dimension,
    quantity: adjustment.quantityDelta,
    costNano: adjustment.costNanoDelta,
  }));
}

function toAdjustment(values: ReadValues<typeof ADJUSTMENT_COLUMNS>): UsageAdjustment {
  return {
    id: values.id,
    eventId: values.event_id,
    dimension: values.dimension,
    periodStart: values.period_start,
    quantityDelta: values.quantity_delta,
    costNanoDelta: values.cost_nano_delta,
    reason: values.reason,
    createdAt: values.created_at,
  };
}

function toEvent(values: ReadValues<typeof EVENT_COLUMNS>): {
  readonly dimension: string;
  readonly periodStart: Date;
} {
  return {
    dimension: values.usage_dimension,
    periodStart: values.period_start,
  };
}
