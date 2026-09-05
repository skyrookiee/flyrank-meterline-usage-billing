   
                                                           
  
                                                                                      
                                                                                     
                                                                                      
   

import { sectionOf } from './documents';

                                                                         
export interface PublicRouteSurface {
  readonly routes: number;
                                                                          
  readonly mismatches: readonly string[];
}

   
                                                                               
  
                                                                                       
                                        
  
                                                                                         
                                                                                       
   
export function publicRouteSurface(facts: {
  readonly contract: string;
  readonly service: string;
  readonly health: string;
}): PublicRouteSurface {
  const mismatches: string[] = [];
  const service = servicePublicRoutes(facts.service, facts.health);
  const contract = contractPublicRoutes(facts.contract);

  for (const route of service) {
    if (!contract.includes(route)) {
      mismatches.push(`the contract's public route table does not list ${route}.`);
    }
  }

  for (const route of contract) {
    if (!service.includes(route)) {
      mismatches.push(
        `the contract's public route table lists ${route}, which the service does not exempt.`,
      );
    }
  }

  return { routes: service.length, mismatches };
}

                                                                      
function servicePublicRoutes(service: string, health: string): string[] {
  const paths = new Map<string, string>();

  for (const match of health.matchAll(/export const (\w+) = '([^']+)'/g)) {
    paths.set(match[1] ?? '', match[2] ?? '');
  }

  const routes: string[] = [];

  for (const match of service.matchAll(/method: '(\w+)',\s*\n?\s*path: '?([\w/:]+)'?,/g)) {
    routes.push(`${match[1]} ${paths.get(match[2] ?? '') ?? match[2] ?? ''}`);
  }

  return routes;
}

                                                          
function contractPublicRoutes(contract: string): string[] {
  const section = sectionOf(contract, '### 1.6 The public route surface');
  const routes: string[] = [];

  for (const match of section.matchAll(/^\|\s*`(\w+)`\s*\|\s*`([^`]+)`\s*\|/gm)) {
    routes.push(`${match[1]} ${match[2]}`);
  }

  return routes;
}

                                                         
export interface ContractRoutes {
  readonly routes: number;
                                                                      
  readonly mismatches: readonly string[];
}

   
                                                                        
  
                                                          
                                                                                          
   
export function contractRoutes(facts: {
  readonly contract: string;
  readonly service: string;
}): ContractRoutes {
  const mismatches: string[] = [];
  const served = servedRoutes(facts.service);
  const named = contractRouteMap(facts.contract);

  for (const route of served) {
    if (!named.includes(route)) {
      mismatches.push(`the service serves ${route} and the contract's route map does not name it.`);
    }
  }

  for (const route of named) {
    if (!served.includes(route)) {
      mismatches.push(`the contract's route map names ${route} and the service does not serve it.`);
    }
  }

  return { routes: served.length, mismatches };
}

function servedRoutes(service: string): string[] {
  const routes: string[] = [];

  for (const controller of service.split(/@Controller\(/).slice(1)) {
    const prefix = /^'([^']*)'/.exec(controller)?.[1] ?? '';

    for (const match of controller.matchAll(
      /@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/g,
    )) {
      const path = `/${[prefix, match[2] ?? ''].filter((part) => part !== '').join('/')}`.replace(
        /:([A-Za-z_]+)/g,
        '{$1}',
      );

      routes.push(`${(match[1] ?? '').toUpperCase()} ${path}`);
    }
  }

  return routes;
}

                                                 
function contractRouteMap(contract: string): string[] {
  const section = sectionOf(contract, '## 2. The route map');
  const routes: string[] = [];

  for (const match of section.matchAll(/^\|\s*`(\w+)`\s*\|\s*`([^`]+)`\s*\|/gm)) {
    routes.push(`${match[1]} ${match[2]}`);
  }

  return routes;
}
