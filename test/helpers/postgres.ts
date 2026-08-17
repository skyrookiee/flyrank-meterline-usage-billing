import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

   
                                                    
  
                                                                                         
                                                                                        
                                                                                          
                                                                                     
                                                                                         
                 
   

const WORKSPACE = join(__dirname, '..', '..');
const IMAGE = 'meterline-test-postgres';

const ROLE = 'meterline';
const PASSWORD = 'meterline-test-database-password-0001';
const DATABASE = 'meterline';

   
                                                                               
  
                                                                                    
                                                                                         
                                                                                           
                                                                                       
                                                    
   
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

export function startTestDatabase(port: number): TestDatabase {
                                                                                         
  const container = `meterline-test-postgres-${port}`;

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
    `127.0.0.1:${port}:5432`,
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
      '/usr/lib/postgresql/16/bin/pg_isready',
      '-h',
      '127.0.0.1',
      '-U',
      ROLE,
      '-d',
      DATABASE,
    );
    if (ready.status === 0) {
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

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
