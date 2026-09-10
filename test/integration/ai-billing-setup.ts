   
                                                          
  
                                                                                          
                                                  
   

import type { Server } from 'node:http';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { ProviderDouble } from '../helpers/provider-double';
import request from 'supertest';
import {
  SIGNING_SECRET,
  PROVIDER_BASE,
  PROVIDER_KEY,
  MODEL,
  MIGRATIONS,
  PASSWORD,
} from './ai-billing-fixtures';
import type { SessionBody } from './ai-billing-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let application: DatabaseClient;
export let provider: ProviderDouble;

export async function startFixture(): Promise<void> {
  database = startTestDatabase();
  application = new DatabaseClient({
    url: database.url,
    maxConnections: 8,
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
      AI_MODE: 'live',
      OPENAI_BASE_URL: PROVIDER_BASE,
      OPENAI_API_KEY: PROVIDER_KEY,
      OPENAI_MODEL: MODEL,
      OPENAI_REASONING_EFFORT: 'xhigh',
      MAX_OUTPUT_TOKENS: '4000',
    },
    exit: jest.fn(),
  });
  server = service.app.getHttpServer() as Server;

  provider = new ProviderDouble();
  provider.install();
}

export async function stopFixture(): Promise<void> {
  provider?.restore();
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  database?.stop();
}

                                                                    
export async function register(tenantName: string, email: string): Promise<SessionBody> {
  const response = await request(server)
    .post('/v1/auth/register')
    .send({ email, password: PASSWORD, tenantName });
  expect(response.status).toBe(201);
  return response.body as SessionBody;
}

export function generate(accessToken: string, key: string, body: object): request.Test {
  const call = request(server).post('/v1/generate');
  call.set('Authorization', `Bearer ${accessToken}`);
  call.set('Idempotency-Key', key);
  call.send(body);
  return call;
}

                                        
export async function eventsOf(tenantId: string): Promise<readonly Record<string, unknown>[]> {
  const answer = await application.query('SELECT * FROM usage_events WHERE tenant_id = $1', [
    tenantId,
  ]);
  return answer.rows;
}

                                        
export async function countEventsOf(tenantId: string): Promise<number> {
  const answer = await application.query(
    'SELECT COUNT(*) AS count FROM usage_events WHERE tenant_id = $1',
    [tenantId],
  );
  return Number(answer.rows[0]?.['count'] ?? 0);
}

                                                            
export async function committedTokens(tenantId: string): Promise<number> {
  const answer = await application.query(
    `SELECT COALESCE(SUM(quantity), 0) AS total FROM usage_events
     WHERE tenant_id = $1 AND usage_dimension = 'ai_token'`,
    [tenantId],
  );
  return Number(answer.rows[0]?.['total'] ?? 0);
}
