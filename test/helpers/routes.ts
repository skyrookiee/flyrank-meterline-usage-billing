import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

   
                                                            
  
                                                                                        
                                                                                        
                                                                               
   

export interface ServiceRoute {
  readonly method: string;
  readonly path: string;
  readonly takesBody: boolean;
                                                                       
  readonly hasParameter: boolean;
}

const applicationDirectory = join(__dirname, '..', '..');

function filesUnder(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(path));
      continue;
    }
    if (entry.name.endsWith('.controller.ts')) {
      found.push(path);
    }
  }
  return found;
}

   
                                      
  
                                                                                           
   
export function serviceRoutes(): ServiceRoute[] {
  const routes: ServiceRoute[] = [];

  for (const file of filesUnder(join(applicationDirectory, 'src'))) {
    const text = readFileSync(file, 'utf8');
    const controller = text.match(/@Controller\(\s*'([^']*)'/);
    const prefix = controller === null ? '' : controller[1];

    for (const match of text.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/g)) {
      const path = `/${[prefix, match[2] ?? ''].filter((part) => part !== '').join('/')}`.replace(
        /:([A-Za-z_]+)/g,
        '{$1}',
      );
      routes.push({
        method: match[1]?.toUpperCase() ?? 'GET',
        path,
        takesBody: match[1]?.toUpperCase() === 'POST',
        hasParameter: path.includes('{'),
      });
    }
  }

  return routes;
}
