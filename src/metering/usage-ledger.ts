   
                    
  
                                                                                       
                                         
   

import { randomUUID } from 'node:crypto';
import type { Clock } from '../clock';
import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import { mapRow } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import {
  buildEvent,
  snapshotOf,
  storedSnapshot,
  toEvent,
  toTotals,
  toDimensionUsage,
  EVENT_COLUMNS,
  TOTAL_COLUMNS,
  DIMENSION_TOTAL_COLUMNS,
  PERIOD_COLUMNS,
} from './usage-ledger-rows';

export * from './usage-ledger-types';
export {
  buildEvent,
  snapshotOf,
  storedSnapshot,
  toEvent,
  toTotals,
  toDimensionUsage,
  EVENT_COLUMNS,
  TOTAL_COLUMNS,
  DIMENSION_TOTAL_COLUMNS,
  PERIOD_COLUMNS,
} from './usage-ledger-rows';
import type {
  EventPeriod,
  EventRequest,
  EventValues,
  EventIdentity,
  UsageEvent,
  WriteOutcome,
  UsageTotals,
  DimensionUsage,
} from './usage-ledger-types';

   
                    
  
                                                                                           
                                                                                         
                                                                                              
                                                                                            
         
  
                                                                                         
                                                                        
   

interface PendingEvent extends EventValues {
  readonly id: string;
  readonly tenantId: string;
  readonly idempotencyKey: string;
  readonly requestFingerprint: string;
  readonly costNano: number;
  readonly responseSnapshot: string;
  readonly createdAt: Date;
}

export class UsageLedger {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
    private readonly clock: Clock,
  ) {}

     
                      
    
                                                                                             
                                                                                         
                                    
    
                                                                                             
                                                                                             
                                                                                         
                                                               
     
  async record(
    request: EventRequest,
    response: (identity: EventIdentity) => Record<string, unknown>,
  ): Promise<WriteOutcome> {
    const period = await this.periodOf(request.tenantId);
    const values = buildEvent(request, period);
    const identity: EventIdentity = { id: randomUUID(), createdAt: this.clock.now() };

    const inserted = await this.insert({
      ...values,
      id: identity.id,
      tenantId: request.tenantId,
      idempotencyKey: request.idempotencyKey,
      requestFingerprint: request.requestFingerprint,
      costNano: request.costNano,
      responseSnapshot: snapshotOf(response(identity)),
      createdAt: identity.createdAt,
    });

    if (inserted !== undefined) {
      return { outcome: 'inserted', event: inserted };
    }

    const existing = await this.find(request.tenantId, request.idempotencyKey);
    if (existing === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The usage event could not be recorded.');
    }
    return { outcome: 'already present', event: existing };
  }

                                                                                
  async find(tenantId: string, idempotencyKey: string): Promise<UsageEvent | undefined> {
    const events = await this.reads.listScoped(
      tenantId,
      'usage_events',
      EVENT_COLUMNS,
      { conditions: [{ column: 'idempotency_key', value: idempotencyKey }] },
      toEvent,
    );
    return events[0];
  }

                                                                         
  async committedUsage(
    tenantId: string,
    dimension: string,
    periodStart: Date,
  ): Promise<UsageTotals> {
    const totals = await this.reads.listScoped(
      tenantId,
      'usage_events',
      TOTAL_COLUMNS,
      {
        conditions: [
          { column: 'usage_dimension', value: dimension },
          { column: 'period_start', value: periodStart },
        ],
      },
      toTotals,
    );
    return totals[0] ?? { quantity: 0, costNano: 0 };
  }

                                                                           
  async periodUsage(tenantId: string, periodStart: Date): Promise<DimensionUsage[]> {
    return this.reads.listScoped(
      tenantId,
      'usage_events',
      DIMENSION_TOTAL_COLUMNS,
      {
        conditions: [{ column: 'period_start', value: periodStart }],
        groupBy: ['usage_dimension'],
      },
      toDimensionUsage,
    );
  }

     
                                                         
    
                                                                                         
                                                                                       
                                                    
     
  async eventsOf(tenantId: string, periodStart: Date): Promise<readonly UsageEvent[]> {
    const rows = await this.reads.listScoped(
      tenantId,
      'usage_events',
      EVENT_COLUMNS,
      { conditions: [{ column: 'period_start', value: periodStart }] },
      toEvent,
    );

    return [...rows].sort((left, right) => {
      const difference = left.createdAt.getTime() - right.createdAt.getTime();
      return difference !== 0 ? difference : left.id.localeCompare(right.id);
    });
  }

     
                                       
    
                                                                                      
                                                                                          
                                                                                   
     
  private async insert(event: PendingEvent): Promise<UsageEvent | undefined> {
    const names = EVENT_COLUMNS.map((column) => column.name).join(', ');
    const placeholders = EVENT_COLUMNS.map((_, index) => `$${index + 1}`).join(', ');

    const answer = await this.database.query(
      `INSERT INTO usage_events (${names})
       VALUES (${placeholders})
       ON CONFLICT (tenant_id, idempotency_key) DO NOTHING
       RETURNING ${names}`,
      [
        event.id,
        event.tenantId,
        event.idempotencyKey,
        event.requestFingerprint,
        event.usageDimension,
        event.usageType,
        event.quantity,
        event.costNano,
        event.periodStart,
        event.periodEnd,
        event.usageDetail,
        storedSnapshot(event.responseSnapshot),
        event.provider,
        event.providerRequestId,
        event.pricingVersion,
        event.createdAt,
      ],
    );

    const row = answer.rows[0];
    return row === undefined ? undefined : mapRow(row, EVENT_COLUMNS, toEvent);
  }

                                                              
  private async periodOf(tenantId: string): Promise<EventPeriod> {
    const periods = await this.reads.listScoped(
      tenantId,
      'subscriptions',
      PERIOD_COLUMNS,
      {},
      (values) => ({ start: values.current_period_start, end: values.current_period_end }),
    );

    const period = periods[0];
    if (period === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The usage event could not be recorded.');
    }
    return period;
  }
}
