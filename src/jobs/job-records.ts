import type { DatabaseClient } from '../database/database-client';
import type { JobAlert, JobAttemptOutcome, JobRecorder, JobRun } from './job-runner';

   
                                          
  
                                                                                            
                                                                                                
                                                                                              
                                          
   
export class JobRecords implements JobRecorder {
  constructor(private readonly database: DatabaseClient) {}

                                                                            
  async open(run: JobRun): Promise<string> {
    const answer = await this.database.query(
      `INSERT INTO job_runs (job_name, status, attempt, started_at)
       VALUES ($1, 'running', $2, $3)
       RETURNING id`,
      [run.jobName, run.attempt, run.startedAt],
    );

    const id = answer.rows[0]?.id;
    if (typeof id !== 'string') {
      throw new Error('The job run record was written without an identifier.');
    }
    return id;
  }

                                                       
  async finish(id: string, outcome: JobAttemptOutcome): Promise<void> {
    await this.database.query(
      `UPDATE job_runs
         SET status = $2, finished_at = $3, error_code = $4, error_message = $5
       WHERE id = $1`,
      [
        id,
        outcome.status,
        outcome.finishedAt,
        outcome.errorCode ?? null,
        outcome.errorMessage ?? null,
      ],
    );
  }

                                                                                          
  async alert(alert: JobAlert): Promise<void> {
    await this.database.query(
      `INSERT INTO alerts (alert_type, severity, message)
       VALUES ($1, $2, $3)`,
      [alert.alertType, alert.severity, alert.message],
    );
  }
}
