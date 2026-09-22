import { Client } from 'pg';
import { validateConfiguration } from '../config/validate';
import type { ConfigurationProblem } from '../config/validate';
import type { ServiceConfiguration } from '../config/configuration';

   
                         
  
                                                                                         
                                                                                         
                                                                                         
                                                                                     
   

async function main(): Promise<number> {
  const result = validateConfiguration(process.env);
  if (!result.ok) {
    process.stdout.write('the environment is not usable:\n');
    for (const problem of result.problems) {
      printProblem(problem);
    }
    return 1;
  }

  const configuration = result.config;
  process.stdout.write(
    `the environment is complete for NODE_ENV=${configuration.nodeEnv ?? '(unset)'}\n`,
  );
  process.stdout.write(`the payment provider is ${configuration.paymentProvider}\n`);
  describeProvider(configuration);

  const url = configuration.databaseUrl.value();
  const address = addressOf(url);
  process.stdout.write(`the database address is ${address}\n`);

  const reachable = await probe(url);
  if (reachable.ok) {
    process.stdout.write(`the database answered in ${reachable.latencyMs} ms\n`);
    return 0;
  }

  process.stdout.write('the database cannot be reached from this machine:\n');
  process.stdout.write(`  - ${reachable.reason}\n`);
  process.stdout.write(
    'This is expected from the host: the database is deliberately not published. Run database commands where it lives:\n',
  );
  process.stdout.write('  npm run seed\n');
  process.stdout.write('  docker compose exec -T app node dist/scripts/migrate.js apply\n');
  return 1;
}

function describeProvider(configuration: ServiceConfiguration): void {
  if (configuration.paymentProvider === 'mock') {
    process.stdout.write('  in-process: no external process and no Stripe key are needed\n');
    process.stdout.write(
      '  the webhook signing secret is still required: generate it with npm run secrets:generate\n',
    );
    return;
  }

  if (configuration.paymentProvider === 'standin') {
    process.stdout.write(
      `  the HTTP stand-in must be listening on ${configuration.stripeHost}:${configuration.stripePort}\n`,
    );
    return;
  }

  const key = configuration.stripeSecretKey.value();
  process.stdout.write('  Stripe test mode: the provider is reached over the network\n');
  if (/^sk_local/i.test(key)) {
    process.stdout.write(
      '  WARNING: STRIPE_SECRET_KEY looks like a local placeholder, not a Stripe test key; Checkout will answer 502\n',
    );
  }
  if (key === '') {
    process.stdout.write('  WARNING: STRIPE_SECRET_KEY is empty\n');
  }
}

function printProblem(problem: ConfigurationProblem): void {
  process.stdout.write(`  - ${problem.variable}: ${problem.reason}\n`);
  process.stdout.write(`    remedy: ${problem.remedy}\n`);
}

interface ProbeAnswer {
  readonly ok: boolean;
  readonly latencyMs?: number;
  readonly reason?: string;
}

async function probe(url: string): Promise<ProbeAnswer> {
  const startedAt = Date.now();
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 2_000 });

  try {
    await client.connect();
    await client.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      ok: false,
      reason: failureText(error),
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}

function failureText(error: unknown): string {
  if (error instanceof AggregateError) {
    const causes = error.errors.map((cause) =>
      cause instanceof Error
        ? `${(cause as NodeJS.ErrnoException).code ?? cause.name}: ${cause.message}`
        : String(cause),
    );
    return causes.length === 0 ? error.message || 'the connection failed' : causes.join('; ');
  }
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === undefined ? error.message : `${code}: ${error.message}`;
  }
  return String(error);
}

                                                                   
function addressOf(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    const database = parsed.pathname.replace(/^\/+/, '') || '(none)';
    return `${parsed.hostname}:${parsed.port || '5432'}/${database}`;
  } catch {
    return '(an address that cannot be read)';
  }
}

void main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
