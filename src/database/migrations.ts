import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

   
                                                 
  
                                                                                           
                                                                                           
                                                                                          
                              
   

export interface Migration {
                                                                       
  readonly version: string;
                                                                
  readonly ordinal: number;
  readonly path: string;
                                       
  readonly content: string;
                                                     
  readonly checksum: string;
}

                                                            
export class MigrationSetRefused extends Error {
  constructor(
    readonly version: string,
    readonly rule: string,
  ) {
    super(`${version}: ${rule}`);
    this.name = 'MigrationSetRefused';
  }
}

                                                 
export function checksumOf(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

                                                                           
export function readMigrations(directory: string): Migration[] {
  const migrations = readdirSync(directory)
    .filter((name) => name.endsWith('.sql'))
    .map((name) => readMigration(directory, name));

  return orderMigrations(migrations);
}

function readMigration(directory: string, name: string): Migration {
  const version = name.slice(0, -'.sql'.length);
  const prefix = /^(\d+)/.exec(version);
  if (prefix === null || prefix[1] === undefined) {
    throw new MigrationSetRefused(version, 'a migration must begin with a number.');
  }

  const bytes = readFileSync(join(directory, name));
  return {
    version,
    ordinal: Number(prefix[1]),
    path: join(directory, name),
    content: bytes.toString('utf8'),
    checksum: checksumOf(bytes),
  };
}

                                                                   
function orderMigrations(migrations: readonly Migration[]): Migration[] {
  const sorted = [...migrations].sort((left, right) => left.ordinal - right.ordinal);

  for (const [index, migration] of sorted.entries()) {
    const previous = sorted[index - 1];
    if (previous !== undefined && previous.ordinal === migration.ordinal) {
      throw new MigrationSetRefused(
        migration.version,
        'another migration carries the same number.',
      );
    }
  }

  for (const [index, migration] of sorted.entries()) {
    if (migration.ordinal !== index + 1) {
      throw new MigrationSetRefused(
        migration.version,
        'the set leaves a gap before this migration.',
      );
    }
  }

  return sorted;
}
