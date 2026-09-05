   
                                            
  
                                                                                      
                                                                                     
                                                                                      
   

import { wordsToNumber } from './words';

                                                                                              
export interface StatedIncrementCounts {
  readonly documents: number;
                                                                   
  readonly mismatches: readonly string[];
}

   
                                                                                              
        
  
                                                                                              
                                                                   
  
                                                                   
                                                                                   
   
export function statedIncrementCounts(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly ledger: string;
  readonly requirements?: number;
}): StatedIncrementCounts {
  const mismatches: string[] = [];
  const held = new Set<number>();

  for (const line of facts.ledger.split(/\r?\n/)) {
    const match = /^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*(\d+)\s*\|/.exec(line);

    if (match !== null) {
      held.add(Number(match[1]));
    }
  }

  const levels = new Map<number, number>();

  for (const level of held) {
    levels.set(level, 0);
  }

  let increments = 0;

  for (const line of facts.ledger.split(/\r?\n/)) {
    const match = /^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*(\d+)\s*\|/.exec(line);

    if (match !== null) {
      increments += 1;
      const level = Number(match[1]);
      levels.set(level, (levels.get(level) ?? 0) + 1);
    }
  }

  const known = new Set<number>([increments, ...levels.values()]);

  for (const document of facts.documents) {
    for (const match of document.text.matchAll(
      /\b(\d+)\s+(?:engineering\s+)?(increments|requirements)\b/gi,
    )) {
      const stated = Number(match[1]);
      const subject = (match[2] ?? '').toLowerCase();
      if (subject === 'requirements') {
        if (facts.requirements !== undefined && stated !== facts.requirements) {
          mismatches.push(
            `${document.name} states ${stated} requirements, which the project does not hold.`,
          );
        }
        continue;
      }

      if (!known.has(stated)) {
        mismatches.push(
          `${document.name} states ${stated} increments, which the project does not hold.`,
        );
      }
    }

    for (const match of document.text.matchAll(
      /\b(all|the|delivered by)\s+([a-z-]+(?:\s+and\s+[a-z-]+)?)\s+(increments|requirements)\b(\s+are|\s+engineering|\s+across)/gi,
    )) {
      const word = (match[2] ?? '').toLowerCase();
      const stated = wordsToNumber(word);

      if (stated === undefined) {
        continue;
      }

      if ((match[3] ?? '').toLowerCase() === 'requirements') {
        if (facts.requirements !== undefined && stated !== facts.requirements) {
          mismatches.push(
            `${document.name} states ${stated} requirements, which the project does not hold.`,
          );
        }
        continue;
      }

      if (!known.has(stated)) {
        mismatches.push(
          `${document.name} states ${stated} ${(match[3] ?? '').toLowerCase()}, which the project does not hold.`,
        );
      }
    }
  }

  return { documents: facts.documents.length, mismatches };
}
