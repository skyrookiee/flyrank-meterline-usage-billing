   
                                                           
  
                                                                                      
                                                                                     
                                                                                      
   

import { wordsToNumber } from './words';

                                                                                  
export interface DemoAccount {
  readonly facts: number;
                                                                   
  readonly mismatches: readonly string[];
}

   
                                                                                            
  
                                                                                            
                                                                                            
                                           
  
                                                                    
                                                                                      
   
export function demoAccount(facts: {
  readonly document: string;
  readonly account: {
    readonly address: string;
    readonly tenantName: string;
    readonly password: string;
  };
}): DemoAccount {
  const mismatches: string[] = [];
  const section = facts.document
    .split(/^### /m)
    .find((part) => /demo tenant/i.test(part.split(/\r?\n/)[0] ?? ''));

  if (section === undefined) {
    return {
      facts: 3,
      mismatches: ['the document states no section that names the demonstration tenant.'],
    };
  }

                                                                                          
  const prose = section.replace(/\s+/g, ' ');
  const stated = {
    tenantName: /a tenant named `([^`]+)`/.exec(prose)?.[1],
    address: /an owner user `([^`]+)`/.exec(prose)?.[1],
    password: /whose password is `([^`]+)`/.exec(prose)?.[1],
  };

  if (stated.tenantName !== undefined && stated.tenantName !== facts.account.tenantName) {
    mismatches.push(
      `the document states the demonstration tenant ${stated.tenantName}, which the seed does not create.`,
    );
  }

  if (stated.address !== undefined && stated.address !== facts.account.address) {
    mismatches.push(
      `the document states the demonstration owner ${stated.address}, which the seed does not create.`,
    );
  }

  if (stated.password !== undefined && stated.password !== facts.account.password) {
    mismatches.push(
      `the document states the demonstration password ${stated.password}, which the seed does not create.`,
    );
  }

  for (const [fact, value] of Object.entries(stated)) {
    if (value === undefined) {
      mismatches.push(`the document states no ${fact} for the demonstration tenant.`);
    }
  }

  return { facts: 3, mismatches };
}

                                                                              
export interface ConfigurationContract {
  readonly variables: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                          
  
                                                                                            
                                                                                         
                                                                               
  
                                                                                      
                                                                          
  
                                                                  
                                                                                             
   
export function configurationContract(facts: {
  readonly runbook: string;
  readonly rules: readonly {
    readonly name: string;
    readonly mandatory: boolean;
    readonly default?: string;
  }[];
}): ConfigurationContract {
  const mismatches: string[] = [];
  const rows = new Map<string, string>();

  for (const line of facts.runbook.split(/\r?\n/)) {
    const match = /^\|\s*`([A-Z0-9_]+)`\s*\|[^|]*\|[^|]*\|\s*([^|]*?)\s*\|\s*$/.exec(line);

    if (match !== null) {
      rows.set(match[1] ?? '', (match[2] ?? '').replace(/`/g, ''));
    }
  }

  for (const rule of facts.rules) {
    const stated = rows.get(rule.name);

    if (stated === undefined) {
      mismatches.push(`the runbook documents no ${rule.name}, which the service reads.`);
      continue;
    }

    const held = stated === 'unset' ? 'none' : stated;

    if (held !== (rule.default ?? 'none')) {
      mismatches.push(
        rule.default === undefined
          ? `the runbook states that ${rule.name} defaults to ${stated}, and the service has no default for it.`
          : `the runbook states that ${rule.name} defaults to ${stated}, and the service defaults to ${rule.default}.`,
      );
    }
  }

  const required = facts.rules.filter((rule) => rule.mandatory).map((rule) => rule.name);
  const sentence = /refuses to start without (\w+) variables: (.+?)\./.exec(
    facts.runbook.replace(/\s+/g, ' '),
  );

  if (sentence === null) {
    mismatches.push(
      'the runbook states no sentence that names the variables the service requires.',
    );
  } else {
    const named = [...(sentence[2] ?? '').matchAll(/`([A-Z0-9_]+)`/g)].map(
      (match) => match[1] ?? '',
    );
    const count = wordsToNumber((sentence[1] ?? '').toLowerCase());

    for (const name of required) {
      if (!named.includes(name)) {
        mismatches.push(
          `the runbook's sentence does not name ${name}, which the service requires.`,
        );
      }
    }

    for (const name of named) {
      if (!required.includes(name)) {
        mismatches.push(
          `the runbook's sentence names ${name}, which the service does not require.`,
        );
      }
    }

    if (count !== undefined && count !== named.length) {
      mismatches.push(`the runbook's sentence says ${count} variables and names ${named.length}.`);
    }
  }

  return { variables: facts.rules.length, mismatches };
}
