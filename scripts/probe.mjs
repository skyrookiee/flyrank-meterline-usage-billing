#!/usr/bin/env node
   
                                                          
  
                                                                                      
                                                                                
  
                  
                                                                
  
                                                                                     
                                                                                       
   

import { createHmac } from 'node:crypto';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};

const BASE = (option('--base-url', process.env.PROBE_BASE_URL) ?? 'http://127.0.0.1:32180').replace(
  /\/+$/,
  '',
);
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? '';
const ONLY = option('--only', undefined);
const PASSWORD = 'correct horse battery staple';
const results = [];

function selected(number) {
  return ONLY === undefined || String(number) === String(ONLY);
}

async function call(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, options);
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: response.status, body, text };
}

async function register(name) {
  const email = `probe-${name}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@example.com`;
  const answer = await call('/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, tenantName: `Probe ${name}` }),
  });
  if (answer.status !== 201) {
    throw new Error(`registration answered ${answer.status}: ${answer.text.slice(0, 200)}`);
  }
  return {
    Authorization: `Bearer ${answer.body.accessToken}`,
    tenantId: answer.body.tenant.id,
  };
}

async function meter(auth, key) {
  return call('/v1/meter', {
    method: 'POST',
    headers: { ...auth, 'Idempotency-Key': key, 'Content-Type': 'application/json' },
    body: '{}',
  });
}

async function usage(auth) {
  return (await call('/v1/usage', { headers: auth })).body;
}

