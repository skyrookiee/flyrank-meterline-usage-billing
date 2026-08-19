import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ProviderAdapter } from '../../src/ai/provider-adapter';
import { classifyProviderFault, providerFailureBody } from '../../src/ai/failure-taxonomy';
import type { ProviderFault, ProviderOutcome } from '../../src/ai/failure-taxonomy';
import { ERROR_CATALOGUE } from '../../src/errors/catalogue';
import type { ServiceConfiguration } from '../../src/config/configuration';

   
                                 
  
                                                                                             
                                                                   
   

const RESERVED = ['PROVIDER_TIMEOUT', 'PROVIDER_UNAVAILABLE', 'PROVIDER_ERROR'] as const;

function outcomeOf(fault: ProviderFault): ProviderOutcome {
  return classifyProviderFault(fault);
}

describe('the provider failure taxonomy', () => {
  it('UT-AIG-12 makes a timeout a 504 with the timeout cause', () => {
    const outcome = outcomeOf({ kind: 'timeout' });

    expect(outcome.cause).toBe('timeout');
    expect(outcome.status).toBe(504);
    expect(outcome.code).toBe('PROVIDER_TIMEOUT');
    expect(outcome.providerStatus).toBeNull();
  });

  it('UT-AIG-12 makes every connection-level failure an unavailability', () => {
    for (const kind of ['refused', 'unresolvable', 'handshake'] as const) {
      const outcome = outcomeOf({ kind });

      expect(outcome.cause).toBe('unavailable');
      expect(outcome.status).toBe(503);
      expect(outcome.code).toBe('PROVIDER_UNAVAILABLE');
      expect(outcome.providerStatus).toBeNull();
    }
  });

  it('UT-AIG-12 makes a rate limit an unavailability and every other status an error', () => {
    const expectations = [
      { status: 401, cause: 'error', http: 502 },
      { status: 403, cause: 'error', http: 502 },
      { status: 400, cause: 'error', http: 502 },
      { status: 404, cause: 'error', http: 502 },
      { status: 501, cause: 'error', http: 502 },
      { status: 429, cause: 'unavailable', http: 503 },
      { status: 500, cause: 'error', http: 502 },
      { status: 503, cause: 'error', http: 502 },
    ] as const;

    for (const expectation of expectations) {
      const outcome = outcomeOf({ kind: 'status', status: expectation.status });

      expect(outcome.cause).toBe(expectation.cause);
      expect(outcome.status).toBe(expectation.http);
      expect(outcome.providerStatus).toBe(expectation.status);
    }
  });

  it('UT-AIG-12 recognises the provider error envelopes it knows', () => {
    const envelopes = [
      { text: 'request_timeout', cause: 'timeout', http: 504 },
      { text: 'rate_limit_exceeded', cause: 'unavailable', http: 503 },
      { text: 'invalid_api_key', cause: 'error', http: 502 },
      { text: 'insufficient_quota', cause: 'error', http: 502 },
      { text: 'context_length_exceeded', cause: 'error', http: 502 },
      { text: 'invalid_request_error', cause: 'error', http: 502 },
    ] as const;

    for (const envelope of envelopes) {
      const outcome = outcomeOf({
        kind: 'envelope',
        status: 400,
        envelope: envelope.text,
      });

      expect(outcome.cause).toBe(envelope.cause);
      expect(outcome.status).toBe(envelope.http);
      expect(outcome.providerStatus).toBe(400);
    }
  });

  it('UT-AIG-12 treats an envelope it does not know as an error', () => {
    const outcome = outcomeOf({
      kind: 'envelope',
      status: 400,
      envelope: 'something_the_service_has_never_heard_of',
    });

    expect(outcome.cause).toBe('error');
    expect(outcome.status).toBe(502);
    expect(outcome.code).toBe('PROVIDER_ERROR');
  });

  it('UT-AIG-12 makes every unusable answer an error', () => {
    const reasons = [
      'no-content',
      'over-size-cap',
      'truncated',
      'unrecognised-answer',
      'inconsistent-report',
    ];

    for (const reason of reasons) {
      const outcome = outcomeOf({ kind: 'unusable', reason });

      expect(outcome.cause).toBe('error');
      expect(outcome.status).toBe(502);
      expect(outcome.code).toBe('PROVIDER_ERROR');
    }
  });

  it('UT-AIG-12 never produces a bare server error or an unreserved code', () => {
    const faults: ProviderFault[] = [
      { kind: 'timeout' },
      { kind: 'refused' },
      { kind: 'unresolvable' },
      { kind: 'handshake' },
      { kind: 'status', status: 401 },
      { kind: 'status', status: 429 },
      { kind: 'status', status: 500 },
      { kind: 'envelope', status: 400, envelope: 'request_timeout' },
      { kind: 'unusable', reason: 'no-content' },
    ];

    for (const fault of faults) {
      const outcome = outcomeOf(fault);

      expect(outcome.status).not.toBe(500);
      expect(outcome.status).toBeGreaterThanOrEqual(502);
      expect(RESERVED).toContain(outcome.code);
      expect(ERROR_CATALOGUE[outcome.code]).toBe(outcome.status);
    }
  });

  it('UT-AIG-12 builds a body that says only what is safe', () => {
    const outcome = outcomeOf({ kind: 'status', status: 429 });

    const body = providerFailureBody(outcome, 'req-0001');

    expect(body.error.code).toBe('PROVIDER_UNAVAILABLE');
    expect(body.error.requestId).toBe('req-0001');
    expect(body.error.message.length).toBeGreaterThan(0);
    expect(body.error.details?.cause).toBe('unavailable');
    expect(body.error.details?.providerStatus).toBe(429);
    expect(JSON.stringify(body)).not.toContain('Bearer');
    expect(JSON.stringify(body)).not.toContain('stack');
    expect(JSON.stringify(body)).not.toContain('payload');
  });

  it('UT-AIG-12 leaves the provider status out when there was none', () => {
    const outcome = outcomeOf({ kind: 'timeout' });

    const body = providerFailureBody(outcome, 'req-0001');

    expect(body.error.details?.providerStatus).toBeUndefined();
    expect(body.error.details?.cause).toBe('timeout');
  });

  it('UT-AIG-12 aborts a call that exceeds the deadline', async () => {
    const server = createServer((_incoming, outgoing) => {
                                                                                               
      setTimeout(() => {
        outgoing.writeHead(200, { 'Content-Type': 'application/json' });
        outgoing.end(JSON.stringify({ id: 'resp-late', model: 'MiniMax-M3.1-Flash' }));
      }, 2000);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const port = (server.address() as AddressInfo).port;

    try {
      const adapter = new ProviderAdapter(
        configurationOf(`http://127.0.0.1:${port}`),
        (): null => null,
      );

      const started = Date.now();
      const outcome = await adapter.complete({
        tenantId: '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a',
        requestId: 'req-timeout',
        messages: [
          { role: 'system', content: 'instruction' },
          { role: 'user', content: 'question' },
        ],
        maxOutputTokens: 4000,
        reasoningEffort: 'xhigh',
        timeoutMs: 250,
      });
      const elapsed = Date.now() - started;

      expect(outcome.ok).toBe(false);
      if (outcome.ok) {
        return;
      }
      expect(outcome.failure.kind).toBe('timeout');
      expect(elapsed).toBeLessThan(2000);
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  });

  it('UT-AIG-12 reports a provider that cannot be reached', async () => {
    const server = createServer(() => undefined);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const port = (server.address() as AddressInfo).port;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });

    const adapter = new ProviderAdapter(
      configurationOf(`http://127.0.0.1:${port}`),
      (): null => null,
    );

    const outcome = await adapter.complete({
      tenantId: '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a',
      requestId: 'req-refused',
      messages: [
        { role: 'system', content: 'instruction' },
        { role: 'user', content: 'question' },
      ],
      maxOutputTokens: 4000,
      reasoningEffort: 'xhigh',
      timeoutMs: 2000,
    });

    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      return;
    }
    expect(outcome.failure.kind).toBe('unavailable');
  });
});

                                                       
function configurationOf(baseUrl: string): ServiceConfiguration {
  return {
    openaiBaseUrl: baseUrl,
    openaiApiKey: { value: () => 'meterline-test-provider-key-value-0001' },
    openaiModel: 'MiniMax-M3.1-Flash',
    openaiReasoningEffort: 'xhigh',
    maxOutputTokens: 4000,
    aiTransport: 'responses',
    aiTimeoutMs: 2000,
    aiMaxConcurrencyPerTenant: 2,
    aiMaxPromptChars: 8000,
  } as ServiceConfiguration;
}
