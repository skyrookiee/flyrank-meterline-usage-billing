   
                                                                 
  
                                                                                      
                                                                                     
                                                                                      
   

import { sectionOf } from './documents';

                                                                  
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
