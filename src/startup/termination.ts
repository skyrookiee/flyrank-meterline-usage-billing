   
                            
  
                                                                                      
                                                                                   
                                          
   

export interface TerminationPlan {
  readonly stopAcceptingRequests: () => void | Promise<void>;
     
                                     
    
                                                                                        
                                    
     
  readonly drain: () => Promise<number | null>;
  readonly closeDatabasePool: () => void | Promise<void>;
  readonly stopDatabase: () => void | Promise<void>;
                                             
  readonly exit: (code: number) => void;
}

export async function terminate(plan: TerminationPlan): Promise<void> {
  await plan.stopAcceptingRequests();
  const status = await plan.drain();
  await plan.closeDatabasePool();
  await plan.stopDatabase();
                                                                                      
                  
  plan.exit(status ?? 1);
}
