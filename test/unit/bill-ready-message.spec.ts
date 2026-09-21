import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { WebhookOutboxSender } from '../../src/jobs/outbox';
import type { OutboxMessage } from '../../src/jobs/outbox';

   
                                               
  
                                                                                         
                                                                                      
                                                                
   

const SECRET = 'meterline-test-alert-secret-value-0001';

interface Received {
  readonly body: string;
  readonly signature: string;
  readonly delivery: string;
}

describe('the signed message', () => {
  let server: Server;
  let address: string;
  const received: Received[] = [];

  beforeAll(async () => {
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        received.push({
          body: Buffer.concat(chunks).toString('utf8'),
          signature: String(request.headers['x-meterline-signature'] ?? ''),
          delivery: String(request.headers['x-meterline-delivery'] ?? ''),
        });
        response.writeHead(202).end();
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });

    const port = (server.address() as { port: number }).port;
    address = `http://127.0.0.1:${port}/hook`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('IT-RPT-09 carries the invoice number and the statement address', async () => {
    const sender = new WebhookOutboxSender(address, SECRET, 5_000);

    const message: OutboxMessage = {
      id: 'message-1',
      tenantId: 'tenant-1',
      kind: 'invoice_ready',
      payload: {
        period: '2026-11',
        invoice: 'INV-2026-11-METERLI-001',
        amountUsd: '261.674040',
        currency: 'USD',
        statement: '/v1/statements?period=2026-11',
      },
      attempts: 0,
    };

    const accepted = await sender.send(message);

    console.log('the message', received[0]?.body);

    expect(accepted).toBe(true);
    expect(received).toHaveLength(1);

    const body = JSON.parse(received[0]?.body ?? '{}') as {
      kind: string;
      tenantId: string;
      payload: { invoice: string; statement: string };
    };

    expect(body.kind).toBe('invoice_ready');
    expect(body.tenantId).toBe('tenant-1');
    expect(body.payload.invoice).toBe('INV-2026-11-METERLI-001');
    expect(body.payload.statement).toBe('/v1/statements?period=2026-11');
  });

  it('IT-RPT-09 is signed with the secret the receiver holds', async () => {
    const sender = new WebhookOutboxSender(address, SECRET, 5_000);

    await sender.send({
      id: 'message-2',
      tenantId: 'tenant-1',
      kind: 'invoice_ready',
      payload: { invoice: 'INV-2026-11-METERLI-002' },
      attempts: 0,
    });

    const delivered = received[1];

    console.log('the signature', delivered?.signature);

    expect(delivered?.signature).toEqual(expect.any(String));

                                                                                       
                                              
    const expected = createHmac('sha256', SECRET)
      .update(delivered?.body ?? '')
      .digest('hex');

    expect(delivered?.signature).toBe(`sha256=${expected}`);
  });

  it('IT-RPT-09 is not signed with another secret', async () => {
    const sender = new WebhookOutboxSender(address, 'another-secret-value-0000001', 5_000);

    await sender.send({
      id: 'message-3',
      tenantId: 'tenant-1',
      kind: 'invoice_ready',
      payload: { invoice: 'INV-2026-11-METERLI-003' },
      attempts: 0,
    });

    const delivered = received[2];
    const wrong = createHmac('sha256', 'another-secret-value-0000001')
      .update(delivered?.body ?? '')
      .digest('hex');
    const right = createHmac('sha256', SECRET)
      .update(delivered?.body ?? '')
      .digest('hex');

    expect(delivered?.signature).toBe(`sha256=${wrong}`);
    expect(delivered?.signature).not.toBe(`sha256=${right}`);
  });
});
