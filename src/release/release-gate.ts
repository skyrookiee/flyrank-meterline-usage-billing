import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, type Dirent } from 'node:fs';
import { join, relative, sep } from 'node:path';

   
                    
  
                                                                                             
                                                                                            
                                                                                            
                                        
  
                                                                                         
                                                                                               
                                                                                              
                                                                                             
  
                                                                                                
                                                      
   

                                    
export type GateOutcome = 'passed' | 'failed' | 'unobserved';

export interface Gate {
                         
  readonly name: string;
  readonly command: string;
  readonly expected: string;
}

export const GATES: readonly Gate[] = [
  {
    name: 'The build',
    command: 'npm run build',
    expected: 'The project builds with no error.',
  },
  {
    name: 'Static checks',
    command: 'npm run lint',
    expected: 'No warning and no error.',
  },
  {
    name: 'Formatting',
    command: 'npm run format:check',
    expected: 'Every file is formatted as the project formats them.',
  },
  {
    name: 'The unit suite',
    command: 'npm run test:unit',
    expected: 'Every unit test passes.',
  },
  {
    name: 'The integration suite',
                                                                                             
                                                                                            
                                                                
    command: 'npm run test:integration -- --runInBand',
    expected: 'Every integration test passes against a real PostgreSQL.',
  },
  {
    name: 'The end-to-end suite',
    command: 'npm run test:e2e',
    expected: 'Every end-to-end test passes against a real PostgreSQL.',
  },
  {
    name: 'Hermeticity',
    command: 'npm run ids:check',
    expected: 'The identifier inventory and the suite agree.',
  },
  {
    name: 'The evaluation pack',
    command: 'npm run pack:check',
    expected: 'The manifest names the published address and every route the service serves.',
  },
  {
    name: 'The container lifecycle',
    command: 'npm run test:integration -- --testPathPatterns "image"',
    expected: 'The image builds, the container starts, and it answers.',
  },
  {
    name: "The deployment's whole lifecycle",
    command: 'npm run lifecycle:check',
    expected:
      'The container starts in order, serves, stops cleanly, restarts with its data, and comes up on a fresh volume.',
  },
  {
    name: 'The security sweep',
    command: 'npm run test:e2e -- --testPathPatterns "security"',
    expected: 'The four security claims hold.',
  },
  {
    name: 'The behavioural probes',
    command: 'npm run test:e2e -- --testPathPatterns "acceptance-probes" --passWithNoTests=false',
    expected: 'Every named probe passes against the built system.',
  },
];

   
                           
  
                                                                                             
                                                                                               
      
   
export const LIVE_CHECK: Gate = {
  name: 'The live provider check',
  command: 'npm run live:check',
  expected: 'The configured provider answers and reports its usage.',
};

                                                                             
export interface RepositoryCheck {
                          
  readonly name: string;
  readonly command: string;
}

   
                                                   
  
                                                                                              
                                                                                              
   
export const REPOSITORY_CHECKS: readonly RepositoryCheck[] = [
  { name: 'Requirement coverage', command: 'read docs/03-requirements.md and test/' },
  { name: 'The secret scan', command: 'read src, db, scripts, docker and docs' },
  { name: 'Delivery hygiene', command: 'read docs/delivery-ledger.md and git log' },
  { name: 'The evidence capture', command: 'read EVIDENCE.md' },
  { name: 'The evidence blocks', command: 'read EVIDENCE.md and the requirement catalogue' },
  { name: 'The specification', command: 'read openspec/changes/add-meterline/tasks.md' },
  { name: 'The documentation', command: 'read README.md and BUILDLOG.md' },
  {
    name: 'The design document',
    command: 'read docs/DESIGN.md, the plan catalogue, the migrations and the controllers',
  },
  {
    name: "The project's counts",
    command: 'read the delivery ledger, the delivery plan, the manifest and the documents',
  },
  {
    name: 'The level counts',
    command: 'read the delivery ledger, the delivery plan and the readme',
  },
  { name: 'The stated counts', command: 'read the documents that state the counts' },
  {
    name: 'The traceability matrix',
    command: 'read the requirement catalogue, the identifier inventory and the increment tickets',
  },
  { name: 'The coverage summary', command: 'read the requirement catalogue' },
  {
    name: 'The delivery records',
    command: 'read the delivery ledger and the increment tickets',
  },
  {
    name: 'The delivery sequence',
    command: 'read the delivery plan and the delivery ledger',
  },
  {
    name: "The contract's public routes",
    command: "read the interface contract and the guard's public-route list",
  },
  {
    name: "The contract's routes",
    command: 'read the interface contract and the controllers',
  },
  {
    name: "The contract's error codes",
    command: 'read the interface contract and the error catalogue',
  },
  {
    name: 'The published port',
    command: 'read the compose file and the documents that state the port',
  },
  {
    name: 'The image name',
    command: 'read the compose file and the documents that state the image name',
  },
  {
    name: 'The canonical plan figures',
    command: 'read the seeded catalogue and the documents that state the figures',
  },
  {
    name: 'The scenario matrix',
    command: 'read the testing strategy and its identifier inventory',
  },
  {
    name: "The recorded event's outcomes",
    command: 'read the provider event receipt and the external integrations document',
  },
  {
    name: "The tickets' identifiers",
    command: 'read the increment tickets and the identifier inventory',
  },
  {
    name: "The tickets' contract",
    command: 'read the increment tickets and the increment contract',
  },
  {
    name: 'The commit messages',
    command: "read the application's commit messages",
  },
  {
    name: 'The sprint documents',
    command: 'read the sprint documents and the delivery ledger',
  },
  {
    name: "The tickets' commit messages",
    command: 'read the increment tickets and their commit messages',
  },
  {
    name: "The tickets' sections",
    command: 'read the increment tickets and the increment contract',
  },
  {
    name: "The increments' order",
    command: 'read the increment tickets and their levels',
  },
  {
    name: 'The estimates',
    command: 'read the increment tickets, the delivery plan and the sprint documents',
  },
  {
    name: 'The dependencies',
    command: 'read the increment tickets and the delivery plan',
  },
  {
    name: 'The exit conditions',
    command: 'read the sprint documents and their exit conditions',
  },
  {
    name: 'The documented commands',
    command: "read the documents and the application's package manifest",
  },
  {
    name: "The sprint documents' identifiers",
    command: 'read the sprint documents and the identifier inventory',
  },
  {
    name: "The evidence file's identifiers",
    command: 'read the evidence file and the identifier inventory',
  },
  {
    name: "The sprint documents' counts",
    command: 'read the sprint documents, the increment tickets and the identifier inventory',
  },
  {
    name: 'The documentation index',
    command: 'read the documentation index and the document set',
  },
  {
    name: 'The probe mapping',
    command: 'read the requirement catalogue and the validation document',
  },
  {
    name: "The documents' counts",
    command: 'read the current-state documents and the delivery ledger',
  },
  {
    name: "The validation document's probes",
    command: 'read the validation document and the suite',
  },
  {
    name: "The journeys' codes",
    command: 'read the user journeys and the error contract',
  },
  {
    name: "The contract's request fields",
    command: 'read the interface contract and the payloads the service declares',
  },
  {
    name: 'The demonstration account',
    command: 'read the testing strategy and the seed the operator runs',
  },
  {
    name: "The runbook's configuration",
    command: 'read the runbook and the configuration the service validates',
  },
  {
    name: "The model's tables",
    command: 'read the domain model and the migrations the service ships',
  },
  {
    name: "The runbook's readiness answers",
    command: 'read the runbook and the checks the service registers',
  },
  {
    name: "The contract's money fields",
    command: "read the interface contract's examples and the rule they keep",
  },
  {
    name: 'The submission pack',
    command: 'read the readme, the manifest and the build log the brief names',
  },
  {
    name: "The brief's requirement boxes",
    command: "read the brief's requirement map and the requirement catalogue",
  },
  {
    name: 'The published catalogue',
    command: 'read the seeded catalogue and the interface contract',
  },
  {
    name: 'The specifications',
    command: 'read the capability specifications and the requirement catalogue',
  },
  { name: "The gate's size", command: 'read the gate lists, the readme and the build log' },
];

export interface GateSize {
                                                
  readonly commands: number;
                                                       
  readonly repositoryChecks: number;
                                                       
  readonly total: number;
}

export function gateSize(): GateSize {
  return {
    commands: GATES.length,
    repositoryChecks: REPOSITORY_CHECKS.length,
    total: GATES.length + REPOSITORY_CHECKS.length,
  };
}

   
                                                                    
  
                                                                                                 
                                                      
   
export function statedGateSize(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly size: GateSize;
  readonly suites: number;
}): { readonly mismatches: readonly string[] } {
  const rules: readonly {
    readonly pattern: RegExp;
    readonly expected: number;
    readonly source: string;
  }[] = [
    {
      pattern: /(\d+) checks\b/g,
      expected: facts.size.total,
      source: 'the gate list',
    },
    {
      pattern: /(\d+) commands\b/g,
      expected: facts.size.commands,
      source: 'the gate list',
    },
    {
      pattern: /(\d+) repository checks\b/g,
      expected: facts.size.repositoryChecks,
      source: 'the gate list',
    },
    {
      pattern: /(\d+) suites\b/g,
      expected: facts.suites,
      source: 'the test directory',
    },
  ];

  const mismatches: string[] = [];

  for (const document of facts.documents) {
    const text = withoutIncrementRows(document.text);

    for (const rule of rules) {
      for (const match of text.matchAll(rule.pattern)) {
        const stated = Number(match[1]);

        if (stated !== rule.expected) {
          mismatches.push(
            `${document.name} states "${match[0]}" and ${rule.source} says ${rule.expected}.`,
          );
        }
      }
    }
  }

  return { mismatches };
}

   
                                           
  
                                     
                                                                            
   
export function testsReported(output: string): number | undefined {
  const match = output.match(/^Tests:\s+.*?(\d+)\s+total/m);

  return match === null ? undefined : Number(match[1]);
}

                                     
export interface GateResult {
  readonly gate: Gate;
  readonly outcome: GateOutcome;
                                                
  readonly reason: string | undefined;
}

   
                                               
  
                                                                          
   
export function verdict(results: readonly GateResult[]): {
  readonly releasable: boolean;
  readonly withheld: readonly string[];
} {
  const withheld = results
    .filter((result) => result.outcome !== 'passed')
    .map((result) => result.gate.name);

  return { releasable: withheld.length === 0, withheld };
}

                                                                            
export function outcomeOf(
  gate: Gate,
  run: { readonly status: number | null; readonly error?: unknown },
): GateResult {
  if (run.error !== undefined) {
    return { gate, outcome: 'unobserved', reason: 'the command could not be started' };
  }
  if (run.status === null) {
    return { gate, outcome: 'unobserved', reason: 'the command was stopped before it answered' };
  }
  if (run.status === 0) {
    return { gate, outcome: 'passed', reason: undefined };
  }

  return { gate, outcome: 'failed', reason: `the command exited with ${run.status}` };
}

   
                            
  
                                                                                             
                                                                                          
                                                       
   
export function requirementCoverage(
  requirements: readonly { readonly id: string; readonly identifiers: readonly string[] }[],
  inSuite: readonly string[],
): { readonly uncovered: readonly string[]; readonly covered: number } {
  const present = new Set(inSuite);
  const uncovered = requirements
    .filter((requirement) => !requirement.identifiers.some((identifier) => present.has(identifier)))
    .map((requirement) => requirement.id);

  return { uncovered, covered: requirements.length - uncovered.length };
}

   
                   
  
                                                                                              
                                                                                               
                                                           
   
export function scanForSecrets(
  files: readonly { readonly path: string; readonly text: string }[],
  categories: readonly { readonly name: string; readonly pattern: RegExp }[],
): { readonly name: string; readonly findings: number }[] {
  return categories.map((category) => ({
    name: category.name,
    findings: files.filter((file) => category.pattern.test(file.text)).length,
  }));
}

