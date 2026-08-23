import type { DatabaseClient } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn } from '../database/row-mapper';
import { JOB_NAMES } from '../jobs/job-runner';

   
                                                    
  
                                                                                                
                                                                                             
                                                                                         
              
  
                                                                                         
                                                                                                
                                                                                       
   

                                     
export const MAX_LIST_SIZE = 100;

                                                           
export const DEFAULT_LIST_SIZE = 25;

export const RUN_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'job_name', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'attempt', kind: 'integer' },
  { name: 'started_at', kind: 'timestamp' },
  { name: 'finished_at', kind: 'optional_timestamp' },
  { name: 'error_code', kind: 'optional_text' },
  { name: 'error_message', kind: 'optional_text' },
] as const satisfies readonly ReadColumn[];

export interface JobRunItem {
  readonly id: string;
  readonly jobName: string;
  readonly status: string;
  readonly attempt: number;
  readonly startedAt: string;
  readonly finishedAt: string | undefined;
  readonly errorCode: string | undefined;
  readonly errorMessage: string | undefined;
}

   
                                     
  
                                                                                               
                                                                                            
                                                                  
   
const RUNS_STATEMENT = `
  SELECT id, job_name, status, attempt, started_at, finished_at, error_code, error_message
  FROM job_runs
  WHERE job_name = ANY($1)
  ORDER BY started_at DESC, id DESC
  LIMIT $2
`;

export class OperatorListing {
  constructor(private readonly database: DatabaseClient) {}

     
                                     
    
                                                                                             
                                                                                           
                                                                  
     
  async jobRuns(size: number): Promise<JobRunItem[]> {
    const answer = await this.database.query(RUNS_STATEMENT, [[...JOB_NAMES], size]);

    return answer.rows.map((row) =>
      mapRow(row, RUN_COLUMNS, (values) => ({
        id: values.id,
        jobName: values.job_name,
        status: values.status,
        attempt: values.attempt,
        startedAt: values.started_at.toISOString(),
        finishedAt: values.finished_at?.toISOString(),
        errorCode: values.error_code ?? undefined,
        errorMessage: values.error_message ?? undefined,
      })),
    );
  }
}
