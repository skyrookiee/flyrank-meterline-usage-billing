import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                   
  
                                                                                     
                                                                                           
                                                                                         
                                              
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

interface Route {
  readonly method: string;
  readonly path: string;
}

describe('the contract against the routes', () => {
  let service: RunningService;
  let server: Server;
  let router: { readonly stack: readonly RouterLayer[] };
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
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
        METRICS_ENABLED: 'true',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
    router = routerOf(service.app.getHttpAdapter().getInstance() as unknown);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IN-OP-01 names every route the router serves', async () => {
    const answer = await request(server).get('/openapi.json');
    const paths = (answer.body as { paths: Record<string, unknown> }).paths;

    const named = new Set(Object.keys(paths));
    const served = routesOf();

    console.log('the routes the router serves', served.length);
    console.log('the paths the contract names', named.size);

    const missing = served.filter((route) => !named.has(route.path));

    console.log('the routes the contract does not name', missing);

    expect(missing).toEqual([]);
  });

  it('IN-OP-01 names no path the router does not serve', async () => {
    const answer = await request(server).get('/openapi.json');
    const paths = (answer.body as { paths: Record<string, unknown> }).paths;

    const served = routesOf().map((route) => route.path);
    const unknown = Object.keys(paths).filter((path) => !served.includes(path));

    console.log('the paths the router does not serve', unknown);

                                                                                        
                                                                      
    expect(unknown).toEqual([
      '/v1/invoices/{number}.html',
      '/v1/invoices/{number}.pdf',
      '/v1/invoices/{number}.csv',
    ]);
  });

  it('IN-OP-01 describes every path it names', async () => {
    const answer = await request(server).get('/openapi.json');
    const paths = (answer.body as { paths: Record<string, Record<string, unknown>> }).paths;

    for (const [path, operations] of Object.entries(paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        console.log(path, method, String((operation as { summary?: string }).summary));

        expect(operation).toHaveProperty('summary');
        expect(operation).toHaveProperty('description');
        expect(operation).toHaveProperty('responses');
      }
    }
  });

  function routesOf(): readonly Route[] {
    const found: Route[] = [];

    for (const layer of router.stack) {
      const route = layer.route ?? layer.handle?.stack?.[0]?.route;
      if (route === undefined) {
        continue;
      }
                                                                         
      if (route.path.includes('*')) {
        continue;
      }
      for (const [method, enabled] of Object.entries(route.methods ?? {})) {
        if (enabled === true) {
          found.push({
            method: method.toLowerCase(),
            path: route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}'),
          });
        }
      }
    }

    return found;
  }
});

interface RouterLayer {
  readonly route?: { readonly path: string; readonly methods?: Record<string, boolean> };
  readonly handle?: {
    readonly stack?: readonly {
      readonly route?: { readonly path: string; readonly methods?: Record<string, boolean> };
    }[];
  };
}

function routerOf(application: unknown): { readonly stack: readonly RouterLayer[] } {
  const express = application as {
    readonly router?: { readonly stack: readonly RouterLayer[] };
    readonly _router?: { readonly stack: readonly RouterLayer[] };
  };
  const found = express.router ?? express._router;

  if (found === undefined) {
    throw new Error('The application has no router to ask.');
  }
  return found;
}
