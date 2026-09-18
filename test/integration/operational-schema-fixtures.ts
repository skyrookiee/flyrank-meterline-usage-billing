   
                                                          
  
                                                                                      
                                                     
   

import { join } from 'node:path';

   
                                                                                            
              
  
                                                                                         
                                                                                         
                                                                                            
                                                                                     
                                                   
   

export const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

export const PROVIDER_EVENTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'provider', type: 'text', nullable: 'NO', default: null },
  { name: 'provider_event_id', type: 'text', nullable: 'NO', default: null },
  { name: 'event_type', type: 'text', nullable: 'NO', default: null },
  { name: 'signature_valid', type: 'bool', nullable: 'NO', default: null },
  { name: 'outcome', type: 'provider_event_outcome', nullable: 'NO', default: null },
  { name: 'payload', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'received_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'processed_at', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'provider_created_at', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'attempts', type: 'int4', nullable: 'NO', default: '1' },
  { name: 'last_error', type: 'text', nullable: 'YES', default: null },
  { name: 'dead_lettered_at', type: 'timestamptz', nullable: 'YES', default: null },
];

export const JOB_RUNS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'job_name', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'job_status', nullable: 'NO', default: null },
  { name: 'attempt', type: 'int4', nullable: 'NO', default: null },
  { name: 'started_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'finished_at', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'error_code', type: 'text', nullable: 'YES', default: null },
  { name: 'error_message', type: 'text', nullable: 'YES', default: null },
];

export const RECONCILIATION_ISSUES_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'issue_type', type: 'text', nullable: 'NO', default: null },
  { name: 'expected_state', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'actual_state', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'status', type: 'issue_status', nullable: 'NO', default: 'open' },
  { name: 'detected_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'resolved_at', type: 'timestamptz', nullable: 'YES', default: null },
];

export const ALERTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'YES', default: null },
  { name: 'alert_type', type: 'text', nullable: 'NO', default: null },
  { name: 'severity', type: 'alert_severity', nullable: 'NO', default: null },
  { name: 'message', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'alert_status', nullable: 'NO', default: 'open' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'usage_dimension', type: 'usage_dimension', nullable: 'YES', default: null },
  { name: 'threshold_percent', type: 'int4', nullable: 'YES', default: null },
  { name: 'used_quantity', type: 'int8', nullable: 'YES', default: null },
  { name: 'limit_quantity', type: 'int8', nullable: 'YES', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'dedupe_key', type: 'text', nullable: 'YES', default: null },
];

export interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}

                                                               
