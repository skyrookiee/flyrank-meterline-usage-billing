   
                                                               
  
                                                                                    
                                                                                    
   

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { applicationDirectory, repositoryRoot } from './gate-paths';
import { readFiles, runCommand } from '../release/release-gate';

export function knownHashes(): string[] {
  const run = runCommand('git log --format=%H', repositoryRoot);
  if (run.status !== 0) {
    return [];
  }

  return run.output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[0-9a-f]{40}$/.test(line));
}

   
                                                                             
  
                                                                                            
                                                                                           
                                                                                        
                                      
   
export function commits(): { hash: string; increments: string[] }[] {
  const run = runCommand('git log --format=%h%x09%s -- workspace/', repositoryRoot);
  const found: { hash: string; increments: string[] }[] = [];

  for (const line of run.output.split(/\r?\n/)) {
    const [hash, subject] = line.split('\t');
    if (hash === undefined || subject === undefined) {
      continue;
    }
    found.push({
      hash,
      increments: [...subject.matchAll(/\bCAP-\d{3}\b/g)].map((match) => match[0]),
    });
  }

  return found;
}

                                                                     
export function commitSubjects(): string[] {
  const run = runCommand('git log --format=%s -- workspace/', repositoryRoot);

  return run.output.split(/\r?\n/).filter((line) => line.trim().length > 0);
}

                                                           
export function packageScripts(): string[] {
  const manifest = JSON.parse(readFileSync(join(applicationDirectory, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };

  return Object.keys(manifest.scripts ?? {});
}

                                                                                                 
export function projectDocuments(): { path: string; text: string }[] {
  const rootFiles = readdirSync(repositoryRoot)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(repositoryRoot, name));
  const applicationFiles = readdirSync(applicationDirectory)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(applicationDirectory, name));

  return [
    ...rootFiles.map((path) => ({ path, text: readFileSync(path, 'utf8') })),
    ...applicationFiles.map((path) => ({ path, text: readFileSync(path, 'utf8') })),
    ...readFiles(join(repositoryRoot, 'docs'), '.md'),
    ...readFiles(join(repositoryRoot, 'openspec'), '.md'),
  ];
}

                                                                                                
export function currentStateDocuments(): { path: string; text: string }[] {
  const numbered = readdirSync(join(repositoryRoot, 'docs'))
    .filter((name) => /^\d\d-.*\.md$/.test(name) && !name.endsWith('-audit.md'))
    .map((name) => join(repositoryRoot, 'docs', name));

  return [
    ...numbered.map((path) => ({ path, text: readFileSync(path, 'utf8') })),
    { path: 'the readme', text: readFileSync(join(repositoryRoot, 'README.md'), 'utf8') },
  ];
}

export function suiteIdentifiers(): string[] {
  const found: string[] = [];

  for (const file of readFiles(join(applicationDirectory, 'test'), '.ts')) {
    for (const match of file.text.matchAll(/\b((?:UT|IT|E2E)-[A-Z]{3}-\d{2})\b/g)) {
      found.push(match[1] ?? '');
    }
  }

  return found;
}

                                                                                         
export function declaredPayloadFields(): string[] {
  const sources = [
    join(applicationDirectory, 'src', 'identity', 'registration-payload.ts'),
    join(applicationDirectory, 'src', 'identity', 'login-payload.ts'),
    join(applicationDirectory, 'src', 'ai', 'generate-payload.ts'),
    join(applicationDirectory, 'src', 'payments', 'checkout-payload.ts'),
  ];
  const fields: string[] = [];

  for (const source of sources) {
    const text = readFileSync(source, 'utf8');
    const list = /export const [A-Z_]*FIELDS: readonly string\[\] = \[([^\]]*)\]/.exec(text);

    if (list === null) {
      continue;
    }

    for (const match of (list[1] ?? '').matchAll(/'([A-Za-z][A-Za-z0-9]*)'/g)) {
      fields.push(match[1] ?? '');
    }
  }

  return fields;
}

                                                                                       
export function demoAccountFacts(): {
  address: string;
  tenantName: string;
  password: string;
} {
  const source = readFileSync(join(applicationDirectory, 'src', 'scripts', 'seed.ts'), 'utf8');
  const read = (name: string): string =>
    new RegExp(`export const ${name} = '([^']*)'`).exec(source)?.[1] ?? '';

  return {
    address: read('DEMO_ADDRESS'),
    tenantName: read('DEMO_TENANT_NAME'),
    password: read('DEMO_PASSWORD'),
  };
}

                                                                                              
export function registeredReadinessChecks(): string[] {
  const source = readFileSync(join(applicationDirectory, 'src', 'bootstrap.ts'), 'utf8');
  const names: string[] = [];

  for (const match of source.matchAll(/health\.register\(\{\s*name: '(\w+)'/g)) {
    names.push(match[1] ?? '');
  }

  return names;
}
