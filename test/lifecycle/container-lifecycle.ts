import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

   
                                     
  
                                                                                              
                                                                                               
                                     
  
                                                                                          
                                                                                               
                                                                                           
                                                                    
  
                            
  
                                                                                           
                                                                                        
                        
  
                                                                                       
                                                                                             
                           
   

                                                                                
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

function run(command: string, args: readonly string[], env: NodeJS.ProcessEnv = {}): Run {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    maxBuffer: 32 * 1024 * 1024,
  });
  return { status: result.status, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

function docker(args: readonly string[], env: NodeJS.ProcessEnv = {}): Run {
  return run('docker', args, env);
}

                                                                 
function compose(args: readonly string[], env: NodeJS.ProcessEnv = {}): Run {
  return docker(
    [
      'compose',
      '-f',
      join(ROOT, 'docker-compose.yml'),
      '--project-directory',
      ROOT,
      '-p',
      PROJECT,
      ...args,
    ],
    { API_HOST_PORT: String(HOST_PORT), ...env },
  );
}

                                                  
function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => {
    setTimeout(resolveSleep, ms);
  });
}

function observe(name: string, expected: string, observed: string, passed: boolean): Observation {
  return { name, expected, observed, passed };
}

                                                                                      
function containerId(): string {
  return compose(['ps', '-q', 'app']).out.trim().split('\n')[0]?.trim() ?? '';
}

                                                                   
function stateOf(id: string, template: string): string {
  return docker(['inspect', '--format', template, id]).out.trim();
}

                                                                          
function logsSince(seconds: number): string {
  return compose(['logs', '--no-color', '--since', String(seconds), 'app']).out;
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
    const status = stateOf(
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

function publishedBindings(id: string): string[] {
  const inspected = docker(['inspect', id]).out;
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

function recordedMigrations(): string[] {
  const status = compose(['exec', '-T', 'app', 'node', 'dist/scripts/migrate.js', 'status']).out;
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

                                                                                        
                                                                              
  compose(['down', '-v', '--remove-orphans']);

  const build = compose(['build']);
  observations.push(
    observe(
      'The image builds',
      'the build reports no error',
      build.status === 0 ? 'the build finished with status 0' : `the build failed: ${build.out}`,
      build.status === 0,
    ),
  );

  const startedAt = Math.floor(Date.now() / 1000);
  const up = compose(['up', '-d']);
  observations.push(
    observe(
      'The container starts',
      'the container starts and reports itself running',
      up.status === 0 ? 'the container was started' : `the container did not start: ${up.out}`,
      up.status === 0,
    ),
  );

  const id = containerId();
  const health = await waitForHealth(id);
  observations.push(
    observe(
      'The container becomes healthy',
      'the container reports itself healthy',
      `the container reported ${health}`,
      health.startsWith('running/healthy'),
    ),
  );

  const logs = logsSince(startedAt);
  const phases = phasesOf(logs);
  observations.push(
    observe(
      'The startup order is the documented one',
      'the cluster, the database, the readiness, the schema and then the application',
      phases.join(' → '),
      phases.join(',') === 'cluster,database,readiness,schema,application',
    ),
  );

  const bindings = publishedBindings(id);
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

  const migrations = recordedMigrations();
  observations.push(
    observe(
      'The migrations are applied in order',
      'every migration is recorded exactly once',
      `${migrations.length} recorded: ${migrations.join(', ')}`,
      migrations.length > 0 && new Set(migrations).size === migrations.length,
    ),
  );

  compose(['down', '-v', '--remove-orphans']);

  return report(observations);
}

void main().then((code) => {
  process.exitCode = code;
});
