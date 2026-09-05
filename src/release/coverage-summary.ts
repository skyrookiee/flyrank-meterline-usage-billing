   
                                                                   
  
                                                                                      
                                                                                     
                                                                                      
   

import { matrixRows } from './documents';

                                                                               
export interface CoverageSummary {
                                                                    
  readonly mismatches: readonly string[];
}

   
                                                                           
  
                                                                                             
                                
  
                                         
                                                               
   
export function coverageSummary(facts: { readonly catalogue: string }): CoverageSummary {
  const mismatches: string[] = [];
  const matrix = new Map<
    string,
    { requirements: number; identifiers: number; increments: Set<string> }
  >();

  for (const row of matrixRows(facts.catalogue)) {
    const held = matrix.get(row.capability) ?? {
      requirements: 0,
      identifiers: 0,
      increments: new Set<string>(),
    };
    held.requirements += 1;
    held.identifiers += row.identifiers.length;
    for (const increment of row.increments) {
      held.increments.add(increment);
    }
    matrix.set(row.capability, held);
  }

  const summary = summaryRows(facts.catalogue);

  for (const [capability, counts] of matrix) {
    const stated = summary.get(capability);

    if (stated === undefined) {
      mismatches.push(`the coverage summary holds no row for ${capability}.`);
      continue;
    }

    if (stated.requirements !== counts.requirements) {
      mismatches.push(
        `the coverage summary says ${capability} holds ${stated.requirements} requirements and the matrix holds ${counts.requirements}.`,
      );
    }

    if (stated.identifiers !== counts.identifiers) {
      mismatches.push(
        `the coverage summary says ${capability} names ${stated.identifiers} identifiers and the matrix names ${counts.identifiers}.`,
      );
    }

    if (stated.increments === undefined) {
      mismatches.push(
        `the coverage summary states no increment count for ${capability}, and the matrix names ${counts.increments.size}.`,
      );
    } else if (stated.increments !== counts.increments.size) {
      mismatches.push(
        `the coverage summary says ${capability} is delivered by ${stated.increments} increments and the matrix names ${counts.increments.size}.`,
      );
    }
  }

  for (const capability of summary.keys()) {
    if (!matrix.has(capability)) {
      mismatches.push(
        `the coverage summary holds a row for ${capability}, which the matrix does not.`,
      );
    }
  }

  return { mismatches };
}

                                                   
interface SummaryRow {
  readonly capability: string;
  readonly requirements: number;
  readonly identifiers: number;
                                                                          
  readonly increments?: number;
}

                                                    
function summaryRows(catalogue: string): Map<string, SummaryRow> {
  const rows = new Map<string, SummaryRow>();
  const lines = catalogue.split(/\r?\n/);
  let inSummary = false;

  for (const line of lines) {
    if (line.startsWith('| Capability | Requirements | Increments that deliver it |')) {
      inSummary = true;
      continue;
    }

    if (!inSummary) {
      continue;
    }

    if (!line.startsWith('|')) {
      inSummary = false;
      continue;
    }

    if (line.startsWith('| ---')) {
      continue;
    }

    const cells = line.split('|').map((cell) => cell.trim().replace(/`/g, ''));
    const capability = cells[1] ?? '';

    if (capability === '' || capability.startsWith('**')) {
      continue;
    }

    const requirements = Number(cells[2]);
    const identifiers = Number(cells[5]);

    if (!Number.isFinite(requirements) || !Number.isFinite(identifiers)) {
      continue;
    }

    const increments = /\((\d+)\)/.exec(cells[3] ?? '');

    const row: SummaryRow =
      increments === null
        ? { capability, requirements, identifiers }
        : { capability, requirements, identifiers, increments: Number(increments[1]) };

    rows.set(capability, row);
  }

  return rows;
}
