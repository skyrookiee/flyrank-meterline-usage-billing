   
                                                      
  
                                                                                      
                                                                                     
                                                                                      
   

import { round } from './documents';

import { planLevels } from './project-counts';

                                                                          
export interface IncrementEstimates {
  readonly increments: number;
                                                        
  readonly mismatches: readonly string[];
}

   
                                                                                   
  
                                                                                          
                                                                          
  
                                                                                 
                                                           
   
export function incrementEstimates(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly plan: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): IncrementEstimates {
  const mismatches: string[] = [];
  const byLevel = new Map<number, number>();

  for (const ticket of facts.tickets) {
    const days = /^- \*\*Estimated effort:\*\* ([\d.]+) ideal days$/m.exec(ticket.text);
    const level = /^- \*\*(?:Maturity level|Sprint):\*\* (\d+)/m.exec(ticket.text);

    if (days === null || level === null) {
      continue;
    }

    const effort = Number(days[1]);

    if (effort < 0.5 || effort > 3) {
      mismatches.push(
        `${ticket.increment} is estimated at ${effort} ideal days, which is outside half a day and three days.`,
      );
    }

    const number = Number(level[1]);
    byLevel.set(number, (byLevel.get(number) ?? 0) + effort);
  }

  for (const level of planLevels(facts.plan)) {
    const sum = byLevel.get(level.level);

    if (sum === undefined) {
      continue;
    }

    if (Math.abs(level.days - sum) > 0.01) {
      mismatches.push(
        `the delivery plan gives level ${level.level} ${level.days} ideal days and its increments come to ${round(sum)}.`,
      );
    }
  }

  for (const document of facts.documents) {
    const level = /^# (?:\d{2} \u00b7 )?Sprint (\d+)/m.exec(document.text);

    if (level === null) {
      continue;
    }

    const sum = byLevel.get(Number(level[1]));

    if (sum === undefined) {
      continue;
    }

    const total = statedTotal(document.text);

    if (total !== undefined && Math.abs(total - sum) > 0.01) {
      mismatches.push(
        `${document.name} states a total of ${total} ideal days and the increments behind it come to ${round(sum)}.`,
      );
    }
  }

  return { increments: facts.tickets.length, mismatches };
}

function statedTotal(text: string): number | undefined {
  const row = /\|\s*\|\s*\*\*Total\*\*\s*\|\s*\*\*([\d.]+)\*\*/.exec(text);

  if (row !== null) {
    return Number(row[1]);
  }

  const sentence = /Total(?: effort)?:?\s+([\d.]+) ideal days/.exec(text);

  return sentence === null ? undefined : Number(sentence[1]);
}

                                                                                       
export interface DependencyNames {
  readonly increments: number;
                                                                
  readonly mismatches: readonly string[];
}

   
                                                                                              
  
                                                                                                
                                  
  
                                                           
                                                           
   
export function dependencyNames(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly plan: string;
}): DependencyNames {
  const mismatches: string[] = [];
  const known = new Set(facts.tickets.map((ticket) => ticket.increment));
  const dependencies = new Map<string, string[]>();

  for (const ticket of facts.tickets) {
    const depends = /^- \*\*Depends on:\*\* (.+)$/m.exec(ticket.text);
    const named = (depends?.[1] ?? '').match(/CAP-\d{3}/g) ?? [];

    dependencies.set(ticket.increment, named);

    for (const dependency of named) {
      if (!known.has(dependency)) {
        mismatches.push(`${ticket.increment} depends on ${dependency}, which no increment holds.`);
      }
    }
  }

  const order = planOrder(facts.plan);
  const position = new Map(order.map((increment, index) => [increment, index]));

  for (const increment of order) {
    for (const dependency of dependencies.get(increment) ?? []) {
      const earlier = position.get(dependency);

      if (earlier !== undefined && earlier > (position.get(increment) ?? 0)) {
        mismatches.push(
          `the delivery plan lists ${increment} before ${dependency}, which it depends on.`,
        );
      }
    }
  }

  return { increments: facts.tickets.length, mismatches };
}

function planOrder(plan: string): string[] {
  const order: string[] = [];

  for (const line of plan.split(/\r?\n/)) {
    const match = /^\s{2,}(CAP-\d{3})\s{2,}\S/.exec(line);

    if (match !== null) {
      order.push(match[1] ?? '');
    }
  }

  return order;
}
