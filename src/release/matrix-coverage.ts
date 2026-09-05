   
                                                                    
  
                                                                                      
                                                                                     
                                                                                      
   

import { inventory, matrixRows } from './documents';

                                                                  
export interface MatrixRow {
  readonly requirement: string;
  readonly capability: string;
  readonly increments: readonly string[];
  readonly crossReferences: readonly string[];
  readonly identifiers: readonly string[];
}

                                                                            
export interface MatrixCoverage {
  readonly rows: number;
                                                                       
  readonly mismatches: readonly string[];
}

   
                                                         
  
                                                                          
   
export type RequirementOwnership = Readonly<Record<string, readonly string[]>>;

   
                                                                                              
  
                                                                                               
                                                                                                
                                                                                 
  
                                                                                            
                                                                                         
   
export function matrixCoverage(facts: {
  readonly catalogue: string;
  readonly strategy: string;
  readonly ownership: RequirementOwnership;
}): MatrixCoverage {
  const owners = inventory(facts.strategy);
  const requirements = requirementIds(facts.catalogue);
  const rows = matrixRows(facts.catalogue);
  const mismatches: string[] = [];

  const held = new Map<string, string[]>();
  for (const [increment, delivered] of Object.entries(facts.ownership)) {
    for (const requirement of delivered) {
      held.set(requirement, [...(held.get(requirement) ?? []), increment]);
    }
  }

  for (const requirement of requirements) {
    if (!rows.some((row) => row.requirement === requirement)) {
      mismatches.push(`the matrix holds no row for ${requirement}.`);
    }
  }

  for (const row of rows) {
    if (!requirements.includes(row.requirement)) {
      mismatches.push(
        `the matrix holds a row for ${row.requirement}, which the catalogue does not hold.`,
      );
    }
  }

  for (const requirement of new Set(rows.map((row) => row.requirement))) {
    const times = rows.filter((row) => row.requirement === requirement).length;

    if (times > 1) {
      mismatches.push(
        `the matrix holds ${requirement} ${times === 2 ? 'twice' : `${times} times`}.`,
      );
    }
  }

  if (rows.length !== requirements.length) {
    mismatches.push(
      `the matrix holds ${rows.length} rows and the catalogue holds ${requirements.length} requirements.`,
    );
  }

  for (const row of rows) {
    const ownersOfRow = (held.get(row.requirement) ?? []).sort();
    const named = row.increments.filter((increment) => !row.crossReferences.includes(increment));

    const missing = ownersOfRow.filter((increment) => !named.includes(increment));
    const foreign = named.filter((increment) => !ownersOfRow.includes(increment));

    if (missing.length > 0) {
      mismatches.push(
        `the row for ${row.requirement} names no ${missing.join(', ')}, which ${missing.length === 1 ? 'delivers' : 'deliver'} it.`,
      );
    }

    if (foreign.length > 0) {
      mismatches.push(
        `the row for ${row.requirement} names ${foreign.join(', ')}, which ${foreign.length === 1 ? 'does' : 'do'} not deliver it.`,
      );
    }

    const derived = orderIdentifiers(
      [...owners.entries()]
        .filter(([, owner]) => owner !== undefined && row.increments.includes(owner))
        .map(([identifier]) => identifier),
    );

    const stated = row.identifiers;
    const omitted = derived.filter((identifier) => !stated.includes(identifier));
    const wrong = stated.filter((identifier) => !derived.includes(identifier));

    if (omitted.length > 0) {
      mismatches.push(
        `the row for ${row.requirement} omits ${omitted.join(', ')}, which its increments mint.`,
      );
    }

    if (wrong.length > 0) {
      mismatches.push(
        `the row for ${row.requirement} names ${wrong.join(', ')}, which its increments do not mint.`,
      );
    }

    for (const identifier of stated) {
      if (!owners.has(identifier)) {
        mismatches.push(
          `the row for ${row.requirement} names ${identifier}, which the inventory does not hold.`,
        );
      }
    }
  }

  return { rows: rows.length, mismatches };
}

function requirementIds(catalogue: string): string[] {
  const found: string[] = [];

  for (const line of catalogue.split(/\r?\n/)) {
    const cells = line.split('|');

    if (cells.length !== 5) {
      continue;
    }

    const requirement = /REQ-[A-Z]+-\d{3}/.exec(cells[1] ?? '');

    if (requirement === null) {
      continue;
    }

    if (!/\b(Explicit|Derived|Recommended|Assumption)\b/.test(cells[3] ?? '')) {
      continue;
    }

    found.push(requirement[0]);
  }

  return found;
}

function orderIdentifiers(identifiers: readonly string[]): string[] {
  const ordered: string[] = [];

  for (const family of ['IT', 'UT', 'E2E']) {
    ordered.push(...identifiers.filter((identifier) => identifier.startsWith(`${family}-`)).sort());
  }

  return ordered;
}
