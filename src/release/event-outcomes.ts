   
                                            
  
                                                                                      
                                                                                     
                                                                                      
   

                                                                               
export interface EventOutcomes {
  readonly outcomes: readonly string[];
                                                                 
  readonly mismatches: readonly string[];
}

   
                                                                             
  
                                                                           
                                                                                     
   
export function eventOutcomes(facts: {
  readonly code: readonly { readonly name: string; readonly text: string }[];
  readonly document: string;
}): EventOutcomes {
  const mismatches: string[] = [];
  const written = new Set<string>();

  for (const source of facts.code) {
    const type = /export type \w*Outcome = ([^;]+);/.exec(source.text);

    if (type !== null) {
      for (const name of (type[1] ?? '').match(/'(\w+)'/g) ?? []) {
        written.add(name.replace(/'/g, ''));
      }
    }

    for (const name of source.text.match(/outcome: '(\w+)'/g) ?? []) {
      written.add(name.replace(/outcome: '/, '').replace(/'/g, ''));
    }
  }

  const named = new Set<string>();
  const set = /closed set: ([^.]+)\./.exec(facts.document);

  if (set !== null) {
    for (const name of (set[1] ?? '').match(/`(\w+)`/g) ?? []) {
      named.add(name.replace(/`/g, ''));
    }
  }

  for (const name of named) {
    if (!written.has(name)) {
      mismatches.push(`the document names the outcome ${name} and the service never writes it.`);
    }
  }

  for (const name of written) {
    if (!named.has(name)) {
      mismatches.push(`the service writes the outcome ${name} and the document does not name it.`);
    }
  }

  return { outcomes: [...written].sort(), mismatches };
}