export const SECRET_CATEGORIES: readonly { readonly name: string; readonly pattern: RegExp }[] = [
  { name: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'an OpenAI key', pattern: /\bsk-[A-Za-z0-9]{16,}/ },
  { name: 'a Stripe key', pattern: /\bsk_live_[A-Za-z0-9]{16,}|\brk_live_[A-Za-z0-9]{16,}/ },
  { name: 'a webhook secret', pattern: /whsec_[A-Za-z0-9]{16,}/ },
  {
    name: 'a database password in a connection string',
                                                                                     
    pattern: /postgresql:\/\/[^:\s]+:(?!\$\{)[^@\s${}]{4,}@/,
  },
];

   
                                                     
  
                                                                                            
                                                                                            
                                                                                               
            
   
export const PLACEHOLDER_SECRET_CATEGORIES: readonly {
  readonly name: string;
  readonly pattern: RegExp;
}[] = SECRET_CATEGORIES.filter((category) => !category.name.includes('database'));

   
                        
  
                                                                                                
                                                                                               
                                                                                                
                                                              
   
export function deliveryHygiene(
  ledgerRows: readonly { readonly increment: string; readonly commit: string | undefined }[],
  commits: readonly { readonly hash: string; readonly increments: readonly string[] }[],
  knownHashes: readonly string[] = [],
): {
  readonly withoutCommit: readonly string[];
  readonly withTwoIncrements: readonly string[];
  readonly unknownCommit: readonly string[];
} {
  const withoutCommit = ledgerRows
    .filter((row) => row.commit === undefined || row.commit === '')
    .map((row) => row.increment);

  const withTwoIncrements = commits
    .filter((commit) => commit.increments.length > 1)
    .map((commit) => commit.hash);

                                                                                            
                              
  const known = new Set(knownHashes.flatMap((hash) => [hash, hash.slice(0, 7)]));

  const unknownCommit =
    knownHashes.length === 0
      ? []
      : ledgerRows
          .filter(
            (row) =>
              row.commit !== undefined &&
              row.commit !== '' &&
              !known.has(row.commit) &&
              !known.has(row.commit.slice(0, 7)),
          )
          .map((row) => row.increment);

  return { withoutCommit, withTwoIncrements, unknownCommit };
}

export function readFiles(directory: string, extension = ''): { path: string; text: string }[] {
  const found: { path: string; text: string }[] = [];

  let entries: Dirent[];

  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
                                                                         
    return found;
  }

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') {
        continue;
      }
      found.push(...readFiles(path, extension));
      continue;
    }
    if (extension !== '' && !entry.name.endsWith(extension)) {
      continue;
    }
    found.push({
      path: relative(directory, path).split(sep).join('/'),
      text: readFileSync(path, 'utf8'),
    });
  }

  return found;
}

export function isDirectory(path: string): boolean {
  return statSync(path).isDirectory();
}

                                                                             
export interface EvidenceCounts {
  readonly requirements: number;
  readonly verified: number;
  readonly pending: number;
}

                                                
export function evidenceCounts(text: string): EvidenceCounts {
  const match = text.match(
    /^\|\s*\*\*Total\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|/m,
  );

  return {
    requirements: Number(match?.[1] ?? 0),
    verified: Number(match?.[2] ?? 0),
    pending: Number(match?.[3] ?? 0),
  };
}

                                                             
export function uncheckedTasks(text: string): number {
  return (text.match(/^- \[ \]/gm) ?? []).length;
}

   
                                                                   
  
                                                                                               
                                                                                               
                                                                    
  
                                                                                                
                                                                                              
                                                                      
   
export function staleEvidenceNotes(text: string): string[] {
  const stale = [];
  const patterns = [
    /arrives with CAP-\d+/,
    /does not exist yet/,
    /no [\w ]+ exists yet/,
    /stays open until/,
    /is Sprint \d+'s/,
    /are Sprint \d+'s/,
  ];

  for (const line of text.split(/\r?\n/)) {
    const note = noteOf(line);
    if (note === null) {
      continue;
    }
    for (const pattern of patterns) {
      if (pattern.test(note)) {
        stale.push(note);
        break;
      }
    }
  }

  return stale;
}

   
                                                                         
  
                                                                                              
                     
   
function noteOf(line: string): string | null {
  if (line.startsWith('**Not demonstrated here.**')) {
    return line;
  }

  if (!/^\|\s*`REQ-[A-Z]+-\d+`\s*\|/.test(line)) {
    return null;
  }

  const cells = line.split('|');
  return cells.length > 3 ? (cells[3] ?? '').trim() : null;
}

   
                                              
  
                                                                                                
                                                                                              
                                                                                    
   
export interface ProjectCounts {
  readonly increments: number;
                                                                            
  readonly days: number;
                                                              
  readonly mismatches: readonly string[];
}

   
                                                                                       
  
                                                                                          
                                                                        
   
export function projectCounts(facts: {
  readonly ledger: string;
  readonly plan: string;
  readonly manifest: string;
  readonly readme: string;
  readonly buildlog: string;
  readonly validation: string;
}): ProjectCounts {
  const increments = [
    ...facts.ledger.matchAll(/^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*\d+\s*\|\s*done\s*\|/gm),
  ].length;

  const levels = planLevels(facts.plan);
  const days = levels.reduce((total, level) => total + level.days, 0);
  const planned = levels.reduce((total, level) => total + level.increments, 0);

  const mismatches: string[] = [];

  const total = facts.plan.match(/\*\*Total\*\*\s+\*\*([\d.]+)\*\*\s+\*\*(\d+)\*\*/);
  if (total === null) {
    mismatches.push('the delivery plan states no total.');
  } else {
    if (Number(total[1]) !== days) {
      mismatches.push(
        `the delivery plan's level rows sum to ${days} days and its total says ${total[1]}.`,
      );
    }
    if (Number(total[2]) !== planned) {
      mismatches.push(
        `the delivery plan's level rows count ${planned} increments and its total says ${total[2]}.`,
      );
    }
  }

  const manifest = facts.manifest.match(/^\s*increments:\s*(\d+)\s*$/m);
  if (manifest === null) {
    mismatches.push('the manifest states no increment count.');
  } else if (Number(manifest[1]) !== increments) {
    mismatches.push(
      `the manifest says ${manifest[1]} increments and the ledger records ${increments}.`,
    );
  }

  const effort = facts.manifest.match(/^\s*effort_ideal_days:\s*([\d.]+)\s*$/m);
  if (effort === null) {
    mismatches.push('the manifest states no effort total.');
  } else if (Number(effort[1]) !== days) {
    mismatches.push(
      `the manifest says ${effort[1]} ideal engineering days and the plan's level rows say ${days}.`,
    );
  }

  const documents: readonly { readonly name: string; readonly text: string }[] = [
    { name: 'the manifest', text: facts.manifest },
    { name: 'the readme', text: facts.readme },
    { name: 'the build log', text: facts.buildlog },
    { name: 'the validation document', text: facts.validation },
    { name: 'the delivery ledger', text: facts.ledger },
  ];

  for (const document of documents) {
    if (!document.text.includes(`${increments} increments`)) {
      mismatches.push(`${document.name} does not state ${increments} increments.`);
    }
  }

  return { increments, days, mismatches };
}

                                                  
export interface PlanLevel {
  readonly level: number;
  readonly sprint: number;
                                                                       
  readonly days: number;
  readonly increments: number;
}

                                      
export function planLevels(plan: string): PlanLevel[] {
  return [...plan.matchAll(/^\s{2}(\d+)\s+(\d+)\s+.+?\s+([\d.]+)\s+(\d+)\s*$/gm)].map((match) => ({
    level: Number(match[1]),
    sprint: Number(match[2]),
    days: Number(match[3]),
    increments: Number(match[4]),
  }));
}

export interface LevelCount {
  readonly level: number;
  readonly increments: number;
                                                                                                
  readonly days?: number;
}

                                                                
export interface LevelCounts {
                                                               
  readonly levels: readonly LevelCount[];
                                                         
  readonly mismatches: readonly string[];
}

   
                                                      
  
                                                                                               
                                             
   
export function ledgerLevels(ledger: string): LevelCount[] {
  const counts = new Map<number, number>();

  for (const match of ledger.matchAll(/^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*(\d+)\s*\|/gm)) {
    const level = Number(match[1]);
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([level, increments]) => ({ level, increments }))
    .sort((left, right) => left.level - right.level);
}

   
                                                                                        
  
                                                   
                                                                     
   
