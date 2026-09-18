import { renderUsd } from '../costing/cost-engine';
import type { PlanCatalogue, PublishedPricing } from '../costing/plan-catalogue';
import { planOf, publishedPricing } from '../costing/plan-catalogue';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import type { TenantStateReader } from '../identity/tenant-state';
import type { UsageLedger } from '../metering/usage-ledger';
import { adjustmentRows } from '../metering/usage-adjustments';
import type { UsageAdjustments } from '../metering/usage-adjustments';
import { periodLimits } from '../quota/plan-changes';
import { findSubscription } from '../quota/subscription';
import { REPORT_CURRENCY, REPORT_SCHEMA_VERSION, percentUsed, periodCode } from './report-envelope';
import type { StatementLines } from './statement-lines';
import type { StatementBody, StatementQuery } from './statement-types';
import { additionalChargesOf, resolvePeriod, boundsOf, summarise } from './usage-report-terms';
import type { PeriodBounds } from './usage-report-types';

export * from './statement-types';

   
                         
  
                                                                                              
                                                                                           
                                                                   
  
                                                                                                
                                                           
  
                                                                     
   
export class Statement {
  constructor(
    private readonly reads: ReadLayer,
    private readonly catalogue: PlanCatalogue,
    private readonly ledger: UsageLedger,
    private readonly lines: StatementLines,
    private readonly tenants: TenantStateReader,
    private readonly adjustments: Pick<UsageAdjustments, 'ofPeriod'>,
  ) {}

     
                                           
    
                                                                                                
                                                            
     
  async forTenant(tenantId: string, query: StatementQuery): Promise<StatementBody> {
    const subscription = await findSubscription(this.reads, tenantId);
    if (subscription === undefined) {
      throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
    }

    const resolution = resolvePeriod(
      query.period,
      boundsOf(subscription),
      await this.heldPeriods(tenantId),
    );
    if (resolution.kind === 'invalid') {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'period', reason: 'The period is not the start of a period.' }],
      });
    }
    if (resolution.kind === 'unknown') {
      throw new ServiceError('NOT_FOUND', 'The period was not found.');
    }

    const period = resolution.period;
    const catalogue = await this.catalogue.all();
    const plan = planOf(catalogue, subscription.planCode);
    const limits = await periodLimits(this.reads, tenantId, subscription, plan, catalogue);
    const dimension = dimensionOf(query.dimension);

    const page = await this.lines.page(tenantId, period.start, dimension, plan.prices, {
      limit: query.limit,
      cursor: query.cursor,
    });

                                                                                          
                                                                                       
                                                                                      
                  
    const corrections = await this.adjustments.ofPeriod(tenantId, period.start);
    const totals = summarise([
      ...(await this.ledger.periodUsage(tenantId, period.start)),
      ...adjustmentRows(corrections),
    ]);
    const tenant = await this.tenants.read(tenantId);

    return {
      schemaVersion: REPORT_SCHEMA_VERSION,
      documentType: 'statement',
      period: {
        start: period.start.toISOString(),
        end: period.end.toISOString(),
        code: periodCode(period),
      },
      tenant: { id: tenantId, name: tenant.tenant.name, currency: REPORT_CURRENCY },
      plan: { code: plan.code, name: plan.name, pricingVersion: plan.prices.version },
      dimensions: {
        apiCall: dimensionTotals(
          totals.apiCall.used,
          limits.apiCall,
          totals.apiCall.costNano,
          additionalChargesOf(totals, plan, 'api_call'),
        ),
        aiToken: dimensionTotals(
          totals.aiToken.used,
          limits.aiToken,
          totals.aiToken.costNano,
          additionalChargesOf(totals, plan, 'ai_token'),
        ),
      },
      lines: page.lines,
      corrections: corrections.map((correction) => ({
        eventId: correction.eventId,
        dimension: correction.dimension,
        quantityDelta: correction.quantityDelta,
        costNanoDelta: correction.costNanoDelta,
        costDeltaUsd: renderTotal(correction.costNanoDelta),
        reason: correction.reason,
      })),
      ...(page.nextCursor === undefined ? {} : { nextCursor: page.nextCursor }),
      hasMore: page.hasMore,
      totals: {
        linesNano: totals.totalCostNano,
        linesUsd: renderTotal(totals.totalCostNano),
        correctionsNano: corrections.reduce(
          (total, correction) => total + correction.costNanoDelta,
          0,
        ),
        correctionsUsd: renderTotal(
          corrections.reduce((total, correction) => total + correction.costNanoDelta, 0),
        ),
        costNano: totals.totalCostNano,
        costUsd: renderTotal(totals.totalCostNano),
        currency: REPORT_CURRENCY,
      },
      pricing: publishedPricing(plan.prices),
      generatedAt: new Date().toISOString(),
    };
  }

     
                                                    
    
                                                                                                
                     
     
  private async heldPeriods(tenantId: string): Promise<readonly PeriodBounds[]> {
    const rows = await this.reads.listScoped(
      tenantId,
      'usage_events',
      [
        { name: 'period_start', kind: 'timestamp' },
        { name: 'period_end', kind: 'timestamp' },
      ],
      { groupBy: ['period_start', 'period_end'] },
      (values) => ({ start: values.period_start, end: values.period_end }) as PeriodBounds,
    );
    return rows;
  }
}

                                                                                      
function dimensionOf(raw: unknown): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === 'api_call' || raw === 'ai_token') {
    return raw;
  }
  throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
    fields: [{ field: 'dimension', reason: 'The dimension is not one the service meters.' }],
  });
}

   
                                            
  
                                                                                      
                                                                            
   
function dimensionTotals(
  used: number,
  limit: number,
  costNano: number,
  overageNano: number,
): {
  used: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  costNano: number;
  costUsd: string;
  overageNano: number;
  overageUsd: string;
} {
  return {
    used,
    limit,
    remaining: limit - used,
    percentUsed: percentUsed(used, limit),
    costNano,
    costUsd: renderTotal(costNano),
    overageNano,
    overageUsd: renderTotal(overageNano),
  };
}

   
                                  
  
                                                                                      
                                                             
   
function renderTotal(nano: number): string {
  return renderUsd(nano);
}

export type { PublishedPricing };
