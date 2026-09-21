import type { UsageReport } from './usage-report';
import type { UsageReportView } from './usage-report-view';
import type { InvoiceService, InvoiceSummary } from '../invoicing/invoice-service';
import type { OperatorListing, AlertItem } from '../operations/operator-listing';

   
                                         
  
                                                                                       
                                                                                     
                                                                                    
                                                     
   

export interface DashboardDimension {
                                                       
  readonly used: number;
  readonly limit: number;
                                                                                   
  readonly percentUsed: number;
  readonly remaining: number;
}

export interface DashboardCost {
                                         
  readonly soFarUsd: string;
                                                                                    
  readonly projectedUsd: string | null;
                                                 
  readonly projectionBasis: string;
                                                                      
  readonly budgetUsd: string | null;
                                                         
  readonly budgetUsedUsd: string | null;
                                     
  readonly budgetRemainingUsd: string | null;
                                                                                       
  readonly budgetPercentUsed: number | null;
}

export interface DashboardView {
  readonly tenant: { readonly name: string };
  readonly plan: { readonly code: string; readonly name: string };
  readonly period: { readonly code: string; readonly daysLeft: number };
  readonly dimensions: {
    readonly apiCall: DashboardDimension;
    readonly aiToken: DashboardDimension;
  };
  readonly cost: DashboardCost;
                                                      
  readonly days: readonly { readonly day: string; readonly costNano: number }[];
  readonly invoices: readonly InvoiceSummary[];
                                  
  readonly alerts: readonly AlertItem[];
}

const RECENT_INVOICES = 3;

const RECENT_ALERTS = 3;

export class Dashboard {
  constructor(
    private readonly report: UsageReport,
    private readonly invoices: InvoiceService,
    private readonly alerts: OperatorListing,
  ) {}

     
                                 
    
                                                                                         
                                                                   
     
  async view(tenantId: string, now: Date = new Date()): Promise<DashboardView> {
    const report = await this.report.view(tenantId, {}, now);

    return {
      tenant: { name: report.tenant.name },
      plan: { code: report.plan.code, name: report.plan.name },
      period: {
        code: report.period.code,
        daysLeft: daysLeft(report.period.end, now),
      },
      dimensions: {
        apiCall: dimensionOf(report, 'apiCall'),
        aiToken: dimensionOf(report, 'aiToken'),
      },
      cost: {
        soFarUsd: report.totals.costUsd,
        projectedUsd: report.projection.projectedUsd,
        projectionBasis: report.projection.basis,
        budgetUsd: report.budget.limitUsd === '0.000000' ? null : report.budget.limitUsd,
        budgetUsedUsd: report.budget.limitUsd === '0.000000' ? null : report.budget.usedUsd,
        budgetRemainingUsd:
          report.budget.limitUsd === '0.000000' ? null : report.budget.remainingUsd,
        budgetPercentUsed: report.budget.limitUsd === '0.000000' ? null : report.budget.percentUsed,
      },
      days: report.days.map((day) => ({ day: day.day, costNano: day.costNano })),
      invoices: await this.invoices.list(tenantId, { limit: String(RECENT_INVOICES) }),
      alerts: await this.alerts.alerts(tenantId, RECENT_ALERTS),
    };
  }
}

function dimensionOf(
  report: UsageReportView,
  dimension: 'apiCall' | 'aiToken',
): DashboardDimension {
  const held = report.dimensions[dimension];
  return {
    used: held.used,
    limit: held.limit,
    percentUsed: held.percentUsed,
    remaining: held.remaining,
  };
}

                                                    
function daysLeft(end: string, now: Date): number {
  const last = Date.parse(end);
  if (!Number.isFinite(last)) {
    return 0;
  }
  return Math.max(0, Math.ceil((last - now.getTime()) / 86_400_000));
}
