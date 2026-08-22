   
                                                 
  
                                                                                        
                                                                                           
                                                                                           
                                                          
  
                                                                                           
                                                                    
  
                                         
  
                                              
   

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const applicationDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(applicationDirectory, '..');

const MANIFEST = join(repositoryRoot, 'capstone.yaml');

                                                                          
const ENVIRONMENT = join(applicationDirectory, '.env');

                                                                                      
const PLACEHOLDER = join(applicationDirectory, '.env.example');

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
  const lines = contents.split('\n');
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

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  process.exit(1);
}

console.log(`The manifest names the published port ${port} in every address.`);
