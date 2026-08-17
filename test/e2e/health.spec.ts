import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { SERVICE_ID, SERVICE_VERSION } from '../../src/service-identity';

interface LivenessAnswer {
  readonly status: string;
  readonly service: string;
  readonly version: string;
  readonly uptimeSeconds: number;
}

interface ReadinessAnswer {
  readonly status: string;
  readonly checks: Record<string, unknown>;
}

describe('the health routes of the running service', () => {
  let app: INestApplication;
  let server: Server;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    server = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers liveness without a credential', async () => {
    const response = await request(server).get('/health');
    const body = response.body as LivenessAnswer;

    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(body.service).toBe(SERVICE_ID);
    expect(body.version).toBe(SERVICE_VERSION);
    expect(typeof body.uptimeSeconds).toBe('number');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('answers readiness with the checks it performed', async () => {
    const response = await request(server).get('/health/ready');
    const body = response.body as ReadinessAnswer;

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: 'ok', checks: {} });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('discloses nothing the service keeps to itself', async () => {
    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');

    for (const answer of [liveness.text, readiness.text]) {
      expect(answer).not.toMatch(/JWT_SECRET|DATABASE_URL|OPENAI|STRIPE/i);
      expect(answer).not.toMatch(/[A-Za-z]:\\|\/home\/|\/root\//);
      expect(answer).not.toContain('meterline-test-signing-secret');
    }
  });
});
