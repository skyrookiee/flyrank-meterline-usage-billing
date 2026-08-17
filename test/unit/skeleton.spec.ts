import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { createShutdownHandler } from '../../src/lifecycle';

const projectRoot = join(__dirname, '..', '..');
const loadModule = createRequire(__filename);

interface PackageManifest {
  name: string;
  scripts: Record<string, string>;
}

interface TypeScriptConfig {
  compilerOptions: Record<string, unknown>;
}

interface JestConfig {
  projects: { displayName: string; testMatch: string[] }[];
}

const manifest = JSON.parse(
  readFileSync(join(projectRoot, 'package.json'), 'utf8'),
) as PackageManifest;
const tsconfig = JSON.parse(
  readFileSync(join(projectRoot, 'tsconfig.json'), 'utf8'),
) as TypeScriptConfig;
const jestConfig = loadModule(join(projectRoot, 'jest.config.js')) as JestConfig;

const RUNBOOK_COMMANDS = [
  'build',
  'lint',
  'format',
  'test:unit',
  'test:integration',
  'test:e2e',
  'start',
  'start:dev',
  'secrets:generate',
];

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';

const running = new Set<ChildProcess>();

afterEach(() => {
  for (const child of running) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
    }
  }
  running.clear();
});

function reserveFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen({ port: 0, exclusive: true }, () => {
      const address = server.address() as AddressInfo;
      server.close(() => resolve(address.port));
    });
  });
}

function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.on('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
}

interface SpawnedApp {
  child: ChildProcess;
  output: () => string;
  exited: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
}

function startApp(env: Record<string, string>): SpawnedApp {
  const child = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', 'src/main.ts'], {
    cwd: projectRoot,
    env: { ...process.env, JWT_SECRET: SIGNING_SECRET, ...env },
  });
  running.add(child);

  let output = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk: string) => {
    output += chunk;
  });

  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.on('close', (code, signal) => {
      running.delete(child);
      resolve({ code, signal });
    });
  });

  return { child, output: () => output, exited };
}

async function waitFor(condition: () => boolean, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The condition was not met inside the timeout.');
}

describe('the project skeleton and the build pipeline', () => {
  it('names the service meterline in the package identity', () => {
    expect(manifest.name).toBe('meterline');
  });

  it('declares the compiler contract the programme depends on', () => {
    const options = tsconfig.compilerOptions;

    expect(options['strict']).toBe(true);
    expect(options['noImplicitAny']).toBe(true);
    expect(options['noUncheckedIndexedAccess']).toBe(true);
    expect(options['noImplicitOverride']).toBe(true);
    expect(options['exactOptionalPropertyTypes']).toBe(true);
  });

  it('exposes exactly the unit, integration and end-to-end test projects', () => {
    expect(jestConfig.projects.map((project) => project.displayName)).toEqual([
      'unit',
      'integration',
      'e2e',
    ]);
  });

  it('provides every command the runbook names', () => {
    for (const command of RUNBOOK_COMMANDS) {
      expect(Object.keys(manifest.scripts)).toContain(command);
    }
  });

  it('refuses a type violation the compiler can prove', () => {
    const directory = mkdtempSync(join(tmpdir(), 'meterline-typecheck-'));
    const file = join(directory, 'sample.ts');
    writeFileSync(
      file,
      ['const values: number[] = [1];', 'export const first: number = values[0];', ''].join('\n'),
      'utf8',
    );

    const program = ts.createProgram([file], {
      strict: true,
      noUncheckedIndexedAccess: true,
      noEmit: true,
    });
    const diagnostics = ts.getPreEmitDiagnostics(program);

    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics[0]?.file?.fileName).toContain('sample.ts');
    expect(ts.flattenDiagnosticMessageText(diagnostics[0]?.messageText ?? '', ' ')).toMatch(
      /undefined/,
    );
  });

  it('refuses a type widened to any', () => {
                                                                                            
                                                                                         
                                                                               
    const file = join(projectRoot, 'test', 'unit', 'lint-sample.ts');
    writeFileSync(file, 'export const value: any = 1;\n', 'utf8');

    try {
      const result = spawnSync(
        process.execPath,
        [join(projectRoot, 'node_modules', 'eslint', 'bin', 'eslint.js'), file],
        { cwd: projectRoot, encoding: 'utf8' },
      );

      expect(result.status).not.toBe(0);
      expect(result.stdout).toContain('@typescript-eslint/no-explicit-any');
    } finally {
      rmSync(file, { force: true });
    }
  }, 120_000);

  it('closes the application and reports success when it is asked to stop', async () => {
    const close = jest.fn(() => Promise.resolve());
    const exit = jest.fn();

    createShutdownHandler({ close }, exit)();
    await new Promise((resolve) => setImmediate(resolve));

    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('starts on the configured port, names the service, and stops when it is told to', async () => {
    const port = await reserveFreePort();
    const app = startApp({ PORT: String(port) });

    await waitFor(() => app.output().includes('meterline'));
    expect(app.output()).toContain(String(port));

    app.child.kill('SIGTERM');
    const result = await app.exited;

    if (process.platform === 'win32') {
                                                                                          
                                                                               
      expect(result.code !== null || result.signal !== null).toBe(true);
    } else {
      expect(result.code).toBe(0);
    }

    expect(await isPortFree(port)).toBe(true);
  }, 60_000);

  it('refuses to start when the port cannot be bound', async () => {
                                                                                      
                                                                                          
                                                      
    const server = createServer();
    await new Promise<void>((resolve, reject) => {
      server.on('error', reject);
      server.listen({ port: 0, exclusive: true }, () => resolve());
    });
    const port = (server.address() as AddressInfo).port;

    try {
      const app = startApp({ PORT: String(port) });
      const result = await app.exited;

      expect(result.code).not.toBe(0);
      expect(app.output()).toContain(String(port));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 60_000);
});
