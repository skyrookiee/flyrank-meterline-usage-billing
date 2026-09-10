import type { DatabaseClient } from '../database/database-client';
import type { Job } from './job-runner';

   
                       
  
                                                                                      
                                                                                        
                           
  
                                                                                        
                                                                                         
                                 
   

export interface RetentionPolicy {
                                                   
  readonly usageMonths: number;
                                                      
  readonly providerEventDays: number;
                                             
  readonly jobRunDays: number;
                                           
  readonly alertDays: number;
                                                      
  readonly checkoutSessionDays: number;
}

export interface RetentionOutcome {
  readonly usageEvents: number;
  readonly providerEvents: number;
  readonly jobRuns: number;
  readonly alerts: number;
  readonly checkoutSessions: number;
}

export class RetentionSweepJob implements Job {
  readonly name = 'retention-sweep';

  constructor(
    private readonly database: DatabaseClient,
    private readonly policy: RetentionPolicy,
  ) {}

                                                                   
  async body(): Promise<void> {
    await this.sweep();
  }

  async sweep(): Promise<RetentionOutcome> {
    const usageEvents = await this.remove(
      `DELETE FROM usage_events
        WHERE period_end < now() - ($1 || ' months')::interval`,
      [String(this.policy.usageMonths)],
    );
    const providerEvents = await this.remove(
      `DELETE FROM provider_events
        WHERE received_at < now() - ($1 || ' days')::interval`,
      [String(this.policy.providerEventDays)],
    );
    const jobRuns = await this.remove(
      `DELETE FROM job_runs
        WHERE started_at < now() - ($1 || ' days')::interval`,
      [String(this.policy.jobRunDays)],
    );
    const alerts = await this.remove(
      `DELETE FROM alerts
        WHERE created_at < now() - ($1 || ' days')::interval
          AND status <> 'open'`,
      [String(this.policy.alertDays)],
    );
    const checkoutSessions = await this.remove(
      `DELETE FROM checkout_sessions
        WHERE created_at < now() - ($1 || ' days')::interval`,
      [String(this.policy.checkoutSessionDays)],
    );

    return { usageEvents, providerEvents, jobRuns, alerts, checkoutSessions };
  }

  private async remove(statement: string, values: readonly string[]): Promise<number> {
    const answer = await this.database.query(statement, [...values]);
    return answer.rowCount;
  }
}
