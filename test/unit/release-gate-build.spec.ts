import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                              
  
                                                                                           
                                                                                           
                                                                                           
                                                                                             
                                                                              
   

const applicationDirectory = resolve(__dirname, '..', '..');

interface Manifest {
  readonly scripts?: Record<string, string>;
}

const manifest = JSON.parse(
  readFileSync(join(applicationDirectory, 'package.json'), 'utf8'),
) as Manifest;

describe('the release gate command', () => {
  it('UT-OPS-17 compiles the sources before it runs the gate', () => {
    const command = manifest.scripts?.['release:gate'] ?? '';

    console.log('the release command', command);

    expect(command).toContain('npm run build');
    expect(command.indexOf('npm run build')).toBeLessThan(command.indexOf('release-gate.js'));
  });

  it('UT-OPS-17 compiles the sources before it runs the gate, and says so in order', () => {
    const command = manifest.scripts?.['release:gate'] ?? '';

    console.log('the release command', command);

    expect(command.split('&&')[0]?.trim()).toBe('npm run build');
  });
});
