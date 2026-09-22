import { connect } from 'node:net';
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

async function probe(databaseUrl: string): Promise<ProbeAnswer> {
  const startedAt = Date.now();
  let host: string;
  let port: number;
  try {
    const parsed = new URL(databaseUrl);
    host = parsed.hostname;
    port = Number(parsed.port || '5432');
  } catch {
    return { ok: false, reason: 'the address cannot be read' };
  }

  return new Promise((resolve) => {
    const socket = connect({ host, port, timeout: 2_000 });
    socket.once('connect', () => {
      socket.destroy();
      resolve({ ok: true, latencyMs: Date.now() - startedAt });
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve({ ok: false, reason: `the connection to ${host}:${port} timed out` });
    });
    socket.once('error', (error) => {
      const code = (error as NodeJS.ErrnoException).code;
      resolve({
        ok: false,
        reason: code === undefined ? error.message : `${code}: ${error.message}`,
      });
    });
  });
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
