import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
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
] as const satisfies readonly ReadColumn[];

export interface JobRunItem {
  readonly id: string;
  readonly jobName: string;
  readonly status: string;
  readonly attempt: number;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly errorCode: string | null;
}

export const ISSUE_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'issue_type', kind: 'text' },
  { name: 'expected_state', kind: 'json' },
  { name: 'actual_state', kind: 'json' },
  { name: 'status', kind: 'text' },
  { name: 'detected_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export interface ReconciliationIssueItem {
  readonly id: string;
  readonly tenantId: string;
  readonly issueType: string;
  readonly expectedState: Record<string, unknown>;
  readonly actualState: Record<string, unknown>;
  readonly status: string;
  readonly detectedAt: string;
}

export const ALERT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'optional_text' },
  { name: 'alert_type', kind: 'text' },
  { name: 'severity', kind: 'text' },
  { name: 'message', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export interface AlertItem {
  readonly id: string;
                                                             
  readonly tenantId?: string;
  readonly type: string;
  readonly severity: string;
  readonly message: string;
  readonly status: string;
  readonly createdAt: string;
}

   
                                     
  
                                                                                               
                                                                                            
                                                                  
   
const RUNS_STATEMENT = `
  SELECT id, job_name, status, attempt, started_at, finished_at, error_code, error_message
  FROM job_runs
  WHERE job_name = ANY($1)
  ORDER BY started_at DESC, id DESC
  LIMIT $2
`;

export class OperatorListing {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

     
                                     
    
                                                                                             
                                                                                           
                                                                  
     
  async jobRuns(size: number): Promise<JobRunItem[]> {
    const answer = await this.database.query(RUNS_STATEMENT, [[...JOB_NAMES], size]);

    return answer.rows.map((row) =>
      mapRow(row, RUN_COLUMNS, (values) => ({
        id: values.id,
        jobName: values.job_name,
        status: values.status,
        attempt: values.attempt,
        startedAt: values.started_at.toISOString(),
        finishedAt: values.finished_at?.toISOString() ?? null,
        errorCode: values.error_code,
      })),
    );
  }

     
                                                  
    
                                                                                              
                                                                                               
     
  async issues(tenantId: string, size: number): Promise<ReconciliationIssueItem[]> {
    return this.reads.listPage(
      tenantId,
      'reconciliation_issues',
      ISSUE_COLUMNS,
      { orderColumn: 'detected_at', tieColumn: 'id', limit: size },
      toIssue,
    );
  }

     
                                                                           
    
                                                                                                
                                                                                               
                                                                
     
  async alerts(tenantId: string, size: number): Promise<AlertItem[]> {
    return this.reads.listPage(
      tenantId,
      'alerts',
      ALERT_COLUMNS,
      { orderColumn: 'created_at', tieColumn: 'id', limit: size, includeUnowned: true },
      toAlert,
    );
  }
}

function toAlert(values: ReadValues<typeof ALERT_COLUMNS>): AlertItem {
  return {
    id: values.id,
    ...(values.tenant_id === null ? {} : { tenantId: values.tenant_id }),
    type: values.alert_type,
    severity: values.severity,
    message: values.message,
    status: values.status,
    createdAt: values.created_at.toISOString(),
  };
}

function toIssue(values: ReadValues<typeof ISSUE_COLUMNS>): ReconciliationIssueItem {
  return {
    id: values.id,
    tenantId: values.tenant_id,
    issueType: values.issue_type,
    expectedState: values.expected_state,
    actualState: values.actual_state,
    status: values.status,
    detectedAt: values.detected_at.toISOString(),
  };
}
