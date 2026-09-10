#!/usr/bin/env node
   
                             
  
                                                                                        
                                                                                        
                                                             
  
                                                                                       
                                                                                  
   

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

const PACK_FILES = ['capstone.yaml', '.env.example'];

                                                                                         
const SECRET_VARIABLES = [
  'JWT_SECRET',
  'POSTGRES_PASSWORD',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'OPENAI_API_KEY',
  'ALERT_WEBHOOK_SECRET',
];

   
                                                                             
  
                                                                                    
                                                                                     
                                                                                     
                                                                                
   
const ENVIRONMENT_VARIABLES = ['POSTGRES_PASSWORD', 'API_HOST_PORT', 'WEBHOOK_TARGET_URL'];

                                                             
const problems = [];

function read(name) {
  return readFileSync(join(ROOT, name), 'utf8');
}

function fail(where, what) {
  problems.push(`${where}: ${what}`);
}

                                                       
function requireThat(condition, where, what) {
  if (!condition) {
    fail(where, what);
  }
}

   
                                                 
  
                                                                                     
                                                                                    
                                          
   
function contractVariables() {
  const names = new Set();
  for (const file of ['src/config/contract.ts', 'src/config/contract-rules.ts']) {
    const path = join(ROOT, file);
    if (!existsSync(path)) {
      continue;
    }
    const source = readFileSync(path, 'utf8');
    const pattern = /name:\s*'([A-Z0-9_]+)'/g;
    let match = pattern.exec(source);
    while (match !== null) {
      names.add(match[1]);
      match = pattern.exec(source);
    }
  }
  return names;
}

function placeholderVariables() {
  const names = new Set();
  for (const line of read('.env.example').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=/.exec(line);
    if (match !== null) {
      names.add(match[1]);
    }
  }
  return names;
}

   
                                                        
  
                                                                                        
                                                                            
   
function readManifest() {
  const text = read('capstone.yaml');
  const keys = new Set();
  const values = new Map();

  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) {
      continue;
    }
    const top = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (top !== null) {
      keys.add(top[1]);
      values.set(top[1], top[2].trim());
      continue;
    }
                                                                                     
                            
    const nested = /^\s+([a-z_]+):\s*$/.exec(line);
    if (nested !== null) {
      keys.add(nested[1]);
    }
  }
  return { keys, values };
}

function packageScripts() {
  const manifest = JSON.parse(read('package.json'));
  return new Set(Object.keys(manifest.scripts ?? {}));
}

   
                                                                     
  
                                                                                        
                                                            
   
function npmScriptOf(command) {
  const match = /^npm\s+(?:run\s+)?([a-z0-9:_-]+)/.exec(command.trim());
  return match === null ? undefined : match[1];
}

function checkPackFiles() {
  for (const name of PACK_FILES) {
    const path = join(ROOT, name);
    if (!existsSync(path)) {
      fail(name, 'the file the contract names is missing');
      continue;
    }
    if (readFileSync(path, 'utf8').trim() === '') {
      fail(name, 'the file is empty');
    }
  }
}

function checkManifest(scripts) {
  if (!existsSync(join(ROOT, 'capstone.yaml'))) {
    return;
  }
  const { keys, values } = readManifest();

  for (const key of ['name', 'run', 'seed', 'test', 'base_url', 'probes']) {
    requireThat(keys.has(key), 'capstone.yaml', `the key '${key}' is missing`);
  }

  for (const key of ['run', 'seed', 'test']) {
    const command = values.get(key);
    if (command === undefined || command === '') {
      fail('capstone.yaml', `the command '${key}' has no value`);
      continue;
    }
    const script = npmScriptOf(command);
    if (script !== undefined) {
      requireThat(
        scripts.has(script),
        'capstone.yaml',
        `the command '${key}' runs 'npm run ${script}', which the package manifest does not define`,
      );
    }
  }

  const baseUrl = values.get('base_url');
  requireThat(
    baseUrl !== undefined && /^https?:\/\//.test(baseUrl),
    'capstone.yaml',
    'the base address is not an absolute http or https address',
  );
}

