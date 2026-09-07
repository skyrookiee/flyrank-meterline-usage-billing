   
                                                                                          
  
                                                                                
                                                                            
                                               
   

import {
  briefRequirements,
  commitContract,
  dependencyNames,
  documentIndex,
  documentedCommands,
  evidenceIdentifiers,
  exitConditions,
  gateSize,
  incrementEstimates,
  journeyCodes,
  maturityOrder,
  moneyFields,
  probeMapping,
  readFiles,
  requirementCount,
  sprintCounts,
  sprintDocuments,
  sprintIdentifiers,
  statedGateSize,
  statedIncrementCounts,
  submissionPack,
  ticketCommitMessages,
  ticketSections,
  validationProbes,
} from '../release/release-gate';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { numberedDocumentNames } from './gate-readers';
import {
  commitSubjects,
  packageScripts,
  projectDocuments,
  currentStateDocuments,
  suiteIdentifiers,
} from './gate-readers-application';

import type { ProjectFacts } from './gate-facts-project';
import type { DeliveryFacts } from './gate-facts-delivery';
import { repositoryRoot } from './gate-paths';
   
                                                                                                   
  
                                                                           
                                     
   
export function deliveryRecordFacts(project: ProjectFacts, first: DeliveryFacts) {
  const {
    readme,
    buildlog,
    ledger,
    plan,

    validation,
    catalogue,
    strategy,
    contract,
  } = project;
  const {
    tickets,

    suites,
  } = first;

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

  return {
    money,
    pack,
    brief,
    documentCounts,
    probeRows,
    refusalCodes,
    index,
    probes,
    sprintTotals,
    evidenceNames,
    sprintRows,
    commands,
    exits,
    dependencies,
    estimates,
    statedMessages,
    sprints,
    messages,
    sections,
    order,
    gateSizeMismatches,
  };
}

export type DeliveryRecordFacts = ReturnType<typeof deliveryRecordFacts>;
