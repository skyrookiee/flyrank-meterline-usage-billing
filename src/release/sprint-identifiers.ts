   
                                                      
  
                                                                                      
                                                                                     
                                                                                      
   

import { expandIdentifiers } from './documents';
import { NUMBER_WORDS } from './words';

                                                                              
export interface SprintIdentifiers {
  readonly rows: number;
                                                            
  readonly mismatches: readonly string[];
}

   
                                                                                 
  
                                                                                                
                                                  
  
                                                                         
                                                                                   
   
export function sprintIdentifiers(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly strategy: string;
}): SprintIdentifiers {
  const mismatches: string[] = [];
  const owned = new Map<string, string[]>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    owned.set(match[2] ?? '', [...(owned.get(match[2] ?? '') ?? []), match[1] ?? '']);
  }

  let rows = 0;

  for (const document of facts.documents) {
    for (const line of document.text.split(/\r?\n/)) {
      if (!line.startsWith('| CAP-')) {
        continue;
      }

      const cells = line.split('|').map((cell) => cell.trim());

      if (cells.length < 7) {
        continue;
      }

      const increment = cells[1] ?? '';
      const named = expandIdentifiers(cells[cells.length - 2] ?? '');

      if (named.size === 0) {
        continue;
      }

      rows += 1;

      const minted = new Set(owned.get(increment) ?? []);

      for (const identifier of named) {
        if (!minted.has(identifier)) {
          mismatches.push(
            `${document.name} names ${identifier} for ${increment}, which the increment does not mint.`,
          );
        }
      }

      for (const identifier of minted) {
        if (!named.has(identifier)) {
          mismatches.push(
            `${document.name} names no ${identifier} for ${increment}, which the increment mints.`,
          );
        }
      }
    }
  }

  return { rows, mismatches };
}

                                                                    
export interface EvidenceIdentifiers {
  readonly blocks: number;
                                                                      
  readonly mismatches: readonly string[];
}

   
                                                                                                 
  
                                                                                        
  
                                                                      
                                                                                               
   
export function evidenceIdentifiers(facts: {
  readonly evidence: string;
  readonly strategy: string;
}): EvidenceIdentifiers {
  const mismatches: string[] = [];
  const held = new Set<string>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*CAP-\d{3}\s*\|/gm,
  )) {
    held.add(match[1] ?? '');
  }

  const blocks = facts.evidence.split(/^### /m).slice(1);
  let count = 0;

  for (const block of blocks) {
    const requirement = /^(REQ-[A-Z]+-\d{3})/.exec(block);

    if (requirement === null) {
      continue;
    }

    count += 1;

    for (const match of block.matchAll(/\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g)) {
      const identifier = match[1] ?? '';

      if (!held.has(identifier)) {
        mismatches.push(
          `the block for ${requirement[1]} names ${identifier}, which the suite does not hold.`,
        );
      }
    }
  }

  return { blocks: count, mismatches };
}

                                                                                       
export interface SprintCounts {
  readonly documents: number;
                                                                               
  readonly mismatches: readonly string[];
}

   
                                                                                             
  
                                                                                                
                                     
  
                                                                                        
                                                                                                 
   
export function sprintCounts(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly strategy: string;
  readonly ledger?: string;
}): SprintCounts {
  const mismatches: string[] = [];
  const owned = new Map<string, string[]>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    owned.set(match[2] ?? '', [...(owned.get(match[2] ?? '') ?? []), match[1] ?? '']);
  }

  const levels = new Map<string, number>();

  for (const ticket of facts.tickets) {
    const level = /^- \*\*(?:Maturity level|Sprint):\*\* (\d+)/m.exec(ticket.text);

    if (level !== null) {
      levels.set(ticket.increment, Number(level[1]));
    }
  }

  for (const document of facts.documents) {
    const sprint = /^# (?:\d{2} \u00b7 )?Sprint (\d+)/m.exec(document.text);

    if (sprint === null) {
      continue;
    }

    const minted = new Set<string>();

    for (const [increment, level] of levels) {
      if (level === Number(sprint[1])) {
        for (const identifier of owned.get(increment) ?? []) {
          minted.add(identifier);
        }
      }
    }

    for (const match of document.text.matchAll(/(\d+|[a-z-]+) test identifiers/g)) {
      const word = match[1] ?? '';
      const stated = /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[word];

      if (stated === undefined) {
        continue;
      }

      if (stated !== minted.size) {
        mismatches.push(
          `${document.name} states ${stated} test identifiers and its increments mint ${minted.size}.`,
        );
      }
    }

    if (facts.ledger !== undefined) {
      const held = facts.ledger
        .split(/\r?\n/)
        .filter((line) => line.startsWith('| CAP-'))
        .filter((line) => {
          const match = /^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*(\d+)\s*\|/.exec(line);
          return match !== null && Number(match[1]) === Number(sprint[1]);
        }).length;

      for (const match of document.text.matchAll(
        /(?:one of the|order of the|every one of the|the) (\d+|[a-z-]+) increments(?: each carry| in this sprint| touch)/g,
      )) {
        const word = match[1] ?? '';
        const stated = /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[word];

        if (stated === undefined) {
          continue;
        }

        if (stated !== held) {
          mismatches.push(
            `${document.name} states ${stated} increments and the ledger holds ${held} at level ${sprint[1]}.`,
          );
        }
      }
    }

    const total = document.text.match(/^\|\s*\|\s*\*\*Total\*\*\s*\|.*$/m);

    if (total !== null) {
      const cells = (total[0] ?? '')
        .split('|')
        .map((cell) => cell.trim())
        .filter((cell) => cell.length > 0);
      const cell = cells[cells.length - 1] ?? '';
      const named = expandIdentifiers(cell);

      if (named.size > 0) {
        for (const identifier of named) {
          if (!minted.has(identifier)) {
            mismatches.push(
              `${document.name} names ${identifier}, which its increments do not mint.`,
            );
          }
        }

        for (const identifier of minted) {
          if (!named.has(identifier)) {
            mismatches.push(`${document.name} names no ${identifier}, which its increments mint.`);
          }
        }
      } else {
        const numbers = [...cell.matchAll(/\b(\d+)\b/g)].map((match) => Number(match[1]));
        const stated = numbers.reduce((total, number) => total + number, 0);

        if (stated !== minted.size) {
          mismatches.push(
            `${document.name} states ${stated} test identifiers in its total and its increments mint ${minted.size}.`,
          );
        }
      }
    }
  }

  return { documents: facts.documents.length, mismatches };
}
