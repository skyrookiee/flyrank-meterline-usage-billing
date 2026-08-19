   
                              
  
                                                                                        
                                                                                           
                                                                              
  
                                                                                       
                                                                                            
                                                                                           
                                                                                           
                                                                                        
  
                                                                                       
                                   
   

export interface CanonicalUsageReport {
                                               
  readonly freshInputTokens: number;
  readonly cachedInputTokens: number;
                                                          
  readonly outputTokens: number;
                                                               
  readonly reasoningTokens: number | null;
  readonly reasoningReported: boolean;
}

export interface ReportedUsage {
                                                                            
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
                                                               
  readonly reasoningTokens: number | null;
}

   
                                                    
  
                                                                                       
                                                                                    
                                     
  
                                                                                           
                                                                                       
                                                           
   
export function buildUsageReport(reported: ReportedUsage | null): CanonicalUsageReport | null {
  if (reported === null) {
    return null;
  }

  return Object.freeze({
    freshInputTokens: reported.inputTokens - reported.cachedInputTokens,
    cachedInputTokens: reported.cachedInputTokens,
    outputTokens: reported.outputTokens,
    reasoningTokens: reported.reasoningTokens,
    reasoningReported: reported.reasoningTokens !== null,
  });
}

   
                                       
  
                                                                                         
                                                                             
   
export function reportedInputTokens(report: CanonicalUsageReport): number {
  return report.freshInputTokens + report.cachedInputTokens;
}
