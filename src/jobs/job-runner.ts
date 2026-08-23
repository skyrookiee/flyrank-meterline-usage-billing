   
                  
  
                                                                                             
                                                                                             
                                                                                           
                                                          
  
                                                                                             
                                                                                        
   

                                                                       
export const JOB_NAMES = ['usage-rollup', 'subscription-reconciliation'] as const;

                    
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

                                                                        
const UNKNOWN_FAILURE_CODE = 'job_failed';

export class JobRunner {
  constructor(
    private readonly recorder: JobRecorder,
    private readonly lock: JobLock,
    private readonly options: JobRunnerOptions,
  ) {}

     
                           
    
                                                                                           
                                                                 
     
  async execute(job: Job): Promise<JobOutcome> {
    this.assertKnown(job);

    const outcome = await this.lock.withLock(job.name, () => this.attempt(job));
    return outcome ?? 'skipped';
  }

     
                                                                                          
    
                                                                                                 
                                                                                           
                                                         
    
                                                                                                
                                                                                                
                   
     
  async start(job: Job): Promise<string> {
    this.assertKnown(job);

    const recordId = await this.recorder.open({
      jobName: job.name,
      attempt: 1,
      startedAt: new Date(),
    });

    void this.continue(job, recordId).catch(() => undefined);

    return recordId;
  }

     
                                                                                        
    
                                                                                           
                                                    
     
  private async continue(job: Job, recordId: string): Promise<void> {
    try {
      const outcome = await this.lock.withLock(job.name, () => this.attempt(job, recordId));
      if (outcome === undefined) {
        await this.recorder.finish(recordId, {
          status: 'failed',
          finishedAt: new Date(),
          errorCode: 'job_locked',
          errorMessage: 'The job was already running.',
        });
      }
    } catch {
      await this.recorder.finish(recordId, {
        status: 'failed',
        finishedAt: new Date(),
        errorCode: 'job_failed',
        errorMessage: 'The job could not be run.',
      });
    }
  }

                                                            
  private assertKnown(job: Job): void {
    if (!JOB_NAMES.includes(job.name)) {
      throw new Error(
        `The runner accepts only ${JOB_NAMES.join(' and ')}, and was asked for ${job.name}.`,
      );
    }
  }

     
                                                         
    
                                                                                             
                                                                                             
                 
     
  private async attempt(job: Job, opened?: string): Promise<JobOutcome> {
    let lastFailure: { code: string; message: string } | undefined;
    let first = opened;

    for (let attempt = 1; attempt <= this.options.maxAttempts; attempt += 1) {
      const startedAt = new Date();
      const recordId =
        first ?? (await this.recorder.open({ jobName: job.name, attempt, startedAt }));
      first = undefined;

      try {
        await job.body();
        await this.recorder.finish(recordId, {
          status: 'succeeded',
          finishedAt: new Date(),
        });
        return 'succeeded';
      } catch (error) {
        lastFailure = describeFailure(error);
        await this.recorder.finish(recordId, {
          status: 'failed',
          finishedAt: new Date(),
          errorCode: lastFailure.code,
          errorMessage: lastFailure.message,
        });
      }

      if (attempt < this.options.maxAttempts) {
        await this.options.wait(this.waitFor(attempt));
      }
    }

    await this.recorder.alert({
      alertType: JOB_FAILURE_ALERT_TYPE,
      severity: 'critical',
      message: this.alertMessage(job.name, this.options.maxAttempts, lastFailure),
    });
    return 'failed';
  }

     
                                                                
    
                                                                                           
                                                                   
     
  private waitFor(attemptThatFailed: number): number {
    const grown = this.options.backoffBaseMs * 2 ** (attemptThatFailed - 1);
    return Math.min(grown, this.options.backoffCeilingMs);
  }

     
                                   
    
                                                                                           
                                                             
     
  private alertMessage(
    jobName: string,
    attempts: number,
    failure: { code: string; message: string } | undefined,
  ): string {
    const code = failure?.code ?? UNKNOWN_FAILURE_CODE;
    const message = failure?.message ?? 'the failure was not described';
    return `The job ${jobName} failed after ${attempts} attempts: ${code}: ${message}`;
  }
}

   
                                                            
  
                                                                                            
                                                                          
   
function describeFailure(error: unknown): { code: string; message: string } {
  if (error instanceof JobFailure) {
    return { code: error.code, message: safeMessage(error.message) };
  }
  if (error instanceof Error) {
    return { code: UNKNOWN_FAILURE_CODE, message: safeMessage(error.message) };
  }
  return { code: UNKNOWN_FAILURE_CODE, message: 'the failure was not described' };
}

   
                                                                            
  
                                                                                   
                                                                                             
                                             
   
function safeMessage(message: string): string {
  const withoutFrames = message
    .replace(/\n\s*at\s+[^\n]*/g, '')
    .replace(/\s*at\s+[^\s(]*\s*\([^)]*\)/g, '');

  const first =
    withoutFrames
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line !== '') ?? 'the failure was not described';

  return first
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[a connection string]')
    .replace(/\b(password|secret|token|api[_-]?key|credential)\b\s*[:=]\s*\S+/gi, '$1=[withheld]');
}
