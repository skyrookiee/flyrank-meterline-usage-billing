import {
  cards,
  dayBars,
  document,
  facts,
  foot,
  head,
  notes,
  table,
  totals,
} from '../documents/html';
import type { UsageReportView } from './usage-report-view';

   
                              
  
                                                                                      
                                                                                        
                                                                              
  
                                                                                      
                                                                      
   
export function usageReportHtml(view: UsageReportView): string {
  return document({
    title: `Usage report ${view.tenant.name} ${view.period.code}`,
    body: [
      head({
        seller: view.tenant.name,
        kind: 'USAGE REPORT',
        number: view.period.code,
      }),
      facts([
        { label: 'Plan', value: `${view.plan.name} (${view.plan.code})` },
        {
          label: 'Period',
          value: `${view.period.start.slice(0, 10)} → ${view.period.end.slice(0, 10)}`,
        },
        { label: 'Days left', value: String(daysLeft(view)) },
        { label: 'Pricing', value: view.plan.pricingVersion },
      ]),
      cards([
        {
          label: 'API CALLS',
          value: group(view.dimensions.apiCall.used),
          sub: `of ${group(view.dimensions.apiCall.limit)} · ${view.dimensions.apiCall.percentUsed}%`,
          amount: view.dimensions.apiCall.costUsd,
          percent: view.dimensions.apiCall.percentUsed,
        },
        {
          label: 'AI TOKENS',
          value: group(view.dimensions.aiToken.used),
          sub: `of ${group(view.dimensions.aiToken.limit)} · ${view.dimensions.aiToken.percentUsed}%`,
          amount: view.dimensions.aiToken.costUsd,
          percent: view.dimensions.aiToken.percentUsed,
        },
        {
          label: 'COST SO FAR',
          value: view.totals.costUsd,
          sub: `projected ${view.totals.projectedUsd}`,
          amount: view.budget.limitUsd === '' ? undefined : `budget ${view.budget.limitUsd}`,
          grand: true,
        },
        {
          label: 'OVERAGE',
          value: group(view.totals.overageNano),
          sub: 'units beyond the allowance',
          amount: view.totals.overageUsd,
        },
      ]),
      dayBars(barsOf(view)),
      table(
        ['DIMENSION', 'USED', 'LIMIT', 'LEFT', 'COST'],
        [
          [
            'API calls',
            group(view.dimensions.apiCall.used),
            group(view.dimensions.apiCall.limit),
            group(view.dimensions.apiCall.remaining),
            view.dimensions.apiCall.costUsd,
          ],
          [
            'AI tokens',
            group(view.dimensions.aiToken.used),
            group(view.dimensions.aiToken.limit),
            group(view.dimensions.aiToken.remaining),
            view.dimensions.aiToken.costUsd,
          ],
        ],
      ),
      totals(
        [
          { label: 'Subtotal', value: view.totals.costUsd },
          { label: 'Overage', value: view.totals.overageUsd },
        ],
        { label: 'Total', value: `${view.totals.costUsd} ${view.totals.currency}` },
      ),
      notes([
        `The prices every figure above was computed under: ${view.plan.pricingVersion}.`,
        'This is a usage report, not a tax document.',
      ]),
      foot([`${view.period.code} · ${view.totals.currency}`]),
    ].join('\n'),
  });
}

   
                                  
  
                                                                                       
                                                                        
   
function barsOf(
  view: UsageReportView,
): readonly { readonly day: string; readonly height: number }[] {
  const tallest = view.days.reduce((most, day) => Math.max(most, Math.abs(day.costNano)), 0);

  return view.days.map((day) => ({
    day: day.day,
    height: tallest === 0 ? 0 : Math.abs(day.costNano) / tallest,
  }));
}

                                                    
function daysLeft(view: UsageReportView): number {
  const end = Date.parse(view.period.end);
  const now = Date.parse(view.generatedAt);
  if (!Number.isFinite(end) || !Number.isFinite(now)) {
    return 0;
  }
  return Math.max(0, Math.ceil((end - now) / 86_400_000));
}

   
                                            
  
                                                                                
   
function group(value: number): string {
  return value.toLocaleString('en-US');
}
