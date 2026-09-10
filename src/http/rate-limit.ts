import { ServiceError } from '../errors/service-error';

   
                  
  
                                                                                           
                                                                                           
                                                                                          
                                                       
  
                                                                                         
                                                                                        
                                                   
  
                                                                                       
                                                                                          
                                                 
   

export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly limit: number;
                                                         
  readonly retryAfterSeconds: number;
}

interface Bucket {
  tokens: number;
  updatedAt: number;
}

export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly limitPerMinute: number,
    private readonly burst: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

     
                                                               
    
                                                                                       
                            
     
  consume(caller: string, cost = 1): RateLimitDecision {
    const capacity = Math.max(this.limitPerMinute, this.burst);
    const now = this.now();
    const existing = this.buckets.get(caller);

    if (existing === undefined) {
      this.buckets.set(caller, { tokens: Math.max(0, capacity - cost), updatedAt: now });
      return {
        allowed: capacity >= cost,
        remaining: Math.max(0, capacity - cost),
        limit: capacity,
        retryAfterSeconds: capacity >= cost ? 0 : 1,
      };
    }

    const elapsed = Math.max(0, now - existing.updatedAt);
    const refilled = Math.min(capacity, existing.tokens + (elapsed / 60_000) * capacity);
    const allowed = refilled >= cost;
    existing.tokens = Math.max(0, refilled - cost);
    existing.updatedAt = now;

    return {
      allowed,
      remaining: Math.floor(existing.tokens),
      limit: capacity,
      retryAfterSeconds: allowed
        ? 0
        : Math.max(1, Math.ceil((cost - refilled) / (capacity / 60_000))),
    };
  }

                                                                                
  sweep(olderThanMs = 600_000): void {
    const now = this.now();
    for (const [caller, bucket] of this.buckets) {
      if (now - bucket.updatedAt > olderThanMs) {
        this.buckets.delete(caller);
      }
    }
  }
}

   
                                                              
  
                                                                                      
   
export function rateLimitRefusal(decision: RateLimitDecision): ServiceError {
  return new ServiceError('RATE_LIMITED', 'The request rate limit was exceeded.', {
    retryAfterSeconds: decision.retryAfterSeconds,
  });
}
