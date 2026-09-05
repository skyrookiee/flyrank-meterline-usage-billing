   
                                                                   
  
                                                                                      
                                                                                     
                                                                                      
   

                                                              
export interface PlanFigures {
                         
  readonly code: string;
  readonly calls: number;
  readonly tokens: number;
                                      
  readonly budget: number;
                                                
  readonly callPrice: number;
                                                         
  readonly inputPrice: number;
                                                          
  readonly cachedPrice: number;
                                                    
  readonly outputPrice: number;
  readonly version: string;
}

                                                                          
export interface CanonicalPlanFigures {
  readonly plans: number;
                                                          
  readonly mismatches: readonly string[];
}

   
                                                                                   
  
                                                                                             
                                                                             
   
export function canonicalPlanFigures(facts: {
  readonly migration: string;
  readonly documents: readonly { readonly name: string; readonly text: string }[];
}): CanonicalPlanFigures {
  const mismatches: string[] = [];
  const seeded = seededPlanFigures(facts.migration);

  for (const document of facts.documents) {
    for (const plan of seeded) {
      const stated = documentPlanFigures(document.text, plan.code);

      if (stated === undefined) {
        mismatches.push(`${document.name} states no figures for the ${plan.code} plan.`);
        continue;
      }

      for (const [label, value] of Object.entries(stated)) {
        const expected = plan[label as keyof PlanFigures];

        if (value !== expected) {
          mismatches.push(
            `${document.name} states ${label} ${value} for the ${plan.code} plan and the catalogue holds ${expected}.`,
          );
        }
      }
    }
  }

  return { plans: seeded.length, mismatches };
}

                                                               
function seededPlanFigures(migration: string): PlanFigures[] {
  const plans: PlanFigures[] = [];

  for (const match of migration.matchAll(
    /\('(\w+)',\s*'[^']*',\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*'(\w+)'\)/g,
  )) {
    plans.push({
      code: match[1] ?? '',
      calls: Number(match[2]),
      tokens: Number(match[3]),
      budget: Number(match[4]),
      callPrice: Number(match[5]),
      inputPrice: Number(match[6]),
      cachedPrice: Number(match[7]),
      outputPrice: Number(match[8]),
      version: match[9] ?? '',
    });
  }

  return plans;
}

function documentPlanFigures(document: string, code: string): Partial<PlanFigures> | undefined {
  const row = new RegExp(`^\\|\\s*${code === 'free' ? 'Free' : 'Pro'}\\s*\\|(.*)$`, 'm').exec(
    document,
  );

  if (row === null) {
    return undefined;
  }

  const cells = (row[1] ?? '')
    .split('|')
    .map((cell) => cell.trim())
    .filter((cell) => cell !== '');

  const numbers = cells.map((cell) => {
    const digits = /^[\s]*([\d,]+)/.exec(cell);

    return digits === null ? Number.NaN : Number((digits[1] ?? '').replace(/,/g, ''));
  });

  if (numbers.length < 8) {
    return undefined;
  }

  return {
    calls: numbers[0] ?? 0,
    tokens: numbers[1] ?? 0,
    budget: numbers[2] ?? 0,
    callPrice: numbers[3] ?? 0,
    inputPrice: numbers[4] ?? 0,
    cachedPrice: numbers[5] ?? 0,
    outputPrice: numbers[6] ?? 0,
    version: cells[7] ?? '',
  };
}

                                                                                 
export interface PublishedPlanCatalogue {
  readonly plans: number;
                                                                        
  readonly mismatches: readonly string[];
}

   
                                                                                     
  
                                                                                       
                                                                       
   
export function publishedPlanCatalogue(facts: {
  readonly migration: string;
  readonly contract: string;
}): PublishedPlanCatalogue {
  const mismatches: string[] = [];
  const seeded = seededPlanFigures(facts.migration);
  const published = contractPlanCatalogue(facts.contract);

  for (const plan of seeded) {
    const stated = published.get(plan.code);

    if (stated === undefined) {
      mismatches.push(`the contract publishes no ${plan.code} plan.`);
      continue;
    }

    for (const [label, expected] of Object.entries(plan)) {
      if (label === 'code' || label === 'version') {
        continue;
      }

      const value = stated[label];

      if (value !== undefined && value !== expected) {
        mismatches.push(
          `the contract publishes ${label} ${value} for the ${plan.code} plan and the catalogue holds ${expected}.`,
        );
      }
    }
  }

  for (const code of published.keys()) {
    if (!seeded.some((plan) => plan.code === code)) {
      mismatches.push(`the contract publishes a ${code} plan that the catalogue does not hold.`);
    }
  }

  return { plans: seeded.length, mismatches };
}

                                                                                           
function contractPlanCatalogue(contract: string): Map<string, Record<string, number | string>> {
  const published = new Map<string, Record<string, number | string>>();
  const block = [...contract.matchAll(/```json\s*([\s\S]*?)```/g)].find((found) =>
    (found[1] ?? '').includes('"plans"'),
  );

  if (block === undefined) {
    return published;
  }

  let answer: unknown;

  try {
    answer = JSON.parse(block[1] ?? '');
  } catch {
    return published;
  }

  const plans = (answer as { plans?: Record<string, number | string>[] }).plans ?? [];

  for (const plan of plans) {
    const pricing = (plan['pricing'] ?? {}) as Record<string, number | string>;

    published.set(String(plan['code'] ?? ''), {
      calls: Number(plan['monthlyApiCallLimit'] ?? 0),
      tokens: Number(plan['monthlyAiTokenLimit'] ?? 0),
      budget: Number(plan['monthlyCostBudgetNano'] ?? 0),
      callPrice: Number(pricing['apiCallNano'] ?? 0),
      inputPrice: Number(pricing['freshInputTokenNano'] ?? 0),
      cachedPrice: Number(pricing['cachedInputTokenNano'] ?? 0),
      outputPrice: Number(pricing['outputTokenNano'] ?? 0),
      version: String(pricing['version'] ?? ''),
    });
  }

  return published;
}
