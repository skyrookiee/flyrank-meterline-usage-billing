import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { join } from 'node:path';
import { policyViolations } from '../../src/deployment/image-content';
import type { ImageContent } from '../../src/deployment/image-content';
import { reserveFreePort } from '../helpers/app-process';

const WORKSPACE = join(__dirname, '..', '..');
const IMAGE = 'meterline-it-cnt-01';
const CONTAINER = 'meterline-it-cnt-01';
const VOLUME = 'meterline-it-cnt-01-data';
const SIGNING_SECRET = 'meterline-integration-signing-secret-value-0001';
const DATABASE_PASSWORD = 'meterline-integration-database-password-0001';
const STATEMENT_TIMEOUT = '15000';
const DATABASE_URL = `postgresql://meterline:${DATABASE_PASSWORD}@127.0.0.1:5432/meterline`;

const manifest = JSON.parse(readFileSync(join(WORKSPACE, 'package.json'), 'utf8')) as {
  devDependencies: Record<string, string>;
};
const developmentDependencies = Object.keys(manifest.devDependencies);

interface Result {
  readonly status: number | null;
  readonly output: string;
}

function docker(...args: string[]): Result {
  const result = spawnSync('docker', args, { cwd: WORKSPACE, encoding: 'utf8' });
  return {
    status: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
  };
}

function dockerOrThrow(...args: string[]): string {
  const result = docker(...args);
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(' ')} failed: ${result.output}`);
  }
  return result.output;
}

async function waitFor(condition: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('The condition was not met inside the timeout.');
}

   
                                                
  
                                                                           
   
function get(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    http
      .get(url, { agent: false }, (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
      })
      .on('error', reject);
  });
}

describe('the published image', () => {
  let publishedPort = 0;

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

    await waitFor(() => healthStatus() === 'healthy', 240_000);
  }, 1_800_000);

  afterAll(() => {
    docker('rm', '-f', CONTAINER);
    docker('volume', 'rm', '-f', VOLUME);
  });

  function healthStatus(): string {
    return docker('inspect', '--format', '{{.State.Health.Status}}', CONTAINER).output.trim();
  }

  it('is built and running', () => {
    expect(docker('image', 'inspect', IMAGE).status).toBe(0);
    expect(docker('inspect', '--format', '{{.State.Running}}', CONTAINER).output.trim()).toBe(
      'true',
    );
  });

  it('reaches a healthy state', () => {
    expect(healthStatus()).toBe('healthy');
  });

  it('carries the database server at the targeted major version, from the PostgreSQL repository', () => {
    const version = dockerOrThrow(
      'exec',
      CONTAINER,
      '/usr/lib/postgresql/16/bin/postgres',
      '--version',
    );
    const packageVersion = dockerOrThrow(
      'exec',
      CONTAINER,
      'dpkg-query',
      '-W',
      '-f=${Version}',
      'postgresql-16',
    );

    expect(version).toMatch(/\(PostgreSQL\) 16\./);
    expect(packageVersion).toMatch(/\.pgdg\d+/);
  });

  it('serves the application on its published port', async () => {
    const liveness = await get(`http://127.0.0.1:${publishedPort}/health`);
    const readiness = await get(`http://127.0.0.1:${publishedPort}/health/ready`);

    expect(liveness.status).toBe(200);
    expect(readiness.status).toBe(200);
    expect(liveness.body).toContain('"service":"meterline"');
  });

  it('IT-CNT-01 carries the compiled output, the production dependencies and the schema assets, and nothing else', () => {
    const entries = dockerOrThrow('exec', CONTAINER, 'ls', '/app')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
    const packages = dockerOrThrow('exec', CONTAINER, 'ls', '/app/node_modules')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');

    const content: ImageContent = { applicationEntries: entries, installedPackages: packages };

    expect(policyViolations(content, developmentDependencies)).toEqual([]);
    expect(entries).toContain('dist');
    expect(entries).toContain('db');
    expect(entries).toContain('src');
    expect(entries).not.toContain('test');
    expect(entries).not.toContain('.env');
  });

  it('declares no credential of its own', () => {
    const declared = JSON.parse(
      dockerOrThrow('image', 'inspect', '--format', '{{json .Config.Env}}', IMAGE).trim(),
    ) as string[];

    expect(declared).toEqual(
      expect.arrayContaining([
        'NODE_ENV=production',
        'PORT=3200',
        'PGDATA=/var/lib/postgresql/data',
        'PGBIN=/usr/lib/postgresql/16/bin',
        'POSTGRES_DB=meterline',
        'POSTGRES_USER=meterline',
      ]),
    );
    for (const entry of declared) {
      expect(entry).not.toMatch(/SECRET|PASSWORD|TOKEN|_KEY=/);
    }
  });

  it('publishes only the application port and keeps the database inside the container', () => {
    const published = dockerOrThrow('port', CONTAINER);
    const listenAddresses = dockerOrThrow(
      'exec',
      '-e',
      `PGPASSWORD=${DATABASE_PASSWORD}`,
      CONTAINER,
      '/usr/lib/postgresql/16/bin/psql',
      '-h',
      '127.0.0.1',
      '-U',
      'meterline',
      '-d',
      'meterline',
      '-tAc',
      'SHOW listen_addresses',
    ).trim();

    expect(published).toContain('3200/tcp');
    expect(published).not.toContain('5432');
    expect(listenAddresses).toBe('127.0.0.1');
  });

  it('refuses to start when the signing secret is absent', () => {
    const result = docker(
      'run',
      '--rm',
      '-e',
      'POSTGRES_DB=meterline',
      '-e',
      'POSTGRES_USER=meterline',
      '-e',
      `POSTGRES_PASSWORD=${DATABASE_PASSWORD}`,
      '-e',
      `DATABASE_URL=${DATABASE_URL}`,
      '-e',
      `DATABASE_STATEMENT_TIMEOUT_MS=${STATEMENT_TIMEOUT}`,
      '-e',
      'MIGRATIONS_DIR=/app/db/migrations',
      IMAGE,
    );

    expect(result.status).not.toBe(0);
    expect(result.output).toContain('JWT_SECRET');
  });

  it('reuses the cluster on a second start instead of initialising it again', async () => {
    const identifierOf = (): string =>
      dockerOrThrow(
        'exec',
        CONTAINER,
        '/usr/lib/postgresql/16/bin/pg_controldata',
        '-D',
        '/var/lib/postgresql/data',
      )
        .split('\n')
        .find((line) => line.includes('Database system identifier'))
        ?.split(':')[1]
        ?.trim() ?? '';

    const before = identifierOf();
    expect(before).not.toBe('');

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
    await waitFor(() => healthStatus() === 'healthy', 240_000);

    expect(identifierOf()).toBe(before);
  }, 300_000);
});
