import { compareViews, viewOfLocal, viewOfProvider } from '../../src/jobs/reconciliation';
import type { LocalSubscription, SubscriptionView } from '../../src/jobs/reconciliation';
import type { ProviderSubscription } from '../../src/payments/payment-port';

   
                                                      
  
                                                                                                
                                                                                             
                                                                                               
                        
   

const TENANT = '11111111-1111-4111-8111-111111111111';

const PERIOD_START = '2026-10-01T00:00:00.000Z';
const PERIOD_END = '2026-11-01T00:00:00.000Z';

                                                                       
function view(overrides: Partial<SubscriptionView> = {}): SubscriptionView {
  return {
    planCode: 'pro',
    status: 'active',
    currentPeriodStart: PERIOD_START,
    currentPeriodEnd: PERIOD_END,
    cancelAtPeriodEnd: false,
    ...overrides,
  };
}

function local(overrides: Partial<LocalSubscription> = {}): LocalSubscription {
  return {
    tenantId: TENANT,
    providerCustomerId: 'cus_meterline_double_0001',
    providerSubscriptionId: 'sub_meterline_double_0001',
    planCode: 'pro',
    status: 'active',
    periodStart: new Date(PERIOD_START),
    periodEnd: new Date(PERIOD_END),
    cancelAtPeriodEnd: false,
    ...overrides,
  };
}

                                                         
function provider(overrides: Partial<ProviderSubscription> = {}): ProviderSubscription {
  return {
    subscriptionId: 'sub_meterline_double_0001',
    customerId: 'cus_meterline_double_0001',
    planCode: 'pro',
    status: 'active',
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    cancelled: false,
    ...overrides,
  };
}

describe('the reconciliation comparison', () => {
  it('UT-JOB-04 finds no drift when the two views agree', () => {
    expect(compareViews(view(), view())).toBeNull();
  });

  it('UT-JOB-04 finds a drift in the plan', () => {
    const drift = compareViews(view(), view({ planCode: 'free' }));

    expect(drift?.type).toBe('plan_mismatch');
    expect(drift?.field).toBe('planCode');
    expect(drift?.differences).toEqual(['planCode']);
  });

  it('UT-JOB-04 finds a drift in the status', () => {
    const drift = compareViews(view(), view({ status: 'past_due' }));

    expect(drift?.type).toBe('status_mismatch');
    expect(drift?.field).toBe('status');
    expect(drift?.differences).toEqual(['status']);
  });

  it('UT-JOB-04 finds a drift in the period bounds', () => {
    const drift = compareViews(view(), view({ currentPeriodEnd: '2026-12-01T00:00:00.000Z' }));

    expect(drift?.type).toBe('period_mismatch');
    expect(drift?.field).toBe('currentPeriodEnd');
    expect(drift?.differences).toEqual(['currentPeriodEnd']);
  });

  it('UT-JOB-04 finds a drift in the cancellation flag', () => {
    const drift = compareViews(view(), view({ cancelAtPeriodEnd: true }));

    expect(drift?.type).toBe('cancellation_mismatch');
    expect(drift?.field).toBe('cancelAtPeriodEnd');
    expect(drift?.differences).toEqual(['cancelAtPeriodEnd']);
  });

  it('UT-JOB-04 names the plan above the status, the period and the cancellation', () => {
    const drift = compareViews(
      view(),
      view({
        planCode: 'free',
        status: 'past_due',
        currentPeriodEnd: '2026-12-01T00:00:00.000Z',
        cancelAtPeriodEnd: true,
      }),
    );

    expect(drift?.type).toBe('plan_mismatch');
    expect(drift?.field).toBe('planCode');
  });

  it('UT-JOB-04 names the status above the period and the cancellation', () => {
    const drift = compareViews(
      view(),
      view({
        status: 'past_due',
        currentPeriodEnd: '2026-12-01T00:00:00.000Z',
        cancelAtPeriodEnd: true,
      }),
    );

    expect(drift?.type).toBe('status_mismatch');
    expect(drift?.field).toBe('status');
  });

  it('UT-JOB-04 names the period above the cancellation', () => {
    const drift = compareViews(
      view(),
      view({ currentPeriodEnd: '2026-12-01T00:00:00.000Z', cancelAtPeriodEnd: true }),
    );

    expect(drift?.type).toBe('period_mismatch');
    expect(drift?.field).toBe('currentPeriodEnd');
  });

  it('UT-JOB-04 carries the whole compared view in both documents', () => {
    const drift = compareViews(view(), view({ status: 'past_due' }));

    expect(drift?.expected).toEqual({
      planCode: 'pro',
      status: 'active',
      currentPeriodStart: PERIOD_START,
      currentPeriodEnd: PERIOD_END,
      cancelAtPeriodEnd: false,
      differences: ['status'],
    });
    expect(drift?.actual).toEqual({
      planCode: 'pro',
      status: 'past_due',
      currentPeriodStart: PERIOD_START,
      currentPeriodEnd: PERIOD_END,
      cancelAtPeriodEnd: false,
      differences: ['status'],
    });
  });

  it('UT-JOB-04 names every differing field inside the documents', () => {
    const drift = compareViews(
      view(),
      view({ planCode: 'free', status: 'past_due', cancelAtPeriodEnd: true }),
    );

    expect(drift?.expected.differences).toEqual(['planCode', 'status', 'cancelAtPeriodEnd']);
    expect(drift?.actual.differences).toEqual(['planCode', 'status', 'cancelAtPeriodEnd']);
  });

  it('UT-JOB-04 finds a drift when the provider holds no period and the mirror does', () => {
    const drift = compareViews(view(), view({ currentPeriodStart: null, currentPeriodEnd: null }));

    expect(drift?.type).toBe('period_mismatch');
    expect(drift?.differences).toEqual(['currentPeriodStart', 'currentPeriodEnd']);
  });

  it('UT-JOB-04 compares the period at the precision the provider states it', () => {
    const drift = compareViews(
      view({ currentPeriodStart: '2026-10-01T00:00:00.594Z' }),
      view({ currentPeriodStart: '2026-10-01T00:00:00.000Z' }),
    );

    expect(drift).toBeNull();
  });
});

describe('the two views, as they are read', () => {
  it('UT-JOB-04 reads the provider view in the service vocabulary', () => {
    expect(
      viewOfProvider(provider({ planCode: 'free', status: 'past_due', cancelled: true })),
    ).toEqual({
      planCode: 'free',
      status: 'past_due',
      currentPeriodStart: '2026-10-01T00:00:00.000Z',
      currentPeriodEnd: '2026-11-01T00:00:00.000Z',
      cancelAtPeriodEnd: true,
    });
  });

  it('UT-JOB-04 reads the local mirror in the same vocabulary', () => {
    expect(viewOfLocal(local({ status: 'canceled' }))).toEqual({
      planCode: 'pro',
      status: 'canceled',
      currentPeriodStart: PERIOD_START,
      currentPeriodEnd: PERIOD_END,
      cancelAtPeriodEnd: false,
    });
  });

  it('UT-JOB-04 reads a period the provider does not hold as no period', () => {
    expect(
      viewOfProvider(provider({ periodStart: null, periodEnd: null })).currentPeriodStart,
    ).toBeNull();
  });
});
