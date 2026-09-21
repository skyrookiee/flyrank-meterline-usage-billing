   
                            
  
                                                                                      
                                                                                  
                                                                                   
                                                    
   

                                                                       
export const JOB_NAMES = [
  'usage-rollup',
  'subscription-reconciliation',
  'invoice-finalize',
  'retention-sweep',
  'outbox-dispatch',
  'usage-reservation-sweep',
] as const;

                    
export type JobName = (typeof JOB_NAMES)[number];

                                                     
export interface Job {
  readonly name: JobName;
                                                                                        
  readonly body: () => Promise<void>;
}

   
                           
  
                                                                                           
                                                          
   
export class JobFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'JobFailure';
  }
}

                                             
export interface JobRun {
  readonly jobName: string;
  readonly attempt: number;
                                
  readonly startedAt: Date;
}

                                             
export interface JobRunRecord extends JobRun {
  readonly status: JobAttemptStatus;
                                
  readonly finishedAt: Date;
                                                              
  readonly errorCode?: string;
                                                                
  readonly errorMessage?: string;
}

export type JobAttemptStatus = 'succeeded' | 'failed';

export interface JobAttemptOutcome {
  readonly status: JobAttemptStatus;
                                
  readonly finishedAt: Date;
                                                              
  readonly errorCode?: string;
                                                                
  readonly errorMessage?: string;
}

                                                                        
export interface JobAlert {
  readonly alertType: string;
  readonly severity: 'info' | 'warning' | 'critical';
  readonly message: string;
}

                                     
export interface JobRecorder {
     
                                                           
    
                                                                                               
                                                                      
     
  open(run: JobRun): Promise<string>;
                                                       
  finish(id: string, outcome: JobAttemptOutcome): Promise<void>;
  alert(alert: JobAlert): Promise<void>;
}

                                                                 
export interface JobLock {
     
                                      
    
                                                                                             
                                                                                          
                                                                                         
                           
     
  withLock<T>(name: string, work: () => Promise<T>): Promise<T | undefined>;
}

export interface JobRunnerOptions {
  readonly maxAttempts: number;
                                                                
  readonly backoffBaseMs: number;
                                                                   
  readonly backoffCeilingMs: number;
                                                         
  readonly wait: (ms: number) => Promise<void>;
}

export type JobOutcome = 'succeeded' | 'failed' | 'skipped';

export const JOB_FAILURE_ALERT_TYPE = 'job_failure';

                                                                        
