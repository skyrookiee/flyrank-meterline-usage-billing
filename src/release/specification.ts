   
                                                          
  
                                                                                      
                                                                                     
                                                                                      
   

import { claimedIdentifiers, matrixRows } from './documents';

                                      
export interface CapabilitySpecification {
  readonly capability: string;
                                  
  readonly text: string;
}

                                                                              
export interface SpecificationCoverage {
                                                           
  readonly mismatches: readonly string[];
}

   
                                                                         
  
                                                                                             
                                                          
  
                                                    
                                                      
   
export function specificationCoverage(facts: {
  readonly catalogue: string;
  readonly specifications: readonly CapabilitySpecification[];
}): SpecificationCoverage {
  const mismatches: string[] = [];
  const catalogue = new Map<string, string[]>();

  for (const row of matrixRows(facts.catalogue)) {
    catalogue.set(row.capability, [...(catalogue.get(row.capability) ?? []), row.requirement]);
  }

  const specified = new Map<string, string[]>();

  for (const specification of facts.specifications) {
    const requirements = [...specification.text.matchAll(/REQ-[A-Z]+-\d{3}/g)].map(
      (found) => found[0],
    );

    specified.set(specification.capability, [...new Set(requirements)]);
  }

  for (const [capability, requirements] of catalogue) {
    const stated = specified.get(capability);

    if (stated === undefined) {
      mismatches.push(`the specifications hold no ${capability} specification.`);
      continue;
    }

    for (const requirement of requirements) {
      if (!stated.includes(requirement)) {
        mismatches.push(`the ${capability} specification holds no ${requirement}.`);
      }
    }

    for (const requirement of stated) {
      if (!requirements.includes(requirement)) {
        mismatches.push(
          `the ${capability} specification holds ${requirement}, which the catalogue does not.`,
        );
      }
    }
  }

  for (const capability of specified.keys()) {
    if (!catalogue.has(capability)) {
      mismatches.push(
        `the specifications hold a ${capability} specification, which the catalogue does not.`,
      );
    }
  }

  return { mismatches };
}

                                                                                 
export interface ScenarioMatrix {
  readonly named: number;
                                                                             
  readonly mismatches: readonly string[];
}

   
                                                                                
  
                                                                                             
            
  
                                                                                   
                                                                           
   
export function scenarioMatrix(facts: { readonly strategy: string }): ScenarioMatrix {
  const mismatches: string[] = [];
  const claimed = claimedIdentifiers(facts.strategy);
  const named = matrixIdentifiers(facts.strategy);

  for (const identifier of claimed) {
    if (!named.has(identifier)) {
      mismatches.push(`the scenario matrix names no ${identifier}, which an increment claims.`);
    }
  }

  for (const identifier of named) {
    if (!claimed.includes(identifier)) {
      mismatches.push(`the scenario matrix names ${identifier}, which no increment claims.`);
    }
  }

  return { named: named.size, mismatches };
}

                                                                                      
function matrixIdentifiers(strategy: string): Set<string> {
  const named = new Set<string>();
  const start = strategy.indexOf('## 4. The scenario matrix');
  const section = start === -1 ? '' : strategy.slice(start);

  for (const line of section.split(/\r?\n/)) {
    if (!line.startsWith('|') || line.startsWith('| ---') || line.includes('| Journey |')) {
      continue;
    }

    const cells = line.split('|');
    const column = cells[5] ?? '';

    for (const part of column.split(',')) {
      const found = part.match(/`([A-Z0-9]{2,3}-[A-Z]{3}-\d{2})`/g) ?? [];

      if (found.length === 0) {
        continue;
      }

      const first = (found[0] ?? '').replace(/`/g, '');
      const last = (found[found.length - 1] ?? '').replace(/`/g, '');
      const prefix = first.slice(0, first.lastIndexOf('-'));
      const from = Number(first.slice(first.lastIndexOf('-') + 1));
      const to = Number(last.slice(last.lastIndexOf('-') + 1));

      for (let number = from; number <= to; number += 1) {
        named.add(`${prefix}-${String(number).padStart(2, '0')}`);
      }
    }
  }

  return named;
}
