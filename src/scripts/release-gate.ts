import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  GATES,
  LIVE_CHECK,
  SECRET_CATEGORIES,
  deliveryHygiene,
  evidenceCounts,
  identifierCounts,
  levelCounts,
  observedGate,
  outcomeOf,
  PLACEHOLDER_SECRET_CATEGORIES,
  projectCounts,
  readFiles,
  requirementCoverage,
  requirementCount,
  runCommand,
  scanForSecrets,
  staleEvidenceNotes,
  statedCounts,
  uncheckedTasks,
  verdict,
} from '../release/release-gate';
import type { GateResult } from '../release/release-gate';

   
                            
  
                                                                                         
                                                                                           
                                                                                              
                        
  
                         
   

const applicationDirectory = process.cwd();
const repositoryRoot = resolve(applicationDirectory, '..');

function main(): number {
  const results: GateResult[] = [];

  const record = (result: GateResult): void => {
    results.push(result);
    process.stdout.write(
      result.outcome === 'passed'
        ? `--- ${result.gate.name}: passed\n`
        : `--- ${result.gate.name}: ${result.outcome}${result.reason === undefined ? '' : ` (${result.reason})`}\n`,
    );
  };

  for (const gate of GATES) {
    process.stdout.write(`\n=== ${gate.name} ===\n${gate.command}\n`);

    const run = runCommand(gate.command, applicationDirectory);
    const result = outcomeOf(gate, run);
    record(result);

    if (result.outcome !== 'passed') {
      process.stdout.write(`${run.output.slice(-4_000)}\n`);
    }
  }

                                                                                              
                                    
  const coverage = requirementCoverage(requirementsFromStrategy(), identifiersInSuite());
  const sourceSecrets = scanForSecrets(
    [
      ...readFiles(join(applicationDirectory, 'src'), '.ts'),
      ...readFiles(join(applicationDirectory, 'db'), '.ts'),
      ...readFiles(join(applicationDirectory, 'scripts'), '.ts'),
      ...readFiles(join(applicationDirectory, 'docker'), '.ts'),
      ...readFiles(repositoryRoot, '.md'),
    ],
    SECRET_CATEGORIES,
  );
                                                                                         
  const placeholderSecrets = scanForSecrets(
    [
      {
        path: '.env.example',
        text: readFileSync(join(applicationDirectory, '.env.example'), 'utf8'),
      },
      {
        path: '../.env.example',
        text: readFileSync(join(repositoryRoot, '.env.example'), 'utf8'),
      },
    ],
    PLACEHOLDER_SECRET_CATEGORIES,
  );
  const secrets = SECRET_CATEGORIES.map((category) => ({
    name: category.name,
    findings:
      (sourceSecrets.find((secret) => secret.name === category.name)?.findings ?? 0) +
      (placeholderSecrets.find((secret) => secret.name === category.name)?.findings ?? 0),
  }));
  const hygiene = deliveryHygiene(ledgerRows(), commits(), [
    ...commits().map((commit) => commit.hash),
    ...documentationHashes(),
  ]);
  const evidence = evidenceCounts(readFileSync(join(repositoryRoot, 'EVIDENCE.md'), 'utf8'));
  const staleNotes = staleEvidenceNotes(readFileSync(join(repositoryRoot, 'EVIDENCE.md'), 'utf8'));
  const tasks = uncheckedTasks(
    readFileSync(join(repositoryRoot, 'openspec', 'changes', 'add-meterline', 'tasks.md'), 'utf8'),
  );
  const readme = readFileSync(join(repositoryRoot, 'README.md'), 'utf8');
  const buildlog = readFileSync(join(repositoryRoot, 'BUILDLOG.md'), 'utf8');
  const ledger = readFileSync(join(repositoryRoot, 'docs', 'delivery-ledger.md'), 'utf8');
  const plan = readFileSync(join(repositoryRoot, 'docs', '15-agile-delivery-plan.md'), 'utf8');
  const manifest = readFileSync(join(repositoryRoot, 'capstone.yaml'), 'utf8');
  const validation = readFileSync(
    join(repositoryRoot, 'docs', '19-capstone-validation.md'),
    'utf8',
  );
  const catalogue = readFileSync(join(repositoryRoot, 'docs', '03-requirements.md'), 'utf8');
  const strategy = readFileSync(join(repositoryRoot, 'docs', '14-testing-strategy.md'), 'utf8');
  const counts = projectCounts({
    ledger,
    plan,
    manifest,
    readme,
    buildlog,
    validation,
  });
  const levels = levelCounts({
    ledger,
    plan,
    readme,
  });
  const identifiers = identifierCounts(strategy);
  const stated = statedCounts({
    documents: [
      { name: 'the readme', text: readme },
      { name: 'the build log', text: buildlog },
      { name: 'the manifest', text: manifest },
      { name: 'the requirement catalogue', text: catalogue },
      { name: 'the testing strategy', text: strategy },
      { name: 'the validation document', text: validation },
      {
        name: 'the handover runbook',
        text: readFileSync(join(repositoryRoot, 'docs', '20-handover-and-runbook.md'), 'utf8'),
      },
      {
        name: 'the documentation index',
        text: readFileSync(join(repositoryRoot, 'docs', 'README.md'), 'utf8'),
      },
      { name: 'the delivery ledger', text: ledger },
      { name: 'the delivery plan', text: plan },
    ],
    derived: {
      increments: counts.increments,
      levels: levels.levels.length,
      requirements: requirementCount(catalogue),
      reservedIdentifiers: identifiers.reserved,
      claimedIdentifiers: identifiers.claimed,
      unmintedIdentifiers: identifiers.unminted,
      numberedDocuments: numberedDocuments(),
      incrementTickets: incrementTickets(),
      days: counts.days,
    },
  });

  const observed: GateResult[] = [
    observedGate(
      'Requirement coverage',
      'read docs/03-requirements.md and test/',
      coverage.uncovered.length === 0,
      `uncovered: ${coverage.uncovered.join(', ')}`,
    ),
    observedGate(
      'The secret scan',
      'read src, db, scripts, docker and docs',
      secrets.every((secret) => secret.findings === 0),
      `findings: ${secrets
        .filter((secret) => secret.findings > 0)
        .map((secret) => secret.name)
        .join(', ')}`,
    ),
    observedGate(
      'Delivery hygiene',
      'read docs/delivery-ledger.md and git log',
      hygiene.withoutCommit.length === 0 &&
        hygiene.withTwoIncrements.length === 0 &&
        hygiene.unknownCommit.length === 0,
      `${hygiene.withoutCommit.length} increments carry no commit, ${hygiene.withTwoIncrements.length} commits name two increments and ${hygiene.unknownCommit.length} name a commit that is in no history`,
    ),
    observedGate(
      'The evidence capture',
      'read EVIDENCE.md',
      evidence.requirements === 65 &&
        evidence.verified === 65 &&
        evidence.pending === 0 &&
        staleNotes.length === 0,
      `${evidence.verified} verified and ${evidence.pending} pending of ${evidence.requirements}${staleNotes.length === 0 ? '' : `, and ${staleNotes.length} note(s) still say something has not been built`}`,
    ),
    observedGate(
      'The specification',
      'read openspec/changes/add-meterline/tasks.md',
      tasks === 0,
      `${tasks} task(s) are unchecked`,
    ),
    observedGate(
      'The documentation',
      'read README.md and BUILDLOG.md',
      readme.includes(
        'docker compose -f workspace/docker-compose.yml --project-directory workspace up -d --build',
      ) &&
        readme.includes(
          'docker compose -f workspace/docker-compose.yml --project-directory workspace exec app npm run seed',
        ) &&
        buildlog.includes('Where the assistant helped') &&
        buildlog.includes('Where the assistant was wrong'),
      'the run commands or the build-log sections are missing',
    ),
    observedGate(
      'The design document',
      'read docs/DESIGN.md, the plan catalogue, the migrations and the controllers',
      designAgrees(),
      'the design document does not agree with the system it describes',
    ),
    observedGate(
      "The project's counts",
      'read the delivery ledger, the delivery plan, the manifest and the documents',
      counts.mismatches.length === 0,
      counts.mismatches.join('; '),
    ),
    observedGate(
      'The level counts',
      'read the delivery ledger, the delivery plan and the readme',
      levels.mismatches.length === 0,
      levels.mismatches.join('; '),
    ),
    observedGate(
      'The stated counts',
      'read the documents that state the counts',
      stated.mismatches.length === 0,
      stated.mismatches.join('; '),
    ),
  ];

  process.stdout.write('\n=== The repository checks ===\n');
  for (const check of observed) {
    record(check);
  }

  const release = verdict(results);

  const report = [
    '# The release report',
    '',
    `**Verdict: ${release.releasable ? 'releasable' : 'not releasable'}.**`,
    ...(release.releasable ? [] : ['', `**Withheld by:** ${release.withheld.join(', ')}.`]),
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
    `**Delivery hygiene.** ${hygiene.withoutCommit.length} increments carry no commit, ${hygiene.withTwoIncrements.length} commits name two increments and ${hygiene.unknownCommit.length} name a commit that is in no history.`,
    '',
    `**The evidence capture.** ${evidence.verified} of ${evidence.requirements} requirements are verified and ${evidence.pending} are pending.`,
    '',
    `**The specification.** ${tasks} OpenSpec task(s) are unchecked.`,
    '',
    `**${LIVE_CHECK.name}.** Not observed in this run. Run \`${LIVE_CHECK.command}\` separately and deliberately; it depends on an external service and spends the operator's quota, so its outcome does not decide the verdict.`,
    '',
  ].join('\n');

  writeFileSync(join(applicationDirectory, 'RELEASE-REPORT.md'), report, 'utf8');
  process.stdout.write(`\n${report}\n`);
  process.stdout.write('The report is at RELEASE-REPORT.md.\n');

  return release.releasable ? 0 : 1;
}

function numberedDocuments(): number {
  return readdirSync(join(repositoryRoot, 'docs')).filter((name) => /^\d\d-.*\.md$/.test(name))
    .length;
}

function incrementTickets(): number {
  return readdirSync(join(repositoryRoot, 'docs', 'tickets')).filter((name) =>
    /^CAP-\d{3}\.md$/.test(name),
  ).length;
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
    const identifiers = [...(match[2] ?? '').matchAll(/(?:UT|IT|E2E)-[A-Z]{3}-\d{2}/g)].map(
      (found) => found[0],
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

   
                                                                         
  
                                                                                                
                                                                                                
                                                     
   
function designAgrees(): boolean {
  return runCommand('node scripts/check-design-document.mjs', applicationDirectory).status === 0;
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

   
                                               
  
                                                                                              
                                                                                            
                                                    
   
function documentationHashes(): string[] {
  const run = runCommand('git log --format=%H', repositoryRoot);
  if (run.status !== 0) {
    return [];
  }

  return run.output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[0-9a-f]{40}$/.test(line));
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
