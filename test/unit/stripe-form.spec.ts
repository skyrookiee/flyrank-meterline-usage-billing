import { encodeStripeForm } from '../../src/payments/stripe-form';

   
                                         
  
                                                                                       
                                                                                        
                                                                               
   
describe('the form the payment provider expects', () => {
  it('UT-PAY-01 writes a flat field under its own name', () => {
    const form = encodeStripeForm({ mode: 'subscription' });

    expect(form.get('mode')).toBe('subscription');
    expect(form.toString()).toBe('mode=subscription');
  });

  it('UT-PAY-01 writes a nested field under its parent', () => {
    const form = encodeStripeForm({ metadata: { tenantId: 'tenant-1', planCode: 'pro' } });

    expect(form.get('metadata[tenantId]')).toBe('tenant-1');
    expect(form.get('metadata[planCode]')).toBe('pro');
    expect(form.get('metadata')).toBeNull();
  });

  it('UT-PAY-01 writes a list under its indexes', () => {
    const form = encodeStripeForm({
      line_items: [{ price: 'price_1', quantity: 1 }],
      subscription_data: { metadata: { tenantId: 'tenant-1' } },
    });

    expect(form.get('line_items[0][price]')).toBe('price_1');
    expect(form.get('line_items[0][quantity]')).toBe('1');
    expect(form.get('subscription_data[metadata][tenantId]')).toBe('tenant-1');
  });

  it('UT-PAY-01 writes a boolean as the provider reads it', () => {
    const form = encodeStripeForm({ cancel_at_period_end: true, live: false });

    expect(form.get('cancel_at_period_end')).toBe('true');
    expect(form.get('live')).toBe('false');
  });

  it('UT-PAY-01 writes nothing for a value the provider has no meaning for', () => {
    const form = encodeStripeForm({
      present: 'value',
      absent: undefined,
      empty: null,
      nested: { absent: null },
    });

    expect([...form.keys()]).toEqual(['present']);
  });

  it('UT-PAY-01 escapes a value that carries a space and an ampersand', () => {
    const form = encodeStripeForm({ success_url: 'https://example.test/billing?a=1&b=2' });

    expect(form.get('success_url')).toBe('https://example.test/billing?a=1&b=2');
    expect(form.toString()).toContain(
      'success_url=https%3A%2F%2Fexample.test%2Fbilling%3Fa%3D1%26b%3D2',
    );
  });
});
