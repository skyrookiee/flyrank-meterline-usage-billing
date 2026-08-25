   
                                                                       
  
                                                                                              
                                                                                           
                                                           
  
                                                                                           
                                                                                               
                                             
  
                                                                                           
                     
  
                                         
  
                                                
   

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const applicationDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(applicationDirectory, '..');

                                             
const STRATEGY = join(repositoryRoot, 'docs', '14-testing-strategy.md');

                                                         
const LEDGER = join(repositoryRoot, 'docs', 'delivery-ledger.md');

                             
const SUITE = join(applicationDirectory, 'test');

const IDENTIFIER = /\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g;

function filesUnder(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(path));
      continue;
    }
    if (entry.name.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

   
                                                                          
  
                                                                                           
   
function inventoryRows(contents) {
  const rows = [];
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*([^|]*?)\s*\|/);
    if (match !== null) {
      const owner = match[2].trim();
      rows.push({ identifier: match[1], owner: /^CAP-\d{3}$/.test(owner) ? owner : undefined });
    }
  }
  return rows;
}

function ledgerStatuses(contents) {
  const statuses = new Map();
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\|\s*(CAP-\d{3})\s*\|[^|]*\|\s*\d+\s*\|\s*([a-z ]+?)\s*\|/);
    if (match !== null) {
      statuses.set(match[1], match[2].trim());
    }
  }
  return statuses;
}

                                                    
function suiteIdentifiers() {
  const identifiers = new Set();
  for (const file of filesUnder(SUITE)) {
    for (const match of readFileSync(file, 'utf8').matchAll(IDENTIFIER)) {
      identifiers.add(match[1]);
    }
  }
  return identifiers;
}

const rows = inventoryRows(readFileSync(STRATEGY, 'utf8'));
const statuses = ledgerStatuses(readFileSync(LEDGER, 'utf8'));
const inSuite = suiteIdentifiers();

const failures = [];
const claimed = [];
const reserved = [];

for (const row of rows) {
  if (row.owner === undefined) {
    reserved.push(row.identifier);
    continue;
  }
  claimed.push(row.identifier);
  if (statuses.get(row.owner) !== 'done') {
    continue;
  }
  if (!inSuite.has(row.identifier)) {
    failures.push(
      `${row.identifier} is claimed by ${row.owner}, which has landed, and it is in no test.`,
    );
  }
}

const named = new Set(rows.map((row) => row.identifier));
for (const identifier of [...inSuite].sort()) {
  if (!named.has(identifier)) {
    failures.push(`${identifier} is in the suite and the inventory does not name it.`);
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  process.exit(1);
}

console.log(
  `The inventory holds ${rows.length} identifiers: ${claimed.length} claimed and ${reserved.length} reserved, and every claimed one is in the suite.`,
);
