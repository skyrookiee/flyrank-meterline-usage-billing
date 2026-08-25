import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Server } from 'node:http';
import { CONNECTION_GRACE_MS, createShutdownHandler } from '../../src/lifecycle';
import { isPortFree } from '../helpers/app-process';

let markStarted = (): void => {};
const handlerStarted = new Promise<void>((resolve) => {
  markStarted = resolve;
});

@Controller()
class SlowController {
  @Get('slow')
  async slow(): Promise<string> {
    markStarted();
    await new Promise((resolve) => setTimeout(resolve, 250));
    return 'the whole answer';
  }
}

@Module({ controllers: [SlowController] })
class SlowModule {}

describe('the termination of the service', () => {
  it('UT-OPS-11 closes the application and reports success when it is asked to stop', async () => {
    const close = jest.fn(() => Promise.resolve());
    const exit = jest.fn();

    createShutdownHandler({ close }, exit, { timeoutMs: 1_000, onTimeout: () => {} })();
    await new Promise((resolve) => setImmediate(resolve));

    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('UT-OPS-11 completes the request in flight and releases the port', async () => {
    const app = await NestFactory.create(SlowModule, { logger: false });
    await app.listen(0);
    const server = app.getHttpServer() as Server;
    const port = Number(new URL(await app.getUrl()).port);

    let markExit: (code: number) => void = () => undefined;
    const exited = new Promise<number>((resolve) => {
      markExit = (code: number) => {
        resolve(code);
      };
    });

    const inFlight = fetch(`http://127.0.0.1:${port}/slow`);
    await handlerStarted;

    createShutdownHandler(app, markExit, {
      timeoutMs: 5_000,
      onTimeout: () => {},
      releaseIdle: () => server.closeIdleConnections(),
    })();

    const response = await inFlight;
    expect(await response.text()).toBe('the whole answer');
    expect(await exited).toBe(0);
    expect(await isPortFree(port)).toBe(true);
  });

  it('UT-OPS-11 refuses a connection that arrives after the shutdown', async () => {
    const app = await NestFactory.create(SlowModule, { logger: false });
    await app.listen(0);
    const port = Number(new URL(await app.getUrl()).port);

    const closed = new Promise<void>((resolve) => {
      createShutdownHandler(app, () => resolve(), { timeoutMs: 5_000, onTimeout: () => {} })();
    });
    await closed;

    await expect(fetch(`http://127.0.0.1:${port}/slow`)).rejects.toThrow();
  });

  it('exits with a non-zero status when the drain overruns its deadline', async () => {
    const close = jest.fn(() => new Promise<void>(() => {}));
    const exit = jest.fn();
    const onTimeout = jest.fn();

    createShutdownHandler({ close }, exit, { timeoutMs: 50, onTimeout })();
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(onTimeout).toHaveBeenCalledWith(50);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('destroys the connections that are left, so that a client cannot hold the shutdown', async () => {
    let release = (): void => undefined;
    const close = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const exit = jest.fn();
    const forceClose = jest.fn(() => release());

    createShutdownHandler({ close }, exit, { timeoutMs: 5_000, onTimeout: () => {}, forceClose })();
    await new Promise((resolve) => setTimeout(resolve, CONNECTION_GRACE_MS + 250));

    expect(forceClose).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('drains only once, however many times it is asked', async () => {
    const close = jest.fn(() => Promise.resolve());
    const exit = jest.fn();
    const handler = createShutdownHandler({ close }, exit, {
      timeoutMs: 1_000,
      onTimeout: () => {},
    });

    handler();
    handler();
    await new Promise((resolve) => setImmediate(resolve));

    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });
});
