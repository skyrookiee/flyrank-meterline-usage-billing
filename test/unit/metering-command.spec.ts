import { costApiCalls } from '../../src/costing/cost-engine';
import type { PlanTerms, PriceSet } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import type { Transaction } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import { ServiceError } from '../../src/errors/service-error';
import { MeteringCommand } from '../../src/metering/metering-command';
import type { MeteringRequest, WorkOutcome } from '../../src/metering/metering-command';
import type {
  EventRequest,
  EventIdentity,
  UsageEvent,
  WriteOutcome,
} from '../../src/metering/usage-ledger';
import { snapshotOf } from '../../src/metering/usage-ledger';
import type { AdmissionOutcome } from '../../src/quota/admission';

   
                                           
  
                                                                                            
                                                                                   
   

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');
const CREATED_AT = new Date('2026-10-12T09:14:22.118Z');
const EVENT_ID = 'c41d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f';
const TENANT = '11111111-1111-4111-8111-111111111111';
const KEY = 'order-9f2c';
const FINGERPRINT = 'a'.repeat(64);

                                                          
const FREE_PRICES: PriceSet = {
  apiCall: 2000000,
  freshInputToken: 300,
  cachedInputToken: 30,
  outputToken: 1500,
  version: 'v1',
};

                             
const FREE: PlanTerms = {
  code: 'free',
  name: 'Free',
  apiCallLimit: 1000,
  aiTokenLimit: 100000,
  costBudgetNano: 500000000,
  prices: FREE_PRICES,
  overagePriceNano: null,
  overagePrices: {},
  isActive: true,
};

let steps: string[] = [];

const TRANSACTION: Transaction = {
  query: () => Promise.resolve({ rows: [], rowCount: 0 }),
  transaction: <T>(work: (tx: Transaction) => Promise<T>): Promise<T> => work(TRANSACTION),
};

function storedEvent(overrides: Partial<UsageEvent> = {}): UsageEvent {
  return {
    id: EVENT_ID,
    tenantId: TENANT,
    idempotencyKey: KEY,
    requestFingerprint: FINGERPRINT,
    usageDimension: 'api_call',
    usageType: 'api_call',
    quantity: 1,
    costNano: 2000000,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    usageDetail: null,
    responseSnapshot: '{"usageEvent":{"id":"c41d5e6f"},"usage":{"apiCall":{"used":41}}}',
    provider: 'internal',
    providerRequestId: null,
    pricingVersion: 'v1',
    createdAt: CREATED_AT,
    ...overrides,
  };
}

describe('the metering command', () => {
  it('UT-MTR-05 looks for the recorded event before it decides anything', async () => {
    const command = build();
    steps = [];

    await command.execute(apiCallRequest());

    expect(steps).toEqual([
      'find',
      'admit',
      'work',
      'subscription',
      'catalogue',
      'period',
      'write',
    ]);
  });

  it('UT-MTR-05 replays a repeated request without writing anything', async () => {
    const existing = storedEvent();
    const command = build({ existing });
    steps = [];

    const answer = await command.execute(apiCallRequest());

    expect(answer.status).toBe(201);
    expect(answer.body).toBe(existing.responseSnapshot);
    expect(answer.replayed).toBe(true);
    expect(steps).toEqual(['find']);
  });

  it('UT-MTR-05 refuses a reused key without writing anything', async () => {
    const command = build({ existing: storedEvent({ requestFingerprint: 'b'.repeat(64) }) });
    steps = [];

    const failure = await capture(() => command.execute(apiCallRequest()));

    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    expect(steps).toEqual(['find']);
  });

  it('UT-MTR-05 performs the work only on the admitted path', async () => {
    const command = build({
      decision: {
        admitted: false,
        error: new ServiceError('PLAN_LIMIT_EXCEEDED', 'The allowance is exhausted.'),
      },
    });
    steps = [];

    const failure = await capture(() => command.execute(apiCallRequest()));

    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(steps).toEqual(['find', 'admit']);
  });

  it('counts the event on the money path', async () => {
    const increment = jest.fn();
    const command = build({ metrics: { increment } });

    await command.execute(apiCallRequest());

    expect(increment).toHaveBeenCalledWith('meter_events_total', { dimension: 'api_call' });
  });

  it('counts a refusal under its own reason', async () => {
    const increment = jest.fn();
    const command = build({
      metrics: { increment },
      decision: {
        admitted: false,
        error: new ServiceError('PLAN_LIMIT_EXCEEDED', 'The allowance is exhausted.'),
      },
    });

    await capture(() => command.execute(apiCallRequest()));

    expect(increment).toHaveBeenCalledWith('quota_refusals_total', {
      code: 'PLAN_LIMIT_EXCEEDED',
    });
  });

  it('UT-MTR-05 writes the event with the cost and the pricing version', async () => {
    const command = build();
    steps = [];

    const answer = await command.execute(apiCallRequest());

    expect(answer.status).toBe(201);
    expect(answer.replayed).toBe(false);
    expect(steps).toEqual([
      'find',
      'admit',
      'work',
      'subscription',
      'catalogue',
      'period',
      'write',
    ]);
  });

  it('UT-CST-08 takes the usage block from the authoritative period sum', async () => {
    const command = build({
      periodUsage: [{ dimension: 'api_call', quantity: 40, costNano: 80000000 }],
    });

    const answer = await command.execute(apiCallRequest());
    const body = JSON.parse(answer.body) as {
      usage: {
        apiCall: {
          used: number;
          limit: number;
          remaining: number;
          costNano: number;
          costUsd: string;
        };
        aiToken: {
          used: number;
          limit: number;
          remaining: number;
          costNano: number;
          costUsd: string;
        };
      };
    };

                                                                                                
    expect(body.usage.apiCall.used).toBe(41);
    expect(body.usage.apiCall.costNano).toBe(82000000);
    expect(body.usage.apiCall.limit).toBe(1000);
    expect(body.usage.apiCall.remaining).toBe(959);
    expect(body.usage.apiCall.costUsd).toBe('0.082000');
  });

  it('UT-CST-08 counts the event just written when the period holds nothing yet', async () => {
    const command = build();

    const answer = await command.execute(apiCallRequest());
    const body = JSON.parse(answer.body) as {
      usage: { apiCall: { used: number; costNano: number; remaining: number } };
    };

    expect(body.usage.apiCall.used).toBe(1);
    expect(body.usage.apiCall.costNano).toBe(2000000);
    expect(body.usage.apiCall.remaining).toBe(999);
  });

  it('UT-CST-08 reports the dimension the request did not touch as zero', async () => {
    const command = build();

    const answer = await command.execute(apiCallRequest());
    const body = JSON.parse(answer.body) as {
      usage: {
        aiToken: {
          used: number;
          limit: number;
          remaining: number;
          costNano: number;
          costUsd: string;
        };
      };
    };

    expect(body.usage.aiToken).toEqual({
      used: 0,
      limit: 100000,
      remaining: 100000,
      costNano: 0,
      costUsd: '0.000000',
    });
  });

  it('UT-CST-08 reports the event beside the usage block, in the contract shape', async () => {
    const command = build();

    const answer = await command.execute(apiCallRequest());
    const body = JSON.parse(answer.body) as Record<string, Record<string, unknown>>;

    expect(Object.keys(body)).toEqual(['usageEvent', 'usage']);
    expect(body['usageEvent']).toEqual({
      id: EVENT_ID,
      dimension: 'api_call',
      quantity: 1,
      costNano: 2000000,
      costUsd: '0.002000',
      periodStart: '2026-10-01T00:00:00.000Z',
      periodEnd: '2026-11-01T00:00:00.000Z',
      idempotencyKey: KEY,
      createdAt: '2026-10-12T09:14:22.118Z',
    });
  });
});

