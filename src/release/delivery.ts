   
                                                               
  
                                                                                      
                                                                                     
                                                                                      
   

import { ledgerRows } from './documents';

                              
export interface IncrementTicket {
  readonly increment: string;
                           
  readonly text: string;
}

                                                                           
export interface DeliveryRecords {
  readonly increments: number;
                                                              
  readonly mismatches: readonly string[];
}

   
                                                                  
  
                                                                                               
                                    
  
                                          
                                                                                      
   
export function deliveryRecords(facts: {
  readonly ledger: string;
  readonly tickets: readonly IncrementTicket[];
}): DeliveryRecords {
  const mismatches: string[] = [];
  const rows = ledgerRows(facts.ledger);

  for (const row of rows) {
    const ticket = facts.tickets.find((candidate) => candidate.increment === row.increment);

    if (ticket === undefined) {
      mismatches.push(`the ledger holds ${row.increment} and no ticket does.`);
      continue;
    }

    const title = ticketTitle(ticket.text);

    if (title !== undefined && title !== row.title) {
      mismatches.push(
        `the ledger calls ${row.increment} "${row.title}" and its ticket calls it "${title}".`,
      );
    }

    const level = ticketLevel(ticket.text);

    if (level !== undefined && level !== row.level) {
      mismatches.push(
        `the ledger puts ${row.increment} in level ${row.level} and its ticket in level ${level}.`,
      );
    }

    const depends = ticketDependencies(ticket.text);

    if (depends !== undefined && !sameIncrements(depends, row.dependencies)) {
      mismatches.push(
        `the ledger says ${row.increment} depends on ${row.dependencies.join(', ')} and its ticket on ${depends.join(', ')}.`,
      );
    }
  }

  for (const ticket of facts.tickets) {
    if (!rows.some((row) => row.increment === ticket.increment)) {
      mismatches.push(`the ledger holds no row for ${ticket.increment}.`);
    }
  }

  return { increments: rows.length, mismatches };
}

                                                 
function ticketTitle(ticket: string): string | undefined {
  return /^- \*\*Title:\*\* (.+)$/m.exec(ticket)?.[1]?.trim();
}

                                                                             
function ticketLevel(ticket: string): number | undefined {
  const match = /^- \*\*(?:Sprint|Maturity level):\*\* (\d+)/m.exec(ticket);

  return match === null ? undefined : Number(match[1]);
}

                                                                   
function ticketDependencies(ticket: string): string[] | undefined {
  const match = /^- \*\*Depends on:\*\* (.+)$/m.exec(ticket);

  return match === null ? undefined : ((match[1] ?? '').match(/CAP-\d{3}/g) ?? []);
}

function sameIncrements(left: readonly string[], right: readonly string[]): boolean {
  const first = [...new Set(left)].sort();
  const second = [...new Set(right)].sort();

  return (
    first.length === second.length && first.every((increment, index) => increment === second[index])
  );
}

                                                                        
export interface DeliverySequence {
  readonly increments: number;
                                                                 
  readonly mismatches: readonly string[];
}

   
                                                                           
  
                                                                                          
                                              
  
                                                         
                                                                               
   
export function deliverySequence(facts: {
  readonly plan: string;
  readonly ledger: string;
}): DeliverySequence {
  const mismatches: string[] = [];
  const planned = planIncrements(facts.plan);
  const held = ledgerRows(facts.ledger).map((row) => row.increment);

  for (const increment of planned) {
    if (!held.includes(increment)) {
      mismatches.push(`the delivery plan names ${increment} and the ledger holds no row for it.`);
    }
  }

  for (const increment of held) {
    if (!planned.includes(increment)) {
      mismatches.push(
        `the delivery ledger holds ${increment} and the delivery plan names it nowhere.`,
      );
    }
  }

  const repeated = planned.filter((increment, index) => planned.indexOf(increment) !== index);

  for (const increment of new Set(repeated)) {
    mismatches.push(`the delivery plan names ${increment} more than once.`);
  }

  return { increments: held.length, mismatches };
}

                                                     
function planIncrements(plan: string): string[] {
  const named: string[] = [];

  for (const line of plan.split(/\r?\n/)) {
    const match = /^\s{2,}(CAP-\d{3})\s{2,}\S/.exec(line);

    if (match !== null) {
      named.push(match[1] ?? '');
    }
  }

  return named;
}
