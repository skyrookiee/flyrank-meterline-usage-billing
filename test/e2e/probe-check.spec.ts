import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GATES } from '../../src/release/release-gate';

   
                                             
  
                                                                                             
                                                                                           
                                                                                             
   

const applicationDirectory = join(__dirname, '..', '..');
const repositoryRoot = join(applicationDirectory, '..');
const manifest = join(repositoryRoot, 'capstone.yaml');
const suite = join(applicationDirectory, 'test', 'e2e');
const check = join(applicationDirectory, 'scripts', 'check-manifest-addresses.mjs');

function run(
  againstManifest: string,
  againstSuite: string,
): { status: number | null; output: string } {
  const result = spawnSync(process.execPath, [check, againstManifest, againstSuite], {
    cwd: applicationDirectory,
    encoding: 'utf8',
  });

  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

                                                               
function manifestWithout(probeId: string): string {
  const directory = mkdtempSync(join(tmpdir(), 'meterline-probe-check-'));
  const copy = join(directory, 'capstone.yaml');
  const lines = readFileSync(manifest, 'utf8').split(/\r?\n/);
  const kept = lines.filter((line) => !new RegExp(`^\\s*-\\s+id:\\s*${probeId}\\s*$`).test(line));
  writeFileSync(copy, kept.join('\n'), 'utf8');
  return copy;
}

describe('the behavioural-probe check', () => {
  const temporary: string[] = [];

  afterAll(() => {
    for (const directory of temporary) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('E2E-PRB-08 passes against the manifest and the suite as they stand', () => {
    const result = run(manifest, suite);

    console.log('the check against the repository', result.output.trim());

    expect(result.status).toBe(0);
    expect(result.output).toContain('probes are carried by the suite');
  });

  it('E2E-PRB-08 refuses a suite that carries a probe the manifest does not name', () => {
    const copy = manifestWithout('P5');
    temporary.push(join(copy, '..'));

    const result = run(copy, suite);

    console.log('the refusal', result.output.trim());

    expect(result.status).toBe(1);
    expect(result.output).toContain('P5');
    expect(result.output).toContain('the manifest does not name it');
  });

  it('E2E-PRB-08 refuses a suite that carries no probe at all', () => {
    const directory = mkdtempSync(join(tmpdir(), 'meterline-probe-check-'));
    temporary.push(directory);

    const result = run(manifest, directory);

    console.log('the refusal', result.output.trim());

    expect(result.status).toBe(1);
    expect(result.output).toContain('No probe was exercised');
  });

  it('E2E-PRB-08 runs the probe suite in the release gate', () => {
    const gate = GATES.find((entry) => entry.name === 'The behavioural probes');

    console.log('the gate', gate?.command);

    expect(gate).toBeDefined();
    expect(gate?.command).toContain('acceptance-probes');
                                                               
    expect(gate?.command).toContain('--passWithNoTests=false');
  });
});
