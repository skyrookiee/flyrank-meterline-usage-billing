   
                       
  
                                                                                            
                                                                                       
                                                                                          
                                                                                           
                                                           
   

export interface WatchdogOptions {
                                        
  readonly intervalMs: number;
  readonly budget: number;
  readonly probe: () => Promise<boolean>;
                                        
  readonly sleep: (ms: number) => Promise<void>;
  readonly stopping: () => boolean;
                                                            
  readonly onUnhealthy: () => Promise<void>;
}

   
                                                                                        
  
                                                                                           
                                        
   
export async function watchReadiness(options: WatchdogOptions): Promise<void> {
  let failures = 0;

  while (!options.stopping()) {
    await options.sleep(options.intervalMs);
    if (options.stopping()) {
      return;
    }

    if (await options.probe()) {
      failures = 0;
      continue;
    }

    failures += 1;
    if (failures >= options.budget) {
      await options.onUnhealthy();
      return;
    }
  }
}