function apiCallRequest(): MeteringRequest {
  return {
    tenantId: TENANT,
    idempotencyKey: KEY,
    requestFingerprint: FINGERPRINT,
    billable: { kind: 'api_call' },
    work: () => {
      steps.push('work');
      return Promise.resolve({
        quantity: 1,
        detail: null,
        provider: 'internal',
        providerRequestId: null,
      } satisfies WorkOutcome);
    },
    price: (prices: PriceSet, outcome: WorkOutcome) => costApiCalls(outcome.quantity, prices),
    answer: (parts) => ({
      usageEvent: parts.usageEvent,
      usage: { apiCall: parts.usage.apiCall, aiToken: parts.usage.aiToken },
    }),
  };
}

function build(
  options: {
    existing?: UsageEvent;
    decision?: AdmissionOutcome;
    periodUsage?: { dimension: string; quantity: number; costNano: number }[];
    metrics?: { increment: jest.Mock };
  } = {},
): MeteringCommand {
  const ledger = {
    find: jest.fn(() => {
      steps.push('find');
      return Promise.resolve(options.existing);
    }),
    periodUsage: jest.fn(() => {
      steps.push('period');
      return Promise.resolve(options.periodUsage ?? []);
    }),
    record: jest.fn(
      (request: EventRequest, response: (identity: EventIdentity) => Record<string, unknown>) => {
        steps.push('write');
        const identity: EventIdentity = { id: EVENT_ID, createdAt: CREATED_AT };
        const snapshot = snapshotOf(response(identity));
        const event = storedEvent({
          costNano: request.costNano,
          pricingVersion: request.pricingVersion,
          responseSnapshot: snapshot,
        });
        return Promise.resolve({ outcome: 'inserted', event } satisfies WriteOutcome);
      },
    ),
  };

  const quota = {
    admit: jest.fn((): Promise<AdmissionOutcome> => {
      steps.push('admit');
      return Promise.resolve(options.decision ?? { admitted: true, overage: undefined });
    }),
  };

  const catalogue = {
    all: jest.fn(() => {
      steps.push('catalogue');
      return Promise.resolve([FREE]);
    }),
  };

  const alerts = {
    raise: jest.fn(() => {
      steps.push('alert');
      return Promise.resolve(true);
    }),
  };

  const client = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 1000,
  });
  jest.spyOn(client, 'query').mockImplementation((text: string) => {
    if (!text.startsWith('SELECT plan_code')) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    steps.push('subscription');
    return Promise.resolve({
      rows: [
        {
          plan_code: 'free',
          status: 'active',
          current_period_start: PERIOD_START,
          current_period_end: PERIOD_END,
        },
      ],
      rowCount: 1,
    });
  });

  const database = {
    transaction: <T>(work: (tx: Transaction) => Promise<T>): Promise<T> => work(TRANSACTION),
  };

  return new MeteringCommand(
    ledger,
    quota,
    catalogue,
    new ReadLayer(client),
    database,
    alerts,
    options.metrics,
  );
}

                                                                         
async function capture(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
    return undefined;
  } catch (error) {
    return error;
  }
}
