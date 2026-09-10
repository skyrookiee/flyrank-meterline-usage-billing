   
                                                           
  
                                                                                          
                                                  
   

import type { Server } from 'node:http';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import request from 'supertest';
import { SIGNING_SECRET, MIGRATIONS, PASSWORD, ADDRESS, TENANT_NAME } from './meter-route-fixtures';
import type { SessionBody } from './meter-route-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let application: DatabaseClient;
export let session: SessionBody;

export async function startFixture(): Promise<void> {
  database = startTestDatabase();
  application = new DatabaseClient({
    url: database.url,
    maxConnections: 4,
    statementTimeoutMs: 30_000,
  });
  await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

  const port = await reserveFreePort();
  service = await startService({
    env: {
      JWT_SECRET: SIGNING_SECRET,
      STRIPE_PROTOCOL: 'http',
      PAYMENT_PROVIDER: 'mock',
      STRIPE_HOST: 'localhost',
      STRIPE_PORT: '9100',
      STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
      STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
      STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
      PUBLIC_BASE_URL: 'http://localhost:3200',
      PORT: String(port),
      NODE_ENV: 'test',
      DATABASE_URL: database.url,
      DATABASE_STATEMENT_TIMEOUT_MS: '15000',
      MIGRATIONS_DIR: MIGRATIONS,
    },
    exit: jest.fn(),
  });
  server = service.app.getHttpServer() as Server;

  const registered = await request(server)
    .post('/v1/auth/register')
    .send({ email: ADDRESS, password: PASSWORD, tenantName: TENANT_NAME });
  session = registered.body as SessionBody;
}

export async function stopFixture(): Promise<void> {
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  database?.stop();
}

                                                                   
export function meter(key: string | undefined, body?: object): request.Test {
  const call = request(server).post('/v1/meter');
  call.set('Authorization', `Bearer ${session.accessToken}`);
  if (key !== undefined) {
    call.set('Idempotency-Key', key);
  }
  if (body !== undefined) {
    call.send(body);
  }
  return call;
}

                                        
export async function eventsOf(tenantId: string): Promise<readonly Record<string, unknown>[]> {
  const answer = await application.query(
    'SELECT id, idempotency_key, cost_nano FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
    [tenantId],
  );
  return answer.rows;
}

                                                      
export async function committedCalls(tenantId: string): Promise<number> {
  const answer = await application.query(
    `SELECT COALESCE(SUM(quantity), 0) AS quantity FROM usage_events
       WHERE tenant_id = $1 AND usage_dimension = 'api_call'`,
    [tenantId],
  );
  return Number(answer.rows[0]?.['quantity'] ?? 0);
}
