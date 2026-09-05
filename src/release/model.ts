   
                                                             
  
                                                                                      
                                                                                     
                                                                                      
   

import { wordsToNumber } from './words';

                                                                   
export interface ModelTables {
  readonly tables: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                        
  
                                                                                          
                                                                                         
                        
  
                                                                     
                                                                                           
   
export function modelTables(facts: {
  readonly model: string;
  readonly migrations: string;
}): ModelTables {
  const mismatches: string[] = [];
  const created = new Set<string>();

  for (const match of facts.migrations.matchAll(/CREATE TABLE\s+(\w+)/g)) {
    created.add((match[1] ?? '').toLowerCase());
  }

  const diagram = facts.model.match(/```mermaid\r?\n([\s\S]*?)```/);
  const documented = new Set<string>();

  for (const match of (diagram?.[1] ?? '').matchAll(/^\s{4}([A-Z_]+) \{\r?$/gm)) {
    documented.add((match[1] ?? '').toLowerCase());
  }

  for (const table of created) {
    if (!documented.has(table)) {
      mismatches.push(
        `the schema holds the table ${table}, which the domain model does not document.`,
      );
    }
  }

  for (const table of documented) {
    if (!created.has(table)) {
      mismatches.push(
        `the domain model documents the table ${table}, which the schema does not hold.`,
      );
    }
  }

  const stated = /(\w+) tables\b/.exec(facts.model);
  const count = stated === null ? undefined : wordsToNumber((stated[1] ?? '').toLowerCase());

  if (count !== undefined && count !== created.size) {
    mismatches.push(
      `the domain model states ${count} tables and the migrations create ${created.size}.`,
    );
  }

  return { tables: created.size, mismatches };
}

export interface ReadinessExamples {
  readonly examples: number;
                                                                             
  readonly mismatches: readonly string[];
}

   
                                                                                       
  
                                                                                            
                                                                                              
                                                  
  
                                                                             
                                                                                          
   
export function readinessExamples(facts: {
  readonly runbook: string;
  readonly checks: readonly string[];
}): ReadinessExamples {
  const mismatches: string[] = [];
  const examples = [...facts.runbook.matchAll(/`(\{[^`]*"checks"[^`]*\})`/g)].map(
    (match) => match[1] ?? '',
  );

  for (const example of examples) {
    const start = example.indexOf('"checks"');
    const brace = example.indexOf('{', start);
    const named = [...example.slice(brace + 1).matchAll(/"([a-z][A-Za-z0-9]*)"\s*:\s*\{/g)].map(
      (match) => match[1] ?? '',
    );

    for (const check of facts.checks) {
      if (!named.includes(check)) {
        mismatches.push(
          `the runbook's readiness example ${example} does not name the ${check} check, which the service runs.`,
        );
      }
    }

    for (const check of named) {
      if (!facts.checks.includes(check)) {
        mismatches.push(
          `the runbook's readiness example ${example} names the ${check} check, which the service does not run.`,
        );
      }
    }
  }

  return { examples: examples.length, mismatches };
}
