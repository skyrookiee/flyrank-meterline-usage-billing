import type { AiBreakdown, AiTokenDetail } from '../costing/cost-engine';
import { costAiTokens, renderUsd } from '../costing/cost-engine';
import type { PlanCatalogue, PriceSet, PublishedPricing } from '../costing/plan-catalogue';
import { planOf, publishedPricing } from '../costing/plan-catalogue';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import { periodLimits } from '../quota/plan-changes';
import { findSubscription } from '../quota/subscription';

   
                         
  
                                                                                              
                                                                                           
                                                                   
  
                                                                                                
                                                           
  
                                                                     
   

export interface StatementLine {
  readonly eventId: string;
  readonly dimension: string;
  readonly quantity: number;
                                         
  readonly costNano: number;
  readonly costUsd: string;
  readonly pricingVersion: string;
  readonly createdAt: string;
  readonly breakdown?: AiBreakdown;
}

export interface StatementDimension {
  readonly used: number;
  readonly limit: number;
                                              
  readonly costNano: number;
  readonly costUsd: string;
}

export interface StatementBody {
  readonly period: { readonly start: string; readonly end: string };
                                                
  readonly plan: { readonly code: string; readonly name: string };
  readonly dimensions: {
    readonly apiCall: StatementDimension;
    readonly aiToken: StatementDimension;
  };
  readonly lines: readonly StatementLine[];
                                                    
  readonly totalCostNano: number;
  readonly totalCostUsd: string;
  readonly pricing: PublishedPricing;
}

interface StatementEvent {
  readonly id: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly pricingVersion: string;
  readonly createdAt: Date;
  readonly detail: Record<string, unknown> | null;
}

                                                        
const EVENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'pricing_version', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
  { name: 'usage_detail', kind: 'optional_json' },
] as const satisfies readonly ReadColumn[];

export class Statement {
  constructor(
    private readonly reads: ReadLayer,
    private readonly catalogue: PlanCatalogue,
  ) {}

     
                                                   
    
                                                                                                
                                                            
     
  async forTenant(tenantId: string): Promise<StatementBody> {
    const subscription = await findSubscription(this.reads, tenantId);
    if (subscription === undefined) {
      throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
    }

    const catalogue = await this.catalogue.all();
    const plan = planOf(catalogue, subscription.planCode);
    const limits = await periodLimits(this.reads, tenantId, subscription, plan, catalogue);
    const lines = (await this.events(tenantId, subscription.periodStart)).map((event) =>
      toLine(event, plan.prices),
    );

    const apiCall = lines.filter((line) => line.dimension === 'api_call');
    const aiToken = lines.filter((line) => line.dimension === 'ai_token');
    const totalCostNano = lines.reduce((total, line) => total + line.costNano, 0);

    return {
      period: {
        start: subscription.periodStart.toISOString(),
        end: subscription.periodEnd.toISOString(),
      },
      plan: { code: plan.code, name: plan.name },
      dimensions: {
        apiCall: dimensionTotals(apiCall, limits.apiCall),
        aiToken: dimensionTotals(aiToken, limits.aiToken),
      },
      lines,
      totalCostNano,
      totalCostUsd: renderUsd(totalCostNano),
      pricing: publishedPricing(plan.prices),
    };
  }

     
                                                     
    
                                                                                              
                                                                                               
                                                                                            
     
  private async events(tenantId: string, periodStart: Date): Promise<StatementEvent[]> {
    const rows = await this.reads.listScoped(
      tenantId,
      'usage_events',
      EVENT_COLUMNS,
      { conditions: [{ column: 'period_start', value: periodStart }] },
      toEvent,
    );

    return rows.sort(byMoment);
  }
}

function toEvent(values: ReadValues<typeof EVENT_COLUMNS>): StatementEvent {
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

                                                                                
function byMoment(left: StatementEvent, right: StatementEvent): number {
  const difference = left.createdAt.getTime() - right.createdAt.getTime();
  return difference !== 0 ? difference : left.id.localeCompare(right.id);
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

function dimensionTotals(lines: readonly StatementLine[], limit: number): StatementDimension {
  const used = lines.reduce((total, line) => total + line.quantity, 0);
  const costNano = lines.reduce((total, line) => total + line.costNano, 0);

  return { used, limit, costNano, costUsd: renderUsd(costNano) };
}
