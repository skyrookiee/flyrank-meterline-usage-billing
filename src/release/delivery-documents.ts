   
                                                                      
  
                                                                                      
                                                                                     
                                                                                      
   

import { round } from './documents';

                                                                  
export interface CommitContract {
  readonly types: readonly string[];
  readonly messages: number;
                                                                       
  readonly mismatches: readonly string[];
}

   
                                                                  
  
                                                                                               
                                                     
  
                                   
                                                                                 
   
export function commitContract(facts: { readonly subjects: readonly string[] }): CommitContract {
  const types = [
    'feat',
    'fix',
    'test',
    'chore',
    'docs',
    'refactor',
    'build',
    'ci',
    'perf',
    'style',
  ];
  const mismatches: string[] = [];

  for (const subject of facts.subjects) {
    const form = /^(\w+)\((CAP-\d{3})\): (.+)$/.exec(subject);

    if (form === null) {
      mismatches.push(`the message "${subject}" does not carry the contract's form.`);
      continue;
    }

    const type = form[1] ?? '';

    if (!types.includes(type)) {
      mismatches.push(
        `the message "${subject}" carries the type ${type}, which the contract does not list.`,
      );
    }

    const named = subject.match(/CAP-\d{3}/g) ?? [];

    if (named.length > 1) {
      mismatches.push(`the message "${subject}" names ${named.length} increments.`);
    }
  }

  return { types, messages: facts.subjects.length, mismatches };
}

                                                              
export interface SprintDocuments {
  readonly documents: number;
                                                              
  readonly mismatches: readonly string[];
}

   
                                                           
  
                                                                                               
                                                     
  
                                                            
                                                                                
   
export function sprintDocuments(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly ledger: string;
}): SprintDocuments {
  const mismatches: string[] = [];
  const held = new Map<number, string[]>();

  for (const line of facts.ledger.split(/\r?\n/)) {
    const match = /^\|\s*(CAP-\d{3})\s*\|[^|]*\|\s*(\d+)\s*\|/.exec(line);

    if (match !== null) {
      const level = Number(match[2]);
      held.set(level, [...(held.get(level) ?? []), match[1] ?? '']);
    }
  }

  for (const document of facts.documents) {
    const level = /^# (?:\d{2} \u00b7 )?Sprint (\d+)/m.exec(document.text);

    if (level === null) {
      continue;
    }

    const number = Number(level[1]);
    const increments: string[] = [];
    let effort = 0;

    for (const line of document.text.split(/\r?\n/)) {
      const row = /^\|\s*(CAP-\d{3})\s*\|[^|]*\|\s*([\d.]+)\s*\|/.exec(line);

      if (row !== null) {
        increments.push(row[1] ?? '');
        effort += Number(row[2]);
        continue;
      }

      const total = /\|\s*\|\s*\*\*Total\*\*\s*\|\s*\*\*([\d.]+)\*\*/.exec(line);

      if (total !== null) {
        const stated = Number(total[1]);

        if (Math.abs(stated - effort) > 0.01) {
          mismatches.push(
            `${document.name} states a total of ${stated} and its own increments come to ${round(effort)}.`,
          );
        }
      }
    }

    const recorded = (held.get(number) ?? []).sort();
    const named = [...increments].sort();

    for (const increment of named) {
      if (!recorded.includes(increment)) {
        mismatches.push(
          `${document.name} names ${increment}, which the ledger does not hold at level ${number}.`,
        );
      }
    }

    for (const increment of recorded) {
      if (!named.includes(increment)) {
        mismatches.push(
          `${document.name} names no ${increment}, which the ledger holds at level ${number}.`,
        );
      }
    }
  }

  return { documents: facts.documents.length, mismatches };
}

                                                                  
export interface ExitConditions {
  readonly documents: number;
                                                                     
  readonly mismatches: readonly string[];
}

   
                                                                                    
  
                                                                                             
  
                                    
                                                                       
   
export function exitConditions(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): ExitConditions {
  const mismatches: string[] = [];

  for (const document of facts.documents) {
    const heading = document.text.search(/^#{2,3} .*Exit conditions.*$/m);

    if (heading === -1) {
      mismatches.push(`${document.name} states no exit condition.`);
      continue;
    }

    const rest = document.text.slice(heading);
    const end = rest.slice(1).search(/^#{2,3} /m);
    const section = end === -1 ? rest : rest.slice(0, end + 1);
    const commands = section.match(/`npm run [^`]+`/g) ?? [];

    if (commands.length === 0) {
      mismatches.push(`${document.name} states an exit condition that names no command.`);
    }
  }

  return { documents: facts.documents.length, mismatches };
}

                                                                          
export interface DocumentedCommands {
  readonly commands: number;
                                                            
  readonly mismatches: readonly string[];
}

                                                                                
const NPM_COMMANDS = ['ci', 'install', 'audit', 'publish', 'link', 'run', 'test'];

   
                                                                                  
  
                                                                                               
  
                                                                                 
                                                                                   
   
export function documentedCommands(facts: {
  readonly documents: readonly { readonly name: string; readonly text: string }[];
  readonly scripts: readonly string[];
}): DocumentedCommands {
  const mismatches: string[] = [];
  const known = new Set(facts.scripts);
  const seen = new Set<string>();

  for (const document of facts.documents) {
    for (const line of document.text.split(/\r?\n/)) {
                                                                                      
      if (line.trimStart().startsWith('>')) {
        continue;
      }

      for (const match of line.matchAll(/npm run ([\w:.-]+)/g)) {
        const command = match[1] ?? '';

        if (known.has(command) || NPM_COMMANDS.includes(command)) {
          continue;
        }

        seen.add(command);
        mismatches.push(
          `${document.name} names \`npm run ${command}\`, which the application does not have.`,
        );
      }
    }
  }

  return { commands: seen.size, mismatches };
}
