import { LIVENESS_PATH, READINESS_PATH } from '../health/health-routes';

   
                          
  
                                                                                          
                                                                                          
                                                                                         
                    
   

export const HEALTH_SOURCE_PATH = READINESS_PATH;

                                                                                                  
export { LIVENESS_PATH };

                                                                                 
export const HEALTH_INTERVAL_MS = 15_000;

                                                                                            
export const HEALTH_TIMEOUT_MS = 5_000;

   
                                                                    
  
                                                                                         
                                                                      
   
export const HEALTH_START_PERIOD_MS = 40_000;

                                                                                  
export const HEALTH_FAILURE_BUDGET = 5;

export type ContainerHealth = 'healthy' | 'unhealthy';

   
                                                                             
  
                                                                                           
                                                      
   
export function classifyHealth(readinessStatus: number): ContainerHealth {
  return readinessStatus === 200 ? 'healthy' : 'unhealthy';
}
