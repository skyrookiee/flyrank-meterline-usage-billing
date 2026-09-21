import { InProcessPaymentAdapter } from '../../src/payments/in-process-adapter';

   
                                       
  
                                                                                   
                                                                                         
                                                                         
   

const SESSION_REQUEST = {
  tenantId: 'tenant-1111',
  planCode: 'pro',
  priceId: '',
  successUrl: 'http://localhost:32180/billing/success',
  cancelUrl: 'http://localhost:32180/billing/cancel',
  idempotencyKey: 'checkout-1',
  metadata: {},
};

describe('the in-process payment adapter', () => {
  it('answers a checkout with the same session for the same request', async () => {
    const provider = new InProcessPaymentAdapter();

    const first = await provider.createCheckoutSession(SESSION_REQUEST);
    const second = await provider.createCheckoutSession(SESSION_REQUEST);

    expect(first.sessionId).toBe(second.sessionId);
    expect(first.url).toBe(second.url);
    expect(first.sessionId).toMatch(/^cs_meterline_/);
    expect(first.customerId).toMatch(/^cus_meterline_/);
  });

  it('names a different session when the tenant differs', async () => {
    const provider = new InProcessPaymentAdapter();

    const first = await provider.createCheckoutSession(SESSION_REQUEST);
    const second = await provider.createCheckoutSession({
      ...SESSION_REQUEST,
      tenantId: 'tenant-2222',
    });

    expect(first.sessionId).not.toBe(second.sessionId);
  });

  it('opens a portal without contacting anything', async () => {
    const provider = new InProcessPaymentAdapter();

    const session = await provider.createPortalSession({
      tenantId: 'tenant-1111',
      customerId: 'cus_meterline_local',
      returnUrl: 'http://localhost:32180/billing',
    });

    expect(session.sessionId).toMatch(/^bps_meterline_/);
    expect(session.url).toContain('/portal/');
  });

  it('reads and cancels a subscription it was told about', async () => {
    const provider = new InProcessPaymentAdapter();

    const read = await provider.readSubscription('sub_local_1');
    expect(read).not.toBeNull();
    expect(read?.subscriptionId).toBe('sub_local_1');
    expect(read?.cancelled).toBe(false);

    const cancelled = await provider.cancelSubscriptionAtPeriodEnd('sub_local_1');
    expect(cancelled.cancelled).toBe(true);
    expect((await provider.readSubscription('sub_local_1'))?.cancelled).toBe(true);
    expect((await provider.listSubscriptions()).map((item) => item.subscriptionId)).toEqual([
      'sub_local_1',
    ]);
  });
});
