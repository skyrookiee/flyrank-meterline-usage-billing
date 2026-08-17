import { watchReadiness } from '../../src/startup/health-watchdog';

describe('the health watchdog', () => {
  it('ends the container after the budget of consecutive failures', async () => {
    const ended = jest.fn();

    await watchReadiness({
      intervalMs: 1_000,
      budget: 3,
      probe: () => Promise.resolve(false),
      sleep: () => Promise.resolve(),
      stopping: () => false,
      onUnhealthy: () => {
        ended();
        return Promise.resolve();
      },
    });

    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('forgets an earlier failure when the application answers again', async () => {
    const answers = [false, false, true, false, false, false];
    let asked = 0;
    const ended = jest.fn();

    await watchReadiness({
      intervalMs: 1_000,
      budget: 3,
      probe: () => Promise.resolve(answers[asked++] ?? true),
      sleep: () => Promise.resolve(),
      stopping: () => false,
      onUnhealthy: () => {
        ended();
        return Promise.resolve();
      },
    });

    expect(asked).toBe(6);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('does not end a container that answers', async () => {
    let stopping = false;
    let asked = 0;

    await watchReadiness({
      intervalMs: 1_000,
      budget: 2,
      probe: () => {
        asked += 1;
        if (asked === 3) {
          stopping = true;
        }
        return Promise.resolve(true);
      },
      sleep: () => Promise.resolve(),
      stopping: () => stopping,
      onUnhealthy: () => Promise.reject(new Error('the container should not have been ended')),
    });

    expect(asked).toBe(3);
  });

  it('does not ask anything once the container is on its way out', async () => {
    const probe = jest.fn(() => Promise.resolve(true));

    await watchReadiness({
      intervalMs: 1_000,
      budget: 2,
      probe,
      sleep: () => Promise.resolve(),
      stopping: () => true,
      onUnhealthy: () => Promise.resolve(),
    });

    expect(probe).not.toHaveBeenCalled();
  });
});
