import { terminate } from '../../src/startup/termination';
import type { TerminationPlan } from '../../src/startup/termination';

                                                              
function recordingPlan(drain: () => Promise<number | null>): {
  plan: TerminationPlan;
  order: string[];
} {
  const order: string[] = [];
  return {
    order,
    plan: {
      stopAcceptingRequests: () => {
        order.push('stopAcceptingRequests');
      },
      drain: () => {
        order.push('drain');
        return drain();
      },
      closeDatabasePool: () => {
        order.push('closeDatabasePool');
      },
      stopDatabase: () => {
        order.push('stopDatabase');
      },
      exit: (code: number) => {
        order.push(`exit:${code}`);
      },
    },
  };
}

describe('the termination sequence', () => {
  it('UT-CNT-02 stops the requests, drains, closes the pool and stops the database, in that order', async () => {
    const { plan, order } = recordingPlan(() => Promise.resolve(0));

    await terminate(plan);

    expect(order).toEqual([
      'stopAcceptingRequests',
      'drain',
      'closeDatabasePool',
      'stopDatabase',
      'exit:0',
    ]);
  });

  it('UT-CNT-02 stops the database even when the drain overruns its deadline', async () => {
    const { plan, order } = recordingPlan(() => Promise.resolve(null));

    await terminate(plan);

    expect(order).toEqual([
      'stopAcceptingRequests',
      'drain',
      'closeDatabasePool',
      'stopDatabase',
      'exit:1',
    ]);
  });

  it('UT-CNT-02 exits with the status the application reported', async () => {
    const { plan, order } = recordingPlan(() => Promise.resolve(3));

    await terminate(plan);

    expect(order[order.length - 1]).toBe('exit:3');
  });
});
