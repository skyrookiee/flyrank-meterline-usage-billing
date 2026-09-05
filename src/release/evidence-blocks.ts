   
                                                         
  
                                                                                      
                                                                                     
                                                                                      
   

                                                                                    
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
