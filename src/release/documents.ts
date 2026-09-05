   
                                       
  
                                                                             
                                                                                   
                                                                                  
                                                                    
   

import type { MatrixRow } from './matrix-coverage';

                                                                                      
export function withoutIncrementRows(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => !line.startsWith('| CAP-'))
    .join('\n');
}

                                                                                        
export function inventory(strategy: string): Map<string, string | undefined> {
  const owners = new Map<string, string | undefined>();

  for (const match of strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*([^|]*?)\s*\|/gm,
  )) {
    const held = match[2] ?? '';
    owners.set(match[1] ?? '', /^CAP-\d{3}$/.test(held) ? held : undefined);
  }

  return owners;
}

                                                                   
export function matrixRows(catalogue: string): MatrixRow[] {
  const rows: MatrixRow[] = [];
  let inMatrix = false;

  for (const line of catalogue.split(/\r?\n/)) {
    if (line.startsWith('| Requirement | Capability specification |')) {
      inMatrix = true;
      continue;
    }

    if (!inMatrix) {
      continue;
    }

    if (!line.startsWith('|')) {
      inMatrix = false;
      continue;
    }

    if (line.startsWith('| ---')) {
      continue;
    }

    const cells = line.split('|');

    if (cells.length < 5) {
      continue;
    }

    const requirement = /REQ-[A-Z]+-\d{3}/.exec(cells[1] ?? '');

    if (requirement === null) {
      continue;
    }

    const increments: string[] = [];
    const crossReferences: string[] = [];

    for (const entry of (cells[3] ?? '').split(',')) {
      const increment = /CAP-\d{3}/.exec(entry);

      if (increment === null) {
        continue;
      }

      increments.push(increment[0]);

      if (entry.includes('†')) {
        crossReferences.push(increment[0]);
      }
    }

    rows.push({
      requirement: requirement[0],
      capability: (cells[2] ?? '').trim().replace(/`/g, ''),
      increments,
      crossReferences,
      identifiers: (cells[4] ?? '').match(/(?:UT|IT|E2E)-[A-Z]{3}-\d{2}/g) ?? [],
    });
  }

  return rows;
}

export interface LedgerRow {
  readonly increment: string;
  readonly title: string;
  readonly level: number;
  readonly dependencies: readonly string[];
}

export function ledgerRows(ledger: string): LedgerRow[] {
  const rows: LedgerRow[] = [];

  for (const line of ledger.split(/\r?\n/)) {
    const match = /^\|\s*(CAP-\d{3})\s*\|([^|]*)\|\s*(\d+)\s*\|\s*[a-z ]+?\s*\|([^|]*)\|/.exec(
      line,
    );

    if (match === null) {
      continue;
    }

    rows.push({
      increment: match[1] ?? '',
      title: (match[2] ?? '').trim(),
      level: Number(match[3]),
      dependencies: (match[4] ?? '').match(/CAP-\d{3}/g) ?? [],
    });
  }

  return rows;
}

export function sectionOf(document: string, heading: string): string {
  const start = document.indexOf(heading);

  if (start === -1) {
    return '';
  }

  const rest = document.slice(start + heading.length);
  const next = rest.search(/^#{1,3} /m);

  return next === -1 ? rest : rest.slice(0, next);
}

                                                                         
export function claimedIdentifiers(strategy: string): string[] {
  const claimed: string[] = [];

  for (const match of strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    claimed.push(match[1] ?? '');
  }

  return claimed;
}

                                                                                               
export function round(value: number): number {
  return Math.round(value * 10) / 10;
}

export function expandIdentifiers(cell: string): Set<string> {
  const names = new Set<string>();

  for (const part of cell.split(',')) {
    const found = part.match(/`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`/g) ?? [];

    if (found.length === 0) {
      continue;
    }

    const first = (found[0] ?? '').replace(/`/g, '');
    const last = (found[found.length - 1] ?? '').replace(/`/g, '');
    const prefix = first.slice(0, first.lastIndexOf('-'));
    const from = Number(first.slice(first.lastIndexOf('-') + 1));
    const to = Number(last.slice(last.lastIndexOf('-') + 1));

    for (let number = from; number <= to; number += 1) {
      names.add(`${prefix}-${String(number).padStart(2, '0')}`);
    }
  }

  return names;
}
