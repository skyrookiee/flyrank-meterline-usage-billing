   
                                                                            
  
                                                                                           
                                                                                       
                                                                                            
                                                                                            
                                                                               
  
                                                                                             
                                                                           
  
                                                                                         
                                                                                           
                                                                                            
   

export function answerFields(value: unknown, prefix = ''): string[] {
  if (Array.isArray(value)) {
    const found: string[] = [];

    for (const item of value) {
      found.push(...answerFields(item, `${prefix}[]`));
    }

    return found;
  }

  if (typeof value === 'object' && value !== null) {
    const found: string[] = [];

    for (const [key, nested] of Object.entries(value)) {
      const path = prefix.length === 0 ? key : `${prefix}.${key}`;
      found.push(path);
      found.push(...answerFields(nested, path));
    }

    return found;
  }

  return [];
}

export interface ContractAnswer {
  readonly route: string;
                                                        
  readonly fields: readonly string[];
}

   
                                                       
  
                                                                                           
                                                                                          
                                                        
   
export function contractAnswers(contract: string): ContractAnswer[] {
  const found: ContractAnswer[] = [];

  for (const section of contract.split(/^### /m).slice(1)) {
    const heading = section.split(/\r?\n/)[0] ?? '';
    const route = /^\d+\.\d+ `((?:GET|POST|PUT|PATCH|DELETE) [^`]+)`/.exec(heading);

    if (route === null) {
      continue;
    }

    const lines = section.split(/\r?\n/);
    let inResponse = false;
    let example: string | undefined;

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? '';

      if (/^\*\*Response\b/.test(line)) {
        inResponse = true;
        continue;
      }

      if (!inResponse) {
        continue;
      }

      if (line.trim() === '```json') {
        const body: string[] = [];

        for (let next = index + 1; next < lines.length; next += 1) {
          const inner = lines[next] ?? '';

          if (inner.trim() === '```') {
            break;
          }

          body.push(inner);
        }

        example = body.join('\n');
        break;
      }
    }

    if (example === undefined) {
      continue;
    }

    try {
      found.push({ route: route[1] ?? '', fields: answerFields(JSON.parse(example)) });
    } catch {
                                                                                           
                                                                                
    }
  }

  return found;
}

                               
export interface ContractResponses {
  readonly routes: number;
  readonly compared: number;
  readonly mismatches: readonly string[];
}

export interface ServedAnswer {
  readonly route: string;
                                                      
  readonly fields: readonly string[];
}

   
                                                         
  
                                                                                          
                                                                 
   
export function contractResponses(facts: {
  readonly contract: string;
  readonly answers: readonly ServedAnswer[];
}): ContractResponses {
  const mismatches: string[] = [];
  const stated = contractAnswers(facts.contract);
  const served = new Map(facts.answers.map((answer) => [answer.route, answer]));

  let compared = 0;

  for (const answer of stated) {
    const live = served.get(answer.route);

    if (live === undefined) {
      mismatches.push(
        `the contract states the answer for ${answer.route} and no route was played to compare it.`,
      );
      continue;
    }

    compared += 1;

    for (const field of answer.fields) {
      if (!live.fields.includes(field)) {
        mismatches.push(
          `the contract names the field ${field} in the answer to ${answer.route}, and the service does not send it.`,
        );
      }
    }

    for (const field of live.fields) {
      if (!answer.fields.includes(field)) {
        mismatches.push(
          `the service answers ${answer.route} with the field ${field}, and the contract does not name it.`,
        );
      }
    }
  }

  return { routes: stated.length, compared, mismatches };
}
