import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

   
                                     
  
                                                                                              
                                                                                               
                                     
  
                                                                                          
                                                                                               
                                                                                           
                                                                    
  
                            
  
                                                                                           
                                                                                        
                        
  
                                                                                       
                                                                                             
                           
   

                                                                                
const ROOT = resolve(__dirname, '..', '..');

                                                                                              
const PROJECT = process.env['LIFECYCLE_PROJECT'] ?? 'meterline-lifecycle';

                                                                                          
const HOST_PORT = Number(process.env['LIFECYCLE_HOST_PORT'] ?? '32190');

const CONTAINER_PORT = 3200;

                                                                                    
const DATABASE_PORT = 5432;

                                                                    
const START_DEADLINE_MS = 180_000;

interface Observation {
  readonly name: string;
  readonly expected: string;
  readonly observed: string;
  readonly passed: boolean;
}

interface Run {
  readonly status: number | null;
  readonly out: string;
}

   
                                                    
  
                                                                                      
                                                                                              
                                                                          
   
function run(command: string, args: readonly string[], env: NodeJS.ProcessEnv = {}): Promise<Run> {
  return new Promise<Run>((resolveRun) => {
    const child = spawn(command, args, { env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', (chunk: Buffer) => {
      out += String(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      out += String(chunk);
    });
    child.on('error', () => {
      resolveRun({ status: null, out });
    });
    child.on('close', (code) => {
      resolveRun({ status: code, out });
    });
  });
}

function docker(args: readonly string[], env: NodeJS.ProcessEnv = {}): Promise<Run> {
  return run('docker', args, env);
}

                                                                 
function compose(
  args: readonly string[],
  env: NodeJS.ProcessEnv = {},
  override?: string,
): Promise<Run> {
  const files = ['-f', join(ROOT, 'docker-compose.yml')];
  if (override !== undefined) {
    files.push('-f', override);
  }
  return docker(['compose', ...files, '--project-directory', ROOT, '-p', PROJECT, ...args], {
    API_HOST_PORT: String(HOST_PORT),
    ...env,
  });
}

                                                  
function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => {
    setTimeout(resolveSleep, ms);
  });
}

function observe(name: string, expected: string, observed: string, passed: boolean): Observation {
  return { name, expected, observed, passed };
}

                                                                                      
async function containerId(): Promise<string> {
  return (await compose(['ps', '-q', 'app'])).out.trim().split('\n')[0]?.trim() ?? '';
}

                                                                   
async function stateOf(id: string, template: string): Promise<string> {
  return (await docker(['inspect', '--format', template, id])).out.trim();
}

                                                                          
async function logsSince(seconds: number): Promise<string> {
  return (await compose(['logs', '--no-color', '--since', String(seconds), 'app'])).out;
}

                                                                             
function jsonOf(line: string): unknown {
  const marker = line.indexOf('|');
  try {
    return JSON.parse(marker === -1 ? line : line.slice(marker + 1));
  } catch {
    return null;
  }
}

function phasesOf(logs: string): string[] {
  const phases: string[] = [];
  for (const line of logs.split('\n')) {
    if (!line.includes('"event":"startup.phase"')) {
      continue;
    }
    const parsed = jsonOf(line) as { phase?: unknown };
    if (typeof parsed.phase === 'string') {
      phases.push(parsed.phase);
    }
  }
  return phases;
}

                                                                                           
async function waitForHealth(id: string): Promise<string> {
  const deadline = Date.now() + START_DEADLINE_MS;
  for (;;) {
    const status = await stateOf(
      id,
      '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{end}}',
    );
    if (status.startsWith('running/healthy')) {
      return status;
    }
    if (status.startsWith('exited') || status.startsWith('dead')) {
      return status;
    }
    if (Date.now() > deadline) {
      return status;
    }
    await sleep(1000);
  }
}