function signed(payload) {
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify(payload);
  const digest = createHmac('sha256', WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');
  return { body, header: `t=${timestamp},v1=${digest}` };
}

async function deliver(event) {
  const { body, header } = signed(event);
  return call('/v1/webhooks/stripe', {
    method: 'POST',
    headers: { 'Stripe-Signature': header, 'Content-Type': 'application/json' },
    body,
  });
}

function record(number, name, passed, detail) {
  results.push({ number, name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  probe ${number}  ${name}`);
  if (!passed) {
    console.log(`      ${detail}`);
  }
}

async function probe1() {
  const auth = await register('one');
  const first = await meter(auth, 'probe-1');
  const second = await meter(auth, 'probe-1');
  const position = await usage(auth);
  const passed =
    first.status === 201 &&
    second.status === 201 &&
    first.text === second.text &&
    position.dimensions.apiCall.used === 1;
  record(
    1,
    'the same request twice records one event and mirrors the first answer',
    passed,
    `${first.status}/${second.status}, same body ${first.text === second.text}, used ${position.dimensions.apiCall.used}`,
  );
}

async function probe2() {
  const auth = await register('two');
  const plans = (await call('/v1/plans')).body;
  const limit = Number(plans.plans.find((plan) => plan.code === 'free').monthlyApiCallLimit);

  for (let index = 0; index < limit; index += 1) {
    const answer = await meter(auth, `probe-2-${index}`);
    if (answer.status !== 201) {
      record(2, 'the boundary is honest', false, `fill call ${index} answered ${answer.status}`);
      return;
    }
  }

  const position = await usage(auth);
  const over = await meter(auth, 'probe-2-over');
  const refusal = over.body?.error;
  const passed =
    position.dimensions.apiCall.used === limit &&
    (over.status === 402 || over.status === 429) &&
    typeof refusal?.message === 'string' &&
    refusal.message.length > 0;
  record(
    2,
    'the boundary is admitted and the next request is refused with a clear message',
    passed,
    `used ${position.dimensions.apiCall.used}/${limit}, next ${over.status} ${JSON.stringify(refusal ?? {}).slice(0, 160)}`,
  );
}

async function probe3() {
  if (WEBHOOK_SECRET === '') {
    record(
      3,
      'checkout flips the plan through a signed event',
      false,
      'STRIPE_WEBHOOK_SECRET is empty',
    );
    return;
  }

  const auth = await register('three');
  const before = await usage(auth);
  const checkout = await call('/v1/billing/checkout', {
    method: 'POST',
    headers: { ...auth, 'Idempotency-Key': 'probe-3', 'Content-Type': 'application/json' },
    body: JSON.stringify({ planCode: 'pro' }),
  });
  if (checkout.status !== 201) {
    record(
      3,
      'checkout flips the plan through a signed event',
      false,
      `checkout answered ${checkout.status}`,
    );
    return;
  }

  const event = {
    id: `evt_probe3_${Date.now()}`,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: checkout.body.sessionId,
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        customer: 'cus_probe_3',
        subscription: 'sub_probe_3',
        client_reference_id: null,
        metadata: { tenantId: auth.tenantId, planCode: 'pro' },
      },
    },
  };

  const delivered = await deliver(event);
  const after = await usage(auth);
  const passed =
    before.plan.code === 'free' &&
    delivered.status === 200 &&
    delivered.body.outcome === 'applied' &&
    after.plan.code === 'pro' &&
    after.dimensions.apiCall.limit === 50000;
  record(
    3,
    'checkout flips Free to Pro through a signed event',
    passed,
    `${delivered.status} ${JSON.stringify(delivered.body).slice(0, 120)}, plan ${before.plan.code} -> ${after.plan.code}, limit ${after.dimensions.apiCall.limit}`,
  );
}

async function probe4() {
  if (WEBHOOK_SECRET === '') {
    record(
      4,
      'a forged event is refused and a replay is processed once',
      false,
      'STRIPE_WEBHOOK_SECRET is empty',
    );
    return;
  }

  const forged = await call('/v1/webhooks/stripe', {
    method: 'POST',
    headers: { 'Stripe-Signature': 't=1,v1=deadbeef', 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'evt_forged', type: 'checkout.session.completed' }),
  });

  const auth = await register('four');
  const checkout = await call('/v1/billing/checkout', {
    method: 'POST',
    headers: { ...auth, 'Idempotency-Key': 'probe-4', 'Content-Type': 'application/json' },
    body: JSON.stringify({ planCode: 'pro' }),
  });
  const event = {
    id: `evt_probe4_${Date.now()}`,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: checkout.body.sessionId,
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        customer: 'cus_probe_4',
        subscription: 'sub_probe_4',
        client_reference_id: null,
        metadata: { tenantId: auth.tenantId, planCode: 'pro' },
      },
    },
  };

  const first = await deliver(event);
  const second = await deliver(event);
  const passed =
    forged.status === 400 &&
    first.status === 200 &&
    first.body.outcome === 'applied' &&
    second.status === 200 &&
    second.body.outcome === 'duplicate';
  record(
    4,
    'a forged event is refused and a replay is processed once',
    passed,
    `forged ${forged.status}, first ${first.body.outcome}, replay ${second.body.outcome}`,
  );
}

async function probe5() {
  const auth = await register('five');
  await meter(auth, 'probe-5');
  const plans = (await call('/v1/plans')).body;
  const free = plans.plans.find((plan) => plan.code === 'free');
  const price = Number(free.pricing.apiCallNano);
  const report = await usage(auth);
  const expected = Number(report.dimensions.apiCall.used) * price;
  const passed =
    Number(report.totals.costNano) === expected && String(report.schemaVersion).startsWith('3.');
  record(
    5,
    'the report matches the pinned constants exactly',
    passed,
    `used ${report.dimensions.apiCall.used} x ${price} = ${expected}, report ${report.totals.costNano}, schema ${report.schemaVersion}`,
  );
}

async function load() {
  const auth = await register('load');
  const responses = await Promise.all(
    Array.from({ length: 10 }, () =>
      call('/v1/meter', {
        method: 'POST',
        headers: { ...auth, 'Idempotency-Key': 'load-one-key', 'Content-Type': 'application/json' },
        body: '{}',
      }),
    ),
  );
  const position = await usage(auth);
  console.log('10 parallel, one key: statuses', responses.map((item) => item.status).join(','));
  console.log('10 parallel, one key: distinct bodies', new Set(responses.map((item) => item.text)).size);
  console.log('10 parallel, one key: events', position.dimensions.apiCall.used);

  const race = await register('load-race');
  for (let index = 0; index < 999; index += 1) {
    await meter(race, `load-fill-${index}`);
  }
  const pair = await Promise.all([
    meter(race, 'load-last-1'),
    meter(race, 'load-last-2'),
  ]);
  const after = await usage(race);
  console.log('boundary race: statuses', pair.map((item) => item.status).join(','));
  console.log('boundary race: used after', after.dimensions.apiCall.used);
}

async function main() {
  console.log(`the probes against ${BASE}`);
  if (args.includes('--load')) {
    await load();
    return;
  }
  if (selected(1)) await probe1();
  if (selected(2)) await probe2();
  if (selected(3)) await probe3();
  if (selected(4)) await probe4();
  if (selected(5)) await probe5();

  const failed = results.filter((result) => !result.passed);
  if (failed.length > 0) {
    console.log(`\n${failed.length} of ${results.length} probes failed`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nall ${results.length} probes passed`);
}

main().catch((error) => {
  console.error(
    `the probes could not run: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
