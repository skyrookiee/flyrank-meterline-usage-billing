import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MeteringCommand } from '../../src/metering/metering-command';

   
                                 
  
                                                                                           
                                                                                            
                                                                                             
                                                                 
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the metering command's shapes", () => {
  it('UT-OPS-20 offers the shapes through the command it always did', () => {
    console.log('the command', typeof MeteringCommand);

    expect(typeof MeteringCommand).toBe('function');
  });

  it('UT-OPS-20 keeps the shapes in a module of their own', () => {
    const command = readFileSync(
      join(applicationDirectory, 'src', 'metering', 'metering-command.ts'),
      'utf8',
    );
    const shapes = readFileSync(
      join(applicationDirectory, 'src', 'metering', 'metering-command-types.ts'),
      'utf8',
    );

    console.log('the shapes module', shapes.slice(0, 300));

    expect(shapes).toContain('export interface MeteringRequest');
    expect(shapes).toContain('export interface MeteringAnswer');
    expect(command).toContain("export * from './metering-command-types';");
  });

  it("UT-OPS-20 keeps the command under the project's own line limit", () => {
    const command = readFileSync(
      join(applicationDirectory, 'src', 'metering', 'metering-command.ts'),
      'utf8',
    );
    const lines = command.split('\n').length;

    console.log('the command', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