export function levelCounts(facts: {
  readonly ledger: string;
  readonly plan: string;
  readonly readme: string;
  readonly validation: string;
}): LevelCounts {
  const derived = ledgerLevels(facts.ledger);
  const planned = planLevels(facts.plan);
  const summary = summaryLevels(facts.ledger);

  const copies: readonly {
    readonly name: string;
    readonly levels: readonly LevelCount[];
    readonly total: number | undefined;
  }[] = [
    {
      name: "the delivery plan's level rows",
      levels: planned.map((level) => ({
        level: level.level,
        increments: level.increments,
        days: level.days,
      })),
      total: undefined,
    },
    {
      name: "the delivery ledger's summary table",
      levels: summary.levels,
      total: summary.total,
    },
    {
      name: "the readme's delivery table",
      levels: readmeLevels(facts.readme),
      total: undefined,
    },
    {
      name: "the validation document's ladder table",
      levels: validationLevels(facts.validation),
      total: undefined,
    },
  ];

  const mismatches: string[] = [];

  for (const copy of copies) {
    for (const level of derived) {
      const stated = copy.levels.find((candidate) => candidate.level === level.level);

      if (stated === undefined) {
        mismatches.push(`${copy.name} states no count for level ${level.level}.`);
        continue;
      }

      if (stated.increments !== level.increments) {
        mismatches.push(
          `${copy.name} says ${stated.increments} increments for level ${level.level} and the ledger's rows say ${level.increments}.`,
        );
      }

      const plannedLevel = planned.find((candidate) => candidate.level === level.level);

      if (
        stated.days !== undefined &&
        plannedLevel !== undefined &&
        stated.days !== plannedLevel.days
      ) {
        mismatches.push(
          `${copy.name} says ${stated.days} ideal engineering days for level ${level.level} and the delivery plan's level rows say ${plannedLevel.days}.`,
        );
      }
    }

    for (const stated of copy.levels) {
      if (!derived.some((level) => level.level === stated.level)) {
        mismatches.push(
          `${copy.name} says ${stated.increments} increments for level ${stated.level}, which the ledger's rows do not name.`,
        );
      }
    }

    if (copy.total !== undefined) {
      const sum = copy.levels.reduce((total, level) => total + level.increments, 0);

      if (copy.total !== sum) {
        mismatches.push(`${copy.name} totals ${copy.total} and its own rows sum to ${sum}.`);
      }
    }
  }

  return { levels: derived, mismatches };
}

                                                                                          
function summaryLevels(ledger: string): {
  readonly levels: readonly LevelCount[];
  readonly total: number | undefined;
} {
  const levels: LevelCount[] = [];
  let total: number | undefined;

  for (const line of ledger.split(/\r?\n/)) {
    const row = line.match(/^\|\s*(\d+)\s*\|\s*[^|]*\|\s*(\d+)\s*\|/);

    if (row !== null) {
      levels.push({ level: Number(row[1]), increments: Number(row[2]) });
      continue;
    }

    const stated = line.match(/^\|\s*\|\s*\*\*Total\*\*\s*\|\s*\*\*(\d+)\*\*/);
    if (stated !== null) {
      total = Number(stated[1]);
    }
  }

  return { levels, total };
}

                                                     
function readmeLevels(readme: string): LevelCount[] {
  return [...readme.matchAll(/^\|\s*(\d+)\s*\|\s*(\d+)\s*\|[^|]*\|\s*(\d+)\s*\|/gm)].map(
    (match) => ({
      level: Number(match[1]),
      increments: Number(match[3]),
    }),
  );
}

                                                                                
function validationLevels(validation: string): LevelCount[] {
  return [...validation.matchAll(/^\s{2}(\d+)\s+([A-Za-z].*?)\s+(\d+)\s+([\d.]+)\s+/gm)].map(
    (match) => ({
      level: Number(match[1]),
      increments: Number(match[3]),
      days: Number(match[4]),
    }),
  );
}

                                                                                             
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

                                                                                      
function withoutIncrementRows(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => !line.startsWith('| CAP-'))
    .join('\n');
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

                                                                                        
function inventory(strategy: string): Map<string, string | undefined> {
  const owners = new Map<string, string | undefined>();

  for (const match of strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*([^|]*?)\s*\|/gm,
  )) {
    const held = match[2] ?? '';
    owners.set(match[1] ?? '', /^CAP-\d{3}$/.test(held) ? held : undefined);
  }

  return owners;
}

                                                                  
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

                                                                   
function matrixRows(catalogue: string): MatrixRow[] {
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

function orderIdentifiers(identifiers: readonly string[]): string[] {
  const ordered: string[] = [];

  for (const family of ['IT', 'UT', 'E2E']) {
    ordered.push(...identifiers.filter((identifier) => identifier.startsWith(`${family}-`)).sort());
  }

  return ordered;
}

                                                                                    
export interface EvidenceBlocks {
  readonly blocks: number;
                                                                    
  readonly mismatches: readonly string[];
}

   
                                                              
  
                                                                                              
                                                                                           
                                          
  
                                                               
                                                                                        
   
export function evidenceBlocks(facts: {
  readonly evidence: string;
  readonly catalogue: string;
}): EvidenceBlocks {
  const capabilities = requirementCapabilities(facts.catalogue);
  const blocks = evidenceBlockRequirements(facts.evidence);
  const table = evidenceCountsByCapability(facts.evidence);
  const mismatches: string[] = [];

  for (const requirement of capabilities.keys()) {
    if (!blocks.some((block) => block.requirement === requirement)) {
      mismatches.push(`the evidence file holds no block for ${requirement}.`);
    }
  }

  for (const block of blocks) {
    if (!capabilities.has(block.requirement)) {
      mismatches.push(
        `the evidence file holds a block for ${block.requirement}, which the catalogue does not hold.`,
      );
      continue;
    }

    const missing = missingProof(block.text);

    if (missing.length > 0) {
      mismatches.push(`the block for ${block.requirement} carries no ${missing.join(' and no ')}.`);
    }
  }

  const perCapability = new Map<string, { blocks: number; proved: number }>();

  for (const block of blocks) {
    const capability = capabilities.get(block.requirement);

    if (capability === undefined) {
      continue;
    }

    const held = perCapability.get(capability) ?? { blocks: 0, proved: 0 };
    held.blocks += 1;

    if (missingProof(block.text).length === 0) {
      held.proved += 1;
    }

    perCapability.set(capability, held);
  }

  for (const [capability, counts] of perCapability) {
    const stated = table.get(capability);

    if (stated === undefined) {
      mismatches.push(`the evidence file's table holds no row for ${capability}.`);
      continue;
    }

    if (stated.requirements !== counts.blocks) {
      mismatches.push(
        `the evidence file's table says ${capability} holds ${stated.requirements} requirements and its blocks hold ${counts.blocks}.`,
      );
    }

    if (stated.verified !== counts.proved) {
      mismatches.push(
        `the evidence file's table says ${capability} has ${stated.verified} verified and its blocks hold ${counts.proved} proofs.`,
      );
    }

    if (stated.pending !== counts.blocks - counts.proved) {
      mismatches.push(
        `the evidence file's table says ${capability} has ${stated.pending} pending and its blocks hold ${counts.blocks - counts.proved}.`,
      );
    }
  }

  for (const capability of table.keys()) {
    if (capability === 'Total') {
      continue;
    }

    if (!perCapability.has(capability)) {
      mismatches.push(
        `the evidence file's table holds a row for ${capability}, which no block belongs to.`,
      );
    }
  }

  const stated = table.get('Total');
  const rows = [...perCapability.values()];
  const totals = {
    requirements: rows.reduce((sum, row) => sum + row.blocks, 0),
    verified: rows.reduce((sum, row) => sum + row.proved, 0),
    pending: rows.reduce((sum, row) => sum + row.blocks - row.proved, 0),
  };

  if (stated === undefined) {
    mismatches.push('the evidence file holds no total row.');
  } else {
    for (const [name, value, expected] of [
      ['requirements', stated.requirements, totals.requirements],
      ['verified', stated.verified, totals.verified],
      ['pending', stated.pending, totals.pending],
    ] as const) {
      if (value !== expected) {
        mismatches.push(
          `the evidence file's total row says ${value} ${name} and its rows sum to ${expected}.`,
        );
      }
    }
  }

  return { blocks: blocks.length, mismatches };
}

interface EvidenceBlock {
  readonly requirement: string;
                          
  readonly text: string;
}

                                                           
function missingProof(text: string): string[] {
  const missing: string[] = [];

  if (!text.includes('**Proof:**')) {
    missing.push('proof');
  }

  if (!text.includes('**Command:**')) {
    missing.push('command');
  }

  if (!text.includes('```')) {
    missing.push('output');
  }

  return missing;
}

function evidenceBlockRequirements(evidence: string): EvidenceBlock[] {
  const blocks: EvidenceBlock[] = [];

  for (const part of evidence.split(/^### /m).slice(1)) {
    const heading = /^(REQ-[A-Z]+-\d{3})\b/.exec(part);

    if (heading === null) {
      continue;
    }

    const next = part.indexOf('\n### ');
    blocks.push({
      requirement: heading[1] ?? '',
      text: next === -1 ? part : part.slice(0, next),
    });
  }

  return blocks;
}

                                                     
interface EvidenceCount {
  readonly capability: string;
  readonly requirements: number;
  readonly verified: number;
  readonly pending: number;
}

                                                      
function evidenceCountsByCapability(evidence: string): Map<string, EvidenceCount> {
  const rows = new Map<string, EvidenceCount>();
  let inTable = false;

  for (const line of evidence.split(/\r?\n/)) {
    if (line.startsWith('| Capability | Requirements | Verified | Pending |')) {
      inTable = true;
      continue;
    }

    if (!inTable) {
      continue;
    }

    if (!line.startsWith('|')) {
      inTable = false;
      continue;
    }

    if (line.startsWith('| ---')) {
      continue;
    }

    const cells = line.split('|').map((cell) => cell.trim().replace(/\*/g, ''));
    const capability = cells[1] ?? '';
    const requirements = Number(cells[2]);
    const verified = Number(cells[3]);
    const pending = Number(cells[4]);

    if (cells.length < 6 || capability === '') {
      continue;
    }

    if (!Number.isFinite(requirements) || !Number.isFinite(verified) || !Number.isFinite(pending)) {
      continue;
    }

    rows.set(capability, { capability, requirements, verified, pending });
  }

  return rows;
}

function requirementCapabilities(catalogue: string): Map<string, string> {
  const capabilities = new Map<string, string>();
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

    capabilities.set(requirement[0], (cells[2] ?? '').trim().replace(/`/g, ''));
  }

  return capabilities;
}

                                                                               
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

                              
export interface IncrementTicket {
  readonly increment: string;
                           
  readonly text: string;
}

                                                                           
export interface DeliveryRecords {
  readonly increments: number;
                                                              
  readonly mismatches: readonly string[];
}

   
                                                                  
  
                                                                                               
                                    
  
                                          
                                                                                      
   
export function deliveryRecords(facts: {
  readonly ledger: string;
  readonly tickets: readonly IncrementTicket[];
}): DeliveryRecords {
  const mismatches: string[] = [];
  const rows = ledgerRows(facts.ledger);

  for (const row of rows) {
    const ticket = facts.tickets.find((candidate) => candidate.increment === row.increment);

    if (ticket === undefined) {
      mismatches.push(`the ledger holds ${row.increment} and no ticket does.`);
      continue;
    }

    const title = ticketTitle(ticket.text);

    if (title !== undefined && title !== row.title) {
      mismatches.push(
        `the ledger calls ${row.increment} "${row.title}" and its ticket calls it "${title}".`,
      );
    }

    const level = ticketLevel(ticket.text);

    if (level !== undefined && level !== row.level) {
      mismatches.push(
        `the ledger puts ${row.increment} in level ${row.level} and its ticket in level ${level}.`,
      );
    }

    const depends = ticketDependencies(ticket.text);

    if (depends !== undefined && !sameIncrements(depends, row.dependencies)) {
      mismatches.push(
        `the ledger says ${row.increment} depends on ${row.dependencies.join(', ')} and its ticket on ${depends.join(', ')}.`,
      );
    }
  }

  for (const ticket of facts.tickets) {
    if (!rows.some((row) => row.increment === ticket.increment)) {
      mismatches.push(`the ledger holds no row for ${ticket.increment}.`);
    }
  }

  return { increments: rows.length, mismatches };
}

interface LedgerRow {
  readonly increment: string;
  readonly title: string;
  readonly level: number;
  readonly dependencies: readonly string[];
}

function ledgerRows(ledger: string): LedgerRow[] {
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

                                                 
function ticketTitle(ticket: string): string | undefined {
  return /^- \*\*Title:\*\* (.+)$/m.exec(ticket)?.[1]?.trim();
}

                                                                             
function ticketLevel(ticket: string): number | undefined {
  const match = /^- \*\*(?:Sprint|Maturity level):\*\* (\d+)/m.exec(ticket);

  return match === null ? undefined : Number(match[1]);
}

                                                                   
function ticketDependencies(ticket: string): string[] | undefined {
  const match = /^- \*\*Depends on:\*\* (.+)$/m.exec(ticket);

  return match === null ? undefined : ((match[1] ?? '').match(/CAP-\d{3}/g) ?? []);
}

function sameIncrements(left: readonly string[], right: readonly string[]): boolean {
  const first = [...new Set(left)].sort();
  const second = [...new Set(right)].sort();

  return (
    first.length === second.length && first.every((increment, index) => increment === second[index])
  );
}

                                                                        
export interface DeliverySequence {
  readonly increments: number;
                                                                 
  readonly mismatches: readonly string[];
}

   
                                                                           
  
                                                                                          
                                              
  
                                                         
                                                                               
   
export function deliverySequence(facts: {
  readonly plan: string;
  readonly ledger: string;
}): DeliverySequence {
  const mismatches: string[] = [];
  const planned = planIncrements(facts.plan);
  const held = ledgerRows(facts.ledger).map((row) => row.increment);

  for (const increment of planned) {
    if (!held.includes(increment)) {
      mismatches.push(`the delivery plan names ${increment} and the ledger holds no row for it.`);
    }
  }

  for (const increment of held) {
    if (!planned.includes(increment)) {
      mismatches.push(
        `the delivery ledger holds ${increment} and the delivery plan names it nowhere.`,
      );
    }
  }

  const repeated = planned.filter((increment, index) => planned.indexOf(increment) !== index);

  for (const increment of new Set(repeated)) {
    mismatches.push(`the delivery plan names ${increment} more than once.`);
  }

  return { increments: held.length, mismatches };
}

                                                     
function planIncrements(plan: string): string[] {
  const named: string[] = [];

  for (const line of plan.split(/\r?\n/)) {
    const match = /^\s{2,}(CAP-\d{3})\s{2,}\S/.exec(line);

    if (match !== null) {
      named.push(match[1] ?? '');
    }
  }

  return named;
}

                                                                         
export interface PublicRouteSurface {
  readonly routes: number;
                                                                          
  readonly mismatches: readonly string[];
}

   
                                                                               
  
                                                                                       
                                        
  
                                                                                         
                                                                                       
   
export function publicRouteSurface(facts: {
  readonly contract: string;
  readonly service: string;
  readonly health: string;
}): PublicRouteSurface {
  const mismatches: string[] = [];
  const service = servicePublicRoutes(facts.service, facts.health);
  const contract = contractPublicRoutes(facts.contract);

  for (const route of service) {
    if (!contract.includes(route)) {
      mismatches.push(`the contract's public route table does not list ${route}.`);
    }
  }

  for (const route of contract) {
    if (!service.includes(route)) {
      mismatches.push(
        `the contract's public route table lists ${route}, which the service does not exempt.`,
      );
    }
  }

  return { routes: service.length, mismatches };
}

                                                                      
function servicePublicRoutes(service: string, health: string): string[] {
  const paths = new Map<string, string>();

  for (const match of health.matchAll(/export const (\w+) = '([^']+)'/g)) {
    paths.set(match[1] ?? '', match[2] ?? '');
  }

  const routes: string[] = [];

  for (const match of service.matchAll(/method: '(\w+)',\s*\n?\s*path: '?([\w/:]+)'?,/g)) {
    routes.push(`${match[1]} ${paths.get(match[2] ?? '') ?? match[2] ?? ''}`);
  }

  return routes;
}

                                                          
function contractPublicRoutes(contract: string): string[] {
  const section = sectionOf(contract, '### 1.6 The public route surface');
  const routes: string[] = [];

  for (const match of section.matchAll(/^\|\s*`(\w+)`\s*\|\s*`([^`]+)`\s*\|/gm)) {
    routes.push(`${match[1]} ${match[2]}`);
  }

  return routes;
}

function sectionOf(document: string, heading: string): string {
  const start = document.indexOf(heading);

  if (start === -1) {
    return '';
  }

  const rest = document.slice(start + heading.length);
  const next = rest.search(/^#{1,3} /m);

  return next === -1 ? rest : rest.slice(0, next);
}

                                                         
export interface ContractRoutes {
  readonly routes: number;
                                                                      
  readonly mismatches: readonly string[];
}

   
                                                                        
  
                                                          
                                                                                          
   
export function contractRoutes(facts: {
  readonly contract: string;
  readonly service: string;
}): ContractRoutes {
  const mismatches: string[] = [];
  const served = servedRoutes(facts.service);
  const named = contractRouteMap(facts.contract);

  for (const route of served) {
    if (!named.includes(route)) {
      mismatches.push(`the service serves ${route} and the contract's route map does not name it.`);
    }
  }

  for (const route of named) {
    if (!served.includes(route)) {
      mismatches.push(`the contract's route map names ${route} and the service does not serve it.`);
    }
  }

  return { routes: served.length, mismatches };
}

