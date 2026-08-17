import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POSTGRES_SYSTEM_USER } from './settings';
import type { StartupSettings } from './settings';

   
                                      
  
                                                                                 
                                                                                          
                                                                                       
            
  
                                                                                      
                                                                                        
                                                                            
   

export interface CommandResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

export function runCommand(
  command: string,
  args: string[],
  options: {
    readonly env?: NodeJS.ProcessEnv;
    readonly onStart?: (child: ChildProcess) => void;
  } = {},
): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: options.env ?? process.env,
                                                                                          
                                                                     
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    options.onStart?.(child);

    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

export class Database {
  private readonly running = new Set<ChildProcess>();

  constructor(private readonly settings: StartupSettings) {}

  clusterVersion(): string | null {
    const marker = join(this.settings.dataDirectory, 'PG_VERSION');
    if (!existsSync(marker)) {
      return null;
    }
    return readFileSync(marker, 'utf8').trim();
  }

  async serverMajorVersion(): Promise<string> {
    const result = await this.run(join(this.settings.binaryDirectory, 'postgres'), ['--version']);
    const match = /PostgreSQL\)\s+(\d+)/.exec(result.stdout);
    if (result.code !== 0 || match === null || match[1] === undefined) {
      throw new Error('The PostgreSQL programs could not be run.');
    }
    return match[1];
  }

  async initialiseCluster(): Promise<void> {
    const passwordFile = join(tmpdir(), `meterline-initdb-${process.pid}.pw`);
    writeFileSync(passwordFile, `${this.settings.databasePassword}\n`, {
      mode: 0o600,
      flag: 'wx',
    });

    try {
                                                                                       
      const ownership = await this.run('chown', [
        `${POSTGRES_SYSTEM_USER}:${POSTGRES_SYSTEM_USER}`,
        passwordFile,
      ]);
      if (ownership.code !== 0) {
        throw new Error('The password file could not be handed to the database user.');
      }

      const result = await this.runAsDatabaseUser(join(this.settings.binaryDirectory, 'initdb'), [
        '-D',
        this.settings.dataDirectory,
        '-U',
        this.settings.databaseUser,
        '--encoding=UTF8',
        '--locale=C.UTF-8',
        '--auth=scram-sha-256',
        `--pwfile=${passwordFile}`,
      ]);
      if (result.code !== 0) {
        throw new Error(`The cluster could not be created: ${result.stderr.trim()}`);
      }
    } finally {
      unlinkSync(passwordFile);
    }
  }

                                                                     
  async startServer(): Promise<void> {
    const result = await this.runAsDatabaseUser(join(this.settings.binaryDirectory, 'pg_ctl'), [
      '-D',
      this.settings.dataDirectory,
      '-l',
      join(this.settings.dataDirectory, 'server.log'),
      '-o',
      '-c listen_addresses=127.0.0.1',
      '-w',
      '-t',
      '10',
      'start',
    ]);
    if (result.code !== 0) {
      throw new Error(`The database server did not start: ${result.stderr.trim()}`);
    }
  }

                                                                                       
  async createDatabaseIfMissing(): Promise<void> {
    const name = this.settings.databaseName;
    const existing = await this.query(
      `SELECT 1 FROM pg_database WHERE datname = '${name}'`,
      'postgres',
    );
    if (existing.trim() === '1') {
      return;
    }

    const result = await this.run(join(this.settings.binaryDirectory, 'createdb'), [
      '-h',
      '127.0.0.1',
      '-U',
      this.settings.databaseUser,
      name,
    ]);
    if (result.code !== 0) {
      throw new Error(`The database could not be created: ${result.stderr.trim()}`);
    }
  }

  async query(sql: string, database?: string): Promise<string> {
    const result = await this.run(join(this.settings.binaryDirectory, 'psql'), [
      '-h',
      '127.0.0.1',
      '-U',
      this.settings.databaseUser,
      '-d',
      database ?? this.settings.databaseName,
      '-tAc',
      sql,
    ]);
    if (result.code !== 0) {
      throw new Error(result.stderr.trim() || 'The query failed.');
    }
    return result.stdout;
  }

                                                                   
  async isOwner(): Promise<boolean> {
    const answer = await this.query(
      'SELECT pg_catalog.pg_get_userbyid(d.datdba) = current_user FROM pg_catalog.pg_database d WHERE d.datname = current_database()',
    );
    return answer.trim() === 't';
  }

                                                                                     
  async recordedAssets(): Promise<string[]> {
    const present = await this.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL");
    if (present.trim() !== 't') {
      return [];
    }
    const rows = await this.query('SELECT version FROM schema_migrations ORDER BY ordinal');
    return rows
      .split('\n')
      .map((row) => row.trim())
      .filter((row) => row !== '');
  }

     
                                             
    
                                                                                         
                                               
     
  async applyAsset(
    version: string,
    path: string,
    checksum: string,
    ordinal: number,
  ): Promise<void> {
    const record = `INSERT INTO schema_migrations (version, ordinal, checksum, outcome) VALUES ('${escape(version)}', ${ordinal}, '${checksum}', 'applied')`;
    const result = await this.run(join(this.settings.binaryDirectory, 'psql'), [
      '-h',
      '127.0.0.1',
      '-U',
      this.settings.databaseUser,
      '-d',
      this.settings.databaseName,
      '-v',
      'ON_ERROR_STOP=1',
      '-1',
      '-f',
      path,
      '-c',
      record,
    ]);
    if (result.code !== 0) {
      throw new Error(result.stderr.trim() || 'The asset could not be applied.');
    }
  }

  async stopServer(): Promise<void> {
    const result = await this.runAsDatabaseUser(join(this.settings.binaryDirectory, 'pg_ctl'), [
      '-D',
      this.settings.dataDirectory,
      '-m',
      'fast',
      'stop',
    ]);
    if (result.code !== 0) {
      throw new Error(`The database server did not stop: ${result.stderr.trim()}`);
    }
  }

  close(): void {
    for (const child of this.running) {
      child.kill('SIGKILL');
    }
    this.running.clear();
  }

  private async run(program: string, args: string[]): Promise<CommandResult> {
    return runCommand(program, args, {
      env: this.clientEnvironment(),
      onStart: (child) => this.track(child),
    });
  }

  private async runAsDatabaseUser(program: string, args: string[]): Promise<CommandResult> {
    return runCommand(
      'setpriv',
      [
        `--reuid=${POSTGRES_SYSTEM_USER}`,
        `--regid=${POSTGRES_SYSTEM_USER}`,
        '--init-groups',
        '--',
        program,
        ...args,
      ],
      { env: this.clientEnvironment(), onStart: (child) => this.track(child) },
    );
  }

                                                                       
  private track(child: ChildProcess): void {
    this.running.add(child);
    child.on('close', () => {
      this.running.delete(child);
    });
  }

  private clientEnvironment(): NodeJS.ProcessEnv {
    return { ...process.env, PGPASSWORD: this.settings.databasePassword };
  }
}

                                                                                    
function escape(value: string): string {
  return value.replace(/'/g, "''");
}
