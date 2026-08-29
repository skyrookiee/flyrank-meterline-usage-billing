import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PLACEHOLDER_SECRET_CATEGORIES, scanForSecrets } from '../../src/release/release-gate';

   
                                          
  
                                                                                                
                                                                                           
                                                                                               
   

const applicationDirectory = join(__dirname, '..', '..');
const repositoryRoot = join(applicationDirectory, '..');
const check = join(applicationDirectory, 'scripts', 'check-manifest-addresses.mjs');

function run(): { status: number | null; output: string } {
  const result = spawnSync(process.execPath, [check], {
    cwd: applicationDirectory,
    encoding: 'utf8',
  });

  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

describe('the evaluation pack', () => {
  const temporary: string[] = [];

  afterAll(() => {
    for (const directory of temporary) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('E2E-PRB-09 is complete as it stands', () => {
    const result = run();

    console.log('the check against the pack', result.output.trim());

    expect(result.status).toBe(0);
    expect(result.output).toContain('pack files are present');
    expect(result.output).toContain('the placeholder names all');
  });

  it('E2E-PRB-09 refuses a placeholder that does not name a variable the service reads', () => {
    const directory = mkdtempSync(join(tmpdir(), 'meterline-pack-'));
    temporary.push(directory);

    const copy = join(directory, '.env.example');
    const text = readFileSync(join(applicationDirectory, '.env.example'), 'utf8');
    writeFileSync(copy, text.replace(/^JWT_SECRET=.*$/m, ''), 'utf8');

    const result = spawnSync(process.execPath, [check, '', '', copy], {
      cwd: applicationDirectory,
      encoding: 'utf8',
    });

    console.log('the refusal', `${result.stdout ?? ''}${result.stderr ?? ''}`.trim());

    expect(result.status).not.toBe(0);
    expect(`${result.stdout ?? ''}${result.stderr ?? ''}`).toContain('JWT_SECRET');
  });

  it('E2E-PRB-09 finds a credential pasted into a placeholder', () => {
    const findings = scanForSecrets(
      [
        {
          path: '.env.example',
          text: 'OPENAI_API_KEY=sk-' + 'abcdefghijklmnopqrstuvwxyz012345\n',
        },
      ],
      PLACEHOLDER_SECRET_CATEGORIES,
    );

    console.log('the findings', findings);

    const key = findings.find((finding) => finding.name.includes('OpenAI'));
    expect(key?.findings).toBe(1);
  });

  it('E2E-PRB-09 finds nothing in the placeholders as they stand', () => {
    const placeholders = [
      readFileSync(join(applicationDirectory, '.env.example'), 'utf8'),
      readFileSync(join(repositoryRoot, '.env.example'), 'utf8'),
    ];

    const findings = scanForSecrets(
      placeholders.map((text, index) => ({ path: `.env.example.${index}`, text })),
      PLACEHOLDER_SECRET_CATEGORIES,
    );

    console.log('the findings', findings);

    for (const finding of findings) {
      expect(finding.findings).toBe(0);
    }
  });
});
