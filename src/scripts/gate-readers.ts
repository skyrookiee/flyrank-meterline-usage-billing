   
                                       
  
                                                                                      
                                                                                   
                                                                                  
                                            
   

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { applicationDirectory, repositoryRoot } from './gate-paths';
import { readFiles, runCommand } from '../release/release-gate';

export function numberedDocuments(): number {
  return numberedDocumentNames().length;
}

export function numberedDocumentNames(): string[] {
  return readdirSync(join(repositoryRoot, 'docs')).filter((name) => /^\d\d-.*\.md$/.test(name));
}

export function incrementTicketCount(): number {
  return readdirSync(join(repositoryRoot, 'docs', 'tickets')).filter((name) =>
    /^CAP-\d{3}\.md$/.test(name),
  ).length;
}

export function testFiles(): string[] {
  const found: string[] = [];

  for (const project of ['unit', 'integration', 'e2e']) {
    const directory = join(applicationDirectory, 'test', project);

    for (const name of readdirSync(directory)) {
      if (name.endsWith('.spec.ts')) {
        found.push(join(project, name));
      }
    }
  }

  return found;
}

export function capabilitySpecifications(): { capability: string; text: string }[] {
  const directory = join(repositoryRoot, 'openspec', 'changes', 'add-meterline', 'specs');
  const specifications: { capability: string; text: string }[] = [];

  for (const capability of readdirSync(directory)) {
    const file = join(directory, capability, 'spec.md');

    if (!existsSync(file)) {
      continue;
    }

    specifications.push({ capability, text: readFileSync(file, 'utf8') });
  }

  return specifications;
}

                                                                                
export function incrementTickets(): { increment: string; text: string; requirements: string[] }[] {
  const tickets: { increment: string; text: string; requirements: string[] }[] = [];
  const directory = join(repositoryRoot, 'docs', 'tickets');

  for (const name of readdirSync(directory)) {
    if (!/^CAP-\d{3}\.md$/.test(name)) {
      continue;
    }

    const text = readFileSync(join(directory, name), 'utf8');
    const line = text.match(/\*\*OpenSpec requirements:\*\*(.*)/);

    tickets.push({
      increment: name.replace('.md', ''),
      text,
      requirements:
        line === null
          ? []
          : [...(line[1] ?? '').matchAll(/REQ-[A-Z]+-\d{3}/g)].map((found) => found[0]),
    });
  }

  return tickets;
}

export function requirementsFromStrategy(): { id: string; identifiers: string[] }[] {
  const catalogue = readFileSync(join(repositoryRoot, 'docs', '03-requirements.md'), 'utf8');
  const matrix = catalogue.slice(catalogue.indexOf('### 5.2'));
  const rows: { id: string; identifiers: string[] }[] = [];

  for (const line of matrix.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`?(REQ-[A-Z]+-\d+)`?\s*\|(.*)$/);
    if (match === null) {
      continue;
    }
    const identifiers = [...(match[2] ?? '').matchAll(/(?:UT|IT|E2E)-[A-Z]{3}-\d{2}/g)].map(
      (found) => found[0],
    );
    rows.push({ id: match[1] ?? '', identifiers });
  }

  return rows;
}

export function identifiersInSuite(): string[] {
  const found = new Set<string>();

  for (const file of readFiles(join(applicationDirectory, 'test'), '.ts')) {
    for (const match of file.text.matchAll(/\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g)) {
      found.add(match[1] ?? '');
    }
  }

  return [...found];
}

   
                                                                         
  
                                                                                                
                                                                                                
                                                     
   
export function designAgrees(): boolean {
  return runCommand('node scripts/check-design-document.mjs', applicationDirectory).status === 0;
}

export function ledgerRows(): { increment: string; commit: string | undefined }[] {
  const ledger = readFileSync(join(repositoryRoot, 'docs', 'delivery-ledger.md'), 'utf8');
  const rows: { increment: string; commit: string | undefined }[] = [];

  for (const line of ledger.split(/\r?\n/)) {
    const match = line.match(/^\|\s*(CAP-\d{3})\s*\|[^|]*\|\s*\d+\s*\|[^|]*\|[^|]*\|\s*([^|]*)\|/);
    if (match === null) {
      continue;
    }
    const commits = [...(match[2] ?? '').matchAll(/`([0-9a-f]{7,})`/g)].map(
      (found) => found[1] ?? '',
    );
    rows.push({ increment: match[1] ?? '', commit: commits[0] });
  }

  return rows;
}

   
                                  
  
                                                                                           
                                                                           
   
