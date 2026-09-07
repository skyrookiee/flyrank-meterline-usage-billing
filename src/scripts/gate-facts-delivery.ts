   
                                                                         
  
                                                                                
                                                                            
                                               
   

import {
  canonicalPlanFigures,
  configurationContract,
  contractErrorCodes,
  contractFields,
  deliveryRecords,
  deliverySequence,
  demoAccount,
  eventOutcomes,
  deploymentTopology,
  imageNameAgreement,
  matrixCoverage,
  modelTables,
  publicRouteSurface,
  publishedPlanCatalogue,
  readFiles,
  readinessExamples,
  scenarioMatrix,
  specificationCoverage,
  ticketContract,
  ticketIdentifiers,
} from '../release/release-gate';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { testFiles, capabilitySpecifications, incrementTickets } from './gate-readers';
import {
  declaredPayloadFields,
  demoAccountFacts,
  registeredReadinessChecks,
} from './gate-readers-application';

import type { ProjectFacts } from './gate-facts-project';
import { applicationDirectory, repositoryRoot } from './gate-paths';
import { RULES } from '../config/contract';
   
                                                                                  
  
                                                                           
                                     
   
export function deliveryFacts(project: ProjectFacts) {
  const {
    readme,

    ledger,
    plan,

    catalogue,
    strategy,
    contract,
  } = project;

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
  const topology = deploymentTopology({
    compose: readFileSync(join(applicationDirectory, 'docker-compose.yml'), 'utf8'),
    dockerfile: readFileSync(join(applicationDirectory, 'Dockerfile'), 'utf8'),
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

  return {
    published,
    recordedOutcomes,
    tickets,
    incrementContract,
    minted,
    journeys,
    figures,
    image,
    topology,
    errorCodes,
    surface,
    specifications,
    suites,
    matrix,
    records,
    sequence,
    requestFields,
    demonstration,
    runbookConfiguration,
    documented,
    readiness,
  };
}

export type DeliveryFacts = ReturnType<typeof deliveryFacts>;
