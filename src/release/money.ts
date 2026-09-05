   
                                           
  
                                                                                      
                                                                                     
                                                                                      
   

                                                      
export interface MoneyFields {
  readonly fields: number;
                                                                  
  readonly mismatches: readonly string[];
}

   
                                                                                             
  
                                                                                           
                                                                                           
                                                                                      
                   
  
                                      
                                                                                              
   
export function moneyFields(facts: { readonly contract: string }): MoneyFields {
  const mismatches: string[] = [];
  let fields = 0;

  for (const block of facts.contract.matchAll(/```json\n([\s\S]*?)```/g)) {
    let parsed: unknown;

    try {
      parsed = JSON.parse(block[1] ?? '') as unknown;
    } catch {
      continue;
    }

    fields += moneyCount(parsed, false, mismatches);
  }

  return { fields, mismatches };
}

   
                                                                        
  
                                              
                                                         
                                                   
                                                        
   
function moneyCount(value: unknown, insidePricing: boolean, mismatches: string[]): number {
  let fields = 0;

  if (Array.isArray(value)) {
    for (const item of value) {
      fields += moneyCount(item, insidePricing, mismatches);
    }

    return fields;
  }

  if (value === null || typeof value !== 'object') {
    return fields;
  }

  const record = value as Record<string, unknown>;

  for (const key of Object.keys(record)) {
    if (!key.endsWith('Nano')) {
      continue;
    }

    fields += 1;

    const twin = key.replace(/Nano$/, 'Usd');

    if (!insidePricing && !(twin in record)) {
      mismatches.push(`the contract's example names ${key} and no ${twin} beside it.`);
    }
  }

  for (const [key, child] of Object.entries(record)) {
    fields += moneyCount(child, insidePricing || key === 'pricing', mismatches);
  }

  return fields;
}
