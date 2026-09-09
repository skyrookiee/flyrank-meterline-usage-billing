import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

   
                       
  
                                                                                       
                                                                                         
  
                                                                 
   

const ROOT = resolve(__dirname, '..', '..');
const CHECK = join(ROOT, 'scripts', 'verify-pack.mjs');

describe('the submission pack', () => {
  it('E2E-PACK-01 is complete as it stands', () => {
    const result = spawnSync(process.execPath, [CHECK], { cwd: ROOT, encoding: 'utf8' });

    console.log(
      'the check against the pack',
      `${result.stdout ?? ''}${result.stderr ?? ''}`.trim(),
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('the submission pack is complete');
  });
});
