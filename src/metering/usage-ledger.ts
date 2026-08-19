import { randomUUID } from 'node:crypto';
import type { Clock } from '../clock';
import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import type { UsageDimension } from '../errors/catalogue';

   
                    
  
                                                                                           
                                                                                         
                                                                                              
                                                                                            
         
  
                                                                                         
                                                                        
   

export interface EventPeriod {
  readonly start: Date;
  readonly end: Date;
}

export interface EventRequest {
  readonly tenantId: string;
  readonly idempotencyKey: string;
  readonly requestFingerprint: string;
  readonly costNano: number;
  readonly pricingVersion: string;
  readonly dimension: UsageDimension;
  readonly quantity: number;
  readonly provider: string;
                                                                     
  readonly providerRequestId: string | null;
  readonly usageDetail: Record<string, unknown> | null;
}

export interface EventValues {
  readonly usageDimension: string;
  readonly usageType: string;
  readonly quantity: number;
  readonly provider: string;
  readonly providerRequestId: string | null;
  readonly pricingVersion: string;
  readonly usageDetail: Record<string, unknown> | null;
  readonly periodStart: Date;
  readonly periodEnd: Date;
}

export interface EventIdentity {
  readonly id: string;
  readonly createdAt: Date;
}

export interface UsageEvent {
  readonly id: string;
  readonly tenantId: string;
  readonly idempotencyKey: string;
  readonly requestFingerprint: string;
  readonly usageDimension: string;
  readonly usageType: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly usageDetail: Record<string, unknown> | null;
  readonly responseSnapshot: string;
  readonly provider: string;
  readonly providerRequestId: string | null;
  readonly pricingVersion: string;
  readonly createdAt: Date;
}

export type WriteOutcome =
  | { readonly outcome: 'inserted'; readonly event: UsageEvent }
  | { readonly outcome: 'already present'; readonly event: UsageEvent };

export interface UsageTotals {
  readonly quantity: number;
  readonly costNano: number;
}

export interface DimensionUsage extends UsageTotals {
  readonly dimension: string;
}

const EVENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'idempotency_key', kind: 'text' },
  { name: 'request_fingerprint', kind: 'text' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'usage_type', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'period_start', kind: 'timestamp' },
  { name: 'period_end', kind: 'timestamp' },
  { name: 'usage_detail', kind: 'optional_json' },
  { name: 'response_snapshot', kind: 'text' },
  { name: 'provider', kind: 'text' },
  { name: 'provider_request_id', kind: 'optional_text' },
  { name: 'pricing_version', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

const TOTAL_COLUMNS = [
  { name: 'quantity', kind: 'integer', aggregate: 'sum' },
  { name: 'cost_nano', kind: 'amount', aggregate: 'sum' },
] as const satisfies readonly ReadColumn[];

const DIMENSION_TOTAL_COLUMNS = [
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer', aggregate: 'sum' },
  { name: 'cost_nano', kind: 'amount', aggregate: 'sum' },
] as const satisfies readonly ReadColumn[];

                                                          
const PERIOD_COLUMNS = [
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

interface PendingEvent extends EventValues {
  readonly id: string;
  readonly tenantId: string;
  readonly idempotencyKey: string;
  readonly requestFingerprint: string;
  readonly costNano: number;
  readonly responseSnapshot: string;
  readonly createdAt: Date;
}

   
                               
  
                                                                                             
                                                                                                 
                          
   
export function buildEvent(request: EventRequest, period: EventPeriod): EventValues {
  return {
    usageDimension: request.dimension,
    usageType: request.dimension,
    quantity: request.quantity,
    provider: request.provider,
    providerRequestId: request.providerRequestId,
    pricingVersion: request.pricingVersion,
    usageDetail: request.usageDetail,
    periodStart: period.start,
    periodEnd: period.end,
  };
}

   
                                                
  
                                                                                       
                                                                 
   
export function snapshotOf(response: Record<string, unknown>): string {
  return JSON.stringify(response);
}

   
                                      
  
                                                                                          
                                                                                           
                                                                                              
                                                                                           
            
   
function storedSnapshot(snapshot: string): string {
  return JSON.stringify(snapshot);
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

function toEvent(values: ReadValues<typeof EVENT_COLUMNS>): UsageEvent {
  return {
    id: values.id,
    tenantId: values.tenant_id,
    idempotencyKey: values.idempotency_key,
    requestFingerprint: values.request_fingerprint,
    usageDimension: values.usage_dimension,
    usageType: values.usage_type,
    quantity: values.quantity,
    costNano: values.cost_nano,
    periodStart: values.period_start,
    periodEnd: values.period_end,
    usageDetail: values.usage_detail,
    responseSnapshot: values.response_snapshot,
    provider: values.provider,
    providerRequestId: values.provider_request_id,
    pricingVersion: values.pricing_version,
    createdAt: values.created_at,
  };
}

function toTotals(values: ReadValues<typeof TOTAL_COLUMNS>): UsageTotals {
  return { quantity: values.quantity, costNano: values.cost_nano };
}

function toDimensionUsage(values: ReadValues<typeof DIMENSION_TOTAL_COLUMNS>): DimensionUsage {
  return {
    dimension: values.usage_dimension,
    quantity: values.quantity,
    costNano: values.cost_nano,
  };
}
