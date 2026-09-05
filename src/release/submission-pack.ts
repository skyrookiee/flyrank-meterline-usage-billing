   
                                                         
  
                                                                                      
                                                                                     
                                                                                      
   

import { matrixRows } from './documents';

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