async function publishedBindings(id: string): Promise<string[]> {
  const inspected = (await docker(['inspect', id])).out;
  try {
    const parsed = JSON.parse(inspected) as {
      readonly HostConfig?: {
        readonly PortBindings?: Record<string, readonly { HostIp: string; HostPort: string }[]>;
      };
    };
    const container = Array.isArray(parsed) ? (parsed[0] as typeof parsed) : parsed;
    const bindings = container.HostConfig?.PortBindings ?? {};
    const described: string[] = [];
    for (const [containerPort, hosts] of Object.entries(bindings)) {
      for (const host of hosts) {
        described.push(`${host.HostIp}:${host.HostPort} -> ${containerPort}`);
      }
    }
    return described.sort();
  } catch {
    return [];
  }
}

async function ask(
  path: string,
  options: {
    readonly method?: string;
    readonly token?: string;
    readonly key?: string;
    readonly body?: unknown;
  } = {},
): Promise<{ readonly status: number; readonly text: string }> {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.key !== undefined) {
    headers['Idempotency-Key'] = options.key;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  try {
    const response = await fetch(`http://127.0.0.1:${HOST_PORT}${path}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      signal: AbortSignal.timeout(10_000),
    });
    return { status: response.status, text: await response.text() };
  } catch (error) {
    return { status: 0, text: error instanceof Error ? error.message : String(error) };
  }
}

function outcomeOf(logs: string, phase: string): string {
  for (const line of logs.split('\n')) {
    if (!line.includes('"event":"startup.phase"')) {
      continue;
    }
    const parsed = jsonOf(line) as { phase?: unknown; outcome?: unknown };
    if (parsed.phase === phase && typeof parsed.outcome === 'string') {
      return parsed.outcome;
    }
  }
  return 'not reported';
}

                                                        
function serviceLinesOf(logs: string): number {
  return logs.split('\n').filter((line) => line.includes('"event":"service.')).length;
}

                                                                 
function totalOf(text: string): number | null {
  try {
    const parsed = JSON.parse(text) as { readonly totalCostNano?: unknown };
    return typeof parsed.totalCostNano === 'number' ? parsed.totalCostNano : null;
  } catch {
    return null;
  }
}

                                                                           
function costOf(text: string): number | null {
  try {
    const parsed = JSON.parse(text) as { readonly cost?: { readonly costNano?: unknown } };
    const value = parsed.cost?.costNano;
    return typeof value === 'number' ? value : null;
  } catch {
    return null;
  }
}

async function portOpen(): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${HOST_PORT}/health`, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}
async function recordedMigrations(): Promise<string[]> {
  const status = (await compose(['exec', '-T', 'app', 'node', 'dist/scripts/migrate.js', 'status']))
    .out;
  const line =
    status.split('\n').find((candidate) => candidate.startsWith('recorded:')) ?? 'recorded:';
  return line
    .slice('recorded:'.length)
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '' && name !== '(none)');
}

async function publishedPlans(): Promise<string> {
  const answer = await ask('/v1/plans');
  return answer.text;
}

                                                                           
async function registerCustomer(
  name: string,
): Promise<{ readonly token: string; readonly tenant: string }> {
  const answer = await ask('/v1/auth/register', {
    method: 'POST',
    body: {
      email: `lifecycle-${Date.now()}@example.invalid`,
      password: `lifecycle-${name}-${Date.now()}-secret`,
      tenantName: name,
    },
  });
  const body = JSON.parse(answer.text) as {
    readonly accessToken?: string;
    readonly tenant?: { readonly id?: string };
  };
  if (answer.status !== 201 || body.accessToken === undefined || body.tenant?.id === undefined) {
    throw new Error(`the registration answered ${answer.status}: ${answer.text}`);
  }
  return { token: body.accessToken, tenant: body.tenant.id };
}

const STUB_RESPONSES = {
  id: 'resp-meterline-lifecycle-0001',
  model: 'meterline-lifecycle-stub',
  output: [
    { type: 'message', content: [{ type: 'output_text', text: 'The lifecycle stub answers.' }] },
  ],
  usage: { input_tokens: 120, output_tokens: 20, total_tokens: 140 },
  status: 'completed',
};

const STUB_CHAT = {
  id: 'chatcmpl-meterline-lifecycle-0001',
  model: 'meterline-lifecycle-stub',
  choices: [
    {
      message: { role: 'assistant', content: 'The lifecycle stub answers.' },
      finish_reason: 'stop',
    },
  ],
  usage: { prompt_tokens: 120, completion_tokens: 20, total_tokens: 140 },
};

                                                                        
interface Stub {
  readonly port: number;
  stop(): void;
}

   
                   
  
                                                                                            
                                                                                             
                                                                                          
                                               
   
async function startStub(delayMs: number | null): Promise<Stub> {
  const server = createServer((request, response) => {
    const answer = (): void => {
      const body = request.url?.includes('/chat/completions') === true ? STUB_CHAT : STUB_RESPONSES;
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    if (delayMs === null) {
      return;
    }
    setTimeout(answer, delayMs).unref();
  });

  await new Promise<void>((resolveListen) => {
    server.listen(0, '0.0.0.0', resolveListen);
  });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;

  return {
    port,
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

                                                                           
interface OverrideVolumes {
  readonly directory: string;
  readonly target: string;
}

   
                                                                          
  
                                                                                              
                                                                   
   
function writeOverride(
  variables: Record<string, string>,
  volumes: readonly OverrideVolumes[] = [],
): string {
  const directory = mkdtempSync(join(tmpdir(), 'meterline-lifecycle-'));
  const file = join(directory, 'override.yml');
  const lines = Object.entries(variables).map(([name, value]) => `      ${name}: '${value}'`);
  const mounts = volumes.map(
    (volume) => `      - '${volume.directory.replaceAll('\\', '/')}:${volume.target}:ro'`,
  );
  const body = ['services:', '  app:'];
  if (lines.length > 0) {
    body.push('    environment:', ...lines);
  }
  if (mounts.length > 0) {
    body.push('    volumes:', ...mounts);
  }
  writeFileSync(file, [...body, ''].join('\n'), 'utf8');
  return file;
}

                                                          
function removeOverride(file: string): void {
  rmSync(dirname(file), { recursive: true, force: true });
}

   
                                                      
  
                                                                                            
                                                                      
   
function brokenMigrations(): string {
  const directory = mkdtempSync(join(tmpdir(), 'meterline-lifecycle-'));
  const source = join(ROOT, 'db', 'migrations');
  for (const file of readdirSync(source)) {
    if (file.endsWith('.sql')) {
      copyFileSync(join(source, file), join(directory, file));
    }
  }
  writeFileSync(
    join(directory, '0009_broken.sql'),
    '-- A migration that cannot be applied.\nTHIS IS NOT SQL;\n',
    'utf8',
  );
  return directory;
}

async function imageOf(): Promise<string> {
  const listed = await compose(['images', '-q', 'app']);
  return listed.out.trim().split('\n')[0]?.trim() ?? '';
}

function report(observations: readonly Observation[]): number {
  process.stdout.write('\nThe container lifecycle, recorded\n\n');
  for (const observation of observations) {
    process.stdout.write(`${observation.passed ? 'PASS' : 'FAIL'}  ${observation.name}\n`);
    process.stdout.write(`      expected: ${observation.expected}\n`);
    process.stdout.write(`      observed: ${observation.observed}\n`);
  }
  const failed = observations.filter((observation) => !observation.passed);
  process.stdout.write(
    `\n${observations.length - failed.length} of ${observations.length} observations held.\n`,
  );
  return failed.length === 0 ? 0 : 1;
}

   
                
  
                                                                                             
                                  
   
async function main(): Promise<number> {
  const observations: Observation[] = [];

                                                                                        
                                                                              
  await compose(['down', '-v', '--remove-orphans']);

  const build = await compose(['build']);
  observations.push(
    observe(
      'The image builds',
      'the build reports no error',
      build.status === 0 ? 'the build finished with status 0' : `the build failed: ${build.out}`,
      build.status === 0,
    ),
  );

                                                                                            
                                                                  
  const stub = await startStub(3000);
  const provider = { OPENAI_BASE_URL: `http://host.docker.internal:${stub.port}/v1` };

  const startedAt = Math.floor(Date.now() / 1000);
  const override = writeOverride(provider);
  const up = await compose(['up', '-d'], {}, override);
  removeOverride(override);
  observations.push(
    observe(
      'The container starts',
      'the container starts and reports itself running',
      up.status === 0 ? 'the container was started' : `the container did not start: ${up.out}`,
      up.status === 0,
    ),
  );

  const id = await containerId();
  const health = await waitForHealth(id);
  observations.push(
    observe(
      'The container becomes healthy',
      'the container reports itself healthy',
      `the container reported ${health}`,
      health.startsWith('running/healthy'),
    ),
  );

  const logs = await logsSince(startedAt);
  const phases = phasesOf(logs);
  observations.push(
    observe(
      'The startup order is the documented one',
      'the cluster, the database, the readiness, the schema and then the application',
      phases.join(' → '),
      phases.join(',') === 'cluster,database,readiness,schema,application',
    ),
  );

  const bindings = await publishedBindings(id);
  observations.push(
    observe(
      'Exactly one port is published',
      `one binding, the application's, and nothing for ${DATABASE_PORT}`,
      bindings.length === 0 ? 'no binding was found' : bindings.join(', '),
      bindings.length === 1 && bindings[0]?.includes(String(CONTAINER_PORT)) === true,
    ),
  );

  const live = await ask('/health');
  const ready = await ask('/health/ready');
  observations.push(
    observe(
      'The health contract holds',
      'the liveness and the readiness answer 200 without a credential',
      `the liveness answered ${live.status} and the readiness answered ${ready.status}`,
      live.status === 200 && ready.status === 200,
    ),
  );

  const plans = await publishedPlans();
  observations.push(
    observe(
      'The catalogue is published',
      'the service publishes the plans it sells',
      plans.includes('"free"') && plans.includes('"pro"') ? 'the plans are published' : plans,
      plans.includes('"free"') && plans.includes('"pro"'),
    ),
  );

  const customer = await registerCustomer('Lifecycle Co');
  const metered = await ask('/v1/meter', {
    method: 'POST',
    token: customer.token,
    key: 'lifecycle-metered-action',
    body: {},
  });
  observations.push(
    observe(
      'The service records a billable action',
      'the metered action is answered 201',
      `the action was answered ${metered.status}`,
      metered.status === 201,
    ),
  );

  const migrations = await recordedMigrations();
  observations.push(
    observe(
      'The migrations are applied in order',
      'every migration is recorded exactly once',
      `${migrations.length} recorded: ${migrations.join(', ')}`,
      migrations.length > 0 && new Set(migrations).size === migrations.length,
    ),
  );

  const before = await ask('/v1/usage', { token: customer.token });
  const total = totalOf(before.text);

                                                                                            
                                 
  const pending = ask('/v1/generate', {
    method: 'POST',
    token: customer.token,
    key: 'lifecycle-in-flight',
    body: { prompt: 'a question the stub answers' },
  });
  await sleep(500);
  await compose(['stop', '-t', '60', 'app']);
  const answered = await pending;
  const exitCode = await stateOf(id, '{{.State.ExitCode}}');

  observations.push(
    observe(
      'The work in flight is finished, not cut',
      'the request that was open when the signal arrived is answered',
      `the request was answered ${answered.status}`,
      answered.status === 201,
    ),
  );
  observations.push(
    observe(
      'The container stops cleanly',
      'the exit status is zero',
      `the exit status was ${exitCode}`,
      exitCode === '0',
    ),
  );

  const open = await portOpen();
  observations.push(
    observe(
      'No published port is left',
      'the published port refuses a connection',
      open ? 'the port still answered' : 'the port refused the connection',
      !open,
    ),
  );

                                                                                          
                                                                                         
                                                       
  const restartAt = Math.floor(Date.now() / 1000);
  const restartOverride = writeOverride({ ...provider, LOG_LEVEL: 'warn' });
  await compose(['up', '-d'], {}, restartOverride);
  removeOverride(restartOverride);
  const restartHealth = await waitForHealth(await containerId());
  const restartLogs = await logsSince(restartAt);

  observations.push(
    observe(
      'The container starts again',
      'the container reports itself healthy',
      `the container reported ${restartHealth}`,
      restartHealth.startsWith('running/healthy'),
    ),
  );
  observations.push(
    observe(
      'The migrations are not applied a second time',
      "the schema phase reports 'unchanged'",
      `the schema phase reported '${outcomeOf(restartLogs, 'schema')}'`,
      outcomeOf(restartLogs, 'schema') === 'unchanged',
    ),
  );

  const afterRestart = await recordedMigrations();
  observations.push(
    observe(
      'The applied set is unchanged',
      'the same migrations are recorded, once each',
      `${afterRestart.length} recorded`,
      afterRestart.join(',') === migrations.join(','),
    ),
  );

  const afterStop = await ask('/v1/usage', { token: customer.token });
  const completion = costOf(answered.text);
  const expected = total === null || completion === null ? total : total + completion;
  observations.push(
    observe(
      'The data is intact',
      "the tenant's report holds the event and the completion that was in flight",
      `the report answered ${afterStop.status} with ${totalOf(afterStop.text)}, and the expected total was ${expected}`,
      afterStop.status === 200 && totalOf(afterStop.text) === expected,
    ),
  );

  const serviceLines = serviceLinesOf(restartLogs);
  observations.push(
    observe(
      'An environment override takes effect',
      "the service's own lines are absent at the level the environment names",
      `${serviceLines} service lines were written`,
      serviceLines === 0,
    ),
  );

  await compose(['down', '-v', '--remove-orphans']);
  const freshAt = Math.floor(Date.now() / 1000);
  const freshOverride = writeOverride(provider);
  await compose(['up', '-d'], {}, freshOverride);
  removeOverride(freshOverride);
  const freshHealth = await waitForHealth(await containerId());
  const freshLogs = await logsSince(freshAt);

  observations.push(
    observe(
      'The container comes up on a fresh volume',
      'the container reports itself healthy',
      `the container reported ${freshHealth}`,
      freshHealth.startsWith('running/healthy'),
    ),
  );
  observations.push(
    observe(
      'The cluster and the schema are built again',
      'the cluster is created and the schema is applied',
      `the cluster was '${outcomeOf(freshLogs, 'cluster')}' and the schema was '${outcomeOf(freshLogs, 'schema')}'`,
      outcomeOf(freshLogs, 'cluster') === 'created' && outcomeOf(freshLogs, 'schema') === 'applied',
    ),
  );

  const freshPlans = await publishedPlans();
  observations.push(
    observe(
      'The fresh volume holds the same catalogue',
      'the plans are published exactly as they were',
      freshPlans === plans ? 'the catalogue is identical' : 'the catalogue differs',
      freshPlans === plans,
    ),
  );

  const gone = await ask('/v1/usage', { token: customer.token });
  observations.push(
    observe(
      "The earlier volume's usage is absent",
      'the tenant that was there is not there any more',
      `the report answered ${gone.status}`,
      gone.status === 404,
    ),
  );

                                                                                           
                                                         
  const silent = await startStub(null);
  await compose(['down', '-v', '--remove-orphans']);
  const overrunOverride = writeOverride({
    AI_MODE: 'live',
    OPENAI_BASE_URL: `http://host.docker.internal:${silent.port}/v1`,
    SHUTDOWN_TIMEOUT_MS: '2000',
  });
  await compose(['up', '-d'], {}, overrunOverride);
  removeOverride(overrunOverride);
  const overrunId = await containerId();
  await waitForHealth(overrunId);

                                                                                  
  const waiting = await registerCustomer('Overrun Co');
  const abandoned = ask('/v1/generate', {
    method: 'POST',
    token: waiting.token,
    key: 'lifecycle-abandoned',
    body: { prompt: 'a question the stub never answers' },
  });
  await sleep(500);
  await compose(['stop', '-t', '60', 'app']);
  const overrunExit = await stateOf(overrunId, '{{.State.ExitCode}}');
  const never = await abandoned;

  observations.push(
    observe(
      'A drain that overruns its deadline exits non-zero',
      'the exit status is not zero, so the abandoned work is not concealed',
      `the exit status was ${overrunExit} and the request was answered ${never.status}`,
      overrunExit !== '0' && never.status !== 201,
    ),
  );
  silent.stop();

                                                                                         
                                                                                             
  const broken = brokenMigrations();
  const brokenOverride = writeOverride(provider, [
    { directory: broken, target: '/app/db/migrations' },
  ]);
  const brokenName = 'meterline-lifecycle-broken';
  const brokenRun = await compose(
    ['run', '--name', brokenName, '--no-deps', 'app'],
    {},
    brokenOverride,
  );
  removeOverride(brokenOverride);
  const brokenExit = await stateOf(brokenName, '{{.State.ExitCode}}');
  const brokenLogs = (await docker(['logs', brokenName])).out;
  const brokenPhase = outcomeOf(brokenLogs, 'schema');
  await docker(['rm', '-f', brokenName]);
  rmSync(broken, { recursive: true, force: true });

  observations.push(
    observe(
      'A migration that fails prevents the startup',
      'the schema phase fails, the exit status is not zero, and the application never starts',
      `the schema phase reported '${brokenPhase}' and the exit status was ${brokenExit}; the run said ${brokenRun.out.trim().slice(0, 200)}`,
      brokenPhase === 'failed' && brokenExit !== '0',
    ),
  );

                                                            
  const image = await imageOf();
  const inspected = await docker([
    'run',
    '--rm',
    '--entrypoint',
    'sh',
    image,
    '-c',
    'test ! -e /app/.env && test ! -d /app/node_modules/typescript && test ! -d /app/node_modules/jest && test ! -x /app/node_modules/.bin/jest && echo clean',
  ]);
  observations.push(
    observe(
      'The image carries nothing it should not',
      'no environment file, no development dependency, and no test runner to run the suite with',
      inspected.out.trim() === 'clean' ? 'the image is clean' : inspected.out.trim(),
      inspected.out.trim() === 'clean',
    ),
  );

  const imageEnv = (await docker(['image', 'inspect', image, '--format', '{{json .Config.Env}}']))
    .out;
  const secrets = [
    'JWT_SECRET',
    'DATABASE_URL',
    'OPENAI_API_KEY',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'POSTGRES_PASSWORD',
  ]
    .map((name) => process.env[name])
    .filter((value): value is string => value !== undefined && value.length >= 8);
  const baked = secrets.filter((secret) => imageEnv.includes(secret));
  observations.push(
    observe(
      'The image carries no credential',
      'no credential the operator holds is baked into the image',
      `${secrets.length} credentials were checked and ${baked.length} were found in the image`,
      baked.length === 0,
    ),
  );

  await compose(['down', '-v', '--remove-orphans']);
  stub.stop();

  return report(observations);
}

void main().then((code) => {
  process.exitCode = code;
});
