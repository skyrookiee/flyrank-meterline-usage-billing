import { renderUsd } from '../costing/cost-engine';
import type { PlanCatalogue, PlanTerms } from '../costing/plan-catalogue';
import { planOf } from '../costing/plan-catalogue';
import type { ReadLayer } from '../database/read-layer';
import type { TenantStateReader } from '../identity/tenant-state';
import type { UsageLedger } from '../metering/usage-ledger';
import { adjustmentRows } from '../metering/usage-adjustments';
import type { UsageAdjustments } from '../metering/usage-adjustments';
import { daysOfPeriod } from './usage-days';
import { usageReportView } from './usage-report-view';
import type { UsageReportView } from './usage-report-view';
import { periodLimits } from '../quota/plan-changes';
import { findSubscription } from '../quota/subscription';
import {
  REPORT_CURRENCY,
  REPORT_SCHEMA_VERSION,
  periodCode,
  percentUsed,
  reportLinks,
} from './report-envelope';
import {
  additionalChargesOf,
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
    private readonly tenants: TenantStateReader,
    private readonly adjustments: Pick<UsageAdjustments, 'ofPeriod'>,
  ) {}

     
                                                        
    
                                                                                      
                                                                                          
     
  async view(
    tenantId: string,
    query: ReportQuery,
    now: Date = new Date(),
  ): Promise<UsageReportView> {
    const body = await this.report(tenantId, query, now);
    const periodStart = new Date(body.period.start);

    return usageReportView(body, await daysOfPeriod(this.reads, tenantId, periodStart));
  }

     
                                        
    
                                                                                                
                                                         
    
                                                                                          
                                                                   
     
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
    const totals = summarise([
      ...(await this.ledger.periodUsage(tenantId, period.start)),
      ...adjustmentRows(await this.adjustments.ofPeriod(tenantId, period.start)),
    ]);
    const catalogue = await this.catalogue.all();
    const plan = planOf(catalogue, subscription.planCode);
    const limits = await periodLimits(this.reads, tenantId, subscription, plan, catalogue);

    const overageCostNano = additionalCharges(totals, plan);
    const projectedCostNano = projectCost(
      totals.totalCostNano,
      period.end.getTime() - period.start.getTime(),
      elapsedOf(period, now),
    );

    const apiCall = dimensionReport(totals.apiCall.used, limits.apiCall, totals.apiCall.costNano);
    const aiToken = dimensionReport(totals.aiToken.used, limits.aiToken, totals.aiToken.costNano);
    const budget = budgetReport(plan.costBudgetNano, totals.aiToken.costNano);
    const tenant = await this.tenants.read(tenantId);

    const apiOverage = additionalChargesOf(totals, plan, 'api_call');
    const tokenOverage = additionalChargesOf(totals, plan, 'ai_token');

    return {
      schemaVersion: REPORT_SCHEMA_VERSION,
      documentType: 'usage-report',
      period: {
        start: period.start.toISOString(),
        end: period.end.toISOString(),
        code: periodCode(period),
      },
      tenant: { id: tenantId, name: tenant.tenant.name, currency: REPORT_CURRENCY },
      plan: { code: plan.code, name: plan.name, pricingVersion: plan.prices.version },
      dimensions: {
        apiCall: { ...apiCall, overageNano: apiOverage, overageUsd: renderUsd(apiOverage) },
        aiToken: { ...aiToken, overageNano: tokenOverage, overageUsd: renderUsd(tokenOverage) },
      },
      totals: {
        costNano: totals.totalCostNano,
        costUsd: renderUsd(totals.totalCostNano),
        overageNano: overageCostNano,
        overageUsd: renderUsd(overageCostNano),
        projectedNano: projectedCostNano,
        projectedUsd: renderUsd(projectedCostNano),
        currency: REPORT_CURRENCY,
      },
      budget,
      links: reportLinks(period),
      generatedAt: now.toISOString(),

      totalCostNano: totals.totalCostNano,
      totalCostUsd: renderUsd(totals.totalCostNano),
      overageCostNano: overageCostNano,
      overageCostUsd: renderUsd(overageCostNano),
      projectedCostNano: projectedCostNano,
      projectedCostUsd: renderUsd(projectedCostNano),
      aiCostBudget: budget,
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

   
                                                
  
                                                                                           
                                       
   
export { percentUsed };

                                                                         
export type { PlanTerms };
