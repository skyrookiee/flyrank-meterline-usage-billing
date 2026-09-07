   
                                                          
  
                                                                                
                                                                                      
                   
   

import type { Facts } from './gate-facts';

import { designAgrees } from './gate-readers';
import {} from './gate-readers-application';
export interface CheckOutcome {
  readonly passed: boolean;
                                              
  readonly reason: string;
}

   
                                                                                     
  
                                            
                                 
   
export function checks(gathered: Facts): Record<string, CheckOutcome> {
  const {
    coverage,
    secrets,
    hygiene,
    evidenceTable,
    staleNotes,
    tasks,
    readme,
    buildlog,
    counts,
    levels,
    stated,
    evidenceFile,
    summary,

    routes,
    port,

    image,
    topology,
    errorCodes,
    surface,
    matrix,
    records,
  } = gathered;

  const outcomes: Record<string, CheckOutcome> = {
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
    "The deployment's shape": {
      passed: topology.mismatches.length === 0,
      reason: topology.mismatches.join('; '),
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
  };

  return outcomes;
}
