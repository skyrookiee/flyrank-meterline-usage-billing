import { ServiceError } from '../errors/service-error';
import { writeLog } from '../logging/logger';

   
                                  
  
                                                                                            
                                                                                               
                                                                                               
                                                                                 
  
                                                                                                
                                                                                                
                                                                                           
                                          
  
                                                                                                 
                                                                                                  
                              
   

                                                                                     
export class AiConcurrency {
                                                                           
  readonly #inFlight = new Map<string, number>();

  constructor(private readonly limit: number) {}

     
                                                           
    
                                                                                               
                                                                      
     
  async run<T>(tenantId: string, work: () => Promise<T>): Promise<T> {
    const held = this.#inFlight.get(tenantId) ?? 0;
    if (held >= this.limit) {
      this.#refuse(tenantId, held);
    }

    this.#inFlight.set(tenantId, held + 1);
    try {
      return await work();
    } finally {
      this.#release(tenantId);
    }
  }

                                                                               
  inFlight(tenantId: string): number {
    return this.#inFlight.get(tenantId) ?? 0;
  }

  #refuse(tenantId: string, held: number): never {
    writeLog('info', 'ai.concurrency', {
      tenantId,
      limit: this.limit,
      inFlight: held,
      outcome: 'refused',
    });

    throw new ServiceError(
      'AI_CONCURRENCY_LIMIT',
      'The tenant already holds the maximum number of AI requests in flight.',
      {
        cause: 'concurrency-limit',
        limit: this.limit,
                                                                                       
                                                                                            
        used: held,
      },
    );
  }

                                                                                       
  #release(tenantId: string): void {
    const held = (this.#inFlight.get(tenantId) ?? 1) - 1;
    if (held <= 0) {
      this.#inFlight.delete(tenantId);
      return;
    }
    this.#inFlight.set(tenantId, held);
  }
}