function servedRoutes(service: string): string[] {
  const routes: string[] = [];

  for (const controller of service.split(/@Controller\(/).slice(1)) {
    const prefix = /^'([^']*)'/.exec(controller)?.[1] ?? '';

    for (const match of controller.matchAll(
      /@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/g,
    )) {
      const path = `/${[prefix, match[2] ?? ''].filter((part) => part !== '').join('/')}`.replace(
        /:([A-Za-z_]+)/g,
        '{$1}',
      );

      routes.push(`${(match[1] ?? '').toUpperCase()} ${path}`);
    }
  }

  return routes;
}

                                                 
function contractRouteMap(contract: string): string[] {
  const section = sectionOf(contract, '## 2. The route map');
  const routes: string[] = [];

  for (const match of section.matchAll(/^\|\s*`(\w+)`\s*\|\s*`([^`]+)`\s*\|/gm)) {
    routes.push(`${match[1]} ${match[2]}`);
  }

  return routes;
}

                                                                  
export interface ContractErrorCodes {
  readonly codes: number;
                                                            
  readonly mismatches: readonly string[];
}

   
                                                                            
  
                                                              
                                                                               
   
export function contractErrorCodes(facts: {
  readonly contract: string;
  readonly catalogue: string;
}): ContractErrorCodes {
  const mismatches: string[] = [];
  const answering = answeringCodes(facts.catalogue);
  const named = contractErrorCodeNames(facts.contract);

  for (const code of answering.keys()) {
    if (!named.has(code)) {
      mismatches.push(
        `the service answers with ${code} and the contract's catalogue does not name it.`,
      );
      continue;
    }

    const held = answering.get(code);
    const stated = named.get(code);

    if (held !== stated) {
      mismatches.push(
        `the contract's catalogue answers ${code} with ${stated} and the service answers it with ${held}.`,
      );
    }
  }

  for (const code of named.keys()) {
    if (!answering.has(code)) {
      mismatches.push(
        `the contract's catalogue names ${code} and the service does not answer with it.`,
      );
    }
  }

  return { codes: answering.size, mismatches };
}

                                                                                     
function answeringCodes(catalogue: string): Map<string, number> {
  const codes = new Map<string, number>();

  for (const match of catalogue.matchAll(/^\s{2}([A-Z][A-Z_]{3,}):\s*(\d{3}),/gm)) {
    codes.set(match[1] ?? '', Number(match[2]));
  }

  return codes;
}

                                                                                           
function contractErrorCodeNames(contract: string): Map<string, number> {
  const section = sectionOf(contract, '### 3.2 The code catalogue');
  const codes = new Map<string, number>();

  for (const match of section.matchAll(/^\|\s*`([A-Z][A-Z_]{3,})`\s*\|\s*(\d{3})\s*\|/gm)) {
    codes.set(match[1] ?? '', Number(match[2]));
  }

  return codes;
}

                                                                    
export interface PublishedPort {
  readonly port: number;
                                                            
