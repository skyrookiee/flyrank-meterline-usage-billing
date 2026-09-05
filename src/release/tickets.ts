   
                                                 
  
                                                                                      
                                                                                     
                                                                                      
   

                                                                                        
export interface TicketIdentifiers {
                                                                
  readonly tickets: number;
                                                                                 
  readonly mismatches: readonly string[];
}

   
                                                                             
  
                                                                
                                                        
   
export function ticketIdentifiers(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly strategy: string;
}): TicketIdentifiers {
  const mismatches: string[] = [];
  const owned = new Map<string, string>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    owned.set(match[1] ?? '', match[2] ?? '');
  }

  let stated = 0;

  for (const ticket of facts.tickets) {
    const line = /^- \*\*Test identifiers minted:\*\* (.+)$/m.exec(ticket.text);

    if (line === null) {
      continue;
    }

    const identifiers = (line[1] ?? '').match(/(?:UT|IT|E2E)-[A-Z]{3}-\d{2}/g) ?? [];

    if (identifiers.length === 0) {
      continue;
    }

    stated += 1;

    for (const identifier of identifiers) {
      if (owned.get(identifier) !== ticket.increment) {
        mismatches.push(
          `${ticket.increment} names ${identifier}, which ${owned.get(identifier) ?? 'no increment'} owns.`,
        );
      }
    }
  }

  return { tickets: stated, mismatches };
}

                                                                                  
const KINDS_NOT_COVERED = '**The kinds this increment does not cover:**';

                                                                              
export interface TicketContract {
  readonly tickets: number;
                                                                               
  readonly mismatches: readonly string[];
}

   
                                                     
  
                                                                                                
                           
  
                                     
                                                                                  
   
export function ticketContract(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): TicketContract {
  const mismatches: string[] = [];

  for (const ticket of facts.tickets) {
    const scenarios = (ticket.text.match(/\*\*Given\*\*/g) ?? []).length;

    if (scenarios >= 6 || ticket.text.includes(KINDS_NOT_COVERED)) {
      continue;
    }

    mismatches.push(
      `${ticket.increment} carries ${scenarios} scenarios and does not name the kinds it does not cover.`,
    );
  }

  return { tickets: facts.tickets.length, mismatches };
}

                                                                                                 
export interface MaturityOrder {
  readonly increments: number;
                                                           
  readonly mismatches: readonly string[];
}

   
                                                                                    
  
                                                                                               
                                               
  
                                     
                                                                             
   
export function maturityOrder(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): MaturityOrder {
  const levels = new Map<string, number>();
  const dependencies = new Map<string, string[]>();

  for (const ticket of facts.tickets) {
    const level = /^- \*\*(?:Maturity level|Sprint):\*\* (\d+)/m.exec(ticket.text);
    const depends = /^- \*\*Depends on:\*\* (.+)$/m.exec(ticket.text);

    if (level !== null) {
      levels.set(ticket.increment, Number(level[1]));
    }

    dependencies.set(ticket.increment, (depends?.[1] ?? '').match(/CAP-\d{3}/g) ?? []);
  }

  const reached = new Map<string, number>();

  const deepest = (increment: string, seen: Set<string>): number => {
    const known = reached.get(increment);

    if (known !== undefined) {
      return known;
    }

    if (seen.has(increment)) {
      return levels.get(increment) ?? 0;
    }

    seen.add(increment);

    let deepestLevel = levels.get(increment) ?? 0;

    for (const dependency of dependencies.get(increment) ?? []) {
      if (!levels.has(dependency)) {
        continue;
      }

      deepestLevel = Math.max(deepestLevel, deepest(dependency, seen));
    }

    reached.set(increment, deepestLevel);

    return deepestLevel;
  };

  const mismatches: string[] = [];

  for (const ticket of facts.tickets) {
    const level = levels.get(ticket.increment);

    if (level === undefined) {
      continue;
    }

    const reachedLevel = deepest(ticket.increment, new Set<string>());

    if (reachedLevel > level) {
      mismatches.push(
        `${ticket.increment} is at level ${level} and reaches level ${reachedLevel} through its dependencies.`,
      );
    }
  }

  return { increments: facts.tickets.length, mismatches };
}

                                                                                     
export interface TicketSections {
  readonly tickets: number;
                                                                      
  readonly mismatches: readonly string[];
}

   
                                                             
  
                                                                                         
                                                                           
  
                                     
                                                                                           
   
export function ticketSections(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): TicketSections {
  const mismatches: string[] = [];
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  for (const ticket of facts.tickets) {
    const found = [...ticket.text.matchAll(/^## ([A-H])\. /gm)].map((match) => match[1] ?? '');

    if (found.join('') !== letters.join('')) {
      mismatches.push(
        `${ticket.increment} carries the sections ${found.join(', ') || 'none'} and not the eight the contract names.`,
      );
    }

    if (!/^- \*\*Depends on:\*\* .+$/m.test(ticket.text)) {
      mismatches.push(`${ticket.increment} states no dependency.`);
    }

    if (!/^- \*\*Unblocks:\*\* .+$/m.test(ticket.text)) {
      mismatches.push(`${ticket.increment} states no increment it unblocks.`);
    }
  }

  return { tickets: facts.tickets.length, mismatches };
}

                                                                                 
export interface TicketCommitMessages {
  readonly tickets: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                  
  
                                                                                            
             
  
                                     
                                                                                
   
export function ticketCommitMessages(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): TicketCommitMessages {
  const mismatches: string[] = [];

  for (const ticket of facts.tickets) {
    const block = /```text\r?\n(.*?)\r?\n```/s.exec(ticket.text);

    if (block === null) {
      mismatches.push(`${ticket.increment} states no commit message.`);
      continue;
    }

    const first = (block[1] ?? '').split(/\r?\n/)[0] ?? '';
    const form = /^(\w+)\((CAP-\d{3})\): (.+)$/.exec(first);

    if (form === null) {
      mismatches.push(
        `${ticket.increment} states the message "${first}", which does not carry the contract's form.`,
      );
      continue;
    }

    if (form[2] !== ticket.increment) {
      mismatches.push(
        `${ticket.increment} states the message "${first}", which names another increment.`,
      );
    }
  }

  return { tickets: facts.tickets.length, mismatches };
}
