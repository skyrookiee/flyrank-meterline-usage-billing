   
                           
  
                                                                                             
                                                                                               
                                                                              
  
                                                                                               
                                                                                    
   

import { renderUsd } from '../costing/cost-engine';
import type { PageBoundary, ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import { pageSizeOf } from '../http/page-size';

export const LISTING_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'period_start', kind: 'timestamp' },
  { name: 'period_end', kind: 'timestamp' },
  { name: 'idempotency_key', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export interface UsageEventItem {
  readonly id: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly costUsd: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly idempotencyKey: string;
  readonly createdAt: string;
}

                                       
export interface UsageEventPage {
  readonly items: readonly UsageEventItem[];
                                                                
  readonly nextCursor: string | undefined;
                                                             
  readonly hasMore: boolean;
}

export interface ListingQuery {
  readonly limit?: unknown;
  readonly cursor?: unknown;
}

interface CursorTuple {
  readonly createdAt: string;
  readonly id: string;
}

                                                                          
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class UsageListing {
  constructor(private readonly reads: ReadLayer) {}

     
                                                       
    
                                                                                             
                                                        
     
  async page(tenantId: string, query: ListingQuery): Promise<UsageEventPage> {
    const size = pageSizeOf(query.limit);
    const cursor = cursorOf(query.cursor);

    const rows = await this.reads.listPage(
      tenantId,
      'usage_events',
      LISTING_COLUMNS,
      boundaryOf(cursor, size + 1),
      toItem,
    );

    const items = rows.slice(0, size);
    const last = items.at(-1);
    return {
      items,
      nextCursor: rows.length > size && last !== undefined ? encodeCursor(last) : undefined,
      hasMore: rows.length > size,
    };
  }

     
                                                       
    
                                                                                             
                                                                                               
                                                                                              
                                                                                            
     
  async one(tenantId: string, eventId: string): Promise<UsageEventItem> {
    const identifier = requireEventIdentifier(eventId);

    const found = await this.reads.listScoped(
      tenantId,
      'usage_events',
      LISTING_COLUMNS,
      { conditions: [{ column: 'id', value: identifier }] },
      toItem,
    );

    const item = found[0];
    if (item === undefined) {
      throw new ServiceError('NOT_FOUND', 'The usage event was not found.');
    }
    return item;
  }
}

                                                                                              
function boundaryOf(cursor: CursorTuple | undefined, limit: number): PageBoundary {
  if (cursor === undefined) {
    return { orderColumn: 'created_at', tieColumn: 'id', limit };
  }
  return {
    orderColumn: 'created_at',
    tieColumn: 'id',
    after: { order: new Date(cursor.createdAt), tie: cursor.id },
    limit,
  };
}

function toItem(values: ReadValues<typeof LISTING_COLUMNS>): UsageEventItem {
  return {
    id: values.id,
    dimension: values.usage_dimension,
    quantity: values.quantity,
    costNano: values.cost_nano,
    costUsd: renderUsd(values.cost_nano),
    periodStart: values.period_start.toISOString(),
    periodEnd: values.period_end.toISOString(),
    idempotencyKey: values.idempotency_key,
    createdAt: values.created_at.toISOString(),
  };
}

                                                                        
function encodeCursor(item: UsageEventItem): string {
  const tuple: CursorTuple = { createdAt: item.createdAt, id: item.id };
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

   
                                            
  
                                                                                               
                                                                                           
   
function requireEventIdentifier(eventId: string): string {
  if (!UUID.test(eventId)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'eventId', reason: 'The event identifier must be a UUID.' }],
    });
  }
  return eventId;
}
