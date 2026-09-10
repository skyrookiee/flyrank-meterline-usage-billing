   
                                    
  
                                                                                       
                                                                                      
                                                                                     
                                                            
   

                                                     
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                         
export function firstItemOf(object: Record<string, unknown>): Record<string, unknown> | null {
  const items = object['items'];
  if (!isRecord(items)) {
    return null;
  }
  const data = items['data'];
  if (!Array.isArray(data)) {
    return null;
  }
  const first: unknown = data[0];
  return isRecord(first) ? first : null;
}

   
                               
  
                                                                                   
                                                                                      
                           
   
export function periodOfObject(object: Record<string, unknown>): {
  start: Date | null;
  end: Date | null;
} {
  const item = firstItemOf(object);

  const start =
    instantOf(object['current_period_start']) ??
    (item === null ? null : instantOf(item['current_period_start']));
  const end =
    instantOf(object['current_period_end']) ??
    (item === null ? null : instantOf(item['current_period_end']));

  return { start, end };
}

                                                                       
export function instantOf(value: unknown): Date | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value * 1000);
  }
  if (typeof value === 'string' && value !== '') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : new Date(parsed);
  }
  return null;
}

                                                                 
export function metadataOf(object: Record<string, unknown>): Record<string, unknown> | null {
  const metadata = object['metadata'];
  return isRecord(metadata) ? metadata : null;
}
