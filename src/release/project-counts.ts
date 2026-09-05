   
                                              
  
                                                                                      
                                                                                     
                                                                                      
   

   
                                              
  
                                                                                                
                                                                                              
                                                                                    
   
export interface ProjectCounts {
  readonly increments: number;
                                                                            
  readonly days: number;
                                                              
  readonly mismatches: readonly string[];
}

   
                                                                                       
  
                                                                                          
                                                                        
   
export function projectCounts(facts: {
  readonly ledger: string;
  readonly plan: string;
  readonly manifest: string;
  readonly readme: string;
  readonly buildlog: string;
  readonly validation: string;
}): ProjectCounts {
  const increments = [
    ...facts.ledger.matchAll(/^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*\d+\s*\|\s*done\s*\|/gm),
  ].length;

  const levels = planLevels(facts.plan);
  const days = levels.reduce((total, level) => total + level.days, 0);
  const planned = levels.reduce((total, level) => total + level.increments, 0);

  const mismatches: string[] = [];

  const total = facts.plan.match(/\*\*Total\*\*\s+\*\*([\d.]+)\*\*\s+\*\*(\d+)\*\*/);
  if (total === null) {
    mismatches.push('the delivery plan states no total.');
  } else {
    if (Number(total[1]) !== days) {
      mismatches.push(
        `the delivery plan's level rows sum to ${days} days and its total says ${total[1]}.`,
      );
    }
    if (Number(total[2]) !== planned) {
      mismatches.push(
        `the delivery plan's level rows count ${planned} increments and its total says ${total[2]}.`,
      );
    }
  }

  const manifest = facts.manifest.match(/^\s*increments:\s*(\d+)\s*$/m);
  if (manifest === null) {
    mismatches.push('the manifest states no increment count.');
  } else if (Number(manifest[1]) !== increments) {
    mismatches.push(
      `the manifest says ${manifest[1]} increments and the ledger records ${increments}.`,
    );
  }

  const effort = facts.manifest.match(/^\s*effort_ideal_days:\s*([\d.]+)\s*$/m);
  if (effort === null) {
    mismatches.push('the manifest states no effort total.');
  } else if (Number(effort[1]) !== days) {
    mismatches.push(
      `the manifest says ${effort[1]} ideal engineering days and the plan's level rows say ${days}.`,
    );
  }

  const documents: readonly { readonly name: string; readonly text: string }[] = [
    { name: 'the manifest', text: facts.manifest },
    { name: 'the readme', text: facts.readme },
    { name: 'the build log', text: facts.buildlog },
    { name: 'the validation document', text: facts.validation },
    { name: 'the delivery ledger', text: facts.ledger },
  ];

  for (const document of documents) {
    if (!document.text.includes(`${increments} increments`)) {
      mismatches.push(`${document.name} does not state ${increments} increments.`);
    }
  }

  return { increments, days, mismatches };
}

                                                  
export interface PlanLevel {
  readonly level: number;
  readonly sprint: number;
                                                                       
  readonly days: number;
  readonly increments: number;
}

                                      
export function planLevels(plan: string): PlanLevel[] {
  return [...plan.matchAll(/^\s{2}(\d+)\s+(\d+)\s+.+?\s+([\d.]+)\s+(\d+)\s*$/gm)].map((match) => ({
    level: Number(match[1]),
    sprint: Number(match[2]),
    days: Number(match[3]),
    increments: Number(match[4]),
  }));
}
