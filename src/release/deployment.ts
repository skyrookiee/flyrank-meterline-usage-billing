   
                                                                        
  
                                                                                      
                                                                                     
                                                                                      
   

                                                                    
export interface PublishedPort {
  readonly port: number;
                                                            
  readonly mismatches: readonly string[];
}

   
                                                                                     
  
                                                                                              
                                              
  
                                                                      
                                                                   
   
export function publishedPortAgreement(facts: {
  readonly compose: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): PublishedPort {
  const mismatches: string[] = [];
  const port = composeDefaultPort(facts.compose);

  for (const document of facts.documents) {
    for (const stated of statedPorts(document.text)) {
      if (stated !== port) {
        mismatches.push(
          `${document.name} states the port ${stated} and the compose file publishes ${port}.`,
        );
      }
    }
  }

  return { port, mismatches };
}

function composeDefaultPort(compose: string): number {
  const match = /\$\{API_HOST_PORT:-(\d+)\}/.exec(compose);

  return match === null ? 0 : Number(match[1]);
}

   
                               
  
                                                                                         
                                                                                             
   
function statedPorts(document: string): number[] {
  const ports = new Set<number>();

  for (const match of document.matchAll(/localhost:(\d{4,5})\b|API_HOST_PORT[=:]\s*(\d{4,5})\b/g)) {
    ports.add(Number(match[1] ?? match[2]));
  }

  return [...ports];
}

                                                                
export interface ImageName {
  readonly name: string;
                                                            
  readonly mismatches: readonly string[];
}

   
                                                                         
  
                                                                              
                                                                   
   
export function imageNameAgreement(facts: {
  readonly compose: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): ImageName {
  const mismatches: string[] = [];
  const name = composeImageName(facts.compose);

  for (const document of facts.documents) {
    const stated = statedImageNames(document.text);

    if (stated.length === 0) {
      mismatches.push(`${document.name} states no image name.`);
      continue;
    }

    for (const candidate of stated) {
      if (candidate !== name) {
        mismatches.push(
          `${document.name} states the image name ${candidate} and the compose file builds ${name}.`,
        );
      }
    }
  }

  return { name, mismatches };
}

function composeImageName(compose: string): string {
  return /^\s*image:\s*(\S+)\s*$/m.exec(compose)?.[1] ?? '';
}

function statedImageNames(document: string): string[] {
  const names = new Set<string>();

  for (const match of document.matchAll(/image (?:is )?named `([a-z0-9-]+)`/gi)) {
    names.add(match[1] ?? '');
  }

  return [...names];
}
