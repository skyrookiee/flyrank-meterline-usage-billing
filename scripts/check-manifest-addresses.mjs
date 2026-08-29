   
                                                 
  
                                                                                           
                                                                                              
                                                                                            
                   
  
                                                                                               
                                                                                             
                                                                                            
                           
  
                                                                                             
         
  
                                                                                           
                                                                                             
                                                                                             
          
  
                                         
  
                                              
   

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const applicationDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(applicationDirectory, '..');

   
                                       
  
                                                                                           
                                                                                            
   
const MANIFEST = resolve(process.argv[2] || join(repositoryRoot, 'capstone.yaml'));

                                                                          
const ENVIRONMENT = join(applicationDirectory, '.env');

                                                                                      
const PLACEHOLDER = join(applicationDirectory, '.env.example');

                                                                                
const SOURCE = join(applicationDirectory, 'src');

const SUITE = resolve(process.argv[3] || join(applicationDirectory, 'test', 'e2e'));

const CONTRACT = join(applicationDirectory, 'src', 'config', 'contract.ts');

   
                                      
  
                                                                                              
                                                                                       
   
const PLACEHOLDER_FILE = resolve(process.argv[4] || join(applicationDirectory, '.env.example'));

   
                                            
  
                                                                                               
                                                                                       
   
const REQUIRED_FILES = [
  { name: 'README.md', path: join(repositoryRoot, 'README.md') },
  { name: 'capstone.yaml', path: join(repositoryRoot, 'capstone.yaml') },
  { name: 'EVIDENCE.md', path: join(repositoryRoot, 'EVIDENCE.md') },
  { name: 'BUILDLOG.md', path: join(repositoryRoot, 'BUILDLOG.md') },
  { name: '.env.example', path: join(repositoryRoot, '.env.example') },
  { name: 'workspace/.env.example', path: join(applicationDirectory, '.env.example') },
];

const ADDRESSES = [
  { key: 'base_url', path: ['base_url'] },
  { key: 'api_base', path: ['api_base'] },
  { key: 'health.liveness', path: ['liveness', 'health'] },
  { key: 'health.readiness', path: ['readiness', 'health'] },
];

   
                                               
  
                                           
                                          
                                                                   
   
function environmentValue(contents, key) {
  for (const line of contents.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || !trimmed.startsWith(`${key}=`)) {
      continue;
    }
    return trimmed.slice(key.length + 1).trim();
  }
  return undefined;
}

   
                                        
  
                                                                                             
                                                                                           
                                                                                           
                                            
  
                                               
                                                                             
                                                                       
   
function manifestValue(contents, path) {
  const [key, section] = path;
                                                                                             
                                                        
  const lines = contents.split(/\r?\n/);
  let inside = section === undefined;

  for (const line of lines) {
    const match = /^(\s*)([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (match === null) {
      continue;
    }

    const [, spaces, name, value] = match;
    const trimmed = value.trim();

    if (spaces.length === 0) {
      if (section !== undefined && name === section && trimmed === '') {
        inside = true;
        continue;
      }

      inside = section === undefined;
      if (inside && name === key && trimmed !== '') {
        return trimmed;
      }
      continue;
    }

    if (inside && spaces.length === 2 && name === key && trimmed !== '') {
      return trimmed;
    }
  }

  return undefined;
}

   
                                                                            
  
                                                                                            
                                                                               
  
                                            
   
function publishedPort() {
  const operator = readFileSync(ENVIRONMENT, 'utf8');
  const chosen = environmentValue(operator, 'API_HOST_PORT');
  if (chosen !== undefined && chosen !== '') {
    return chosen;
  }

  const placeholder = readFileSync(PLACEHOLDER, 'utf8');
  const documented = environmentValue(placeholder, 'API_HOST_PORT');
  if (documented !== undefined && documented !== '') {
    return documented;
  }

  throw new Error('Neither the environment file nor the placeholder holds API_HOST_PORT.');
}

   
                                                                                 
  
                                                  
                                                      
   
function filesUnder(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(path));
      continue;
    }
    if (entry.name.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

   
                                                
  
                                                                                            
                                                                                             
  
                                                                                       
   
function serviceRoutes() {
  const routes = [];

  for (const file of filesUnder(SOURCE)) {
    const text = readFileSync(file, 'utf8');
    const controller = text.match(/@Controller\(\s*'([^']*)'/);
    const prefix = controller === null ? '' : controller[1];

    for (const match of text.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/g)) {
      const path = `/${[prefix, match[2] ?? ''].filter((part) => part !== '').join('/')}`.replace(
        /:([A-Za-z_]+)/g,
        '{$1}',
      );
      routes.push({ method: match[1].toUpperCase(), path });
    }
  }

  return routes;
}

   
                                                                                  
  
                                               
                                                                              
   
function manifestEndpoints(contents) {
  const endpoints = [];
  const lines = contents.split(/\r?\n/);
  let inside = false;
  let current = undefined;

  for (const line of lines) {
    if (/^endpoints:\s*$/.test(line)) {
      inside = true;
      continue;
    }
    if (inside && /^\S/.test(line) && line.trim() !== '') {
      break;
    }
    if (!inside) {
      continue;
    }

    const entry = line.match(/^\s*-\s+method:\s*(\S+)\s*$/);
    if (entry !== null) {
      current = { method: entry[1].toUpperCase(), path: '', delivery: 'planned' };
      endpoints.push(current);
      continue;
    }
    if (current === undefined) {
      continue;
    }
    const path = line.match(/^\s+path:\s*(\S+)\s*$/);
    if (path !== null) {
      current.path = path[1];
      continue;
    }
    const delivery = line.match(/^\s+delivery:\s*(\S+)\s*$/);
    if (delivery !== null) {
      current.delivery = delivery[1];
    }
  }

  return endpoints;
}

   
                                 
  
                                                                                                
                                                                                            
                                                                           
   
function manifestProbes(contents) {
  const probes = [];
  const lines = contents.split(/\r?\n/);
  let inside = false;
  let current = undefined;

  for (const line of lines) {
    if (/^probes:\s*$/.test(line)) {
      inside = true;
      continue;
    }
    if (inside && /^\S/.test(line) && line.trim() !== '') {
      break;
    }
    if (!inside) {
      continue;
    }

    const entry = line.match(/^\s*-\s+id:\s*(\S+)\s*$/);
    if (entry !== null) {
      current = { id: entry[1], behaviour: '' };
      probes.push(current);
      continue;
    }
    if (current === undefined) {
      continue;
    }
    const behaviour = line.match(/^\s+behaviour:\s*(.*)$/);
    if (behaviour !== null) {
      current.behaviour = behaviour[1].trim();
    }
  }

  return probes;
}

   
                                
  
                                                                                          
                                                                                            
                                 
   
function suiteProbes() {
  const found = new Set();
  if (!existsSync(SUITE)) {
    return found;
  }
  for (const file of filesUnder(SUITE)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\bP[1-9]\b/g)) {
      found.add(match[0]);
    }
  }
  return found;
}

                              
const failures = [];

