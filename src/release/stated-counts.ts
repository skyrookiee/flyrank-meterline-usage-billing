   
                                                                      
  
                                                                                      
                                                                                     
                                                                                      
   

import { inventory, withoutIncrementRows } from './documents';

                                                                                             
export interface ProjectFacts {
  readonly increments: number;
  readonly levels: number;
  readonly requirements: number;
  readonly reservedIdentifiers: number;
  readonly claimedIdentifiers: number;
                                                                       
  readonly unmintedIdentifiers: number;
  readonly numberedDocuments: number;
  readonly incrementTickets: number;
                                                                      
  readonly days: number;
}

                                                                   
interface CountedRule {
  readonly pattern: RegExp;
  readonly fact: keyof ProjectFacts;
                                                         
  readonly source: string;
}

                                                                 
const COUNTED: readonly CountedRule[] = [
  {
    pattern: /(\d+) increment rows\b/g,
    fact: 'increments',
    source: "the delivery ledger's rows",
  },
  {
    pattern: /(\d+) ledger rows\b/g,
    fact: 'increments',
    source: "the delivery ledger's rows",
  },
  { pattern: /(\d+) increments\b/g, fact: 'increments', source: "the delivery ledger's rows" },
  {
    pattern: /(\d+) (?:maturity )?levels\b/g,
    fact: 'levels',
    source: "the delivery ledger's rows",
  },
  {
    pattern: /(\d+) requirement blocks\b/g,
    fact: 'requirements',
    source: 'the requirement catalogue',
  },
  {
    pattern: /(\d+) (?:normative )?requirements\b/g,
    fact: 'requirements',
    source: 'the requirement catalogue',
  },
  {
    pattern: /(\d+) claimed identifiers\b/g,
    fact: 'claimedIdentifiers',
    source: 'the identifier inventory',
  },
  {
    pattern: /(\d+) are claimed\b/g,
    fact: 'claimedIdentifiers',
    source: 'the identifier inventory',
  },
  {
    pattern: /(\d+) reserved (?:test )?identifiers\b/g,
    fact: 'reservedIdentifiers',
    source: 'the identifier inventory',
  },
  {
    pattern: /(\d+) (?:test )?identifiers are reserved\b/g,
    fact: 'reservedIdentifiers',
    source: 'the identifier inventory',
  },
  {
    pattern: /(\d+) (?:are )?reserved but unminted\b/g,
    fact: 'unmintedIdentifiers',
    source: 'the identifier inventory',
  },
  {
    pattern: /(\d+) numbered documents\b/g,
    fact: 'numberedDocuments',
    source: 'the document set',
  },
  {
    pattern: /(\d+) increment tickets\b/g,
    fact: 'incrementTickets',
    source: 'the document set',
  },
  {
    pattern: /([\d.]+) ideal engineering days\b/g,
    fact: 'days',
    source: "the delivery plan's level rows",
  },
];

   
                                                                                     
  
                                                                                           
                                                                                         
                                                                                          
  
                                                                                
                                                               
   
export function statedCounts(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly derived: ProjectFacts;
}): { readonly mismatches: readonly string[] } {
  const mismatches: string[] = [];

  for (const document of facts.documents) {
    const text = withoutIncrementRows(document.text);

    for (const rule of COUNTED) {
      for (const match of text.matchAll(rule.pattern)) {
        const stated = match[1] ?? '';
        const expected = facts.derived[rule.fact];

        if (Number(stated) !== expected) {
          mismatches.push(
            `${document.name} states "${match[0]}" and ${rule.source} says ${expected}.`,
          );
        }
      }
    }
  }

  return { mismatches };
}

export function requirementCount(catalogue: string): number {
  const named = new Set<string>();

  for (const match of catalogue.matchAll(/\b(REQ-[A-Z]+-\d{3})\b/g)) {
    named.add(match[1] ?? '');
  }

  return named.size;
}

                                                                    
export function identifierCounts(strategy: string): {
  readonly reserved: number;
  readonly claimed: number;
  readonly unminted: number;
} {
  const owners = inventory(strategy);

  let claimed = 0;
  for (const owner of owners.values()) {
    if (owner !== undefined) {
      claimed += 1;
    }
  }

  return { reserved: owners.size, claimed, unminted: owners.size - claimed };
}
