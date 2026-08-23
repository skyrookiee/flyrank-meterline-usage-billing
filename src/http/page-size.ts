import { ServiceError } from '../errors/service-error';

   
                      
  
                                                                                          
                                                                                                 
                                                                                               
                                           
   

                                     
export const MAX_PAGE_SIZE = 100;

                                                           
export const DEFAULT_PAGE_SIZE = 25;

                                                                                         
export function pageSizeOf(raw: unknown): number {
  if (raw === undefined) {
    return DEFAULT_PAGE_SIZE;
  }
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw invalidLimit('The limit is not an integer.');
  }
  const size = Number(raw);
  if (size < 1 || size > MAX_PAGE_SIZE) {
    throw invalidLimit(`The limit is between 1 and ${MAX_PAGE_SIZE}.`);
  }
  return size;
}

                                                         
function invalidLimit(reason: string): ServiceError {
  return new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
    fields: [{ field: 'limit', reason }],
  });
}
