   
                                      
  
                                                                                        
                                                                                  
                                                                
   

import {
  PLACEHOLDER_SECRET_CATEGORIES,
  SECRET_CATEGORIES,
  contractRoutes,
  coverageSummary,
  deliveryHygiene,
  evidenceBlocks,
  evidenceCounts,
  identifierCounts,
  levelCounts,
  projectCounts,
  publishedPortAgreement,
  readFiles,
  requirementCount,
  requirementCoverage,
  scanForSecrets,
  staleEvidenceNotes,
  statedCounts,
  uncheckedTasks,
} from '../release/release-gate';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  numberedDocuments,
  incrementTicketCount,
  requirementsFromStrategy,
  identifiersInSuite,
  ledgerRows,
} from './gate-readers';
import { knownHashes, commits } from './gate-readers-application';
import { applicationDirectory, repositoryRoot } from './gate-paths';

   
                                       
  
                                                       
   
export function projectFacts() {
                                                                                              
                                    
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
    ...knownHashes(),
  ]);
  const evidenceTable = evidenceCounts(readFileSync(join(repositoryRoot, 'EVIDENCE.md'), 'utf8'));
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
    validation,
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
        name: 'the risks document',
        text: readFileSync(join(repositoryRoot, 'docs', '17-risks-and-decisions.md'), 'utf8'),
      },
      {
        name: 'the definition of done',
        text: readFileSync(join(repositoryRoot, 'docs', '18-definition-of-done.md'), 'utf8'),
      },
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
      incrementTickets: incrementTicketCount(),
      days: counts.days,
    },
  });
  const evidenceFile = evidenceBlocks({
    evidence: readFileSync(join(repositoryRoot, 'EVIDENCE.md'), 'utf8'),
    catalogue,
  });
  const summary = coverageSummary({ catalogue });
  const contract = readFileSync(join(repositoryRoot, 'docs', '09-api-contract.md'), 'utf8');
  const routes = contractRoutes({
    contract,
    service: readFiles(join(applicationDirectory, 'src'), '.ts')
      .map((file) => file.text)
      .join('\n'),
  });
  const port = publishedPortAgreement({
    compose: readFileSync(join(applicationDirectory, 'docker-compose.yml'), 'utf8'),
    documents: [
      { name: 'the manifest', text: manifest },
      { name: 'the readme', text: readme },
      {
        name: 'the handover runbook',
        text: readFileSync(join(repositoryRoot, 'docs', '20-handover-and-runbook.md'), 'utf8'),
      },
      {
        name: 'the deployment document',
        text: readFileSync(join(repositoryRoot, 'docs', '13-local-deployment.md'), 'utf8'),
      },
      {
        name: 'the interface contract',
        text: readFileSync(join(repositoryRoot, 'docs', '09-api-contract.md'), 'utf8'),
      },
      {
        name: 'the placeholder contract',
        text: readFileSync(join(applicationDirectory, '.env.example'), 'utf8'),
      },
    ],
  });

  return {
    coverage,
    sourceSecrets,
    placeholderSecrets,
    secrets,
    hygiene,
    evidenceTable,
    staleNotes,
    tasks,
    readme,
    buildlog,
    ledger,
    plan,
    manifest,
    validation,
    catalogue,
    strategy,
    counts,
    levels,
    identifiers,
    stated,
    evidenceFile,
    summary,
    contract,
    routes,
    port,
  };
}

export type ProjectFacts = ReturnType<typeof projectFacts>;
