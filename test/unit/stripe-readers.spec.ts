import {
  hasMoreOf,
  lastIdentifierOf,
  readPortalSession,
  readStripeSession,
  readStripeSubscription,
  readStripeSubscriptionList,
} from '../../src/payments/stripe-readers';

   
                                    
  
                                                                                          
                                                                                       
                                                                                      
                          
   
describe("the provider's own answers, read", () => {
  it('UT-PAY-02 reads a checkout session', () => {
    const read = readStripeSession({
      id: 'cs_123',
      url: 'https://checkout.stripe.test/c/pay/cs_123',
      customer: 'cus_123',
    });

    console.log('the session', read);

    expect('session' in read).toBe(true);
    if (!('session' in read)) {
      return;
    }
    expect(read.session.sessionId).toBe('cs_123');
    expect(read.session.url).toBe('https://checkout.stripe.test/c/pay/cs_123');
    expect(read.session.customerId).toBe('cus_123');
  });

  it('UT-PAY-02 refuses a session that carries no URL', () => {
    const read = readStripeSession({ id: 'cs_123' });

    console.log('the refusal', read);

    expect('fault' in read).toBe(true);
    if (!('fault' in read)) {
      return;
    }
    expect(read.fault.field).toBe('url');
  });

  it('UT-PAY-02 reads a subscription with its price inside its items', () => {
    const read = readStripeSubscription({
      id: 'sub_123',
      customer: 'cus_123',
      status: 'active',
      current_period_start: 1_700_000_000,
      current_period_end: 1_702_592_000,
      cancel_at_period_end: false,
      items: { object: 'list', data: [{ id: 'si_1', price: { id: 'price_pro' } }] },
      metadata: { tenantId: 'tenant-1', planCode: 'pro' },
    });

    console.log('the subscription', read);

    expect('subscription' in read).toBe(true);
    if (!('subscription' in read)) {
      return;
    }
    expect(read.subscription.subscriptionId).toBe('sub_123');
    expect(read.subscription.planCode).toBe('pro');
    expect(read.subscription.status).toBe('active');
    expect(read.subscription.periodStart).toBe('2023-11-14T22:13:20.000Z');
    expect(read.subscription.periodEnd).toBe('2023-12-14T22:13:20.000Z');
    expect(read.subscription.cancelled).toBe(false);
  });

  it('UT-PAY-02 reads the period from the first item when the subscription does not carry it', () => {
    const read = readStripeSubscription({
      id: 'sub_123',
      customer: 'cus_123',
      status: 'active',
      items: {
        object: 'list',
        data: [
          {
            id: 'si_1',
            price: { id: 'price_pro' },
            current_period_start: 1_700_000_000,
            current_period_end: 1_702_592_000,
          },
        ],
      },
      metadata: { planCode: 'pro' },
    });

    console.log('the subscription', read);

    expect('subscription' in read).toBe(true);
    if (!('subscription' in read)) {
      return;
    }
    expect(read.subscription.periodStart).toBe('2023-11-14T22:13:20.000Z');
    expect(read.subscription.periodEnd).toBe('2023-12-14T22:13:20.000Z');
  });

  it('UT-PAY-02 refuses a subscription that carries no plan', () => {
    const read = readStripeSubscription({
      id: 'sub_123',
      customer: 'cus_123',
      status: 'active',
      metadata: {},
    });

    console.log('the refusal', read);

    expect('fault' in read).toBe(true);
    if (!('fault' in read)) {
      return;
    }
    expect(read.fault.field).toBe('planCode');
  });

  it('UT-PAY-02 reads a list and the page that follows it', () => {
    const payload = {
      object: 'list',
      has_more: true,
      data: [
        {
          id: 'sub_1',
          customer: 'cus_1',
          status: 'active',
          metadata: { planCode: 'pro' },
        },
        {
          id: 'sub_2',
          customer: 'cus_2',
          status: 'active',
          metadata: { planCode: 'pro' },
        },
      ],
    };

    const read = readStripeSubscriptionList(payload);

    console.log('the list', read);

    expect('subscriptions' in read).toBe(true);
    if (!('subscriptions' in read)) {
      return;
    }
    expect(read.subscriptions).toHaveLength(2);
    expect(hasMoreOf(payload)).toBe(true);
    expect(lastIdentifierOf(payload)).toBe('sub_2');
  });

  it('UT-PAY-02 reads a portal session', () => {
    const read = readPortalSession({
      id: 'bps_1',
      url: 'https://billing.stripe.test/session/bps_1',
    });

    console.log('the portal session', read);

    expect('url' in read).toBe(true);
    if (!('url' in read)) {
      return;
    }
    expect(read.url).toBe('https://billing.stripe.test/session/bps_1');
  });
});
