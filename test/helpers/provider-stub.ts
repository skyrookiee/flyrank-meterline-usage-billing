import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';

   
                     
  
                                                                                    
                                                                                      
                                                       
   

export interface StubReply {
  readonly status: number;
  readonly body: unknown;
  readonly delayMs?: number;
}

export interface RecordedCall {
  readonly path: string;
  readonly body: Record<string, unknown>;
  readonly authorization: string | undefined;
}

export class ProviderStub {
  #server: Server | undefined;
  #responses: StubReply = { status: 200, body: {} };
  #chat: StubReply = { status: 200, body: {} };
  readonly calls: RecordedCall[] = [];

  get url(): string {
    const address = this.#server?.address();
    if (address === null || address === undefined || typeof address === 'string') {
      throw new Error('The provider stub is not listening.');
    }
    return `http://127.0.0.1:${address.port}/v1`;
  }

  answerResponses(reply: StubReply): void {
    this.#responses = reply;
  }

  answerChat(reply: StubReply): void {
    this.#chat = reply;
  }

  async start(): Promise<void> {
    this.#server = createServer((request, response) => {
      void this.#handle(request, response);
    });

    await new Promise<void>((resolve) => {
      (this.#server as Server).listen(0, '127.0.0.1', () => resolve());
    });
  }

  async stop(): Promise<void> {
    if (this.#server === undefined) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      this.#server?.close((error) => (error === undefined ? resolve() : reject(error)));
    });
    this.#server = undefined;
  }

  async #handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const body = await readBody(request);
    this.calls.push({
      path: request.url ?? '',
      body,
      authorization: request.headers.authorization,
    });

    const reply = request.url?.endsWith('/chat/completions') ? this.#chat : this.#responses;
    if (reply.delayMs !== undefined) {
      await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
    }

    response.writeHead(reply.status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(reply.body));
  }
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text === '') {
    return {};
  }
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}