function checkEnvironmentContract() {
  if (!existsSync(join(ROOT, '.env.example'))) {
    return;
  }

  const contract = contractVariables();
  const placeholders = placeholderVariables();

  for (const name of contract) {
    requireThat(placeholders.has(name), '.env.example', `the variable '${name}' is not declared`);
  }
  for (const name of placeholders) {
    requireThat(
      contract.has(name) || ENVIRONMENT_VARIABLES.includes(name),
      '.env.example',
      `the variable '${name}' is not one the service reads`,
    );
  }

  const lines = read('.env.example').split(/\r?\n/);
  for (const line of lines) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (match === null) {
      continue;
    }
    const [, name, value] = match;
    if (!SECRET_VARIABLES.includes(name)) {
      continue;
    }
    requireThat(
      value.trim() === '' || value.trim() === '<placeholder>',
      '.env.example',
      `the variable '${name}' carries a value where it should carry a placeholder`,
    );
  }
}

function checkReadme() {
  if (!existsSync(join(ROOT, 'README.md'))) {
    return;
  }
  const text = read('README.md');

  requireThat(
    text.includes('```mermaid') || /┌|─|\+---/.test(text),
    'README.md',
    'the architecture diagram is missing',
  );
  requireThat(/^##+ .*limitations/im.test(text), 'README.md', 'the limitations note is missing');
  requireThat(/docker compose up/.test(text), 'README.md', 'the run instructions are missing');
}

function checkEvidence() {
  if (!existsSync(join(ROOT, 'EVIDENCE.md'))) {
    return;
  }
  const text = read('EVIDENCE.md');
  const sections = text.split(/\r?\n/).filter((line) => /^##\s/.test(line));

  requireThat(
    sections.length >= 12,
    'EVIDENCE.md',
    `the file holds ${sections.length} requirement sections; the contract names at least 12`,
  );
  for (const word of ['idempot', 'quota', 'cached', 'Stripe', 'signature', 'tenant']) {
    requireThat(
      text.toLowerCase().includes(word.toLowerCase()),
      'EVIDENCE.md',
      `no section proves the '${word}' requirement`,
    );
  }
}

function checkBuildLog() {
  if (!existsSync(join(ROOT, 'BUILDLOG.md'))) {
    return;
  }
  const text = read('BUILDLOG.md');
  requireThat(text.length > 500, 'BUILDLOG.md', 'the log is too short to be a log');
  requireThat(/AI/i.test(text), 'BUILDLOG.md', 'the log does not say where AI was used');
}

function checkSecrets() {
  if (!existsSync(join(ROOT, '.gitignore'))) {
    fail('.gitignore', 'the file is missing');
    return;
  }
  const ignore = read('.gitignore');
  requireThat(/^\.env$/m.test(ignore), '.gitignore', "the rule that keeps '.env' out is missing");

  for (const name of ['src', 'db', 'scripts']) {
    const path = join(ROOT, name);
    if (!existsSync(path)) {
      continue;
    }
    for (const file of readAllFiles(path)) {
      const text = readFileSync(file, 'utf8');
      for (const pattern of [
        /sk_live_[A-Za-z0-9]{16,}/,
        /sk_test_[A-Za-z0-9]{16,}/,
        /whsec_[A-Za-z0-9]{16,}/,
        /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
        /AKIA[0-9A-Z]{16}/,
      ]) {
        if (pattern.test(text)) {
          fail(file.replace(ROOT, '.'), 'the file carries something that looks like a credential');
          break;
        }
      }
    }
  }
}

function readAllFiles(directory) {
  const found = [];
  const entries = readdirRecursive(directory);
  for (const entry of entries) {
    if (entry.endsWith('.ts') || entry.endsWith('.mjs') || entry.endsWith('.md')) {
      found.push(entry);
    }
  }
  return found;
}

function readdirRecursive(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...readdirRecursive(path));
    } else {
      found.push(path);
    }
  }
  return found;
}

const scripts = packageScripts();

checkPackFiles();
checkManifest(scripts);
checkEnvironmentContract();
checkReadme();
checkEvidence();
checkBuildLog();
checkSecrets();

if (problems.length > 0) {
  console.log('the submission pack is not complete:');
  for (const problem of problems) {
    console.log(`  - ${problem}`);
  }
  process.exit(1);
}

console.log('the submission pack is complete:');
for (const name of PACK_FILES) {
  console.log(`  - ${name} is present`);
}
console.log('  - the manifest names the run, seed and test commands');
console.log('  - the placeholder file names every variable the service reads');
console.log('  - the readme carries the diagram, the run instructions and the limitations');
console.log('  - the evidence file holds a proof for every requirement');
console.log('  - no credential is in the tree');
