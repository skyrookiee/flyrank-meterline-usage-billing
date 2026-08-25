import { runPhases } from '../../src/startup/phases';
import type { PhaseOutcome } from '../../src/startup/phases';
import { ReadinessTimeout, waitForDatabase } from '../../src/startup/readiness';

                                                                             
function fakeClock(): { now: () => number; sleep: (ms: number) => Promise<void> } {
  let current = 0;
  return {
    now: () => current,
    sleep: (ms: number) => {
      current += ms;
      return Promise.resolve();
    },
  };
}

describe('the readiness wait', () => {
  it('UT-CNT-03 retries until the database accepts connections', async () => {
    const clock = fakeClock();
    const probe = jest
      .fn<Promise<boolean>, []>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const attempts = await waitForDatabase({
      deadlineMs: 60_000,
      delayMs: 500,
      probe,
      now: clock.now,
      sleep: clock.sleep,
    });

    expect(attempts).toBe(3);
    expect(probe).toHaveBeenCalledTimes(3);
  });

  it('UT-CNT-03 gives up at its deadline and reports the failure', async () => {
    const clock = fakeClock();
    const probe = jest.fn<Promise<boolean>, []>().mockResolvedValue(false);

    await expect(
      waitForDatabase({
        deadlineMs: 60_000,
        delayMs: 500,
        probe,
        now: clock.now,
        sleep: clock.sleep,
      }),
    ).rejects.toThrow(ReadinessTimeout);
  });

  it('UT-CNT-03 never enters the schema phase when the database does not become ready', async () => {
    const clock = fakeClock();
    const schema = jest.fn<Promise<PhaseOutcome>, []>().mockResolvedValue({ outcome: 'applied' });

    await expect(
      runPhases(
        [
          {
            name: 'readiness',
            run: async () => {
              await waitForDatabase({
                deadlineMs: 60_000,
                delayMs: 500,
                probe: () => Promise.resolve(false),
                now: clock.now,
                sleep: clock.sleep,
              });
              return { outcome: 'ready' };
            },
          },
          { name: 'schema', run: schema },
        ],
        () => undefined,
      ),
    ).rejects.toThrow(/readiness/);

    expect(schema).not.toHaveBeenCalled();
  });
});
