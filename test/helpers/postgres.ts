import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { permitDestination } from './network-guard';

   
                                                    
  
                                                                                         
                                                                                        
                                                                                          
                                                                                     
                                                                                         
                 
   

const WORKSPACE = join(__dirname, '..', '..');
const IMAGE = 'meterline-test-postgres';

                                                                                               
const TEST_DATABASE_PREFIX = 'meterline-test-postgres-';

const ROLE = 'meterline';
const PASSWORD = 'meterline-test-database-password-0001';
const DATABASE = 'meterline';

                                                                                            
let started = 0;

   
                                                                               
  
                                                                                    
                                                                                         
                                                                                           
                                                                                       
                                                    
   
const START = [
  'set -e',
  'PGBIN=/usr/lib/postgresql/16/bin',
  'PGDATA=/var/lib/postgresql/data',
  `printf '%s\\n' '${PASSWORD}' > /tmp/pw`,
  'chown postgres:postgres /tmp/pw',
  'chmod 600 /tmp/pw',
  `setpriv --reuid=postgres --regid=postgres --init-groups -- $PGBIN/initdb -D "$PGDATA" -U ${ROLE} --encoding=UTF8 --locale=C.UTF-8 --auth=md5 --pwfile=/tmp/pw`,
  `printf 'host all all 0.0.0.0/0 md5\\n' >> "$PGDATA/pg_hba.conf"`,
  `setpriv --reuid=postgres --regid=postgres --init-groups -- $PGBIN/pg_ctl -D "$PGDATA" -l "$PGDATA/server.log" -o "-c listen_addresses=0.0.0.0" -w -t 30 start`,
  `PGPASSWORD='${PASSWORD}' $PGBIN/createdb -h 127.0.0.1 -U ${ROLE} ${DATABASE}`,
  'exec sleep infinity',
].join(' && ');

export interface TestDatabase {
  readonly url: string;
  readonly role: string;
  stop(): void;
}

function docker(...args: string[]): { status: number | null; output: string } {
  const result = spawnSync('docker', args, { cwd: WORKSPACE, encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

   
                                                               
  
                                                                                                
                                                                                            
                                                                                          
                                                                                               
                                                
   
export function leftoverTestDatabases(
  names: readonly string[],
  isAlive: (pid: number) => boolean,
): string[] {
  return names.filter((name) => {
    if (!name.startsWith(TEST_DATABASE_PREFIX)) {
      return false;
    }
    const pid = Number(name.slice(TEST_DATABASE_PREFIX.length).split('-')[0]);
    if (!Number.isInteger(pid) || pid <= 0) {
      return false;
    }
    return !isAlive(pid);
  });
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

                                                                   
function sweepLeftoverDatabases(): void {
  const listed = docker(
    'ps',
    '-a',
    '--filter',
    `name=${TEST_DATABASE_PREFIX}`,
    '--format',
    '{{.Names}}',
  );
  const names = listed.output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

  for (const name of leftoverTestDatabases(names, isProcessAlive)) {
    docker('rm', '-f', name);
  }
}

   
                                                        
  
                                                                                             
                                                                                          
                                                                                            
                                               
   
export function startTestDatabase(): TestDatabase {
  const container = `meterline-test-postgres-${process.pid}-${databaseNumber()}`;

  sweepLeftoverDatabases();

  const built = docker('build', '-t', IMAGE, '.');
  if (built.status !== 0) {
    throw new Error(`The image could not be built: ${built.output}`);
  }

  docker('rm', '-f', container);
  const started = docker(
    'run',
    '-d',
    '--name',
    container,
    '-p',
    '127.0.0.1::5432',
    '--entrypoint',
    '/bin/sh',
    IMAGE,
    '-c',
    START,
  );
  if (started.status !== 0) {
    throw new Error(`The database could not be started: ${started.output}`);
  }

  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
                                                                                       
                                                                                         
                                        
    const ready = docker(
      'exec',
      '-e',
      `PGPASSWORD=${PASSWORD}`,
      container,
      '/usr/lib/postgresql/16/bin/psql',
      '-h',
      '127.0.0.1',
      '-U',
      ROLE,
      '-d',
      DATABASE,
      '-tAc',
      'SELECT 1',
    );
    if (ready.status === 0) {
      const port = publishedPort(container);
      permitDestination('127.0.0.1', port);

      return {
        url: `postgresql://${ROLE}:${PASSWORD}@127.0.0.1:${port}/${DATABASE}`,
        role: ROLE,
        stop: () => {
          docker('rm', '-f', container);
        },
      };
    }
    sleep(250);
  }

  const log = docker('logs', container).output;
  docker('rm', '-f', container);
  throw new Error(`The database did not become ready.\n${log}`);
}

                                                               
function publishedPort(container: string): number {
  const result = docker('port', container, '5432/tcp');
  const match = result.output.match(/:(\d+)/);
  if (match === null) {
    throw new Error(`The published port could not be read: ${result.output}`);
  }
  return Number(match[1]);
}

                                                                                           
function databaseNumber(): number {
  started += 1;
  return started;
}

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
