   
                                                   
  
                                                                                           
                                                                                         
                                                 
  
                                                                                            
                                                                                         
                                                            
   

import type { AiBreakdown, AiTokenDetail } from '../costing/cost-engine';
import type { PriceSet } from '../costing/plan-catalogue';
import { costAiTokens, renderUsd } from '../costing/cost-engine';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import { pageSizeOf } from '../http/page-size';
import type { StatementLine } from './statement-types';

                                                     
const LINE_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'pricing_version', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
  { name: 'usage_detail', kind: 'optional_json' },
] as const satisfies readonly ReadColumn[];

interface StatementEvent {
  readonly id: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly pricingVersion: string;
  readonly createdAt: Date;
  readonly detail: Record<string, unknown> | null;
}

                                      
export interface StatementPage {
  readonly lines: readonly StatementLine[];
                                                                
  readonly nextCursor?: string;
                                                            
  readonly hasMore: boolean;
}

interface CursorTuple {
  readonly createdAt: string;
  readonly id: string;
}

                                                                          
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class StatementLines {
  constructor(private readonly reads: ReadLayer) {}

     
                                    
    
                                                                                           
                                                       
     
  async page(
    tenantId: string,
    periodStart: Date,
    dimension: string | undefined,
    prices: PriceSet,
    query: { readonly limit?: unknown; readonly cursor?: unknown },
  ): Promise<StatementPage> {
    const size = pageSizeOf(query.limit);
    const cursor = cursorOf(query.cursor);

    const rows = await this.reads.listPage(
      tenantId,
      'usage_events',
      LINE_COLUMNS,
      {
        orderColumn: 'created_at',
        tieColumn: 'id',
        limit: size + 1,
        ascending: true,
        ...(cursor === undefined
          ? {}
          : { after: { order: new Date(cursor.createdAt), tie: cursor.id } }),
        conditions: [
          { column: 'period_start', value: periodStart },
          ...(dimension === undefined ? [] : [{ column: 'usage_dimension', value: dimension }]),
        ],
      },
      toEvent,
    );

    const held = rows.slice(0, size);
    const lines = held.map((event) => toLine(event, prices));
    const last = held.at(-1);

    return {
      lines,
      ...(rows.length > size && last !== undefined ? { nextCursor: encodeCursor(last) } : {}),
      hasMore: rows.length > size,
    };
  }
}

function toEvent(values: ReadValues<typeof LINE_COLUMNS>): StatementEvent {
  return {
    id: values.id,
    dimension: values.usage_dimension,
    quantity: values.quantity,
    costNano: values.cost_nano,
    pricingVersion: values.pricing_version,
    createdAt: values.created_at,
    detail: values.usage_detail,
  };
}

function toLine(event: StatementEvent, prices: PriceSet): StatementLine {
  const breakdown = event.dimension === 'ai_token' ? breakdownOf(event.detail, prices) : undefined;

  return {
    eventId: event.id,
    dimension: event.dimension,
    quantity: event.quantity,
    costNano: event.costNano,
    costUsd: renderUsd(event.costNano),
    pricingVersion: event.pricingVersion,
    createdAt: event.createdAt.toISOString(),
    ...(breakdown === undefined ? {} : { breakdown }),
  };
}

   
                                                
  
                                                                                         
                                                                                          
   
function breakdownOf(
  detail: Record<string, unknown> | null,
  prices: PriceSet,
): AiBreakdown | undefined {
  if (detail === null) {
    return undefined;
  }
  return costAiTokens(tokensOf(detail), prices).breakdown;
}

function tokensOf(detail: Record<string, unknown>): AiTokenDetail {
  return {
    inputTokens: numberOf(detail['inputTokens']),
    cachedInputTokens: numberOf(detail['cachedInputTokens']),
    outputTokens: numberOf(detail['outputTokens']),
    ...(typeof detail['reasoningTokens'] === 'number'
      ? { reasoningTokens: detail['reasoningTokens'] }
      : {}),
  };
}

function numberOf(value: unknown): number {
  if (typeof value !== 'number') {
    throw new ServiceError('INTERNAL_ERROR', 'The usage detail could not be read.');
  }
  return value;
}

                                                                        
function encodeCursor(event: StatementEvent): string {
  const tuple: CursorTuple = { createdAt: event.createdAt.toISOString(), id: event.id };
  return Buffer.from(JSON.stringify(tuple), 'utf8').toString('base64url');
}

                                                                                       
function cursorOf(raw: unknown): CursorTuple | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (typeof raw !== 'string') {
    throw invalidCursor('The cursor could not be decoded.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw invalidCursor('The cursor could not be decoded.');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw invalidCursor('The cursor does not carry the ordering tuple.');
  }

  const tuple = parsed as { readonly createdAt?: unknown; readonly id?: unknown };
  if (typeof tuple.createdAt !== 'string' || typeof tuple.id !== 'string') {
    throw invalidCursor('The cursor does not carry the ordering tuple.');
  }
  const createdAt = new Date(tuple.createdAt);
  if (Number.isNaN(createdAt.getTime()) || !UUID.test(tuple.id)) {
    throw invalidCursor('The cursor does not carry the ordering tuple.');
  }
  return { createdAt: createdAt.toISOString(), id: tuple.id };
}

                                                      
function invalidCursor(reason: string): ServiceError {
  return new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
    fields: [{ field: 'cursor', reason }],
  });
}