  readonly mismatches: readonly string[];
}

   
                                                                                     
  
                                                                                              
                                              
  
                                                                      
                                                                   
   
export function publishedPortAgreement(facts: {
  readonly compose: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): PublishedPort {
  const mismatches: string[] = [];
  const port = composeDefaultPort(facts.compose);

  for (const document of facts.documents) {
    for (const stated of statedPorts(document.text)) {
      if (stated !== port) {
        mismatches.push(
          `${document.name} states the port ${stated} and the compose file publishes ${port}.`,
        );
      }
    }
  }

  return { port, mismatches };
}

function composeDefaultPort(compose: string): number {
  const match = /\$\{API_HOST_PORT:-(\d+)\}/.exec(compose);

  return match === null ? 0 : Number(match[1]);
}

   
                               
  
                                                                                         
                                                                                             
   
function statedPorts(document: string): number[] {
  const ports = new Set<number>();

  for (const match of document.matchAll(/localhost:(\d{4,5})\b|API_HOST_PORT[=:]\s*(\d{4,5})\b/g)) {
    ports.add(Number(match[1] ?? match[2]));
  }

  return [...ports];
}

                                                                
export interface ImageName {
  readonly name: string;
                                                            
  readonly mismatches: readonly string[];
}

   
                                                                         
  
                                                                              
                                                                   
   
export function imageNameAgreement(facts: {
  readonly compose: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): ImageName {
  const mismatches: string[] = [];
  const name = composeImageName(facts.compose);

  for (const document of facts.documents) {
    const stated = statedImageNames(document.text);

    if (stated.length === 0) {
      mismatches.push(`${document.name} states no image name.`);
      continue;
    }

    for (const candidate of stated) {
      if (candidate !== name) {
        mismatches.push(
          `${document.name} states the image name ${candidate} and the compose file builds ${name}.`,
        );
      }
    }
  }

  return { name, mismatches };
}

function composeImageName(compose: string): string {
  return /^\s*image:\s*(\S+)\s*$/m.exec(compose)?.[1] ?? '';
}

function statedImageNames(document: string): string[] {
  const names = new Set<string>();

  for (const match of document.matchAll(/image (?:is )?named `([a-z0-9-]+)`/gi)) {
    names.add(match[1] ?? '');
  }

  return [...names];
}

                                                              
export interface PlanFigures {
                         
  readonly code: string;
  readonly calls: number;
  readonly tokens: number;
                                      
  readonly budget: number;
                                                
  readonly callPrice: number;
                                                         
  readonly inputPrice: number;
                                                          
  readonly cachedPrice: number;
                                                    
  readonly outputPrice: number;
  readonly version: string;
}

                                                                          
export interface CanonicalPlanFigures {
  readonly plans: number;
                                                          
  readonly mismatches: readonly string[];
}

   
                                                                                   
  
                                                                                             
                                                                             
   
export function canonicalPlanFigures(facts: {
  readonly migration: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): CanonicalPlanFigures {
  const mismatches: string[] = [];
  const seeded = seededPlanFigures(facts.migration);

  for (const document of facts.documents) {
    for (const plan of seeded) {
      const stated = documentPlanFigures(document.text, plan.code);

      if (stated === undefined) {
        mismatches.push(`${document.name} states no figures for the ${plan.code} plan.`);
        continue;
      }

      for (const [label, value] of Object.entries(stated)) {
        const expected = plan[label as keyof PlanFigures];

        if (value !== expected) {
          mismatches.push(
            `${document.name} states ${label} ${value} for the ${plan.code} plan and the catalogue holds ${expected}.`,
          );
        }
      }
    }
  }

  return { plans: seeded.length, mismatches };
}

                                                               
function seededPlanFigures(migration: string): PlanFigures[] {
  const plans: PlanFigures[] = [];

  for (const match of migration.matchAll(
    /\('(\w+)',\s*'[^']*',\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*'(\w+)'\)/g,
  )) {
    plans.push({
      code: match[1] ?? '',
      calls: Number(match[2]),
      tokens: Number(match[3]),
      budget: Number(match[4]),
      callPrice: Number(match[5]),
      inputPrice: Number(match[6]),
      cachedPrice: Number(match[7]),
      outputPrice: Number(match[8]),
      version: match[9] ?? '',
    });
  }

  return plans;
}

function documentPlanFigures(document: string, code: string): Partial<PlanFigures> | undefined {
  const row = new RegExp(`^\\|\\s*${code === 'free' ? 'Free' : 'Pro'}\\s*\\|(.*)$`, 'm').exec(
    document,
  );

  if (row === null) {
    return undefined;
  }

  const cells = (row[1] ?? '')
    .split('|')
    .map((cell) => cell.trim())
    .filter((cell) => cell !== '');

  const numbers = cells.map((cell) => {
    const digits = /^[\s]*([\d,]+)/.exec(cell);

    return digits === null ? Number.NaN : Number((digits[1] ?? '').replace(/,/g, ''));
  });

  if (numbers.length < 8) {
    return undefined;
  }

  return {
    calls: numbers[0] ?? 0,
    tokens: numbers[1] ?? 0,
    budget: numbers[2] ?? 0,
    callPrice: numbers[3] ?? 0,
    inputPrice: numbers[4] ?? 0,
    cachedPrice: numbers[5] ?? 0,
    outputPrice: numbers[6] ?? 0,
    version: cells[7] ?? '',
  };
}

                                                                                 
export interface PublishedPlanCatalogue {
  readonly plans: number;
                                                                        
  readonly mismatches: readonly string[];
}

   
                                                                                     
  
                                                                                       
                                                                       
   
export function publishedPlanCatalogue(facts: {
  readonly migration: string;
  readonly contract: string;
}): PublishedPlanCatalogue {
  const mismatches: string[] = [];
  const seeded = seededPlanFigures(facts.migration);
  const published = contractPlanCatalogue(facts.contract);

  for (const plan of seeded) {
    const stated = published.get(plan.code);

    if (stated === undefined) {
      mismatches.push(`the contract publishes no ${plan.code} plan.`);
      continue;
    }

    for (const [label, expected] of Object.entries(plan)) {
      if (label === 'code' || label === 'version') {
        continue;
      }

      const value = stated[label];

      if (value !== undefined && value !== expected) {
        mismatches.push(
          `the contract publishes ${label} ${value} for the ${plan.code} plan and the catalogue holds ${expected}.`,
        );
      }
    }
  }

  for (const code of published.keys()) {
    if (!seeded.some((plan) => plan.code === code)) {
      mismatches.push(`the contract publishes a ${code} plan that the catalogue does not hold.`);
    }
  }

  return { plans: seeded.length, mismatches };
}

                                                                                           
function contractPlanCatalogue(contract: string): Map<string, Record<string, number | string>> {
  const published = new Map<string, Record<string, number | string>>();
  const block = [...contract.matchAll(/```json\s*([\s\S]*?)```/g)].find((found) =>
    (found[1] ?? '').includes('"plans"'),
  );

  if (block === undefined) {
    return published;
  }

  let answer: unknown;

  try {
    answer = JSON.parse(block[1] ?? '');
  } catch {
    return published;
  }

  const plans = (answer as { plans?: Record<string, number | string>[] }).plans ?? [];

  for (const plan of plans) {
    const pricing = (plan['pricing'] ?? {}) as Record<string, number | string>;

    published.set(String(plan['code'] ?? ''), {
      calls: Number(plan['monthlyApiCallLimit'] ?? 0),
      tokens: Number(plan['monthlyAiTokenLimit'] ?? 0),
      budget: Number(plan['monthlyCostBudgetNano'] ?? 0),
      callPrice: Number(pricing['apiCallNano'] ?? 0),
      inputPrice: Number(pricing['freshInputTokenNano'] ?? 0),
      cachedPrice: Number(pricing['cachedInputTokenNano'] ?? 0),
      outputPrice: Number(pricing['outputTokenNano'] ?? 0),
      version: String(pricing['version'] ?? ''),
    });
  }

  return published;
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

                                                                         
function claimedIdentifiers(strategy: string): string[] {
  const claimed: string[] = [];

  for (const match of strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    claimed.push(match[1] ?? '');
  }

  return claimed;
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

                                                                               
export interface EventOutcomes {
  readonly outcomes: readonly string[];
                                                                 
  readonly mismatches: readonly string[];
}

   
                                                                             
  
                                                                           
                                                                                     
   
export function eventOutcomes(facts: {
  readonly code: readonly { readonly name: string; readonly text: string }[];
  readonly document: string;
}): EventOutcomes {
  const mismatches: string[] = [];
  const written = new Set<string>();

  for (const source of facts.code) {
    const type = /export type \w*Outcome = ([^;]+);/.exec(source.text);

    if (type !== null) {
      for (const name of (type[1] ?? '').match(/'(\w+)'/g) ?? []) {
        written.add(name.replace(/'/g, ''));
      }
    }

    for (const name of source.text.match(/outcome: '(\w+)'/g) ?? []) {
      written.add(name.replace(/outcome: '/, '').replace(/'/g, ''));
    }
  }

  const named = new Set<string>();
  const set = /closed set: ([^.]+)\./.exec(facts.document);

  if (set !== null) {
    for (const name of (set[1] ?? '').match(/`(\w+)`/g) ?? []) {
      named.add(name.replace(/`/g, ''));
    }
  }

  for (const name of named) {
    if (!written.has(name)) {
      mismatches.push(`the document names the outcome ${name} and the service never writes it.`);
    }
  }

  for (const name of written) {
    if (!named.has(name)) {
      mismatches.push(`the service writes the outcome ${name} and the document does not name it.`);
    }
  }

  return { outcomes: [...written].sort(), mismatches };
}

                                                                                        
export interface TicketIdentifiers {
                                                                
  readonly tickets: number;
                                                                                 
  readonly mismatches: readonly string[];
}

   
                                                                             
  
                                                                
                                                        
   
export function ticketIdentifiers(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly strategy: string;
}): TicketIdentifiers {
  const mismatches: string[] = [];
  const owned = new Map<string, string>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    owned.set(match[1] ?? '', match[2] ?? '');
  }

  let stated = 0;

  for (const ticket of facts.tickets) {
    const line = /^- \*\*Test identifiers minted:\*\* (.+)$/m.exec(ticket.text);

    if (line === null) {
      continue;
    }

    const identifiers = (line[1] ?? '').match(/(?:UT|IT|E2E)-[A-Z]{3}-\d{2}/g) ?? [];

    if (identifiers.length === 0) {
      continue;
    }

    stated += 1;

    for (const identifier of identifiers) {
      if (owned.get(identifier) !== ticket.increment) {
        mismatches.push(
          `${ticket.increment} names ${identifier}, which ${owned.get(identifier) ?? 'no increment'} owns.`,
        );
      }
    }
  }

  return { tickets: stated, mismatches };
}

                                                                                  
const KINDS_NOT_COVERED = '**The kinds this increment does not cover:**';

                                                                              
export interface TicketContract {
  readonly tickets: number;
                                                                               
  readonly mismatches: readonly string[];
}

   
                                                     
  
                                                                                                
                           
  
                                     
                                                                                  
   
export function ticketContract(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): TicketContract {
  const mismatches: string[] = [];

  for (const ticket of facts.tickets) {
    const scenarios = (ticket.text.match(/\*\*Given\*\*/g) ?? []).length;

    if (scenarios >= 6 || ticket.text.includes(KINDS_NOT_COVERED)) {
      continue;
    }

    mismatches.push(
      `${ticket.increment} carries ${scenarios} scenarios and does not name the kinds it does not cover.`,
    );
  }

  return { tickets: facts.tickets.length, mismatches };
}

                                                                                                 
export interface MaturityOrder {
  readonly increments: number;
                                                           
  readonly mismatches: readonly string[];
}

   
                                                                                    
  
                                                                                               
                                               
  
                                     
                                                                             
   
export function maturityOrder(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): MaturityOrder {
  const levels = new Map<string, number>();
  const dependencies = new Map<string, string[]>();

  for (const ticket of facts.tickets) {
    const level = /^- \*\*(?:Maturity level|Sprint):\*\* (\d+)/m.exec(ticket.text);
    const depends = /^- \*\*Depends on:\*\* (.+)$/m.exec(ticket.text);

    if (level !== null) {
      levels.set(ticket.increment, Number(level[1]));
    }

    dependencies.set(ticket.increment, (depends?.[1] ?? '').match(/CAP-\d{3}/g) ?? []);
  }

  const reached = new Map<string, number>();

  const deepest = (increment: string, seen: Set<string>): number => {
    const known = reached.get(increment);

    if (known !== undefined) {
      return known;
    }

    if (seen.has(increment)) {
      return levels.get(increment) ?? 0;
    }

    seen.add(increment);

    let deepestLevel = levels.get(increment) ?? 0;

    for (const dependency of dependencies.get(increment) ?? []) {
      if (!levels.has(dependency)) {
        continue;
      }

      deepestLevel = Math.max(deepestLevel, deepest(dependency, seen));
    }

    reached.set(increment, deepestLevel);

    return deepestLevel;
  };

  const mismatches: string[] = [];

  for (const ticket of facts.tickets) {
    const level = levels.get(ticket.increment);

    if (level === undefined) {
      continue;
    }

    const reachedLevel = deepest(ticket.increment, new Set<string>());

    if (reachedLevel > level) {
      mismatches.push(
        `${ticket.increment} is at level ${level} and reaches level ${reachedLevel} through its dependencies.`,
      );
    }
  }

  return { increments: facts.tickets.length, mismatches };
}

                                                                                     
export interface TicketSections {
  readonly tickets: number;
                                                                      
  readonly mismatches: readonly string[];
}

   
                                                             
  
                                                                                         
                                                                           
  
                                     
                                                                                           
   
export function ticketSections(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): TicketSections {
  const mismatches: string[] = [];
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  for (const ticket of facts.tickets) {
    const found = [...ticket.text.matchAll(/^## ([A-H])\. /gm)].map((match) => match[1] ?? '');

    if (found.join('') !== letters.join('')) {
      mismatches.push(
        `${ticket.increment} carries the sections ${found.join(', ') || 'none'} and not the eight the contract names.`,
      );
    }

    if (!/^- \*\*Depends on:\*\* .+$/m.test(ticket.text)) {
      mismatches.push(`${ticket.increment} states no dependency.`);
    }

    if (!/^- \*\*Unblocks:\*\* .+$/m.test(ticket.text)) {
      mismatches.push(`${ticket.increment} states no increment it unblocks.`);
    }
  }

  return { tickets: facts.tickets.length, mismatches };
}

                                                                  
export interface CommitContract {
  readonly types: readonly string[];
  readonly messages: number;
                                                                       
  readonly mismatches: readonly string[];
}

   
                                                                  
  
                                                                                               
                                                     
  
                                   
                                                                                 
   
export function commitContract(facts: { readonly subjects: readonly string[] }): CommitContract {
  const types = [
    'feat',
    'fix',
    'test',
    'chore',
    'docs',
    'refactor',
    'build',
    'ci',
    'perf',
    'style',
  ];
  const mismatches: string[] = [];

  for (const subject of facts.subjects) {
    const form = /^(\w+)\((CAP-\d{3})\): (.+)$/.exec(subject);

    if (form === null) {
      mismatches.push(`the message "${subject}" does not carry the contract's form.`);
      continue;
    }

    const type = form[1] ?? '';

    if (!types.includes(type)) {
      mismatches.push(
        `the message "${subject}" carries the type ${type}, which the contract does not list.`,
      );
    }

    const named = subject.match(/CAP-\d{3}/g) ?? [];

    if (named.length > 1) {
      mismatches.push(`the message "${subject}" names ${named.length} increments.`);
    }
  }

  return { types, messages: facts.subjects.length, mismatches };
}

                                                              
export interface SprintDocuments {
  readonly documents: number;
                                                              
  readonly mismatches: readonly string[];
}

   
                                                           
  
                                                                                               
                                                     
  
                                                            
                                                                                
   
export function sprintDocuments(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly ledger: string;
}): SprintDocuments {
  const mismatches: string[] = [];
  const held = new Map<number, string[]>();

  for (const line of facts.ledger.split(/\r?\n/)) {
    const match = /^\|\s*(CAP-\d{3})\s*\|[^|]*\|\s*(\d+)\s*\|/.exec(line);

    if (match !== null) {
      const level = Number(match[2]);
      held.set(level, [...(held.get(level) ?? []), match[1] ?? '']);
    }
  }

  for (const document of facts.documents) {
    const level = /^# (?:\d{2} \u00b7 )?Sprint (\d+)/m.exec(document.text);

    if (level === null) {
      continue;
    }

    const number = Number(level[1]);
    const increments: string[] = [];
    let effort = 0;

    for (const line of document.text.split(/\r?\n/)) {
      const row = /^\|\s*(CAP-\d{3})\s*\|[^|]*\|\s*([\d.]+)\s*\|/.exec(line);

      if (row !== null) {
        increments.push(row[1] ?? '');
        effort += Number(row[2]);
        continue;
      }

      const total = /\|\s*\|\s*\*\*Total\*\*\s*\|\s*\*\*([\d.]+)\*\*/.exec(line);

      if (total !== null) {
        const stated = Number(total[1]);

        if (Math.abs(stated - effort) > 0.01) {
          mismatches.push(
            `${document.name} states a total of ${stated} and its own increments come to ${round(effort)}.`,
          );
        }
      }
    }

    const recorded = (held.get(number) ?? []).sort();
    const named = [...increments].sort();

    for (const increment of named) {
      if (!recorded.includes(increment)) {
        mismatches.push(
          `${document.name} names ${increment}, which the ledger does not hold at level ${number}.`,
        );
      }
    }

    for (const increment of recorded) {
      if (!named.includes(increment)) {
        mismatches.push(
          `${document.name} names no ${increment}, which the ledger holds at level ${number}.`,
        );
      }
    }
  }

  return { documents: facts.documents.length, mismatches };
}

                                                                                               
function round(value: number): number {
  return Math.round(value * 10) / 10;
}

                                                                                 
export interface TicketCommitMessages {
  readonly tickets: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                  
  
                                                                                            
             
  
                                     
                                                                                
   
export function ticketCommitMessages(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
}): TicketCommitMessages {
  const mismatches: string[] = [];

  for (const ticket of facts.tickets) {
    const block = /```text\r?\n(.*?)\r?\n```/s.exec(ticket.text);

    if (block === null) {
      mismatches.push(`${ticket.increment} states no commit message.`);
      continue;
    }

    const first = (block[1] ?? '').split(/\r?\n/)[0] ?? '';
    const form = /^(\w+)\((CAP-\d{3})\): (.+)$/.exec(first);

    if (form === null) {
      mismatches.push(
        `${ticket.increment} states the message "${first}", which does not carry the contract's form.`,
      );
      continue;
    }

    if (form[2] !== ticket.increment) {
      mismatches.push(
        `${ticket.increment} states the message "${first}", which names another increment.`,
      );
    }
  }

  return { tickets: facts.tickets.length, mismatches };
}

                                                                          
export interface IncrementEstimates {
  readonly increments: number;
                                                        
  readonly mismatches: readonly string[];
}

   
                                                                                   
  
                                                                                          
                                                                          
  
                                                                                 
                                                           
   
export function incrementEstimates(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly plan: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): IncrementEstimates {
  const mismatches: string[] = [];
  const byLevel = new Map<number, number>();

  for (const ticket of facts.tickets) {
    const days = /^- \*\*Estimated effort:\*\* ([\d.]+) ideal days$/m.exec(ticket.text);
    const level = /^- \*\*(?:Maturity level|Sprint):\*\* (\d+)/m.exec(ticket.text);

    if (days === null || level === null) {
      continue;
    }

    const effort = Number(days[1]);

    if (effort < 0.5 || effort > 3) {
      mismatches.push(
        `${ticket.increment} is estimated at ${effort} ideal days, which is outside half a day and three days.`,
      );
    }

    const number = Number(level[1]);
    byLevel.set(number, (byLevel.get(number) ?? 0) + effort);
  }

  for (const level of planLevels(facts.plan)) {
    const sum = byLevel.get(level.level);

    if (sum === undefined) {
      continue;
    }

    if (Math.abs(level.days - sum) > 0.01) {
      mismatches.push(
        `the delivery plan gives level ${level.level} ${level.days} ideal days and its increments come to ${round(sum)}.`,
      );
    }
  }

  for (const document of facts.documents) {
    const level = /^# (?:\d{2} \u00b7 )?Sprint (\d+)/m.exec(document.text);

    if (level === null) {
      continue;
    }

    const sum = byLevel.get(Number(level[1]));

    if (sum === undefined) {
      continue;
    }

    const total = statedTotal(document.text);

    if (total !== undefined && Math.abs(total - sum) > 0.01) {
      mismatches.push(
        `${document.name} states a total of ${total} ideal days and the increments behind it come to ${round(sum)}.`,
      );
    }
  }

  return { increments: facts.tickets.length, mismatches };
}

function statedTotal(text: string): number | undefined {
  const row = /\|\s*\|\s*\*\*Total\*\*\s*\|\s*\*\*([\d.]+)\*\*/.exec(text);

  if (row !== null) {
    return Number(row[1]);
  }

  const sentence = /Total(?: effort)?:?\s+([\d.]+) ideal days/.exec(text);

  return sentence === null ? undefined : Number(sentence[1]);
}

                                                                                       
export interface DependencyNames {
  readonly increments: number;
                                                                
  readonly mismatches: readonly string[];
}

   
                                                                                              
  
                                                                                                
                                  
  
                                                           
                                                           
   
export function dependencyNames(facts: {
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly plan: string;
}): DependencyNames {
  const mismatches: string[] = [];
  const known = new Set(facts.tickets.map((ticket) => ticket.increment));
  const dependencies = new Map<string, string[]>();

  for (const ticket of facts.tickets) {
    const depends = /^- \*\*Depends on:\*\* (.+)$/m.exec(ticket.text);
    const named = (depends?.[1] ?? '').match(/CAP-\d{3}/g) ?? [];

    dependencies.set(ticket.increment, named);

    for (const dependency of named) {
      if (!known.has(dependency)) {
        mismatches.push(`${ticket.increment} depends on ${dependency}, which no increment holds.`);
      }
    }
  }

  const order = planOrder(facts.plan);
  const position = new Map(order.map((increment, index) => [increment, index]));

  for (const increment of order) {
    for (const dependency of dependencies.get(increment) ?? []) {
      const earlier = position.get(dependency);

      if (earlier !== undefined && earlier > (position.get(increment) ?? 0)) {
        mismatches.push(
          `the delivery plan lists ${increment} before ${dependency}, which it depends on.`,
        );
      }
    }
  }

  return { increments: facts.tickets.length, mismatches };
}

function planOrder(plan: string): string[] {
  const order: string[] = [];

  for (const line of plan.split(/\r?\n/)) {
    const match = /^\s{2,}(CAP-\d{3})\s{2,}\S/.exec(line);

    if (match !== null) {
      order.push(match[1] ?? '');
    }
  }

  return order;
}

                                                                  
export interface ExitConditions {
  readonly documents: number;
                                                                     
  readonly mismatches: readonly string[];
}

   
                                                                                    
  
                                                                                             
  
                                    
                                                                       
   
export function exitConditions(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): ExitConditions {
  const mismatches: string[] = [];

  for (const document of facts.documents) {
    const heading = document.text.search(/^#{2,3} .*Exit conditions.*$/m);

    if (heading === -1) {
      mismatches.push(`${document.name} states no exit condition.`);
      continue;
    }

    const rest = document.text.slice(heading);
    const end = rest.slice(1).search(/^#{2,3} /m);
    const section = end === -1 ? rest : rest.slice(0, end + 1);
    const commands = section.match(/`npm run [^`]+`/g) ?? [];

    if (commands.length === 0) {
      mismatches.push(`${document.name} states an exit condition that names no command.`);
    }
  }

  return { documents: facts.documents.length, mismatches };
}

                                                                          
export interface DocumentedCommands {
  readonly commands: number;
                                                            
  readonly mismatches: readonly string[];
}

                                                                                
const NPM_COMMANDS = ['ci', 'install', 'audit', 'publish', 'link', 'run', 'test'];

   
                                                                                  
  
                                                                                               
  
                                                                                 
                                                                                   
   
export function documentedCommands(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly scripts: readonly string[];
}): DocumentedCommands {
  const mismatches: string[] = [];
  const known = new Set(facts.scripts);
  const seen = new Set<string>();

  for (const document of facts.documents) {
    for (const line of document.text.split(/\r?\n/)) {
                                                                                      
      if (line.trimStart().startsWith('>')) {
        continue;
      }

      for (const match of line.matchAll(/npm run ([\w:.-]+)/g)) {
        const command = match[1] ?? '';

        if (known.has(command) || NPM_COMMANDS.includes(command)) {
          continue;
        }

        seen.add(command);
        mismatches.push(
          `${document.name} names \`npm run ${command}\`, which the application does not have.`,
        );
      }
    }
  }

  return { commands: seen.size, mismatches };
}

                                                                              
export interface SprintIdentifiers {
  readonly rows: number;
                                                            
  readonly mismatches: readonly string[];
}

   
                                                                                 
  
                                                                                                
                                                  
  
                                                                         
                                                                                   
   
export function sprintIdentifiers(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly strategy: string;
}): SprintIdentifiers {
  const mismatches: string[] = [];
  const owned = new Map<string, string[]>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    owned.set(match[2] ?? '', [...(owned.get(match[2] ?? '') ?? []), match[1] ?? '']);
  }

  let rows = 0;

  for (const document of facts.documents) {
    for (const line of document.text.split(/\r?\n/)) {
      if (!line.startsWith('| CAP-')) {
        continue;
      }

      const cells = line.split('|').map((cell) => cell.trim());

      if (cells.length < 7) {
        continue;
      }

      const increment = cells[1] ?? '';
      const named = expandIdentifiers(cells[cells.length - 2] ?? '');

      if (named.size === 0) {
        continue;
      }

      rows += 1;

      const minted = new Set(owned.get(increment) ?? []);

      for (const identifier of named) {
        if (!minted.has(identifier)) {
          mismatches.push(
            `${document.name} names ${identifier} for ${increment}, which the increment does not mint.`,
          );
        }
      }

      for (const identifier of minted) {
        if (!named.has(identifier)) {
          mismatches.push(
            `${document.name} names no ${identifier} for ${increment}, which the increment mints.`,
          );
        }
      }
    }
  }

  return { rows, mismatches };
}

function expandIdentifiers(cell: string): Set<string> {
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

                                                                    
export interface EvidenceIdentifiers {
  readonly blocks: number;
                                                                      
  readonly mismatches: readonly string[];
}

   
                                                                                                 
  
                                                                                        
  
                                                                      
                                                                                               
   
export function evidenceIdentifiers(facts: {
  readonly evidence: string;
  readonly strategy: string;
}): EvidenceIdentifiers {
  const mismatches: string[] = [];
  const held = new Set<string>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*CAP-\d{3}\s*\|/gm,
  )) {
    held.add(match[1] ?? '');
  }

  const blocks = facts.evidence.split(/^### /m).slice(1);
  let count = 0;

  for (const block of blocks) {
    const requirement = /^(REQ-[A-Z]+-\d{3})/.exec(block);

    if (requirement === null) {
      continue;
    }

    count += 1;

    for (const match of block.matchAll(/\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g)) {
      const identifier = match[1] ?? '';

      if (!held.has(identifier)) {
        mismatches.push(
          `the block for ${requirement[1]} names ${identifier}, which the suite does not hold.`,
        );
      }
    }
  }

  return { blocks: count, mismatches };
}

                                                                                       
export interface SprintCounts {
  readonly documents: number;
                                                                               
  readonly mismatches: readonly string[];
}

const TENS: Readonly<Record<string, number>> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const ONES: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

   
                                             
  
                                                                                       
                                                                                         
                                                                                         
   
const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
  ...compositeNumbers(),
};

function compositeNumbers(): Record<string, number> {
  const numbers: Record<string, number> = {};

  for (const [tens, base] of Object.entries(TENS)) {
    for (const [one, value] of Object.entries(ONES)) {
      numbers[`${tens}-${one}`] = base + value;
    }
  }

  return numbers;
}
   
                                                                                             
  
                                                                                                
                                     
  
                                                                                        
                                                                                                 
   
export function sprintCounts(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly tickets: readonly { readonly increment: string; readonly text: string }[];
  readonly strategy: string;
  readonly ledger?: string;
}): SprintCounts {
  const mismatches: string[] = [];
  const owned = new Map<string, string[]>();

  for (const match of facts.strategy.matchAll(
    /^\|\s*`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`\s*\|\s*(CAP-\d{3})\s*\|/gm,
  )) {
    owned.set(match[2] ?? '', [...(owned.get(match[2] ?? '') ?? []), match[1] ?? '']);
  }

  const levels = new Map<string, number>();

  for (const ticket of facts.tickets) {
    const level = /^- \*\*(?:Maturity level|Sprint):\*\* (\d+)/m.exec(ticket.text);

    if (level !== null) {
      levels.set(ticket.increment, Number(level[1]));
    }
  }

  for (const document of facts.documents) {
    const sprint = /^# (?:\d{2} \u00b7 )?Sprint (\d+)/m.exec(document.text);

    if (sprint === null) {
      continue;
    }

    const minted = new Set<string>();

    for (const [increment, level] of levels) {
      if (level === Number(sprint[1])) {
        for (const identifier of owned.get(increment) ?? []) {
          minted.add(identifier);
        }
      }
    }

    for (const match of document.text.matchAll(/(\d+|[a-z-]+) test identifiers/g)) {
      const word = match[1] ?? '';
      const stated = /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[word];

      if (stated === undefined) {
        continue;
      }

      if (stated !== minted.size) {
        mismatches.push(
          `${document.name} states ${stated} test identifiers and its increments mint ${minted.size}.`,
        );
      }
    }

    if (facts.ledger !== undefined) {
      const held = facts.ledger
        .split(/\r?\n/)
        .filter((line) => line.startsWith('| CAP-'))
        .filter((line) => {
          const match = /^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*(\d+)\s*\|/.exec(line);
          return match !== null && Number(match[1]) === Number(sprint[1]);
        }).length;

      for (const match of document.text.matchAll(
        /(?:one of the|order of the|every one of the|the) (\d+|[a-z-]+) increments(?: each carry| in this sprint| touch)/g,
      )) {
        const word = match[1] ?? '';
        const stated = /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[word];

        if (stated === undefined) {
          continue;
        }

        if (stated !== held) {
          mismatches.push(
            `${document.name} states ${stated} increments and the ledger holds ${held} at level ${sprint[1]}.`,
          );
        }
      }
    }

    const total = document.text.match(/^\|\s*\|\s*\*\*Total\*\*\s*\|.*$/m);

    if (total !== null) {
      const cells = (total[0] ?? '')
        .split('|')
        .map((cell) => cell.trim())
        .filter((cell) => cell.length > 0);
      const cell = cells[cells.length - 1] ?? '';
      const named = expandIdentifiers(cell);

      if (named.size > 0) {
        for (const identifier of named) {
          if (!minted.has(identifier)) {
            mismatches.push(
              `${document.name} names ${identifier}, which its increments do not mint.`,
            );
          }
        }

        for (const identifier of minted) {
          if (!named.has(identifier)) {
            mismatches.push(`${document.name} names no ${identifier}, which its increments mint.`);
          }
        }
      } else {
        const numbers = [...cell.matchAll(/\b(\d+)\b/g)].map((match) => Number(match[1]));
        const stated = numbers.reduce((total, number) => total + number, 0);

        if (stated !== minted.size) {
          mismatches.push(
            `${document.name} states ${stated} test identifiers in its total and its increments mint ${minted.size}.`,
          );
        }
      }
    }
  }

  return { documents: facts.documents.length, mismatches };
}

                                                                                                
export interface ProbeMapping {
  readonly probes: number;
                                                                                                   
  readonly mismatches: readonly string[];
}

   
                                                                                          
  
                                                                                                 
            
  
                                                                     
                                                            
   
export function probeMapping(facts: {
  readonly catalogue: string;
  readonly validation: string;
}): ProbeMapping {
  const mismatches: string[] = [];
  const probes = new Set<string>();

  for (const match of facts.catalogue.matchAll(/^\|\s*`(P\d+)`\s*\|/gm)) {
    probes.add(match[1] ?? '');
  }

  const mapped = new Set<string>();

  for (const line of facts.validation.split(/\r?\n/)) {
    const row = /^\s*HP-\d+\s+(.*)$/.exec(line);

    if (row === null) {
      continue;
    }

    const mapping = (row[1] ?? '').split('observed by')[0] ?? '';

    for (const probe of mapping.match(/`(P\d+)`/g) ?? []) {
      const name = probe.replace(/`/g, '');
      mapped.add(name);

      if (!probes.has(name)) {
        mismatches.push(`the validation document maps ${name}, which the catalogue does not hold.`);
      }
    }
  }

  for (const probe of probes) {
    if (!mapped.has(probe)) {
      mismatches.push(`the validation document maps no ${probe}, which the catalogue holds.`);
    }
  }

  return { probes: probes.size, mismatches };
}

                                                                                                    
export interface DocumentIndex {
  readonly documents: number;
  readonly mismatches: readonly string[];
}

   
                                                                              
  
                                                                                              
                                             
  
                                                                 
                                                               
   
export function documentIndex(facts: {
  readonly index: string;
  readonly documents: readonly string[];
}): DocumentIndex {
  const mismatches: string[] = [];
  const named = new Set<string>();

  for (const match of facts.index.matchAll(/\((\d{2}-[a-z0-9-]+\.md)\)/g)) {
    named.add(match[1] ?? '');
  }

  for (const document of facts.documents) {
    if (!named.has(document)) {
      mismatches.push(`the documentation index does not name ${document}.`);
    }
  }

  for (const document of named) {
    if (!facts.documents.includes(document)) {
      mismatches.push(`the documentation index names ${document}, which does not exist.`);
    }
  }

  return { documents: facts.documents.length, mismatches };
}

                                                                                              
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

                                                                                           
function wordsToNumber(phrase: string): number | undefined {
  let total = 0;
  let found = false;

  for (const part of phrase.split(/\s+and\s+|\s+/)) {
    const value = NUMBER_WORDS[part];

    if (value === undefined) {
      return undefined;
    }

    if (value === 100) {
      total = (total === 0 ? 1 : total) * 100;
      found = true;
      continue;
    }

    found = true;
    total += value;
  }

  return found ? total : undefined;
}

                                                                                            
export interface ValidationProbes {
  readonly rows: number;
                                                                           
  readonly mismatches: readonly string[];
}

   
                                                                                       
  
                                                                                      
  
                                                                           
                                                                                          
   
export function validationProbes(facts: {
  readonly validation: string;
  readonly suite: readonly string[];
}): ValidationProbes {
  const mismatches: string[] = [];
  const held = new Set(facts.suite);
  let rows = 0;

  for (const line of facts.validation.split(/\r?\n/)) {
    const row = /^\s*HP-\d+\s/.exec(line);

    if (row === null) {
      continue;
    }

    rows += 1;

    for (const match of line.matchAll(/\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g)) {
      const identifier = match[1] ?? '';

      if (!held.has(identifier)) {
        mismatches.push(
          `the validation document names ${identifier}, which the suite does not hold.`,
        );
      }
    }
  }

  return { rows, mismatches };
}

                                                                                        
export interface JourneyCodes {
  readonly codes: number;
                                                        
  readonly mismatches: readonly string[];
}

   
                                                                                         
  
                                                                                
  
                                                        
                                                                                
   
export function journeyCodes(facts: {
  readonly journeys: string;
  readonly contract: string;
}): JourneyCodes {
  const mismatches: string[] = [];
  const defined = new Set(
    [...facts.contract.matchAll(/`([A-Z][A-Z_]{3,})`/g)].map((match) => match[1] ?? ''),
  );
  const named = new Set(
    [...facts.journeys.matchAll(/`([A-Z][A-Z_]{3,})`/g)].map((match) => match[1] ?? ''),
  );

  for (const code of named) {
    if (!defined.has(code)) {
      mismatches.push(
        `the user journeys name the code ${code}, which the error contract does not define.`,
      );
    }
  }

  return { codes: named.size, mismatches };
}

                                                                       
export interface ContractFields {
  readonly fields: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                                
  
                                                                                                
                       
  
                                                                          
                                                                          
   
export function contractFields(facts: {
  readonly contract: string;
  readonly fields: readonly string[];
}): ContractFields {
  const mismatches: string[] = [];
  const stated = new Set<string>();

  for (const section of facts.contract.split(/^### /m).slice(1)) {
    const heading = section.split(/\r?\n/)[0] ?? '';

    if (!/^\d+\.\d+ `(?:GET|POST|PUT|PATCH|DELETE)/.test(heading)) {
      continue;
    }

    let inRequest = false;

    for (const line of section.split(/\r?\n/)) {
      if (line.startsWith('**Request')) {
        inRequest = true;
        continue;
      }

      if (line.startsWith('**')) {
        inRequest = false;
        continue;
      }

      const match = inRequest ? /^\|\s*`([A-Za-z][A-Za-z0-9]*)`\s*\|/.exec(line) : null;

      if (match !== null) {
        stated.add(match[1] ?? '');
      }
    }
  }

  const accepted = new Set(facts.fields);

  for (const field of stated) {
    if (!accepted.has(field)) {
      mismatches.push(
        `the interface contract names the request field ${field}, which the service does not accept.`,
      );
    }
  }

  for (const field of accepted) {
    if (!stated.has(field)) {
      mismatches.push(
        `the service accepts the request field ${field}, which the interface contract does not name.`,
      );
    }
  }

  return { fields: stated.size, mismatches };
}

                                                                                  
export interface DemoAccount {
  readonly facts: number;
                                                                   
  readonly mismatches: readonly string[];
}

   
                                                                                            
  
                                                                                            
                                                                                            
                                           
  
                                                                    
                                                                                      
   
export function demoAccount(facts: {
  readonly document: string;
  readonly account: {
    readonly address: string;
    readonly tenantName: string;
    readonly password: string;
  };
}): DemoAccount {
  const mismatches: string[] = [];
  const section = facts.document
    .split(/^### /m)
    .find((part) => /demo tenant/i.test(part.split(/\r?\n/)[0] ?? ''));

  if (section === undefined) {
    return {
      facts: 3,
      mismatches: ['the document states no section that names the demonstration tenant.'],
    };
  }

                                                                                          
  const prose = section.replace(/\s+/g, ' ');
  const stated = {
    tenantName: /a tenant named `([^`]+)`/.exec(prose)?.[1],
    address: /an owner user `([^`]+)`/.exec(prose)?.[1],
    password: /whose password is `([^`]+)`/.exec(prose)?.[1],
  };

  if (stated.tenantName !== undefined && stated.tenantName !== facts.account.tenantName) {
    mismatches.push(
      `the document states the demonstration tenant ${stated.tenantName}, which the seed does not create.`,
    );
  }

  if (stated.address !== undefined && stated.address !== facts.account.address) {
    mismatches.push(
      `the document states the demonstration owner ${stated.address}, which the seed does not create.`,
    );
  }

  if (stated.password !== undefined && stated.password !== facts.account.password) {
    mismatches.push(
      `the document states the demonstration password ${stated.password}, which the seed does not create.`,
    );
  }

  for (const [fact, value] of Object.entries(stated)) {
    if (value === undefined) {
      mismatches.push(`the document states no ${fact} for the demonstration tenant.`);
    }
  }

  return { facts: 3, mismatches };
}

                                                                              
export interface ConfigurationContract {
  readonly variables: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                          
  
                                                                                            
                                                                                         
                                                                               
  
                                                                                      
                                                                          
  
                                                                  
                                                                                             
   
export function configurationContract(facts: {
  readonly runbook: string;
  readonly rules: readonly {
    readonly name: string;
    readonly mandatory: boolean;
    readonly default?: string;
  }[];
}): ConfigurationContract {
  const mismatches: string[] = [];
  const rows = new Map<string, string>();

  for (const line of facts.runbook.split(/\r?\n/)) {
    const match = /^\|\s*`([A-Z0-9_]+)`\s*\|[^|]*\|[^|]*\|\s*([^|]*?)\s*\|\s*$/.exec(line);

    if (match !== null) {
      rows.set(match[1] ?? '', (match[2] ?? '').replace(/`/g, ''));
    }
  }

  for (const rule of facts.rules) {
    const stated = rows.get(rule.name);

    if (stated === undefined) {
      mismatches.push(`the runbook documents no ${rule.name}, which the service reads.`);
      continue;
    }

    const held = stated === 'unset' ? 'none' : stated;

    if (held !== (rule.default ?? 'none')) {
      mismatches.push(
        rule.default === undefined
          ? `the runbook states that ${rule.name} defaults to ${stated}, and the service has no default for it.`
          : `the runbook states that ${rule.name} defaults to ${stated}, and the service defaults to ${rule.default}.`,
      );
    }
  }

  const required = facts.rules.filter((rule) => rule.mandatory).map((rule) => rule.name);
  const sentence = /refuses to start without (\w+) variables: (.+?)\./.exec(
    facts.runbook.replace(/\s+/g, ' '),
  );

  if (sentence === null) {
    mismatches.push(
      'the runbook states no sentence that names the variables the service requires.',
    );
  } else {
    const named = [...(sentence[2] ?? '').matchAll(/`([A-Z0-9_]+)`/g)].map(
      (match) => match[1] ?? '',
    );
    const count = wordsToNumber((sentence[1] ?? '').toLowerCase());

    for (const name of required) {
      if (!named.includes(name)) {
        mismatches.push(
          `the runbook's sentence does not name ${name}, which the service requires.`,
        );
      }
    }

    for (const name of named) {
      if (!required.includes(name)) {
        mismatches.push(
          `the runbook's sentence names ${name}, which the service does not require.`,
        );
      }
    }

    if (count !== undefined && count !== named.length) {
      mismatches.push(`the runbook's sentence says ${count} variables and names ${named.length}.`);
    }
  }

  return { variables: facts.rules.length, mismatches };
}

                                                                   
export interface ModelTables {
  readonly tables: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                        
  
                                                                                          
                                                                                         
                        
  
                                                                     
                                                                                           
   
export function modelTables(facts: {
  readonly model: string;
  readonly migrations: string;
}): ModelTables {
  const mismatches: string[] = [];
  const created = new Set<string>();

  for (const match of facts.migrations.matchAll(/CREATE TABLE\s+(\w+)/g)) {
    created.add((match[1] ?? '').toLowerCase());
  }

  const diagram = facts.model.match(/```mermaid\r?\n([\s\S]*?)```/);
  const documented = new Set<string>();

  for (const match of (diagram?.[1] ?? '').matchAll(/^\s{4}([A-Z_]+) \{\r?$/gm)) {
    documented.add((match[1] ?? '').toLowerCase());
  }

  for (const table of created) {
    if (!documented.has(table)) {
      mismatches.push(
        `the schema holds the table ${table}, which the domain model does not document.`,
      );
    }
  }

  for (const table of documented) {
    if (!created.has(table)) {
      mismatches.push(
        `the domain model documents the table ${table}, which the schema does not hold.`,
      );
    }
  }

  const stated = /(\w+) tables\b/.exec(facts.model);
  const count = stated === null ? undefined : wordsToNumber((stated[1] ?? '').toLowerCase());

  if (count !== undefined && count !== created.size) {
    mismatches.push(
      `the domain model states ${count} tables and the migrations create ${created.size}.`,
    );
  }

  return { tables: created.size, mismatches };
}

export interface ReadinessExamples {
  readonly examples: number;
                                                                             
  readonly mismatches: readonly string[];
}

   
                                                                                       
  
                                                                                            
                                                                                              
                                                  
  
                                                                             
                                                                                          
   
export function readinessExamples(facts: {
  readonly runbook: string;
  readonly checks: readonly string[];
}): ReadinessExamples {
  const mismatches: string[] = [];
  const examples = [...facts.runbook.matchAll(/`(\{[^`]*"checks"[^`]*\})`/g)].map(
    (match) => match[1] ?? '',
  );

  for (const example of examples) {
    const start = example.indexOf('"checks"');
    const brace = example.indexOf('{', start);
    const named = [...example.slice(brace + 1).matchAll(/"([a-z][A-Za-z0-9]*)"\s*:\s*\{/g)].map(
      (match) => match[1] ?? '',
    );

    for (const check of facts.checks) {
      if (!named.includes(check)) {
        mismatches.push(
          `the runbook's readiness example ${example} does not name the ${check} check, which the service runs.`,
        );
      }
    }

    for (const check of named) {
      if (!facts.checks.includes(check)) {
        mismatches.push(
          `the runbook's readiness example ${example} names the ${check} check, which the service does not run.`,
        );
      }
    }
  }

  return { examples: examples.length, mismatches };
}

                                                      
export interface MoneyFields {
  readonly fields: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                             
  
                                                                                           
                                                                                           
                                                                                      
                   
  
                                      
                                                                                              
   
export function moneyFields(facts: { readonly contract: string }): MoneyFields {
  const mismatches: string[] = [];
  let fields = 0;

  for (const block of facts.contract.matchAll(/```json\n([\s\S]*?)```/g)) {
    let parsed: unknown;

    try {
      parsed = JSON.parse(block[1] ?? '') as unknown;
    } catch {
      continue;
    }

    fields += moneyCount(parsed, false, mismatches);
  }

  return { fields, mismatches };
}

   
                                                                        
  
                                              
                                                         
                                                   
                                                        
   
function moneyCount(value: unknown, insidePricing: boolean, mismatches: string[]): number {
  let fields = 0;

  if (Array.isArray(value)) {
    for (const item of value) {
      fields += moneyCount(item, insidePricing, mismatches);
    }

    return fields;
  }

  if (value === null || typeof value !== 'object') {
    return fields;
  }

  const record = value as Record<string, unknown>;

  for (const key of Object.keys(record)) {
    if (!key.endsWith('Nano')) {
      continue;
    }

    fields += 1;

    const twin = key.replace(/Nano$/, 'Usd');

    if (!insidePricing && !(twin in record)) {
      mismatches.push(`the contract's example names ${key} and no ${twin} beside it.`);
    }
  }

  for (const [key, child] of Object.entries(record)) {
    fields += moneyCount(child, insidePricing || key === 'pricing', mismatches);
  }

  return fields;
}

export interface SubmissionPack {
  readonly items: number;
                                                  
  readonly mismatches: readonly string[];
}

   
                                                                        
  
                                                                                         
                                                                                            
                                                                                           
                                                                                         
  
                                                          
                                                                                 
   
export function submissionPack(facts: {
  readonly readme: string;
  readonly manifest: string;
  readonly buildLog: string;
}): SubmissionPack {
  const mismatches: string[] = [];

  const required: readonly { readonly what: string; readonly held: boolean }[] = [
    {
      what: 'the readme holds an architecture section',
      held: /^#+ .*architecture/im.test(facts.readme),
    },
    { what: 'the readme holds an architecture sketch', held: facts.readme.includes('```mermaid') },
    {
      what: 'the readme holds the run command',
      held: /docker compose[^\n]*up -d/.test(facts.readme),
    },
    { what: 'the readme holds the seed command', held: facts.readme.includes('npm run seed') },
    {
      what: 'the readme holds a limitations section',
      held: /^#+ .*limitations/im.test(facts.readme),
    },
    { what: 'the manifest holds the run command', held: /^run:\s*\S/m.test(facts.manifest) },
    { what: 'the manifest holds the seed command', held: /^seed:\s*\S/m.test(facts.manifest) },
    { what: 'the manifest holds the test command', held: /^test:\s*\S/m.test(facts.manifest) },
    { what: 'the manifest holds the base address', held: /^base_url:\s*\S/m.test(facts.manifest) },
    {
      what: 'the manifest holds the endpoints to probe',
      held: /^endpoints:/m.test(facts.manifest),
    },
    {
      what: 'the build log says where the assistant helped',
      held: /^#+ .*where the assistant helped/im.test(facts.buildLog),
    },
    {
      what: 'the build log says where the assistant was wrong',
      held: /^#+ .*where the assistant was wrong/im.test(facts.buildLog),
    },
    {
      what: 'the build log says what was changed in response',
      held: /^#+ .*what was changed/im.test(facts.buildLog),
    },
  ];

  for (const item of required) {
    if (!item.held) {
      mismatches.push(item.what);
    }
  }

  return { items: required.length, mismatches };
}

                                                                                        
export interface BriefRequirements {
  readonly rows: number;
                                                              
  readonly mismatches: readonly string[];
}

   
                                                                       
  
                                                                                              
                                                                                              
                                                                                               
                             
  
                                                     
                                                                                 
   
export function briefRequirements(facts: {
  readonly map: string;
  readonly catalogue: string;
}): BriefRequirements {
  const mismatches: string[] = [];
  const proved = new Map<string, Set<string>>();

  for (const row of matrixRows(facts.catalogue)) {
    proved.set(row.requirement, new Set(row.identifiers));
  }

  const rows = facts.map
    .split(/\r?\n/)
    .filter((line) => line.startsWith('|') && line.includes('REQ-'));

  for (const line of rows) {
    const requirements = [...line.matchAll(/`(REQ-[A-Z]+-\d{3})`/g)].map((match) => match[1] ?? '');
    const identifiers = [...line.matchAll(/`((?:UT|IT|E2E)-[A-Z]{3}-\d{2})`/g)].map(
      (match) => match[1] ?? '',
    );

    for (const requirement of requirements) {
      if (!proved.has(requirement)) {
        mismatches.push(
          `the map names ${requirement}, which the requirement catalogue does not hold.`,
        );
      }
    }

    for (const identifier of identifiers) {
      const proven = requirements.some(
        (requirement) => proved.get(requirement)?.has(identifier) === true,
      );

      if (!proven) {
        mismatches.push(
          `the map names ${identifier}, which none of the requirements it names proves.`,
        );
      }
    }
  }

  return { rows: rows.length, mismatches };
}

   
                                                                                          
  
                                                                                             
                                                             
   
export function observedGate(
  name: string,
  command: string,
  passed: boolean,
  reason?: string,
): GateResult {
  return {
    gate: { name, command, expected: 'The check passes.' },
    outcome: passed ? 'passed' : 'failed',
    reason: passed ? undefined : reason,
  };
}

export function runCommand(
  command: string,
  cwd: string,
): {
  readonly status: number | null;
  readonly output: string;
  readonly error?: unknown;
} {
  const run = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });

  if (run.error !== undefined) {
    return { status: null, output: '', error: run.error };
  }

  return { status: run.status, output: `${run.stdout ?? ''}${run.stderr ?? ''}` };
}
