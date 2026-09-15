import { renderUsd } from '../costing/cost-engine';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReportDay } from './usage-report-view';

   
                                 
  
                                                                                         
                                                                                        
                                                              
  
                                                                                         
                                                                                        
   

                                              
const DAY_COLUMNS = [
  { name: 'day', kind: 'timestamp' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'amount', aggregate: 'sum' },
  { name: 'cost_nano', kind: 'amount', aggregate: 'sum' },
] as const satisfies readonly ReadColumn[];

                                                      
interface DayTotal {
  readonly day: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
}

                                                                   
export async function daysOfPeriod(
  reads: Pick<ReadLayer, 'listScoped'>,
  tenantId: string,
  periodStart: Date,
): Promise<readonly ReportDay[]> {
  const rows = await reads.listScoped(
    tenantId,
    'usage_days',
    DAY_COLUMNS,
    {
      conditions: [{ column: 'period_start', value: periodStart }],
      groupBy: ['day', 'usage_dimension'],
    },
    toDayTotal,
  );

  return foldByDay(rows);
}

                                                      
function foldByDay(rows: readonly DayTotal[]): readonly ReportDay[] {
  const days = new Map<string, ReportDay>();

  for (const row of rows) {
    const existing = days.get(row.day);
    const base = existing ?? {
      day: row.day,
      apiCallQuantity: 0,
      apiCallCostNano: 0,
      aiTokenQuantity: 0,
      aiTokenCostNano: 0,
      costNano: 0,
      costUsd: '0.000000',
    };

    const withDimension =
      row.dimension === 'ai_token'
        ? {
            ...base,
            aiTokenQuantity: base.aiTokenQuantity + row.quantity,
            aiTokenCostNano: base.aiTokenCostNano + row.costNano,
            costNano: base.costNano + row.costNano,
          }
        : {
            ...base,
            apiCallQuantity: base.apiCallQuantity + row.quantity,
            apiCallCostNano: base.apiCallCostNano + row.costNano,
            costNano: base.costNano + row.costNano,
          };

    days.set(row.day, { ...withDimension, costUsd: renderUsd(withDimension.costNano) });
  }

  return [...days.values()].sort((left, right) => left.day.localeCompare(right.day));
}

                                                      
function toDayTotal(values: ReadValues<typeof DAY_COLUMNS>): DayTotal {
  return {
    day: values.day.toISOString().slice(0, 10),
    dimension: values.usage_dimension,
    quantity: values.quantity,
    costNano: values.cost_nano,
  };
}
