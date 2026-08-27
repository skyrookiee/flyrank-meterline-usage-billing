import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  GATES,
  SECRET_CATEGORIES,
  deliveryHygiene,
  outcomeOf,
  readFiles,
  requirementCoverage,
  runCommand,
  scanForSecrets,
  verdict,
} from '../release/release-gate';
import type { GateResult } from '../release/release-gate';

   
                            
  
                                                                                         
                                                                                           
                                                                                              
                        
  
                         
   

const applicationDirectory = process.cwd();
const repositoryRoot = resolve(applicationDirectory, '..');

                                                  
const OBSERVED_ALONGSIDE = 'The live provider check';

function main(): number {
  const results: GateResult[] = [];

  for (const gate of GATES) {
    process.stdout.write(`\n=== ${gate.name} ===\n${gate.command}\n`);

    const run = runCommand(gate.command, applicationDirectory);
    const result = outcomeOf(gate, run);
    results.push(result);

    process.stdout.write(
      result.outcome === 'passed'
        ? `--- ${gate.name}: passed\n`
        : `--- ${gate.name}: ${result.outcome}${result.reason === undefined ? '' : ` (${result.reason})`}\n`,
    );

    if (result.outcome !== 'passed') {
      process.stdout.write(`${run.output.slice(-4_000)}\n`);
    }
  }

  const coverage = requirementCoverage(requirementsFromStrategy(), identifiersInSuite());
  const secrets = scanForSecrets(
    readFiles(applicationDirectory, '.ts').concat(readFiles(repositoryRoot, '.md')),
    SECRET_CATEGORIES,
  );
  const hygiene = deliveryHygiene(ledgerRows(), commits());

  const report = [
    '# The release report',
    '',
    `**Verdict: ${verdict(results).releasable ? 'releasable' : 'not releasable'}.**`,
    '',
    '| Gate | Command | Outcome |',
    '|---|---|---|',
    ...results.map(
      (result) => `| ${result.gate.name} | \`${result.gate.command}\` | ${result.outcome} |`,
    ),
    '',
    `**Requirement coverage.** ${coverage.covered} of ${coverage.uncovered.length + coverage.covered} requirements name an identifier that is in the suite.`,
    ...(coverage.uncovered.length === 0
      ? []
      : ['', `**Uncovered requirements:** ${coverage.uncovered.join(', ')}.`]),
    '',
    '**The secret scan.** The categories searched and the findings:',
    ...secrets.map((secret) => `- ${secret.name}: ${secret.findings}`),
    '',
    `**Delivery hygiene.** ${hygiene.withoutCommit.length} increments carry no commit and ${hygiene.withTwoIncrements.length} commits name two increments.`,
    '',
    `**${OBSERVED_ALONGSIDE}.** It is recorded beside the gates and does not decide the verdict: it depends on an external service and spends the operator's quota.`,
    '',
  ].join('\n');

  writeFileSync(join(applicationDirectory, 'RELEASE-REPORT.md'), report, 'utf8');
  process.stdout.write(`\n${report}\n`);
  process.stdout.write('The report is at RELEASE-REPORT.md.\n');

  return verdict(results).releasable ? 0 : 1;
}

function requirementsFromStrategy(): { id: string; identifiers: string[] }[] {
  const catalogue = readFileSync(join(repositoryRoot, 'docs', '03-requirements.md'), 'utf8');
  const matrix = catalogue.slice(catalogue.indexOf('### 5.2'));
  const rows: { id: string; identifiers: string[] }[] = [];

  for (const line of matrix.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`?(REQ-[A-Z]+-\d+)`?\s*\|(.*)$/);
    if (match === null) {
      continue;
    }
    const identifiers = [...(match[2] ?? '').matchAll(/`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`/g)].map(
      (found) => found[1] ?? '',
    );
    rows.push({ id: match[1] ?? '', identifiers });
  }

  return rows;
}

function identifiersInSuite(): string[] {
  const found = new Set<string>();

  for (const file of readFiles(join(applicationDirectory, 'test'), '.ts')) {
    for (const match of file.text.matchAll(/\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g)) {
      found.add(match[1] ?? '');
    }
  }

  return [...found];
}

function ledgerRows(): { increment: string; commit: string | undefined }[] {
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

function commits(): { hash: string; increments: string[] }[] {
  const run = runCommand('git log --format=%h%x09%s', applicationDirectory);
  const found: { hash: string; increments: string[] }[] = [];

  for (const line of run.output.split(/\r?\n/)) {
    const [hash, subject] = line.split('\t');
    if (hash === undefined || subject === undefined) {
      continue;
    }
    found.push({
      hash,
      increments: [...subject.matchAll(/\bCAP-\d{3}\b/g)].map((match) => match[0]),
    });
  }

  return found;
}

process.exitCode = main();
