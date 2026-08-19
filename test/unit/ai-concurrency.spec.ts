import { AiConcurrency } from '../../src/ai/concurrency';
import { ServiceError } from '../../src/errors/service-error';
import { captureLogLines, parseLogLines } from '../helpers/log-capture';

   
                                                     
  
                                                                                              
                                                                                            
   

const TENANT = '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a';
const OTHER_TENANT = '9a8b7c6d-5e4f-4a3b-8c9d-0e1f2a3b4c5d';

describe('the per-tenant concurrency cap', () => {
  it('admits a request below the limit and runs the work', async () => {
    const cap = new AiConcurrency(2);

    const answer = await cap.run(TENANT, () => Promise.resolve('answered'));

    expect(answer).toBe('answered');
    expect(cap.inFlight(TENANT)).toBe(0);
  });

  it('refuses the request that would pass the limit, before the work runs', async () => {
    const cap = new AiConcurrency(1);
    const held = heldWork();
    const running = cap.run(TENANT, () => held.open);
    await settle();

    let called = false;
    const failure = await failureOf(() =>
      cap.run(TENANT, async () => {
        called = true;
        await held.open;
      }),
    );

    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).code).toBe('AI_CONCURRENCY_LIMIT');
    expect(called).toBe(false);

    held.release();
    await running;
  });

  it('names the limit and the count the tenant holds in the refusal', async () => {
    const cap = new AiConcurrency(2);
    const held = heldWork();
    const first = cap.run(TENANT, () => held.open);
    const second = cap.run(TENANT, () => held.open);
    await settle();

    const failure = await failureOf(() => cap.run(TENANT, () => held.open));

    expect(failure).toBeInstanceOf(ServiceError);
    const error = failure as ServiceError;
    expect(error.message).toBe(
      'The tenant already holds the maximum number of AI requests in flight.',
    );
    expect(error.details).toEqual({ cause: 'concurrency-limit', limit: 2, used: 2 });
    expect(error.headers).toBeUndefined();

    held.release();
    await Promise.all([first, second]);
  });

  it('refuses at once rather than waiting for a slot', async () => {
    const cap = new AiConcurrency(1);
    const held = heldWork();
    let finished = false;
    const running = cap.run(TENANT, async () => {
      await held.open;
      finished = true;
    });
    await settle();

    await failureOf(() => cap.run(TENANT, () => held.open));

    expect(finished).toBe(false);

    held.release();
    await running;
  });

  it('releases the slot when the work answers', async () => {
    const cap = new AiConcurrency(1);
    const held = heldWork();
    const running = cap.run(TENANT, () => held.open);
    await settle();

    expect(cap.inFlight(TENANT)).toBe(1);

    held.release();
    await running;

    expect(cap.inFlight(TENANT)).toBe(0);
    await expect(cap.run(TENANT, () => Promise.resolve('answered'))).resolves.toBe('answered');
  });

  it('releases the slot when the work fails', async () => {
    const cap = new AiConcurrency(1);

    await expect(
      cap.run(TENANT, () => Promise.reject(new Error('the provider failed'))),
    ).rejects.toThrow('the provider failed');

    expect(cap.inFlight(TENANT)).toBe(0);
    await expect(cap.run(TENANT, () => Promise.resolve('answered'))).resolves.toBe('answered');
  });

  it('counts each tenant on its own', async () => {
    const cap = new AiConcurrency(1);
    const held = heldWork();
    const running = cap.run(TENANT, () => held.open);
    await settle();

    expect(cap.inFlight(TENANT)).toBe(1);
    expect(cap.inFlight(OTHER_TENANT)).toBe(0);
    await expect(cap.run(OTHER_TENANT, () => Promise.resolve('answered'))).resolves.toBe(
      'answered',
    );

    held.release();
    await running;
  });

  it('serialises a tenant whose limit is one', async () => {
    const cap = new AiConcurrency(1);
    const held = heldWork();
    const running = cap.run(TENANT, () => held.open);
    await settle();

    const failure = await failureOf(() => cap.run(TENANT, () => Promise.resolve('answered')));

    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).details).toMatchObject({ limit: 1, used: 1 });

    held.release();
    await running;
  });

  it('writes one line for the refusal, naming the tenant, the limit and the count', async () => {
    const capture = captureLogLines();
    try {
      const cap = new AiConcurrency(2);
      const held = heldWork();
      const first = cap.run(TENANT, () => held.open);
      const second = cap.run(TENANT, () => held.open);
      await settle();

      await failureOf(() => cap.run(TENANT, () => held.open));

      const lines = parseLogLines(capture.lines).filter((line) => line.event === 'ai.concurrency');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({
        level: 'info',
        event: 'ai.concurrency',
        tenantId: TENANT,
        limit: 2,
        inFlight: 2,
        outcome: 'refused',
      });

      held.release();
      await Promise.all([first, second]);
    } finally {
      capture.restore();
    }
  });
});

                                                            
function heldWork(): { readonly open: Promise<void>; readonly release: () => void } {
  let release = (): void => undefined;
  const open = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { open, release };
}

                                                                            
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10));
}

                                                                         
async function failureOf(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
    return undefined;
  } catch (error) {
    return error;
  }
}
