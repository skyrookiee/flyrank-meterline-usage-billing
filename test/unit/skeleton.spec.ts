import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { createShutdownHandler } from '../../src/lifecycle';
import {
  isPortFree,
  reserveFreePort,
  startApp,
  stopRunningApps,
  waitFor,
} from '../helpers/app-process';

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

afterEach(() => {
  stopRunningApps();
});

describe('the project skeleton and the build pipeline', () => {
  it('UT-OPS-04 names the service meterline in the package identity', () => {
    expect(manifest.name).toBe('meterline');
  });

  it('UT-OPS-04 declares the compiler contract the programme depends on', () => {
    const options = tsconfig.compilerOptions;

    expect(options['strict']).toBe(true);
    expect(options['noImplicitAny']).toBe(true);
    expect(options['noUncheckedIndexedAccess']).toBe(true);
    expect(options['noImplicitOverride']).toBe(true);
    expect(options['exactOptionalPropertyTypes']).toBe(true);
  });

  it('IT-OPS-02 UT-OPS-04 exposes exactly the unit, integration and end-to-end test projects', () => {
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

    createShutdownHandler({ close }, exit, { timeoutMs: 1_000, onTimeout: () => {} })();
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
