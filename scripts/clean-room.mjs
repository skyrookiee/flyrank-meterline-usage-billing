#!/usr/bin/env node
   
                  
  
                                                                                        
                                                                                          
                                                                                      
                                                     
  
                                
                                                  
  
                                                                                 
   

import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const PROJECT = 'meterline-clean-room';
const ENV_FILE = '.env.clean-room';
const SKIP_TEST = process.argv.includes('--skip-test-stage');

function run(command, args, options = {}) {
  const printable = [command, ...args].join(' ');
  console.log(`\n$ ${printable}`);
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: options.capture === true ? 'pipe' : 'inherit',
    env: { ...process.env, ...(options.env ?? {}) },
    timeout: options.timeout ?? 30 * 60 * 1000,
  });
  if (result.error !== undefined) {
    throw new Error(`${printable}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail =
      options.capture === true ? `\n${result.stdout ?? ''}\n${result.stderr ?? ''}` : '';
    throw new Error(`${printable} exited ${result.status}${detail}`);
  }
  return result.stdout ?? '';
}

function compose(args, env = {}) {
  return run('docker', ['compose', '--project-name', PROJECT, '--env-file', ENV_FILE, ...args], {
    env: { METERLINE_ENV_FILE: ENV_FILE, ...env },
  });
}

async function waitForHealthy(timeoutMs = 180_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const status = run(
      'docker',
      [
        'inspect',
        `${PROJECT}-app-1`,
        '--format',
        '{{if .State.Health}}{{.State.Health.Status}}{{end}}',
      ],
      { capture: true },
    ).trim();
    if (status === 'healthy') {
      console.log('the container is healthy');
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('the container did not become healthy in time');
}

function prepareEnvironment() {
  const source = join(ROOT, '.env.example');
  if (!existsSync(source)) {
    throw new Error('.env.example is missing');
  }

  const secret = () => randomBytes(32).toString('hex');
  const values = {
    JWT_SECRET: secret(),
    POSTGRES_PASSWORD: secret(),
    STRIPE_WEBHOOK_SECRET: secret(),
  };

  let text = readFileSync(source, 'utf8');
  for (const [name, value] of Object.entries(values)) {
    text = text.replace(new RegExp(`^${name}=$`, 'm'), `${name}=${value}`);
  }
  if (/^JWT_SECRET=$/m.test(text) || /^POSTGRES_PASSWORD=$/m.test(text)) {
    throw new Error('the generated environment still carries an empty mandatory secret');
  }

  writeFileSync(join(ROOT, ENV_FILE), text, 'utf8');
  console.log(`wrote ${ENV_FILE}`);
}

async function main() {
  if (!existsSync(join(ROOT, 'package.json'))) {
    throw new Error('run this script from the repository root');
  }

  prepareEnvironment();

  try {
    compose(['down', '--volumes', '--remove-orphans']);
    compose(['build']);
    compose(['up', '-d']);
    await waitForHealthy();

    compose(['exec', '-T', 'app', 'node', 'dist/scripts/seed.js']);
    run(process.execPath, ['--env-file', ENV_FILE, 'scripts/probe.mjs']);

    if (!SKIP_TEST) {
      run('docker', ['build', '--target', 'test', '-t', `${PROJECT}-suite`, '.']);
    }

    console.log('\nthe clean room passed');
  } finally {
    compose(['down', '--volumes', '--remove-orphans']);
    rmSync(join(ROOT, ENV_FILE), { force: true });
  }
}

main().catch((error) => {
  console.error(
    `\nthe clean room failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
