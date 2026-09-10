import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import { correlationIdentifier, ProviderAdapter } from '../../src/ai/provider-adapter';
import type { ProviderUsageSection, UsageNormaliser } from '../../src/ai/provider-adapter';
import type { CompletionRequest } from '../../src/ai/provider-port';
import { captureLogLines, parseLogLines } from '../helpers/log-capture';

   
                                                                             
  
                                                                                            
                                                                                         
                             
   

const projectRoot = join(__dirname, '..', '..');

const CREDENTIAL = 'meterline-test-provider-key-value-0001';
const MODEL = 'MiniMax-M3.1-Flash';
const EFFORT = 'xhigh';
const CEILING = 4000;

interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly body: unknown;
}

interface Answer {
  readonly status: number;
  readonly payload: unknown;
}

interface StandIn {
  readonly baseUrl: string;
  readonly requests: RecordedRequest[];
  stop(): Promise<void>;
}

                                                                                      
async function startStandIn(answer: (request: RecordedRequest) => Answer): Promise<StandIn> {
  const requests: RecordedRequest[] = [];
  const server: Server = createServer((incoming, outgoing) => {
    const chunks: Buffer[] = [];
    incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
    incoming.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const recorded: RecordedRequest = {
        method: incoming.method ?? '',
        path: incoming.url ?? '',
        headers: incoming.headers,
        body: raw === '' ? undefined : (JSON.parse(raw) as unknown),
      };
      requests.push(recorded);
      const reply = answer(recorded);
      outgoing.writeHead(reply.status, { 'Content-Type': 'application/json' });
      outgoing.end(JSON.stringify(reply.payload));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

                                                                   
function configurationOf(baseUrl: string, transport?: string): ServiceConfiguration {
  const environment: NodeJS.ProcessEnv = {
    JWT_SECRET: 'meterline-test-signing-secret-value-0001',
    STRIPE_PROTOCOL: 'http',
    PAYMENT_PROVIDER: 'mock',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
    STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
    STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
    PUBLIC_BASE_URL: 'http://localhost:3200',
    DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
    AI_MODE: 'live',
    OPENAI_BASE_URL: baseUrl,
    OPENAI_API_KEY: CREDENTIAL,
    OPENAI_MODEL: MODEL,
    OPENAI_REASONING_EFFORT: EFFORT,
    MAX_OUTPUT_TOKENS: String(CEILING),
    AI_TIMEOUT_MS: '30000',
  };
  if (transport !== undefined) {
    environment['AI_TRANSPORT'] = transport;
  }
  const result = validateConfiguration(environment);
  if (!result.ok) {
    throw new Error(
      `the configuration was refused: ${result.problems.map((p) => p.variable).join(', ')}`,
    );
  }
  return result.config;
}

const REQUEST: CompletionRequest = {
  tenantId: '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a',
  requestId: '06GQVNG5R825E4WYTC84RFS3QM',
  messages: [
    { role: 'system', content: 'You are Meterline. Answer the question and nothing else.' },
    { role: 'user', content: 'How many calls does the Free plan allow?' },
  ],
  maxOutputTokens: CEILING,
  reasoningEffort: EFFORT,
  timeoutMs: 30_000,
};

const RESPONSES_PAYLOAD = {
  id: 'resp-9f2c',
  model: MODEL,
  status: 'completed',
  output: [
    {
      type: 'reasoning',
      summary: [{ type: 'summary_text', text: 'The Free plan allows one thousand.' }],
    },
    {
      type: 'message',
      content: [{ type: 'output_text', text: 'The Free plan allows one thousand calls.' }],
    },
  ],
  usage: {
    input_tokens: 1240,
    output_tokens: 312,
    total_tokens: 1552,
    input_tokens_details: { cached_tokens: 640 },
    output_tokens_details: { reasoning_tokens: 118 },
  },
};

const CHAT_PAYLOAD = {
  id: 'chatcmpl-9f2c',
  model: MODEL,
  choices: [
    {
      index: 0,
      message: {
        role: 'assistant',
        content: 'The Free plan allows one thousand calls.',
        reasoning_content: 'The Free plan allows one thousand.',
      },
      finish_reason: 'stop',
    },
  ],
  usage: {
    total_tokens: 1552,
    prompt_tokens: 1240,
    completion_tokens: 312,
    prompt_tokens_details: { cached_tokens: 640 },
  },
};

                                                                                    
function recordingNormaliser(): {
  readonly normalise: UsageNormaliser;
  readonly sections: (ProviderUsageSection | null)[];
} {
  const sections: (ProviderUsageSection | null)[] = [];
  return {
    sections,
    normalise: (section) => {
      sections.push(section);
      return null;
    },
  };
}

function bodyOf(request: RecordedRequest | undefined): Record<string, unknown> {
  expect(request).toBeDefined();
  const body = request?.body;
  expect(typeof body).toBe('object');
  return (body ?? {}) as Record<string, unknown>;
}

describe('the provider adapter', () => {
  it('UT-AIG-03 builds the primary request the Responses-compatible surface expects', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    try {
      await adapter.complete(REQUEST);

      const sent = standIn.requests[0];
      expect(sent?.method).toBe('POST');
      expect(sent?.path).toBe('/responses');

      const body = bodyOf(sent);
      expect(Object.keys(body).sort()).toEqual([
        'input',
        'instructions',
        'max_output_tokens',
        'model',
        'reasoning',
      ]);
      expect(body['model']).toBe(MODEL);
      expect(body['input']).toBe('How many calls does the Free plan allow?');
      expect(body['instructions']).toBe('You are Meterline. Answer the question and nothing else.');
      expect(body['max_output_tokens']).toBe(CEILING);
      expect(body['reasoning']).toEqual({ effort: EFFORT });
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-03 sends the credential as a bearer token and puts it nowhere else', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    const capture = captureLogLines();
    try {
      await adapter.complete(REQUEST);
    } finally {
      capture.restore();
      await standIn.stop();
    }

    const sent = standIn.requests[0];
    expect(sent?.headers['authorization']).toBe(`Bearer ${CREDENTIAL}`);
    expect(JSON.stringify(sent?.body)).not.toContain(CREDENTIAL);
    expect(capture.lines.join('\n')).not.toContain(CREDENTIAL);
  });

  it('UT-AIG-03 carries a correlation identifier derived from the request and tenant identifiers', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    try {
      await adapter.complete(REQUEST);

      const correlationId = standIn.requests[0]?.headers['x-correlation-id'];
      expect(typeof correlationId).toBe('string');
      expect(correlationId).toBe(correlationIdentifier(REQUEST.requestId, REQUEST.tenantId));
      expect(correlationIdentifier(REQUEST.requestId, REQUEST.tenantId)).toBe(
        correlationIdentifier(REQUEST.requestId, REQUEST.tenantId),
      );
      expect(correlationIdentifier(REQUEST.requestId, REQUEST.tenantId)).not.toBe(
        correlationIdentifier(REQUEST.requestId, '11111111-1111-4111-8111-111111111111'),
      );
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-04 builds the fallback request the Chat Completions surface expects', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: CHAT_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(
      configurationOf(standIn.baseUrl, 'chat'),
      normaliser.normalise,
    );

    try {
      await adapter.complete(REQUEST);

      const sent = standIn.requests[0];
      expect(sent?.method).toBe('POST');
      expect(sent?.path).toBe('/chat/completions');

      const body = bodyOf(sent);
      expect(Object.keys(body).sort()).toEqual([
        'max_completion_tokens',
        'messages',
        'model',
        'reasoning_effort',
      ]);
      expect(body['model']).toBe(MODEL);
      expect(body['max_completion_tokens']).toBe(CEILING);
      expect(body['reasoning_effort']).toBe(EFFORT);
      expect(body['messages']).toEqual([
        { role: 'system', content: 'You are Meterline. Answer the question and nothing else.' },
        { role: 'user', content: 'How many calls does the Free plan allow?' },
      ]);

      const serialised = JSON.stringify(body);
      for (const primary of ['instructions', 'max_output_tokens', 'input']) {
        expect(serialised).not.toContain(primary);
      }
      expect(sent?.headers['authorization']).toBe(`Bearer ${CREDENTIAL}`);
      expect(serialised).not.toContain(CREDENTIAL);
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-04 buys the same thing on either surface', async () => {
    const primary = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const fallback = await startStandIn(() => ({ status: 200, payload: CHAT_PAYLOAD }));
    const normaliser = recordingNormaliser();

    try {
      await new ProviderAdapter(configurationOf(primary.baseUrl), normaliser.normalise).complete(
        REQUEST,
      );
      await new ProviderAdapter(
        configurationOf(fallback.baseUrl, 'chat'),
        normaliser.normalise,
      ).complete(REQUEST);

      const first = bodyOf(primary.requests[0]);
      const second = bodyOf(fallback.requests[0]);
      expect(first['model']).toBe(second['model']);
      expect(first['max_output_tokens']).toBe(second['max_completion_tokens']);
      expect(first['reasoning']).toEqual({ effort: second['reasoning_effort'] });
    } finally {
      await primary.stop();
      await fallback.stop();
    }
  });

  it('UT-AIG-05 uses only the surface the configuration names', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();

    try {
      await new ProviderAdapter(
        configurationOf(standIn.baseUrl, 'responses'),
        normaliser.normalise,
      ).complete(REQUEST);
      await new ProviderAdapter(
        configurationOf(standIn.baseUrl, 'responses'),
        normaliser.normalise,
      ).complete(REQUEST);

      expect(standIn.requests.map((request) => request.path)).toEqual(['/responses', '/responses']);
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 prefers the primary surface in the automatic mode', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(
      configurationOf(standIn.baseUrl, 'auto'),
      normaliser.normalise,
    );

    try {
      await adapter.complete(REQUEST);

      expect(standIn.requests.map((request) => request.path)).toEqual(['/responses']);
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 falls back once on a 404 and remembers the working surface', async () => {
    const standIn = await startStandIn((request) =>
      request.path === '/responses'
        ? { status: 404, payload: { error: 'no such surface' } }
        : { status: 200, payload: CHAT_PAYLOAD },
    );
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(
      configurationOf(standIn.baseUrl, 'auto'),
      normaliser.normalise,
    );

    try {
      await adapter.complete(REQUEST);
      await adapter.complete(REQUEST);

      expect(standIn.requests.map((request) => request.path)).toEqual([
        '/responses',
        '/chat/completions',
        '/chat/completions',
      ]);
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 falls back once on a 501 as well', async () => {
    const standIn = await startStandIn((request) =>
      request.path === '/responses'
        ? { status: 501, payload: { error: 'not implemented' } }
        : { status: 200, payload: CHAT_PAYLOAD },
    );
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(
      configurationOf(standIn.baseUrl, 'auto'),
      normaliser.normalise,
    );

    try {
      await adapter.complete(REQUEST);

      expect(standIn.requests.map((request) => request.path)).toEqual([
        '/responses',
        '/chat/completions',
      ]);
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 does not fall back on any other status', async () => {
    const standIn = await startStandIn(() => ({ status: 500, payload: { error: 'broken' } }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(
      configurationOf(standIn.baseUrl, 'auto'),
      normaliser.normalise,
    );

    try {
      const outcome = await adapter.complete(REQUEST);

      expect(standIn.requests.map((request) => request.path)).toEqual(['/responses']);
      expect(outcome.ok).toBe(false);
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 reports an unusable payload rather than an empty completion', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: { unexpected: true } }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    try {
      const outcome = await adapter.complete(REQUEST);

      expect(outcome.ok).toBe(false);
      if (outcome.ok) {
        return;
      }
      expect(outcome.failure.kind).toBe('error');
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 reports an empty answer as unusable rather than as a completion', async () => {
    const standIn = await startStandIn(() => ({
      status: 200,
      payload: {
        id: 'resp-empty',
        model: MODEL,
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text: '' }] }],
        usage: { input_tokens: 10, output_tokens: 0, total_tokens: 10 },
      },
    }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    try {
      const outcome = await adapter.complete(REQUEST);

      expect(outcome.ok).toBe(false);
      if (outcome.ok) {
        return;
      }
      expect(outcome.failure.kind).toBe('error');
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 hands the usage section on exactly as the provider sent it', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    try {
      await adapter.complete(REQUEST);

      expect(normaliser.sections).toHaveLength(1);
      expect(normaliser.sections[0]).toEqual(RESPONSES_PAYLOAD.usage);
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 answers with the content, the model and the provider identifier', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    try {
      const outcome = await adapter.complete(REQUEST);

      expect(outcome.ok).toBe(true);
      if (!outcome.ok) {
        return;
      }
      expect(outcome.response.content).toBe('The Free plan allows one thousand calls.');
      expect(outcome.response.reasoningContent).toBe('The Free plan allows one thousand.');
      expect(outcome.response.finishReason).toBe('stop');
      expect(outcome.response.model).toBe(MODEL);
      expect(outcome.response.providerRequestId).toBe('resp-9f2c');
    } finally {
      await standIn.stop();
    }
  });

  it('UT-AIG-05 writes a log line that names the correlation and the transport, and nothing else', async () => {
    const standIn = await startStandIn(() => ({ status: 200, payload: RESPONSES_PAYLOAD }));
    const normaliser = recordingNormaliser();
    const adapter = new ProviderAdapter(configurationOf(standIn.baseUrl), normaliser.normalise);

    const capture = captureLogLines();
    try {
      await adapter.complete(REQUEST);
    } finally {
      capture.restore();
      await standIn.stop();
    }

    const lines = parseLogLines(capture.lines).filter((line) => line['event'] === 'ai.provider');
    expect(lines).toHaveLength(1);
    const line = lines[0];
    expect(line?.['aiRequestId']).toBe(REQUEST.requestId);
    expect(line?.['correlationId']).toBe(
      correlationIdentifier(REQUEST.requestId, REQUEST.tenantId),
    );
    expect(line?.['tenantId']).toBe(REQUEST.tenantId);
    expect(line?.['transport']).toBe('responses');
    expect(line?.['outcome']).toBe('answered');
    expect(line?.['providerRequestId']).toBe('resp-9f2c');
    expect(JSON.stringify(line)).not.toContain(CREDENTIAL);
    expect(JSON.stringify(line)).not.toContain('one thousand calls');
  });
});
