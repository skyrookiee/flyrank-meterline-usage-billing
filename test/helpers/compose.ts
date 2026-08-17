import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

   
                                               
  
                                                                                     
                                                                                        
   

export const WORKSPACE = join(__dirname, '..', '..');
export const COMPOSE_FILE = join(WORKSPACE, 'docker-compose.yml');

export interface Result {
  readonly status: number | null;
  readonly output: string;
}

export function compose(args: string[], envFile: string, project: string): Result {
  const result = spawnSync(
    'docker',
    [
      'compose',
      '--project-directory',
      WORKSPACE,
      '--env-file',
      envFile,
      '-f',
      COMPOSE_FILE,
      '-p',
      project,
      ...args,
    ],
    {
      cwd: WORKSPACE,
      encoding: 'utf8',
      env: { ...process.env, METERLINE_ENV_FILE: envFile },
    },
  );
  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

export function writeEnvironment(
  directory: string,
  name: string,
  values: Record<string, string>,
): string {
  const path = join(directory, name);
  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}`);
  writeFileSync(path, `${lines.join('\n')}\n`, 'utf8');
  return path;
}

export function readEnvironment(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) {
      continue;
    }
    const at = line.indexOf('=');
    values[line.slice(0, at)] = line.slice(at + 1);
  }
  return values;
}

export function run(command: string, args: string[]): Result {
  const result = spawnSync(command, args, { cwd: WORKSPACE, encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

export function containerEnvironment(container: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of run('docker', ['exec', container, 'printenv']).output.split('\n')) {
    if (line.trim() === '') {
      continue;
    }
    const at = line.indexOf('=');
    if (at > 0) {
      values[line.slice(0, at)] = line.slice(at + 1);
    }
  }
  return values;
}

export function inspect(container: string, template: string): string {
  return execFileSync('docker', ['inspect', '--format', template, container], {
    encoding: 'utf8',
  }).trim();
}
