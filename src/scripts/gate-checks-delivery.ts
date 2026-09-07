   
                                                             
  
                                                                                
                                                                                      
                   
   

import type { Facts } from './gate-facts';

export interface CheckOutcome {
  readonly passed: boolean;
                                              
  readonly reason: string;
}

   
                                                                                     
  
                                            
                                 
   
export function checks(gathered: Facts): Record<string, CheckOutcome> {
  const {
    published,
    recordedOutcomes,

    incrementContract,
    minted,
    journeys,
    figures,
    specifications,

    sequence,
    requestFields,
    demonstration,
    runbookConfiguration,
    documented,
    readiness,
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
  } = gathered;

  const outcomes: Record<string, CheckOutcome> = {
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

  return outcomes;
}
