import { spawn } from 'node:child_process';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reserveFreePort } from '../helpers/app-process';

   
                                                                            
  
                                                                                            
                                                                                          
                                                        
   

const WORKSPACE = join(__dirname, '..', '..');
const IMAGE = 'meterline-it-cnt-02';
const BROKEN_IMAGE = 'meterline-it-cnt-09';
const CONTAINER = 'meterline-it-cnt-02';
const VOLUME = 'meterline-it-cnt-02-data';
const FAILING_CONTAINER = 'meterline-it-cnt-03';
const FAILING_VOLUME = 'meterline-it-cnt-03-data';
const INCOMPATIBLE_CONTAINER = 'meterline-it-cnt-03-version';
const INCOMPATIBLE_VOLUME = 'meterline-it-cnt-03-version-data';
const BROKEN_CONTAINER = 'meterline-it-cnt-09';
const BROKEN_VOLUME = 'meterline-it-cnt-09-data';

const SIGNING_SECRET = 'meterline-integration-signing-secret-value-0001';
const DATABASE_PASSWORD = 'meterline-integration-database-password-0001';
const DATABASE_NAME = 'meterline';
const STATEMENT_TIMEOUT = '15000';
const DATABASE_URL = `postgresql://meterline:${DATABASE_PASSWORD}@127.0.0.1:5432/meterline`;
const PGBIN = '/usr/lib/postgresql/16/bin';

                                                                                              
const DRAIN_DEADLINE_MS = 10_000;

interface Result {
  readonly status: number | null;
  readonly output: string;
}

function docker(...args: string[]): Result {
  const result = spawnSync('docker', args, { cwd: WORKSPACE, encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

function dockerOrThrow(...args: string[]): string {
  const result = docker(...args);
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(' ')} failed: ${result.output}`);
  }
  return result.output;
}

function dockerAsync(...args: string[]): Promise<Result> {
  return new Promise((resolve) => {
    const child = spawn('docker', args, { cwd: WORKSPACE });
    let output = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      output += chunk;
    });
    child.on('close', (code) => {
      resolve({ status: code, output });
    });
  });
}

async function waitFor(condition: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('The condition was not met inside the timeout.');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

                                                                           
function get(url: string, agent?: http.Agent): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    http
      .get(url, { agent: agent ?? false }, (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
      })
      .on('error', reject);
  });
}

async function probeDatabase(container: string): Promise<boolean> {
  const result = await dockerAsync(
    'exec',
    '-e',
    `PGPASSWORD=${DATABASE_PASSWORD}`,
    container,
    `${PGBIN}/psql`,
    '-h',
    '127.0.0.1',
    '-U',
    DATABASE_NAME,
    '-d',
    DATABASE_NAME,
    '-tAc',
    'SELECT 1',
  );
  return result.status === 0 && result.output.trim() === '1';
}
                                                
async function probeSchema(container: string): Promise<boolean> {
  const result = await dockerAsync(
    'exec',
    '-e',
    `PGPASSWORD=${DATABASE_PASSWORD}`,
    container,
    `${PGBIN}/psql`,
    '-h',
    '127.0.0.1',
    '-U',
    DATABASE_NAME,
    '-d',
    DATABASE_NAME,
    '-tAc',
    'SELECT count(*) FROM schema_migrations',
  );
  return result.status === 0 && Number(result.output.trim()) > 0;
}

async function probeApplication(port: number): Promise<boolean> {
  try {
    const response = await get(`http://127.0.0.1:${port}/health/ready`);
    return response.status === 200;
  } catch {
    return false;
  }
}

interface Observation {
  readonly fact: 'database' | 'schema' | 'application';
  readonly tick: number;
}

                                                                          
async function observeStartup(container: string, port: number): Promise<Observation[]> {
  const observed: Observation[] = [];
  const deadline = Date.now() + 240_000;
  let tick = 0;

  while (observed.length < 3 && Date.now() < deadline) {
    const [database, schema, application] = await Promise.all([
      probeDatabase(container),
      probeSchema(container),
      probeApplication(port),
    ]);
    tick += 1;

    if (database && !observed.some((item) => item.fact === 'database')) {
      observed.push({ fact: 'database', tick });
    }
    if (schema && !observed.some((item) => item.fact === 'schema')) {
      observed.push({ fact: 'schema', tick });
    }
    if (application && !observed.some((item) => item.fact === 'application')) {
      observed.push({ fact: 'application', tick });
    }

    if (observed.length < 3) {
      await sleep(25);
    }
  }

  return observed;
}

function imageAssets(container: string): string[] {
  return dockerOrThrow('exec', container, 'ls', '/app/db/migrations')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.endsWith('.sql'))
    .sort();
}

   
                                                                
  
                                                                                            
                                                                                          
   
