   
                      
  
                                                                                        
                                                                                          
                                            
   

export interface ReadinessOptions {
                                                                    
  readonly deadlineMs: number;
                                        
  readonly delayMs: number;
  readonly probe: () => Promise<boolean>;
  readonly now: () => number;
                                                            
  readonly sleep: (ms: number) => Promise<void>;
}

                                                                   
export class ReadinessTimeout extends Error {
  constructor(
    readonly deadlineMs: number,
    readonly attempts: number,
  ) {
    super(`The database did not accept connections within ${deadlineMs} ms.`);
    this.name = 'ReadinessTimeout';
  }
}

                                                                                           
export async function waitForDatabase(options: ReadinessOptions): Promise<number> {
  const startedAt = options.now();
  let attempts = 0;

  for (;;) {
    attempts += 1;
    if (await options.probe()) {
      return attempts;
    }

    const elapsed = options.now() - startedAt;
    if (elapsed >= options.deadlineMs) {
      throw new ReadinessTimeout(options.deadlineMs, attempts);
    }
    await options.sleep(Math.min(options.delayMs, options.deadlineMs - elapsed));
  }
}
