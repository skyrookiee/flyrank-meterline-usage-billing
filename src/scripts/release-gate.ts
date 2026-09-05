import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RULES } from '../config/contract';
import {
  GATES,
  LIVE_CHECK,
  REPOSITORY_CHECKS,
  SECRET_CATEGORIES,
  deliveryHygiene,
  contractErrorCodes,
  contractRoutes,
  canonicalPlanFigures,
  coverageSummary,
  deliveryRecords,
  deliverySequence,
  eventOutcomes,
  evidenceBlocks,
  specificationCoverage,
  evidenceCounts,
  gateSize,
  identifierCounts,
  imageNameAgreement,
  levelCounts,
  matrixCoverage,
  observedGate,
  publicRouteSurface,
  outcomeOf,
  PLACEHOLDER_SECRET_CATEGORIES,
  projectCounts,
  publishedPlanCatalogue,
  publishedPortAgreement,
  readFiles,
  requirementCoverage,
  requirementCount,
  runCommand,
  scenarioMatrix,
  scanForSecrets,
  staleEvidenceNotes,
  statedGateSize,
  ticketContract,
  maturityOrder,
  ticketSections,
  commitContract,
  sprintDocuments,
  ticketCommitMessages,
  incrementEstimates,
  dependencyNames,
  exitConditions,
  documentedCommands,
  sprintIdentifiers,
  evidenceIdentifiers,
  sprintCounts,
  probeMapping,
  documentIndex,
  journeyCodes,
  statedCounts,
  statedIncrementCounts,
  briefRequirements,
  configurationContract,
  contractFields,
  modelTables,
  moneyFields,
  submissionPack,
  readinessExamples,
  demoAccount,
  ticketIdentifiers,
  validationProbes,
  testsReported,
  uncheckedTasks,
  verdict,
} from '../release/release-gate';
import type { GateResult } from '../release/release-gate';

   
                            
  
                                                                                         
                                                                                           
                                                                                              
                        
  
                         
   

const applicationDirectory = process.cwd();
const repositoryRoot = resolve(applicationDirectory, '..');

