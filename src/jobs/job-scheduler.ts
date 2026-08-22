import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Job, JobName } from './job-runner';

   
                 
  
                                                                                       
                                                                                         
                                                                                              
            
  
                                                                                            
                                                                                       
                                                                                         
                                                                                           
   

export const DEFAULT_TICK_MS = 30_000;

export interface ScheduledJob {
  readonly job: Job;
                                                   
  readonly everyMs: number;
}

                                                
export interface JobExecutor {
  execute(job: Job): Promise<'succeeded' | 'failed' | 'skipped'>;
}

export interface JobSchedulerOptions {
                                                                 
  readonly tickMs: number;
                                                         
  readonly wait: (ms: number) => Promise<void>;
                                                                   
  readonly report: (event: string, detail: Record<string, unknown>) => void;
}

export class JobScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly jobs: ScheduledJob[] = [];
  private readonly lastRunAt = new Map<string, number>();
  private running = false;
  private stopped = true;
                                                                             
  private wake: (() => void) | undefined;

  constructor(
    private readonly executor: JobExecutor,
    private readonly options: JobSchedulerOptions,
  ) {}

  register(job: ScheduledJob): void {
    this.jobs.push(job);
  }

     
                                                         
    
                                                                                                 
                                                     
     
  find(name: JobName): Job | undefined {
    return this.jobs.find((scheduled) => scheduled.job.name === name)?.job;
  }

  get isRunning(): boolean {
    return this.running;
  }

     
                                          
    
                                                                                              
     
  onModuleInit(): void {
    this.start();
  }

     
                                         
    
                                                                                            
                                                                                     
                                                        
     
  async onModuleDestroy(): Promise<void> {
    await this.stop();
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.stopped = false;
    void this.loop();
  }

     
                    
    
                                                                                            
                                                                                     
                                                        
     
  async stop(): Promise<void> {
    this.stopped = true;
    this.wake?.();
    while (this.running) {
      await this.options.wait(0);
    }
  }
     
                                
    
                                                                                           
                                                                                           
     
  async tick(now: number): Promise<void> {
    for (const scheduled of this.jobs) {
      if (!this.isDue(scheduled, now)) {
        continue;
      }

      this.lastRunAt.set(scheduled.job.name, now);
      const outcome = await this.executor.execute(scheduled.job);
      this.options.report('job.finished', {
        job: scheduled.job.name,
        outcome,
      });
    }
  }

  private isDue(scheduled: ScheduledJob, now: number): boolean {
    const last = this.lastRunAt.get(scheduled.job.name);
    if (last === undefined) {
      return true;
    }
    return now - last >= scheduled.everyMs;
  }

  private async loop(): Promise<void> {
    while (!this.stopped) {
      await this.sleep(this.options.tickMs);
      if (this.stopped) {
        break;
      }
      try {
        await this.tick(Date.now());
      } catch (error) {
                                                                                        
                                                   
        this.options.report('job.failed', {
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
    this.running = false;
  }

     
                                                         
    
                                                                                          
                       
     
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.wake = undefined;
        resolve();
      }, ms);
      this.wake = () => {
        clearTimeout(timer);
        this.wake = undefined;
        resolve();
      };
    });
  }
}
