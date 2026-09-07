   
                    
  
                                                                                  
                                                                              
   

import { renderUsd } from '../costing/cost-engine';
import type { PlanCatalogue } from '../costing/plan-catalogue';
import { planOf } from '../costing/plan-catalogue';
import type { ReadLayer } from '../database/read-layer';
import type { UsageLedger } from '../metering/usage-ledger';
import { periodLimits } from '../quota/plan-changes';
import { findSubscription } from '../quota/subscription';
import {
  dimensionReport,
  budgetReport,
  summarise,
  resolvePeriod,
  additionalCharges,
  projectCost,
  elapsedOf,
  boundsOf,
  toPeriod,
  invalidPeriod,
  unknownPeriod,
  PERIOD_COLUMNS,
} from './usage-report-terms';
import type { PeriodBounds, UsageReportBody, ReportQuery } from './usage-report-types';

export * from './usage-report-types';
export * from './usage-report-terms';

export class UsageReport {
  constructor(
    private readonly reads: ReadLayer,
    private readonly ledger: UsageLedger,
    private readonly catalogue: PlanCatalogue,
  ) {}

     
                                        
    
                                                                                                
                                                         
    
                                                                                          
                                                                   
     
  async report(
    tenantId: string,
    query: ReportQuery,
    now: Date = new Date(),
  ): Promise<UsageReportBody> {
    const subscription = await findSubscription(this.reads, tenantId);
    const resolution = resolvePeriod(
      query.period,
      subscription === undefined ? undefined : boundsOf(subscription),
      await this.heldPeriods(tenantId),
    );

    if (resolution.kind === 'invalid') {
      throw invalidPeriod();
    }
    if (resolution.kind === 'unknown' || subscription === undefined) {
      throw unknownPeriod();
    }

    const period = resolution.period;
    const totals = summarise(await this.ledger.periodUsage(tenantId, period.start));
    const catalogue = await this.catalogue.all();
    const plan = planOf(catalogue, subscription.planCode);
    const limits = await periodLimits(this.reads, tenantId, subscription, plan, catalogue);

    const overageCostNano = additionalCharges(totals, plan);
    const projectedCostNano = projectCost(
      totals.totalCostNano,
      period.end.getTime() - period.start.getTime(),
      elapsedOf(period, now),
    );

    return {
      period: { start: period.start.toISOString(), end: period.end.toISOString() },
      plan: { code: plan.code, name: plan.name },
      dimensions: {
        apiCall: dimensionReport(totals.apiCall.used, limits.apiCall, totals.apiCall.costNano),
        aiToken: dimensionReport(totals.aiToken.used, limits.aiToken, totals.aiToken.costNano),
      },
      totalCostNano: totals.totalCostNano,
      totalCostUsd: renderUsd(totals.totalCostNano),
      overageCostNano,
      overageCostUsd: renderUsd(overageCostNano),
      projectedCostNano,
      projectedCostUsd: renderUsd(projectedCostNano),
      aiCostBudget: budgetReport(plan.costBudgetNano, totals.aiToken.costNano),
    };
  }

     
                                                    
    
                                                                                                
                     
     
  private async heldPeriods(tenantId: string): Promise<PeriodBounds[]> {
    return this.reads.listScoped(
      tenantId,
      'usage_events',
      PERIOD_COLUMNS,
      { groupBy: ['period_start', 'period_end'] },
      toPeriod,
    );
  }
}
