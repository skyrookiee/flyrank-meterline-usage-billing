import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { PUBLIC_ROUTES } from '../../src/identity/public-routes';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { serviceRoutes } from '../helpers/routes';

   
                        
  
                                                                                              
                                                                                             
                                        
  
                                                                                        
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

                                                 
const RUBBISH = { unexpected: ['a', 'value', 42], another: { nested: true } };

                                      
const BAD_TOKEN = 'not-a-token';

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
  };
}

                                                                         
function isPublic(route: { method: string; path: string }): boolean {
  return PUBLIC_ROUTES.some(
    (publicRoute) => publicRoute.method === route.method && publicRoute.path === route.path,
  );
}

describe('the validation sweep', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;

  beforeAll(async () => {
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
        DATABASE_STATEMENT_TIMEOUT_MS: '30000',
        MIGRATIONS_DIR: MIGRATIONS,
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-OPS-11 refuses malformed input on every route without a server error', async () => {
    const routes = serviceRoutes().filter((route) => route.path.startsWith('/v1'));

    const failures: string[] = [];
    const skipped: string[] = [];

    for (const route of routes) {
                                                                                         
                                                                  
      if (!route.takesBody && !route.hasParameter && isPublic(route)) {
        skipped.push(`${route.method} ${route.path}`);
        continue;
      }

      const call = request(server)
        [route.method.toLowerCase() as 'get' | 'post'](route.path)
        .set('Authorization', `Bearer ${BAD_TOKEN}`);

                                                              
      const target = route.hasParameter
        ? route.path.replace(/\{[^}]+\}/g, 'not-an-identifier')
        : route.path;

      const answer = route.takesBody
        ? await call.set('Content-Type', 'application/json').send(RUBBISH)
        : await call;

      if (answer.status >= 500) {
        failures.push(`${route.method} ${target} answered ${answer.status}.`);
        continue;
      }
      if (answer.status < 400) {
        failures.push(`${route.method} ${target} answered ${answer.status}.`);
        continue;
      }

      const body = answer.body as FailureBody;
      if (
        typeof body.error?.code !== 'string' ||
        typeof body.error?.message !== 'string' ||
        typeof body.error?.requestId !== 'string'
      ) {
        failures.push(`${route.method} ${target} did not answer with the standard body.`);
      }
    }

    console.log(
      'the routes the sweep covered',
      routes.map((route) => `${route.method} ${route.path}`),
    );
    console.log('the routes that take no input', skipped);
    console.log('the failures', failures);

    expect(routes.length).toBeGreaterThan(10);
    expect(failures).toEqual([]);
  });
});
