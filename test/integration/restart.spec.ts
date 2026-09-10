import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  HEALTH_FAILURE_BUDGET,
  HEALTH_INTERVAL_MS,
  HEALTH_SOURCE_PATH,
  HEALTH_START_PERIOD_MS,
  HEALTH_TIMEOUT_MS,
  LIVENESS_PATH,
} from '../../src/deployment/container-health';
import { reserveFreePort, waitFor } from '../helpers/app-process';
import { compose, inspect, run, writeEnvironment } from '../helpers/compose';

   
                                                 
  
                                                                                    
                                                                           
   

const PROJECT = 'meterline-it-cnt-06';
const SIGNING_SECRET = 'meterline-integration-signing-secret-value-0003';
const DATABASE_PASSWORD = 'meterline-integration-database-password-0003';

describe('the container health and the restart policy', () => {
  let directory = '';
  let environmentFile = '';
  let container = '';
  let recordedBefore: string[] = [];
  let restartsBefore = 0;

  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'meterline-cap010-'));

    environmentFile = writeEnvironment(directory, 'stack.env', {
      NODE_ENV: 'production',
      PORT: '3200',
      API_HOST_PORT: String(await reserveFreePort()),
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
      MIGRATIONS_DIR: '/app/db/migrations',
    });

    const built = compose(['build'], environmentFile, PROJECT);
    if (built.status !== 0) {
      throw new Error(`The image could not be built: ${built.output}`);
    }

                                                                                              
                                                                                          
                                                                                   
    compose(['down', '-v', '--remove-orphans'], environmentFile, PROJECT);

    const started = compose(['up', '-d'], environmentFile, PROJECT);
    if (started.status !== 0) {
      throw new Error(`The stack could not be started: ${started.output}`);
    }

    container = compose(['ps', '-q', 'app'], environmentFile, PROJECT).output.trim();
    await waitFor(() => healthStatus() === 'healthy', 240_000);
    recordedBefore = recordedSet();
    restartsBefore = restartCount();
  }, 1_800_000);

  afterAll(() => {
    compose(['down', '-v', '--remove-orphans'], environmentFile, PROJECT);
    if (directory !== '') {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  function healthStatus(): string {
    return inspect(container, '{{.State.Health.Status}}');
  }

  function restartCount(id = container): number {
    return Number(inspect(id, '{{.RestartCount}}'));
  }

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
    ]).output;

    return output
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
  }

  function shippedMigrations(): string[] {
    return run('docker', ['exec', container, 'ls', '/app/db/migrations'])
      .output.split('\n')
      .map((line) => line.trim())
      .filter((line) => line.endsWith('.sql'))
      .map((line) => line.replace(/\.sql$/, ''))
      .sort();
  }

  it('takes the health result from the readiness answer, with the documented parameters', () => {
    const declared = JSON.parse(inspect(container, '{{json .Config.Healthcheck}}')) as {
      Test: string[];
      Interval: number;
      Timeout: number;
      StartPeriod: number;
      Retries: number;
    };
    const command = declared.Test.join(' ');

    expect(command).toContain(HEALTH_SOURCE_PATH);
    expect(command).not.toContain(`'${LIVENESS_PATH}'`);
    expect(declared.Interval).toBe(HEALTH_INTERVAL_MS * 1_000_000);
    expect(declared.Timeout).toBe(HEALTH_TIMEOUT_MS * 1_000_000);
    expect(declared.StartPeriod).toBe(HEALTH_START_PERIOD_MS * 1_000_000);
    expect(declared.Retries).toBe(HEALTH_FAILURE_BUDGET);
  });

  it('declares a restart policy that brings a failed container back', () => {
    expect(inspect(container, '{{.HostConfig.RestartPolicy.Name}}')).toBe('unless-stopped');
  });

  it('reports the container unhealthy when the application stops answering', async () => {
                                                                                         
                                                              
    const wedged = run('docker', [
      'exec',
      container,
      'sh',
      '-c',
      'kill -STOP $(cat /proc/1/task/1/children)',
    ]);
    expect(wedged.status).toBe(0);

    await waitFor(() => healthStatus() === 'unhealthy', 240_000);

    expect(healthStatus()).toBe('unhealthy');
  }, 300_000);

  it('IT-CNT-06 restarts the container when the health is lost, and the data survives', async () => {
                                                                                             
                                                                
    await waitFor(() => restartCount() > restartsBefore, 300_000);
    await waitFor(() => healthStatus() === 'healthy', 300_000);

                                                                             
    expect(restartCount()).toBeGreaterThan(restartsBefore);
    expect(recordedBefore).toEqual(shippedMigrations());
    expect(recordedSet()).toEqual(recordedBefore);

    const recovery = run('docker', ['logs', container]).output;
    expect(recovery).toContain('"phase":"cluster","outcome":"reused"');
    expect(recovery.match(/"phase":"cluster","outcome":"created"/g)).toHaveLength(1);
  }, 600_000);

  it('keeps a container the operator stopped stopped', async () => {
    compose(['stop', 'app'], environmentFile, PROJECT);

                                                                                           
                                                                        
    const stopped =
      compose(['ps', '-aq', 'app'], environmentFile, PROJECT).output.trim().split('\n')[0] ?? '';
    await waitFor(() => inspect(stopped, '{{.State.Status}}') === 'exited', 120_000);
    const restarts = restartCount(stopped);

    await new Promise((resolve) => setTimeout(resolve, 20_000));

    expect(inspect(stopped, '{{.State.Status}}')).toBe('exited');
    expect(restartCount(stopped)).toBe(restarts);
  }, 300_000);
});