function nextMigrationNumber(): number {
  const numbers = readdirSync(join(WORKSPACE, 'db', 'migrations'))
    .filter((name) => name.endsWith('.sql'))
    .map((name) => Number(/^(\d+)/.exec(name)?.[1] ?? 0));
  return Math.max(...numbers) + 1;
}

function digestOfShippedMigration(container: string, name: string): string {
  const result = spawnSync('docker', ['exec', container, 'cat', `/app/db/migrations/${name}`], {
    cwd: WORKSPACE,
  });
  if (result.status !== 0) {
    throw new Error(`The migration ${name} could not be read from the container.`);
  }
  return createHash('sha256').update(result.stdout).digest('hex');
}

                                                                            
function recordedAssets(container: string): string[] {
  return dockerOrThrow(
    'exec',
    '-e',
    `PGPASSWORD=${DATABASE_PASSWORD}`,
    container,
    `${PGBIN}/psql`,
    '-h',
    '127.0.0.1',
    '-U',
    DATABASE_NAME,
    '-d',
    DATABASE_NAME,
    '-tAc',
    'SELECT version FROM schema_migrations ORDER BY version',
  )
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

                                                                                    
function databaseStructure(container: string): string {
  return dockerOrThrow(
    'exec',
    '-e',
    `PGPASSWORD=${DATABASE_PASSWORD}`,
    container,
    `${PGBIN}/pg_dump`,
    '-h',
    '127.0.0.1',
    '-U',
    DATABASE_NAME,
    '-d',
    DATABASE_NAME,
    '--schema-only',
  )
    .split('\n')
    .filter((line) => !line.startsWith('\\restrict') && !line.startsWith('\\unrestrict'))
    .join('\n');
}

function phaseLines(container: string): { phase: string; outcome: string; reason?: string }[] {
  return docker('logs', container)
    .output.split('\n')
    .filter((line) => line.trim().startsWith('{'))
    .map((line) => JSON.parse(line) as { phase?: string; outcome?: string; reason?: string })
    .filter((entry) => entry.phase !== undefined)
    .map((entry) => ({
      phase: entry.phase ?? '',
      outcome: entry.outcome ?? '',
      ...(entry.reason === undefined ? {} : { reason: entry.reason }),
    }));
}

function serverLog(volume: string): string {
  return dockerOrThrow(
    'run',
    '--rm',
    '-v',
    `${volume}:/var/lib/postgresql/data`,
    '--entrypoint',
    '/bin/sh',
    IMAGE,
    '-c',
    'cat /var/lib/postgresql/data/server.log',
  );
}

describe('the ordered startup', () => {
  let publishedPort = 0;
  let observations: Observation[] = [];

  beforeAll(async () => {
    docker('rm', '-f', CONTAINER);
    docker('volume', 'rm', '-f', VOLUME);

    dockerOrThrow('build', '-t', IMAGE, '.');
    publishedPort = await reserveFreePort();

    dockerOrThrow(
      'run',
      '-d',
      '--name',
      CONTAINER,
      '-e',
      `JWT_SECRET=${SIGNING_SECRET}`,
      '-e',
      `STRIPE_PROTOCOL=http`,
      '-e',
      `STRIPE_HOST=localhost`,
      '-e',
      `STRIPE_PORT=9100`,
      '-e',
      `STRIPE_SECRET_KEY=meterline-test-payment-key-value-0001`,
      '-e',
      `STRIPE_WEBHOOK_SECRET=meterline-test-webhook-secret-value-0001`,
      '-e',
      `PUBLIC_BASE_URL=http://localhost:3200`,
      '-e',
      `STRIPE_PLAN_PRICE_ID_PRO=price_local_plan_pro`,
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      '-v',
      `${VOLUME}:/var/lib/postgresql/data`,
      '-p',
      `127.0.0.1:${publishedPort}:3200`,
      IMAGE,
    );

    observations = await observeStartup(CONTAINER, publishedPort);
    await waitFor(
      () =>
        docker('inspect', '--format', '{{.State.Health.Status}}', CONTAINER).output.trim() ===
        'healthy',
      240_000,
    );
  }, 1_800_000);

  afterAll(() => {
    docker('rm', '-f', CONTAINER);
    docker('volume', 'rm', '-f', VOLUME);
  });

  it('IT-CNT-02 observes the database, then the schema, then the application', () => {
    const database = observations.find((item) => item.fact === 'database');
    const schema = observations.find((item) => item.fact === 'schema');
    const application = observations.find((item) => item.fact === 'application');

    expect(database).toBeDefined();
    expect(schema).toBeDefined();
    expect(application).toBeDefined();
    expect(database?.tick).toBeLessThanOrEqual(schema?.tick ?? 0);
    expect(schema?.tick).toBeLessThanOrEqual(application?.tick ?? 0);
  });

  it('reaches a healthy state through every phase, in the documented order', () => {
    const phases = phaseLines(CONTAINER).map((line) => line.phase);

    expect(phases).toEqual(['cluster', 'database', 'readiness', 'schema', 'application']);
    expect(phaseLines(CONTAINER).every((line) => line.outcome !== 'failed')).toBe(true);
  });

  it('applies the assets the image ships, in order, and records each one', () => {
    const shipped = imageAssets(CONTAINER).map((name) => name.replace(/\.sql$/, ''));
    const recorded = recordedAssets(CONTAINER);

    expect(shipped).not.toEqual([]);
    expect(recorded).toEqual(shipped);
  });

  it('records every application with the digest of the shipped file', () => {
    const rows = dockerOrThrow(
      'exec',
      '-e',
      `PGPASSWORD=${DATABASE_PASSWORD}`,
      CONTAINER,
      `${PGBIN}/psql`,
      '-h',
      '127.0.0.1',
      '-U',
      DATABASE_NAME,
      '-d',
      DATABASE_NAME,
      '-tAc',
      'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version',
    )
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');

    expect(rows.length).toBeGreaterThan(0);

    for (const row of rows) {
      const [version, checksum, appliedAt] = row.split('|');
      expect(version).toBeDefined();
      expect(checksum).toBe(digestOfShippedMigration(CONTAINER, `${version}.sql`));
      expect(appliedAt).toBeDefined();
      expect(Number.isNaN(Date.parse(appliedAt ?? ''))).toBe(false);
    }
  });

  it('applies nothing on a second start, and leaves the structure unchanged', async () => {
    const recordedBefore = recordedAssets(CONTAINER);
    const structureBefore = databaseStructure(CONTAINER);

    dockerOrThrow('stop', CONTAINER);
    dockerOrThrow('rm', CONTAINER);
    dockerOrThrow(
      'run',
      '-d',
      '--name',
      CONTAINER,
      '-e',
      `JWT_SECRET=${SIGNING_SECRET}`,
      '-e',
      `STRIPE_PROTOCOL=http`,
      '-e',
      `STRIPE_HOST=localhost`,
      '-e',
      `STRIPE_PORT=9100`,
      '-e',
      `STRIPE_SECRET_KEY=meterline-test-payment-key-value-0001`,
      '-e',
      `STRIPE_WEBHOOK_SECRET=meterline-test-webhook-secret-value-0001`,
      '-e',
      `PUBLIC_BASE_URL=http://localhost:3200`,
      '-e',
      `STRIPE_PLAN_PRICE_ID_PRO=price_local_plan_pro`,
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      '-v',
      `${VOLUME}:/var/lib/postgresql/data`,
      '-p',
      `127.0.0.1:${publishedPort}:3200`,
      IMAGE,
    );
    await waitFor(
      () =>
        docker('inspect', '--format', '{{.State.Health.Status}}', CONTAINER).output.trim() ===
        'healthy',
      240_000,
    );

    expect(recordedAssets(CONTAINER)).toEqual(recordedBefore);
    expect(databaseStructure(CONTAINER)).toEqual(structureBefore);
    expect(
      phaseLines(CONTAINER).some((line) => line.phase === 'schema' && line.outcome === 'unchanged'),
    ).toBe(true);
  }, 300_000);

  it('stops cleanly on the termination signal, with the work in flight finished', async () => {
    const startedAt = Date.now();
    const responses: { status: number; body: string }[] = [];
    const inFlight: { began: number; ended: number; delivered: boolean }[] = [];
    let stopping = false;

                                                                                             
                                                                                             
                                                                                           
                                         
    const agent = new http.Agent({ keepAlive: true, maxSockets: 5 });

    const load = (async () => {
      while (!stopping && Date.now() - startedAt < 30_000) {
        const batch = Array.from({ length: 5 }, async () => {
          const began = Date.now();
          try {
            const response = await get(`http://127.0.0.1:${publishedPort}/health`, agent);
            responses.push(response);
            inFlight.push({ began, ended: Date.now(), delivered: true });
          } catch {
            inFlight.push({ began, ended: Date.now(), delivered: false });
          }
        });
        await Promise.all(batch);
      }
    })();

    await sleep(500);
    const signalledAt = Date.now();
    dockerOrThrow('stop', '-t', '20', CONTAINER);
    stopping = true;
    await load;
    agent.destroy();

    const elapsed = Date.now() - signalledAt;
    const exitCode = docker('inspect', '--format', '{{.State.ExitCode}}', CONTAINER).output.trim();
    const log = docker('logs', CONTAINER).output;

    if (exitCode !== '0') {
      throw new Error(`the container exited with ${exitCode}.\n${log}`);
    }
    expect(elapsed).toBeLessThan(DRAIN_DEADLINE_MS);

                                                                                   
    for (const response of responses) {
      expect(() => JSON.parse(response.body) as unknown).not.toThrow();
    }
    const carried = inFlight.filter(
      (item) => item.began <= signalledAt && item.ended >= signalledAt,
    );
    expect(carried.length).toBeGreaterThan(0);
    expect(carried.every((item) => item.delivered)).toBe(true);

    expect(serverLog(VOLUME)).toContain('database system is shut down');
  }, 120_000);
});

describe('a startup step that fails', () => {
  afterAll(() => {
    docker('rm', '-f', FAILING_CONTAINER);
    docker('volume', 'rm', '-f', FAILING_VOLUME);
    docker('rm', '-f', INCOMPATIBLE_CONTAINER);
    docker('volume', 'rm', '-f', INCOMPATIBLE_VOLUME);
  });

  it('IT-CNT-03 stops the container with a non-zero exit and names the step', async () => {
    docker('rm', '-f', FAILING_CONTAINER);
    docker('volume', 'rm', '-f', FAILING_VOLUME);

                                                                            
    dockerOrThrow(
      'run',
      '-d',
      '--name',
      FAILING_CONTAINER,
      '-e',
      `JWT_SECRET=${SIGNING_SECRET}`,
      '-e',
      `STRIPE_PROTOCOL=http`,
      '-e',
      `STRIPE_HOST=localhost`,
      '-e',
      `STRIPE_PORT=9100`,
      '-e',
      `STRIPE_SECRET_KEY=meterline-test-payment-key-value-0001`,
      '-e',
      `STRIPE_WEBHOOK_SECRET=meterline-test-webhook-secret-value-0001`,
      '-e',
      `PUBLIC_BASE_URL=http://localhost:3200`,
      '-e',
      `STRIPE_PLAN_PRICE_ID_PRO=price_local_plan_pro`,
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      '-v',
      `${FAILING_VOLUME}:/var/lib/postgresql/data`,
      IMAGE,
    );
    await waitFor(
      () =>
        docker(
          'inspect',
          '--format',
          '{{.State.Health.Status}}',
          FAILING_CONTAINER,
        ).output.trim() === 'healthy',
      240_000,
    );
    dockerOrThrow('stop', FAILING_CONTAINER);
    dockerOrThrow('rm', FAILING_CONTAINER);

                                                               
    dockerOrThrow(
      'run',
      '--rm',
      '-v',
      `${FAILING_VOLUME}:/var/lib/postgresql/data`,
      '--entrypoint',
      '/bin/sh',
      IMAGE,
      '-c',
      "echo 'max_connections = -1' >> /var/lib/postgresql/data/postgresql.conf",
    );

    const result = docker(
      'run',
      '--name',
      FAILING_CONTAINER,
      '-e',
      `JWT_SECRET=${SIGNING_SECRET}`,
      '-e',
      `STRIPE_PROTOCOL=http`,
      '-e',
      `STRIPE_HOST=localhost`,
      '-e',
      `STRIPE_PORT=9100`,
      '-e',
      `STRIPE_SECRET_KEY=meterline-test-payment-key-value-0001`,
      '-e',
      `STRIPE_WEBHOOK_SECRET=meterline-test-webhook-secret-value-0001`,
      '-e',
      `PUBLIC_BASE_URL=http://localhost:3200`,
      '-e',
      `STRIPE_PLAN_PRICE_ID_PRO=price_local_plan_pro`,
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      '-v',
      `${FAILING_VOLUME}:/var/lib/postgresql/data`,
      IMAGE,
    );

    expect(result.status).not.toBe(0);
    const lines = phaseLines(FAILING_CONTAINER);
    expect(lines.some((line) => line.phase === 'database' && line.outcome === 'failed')).toBe(true);
    expect(lines.some((line) => line.phase === 'application')).toBe(false);
  }, 600_000);

  it('refuses a volume that holds a cluster of another major version', () => {
    docker('rm', '-f', INCOMPATIBLE_CONTAINER);
    docker('volume', 'rm', '-f', INCOMPATIBLE_VOLUME);

    dockerOrThrow(
      'run',
      '--rm',
      '-v',
      `${INCOMPATIBLE_VOLUME}:/var/lib/postgresql/data`,
      '--entrypoint',
      '/bin/sh',
      IMAGE,
      '-c',
      'mkdir -p /var/lib/postgresql/data && echo 15 > /var/lib/postgresql/data/PG_VERSION',
    );

    const result = docker(
      'run',
      '--name',
      INCOMPATIBLE_CONTAINER,
      '-e',
      `JWT_SECRET=${SIGNING_SECRET}`,
      '-e',
      `STRIPE_PROTOCOL=http`,
      '-e',
      `STRIPE_HOST=localhost`,
      '-e',
      `STRIPE_PORT=9100`,
      '-e',
      `STRIPE_SECRET_KEY=meterline-test-payment-key-value-0001`,
      '-e',
      `STRIPE_WEBHOOK_SECRET=meterline-test-webhook-secret-value-0001`,
      '-e',
      `PUBLIC_BASE_URL=http://localhost:3200`,
      '-e',
      `STRIPE_PLAN_PRICE_ID_PRO=price_local_plan_pro`,
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      '-v',
      `${INCOMPATIBLE_VOLUME}:/var/lib/postgresql/data`,
      IMAGE,
    );

    expect(result.status).not.toBe(0);
    const lines = phaseLines(INCOMPATIBLE_CONTAINER);
    expect(lines.some((line) => line.phase === 'cluster' && line.outcome === 'failed')).toBe(true);
    expect(lines.some((line) => line.phase === 'application')).toBe(false);
  }, 300_000);
});

describe('a schema asset that fails', () => {
  afterAll(() => {
    docker('rm', '-f', BROKEN_CONTAINER);
    docker('rm', '-f', `${BROKEN_CONTAINER}-read`);
    docker('volume', 'rm', '-f', BROKEN_VOLUME);
  });

  it('aborts the startup, names the asset and leaves nothing half-applied', async () => {
    const context = join(tmpdir(), 'meterline-it-cnt-09-assets');
    mkdirSync(context, { recursive: true });
    const brokenName = `${nextMigrationNumber()}_broken.sql`;
    writeFileSync(
      join(context, brokenName),
      'CREATE TABLE broken_asset (id integer);\nSELECT this_function_does_not_exist();\n',
    );
    writeFileSync(
      join(context, 'Dockerfile'),
      `FROM ${IMAGE}\nCOPY ${brokenName} /app/db/migrations/${brokenName}\n`,
    );

    docker('rm', '-f', BROKEN_CONTAINER);
    docker('volume', 'rm', '-f', BROKEN_VOLUME);
    dockerOrThrow('build', '-t', BROKEN_IMAGE, context);

    const result = docker(
      'run',
      '--name',
      BROKEN_CONTAINER,
      '-e',
      `JWT_SECRET=${SIGNING_SECRET}`,
      '-e',
      `STRIPE_PROTOCOL=http`,
      '-e',
      `STRIPE_HOST=localhost`,
      '-e',
      `STRIPE_PORT=9100`,
      '-e',
      `STRIPE_SECRET_KEY=meterline-test-payment-key-value-0001`,
      '-e',
      `STRIPE_WEBHOOK_SECRET=meterline-test-webhook-secret-value-0001`,
      '-e',
      `PUBLIC_BASE_URL=http://localhost:3200`,
      '-e',
      `STRIPE_PLAN_PRICE_ID_PRO=price_local_plan_pro`,
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      '-v',
      `${BROKEN_VOLUME}:/var/lib/postgresql/data`,
      BROKEN_IMAGE,
    );

    expect(result.status).not.toBe(0);
    const lines = phaseLines(BROKEN_CONTAINER);
    const failure = lines.find((line) => line.phase === 'schema' && line.outcome === 'failed');
    expect(failure).toBeDefined();
    expect(failure?.reason).toContain(brokenName.replace(/\.sql$/, ''));
    expect(lines.some((line) => line.phase === 'application')).toBe(false);
    expect(docker('port', BROKEN_CONTAINER).output).not.toContain('3200');

                                                                                         
                                                                       
    dockerOrThrow(
      'run',
      '-d',
      '--name',
      `${BROKEN_CONTAINER}-read`,
      '-e',
      `JWT_SECRET=${SIGNING_SECRET}`,
      '-e',
      `STRIPE_PROTOCOL=http`,
      '-e',
      `STRIPE_HOST=localhost`,
      '-e',
      `STRIPE_PORT=9100`,
      '-e',
      `STRIPE_SECRET_KEY=meterline-test-payment-key-value-0001`,
      '-e',
      `STRIPE_WEBHOOK_SECRET=meterline-test-webhook-secret-value-0001`,
      '-e',
      `PUBLIC_BASE_URL=http://localhost:3200`,
      '-e',
      `STRIPE_PLAN_PRICE_ID_PRO=price_local_plan_pro`,
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      '-v',
      `${BROKEN_VOLUME}:/var/lib/postgresql/data`,
      IMAGE,
    );
    await waitFor(
      () =>
        docker(
          'inspect',
          '--format',
          '{{.State.Health.Status}}',
          `${BROKEN_CONTAINER}-read`,
        ).output.trim() === 'healthy',
      240_000,
    );

    const tables = dockerOrThrow(
      'exec',
      '-e',
      `PGPASSWORD=${DATABASE_PASSWORD}`,
      `${BROKEN_CONTAINER}-read`,
      `${PGBIN}/psql`,
      '-h',
      '127.0.0.1',
      '-U',
      DATABASE_NAME,
      '-d',
      DATABASE_NAME,
      '-tAc',
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    expect(tables).not.toContain('broken_asset');

    const recorded = dockerOrThrow(
      'exec',
      '-e',
      `PGPASSWORD=${DATABASE_PASSWORD}`,
      `${BROKEN_CONTAINER}-read`,
      `${PGBIN}/psql`,
      '-h',
      '127.0.0.1',
      '-U',
      DATABASE_NAME,
      '-d',
      DATABASE_NAME,
      '-tAc',
      'SELECT version FROM schema_migrations ORDER BY version',
    );
    expect(recorded).not.toContain(brokenName.replace(/\.sql$/, ''));

    docker('rm', '-f', `${BROKEN_CONTAINER}-read`);
  }, 600_000);
});