function main(): number {
  const results: GateResult[] = [];
  const suiteOutputs: string[] = [];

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

    if (gate.name.endsWith('suite')) {
      suiteOutputs.push(run.output);
    }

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
  const published = publishedPlanCatalogue({
    migration: readFileSync(
      join(applicationDirectory, 'db', 'migrations', '0005_seed_plan_catalogue.sql'),
      'utf8',
    ),
    contract: readFileSync(join(repositoryRoot, 'docs', '09-api-contract.md'), 'utf8'),
  });
  const recordedOutcomes = eventOutcomes({
    code: [
      {
        name: 'the provider event receipt',
        text: readFileSync(
          join(applicationDirectory, 'src', 'payments', 'provider-event-receipt.ts'),
          'utf8',
        ),
      },
      {
        name: 'the provider event action',
        text: readFileSync(
          join(applicationDirectory, 'src', 'payments', 'provider-event-action.ts'),
          'utf8',
        ),
      },
    ],
    document: readFileSync(join(repositoryRoot, 'docs', '12-external-integrations.md'), 'utf8'),
  });
  const tickets = incrementTickets();
  const incrementContract = ticketContract({
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
  });
  const minted = ticketIdentifiers({
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
    strategy: readFileSync(join(repositoryRoot, 'docs', '14-testing-strategy.md'), 'utf8'),
  });
  const journeys = scenarioMatrix({
    strategy: readFileSync(join(repositoryRoot, 'docs', '14-testing-strategy.md'), 'utf8'),
  });
  const figures = canonicalPlanFigures({
    migration: readFileSync(
      join(applicationDirectory, 'db', 'migrations', '0005_seed_plan_catalogue.sql'),
      'utf8',
    ),
    documents: [
      {
        name: 'the conventions document',
        text: readFileSync(join(repositoryRoot, 'docs', '00-project-conventions.md'), 'utf8'),
      },
      { name: 'the readme', text: readme },
    ],
  });
  const image = imageNameAgreement({
    compose: readFileSync(join(applicationDirectory, 'docker-compose.yml'), 'utf8'),
    documents: [
      {
        name: 'the deployment document',
        text: readFileSync(join(repositoryRoot, 'docs', '13-local-deployment.md'), 'utf8'),
      },
      {
        name: 'the handover runbook',
        text: readFileSync(join(repositoryRoot, 'docs', '20-handover-and-runbook.md'), 'utf8'),
      },
    ],
  });
  const errorCodes = contractErrorCodes({
    contract,
    catalogue: readFileSync(join(applicationDirectory, 'src', 'errors', 'catalogue.ts'), 'utf8'),
  });
  const surface = publicRouteSurface({
    contract,
    service: readFileSync(
      join(applicationDirectory, 'src', 'identity', 'public-routes.ts'),
      'utf8',
    ),
    health: readFileSync(join(applicationDirectory, 'src', 'health', 'health-routes.ts'), 'utf8'),
  });
  const specifications = specificationCoverage({
    catalogue,
    specifications: capabilitySpecifications(),
  });
  const suites = testFiles().length;
  const matrix = matrixCoverage({
    catalogue,
    strategy,
    ownership: Object.fromEntries(tickets.map((ticket) => [ticket.increment, ticket.requirements])),
  });
  const records = deliveryRecords({
    ledger,
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
  });
  const sequence = deliverySequence({ plan, ledger });
  const requestFields = contractFields({
    contract: readFileSync(join(repositoryRoot, 'docs', '09-api-contract.md'), 'utf8'),
    fields: declaredPayloadFields(),
  });
  const demonstration = demoAccount({
    document: readFileSync(join(repositoryRoot, 'docs', '14-testing-strategy.md'), 'utf8'),
    account: demoAccountFacts(),
  });
  const runbookConfiguration = configurationContract({
    runbook: readFileSync(join(repositoryRoot, 'docs', '20-handover-and-runbook.md'), 'utf8'),
    rules: RULES,
  });
  const documented = modelTables({
    model: readFileSync(join(repositoryRoot, 'docs', '06-domain-model.md'), 'utf8'),
    migrations: readFiles(join(applicationDirectory, 'db', 'migrations'), '.sql')
      .map((file) => file.text)
      .join('\n'),
  });
  const readiness = readinessExamples({
    runbook: readFileSync(join(repositoryRoot, 'docs', '20-handover-and-runbook.md'), 'utf8'),
    checks: registeredReadinessChecks(),
  });
  const money = moneyFields({ contract });
  const pack = submissionPack({
    readme: readFileSync(join(repositoryRoot, 'README.md'), 'utf8'),
    manifest: readFileSync(join(repositoryRoot, 'capstone.yaml'), 'utf8'),
    buildLog: readFileSync(join(repositoryRoot, 'BUILDLOG.md'), 'utf8'),
  });
  const brief = briefRequirements({
    map: readFileSync(join(repositoryRoot, 'docs', '52-brief-requirements-map.md'), 'utf8'),
    catalogue,
  });
  const documentCounts = statedIncrementCounts({
    documents: currentStateDocuments().map((file) => ({
      name: file.path.split(/[\\/]/).pop() ?? file.path,
      text: file.text,
    })),
    ledger,
    requirements: requirementCount(catalogue),
  });
  const probeRows = validationProbes({
    validation,
    suite: suiteIdentifiers(),
  });
  const refusalCodes = journeyCodes({
    journeys: readFileSync(join(repositoryRoot, 'docs', '05-user-journeys.md'), 'utf8'),
    contract,
  });
  const index = documentIndex({
    index: readFileSync(join(repositoryRoot, 'docs', 'README.md'), 'utf8'),
    documents: numberedDocumentNames(),
  });
  const probes = probeMapping({
    catalogue,
    validation,
  });
  const sprintTotals = sprintCounts({
    documents: readFiles(join(repositoryRoot, 'docs', 'sprints'), '.md').map((file) => ({
      name: file.path.split(/[\\/]/).pop() ?? file.path,
      text: file.text,
    })),
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
    strategy,
    ledger,
  });
  const evidenceNames = evidenceIdentifiers({
    evidence: readFileSync(join(repositoryRoot, 'EVIDENCE.md'), 'utf8'),
    strategy,
  });
  const sprintRows = sprintIdentifiers({
    documents: readFiles(join(repositoryRoot, 'docs', 'sprints'), '.md').map((file) => ({
      name: file.path.split(/[\\/]/).pop() ?? file.path,
      text: file.text,
    })),
    strategy,
  });
  const commands = documentedCommands({
    documents: projectDocuments().map((file) => ({
      name: file.path.split(/[\\/]/).pop() ?? file.path,
      text: file.text,
    })),
    scripts: packageScripts(),
  });
  const exits = exitConditions({
    documents: readFiles(join(repositoryRoot, 'docs', 'sprints'), '.md').map((file) => ({
      name: file.path.split(/[\\/]/).pop() ?? file.path,
      text: file.text,
    })),
  });
  const dependencies = dependencyNames({
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
    plan,
  });
  const estimates = incrementEstimates({
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
    plan,
    documents: readFiles(join(repositoryRoot, 'docs', 'sprints'), '.md').map((file) => ({
      name: file.path.split(/[\\/]/).pop() ?? file.path,
      text: file.text,
    })),
  });
  const statedMessages = ticketCommitMessages({
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
  });
  const sprints = sprintDocuments({
    documents: readFiles(join(repositoryRoot, 'docs', 'sprints'), '.md').map((file) => ({
      name: file.path.split(/[\\/]/).pop() ?? file.path,
      text: file.text,
    })),
    ledger,
  });
  const messages = commitContract({ subjects: commitSubjects() });
  const sections = ticketSections({
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
  });
  const order = maturityOrder({
    tickets: tickets.map((ticket) => ({ increment: ticket.increment, text: ticket.text })),
  });
  const gateSizeMismatches = statedGateSize({
    documents: [
      { name: 'the readme', text: readme },
      { name: 'the build log', text: buildlog },
    ],
    size: gateSize(),
    suites,
  }).mismatches;

  const outcomes: Record<string, { readonly passed: boolean; readonly reason: string }> = {
    'Requirement coverage': {
      passed: coverage.uncovered.length === 0,
      reason: `uncovered: ${coverage.uncovered.join(', ')}`,
    },
    'The secret scan': {
      passed: secrets.every((secret) => secret.findings === 0),
      reason: `findings: ${secrets
        .filter((secret) => secret.findings > 0)
        .map((secret) => secret.name)
        .join(', ')}`,
    },
    'Delivery hygiene': {
      passed:
        hygiene.withoutCommit.length === 0 &&
        hygiene.withTwoIncrements.length === 0 &&
        hygiene.unknownCommit.length === 0,
      reason: `${hygiene.withoutCommit.length} increments carry no commit, ${hygiene.withTwoIncrements.length} commits name two increments and ${hygiene.unknownCommit.length} name a commit that is in no history`,
    },
    'The evidence capture': {
      passed:
        evidenceTable.requirements === 65 &&
        evidenceTable.verified === 65 &&
        evidenceTable.pending === 0 &&
        staleNotes.length === 0,
      reason: `${evidenceTable.verified} verified and ${evidenceTable.pending} pending of ${evidenceTable.requirements}${staleNotes.length === 0 ? '' : `, and ${staleNotes.length} note(s) still say something has not been built`}`,
    },
    'The evidence blocks': {
      passed: evidenceFile.mismatches.length === 0,
      reason: evidenceFile.mismatches.join('; '),
    },
    'The specification': {
      passed: tasks === 0,
      reason: `${tasks} task(s) are unchecked`,
    },
    'The documentation': {
      passed:
        readme.includes(
          'docker compose -f workspace/docker-compose.yml --project-directory workspace up -d --build',
        ) &&
        readme.includes(
          'docker compose -f workspace/docker-compose.yml --project-directory workspace exec app npm run seed',
        ) &&
        buildlog.includes('Where the assistant helped') &&
        buildlog.includes('Where the assistant was wrong'),
      reason: 'the run commands or the build-log sections are missing',
    },
    'The design document': {
      passed: designAgrees(),
      reason: 'the design document does not agree with the system it describes',
    },
    "The project's counts": {
      passed: counts.mismatches.length === 0,
      reason: counts.mismatches.join('; '),
    },
    'The level counts': {
      passed: levels.mismatches.length === 0,
      reason: levels.mismatches.join('; '),
    },
    'The stated counts': {
      passed: stated.mismatches.length === 0,
      reason: stated.mismatches.join('; '),
    },
    'The traceability matrix': {
      passed: matrix.mismatches.length === 0,
      reason: matrix.mismatches.join('; '),
    },
    'The coverage summary': {
      passed: summary.mismatches.length === 0,
      reason: summary.mismatches.join('; '),
    },
    'The delivery records': {
      passed: records.mismatches.length === 0,
      reason: records.mismatches.join('; '),
    },
    "The contract's public routes": {
      passed: surface.mismatches.length === 0,
      reason: surface.mismatches.join('; '),
    },
    "The contract's routes": {
      passed: routes.mismatches.length === 0,
      reason: routes.mismatches.join('; '),
    },
    "The contract's error codes": {
      passed: errorCodes.mismatches.length === 0,
      reason: errorCodes.mismatches.join('; '),
    },
    'The published port': {
      passed: port.mismatches.length === 0,
      reason: port.mismatches.join('; '),
    },
    'The image name': {
      passed: image.mismatches.length === 0,
      reason: image.mismatches.join('; '),
    },
    'The canonical plan figures': {
      passed: figures.mismatches.length === 0,
      reason: figures.mismatches.join('; '),
    },
    'The scenario matrix': {
      passed: journeys.mismatches.length === 0,
      reason: journeys.mismatches.join('; '),
    },
    "The recorded event's outcomes": {
      passed: recordedOutcomes.mismatches.length === 0,
      reason: recordedOutcomes.mismatches.join('; '),
    },
    "The tickets' identifiers": {
      passed: minted.mismatches.length === 0,
      reason: minted.mismatches.join('; '),
    },
    "The tickets' contract": {
      passed: incrementContract.mismatches.length === 0,
      reason: incrementContract.mismatches.join('; '),
    },
    'The published catalogue': {
      passed: published.mismatches.length === 0,
      reason: published.mismatches.join('; '),
    },
    "The increments' order": {
      passed: order.mismatches.length === 0,
      reason: order.mismatches.join('; '),
    },
    "The tickets' sections": {
      passed: sections.mismatches.length === 0,
      reason: sections.mismatches.join('; '),
    },
    'The commit messages': {
      passed: messages.mismatches.length === 0,
      reason: messages.mismatches.join('; '),
    },
    'The sprint documents': {
      passed: sprints.mismatches.length === 0,
      reason: sprints.mismatches.join('; '),
    },
    "The tickets' commit messages": {
      passed: statedMessages.mismatches.length === 0,
      reason: statedMessages.mismatches.join('; '),
    },
    'The estimates': {
      passed: estimates.mismatches.length === 0,
      reason: estimates.mismatches.join('; '),
    },
    'The dependencies': {
      passed: dependencies.mismatches.length === 0,
      reason: dependencies.mismatches.join('; '),
    },
    'The exit conditions': {
      passed: exits.mismatches.length === 0,
      reason: exits.mismatches.join('; '),
    },
    'The documented commands': {
      passed: commands.mismatches.length === 0,
      reason: commands.mismatches.join('; '),
    },
    "The sprint documents' identifiers": {
      passed: sprintRows.mismatches.length === 0,
      reason: sprintRows.mismatches.join('; '),
    },
    "The evidence file's identifiers": {
      passed: evidenceNames.mismatches.length === 0,
      reason: evidenceNames.mismatches.join('; '),
    },
    "The sprint documents' counts": {
      passed: sprintTotals.mismatches.length === 0,
      reason: sprintTotals.mismatches.join('; '),
    },
    'The probe mapping': {
      passed: probes.mismatches.length === 0,
      reason: probes.mismatches.join('; '),
    },
    'The documentation index': {
      passed: index.mismatches.length === 0,
      reason: index.mismatches.join('; '),
    },
    "The documents' counts": {
      passed: documentCounts.mismatches.length === 0,
      reason: documentCounts.mismatches.join('; '),
    },
    "The validation document's probes": {
      passed: probeRows.mismatches.length === 0,
      reason: probeRows.mismatches.join('; '),
    },
    "The journeys' codes": {
      passed: refusalCodes.mismatches.length === 0,
      reason: refusalCodes.mismatches.join('; '),
    },
    "The contract's request fields": {
      passed: requestFields.mismatches.length === 0,
      reason: requestFields.mismatches.join('; '),
    },
    'The demonstration account': {
      passed: demonstration.mismatches.length === 0,
      reason: demonstration.mismatches.join('; '),
    },
    "The runbook's configuration": {
      passed: runbookConfiguration.mismatches.length === 0,
      reason: runbookConfiguration.mismatches.join('; '),
    },
    "The model's tables": {
      passed: documented.mismatches.length === 0,
      reason: documented.mismatches.join('; '),
    },
    "The runbook's readiness answers": {
      passed: readiness.mismatches.length === 0,
      reason: readiness.mismatches.join('; '),
    },
    "The contract's money fields": {
      passed: money.mismatches.length === 0,
      reason: money.mismatches.join('; '),
    },
    'The submission pack': {
      passed: pack.mismatches.length === 0,
      reason: pack.mismatches.join('; '),
    },
    "The brief's requirement boxes": {
      passed: brief.mismatches.length === 0,
      reason: brief.mismatches.join('; '),
    },
    'The delivery sequence': {
      passed: sequence.mismatches.length === 0,
      reason: sequence.mismatches.join('; '),
    },
    'The specifications': {
      passed: specifications.mismatches.length === 0,
      reason: specifications.mismatches.join('; '),
    },
    "The gate's size": {
      passed: gateSizeMismatches.length === 0,
      reason: gateSizeMismatches.join('; '),
    },
  };

  const observed: GateResult[] = REPOSITORY_CHECKS.map((check) =>
    observedGate(
      check.name,
      check.command,
      outcomes[check.name]?.passed ?? false,
      outcomes[check.name]?.reason,
    ),
  );

  process.stdout.write('\n=== The repository checks ===\n');
  for (const check of observed) {
    record(check);
  }

  const release = verdict(results);

  const tests = suiteOutputs
    .map((output) => testsReported(output) ?? 0)
    .reduce((total, count) => total + count, 0);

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
    `**The evidence capture.** ${evidenceTable.verified} of ${evidenceTable.requirements} requirements are verified and ${evidenceTable.pending} are pending.`,
    '',
    `**The evidence blocks.** The file holds ${evidenceFile.blocks} blocks, one for each requirement.`,
    '',
    `**The specification.** ${tasks} OpenSpec task(s) are unchecked.`,
    '',
    `**The suite.** ${suites} suites, and the run reported ${tests} tests.`,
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
  return numberedDocumentNames().length;
}

