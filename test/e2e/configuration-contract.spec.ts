import { configurationContract } from '../../src/release/release-gate';

   
                                                                                
  
                                                                                            
                                                                                            
                    
   

const RUNBOOK = [
  '| Variable | Meaning | Secret | Default when absent |',
  '|---|---|---|---|',
  '| `PORT` | The port the service listens on | no | `3200` |',
  '| `JWT_SECRET` | The secret that signs access tokens | yes | none |',
  "| `STRIPE_HOST` | The payment provider's host | no | none |",
  '',
  'The service refuses to start without two variables: `JWT_SECRET` and `STRIPE_HOST`.',
].join('\n');

const RULES = [
  { name: 'PORT', mandatory: false, default: '3200' },
  { name: 'JWT_SECRET', mandatory: true },
  { name: 'STRIPE_HOST', mandatory: true },
];

describe("the runbook's configuration and the service's", () => {
  it('E2E-REL-48 passes when the runbook and the service agree', () => {
    const contract = configurationContract({ runbook: RUNBOOK, rules: RULES });

    expect(contract.mismatches).toEqual([]);
  });

  it('E2E-REL-48 names a variable the runbook does not document', () => {
    const contract = configurationContract({
      runbook: RUNBOOK.replace('| `STRIPE_HOST`', '| `STRIPE_PORT`'),
      rules: RULES,
    });

    expect(contract.mismatches.join(' ')).toContain('STRIPE_HOST');
  });

  it('E2E-REL-48 names a default the service does not have', () => {
    const contract = configurationContract({
      runbook: RUNBOOK.replace(
        "| `STRIPE_HOST` | The payment provider's host | no | none |",
        "| `STRIPE_HOST` | The payment provider's host | no | `localhost` |",
      ),
      rules: RULES,
    });

    expect(contract.mismatches.join(' ')).toContain('STRIPE_HOST');
  });

  it('E2E-REL-48 names a variable the sentence does not name', () => {
    const contract = configurationContract({
      runbook: RUNBOOK.replace('`JWT_SECRET` and `STRIPE_HOST`', '`JWT_SECRET`'),
      rules: RULES,
    });

    expect(contract.mismatches.join(' ')).toContain('STRIPE_HOST');
  });

  it('E2E-REL-48 names a variable the service does not require', () => {
    const contract = configurationContract({
      runbook: RUNBOOK.replace(
        '`JWT_SECRET` and `STRIPE_HOST`',
        '`JWT_SECRET` and `OPENAI_API_KEY`',
      ),
      rules: RULES,
    });

    expect(contract.mismatches.join(' ')).toContain('OPENAI_API_KEY');
  });

  it('E2E-REL-48 names a count that does not match the variables named', () => {
    const contract = configurationContract({
      runbook: RUNBOOK.replace('without two variables', 'without three variables'),
      rules: RULES,
    });

    expect(contract.mismatches.join(' ')).toContain('3 variables and names 2');
  });
});
