import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { networkViolations } from '../helpers/network-guard';

   
                                                             
  
                                                                                                
                                                                                                
                                                                                             
                                   
   

const projectRoot = join(__dirname, '..', '..');

                                                                                  
const SCRATCH = join(projectRoot, 'test', 'unit', 'guard-scratch.spec.ts');

const FORBIDDEN = 'http://provider.example.invalid/v1/responses';

describe('the network guard', () => {
  it('E2E-OPS-10 refuses an outbound attempt and fails the test that made it', () => {
    const scratch = [
      "describe('the scratch test', () => {",
      "  it('lets the refusal out', async () => {",
      `    await fetch('${FORBIDDEN}');`,
      '  });',
      '',
      "  it('catches the refusal and carries on', async () => {",
      `    await fetch('${FORBIDDEN}').catch(() => undefined);`,
      '  });',
      '});',
      '',
    ].join('\n');

    writeFileSync(SCRATCH, scratch, 'utf8');

    try {
      const run = spawnSync(
        process.execPath,
        [
          join(projectRoot, 'node_modules', 'jest', 'bin', 'jest.js'),
          '--selectProjects',
          'unit',
          '--runInBand',
          '--testPathPatterns',
          SCRATCH,
        ],
        { cwd: projectRoot, encoding: 'utf8' },
      );

      const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;

      console.log('the run of the scratch test', output);

      expect(run.status).not.toBe(0);
      expect(output).toContain('provider.example.invalid:80');
      expect(output).toContain('fetch');

                                                                                            
      expect(output).toContain('The network guard refused');
      expect(countOccurrences(output, 'The network guard refused')).toBeGreaterThanOrEqual(2);
    } finally {
      rmSync(SCRATCH, { force: true });
    }

    expect(existsSync(SCRATCH)).toBe(false);
  });

  it('E2E-OPS-10 leaves the routine suite with no violation of its own', () => {
    console.log('the violations this file recorded', networkViolations());

    expect(networkViolations()).toEqual([]);
  });
});

function countOccurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}