function numberedDocumentNames(): string[] {
  return readdirSync(join(repositoryRoot, 'docs')).filter((name) => /^\d\d-.*\.md$/.test(name));
}

function incrementTicketCount(): number {
  return readdirSync(join(repositoryRoot, 'docs', 'tickets')).filter((name) =>
    /^CAP-\d{3}\.md$/.test(name),
  ).length;
}

function testFiles(): string[] {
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

function capabilitySpecifications(): { capability: string; text: string }[] {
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

                                                                                
function incrementTickets(): { increment: string; text: string; requirements: string[] }[] {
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

   
                                  
  
                                                                                           
                                                                           
   
function knownHashes(): string[] {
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
  const run = runCommand('git log --format=%h%x09%s -- workspace/', repositoryRoot);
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

                                                                     
function commitSubjects(): string[] {
  const run = runCommand('git log --format=%s -- workspace/', repositoryRoot);

  return run.output.split(/\r?\n/).filter((line) => line.trim().length > 0);
}

                                                           
function packageScripts(): string[] {
  const manifest = JSON.parse(readFileSync(join(applicationDirectory, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };

  return Object.keys(manifest.scripts ?? {});
}

                                                                                                 
function projectDocuments(): { path: string; text: string }[] {
  const rootFiles = readdirSync(repositoryRoot)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(repositoryRoot, name));
  const applicationFiles = readdirSync(applicationDirectory)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(applicationDirectory, name));

  return [
    ...rootFiles.map((path) => ({ path, text: readFileSync(path, 'utf8') })),
    ...applicationFiles.map((path) => ({ path, text: readFileSync(path, 'utf8') })),
    ...readFiles(join(repositoryRoot, 'docs'), '.md'),
    ...readFiles(join(repositoryRoot, 'openspec'), '.md'),
  ];
}

                                                                                                
function currentStateDocuments(): { path: string; text: string }[] {
  const numbered = readdirSync(join(repositoryRoot, 'docs'))
    .filter((name) => /^\d\d-.*\.md$/.test(name) && !name.endsWith('-audit.md'))
    .map((name) => join(repositoryRoot, 'docs', name));

  return [
    ...numbered.map((path) => ({ path, text: readFileSync(path, 'utf8') })),
    { path: 'the readme', text: readFileSync(join(repositoryRoot, 'README.md'), 'utf8') },
  ];
}

function suiteIdentifiers(): string[] {
  const found: string[] = [];

  for (const file of readFiles(join(applicationDirectory, 'test'), '.ts')) {
    for (const match of file.text.matchAll(/\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g)) {
      found.push(match[1] ?? '');
    }
  }

  return found;
}

                                                                                         
function declaredPayloadFields(): string[] {
  const sources = [
    join(applicationDirectory, 'src', 'identity', 'registration-payload.ts'),
    join(applicationDirectory, 'src', 'identity', 'login-payload.ts'),
    join(applicationDirectory, 'src', 'ai', 'generate-payload.ts'),
    join(applicationDirectory, 'src', 'payments', 'checkout-payload.ts'),
  ];
  const fields: string[] = [];

  for (const source of sources) {
    const text = readFileSync(source, 'utf8');
    const list = /export const [A-Z_]*FIELDS: readonly string\[\] = \[([^\]]*)\]/.exec(text);

    if (list === null) {
      continue;
    }

    for (const match of (list[1] ?? '').matchAll(/'([A-Za-z][A-Za-z0-9]*)'/g)) {
      fields.push(match[1] ?? '');
    }
  }

  return fields;
}

                                                                                       
function demoAccountFacts(): {
  address: string;
  tenantName: string;
  password: string;
} {
  const source = readFileSync(join(applicationDirectory, 'src', 'scripts', 'seed.ts'), 'utf8');
  const read = (name: string): string =>
    new RegExp(`export const ${name} = '([^']*)'`).exec(source)?.[1] ?? '';

  return {
    address: read('DEMO_ADDRESS'),
    tenantName: read('DEMO_TENANT_NAME'),
    password: read('DEMO_PASSWORD'),
  };
}

                                                                                              
function registeredReadinessChecks(): string[] {
  const source = readFileSync(join(applicationDirectory, 'src', 'bootstrap.ts'), 'utf8');
  const names: string[] = [];

  for (const match of source.matchAll(/health\.register\(\{\s*name: '(\w+)'/g)) {
    names.push(match[1] ?? '');
  }

  return names;
}

process.exitCode = main();
