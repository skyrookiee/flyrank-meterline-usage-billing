import type { ArgumentsHost } from '@nestjs/common';
import type { Request } from 'express';

   
                                                                           
  
                                                                                         
                                  
   

export class FakeResponse {
  statusCode = 200;
  readonly headers: Record<string, string> = {};
  body: unknown;
  private readonly finishListeners: (() => void)[] = [];

  on(event: string, listener: () => void): this {
    if (event === 'finish') {
      this.finishListeners.push(listener);
    }
    return this;
  }

                                                              
  finish(): void {
    for (const listener of this.finishListeners) {
      listener();
    }
  }

  status(code: number): this {
    this.statusCode = code;
    return this;
  }

  json(payload: unknown): this {
    this.body = payload;
    return this;
  }

  setHeader(name: string, value: string): void {
    this.headers[name] = value;
  }
}

export interface FakeRequestOptions {
  readonly method?: string;
  readonly path?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

                                                                                         
export function fakeRequest(options: FakeRequestOptions = {}): Request {
  const headers = options.headers ?? {};
  return {
    method: options.method ?? 'GET',
    path: options.path ?? '/no-such-route',
    header: (name: string): string | undefined => headers[name.toLowerCase()],
  } as unknown as Request;
}

export function hostFor(response: FakeResponse, request: Request = fakeRequest()): ArgumentsHost {
  return {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
}
