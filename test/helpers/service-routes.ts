import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

   
                                                         
  
                                                                                           
                                                                                        
   

export interface ServiceRoute {
  readonly method: string;
                                                             
  readonly path: string;
}

const ROOT = join(__dirname, '..', '..');

export function serviceRoutes(): readonly ServiceRoute[] {
  const found: ServiceRoute[] = [];

  for (const file of controllerFiles(join(ROOT, 'src'))) {
    const text = readFileSync(file, 'utf8');
    const prefix = /@Controller\('([^']*)'\)/.exec(text)?.[1] ?? '';

    const pattern = /^  @(Get|Post|Delete|Put|Patch)\('?([^')]*)'?\)(\(\))?\n/gm;
    let match = pattern.exec(text);

    while (match !== null) {
      const parts = [prefix, match[2]].filter((part) => part !== '');
      found.push({
        method: (match[1] ?? '').toLowerCase(),
        path: `/${parts.join('/')}`,
      });
      match = pattern.exec(text);
    }
  }

  return found;
}

                                     
function controllerFiles(directory: string): readonly string[] {
  const found: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...controllerFiles(path));
    } else if (entry.name.endsWith('.controller.ts')) {
      found.push(path);
    }
  }

  return found;
}

   
                                      
  
                                                                                        
                               
   
export function readmeRoutes(): readonly { readonly method: string; readonly path: string }[] {
  const text = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const found: { method: string; path: string }[] = [];

  for (const line of text.split(/\r?\n/)) {
    const row = /^\|\s*(GET|POST|DELETE|PUT|PATCH)\s*\|([^|]*)\|/.exec(line);
    if (row === null) {
      continue;
    }
    for (const path of (row[2] ?? '').matchAll(/`([^`]+)`/g)) {
      const named = path[1];
      if (named !== undefined) {
        found.push({ method: (row[1] ?? '').toLowerCase(), path: named });
      }
    }
  }

  return found;
}

   
                                        
  
                                                                                          
                                             
   
export function manifestProbes(): readonly { readonly method: string; readonly path: string }[] {
  const text = readFileSync(join(ROOT, 'capstone.yaml'), 'utf8');
  const found: { method: string; path: string }[] = [];

  const blocks = text.split(/\r?\n\s{2}(?=[a-z_]+:)/);
  for (const block of blocks) {
    const method = /method:\s*(\w+)/.exec(block)?.[1];
    const path = /path:\s*(\S+)/.exec(block)?.[1];
    if (method !== undefined && path !== undefined) {
      found.push({ method: method.toLowerCase(), path });
    }
  }

  return found;
}

   
                                                                                  
           
  
                                                                                         
                                                                                         
                 
   
export function shapeOf(path: string): string {
  return path
    .replace(/\.(html|pdf|csv)$/i, '')
    .replace(/:[A-Za-z0-9_]+/g, '*')
    .replace(/\{[A-Za-z0-9_]+\}/g, '*');
}

export function nameOf(file: string): string {
  return relative(ROOT, file).split('\\').join('/');
}
