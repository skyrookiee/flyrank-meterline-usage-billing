import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { RULES } from '../../src/config/contract';
import { inspectVariableUsage } from '../helpers/configuration-usage';

   
                                                                         
  
                                                                                  
                                                                                              
                                                                         
   

const projectRoot = join(__dirname, '..', '..');
const sourceRoot = join(projectRoot, 'src');

                                                            
const PLUMBING = ['config', 'deployment/container-environment.ts'];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .map((entry) => join(entry.parentPath ?? directory, entry.name));
}

function isPlumbing(path: string): boolean {
  const relativePath = relative(sourceRoot, path).replace(/\\/g, '/');
  return PLUMBING.some((entry) => relativePath === entry || relativePath.startsWith(`${entry}/`));
}

                                                                                         
function applicationSource(): string {
  return sourceFiles(sourceRoot)
    .filter((path) => !isPlumbing(path))
    .map((path) => readFileSync(path, 'utf8'))
    .filter((source) => !source.split('\n').every((line) => line.trimStart().startsWith('import ')))
    .join('\n');
}

describe('UT-OPS-13 · the configuration contract declares no variable the application ignores', () => {
  it('reads every variable the contract declares', () => {
    const resolverSource = readFileSync(join(sourceRoot, 'config', 'validate.ts'), 'utf8');
    const usage = inspectVariableUsage(RULES, resolverSource, applicationSource());

    const dead = usage.filter((entry) => !entry.read).map((entry) => entry.variable);

    expect(dead).toEqual([]);
  });

  it('resolves every variable the contract declares into a configuration field', () => {
    const resolverSource = readFileSync(join(sourceRoot, 'config', 'validate.ts'), 'utf8');
    const usage = inspectVariableUsage(RULES, resolverSource, applicationSource());

    const unresolved = usage
      .filter((entry) => entry.field === undefined)
      .map((entry) => entry.variable);

    expect(unresolved).toEqual([]);
  });

  it('fails with the name of a variable that is declared and never read', () => {
    const resolverSource = ["    port: numberValue(resolved, 'PORT'),"].join('\n');
    const applicationSource = ['const port = configuration.port;'].join('\n');

    const usage = inspectVariableUsage(
      [{ name: 'PORT' }, { name: 'WEBHOOK_TARGET_URL' }],
      resolverSource,
      applicationSource,
    );

    expect(usage[0]?.read).toBe(true);
    expect(usage[1]?.read).toBe(false);
    expect(usage[1]?.variable).toBe('WEBHOOK_TARGET_URL');
  });

  it('fails with the name of a variable that is declared and never resolved', () => {
    const usage = inspectVariableUsage(
      [{ name: 'WEBHOOK_TARGET_URL' }],
      ["    port: numberValue(resolved, 'PORT'),"].join('\n'),
      'const port = configuration.port;',
    );

    expect(usage[0]?.field).toBeUndefined();
    expect(usage[0]?.read).toBe(false);
  });
});
