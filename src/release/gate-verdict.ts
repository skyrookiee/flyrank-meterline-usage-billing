   
                                                             
  
                                                                                      
                                                                                     
                                                                                      
   

import { spawnSync } from 'node:child_process';
import { withoutIncrementRows } from './documents';
import { REPOSITORY_CHECKS } from './gate-checks';
import type { Gate, GateResult, GateSize } from './gate-list';
import { GATES } from './gate-list';

export function gateSize(): GateSize {
  return {
    commands: GATES.length,
    repositoryChecks: REPOSITORY_CHECKS.length,
    total: GATES.length + REPOSITORY_CHECKS.length,
  };
}

   
                                                                    
  
                                                                                                 
                                                      
   
export function statedGateSize(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly size: GateSize;
  readonly suites: number;
}): { readonly mismatches: readonly string[] } {
  const rules: readonly {
    readonly pattern: RegExp;
    readonly expected: number;
    readonly source: string;
  }[] = [
    {
      pattern: /(\d+) checks\b/g,
      expected: facts.size.total,
      source: 'the gate list',
    },
    {
      pattern: /(\d+) commands\b/g,
      expected: facts.size.commands,
      source: 'the gate list',
    },
    {
      pattern: /(\d+) repository checks\b/g,
      expected: facts.size.repositoryChecks,
      source: 'the gate list',
    },
    {
      pattern: /(\d+) suites\b/g,
      expected: facts.suites,
      source: 'the test directory',
    },
  ];

  const mismatches: string[] = [];

  for (const document of facts.documents) {
    const text = withoutIncrementRows(document.text);

    for (const rule of rules) {
      for (const match of text.matchAll(rule.pattern)) {
        const stated = Number(match[1]);

        if (stated !== rule.expected) {
          mismatches.push(
            `${document.name} states "${match[0]}" and ${rule.source} says ${rule.expected}.`,
          );
        }
      }
    }
  }

  return { mismatches };
}

   
                                           
  
                                     
                                                                            
   
export function testsReported(output: string): number | undefined {
  const match = output.match(/^Tests:\s+.*?(\d+)\s+total/m);

  return match === null ? undefined : Number(match[1]);
}

   
                                               
  
                                                                          
   
export function verdict(results: readonly GateResult[]): {
  readonly releasable: boolean;
  readonly withheld: readonly string[];
} {
  const withheld = results
    .filter((result) => result.outcome !== 'passed')
    .map((result) => result.gate.name);

  return { releasable: withheld.length === 0, withheld };
}

                                                                            
export function outcomeOf(
  gate: Gate,
  run: { readonly status: number | null; readonly error?: unknown },
): GateResult {
  if (run.error !== undefined) {
    return { gate, outcome: 'unobserved', reason: 'the command could not be started' };
  }
  if (run.status === null) {
    return { gate, outcome: 'unobserved', reason: 'the command was stopped before it answered' };
  }
  if (run.status === 0) {
    return { gate, outcome: 'passed', reason: undefined };
  }

  return { gate, outcome: 'failed', reason: `the command exited with ${run.status}` };
}

   
                                                                                          
  
                                                                                             
                                                             
   
export function observedGate(
  name: string,
  command: string,
  passed: boolean,
  reason?: string,
): GateResult {
  return {
    gate: { name, command, expected: 'The check passes.' },
    outcome: passed ? 'passed' : 'failed',
    reason: passed ? undefined : reason,
  };
}

export function runCommand(
  command: string,
  cwd: string,
): {
  readonly status: number | null;
  readonly output: string;
  readonly error?: unknown;
} {
  const run = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });

  if (run.error !== undefined) {
    return { status: null, output: '', error: run.error };
  }

  return { status: run.status, output: `${run.stdout ?? ''}${run.stderr ?? ''}` };
}
