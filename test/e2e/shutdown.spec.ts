import {
  isPortFree,
  reserveFreePort,
  startApp,
  stopRunningApps,
  waitFor,
} from '../helpers/app-process';

describe('the termination of the running service', () => {
  afterEach(() => {
    stopRunningApps();
  });

  it('E2E-OPS-06 stops when it is asked to and leaves the port free', async () => {
    const port = await reserveFreePort();
    const app = startApp({ PORT: String(port) });

    await waitFor(() => app.output().includes('service.listening'));

    app.child.kill('SIGTERM');
    const result = await app.exited;

    if (process.platform === 'win32') {
                                                                                          
                                                                                           
      expect(result.code !== null || result.signal !== null).toBe(true);
    } else {
      expect(result.code).toBe(0);
      expect(app.output()).toContain('service.stopping');
    }

    expect(await isPortFree(port)).toBe(true);
  }, 60_000);
});
