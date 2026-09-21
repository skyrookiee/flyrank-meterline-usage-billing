import { cards, dayBars, document, facts, foot, head, notes, table } from '../documents/html';
import { escapeHtml } from '../documents/escape';
import { renderUsd } from '../costing/cost-engine';
import type { DashboardView } from './dashboard';

   
                            
  
                                                                                       
                                                                                        
                                                                            
   
export function dashboardHtml(view: DashboardView): string {
  return document({
    title: `Dashboard ${view.tenant.name}`,
    body: [
      head({
        seller: 'Meterline',
        kind: 'DASHBOARD',
        number: `${view.tenant.name} · ${view.period.code}`,
      }),
      facts([
        { label: 'Plan', value: `${view.plan.name} (${view.plan.code})` },
        { label: 'Period', value: view.period.code },
        { label: 'Days left', value: String(view.period.daysLeft) },
        { label: 'Cost so far', value: view.cost.soFarUsd },
      ]),
      cards([
        {
          label: 'API CALLS',
          value: String(view.dimensions.apiCall.used),
          sub: `of ${view.dimensions.apiCall.limit} · ${view.dimensions.apiCall.percentUsed}%`,
          percent: view.dimensions.apiCall.percentUsed,
        },
        {
          label: 'AI TOKENS',
          value: String(view.dimensions.aiToken.used),
          sub: `of ${view.dimensions.aiToken.limit} · ${view.dimensions.aiToken.percentUsed}%`,
          percent: view.dimensions.aiToken.percentUsed,
        },
        {
          label: 'COST SO FAR',
          value: view.cost.soFarUsd,
          sub: view.cost.budgetUsd === null ? undefined : `budget ${view.cost.budgetUsd}`,
          grand: true,
        },
        {
          label: 'PROJECTED',
          value: view.cost.projectedUsd ?? 'not enough of the month yet',
          sub:
            view.cost.projectionBasis === 'insufficient-elapsed'
              ? 'a forecast needs an hour of the period'
              : view.cost.projectionBasis,
        },
        {
          label: 'AI BUDGET',
          value: view.cost.budgetRemainingUsd ?? 'no ceiling',
          sub:
            view.cost.budgetUsedUsd === null
              ? undefined
              : `${view.cost.budgetUsedUsd} of ${view.cost.budgetUsd} used`,
          percent: view.cost.budgetPercentUsed ?? undefined,
        },
        {
          label: 'REMAINING',
          value: String(view.dimensions.apiCall.remaining),
          sub: 'API calls left in the period',
        },
      ]),
      dayBars(barsOf(view)),
      bills(view),
      alerts(view),
      notes(['The figures here are the figures of the usage report, read at the same moment.']),
      foot([`${view.period.code} · ${view.cost.soFarUsd}`]),
    ].join('\n'),
  });
}

                                                  
function barsOf(
  view: DashboardView,
): readonly { readonly day: string; readonly height: number; readonly value: string }[] {
  const tallest = view.days.reduce((most, day) => Math.max(most, Math.abs(day.costNano)), 0);

  return view.days.map((day) => ({
    day: day.day,
    height: tallest === 0 ? 0 : Math.abs(day.costNano) / tallest,
    value: renderUsd(day.costNano),
  }));
}

function bills(view: DashboardView): string {
  if (view.invoices.length === 0) {
    return '';
  }

  return `<section class="bills">
    <h2>Recent bills</h2>
    ${table(
      ['INVOICE', 'PERIOD', 'TOTAL', 'DUE', 'STATE'],
      view.invoices.map((invoice) => [
        invoice.number,
        invoice.period.code,
        invoice.totalUsd,
        invoice.totalUsd,
        invoice.status,
      ]),
    )}
  </section>`;
}

                                
function alerts(view: DashboardView): string {
  if (view.alerts.length === 0) {
    return '';
  }

  return `<section class="alerts">
    <h2>Alerts</h2>
    <ul>
      ${view.alerts
        .map(
          (alert) =>
            `<li><span class="mono">${escapeHtml(alert.severity)}</span> ${escapeHtml(alert.message)}</li>`,
        )
        .join('\n      ')}
    </ul>
  </section>`;
}
