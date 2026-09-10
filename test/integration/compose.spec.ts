import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { permitDestination, resetNetworkGuard } from '../helpers/network-guard';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveContainerEnvironment } from '../../src/deployment/container-environment';
import { reserveFreePort, waitFor } from '../helpers/app-process';
import {
  compose as composeRuntime,
  containerEnvironment,
  readEnvironment,
  run,
  writeEnvironment,
} from '../helpers/compose';

   
                                     
  
                                                                                   
                                                                                        
   

const PROJECT = 'meterline-it-cnt-05';
const SIGNING_SECRET = 'meterline-integration-signing-secret-value-0002';
const DATABASE_PASSWORD = 'meterline-integration-database-password-0002';
const PROBE_TABLE = 'cap009_persistence_probe';
const PROBE_PAYLOAD = 'meterline-cap009-persisted-payload';

                                                             
function compose(args: string[], envFile: string, project = PROJECT) {
  return composeRuntime(args, envFile, project);
}

function checksum(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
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

                                                                   
function connect(port: number, host: string): Promise<boolean> {
                                                                                               
                                                                                             
  permitDestination(host, port);

  return new Promise<boolean>((resolve) => {
    let socket: net.Socket;
    try {
      socket = net.connect({ port, host });
    } catch {
                                                                                            
      resolve(false);
      return;
    }
    socket.setTimeout(2_000);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  }).finally(() => {
                                                                                          
    resetNetworkGuard();
  });
}

describe('the compose stack', () => {
  let directory = '';
  let environmentFile = '';
  let environmentChecksum = '';
  let publishedPort = 0;
  let container = '';

  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'meterline-cap009-'));
    publishedPort = await reserveFreePort();

    environmentFile = writeEnvironment(directory, 'stack.env', {
      NODE_ENV: 'production',
      PORT: '3200',
      API_HOST_PORT: String(publishedPort),
      LOG_LEVEL: 'info',
      PUBLIC_BASE_URL: 'http://localhost:3200',
      JWT_SECRET: SIGNING_SECRET,
      STRIPE_PROTOCOL: 'http',
      PAYMENT_PROVIDER: 'stripe',
      STRIPE_HOST: 'localhost',
      STRIPE_PORT: '9100',
      STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
      STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
      STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
      POSTGRES_DB: 'meterline',
      POSTGRES_USER: 'meterline',
      POSTGRES_PASSWORD: DATABASE_PASSWORD,
      DATABASE_STATEMENT_TIMEOUT_MS: '15000',
      MIGRATIONS_DIR: '/app/db/migrations',
                                                                              
      DATABASE_URL: 'postgresql://meterline:workstation@db.example.internal:5432/meterline',
                                                                                           
                                                                                 
      WEBHOOK_TARGET_URL: 'http://stripe-mock.local:9100/v1/webhooks/stripe',
    });

    const built = compose(['build'], environmentFile);
    if (built.status !== 0) {
      throw new Error(`The image could not be built: ${built.output}`);
    }

    environmentChecksum = checksum(environmentFile);

    const started = compose(['up', '-d'], environmentFile);
    if (started.status !== 0) {
      throw new Error(`The stack could not be started: ${started.output}`);
    }

    container = compose(['ps', '-q', 'app'], environmentFile).output.trim();
    await waitFor(() => healthStatus(container) === 'healthy', 240_000);
  }, 1_800_000);

  afterAll(() => {
    compose(['down', '-v', '--remove-orphans'], environmentFile);
    if (directory !== '') {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  function healthStatus(id: string): string {
    return run('docker', ['inspect', '--format', '{{.State.Health.Status}}', id]).output.trim();
  }

  describe('the topology and the injection', () => {
    it('declares exactly one service, one published port and one named volume', () => {
      const config = JSON.parse(
        compose(['config', '--format', 'json'], environmentFile).output,
      ) as {
        services: Record<string, { ports?: unknown[] }>;
        volumes: Record<string, unknown>;
      };
      const services = Object.entries(config.services);

      expect(services).toHaveLength(1);
      expect(services[0]?.[0]).toBe('app');
      expect(services[0]?.[1].ports).toHaveLength(1);
      expect(Object.keys(config.volumes)).toEqual(['pgdata']);
    }, 120_000);

    it('reaches the container with the one container address and nothing else changed', () => {
      const operator = readEnvironment(environmentFile);
      const expected = resolveContainerEnvironment(operator);
      const received = containerEnvironment(container);

      for (const [name, value] of Object.entries(operator)) {
        if (name === 'DATABASE_URL') {
          continue;
        }
        expect(received[name]).toBe(value);
      }

      expect(received.DATABASE_URL).toBe(expected.databaseUrl);
      expect(received.DATABASE_URL).toContain('@127.0.0.1:5432/');
      expect(received.DATABASE_URL).not.toContain('db.example.internal');
      expect(received.WEBHOOK_TARGET_URL).toBe(operator.WEBHOOK_TARGET_URL);
    });

    it('leaves the operator environment file byte-identical', () => {
      expect(checksum(environmentFile)).toBe(environmentChecksum);
      expect(readEnvironment(environmentFile).DATABASE_URL).toContain('db.example.internal');
    });

    it('IT-CNT-04 answers the published port with the readiness endpoint', async () => {
      const readiness = await get(`http://127.0.0.1:${publishedPort}/health/ready`);

      expect(readiness.status).toBe(200);
      expect(readiness.body).toContain('"status":"ok"');
    });

    it('IT-CNT-05 carries no environment file and no credential in the image', () => {
      const entries = run('docker', ['exec', container, 'ls', '/app'])
        .output.split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
      const declared = JSON.parse(
        run('docker', [
          'image',
          'inspect',
          '--format',
          '{{json .Config.Env}}',
          'meterline',
        ]).output.trim(),
      ) as string[];

      expect(entries).not.toContain('.env');
      expect(entries).not.toContain('.env.example');
      for (const entry of declared) {
        expect(entry).not.toMatch(/SECRET|PASSWORD|TOKEN|_KEY=/);
      }
    });

    it('keeps the database inside the container', async () => {
      const published = run('docker', ['port', container]).output;
      const address = run('docker', [
        'inspect',
        '--format',
        '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',
        container,
      ]).output.trim();

      expect(published).toContain('3200/tcp');
      expect(published).not.toContain('5432');
      expect(address).not.toBe('');
      expect(await connect(5432, address)).toBe(false);
    });
  });

  describe('the persistence', () => {
    it('IT-CNT-10 keeps a row written before a restart, and does not apply the schema again', async () => {
      const before = run('docker', [
        'exec',
        '-e',
        `PGPASSWORD=${DATABASE_PASSWORD}`,
        container,
        '/usr/lib/postgresql/16/bin/psql',
        '-h',
        '127.0.0.1',
        '-U',
        'meterline',
        '-d',
        'meterline',
        '-v',
        'ON_ERROR_STOP=1',
        '-tAc',
        `CREATE TABLE IF NOT EXISTS ${PROBE_TABLE} (id integer PRIMARY KEY, payload text NOT NULL);` +
          `INSERT INTO ${PROBE_TABLE} (id, payload) VALUES (1, '${PROBE_PAYLOAD}')` +
          ` ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload;`,
      ]);
      expect(before.status).toBe(0);

      const recordedBefore = recordedSet();
      expect(recordedBefore).toEqual(shippedMigrations());

      compose(['restart', 'app'], environmentFile);
      await waitFor(() => healthStatus(container) === 'healthy', 240_000);

      const payload = query(`SELECT payload FROM ${PROBE_TABLE} WHERE id = 1`);

      expect(payload).toBe(PROBE_PAYLOAD);
      expect(recordedSet()).toEqual(recordedBefore);
    }, 600_000);

    it('resets the data when the volume is removed', async () => {
      compose(['down', '-v'], environmentFile);
      compose(['up', '-d'], environmentFile);
      container = compose(['ps', '-q', 'app'], environmentFile).output.trim();
      await waitFor(() => healthStatus(container) === 'healthy', 240_000);

      const gone = query(
        `SELECT count(*) FROM information_schema.tables WHERE table_name = '${PROBE_TABLE}'`,
      );

      expect(gone).toBe('0');
      expect(recordedSet()).toEqual(shippedMigrations());
    }, 600_000);

    function recordedSet(): string[] {
      const output = run('docker', [
        'exec',
        '-e',
        `PGPASSWORD=${DATABASE_PASSWORD}`,
        container,
        '/usr/lib/postgresql/16/bin/psql',
        '-h',
        '127.0.0.1',
        '-U',
        'meterline',
        '-d',
        'meterline',
        '-tAc',
        'SELECT version FROM schema_migrations ORDER BY version',
      ]);

      expect(output.status).toBe(0);
      return output.output
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
    }

    function shippedMigrations(): string[] {
      const output = run('docker', ['exec', container, 'ls', '/app/db/migrations']);
      expect(output.status).toBe(0);
      return output.output
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.endsWith('.sql'))
        .map((line) => line.replace(/\.sql$/, ''))
        .sort();
    }

    function query(statement: string): string {
      const output = run('docker', [
        'exec',
        '-e',
        `PGPASSWORD=${DATABASE_PASSWORD}`,
        container,
        '/usr/lib/postgresql/16/bin/psql',
        '-h',
        '127.0.0.1',
        '-U',
        'meterline',
        '-d',
        'meterline',
        '-tAc',
        statement,
      ]);

      expect(output.status).toBe(0);
      return output.output.trim();
    }
  });

  describe('the failure modes', () => {
    it('names the missing signing secret and opens no port', async () => {
      const withoutSecret = writeEnvironment(directory, 'no-secret.env', {
        NODE_ENV: 'production',
        PORT: '3200',
        API_HOST_PORT: String(await reserveFreePort()),
        POSTGRES_DB: 'meterline',
        POSTGRES_USER: 'meterline',
        POSTGRES_PASSWORD: DATABASE_PASSWORD,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
      });
      const project = 'meterline-it-cnt-05-nosecret';

      compose(['up', '-d'], withoutSecret, project);
      const id = compose(['ps', '-q', 'app'], withoutSecret, project).output.trim();

                                                                                       
                                                                                       
                                                                                      
      let exitCode = '0';
      await waitFor(() => {
        exitCode = run('docker', ['inspect', '--format', '{{.State.ExitCode}}', id]).output.trim();
        return exitCode !== '' && exitCode !== '0';
      }, 240_000);

      const logs = compose(['logs', 'app'], withoutSecret, project).output;

      expect(exitCode).not.toBe('0');
      expect(logs).toContain('JWT_SECRET');

      compose(['down', '-v', '--remove-orphans'], withoutSecret, project);
    }, 600_000);

    it('reports a host port that is already bound', async () => {
      const port = await reserveFreePort();
      const blocker = net.createServer();
      await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', () => resolve()));

      const taken = writeEnvironment(directory, 'taken-port.env', {
        NODE_ENV: 'production',
        PORT: '3200',
        API_HOST_PORT: String(port),
        JWT_SECRET: SIGNING_SECRET,
        STRIPE_PROTOCOL: 'http',
        PAYMENT_PROVIDER: 'stripe',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
        STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
        PUBLIC_BASE_URL: 'http://localhost:3200',
        POSTGRES_DB: 'meterline',
        POSTGRES_USER: 'meterline',
        POSTGRES_PASSWORD: DATABASE_PASSWORD,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
      });
      const project = 'meterline-it-cnt-05-taken';

      const result = compose(['up', '-d'], taken, project);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain(String(port));

      compose(['down', '-v', '--remove-orphans'], taken, project);
      await new Promise<void>((resolve) => blocker.close(() => resolve()));
    }, 300_000);
  });
});
