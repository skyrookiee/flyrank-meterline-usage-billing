   
                                                              
  
                                                                                      
                                                                                     
                                                                                      
   

                                                                                                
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
