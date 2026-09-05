   
                                                                 
  
                                                                                      
                                                                                     
                                                                                      
   

   
                            
  
                                                                                             
                                                                                          
                                                       
   
export function requirementCoverage(
  requirements: readonly { readonly id: string; readonly identifiers: readonly string[] }[],
  inSuite: readonly string[],
): { readonly uncovered: readonly string[]; readonly covered: number } {
  const present = new Set(inSuite);
  const uncovered = requirements
    .filter((requirement) => !requirement.identifiers.some((identifier) => present.has(identifier)))
    .map((requirement) => requirement.id);

  return { uncovered, covered: requirements.length - uncovered.length };
}

   
                   
  
                                                                                              
                                                                                               
                                                           
   
export function scanForSecrets(
  files: readonly { readonly path: string; readonly text: string }[],
  categories: readonly { readonly name: string; readonly pattern: RegExp }[],
): { readonly name: string; readonly findings: number }[] {
  return categories.map((category) => ({
    name: category.name,
    findings: files.filter((file) => category.pattern.test(file.text)).length,
  }));
}

export const SECRET_CATEGORIES: readonly { readonly name: string; readonly pattern: RegExp }[] = [
  { name: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'an OpenAI key', pattern: /\bsk-[A-Za-z0-9]{16,}/ },
  { name: 'a Stripe key', pattern: /\bsk_live_[A-Za-z0-9]{16,}|\brk_live_[A-Za-z0-9]{16,}/ },
  { name: 'a webhook secret', pattern: /whsec_[A-Za-z0-9]{16,}/ },
  {
    name: 'a database password in a connection string',
                                                                                     
    pattern: /postgresql:\/\/[^:\s]+:(?!\$\{)[^@\s${}]{4,}@/,
  },
];

   
                                                     
  
                                                                                            
                                                                                            
                                                                                               
            
   
export const PLACEHOLDER_SECRET_CATEGORIES: readonly {
  readonly name: string;
  readonly pattern: RegExp;
}[] = SECRET_CATEGORIES.filter((category) => !category.name.includes('database'));

   
                        
  
                                                                                                
                                                                                               
                                                                                                
                                                              
   
export function deliveryHygiene(
  ledgerRows: readonly { readonly increment: string; readonly commit: string | undefined }[],
  commits: readonly { readonly hash: string; readonly increments: readonly string[] }[],
  knownHashes: readonly string[] = [],
): {
  readonly withoutCommit: readonly string[];
  readonly withTwoIncrements: readonly string[];
  readonly unknownCommit: readonly string[];
} {
  const withoutCommit = ledgerRows
    .filter((row) => row.commit === undefined || row.commit === '')
    .map((row) => row.increment);

  const withTwoIncrements = commits
    .filter((commit) => commit.increments.length > 1)
    .map((commit) => commit.hash);

                                                                                            
                              
  const known = new Set(knownHashes.flatMap((hash) => [hash, hash.slice(0, 7)]));

  const unknownCommit =
    knownHashes.length === 0
      ? []
      : ledgerRows
          .filter(
            (row) =>
              row.commit !== undefined &&
              row.commit !== '' &&
              !known.has(row.commit) &&
              !known.has(row.commit.slice(0, 7)),
          )
          .map((row) => row.increment);

  return { withoutCommit, withTwoIncrements, unknownCommit };
}