const manifest = readFileSync(MANIFEST, 'utf8');
const port = publishedPort();

for (const address of ADDRESSES) {
  const value = manifestValue(manifest, address.path);
  if (value === undefined) {
    failures.push(`${address.key} is missing from the manifest.`);
    continue;
  }

  if (!value.includes(`:${port}`)) {
    failures.push(`${address.key} is ${value}, which is not the published port ${port}.`);
  }
}

const routes = serviceRoutes().filter((route) => route.path.startsWith('/v1'));
const endpoints = manifestEndpoints(manifest);

for (const route of routes) {
  const named = endpoints.some(
    (endpoint) => endpoint.method === route.method && endpoint.path === route.path,
  );
  if (!named) {
    failures.push(`The manifest does not name ${route.method} ${route.path}.`);
  }
}

for (const endpoint of endpoints) {
  if (endpoint.delivery !== 'delivered') {
    continue;
  }
  const served = routes.some(
    (route) => route.method === endpoint.method && route.path === endpoint.path,
  );
  if (!served) {
    failures.push(
      `The manifest marks ${endpoint.method} ${endpoint.path} delivered and the service does not serve it.`,
    );
  }
}

const probes = manifestProbes(manifest);
const carried = suiteProbes();

                    
for (const file of REQUIRED_FILES) {
  if (!existsSync(file.path)) {
    failures.push(`The pack file ${file.name} is missing.`);
    continue;
  }
  if (readFileSync(file.path, 'utf8').trim() === '') {
    failures.push(`The pack file ${file.name} is empty.`);
  }
}

const declared = [...readFileSync(CONTRACT, 'utf8').matchAll(/name: '([A-Z][A-Z0-9_]*)'/g)].map(
  (match) => match[1],
);
const placeholder = [
  ...readFileSync(PLACEHOLDER_FILE, 'utf8').matchAll(/^([A-Z][A-Z0-9_]*)=/gm),
].map((match) => match[1]);

for (const variable of declared) {
  if (!placeholder.includes(variable)) {
    failures.push(`The placeholder file does not name the ${variable} variable.`);
  }
}

if (probes.length > 0 && carried.size === 0) {
  failures.push('No probe was exercised: the suite carries no probe at all.');
}

for (const probe of probes) {
  if (!carried.has(probe.id)) {
    failures.push(
      `The manifest names probe ${probe.id} (${probe.behaviour}) and the suite does not carry it.`,
    );
  }
}

for (const id of [...carried].sort()) {
  if (!probes.some((probe) => probe.id === id)) {
    failures.push(`The suite carries probe ${id} and the manifest does not name it.`);
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  process.exit(1);
}

console.log(
  `The manifest names the published port ${port} in every address and every route the service serves, ${probes.length} probes are carried by the suite, ${REQUIRED_FILES.length} pack files are present and the placeholder names all ${declared.length} variables the service reads.`,
);
